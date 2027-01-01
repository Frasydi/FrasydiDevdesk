// Tiap instance punya profil & single-instance lock sendiri. Meminta lock milik profil lain
// membuat pemiliknya menerima event 'second-instance', dipakai untuk menyuruhnya keluar.
const MAX = 4;

const profile = (base, slot) => (slot === 1 ? base : `${base}-${slot}`);

function quitOthers({ app, fs, base, slot }) {
  app.releaseSingleInstanceLock();
  for (let i = 1; i <= MAX; i++) {
    if (i === slot || !fs.existsSync(profile(base, i))) continue;
    app.setPath('userData', profile(base, i));
    // berhasil dapat lock = slot itu kosong, langsung lepas lagi
    if (app.requestSingleInstanceLock({ quitAll: true })) app.releaseSingleInstanceLock();
  }
  app.setPath('userData', profile(base, slot));
}

module.exports = { MAX, profile, quitOthers };

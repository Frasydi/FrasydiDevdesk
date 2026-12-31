/* Voice tetap jalan di latar belakang setelah tab/jendela ditutup.
   - Desktop: jendela disembunyikan (ke tray), 3D tidak dirender. Lihat desktop/main.js.
   - Ekstensi Chrome: status room dikirim lewat port; saat tab ditutup, background.js membuka offscreen.html
     yang hanya menjalankan multi.js + voice.js (tanpa 3D). Saat dashboard dibuka lagi, offscreen ditutup dan room dilanjutkan. */
(() => {
  const dd = window.dd;
  const snap = () => {
    const M = window.DDMulti, V = window.DDVoice;
    if (!M || !M.room) return null;
    let avatar = {}; try { avatar = (window.DDRoom && DDRoom.playerCfg) || {}; } catch { /* abaikan */ }
    return { code: M.room.code, name: (localStorage.getItem('dd.mp.name') || '').trim() || 'Tamu', avatar, mic: !!(V && V.mic), targets: V && V.targets ? V.targets : null };
  };

  if (dd && dd.desktop) {
    let last = null;
    setInterval(() => { const on = !!snap(); if (on !== last) { last = on; dd.voice && dd.voice.room(on); } }, 1000);
    return;
  }
  if (!(window.chrome && chrome.runtime && chrome.runtime.connect && chrome.runtime.id)) return;

  let port = null, lastJson = '';
  const open = () => { port = chrome.runtime.connect({ name: 'dd-voice' }); port.onDisconnect.addListener(() => { port = null; lastJson = ''; }); };
  open();
  setInterval(() => {
    const s = snap(), j = JSON.stringify(s);
    if (j === lastJson) return;
    lastJson = j;
    try { if (!port) open(); port.postMessage({ state: s }); } catch { port = null; }
  }, 1000);

  // dashboard dibuka lagi: tutup offscreen lalu lanjutkan room yang tadi berjalan di latar belakang
  chrome.runtime.sendMessage({ t: 'voice-fg' }, (r) => {
    void chrome.runtime.lastError;
    const s = r && r.resume; if (!s) return;
    let n = 0;
    const t = setInterval(() => {
      const M = window.DDMulti;
      if (!M || ++n > 60) { clearInterval(t); return; }
      if (M.status !== 'online') return;
      clearInterval(t);
      M.send({ t: 'join', code: s.code, name: s.name, avatar: s.avatar });
      let k = 0;
      const t2 = setInterval(() => {
        const V = window.DDVoice;
        if (++k > 40 || !M.room) { clearInterval(t2); return; }
        if (M.room.code !== s.code) return;
        clearInterval(t2);
        if (s.targets && V && V.setTargets) V.setTargets(s.targets);
        if (s.mic && V && !V.mic) V.toggle();
      }, 250);
    }, 500);
  });
})();

/* Halaman offscreen: melanjutkan room + voice tanpa merender 3D saat tab dashboard ditutup. */
(async () => {
  const r = await chrome.storage.session.get('ddvoice');
  const s = r.ddvoice; if (!s) return;
  let n = 0;
  const t = setInterval(() => {
    const M = window.DDMulti, V = window.DDVoice;
    if (!M || !V) return;
    if (M.status !== 'online') { if (++n > 240) clearInterval(t); return; }
    clearInterval(t);
    M.send({ t: 'join', code: s.code, name: s.name, avatar: s.avatar });
    let k = 0;
    const t2 = setInterval(async () => {
      if (++k > 40) { clearInterval(t2); return; }
      if (!M.room || M.room.code !== s.code) return;
      clearInterval(t2);
      if (s.targets) V.setTargets(s.targets);
      if (s.mic) { try { await V.toggle(); } catch { /* izin mic belum diberikan */ } }
    }, 250);
  }, 500);
})();

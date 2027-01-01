/* Kartu notifikasi versi baru (aplikasi desktop). Logika cek & pasang ada di desktop/update.js. */
(() => {
  const U = window.dd && window.dd.update;
  if (!U) return;
  const css = `#dd-upd{position:fixed;right:14px;bottom:14px;z-index:9999;width:280px;display:none;flex-direction:column;gap:8px;padding:12px 14px;border-radius:12px;background:#111a30;border:1px solid #7c5cff;color:#e6e8ee;font:13px system-ui;box-shadow:0 10px 30px rgba(0,0,0,.45)}
#dd-upd small{color:#8f9ab8}#dd-upd div{display:flex;gap:8px}#dd-upd button{background:#2563eb;border:0;color:#fff;border-radius:99px;padding:6px 14px;cursor:pointer}#dd-upd button.alt{background:#263352}
#dd-upd progress{width:100%;height:6px;accent-color:#7c5cff}`;
  const el = (tag, text, props) => Object.assign(document.createElement(tag), { textContent: text || '' }, props);
  const box = el('aside', '', { id: 'dd-upd' });
  box.setAttribute('role', 'status');
  document.head.append(el('style', css));
  document.body.append(box);
  let hidden = ''; // "versi:status" yang sudah ditutup; muncul lagi saat siap dipasang

  function draw(s) {
    const key = s.version + ':' + s.status;
    const show = ['available', 'downloading', 'ready'].includes(s.status) && hidden !== key;
    box.style.display = show ? 'flex' : 'none';
    box.textContent = '';
    if (!show) return;
    const later = el('button', 'Nanti', { className: 'alt', onclick: () => { hidden = key; draw(s); } });
    const row = el('div');
    if (s.status === 'downloading') {
      box.append(el('b', `Mengunduh versi ${s.version}… ${s.percent}%`), el('progress', '', { max: 100, value: s.percent }));
      row.append(later);
    } else {
      const ready = s.status === 'ready';
      box.append(el('b', ready ? `Versi ${s.version} siap dipasang` : `Versi ${s.version} tersedia`),
        el('small', ready ? 'Aplikasi akan restart. Kalau ditunda, dipasang saat aplikasi ditutup.' : `Versi kamu ${s.current}. Unduh lalu pasang.`));
      row.append(el('button', ready ? 'Pasang & restart' : 'Unduh', { onclick: () => U.install() }), later);
    }
    box.append(row, el('small', 'Mouse terkunci? Tekan Esc dulu.'));
  }

  U.onState(draw);
  U.get().then(draw, () => { /* instance kedua: tidak memasang update */ });
})();

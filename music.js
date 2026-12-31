/* Musik (aplikasi desktop): state Spotify, lirik, dan panel kontrol next/sebelumnya. */
(() => {
  if (!window.dd || !dd.media) return;
  const h = DD.h;
  const subs = new Set();
  const M = window.DDMusic = {
    s: { none: true, at: 0 }, lyr: { state: 'none' }, idx: -1,
    sub(fn) { subs.add(fn); return () => subs.delete(fn); },
    pos() { const s = M.s; if (s.none) return 0; const p = s.playing ? s.pos + (performance.now() - s.at) / 1000 : s.pos; return s.dur ? Math.min(p, s.dur) : p; },
    lines() { const l = M.lyr; return l.state !== 'ok' ? [] : l.synced ? l.synced.map((x) => x.text) : (l.plain || []); },
    cur() {
      const l = M.lyr; if (l.state !== 'ok') return -1;
      const p = M.pos();
      if (l.synced) { let i = -1; for (let k = 0; k < l.synced.length && l.synced[k].t <= p + 0.2; k++) i = k; return i; }
      return l.plain && M.s.dur ? Math.min(l.plain.length - 1, Math.floor((p / M.s.dur) * l.plain.length)) : -1;
    },
    seeking: false,
    async seek(sec) {
      const s = M.s; if (s.none || !s.dur) return;
      sec = Math.max(0, Math.min(s.dur - 0.5, sec));
      M.s = { ...s, pos: sec, at: performance.now() }; M.idx = M.cur(); emit();
      await dd.media.cmd('seek ' + sec.toFixed(2)); setTimeout(poll, 400); setTimeout(poll, 1300);
    },
    async cmd(c) { await dd.media.cmd(c); setTimeout(poll, 350); setTimeout(poll, 1200); },
  };
  const emit = () => subs.forEach((f) => { try { f(); } catch {} });

  let key = '', pollT = 0, busy = false;
  async function poll() {
    if (busy || M.seeking) { clearTimeout(pollT); pollT = setTimeout(poll, 800); return; } busy = true;
    let s; try { s = await dd.media.state(); } catch { s = { none: true }; }
    busy = false;
    s = s || { none: true }; s.at = performance.now();
    const k = s.none ? '' : [s.title, s.artist, Math.round(s.dur)].join('|');
    const prev = M.s; M.s = s;
    if (k !== key) {
      key = k; M.idx = -1;
      if (!k) M.lyr = { state: 'none' };
      else {
        M.lyr = { state: 'loading' };
        dd.media.lyrics({ title: s.title, artist: s.artist, album: s.album, dur: s.dur }).then((r) => { if (key === k) { M.lyr = r || { state: 'none' }; M.idx = -1; emit(); } }).catch(() => { if (key === k) { M.lyr = { state: 'none' }; emit(); } });
      }
      emit();
    } else if (prev.playing !== s.playing || prev.none !== s.none || Math.abs(M.pos() - (prev.pos + (prev.playing ? (s.at - prev.at) / 1000 : 0))) > 1.5) emit();
    clearTimeout(pollT); pollT = setTimeout(poll, document.hidden ? 5000 : 1500);
  }
  poll();

  setInterval(() => {
    if (M.s.none || !M.s.playing) return;
    const i = M.cur();
    if (i !== M.idx) { M.idx = i; emit(); }
  }, 200);

  /* ---------- panel ---------- */
  const el = h('div', { class: 'cust mu' });
  const title = h('div', { class: 'mu-t' }), artist = h('div', { class: 'mu-a' });
  const bar = h('div', { class: 'mu-bar' }, h('i', {})), time = h('div', { class: 'mu-time' });
  const list = h('div', { class: 'mu-l' });
  const fmt = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const playBtn = h('button', { onclick: () => M.cmd('toggle'), title: 'Putar / jeda' }, DDIcon('pause'));
  el.append(
    h('div', { class: 'mu-now' }, h('div', { class: 'mu-disc' }), h('div', {}, title, artist)),
    bar, time,
    h('div', { class: 'mu-ctl' }, h('button', { onclick: () => M.cmd('prev'), title: 'Sebelumnya' }, DDIcon('skip-back')), playBtn, h('button', { onclick: () => M.cmd('next'), title: 'Berikutnya' }, DDIcon('skip-forward'))),
    h('h4', {}, 'Lirik'), list);

  const ratio = (e) => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  let seekTo = 0;
  bar.title = 'Klik atau seret untuk mengatur posisi lagu';
  bar.addEventListener('pointerdown', (e) => {
    if (M.s.none || !M.s.dur) return;
    M.seeking = true; bar.setPointerCapture(e.pointerId); seekTo = ratio(e) * M.s.dur;
    bar.firstChild.style.width = ratio(e) * 100 + '%'; time.textContent = fmt(seekTo) + ' / ' + fmt(M.s.dur);
  });
  bar.addEventListener('pointermove', (e) => {
    if (!M.seeking) return; seekTo = ratio(e) * M.s.dur;
    bar.firstChild.style.width = ratio(e) * 100 + '%'; time.textContent = fmt(seekTo) + ' / ' + fmt(M.s.dur);
  });
  const endSeek = (e) => { if (!M.seeking) return; M.seeking = false; try { bar.releasePointerCapture(e.pointerId); } catch { /* sudah lepas */ } M.seek(seekTo); };
  bar.addEventListener('pointerup', endSeek);
  bar.addEventListener('pointercancel', () => { M.seeking = false; });

  let drawn = '';
  function render() {
    const s = M.s;
    title.textContent = s.none ? 'Spotify tidak terdeteksi' : s.title;
    artist.textContent = s.none ? 'Buka aplikasi Spotify dan putar sebuah lagu.' : s.artist;
    el.classList.toggle('play', !!s.playing);
    DDIcon.set(playBtn, s.playing ? 'pause' : 'play'); playBtn.disabled = !!s.none;
    const sig = (s.none ? '' : s.title + '|' + s.artist) + '|' + M.lyr.state + '|' + M.idx;
    if (sig === drawn) return; drawn = sig;
    list.textContent = '';
    const ls = M.lines(), ci = M.idx;
    if (M.lyr.state === 'loading') list.append(h('p', { class: 'muted' }, 'Mencari lirik…'));
    else if (!ls.length) list.append(h('p', { class: 'muted' }, s.none ? '' : 'Lirik tidak ditemukan untuk lagu ini.'));
    ls.forEach((t, i) => list.append(h('div', { class: 'mu-ln' + (i === ci ? ' on' : '') }, t || '♪')));
    const on = list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  let raf = 0;
  const loop = () => {
    if (!el.classList.contains('on')) return;
    if (M.seeking) { raf = requestAnimationFrame(loop); return; }
    const s = M.s, p = M.pos();
    bar.firstChild.style.width = (s.dur ? Math.min(100, (p / s.dur) * 100) : 0) + '%';
    time.textContent = s.none ? '' : fmt(p) + ' / ' + fmt(s.dur || 0);
    raf = requestAnimationFrame(loop);
  };
  M.sub(() => { if (el.classList.contains('on')) render(); });

  document.getElementById('panel').append(el);
  window.DDPanels = window.DDPanels || {};
  window.DDPanels.spotify = {
    el, side: true, live: true,
    show() { el.classList.add('on'); drawn = ''; render(); cancelAnimationFrame(raf); loop(); poll(); },
    hide() { el.classList.remove('on'); cancelAnimationFrame(raf); },
  };
})();

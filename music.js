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

  /* ---------- panggung 3D: pemutar piringan hitam (rancangan 1000×680) ---------- */
  M.refresh = () => { clearTimeout(pollT); poll(); };
  let drag = 0;
  const FLAT = [-Math.PI / 2, 0, 0];
  M.page = (ui) => {
    const s = M.s, at = M.seeking ? drag : M.pos(), k = !s.none && s.dur ? Math.min(1, at / s.dur) : 0;
    ui.add('deck', { pos: [0, -180, 0], sig: 'deck', make: (kit) => kit.group(kit.box(660, 50, 380, kit.mat('#6b4a2f', { roughness: 0.75 }))) });
    ui.add('mat', { pos: [0, -153, 0], sig: 'mat', make: (kit) => kit.group(kit.box(640, 6, 360, kit.mat('#2a2f3f', { metalness: 0.5, roughness: 0.35 }))) });
    ui.add('vinyl', {
      pos: [-120, -138, 0], spin: s.playing ? 2.4 : 0, sig: (s.title || '') + '|' + (s.artist || ''),
      make: (kit) => {
        const groove = kit.texture(330, 330, (g) => {
          g.fillStyle = '#0d0d12'; g.fillRect(0, 0, 330, 330);
          g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 1.5;
          for (let r = 72; r < 160; r += 7) { g.beginPath(); g.arc(165, 165, r, 0, Math.PI * 2); g.stroke(); }
          g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(165, 165); g.arc(165, 165, 162, -0.5, 0.1); g.fill();
          g.fillStyle = '#1ed760'; g.beginPath(); g.arc(165, 165, 62, 0, Math.PI * 2); g.fill();
          kit.write(g, s.title || 'Spotify', 165, 145, { size: 15, weight: 700, color: '#06210f', max: 108 });
          kit.write(g, s.artist || '', 165, 188, { size: 12, color: '#06210f', max: 100 });
        });
        const side = kit.mat('#0b0b10', { roughness: 0.3 }), top = kit.mat(0xffffff, { map: groove, roughness: 0.35 });
        const disc = kit.solid(new kit.T.Mesh(new kit.T.CylinderGeometry(165, 165, 14, 64), [side, top, side]));
        const pin = kit.cyl(6, 26, '#e5e7eb', { metalness: 0.8 }); pin.position.y = 14;
        return kit.group(disc, pin);
      },
    });
    // lengan jarum: makin jauh lagu berjalan, makin ke tengah piringan
    ui.add('arm', {
      pos: [140, -108, -130], rot: [0, -0.25 - k * 0.5, 0], sig: 'arm',
      make: (kit) => {
        const steel = { metalness: 0.85, roughness: 0.25 };
        const base = kit.cyl(30, 40, '#9ca3af', steel); base.position.y = -18;
        const bar = kit.box(12, 10, 190, kit.mat('#e5e7eb', steel)); bar.position.z = 90;
        const headshell = kit.box(30, 18, 40, kit.mat('#111827')); headshell.position.set(0, -6, 190);
        return kit.group(base, bar, headshell);
      },
    });
    const press = (id, x, label, cmd, color) => ui.button(id, { x, y: -138, z: 110, w: 76, h: 64, d: 28, label, color, size: 24, rot: FLAT, onClick: () => M.cmd(cmd) });
    if (!s.none) {
      press('mu-prev', 105, '◀◀', 'prev');
      press('mu-play', 190, s.playing ? '❚❚' : '▶', 'toggle', '#15803d');
      press('mu-next', 275, '▶▶', 'next');
    }
    ui.button('mu-x', { x: 430, y: 305, w: 110, h: 46, label: '✕ Tutup', size: 21, color: '#7f1d1d', onClick: () => ui.close() });
    if (s.none) {
      ui.label('mu-none', 'Spotify tidak terdeteksi', { x: 0, y: 130, w: 600, h: 70, d: 24, size: 34, weight: 700 });
      ui.label('mu-hint', 'Buka aplikasi Spotify dan putar sebuah lagu.', { x: 0, y: 55, w: 600, h: 40, size: 21, color: '#94a3b8' });
      return;
    }
    ui.label('mu-title', s.title, { x: -40, y: 305, w: 700, h: 52, d: 26, size: 28, weight: 700, bg: '#14532d' });
    ui.label('mu-artist', s.artist, { x: -40, y: 254, w: 520, h: 34, size: 21, color: '#86efac' });
    ui.slider('mu-seek', {
      x: 0, y: -185, z: 215, w: 520, value: k, color: '#1ed760',
      onChange: (v) => { if (M.s.dur) { M.seeking = true; drag = v * M.s.dur; } },
      onEnd: (v) => { M.seeking = false; M.seek(v * M.s.dur); },
    });
    ui.label('mu-at', fmt(at), { x: -305, y: -185, z: 215, w: 66, h: 30, size: 17 });
    ui.label('mu-dur', fmt(s.dur || 0), { x: 305, y: -185, z: 215, w: 66, h: 30, size: 17 });

    // lirik: kartu berdiri yang berputar seperti drum
    const ls = M.lines(), i = M.idx;
    if (!ls.length) { ui.label('mu-nolyr', M.lyr.state === 'loading' ? 'Mencari lirik…' : 'Lirik tidak ditemukan', { x: 0, y: 90, z: -120, w: 520, h: 60, size: 24, color: '#8f9ab8' }); return; }
    [-2, -1, 0, 1, 2].forEach((d) => {
      const n = Math.max(0, i) + d;
      if (ls[n] === undefined) return;
      const main = d === 0;
      ui.label('mu-l' + n, ls[n] || '♪', {
        x: 0, y: 70 - d * 62 - Math.sign(d) * 8, z: -60 - Math.abs(d) * 60, from: [0, -60, -200], rot: [d * 0.38, 0, 0],
        w: main ? 800 : 700 - Math.abs(d) * 60, h: main ? 68 : 50, d: main ? 30 : 16, size: main ? 30 : 22,
        bg: main ? '#f4efe2' : '#1d2233', color: main ? '#14281c' : Math.abs(d) === 1 ? '#cbd5e1' : '#7c859f',
      });
    });
  };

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

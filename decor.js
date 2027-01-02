/* Panel Dekorasi Ruangan: wallpaper per dinding (belakang/kiri/kanan) dan lantai. */
(() => {
  const h = DD.h;
  const SURF = [['back', 'Dinding belakang'], ['left', 'Dinding kiri'], ['right', 'Dinding kanan'], ['floor', 'Lantai']];
  const KEY = 'room';
  const store = typeof chrome !== 'undefined' && chrome.storage ? chrome.storage.local : null;

  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const PRESETS = [
    { id: 'senja', name: 'Senja kota', draw(g, w, hh) {
      const gr = g.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#1d2a6b'); gr.addColorStop(0.55, '#b45f8a'); gr.addColorStop(1, '#fbbf77');
      g.fillStyle = gr; g.fillRect(0, 0, w, hh);
      const r = rng(7); g.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 60; i++) g.fillRect(r() * w, r() * hh * 0.4, 2, 2);
      g.fillStyle = '#fde68a'; g.beginPath(); g.arc(w * 0.72, hh * 0.62, hh * 0.13, 0, 7); g.fill();
      g.fillStyle = '#10131f'; let x = 0; while (x < w) { const bw = w * (0.03 + r() * 0.05), bh = hh * (0.15 + r() * 0.3); g.fillRect(x, hh - bh, bw, bh); x += bw + 2; }
    } },
    { id: 'aurora', name: 'Aurora', draw(g, w, hh) {
      g.fillStyle = '#060a1a'; g.fillRect(0, 0, w, hh);
      [['#34d399', 0.25], ['#38bdf8', 0.5], ['#a78bfa', 0.75]].forEach(([c, k], i) => {
        const gr = g.createLinearGradient(0, hh * 0.1, 0, hh * 0.9); gr.addColorStop(0, 'transparent'); gr.addColorStop(0.5, c + 'aa'); gr.addColorStop(1, 'transparent');
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, hh * 0.5);
        for (let x = 0; x <= w; x += w / 40) g.lineTo(x, hh * (0.3 + 0.15 * Math.sin(x / w * 7 + i * 2) + k * 0.2));
        g.lineTo(w, hh); g.lineTo(0, hh); g.fill();
      });
    } },
    { id: 'matrix', name: 'Matrix', draw(g, w, hh) {
      g.fillStyle = '#020a06'; g.fillRect(0, 0, w, hh); const r = rng(3), fs = Math.max(14, w / 70); g.font = fs + 'px Consolas, monospace';
      for (let x = 0; x < w; x += fs) { const len = 4 + Math.floor(r() * 18), y0 = r() * hh; for (let i = 0; i < len; i++) { g.fillStyle = 'rgba(52,211,153,' + (1 - i / len) * 0.9 + ')'; g.fillText(String.fromCharCode(0x30a0 + Math.floor(r() * 90)), x, (y0 + i * fs) % hh); } }
    } },
    { id: 'neon', name: 'Grid neon', tile: true, draw(g, s) {
      g.fillStyle = '#0a0d1c'; g.fillRect(0, 0, s, s); g.strokeStyle = '#38bdf8'; g.lineWidth = 3; g.shadowColor = '#38bdf8'; g.shadowBlur = 8; g.strokeRect(1, 1, s - 2, s - 2);
    } },
    { id: 'blueprint', name: 'Blueprint', tile: true, draw(g, s) {
      g.fillStyle = '#12306b'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1;
      for (let i = 0; i <= s; i += s / 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s);
    } },
    { id: 'bata', name: 'Bata', tile: true, draw(g, s) {
      g.fillStyle = '#3a2a26'; g.fillRect(0, 0, s, s); const r = rng(5), bh = s / 4, bw = s / 2;
      for (let row = 0; row < 4; row++) for (let c = -1; c < 3; c++) { const x = c * bw + (row % 2 ? bw / 2 : 0); g.fillStyle = 'hsl(' + (12 + r() * 10) + ',' + (45 + r() * 15) + '%,' + (32 + r() * 10) + '%)'; g.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4); }
    } },
    { id: 'kayu', name: 'Kayu', tile: true, draw(g, s) {
      const r = rng(11), n = 4; for (let i = 0; i < n; i++) { g.fillStyle = 'hsl(28,' + (40 + r() * 15) + '%,' + (28 + r() * 12) + '%)'; g.fillRect(0, i * (s / n), s, s / n);
        g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; for (let k = 0; k < 6; k++) { const y = i * (s / n) + r() * (s / n); g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (r() - 0.5) * 6); g.stroke(); }
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, i * (s / n), s, 2); }
    } },
    { id: 'titik', name: 'Titik', tile: true, draw(g, s) {
      g.fillStyle = '#1b2036'; g.fillRect(0, 0, s, s); g.fillStyle = '#f472b6'; [[0.25, 0.25], [0.75, 0.75]].forEach(([x, y]) => { g.beginPath(); g.arc(x * s, y * s, s * 0.09, 0, 7); g.fill(); });
      g.fillStyle = '#38bdf8'; [[0.75, 0.25], [0.25, 0.75]].forEach(([x, y]) => { g.beginPath(); g.arc(x * s, y * s, s * 0.05, 0, 7); g.fill(); });
    } },
  ];

  const mk = (w, hh, draw) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hh)); draw(c.getContext('2d'), c.width, c.height); return c; };
  const TILE_M = 1.6; // ukuran 1 ubin preset di dunia (meter)
  const imgCache = new Map();
  const loadImg = (src) => imgCache.get(src) || new Promise((res, rej) => { const i = new Image(); i.onload = () => { imgCache.set(src, i); res(i); }; i.onerror = rej; i.src = src; });

  const compose = (name, cfg) => composeAt(DDRoom.size[name][0], DDRoom.size[name][1], cfg);
  async function composeAt(W, H, cfg) {
    const aspect = W / H;
    if (!cfg) return null;
    if (cfg.type === 'color') return { color: cfg.color || '#363d5a' };
    if (cfg.type === 'preset') {
      const pr = PRESETS.find((x) => x.id === cfg.preset); if (!pr) return null;
      if (pr.tile) return { canvas: mk(256, 256, (g, w) => pr.draw(g, w)), tile: [W / TILE_M, H / TILE_M] };
      const w = 1536; return { canvas: mk(w, w / aspect, (g, cw, ch) => pr.draw(g, cw, ch)) };
    }
    if (cfg.type === 'image' && cfg.image) {
      const img = await loadImg(cfg.image);
      if (cfg.mode === 'tile') {
        const rep = cfg.repeat || 4, tw = W / rep, th = tw * (img.height / img.width), s = 512 / Math.max(img.width, img.height);
        return { canvas: mk(img.width * s, img.height * s, (g, w, hh) => g.drawImage(img, 0, 0, w, hh)), tile: [rep, H / th] };
      }
      const w = Math.min(2048, 1536), ch = w / aspect, ia = img.width / img.height;
      let sw = img.width, sh = img.height, sx = 0, sy = 0;
      if (ia > aspect) { sw = img.height * aspect; sx = (img.width - sw) / 2; } else { sh = img.width / aspect; sy = (img.height - sh) / 2; }
      return { canvas: mk(w, ch, (g, cw, hh) => g.drawImage(img, sx, sy, sw, sh, 0, 0, cw, hh)) };
    }
    return null;
  }

  const room = {};
  // ruangan lain: wallpaper per dinding dalam (disimpan bersama data rumah)
  const WALLS = [['n', 'Dinding belakang'], ['w', 'Dinding kiri'], ['e', 'Dinding kanan'], ['s', 'Dinding depan'], ['*', 'Semua dinding']];
  let rsel = null, sel = 'back', saveT = 0;
  const wallsApi = () => (window.DDRoom && DDRoom.walls) || null;
  const roomWall = () => { const r = wallsApi() && DDRoom.walls.list().find((x) => x.id === rsel); return r ? (r.ws[sel === '*' ? 'n' : sel] || (sel === '*' ? Object.values(r.ws)[0] : null) || null) : null; };
  const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => store && store.set({ [KEY]: room }), 300); };
  let remote = null; // tampilan rumah host saat bertamu, tidak pernah disimpan
  const surfCfg = (name) => (remote ? remote.room : room)[name];
  async function applySurface(name) {
    if (!window.DDRoom) return;
    const cfg = surfCfg(name);
    let spec = null;
    try { spec = await compose(name, cfg); } catch { /* pakai bawaan */ }
    if (surfCfg(name) === cfg) DDRoom.set(name, spec);
  }
  const HKEY = 'roomH'; let roomH = 5, hT = 0, rcT = 0;
  const applyH = (v) => { roomH = v; if (window.DDRoom && DDRoom.height) { DDRoom.height(v); roomH = DDRoom.roomHeight; photoSync(); clearTimeout(rcT); rcT = setTimeout(applyAll, 250); } };
  ['dd:house-reset', 'dd:room-height'].forEach((ev) => addEventListener(ev, () => { roomH = DDRoom.roomHeight; photoSync(); clearTimeout(rcT); rcT = setTimeout(applyAll, 250); if (store) store.set({ [HKEY]: roomH }); }));
  const SKEY = 'sign'; let signT = 0, signText = '';
  // reset rumah: dekor ruang utama (wallpaper/lantai), foto dinding, dan papan nama ikut kembali ke bawaan
  addEventListener('dd:house-reset', () => {
    Object.keys(room).forEach((k) => delete room[k]); persist();
    photos = []; psel = null; photoSave(); photoSync();
    signText = ''; applySign(''); if (store) store.set({ [SKEY]: '' });
    if (window.DDRoom && DDRoom.photos) DDRoom.photos.select(null);
    rsel = null; sel = 'back'; drawPhotos(); draw();
  });
  const applySign = (t) => { if (window.DDRoom && DDRoom.sign) DDRoom.sign(t); };
  const applyAll = () => Promise.all(SURF.map(([n]) => applySurface(n)));

  const el = h('div', { class: 'cust dc' });
  const thumbs = new Map();
  function thumb(pr) {
    if (thumbs.has(pr.id)) return thumbs.get(pr.id);
    const c = document.createElement('canvas'); c.width = 120; c.height = 76; const g = c.getContext('2d');
    if (pr.tile) { const t = mk(64, 64, (tg, w) => pr.draw(tg, w)); g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, 120, 76); } else pr.draw(g, 120, 76);
    thumbs.set(pr.id, c); return c;
  }

  const AKEY = 'avatar'; let avT = 0, av = null;
  const avSave = () => { clearTimeout(avT); avT = setTimeout(() => store && store.set({ [AKEY]: av }), 300); };
  const SKINS = ['#ffe0c4', '#f5cba7', '#e0b08c', '#c98e66', '#a86b45', '#7b4a2e', '#553322', '#3b2418', '#9bd17e', '#8ec5ff', '#c4a7ff', '#b8bec9'];
  const COLORS = ['#111318', '#4b5563', '#9ca3af', '#f8fafc', '#dc2626', '#f97316', '#f59e0b', '#fde047', '#84cc16', '#16a34a', '#0d9488', '#06b6d4', '#3b82f6', '#1e3a8a', '#6366f1', '#7c3aed', '#c026d3', '#ec4899', '#f9a8d4', '#7c2d12', '#a16207', '#d6b48a', '#3a2a1c', '#2b3245'];
  // [judul tab, [kunci pilihan | [kunci warna, palet], ...]]
  const AVTABS = [
    ['Dasar', [['Jenis kelamin', 'gender'], ['Kepala', 'head'], ['Warna kulit', 'skin', SKINS]]],
    ['Rambut', [['Model rambut', 'hair'], ['Warna rambut', 'hairC', COLORS]]],
    ['Wajah', [['Mata', 'eyes'], ['Mulut', 'mouth'], ['Hiasan wajah', 'face']]],
    ['Atasan', [['Model atasan', 'outfit'], ['Warna atasan', 'top', COLORS], ['Motif', 'motif'], ['Warna motif', 'motifC', COLORS]]],
    ['Bawahan', [['Celana / rok', 'pants'], ['Warna bawahan', 'bottom', COLORS], ['Sepatu', 'shoes'], ['Warna sepatu', 'shoeC', COLORS]]],
    ['Kepala+', [['Topi', 'hatS'], ['Warna topi', 'hatC', COLORS], ['Kacamata', 'glassS'], ['Warna kacamata', 'glassC', COLORS]]],
    ['Aksesoris', [['Aksesoris', 'acc'], ['Warna aksesoris', 'accC', COLORS], ['Punggung', 'back'], ['Warna punggung', 'backC', COLORS]]],
  ];
  // editor tampilan karakter; dipakai untuk pemain (io ke DDRoom) dan karakter lain seperti pemandu kelas
  function avatarEditor(io) {
    let av = io.get(), avTab = 0, pvList = [], pvQueue = [], pvBusy = false, pvT = 0;
    // pratinjau dibuat satu per frame agar membuka tab tidak membuat game tersendat
    const pvStep = () => {
      const job = pvQueue.shift(); pvBusy = !!job;
      if (!job) return;
      const [img, cfg, key] = job;
      if (img.isConnected && window.DDRoom && DDRoom.avatarIcon) img.src = DDRoom.avatarIcon(cfg(), key);
      requestAnimationFrame(pvStep);
    };
    const pvRefresh = () => { pvQueue = pvList.slice(); if (!pvBusy) { pvBusy = true; requestAnimationFrame(pvStep); } };
    const withChoice = (k, v) => {
      const c = { ...av, [k]: v };
      if (k === 'gender' && !window.DDAvatar.options('hair', v).some(([id]) => id === c.hair)) c.hair = v === 'wanita' ? 'panjang' : 'pendek';
      return c;
    };
    const set = (k, v) => {
      av = window.DDAvatar.norm(withChoice(k, v)); io.set(av);
      clearTimeout(pvT); pvT = setTimeout(pvRefresh, 200);
    };
    const pick = (label, key, palette) => {
      if (palette) {
        const input = h('input', { type: 'color', value: av[key], oninput: () => { set(key, input.value); mark(); } });
        const sw = palette.map((c) => h('button', { class: 'av-sw', title: c, style: { background: c }, onclick: () => { set(key, c); input.value = c; mark(); } }));
        const mark = () => sw.forEach((b, i) => b.classList.toggle('sel', palette[i] === av[key]));
        mark();
        return [h('div', { class: 'av-t' }, label), h('div', { class: 'av-row' }, ...sw, input)];
      }
      const opts = key === 'gender' ? [['pria', 'Pria'], ['wanita', 'Wanita']] : window.DDAvatar.options(key, av.gender);
      const multi = key === 'acc', A = window.DDAvatar;
      const isOn = (v) => multi ? (v === 'none' ? av.acc === 'none' : A.accList(av.acc).includes(v)) : av[key] === v;
      const title = () => label + ' (' + opts.length + ')' + (multi ? ' · bisa ditumpuk, dipakai ' + A.accList(av.acc).length + '/' + A.ACC_MAX : '');
      const head = h('div', { class: 'av-t' }, title());
      const btns = opts.map(([v, t]) => {
        const img = h('img', { class: 'av-pv', alt: '' });
        pvList.push([img, () => withChoice(key, v), key]);
        return h('button', { class: 'av-opt' + (isOn(v) ? ' on' : ''), onclick: () => {
          set(key, multi ? A.toggleAcc(av.acc, v) : v);
          btns.forEach((b, i) => b.classList.toggle('on', isOn(opts[i][0]))); head.textContent = title();
        } }, img, h('span', {}, t));
      });
      return [head, h('div', { class: 'av-row' }, ...btns)];
    };
    const root = h('div', { class: 'dc-avatar' });
    const fill = () => {
      const tabs = AVTABS.map(([name], i) => h('button', { class: i === avTab ? 'on' : '', onclick: () => { avTab = i; fill(); } }, name));
      pvList = [];
      root.replaceChildren(h('div', { class: 'av-row av-tabs' }, ...tabs), ...AVTABS[avTab][1].flatMap((a) => pick(...a)));
      pvRefresh();
    };
    fill();
    return root;
  }
  function playerBox() {
    if (!window.DDRoom || !DDRoom.player) return h('div');
    return avatarEditor({ get: () => DDRoom.playerCfg, set: (c) => { DDRoom.player(c); av = DDRoom.playerCfg; avSave(); } });
  }
  window.DDPlayerUI = playerBox;
  window.DDAvatarUI = avatarEditor;

  function draw() {
    el.textContent = '';
    if (window.DDRoom && DDRoom.edit) el.append(h('div', { class: 'dc-row' }, h('button', { class: 'on', onclick: () => DDRoom.edit.start() }, ...DDIcon.label('wrench', 'Edit tata letak ruangan')), h('span', { class: 'muted' }, 'Pindah/putar objek, tambah meja, kursi, sofa, rak, karpet')), h('div', { class: 'dc-row' }, h('button', { class: 'on', onclick: () => DDRoom.house.open() }, ...DDIcon.label('house', 'Atur rumah')), h('span', { class: 'muted' }, 'Mode bangun (X), atap, dinding luar, pintu')));
    if (window.DDRoom && DDRoom.playerEdit) el.append(h('div', { class: 'dc-row' }, h('button', { class: 'on', onclick: () => DDRoom.playerEdit.start() }, ...DDIcon.label('user', 'Edit pemain')), h('span', { class: 'muted' }, 'Ubah tampilan karakter dengan pratinjau langsung')));
    if (window.DDRoom && DDRoom.catEdit) el.append(h('div', { class: 'dc-row' }, h('button', { class: 'on', onclick: () => DDRoom.catEdit.start() }, ...DDIcon.label('user', 'Dandani kucing')), h('span', { class: 'muted' }, 'Motif & warna bulu, bentuk badan, telinga, ekor, mata, topi, baju, sayap')));
    const sign = h('input', { type: 'text', maxlength: 28, placeholder: 'My Dev Desk', value: signText, oninput: () => { signText = sign.value; applySign(signText); clearTimeout(signT); signT = setTimeout(() => store && store.set({ [SKEY]: signText }), 300); } });
    el.append(h('div', { class: 'dc-row' }, h('label', { class: 'dc-color' }, 'Teks neon di dinding', sign)));
    if (window.DDRoom && DDRoom.height) {
      const hv = h('span', { class: 'muted' }, roomH.toFixed(1) + ' m');
      const hr = h('input', { type: 'range', min: 4, max: 10, step: 0.5, value: roomH, oninput: () => { hv.textContent = (+hr.value).toFixed(1) + ' m'; applyH(+hr.value); clearTimeout(hT); hT = setTimeout(() => store && store.set({ [HKEY]: roomH }), 300); } });
      el.append(h('div', { class: 'dc-row' }, h('label', { class: 'dc-color' }, 'Tinggi ruang utama', hr, hv), h('span', { class: 'muted' }, 'Ruangan lain: Atur rumah')));
    }
    const wl = wallsApi() ? DDRoom.walls.list() : [];
    if (rsel && !wl.some((x) => x.id === rsel)) { rsel = null; sel = 'back'; }
    if (wl.length) {
      const rs = h('select', { onchange: () => { rsel = rs.value || null; sel = rsel ? '*' : 'back'; draw(); if (!rsel) DDRoom.look(sel); } }, h('option', { value: '' }, 'Ruang utama'), ...wl.map((x) => h('option', { value: x.id }, x.name)));
      rs.value = rsel || '';
      el.append(h('div', { class: 'dc-row' }, h('label', { class: 'dc-color' }, 'Ruangan', rs), h('span', { class: 'muted' }, 'Pilih ruangan untuk mengganti dinding dalamnya')));
    }
    const SL = rsel ? WALLS : SURF;
    const cfg = (rsel ? roomWall() : room[sel]) || null, name = SL.find((s) => s[0] === sel)[1];
    el.append(h('div', { class: 'dc-surf' }, ...SL.map(([id, label]) => h('button', { class: id === sel ? 'on' : '', onclick: () => { sel = id; draw(); if (!rsel) DDRoom.look(id); } }, label))));
    el.append(h('h4', {}, 'Wallpaper — ' + name));
    const grid = h('div', { class: 'dc-grid' });
    grid.append(h('button', { class: 'dc-p' + (!cfg ? ' on' : ''), onclick: () => set(null) }, h('div', { class: 'dc-def' }, 'Bawaan'), h('span', {}, 'Bawaan')));
    PRESETS.forEach((pr) => {
      const c = document.createElement('canvas'); c.width = 120; c.height = 76; c.getContext('2d').drawImage(thumb(pr), 0, 0);
      grid.append(h('button', { class: 'dc-p' + (cfg && cfg.type === 'preset' && cfg.preset === pr.id ? ' on' : ''), onclick: () => set({ type: 'preset', preset: pr.id }) }, c, h('span', {}, pr.name)));
    });
    el.append(grid);

    const file = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: () => pick(file.files[0]) });
    const color = h('input', { type: 'color', value: cfg && cfg.type === 'color' ? cfg.color : '#363d5a', oninput: () => set({ type: 'color', color: color.value }, true) });
    el.append(h('div', { class: 'dc-row' }, h('button', { onclick: () => file.click() }, ...DDIcon.label('image', 'Upload gambar')), h('label', { class: 'dc-color' }, 'Warna polos', color), file));
    if (cfg && cfg.type === 'image') {
      const rep = h('input', { type: 'range', min: 1, max: 10, step: 1, value: cfg.repeat || 4, disabled: cfg.mode !== 'tile', oninput: () => { cfg.repeat = +rep.value; set(cfg, true); } });
      el.append(h('div', { class: 'dc-row' },
        h('button', { class: cfg.mode !== 'tile' ? 'on' : '', onclick: () => { cfg.mode = 'cover'; set(cfg); } }, 'Penuhi dinding'),
        h('button', { class: cfg.mode === 'tile' ? 'on' : '', onclick: () => { cfg.mode = 'tile'; set(cfg); } }, 'Ubin berulang'), cfg.mode === 'tile' ? h('label', { class: 'dc-color' }, 'Jumlah', rep) : ''));
    }
    el.append(h('p', { class: 'muted dc-note' }, 'Perubahan langsung terlihat di ruangan dan tersimpan otomatis. Lantai sebagian tertutup karpet. Foto di dinding diatur lewat mode Edit ruangan (tombol Foto di dinding).'));
    drawPhotos();
  }

  /* ---------- foto & pigura ---------- */
  const PKEY = 'photos', MAXP = 24;
  const FRAMES = [['hitam', 'Hitam'], ['kayu', 'Kayu'], ['putih', 'Putih'], ['emas', 'Emas'], ['tanpa', 'Tanpa']];
  let photos = [], psel = null, ptT = 0, placing = false;
  const photoSave = () => {
    clearTimeout(ptT);
    ptT = setTimeout(() => store && Promise.resolve(store.set({ [PKEY]: photos })).catch(() => App.toast('Penyimpanan penuh, foto tidak tersimpan')), 300);
  };
  const photoSync = () => { if (window.DDRoom && DDRoom.photos) DDRoom.photos.sync(remote ? remote.photos : photos); };

  // hanya gambar data URL: kiriman host tidak boleh membuat tamu memuat alamat luar
  const isImg = (s) => typeof s === 'string' && s.startsWith('data:image/');
  window.DDDecor = {
    composeWall: (cfg, W, H) => composeAt(W, H, cfg),
    data: () => ({ room, photos, h: window.DDRoom ? DDRoom.roomHeight : roomH, sign: signText }),
    apply(v) {
      remote = remote || { room: { ...room }, photos: [] };
      if (typeof v.sign === 'string') applySign(v.sign);
      if (v.room) remote.room = Object.fromEntries(Object.entries(v.room).filter(([, c]) => c && (c.type !== 'image' || isImg(c.image))));
      if (Array.isArray(v.photos)) remote.photos = v.photos.filter((p) => p && isImg(p.img)).slice(0, MAXP);
      if (typeof v.h === 'number') DDRoom.height(v.h);
      photoSync(); applyAll();
    },
    restore() {
      if (!remote) return;
      remote = null;
      DDRoom.height(roomH); applySign(signText); photoSync(); applyAll();
    },
  };
  const photoBox = h('div', { class: 'dc-photos' });

  function drawPhotos() {
    photoBox.textContent = '';
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onchange: () => { importPhotos([...file.files]); file.value = ''; } });
    photoBox.append(h('h4', {}, 'Foto di dinding'),
      h('div', { class: 'dc-row' }, h('button', { onclick: () => file.click() }, ...DDIcon.label('camera', 'Impor foto')), file, h('span', { class: 'muted' }, photos.length + '/' + MAXP)));
    if (placing) photoBox.append(h('p', { class: 'dc-note' }, 'Gerakkan mouse ke dinding lalu klik untuk memasang. Esc untuk batal.'));
    if (photos.length) {
      const strip = h('div', { class: 'dc-strip' });
      photos.forEach((p) => strip.append(h('img', { src: p.img, class: p.id === psel ? 'on' : '', onclick: () => choose(p.id) })));
      photoBox.append(strip);
    } else photoBox.append(h('p', { class: 'muted dc-note' }, 'Belum ada foto. Impor gambar dari komputermu, lalu klik dinding untuk memasangnya.'));
    const p = photos.find((x) => x.id === psel);
    if (p) {
      const sz = h('input', { type: 'range', min: 0.5, max: 3, step: 0.05, value: p.w, oninput: () => { p.w = +sz.value; photoSync(); photoSave(); } });
      photoBox.append(
        h('div', { class: 'dc-row' }, h('label', { class: 'dc-color' }, 'Ukuran', sz)),
        h('div', { class: 'dc-row' }, ...FRAMES.map(([id, label]) => h('button', { class: (p.frame || 'hitam') === id ? 'on' : '', onclick: () => { p.frame = id; photoSync(); photoSave(); drawPhotos(); } }, label))),
        h('div', { class: 'dc-row' },
          h('button', { onclick: () => startPlace(p) }, 'Pindahkan'),
          h('button', { onclick: () => { photos = photos.filter((x) => x.id !== p.id); psel = null; photoSync(); DDRoom.photos.select(null); photoSave(); drawPhotos(); } }, ...DDIcon.label('trash', 'Hapus'))),
        h('p', { class: 'muted dc-note' }, 'Kamu juga bisa menyeret bingkai langsung di dinding.'));
    }
  }

  function choose(id) { psel = id; DDRoom.photos.select(id); const p = photos.find((x) => x.id === id); if (p) DDRoom.look(p.wall); drawPhotos(); }

  function startPlace(p) {
    placing = true; drawPhotos();
    DDRoom.photos.place({ id: p.id, img: p.img, ar: p.ar, w: p.w, frame: p.frame || 'hitam' }, (pos) => {
      placing = false;
      if (pos) { Object.assign(p, { wall: pos.wall, u: pos.u, y: pos.y }); }
      photoSync(); photoSave(); drawPhotos();
    });
  }

  function readPhoto(f) {
    return new Promise((res) => {
      const fr = new FileReader();
      fr.onerror = () => res(null);
      fr.onload = () => {
        const i = new Image();
        i.onload = () => {
          const k = Math.min(1, 1024 / Math.max(i.width, i.height));
          const c = mk(i.width * k, i.height * k, (g, w, hh) => g.drawImage(i, 0, 0, w, hh));
          res({ img: c.toDataURL('image/jpeg', 0.8), ar: c.height / c.width });
        };
        i.onerror = () => res(null);
        i.src = fr.result;
      };
      fr.readAsDataURL(f);
    });
  }

  async function importPhotos(files) {
    const room_ = MAXP - photos.length;
    if (!files.length) return;
    if (room_ <= 0) { App.toast('Maksimal ' + MAXP + ' foto'); return; }
    let last = null;
    for (const f of files.slice(0, room_)) {
      const r = await readPhoto(f);
      if (!r) { App.toast('Gambar tidak bisa dibuka: ' + f.name); continue; }
      const w = r.ar > 1.4 ? 1.1 : r.ar < 0.7 ? 1 : 1.4;
      last = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), img: r.img, ar: r.ar, w, frame: 'hitam', wall: 'back', u: 0, y: 2.3 };
      photos.push(last);
    }
    if (!last) return;
    psel = last.id; photoSync(); photoSave();
    startPlace(last);
  }


  async function set(cfg, keepUi) {
    if (rsel) {
      DDRoom.walls.set(rsel, sel === '*' ? ['n', 's', 'w', 'e'] : [sel], cfg && { ...cfg });
      if (!keepUi) draw();
      return;
    }
    if (cfg) room[sel] = cfg; else delete room[sel];
    await applySurface(sel); persist();
    if (!keepUi) draw();
  }

  function pick(f) {
    if (!f) return;
    const fr = new FileReader();
    fr.onload = () => {
      const i = new Image();
      i.onload = () => {
        const k = Math.min(1, (rsel ? 1024 : 1600) / Math.max(i.width, i.height));
        const c = mk(i.width * k, i.height * k, (g, w, hh) => g.drawImage(i, 0, 0, w, hh));
        set({ type: 'image', image: c.toDataURL('image/jpeg', rsel ? 0.75 : 0.82), mode: 'cover', repeat: 4 });
      };
      i.onerror = () => App.toast('Gambar tidak bisa dibuka');
      i.src = fr.result;
    };
    fr.readAsDataURL(f);
  }

  const mount = () => document.getElementById('panel').append(el);
  mount();

  const boot = async () => {
    if (DDRoom.walls) DDRoom.walls.refresh();
    DDRoom.edit.mountPhotos(photoBox);
    DDRoom.photos.onPick((id) => { psel = id; drawPhotos(); });
    DDRoom.photos.onMove((id, s) => { const p = photos.find((x) => x.id === id); if (p) { Object.assign(p, { wall: s.wall, u: s.u, y: s.y }); photoSave(); } });
    if (!store) return;
    const r = await store.get(KEY);
    Object.assign(room, r[KEY] || {});
    const hr0 = await store.get(HKEY); if (typeof hr0[HKEY] === 'number') { roomH = hr0[HKEY]; if (DDRoom.height) { DDRoom.height(roomH); roomH = DDRoom.roomHeight; } }
    applyAll();
    const ar = await store.get(AKEY); if (ar[AKEY] && typeof ar[AKEY] === 'object' && DDRoom.player) { DDRoom.player(ar[AKEY]); av = DDRoom.playerCfg; }
    const sr = await store.get(SKEY); signText = typeof sr[SKEY] === 'string' ? sr[SKEY] : ''; applySign(signText);
    const pr = await store.get(PKEY);
    photos = Array.isArray(pr[PKEY]) ? pr[PKEY] : [];
    photoSync();
  };
  if (window.DDRoom) boot(); else addEventListener('dd:room', boot, { once: true });

  window.DDPanels = window.DDPanels || {};
  window.DDPanels.decor = {
    el, side: true, live: true,
    show() { el.classList.add('on'); draw(); if (window.DDRoom && !rsel) DDRoom.look(sel); },
    hide() { el.classList.remove('on'); },
  };
})();

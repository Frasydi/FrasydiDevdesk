/* DevDesk 3D office: ruangan kantor developer, tiap fitur = satu objek. */
(() => {
  const T = THREE;
  const $ = (id) => document.getElementById(id);
  const canvas = $('gl'), panel = $('panel'), tip = $('tip'), hint = $('hint');
  const KEY = 'dd3d';
  const GROUP_COLOR = { Network: '#38bdf8', Page: '#a78bfa', QA: '#fb923c', Sistem: '#9ca3af', Koding: '#34d399', Ruangan: '#f472b6', Musik: '#1ed760' };
  const CUSTOM = { pc1: { title: 'Komputer', group: 'Koding' }, decor: { title: 'Dekorasi Ruangan', group: 'Ruangan' }, spotify: { title: 'Spotify & Lirik', group: 'Musik' } };
  const DESKTOP = !!window.dd;
  const TOUCH = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const store = typeof chrome !== 'undefined' && chrome.storage ? chrome.storage.local : null;

  let flat = false, renderer, visiting = false;
  const appHeader = document.querySelector('header'); // di ruangan 3D isinya tampil di HP, di tampilan biasa jadi bar atas
  const setFlat = (f) => {
    flat = f;
    if (f) document.body.insertBefore(appHeader, $('msg'));
    dispatchEvent(new CustomEvent('dd:flat'));
    document.body.classList.remove('locked');
    if (document.pointerLockElement) document.exitPointerLock();
    document.body.classList.toggle('flat', f);
    $('mode3d').textContent = f ? 'Masuk ke ruangan 3D' : 'Tampilan biasa';
    SFX.ambient(!f);
    if (f) { if (typeof App !== 'undefined' && App.cur) App.open(App.cur.id); }
    else { panel.classList.remove('show', 'in'); mode = 'free'; cur = null; tw = null; hint.style.opacity = 1; resize(); }
  };
  let mode = 'free', cur = null, tw = null; // free | busy | open
  // dibuat paling awal: saat panel terbuka, pendengar tombolnya harus mendahului pintasan ruangan
  const gplat = window.DDGcal.platform();
  let s3d = null; // panggung 3D untuk TV, rak buku, Spotify, dan kalender
  const wall = window.DDWall.create({
    redraw: () => s3d && s3d.redraw(),
    gcal: window.DDGcal.create({ ...gplat, store }), redirectHint: gplat.redirectHint, guest: () => visiting,
    onOpen: () => { keys.clear(); p.vx = p.vz = 0; setHover(null); if (document.pointerLockElement) document.exitPointerLock(); },
    onSave: () => saveLayout(), changed: () => { idleDrawn = false; },
  });
  const boards = window.DDBoards.create({
    store, wall, guest: () => visiting, changed: () => { idleDrawn = false; },
    http: (url, opts) => fetch(url, opts), gh: window.dd && window.dd.gh ? (path) => window.dd.gh(path) : null,
  });

  const Perf = window.DDPerf;
  let scaler, pr = 1, idleDrawn = false;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' }); }
  catch (e) { setFlat(true); $('mode3d').style.display = 'none'; return; }
  const gfx = window.DDGfx.create(renderer.getContext(), () => applyGfx());
  const post = window.DDPost.create(T, renderer), phonePost = window.DDPost.create(T, renderer); // phonePost: kamera HP
  let hd = null; // gaya grafis HD (hd.js), dibuat setelah langit & matahari
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    console.error('Shader gagal:', gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
    post.disable(); phonePost.disable();
    if (hd && hd.active) { hd.fail(); gfx.forceCartoon(); }
  };
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;

  const scene = new T.Scene();
  scene.background = new T.Color(0x0b0d14);
  scene.fog = new T.Fog(0x2a2545, 24, 60);
  // far 200: cukup untuk gedung kota dan kubah langit, tapi tetap membuang yang lebih jauh
  const camera = new T.PerspectiveCamera(72, 1, 0.05, 200);
  s3d = window.DDScreen.create({ T, canvas, camera });
  const lights = Perf.createLightPool(T, scene, gfx.cfg.lights);
  const hdfx = window.DDHdFx.create(T, scene);

  // bentuk HD ditentukan saat dimuat (lihat hdgeo.js); null = gaya Kartun
  const HDM = window.DDGeo && window.DDGeo.active ? window.DDHdModels : null;

  /* ---------- helpers ---------- */
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.65, metalness: 0.1 }, o));
  const glow = (c, k = 1) => mat(0x000000, { emissive: c, emissiveIntensity: k });
  const mesh = (geo, m, p, parent) => { const o = new T.Mesh(geo, m); if (p) o.position.set(p[0], p[1], p[2]); o.castShadow = o.receiveShadow = true; if (parent) parent.add(o); return o; };
  const bx = (w, h, d, m, p, par) => mesh(new T.BoxGeometry(w, h, d), m, p, par);
  const cy = (rt, rb, h, m, p, par, seg = 28) => mesh(new T.CylinderGeometry(rt, rb, h, seg), m, p, par);
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = gfx.cfg.aniso; return t;
  };
  const roundRect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  const screenTex = (title, accent, kind) => canvasTex(512, 320, (g) => {
    g.fillStyle = '#0f1117'; g.fillRect(0, 0, 512, 320);
    g.fillStyle = accent; g.fillRect(0, 0, 512, 34);
    g.fillStyle = '#fff'; g.font = 'bold 18px Segoe UI, sans-serif'; g.fillText(title, 14, 23);
    g.fillStyle = '#161923'; g.fillRect(0, 34, 110, 286);
    for (let i = 0; i < 9; i++) { g.fillStyle = i === 2 ? accent : '#2a3040'; g.fillRect(12, 50 + i * 28, 86, 14); }
    if (kind === 'bars') for (let i = 0; i < 14; i++) { const h = 30 + ((i * 53) % 140); g.fillStyle = i % 5 === 2 ? '#fbbf24' : accent; g.fillRect(130 + i * 26, 300 - h, 16, h); }
    else if (kind === 'diff') for (let i = 0; i < 11; i++) { g.fillStyle = i % 4 === 1 ? 'rgba(248,113,113,.55)' : i % 4 === 3 ? 'rgba(52,211,153,.55)' : '#1f2331'; g.fillRect(126, 52 + i * 24, 370, 18); }
    else for (let i = 0; i < 10; i++) { g.fillStyle = ['#34d399', '#fbbf24', '#38bdf8', '#c084fc'][i % 4]; g.fillRect(126, 54 + i * 25, 40, 14); g.fillStyle = '#3a4258'; g.fillRect(176, 54 + i * 25, 60 + ((i * 97) % 220), 14); }
  });
  const screenMat = (title, accent, kind) => new T.MeshBasicMaterial({ map: screenTex(title, accent, kind), toneMapped: false });

  function monitor(w, h, title, accent, kind) {
    const g = new T.Group(), dark = mat(0x1a1c25, { roughness: 0.4 }), metal = mat(0x2c303c, { metalness: 0.6, roughness: 0.4 });
    bx(w + 0.14, h + 0.14, 0.08, dark, [0, 0, 0], g);
    const s = new T.Mesh(new T.PlaneGeometry(w, h), screenMat(title, accent, kind)); s.position.z = 0.045; g.add(s);
    cy(0.06, 0.08, 0.5 + 0.0, metal, [0, -h / 2 - 0.25, -0.05], g);
    cy(0.38, 0.42, 0.04, metal, [0, -h / 2 - 0.5, 0.05], g);
    return g;
  }

  /* ---------- ruangan ---------- */
  const floorTex = canvasTex(256, 256, (g) => { g.fillStyle = '#242938'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#2a3042'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128); });
  floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping; floorTex.repeat.set(8, 6);
  const floorMat = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.85 });
  floorMat.userData.hdBump = 'tile';
  const floor = new T.Mesh(new T.PlaneGeometry(16, 12), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0); floor.receiveShadow = true; scene.add(floor);

  let ROOMH = 5;
  // data rumah: daftar ruangan (kotak sejajar sumbu), pintu yang bisa dilewati, dan area halaman
  const rooms = [{ id: 'r0', main: true, name: 'Ruang kerja', x0: -8, x1: 8, z0: -6, z1: 6, h: ROOMH }];
  const DOORS = [];
  const SIDES = ['n', 's', 'w', 'e'], OPP = { n: 's', s: 'n', w: 'e', e: 'w' };
  const inR = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
  // inRoom/walkable hanya menghitung lantai dasar; ruangan on (lantai atas) dicari lewat inUpper/roomAt
  const inRoom = (x, z) => rooms.some((r) => !r.on && inR(r, x, z));
  const inUpper = (x, z) => !!p.up && rooms.some((r) => r.on === p.up && inR(r, x, z));
  // y0 kosong = lantai yang sedang dipijak pemain; angka = lantai dengan tinggi dasar itu
  function roomAt(x, z, y0) {
    if (y0 === undefined) { const c = p.up && rooms.find((o) => o.on === p.up && inR(o, x, z)); if (c) return c; y0 = 0; }
    let b = rooms[0], bd = Infinity;
    for (const r of rooms) {
      if (Math.abs((r.y0 || 0) - y0) > 0.05) continue;
      if (inR(r, x, z)) return r;
      const d = Math.hypot(Math.min(r.x1, Math.max(r.x0, x)) - x, Math.min(r.z1, Math.max(r.z0, z)) - z);
      if (d < bd) { bd = d; b = r; }
    }
    return b;
  }
  const rndPt = (r) => [r.x0 + 1.2 + Math.random() * (r.x1 - r.x0 - 2.4), r.z0 + 1.2 + Math.random() * (r.z1 - r.z0 - 2.4)];
  function walkable(x, z, ignoreDoors) {
    for (const r of rooms) if (!r.on && inR(r, x, z, r.open ? 0 : -0.5)) return true;
    for (const d of DOORS) if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1 && (ignoreDoors || !d.e || d.e.dAmt === undefined || d.e.dAmt > 0.5)) return true;
    if (Math.abs(x) > 60 || Math.abs(z) > 105) return false;
    for (const r of rooms) if (!r.open && !r.on && inR(r, x, z, 0.45)) return false;
    return true;
  }
  const WALL_C = 0x363d5a;
  const wallMats = { back: mat(WALL_C, { roughness: 0.95 }), left: mat(WALL_C, { roughness: 0.95 }), right: mat(WALL_C, { roughness: 0.95 }) };
  Object.values(wallMats).forEach((m) => { m.userData.hdBump = 'plaster'; });
  const base = mat(0x1a1d2b);
  bx(16, 0.18, 0.1, base, [0, 0.09, -5.95], scene); bx(0.1, 0.18, 12, base, [-7.95, 0.09, 0], scene); bx(0.1, 0.18, 12, base, [7.95, 0.09, 0], scene);

  // karpet dan penanda lantai kini perabot biasa (lihat NEW_FURN), bisa dipindah/dihapus di mode edit

  // neon sign
  const neonC = document.createElement('canvas'); neonC.width = 768; neonC.height = 160;
  const neonTex = new T.CanvasTexture(neonC); neonTex.colorSpace = T.SRGBColorSpace; neonTex.anisotropy = 4;
  const drawNeon = (txt) => {
    const g = neonC.getContext('2d'); g.clearRect(0, 0, 768, 160); let sz = 72;
    do { g.font = '800 ' + sz + 'px Consolas, monospace'; sz -= 4; } while (g.measureText(txt).width > 720 && sz > 20);
    g.textAlign = 'center'; g.shadowColor = '#38bdf8'; g.shadowBlur = 28; g.fillStyle = '#c7f0ff'; for (let i = 0; i < 3; i++) g.fillText(txt, 384, 106);
    neonTex.needsUpdate = true;
  };
  drawNeon('My Dev Desk');
  const neon = new T.Mesh(new T.PlaneGeometry(4.4, 0.9), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, map: neonTex }));
  neon.position.set(0, 4.15, -5.95); scene.add(neon);

  // bentuk benda bawaan (versi Kartun & HD) ada di workitems.js
  const work = window.DDWork.create(T, { hd: !!HDM, geo: window.DDGeo, perf: Perf, canvasTex });
  const putWork = (id, x, y, z, ry = 0, opts) => {
    const o = work.build(id, opts);
    o.g.position.set(x, y, z); o.g.rotation.y = ry;
    return o;
  };
  const legm = mat(0x23262f, { metalness: 0.5, roughness: 0.4 }), wood = mat(0x8a6040, { roughness: 0.55 });
  // meja utama
  const desk = putWork('desk', 0, 0, -3.9).g; scene.add(desk);
  const lampLight = lights.add(new T.PointLight(0xffd6a0, 5, 7)); lampLight.position.set(-1.9, 2.0, -0.7); desk.add(lampLight);
  // kursi
  const makeChair = () => work.build('chair').g;
  const chair = makeChair(); chair.position.set(0.2, 0, -2.2); chair.rotation.y = 0.25; scene.add(chair);

  // dekorasi tanaman
  const plant = (x, z, s = 1) => {
    const g = putWork('plant', x, 0, z).g; g.scale.setScalar(s);
    scene.add(g); return g;
  };
  const plant1 = plant(-7.2, -5.2, 1.2), plant2 = plant(3.0, 4.8, 0.9);

  /* ---------- objek fitur ---------- */
  const items = [], pickables = [];
  const viewOf = (id) => (typeof App !== 'undefined' ? App.views : []).find((x) => x.id === id);
  const titleOf = (id) => (CUSTOM[id] ? CUSTOM[id].title : viewOf(id) ? viewOf(id).title : id);
  const groupOf = (id) => (CUSTOM[id] ? CUSTOM[id].group : viewOf(id) ? viewOf(id).group : 'Network');

  function reg(id, g, face, dist, title) {
    scene.add(g); g.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(g), c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
    const color = GROUP_COLOR[groupOf(id)] || '#7c8cff';
    const it = { id, g, color, title: title || titleOf(id), group: groupOf(id), hl: 0, hlT: 0, mats: [], s0: g.scale.x,
      focus: { tx: c.x, ty: Math.max(c.y, 1), tz: c.z, az: face, pol: 1.4, r: dist || size.length() * 1.1 + 1.4 } };
    g.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.item = it; pickables.push(o);
      const m = o.material;
      if (m.emissive) it.mats.push({ m, e0: m.emissive.clone() }); else if (m.color) it.mats.push({ m, basic: true });
    });
    const label = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true, toneMapped: false, map: canvasTex(640, 110, (gx, w, h) => {
      gx.fillStyle = 'rgba(15,17,23,.82)'; roundRect(gx, 4, 4, w - 8, h - 8, 26); gx.fill(); gx.lineWidth = 5; gx.strokeStyle = color; gx.stroke();
      gx.fillStyle = '#fff'; gx.font = '600 44px Segoe UI, sans-serif'; gx.textAlign = 'center'; gx.textBaseline = 'middle';
      let t = it.title; while (gx.measureText(t).width > w - 60) t = t.slice(0, -2);
      gx.fillText(t, w / 2, h / 2 + 2);
    }) }));
    label.renderOrder = 10; label.scale.set(1.75, 0.3, 1); label.position.set(c.x, box.max.y + 0.4, c.z); label.userData.base = label.position.y;
    scene.add(label); it.label = label; items.push(it);
    return it;
  }

  // --- Network: objek unik di meja utama dan lantai (bukan komputer) ---
  reg('watcher', putWork('watcher', -1.7, 1.0, -4.5).g, 0, 3);
  reg('diff', putWork('diff', 1.9, 0, 11.35, Math.PI).g, Math.PI, 3.4);
  reg('perf', putWork('perf', 1.7, 1.0, -4.5).g, 0, 3);
  const globe = putWork('observatory', -2.2, 1.0, -3.3, 0, { rnd });
  const gsph = globe.globe; reg('observatory', globe.g, 0.3, 2.6);
  reg('replay', putWork('replay', 2.2, 1.0, -3.3, -0.35, { screen: screenMat('Replay Lab', '#c084fc', 'lines') }).g, -0.35, 2.4);
  reg('explorer', putWork('explorer', 3.9, 0, -4.85).g, 0, 3.2);

  // --- Page ---
  const rack = putWork('state', 7.5, 0, 7.7, -Math.PI / 2, { rnd }), leds = rack.leds;
  reg('state', rack.g, -Math.PI / 2, 3.6);
  const shelf = putWork('stack', 7.7, 0, 2.4, -Math.PI / 2).g;
  reg('stack', shelf, -Math.PI / 2, 4.4, 'Perpustakaan');
  // rak kosong sampai ada buku; punggung buku ditambahkan bookSync
  const stackBooks = new T.Group(); shelf.add(stackBooks);
  reg('security', putWork('security', 5.6, 0, -5.2).g, 0, 2.8);

  const domO = putWork('dom', 4.0, 0, 11.35), slabs = domO.slabs;
  reg('dom', domO.g, Math.PI, 3.0);
  const alarm = putWork('errors', 6.8, 0, 11.3), dome = alarm.dome, beam = alarm.beam;
  const alarmLight = lights.add(new T.PointLight(0xff3030, 4, 5)); alarmLight.position.set(0, 1.2, 0); alarm.g.add(alarmLight);
  reg('errors', alarm.g, Math.PI, 2.8);
  reg('nav', putWork('nav', 7.96, 3.1, 10.75, -Math.PI / 2).g, -Math.PI / 2, 3.6);

  // --- QA ---
  // monitor perekam klik di meja kecil, di ruang kerja
  const rec = putWork('recorder', 7.05, 0, 9.8, -Math.PI / 2), recLed = rec.led;
  reg('recorder', rec.g, -Math.PI / 2, 2.8);
  const chaosO = putWork('chaos', 5.3, 0, 11.35, 0, { rnd }), knot = chaosO.knot, sparks = chaosO.sparks;
  reg('chaos', chaosO.g, Math.PI, 3.0);

  // --- Koding (hanya aplikasi desktop): satu komputer di tengah meja utama ---
  let spinVinyl = null, lyrWall = null, pcSnap = null, pcRemote = null, pcLive = 0;
  if (DESKTOP) {

    const pc = putWork('pc1', 0, 1.0, -4.1), ws = pc.g, wm = pc.monitor; ws.scale.setScalar(1.65);
    const wsScr = new T.Mesh(new T.PlaneGeometry(1.07, 0.62), new T.MeshBasicMaterial({ toneMapped: false, map: canvasTex(512, 296, (g, w, h) => {
      g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h); g.fillStyle = '#12192b'; g.fillRect(0, 0, 90, h);
      g.font = '15px Consolas, monospace'; const cl = ['#34d399', '#38bdf8', '#fbbf24', '#c084fc', '#f472b6'];
      for (let i = 0; i < 12; i++) { g.fillStyle = cl[i % 5]; g.fillRect(110 + (i % 3) * 26, 24 + i * 19, 40 + ((i * 53) % 190), 8); }
      g.fillStyle = '#1b2438'; g.fillRect(90, h - 74, w - 90, 74); g.fillStyle = '#34d399'; g.fillText('$ npm start', 104, h - 40); g.fillText('> _', 104, h - 18);
      g.fillStyle = '#e6e8ee'; g.font = '600 26px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText('Komputer', 300, 170);
    }) }));
    wsScr.position.z = 0.03; wm.add(wsScr);
    // layar komputer menampilkan tangkapan terakhir dari apa yang sedang dikerjakan (diambil saat panel ditutup)
    const sCv = document.createElement('canvas'); sCv.width = 512; sCv.height = 296;
    const sTex = new T.CanvasTexture(sCv); sTex.colorSpace = T.SRGBColorSpace; sTex.anisotropy = 4;
    let busy = false, snapped = false;
    const defTex = wsScr.material.map;
    const rCv = document.createElement('canvas'); rCv.width = 512; rCv.height = 296;
    const rTex = new T.CanvasTexture(rCv); rTex.colorSpace = T.SRGBColorSpace; rTex.anisotropy = 4;
    pcSnap = async () => {
      if (busy || !window.dd || !dd.capture) return; busy = true;
      try {
        const url = await dd.capture(); if (!url) return;
        const im = new Image(); im.src = url; await im.decode();
        const g = sCv.getContext('2d'), k = Math.max(512 / im.width, 296 / im.height), w = im.width * k, h = im.height * k;
        g.drawImage(im, (512 - w) / 2, (296 - h) / 2, w, h);
        if (inH && !visiting) screenHooks.send(sCv.toDataURL('image/jpeg', 0.55));
        g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 0; y < 296; y += 3) g.fillRect(0, y, 512, 1);
        snapped = true;
        if (!visiting) { sTex.needsUpdate = true; wsScr.material.map = sTex; wsScr.material.needsUpdate = true; idleDrawn = false; }
      } catch (e) { /* abaikan */ } finally { busy = false; }
    };
    // layar komputer tuan rumah yang sedang dipantau pengunjung (frame dikirim server); null/keluar = kembali ke layar sendiri
    pcRemote = async (url) => {
      if (!visiting || !url) { wsScr.material.map = snapped ? sTex : defTex; wsScr.material.needsUpdate = true; idleDrawn = false; return; }
      try {
        const im = new Image(); im.src = url; await im.decode();
        if (!visiting) return;
        rCv.getContext('2d').drawImage(im, 0, 0, 512, 296);
        rTex.needsUpdate = true; wsScr.material.map = rTex; wsScr.material.needsUpdate = true; idleDrawn = false;
      } catch (e) { /* abaikan */ }
    };
    reg('pc1', ws, 0, 3.4);

    // Spotify: turntable + layar lirik di dinding kiri belakang
    const deck = putWork('spotify', -7.3, 0, 0, Math.PI / 2), { vinyl, arm } = deck, sp = deck.g;
    const lyC = document.createElement('canvas'); lyC.width = 1024; lyC.height = 512;
    const lyTex = new T.CanvasTexture(lyC); lyTex.colorSpace = T.SRGBColorSpace; lyTex.anisotropy = 4;
    const lw = putWork('lyricWall', -7.96, 3.1, 0, Math.PI / 2).g; scene.add(lw); lyrWall = lw;
    const lyScr = new T.Mesh(new T.PlaneGeometry(4.8, 2.4), new T.MeshBasicMaterial({ toneMapped: false, map: lyTex }));
    lyScr.position.set(0, 0, 0.085); lw.add(lyScr);
    const fit = (g, text, max) => { let s = 52; do { g.font = '700 ' + s + 'px Segoe UI, sans-serif'; s -= 3; } while (g.measureText(text).width > max && s > 20); };
    const drawLyr = () => {
      const g = lyC.getContext('2d'), W = 1024, H = 512, M = window.DDMusic, s = M.s;
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0d1f17'); gr.addColorStop(1, '#070a10'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1ed760'; g.fillRect(0, 0, W, 6);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '600 26px Segoe UI, sans-serif'; g.fillStyle = '#1ed760';
      g.fillText(s.none ? '♪  Spotify' : '♪  ' + s.title + ' — ' + s.artist, W / 2, 40, W - 60);
      const ls = M.lines(), i = M.idx;
      if (s.none) { g.fillStyle = '#8f9ab8'; g.font = '600 38px Segoe UI, sans-serif'; g.fillText('Buka Spotify dan putar lagu', W / 2, H / 2); }
      else if (M.lyr.state === 'loading') { g.fillStyle = '#8f9ab8'; g.font = '600 38px Segoe UI, sans-serif'; g.fillText('Mencari lirik…', W / 2, H / 2); }
      else if (!ls.length) { g.fillStyle = '#8f9ab8'; g.font = '600 38px Segoe UI, sans-serif'; g.fillText('Lirik tidak ditemukan', W / 2, H / 2); }
      else {
        [[-2, 150, 0.25, 34], [-1, 215, 0.45, 38], [0, 290, 1, 0], [1, 375, 0.5, 38], [2, 435, 0.25, 34]].forEach(([d, y, a, fs]) => {
          const t = ls[i + d]; if (i + d < 0 || t === undefined) return;
          const txt = t || '♪';
          g.globalAlpha = a; g.fillStyle = d === 0 ? '#ffffff' : '#c9d2e6';
          if (d === 0) { fit(g, txt, W - 80); g.shadowColor = '#1ed760'; g.shadowBlur = 24; } else g.font = '600 ' + fs + 'px Segoe UI, sans-serif';
          g.fillText(txt, W / 2, y, W - 80); g.shadowBlur = 0; g.globalAlpha = 1;
        });
        if (i < 0) { g.fillStyle = '#8f9ab8'; g.font = '600 38px Segoe UI, sans-serif'; g.fillText('♪ …', W / 2, 290); }
      }
      lyTex.needsUpdate = true;
    };
    drawLyr();
    if (window.DDMusic) DDMusic.sub(drawLyr);
    spinVinyl = (dt) => { if (window.DDMusic && DDMusic.s.playing) { vinyl.rotation.y -= dt * 3.5; arm.rotation.y += (0.35 - arm.rotation.y) * 0.1; } else arm.rotation.y += (0.75 - arm.rotation.y) * 0.1; };
    reg('spotify', sp, Math.PI / 2, 4.2);
  }

  // --- Ruangan: ember + roller cat (dekorasi) ---
  reg('decor', putWork('decor', -3.0, 0, 3.8).g, 0, 3.2);

  /* ---------- cahaya ---------- */
  const hemi = new T.HemisphereLight(0xaab4ff, 0x3a3028, 1.05); scene.add(hemi);
  const sun = new T.DirectionalLight(0xffffff, 1.1); sun.position.set(5, 9, 7); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 30 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.015; scene.add(sun);
  // ruangan tidak punya lampu otomatis (lihat perabot lampu); cahaya sekitar diredupkan di dalam ruangan
  let hemiBase = 1.05, sunBase = 1.1, ambK = 1;

  /* ---------- kamera & input ---------- */
  // Pemain: manusia setinggi mata EYE, berjalan di lantai dengan tabrakan sederhana
  // R: jarak badan ke kotak perabot; sengaja kecil (seperti The Sims) agar bisa lewat celah sempit
  const EYE = 1.65, R = 0.12, REACH = 5.5, FOV = 72, ZOOM_FOV = 28;
  let zoom = false;
  const p = { x: 0, z: -0.4, yaw: 0, pitch: -0.05, vx: 0, vz: 0, bob: 0, ey: EYE, fy: 0, sit: null };
  const focus = window.DDFocus.create({ store, wall, muted: () => SFX.muted, sitting: () => !!p.sit, changed: () => { idleDrawn = false; } });
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const solids = [[-2.8, 2.8, -5.0, -2.8], [3.4, 4.4, -5.3, -4.4], [5.0, 6.15, -5.7, -4.75], [7.05, 7.95, 7.2, 8.2], [7.4, 8, -0.6, 2.4], [6.35, 7.25, 10.85, 11.75], [1.6, 2.2, 11.05, 11.65]].concat(DESKTOP ? [[-8, -6.6, -1.1, 1.1]] : []);
  const discs = [[4.0, 11.35, 0.5], [5.3, 11.35, 0.5], [7.05, 9.8, 0.55], [-7.2, -5.2, 0.45], [3.0, 4.8, 0.35], [0.2, -2.2, 0.4], [-3.0, 3.8, 0.35]];
  let lMode = 'rapat';
  // tinggi lantai di posisi dunia (hanya ruang kuliah di Ruang Bersama yang bertingkat)
  const floorAt = (x, z) => (x > 100 ? window.DDMeetRoom.floorY(lMode, x - 200, z) : 0);
  // perabot lantai atas menandai koleder dengan .lv (tinggi dasar lantainya); lantai dasar mengabaikannya
  const sameLv = (a, b) => Math.abs((a || 0) - (b || 0)) < 0.05;
  const furnHit = (x, z, y) => solids.some((a) => sameLv(a.lv, y) && x > a[0] - R && x < a[1] + R && z > a[2] - R && z < a[3] + R)
    || discs.some((a) => sameLv(a.lv, y) && Math.hypot(x - a[0], z - a[1]) < a[2] + R);
  const blocked = (x, z, ignoreDoors) => (x > 100 ? !window.DDMeetRoom.inside(lMode, x - 200, z) : !walkable(x, z, ignoreDoors) || window.DDBuild.stairSolid(x, z, rooms))
    || furnHit(x, z, 0);
  // lantai atas: tabrakan perabot dicek di ketinggian lantai itu (blocked() hanya untuk lantai dasar)
  const upFurn = (up, x, z) => { const c = up && rooms.find((o) => o.on === up && inR(o, x, z)); return !!c && furnHit(x, z, c.y0); };
  function turnTo(it, ms = 600) {
    const f = it.focus, dx = f.tx - p.x, dz = f.tz - p.z;
    const to = { yaw: Math.atan2(-dx, -dz), pitch: clamp(Math.atan2(f.ty - p.ey, Math.hypot(dx, dz)), -1.2, 1.2) };
    return new Promise((res) => {
      const from = { yaw: p.yaw, pitch: p.pitch }; let d = to.yaw - from.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      tw = { from, to: { yaw: from.yaw + d, pitch: to.pitch }, t0: performance.now(), ms, res };
    });
  }
  function stepTween(now) {
    if (!tw) return;
    const k = clamp((now - tw.t0) / tw.ms, 0, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    for (const q of ['yaw', 'pitch']) p[q] = tw.from[q] + (tw.to[q] - tw.from[q]) * e;
    if (k >= 1) { const r = tw.res; tw = null; r(); }
  }

  /* ---------- ruang bersama multiplayer: ruangan terpisah jauh dari ruang kerja ---------- */
  const LX = 200, lounge = new T.Group(); lounge.visible = false; scene.add(lounge);
  let inL = false, loungeBack = null, loungeTable = null, loungeCode = '';
  // pemain lain bisa ada di Ruang Bersama (offset LX) atau di rumah (koordinat absolut, offset 0)
  let inH = false, RX = LX, rgrp = lounge;
  const hgrp = new T.Group(); scene.add(hgrp);
  const lSolids = [], lDiscs = [];
  const lLamps = [[0xffd9a0, 26, 18, 3.8, 0], [0xa78bfa, 10, 14, 3.2, -4]].map(([color, power, range, y, z]) => {
    const l = lights.add(new T.PointLight(color, power, range)); l.position.set(LX, y, z); l.userData.power = power; lounge.add(l); return l;
  });
  // bioskop remang-remang, hampir gelap saat film diputar
  const dimLamps = () => { const k = lMode === 'aula' ? 0 : lMode !== 'bioskop' ? 1 : videoTex ? 0.08 : 0.5; lLamps.forEach((l) => { l.intensity = l.userData.power * k; }); };
  // bentuk ruangan per mode (meetroom.js), dibuat saat pertama dipakai
  const lShells = {};
  // aula Kelas 3D (kelas3d.js): tidak di-bake karena lampunya ikut kumpulan lampu virtual
  let hallOn = false;
  const hallHooks = { frame: null, pick: null, click: null }, hallStage = new T.Group(); hallStage.position.x = LX; hallStage.visible = false; lounge.add(hallStage);
  const hallSol = [];
  function lShell(mode) {
    if (!lShells[mode]) {
      const g = mode === 'aula' ? window.DDKelas3D.hall({ T, mesh, mat, canvasTex, lights }) : Perf.bake(T, window.DDMeetRoom.build({ T, mesh, mat, canvasTex }, mode));
      g.position.x = LX; lounge.add(g); lShells[mode] = g;
    }
    Object.entries(lShells).forEach(([m, g]) => { g.visible = m === mode; });
  }
  function clearLounge() {
    lTable.children.slice().forEach((c) => { lTable.remove(c); c.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); });
    lTmp.forEach((a) => { let i = solids.indexOf(a); if (i >= 0) solids.splice(i, 1); i = discs.indexOf(a); if (i >= 0) discs.splice(i, 1); });
    lTmp.length = 0; lSeats.length = 0; lSeatGroups.length = 0;
  }
  function hallSolids(list) {
    hallSol.forEach((a) => { const i = solids.indexOf(a); if (i >= 0) solids.splice(i, 1); });
    hallSol.length = 0;
    (list || []).forEach(([a, b, c, d]) => { const s = [LX + a, LX + b, c, d]; solids.push(s); hallSol.push(s); });
  }
  function buildHall() {
    clearLounge(); loungeTable = null; loungeCode = '';
    lMode = 'aula'; lShell('aula'); hallStage.visible = true; hallOn = true;
    loungeApi.hall.setRoom(window.DDKelas3D.DEF_ROOM);
    lScreen.visible = lBoard.visible = lSign.visible = false;
    window.DDWhiteboard.close(); dimLamps(); document.body.classList.remove('meeting-class');
    idleDrawn = false; renderer.shadowMap.needsUpdate = true;
    remote.forEach((r) => placeRemote(r));
  }
  const lsC = document.createElement('canvas'); lsC.width = 768; lsC.height = 200;
  const lsTex = new T.CanvasTexture(lsC); lsTex.colorSpace = T.SRGBColorSpace;
  const drawLSign = (code, title) => {
    const g = lsC.getContext('2d'); g.clearRect(0, 0, 768, 200); g.textAlign = 'center'; g.shadowColor = '#a78bfa'; g.shadowBlur = 26; g.fillStyle = '#e4dcff';
    g.font = '800 70px Segoe UI, sans-serif'; for (let i = 0; i < 2; i++) g.fillText(title || 'RUANG BERSAMA', 384, 90);
    g.font = '700 54px Consolas, monospace'; g.fillStyle = '#c7f0ff'; g.shadowColor = '#38bdf8'; g.fillText(code ? 'Kode: ' + code : '', 384, 165); lsTex.needsUpdate = true;
  };
  const lSign = new T.Mesh(new T.PlaneGeometry(5, 1.3), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, map: lsTex })); lSign.position.set(LX, 3.3, -4.95); lounge.add(lSign);
  const lTable = new T.Group(); lounge.add(lTable);
  const lwood = mat(0x8a6040, { roughness: 0.55 });
  const lTmp = [], lSeats = [], lSeatGroups = [], remote = new Map();
  const loungeHooks = { sit: null, gaze: null };
  /* ---------- layar presentasi (mode kelas/kuliah) ---------- */
  const boardTex = canvasTex(640, 360, (g) => { g.fillStyle = '#eef2f7'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#94a3b8'; g.textAlign = 'center'; g.font = '700 34px Segoe UI, sans-serif'; g.fillText('Layar presentasi', 320, 188); });
  const lScreen = new T.Mesh(new T.PlaneGeometry(5.15, 2.9), new T.MeshBasicMaterial({ map: boardTex, toneMapped: false }));
  lScreen.position.set(LX, 2.15, -4.95); lScreen.visible = false; lounge.add(lScreen);
  /* ---------- whiteboard bersama (rapat, atau papan tulis di kelas/kuliah) ---------- */
  const wbTex = new T.CanvasTexture(window.DDWhiteboard.canvas); wbTex.colorSpace = T.SRGBColorSpace; wbTex.anisotropy = 4;
  // warna diredam: putih penuh tanpa pencahayaan terlalu silau, apalagi saat bloom menyala
  const lBoard = new T.Mesh(new T.PlaneGeometry(4, 1.9), new T.MeshBasicMaterial({ map: wbTex, color: 0xa9adb5, toneMapped: false }));
  lBoard.position.set(LX, 1.55, -4.95); lounge.add(lBoard);
  [[4.12, 0.06, 0, 0.98], [4.12, 0.06, 0, -0.98], [0.06, 1.9, -2.03, 0], [0.06, 1.9, 2.03, 0]].forEach(([w, h, x, y]) => bx(w, h, 0.05, mat(0x94a3b8), [x, y, 0], lBoard));
  const wbEnt = { name: 'Whiteboard rapat', board: true, reach: 12 };
  window.DDWhiteboard.onChange(() => { wbTex.needsUpdate = true; idleDrawn = false; });
  let videoTex = null, handIds = [], screenFit = [1, 1], screenSize = 1, frontView = 'layar';
  const sizeScreen = () => lScreen.scale.set(screenFit[0] * screenSize, screenFit[1] * screenSize, 1);
  // rapat selalu whiteboard; kelas/kuliah memilih layar atau papan tulis seukuran layar
  function showFront(mode) {
    const cls = mode !== 'rapat', board = !cls || (frontView === 'papan' && mode !== 'bioskop');
    lScreen.visible = !board; lBoard.visible = board;
    lBoard.scale.setScalar(cls ? screenSize * 5.15 / 4.12 : 1); lBoard.position.y = cls ? lScreen.position.y : 1.55;
    wbEnt.name = cls ? 'Papan tulis' : 'Whiteboard rapat';
    if (!board) window.DDWhiteboard.close();
    idleDrawn = false;
  }
  function present(video) {
    if (videoTex) { videoTex.dispose(); videoTex = null; }
    if (video) { videoTex = new T.VideoTexture(video); videoTex.colorSpace = T.SRGBColorSpace; }
    lScreen.material.map = videoTex || boardTex; lScreen.material.needsUpdate = true;
    const a = video && video.videoWidth ? video.videoWidth / video.videoHeight : 16 / 9, fit = a / (16 / 9);
    screenFit = [Math.min(1, fit), Math.min(1, 1 / fit)]; sizeScreen(); dimLamps(); idleDrawn = false;
  }

  // bioskop memakai kursi & undakan kuliah (di server juga tercatat 'kuliah')
  const SEAT_MAX = { rapat: 12, kelas: 24, kuliah: 32, bioskop: 32 };
  const KELAS_X = [-1.4, 1.4, -2.8, 2.8, -4.2, 4.2], KELAS_Z = [-1.2, 0.2, 1.6, 3.0];
  // kuliah: baris busur berpusat di (0,-4.2), sudut diurutkan dari tengah ke pinggir
  const KULIAH = [[3.2, [0.17, 0.51, 0.85]], [4.4, [0.12, 0.36, 0.6, 0.84]], [5.6, [0.1, 0.31, 0.52, 0.73]], [6.8, [0.09, 0.27, 0.45, 0.63, 0.81]]]
    .flatMap(([r, as]) => as.flatMap((a) => [-a, a].map((th) => ({ x: r * Math.sin(th), z: -4.2 + r * Math.cos(th), yaw: th }))));
  // identik dengan seatPose() di server (server\AGENTS.md): pusat meja (0,0), kursi 0 di +z, berputar ke +x
  function seatPose(shape, n, i, mode) {
    if (mode === 'kelas') return { x: KELAS_X[i % 6], z: KELAS_Z[Math.floor(i / 6)], yaw: 0 };
    if (mode === 'kuliah' || mode === 'bioskop') return KULIAH[i];
    const R = 1.2 + 0.2 * n / 6;
    if (shape !== 'kotak') { const th = (2 * Math.PI * i) / n; return { x: Math.sin(th) * R, z: Math.cos(th) * R, yaw: th }; }
    const per = 8 * R, s = (i / n) * per, c = [[0, R], [R, R], [R, -R], [-R, -R], [-R, R], [0, R]], len = [R, 2 * R, 2 * R, 2 * R, R];
    let k = 0, rest = s; while (k < 4 && rest > len[k]) { rest -= len[k]; k++; }
    const f = rest / len[k], x = c[k][0] + (c[k + 1][0] - c[k][0]) * f, z = c[k][1] + (c[k + 1][1] - c[k][1]) * f;
    return { x, z, yaw: Math.atan2(x, z) };
  }
  function buildLounge(t, code) {
    loungeTable = t; loungeCode = code || loungeCode;
    clearLounge(); hallSolids(null); hallOn = false; hallStage.visible = false; lSign.visible = true;
    const mode = t && SEAT_MAX[t.mode] ? t.mode : 'rapat', cls = mode !== 'rapat';
    const n = clamp(((t && t.seats) | 0) || 6, 2, SEAT_MAX[mode]), round = !t || t.shape !== 'kotak', R = 1.2 + 0.2 * n / 6, tr = R - 0.55;
    const solid = (x, z, w, d) => { const s = [LX + x - w / 2, LX + x + w / 2, z - d / 2, z + d / 2]; solids.push(s); lTmp.push(s); };
    const cinema = mode === 'bioskop', big = mode === 'kuliah' || cinema;
    screenSize = cinema ? 1.42 : big ? 1.25 : 1; lScreen.position.y = big ? 2.85 : 2.15; sizeScreen();
    lSign.position.y = cinema ? 5.04 : big ? 4.95 : cls ? 4.1 : 3.3; lSign.scale.setScalar(cinema ? 0.25 : big ? 0.35 : cls ? 0.6 : 1);
    showFront(mode);
    lMode = mode; lShell(mode); dimLamps(); document.body.classList.toggle('meeting-class', cls);
    window.DDMeetRoom.ROOMS[mode].plants.forEach(([x, z]) => { const a = [LX + x, z, 0.4]; discs.push(a); lTmp.push(a); });
    // ganti bentuk ruangan bisa membuat posisi berdiri jadi di luar dinding
    if (inL && !p.sit && !window.DDMeetRoom.inside(mode, p.x - LX, p.z)) { p.x = LX; p.z = 4.0; }
    const kit = { T, mesh, mat }, floorY = (x, z) => window.DDMeetRoom.floorY(mode, x, z);
    if (cinema) {
      const stripe = mat(0xdc2626, { roughness: 0.6 }), corn = mat(0xfde68a, { roughness: 0.9 });
      for (let i = 0; i < SEAT_MAX.bioskop; i++) {
        const sp = seatPose(null, n, i, mode), y = floorY(sp.x, sp.z);
        if (i >= n) { const c = window.DDMeetRoom.chair(kit, mode); c.position.set(LX + sp.x, y, sp.z); c.rotation.y = sp.yaw; lTable.add(c); }
        if (i % 3) continue;
        const cup = new T.Group(); cup.position.set(LX + sp.x + 0.3 * Math.cos(sp.yaw), y + 0.76, sp.z - 0.3 * Math.sin(sp.yaw)); lTable.add(cup);
        cy(0.065, 0.045, 0.15, stripe, [0, 0.075, 0], cup, 10); cy(0.055, 0.062, 0.05, corn, [0, 0.165, 0], cup, 8);
      }
      const cart = [LX + 4.3, -3.2, 0.45]; discs.push(cart); lTmp.push(cart);
    } else if (cls) {
      // meja + kursi guru / podium dosen di depan kiri
      if (mode === 'kelas') {
        bx(1.6, 0.08, 0.7, lwood, [LX - 4.3, 0.9, -3.4], lTable); bx(1.5, 0.86, 0.08, legm, [LX - 4.3, 0.43, -3.1], lTable); solid(-4.3, -3.4, 1.6, 0.7);
        const tc = window.DDMeetRoom.chair(kit, mode); tc.position.set(LX - 4.3, 0, -4.15); tc.rotation.y = Math.PI; lTable.add(tc);
      } else { bx(0.8, 1.15, 0.5, lwood, [LX - 3.1, 0.575, -4], lTable); bx(0.9, 0.06, 0.6, legm, [LX - 3.1, 1.18, -4], lTable); solid(-3.1, -4, 0.9, 0.6); }
      // meja di depan setiap kursi; ruangan selalu terisi penuh walau kursi aktif lebih sedikit
      for (let i = 0; i < SEAT_MAX[mode]; i++) {
        const sp = seatPose(null, n, i, mode), y = floorY(sp.x, sp.z), d = new T.Group();
        d.position.set(LX + sp.x, y, sp.z); d.rotation.y = sp.yaw; lTable.add(d);
        bx(0.95, 0.06, 0.44, lwood, [0, 0.88, -0.58], d); bx(0.93, 0.34, 0.03, lwood, [0, 0.68, -0.79], d);
        [-0.43, 0.43].forEach((x) => bx(0.05, 0.86, 0.36, legm, [x, 0.43, -0.58], d));
        if (i % 3 === 0) bx(0.22, 0.03, 0.28, mat([0x3b82f6, 0x22c55e, 0xf59e0b][i % 9 / 3]), [0.18, 0.93, -0.58], d);
        if (mode === 'kelas') solid(sp.x, sp.z - 0.58, 0.95, 0.44);
        if (i >= n) { const c = window.DDMeetRoom.chair(kit, mode); c.position.set(LX + sp.x, y, sp.z); c.rotation.y = sp.yaw; lTable.add(c); }
      }
    } else if (round) {
      cy(tr, tr, 0.1, lwood, [LX, 0.94, 0], lTable, 40); cy(0.18, 0.24, 0.9, legm, [LX, 0.45, 0], lTable);
      const a = [LX, 0, tr]; discs.push(a); lTmp.push(a);
    } else {
      bx(tr * 2, 0.1, tr * 2, lwood, [LX, 0.94, 0], lTable);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => bx(0.1, 0.88, 0.1, legm, [LX + sx * (tr - 0.12), 0.44, sz * (tr - 0.12)], lTable));
      const s = [LX - tr, LX + tr, -tr, tr]; solids.push(s); lTmp.push(s);
    }
    for (let i = 0; i < n; i++) {
      const sp = seatPose(round ? 'bulat' : 'kotak', n, i, mode), c = cls ? window.DDMeetRoom.chair(kit, mode) : makeChair();
      c.position.set(LX + sp.x, floorY(sp.x, sp.z), sp.z); c.rotation.y = sp.yaw; c.userData.seat = i; lTable.add(c);
      lSeats.push({ i, x: LX + sp.x, z: sp.z, yaw: sp.yaw, by: null }); lSeatGroups.push(c);
    }
    Perf.bake(T, lTable);
    drawLSign(loungeCode, { kelas: 'RUANG KELAS', kuliah: 'RUANG KULIAH', bioskop: 'BIOSKOP' }[mode]); idleDrawn = false; renderer.shadowMap.needsUpdate = true;
    remote.forEach((r) => placeRemote(r));
    if (p.sit && p.sit.idx != null) { const s = lSeats[p.sit.idx]; if (s) Object.assign(p.sit, { cx: s.x, cz: s.z, tx: s.x, tz: s.z, yaw: s.yaw }); else standUp(true); }
  }

  /* ---------- pemain lain di Ruang Bersama ---------- */
  const nameTex = (txt, eye, hand) => canvasTex(256, 64, (g) => { g.font = '700 30px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillStyle = hand ? 'rgba(37,99,235,.95)' : eye ? 'rgba(217,119,6,.92)' : 'rgba(15,17,23,.7)'; roundRect(g, 8, 8, 240, 48, 20); g.fill(); g.fillStyle = eye || hand ? '#fff' : '#e4e8ff'; const s = String(txt).slice(0, eye || hand ? 12 : 16), ic = hand ? 'hand' : eye ? 'eye' : null; if (!ic) { g.fillText(s, 128, 42); return; } g.fillText(s, 146, 42, 180); DDIcon.draw(g, ic, 146 - Math.min(180, g.measureText(s).width) / 2 - 22, 32, 30, '#fff'); });
  const retag = (r) => { r.tag.material.map.dispose(); r.tag.material.map = nameTex(r.name, r.eye, r.hand); r.tag.material.needsUpdate = true; };
  // tampilan terbaru tiap pemain (dikirim lewat rtc), mengalahkan avatar dari server
  const looks = new Map();
  function placeRemote(r) {
    const s = r.seat != null ? lSeats[r.seat] : null;
    if (s) { r.tx = s.x; r.tz = s.z; r.tyaw = s.yaw; } else { r.tx = RX + r.x; r.tz = r.z; r.tyaw = r.yaw; }
  }
  function addRemote(pl) {
    let r = remote.get(pl.id);
    const av = looks.get(pl.id) || pl.avatar, key = av ? JSON.stringify(av) : null;
    if (!r) {
      const g = new T.Group(), parts = { head: null, torso: null, arms: [], legs: [], skirt: null };
      const tag = new T.Sprite(new T.SpriteMaterial({ map: nameTex(pl.name || 'Tamu'), transparent: true, depthWrite: false, toneMapped: false })); tag.scale.set(1, 0.25, 1);
      rgrp.add(g); rgrp.add(tag);
      r = { id: pl.id, grp: rgrp, g, parts, tag, name: pl.name, key: '', x: 0, z: 3, yaw: 0, pitch: 0, anim: 'idle', seat: null, cx: null, cz: null, cyaw: 0, bob: 0, emo: null, emoT: 0 };
      remote.set(pl.id, r);
    }
    if (key !== null ? r.key !== key : r.key === '') { r.key = key !== null ? key : '{}'; buildAvatar(r.g, r.parts, av || {}); }
    if (pl.name && pl.name !== r.name) { r.name = pl.name; retag(r); }
    if (handIds.includes(r.id) !== !!r.hand) { r.hand = !r.hand; retag(r); }
    ['x', 'z', 'yaw', 'pitch', 'anim'].forEach((k) => { if (pl[k] != null) r[k] = pl[k]; });
    if (pl.seat !== undefined) r.seat = pl.seat;
    placeRemote(r); if (r.cx == null) { r.cx = r.tx; r.cz = r.tz; r.cyaw = r.tyaw; }
    return r;
  }
  function dropRemote(id) {
    const r = remote.get(id); if (!r) return;
    if (r.eye && loungeHooks.gaze) setTimeout(() => loungeHooks.gaze([...remote.values()].filter((x) => x.eye).map((x) => x.name)), 0);
    cat.release(id);
    r.grp.remove(r.g); r.grp.remove(r.tag); if (r.bub) { r.grp.remove(r.bub); r.bub.material.map.dispose(); r.bub.material.dispose(); } r.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); r.tag.material.map.dispose(); r.tag.material.dispose(); remote.delete(id);
  }
  /* aksi perabot pemain lain: pose badan orang ketiga + benda kecil di tangan */
  const SHOWER_DROPS = 24;
  function actProps(r) {
    if (!r.props) {
      const part = (geo, color, pos) => { const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.6 })); m.position.set(...pos); return m; };
      const drops = new T.Group();
      for (let i = 0; i < SHOWER_DROPS; i++) drops.add(part(new T.BoxGeometry(0.008, 0.09, 0.008), 0xaee3ff, [Math.sin(i * 2.4) * 0.3, 0, Math.cos(i * 3.7) * 0.25]));
      r.props = {
        apple: part(new T.SphereGeometry(0.055, 10, 8), 0xdc2626, [0, -0.46, -0.04]), cup: part(new T.CylinderGeometry(0.035, 0.03, 0.09, 10), 0x7dd3fc, [0, -0.46, -0.04]),
        phone: part(new T.BoxGeometry(0.075, 0.14, 0.015), 0x1f2937, [0, -0.47, -0.04]), spoon: part(new T.BoxGeometry(0.018, 0.3, 0.018), 0xcbd5e1, [0, -0.56, -0.02]), drops,
      };
    }
    Object.entries(r.props).forEach(([k, m]) => { const par = k === 'drops' ? r.g : r.parts.arms[1]; if (m.parent !== par) par.add(m); m.visible = false; });
    return r.props;
  }
  // aksi studio musik & gym pada pemain lain: [lengan kiri x, z, lengan kanan x, z, naik-turun badan]
  const FIT_POSE = {
    amp: (t) => [0.2, 0.1, 1.1, -0.1, -0.3], mixing: (t) => [1.1 + Math.sin(t * 3) * 0.15, 0.1, 1.1 + Math.sin(t * 2) * 0.15, -0.1],
    speaker: () => [0, 0, 1.4, -0.1], mic: () => [1.9, 0.35, 1.9, -0.35], panel: (t) => [1.4, 0.1 + Math.abs(Math.sin(t * 4)) * 0.4, 1.4, -0.1 - Math.abs(Math.sin(t * 4)) * 0.4],
    bilik: () => [2.4, -0.3, 2.4, 0.3], lesehan: () => [0.5, 0.2, 0.5, -0.2],
    treadmill: (t) => [0.4 + Math.sin(t * 9) * 0.6, 0, 0.4 - Math.sin(t * 9) * 0.6, 0, 0.3 + Math.abs(Math.sin(t * 9)) * 0.06],
    sepeda: () => [1.25, 0.05, 1.25, -0.05], bench: (t) => [1.2 + aCyc(t, 2.2) * 0.4, 0.15, 1.2 + aCyc(t, 2.2) * 0.4, -0.15],
    dumbbell: (t) => [0.2 + aCyc(t, 1.6) * 1.6, 0, 0.2 + aCyc(t + 0.8, 1.6) * 1.6, 0], squat: (t) => [1.5, 0.3, 1.5, -0.3, -0.5 * aCyc(t, 1.9)],
    kettlebell: (t) => [0.3 + aCyc(t, 1.4) * 1.3, -0.15, 0.3 + aCyc(t, 1.4) * 1.3, 0.15],
    tinju: (t) => [1 + Math.max(0, -Math.sin(t * 7)) * 0.6, 0.15, 1 + Math.max(0, Math.sin(t * 7)) * 0.6, -0.15],
    plyo: (t) => [0.6, -0.2, 0.6, 0.2, 0.5 * Math.max(0, Math.sin((t * Math.PI * 2) / 1.5))], dayung: (t) => [1.5 - aCyc(t, 2.1) * 0.8, 0.1, 1.5 - aCyc(t, 2.1) * 0.8, -0.1],
    yoga: (t) => [2.9, -0.15, 2.9, 0.15, t % 6 > 3 ? -0.3 : 0], bolasenam: (t) => [0.3, -0.9, 0.3, 0.9, Math.abs(Math.sin(t * 5)) * 0.08],
    handuk: (t) => [0.1, 0, 2.3 + Math.sin(t * 9) * 0.15, -0.35], flex: () => [2.2, -1.1, 2.2, 1.1],
  };
  const FIT_SIT = { lesehan: 0.9, sepeda: 1.45, dayung: 1, bolasenam: 1.15, toilet: 1.12 };
  // pose aksi; kembalikan tinggi kepala untuk name tag
  function actPose(r, now) {
    const a = r.act, k = a.k, t = (now - r.actT) / 1000, tt = now / 1000, pr = actProps(r);
    const lie = k === 'kasur' || k === 'bench', low = FIT_SIT[k] || 0, ey = low || a.ey || (k === 'bowl' ? 1.25 : EYE), sit = !lie && !!(low || a.ey);
    poseAv(r.g, r.parts, r.cx, r.cz, r.cyaw, 0, ey, sit, 0, 0, null, 0);
    const [L, R] = r.parts.arms, arm = (m, x, z) => { m.rotation.x = x; m.rotation.z = z || 0; };
    const head = r.parts.head;
    if (lie) { // kepala di bantal (titik jangkar), kaki ke arah hadap
      r.g.rotation.set(Math.PI / 2, r.cyaw, 0, 'YXZ'); r.g.position.set(r.cx - Math.sin(r.cyaw) * 1.5, k === 'bench' ? 0.62 : 0.66, r.cz - Math.cos(r.cyaw) * 1.5);
      arm(L, 0.1, -0.12); arm(R, 0.1, 0.12);
      if (k === 'bench') { const [lx, lz, rx, rz] = FIT_POSE.bench(t); arm(L, lx, lz); arm(R, rx, rz); }
      return 1.3;
    }
    if (FIT_POSE[k]) {
      const [lx, lz, rx, rz, dy = 0] = FIT_POSE[k](t);
      arm(L, lx, lz); arm(R, rx, rz); r.g.position.y += dy;
      return (sit ? ey : EYE) + dy;
    }
    if (k === 'kulkas') { const eat = t > 1.8; arm(R, eat ? 2.25 + Math.sin(tt * 10) * 0.08 : 1.5, eat ? -0.35 : 0); arm(L, t < 1.4 ? 1.4 : 0); pr.apple.visible = t > 0.7 && t < 2.8; }
    else if (k === 'kompor') {
      const stir = t < 3.8;
      arm(R, 1.15 + (stir ? Math.sin(tt * 6) * 0.15 : 0), -0.15 + (stir ? Math.cos(tt * 6) * 0.15 : 0)); arm(L, 1.1, 0.15); pr.spoon.visible = t < 4.6; head.rotation.x = -0.3;
    } else if (k === 'galon') { const drink = t > 1.7 && t < 2.8; arm(R, drink ? 2.3 : 1.1, drink ? -0.35 : -0.1); arm(L, drink ? 0.2 : 1.1, 0.1); pr.cup.visible = t > 0.6 && t < 2.8; head.rotation.x = drink ? 0.25 : -0.25; }
    else if (k === 'seduh') { arm(R, 1.2, -0.1); pr.cup.visible = t > 4; head.rotation.x = -0.2; }
    else if (k === 'makan') { const up = aSm((t - 0.75) / 0.7) * (1 - aSm((t - 1.8) / 0.5)); arm(R, 1.2 + up * 1.05, -0.3 * up); arm(L, 0.9, 0.2); pr.spoon.visible = true; head.rotation.x = -0.3 + 0.2 * up; }
    else if (k === 'ngopi') { const drink = t > 0.9 && t < 1.8; arm(R, drink ? 2.3 : 1.1, drink ? -0.35 : -0.1); pr.cup.visible = t > 0.5 && t < 2.1; head.rotation.x = drink ? 0.2 : -0.2; }
    else if (k === 'piring') { const rub = Math.sin(tt * 11) * 0.12; arm(L, 1.05, 0.3); arm(R, 1.05 - rub, -0.3); head.rotation.x = -0.35; }
    else if (k === 'akuarium') { arm(R, 1.7 + Math.sin(tt * 14) * 0.06, -0.15); head.rotation.x = -0.25; }
    else if (k === 'cuci') { const rub = Math.sin(tt * 11) * 0.12; arm(L, 1.05 + rub, 0.3); arm(R, 1.05 - rub, -0.3); head.rotation.x = -0.35; }
    else if (k === 'toilet') { arm(R, 1.15 + Math.sin(tt * 5) * 0.03, -0.3); arm(L, 0.6, 0.15); pr.phone.visible = true; head.rotation.x = -0.35; }
    else if (k === 'shower') {
      arm(L, 2.6 + Math.sin(tt * 9) * 0.25, 0.45 + Math.cos(tt * 9) * 0.2); arm(R, 2.6 - Math.sin(tt * 9) * 0.25, -0.45 - Math.cos(tt * 9) * 0.2);
      pr.drops.visible = true; pr.drops.children.forEach((d, i) => { d.position.y = 2.3 - ((tt * 2.2 + i * 0.137) % 1) * 2.1; });
    } else if (k === 'bowl') { arm(R, 0.75, -0.05); arm(L, 0.3); r.parts.torso.rotation.x = -0.45; head.rotation.x = -0.45; }
    else if (k === 'pc') { arm(L, 1.25 + Math.sin(tt * 17) * 0.05, 0.12); arm(R, 1.25 + Math.sin(tt * 21 + 2) * 0.05, -0.12); head.rotation.x = -0.12; }
    return sit ? ey : EYE;
  }
  function updateRemotes(dt) {
    if (!inL && !inH) return;
    const now = performance.now(), k = Math.min(1, dt * 10);
    let gazeChanged = false;
    remote.forEach((r) => {
      // jaga-jaga kalau pesan "selesai" hilang
      if (r.act && r.act.k !== 'pc' && r.act.k !== 'sit' && now - r.actT > ((USES[r.act.k] || {}).sec || 1.5) * 1000 + 2000) r.act = null;
      const tx = r.act ? RX + r.act.x : r.tx, tz = r.act ? r.act.z : r.tz, tyaw = r.act ? r.act.yaw : r.tyaw;
      const dx = tx - r.cx, dz = tz - r.cz, dist = Math.hypot(dx, dz);
      if (dist > 6) { r.cx = tx; r.cz = tz; } else { r.cx += dx * k; r.cz += dz * k; }
      let dy = tyaw - r.cyaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.cyaw += dy * k;
      const sit = r.seat != null, moving = !sit && !r.act && (dist > 0.03 || r.anim === 'walk');
      if (moving) r.bob += dt * 2.4 * 2.8;
      if (r.emo && now > r.emoT) r.emo = null;
      if (r.ly == null) r.ly = r.yaw;
      r.ly += Math.atan2(Math.sin(r.yaw - r.ly), Math.cos(r.yaw - r.ly)) * k;
      const hy = sit ? clamp(Math.atan2(Math.sin(r.ly - r.cyaw), Math.cos(r.ly - r.cyaw)), -1.2, 1.2) : 0;
      r.g.rotation.x = 0; r.parts.torso.rotation.x = 0;
      let top = sit ? 1.45 : EYE;
      if (r.act) top = actPose(r, now);
      else {
        if (r.props) actProps(r);
        poseAv(r.g, r.parts, r.cx, r.cz, r.cyaw, r.pitch, top, sit, moving ? 1 : 0, r.bob, r.emo, hy);
        if (cat.holder() === r.id) cradle(r.parts);
      }
      const busy = r.act || r.emo || cat.holder() === r.id;
      holdItems(r.g, r.parts, busy ? null : r.book, busy ? '' : r.phone, sit ? 1.45 : EYE);
      lipSync(r.parts, r.id, r.talk);
      const fy = floorAt(r.cx, r.cz); r.fy = r.fy == null ? fy : r.fy + (fy - r.fy) * k; r.g.position.y += r.fy; top += r.fy;
      // apakah dia sedang menatapku? (arah pandang ~12 derajat ke arahku, jarak < 10)
      const ey = sit ? 1.45 : EYE, gx = p.x - r.cx, gy = (p.sit ? 1.45 : EYE) + p.fy - ey - r.fy, gz = p.z - r.cz, dd = Math.hypot(gx, gy, gz);
      const cp = Math.cos(r.pitch), dot = dd > 0.3 && dd < 10 ? (gx * -Math.sin(r.ly) * cp + gy * Math.sin(r.pitch) + gz * -Math.cos(r.ly) * cp) / dd : 0;
      r.gz = dot > 0.978 ? Math.min(1, (r.gz || 0) + dt * 4) : Math.max(0, (r.gz || 0) - dt * 4);
      const eye = r.gz > 0.99 || (r.eye && r.gz > 0.1);
      if (eye !== !!r.eye) { r.eye = eye; retag(r); gazeChanged = true; }
      r.tag.position.set(r.cx, top + 0.5, r.cz);
      if (r.bub) {
        const age = now - r.bubT;
        if (age > 2400) { r.grp.remove(r.bub); r.bub.material.map.dispose(); r.bub.material.dispose(); r.bub = null; }
        else { r.bub.position.set(r.cx, (sit ? 1.45 : EYE) + r.fy + 0.85 + age * 0.00018, r.cz); r.bub.material.opacity = Math.min(1, (2400 - age) / 500); }
      }
      if (!!r.talk !== !!r.talkOn) { r.talkOn = !!r.talk; r.tag.material.color.setRGB(r.talk ? 0.45 : 1, r.talk ? 1.6 : 1, r.talk ? 0.8 : 1); r.tag.scale.set(r.talk ? 1.15 : 1, r.talk ? 0.29 : 0.25, 1); r.tag.material.needsUpdate = true; }
    });
    if (gazeChanged && loungeHooks.gaze) loungeHooks.gaze([...remote.values()].filter((x) => x.eye).map((x) => x.name));
  }
  // mulut mengikuti suara (id null = diriku)
  const lipSync = (parts, id, talking) => { const V = window.DDVoice; window.DDAvatar.talk(parts, V && V.viseme ? V.viseme(id, talking) : null); };
  // kedua lengan ke depan, seperti sedang menggendong
  const cradle = (parts) => parts.arms.forEach((a, i) => { a.rotation.x = 1.1; a.rotation.z = (i ? -1 : 1) * 0.12; });
  const EMO_IC = { wave: 'hand', nod: 'nod', shake: 'shake', clap: 'clap', laugh: 'laugh', thumbsup: 'thumb', think: 'think', dance: 'music', heart: 'heart', smile: 'smile', sad: 'frown', angry: 'angry', surprise: 'surprise', question: 'question' };
  // lencana bulat berisi ikon, untuk sprite di atas kepala
  const badgeTex = (size, name, color) => canvasTex(size, size, (g) => { const c = size / 2; g.fillStyle = 'rgba(15,17,23,.85)'; g.beginPath(); g.arc(c, c, c * 0.86, 0, Math.PI * 2); g.fill(); g.strokeStyle = color; g.lineWidth = size / 32; g.stroke(); DDIcon.draw(g, name, c, c, size * 0.56, color); });
  function showBubble(r, name) {
    const ic = EMO_IC[name]; if (!ic) return;
    if (r.bub) { r.grp.remove(r.bub); r.bub.material.map.dispose(); r.bub.material.dispose(); }
    const tex = badgeTex(128, ic, '#e4e8ff');
    r.bub = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); r.bub.scale.set(0.5, 0.5, 1); r.bubT = performance.now(); r.grp.add(r.bub);
  }
  const loungeApi = {
    get active() { return inL || inH; },
    hooks: loungeHooks,
    enter(t, code) {
      const fresh = !inL || hallOn;
      if (!inL) { loungeBack = { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch }; }
      p.sit = null; tw = null; keys.clear(); p.vx = p.vz = 0; rgrp = lounge; RX = LX;
      buildLounge(t, code);
      if (fresh) { p.x = LX; p.z = 4.0; p.yaw = 0; p.pitch = -0.05; p.fy = floorAt(p.x, p.z); }
      inL = true; lounge.visible = true; idleDrawn = false; document.body.classList.add('meeting');
    },
    // aula Kelas 3D: ruangan besar di offset yang sama dengan Ruang Bersama
    enterHall() {
      [...remote.keys()].forEach(dropRemote);
      if (inH) loungeApi.exitHouse();
      if (!inL) { loungeBack = { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch }; }
      p.sit = null; tw = null; keys.clear(); p.vx = p.vz = 0; rgrp = lounge; RX = LX;
      buildHall();
      p.x = LX; p.z = 18; p.yaw = 0; p.pitch = -0.05; p.fy = 0;
      inL = true; lounge.visible = true; idleDrawn = false; document.body.classList.add('meeting');
    },
    hall: {
      get on() { return hallOn; },
      root: hallStage,
      hooks: hallHooks,
      solids: hallSolids,
      teleport(x, z, yaw, pitch) {
        if (!hallOn) return;
        p.x = LX + x; p.z = z; p.yaw = yaw || 0; p.pitch = pitch == null ? -0.05 : pitch; p.fy = 0; p.vx = p.vz = 0; p.sit = null; tw = null; idleDrawn = false;
      },
      get pos() { return { x: p.x - LX, z: p.z }; },
      dirty() { idleDrawn = false; renderer.shadowMap.needsUpdate = true; },
      setEnv(e) { const g = lShells.aula; if (g && g.userData.setEnv) g.userData.setEnv(e); idleDrawn = false; },
      // ukuran ruangan studio yang sedang ditempati (juga batas jalan pemain)
      setRoom(r) {
        const g = lShells.aula, R = window.DDMeetRoom.ROOMS.aula, W = r.w / 2, D = r.d / 2;
        R.h = r.h; R.poly = [[-W, -D], [W, -D], [W, D], [-W, D]];
        if (g && g.userData.setRoom) g.userData.setRoom(r);
        idleDrawn = false; renderer.shadowMap.needsUpdate = true;
      },
      // pemain yang sedang di ruangan lain tidak digambar
      hidePeer(id, hidden) { const r = remote.get(id); if (!r) return; r.g.visible = r.tag.visible = !hidden; idleDrawn = false; },
    },
    table(t) { if (inL) buildLounge(t, loungeCode); },
    present,
    front(v) { if (v === frontView) return; frontView = v; if (inL) showFront(lMode); },
    // posisi berdiri menurut server yang belum mengenal mode (0,8 di belakang kursi meja rapat)
    rapatStandPos(i) {
      if (!loungeTable || i == null) return null;
      const n = clamp(loungeTable.seats | 0, 2, 12), s = seatPose(loungeTable.shape, n, i);
      return { x: s.x + Math.sin(s.yaw) * 0.8, z: s.z + Math.cos(s.yaw) * 0.8 };
    },
    stand() { if (inL && p.sit) standUp(); },
    hands(ids) { handIds = ids || []; remote.forEach((r) => { if (handIds.includes(r.id) !== !!r.hand) { r.hand = !r.hand; retag(r); } }); idleDrawn = false; },
    exit() {
      if (!inL) return;
      window.DDWhiteboard.close();
      [...remote.keys()].forEach(dropRemote);
      handIds = []; present(null); hallSolids(null); hallOn = false; hallStage.visible = false; lSign.visible = true;
      document.body.classList.remove('meeting', 'meeting-class');
      inL = false; zoom = false; lounge.visible = false; p.sit = null; tw = null; p.vx = p.vz = 0;
      const b = loungeBack || { x: 0, z: -0.4, yaw: 0, pitch: -0.05 }; p.x = b.x; p.z = b.z; p.yaw = b.yaw; p.pitch = b.pitch; p.fy = 0; loungeBack = null; idleDrawn = false;
    },
    sync(list, me) {
      const ids = new Set((list || []).map((x) => x.id));
      [...remote.keys()].forEach((id) => { if (!ids.has(id) || id === me) dropRemote(id); });
      (list || []).forEach((pl) => { if (pl.id !== me) addRemote(pl); });
    },
    add(pl) { addRemote(pl); },
    drop(id) { dropRemote(id); },
    dress(id, av) { looks.set(id, av); if (remote.has(id)) addRemote({ id }); idleDrawn = false; },
    resetLooks() { looks.clear(); },
    state(list, me) { (list || []).forEach((u) => { if (u.id !== me && remote.has(u.id)) addRemote(u); }); },
    seatOf(id, seat) { const r = remote.get(id); if (r) { r.seat = seat; placeRemote(r); } },
    seatMe(seat) {
      if (!inL) return;
      if (seat == null) { if (p.sit) standUp(true); return; }
      const s = lSeats[seat]; if (!s) return;
      p.sit = { cx: s.x, cz: s.z, tx: s.x, tz: s.z, yaw: s.yaw, ey: 1.35, idx: seat };
      keys.clear(); p.vx = p.vz = 0; setHover(null); SFX.click(); turnYaw(s.yaw);
    },
    speaking(id, on) { const r = remote.get(id); if (r) r.talk = on; },
    act(id, a) {
      const r = remote.get(id); if (!r) return;
      const ok = a && typeof a.k === 'string' && [a.x, a.z, a.yaw].every(Number.isFinite);
      r.act = ok ? { k: a.k, x: a.x, z: a.z, yaw: a.yaw, ey: a.ey > 0.8 && a.ey < 2 ? a.ey : 0 } : null;
      if (ok) r.actT = performance.now() - (+a.t || 0) * 1000;
    },
    // aksiku untuk disiarkan ke pemain lain (null = tidak sedang beraksi)
    get myAct() {
      const pc = inH && !visiting && mode === 'open' && cur;
      const k = pact ? pact.k : performance.now() - bowlAt < 1500 ? 'bowl' : pc ? 'pc' : inH && p.sit ? 'sit' : '';
      if (!k) return null;
      const a = (pact && pact.anchor) || { x: p.sit ? p.sit.tx : p.x, z: p.sit ? p.sit.tz : p.z, yaw: p.sit ? p.sit.yaw : p.yaw };
      const q = (v) => Math.round(v * 100) / 100;
      return { k, t: q(pact ? pact.t : 0), x: q(a.x - RX), z: q(a.z), yaw: q(a.yaw), ey: p.sit ? p.sit.ey : 0 };
    },
    // kucing hanya ada di rumah: c = sedang kugendong, x/z = posisi saat diturunkan
    get myCat() { return inH ? { c: cat.carried(), x: Math.round(cat.pos.x * 100) / 100, z: Math.round(cat.pos.z * 100) / 100 } : null; },
    catHeld(id, v) { if (!inH || !v || !remote.has(id)) return; if (v.c === true) cat.hold(id); else cat.release(id, v.x, v.z); },
    get myBook() { return books.held; },
    bookHeld(id, v) { const r = remote.get(id); if (r) { r.book = window.DDBooks.bookInfo(v); idleDrawn = false; } },
    get myPhone() { return myPhone(); },
    phoneHeld(id, v) { const r = remote.get(id); if (r) { r.phone = v; idleDrawn = false; } },
    pos(id) { const r = remote.get(id); return r ? { x: r.cx - RX, z: r.cz } : null; },
    // posisi terakhir dari jaringan (tetap terbarui walau render sedang berhenti)
    at(id) { const r = remote.get(id); return r ? { x: r.tx - RX, z: r.tz } : null; },
    emote(id, name) { const r = remote.get(id); if (!r) return; r.emo = name; r.emoT = performance.now() + 2500; showBubble(r, name); },
    get self() { return { x: p.x - RX, z: p.z, yaw: p.yaw, pitch: p.pitch, anim: Math.hypot(p.vx, p.vz) > 0.3 ? 'walk' : 'idle', sit: !!p.sit }; },
    // rumah: o = { own, layout, house }. Rumah sendiri tidak ditukar; rumah orang lain ditukar sementara (visitEnter).
    enterHouse(o) {
      [...remote.keys()].forEach(dropRemote);
      if (inL) loungeApi.exit();
      rgrp = hgrp; RX = 0; inH = true; idleDrawn = false;
      if (o.own) visitExit(); else visitEnter(o);
    },
    exitHouse() {
      if (!inH) return;
      [...remote.keys()].forEach(dropRemote);
      inH = false; visitExit();
    },
    get visiting() { return visiting; },
    autoSit() {
      if (!inL || p.sit || !lSeats.length) return;
      const free = lSeats.filter((s) => !loungeApi.seatTaken(s.i)).sort((a, b) => (lMode !== 'rapat' ? a.i - b.i : Math.hypot(a.x - LX, a.z - 4) - Math.hypot(b.x - LX, b.z - 4)))[0];
      if (free) loungeHooks.sit(free.i);
    },
    seatTaken(i) { for (const r of remote.values()) if (r.seat === i) return true; return false; },
  };

  /* ---------- API ruangan (dipakai panel Dekorasi) ---------- */
  const surfMat = { back: wallMats.back, left: wallMats.left, right: wallMats.right, floor: floorMat };
  const LOOK = { back: [0, 0.05], left: [Math.PI / 2, 0.05], right: [-Math.PI / 2, 0.05], floor: [0, -0.95] };
  window.DDRoom = {
    lounge: loungeApi,
    get tools() { return items.filter((i) => !CUSTOM[i.id]).map((i) => ({ id: i.id, title: i.title, group: i.group, color: i.color })); },
    emote(name) { myEmo = name; myEmoT = performance.now() + 2500; idleDrawn = false; },
    player(cfg) { avCfg = window.DDAvatar.norm(cfg); buildBody(); idleDrawn = false; },
    get playerCfg() { return { ...avCfg }; },
    sign(txt) { drawNeon((txt || '').trim().slice(0, 28) || 'My Dev Desk'); idleDrawn = false; },
    size: { back: [16, 5], left: [12, 5], right: [12, 5], floor: [16, 12] },
    get roomHeight() { return ROOMH; },
    height(v) {
      ROOMH = clamp(Math.round((+v || 5) * 2) / 2, 4, 10); rooms[0].h = ROOMH;
      ['back', 'left', 'right'].forEach((k) => { this.size[k][1] = ROOMH; });
      ents.forEach(clampWall); rebuildHouse(); idleDrawn = false;
    },
    set(name, spec) {
      const m = surfMat[name]; if (!m) return;
      if (m.userData.tex) { m.userData.tex.dispose(); m.userData.tex = null; }
      m.emissiveMap = null; m.emissive.setHex(0); m.emissiveIntensity = 1;
      const isFloor = name === 'floor';
      if (spec && spec.canvas) {
        const t = new T.CanvasTexture(spec.canvas); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
        if (spec.tile) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(spec.tile[0], spec.tile[1]); }
        m.userData.tex = t; m.map = t; m.emissiveMap = t; m.emissive.setHex(0xffffff); m.emissiveIntensity = isFloor ? 0.22 : 0.5; m.color.setHex(0xffffff);
      } else if (spec && spec.color) { m.map = null; m.color.set(spec.color); }
      else { m.map = isFloor ? floorTex : null; m.color.setHex(isFloor ? 0xffffff : WALL_C); }
      // foto/gambar buatan pengguna tidak diberi nat ubin
      if (isFloor) m.userData.hdBump = spec && spec.canvas ? null : 'tile';
      m.needsUpdate = true; idleDrawn = false;
    },
    look(name) {
      const [yaw, pitch] = LOOK[name] || LOOK.back;
      return new Promise((res) => {
        const from = { yaw: p.yaw, pitch: p.pitch }; let d = yaw - from.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        tw = { from, to: { yaw: from.yaw + d, pitch }, t0: performance.now(), ms: 600, res };
        idleDrawn = false;
      });
    },
  };

  /* ---------- hewan peliharaan: kucing (jalan acak, duduk, tidur, bisa dielus) ---------- */
  const catItem = { id: 'cat', pet: true, title: 'Mochi — elus', group: 'Hewan peliharaan', hl: 0, hlT: 0 };
  const cat = (() => {
    const root = new T.Group();
    // bagian tubuh dibangun cat.js; dibuat ulang setiap tampilan diganti
    let look = window.DDCat.norm(), guest = null, model = null, rig, head, eyes, legs, tail, height, size;
    function dress() {
      if (model) {
        root.remove(model);
        model.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); const i = pickables.indexOf(o); if (i >= 0) pickables.splice(i, 1); });
      }
      ({ model, rig, head, eyes, legs, tail, height, size } = window.DDCat.build(T, guest ? guest.look : look));
      model.traverse((o) => { if (o.isMesh) { o.userData.item = catItem; pickables.push(o); } });
      root.add(model); idleDrawn = false;
    }

    const heartTex = canvasTex(64, 64, (g) => {
      g.fillStyle = '#fb7185'; g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(4, 34, 10, 8, 32, 20); g.bezierCurveTo(54, 8, 60, 34, 32, 54); g.fill();
    });
    const hearts = Array.from({ length: 8 }, () => {
      const s = new T.Sprite(new T.SpriteMaterial({ map: heartTex, transparent: true, depthTest: false, toneMapped: false }));
      s.scale.setScalar(0.2); s.visible = false; s.renderOrder = 11; scene.add(s); return { s, life: 0 };
    });
    const spawnHeart = () => {
      const h = hearts.find((x) => x.life <= 0); if (!h) return;
      h.life = 1.4; h.s.visible = true; h.s.position.set(root.position.x + (Math.random() - 0.5) * 0.3, 0.75, root.position.z + (Math.random() - 0.5) * 0.3);
    };

    const st = { mode: 'sit', t: 3, yaw: 0, tx: 0, tz: 0, petT: 0, heartT: 0, meowT: 12, phase: 0, purrAt: -9,
      speed: 0.8, goal: null, follow: false, seekT: 0, eatT: 0, saveN: 0, hunger: 0.9, thirst: 0.9, carried: false, holder: null, name: 'Mochi', cuddleT: 0, editing: false,
      bot: null, riding: false, ride: 0 };
    const cur = { pitch: 0, y: 0, sq: 1, head: 0, eye: 1, hy: 0 };
    const NKEY = 'catneeds', NAMEKEY = 'catname', LOOKKEY = 'catlook', HUNGRY = 0.4, HUNGER_S = 1500, THIRST_S = 900;
    root.position.set(1.5, 0, 0.8);
    dress();
    scene.add(root);
    const getName = () => (guest ? guest.name : st.name);
    let lookT = 0;
    const setLook = (cfg) => {
      if (guest) return;
      look = window.DDCat.norm(cfg); dress();
      clearTimeout(lookT); lookT = setTimeout(() => store && Promise.resolve(store.set({ [LOOKKEY]: look })).catch(() => {}), 300);
    };
    // bertamu: pakai kucing tuan rumah (null = kembalikan kucingku)
    const setGuest = (data) => {
      const next = data ? { look: window.DDCat.norm(data.look), name: window.DDCat.cleanName(data.name) || 'Mochi' } : null;
      if (JSON.stringify(next) === JSON.stringify(guest)) return;
      guest = next; dress();
    };
    if (store) store.get(LOOKKEY).then((r) => { if (r[LOOKKEY]) { look = window.DDCat.norm(r[LOOKKEY]); dress(); } }).catch(() => {});

    const needSprite = new T.Sprite(new T.SpriteMaterial({ map: badgeTex(64, 'drumstick', '#fbbf24'), transparent: true, depthTest: false, toneMapped: false }));
    needSprite.scale.setScalar(0.28); needSprite.visible = false; needSprite.renderOrder = 11; scene.add(needSprite);
    const needTexs = { food: needSprite.material.map, water: badgeTex(64, 'drop', '#60a5fa') };

    const saveNeeds = () => store && Promise.resolve(store.set({ [NKEY]: { h: st.hunger, w: st.thirst, ts: Date.now() } })).catch(() => {});
    if (store) store.get(NKEY).then((r) => {
      const d = r[NKEY]; if (!d || typeof d.h !== 'number' || typeof d.w !== 'number') return;
      const el = Math.max(0, (Date.now() - (d.ts || Date.now())) / 1000);
      st.hunger = Math.min(d.h, Math.max(0.25, d.h - el / HUNGER_S)); st.thirst = Math.min(d.w, Math.max(0.25, d.w - el / THIRST_S));
    }).catch(() => {});
    if (store) store.get(NAMEKEY).then((r) => { const n = typeof r[NAMEKEY] === 'string' && window.DDCat.cleanName(r[NAMEKEY]); if (n) st.name = n; }).catch(() => {});
    const setName = (n) => {
      n = window.DDCat.cleanName(n); if (!n || guest) return;
      st.name = n; if (store) Promise.resolve(store.set({ [NAMEKEY]: n })).catch(() => {});
    };

    const nearestBowl = (kind) => {
      let best = null, bd = 1e9;
      ents.forEach((e) => {
        if (e.bowl !== kind || e.fill <= 0.02 || e.sup > 0.01) return;
        const d = Math.hypot(e.g.position.x - root.position.x, e.g.position.z - root.position.z); if (d < bd) { bd = d; best = e; }
      });
      return best;
    };
    function goBowl(b, kind) {
      const bp = b.g.position, a0 = Math.atan2(root.position.x - bp.x, root.position.z - bp.z);
      for (let i = 0; i < 8; i++) {
        const a = a0 + i * Math.PI / 4, x = bp.x + Math.sin(a) * 0.42, z = bp.z + Math.cos(a) * 0.42;
        if (!blocked(x, z, true)) { st.tx = x; st.tz = z; st.mode = 'walk'; st.t = 25; st.speed = 1.1; st.goal = { e: b, kind }; st.follow = false; st.bot = null; return true; }
      }
      return false;
    }
    function seek() {
      const order = st.thirst < st.hunger ? ['water', 'food'] : ['food', 'water'];
      for (const kind of order) {
        if ((kind === 'food' ? st.hunger : st.thirst) >= HUNGRY) continue;
        const b = nearestBowl(kind); if (b && goBowl(b, kind)) return true;
      }
      return false;
    }
    /* kucing vs robot: dikejar, lalu ditunggangi atau dicakar sampai kabur */
    const findBot = () => { const room = roomAt(root.position.x, root.position.z); return ents.find((e) => e.type === 'robot' && !e.ghost && roomAt(e.g.position.x, e.g.position.z) === room) || null; };
    function getOff() {
      st.riding = false; root.position.y = 0;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, x = root.position.x + Math.sin(a) * 0.7, z = root.position.z + Math.cos(a) * 0.7;
        if (!blocked(x, z, true)) { root.position.x = x; root.position.z = z; return; }
      }
    }
    function meetBot(e) {
      meow('chirp'); spawnHeart();
      if (loudness() > 0) SFX.play('robot');
      if (Math.random() < 0.5) { st.riding = true; st.ride = 8 + Math.random() * 8; st.mode = 'sit'; return; }
      // robot berputar kaget atau menjauh
      const g = e.g.position, dx = g.x - root.position.x, dz = g.z - root.position.z, d = Math.hypot(dx, dz) || 1;
      Object.assign(e.bot || (e.bot = {}), Math.random() < 0.5 ? { mode: 'spin', t: 1.6 } : { mode: 'walk', t: 4, tx: g.x + (dx / d) * 1.5, tz: g.z + (dz / d) * 1.5 });
      st.mode = 'swat'; st.t = 1.6;
    }
    function choose() {
      if (st.riding) getOff();
      st.goal = null; st.follow = false; st.bot = null; st.speed = 0.5 + Math.random() * 0.6;
      const needy = Math.min(st.hunger, st.thirst) < HUNGRY;
      if (needy && st.seekT <= 0) { if (seek()) return; st.seekT = 8; }
      if (!needy && Math.random() < 0.18) {
        const bot = findBot();
        if (bot) { st.bot = bot; st.mode = 'walk'; st.t = 15; st.speed = 1.3; return; }
      }
      const r = Math.random(), far = Math.hypot(p.x - root.position.x, p.z - root.position.z);
      if (r < 0.3 || (needy && r < 0.55)) {
        for (let i = 0; i < 12; i++) {
          const [x, z] = rndPt(roomAt(root.position.x, root.position.z));
          if (!blocked(x, z, true)) { st.tx = x; st.tz = z; st.mode = 'walk'; st.t = 14; return; }
        }
      }
      if (!needy && r >= 0.3 && r < 0.4) { // zoomies
        for (let i = 0; i < 12; i++) {
          const [x, z] = rndPt(roomAt(root.position.x, root.position.z));
          if (!blocked(x, z, true)) { st.tx = x; st.tz = z; st.mode = 'walk'; st.t = 8; st.speed = 2.2; return; }
        }
      }
      if (r >= 0.4 && r < 0.5 && far < 9) { st.mode = 'walk'; st.follow = true; st.t = 10; st.speed = 0.9; return; }
      const pick = r < 0.58 ? 'look' : r < 0.66 ? 'stretch' : r < 0.78 ? 'sit' : r < 0.9 ? 'groom' : needy ? 'sit' : 'sleep';
      st.mode = pick;
      st.t = pick === 'sleep' ? 8 + Math.random() * 12 : pick === 'stretch' ? 2.5 : 2 + Math.random() * 5;
    }
    const turn = (want, k) => { st.yaw += ((((want - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * k; };
    function startEat() {
      const g = st.goal; if (!g || !ents.includes(g.e) || g.e.fill <= 0.02) { choose(); return; }
      st.mode = 'eat'; st.t = 10; st.eatT = 0;
    }

    // suara kucing: makin jauh makin pelan, kucing kecil bersuara lebih tinggi
    const loudness = () => (st.carried ? 1 : Math.max(0, 1 - Math.hypot(p.x - root.position.x, p.z - root.position.z) / 10));
    const pitch = () => size ** -0.8;
    const meow = (kind) => { const v = loudness(); if (v > 0) SFX.meow(kind, pitch(), v); };
    const purr = () => { const v = loudness(); if (v > 0 && SFX.purr) SFX.purr(pitch(), v); };
    function pet() {
      if (st.carried || st.riding) { st.cuddleT = 0; spawnHeart(); } else { st.petT = 3; st.bot = null; st.mode = 'pet'; st.goal = null; st.follow = false; spawnHeart(); spawnHeart(); }
      const now = performance.now() / 1000;
      if (now - st.purrAt > 2.2) { st.purrAt = now; meow('short'); purr(); }
    }
    const status = () => {
      const s = [st.hunger < HUNGRY && 'lapar', st.thirst < HUNGRY && 'haus'].filter(Boolean);
      const who = st.holder && remote.get(st.holder);
      return getName() + (who ? ' — digendong ' + (window.DDCat.cleanName(who.name) || 'tamu') : st.carried ? ' — digendong [C turunkan · N nama]' : (st.riding ? ' — naik robot' : ' — elus') + ' [C gendong · N nama]') + (s.length ? ' (' + s.join(' & ') + ')' : '');
    };
    function carry() {
      if (st.carried) {
        st.carried = false;
        const x = p.x - Math.sin(p.yaw) * 0.8, z = p.z - Math.cos(p.yaw) * 0.8;
        if (!blocked(x, z, true)) { root.position.x = x; root.position.z = z; } else { root.position.x = p.x; root.position.z = p.z; }
        root.position.y = 0; st.yaw = p.yaw + Math.PI; meow('chirp'); choose(); return;
      }
      if (st.holder) { SFX.bump(); return; }
      st.carried = true; st.mode = 'sit'; st.goal = null; st.follow = false; st.bot = null; st.riding = false; st.petT = 0; st.cuddleT = 0; meow('meow'); spawnHeart();
    }
    // pemain lain menggendong kucing: kucing di layarku ikut pindah ke pelukannya
    function hold(id) {
      if (st.carried) return;
      if (st.holder !== id) meow('short');
      st.holder = id; st.mode = 'sit'; st.goal = null; st.follow = false; st.bot = null; st.riding = false; st.petT = 0; spawnHeart();
    }
    function release(id, x, z) {
      if (st.holder !== id) return;
      st.holder = null;
      if (Number.isFinite(x) && Number.isFinite(z)) { root.position.x = x; root.position.z = z; }
      root.position.y = 0; choose();
    }

    function update(dt, t) {
      const pos = root.position; let walking = false;
      if (!st.carried && !st.holder && !st.riding && blocked(pos.x, pos.z, true)) {
        for (let i = 0; i < 40; i++) { const [x, z] = rndPt(rooms[Math.floor(Math.random() * rooms.length)]); if (!blocked(x, z, true)) { pos.x = x; pos.z = z; break; } }
      }
      st.t -= dt; st.seekT -= dt;
      st.hunger = Math.max(0, st.hunger - dt / HUNGER_S); st.thirst = Math.max(0, st.thirst - dt / THIRST_S);
      st.saveN -= dt; if (st.saveN <= 0) { st.saveN = 15; saveNeeds(); }
      catItem.title = status();
      const weak = Math.min(st.hunger, st.thirst) < 0.12;
      if (st.carried) {
        pos.set(p.x - Math.sin(p.yaw) * 0.6 + Math.cos(p.yaw) * 0.2, p.fy + p.ey - 0.78, p.z - Math.cos(p.yaw) * 0.6 - Math.sin(p.yaw) * 0.2);
        st.yaw = p.yaw + 0.4; st.mode = 'sit';
        st.cuddleT -= dt; if (st.cuddleT <= 0) { st.cuddleT = 2.2; spawnHeart(); purr(); }
      } else if (st.holder) {
        const r = remote.get(st.holder);
        if (!r) release(st.holder);
        else {
          pos.set(r.cx - Math.sin(r.cyaw) * 0.4, (r.fy || 0) + (r.seat != null ? 1.35 : EYE) - 0.78, r.cz - Math.cos(r.cyaw) * 0.4);
          st.yaw = r.cyaw + 0.4; st.mode = 'sit';
        }
      } else if (st.editing) {
        st.mode = 'sit';
      } else if (st.riding) {
        st.ride -= dt;
        const b = st.bot;
        if (st.ride <= 0 || !ents.includes(b)) choose(); else { pos.set(b.g.position.x, 0.98, b.g.position.z); st.yaw = b.g.rotation.y; }
      } else if (st.petT > 0) {
        st.petT -= dt; turn(Math.atan2(p.x - pos.x, p.z - pos.z), Math.min(1, dt * 5));
        st.heartT -= dt; if (st.heartT <= 0) { st.heartT = 0.35; spawnHeart(); }
        if (st.petT <= 0) choose();
      } else if (st.mode === 'walk') {
        if (st.follow) { st.tx = p.x; st.tz = p.z; }
        else if (st.bot) { st.tx = st.bot.g.position.x; st.tz = st.bot.g.position.z; }
        const dx = st.tx - pos.x, dz = st.tz - pos.z, dist = Math.hypot(dx, dz), arrived = dist < (st.follow ? 1.3 : st.bot ? 0.75 : 0.15);
        turn(Math.atan2(dx, dz), Math.min(1, dt * 5));
        if (st.bot && !ents.includes(st.bot)) choose();
        else if (arrived || st.t <= 0) { if (arrived && st.goal) startEat(); else if (arrived && st.bot) meetBot(st.bot); else choose(); }
        else {
          const v = st.speed * (weak ? 0.6 : 1), nx = pos.x + Math.sin(st.yaw) * v * dt, nz = pos.z + Math.cos(st.yaw) * v * dt;
          if (blocked(nx, nz, true)) choose(); else { pos.x = nx; pos.z = nz; walking = true; }
        }
      } else if (st.mode === 'eat') {
        const g = st.goal, b = g && ents.includes(g.e) ? g.e : null;
        if (!b || b.fill <= 0.01) { saveLayout(); saveNeeds(); choose(); }
        else {
          const bp = b.g.position; turn(Math.atan2(bp.x - pos.x, bp.z - pos.z), Math.min(1, dt * 6));
          const food = g.kind === 'food', rate = food ? 0.18 : 0.25;
          if (food) st.hunger = Math.min(1, st.hunger + dt * rate); else st.thirst = Math.min(1, st.thirst + dt * rate);
          b.fill = Math.max(0, b.fill - dt * 0.04); updateBowl(b);
          st.eatT -= dt; if (st.eatT <= 0) { st.eatT = food ? 0.45 : 0.6; if (Math.hypot(p.x - pos.x, p.z - pos.z) < 8) food ? SFX.eat() : SFX.drink(); }
          if ((food ? st.hunger : st.thirst) >= 0.98 || st.t <= 0) { saveLayout(); saveNeeds(); choose(); }
        }
      } else if (st.t <= 0) choose();
      else if (st.mode === 'swat' && ents.includes(st.bot)) turn(Math.atan2(st.bot.g.position.x - pos.x, st.bot.g.position.z - pos.z), Math.min(1, dt * 8));
      else if (st.seekT <= 0 && !st.goal && Math.min(st.hunger, st.thirst) < HUNGRY) { if (!seek()) st.seekT = 8; }

      const needKind = st.mode === 'eat' ? null : st.hunger < HUNGRY && st.hunger <= st.thirst ? 'food' : st.thirst < HUNGRY ? 'water' : null;
      needSprite.visible = !!needKind && !st.editing;
      if (needKind) { needSprite.material.map = needTexs[needKind]; needSprite.position.set(pos.x, pos.y + height + Math.sin(t * 3) * 0.04, pos.z); }

      st.meowT -= dt;
      if (st.meowT <= 0) {
        st.meowT = needKind ? 5 + Math.random() * 6 : 9 + Math.random() * 14;
        if (st.mode === 'sleep') purr();
        else if (st.mode !== 'eat') meow(needKind ? 'hungry' : Math.random() < 0.3 ? 'chirp' : Math.random() < 0.5 ? 'short' : 'meow');
      }

      const m = st.mode, sitting = m === 'sit' || m === 'groom' || m === 'pet' || m === 'look', sleeping = m === 'sleep', k = Math.min(1, dt * 6), run = st.speed > 1.5;
      const tg = { pitch: sitting ? -0.5 : m === 'stretch' ? 0.35 : m === 'eat' ? 0.15 : 0, y: sitting ? 0.11 : sleeping ? -0.02 : 0, sq: sleeping ? 0.72 : 1,
        head: sleeping ? 0.55 : m === 'groom' ? 0.45 + 0.35 * Math.sin(t * 9) : m === 'pet' ? -0.2 : m === 'eat' ? 0.75 + 0.1 * Math.sin(t * 9) : m === 'stretch' ? -0.3 : 0,
        eye: sleeping || m === 'pet' ? 0.08 : 1, hy: m === 'look' ? Math.sin(t * 1.6) * 0.8 : 0 };
      for (const key in tg) cur[key] += (tg[key] - cur[key]) * k;
      st.phase += walking ? dt * (run ? 16 : 9) : 0;
      rig.rotation.x = cur.pitch;
      rig.position.y = cur.y + (walking ? Math.abs(Math.sin(st.phase)) * (run ? 0.03 : 0.012) : 0);
      rig.scale.set(1, cur.sq * (1 + 0.025 * Math.sin(t * (sleeping ? 2 : 3))), 1);
      head.rotation.x = cur.head; head.rotation.y = cur.hy; eyes.forEach((e) => { e.scale.y = Math.max(0.1, cur.eye); });
      legs.forEach((l, i) => { l.rotation.x = walking ? Math.sin(st.phase + (i === 1 || i === 2 ? Math.PI : 0)) * 0.7 : l.rotation.x * (1 - k); });
      if (m === 'swat') legs[0].rotation.x = -1.1 + Math.sin(t * 16) * 0.5;
      tail.rotation.x = (needKind ? -0.25 : -0.7) - (walking ? 0.3 : 0); tail.rotation.z = Math.sin(t * (m === 'pet' ? 6 : 2)) * 0.35;
      root.rotation.y = st.yaw;
      hearts.forEach((h) => {
        if (h.life <= 0) return;
        h.life -= dt; h.s.position.y += dt * 0.5; h.s.material.opacity = Math.max(0, h.life / 1.4);
        if (h.life <= 0) h.s.visible = false;
      });
    }
    // mode dandan: kucing diam di depan pemain; kembalikan sudut pandang awal kamera
    function pose(on) {
      st.editing = on; if (!on) { choose(); return 0; }
      if (st.carried) carry();
      for (const d of [1.2, 0.9, 1.5]) {
        const x = p.x - Math.sin(p.yaw) * d, z = p.z - Math.cos(p.yaw) * d;
        if (!blocked(x, z, true) && roomAt(x, z) === roomAt(p.x, p.z)) { root.position.x = x; root.position.z = z; break; }
      }
      root.position.y = 0; st.petT = 0; st.goal = null; st.follow = false; st.bot = null; st.riding = false; st.mode = 'sit';
      st.yaw = Math.atan2(p.x - root.position.x, p.z - root.position.z); root.rotation.y = st.yaw;
      return st.yaw;
    }
    return { update, pet, carry, hold, release, setName, setLook, setGuest, pose, pos: root.position, carried: () => st.carried, holder: () => st.holder, getName,
      getLook: () => ({ ...(guest ? guest.look : look) }), share: () => ({ look, name: st.name }), guest: () => !!guest, size: () => size,
      dist: () => Math.hypot(p.x - root.position.x, p.z - root.position.z) };
  })();
  window.DDRoom.cat = { share: cat.share, visit: cat.setGuest };

  /* ---------- kucing: gendong & ganti nama (tombol C / N, atau bar di layar) ---------- */
  const catBar = document.createElement('div'); catBar.id = 'catbar';
  catBar.innerHTML = '<button type="button" data-a="carry"></button><button type="button" data-a="name">' + DDIcon.html('pencil') + ' Nama <kbd>N</kbd></button><button type="button" data-a="look">' + DDIcon.html('user') + ' Dandani <kbd>U</kbd></button>';
  const catBox = document.createElement('div'); catBox.id = 'catname';
  catBox.innerHTML = '<div class="cn-card"><b>Nama kucing</b><input type="text" maxlength="16" autocomplete="off" spellcheck="false"><div class="cn-row"><button type="button" data-a="ok">Simpan</button><button type="button" data-a="no">Batal</button></div></div>';
  document.body.append(catBar, catBox);
  const catIn = catBox.querySelector('input'), carryBtn = catBar.querySelector('[data-a=carry]');
  const nameBtn = catBar.querySelector('[data-a=name]'), lookBtn = catBar.querySelector('[data-a=look]');
  let catBarOn = false, catCarryTxt = '';
  const catNaming = () => catBox.classList.contains('on');
  function openCatName() {
    if (catNaming() || cat.guest()) return;
    keys.clear(); if (document.exitPointerLock) document.exitPointerLock();
    catIn.value = cat.getName(); catBox.classList.add('on'); setTimeout(() => { catIn.focus(); catIn.select(); }, 0); SFX.click();
  }
  function closeCatName(save) {
    if (!catNaming()) return;
    if (save) { cat.setName(catIn.value); SFX.click(); }
    catBox.classList.remove('on'); catIn.blur(); tryLock();
  }
  catBox.addEventListener('click', (e) => { const a = e.target.dataset && e.target.dataset.a; if (a === 'ok') closeCatName(true); else if (a === 'no' || e.target === catBox) closeCatName(false); });
  catIn.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); closeCatName(true); } else if (e.key === 'Escape') { e.preventDefault(); closeCatName(false); }
  });
  catBar.addEventListener('click', (e) => {
    const a = e.target.dataset && e.target.dataset.a; if (!a) return;
    if (a === 'carry') { if (!cat.carried() && books.held) note('Taruh dulu bukunya di meja atau rak'); else cat.carry(); } else if (a === 'look') startCatEdit(); else openCatName();
  });
  function catBarTick() {
    const on = mode === 'free' && !flat && !editing && !pedit && !inL && !catNaming() && !cat.holder() && (cat.carried() || cat.dist() < 2.2);
    if (on !== catBarOn) { catBarOn = on; catBar.classList.toggle('on', on); }
    if (on) nameBtn.hidden = lookBtn.hidden = cat.guest();
    if (on) { const txt = DDIcon.html('hand') + (cat.carried() ? ' Turunkan <kbd>C</kbd>' : ' Gendong <kbd>C</kbd>'); if (txt !== catCarryTxt) { catCarryTxt = txt; carryBtn.innerHTML = txt; } }
  }

  /* ---------- foto & pigura (diatur dari panel Dekorasi) ---------- */
  const PH = { map: new Map(), tex: new Map(), placing: null, drag: null, sel: null, onPick: null, onMove: null };
  const WALL_L = { back: 8, left: 6, right: 6 };
  const FRAME_C = { hitam: 0x111318, kayu: 0x8a5a34, putih: 0xeeeeee, emas: 0xc9a227 };
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  const photoGroup = new T.Group(); scene.add(photoGroup);
  const phH = (s) => s.w * (s.ar || 0.75);
  function pose(g, s) {
    const L = WALL_L[s.wall] - s.w / 2 - 0.15;
    s.u = clamp(s.u, -L, L); s.y = clamp(s.y, 0.45 + phH(s) / 2, ROOMH - 0.15 - phH(s) / 2);
    if (s.wall === 'back') { g.position.set(s.u, s.y, -5.96); g.rotation.y = 0; }
    else if (s.wall === 'left') { g.position.set(-7.96, s.y, s.u); g.rotation.y = Math.PI / 2; }
    else { g.position.set(7.96, s.y, s.u); g.rotation.y = -Math.PI / 2; }
  }
  function texFor(img, cb) {
    let e = PH.tex.get(img);
    if (!e) {
      e = { t: null, cbs: [] }; PH.tex.set(img, e);
      new T.TextureLoader().load(img, (t) => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; e.t = t; e.cbs.splice(0).forEach((f) => f(t)); });
    }
    if (e.t) cb(e.t); else e.cbs.push(cb);
  }
  function buildFrame(s, ghost) {
    const w = s.w, h = phH(s), b = s.frame === 'tanpa' ? 0.005 : 0.05, g = new T.Group();
    const fm = new T.MeshStandardMaterial({ color: FRAME_C[s.frame] || FRAME_C.hitam, roughness: 0.5, transparent: !!ghost, opacity: ghost ? 0.7 : 1 });
    const border = new T.Mesh(new T.BoxGeometry(w + b * 2, h + b * 2, 0.04), fm); border.position.z = 0.02;
    const face = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: 0x6b7280, toneMapped: false, transparent: !!ghost, opacity: ghost ? 0.85 : 1 }));
    face.position.z = 0.042;
    border.userData.pid = face.userData.pid = s.id;
    g.add(border, face); g.userData.border = border; g.userData.hit = [border, face];
    texFor(s.img, (t) => { face.material.map = t; face.material.color.setHex(0xffffff); face.material.needsUpdate = true; idleDrawn = false; });
    return g;
  }
  function dropFrame(g) { photoGroup.remove(g); g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  function applySel() {
    PH.map.forEach((e, id) => { const m = e.g.userData.border.material; m.emissive.setHex(id === PH.sel ? 0xf472b6 : 0); m.emissiveIntensity = 0.9; });
    idleDrawn = false;
  }
  function rayWall(cx, cy) {
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction, c = [];
    if (d.z < -1e-4) { const t = (-6 - o.z) / d.z; c.push({ t, wall: 'back', u: o.x + d.x * t, y: o.y + d.y * t }); }
    if (d.x < -1e-4) { const t = (-8 - o.x) / d.x; c.push({ t, wall: 'left', u: o.z + d.z * t, y: o.y + d.y * t }); }
    if (d.x > 1e-4) { const t = (8 - o.x) / d.x; c.push({ t, wall: 'right', u: o.z + d.z * t, y: o.y + d.y * t }); }
    return c.filter((h) => h.t > 0 && Math.abs(h.u) <= WALL_L[h.wall] && h.y > 0 && h.y < ROOMH).sort((a, b) => a.t - b.t)[0] || null;
  }
  const photoActive = () => editing;
  function endPlace(spec) {
    const pl = PH.placing; if (!pl) return;
    PH.placing = null; dropFrame(pl.g); tip.style.opacity = 0; canvas.classList.remove('place'); idleDrawn = false;
    pl.done(spec ? { ...pl.s } : null);
  }
  window.DDRoom.photos = {
    sync(list) {
      const seen = new Set();
      list.forEach((s) => {
        seen.add(s.id);
        const key = [s.img.length, s.img.slice(-24), s.frame, s.w, s.ar].join('|');
        let e = PH.map.get(s.id);
        if (!e || e.key !== key) { if (e) dropFrame(e.g); e = { g: buildFrame(s), key }; photoGroup.add(e.g); PH.map.set(s.id, e); }
        e.s = s; pose(e.g, s);
      });
      PH.map.forEach((e, id) => { if (!seen.has(id)) { dropFrame(e.g); PH.map.delete(id); } });
      const used = new Set(list.map((s) => s.img));
      PH.tex.forEach((e, img) => { if (!used.has(img) && !(PH.placing && PH.placing.s.img === img)) { if (e.t) e.t.dispose(); PH.tex.delete(img); } });
      applySel();
    },
    select(id) { PH.sel = id; applySel(); },
    place(spec, done) {
      endPlace(null);
      const s = { ...spec, wall: 'back', u: 0, y: 2.3 }, g = buildFrame(s, true);
      photoGroup.add(g); pose(g, s); PH.placing = { s, g, done };
      tip.innerHTML = 'Klik dinding untuk memasang foto<em>  [Esc batal]</em>'; tip.style.opacity = 1; canvas.classList.add('place'); idleDrawn = false;
    },
    cancel() { endPlace(null); },
    onPick(f) { PH.onPick = f; },
    onMove(f) { PH.onMove = f; },
  };
  canvas.addEventListener('pointermove', (e) => {
    if (PH.placing) {
      const h = rayWall(e.clientX, e.clientY);
      if (h) { Object.assign(PH.placing.s, { wall: h.wall, u: h.u, y: h.y }); pose(PH.placing.g, PH.placing.s); idleDrawn = false; }
      tip.style.left = e.clientX + 'px'; tip.style.top = e.clientY + 'px'; tip.style.transform = 'translate(14px,14px)';
    } else if (PH.drag) {
      const en = PH.map.get(PH.drag.id), h = en && rayWall(e.clientX, e.clientY);
      if (h) { Object.assign(en.s, { wall: h.wall, u: h.u, y: h.y }); pose(en.g, en.s); PH.drag.moved = true; idleDrawn = false; }
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!photoActive() || PH.placing) return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([...PH.map.values()].flatMap((x) => x.g.userData.hit), false)[0];
    const id = hit ? hit.object.userData.pid : null;
    PH.sel = id; applySel(); PH.onPick && PH.onPick(id);
    if (id) { PH.drag = { id, moved: false }; canvas.setPointerCapture(e.pointerId); }
  });
  canvas.addEventListener('pointerup', () => {
    if (PH.placing) { endPlace(true); return; }
    const d = PH.drag; PH.drag = null;
    if (d && d.moved && PH.onMove) { const en = PH.map.get(d.id); if (en) PH.onMove(d.id, en.s); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && PH.placing) { e.stopImmediatePropagation(); e.preventDefault(); endPlace(null); } }, true);
  let hover = null, drag = null, locked = false;
  const mouse = { x: 0, y: 0, nx: 0, ny: 0 };
  // Raycaster mengabaikan visible: benda di ruangan/lantai yang tidak dirender tidak boleh bisa disorot
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // dinding & lantai atas menghalangi kursor: tanpa ini benda di lantai/ruangan sebelah masih bisa disorot tembus
  const blockDist = () => {
    const list = [];
    rooms.forEach((r) => { if (r.fl && r.y0) list.push(r.fl); if (PARTS[r.id]) list.push(PARTS[r.id].walls); });
    const h = ray.intersectObjects(list, true).find((x) => shown(x.object));
    return h ? h.distance + 0.08 : Infinity;
  };
  function aim() {
    ndc.set(locked ? 0 : mouse.nx, locked ? 0 : mouse.ny);
    ray.setFromCamera(ndc, camera);
    const lim = blockDist(), a = aimAt(lim);
    return a && a.d > lim ? null : a;
  }
  function aimAt(lim) {
    const h = ray.intersectObjects(pickables, false).find((x) => x.distance <= lim && shown(x.object));
    if (!editing && !inL && !pact) { const dh = aimBook(h) || (books.held ? null : aimDish(h)); if (dh) return dh; }
    // Raycaster tidak peduli visible, jadi dicek sendiri
    if (!p.sit && !editing) {
      const mh = ray.intersectObject(mirrorMesh, false)[0];
      if (mh && (!h || mh.distance < h.distance)) return { mirror: true, d: mh.distance };
      if (inL && lSeatGroups.length) {
        const lh = ray.intersectObjects(lSeatGroups, true)[0];
        if (lh && (!h || lh.distance < h.distance)) { let o = lh.object; while (o && o.userData.seat === undefined) o = o.parent; if (o) return { seat: { name: loungeApi.seatTaken(o.userData.seat) ? 'Kursi (terisi)' : 'Kursi', lounge: o.userData.seat }, d: lh.distance, pt: lh.point }; }
      }
      const sg = ents.filter((e) => e.seat && e.g.visible).map((e) => e.g), sh = sg.length ? ray.intersectObjects(sg, true)[0] : null;
      if (sh && (!h || sh.distance < h.distance)) {
        let o = sh.object; while (o && !(o.userData && o.userData.ent)) o = o.parent;
        if (o) return { seat: o.userData.ent, d: sh.distance, pt: sh.point };
      }
    }
    if (inL && hallOn && hallHooks.pick && !editing) {
      const ph = hallHooks.pick(ray.ray);
      if (ph && (!h || ph.d < h.distance)) return { bowl: ph.ent, d: ph.d };
    }
    if (inL && lBoard.visible && !editing) {
      const wh = ray.intersectObject(lBoard, false)[0];
      if (wh && (!h || wh.distance < h.distance)) return { bowl: wbEnt, d: wh.distance };
    }
    if (!p.sit && !editing) {
      const bg = ents.filter((e) => (e.bowl || e.use || e.door) && e.g.visible).map((e) => e.g).concat([...linkDoors.values()].map((e) => e.g)), bh = bg.length ? ray.intersectObjects(bg, true)[0] : null;
      if (bh && (!h || bh.distance < h.distance)) {
        let o = bh.object; while (o && !(o.userData && o.userData.ent)) o = o.parent;
        if (o) return { bowl: o.userData.ent, d: bh.distance };
      }
    }
    if (!p.sit && !editing && !inL) {
      const gh = ray.intersectObject(gateHit, false)[0];
      if (gh && (!h || gh.distance < h.distance)) return { bowl: gateEnt, d: gh.distance };
      const ph = ray.intersectObjects(plazaHits, false)[0];
      if (ph && (!h || ph.distance < h.distance)) return { bowl: ph.object.userData.ent, d: ph.distance };
      const bk = riding ? null : ray.intersectObjects(bikes.map((b) => b.hit), false)[0];
      if (bk && (!h || bk.distance < h.distance)) return { bowl: bk.object.userData.bike.ent, d: bk.distance, bike: bk.object.userData.bike };
      const yh = yard && !indoors() ? yard.pick(ray.ray.origin, ray.ray.direction, 3.2) : null;
      if (yh && (!h || yh.d < h.distance)) return { bowl: yh.ent, d: yh.d };
    }
    return h ? { it: h.object.userData.item, d: h.distance } : null;
  }
  // teras terbuka dihitung luar rumah
  // lantai atas tempat pemain berdiri (null bila di lantai dasar/luar)
  const lvRoom = () => (p.up && rooms.find((c) => c.on === p.up && inR(c, p.x, p.z))) || null;
  // kamera bebas mode bangun (X) & dekorasi (B): p.x/p.z/p.up dipinjam sebagai titik fokus supaya semua aksi "di sini" mengikuti fokus & lantai yang dipilih
  const bcam = { on: false, tx: 0, tz: 0, up: null, yaw: 0, pitch: 0.9, dist: 10, saved: null };
  const upY = (id) => { const r = id && rooms.find((o) => o.id === id); return r ? (r.y0 || 0) + r.h + 0.29 : 0; };
  const curBase = () => bcam.on ? upY(bcam.up) : (lvRoom() || {}).y0 || 0;
  const indoors = () => !DDRc.builder.active && !bcam.on && (p.up ? inUpper(camera.position.x, camera.position.z) : inRoom(camera.position.x, camera.position.z)) && !roomAt(camera.position.x, camera.position.z).open;
  // duduk di kursi/sofa: kamera turun ke tinggi mata duduk, berdiri dengan WASD / Esc / Spasi
  let seatHover = null, mirrorHover = false, bowlHover = null;
  function turnYaw(yaw, ms = 450) {
    const from = { yaw: p.yaw, pitch: p.pitch }, d = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
    tw = { from, to: { yaw: from.yaw + d, pitch: -0.05 }, t0: performance.now(), ms, res() {} };
  }
  function sitOn(h) {
    if (h.seat.lounge !== undefined) { if (loungeHooks.sit && !loungeApi.seatTaken(h.seat.lounge)) loungeHooks.sit(h.seat.lounge); return; }
    const e = h.seat, g = e.g, r = g.rotation.y, sofa = e.seat === 'sofa';
    const [lx] = toLocal(h.pt.x - g.position.x, h.pt.z - g.position.z, r), [ox, oz] = toWorld(sofa ? clamp(lx, -0.5, 0.5) : 0, sofa ? 0.1 : 0, r);
    // sandaran kursi kantor & kursi kayu ada di +z; sofa, kursi bertema, dan varian kursi menghadap +z
    const yaw = sofa || !['kursi', 'kursimakan', 'bangku'].includes(e.type) ? r + Math.PI : r;
    p.sit = { cx: g.position.x, cz: g.position.z, tx: g.position.x + ox, tz: g.position.z + oz, yaw, ey: sofa ? 1.2 : 1.45 };
    keys.clear(); p.vx = p.vz = 0; setHover(null); SFX.click(); turnYaw(yaw);
  }
  function standUp(silent) {
    const s = p.sit; if (!s) return; if (pact && pact.dish) endAct(true); p.sit = null; tw = null;
    if (inL && !silent && loungeHooks.sit) loungeHooks.sit(null);
    // meja di depan & tembok di belakang bisa menutup keempat arah dekat, jadi cari makin jauh dan makin banyak arah agar tidak terjebak di dalam sofa
    const H = Math.PI / 2, Q = Math.PI / 4;
    for (const d of [1.0, 1.3, 0.8, 1.6, 2.0, 2.4]) for (const a of [0, H, -H, Math.PI, Q, -Q, 3 * Q, -3 * Q]) {
      const x = s.cx - Math.sin(s.yaw + a) * d, z = s.cz - Math.cos(s.yaw + a) * d;
      const free = p.up ? !upFurn(p.up, x, z) && !!window.DDBuild.stairStep(p.up, x, z, x, z, rooms) : !blocked(x, z);
      if (free) { p.x = x; p.z = z; p.vx = p.vz = 0; SFX.step(false); return; }
    }
  }
  function setHover(hit) {
    const seat = hit && hit.seat && hit.d <= 3.2 ? hit : null; seatHover = seat;
    const bowl = hit && hit.bowl && hit.d <= (hit.bowl.reach || 3.2) ? hit.bowl : null; bowlHover = bowl;
    const mir = !!hit && !!hit.mirror && hit.d <= 4; mirrorHover = mir; if (hit && (hit.seat || hit.mirror || hit.bowl)) hit = null;
    const it = hit ? hit.it : null, near = !!hit && hit.d <= REACH;
    const target = near ? it : null;
    if (hover !== target) { if (hover) hover.hlT = 0; hover = target; if (target) { target.hlT = 1; SFX.hover(); } }
    canvas.classList.toggle('hot', near || !!seat || mir || !!bowl);
    if (bowl) {
      tip.innerHTML = '<small>' + bowl.name + '</small>' + (bowl.board ? 'Tulis / gambar bersama' : bowl.yard ? bowl.label : bowl.gate ? (bowl.plaza ? 'Masuk ' + bowl.name : 'Buka menu gerbang') : bowl.bike ? 'Naik sepeda' : bowl.hall ? bowl.hint : bowl.door ? (bowl.dOpen ? 'Tutup pintu' : 'Buka pintu') : bowl.use ? bowl.hint || USES[bowl.use].label : 'Isi ulang (' + Math.round(bowl.fill * 100) + '%)') + '<em>  [E / klik]</em>';
      tip.style.left = locked ? '50%' : mouse.x + 'px'; tip.style.top = locked ? '50%' : mouse.y + 'px';
      tip.style.transform = locked ? 'translate(-50%,26px)' : 'translate(14px,14px)'; tip.style.opacity = 1;
    } else if (mir) {
      tip.innerHTML = '<small>Cermin</small>Edit pemain<em>  [E / klik]</em>';
      tip.style.left = locked ? '50%' : mouse.x + 'px'; tip.style.top = locked ? '50%' : mouse.y + 'px';
      tip.style.transform = locked ? 'translate(-50%,26px)' : 'translate(14px,14px)'; tip.style.opacity = 1;
    } else if (seat) {
      tip.innerHTML = '<small>Duduk</small>' + seat.seat.name + '<em>  [E / klik]</em>';
      tip.style.left = locked ? '50%' : mouse.x + 'px'; tip.style.top = locked ? '50%' : mouse.y + 'px';
      tip.style.transform = locked ? 'translate(-50%,26px)' : 'translate(14px,14px)'; tip.style.opacity = 1;
    } else if (it) {
      tip.innerHTML = '<small>' + it.group + '</small>' + it.title + '<em>' + (near ? (locked ? '  [E / klik]' : '  [klik]') : '  — dekati dulu') + '</em>';
      tip.style.left = locked ? '50%' : mouse.x + 'px'; tip.style.top = locked ? '50%' : mouse.y + 'px';
      tip.style.transform = locked ? 'translate(-50%,26px)' : 'translate(14px,14px)'; tip.style.opacity = 1;
    } else if (inL && p.sit) {
      tip.innerHTML = '<small>Sedang duduk</small>WASD / Esc berdiri<em>  [Z zoom' + (lScreen.visible ? ' · X layar penuh' : '') + ']</em>';
      tip.style.left = '50%'; tip.style.top = '78%'; tip.style.transform = 'translate(-50%,0)'; tip.style.opacity = 0.85;
    } else tip.style.opacity = 0;
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'free') return;
    // saat mouse terkunci setPointerCapture melempar InvalidStateError dan klik jadi hilang
    // kunci yang masih diproses belum muncul di pointerLockElement, jadi tetap perlu try
    try { if (!document.pointerLockElement) canvas.setPointerCapture(e.pointerId); } catch { /* mouse sedang dikunci */ }
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
    if (sportOpen()) sportPointer('down', e);
    else if (partyOpen()) partyPointer('down', e);
  });
  function sportPointer(type, e) {
    ray.setFromCamera(ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    window.DDSports.pointer(type, ray);
  }
  function partyPointer(type, e) {
    ray.setFromCamera(ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    window.DDPartyApp.pointer(type, ray);
  }
  canvas.addEventListener('pointermove', (e) => {
    if (mode === 'free' && sportOpen()) sportPointer('move', e);
    else if (mode === 'free' && partyOpen()) partyPointer('move', e);
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.nx = (e.clientX / innerWidth) * 2 - 1; mouse.ny = -(e.clientY / innerHeight) * 2 + 1;
    if (!drag || locked || mode !== 'free' || mpOpen()) return;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) drag.moved = true;
    if (drag.moved && !gameOpen()) {
      // mode bangun arena: yang diputar kamera melayangnya, bukan pandangan pemain
      if (DDRc.builder.active) DDRc.builder.orbit(e.clientX - drag.x, e.clientY - drag.y);
      else if (bcam.on) { bcam.yaw -= (e.clientX - drag.x) * 0.005; bcam.pitch = clamp(bcam.pitch + (e.clientY - drag.y) * 0.005, 0.15, 1.5); }
      else { p.yaw -= (e.clientX - drag.x) * 0.004; p.pitch = clamp(p.pitch - (e.clientY - drag.y) * 0.004, -1.4, 1.4); }
      canvas.classList.add('drag');
    }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    canvas.classList.remove('drag');
    const d = drag; drag = null;
    // menyeret untuk membidik tetap dihitung sebagai pukulan
    if (d && mode === 'free' && sportOpen()) { sportPointer('up', e); return; }
    if (d && mode === 'free' && partyOpen()) { partyPointer('up', e); return; }
    if (d && mode === 'free' && DDRc.builder.active) {
      // bidik dulu titik yang diklik (di layar sentuh tidak ada gerak kursor sebelumnya)
      if (!d.moved && e.button === 0) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.off = false; DDRc.builder.update(); DDRc.builder.click(); idleDrawn = false; }
      return;
    }
    if (d && mode === 'free' && bcam.on && builder.active) { if (!d.moved && e.button === 0) builder.click(); return; }
    if (!d || d.moved || mode !== 'free' || editing) return;
    if (gameOpen()) { // klik langsung ke meja catur 3D
      ray.setFromCamera(ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
      DDGames.click(ray); return;
    }
    if (hover) { if (hover.pet) cat.pet(); else openItem(hover); }
    else if (bowlHover) activate(bowlHover);
    else if (seatHover) sitOn(seatHover);
    else if (mirrorHover) startPlayerEdit();
    else if (!TOUCH && !locked && !mpOpen()) tryLock();
  });
  // editor Kelas (overlay layar penuh): klik/tombol di dalamnya tidak boleh mengunci mouse atau menjalankan pintasan dunia
  const kelEd = () => { const e = document.getElementById('kl-ed'); return !!e && e.style.display === 'flex'; };
  const mpOpen = () => kelEd() || !!document.querySelector('#mp-emo.on, #mp-phone.on, #mp-logs.on, #mp-gate.on, #arena.on');
  document.addEventListener('mousemove', (e) => {
    if (mode !== 'free' || flat || editing || pedit || TOUCH || mpOpen()) return;
    // putar kamera dari gerak mouse hanya di mode crosshair (kursor terkunci); mode kursor bebas tidak memutar
    if (!locked || document.pointerLockElement !== canvas) return;
    p.yaw -= e.movementX * 0.0022 * camera.fov / FOV; p.pitch = clamp(p.pitch - e.movementY * 0.0022 * camera.fov / FOV, -1.4, 1.4);
  });
  document.addEventListener('pointerlockerror', () => { lockTries = Math.max(lockTries, 4); });
  // gestur apa pun di halaman (bukan UI) memicu kunci mouse
  const gestureLock = (e) => {
    if (mode === 'free' && !flat && !editing && !pedit && !bcam.on && !locked && !DDRc.builder.active && !gameOpen() && !mpOpen() && !e.target.closest('#panel, header, .editbar, #catbar, #heldbar, #catname, #wallui, #tvweb, #mp-phone, #mp-emo, #mp-logs, #mp-gate, input, select, textarea, button, a')) tryLock();
  };
  addEventListener('pointerdown', gestureLock, { capture: true });
  addEventListener('mousedown', gestureLock, { capture: true });
  addEventListener('click', gestureLock, { capture: true });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    // kunci yang baru terkabul setelah layar 3D terbuka dilepas lagi, supaya tombolnya bisa diklik
    if (locked && s3d.isOpen) document.exitPointerLock();
    document.body.classList.toggle('locked', locked);
    if (locked) SFX.lock();
  });
  function tryLock() {
    if (TOUCH || locked || wall.isOpen || kelEd() || !canvas.requestPointerLock) return;
    try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* butuh gestur */ }
  }
  // tombol jalan juga merupakan gestur: langsung masuk mode tanpa kursor
  addEventListener('keydown', (e) => {
    if (mode === 'free' && !editing && !pedit && !bcam.on && !locked && !DDRc.builder.active && !gameOpen() && !kelEd() && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) tryLock();
  });

  const keys = new Set();
  const sndBtn = $('snd');
  const syncSnd = () => { DDIcon.set(sndBtn, SFX.muted ? 'sound-off' : 'sound-on'); sndBtn.classList.toggle('off', SFX.muted); };
  sndBtn.addEventListener('click', () => { SFX.setMuted(!SFX.muted); syncSnd(); sndBtn.blur(); });
  const bgmBtn = $('bgm');
  const syncBgm = () => bgmBtn.classList.toggle('off', !SFX.music);
  const toggleBgm = () => { SFX.setMusic(!SFX.music); syncBgm(); };
  bgmBtn.addEventListener('click', () => { toggleBgm(); bgmBtn.blur(); });
  const skyBtn = $('skybtn');
  skyBtn.addEventListener('click', () => { skyBtn.blur(); weather.menu(); });
  const hudBtn = $('hudbtn');
  const setHud = (hidden) => {
    document.body.classList.toggle('nohud', hidden);
    hudBtn.title = (hidden ? 'Tampilkan' : 'Sembunyikan') + ' HUD (I)';
    hudBtn.setAttribute('aria-pressed', hidden);
  };
  const toggleHud = () => {
    const hidden = !document.body.classList.contains('nohud');
    setHud(hidden); localStorage.setItem('nohud', hidden ? '1' : '');
    if (hidden) note('HUD disembunyikan · tekan I untuk menampilkan');
  };
  setHud(!!localStorage.getItem('nohud'));
  hudBtn.addEventListener('click', () => { hudBtn.blur(); toggleHud(); });
  // bar bantuan tombol: tersembunyi sampai diminta
  const keysBtn = $('keysbtn');
  const setKeys = (shown) => {
    document.body.classList.toggle('keys', shown);
    keysBtn.title = (shown ? 'Sembunyikan' : 'Tampilkan') + ' bantuan tombol (/)';
    keysBtn.setAttribute('aria-pressed', shown);
  };
  const toggleKeys = () => {
    const shown = !document.body.classList.contains('keys');
    setKeys(shown); localStorage.setItem('keyhint', shown ? '1' : '');
  };
  setKeys(!!localStorage.getItem('keyhint'));
  keysBtn.addEventListener('click', () => { keysBtn.blur(); toggleKeys(); });
  SFX.load().then(() => { syncSnd(); syncBgm(); });
  addEventListener('pointerdown', () => SFX.unlock(), { capture: true });
  addEventListener('keydown', () => SFX.unlock(), { capture: true });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#panel button, #panel .tab, #panel a, header button, header select');
    if (b && !/^(mode3d|closeP)$/.test(b.id)) SFX.click();
  });
  addEventListener('keydown', (e) => {
    if (gameOpen() || kelEd()) return;
    if (e.key === 'Escape') { if (p.sit && mode === 'free') { standUp(); return; } if (activeCustom && document.activeElement.closest('.cust')) return; closeItem(); return; }
    if (e.key.toLowerCase() === 'm' && !flat && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { SFX.setMuted(!SFX.muted); syncSnd(); return; }
    if (e.key.toLowerCase() === 'j' && !flat && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { toggleBgm(); return; }
    if ((e.key === '/' || e.key === '?') && !flat && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); toggleKeys(); return; }
    // B: mode dekorasi (hanya di ruangan sendiri, tidak di Ruang Bersama)
    if (e.key.toLowerCase() === 'b' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !flat && !inL && !pedit && !PH.placing && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      if (editing) stopEdit(); else { endAct(true); startEdit(); }
      return;
    }
    if (flat || mode !== 'free' || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    // tombol yang masih tertahan (auto-repeat) saat baru duduk tidak boleh langsung membuat berdiri
    if (p.sit && (k === 'e' ? !hover && !bowlHover : ['w', 'a', 's', 'd', ' ', 'arrowup', 'arrowdown'].includes(k))) { if (!e.repeat) standUp(); return; }
    if (k === 'z' && !pedit && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { zoom = !zoom; return; }
    if (k === 'x' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !inL && !editing && !pedit) { startBuild(); return; }
    if (k === 'i' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { toggleHud(); return; }
    if (k === 'y' && !pedit && !editing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); focus.open(); return; }
    if (k === 'p' && yard && !inL && !pedit && !editing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); weather.menu(); SFX.click(); return; }
    if (books.held && !pedit && !editing && ['q', 'r', '1', '2', '=', '+', '-', 'enter'].includes(k) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (k === 'q') books.flip(-1); else if (k === 'r') books.flip(1); else if (k === '=' || k === '+') books.zoom(1); else if (k === '-') books.zoom(-1); else if (!e.repeat) { if (k === '2') books.resize(); else if (k === '1') books.focus(); else books.expand(); }
      return;
    }
    if (k === 'c' && (cat.carried() || (hover && hover.pet))) { if (!cat.carried() && books.held) note('Taruh dulu bukunya di meja atau rak'); else cat.carry(); return; }
    if (k === 'n' && (cat.carried() || (hover && hover.pet))) { openCatName(); return; }
    if (k === 'u' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && (cat.carried() || (hover && hover.pet))) { startCatEdit(); return; }
    if (k === 'e' && hover) { if (hover.pet) cat.pet(); else openItem(hover); return; }
    if (k === 'e' && bowlHover) { activate(bowlHover); return; }
    if (k === 'e' && seatHover) { sitOn(seatHover); return; }
    if (k === 'e' && mirrorHover) { startPlayerEdit(); return; }
    if (k === 'e' && riding) { dismountBike(); return; }
    keys.add(k);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  /* ---------- edit tata letak: pindah objek & tambah furnitur ---------- */
  const LKEY = 'layout', MAXADD = 200, STEP = Math.PI / 12;
  const ents = [];
  let editing = false, selEnt = null, egrab = null, saveT = 0, place = null;
  const selBox = new T.Box3(), selHelper = new T.Box3Helper(selBox, 0xf472b6);
  selHelper.visible = false; selHelper.renderOrder = 12; selHelper.material.depthTest = false; selHelper.material.toneMapped = false; scene.add(selHelper);
  const toLocal = (dx, dz, r) => { const c = Math.cos(r), s = Math.sin(r); return [dx * c - dz * s, dx * s + dz * c]; };
  const toWorld = (lx, lz, r) => { const c = Math.cos(r), s = Math.sin(r); return [lx * c + lz * s, -lx * s + lz * c]; };

  function colSync(e) {
    const k = e.col; if (!k) return;
    const g = e.g, r = g.rotation.y, [ox, oz] = toWorld(k.lx, k.lz, r), cx = g.position.x + ox, cz = g.position.z + oz;
    if (k.type === 'r') {
      const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), ex = c * k.hw + s * k.hd, ez = s * k.hw + c * k.hd;
      k.arr[0] = cx - ex; k.arr[1] = cx + ex; k.arr[2] = cz - ez; k.arr[3] = cz + ez;
    } else { k.arr[0] = cx; k.arr[1] = cz; }
  }
  // lampu plafon selalu menempel di langit-langit ruangan tempatnya berada
  function lampSync(e) {
    if (e.g.userData.lamp !== 'plafon') return;
    const r = roomAt(e.g.position.x, e.g.position.z, e.base || 0), head = e.g.getObjectByName('head');
    head.position.y = r.h - 0.02;
    head.traverse((o) => { if (o.isPointLight) o.intensity = window.DDLamps.ceilingPower(r); });
  }
  const lampMarks = (on) => ents.forEach((e) => { const m = e.g.getObjectByName('marker'); if (m) m.visible = on; });
  function syncEnt(e) {
    lampSync(e);
    colSync(e);
    const it = e.it; if (!it) return;
    const g = e.g, r = g.rotation.y, f = it.focus, dy = g.position.y - e.home.y;
    [f.tx, f.tz] = (([a, b]) => [g.position.x + a, g.position.z + b])(toWorld(it.off.fx, it.off.fz, r));
    f.ty = it.ty0 + dy; f.az = it.az0 + r - e.home.rot;
    const [lx, lz] = toWorld(it.off.lx, it.off.lz, r);
    it.label.position.x = g.position.x + lx; it.label.position.z = g.position.z + lz; it.label.userData.base = it.by0 + dy;
  }
  function attachCol(e, arr, type) {
    const g = e.g, r = g.rotation.y, q = Math.abs(Math.sin(r)) > 0.7;
    const cx = type === 'r' ? (arr[0] + arr[1]) / 2 : arr[0], cz = type === 'r' ? (arr[2] + arr[3]) / 2 : arr[1];
    const [lx, lz] = toLocal(cx - g.position.x, cz - g.position.z, r);
    const a = type === 'r' ? (arr[1] - arr[0]) / 2 : 0, b = type === 'r' ? (arr[3] - arr[2]) / 2 : 0;
    e.col = { arr, type, lx, lz, hw: q ? b : a, hd: q ? a : b };
  }
  function mkEnt(o) {
    const e = Object.assign({ sup: 0, base: 0, floorOnly: false }, o), g = e.g, r = g.rotation.y;
    g.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(g), size = box.getSize(new T.Vector3()), q = Math.abs(Math.sin(r)) > 0.7;
    e.ext = { hx: (q ? size.z : size.x) / 2, hz: (q ? size.x : size.z) / 2 };
    e.cl = toLocal(box.getCenter(new T.Vector3()).x - g.position.x, box.getCenter(new T.Vector3()).z - g.position.z, r);
    e.home = { x: g.position.x, z: g.position.z, rot: r, y: g.position.y, sup: e.sup };
    g.userData.ent = e; ents.push(e);
    return e;
  }
  const supOf = (min) => Math.round(min * 20) / 20;
  const BASE_COL = { explorer: [solids[1], 'r'], security: [solids[2], 'r'], state: [solids[3], 'r'], stack: [solids[4], 'r'], errors: [solids[5], 'r'], spotify: [solids[7], 'r'], diff: [solids[6], 'r'], dom: [discs[0], 'd'], chaos: [discs[1], 'd'], recorder: [discs[2], 'd'], decor: [discs[6], 'd'] };
  [desk, plant1, plant2].forEach((g) => Perf.bake(T, g));
  [['meja-utama', 'Meja utama', desk, solids[0], 'r', { table: { hw: 2.8, hd: 1.1, h: 1 }, floorOnly: true }],
    ['kursi', 'Kursi kantor', chair, discs[5], 'd', { floorOnly: true, seat: 'chair' }],
    ['tanaman-1', 'Tanaman', plant1, discs[3], 'd', {}],
    ['tanaman-2', 'Tanaman', plant2, discs[4], 'd', {}]].forEach(([id, name, g, arr, type, extra]) => {
    const e = mkEnt({ id, name, g, ...extra }); attachCol(e, arr, type);
  });
  items.forEach((it) => {
    const g = it.g, box = new T.Box3().setFromObject(g), onWall = it.id === 'nav'; if (!onWall && box.min.y > 1.5) return; // panel di dinding tidak dipindah, kecuali poster peta
    const size = box.getSize(new T.Vector3()), sup = !onWall && box.min.y > 0.5 ? supOf(box.min.y) : 0, r = g.rotation.y;
    const e = mkEnt(onWall ? { id: it.id, name: it.title, g, it, wall: true, ww: 1.2, wh: 0.85, dp: 0.04 }
      : { id: it.id, name: it.title, g, it, sup, floorOnly: sup === 0 && (size.y > 1.6 || Math.max(size.x, size.z) > 1.3) });
    const [fx, fz] = toLocal(it.focus.tx - g.position.x, it.focus.tz - g.position.z, r), [lx, lz] = toLocal(it.label.position.x - g.position.x, it.label.position.z - g.position.z, r);
    it.off = { fx, fz, lx, lz }; it.ty0 = it.focus.ty; it.az0 = it.focus.az; it.by0 = it.label.userData.base;
    const c = BASE_COL[it.id]; if (c && c[0]) attachCol(e, c[0], c[1]);
  });

  // cermin dinding: pantulan nyata lewat kamera virtual (dirender hanya saat terlihat)
  const mirrorG = new T.Group(); mirrorG.position.set(0.2, 2.4, 5.95); mirrorG.rotation.y = Math.PI; scene.add(mirrorG);
  const mirrorFrame = bx(1.5, 2.3, 0.06, mat(0x2b2f3a, { metalness: 0.6, roughness: 0.4 }), [0, 0, 0.03], mirrorG);
  const mirrorRT = new T.WebGLRenderTarget(512, 768), mirrorTM = new T.Matrix4(), mirrorCam = new T.PerspectiveCamera();
  const MIRROR_TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }';
  // grafik tinggi: pass planar penuh (kamera virtual merender seluruh scene)
  const mirrorPlanar = new T.ShaderMaterial({
    uniforms: { map: { value: mirrorRT.texture }, tm: { value: mirrorTM } },
    vertexShader: 'uniform mat4 tm; varying vec4 vUv; void main(){ vUv = tm * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec4 vUv; void main(){ gl_FragColor = vec4(texture2DProj(map, vUv).rgb * 0.93, 1.0);' + MIRROR_TAIL,
  });
  // grafik rendah/sedang (teknik game: reflection probe): ruangan = cubemap yang dirender bertahap (1 sisi per beberapa frame, biaya konstan
  // baik menghadap cermin maupun tidak) dengan proyeksi kotak (parallax); hanya badan pemain yang dirender langsung ke target kecil lalu ditumpuk
  const mirrorProbeMat = new T.ShaderMaterial({
    uniforms: { map: { value: mirrorRT.texture }, tm: { value: mirrorTM }, cube: { value: null }, pp: { value: new T.Vector3() }, bmin: { value: new T.Vector3() }, bmax: { value: new T.Vector3() }, nrm: { value: new T.Vector3(0, 0, 1) } },
    vertexShader: 'uniform mat4 tm; varying vec4 vUv; varying vec3 vW; void main(){ vUv = tm * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform samplerCube cube; uniform vec3 pp, bmin, bmax, nrm; varying vec4 vUv; varying vec3 vW;\n'
      + 'void main(){ vec3 r = reflect(normalize(vW - cameraPosition), nrm); vec3 t1 = (bmax - vW) / r, t2 = (bmin - vW) / r, tf = max(t1, t2);\n'
      + ' vec3 c = textureCube(cube, vW + r * min(min(tf.x, tf.y), tf.z) - pp).rgb; vec4 b = texture2DProj(map, vUv);\n'
      + ' gl_FragColor = vec4(mix(c, b.rgb, b.a) * 0.93, 1.0);' + MIRROR_TAIL,
  });
  const mirrorMesh = new T.Mesh(new T.PlaneGeometry(1.32, 2.12), mirrorProbeMat);
  mirrorMesh.position.z = 0.065; mirrorG.add(mirrorMesh);
  const mFrus = new T.Frustum(), mPV = new T.Matrix4(), mBox = new T.Box3(), mPlane = new T.Plane();
  const mA = new T.Vector3(), mB = new T.Vector3(), mN = new T.Vector3(), mV = new T.Vector3(), mRot = new T.Matrix4();
const mX = new T.Vector3(), mY = new T.Vector3(), mZ = new T.Vector3(), mO = new T.Vector3(), mW = new T.Vector3(), mM4 = new T.Matrix4();
  // badan pemain: hanya tampak di pantulan cermin (kamera orang pertama tidak menampilkannya); bisa dikustomisasi
  let avCfg = window.DDAvatar.norm(), pedit = false, pang = 0, pcat = false, cyaw = 0;
  const body = new T.Group(); body.visible = false; scene.add(body);
  const parts = { head: null, torso: null, arms: [], legs: [], skirt: null };

  // kotak membulat (gaya mainan): sudut dihaluskan agar tampak lucu & tebal
  function rbox(w, h, d, r, m, p, par) {
    const g = new T.BoxGeometry(w, h, d, 4, 4, 4), pos = g.attributes.position, nor = g.attributes.normal, v = new T.Vector3(), q = new T.Vector3();
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); q.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      v.sub(q); if (v.lengthSq() > 1e-12) { v.normalize(); nor.setXYZ(i, v.x, v.y, v.z); pos.setXYZ(i, q.x + v.x * r, q.y + v.y * r, q.z + v.z * r); }
    }
    return mesh(g, m, p, par);
  }
  function buildAvatar(body, parts, cfg) {
    window.DDAvatar.build({ T, mesh, mat, rbox }, body, parts, cfg);
  }
  let myEmo = null, myEmoT = 0, myBook = null;
  // pose HP-ku ('' bila tangan sedang dipakai hal lain)
  const myPhone = () => {
    const P = window.DDPhone;
    if (!P || pedit || myEmo || pact || cat.carried()) return '';
    if (window.DDPartyApp && window.DDPartyApp.driving) return 'rc';
    return window.DDPhoneCam.holdMode(!!(window.DDMulti && window.DDMulti.phoneOpen), P.live, P.front);
  };
  // HP di tangan kanan; buku pindah ke tangan kiri. Remote balap memakai kedua tangan
  const holdItems = (body, parts, book, phone, e) => { holdBook(body, parts, phone === 'rc' ? null : book, e, !!phone); window.DDPhoneCam.holdPhone(T, body.userData, parts, phone); };
  const poseBody = () => { const sit = !!p.sit; if (myEmo && performance.now() > myEmoT) myEmo = null; poseAv(body, parts, p.x, p.z, p.yaw, p.pitch, p.ey, sit, Math.min(1, Math.hypot(p.vx, p.vz) / 2.8) * (sit ? 0 : 1), p.bob, myEmo); body.position.y = p.fy; lipSync(parts, null); holdItems(body, parts, pedit || myEmo || pact ? null : myBook, myPhone(), p.ey); };
  // buku di depan dada avatar; kedua lengan menopang dan kepala menunduk membacanya
  function holdBook(body, parts, info, e, oneHand) {
    const u = body.userData, key = info ? info.color + '|' + info.title : '';
    if (u.book && u.book.userData.key !== key) { body.remove(u.book); u.book = null; }
    if (!info) return;
    if (!u.book) { u.book = window.DDBooks.heldProp(T, info.color, info.title); u.book.rotation.x = -0.75; }
    if (u.book.parent !== body) body.add(u.book);
    u.book.position.set(oneHand ? -0.22 : 0, e - 0.45, oneHand ? -0.38 : -0.44);
    parts.arms.forEach((a, i) => { if (oneHand && i) return; a.rotation.x = 0.95; a.rotation.z = (i ? -1 : 1) * 0.14; });
    parts.head.rotation.x = Math.min(parts.head.rotation.x, -0.22);
  }
  function poseAv(body, parts, x, z, yaw, pitch, e, sit, sp, bob, emo, headYaw) {
    const sw = Math.sin(bob * 2) * 0.6 * sp, br = Math.sin(performance.now() / 700) * 0.004, tt = performance.now() / 1000;
    body.position.set(x, 0, z); body.rotation.y = yaw;
    parts.head.position.y = e - 0.07 + br; parts.head.rotation.x = pitch * 0.5;
    if (emo === 'nod') parts.head.rotation.x += Math.sin(tt * 9) * 0.25;
    parts.head.rotation.y = (headYaw || 0) + (emo === 'shake' ? Math.sin(tt * 10) * 0.45 : emo === 'angry' ? Math.sin(tt * 25) * 0.06 : emo === 'question' ? 0.3 : 0);
    if (emo === 'laugh') parts.head.rotation.x -= 0.25 + Math.abs(Math.sin(tt * 14)) * 0.12;
    else if (emo === 'sad') parts.head.rotation.x += 0.45;
    else if (emo === 'surprise') parts.head.rotation.x -= 0.15;
    parts.torso.position.y = e - 0.45 + (emo === 'dance' && !sit ? Math.abs(Math.sin(tt * 8)) * 0.06 : 0); parts.torso.scale.y = 1 + br * 3;
    parts.torso.rotation.z = emo === 'dance' ? Math.sin(tt * 8) * (sit ? 0.14 : 0.08) : 0;
    parts.arms.forEach((a, i) => {
      a.position.y = e - 0.2 - a.userData.drop; a.rotation.x = i ? sw : -sw; a.rotation.z = (i ? -1 : 1) * a.userData.rest;
      if (emo === 'wave' && i === 1) { a.rotation.x = 0; a.rotation.z = 2.6 + Math.sin(tt * 12) * 0.35; }
      else if (emo === 'clap' && sit) { a.rotation.x = 1.0; a.rotation.z = (i ? -1 : 1) * (0.1 + Math.abs(Math.sin(tt * 11)) * 0.4); }
      else if (emo === 'dance' && sit) { a.rotation.x = Math.sin(tt * 8 + i * Math.PI) * 0.5 + 0.3; a.rotation.z = (i ? 1 : -1) * (2.0 + Math.sin(tt * 8 + i * Math.PI) * 0.5); }
      else if (emo === 'clap') { a.rotation.x = 1.3; a.rotation.z = (i ? -1 : 1) * (0.15 + Math.abs(Math.sin(tt * 11)) * 0.45); }
      else if (emo === 'thumbsup' && i === 1) { a.rotation.x = 1.5; a.rotation.z = -0.1; }
      else if (emo === 'think' && i === 1) { a.rotation.x = 2.4; a.rotation.z = -0.5; }
      else if (emo === 'dance') { a.rotation.x = 0; a.rotation.z = (i ? 1 : -1) * (2.4 + Math.sin(tt * 8 + i) * 0.4); }
      else if (emo === 'laugh') a.rotation.x = 0.5 + Math.sin(tt * 14) * 0.15;
      else if (emo === 'heart') { a.rotation.x = 1.2; a.rotation.z = (i ? -1 : 1) * (0.5 + Math.sin(tt * 6) * 0.08); }
      else if (emo === 'angry') { a.rotation.x = 0.9; a.rotation.z = (i ? -1 : 1) * 0.25; a.rotation.x += Math.sin(tt * 18 + i) * 0.12; }
      else if (emo === 'surprise') { a.rotation.x = 0.4; a.rotation.z = (i ? 1 : -1) * (0.9 + Math.sin(tt * 3) * 0.05); }
      else if (emo === 'question' && i === 1) { a.rotation.x = 2.6; a.rotation.z = -0.4; }
    });
    parts.legs.forEach((l, i) => {

      if (sit) { l.rotation.x = Math.PI / 2 + (emo === 'dance' ? Math.sin(tt * 8 + i * Math.PI) * 0.18 : emo === 'laugh' ? Math.sin(tt * 14 + i) * 0.05 : 0); l.scale.y = 0.55; l.position.y = e - 0.78; l.position.z = 0; }

      else { l.rotation.x = emo === 'dance' ? Math.sin(tt * 8 + i * Math.PI) * 0.55 : i ? -sw : sw; l.position.z = 0; l.scale.y = (e - 0.75) / 0.87; l.position.y = e - 0.75; }

    });

    if (parts.skirt) { parts.skirt.position.y = e - 0.78; parts.skirt.position.z = sit ? -0.06 : 0; parts.skirt.scale.set(sit ? 1.2 : 1, 1, sit ? 1.5 : 1); }

  }

  const buildBody = () => buildAvatar(body, parts, avCfg);
  buildBody();
  let mirrorDrawn = false, mirrorQ = 'med', mSmall = [], mSmallAt = 0, mCost = 0, mStride = 1;
  const mLast = new T.Matrix4(), mSph = new T.Sphere();
  // benda kecil tidak terlihat jelas di pantulan: disembunyikan saat pass cermin (daftar disegarkan tiap 1,5 detik)
  function mirrorSmall(q) {
    const lim = { low: 0.3, med: 0.12, high: 0 }[q], now = performance.now();
    if (!lim) return mSmall = [];
    if (now - mSmallAt < 1500) return mSmall;
    mSmallAt = now; mSmall = [];
    scene.traverseVisible((o) => {
      if (o === body || o === mirrorG) return;
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry) return;
      for (let a = o.parent; a; a = a.parent) if (a === body || a === mirrorG) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      mSph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      if (mSph.radius < lim) mSmall.push(o);
    });
    return mSmall;
  }
  // pantulan rendah: scene mini berisi badan + cahaya utama saja (tanpa bayangan), jadi seluruh dunia tidak ikut ditelusuri tiap pass
  const mirrorScene = new T.Scene(), mHemi = new T.HemisphereLight(), mSun = new T.DirectionalLight();
  mirrorScene.add(mHemi, mSun, mSun.target);
  function mirrorSceneSync() {
    mirrorScene.background = null; mirrorScene.environment = scene.environment;
    mHemi.color.copy(hemi.color); mHemi.groundColor.copy(hemi.groundColor); mHemi.intensity = hemi.intensity;
    mSun.color.copy(sun.color); mSun.intensity = sun.intensity; mSun.position.copy(sun.position).sub(sun.target.position);
  }
  const MIRROR_CUBE = { low: 192, med: 512 }, MIRROR_EVERY = { low: 10, med: 5 };
  let mpCube = null, mpCC = null, mpSize = 0, mpSig = '', mpFace = 0;
  // satu sisi cubemap per beberapa frame (semua 6 sekaligus saat pertama/ruangan berubah): biaya rata dan tidak bergantung arah pandang
  function mirrorProbe(room) {
    const size = MIRROR_CUBE[mirrorQ], y0 = room.y0 || 0, U = mirrorProbeMat.uniforms;
    if (!mpCube || mpSize !== size) {
      if (mpCube) mpCube.dispose();
      mpCube = new T.WebGLCubeRenderTarget(size); mpCC = new T.CubeCamera(0.1, 60, mpCube); mpSize = size; mpSig = '';
      U.cube.value = mpCube.texture;
    }
    const sig = [room.x0, room.x1, room.z0, room.z1, room.h, y0].join();
    const full = sig !== mpSig; if (!full && frame % MIRROR_EVERY[mirrorQ]) return;
    mpSig = sig;
    U.bmin.value.set(room.x0, y0, room.z0); U.bmax.value.set(room.x1, y0 + room.h, room.z1);
    U.pp.value.set((room.x0 + room.x1) / 2, y0 + 1.5, (room.z0 + room.z1) / 2);
    mpCC.position.copy(U.pp.value); mpCC.updateMatrixWorld(true);
    const cur = renderer.getRenderTarget(), sm = renderer.shadowMap.autoUpdate, pend = renderer.shadowMap.needsUpdate, bv = body.visible;
    renderer.shadowMap.needsUpdate = false; renderer.shadowMap.autoUpdate = false;
    mirrorMesh.visible = false; mirrorFrame.visible = false; body.visible = false; camera.visible = false;
    if (full) mpCC.update(renderer, scene);
    else { renderer.setRenderTarget(mpCube, mpFace); renderer.clear(); renderer.render(scene, mpCC.children[mpFace]); mpFace = (mpFace + 1) % 6; }
    camera.visible = true; mirrorMesh.visible = true; mirrorFrame.visible = true; body.visible = bv;
    renderer.setRenderTarget(cur); renderer.shadowMap.autoUpdate = sm; renderer.shadowMap.needsUpdate = pend;
  }
  function renderMirror() {
    if (!mirrorG.parent) return; // cerminnya dihapus di mode edit
    const mroom = probeRoom({ g: mirrorG }) || rooms[0];
    if (mirrorQ !== 'high') {
      mirrorG.updateMatrixWorld(true); mRot.extractRotation(mirrorMesh.matrixWorld); mirrorProbeMat.uniforms.nrm.value.set(0, 0, 1).applyMatrix4(mRot);
      if (!mpSig || (inR(mroom, p.x, p.z) && Math.hypot(p.x - mirrorG.position.x, p.z - mirrorG.position.z) <= 9)) mirrorProbe(mroom);
    }    // pass kedua seluruh scene itu mahal: hanya saat pemain di ruang cermin & cukup dekat. Kamera bergerak: tiap frame (pantulan yang telat satu frame terlihat berkedip);
    // kamera diam: cukup tiap 4 frame untuk animasi
    if (!pedit && mirrorDrawn) {
      if (!inR(mroom, p.x, p.z) || Math.hypot(p.x - mirrorG.position.x, p.z - mirrorG.position.z) > 9) return;
      const still = mLast.equals(camera.matrixWorld);
      // jeda antar pass menyesuaikan biaya pass terakhir (maks. ~1,5 ms per frame), sehingga fps menghadap cermin mendekati fps tidak menghadap cermin
      if (frame % (still ? mStride * 4 : mStride)) return;
    }
    const mT0 = performance.now();
    mLast.copy(camera.matrixWorld);
    mirrorG.updateMatrixWorld(true);
    mPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); mFrus.setFromProjectionMatrix(mPV);
    if (!mFrus.intersectsBox(mBox.setFromObject(mirrorMesh))) return;
    mA.setFromMatrixPosition(mirrorMesh.matrixWorld); mB.setFromMatrixPosition(camera.matrixWorld);
    mRot.extractRotation(mirrorMesh.matrixWorld); mN.set(0, 0, 1).applyMatrix4(mRot);
    mV.subVectors(mA, mB); if (mV.dot(mN) > 0) return;
    mV.reflect(mN).negate().add(mA);
    // frustum off-axis yang pas seukuran cermin: hanya objek yang terlihat lewat cermin yang dirender (bukan seluruh pandangan kamera)
    mX.set(-1, 0, 0).applyMatrix4(mRot); mY.set(0, 1, 0).applyMatrix4(mRot); mZ.copy(mN).negate();
    mO.subVectors(mA, mV);
    const dist = mO.dot(mN), hw = mW.setFromMatrixColumn(mirrorMesh.matrixWorld, 0).length() * 0.66, hh = mW.setFromMatrixColumn(mirrorMesh.matrixWorld, 1).length() * 1.06;
    if (dist < 0.05) return;
    const cx = mO.dot(mX), cy = mO.dot(mY), nr = dist, far = Math.min(camera.far, { low: 25, med: 40, high: 60 }[mirrorQ]), kk = nr / dist;
    mM4.makeBasis(mX, mY, mZ); mirrorCam.quaternion.setFromRotationMatrix(mM4); mirrorCam.position.copy(mV);
    mirrorCam.near = nr; mirrorCam.far = far; mirrorCam.updateMatrixWorld();
    mirrorCam.projectionMatrix.makePerspective((cx - hw) * kk, (cx + hw) * kk, (cy + hh) * kk, (cy - hh) * kk, nr, far);
    mirrorCam.projectionMatrixInverse.copy(mirrorCam.projectionMatrix).invert();
    mirrorCam.matrixWorldInverse.copy(mirrorCam.matrixWorld).invert();
    mirrorTM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse).multiply(mirrorMesh.matrixWorld);
    // peta bayangan jangan dirender di sini: di pass ini badan pemain tampak & bingkai cermin tersembunyi sehingga bayangan utama ikut salah (berkedip); biarkan pass utama yang memperbaruinya
    const cur = renderer.getRenderTarget(), sm = renderer.shadowMap.autoUpdate, pendShadow = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    // kamera virtual berada di belakang dinding: bingkai cermin harus disembunyikan agar sisi belakangnya tidak menutupi seluruh pantulan
    mirrorMesh.visible = false; mirrorFrame.visible = false; renderer.shadowMap.autoUpdate = false; poseBody(); body.visible = true;
    // geometri di balik cermin (ruangan/atap/perabot di seberang dinding) dipotong supaya tidak menutupi pantulan
    mPlane.setFromNormalAndCoplanarPoint(mN, mA); renderer.clippingPlanes = [mPlane];
    // grafik rendah: pantulan hanya karakter (layer 1: badan + lampu), dunia tidak dirender ulang
    const only = mirrorQ !== 'high';
    // pantulan penuh: resolusi mengikuti besar cermin di layar; dari jauh benda kecil juga tidak perlu digambar
    let tiny = false;
    if (!only) {
      const full = MIRROR_SIZE.high[1], px = (2.12 * renderer.domElement.height) / (2 * Math.max(0.1, mA.distanceTo(mB)) * Math.tan((camera.fov * Math.PI) / 360));
      const th = Perf.mirrorHeight(px, mirrorRT.height, full);
      if (th !== mirrorRT.height) mirrorRT.setSize((th * 2) / 3, th);
      tiny = th < full;
    }
    const small = only ? [] : mirrorSmall(tiny ? 'med' : mirrorQ).filter((o) => o.visible);
    for (let i = 0; i < small.length; i++) small[i].visible = false;
    const ca = renderer.getClearAlpha();
    renderer.setRenderTarget(mirrorRT); renderer.setClearAlpha(only ? 0 : 1); renderer.clear();
    if (only) { renderer.clippingPlanes = []; mirrorSceneSync(); mirrorScene.add(body); renderer.render(mirrorScene, mirrorCam); scene.add(body); } else renderer.render(scene, mirrorCam);
    renderer.setClearAlpha(ca);
    for (let i = 0; i < small.length; i++) small[i].visible = true;
    renderer.clippingPlanes = []; mirrorDrawn = true;
    renderer.setRenderTarget(cur); renderer.shadowMap.autoUpdate = sm; renderer.shadowMap.needsUpdate = pendShadow; mirrorMesh.visible = true; mirrorFrame.visible = true; body.visible = (pedit && !pcat) || photo.active;
    mCost += (performance.now() - mT0 - mCost) * 0.2; mStride = Math.max(1, Math.min(6, Math.ceil(mCost / 1.5)));
  }

  // benda dinding (teks neon, layar lirik): digeser sepanjang dinding belakang/kiri/kanan
  [['neon', 'Teks neon', neon, 4.4, 0.9, 0.05], ['lirik', 'Layar lirik Spotify', lyrWall, 5.0, 2.6, 0.04], ['cermin', 'Cermin', mirrorG, 1.5, 2.3, 0.05]].forEach(([id, name, g, w, h, dp]) => {
    if (g) mkEnt({ id, name, g, wall: true, ww: w / 2, wh: h / 2, dp });
  });
  const wallInfo = (r, s) => s === 'n' ? { ax: 'z', v: r.z0, lo: r.x0, hi: r.x1, rot: 0, nx: 0, nz: 1 }
    : s === 's' ? { ax: 'z', v: r.z1, lo: r.x0, hi: r.x1, rot: Math.PI, nx: 0, nz: -1 }
      : s === 'w' ? { ax: 'x', v: r.x0, lo: r.z0, hi: r.z1, rot: Math.PI / 2, nx: 1, nz: 0 }
        : { ax: 'x', v: r.x1, lo: r.z0, hi: r.z1, rot: -Math.PI / 2, nx: -1, nz: 0 };
  const probeRoom = (e) => { const g = e.g, r = g.rotation.y; return rooms.find((o) => inR(o, g.position.x + Math.sin(r) * 0.5, g.position.z + Math.cos(r) * 0.5) && g.position.y >= (o.y0 || 0) - 0.3 && g.position.y < (o.y0 || 0) + o.h) || null; };
  const wallY = (e, y, H) => e.door ? e.wh : clamp(y, e.wh + 0.1, Math.max(e.wh + 0.1, H - 0.1 - e.wh));
  const clampWallY = (e, y) => { const r = probeRoom(e) || rooms[0], y0 = r.y0 || 0; return y0 + wallY(e, y - y0, r.h); };
  function clampWall(e) { if (e.wall) e.g.position.y = clampWallY(e, e.g.position.y); }
  function wallPt(cx, cy) {
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction; let best = null;
    rooms.forEach((room) => SIDES.forEach((s) => {
      const W = wallInfo(room, s);
      if (Math.abs(d[W.ax]) < 1e-4 || d.x * W.nx + d.z * W.nz > -1e-4) return;
      const t = (W.v - o[W.ax]) / d[W.ax]; if (t <= 0 || (best && t >= best.t)) return;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, u = W.ax === 'z' ? x : z;
      const y0 = room.y0 || 0;
      if (y < y0 || y > y0 + room.h || u < W.lo || u > W.hi) return;
      best = { t, W, room, x, y, z, u };
    }));
    return best;
  }
  function moveWall(e, w) {
    const g = e.g, W = w.W, lo = W.lo + e.ww + 0.1, hi = W.hi - e.ww - 0.1, uu = lo > hi ? (lo + hi) / 2 : clamp(w.u, lo, hi);
    const y0 = w.room.y0 || 0, y = y0 + wallY(e, w.y - y0, w.room.h); e.base = y0;
    if (W.ax === 'z') g.position.set(uu, y, W.v + W.nz * e.dp); else g.position.set(W.v + W.nx * e.dp, y, uu);
    g.rotation.y = W.rot; idleDrawn = false;
  }

  /* ---------- rumah: dinding berlubang, atap, tembok luar, halaman ---------- */
  const HKEY = 'house', WTH = 0.05, OV = 0.45, MAXROOM = 20;
  const PARTS = {}; let builder = null, roofMatOf = null; // mode bangun (build.js)
  let delivery = null; // tukang antar (delivery.js)
  const hs = { roof: 'pelana', roofC: 0x8a3b2e, wall: 'bata', wallC: 0xd08a6a, frame: 0xf1f5f9, door: 'bawaan', dv: 2, noFront: false };
  let restyleDoors = null; // diisi setelah pintu depan dibuat
  const houseG = new T.Group(); scene.add(houseG); const roofs = [], stairEnts = []; // tangga dalam yang bisa dipilih/digeser seperti furnitur
  // lantai yang sedang dilihat kamera (tinggi dasarnya, null = di luar rumah): atap lantai itu dan semua yang di atasnya disembunyikan (kecuali floorOnly)
  let viewSig, viewOnly = false;
  // mode edit dengan kamera bebas: hanya lantai yang dipilih yang dirender
  const floorOnly = () => bcam.on && editing && !DDRc.builder.active;
  function applyView(vy) {
    const k = vy == null ? null : vy, only = k !== null && floorOnly(); if (k === viewSig && only === viewOnly) return false; viewSig = k; viewOnly = only;
    const above = (y) => k !== null && y > k + 0.05, same = (y) => k !== null && Math.abs(y - k) < 0.05;
    // lantai atas yang tangganya terbuka ke lantai kamera tetap terlihat dari lubang tangga
    const peek = rooms.filter((r) => r.ind && same((rooms.find((o) => o.id === r.on) || {}).y0 || 0)).map((r) => r.y0 || 0);
    const shown = (y) => peek.some((v) => Math.abs(v - y) < 0.05);
    rooms.forEach((r) => {
      const here = same(r.y0 || 0), deck = only && same(upY(r.id)); // deck: atap ruangan ini adalah lantai yang dipilih
      const hide = only ? !here : r.cullUp || (above(r.y0 || 0) && !shown(r.y0 || 0)), P = PARTS[r.id];
      if (r.fl) r.fl.visible = !hide && !r.cull;
      if (!P) return;
      P.walls.visible = !hide; P.roof.visible = !hide || deck;
      // di lantai yang dipilih, plafon & dek di atasnya dibuka; tangganya tetap ada
      const open = only && here;
      P.roof.children.forEach((c) => {
        c.visible = !open || !!c.userData.ent || !!c.userData.deck;
        if (c.userData.deck) c.children.forEach((m, i) => { m.visible = !open || i < c.userData.deck; });
      });
    });
    roofs.forEach((o) => { if (only) o.visible = false; else o.visible = !same(o.userData.y0); });
    ents.forEach((e) => { if ((e.base || e.cull !== undefined) && !(place && place.e === e) && !(e.id === 'pintu-depan' && hs.noFront)) e.g.visible = (only || !e.base || !above(e.base) || shown(e.base)) && !e.cull; });
    return true;
  }
  /* Occlusion per ruangan: hanya ruangan tempat kamera berada yang dirender. Ruangan lain ikut hanya bila
     terlihat lewat celah: pintu yang terbuka dan menghadap kamera, tanpa-pintu, atau lubang tangga. */
  const cullDir = new T.Vector3(), cullTo = new T.Vector3(), cullBox = new T.Box3();
  // celah antarruangan: { x, y, z, a, b, door, quad } yang menghubungkan ruangan a dan b; door = ent pintu (bisa tertutup)
  // quad = 4 sudut bukaan (sedikit dilebihkan), dipakai memotong isi ruangan seberang sebatas lubangnya
  const quadOf = (x, y, z, ry, w, h) => {
    const ax = Math.cos(ry) * (w / 2 + 0.1), az = -Math.sin(ry) * (w / 2 + 0.1), hh = h / 2 + 0.1;
    return [[x - ax, y - hh, z - az], [x + ax, y - hh, z + az], [x + ax, y + hh, z + az], [x - ax, y + hh, z - az]];
  };
  const addGap = (gaps, r, quad) => { const a = gaps.get(r); if (a) a.push(quad); else gaps.set(r, [quad]); };
  function portals() {
    const out = [];
    rooms.forEach((r) => {
      if (!r.link) return;
      const P = rooms.find((o) => o.id === r.link.a); if (!P) return;
      const W = wallInfo(P, r.link.side), c = r.link.c;
      const x = W.ax === 'z' ? c : W.v, y = (r.y0 || 0) + 1.2, z = W.ax === 'z' ? W.v : c;
      out.push({ x, y, z, a: r, b: P, door: linkDoors.get(r.id) || null, quad: quadOf(x, y, z, W.ax === 'z' ? 0 : Math.PI / 2, 1.6, 2.4) });
    });
    ents.forEach((e) => {
      if (!e.hole || !e.hole.door || e.ghost) return;
      const x = e.g.position.x, z = e.g.position.z, y0 = e.base || 0;
      const sides = rooms.filter((r) => Math.abs((r.y0 || 0) - y0) < 0.05 && inR(r, x, z, 0.5));
      const quad = quadOf(x, e.g.position.y, z, e.g.rotation.y, e.hole.w, e.hole.h);
      for (let i = 0; i < sides.length; i++) for (let j = i + 1; j < sides.length; j++) out.push({ x, y: e.g.position.y, z, a: sides[i], b: sides[j], door: e, quad });
    });
    return out;
  }
  const facing = (x, y, z, cam, dir) => {
    cullTo.set(x - cam.x, y - cam.y, z - cam.z); const d = cullTo.length();
    return d < 2.4 || cullTo.dot(dir) / d > 0.15; // sisa bidang pandang + sedikit cadangan karena arah kamera baru diperbarui setelah ini
  };
  function visibleRooms(cur, cam) {
    const s = new Set([cur]), see = new Set(), gaps = new Map(); cam.getWorldDirection(cullDir);
    for (const q of portals()) {
      if (q.a !== cur && q.b !== cur) continue;
      const other = q.a === cur ? q.b : q.a;
      if (q.door && q.door.dAmt !== undefined && q.door.dAmt < 0.05) continue; // pintu tertutup menghalangi
      if (q.door && q.door.dAmt === undefined && q.door.dOpen === 0) continue;
      if (facing(q.x, q.y, q.z, cam.position, cullDir)) { see.add(other); addGap(gaps, other, q.quad); }
    }
    // lubang tangga: lantai di atas/bawah terlihat hanya bila lubangnya menghadap kamera
    const St = window.DDStairs, hole = (r, o) => r.istairs && St.holesOf(r).find((q) => q.x0 < o.x1 && q.x1 > o.x0 && q.z0 < o.z1 && q.z1 > o.z0);
    rooms.forEach((r) => {
      if (r === cur) return;
      const lo = r.on === cur.id ? cur : cur.on === r.id ? r : null, hi = lo === cur ? r : cur;
      if (!lo || !r.ind && !cur.ind) return;
      const q = hole(lo, hi); if (!q) return;
      const y = hi.y0 || 0, x0 = q.x0 - 0.1, x1 = q.x1 + 0.1, z0 = q.z0 - 0.1, z1 = q.z1 + 0.1;
      const quad = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
      if (Perf.screenRect(cam, quad)) { see.add(r); addGap(gaps, r, quad); } // lubangnya benar-benar ada di layar
    });
    // ruangan tanpa tembok pembatas (terbuka) tersambung langsung dengan tetangganya
    rooms.forEach((r) => {
      // ruangan tertutup di sebelah teras punya temboknya sendiri: hanya terlihat lewat pintu/jendela
      if (r === cur || !(r.open && cur.open) || Math.abs((r.y0 || 0) - (cur.y0 || 0)) > 0.05) return;
      if (r.x0 <= cur.x1 + 0.1 && r.x1 >= cur.x0 - 0.1 && r.z0 <= cur.z1 + 0.1 && r.z1 >= cur.z0 - 0.1) s.add(r);
    });
    s.see = see; // terlihat lewat celah: dirender murah, bukan penuh
    s.gaps = gaps;
    return s;
  }
  // ruangan yang hanya terlihat dari kejauhan lewat jendela, pintu kaca, atau pintu terbuka (dari dalam maupun luar rumah)
  const CLEAR_DIST = 25;
  // bukaan di balik tembok tidak dihitung: minimal satu dari 9 titiknya harus bergaris pandang ke kamera.
  // Hasil hanya bergantung posisi kamera (bukan arahnya), jadi disimpan sampai kamera pindah atau rumah berubah
  const losRay = new T.Raycaster(), losDir = new T.Vector3();
  let losHoles = null, losCache = new WeakMap();
  // daun pintu padat yang tertutup menghalangi pandangan seperti tembok
  const shutDoors = () => [...linkDoors.values(), ...ents.filter((e) => e.hole && e.hole.door && !e.ghost && !(e.id === 'pintu-depan' && hs.noFront))]
    .filter((d) => d.g.userData.style !== 'kaca' && (d.dAmt === undefined ? d.dOpen === 0 : d.dAmt < 0.05));
  function inSight(g, w, h, from, shut) {
    if (losHoles !== HOLES) { losHoles = HOLES; losCache = new WeakMap(); houseG.updateMatrixWorld(true); }
    const key = [from.x, from.y, from.z].map((v) => Math.round(v * 5)).join() + '|' + viewSig + '|' + shut.map((d) => d.id).join();
    const c = losCache.get(g); if (c && c.key === key) return c.v;
    const list = [];
    rooms.forEach((r) => { if (r.fl && r.y0) list.push(r.fl); if (PARTS[r.id]) list.push(PARTS[r.id].walls); });
    const leaves = shut.map((d) => d.g);
    const ax = Math.cos(g.rotation.y), az = -Math.sin(g.rotation.y);
    const v = [0, -0.45, 0.45].some((u) => [0, -0.45, 0.45].some((k) => {
      losDir.set(g.position.x + ax * u * w - from.x, g.position.y + k * h - from.y, g.position.z + az * u * w - from.z);
      const d = losDir.length(); losRay.set(from, losDir.normalize()); losRay.far = Math.max(0, d - 0.3);
      return !losRay.intersectObjects(list, true).some((x) => shown(x.object)) && !losRay.intersectObjects(leaves, true).length;
    }));
    losCache.set(g, { key, v }); return v;
  }
  function seeThroughRooms(cam) {
    const s = new Set(), gaps = s.gaps = new Map(), shut = shutDoors(); cam.getWorldDirection(cullDir);
    const onLevel = (p) => rooms.filter((r) => p.y >= (r.y0 || 0) - 0.3 && p.y < (r.y0 || 0) + r.h && inR(r, p.x, p.z, 0.6));
    const seen = (x, y, z) => cullTo.set(x - cam.position.x, y - cam.position.y, z - cam.position.z).length() < CLEAR_DIST && facing(x, y, z, cam.position, cullDir);
    ents.forEach((e) => {
      if (!e.hole || e.ghost) return;
      const open = e.hole.door && (e.dAmt === undefined ? e.dOpen !== 0 : e.dAmt > 0.05), glass = e.hole.door && e.g.userData.style === 'kaca';
      if (e.hole.door && !open && !glass) return;
      const p = e.g.position;
      if (seen(p.x, p.y, p.z) && inSight(e.g, e.hole.w, e.hole.h, cam.position, shut)) {
        const quad = quadOf(p.x, p.y, p.z, e.g.rotation.y, e.hole.w, e.hole.h);
        onLevel(p).forEach((r) => { s.add(r); addGap(gaps, r, quad); });
      }
    });
    linkDoors.forEach((ld, id) => {
      const open = ld.dAmt === undefined ? ld.dOpen !== 0 : ld.dAmt > 0.05;
      if (!open && ld.g.userData.style !== 'kaca') return;
      const p = ld.g.position; if (!seen(p.x, p.y, p.z) || !inSight(ld.g, 1.6, 2.4, cam.position, shut)) return;
      const quad = quadOf(p.x, p.y, p.z, ld.g.rotation.y, 1.6, 2.4);
      onLevel(p).forEach((r) => { s.add(r); addGap(gaps, r, quad); });
    });
    return s;
  }
  // salinan murah dari perabot: gaya HD memakai model kartun asli, gaya kartun memakai segi rendah
  function lowPoly(g) {
    g.traverse((o) => {
      if (!o.isMesh) return;
      const q = o.geometry.parameters, t = o.geometry.type;
      if (t === 'CylinderGeometry' && q) { o.geometry.dispose(); o.geometry = new T.CylinderGeometry(q.radiusTop, q.radiusBottom, q.height, Math.max(5, Math.round(q.radialSegments / 3)), 1, q.openEnded); }
      else if (t === 'SphereGeometry' && q) { o.geometry.dispose(); o.geometry = new T.SphereGeometry(q.radius, 6, 4); }
    });
  }
  function makeLod(e) {
    const F = FURN[e.type];
    // jendela di ruangan yang hanya terlihat dari jauh: bingkai kartun, bukan HD
    if (F && F.hole && !F.hole.door && HDM && !e.ghost) { const o = makeOpening(F.hole.w, F.hole.h, false, undefined, true); o.traverse((m) => { if (m.isMesh) m.raycast = () => {}; }); return o; }
    if (!F || F.hole || F.wallItem || e.wall || e.bowl) return null;
    let g; try { g = (F.buildBase || F.build)(e.c); } catch (err) { return null; }
    if (!g || g.userData.content) return null;
    const lamps = []; g.traverse((o) => { if (o.isLight) lamps.push(o); });
    lamps.forEach((o) => o.parent && o.parent.remove(o));
    if (!HDM) lowPoly(g);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = false; o.raycast = () => {}; } });
    Perf.bake(T, g); g.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
    return g;
  }
  function setLod(e, on) {
    if (!!e.lodOn === on) return false;
    if (on) {
      if (e.lodG === undefined) { e.lodG = makeLod(e); if (e.lodG) e.g.add(e.lodG); }
      if (!e.lodG) return null;
      e.lodHid = e.g.children.filter((c) => c !== e.lodG && c.visible); e.lodHid.forEach((c) => { c.visible = false; });
      e.lodG.visible = true; e.lodOn = true;
    } else {
      (e.lodHid || []).forEach((c) => { c.visible = true; }); if (e.lodG) e.lodG.visible = false; e.lodOn = false;
    }
    return true;
  }
  /* Occlusion culling di dalam ruangan: benda yang seluruh bayangan layarnya tertutup kotak padat (lemari, sofa, kasur)
     yang lebih dekat ke kamera tidak dirender. Grid kasar 48x27, konservatif: sel dianggap tertutup hanya bila
     keempat sudutnya ada di dalam hull kotak penghalang, dan kedalaman terjauh kotak itu lebih dekat dari sisi terdekat benda. */
  const OGX = 48, OGY = 27, oFar = new Float32Array(OGX * OGY), oOwn = new Int32Array(OGX * OGY), oV = new T.Vector3(), oBox = new T.Box3(), oCache = new WeakMap();
  const oSolid = (m) => !!m && !Array.isArray(m) && m.visible && !m.transparent && m.colorWrite !== false;
  const oIdx = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  function occData(e) {
    const m = e.g.matrixWorld.elements, key = [m[0], m[2], m[12], m[13], m[14]].map((v) => Math.round(v * 500)).join();
    let c = oCache.get(e); if (c && c.key === key) return c;
    oBox.setFromObject(e.g);
    if (oBox.isEmpty()) { oCache.set(e, c = { key, bb: null, occ: [] }); return c; }
    const occ = [];
    e.g.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.geometry.type !== 'BoxGeometry' || !oSolid(o.material)) return;
      const q = o.geometry.parameters; if (!q || q.width * q.height * q.depth < 0.2 || Math.min(q.width, q.height, q.depth) < 0.25) return;
      const pts = new Float32Array(24);
      oIdx.forEach((k, i) => { oV.set((k[0] - 0.5) * q.width, (k[1] - 0.5) * q.height, (k[2] - 0.5) * q.depth).applyMatrix4(o.matrixWorld); pts[i * 3] = oV.x; pts[i * 3 + 1] = oV.y; pts[i * 3 + 2] = oV.z; });
      occ.push(pts);
    });
    oCache.set(e, c = { key, bb: oBox.clone(), occ }); return c;
  }
  // 8 titik dunia -> layar [0..1]; null bila ada yang terlalu dekat/di belakang kamera
  function oProject(cam, pts, out) {
    const P = cam.projectionMatrix.elements; let near = Infinity, far = 0;
    for (let i = 0; i < 8; i++) {
      oV.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]).applyMatrix4(cam.matrixWorldInverse);
      const d = -oV.z; if (d < 0.2) return null;
      out[i * 2] = (oV.x * P[0] / d) * 0.5 + 0.5; out[i * 2 + 1] = (oV.y * P[5] / d) * 0.5 + 0.5;
      if (d < near) near = d; if (d > far) far = d;
    }
    return [near, far];
  }
  const oS = new Float32Array(16), oBP = new Float32Array(24);
  function hullOf(s) {
    const p = []; for (let i = 0; i < 8; i++) p.push([s[i * 2], s[i * 2 + 1]]);
    p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    lo.pop(); up.pop(); return lo.concat(up);
  }
  function occlusionSet(cam) {
    const out = new Set(); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const list = [];
    ents.forEach((e) => {
      if (e.ghost || e.hole || e.wall || e.door || (e.cull && !e.occHid) || e.lodOn || e === selEnt || (place && place.e === e) || (!e.g.visible && !e.occHid)) return;
      const d = occData(e); if (d.bb) list.push([e, d]);
    });
    oFar.fill(Infinity); oOwn.fill(-1);
    list.forEach(([, d], i) => d.occ.forEach((pts) => {
      const r = oProject(cam, pts, oS); if (!r) return;
      const h = hullOf(oS); if (h.length < 3) return;
      let x0 = 1, x1 = 0, y0 = 1, y1 = 0; h.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
      const inside = (x, y) => { for (let k = 0; k < h.length; k++) { const a = h[k], b = h[(k + 1) % h.length]; if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false; } return true; };
      for (let cy = Math.max(0, Math.floor(y0 * OGY)); cy <= Math.min(OGY - 1, Math.floor(y1 * OGY)); cy++) for (let cx = Math.max(0, Math.floor(x0 * OGX)); cx <= Math.min(OGX - 1, Math.floor(x1 * OGX)); cx++) {
        if (!(inside(cx / OGX, cy / OGY) && inside((cx + 1) / OGX, cy / OGY) && inside(cx / OGX, (cy + 1) / OGY) && inside((cx + 1) / OGX, (cy + 1) / OGY))) continue;
        const c = cy * OGX + cx; if (r[1] < oFar[c]) { oFar[c] = r[1]; oOwn[c] = i; }
      }
    }));
    list.forEach(([e, d], i) => {
      const b = d.bb, bp = oBP; oIdx.forEach((k, j) => { bp[j * 3] = k[0] ? b.max.x : b.min.x; bp[j * 3 + 1] = k[1] ? b.max.y : b.min.y; bp[j * 3 + 2] = k[2] ? b.max.z : b.min.z; });
      const r = oProject(cam, bp, oS); let hidden = false;
      if (r) {
        let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (let j = 0; j < 8; j++) { x0 = Math.min(x0, oS[j * 2]); x1 = Math.max(x1, oS[j * 2]); y0 = Math.min(y0, oS[j * 2 + 1]); y1 = Math.max(y1, oS[j * 2 + 1]); }
        if (x1 >= 0 && x0 <= 1 && y1 >= 0 && y0 <= 1) {
          hidden = true;
          for (let cy = Math.max(0, Math.floor(y0 * OGY)); hidden && cy <= Math.min(OGY - 1, Math.floor(y1 * OGY)); cy++) for (let cx = Math.max(0, Math.floor(x0 * OGX)); cx <= Math.min(OGX - 1, Math.floor(x1 * OGX)); cx++) {
            const c = cy * OGX + cx; if (!(oFar[c] < r[0] - 0.03) || oOwn[c] === i) { hidden = false; break; }
          }
        }
      }
      // tiga frame berturut-turut agar tidak berkedip di tepi penghalang
      e.occN = hidden ? (e.occN || 0) + 1 : 0; if (e.occN >= 3) out.add(e);
    });
    return out;
  }  // isi ruangan yang tak terlihat tidak dirender sama sekali (lampu & bayangannya ikut hilang); null = mode bangun di luar rumah, semua tampil
  function levelOfWall(e) {
    const { x, y, z } = e.g.position; let best = 0;
    rooms.forEach((r) => { const y0 = r.y0 || 0; if (y0 <= y + 0.3 && y < y0 + r.h && y0 >= best && inR(r, x, z, 0.6)) best = y0; });
    return best;
  }
  const LOD_FAR = 11, LOD_NEAR = 9.5; // jarak (m) mulai / berhenti memakai bentuk murah
  function cullRooms(lv, cam) {
    let vis = null, curRoom = null;
    cam.updateMatrixWorld();
    const only = lv !== null && lv !== undefined && floorOnly(), otherLv = (y) => Math.abs(y - lv) > 0.05;
    if (only) vis = new Set(rooms.filter((r) => !otherLv(r.y0 || 0)));
    else if (lv !== null && lv !== undefined) {
      const cur = rooms.find((r) => Math.abs((r.y0 || 0) - lv) < 0.05 && inR(r, cam.position.x, cam.position.z));
      if (cur) { vis = visibleRooms(cur, cam); curRoom = cur; }
    }
    // di luar rumah: teras tanpa dinding selalu terlihat, ruangan lain hanya yang tampak lewat jendela/pintu
    if (!vis && !builder.active) vis = new Set(rooms.filter((r) => r.open && !r.on));
    const roomOf = (x, z, y) => rooms.filter((r) => Math.abs((r.y0 || 0) - y) < 0.05 && inR(r, x, z, 0.6));
    const clear = only ? new Set() : vis ? seeThroughRooms(cam) : null;
    // di dalam ruangan, lantai lain tertutup pelat lantai: jendela/pintunya tidak membuatnya terlihat (lubang tangga diurus vis.see)
    if (vis && vis.size && lv !== null && lv !== undefined) clear.forEach((r) => { if (Math.abs((r.y0 || 0) - lv) > 0.05) clear.delete(r); });
    if (vis && vis.see) vis.see.forEach((r) => { if (!vis.has(r)) clear.add(r); });
    let changed = false;
    const occ = !only && lv !== null && lv !== undefined ? occlusionSet(cam) : new Set();
    // 0 = penuh, 1 = murah (lewat kaca), 2 = tak dirender
    const tierAt = (x, z, y) => {
      if (only && otherLv(y)) return 2;
      if (!vis) return 0; const rs = roomOf(x, z, y); if (!rs.length) return 0;
      return rs.some((r) => vis.has(r)) ? 0 : rs.some((r) => clear.has(r)) ? 1 : 2;
    };
    // portal clipping: isi ruangan lain hanya dirender bila di layar masuk ke bingkai pintu/jendela/lubang tangganya
    const rects = new Map(), pBox = new T.Box3();
    cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const rectsOf = (r) => {
      let v = rects.get(r);
      // lantai lain hanya terlihat lewat lubang tangga, bukan lewat jendelanya sendiri
      const windows = Math.abs((r.y0 || 0) - lv) > 0.05 ? [] : clear.gaps && clear.gaps.get(r) || [];
      if (!v) rects.set(r, (v = [...(vis.gaps && vis.gaps.get(r) || []), ...windows].map((q) => Perf.screenRect(cam, q)).filter(Boolean)));
      return v;
    };
    const behindWall = (e, y) => {
      if (!vis || only || e.ghost || e.hole || e.door || e === selEnt || (place && place.e === e) || e.g.userData.lamp) return false;
      const { x, z } = e.g.position, own = rooms.filter((r) => Math.abs((r.y0 || 0) - y) < 0.05 && inR(r, x, z));
      if (!own.length || own.some((r) => vis.has(r))) return false;
      if (e.glows === undefined) { e.glows = false; e.g.traverse((o) => { if (o.isLight) e.glows = true; }); }
      const bb = !e.glows && occData(e).bb;
      return !!bb && !Perf.seenThrough(cam, pBox.copy(bb).expandByScalar(0.15), own.flatMap(rectsOf));
    };
    // ruangan tepat di atas pemain yang tak terlihat lewat lubang tangga: dinding, plafon, dan jendelanya juga tidak digambar
    rooms.forEach((r) => {
      const up = !!curRoom && (r.y0 || 0) > lv + 0.05 && !vis.has(r) && !clear.has(r)
        && r.x0 < curRoom.x1 && r.x1 > curRoom.x0 && r.z0 < curRoom.z1 && r.z1 > curRoom.z0;
      if (!!r.cullUp !== up) { r.cullUp = up; changed = true; }
    });
    ents.forEach((e) => {
      // benda dinding (jendela/pintu lantai atas) tidak punya base: lantainya dicari dari tingginya sendiri
      const ey = e.wall ? levelOfWall(e) : e.base || 0;
      const pinned = e.ghost || e === selEnt || (place && place.e === e);
      let t = pinned ? 0 : tierAt(e.g.position.x, e.g.position.z, ey);
      // bentuk murah ditentukan jarak dari kamera (bukan ruangan yang ditempati); ambang dibedakan agar tidak berkedip
      if (t < 2 && !pinned) t = e.g.position.distanceTo(cam.position) > (e.lodOn ? LOD_NEAR : LOD_FAR) ? 1 : 0;
      // jendela & pintu menempel di tembok yang selalu dirender, jadi kusennya harus ikut; hiasan dinding tetap penuh bila ruangannya terlihat
      if (e.hole && t === 1 && !e.hole.door && HDM) { if (setLod(e, true) === null) t = 0; else { const hide = false; if (e.cull !== hide) { e.cull = hide; changed = true; } return; } }
      if (e.hole || (e.wall && t === 1)) t = 0;
      // tanpa salinan murah (perabot bawaan, TV, kamar mandi): tetap dirender penuh, jangan dihilangkan
      if (t === 1 && setLod(e, true) === null) t = 0;
      if (t !== 1) setLod(e, false);
      if (only && otherLv(ey) && !(e.ghost || e === selEnt || (place && place.e === e))) t = 2; // termasuk jendela & pintu
      if (e !== selEnt && roomOf(e.g.position.x, e.g.position.z, ey).some((r) => r.cullUp)) t = 2;
      e.occHid = t === 0 && occ.has(e);
      const hide = t === 2 || e.occHid || behindWall(e, ey);
      if (!!e.cull !== hide || e.cull === undefined) { e.cull = hide; changed = true; }
    });
    rooms.forEach((r) => { const hide = !!vis && !vis.has(r) && !clear.has(r); if (!!r.cull !== hide) { r.cull = hide; changed = true; } });
    items.forEach((it) => { const e = it.g.userData.ent, v = tierAt(it.g.position.x, it.g.position.z, 0) < 2 && !(e && e.cull); if (it.g.visible !== v) it.g.visible = v; });
    linkDoors.forEach((ld, id) => { const r = rooms.find((o) => o.id === id), P = r && r.link && rooms.find((o) => o.id === r.link.a); const v = !vis || !r || vis.has(r) || clear.has(r) || (P && (vis.has(P) || clear.has(P))); if (ld.g.visible !== !!v) ld.g.visible = !!v; });
    if (changed) viewSig = undefined;
  }  const lvOfCam = (x, z) => { if (!p.up) return inRoom(x, z) ? 0 : null; const c = rooms.find((o) => o.on === p.up && inR(o, x, z)); return c ? c.y0 : null; };
  let yard = null; // dunia luar (outdoor.js), dibuat setelah pagar
  const linkG = new T.Group(); scene.add(linkG); const linkDoors = new Map();
  const floorTexL = canvasTex(256, 256, (g) => { g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128); });
  floorTexL.wrapS = floorTexL.wrapT = T.RepeatWrapping;
  const frameMat = mat(hs.frame, { roughness: 0.5 }); frameMat.userData.dyn = true; // warnanya ikut gaya rumah
  const roofMat = mat(hs.roofC, { roughness: 0.8, side: T.DoubleSide, flatShading: true });
  const extMat = mat(hs.wallC, { roughness: 0.9 });
  const ceilMat = mat(0x20253a, { roughness: 1 });
  const PATS = {};
  const patTex = (k) => PATS[k] || (PATS[k] = (() => {
    const t = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = k === 'bata' ? '#8a8580' : '#f2f2f2'; g.fillRect(0, 0, w, h);
      if (k === 'bata') for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) { g.fillStyle = 'hsl(0,0%,' + (78 + ((r * 7 + c * 13) % 18)) + '%)'; g.fillRect(c * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14); }
      else if (k === 'kayu') for (let i = 0; i < 8; i++) { g.fillStyle = 'hsl(0,0%,' + (82 + ((i * 11) % 16)) + '%)'; g.fillRect(0, i * 16 + 1, w, 14); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, i * 16 + 15, w, 1); }
      else if (k === 'beton') for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.08) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  })());
  // tekstur lantai gaya HD (warna netral, dikalikan warna lantai ruangan): serat kayu, nat & urat keramik, serat karpet, beton
  const HDF = {};
  const hdFloorTex = (k) => HDF[k] || (HDF[k] = (() => {
    const t = canvasTex(1024, 1024, (g, w, h) => {
      let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const grey = (l, a = 1) => 'hsla(0,0%,' + l + '%,' + a + ')';
      const speck = (n, size, dark) => { for (let i = 0; i < n; i++) { g.fillStyle = grey(rnd() < dark ? 20 : 100, 0.04 + rnd() * 0.1); g.fillRect(rnd() * w, rnd() * h, size, size); } };
      const strand = (x, y, len, bend, l, a, lw) => { g.strokeStyle = grey(l, a); g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.33, y + bend, x + len * 0.66, y - bend, x + len, y); g.stroke(); };
      g.fillStyle = grey(k === 'beton' ? 84 : 90); g.fillRect(0, 0, w, h);
      if (k === 'kayu') {
        const ph = h / 8;
        for (let i = 0; i < 8; i++) {
          const y = i * ph, joint = rnd() * w;
          [[joint, w / 2], [joint + w / 2, w / 2]].forEach(([x0, len]) => {
            const l = 76 + rnd() * 18;
            [x0, x0 - w].forEach((x) => {
              g.save(); g.beginPath(); g.rect(x, y, len, ph); g.clip();
              g.fillStyle = grey(l); g.fillRect(x, y, len, ph);
              for (let n = 0; n < 38; n++) strand(x - 20, y + rnd() * ph, len + 40, (rnd() - 0.5) * 22, l - 18 - rnd() * 20, 0.12 + rnd() * 0.22, 0.6 + rnd() * 2.2);
              if (rnd() < 0.45) { const kx = x + 40 + rnd() * (len - 80), ky = y + ph * (0.25 + rnd() * 0.5); for (let r = 5; r > 0; r--) { g.strokeStyle = grey(l - 34, 0.35); g.lineWidth = 1.5; g.beginPath(); g.ellipse(kx, ky, r * 7, r * 2.6, 0, 0, Math.PI * 2); g.stroke(); } }
              g.fillStyle = grey(30, 0.75); g.fillRect(x, y, 3, ph); g.fillStyle = grey(100, 0.35); g.fillRect(x + 3, y + 3, len - 3, 2);
              g.restore();
            });
          });
          g.fillStyle = grey(28, 0.8); g.fillRect(0, y, w, 3);
        }
        speck(5000, 2, 0.7);
      } else if (k === 'karpet') {
        for (let i = 0; i < 26000; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI * 2; g.strokeStyle = grey(55 + rnd() * 45, 0.55); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8); g.stroke(); }
      } else if (k === 'beton') {
        for (let i = 0; i < 260; i++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 110, gr = g.createRadialGradient(x, y, 0, x, y, r), l = rnd() < 0.5 ? 55 : 100; gr.addColorStop(0, grey(l, 0.1)); gr.addColorStop(1, grey(l, 0)); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
        speck(9000, 2, 0.75); for (let i = 0; i < 7; i++) strand(rnd() * w, rnd() * h, 80 + rnd() * 220, (rnd() - 0.5) * 80, 40, 0.25, 1.2);
      } else {
        const T2 = w / 2;
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
          g.save(); g.beginPath(); g.rect(i * T2, j * T2, T2, T2); g.clip();
          g.fillStyle = grey((i + j) % 2 ? 82 : 93); g.fillRect(i * T2, j * T2, T2, T2);
          for (let n = 0; n < 14; n++) strand(i * T2 - 60 + rnd() * T2, j * T2 + rnd() * T2, 160 + rnd() * 300, (rnd() - 0.5) * 200, rnd() < 0.7 ? 60 : 100, 0.18 + rnd() * 0.2, 0.8 + rnd() * 2.5);
          g.fillStyle = grey(100, 0.45); g.fillRect(i * T2 + 5, j * T2 + 5, T2 - 10, 3);
          g.restore();
        }
        g.fillStyle = grey(48); for (let i = 0; i <= 2; i++) { g.fillRect(i * T2 - 4, 0, 8, h); g.fillRect(0, i * T2 - 4, w, 8); }
        speck(5000, 2, 0.6);
      }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
  })());
  function applyStyle() {
    roofMat.color.setHex(hs.roofC); extMat.color.setHex(hs.wallC); frameMat.color.setHex(hs.frame);
    extMat.map = hs.wall === 'polos' ? null : patTex(hs.wall); extMat.userData.hdBump = hs.wall === 'polos' ? 'plaster' : 'relief'; extMat.needsUpdate = true;
    if (yard) yard.rebase([roofMat, extMat]);
    if (restyleDoors) restyleDoors();
  }
  const roomId = () => { let i = 1; while (rooms.some((r) => r.id === 'r' + i)) i++; return 'r' + i; };
  let HOLES = {};

  function wallPieces(a0, a1, H, holes) {
    const xs = [a0, a1]; holes.forEach((h) => { if (h.a > a0 && h.a < a1) xs.push(h.a); if (h.b > a0 && h.b < a1) xs.push(h.b); });
    xs.sort((a, b) => a - b); const out = [];
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i], x1 = xs[i + 1]; if (x1 - x0 < 1e-4) continue;
      const m = (x0 + x1) / 2, cuts = holes.filter((h) => h.a <= m && h.b >= m).map((h) => [Math.max(0, h.y0), Math.min(H, h.y1)]).sort((a, b) => a[0] - b[0]);
      let y = 0;
      cuts.forEach(([c0, c1]) => { if (c0 > y) out.push([x0, x1, y, c0]); y = Math.max(y, c1); });
      if (y < H - 1e-4) out.push([x0, x1, y, H]);
    }
    return out;
  }
  function quad(B, W, s, plane, u0, u1, y0, y1, uvf) {
    const P = (u, y) => (W.ax === 'z' ? [u, y, plane] : [plane, y, u]);
    let q = [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];
    const a = P(...q[0]), b = P(...q[1]), d = P(...q[3]);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const cx = e1[1] * e2[2] - e1[2] * e2[1], cz = e1[0] * e2[1] - e1[1] * e2[0];
    if ((cx * W.nx + cz * W.nz) * s < 0) q = [q[0], q[3], q[2], q[1]];
    [0, 1, 2, 0, 2, 3].forEach((i) => { const [u, y] = q[i]; B.p.push(...P(u, y)); B.n.push(W.nx * s, 0, W.nz * s); B.t.push(...uvf(u, y)); });
  }
  function geoOf(B) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(B.t, 2));
    return g;
  }
  // wallpaper dinding dalam per ruangan (r.ws[sisi] = pilihan dari panel Dekorasi, dirakit oleh DDDecor.composeWall)
  function paintWall(m, spec, def) {
    if (m.userData.tex) { m.userData.tex.dispose(); m.userData.tex = null; }
    m.map = null; m.emissiveMap = null; m.emissive.setHex(0); m.emissiveIntensity = 1; m.userData.hdBump = 'plaster';
    if (spec && spec.canvas) {
      const t = new T.CanvasTexture(spec.canvas); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      if (spec.tile) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(spec.tile[0], spec.tile[1]); }
      m.userData.tex = t; m.map = t; m.emissiveMap = t; m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.5; m.color.setHex(0xffffff); m.userData.hdBump = null;
    } else if (spec && spec.color) m.color.set(spec.color);
    else m.color.setHex(def);
    m.needsUpdate = true; idleDrawn = false;
  }
  function wallApply(r, s, m, len, force) {
    const cfg = r.ws[s], D = window.DDDecor;
    const sig = [cfg.type, cfg.preset, cfg.color, cfg.mode, cfg.repeat, cfg.image && cfg.image.length, len.toFixed(2), r.h].join('|');
    if (!force && m.userData.sig === sig) return;
    if (!D || !D.composeWall) { m.userData.sig = null; return; }
    m.userData.sig = sig;
    D.composeWall(cfg, len, r.h).then((spec) => { if (m.userData.sig === sig) paintWall(m, spec, r.wc); }).catch(() => {});
  }
  function interiorMat(r, s, len) {
    if (r.main) return s === 'w' ? wallMats.left : s === 'e' ? wallMats.right : wallMats.back;
    if (!r.ws || !r.ws[s]) return r.wm;
    r.wsm = r.wsm || {};
    if (!r.wsm[s]) { r.wsm[s] = mat(r.wc, { roughness: 0.95 }); r.wsm[s].userData.hdBump = 'plaster'; }
    wallApply(r, s, r.wsm[s], len);
    return r.wsm[s];
  }
  function abutCuts(r, s, W) {
    const cuts = [];
    rooms.forEach((o) => {
      if (o === r || o.open || (o.on || null) !== (r.on || null)) return; const V = wallInfo(o, OPP[s]);
      if (V.ax !== W.ax || Math.abs(V.v - W.v) > 0.01) return;
      const a = Math.max(W.lo, V.lo), b = Math.min(W.hi, V.hi); if (b > a) cuts.push({ a: a - WTH, b: b + WTH, y0: -1, y1: o.h });
    });
    return cuts;
  }
  // desain atap ruangan; tanpa desain sendiri ikut gaya rumah
  const roofStyle = (r) => r.roof || { shape: r.stairs ? 'datar' : hs.roof, pitch: 1, glass: false };
  function roofMesh(r) {
    const st = roofStyle(r), rm = r.roof ? (roofMatOf = roofMatOf || window.DDBuild.roofMaterials(T, canvasTex))(r.roof) : roofMat;
    const w = r.x1 - r.x0, d = r.z1 - r.z0, rh = clamp(Math.min(w, d) * 0.3, 1, 2.4) * st.pitch;
    // tanpa tonjolan atap di sisi yang berbatasan dengan ruangan lain (kalau tidak, atap menembus ruangan tetangga)
    const near = (a, b) => Math.abs(a - b) < 0.06, ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0.1;
    const abut = (o, s) => (s === 'w' ? near(o.x1, r.x0) && ov(o.z0, o.z1, r.z0, r.z1) : s === 'e' ? near(o.x0, r.x1) && ov(o.z0, o.z1, r.z0, r.z1) : s === 'n' ? near(o.z1, r.z0) && ov(o.x0, o.x1, r.x0, r.x1) : near(o.z0, r.z1) && ov(o.x0, o.x1, r.x0, r.x1));
    const e = (s) => (rooms.some((o) => o !== r && (o.on || null) === (r.on || null) && abut(o, s)) ? 0 : OV);
    const ex0 = r.x0 - e('w'), ex1 = r.x1 + e('e'), ez0 = r.z0 - e('n'), ez1 = r.z1 + e('s');
    const hw = (ex1 - ex0) / 2, hd = (ez1 - ez0) / 2, cx = (ex0 + ex1) / 2, cz = (ez0 + ez1) / 2;
    let m;
    if (st.shape === 'datar') { m = new T.Mesh(new T.BoxGeometry(2 * hw, 0.18, 2 * hd), rm); m.position.set(cx, r.h + 0.09, cz); }
    else if (st.shape === 'limas') {
      const geo = new T.ConeGeometry(0.7071, rh, 4); geo.rotateY(Math.PI / 4);
      m = new T.Mesh(geo, rm); m.scale.set(2 * hw, 1, 2 * hd); m.position.set(cx, r.h + rh / 2, cz);
    } else if (st.shape === 'kubah') {
      m = new T.Group();
      const dome = mesh(new T.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), rm, [cx, r.h + 0.16, cz], m);
      dome.scale.set(hw * 0.95, Math.min(hw, hd) * 0.75 * st.pitch, hd * 0.95);
      if (!st.glass) mesh(new T.BoxGeometry(2 * hw, 0.18, 2 * hd), rm, [cx, r.h + 0.09, cz], m);
    } else {
      return gableRoof(r, e, (s) => rooms.reduce((h, o) => (o !== r && (o.on || null) === (r.on || null) && abut(o, s) ? Math.max(h, o.h) : h), -1), rm, st.pitch);
    }
    return m;
  }
  // atap pelana: dua panel miring bertebal + bubungan, dinding segitiga rata dengan tembok, dan tritisan di sisi bebas
  function gableRoof(r, e, nbH, rm, pitch) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, alongX = w >= d, Lw = alongX ? w : d, Sw = alongX ? d : w, T0 = 0.12;
    const vOf = (s) => (e(s) > 0 ? 0.3 : 0);
    const eP = alongX ? e('s') : e('e'), eM = alongX ? e('n') : e('w'), vP = alongX ? vOf('e') : vOf('n'), vM = alongX ? vOf('w') : vOf('s');
    const rise = clamp((Sw / 2) * Math.tan(0.49), 0.9, 2.8) * pitch, th = Math.atan(rise / (Sw / 2)), lift = T0 / Math.cos(th);
    const lenU = Lw + vP + vM, cu = (vP - vM) / 2, top = r.h + lift + rise;
    const root = new T.Group(); root.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2); root.rotation.y = alongX ? 0 : Math.PI / 2;
    const inner = new T.Group(); inner.position.x = cu; root.add(inner);
    [[1, eP], [-1, eM]].forEach(([s, ov]) => {
      const piv = new T.Group(); piv.position.set(0, top, 0); piv.rotation.x = s * th; inner.add(piv);
      const Ls = (Sw / 2 + ov) / Math.cos(th);
      const panel = mesh(new T.BoxGeometry(lenU, T0, Ls), rm, [0, -T0 / 2, s * Ls / 2], piv);
      panel.castShadow = !rm.transparent;
    });
    mesh(new T.BoxGeometry(lenU + 0.06, 0.1, 0.34), rm.transparent ? frameMat : rm, [0, top + 0.03, 0], inner);
    [-1, 1].forEach((s) => {
      // ujung yang menempel ke ruangan yang sama tinggi/lebih tinggi sudah tertutup tembok tetangga; segitiga di situ hanya tembus ke dalam ruangan itu
      const endSide = alongX ? (s > 0 ? 'e' : 'w') : (s > 0 ? 'n' : 's');
      if (nbH(endSide) >= r.h) return;
      const sh = new T.Shape(); sh.moveTo(-Sw / 2, 0); sh.lineTo(Sw / 2, 0); sh.lineTo(0, rise + lift * 0.5); sh.closePath();
      const geo = new T.ShapeGeometry(sh), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.5, uv.getY(i) / 2.5);
      const gt = new T.Mesh(geo, extMat); gt.rotation.y = s * Math.PI / 2; gt.position.set(s * Lw / 2, r.h - 0.1, 0); root.add(gt);
    });
    return root;
  }
  function ensureRoomObjs(r) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    if (!r.main && !r.fl) {
      const kind = r.floor || 'keramik', base = HDM ? hdFloorTex(kind) : kind === 'keramik' ? floorTexL : kind === 'karpet' ? null : patTex(kind);
      const tex = base && base.clone(); if (tex) { tex.needsUpdate = true; tex.repeat.set(w / 2, d / 2); }
      r.fm = new T.MeshStandardMaterial({ map: tex, color: r.fc, roughness: kind === 'karpet' ? 1 : floorMat.roughness });
      r.fm.userData.hdBump = kind === 'keramik' ? 'tile' : kind === 'karpet' ? null : 'relief';
      r.fl = new T.Mesh(new T.PlaneGeometry(w, d), r.fm); r.fl.rotation.x = -Math.PI / 2; r.fl.position.set(cx, 0, cz); r.fl.receiveShadow = true; scene.add(r.fl);
      if (hd) hd.floor(r.fl);
    }
    if (r.fl) {
      r.fl.position.y = r.y0 ? r.y0 + 0.015 : 0;
      // lantai atas tangga dalam berlubang di bawah tangga
      const par = r.ind && rooms.find((o) => o.id === r.on), hole = par && par.istairs ? window.DDStairs.holesOf(par) : null, sig = hole ? hole.map((q) => [q.x0, q.x1, q.z0, q.z1].join()).join('|') : '';
      if ((r.fl.userData.hs || '') !== sig) {
        r.fl.geometry.dispose(); r.fl.userData.hs = sig;
        r.fl.geometry = hole ? holedFloor(r, hole) : new T.PlaneGeometry(w, d);
      }
    }
  }
  // lantai persegi yang dilubangi: potongan-potongan persegi dengan UV sama seperti PlaneGeometry
  function holedFloor(r, holes) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, P = [], U = [], N = [], I = [];
    window.DDStairs.aroundAll(r, holes).forEach((q) => {
      const x0 = q.x0 - cx, x1 = q.x1 - cx, y0 = cz - q.z1, y1 = cz - q.z0, n = P.length / 3;
      [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(([x, y]) => { P.push(x, y, 0); U.push((x + w / 2) / w, (y + d / 2) / d); N.push(0, 0, 1); });
      I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
    return g;
  }
  function dropRoomObjs(r) {
    if (r.fl) { if (hd) hd.unfloor(r.fl); scene.remove(r.fl); r.fl.geometry.dispose(); if (r.fm.map) r.fm.map.dispose(); r.fm.dispose(); r.fl = null; }
    if (r.wm) r.wm.dispose();
    if (r.wsm) Object.values(r.wsm).forEach((m) => { if (m.userData.tex) m.userData.tex.dispose(); m.dispose(); });
    r.wsm = null;
  }
  function calcHoles() {
    HOLES = {}; DOORS.length = 0;
    const add = (r, s, h) => { (HOLES[r.id + s] = HOLES[r.id + s] || []).push(h); };
    const doorRect = (W, a, b, de) => DOORS.push(W.ax === 'z' ? { x0: a, x1: b, z0: W.v - 0.8, z1: W.v + 0.8, e: de } : { x0: W.v - 0.8, x1: W.v + 0.8, z0: a, z1: b, e: de });
    const usedLD = new Set();
    ents.forEach((e) => {
      if (!e.hole) return;
      const g = e.g, ax = Math.abs(Math.sin(g.rotation.y)) > 0.7 ? 'x' : 'z', hw = e.hole.w / 2;
      // pintu depan yang dihapus: lubangnya tetap, hanya daun & kusennya hilang
      const gone = e.id === 'pintu-depan' && !!hs.noFront; if (e.id === 'pintu-depan') g.visible = !gone;
      const u = ax === 'z' ? g.position.x : g.position.z, pl = ax === 'z' ? g.position.z : g.position.x;
      rooms.forEach((r) => SIDES.forEach((s) => {
        const W = wallInfo(r, s), ry = r.y0 || 0; if (W.ax !== ax || Math.abs(W.v - pl) > 0.45 || u + hw < W.lo || u - hw > W.hi) return;
        if (g.position.y < ry - 0.3 || g.position.y >= ry + r.h) return; // hanya lantai yang setinggi benda ini
        add(r, s, { a: u - hw, b: u + hw, y0: g.position.y - ry - e.hole.h / 2, y1: g.position.y - ry + e.hole.h / 2 });
        if (e.hole.door && !r.on) doorRect(W, u - hw + 0.2, u + hw - 0.2, gone ? null : e);
      }));
    });
    rooms.forEach((r) => {
      const P = r.link ? rooms.find((o) => o.id === r.link.a) : r.door ? r : null; if (!P) return;
      const { side, c } = r.link || r.door;
      const h = { a: c - 0.8, b: c + 0.8, y0: 0, y1: Math.min(2.4, P.h - 0.3, r.h - 0.3) }, Wp = wallInfo(P, side);
      add(P, side, h);
      if (P !== r) add(r, OPP[side], h);
      // pintu keluar ruangan berdiri sendiri: lubangi juga tembok yang kebetulan menempel di sana
      else rooms.forEach((o) => { const V = wallInfo(o, OPP[side]); if (o !== r && (o.on || null) === (r.on || null) && Math.abs(V.v - Wp.v) < 0.06 && h.b > V.lo && h.a < V.hi) add(o, OPP[side], h); });
      // pintu di tiap sambungan antarruangan: bisa dibuka/tutup (status disimpan per ruangan)
      const dRect = r.on ? () => {} : doorRect; // pintu lantai atas tidak boleh membuka jalan di lantai dasar
      if (r.noDoor) { dRect(Wp, c - 0.55, c + 0.55, null); return; }
      let ld = linkDoors.get(r.id);
      if (!ld) { const style = window.DDDoors.pick(hs.door, r.id), g = makeOpening(1.6, 2.4, true, style); g.userData.style = style; linkG.add(g); ld = { id: 'ld-' + r.id, name: 'Pintu', door: true, link: true, g, wall: true }; g.userData.ent = ld; linkDoors.set(r.id, ld); }
      usedLD.add(r.id);
      ld.g.visible = true;
      ld.g.position.set(Wp.ax === 'z' ? c : Wp.v + Wp.nx * 0.03, (r.y0 || 0) + 1.2, Wp.ax === 'z' ? Wp.v + Wp.nz * 0.03 : c); ld.g.rotation.y = Wp.rot;
      dRect(Wp, c - 0.55, c + 0.55, ld);
    });
    for (const [id, ld] of linkDoors) if (!usedLD.has(id)) { if (selEnt === ld) select(null); linkG.remove(ld.g); ld.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); linkDoors.delete(id); }
  }
  function rebuildHouse() {
    for (let i = houseG.children.length - 1; i >= 0; i--) { const c = houseG.children[i]; houseG.remove(c); c.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    window.DDBuild.levels(rooms); calcHoles(); roofs.length = 0; viewSig = undefined; stairEnts.length = 0;
    Object.keys(PARTS).forEach((k) => delete PARTS[k]);
    rooms.forEach((r) => {
      ensureRoomObjs(r);
      const wallsG = new T.Group(), topG = new T.Group(); houseG.add(wallsG, topG); PARTS[r.id] = { walls: wallsG, roof: topG }; wallsG.position.y = topG.position.y = r.y0 || 0;
      if (r.open) {
        // teras: tanpa dinding, hanya tiang penyangga atap
        [[r.x0 + 0.2, r.z1 - 0.2], [r.x1 - 0.2, r.z1 - 0.2], [r.x0 + 0.2, r.z0 + 0.2], [r.x1 - 0.2, r.z0 + 0.2]].forEach(([x, z]) => wallsG.add(mesh(new T.CylinderGeometry(0.12, 0.12, r.h, 10), frameMat, [x, r.h / 2, z])));
      }
      SIDES.forEach((s) => {
        if (r.open) return;
        const W = wallInfo(r, s), holes = HOLES[r.id + s] || [], len = W.hi - W.lo;
        const B = { p: [], n: [], t: [] };
        wallPieces(W.lo, W.hi, r.h, holes).forEach(([a, b, y0, y1]) => quad(B, W, 1, W.v, a, b, y0, y1, (u, y) => [(u - W.lo) / len, y / r.h]));
        if (B.p.length) wallsG.add(new T.Mesh(geoOf(B), interiorMat(r, s, len)));
        const E = { p: [], n: [], t: [] }, plane = W.v - (W.ax === 'z' ? W.nz : W.nx) * WTH;
        wallPieces(W.lo - WTH, W.hi + WTH, r.h, holes.concat(abutCuts(r, s, W))).forEach(([a, b, y0, y1]) => quad(E, W, -1, plane, a, b, y0, y1, (u, y) => [u / 2.5, y / 2.5]));
        if (E.p.length) wallsG.add(new T.Mesh(geoOf(E), extMat));
      });
      const st = roofStyle(r), w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      if (r.istairs && r.istairs.length) {
        // plafon sekaligus lantai atas (atau atap kosong bila belum ada lantai di atasnya), berlubang di atas tiap tangga
        const slab = (q) => mesh(new T.BoxGeometry(q.x1 - q.x0, 0.3, q.z1 - q.z0), ceilMat, [(q.x0 + q.x1) / 2, r.h + 0.13, (q.z0 + q.z1) / 2], topG);
        window.DDStairs.aroundAll({ x0: r.x0 - WTH, x1: r.x1 + WTH, z0: r.z0 - WTH, z1: r.z1 + WTH }, window.DDStairs.holesOf(r)).forEach(slab);
        r.istairs.forEach((ist) => {
          const g = window.DDBuild.indoorGroup(T, r, ist), e = { name: 'Tangga ' + window.DDStairs.VARIANTS[ist.v].name, g, stair: { r, ist } };
          g.userData.ent = e; stairEnts.push(e); topG.add(g);
        });
      } else if (st.shape !== 'tanpa') {
        if (st.glass) {
          // atap kaca: tanpa plafon, hanya rangka, supaya langit dan hujan terlihat dari dalam
          for (let i = 0, n = Math.ceil(w / 1.5); i <= n; i++) mesh(new T.BoxGeometry(0.08, 0.1, d), frameMat, [r.x0 + (w * i) / n, r.h + 0.05, cz], topG);
          for (let i = 0, n = Math.ceil(d / 1.5); i <= n; i++) mesh(new T.BoxGeometry(w, 0.1, 0.08), frameMat, [cx, r.h + 0.05, r.z0 + (d * i) / n], topG);
        } else {
          // plafon berupa lempeng tebal yang menutup sampai tepi luar dinding, supaya tepi panel atap tidak mengintip dari dalam
          mesh(new T.BoxGeometry(w + 2 * WTH, 0.12, d + 2 * WTH), ceilMat, [cx, r.h + 0.04, cz], topG);
        }
        const rf = roofMesh(r); rf.position.y += 0.1; topG.add(rf); if (!st.glass) { rf.userData.y0 = r.y0 || 0; roofs.push(rf); }
      }
      if (r.stairs) topG.add(window.DDBuild.deckGroup(T, r));
    });
    if (builder) builder.applyAnim();
    ents.forEach(lampSync);
    if (selEnt && selEnt.stair) select(stairEnts.find((e) => e.stair.ist === selEnt.stair.ist) || null);
    idleDrawn = false;
  }

  // halaman: tanah, langit, pohon
  const ground = new T.Mesh(new T.PlaneGeometry(260, 260), new T.MeshStandardMaterial({ roughness: 1, map: (() => {
    const t = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#35502f'; g.fillRect(0, 0, w, h);
      // yang menyentuh tepi digambar lagi di sisi seberang supaya ubinnya tidak bergaris
      const wrap = (x, y, r, draw) => {
        for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < h + r) draw(x + ox, y + oy);
      };
      // bercak lembut terang-gelap
      for (let i = 0; i < 90; i++) {
        const r = 24 + Math.random() * 60, tone = Math.random() < 0.5 ? '78,108,52' : '36,62,36';
        wrap(Math.random() * w, Math.random() * h, r, (x, y) => {
          const fade = g.createRadialGradient(x, y, 0, x, y, r);
          fade.addColorStop(0, 'rgba(' + tone + ',.35)'); fade.addColorStop(1, 'rgba(' + tone + ',0)');
          g.fillStyle = fade; g.fillRect(x - r, y - r, r * 2, r * 2);
        });
      }
      // helai-helai pendek
      g.lineCap = 'round'; g.lineWidth = 1.5;
      for (let i = 0; i < 7000; i++) {
        const len = 4 + Math.random() * 6, a = Math.random() * Math.PI * 2, dx = Math.cos(a) * len, dy = Math.sin(a) * len;
        g.strokeStyle = 'hsla(' + (88 + Math.random() * 30) + ',34%,' + (20 + Math.random() * 18) + '%,.75)';
        wrap(Math.random() * w, Math.random() * h, len, (x, y) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.stroke(); });
      }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(52, 52); return t;
  })() }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04; scene.add(ground);
  const skyDome = new T.Mesh(new T.SphereGeometry(120, 24, 12), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, toneMapped: false, map: canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#080a24'); gr.addColorStop(0.5, '#2a2545'); gr.addColorStop(1, '#2a2545'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) }));
  skyDome.scale.setScalar(1.55); // harus melingkupi gedung kota di outdoor.js
  scene.add(skyDome);
  const treesG = new T.Group(); scene.add(treesG);
  // di luar trotoar, di sela rumah tetangga
  [[-36, -35], [-36, -12], [-36, 35], [36, -35], [36, 9], [36, 35], [-12, -36.5], [12, -36.5], [-12, 37], [15, 37]].forEach(([x, z], i) => {
    const t = new T.Group(), s = 1 + (i % 3) * 0.25;
    if (HDM) { HDM.yard.bigTree(T, t, s, mat(0x5a3d28, { roughness: 0.95 }), mat(0x2f7a3a + i * 0x020300, { roughness: 0.8 })); t.rotation.y = i * 1.9; }
    else {
      cy(0.25 * s, 0.35 * s, 2.2 * s, mat(0x5a3d28), [0, 1.1 * s, 0], t, 8);
      [[2.4, 1.9], [1.9, 3.1], [1.3, 4.1]].forEach(([r, y]) => { mesh(new T.ConeGeometry(r * s, 2 * s, 8), mat(0x1f5a35 + i * 0x000300), [0, y * s, 0], t); });
    }
    t.position.set(x, 0, z); treesG.add(t); discs.push([x, z, 0.5]);
  });
  Perf.bake(T, treesG, { deep: true });

  /* ---------- pagar halaman, gerbang, dan jalan setapak ---------- */
  const FX = 26, FZ = 27, GX = -4, GW = 1.5;
  const fenceG = new T.Group(); scene.add(fenceG);
  const fPost = mat(0x6b4c33, { roughness: 0.9 }), fRail = mat(0x8a6a4a, { roughness: 0.8 });
  function fenceRun(ax, a, b, c) {
    const horiz = ax === 'x', len = b - a, n = Math.max(1, Math.round(len / 2)), st = len / n;
    for (let i = 0; i <= n; i++) { const t = a + i * st; bx(0.18, 1.3, 0.18, fPost, horiz ? [t, 0.65, c] : [c, 0.65, t], fenceG); }
    [0.45, 0.95].forEach((y) => bx(horiz ? len : 0.07, 0.1, horiz ? 0.07 : len, fRail, horiz ? [(a + b) / 2, y, c] : [c, y, (a + b) / 2], fenceG));
    if (HDM) HDM.yard.fence(T, fenceG, horiz, a, b, c, fPost, fRail);
    solids.push(horiz ? [a, b, c - 0.1, c + 0.1] : [c - 0.1, c + 0.1, a, b]);
  }
  fenceRun('x', -FX, GX - GW, FZ); fenceRun('x', GX + GW, FX, FZ); fenceRun('x', -FX, FX, -FX); fenceRun('z', -FX, FZ, -FX); fenceRun('z', -FX, FZ, FX);
  const gateG = new T.Group(); gateG.position.set(GX, 0, FZ); scene.add(gateG);
  [-GW, GW].forEach((x) => bx(0.3, 2.2, 0.3, fPost, [x, 1.1, 0], gateG));
  bx(GW * 2 + 0.3, 0.25, 0.3, fPost, [0, 2.3, 0], gateG);
  [-1, 1].forEach((s) => bx(0.06, 0.9, GW * 0.9, fRail, [s * GW, 0.75, -GW * 0.45], gateG));
  // dua papan saling membelakangi supaya tulisan terbaca (tidak terbalik) dari luar maupun dalam
  const gateSignG = new T.PlaneGeometry(2.4, 0.6), gateSignM = new T.MeshBasicMaterial({ toneMapped: false, map: canvasTex(256, 64, (g) => { g.fillStyle = '#2a2018'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fcd9a0'; g.font = '700 34px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText('Gerbang', 146, 44); DDIcon.draw(g, 'house', 46, 32, 36, '#fcd9a0'); }) });
  [1, -1].forEach((s) => { const o = new T.Mesh(gateSignG, gateSignM); o.position.set(0, 2.78, s * 0.01); o.rotation.y = s > 0 ? 0 : Math.PI; gateG.add(o); });
  const gateHit = new T.Mesh(new T.BoxGeometry(GW * 2 + 0.6, 2.6, 0.8), new T.MeshBasicMaterial({ visible: false })); gateHit.position.set(0, 1.3, 0); gateG.add(gateHit);
  Perf.bake(T, fenceG, { deep: true }); Perf.bake(T, gateG);
  const gateEnt = { name: 'Gerbang', gate: true };
  const pathTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#7d7a72'; g.fillRect(0, 0, w, h); g.fillStyle = '#9b978d'; g.fillRect(3, 3, w - 6, h - 6); });
  pathTex.wrapS = pathTex.wrapT = T.RepeatWrapping; pathTex.repeat.set(1.6, 17);
  const pathM = new T.Mesh(new T.PlaneGeometry(1.6, FZ - 9.6), new T.MeshStandardMaterial({ map: pathTex, roughness: 1 }));
  pathM.rotation.x = -Math.PI / 2; pathM.position.set(GX, 0.012, (FZ + 9.6) / 2); scene.add(pathM);
  /* ---------- distrik luar: empat bangunan tersebar di luar jalan lingkar, satu untuk tiap tab menu gerbang (E di pintunya) ----------
     Jalan lingkar luar (z = ±RING_Z) tersambung ke jalan kota lewat x = ±54,2. Rupa tiap bangunan mengikuti fungsinya. */
  const RING_Z = 79;
  const LM = [
    { tab: 'meet', name: 'Gedung Meeting', sub: 'Buat / gabung ruang meeting', icon: 'users', color: 0x3b6fd4, wall: 0xdfe3ea, x: -30, z: 90, face: -1, W: 12, D: 7, H: 7.2, sy: 4.05 },
    { tab: 'arena', name: 'Arena', sub: 'Bowling, paintball, balap', icon: 'target', color: 0xd4553b, wall: 0xc3c8d2, x: 27, z: 96, face: -1, W: 15, D: 10, H: 6.2, sy: 4.9 },
    { tab: 'kelas', name: 'Studio Kelas', sub: 'Studio & kelas bareng', icon: 'pencil', color: 0x7a4bd1, wall: 0xf0e6d8, x: -24, z: -91, face: 1, W: 11, D: 7.5, H: 4.8, sy: 3.9 },
    { tab: 'teman', name: 'Balai Teman', sub: 'Kunjungi rumah teman', icon: 'heart', color: 0x2fa36b, wall: 0xf2d9b8, x: 32, z: -89, face: 1, W: 10, D: 6.5, H: 3.7, sy: 4.45, gable: true },
  ];
  const lmG = new T.Group(); scene.add(lmG);
  const plazaHits = [];
  {
    const roadM = mat(0x3a3d46, { roughness: 1 }), stripeM = mat(0xe8e4c8, { roughness: 1 }), padM = mat(0x8d897f, { roughness: 1 });
    const darkM = mat(0x2b2f3a, { roughness: 0.7 }), stepM = mat(0x9b978d, { roughness: 1 }), trimM = mat(0xf1f5f9), whiteM = mat(0xf4f4f0, { roughness: 0.5 });
    const woodM = mat(0xa9794a, { roughness: 0.8 }), trunkM = mat(0x5a3a28, { roughness: 0.95 }), leafM = mat(0x2f7a3a, { roughness: 0.9 }), soilM = mat(0x4a3526, { roughness: 1 });
    const glassM = mat(0x7fa8c8, { roughness: 0.3, emissive: 0xffc870, emissiveIntensity: 0.25 }); glassM.userData.dyn = true;
    const glassT = mat(0xbfe0f5, { roughness: 0.1, transparent: true, opacity: 0.22, depthWrite: false });
    const litM = mat(0xf4e6c8, { roughness: 1, emissive: 0xffd9a0, emissiveIntensity: 0.35 });
    const bulbM = new T.MeshBasicMaterial({ color: 0xfff1c0 });
    const pinPts = [[0, 0], [0.18, 0], [0.2, 0.1], [0.27, 0.35], [0.33, 0.6], [0.29, 0.85], [0.2, 1.05], [0.16, 1.25], [0.2, 1.45], [0.24, 1.6], [0.2, 1.72], [0, 1.75]].map(([r, y]) => new T.Vector2(r, y));
    const pinGeo = new T.LatheGeometry(pinPts, 14);
    const colorTex = (draw) => canvasTex(128, 64, draw);

    // jalan lingkar luar + penghubung ke jalan kota
    const roads = new T.Group(); lmG.add(roads);
    for (const sz of [-1, 1]) {
      bx(112, 0.02, 2.6, roadM, [0, -0.025, sz * RING_Z], roads);
      for (const sx of [-1, 1]) bx(2.6, 0.02, RING_Z - 54.5, roadM, [sx * 54.2, -0.025, sz * (RING_Z + 54.5) / 2], roads);
      for (let x = -52; x <= 52; x += 4) bx(1.4, 0.02, 0.12, stripeM, [x, -0.012, sz * RING_Z], roads);
      for (const sx of [-1, 1]) for (let z = 58; z < RING_Z - 1; z += 4) bx(0.12, 0.02, 1.4, stripeM, [sx * 54.2, -0.012, sz * z], roads);
    }
    // jalan penghubung: dari gerbang lewat jalan lingkar ke jalan lingkar luar (selatan x=-4, utara x=-6 di sela rumah)
    for (const [ax, z0, z1, w] of [[-4, 28.3, RING_Z, 5.2], [-6, -RING_Z, -30, 3.4]]) {
      const len = z1 - z0, zc = (z0 + z1) / 2;
      bx(w, 0.02, len, roadM, [ax, -0.005, zc], roads);
      for (let z = z0 + 2; z < z1 - 1; z += 4) bx(0.12, 0.02, 1.4, stripeM, [ax, 0.0, z], roads);
    }
    // trotoar, zebra cross, lampu, bangku, pot tanaman & tiang pembatas di sepanjang jalan luar
    const curbM = mat(0xb4b0a6, { roughness: 1 }), potM = mat(0xb5653f, { roughness: 0.9 }), poleM = mat(0x2d333d, { roughness: 0.5 });
    const bloomM = [0xf472b6, 0xfbbf24, 0xf87171, 0xa78bfa].map((c) => mat(c, { roughness: 0.8 }));
    const AV = [[-4, 3.2], [-6, 2.2]]; // x tengah & setengah lebar-jeda avenue selatan/utara
    const clearOf = (x, sz) => { const [ax, hw] = AV[sz > 0 ? 0 : 1]; return Math.abs(x - ax) > hw + 0.6 && Math.abs(Math.abs(x) - 54.2) > 2.4; };
    for (const sz of [-1, 1]) {
      for (const side of [-1, 1]) {
        const zz = sz * (RING_Z + side * 2.05);
        let run = null;
        for (let x = -56; x <= 56.01; x += 1) {
          if (clearOf(x, sz)) { if (!run) run = x; if (x < 56) continue; }
          if (run !== null) { const e = clearOf(x, sz) ? x : x - 1; if (e > run) bx(e - run, 0.07, 1.3, curbM, [(run + e) / 2, 0.035, zz], roads); run = null; }
        }
        for (let x = -52; x <= 52; x += 6) {
          if (!clearOf(x, sz)) continue;
          const k = Math.round((x + 52) / 6), zin = zz + side * 0.2 * sz * 0 + sz * side * 0.2;
          if (k % 2 === 0) { // lampu jalan
            cy(0.07, 0.09, 3.6, poleM, [x, 1.8, zin], roads, 6);
            bx(0.09, 0.09, 0.9, poleM, [x, 3.55, zin - sz * side * 0.4], roads); bx(0.36, 0.14, 0.3, bulbM, [x, 3.5, zin - sz * side * 0.85], roads);
          } else if (k % 4 === 1) { // bangku
            bx(1.5, 0.08, 0.45, woodM, [x, 0.5, zin], roads); bx(1.5, 0.4, 0.06, woodM, [x, 0.75, zin + sz * side * 0.2], roads);
            for (const o of [-0.6, 0.6]) bx(0.08, 0.46, 0.4, poleM, [x + o, 0.23, zin], roads);
          } else if (k % 4 === 3) { // pot bunga
            cy(0.32, 0.24, 0.5, potM, [x, 0.25, zin], roads, 8);
            mesh(new T.IcosahedronGeometry(0.36, 1), leafM, [x, 0.72, zin], roads);
            for (let i = 0; i < 4; i++) mesh(new T.IcosahedronGeometry(0.09, 0), bloomM[(i + k) % 4], [x + Math.cos(i * 1.6) * 0.22, 0.95, zin + Math.sin(i * 1.6) * 0.22], roads);
          }
        }
        for (let x = -50; x <= 50; x += 3) if (clearOf(x, sz) && side > 0) cy(0.07, 0.07, 0.6, poleM, [x, 0.3, sz * (RING_Z + 2.85)], roads, 6);
      }
      // zebra cross di persimpangan avenue dan jalan samping
      const [ax] = AV[sz > 0 ? 0 : 1], aw = sz > 0 ? 5.2 : 3.4;
      for (let i = -Math.floor(aw / 0.9 / 2); i <= Math.floor(aw / 0.9 / 2); i++) bx(0.5, 0.02, 2.2, stripeM, [ax + i * 0.9, 0.003, sz * (RING_Z - 3.8)], roads);
      for (const sx of [-1, 1]) for (let i = -1; i <= 1; i++) bx(2.2, 0.02, 0.45, stripeM, [sx * 54.2, -0.01, sz * (RING_Z - 4.2 + i * 0.9)], roads);
      // lampu di tepi jalan penghubung, dan perlengkapan trotoar lain
      for (const z of sz > 0 ? [41, 49, 73] : [50, 73]) {
        for (const s of [-1, 1]) {
          const lx = ax + s * (aw / 2 + 0.6), lz = sz * z;
          cy(0.07, 0.09, 3.6, poleM, [lx, 1.8, lz], roads, 6); bx(0.9, 0.09, 0.09, poleM, [lx - s * 0.4, 3.55, lz], roads); bx(0.3, 0.14, 0.36, bulbM, [lx - s * 0.85, 3.5, lz], roads);
        }
      }
      const binM = mat(0x2f6b4a, { roughness: 0.7 }), hydM = mat(0xc0332b, { roughness: 0.5 });
      const signCols = [0x2563eb, 0x16a34a, 0xdc2626, 0xf59e0b].map((c) => mat(c, { roughness: 0.6 }));
      for (let x = -45; x <= 45; x += 9) {
        const xx = x + 3;
        if (!clearOf(xx, sz)) continue;
        const kk = Math.round((x + 45) / 9) % 4, zin = sz * (RING_Z + 2.25);
        if (kk === 0) { // tempat sampah
          cy(0.2, 0.17, 0.7, binM, [xx, 0.35, zin], roads, 10); cy(0.22, 0.22, 0.06, darkM, [xx, 0.73, zin], roads, 10);
        } else if (kk === 1) { // hidran
          cy(0.1, 0.12, 0.55, hydM, [xx, 0.28, zin], roads, 8); mesh(new T.SphereGeometry(0.11, 8, 6), hydM, [xx, 0.6, zin], roads);
          bx(0.32, 0.07, 0.07, hydM, [xx, 0.42, zin], roads);
        } else if (kk === 2) { // rambu
          cy(0.025, 0.025, 2.2, poleM, [xx, 1.1, zin], roads, 6); bx(0.5, 0.36, 0.03, signCols[(x / 9 + 5 | 0) % 4], [xx, 2.1, zin], roads);
        } else { // kotak pos
          bx(0.07, 0.9, 0.07, poleM, [xx, 0.45, zin], roads); bx(0.42, 0.3, 0.3, signCols[2], [xx, 1.0, zin], roads); bx(0.42, 0.05, 0.3, darkM, [xx, 1.18, zin], roads);
        }
      }
      // halte: atap, dinding kaca, bangku, dan papan nama di tepi luar jalan lingkar
      for (const sx of [-1, 1]) {
        const hx = sx * 25, hz = sz * (RING_Z + 2.9);
        if (!clearOf(hx, sz)) continue;
        for (const o of [-1.2, 1.2]) cy(0.05, 0.05, 2.5, poleM, [hx + o, 1.25, hz], roads, 6);
        bx(2.8, 0.1, 1.3, signCols[0], [hx, 2.55, hz], roads);
        bx(2.4, 1.5, 0.04, glassT, [hx, 1.5, hz + sz * 0.55], roads);
        bx(1.7, 0.08, 0.4, woodM, [hx, 0.5, hz + sz * 0.3], roads);
        cy(0.03, 0.03, 2.6, poleM, [hx + sx * 1.75, 1.3, hz - sz * 0.3], roads, 6); bx(0.5, 0.5, 0.04, signCols[0], [hx + sx * 1.75, 2.5, hz - sz * 0.3], roads);
      }
    }
    Perf.bake(T, roads, { deep: true });

    LM.forEach((b) => {
      const g = new T.Group(); g.position.set(b.x, 0, b.z); g.rotation.y = b.face < 0 ? Math.PI : 0; lmG.add(g); // +z lokal = sisi depan
      const { W, D, H } = b, fz = D / 2, accent = mat(b.color, { roughness: 0.6 }), wallM = mat(b.wall, { roughness: 0.9 });
      const lot = Math.abs(b.z + b.face * fz) - (RING_Z + 0.5); // panjang halaman depan sampai tepi jalan
      const solidAt = (lx, lz, hw, hd) => { const wx = b.x + b.face * lx, wz = b.z + b.face * lz; solids.push([wx - hw, wx + hw, wz - hd, wz + hd]); };
      const tree = (x, z, s) => { cy(0.12 * s, 0.18 * s, 1.6 * s, trunkM, [x, 0.8 * s, z], g, 6); mesh(new T.ConeGeometry(1.1 * s, 2.6 * s, 8), leafM, [x, 2.4 * s, z], g); solidAt(x, z, 0.3, 0.3); };
      // etalase: kaca di depan, latar terang di dinding; isi ruangannya (fill) mengisi kedalaman 1 m
      const showcase = (x, y, w, h, back, fill) => {
        const dp = 1;
        bx(w + 0.3, 0.15, dp + 0.1, trimM, [x, y - h / 2 - 0.07, fz + dp / 2], g); bx(w + 0.3, 0.15, dp + 0.1, trimM, [x, y + h / 2 + 0.07, fz + dp / 2], g);
        [-1, 1].forEach((s) => bx(0.15, h + 0.3, dp + 0.1, trimM, [x + s * (w / 2 + 0.07), y, fz + dp / 2], g));
        bx(w, h, 0.03, back, [x, y, fz + 0.02], g); bx(w, 0.04, dp, woodM, [x, y - h / 2 + 0.02, fz + dp / 2], g);
        bx(w, h, 0.04, glassT, [x, y, fz + dp], g);
        fill(x, y - h / 2 + 0.04);
      };
      // badan, atap datar (kecuali atap pelana), pintu, tangga, papan nama
      bx(W, H, D, wallM, [0, H / 2, 0], g);
      if (!b.gable) bx(W + 0.4, 0.3, D + 0.4, accent, [0, H + 0.15, 0], g);
      const dw = b.tab === 'arena' ? 4.2 : 2.4, dh = b.tab === 'arena' ? 3.4 : 2.7;
      bx(dw, dh, 0.14, darkM, [0, dh / 2, fz + 0.04], g); bx(dw - 0.4, dh - 0.2, 0.08, glassM, [0, dh / 2 - 0.05, fz + 0.1], g); bx(0.06, dh - 0.2, 0.1, darkM, [0, dh / 2 - 0.05, fz + 0.12], g);
      bx(dw + 1.2, 0.3, 1.0, stepM, [0, 0.15, fz + 0.5], g);
      bx(W + 3, 0.03, lot, padM, [0, 0.005, fz + lot / 2], g);
      [-1, 1].forEach((s) => { const lx = s * (W / 2 + 1.4), lz = fz + Math.min(2.2, lot - 0.6); cy(0.05, 0.07, 3.4, darkM, [lx, 1.7, lz], g, 6); mesh(new T.SphereGeometry(0.16, 8, 6), bulbM, [lx, 3.5, lz], g); });
      const tex = canvasTex(512, 160, (c) => {
        c.fillStyle = '#' + b.color.toString(16).padStart(6, '0'); c.fillRect(0, 0, 512, 160);
        c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(0, 118, 512, 42);
        c.fillStyle = '#fff'; c.font = '700 52px Segoe UI, sans-serif'; c.textAlign = 'center'; c.fillText(b.name, 288, 76);
        c.font = '500 26px Segoe UI, sans-serif'; c.fillText(b.sub, 256, 148);
        DDIcon.draw(c, b.icon, 62, 56, 64, '#ffffff');
      });
      const sign = new T.Mesh(new T.PlaneGeometry(5.6, 1.75), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
      sign.position.set(0, b.sy, fz + 0.16); g.add(sign);
      const hit = new T.Mesh(new T.BoxGeometry(dw + 1.2, 2.8, 1.8), new T.MeshBasicMaterial({ visible: false }));
      hit.position.set(0, 1.4, fz + 0.9); g.add(hit);
      hit.userData.ent = { name: b.name, gate: true, tab: b.tab, plaza: true }; plazaHits.push(hit);
      solidAt(0, 0, W / 2, D / 2);

      if (b.tab === 'meet') {
        // kantor kaca dua lantai: ruang rapat bundar terlihat dari etalase, layar presentasi, parabola di atap
        const roomFill = (x, y0) => {
          bx(1.7, 0.05, 0.62, woodM, [x, y0 + 0.78, fz + 0.5], g); [-0.7, 0.7].forEach((s) => bx(0.06, 0.74, 0.06, darkM, [x + s, y0 + 0.4, fz + 0.5], g));
          [-0.6, 0, 0.6].forEach((s) => [0.14, 0.88].forEach((cz) => { bx(0.28, 0.08, 0.26, accent, [x + s, y0 + 0.48, fz + cz], g); bx(0.28, 0.32, 0.05, accent, [x + s, y0 + 0.68, fz + (cz < 0.5 ? cz - 0.11 : cz + 0.11)], g); }));
          bx(1.7, 0.85, 0.04, darkM, [x, y0 + 1.45, fz + 0.06], g); bx(1.55, 0.7, 0.02, mat(0x4f8df5, { emissive: 0x2f6fe0, emissiveIntensity: 0.7 }), [x, y0 + 1.45, fz + 0.09], g);
        };
        const lit = mat(0xdde8f6, { roughness: 1, emissive: 0xbfd4f2, emissiveIntensity: 0.3 });
        [-1, 1].forEach((s) => showcase(s * 3.9, 1.9, 3.4, 1.9, lit, (x, y0) => roomFill(x, y0)));
        bx(6.2, 0.2, 1.7, accent, [0, 3.25, fz + 0.85], g);
        bx(W - 1.2, 1.8, 0.08, glassM, [0, 6.05, fz + 0.05], g);
        for (let i = -3; i <= 3; i++) bx(0.08, 1.8, 0.1, darkM, [i * ((W - 1.2) / 6), 6.05, fz + 0.1], g);
        bx(W, 0.25, 0.3, trimM, [0, 5.05, fz + 0.1], g);
        cy(0.04, 0.06, 2.8, darkM, [-W / 2 + 1.3, H + 1.5, 0], g, 6);
        const dish = mesh(new T.SphereGeometry(0.75, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xeeeeee, { roughness: 0.4, side: T.DoubleSide }), [W / 2 - 1.8, H + 1.0, 0], g); dish.rotation.x = 1.1;
        cy(0.05, 0.05, 1.0, darkM, [W / 2 - 1.8, H + 0.5, 0], g, 6);
        [-1, 1].forEach((s) => { const lx = s * (W / 2 - 0.3), lz = fz + 1.2; cy(0.04, 0.05, 4.2, darkM, [lx, 2.1, lz], g, 6); bx(0.9, 0.55, 0.02, s < 0 ? accent : whiteM, [lx + s * -0.47, 3.85, lz], g); solidAt(lx, lz, 0.12, 0.12); });
        [-1, 1].forEach((s) => { bx(0.9, 0.5, 0.9, stepM, [s * 2.2, 0.25, fz + 1.5], g); mesh(new T.SphereGeometry(0.55, 8, 6), leafM, [s * 2.2, 0.9, fz + 1.5], g); solidAt(s * 2.2, fz + 1.5, 0.5, 0.5); });
      } else if (b.tab === 'arena') {
        // gudang olahraga: rusuk bergelombang, pin bowling raksasa di atap, bola raksasa, bunker & jaring paintball di halaman
        const ribM = mat(0x9aa1ad, { roughness: 0.6, metalness: 0.4 });
        for (let x = -W / 2 + 0.3; x < W / 2; x += 0.7) { bx(0.08, H - 0.2, 0.06, ribM, [x, H / 2, -fz - 0.02], g); if (Math.abs(x) > 3.3 && Math.abs(x) < 7.2) bx(0.08, H - 0.2, 0.05, ribM, [x, H / 2, fz + 0.03], g); }
        for (let z = -fz + 0.4; z < fz; z += 0.7) [-1, 1].forEach((s) => bx(0.06, H - 0.2, 0.08, ribM, [s * (W / 2 + 0.02), H / 2, z], g));
        // jalur bowling di etalase kiri, sasaran paintball di etalase kanan
        showcase(-5.2, 2.0, 3.4, 2.0, mat(0x2a2f44, { roughness: 1, emissive: 0x3a4570, emissiveIntensity: 0.4 }), (x, y0) => {
          bx(1.5, 0.05, 0.9, mat(0xd9b27c, { roughness: 0.4 }), [x, y0 + 0.2, fz + 0.5], g); [-1, 1].forEach((s) => bx(0.1, 0.09, 0.9, darkM, [x + s * 0.8, y0 + 0.22, fz + 0.5], g));
          [[0, 0.12], [-0.1, 0.22], [0.1, 0.22], [-0.2, 0.32], [0, 0.32], [0.2, 0.32]].forEach(([px, pz]) => cy(0.04, 0.05, 0.22, whiteM, [x + px, y0 + 0.34, fz + pz], g, 6));
          mesh(new T.SphereGeometry(0.1, 8, 6), accent, [x + 0.15, y0 + 0.33, fz + 0.85], g);
        });
        const splat = colorTex((c, w, h) => { c.fillStyle = '#20232e'; c.fillRect(0, 0, w, h); ['#ff5a3c', '#3ca0ff', '#ffd23c', '#5cff8a'].forEach((col, i) => { c.fillStyle = col; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc((i * 31 + k * 27) % w, (k * 19 + i * 13) % h, 3 + ((i + k) % 4) * 2, 0, 7); c.fill(); } }); });
        showcase(5.2, 2.0, 3.4, 2.0, new T.MeshBasicMaterial({ map: splat, toneMapped: false }), (x, y0) => {
          [[0.42, accent], [0.3, whiteM], [0.18, accent]].forEach(([r, m], i) => { const o = cy(r, r, 0.04, m, [x, y0 + 1.0, fz + 0.3 + i * 0.03], g, 18); o.rotation.x = Math.PI / 2; });
          cy(0.03, 0.03, 0.8, darkM, [x, y0 + 0.4, fz + 0.28], g, 6);
        });
        [-1, 1].forEach((s) => {
          const pin = mesh(pinGeo, whiteM, [s * (W / 2 - 1.6), H + 0.3, fz - 1.2], g); pin.scale.setScalar(1.7);
          const band = cy(0.42, 0.42, 0.12, accent, [s * (W / 2 - 1.6), H + 0.3 + 1.2 * 1.7, fz - 1.2], g, 14); band.scale.set(1, 1, 1);
        });
        mesh(new T.SphereGeometry(0.95, 16, 12), mat(0x1b2a6b, { roughness: 0.25, metalness: 0.3 }), [-(W / 2 + 1.9), 0.95, fz + 1.5], g); discs.push([b.x + b.face * -(W / 2 + 1.9), b.z + b.face * (fz + 1.5), 1]);
        [[-4.6, 3.6, 0xd4553b], [4.8, 5.4, 0xe8c030], [-5.2, 7.4, 0x3b8fd4], [2.7, 8.6, 0x3bd47a]].forEach(([x, z, c]) => { const m = mat(c, { roughness: 0.7 }); cy(0.6, 0.6, 1.2, m, [x, 0.6 + 0.02, fz + z], g, 12); mesh(new T.SphereGeometry(0.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), m, [x, 1.22, fz + z], g); solidAt(x, fz + z, 0.6, 0.6); });
        const netM = mat(0x88ffb0, { transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide });
        [-1, 1].forEach((s) => {
          const nx = s * (W / 2 + 3.2); for (let z = fz; z <= fz + lot - 0.3; z += 2.4) cy(0.05, 0.05, 2.6, darkM, [nx, 1.3, z], g, 6);
          bx(0.03, 2.2, lot - 0.4, netM, [nx, 1.5, fz + (lot - 0.4) / 2], g); solidAt(nx, fz + lot / 2, 0.15, lot / 2);
        });
      } else if (b.tab === 'kelas') {
        // studio kreatif: atap gergaji (cahaya utara), kubah teropong, globe raksasa, etalase kanvas & papan tulis
        [0, 1, 2].forEach((i) => {
          const x0 = -W / 2 + i * (W / 3), w = W / 3, sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 1.5); sh.lineTo(w, 0); sh.closePath();
          const geo = new T.ExtrudeGeometry(sh, { depth: D + 0.2, bevelEnabled: false }); geo.translate(x0, 0, -(D + 0.2) / 2);
          mesh(geo, accent, [0, H, 0], g); bx(0.06, 1.5, D + 0.2, glassM, [x0 + 0.03, H + 0.75, 0], g);
        });
        bx(W + 0.4, 0.25, D + 0.4, trimM, [0, H + 0.12, 0], g);
        mesh(new T.SphereGeometry(1.0, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), whiteM, [W / 2 - 1.5, H + 1.6, -D / 2 + 1.4], g);
        bx(0.25, 1.0, 0.1, darkM, [W / 2 - 1.5, H + 2.0, -D / 2 + 2.3], g);
        showcase(-3.3, 1.9, 3.0, 1.9, litM, (x, y0) => {
          [-0.35, 0.35].forEach((s) => bx(0.05, 1.2, 0.05, woodM, [x + s, y0 + 0.6, fz + 0.5], g)); bx(0.05, 1.0, 0.05, woodM, [x, y0 + 0.5, fz + 0.75], g);
          const art = colorTex((c, w, h) => { c.fillStyle = '#f7f1e6'; c.fillRect(0, 0, w, h); c.fillStyle = '#3b6fd4'; c.fillRect(8, 30, 60, 26); c.fillStyle = '#e8c030'; c.beginPath(); c.arc(92, 22, 14, 0, 7); c.fill(); c.fillStyle = '#d4553b'; c.fillRect(70, 40, 40, 16); });
          bx(0.9, 0.7, 0.04, new T.MeshBasicMaterial({ map: art, toneMapped: false }), [x, y0 + 1.15, fz + 0.45], g);
          bx(0.3, 0.04, 0.22, woodM, [x + 0.95, y0 + 0.85, fz + 0.5], g);
        });
        const board = colorTex((c, w, h) => { c.fillStyle = '#f4f6f8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3b6fd4'; c.lineWidth = 2; c.beginPath(); c.moveTo(8, 50); c.quadraticCurveTo(40, 0, 70, 40); c.lineTo(120, 12); c.stroke(); c.strokeStyle = '#d4553b'; c.strokeRect(14, 14, 30, 20); });
        showcase(3.3, 1.9, 3.0, 1.9, litM, (x, y0) => {
          bx(1.7, 0.95, 0.04, new T.MeshBasicMaterial({ map: board, toneMapped: false }), [x, y0 + 1.2, fz + 0.06], g);
          [-0.6, 0.6].forEach((s) => { bx(0.5, 0.05, 0.4, woodM, [x + s, y0 + 0.55, fz + 0.62], g); bx(0.05, 0.5, 0.05, darkM, [x + s, y0 + 0.28, fz + 0.62], g); });
          bx(0.22, 0.22, 0.22, accent, [x - 0.6, y0 + 0.69, fz + 0.62], g);
        });
        const earth = colorTex((c, w, h) => { c.fillStyle = '#2f6fd4'; c.fillRect(0, 0, w, h); c.fillStyle = '#3f9a4a'; [[20, 20, 14], [60, 36, 18], [100, 18, 12]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }); });
        const gx = -(W / 2 + 2), gz = fz + 2.4;
        cy(0.55, 0.7, 0.8, stepM, [gx, 0.4, gz], g, 12);
        mesh(new T.SphereGeometry(1, 20, 14), new T.MeshStandardMaterial({ map: earth, roughness: 0.7 }), [gx, 1.9, gz], g);
        const orbit = mesh(new T.TorusGeometry(1.55, 0.03, 6, 32), accent, [gx, 1.9, gz], g); orbit.rotation.x = Math.PI / 2.4;
        mesh(new T.SphereGeometry(0.2, 10, 8), mat(0xe8c030), [gx + 1.5, 2.3, gz], g);
        solidAt(gx, gz, 0.7, 0.7); discs.push([b.x + b.face * gx, b.z + b.face * gz, 0.8]);
        bx(1.5, 0.12, 0.5, woodM, [W / 2 + 2, 0.45, fz + 2.6], g); [-0.6, 0.6].forEach((s) => bx(0.08, 0.4, 0.4, darkM, [W / 2 + 2 + s, 0.2, fz + 2.6], g));
      } else {
        // balai hangat: atap pelana, teras + lampu hias, sofa di etalase, kebun bunga, pagar kayu
        const rs = new T.Shape(); rs.moveTo(-W / 2 - 0.5, 0); rs.lineTo(W / 2 + 0.5, 0); rs.lineTo(0, 2.3); rs.closePath();
        const rg = new T.ExtrudeGeometry(rs, { depth: D + 0.2, bevelEnabled: false }); rg.translate(0, 0, -(D + 0.2) / 2);
        mesh(rg, mat(0xa8482f, { roughness: 0.85 }), [0, H, 0], g);
        bx(0.7, 1.6, 0.7, mat(0x8a5a40, { roughness: 1 }), [W / 2 - 1.4, H + 1.6, -0.6], g);
        showcase(-3.1, 1.75, 2.6, 1.7, litM, (x, y0) => {
          bx(1.3, 0.3, 0.5, accent, [x, y0 + 0.25, fz + 0.55], g); bx(1.3, 0.4, 0.12, accent, [x, y0 + 0.55, fz + 0.3], g); [-1, 1].forEach((s) => bx(0.14, 0.38, 0.5, accent, [x + s * 0.68, y0 + 0.3, fz + 0.55], g));
          cy(0.02, 0.02, 0.9, darkM, [x + 1.0, y0 + 0.45, fz + 0.3], g, 6); cy(0.15, 0.08, 0.2, mat(0xffe9b0, { emissive: 0xffd080, emissiveIntensity: 0.8 }), [x + 1.0, y0 + 1.0, fz + 0.3], g, 8);
        });
        showcase(3.1, 1.75, 2.6, 1.7, litM, (x, y0) => {
          bx(0.9, 0.05, 0.5, woodM, [x, y0 + 0.5, fz + 0.5], g); [-0.4, 0.4].forEach((s) => bx(0.05, 0.5, 0.05, woodM, [x + s, y0 + 0.25, fz + 0.5], g));
          [-0.25, 0.25].forEach((s) => cy(0.06, 0.05, 0.1, whiteM, [x + s, y0 + 0.58, fz + 0.5], g, 8));
          [-0.9, 0.9].forEach((s) => bx(0.5, 1.3, 0.2, woodM, [x + s, y0 + 0.65, fz + 0.15], g));
        });
        [-1, 1].forEach((s) => { cy(0.07, 0.07, 2.9, woodM, [s * 2.3, 1.45, fz + 1.3], g, 6); solidAt(s * 2.3, fz + 1.3, 0.1, 0.1); });
        bx(5.2, 0.16, 1.7, accent, [0, 2.95, fz + 0.85], g);
        for (let i = 0; i <= 8; i++) mesh(new T.SphereGeometry(0.07, 6, 5), bulbM, [-2.3 + i * 0.575, 2.78 - Math.sin((i / 8) * Math.PI) * -0.0 - 0.1 * Math.sin((i / 8) * Math.PI), fz + 1.65], g);
        bx(1.3, 0.08, 0.4, woodM, [-1.9, 0.5, fz + 0.9], g); bx(1.3, 0.35, 0.05, woodM, [-1.9, 0.75, fz + 0.72], g);
        [-1, 1].forEach((s) => {
          const bedX = s * (W / 2 + 0.3);
          bx(1.8, 0.25, 0.7, soilM, [bedX, 0.12, fz + 1.6], g);
          [0xff6b8a, 0xffd23c, 0xffffff, 0xc77dff, 0xff6b8a].forEach((c, i) => mesh(new T.SphereGeometry(0.12, 6, 5), mat(c), [bedX - 0.7 + i * 0.35, 0.36, fz + 1.6 + (i % 2) * 0.1], g));
          for (let z = 0.4; z < D / 2 + 1.4 + lot - 1; z += 0.45) bx(0.08, 0.7, 0.06, woodM, [s * (W / 2 + 1.3), 0.35, z - D / 2 + fz - 0.4], g);
          bx(0.05, 0.1, lot + 0.2, woodM, [s * (W / 2 + 1.3), 0.5, fz + lot / 2 - 0.1], g); solidAt(s * (W / 2 + 1.3), fz + lot / 2, 0.1, lot / 2);
          tree(s * (W / 2 + 2.8), -1, 1.1);
        });
        cy(0.04, 0.04, 1.0, woodM, [W / 2 + 0.9, 0.5, fz + lot - 0.8], g, 6); bx(0.3, 0.3, 0.45, accent, [W / 2 + 0.9, 1.1, fz + lot - 0.8], g);
      }
      Perf.bake(T, g, { deep: true });
    });
  }

  /* ---------- sepeda: dinaikkan dengan E, melaju 2x lebih cepat di luar rumah; turun dengan E ---------- */
  const bikeFrame = mat(0xd4ab2a, { roughness: 0.5, metalness: 0.4 }), bikeDark = mat(0x22252e, { roughness: 0.7 }), bikeChrome = mat(0xd5dae2, { roughness: 0.25, metalness: 0.85 });
  const bikeHd = HDM ? HDM.yard.bike(T) : null;
  const bikes = [];
  let riding = null;
  function makeBike(x, z, yaw) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
    let wheels;
    if (bikeHd) {
      for (const [geo, m] of [[bikeHd.frame, bikeFrame], [bikeHd.dark, bikeDark], [bikeHd.chrome, bikeChrome]]) { const o = new T.Mesh(geo, m); o.castShadow = true; g.add(o); }
      wheels = [-0.55, 0.55].map((wz) => {
        const w = new T.Group(); w.position.set(0, 0.35, wz); g.add(w);
        for (const [geo, m] of [[bikeHd.tire, bikeDark], [bikeHd.rim, bikeChrome]]) { const o = new T.Mesh(geo, m); o.castShadow = true; w.add(o); }
        return w;
      });
    } else {
      wheels = [-0.55, 0.55].map((wz) => { const w = new T.Mesh(new T.TorusGeometry(0.32, 0.035, 6, 18), bikeDark); w.rotation.y = Math.PI / 2; w.position.set(0, 0.35, wz); g.add(w); return w; });
      [[0.05, 0.05, 1.05, [0, 0.62, 0]], [0.04, 0.55, 0.04, [0, 0.62, -0.53]], [0.04, 0.5, 0.04, [0, 0.5, 0.3]], [0.04, 0.3, 0.04, [0, 0.8, 0.28]]].forEach(([w, h, d, p]) => bx(w, h, d, bikeFrame, p, g));
      bx(0.13, 0.05, 0.26, bikeDark, [0, 0.96, 0.32], g); bx(0.56, 0.04, 0.04, bikeDark, [0, 1.02, -0.56], g);
    }
    const hit = new T.Mesh(new T.BoxGeometry(0.7, 1.1, 1.5), new T.MeshBasicMaterial({ visible: false })); hit.position.set(0, 0.55, 0); g.add(hit);
    const b = { g, wheels, hit, spin: !!bikeHd, last: null, home: { x, z, yaw }, ent: { name: 'Sepeda', bike: null } };
    b.ent.bike = b; hit.userData.bike = b; bikes.push(b); return b;
  }
  makeBike(-1.5, 24.5, 0.4); makeBike(-12, 83, 1.2);
  function mountBike(b) {
    if (riding || p.sit || p.up || p.x > 100 || (inRoom(p.x, p.z) && !roomAt(p.x, p.z).open)) return;
    riding = b; keys.clear(); p.vx = p.vz = 0; SFX.click(); bowlHover = null; idleDrawn = false; note('Naik sepeda: E untuk turun');
  }
  function dismountBike(forced) {
    const b = riding; if (!b) return;
    riding = null; b.last = null;
    const x = p.x - Math.sin(p.yaw) * 0.9, z = p.z - Math.cos(p.yaw) * 0.9, at = forced || blocked(x, z) ? b.home : { x, z };
    b.g.position.set(at.x, 0, at.z); b.g.rotation.y = forced ? b.home.yaw : p.yaw + Math.PI / 2;
    SFX.click(); idleDrawn = false;
  }
  // sepeda mengikuti pemain (tampak saat menunduk / di cermin); otomatis turun bila masuk rumah atau duduk
  function bikeTick() {
    if (!riding) return;
    if (p.sit || p.up || p.x > 100 || (inRoom(p.x, p.z) && !roomAt(p.x, p.z).open)) { dismountBike(true); return; }
    const g = riding.g, nx = p.x - Math.sin(p.yaw) * 0.2, nz = p.z - Math.cos(p.yaw) * 0.2;
    if (riding.spin && riding.last) { const a = Math.hypot(nx - riding.last[0], nz - riding.last[1]) / 0.35; for (const w of riding.wheels) w.rotation.x -= a; }
    riding.last = [nx, nz];
    g.position.set(nx, p.fy, nz); g.rotation.y = p.yaw;
  }
  // rumput/batu tidak boleh muncul di dalam ruangan atau menembus perabot
  const roofed = (x, z) => rooms.some((r) => inR(r, x, z, 0.6));
  const yardFree = (x, z) => !roofed(x, z) && !ents.some((e) => {
    const m = e.ext ? Math.max(e.ext.hx, e.ext.hz) + 0.3 : 0.6;
    return Math.abs(x - e.g.position.x) < m && Math.abs(z - e.g.position.z) < m;
  });
  const yardFrom = { solids: solids.length, discs: discs.length }; // tumbukan milik halaman, untuk mode bangun
  const terrain = window.DDGround && window.DDGround.create(T, { scene }); // petak tanah, genangan, jejak kaki
  if (window.DDOutdoor) yard = window.DDOutdoor.create(T, { scene, sky: skyDome, mat, canvasTex, bake: Perf.bake, solids, free: yardFree, clear: [[-10, 2, 34, 80], [-10, -2, -80, -44], [-42, -14, 80, 105], [14, 42, 80, 105], [-36, -12, -105, -80], [21, 44, -105, -80]], bare: terrain && terrain.isDirt, roofed, extra: [ground, pathM, fenceG, gateG, treesG, roofMat, extMat, ...(terrain ? [terrain.group] : [])], FX, FZ, GX });
  if (window.DDHd) {
    hd = window.DDHd.create(T, { renderer, scene, camera, sun, skyDome });
    hd.floor(floor); hd.reflectWhen(() => indoors());
    rooms.forEach((r) => { if (r.fl) hd.floor(r.fl); });
  }
  const sky = yard && { presets: yard.presets, get: () => yard.sky(), set: (patch) => { yard.setSky(patch); idleDrawn = false; } };
  const weather = window.DDWeather.create({
    store, wall, http: (url) => fetch(url), changed: (w) => { if (yard) yard.setWeather(w); idleDrawn = false; if (s3d.isOpen) s3d.redraw(); }, sky,
  });

  /* ---------- pembuatan, penyimpanan, dan pemuatan ruangan ---------- */
  function mkRoom(o) {
    const r = Object.assign({ name: 'Ruangan', h: 4, wc: 0x3a4466, fc: 0x4a5272 }, o); r.wm = mat(r.wc, { roughness: 0.95 }); r.wm.userData.hdBump = 'plaster';
    rooms.push(r); return r;
  }
  // ruang utama = ruang tamu; ruang kerja di selatan; teras terbuka di depan pintu depan
  const NEW_ROOMS = [
    { id: 'r4', name: 'Ruang kerja', x0: 0, x1: 8, z0: 6, z1: 12, h: 4, link: { a: 'r0', side: 's', c: 4.6 }, wc: 0x3b4560, fc: 0x7a6a58 },
    { id: 'r5', name: 'Teras', x0: -8, x1: 0, z0: 6, z1: 9.5, h: 3, open: true, wc: 0x6a6a6a, fc: 0x8d8a84 },
  ];
  // isi rumah bawaan: dapur, kamar tidur, WC di sisi kiri ruang kerja
  const DEF_ROOMS = [
    { id: 'r1', name: 'Dapur', x0: -14, x1: -8, z0: -6, z1: 0, h: 4, link: { a: 'r0', side: 'w', c: -3.3 }, wc: 0x5b6b73, fc: 0xb9b3a4 },
    { id: 'r2', name: 'Kamar tidur', x0: -14, x1: -8, z0: 0, z1: 6, h: 4, link: { a: 'r0', side: 'w', c: 3.3 }, wc: 0x5a4a6e, fc: 0x8a6a4a },
    { id: 'r3', name: 'WC', x0: -17, x1: -14, z0: 1.5, z1: 4.5, h: 4, link: { a: 'r2', side: 'w', c: 3 }, wc: 0x4d6f7d, fc: 0xa9c4cf },
    ...NEW_ROOMS,
  ];
  // perabot ruang tamu (ruang utama), pelengkap ruang kerja, dan teras
  const NEW_FURN = [['karpet', 0, -2.6, 0, 0x1c2850], ['sofa', 0, -1.8, Math.PI, 0x7a4a5a], ['kopi', 0, -3.2, 0], ['tvbesar', 0, -5.7, 0], ['rak', -2.7, -5.75, 0],
    ['karpet', 3.0, 9.6, 0, 0x4a2a18], ['karpet', -11.6, 3.4, 0, 0x2c2050],
    ['tanaman', 0.7, 11.3, 0],
    ['kopi', -2.8, 8.0, 0], ['kursisantai', -4.0, 8.0, Math.PI / 2], ['kursisantai', -1.6, 8.0, -Math.PI / 2], ['tanaman', -7.2, 8.9, 0],
    // jendela di dinding luar tiap ruangan: [jenis, x, z, rotasi] (n: z0+0.03, s: z1-0.03, w: x0+0.03, e: x1-0.03)
    ['jendela_k', 6.9, -5.97, 0], ['jendela_k', 7.97, -4.8, -Math.PI / 2], ['jendela_k', 7.97, 4.6, -Math.PI / 2],
    ['jendela_l', 3.0, 11.97, Math.PI], ['jendela_k', 6.6, 11.97, Math.PI], ['jendela_k', 7.97, 8.9, -Math.PI / 2],
    ['jendela_k', -10.9, -5.97, 0], ['jendela_k', -13.97, -3.0, Math.PI / 2],
    ['jendela_k', -9.4, 5.97, Math.PI],
    ['jendela_k', -15.5, 1.53, 0],
    ['makan', -5.6, -5.3, 0], ['minum', -4.9, -5.3, 0],
    ['beanbag', 2.2, -2.2, Math.PI + 0.4, 0xe11d48], ['beanbag', -2.2, -2.2, Math.PI - 0.4, 0x2563eb], ['bangku', -11.6, 4.6, 0, 0xf59e0b]];
  // benda kerja dipindah ke ruang kerja: meja beserta isinya digeser bersama, sisanya ke titik tetap
  const WORK_DESK = ['meja-utama', 'kursi', 'watcher', 'perf', 'observatory', 'replay', 'pc1'];
  const WORK_ABS = { explorer: [1.2, 6.5, 0], security: [7.2, 6.5, 0] };
  const BACK_HOME = ['stack'];
  const DEF_FURN = [['kulkas', -13.4, -5.62, 0], ['kompor', -12.2, -5.65, 0], ['bakcuci', -10.9, -5.65, 0], ['mejamakan', -11.5, -2.5, 0], ['kursimakan', -11.5, -1.4, 0], ['kursimakan', -11.5, -3.6, Math.PI],
    ['kasur', -11.6, 1.1, 0, 0x4b5f8a], ['nakas', -13.3, 0.3, 0], ['lemari', -13.72, 5.0, Math.PI / 2],
    ['toilet', -16.2, 1.9, 0], ['cuci', -16.77, 3.0, Math.PI / 2], ['shower', -16.4, 3.9, Math.PI]];
  function houseData() {
    const extra = rooms.filter((r) => !r.main).map((r) => ({ id: r.id, name: r.name, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, h: r.h, link: r.link, open: r.open, wc: r.wc, fc: r.fc, door: r.door, noDoor: r.noDoor, roof: r.roof, floor: r.floor, stairs: r.stairs, istairs: r.istairs, ind: r.ind, on: r.on, ws: r.ws }));
    return { v: 4, hs: { ...hs }, rooms: extra, main: { roof: rooms[0].roof, stairs: rooms[0].stairs, istairs: rooms[0].istairs } };
  }
  // wallpaper dari rumah teman: hanya warna, preset dikenal, atau gambar data URL
  function cleanWs(ws) {
    if (!ws || typeof ws !== 'object') return null;
    const out = {}, hexOk = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
    window.DDBuild.SIDES.forEach((s) => {
      const c = ws[s]; if (!c || typeof c !== 'object') return;
      if (c.type === 'color' && hexOk(c.color)) out[s] = { type: 'color', color: c.color };
      else if (c.type === 'preset' && typeof c.preset === 'string' && c.preset.length < 24) out[s] = { type: 'preset', preset: c.preset };
      else if (c.type === 'image' && typeof c.image === 'string' && c.image.startsWith('data:image/') && c.image.length < 1500000) out[s] = { type: 'image', image: c.image, mode: c.mode === 'tile' ? 'tile' : 'cover', repeat: clamp(Math.round(+c.repeat) || 4, 1, 10) };
    });
    return Object.keys(out).length ? out : null;
  }
  // data atap/lantai/tangga bisa berasal dari rumah teman: buang nilai yang tidak dikenal
  function cleanExtras(r) {
    const B = window.DDBuild;
    if (r.roof) r.roof = B.normRoof(r.roof); else delete r.roof;
    if (!B.SIDES.includes(r.stairs)) delete r.stairs;
    if (typeof r.on !== 'string') delete r.on;
    if (!r.on) delete r.ind; else r.ind = !!r.ind;
    const ist = window.DDStairs.cleanList(r.istairs, r); if (ist.length) r.istairs = ist; else delete r.istairs;
    if (r.ws) { r.ws = cleanWs(r.ws); if (!r.ws) delete r.ws; }
    if (r.floor && !B.FLOORS.includes(r.floor)) delete r.floor;
    if (r.door && !(B.SIDES.includes(r.door.side) && Number.isFinite(r.door.c))) delete r.door;
  }
  function saveHouse() {
    if (visiting) return;
    if (store) Promise.resolve(store.set({ [HKEY]: houseData() })).catch(() => {});
    dispatchEvent(new CustomEvent('dd:house-changed'));
  }
  function loadHouse(d) {
    if (!d || (d.v !== 2 && d.v !== 3 && d.v !== 4)) return;
    if (d.hs) ['roof', 'wall'].forEach((k) => { if (typeof d.hs[k] === 'string') hs[k] = d.hs[k]; }), ['roofC', 'wallC', 'frame'].forEach((k) => { if (typeof d.hs[k] === 'number') hs[k] = d.hs[k]; });
    hs.noFront = !!(d.hs && d.hs.noFront);
    // simpanan lama (tanpa dv) mencatat 'kayu' sebagai bawaan, bukan pilihan pengguna
    hs.door = window.DDDoors.choice(d.hs && (d.hs.dv || d.hs.door !== 'kayu') ? d.hs.door : null);
    rooms.filter((r) => !r.main).forEach(dropRoomObjs); rooms.length = 1;
    (d.rooms || []).slice(0, MAXROOM).forEach((o) => { if ([o.x0, o.x1, o.z0, o.z1, o.h].every(Number.isFinite) && o.x1 > o.x0 && o.z1 > o.z0) cleanExtras(mkRoom({ ...o })); });
    delete rooms[0].roof; delete rooms[0].stairs; delete rooms[0].istairs;
    if (d.main) { Object.assign(rooms[0], { roof: d.main.roof, stairs: d.main.stairs, istairs: d.main.istairs }); cleanExtras(rooms[0]); }
    // WC bawaan lama (5 x 6 m) dikecilkan, kecuali ada ruangan lain yang menempel padanya
    const wc = rooms.find((r) => r.id === 'r3' && r.x0 === -19 && r.x1 === -14 && r.z0 === 0 && r.z1 === 6);
    if (wc && !rooms.some((r) => r.link && r.link.a === 'r3')) Object.assign(wc, { x0: -17, z0: 1.5, z1: 4.5 });
    if (d.v < 4) {
      const wk = rooms.find((r) => r.id === 'r4' && r.name === 'Ruang tamu');
      if (wk) { wk.name = 'Ruang kerja'; wk.wc = NEW_ROOMS[0].wc; wk.fc = NEW_ROOMS[0].fc; wk.wm.color.setHex(wk.wc); }
    }
    // rumah versi lama: tambahkan ruang kerja & teras bila tempatnya kosong
    if (d.v === 2) {
      NEW_ROOMS.forEach((o) => {
        if (!rooms.some((q) => q.id === o.id || (o.x0 < q.x1 - 0.01 && o.x1 > q.x0 + 0.01 && o.z0 < q.z1 - 0.01 && o.z1 > q.z0 + 0.01))) mkRoom({ ...o, link: o.link && { ...o.link } });
      });
      saveHouse();
    } else if (d.v < 4) saveHouse();
    applyStyle(); rebuildHouse();
  }
  /* ---------- mode bangun: tarik area → cetak biru → Build (build.js) ---------- */
  function checkRect(rect) {
    const B = window.DDBuild, err = B.check(rect, rooms);
    if (err) return err;
    const hit = (x0, x1, z0, z1) => x1 > rect.x0 && x0 < rect.x1 && z1 > rect.z0 && z0 < rect.z1;
    if (hitsOutdoor(rect) || solids.slice(yardFrom.solids).some((q) => hit(...q)) || discs.slice(yardFrom.discs).some(([x, z, r]) => hit(x - r, x + r, z - r, z + r))) return 'Terhalang benda di halaman';
    if (rooms.some((r) => r.stairs && !B.pickStairs(r, [...rooms, rect], B.SIDES.filter((s) => s !== r.stairs)))) return 'Menabrak tangga rooftop';
    const inner = { x0: rect.x0 + 0.6, x1: rect.x1 - 0.6, z0: rect.z0 + 0.6, z1: rect.z1 - 0.6 };
    if (inR(rect, p.x, p.z, 0.6) && !inR(inner, p.x, p.z)) return 'Mundur dulu, kamu berdiri di garis dinding';
    return '';
  }
  const stairsFor = (r) => window.DDBuild.pickStairs(r, rooms, SIDES.filter((s) => (HOLES[r.id + s] || []).some((h) => h.y0 < 0.1)));
  function buildRoom(rect, d) {
    const B = window.DDBuild;
    if (rooms.length - 1 >= MAXROOM) return { error: 'Maksimal ' + MAXROOM + ' ruangan tambahan' };
    const error = checkRect(rect); if (error) return { error };
    const o = { id: roomId(), name: 'Ruangan ' + rooms.length, x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: rect.z1, h: d.h, wc: d.wc, fc: d.fc, floor: d.floor, roof: B.normRoof(d.roof) };
    const link = B.attach(rect, rooms);
    if (link) o.link = link;
    else { const side = B.doorSide(rect, p.x, p.z), W = B.wallInfo(rect, side); o.door = { side, c: (W.lo + W.hi) / 2 }; }
    if (d.deck) {
      Object.assign(o.roof, { shape: 'datar', glass: false });
      o.stairs = B.pickStairs(o, rooms);
      if (!o.stairs) return { error: 'Tidak ada tempat untuk tangga rooftop di sekeliling area ini' };
    }
    mkRoom(o); rebuildHouse(); saveHouse();
    return { id: o.id };
  }
  function roofHere(roof, deck) {
    if (!p.up && !inRoom(p.x, p.z)) return 'Berdirilah di dalam ruangan yang atapnya mau diganti';
    const r = roomHere(), B = window.DDBuild;
    if (rooms.some((o) => o.on === r.id)) return 'Ruangan ini punya lantai di atasnya, hapus lantai itu dulu';
    if (deck) {
      if (r.open) return 'Teras tidak bisa dijadikan rooftop';
      const side = r.stairs || stairsFor(r);
      if (!side) return 'Tidak ada tempat untuk tangga di sekeliling ruangan ini';
      r.stairs = side; r.roof = B.normRoof({ ...roof, shape: 'datar', glass: false });
    } else { delete r.stairs; r.roof = B.normRoof(roof); }
    rebuildHouse(); saveHouse();
    return '';
  }
  // tinggi diatur per ruangan; mengembalikan pesan bila ditolak
  function setRoomH(r, v) {
    const B = window.DDBuild, h = B.clampH(v, r.main);
    if (h === r.h) return '';
    if (rooms.some((o) => o.on === r.id)) return 'Ruangan ini punya lantai di atasnya, hapus lantai itu dulu';
    if (r.stairs && !B.pickStairs({ ...r, h }, rooms, SIDES.filter((s) => s !== r.stairs))) return 'Tangga rooftop tidak muat dengan tinggi itu';
    if (r.main) {
      window.DDRoom.height(h);
      dispatchEvent(new CustomEvent('dd:room-height')); // panel Dekorasi yang menyimpan tinggi ruang utama
    } else { r.h = h; ents.forEach(clampWall); rebuildHouse(); saveHouse(); }
    saveLayout(); idleDrawn = false;
    return '';
  }
  const roomHere = () => lvRoom() || (p.up && rooms.find((o) => o.id === p.up)) || (inRoom(p.x, p.z) ? roomAt(p.x, p.z) : null);
  // lantai baru di atas ruangan tempat pemain berada (atau dek yang dipijak); rooftop & tangganya dibuat otomatis bila belum ada
  function addFloorHere() {
    const B = window.DDBuild, r = roomHere();
    if (!r) return 'Berdirilah di dalam ruangan atau di rooftop yang mau ditambah lantai';
    if (r.open) return 'Teras tidak bisa ditambah lantai';
    if (rooms.length - 1 >= MAXROOM) return 'Maksimal ' + MAXROOM + ' ruangan tambahan';
    if (r.istairs) {
      if (rooms.some((o) => o.on === r.id)) return 'Sudah ada lantai di atasnya';
      if (B.levelOf(r, rooms) >= B.MAXUP) return 'Maksimal ' + (B.MAXUP + 1) + ' lantai';
      mkRoom({ id: roomId(), name: 'Lantai ' + (B.levelOf(r, rooms) + 2), x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, h: B.FLOOR_H, on: r.id, ind: true, noDoor: true, wc: r.wc, fc: r.fc, floor: 'kayu' });
      rebuildHouse(); saveHouse(); idleDrawn = false; SFX.open();
      return '';
    }
    const before = { stairs: r.stairs, roof: r.roof };
    if (!r.stairs) {
      const side = stairsFor(r); if (!side) return 'Tidak ada tempat untuk tangga di sekeliling ruangan ini';
      r.stairs = side; r.roof = B.normRoof({ ...(r.roof || {}), shape: 'datar', glass: false });
    }
    const f = B.addFloor(r, rooms);
    if (f.err) { r.stairs = before.stairs; r.roof = before.roof; if (!r.stairs) delete r.stairs; if (!r.roof) delete r.roof; return f.err; }
    mkRoom({ id: roomId(), name: 'Lantai ' + (B.levelOf(r, rooms) + 2), ...f.rect, h: f.h, on: r.id, door: f.door, noDoor: true, wc: r.wc, fc: r.fc, floor: 'kayu' });
    rebuildHouse(); saveHouse(); idleDrawn = false; SFX.open();
    return '';
  }
  /* ---------- tangga dalam: dipasang dan digeser seperti furnitur, satu ruangan boleh punya beberapa ---------- */
  const stairRoomAt = (x, z) => { const y0 = curBase(); return rooms.find((o) => sameLv(o.y0, y0) && inR(o, x, z)) || null; };
  function stairPose(g, r, ist) {
    const S = window.DDStairs.spec(r, ist); g.position.set(S.O.x, r.y0 || 0, S.O.z); g.rotation.y = S.phi;
  }
  function dropStairGhost(pl) {
    if (!pl.g) return;
    scene.remove(pl.g); pl.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); pl.g = null;
  }
  // pratinjau mengikuti mouse; klik memasang (langsung, tanpa tukang) dan tangganya terpilih sehingga bisa langsung digeser
  function startStair(v) {
    cancelPlace();
    if (!editing) { SFX.bump(); return; }
    const St = window.DDStairs, pl = { v, rot: St.turn(Math.round(p.yaw / (Math.PI / 2)) * (Math.PI / 2)), g: null, room: null, ist: null, ok: false, x: p.x - Math.sin(p.yaw) * 2.6, z: p.z - Math.cos(p.yaw) * 2.6 };
    place = { stair: pl, down: null }; select(null); hbar.classList.remove('on'); setCat(false);
    canvas.classList.add('hot'); SFX.click(); aimStair(pl.x, pl.z);
  }
  function aimStair(x, z) {
    const St = window.DDStairs, pl = place.stair, r = stairRoomAt(x, z); pl.x = x; pl.z = z;
    if (!r) { if (pl.g) pl.g.visible = false; pl.ok = false; pl.room = null; selEnt = null; selHelper.visible = false; ebSel.textContent = 'Arahkan mouse ke lantai di dalam ruangan'; return false; }
    if (!pl.g || pl.room !== r) { dropStairGhost(pl); pl.g = window.DDBuild.indoorGroup(T, r, { x, z, rot: pl.rot, v: pl.v }); scene.add(pl.g); }
    pl.room = r; pl.ist = St.fit(r, { x, z, rot: pl.rot, v: pl.v }); stairPose(pl.g, r, pl.ist); pl.g.visible = true;
    const msg = window.DDBuild.stairProblem(r, rooms, pl.ist, null); pl.ok = !msg;
    selEnt = { name: 'Tangga', g: pl.g, ghost: true }; selHelper.visible = true; selHelper.material.color.setHex(msg ? 0xef4444 : 0xf472b6);
    ebSel.textContent = msg ? msg : St.VARIANTS[pl.v].name + ': klik untuk memasang · R/Q putar · klik kanan / Esc batal';
    idleDrawn = false; return true;
  }
  function commitStair() {
    const pl = place.stair; if (!pl.ok) { SFX.bump(); return; }
    const r = pl.room, ist = pl.ist; dropStairGhost(pl); place = null; canvas.classList.remove('hot'); select(null);
    (r.istairs = r.istairs || []).push(ist);
    rebuildHouse(); saveHouse();
    const e = stairEnts.find((o) => o.stair.ist === ist); if (e) { select(e); ebSel.textContent = e.name + ' terpasang di ' + r.name + ' · seret untuk menggeser · R/Q putar · Del hapus'; }
    idleDrawn = false; SFX.open();
  }
  // digeser selama diseret: titik tengah mengikuti mouse, tetap di dalam ruangannya dan tidak menabrak tangga lain
  function dragStair(g, cx, cy) {
    const { r, ist } = g.ent.stair, St = window.DDStairs, pt = planePt(cx, cy, g.y); if (!pt) return;
    const want = { x: pt.x + g.ox, z: pt.z + g.oz };
    const cand = [want, { x: want.x, z: ist.z }, { x: ist.x, z: want.z }].map((q) => St.fit(r, { ...ist, ...q })).find((q) => !window.DDBuild.stairProblem(r, rooms, q, ist));
    if (!cand) return;
    ist.x = cand.x; ist.z = cand.z; stairPose(g.ent.g, r, ist); idleDrawn = false;
  }
  function rotStair(e, d) {
    const { r, ist } = e.stair, St = window.DDStairs, cand = St.fit(r, { ...ist, rot: St.turn(ist.rot + d * (Math.PI / 2)) }), msg = window.DDBuild.stairProblem(r, rooms, cand, ist);
    if (msg) { ebSel.textContent = msg; SFX.bump(); return; }
    Object.assign(ist, cand); rebuildHouse(); saveHouse(); SFX.click();
  }
  // tangga terakhir yang dilepas membawa lantai atas yang dibangun bersamanya
  function removeStair(e) {
    const { r, ist } = e.stair, kid = rooms.find((o) => o.on === r.id && o.ind), last = r.istairs.length === 1;
    if (last && kid && !confirm('Ini tangga terakhir di ' + r.name + '. Lantai atasnya ikut dihapus beserta isinya. Lanjut?')) return;
    select(null); r.istairs = r.istairs.filter((o) => o !== ist); if (!r.istairs.length) delete r.istairs;
    if (last && kid) removeRoom(kid.id); else { rebuildHouse(); saveHouse(); }
    idleDrawn = false; SFX.toggle(); ebSel.textContent = 'Tangga dilepas';
  }
  function heightHere(v) {
    const r = roomHere(); if (!r) return 'Berdirilah di dalam ruangan yang tingginya mau diganti';
    return setRoomH(r, v) || 'Tinggi ' + r.name + ': ' + r.h + ' m' + (r.main && v < r.h ? ' (minimal ruang utama)' : '');
  }
  function removeRoom(id) {
    const r = rooms.find((o) => o.id === id); if (!r || r.main) return;
    const gone = new Set([id]); let again = true;
    while (again) { again = false; rooms.forEach((o) => { if (((o.link && gone.has(o.link.a)) || (o.on && gone.has(o.on))) && !gone.has(o.id)) { gone.add(o.id); again = true; } }); }
    const dead = rooms.filter((o) => gone.has(o.id));
    ents.filter((e) => e.added && (e.wall ? dead.includes(probeRoom(e)) : dead.some((o) => sameLv(e.base, o.y0) && inR(o, e.g.position.x, e.g.position.z)))).forEach((e) => { if (selEnt === e) select(null); removeEnt(e); });
    dead.forEach((o) => { dropRoomObjs(o); rooms.splice(rooms.indexOf(o), 1); });
    rebuildHouse(); saveHouse(); saveLayout();
  }

  const PAL = [0x7c3aed, 0x0ea5e9, 0xe11d48, 0x16a34a, 0xf59e0b, 0x64748b];
  const FURN = {
    meja: { name: 'Meja kerja', col: { type: 'r', hw: 1.0, hd: 0.45 }, table: { hw: 1.0, hd: 0.45, h: 1.0 }, floorOnly: true,
      build() {
        const g = new T.Group(); bx(2.0, 0.1, 0.9, wood, [0, 0.95, 0], g);
        [[-0.92, -0.37], [0.92, -0.37], [-0.92, 0.37], [0.92, 0.37]].forEach(([x, z]) => bx(0.08, 0.9, 0.08, legm, [x, 0.45, z], g));
        bx(0.5, 0.32, 0.78, mat(0x2f343f), [0.62, 0.74, 0], g); return g;
      } },
    kopi: { name: 'Meja kopi', col: { type: 'r', hw: 0.6, hd: 0.35 }, table: { hw: 0.6, hd: 0.35, h: 0.5 }, floorOnly: true,
      build() {
        const g = new T.Group(); bx(1.2, 0.06, 0.7, wood, [0, 0.47, 0], g);
        [[-0.52, -0.27], [0.52, -0.27], [-0.52, 0.27], [0.52, 0.27]].forEach(([x, z]) => bx(0.06, 0.44, 0.06, legm, [x, 0.22, z], g)); return g;
      } },
    kursi: { name: 'Kursi kantor', col: { type: 'd', r: 0.4 }, floorOnly: true, seat: 'chair', build: () => makeChair() },
    kursimakan: { name: 'Kursi kayu', col: { type: 'd', r: 0.3 }, floorOnly: true, seat: 'chair',
      build(c) {
        const g = new T.Group(), w = mat(c || 0x8a5a36, { roughness: 0.75 });
        bx(0.46, 0.06, 0.46, w, [0, 0.46, 0], g); bx(0.46, 0.5, 0.05, w, [0, 0.76, 0.2], g); bx(0.46, 0.06, 0.05, w, [0, 0.98, 0.2], g);
        [-0.2, 0.2].forEach((x) => [-0.2, 0.2].forEach((z) => bx(0.05, 0.44, 0.05, w, [x, 0.22, z], g))); return g;
      } },
    bangku: { name: 'Bangku bulat', col: { type: 'd', r: 0.25 }, floorOnly: true, seat: 'chair',
      build(c) {
        const g = new T.Group(), w = mat(c || 0xb88a5a, { roughness: 0.8 });
        cy(0.25, 0.25, 0.07, mat(c || 0x3b82f6, { roughness: 0.9 }), [0, 0.56, 0], g, 20);
        [0, 1, 2].forEach((i) => { const a = (i / 3) * Math.PI * 2; const l = bx(0.05, 0.54, 0.05, w, [Math.sin(a) * 0.17, 0.27, Math.cos(a) * 0.17], g); }); return g;
      } },
    kursisantai: { name: 'Kursi santai (1 orang)', col: { type: 'r', hw: 0.42, hd: 0.42 }, floorOnly: true, seat: 'sofa',
      build(c) {
        const g = new T.Group(), f = mat(c || 0x2f6f5a, { roughness: 0.95 });
        bx(0.8, 0.28, 0.8, f, [0, 0.3, 0.02], g); bx(0.9, 0.55, 0.18, f, [0, 0.62, -0.3], g);
        [-1, 1].forEach((s) => { bx(0.14, 0.2, 0.7, f, [s * 0.4, 0.55, 0.04], g); [-0.3, 0.3].forEach((z) => bx(0.05, 0.12, 0.05, legm, [s * 0.34, 0.06, z], g)); }); return g;
      } },
    beanbag: { name: 'Bean bag', col: { type: 'd', r: 0.45 }, floorOnly: true, seat: 'sofa',
      build(c) {
        const g = new T.Group(), m = new T.Mesh(new T.SphereGeometry(0.5, 20, 14), mat(c || 0xe11d48, { roughness: 1 }));
        m.scale.set(1, 0.55, 1); m.position.y = 0.27; m.castShadow = true; g.add(m);
        const b = new T.Mesh(new T.SphereGeometry(0.4, 16, 12), mat(c || 0xe11d48, { roughness: 1 })); b.scale.set(1, 0.9, 0.5); b.position.set(0, 0.55, -0.32); b.castShadow = true; g.add(b); return g;
      } },
    sofa: { name: 'Sofa', col: { type: 'r', hw: 0.9, hd: 0.4 }, floorOnly: true, seat: 'sofa',
      build(c) {
        const g = new T.Group(), f = mat(c || 0x4b5f8a, { roughness: 0.95 });
        bx(1.5, 0.3, 0.8, f, [0, 0.3, 0.02], g); bx(1.8, 0.55, 0.2, f, [0, 0.62, -0.3], g);
        [-1, 1].forEach((s) => { bx(0.2, 0.5, 0.8, f, [s * 0.8, 0.4, 0], g); [-0.3, 0.3].forEach((z) => bx(0.05, 0.12, 0.05, legm, [s * 0.8, 0.06, z], g)); });
        return g;
      } },
    rak: { name: 'Rak buku', col: { type: 'r', hw: 0.6, hd: 0.2 }, floorOnly: true, use: 'perpus',
      build() {
        const g = new T.Group(), w = mat(0x6b4a30, { roughness: 0.7 });
        [-0.58, 0.58].forEach((x) => bx(0.04, 2.0, 0.36, w, [x, 1, 0], g)); bx(1.2, 2.0, 0.02, mat(0x4a3320), [0, 1, -0.17], g);
        [0.02, 0.5, 0.95, 1.4, 1.85].forEach((y) => bx(1.16, 0.04, 0.36, w, [0, y, 0], g));
        return g;
      } },
    tanaman: { name: 'Tanaman', col: { type: 'd', r: 0.35 }, build: () => plant(0, 0, 1) },
    karpet: { name: 'Karpet', flat: true, floorOnly: true,
      build(c) {
        const g = new T.Group(), col = new T.Color(c || 0x7c3aed);
        const a = new T.Mesh(new T.PlaneGeometry(2.6, 1.8), new T.MeshStandardMaterial({ color: col, roughness: 1 }));
        const b = new T.Mesh(new T.PlaneGeometry(2.2, 1.4), new T.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.55), roughness: 1 }));
        a.rotation.x = b.rotation.x = -Math.PI / 2; a.position.y = 0.012; b.position.y = 0.016; a.receiveShadow = b.receiveShadow = true; g.add(a, b); return g;
      } },
  };
  function makeBowl(kind) {
    const g = new T.Group(), food = kind === 'food';
    cy(0.17, 0.12, 0.06, mat(food ? 0xe11d48 : 0x2563eb, { roughness: 0.4 }), [0, 0.03, 0], g, 24);
    const rim = mesh(new T.TorusGeometry(0.165, 0.014, 8, 24), mat(0xf1f5f9, { roughness: 0.4 }), [0, 0.06, 0], g); rim.rotation.x = Math.PI / 2;
    const content = cy(0.14, 0.14, 0.03, food ? mat(0x7a4a2a, { roughness: 1 }) : mat(0x38bdf8, { roughness: 0.1, metalness: 0.3 }), [0, 0.07, 0], g, 20);
    g.userData.content = content; return g;
  }
  function updateBowl(e) {
    const c = e.g.userData.content; if (!c) return;
    c.visible = e.fill > 0.02; c.position.y = 0.05 + 0.025 * e.fill;
  }
  FURN.makan = { name: 'Tempat makan kucing', bowl: 'food', floorOnly: true, build: () => makeBowl('food') };
  FURN.minum = { name: 'Tempat minum kucing', bowl: 'water', floorOnly: true, build: () => makeBowl('water') };
  // permainan: tidak masuk tata letak bawaan, hanya lewat katalog
  FURN.catur = { name: 'Meja catur', col: { type: 'r', hw: 0.52, hd: 0.52 }, floorOnly: true, use: 'catur', build: () => window.DDGames.buildChess(T) };
  FURN.bola = { name: 'Lapangan bola (halaman)', flat: true, floorOnly: true, outdoor: true, build: () => window.DDGames.buildPitch(T) };
  FURN.biliar = { name: 'Meja biliar', col: { type: 'r', hw: 1.15, hd: 0.65 }, floorOnly: true, use: 'biliar', build: () => window.DDSports.buildBilliard(T) };
  FURN.pingpong = { name: 'Meja tenis meja', col: { type: 'r', hw: 0.84, hd: 1.45 }, floorOnly: true, use: 'pingpong', build: () => window.DDSports.buildPingpong(T) };
  FURN.kolam = { name: 'Kolam pancing (halaman)', col: { type: 'r', hw: 1.35, hd: 1 }, floorOnly: true, outdoor: true, use: 'kolam', reach: 3.8, build: () => window.DDNature.buildPond(T) };
  FURN.kebun = { name: 'Petak kebun (halaman)', col: { type: 'r', hw: 0.65, hd: 0.42 }, floorOnly: true, outdoor: true, use: 'kebun', build: () => window.DDNature.buildPlot(T) };
  FURN.karambol = { name: 'Meja karambol', col: { type: 'r', hw: 0.44, hd: 0.44 }, floorOnly: true, use: 'karambol', build: () => window.DDPartyApp.buildCarrom(T) };
  FURN.ulartangga = { name: 'Meja ular tangga', col: { type: 'r', hw: 0.45, hd: 0.45 }, floorOnly: true, use: 'ulartangga', build: () => window.DDPartyApp.buildLadder(T) };
  FURN.kartu = { name: 'Meja kartu warna', col: { type: 'd', r: 0.55 }, floorOnly: true, use: 'kartu', build: () => window.DDPartyApp.buildCards(T) };
  FURN.ludo = { name: 'Meja ludo', col: { type: 'r', hw: 0.54, hd: 0.46 }, floorOnly: true, use: 'ludo', build: () => window.DDLudo.build(T) };
  FURN.mahjong = { name: 'Meja mahjong', col: { type: 'r', hw: 0.6, hd: 0.6 }, floorOnly: true, use: 'mahjong', build: () => window.DDMahjong.build(T) };
  FURN.poker = { name: 'Meja poker', col: { type: 'd', r: 0.55 }, floorOnly: true, use: 'poker', build: () => window.DDPoker.build(T) };
  FURN.domino = { name: 'Meja domino', col: { type: 'r', hw: 0.6, hd: 0.6 }, floorOnly: true, use: 'domino', build: () => window.DDDomino.build(T) };
  FURN.rcpos = { name: 'Pos balapan RC (halaman)', col: { type: 'd', r: 0.3 }, floorOnly: true, outdoor: true, use: 'rcpos', build: () => window.DDRc.buildPost(T) };
  // benda yang ditempel di dinding mana saja
  const wallModels = window.DDWall.models(T);
  FURN.kalender = { name: 'Kalender', wallItem: { w: 0.74, h: 0.96 }, use: 'kalender', build: () => wallModels.calendar() };
  FURN.jam = { name: 'Jam dinding', wallItem: { w: 0.68, h: 0.68 }, build: () => wallModels.clock() };
  FURN.catatan = { name: 'Sticky note', wallItem: { w: 0.44, h: 0.49 }, use: 'catatan', build: (c) => wallModels.note(c) };
  const boardModels = window.DDBoards.models(T);
  FURN.github = { name: 'Papan GitHub', wallItem: { w: 1.66, h: 1.06 }, use: 'github', build: () => boardModels.github() };
  FURN.kanban = { name: 'Papan Kanban', wallItem: { w: 1.66, h: 1.06 }, use: 'kanban', build: () => boardModels.kanban() };
  // furnitur hiburan: semuanya membuka panggung 3D (play3d.js)
  const playCol = (name, hw, hd, use, build) => ({ name, col: { type: 'r', hw, hd }, floorOnly: true, use, build });
  const lit = (c) => mat(c, { emissive: c, emissiveIntensity: 0.7, roughness: 0.4 });
  FURN.piano = playCol('Piano', 0.8, 0.3, 'piano', () => {
    const g = new T.Group(), black = mat(0x14151c, { roughness: 0.25, metalness: 0.2 }), ivory = mat(0xf5f1e6, { roughness: 0.35 });
    bx(1.5, 1.2, 0.36, black, [0, 0.6, -0.1], g); bx(1.56, 0.05, 0.42, black, [0, 1.22, -0.1], g);
    bx(1.5, 0.08, 0.26, black, [0, 0.7, 0.18], g); [-0.7, 0.7].forEach((x) => bx(0.07, 0.68, 0.07, black, [x, 0.34, 0.26], g));
    for (let i = 0; i < 21; i++) bx(0.062, 0.025, 0.18, ivory, [-0.66 + i * 0.066, 0.755, 0.2], g);
    for (let i = 0; i < 20; i++) if (i % 7 !== 2 && i % 7 !== 6) bx(0.036, 0.025, 0.11, black, [-0.627 + i * 0.066, 0.778, 0.165], g);
    bx(0.5, 0.3, 0.02, mat(0xfaf6e8), [0, 1.02, 0.09], g);
    bx(0.8, 0.08, 0.3, mat(0x7a1f2b, { roughness: 0.9 }), [0, 0.46, 0.62], g);
    [-0.34, 0.34].forEach((x) => [0.52, 0.72].forEach((z) => bx(0.05, 0.42, 0.05, black, [x, 0.21, z], g)));
    return g;
  });
  FURN.arcade = playCol('Mesin arcade', 0.42, 0.4, 'arcade', () => {
    const g = new T.Group(), body = mat(0x4c1d95, { roughness: 0.5 }), dark = mat(0x17171f);
    bx(0.8, 0.95, 0.7, body, [0, 0.475, 0], g); bx(0.8, 0.9, 0.4, body, [0, 1.4, -0.15], g); bx(0.84, 0.24, 0.52, dark, [0, 1.95, -0.1], g);
    bx(0.72, 0.1, 0.02, lit(0xfacc15), [0, 1.95, 0.17], g); bx(0.68, 0.56, 0.02, dark, [0, 1.42, 0.06], g);
    [[-0.12, 0], [-0.04, 0], [0.04, 0], [0.04, 0.08], [0.04, 0.16], [0.12, 0.16]].forEach(([x, y]) => bx(0.07, 0.07, 0.01, lit(0x22c55e), [x, 1.34 + y, 0.075], g));
    bx(0.07, 0.07, 0.01, lit(0xef4444), [0.2, 1.3, 0.075], g);
    bx(0.8, 0.07, 0.34, dark, [0, 0.98, 0.2], g); cy(0.015, 0.015, 0.12, mat(0x9ca3af, { metalness: 0.7 }), [-0.18, 1.07, 0.22], g, 8);
    mesh(new T.SphereGeometry(0.04, 12, 8), lit(0xef4444), [-0.18, 1.14, 0.22], g);
    [[0.08, 0x38bdf8], [0.2, 0xfacc15]].forEach(([x, c]) => cy(0.035, 0.035, 0.03, lit(c), [x, 1.03, 0.22], g, 12));
    [-0.41, 0.41].forEach((x) => bx(0.02, 1.6, 0.06, lit(0xec4899), [x, 0.85, 0.34], g));
    return g;
  });
  FURN.jamfokus = playCol('Jam fokus', 0.3, 0.22, 'jamfokus', () => {
    const g = new T.Group(), w = mat(0x5b3a24, { roughness: 0.6 }), brass = mat(0xd4af37, { metalness: 0.8, roughness: 0.3 });
    bx(0.56, 0.16, 0.4, w, [0, 0.08, 0], g); bx(0.4, 1.15, 0.28, w, [0, 0.73, 0], g); bx(0.54, 0.54, 0.36, w, [0, 1.57, 0], g); bx(0.6, 0.07, 0.4, w, [0, 1.88, 0], g);
    cy(0.21, 0.21, 0.02, mat(0xfaf6e8), [0, 1.57, 0.19], g, 32).rotation.x = Math.PI / 2;
    mesh(new T.TorusGeometry(0.215, 0.018, 8, 32), brass, [0, 1.57, 0.2], g);
    bx(0.018, 0.15, 0.01, mat(0x111827), [0, 1.63, 0.21], g); bx(0.11, 0.018, 0.01, mat(0x111827), [0.05, 1.57, 0.21], g);
    bx(0.24, 0.72, 0.01, mat(0x1a1410), [0, 0.76, 0.145], g); bx(0.012, 0.5, 0.012, brass, [0, 0.84, 0.16], g);
    cy(0.07, 0.07, 0.02, brass, [0, 0.57, 0.165], g, 20).rotation.x = Math.PI / 2;
    return g;
  });
  FURN.cuaca = playCol('Stasiun cuaca', 0.32, 0.26, 'cuaca', () => {
    const g = new T.Group(), w = mat(0x6b4a30, { roughness: 0.7 }), brass = mat(0xd4af37, { metalness: 0.8, roughness: 0.3 });
    bx(0.62, 0.06, 0.46, w, [0, 0.76, 0], g); [-0.26, 0.26].forEach((x) => [-0.18, 0.18].forEach((z) => bx(0.05, 0.74, 0.05, w, [x, 0.37, z], g)));
    bx(0.5, 0.34, 0.08, w, [-0.04, 0.97, -0.1], g); bx(0.42, 0.26, 0.01, lit(0x0ea5e9), [-0.04, 0.98, -0.055], g);
    mesh(new T.SphereGeometry(0.06, 16, 10), lit(0xfacc15), [-0.16, 1.02, -0.05], g);
    [[0.02, 0.95], [0.08, 0.97], [0.12, 0.945]].forEach(([x, y]) => mesh(new T.SphereGeometry(0.05, 12, 8), mat(0xf8fafc), [x, y, -0.05], g));
    cy(0.012, 0.012, 0.42, brass, [0.24, 1.0, 0.1], g, 8);
    [-1, 1].forEach((s) => { bx(0.1, 0.012, 0.012, brass, [0.24 + s * 0.05, 1.2, 0.1], g); mesh(new T.SphereGeometry(0.025, 10, 8), brass, [0.24 + s * 0.1, 1.2, 0.1], g); });
    return g;
  });
  FURN.jadwalsholat = { name: 'Jadwal sholat', wallItem: { w: 0.78, h: 0.98 }, use: 'sholat', build: () => window.DDSholat.board(T) };
  FURN.robot = { name: 'Robot asisten', col: { type: 'd', r: 0.3 }, floorOnly: true, use: 'robot', build: () => window.DDRobot.model(T) };
  // cahaya lampu didaftarkan ke kolam lampu saat diletakkan (spawn), bukan saat model dibuat untuk ikon
  const lampGlow = () => mat(0xfff2d0, { emissive: 0xffd9a8, emissiveIntensity: 1.6 });
  const lampBeam = (par, power, range, y) => { const l = new T.PointLight(0xffd9a8, power, range); l.position.y = y; l.visible = false; par.add(l); };
  FURN.lampuplafon = { name: 'Lampu plafon', flat: true, floorOnly: true, build: () => {
    const g = new T.Group(), head = new T.Group(); head.name = 'head'; head.userData.dyn = true; g.add(head); g.userData.lamp = 'plafon';
    cy(0.1, 0.1, 0.04, dk, [0, -0.02, 0], head, 20); cy(0.012, 0.012, 0.22, dk, [0, -0.15, 0], head, 8);
    cy(0.14, 0.34, 0.16, mat(0x2b2f3a, { metalness: 0.5, roughness: 0.4 }), [0, -0.34, 0], head, 28); cy(0.29, 0.29, 0.03, lampGlow(), [0, -0.43, 0], head, 28);
    lampBeam(head, 20, 16, -0.55);
    // penanda di lantai, hanya tampil saat edit, supaya letak lampu mudah dipilih
    const mark = new T.Mesh(new T.RingGeometry(0.22, 0.3, 24), new T.MeshBasicMaterial({ color: 0xffd9a8, side: T.DoubleSide }));
    mark.name = 'marker'; mark.rotation.x = -Math.PI / 2; mark.position.y = 0.02; mark.visible = false; g.add(mark); return g;
  } };
  FURN.lampulantai = { name: 'Lampu lantai', col: { type: 'd', r: 0.2 }, floorOnly: true, build: () => {
    const g = new T.Group(), metal = mat(0x2b2f3a, { metalness: 0.7, roughness: 0.35 }); g.userData.lamp = 'lantai';
    cy(0.18, 0.2, 0.04, metal, [0, 0.02, 0], g, 24); cy(0.018, 0.018, 1.45, metal, [0, 0.76, 0], g, 10);
    cy(0.14, 0.22, 0.3, mat(0xf3e3c3, { roughness: 0.9, emissive: 0xffd9a8, emissiveIntensity: 0.5 }), [0, 1.6, 0], g, 24); cy(0.07, 0.07, 0.08, lampGlow(), [0, 1.5, 0], g, 12);
    lampBeam(g, 9, 9, 1.55); return g;
  } };
  const FGROUPS = [
    ['Lampu', window.DDLamps.TYPES, 'lamp'],
    ['Sholat & asisten', ['jadwalsholat', 'robot'], 'clock'],
    ['Hiburan', ['piano', 'arcade', 'jamfokus', 'cuaca'], 'dice'],
    ['Dinding', ['kalender', 'jam', 'catatan', 'github', 'kanban'], 'clock'],
    ['Permainan', ['catur', 'karambol', 'ulartangga', 'kartu', 'mahjong', 'ludo', 'poker', 'domino', 'biliar', 'pingpong', 'bola', 'rcpos', 'kolam', 'kebun'], 'dice'],
    ['Ruang tamu & kerja', ['sofa', 'kopi', 'karpet', 'rak', 'tanaman', 'akuarium', 'kursisantai', 'beanbag', 'bangku', 'meja', 'kursi', 'tv', 'tvbesar', 'tangga'], 'sofa'],
    ['Dapur & makan', ['kulkas', 'kompor', 'bakcuci', 'galon', 'mesinkopi', 'mejamakan', 'kursimakan'], 'pot'],
    ['Kamar tidur', ['kasur', 'lemari', 'nakas'], 'bed'],
    ['Kamar mandi', ['toilet', 'shower', 'cuci'], 'shower'],
    ['Jendela & pintu', ['jendela_k', 'jendela_l', 'jendela_t', 'pintu'], 'window'],
    ['Kucing', ['makan', 'minum'], 'cat'],
    ...Object.entries(window.DDThemes.BY_THEME).map(([k, ids]) => [window.DDThemes.TITLES[k], ids, window.DDThemes.ICONS[k]]),
  ];
  // ikon pratinjau: model 3D tiap perabot dirender kecil sekali saja (lazy)
  const iconCache = {};
  let pvR = null, pvS = null, pvC = null;
  function pvInit() {
    if (pvR) return;
    pvR = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); pvR.setPixelRatio(1); pvR.setSize(96, 96); pvR.setClearColor(0x000000, 0);
    pvS = new T.Scene(); pvC = new T.PerspectiveCamera(30, 1, 0.1, 100);
    pvS.add(new T.HemisphereLight(0xffffff, 0x6b7280, 2.4)); const dl = new T.DirectionalLight(0xffffff, 2.6); dl.position.set(2, 4, 3); pvS.add(dl);
  }
  function pvShot(g, ctr, rad, dir) {
    pvS.add(g);
    pvC.position.copy(ctr).addScaledVector(new T.Vector3(...dir).normalize(), (rad / Math.sin((30 * Math.PI) / 360)) * 1.05); pvC.lookAt(ctr);
    pvR.render(pvS, pvC);
    const url = pvR.domElement.toDataURL('image/png');
    // material sengaja tidak di-dispose: program shader tetap tersimpan, pratinjau berikutnya tidak perlu kompilasi ulang
    pvS.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    return url;
  }
  function furnIcon(type) {
    if (iconCache[type]) return iconCache[type];
    const F = FURN[type]; if (!F) return '';
    pvInit();
    const g = F.build(); if (g.parent) g.parent.remove(g);
    const box = new T.Box3().setFromObject(g), rad = Math.max(box.getSize(new T.Vector3()).length() / 2, 0.1);
    return (iconCache[type] = pvShot(g, box.getCenter(new T.Vector3()), rad, [0.9, 0.7, 1.3]));
  }
  // pratinjau tangga: model v dirender di ruangan contoh 3 m
  function stairIcon(v) {
    const k = 'tangga' + v; if (iconCache[k]) return iconCache[k];
    pvInit();
    const g = window.DDStairs.build(T, { x0: 0, x1: 10, z0: 0, z1: 10, h: 3 }, { x: 5, z: 5, rot: 0, v });
    const box = new T.Box3().setFromObject(g), rad = Math.max(box.getSize(new T.Vector3()).length() / 2, 0.1);
    return (iconCache[k] = pvShot(g, box.getCenter(new T.Vector3()), rad, [0.9, 0.7, 1.3]));
  }
  // pratinjau pilihan karakter: [bagian yang dibidik, geser tinggi, radius, arah kamera]; wajah menghadap -z
  const AV_SHOT = {
    gender: ['all', 0, 0, [0.35, 0.15, -1]], head: ['head', 0, 0.3, [0.45, 0.1, -1]], hair: ['head', 0, 0.42, [0.8, 0.25, -0.75]], hatS: ['head', 0.1, 0.4, [0.5, 0.2, -1]],
    eyes: ['head', 0, 0.22, [0, 0, -1]], mouth: ['head', -0.04, 0.2, [0, 0, -1]], face: ['head', 0, 0.23, [0, 0, -1]], glassS: ['head', 0, 0.25, [0.35, 0, -1]],
    outfit: ['torso', -0.05, 0.5, [0.35, 0.1, -1]], motif: ['torso', 0, 0.36, [0, 0, -1]], acc: ['torso', 0.15, 0.55, [0.45, 0.15, -1]], back: ['torso', 0.05, 0.65, [0.7, 0.2, 1]],
    pants: ['feet', 0.48, 0.55, [0.45, 0.15, -1]], shoes: ['feet', 0.1, 0.24, [0.8, 0.5, -1]],
  };
  const avIcons = new Map();
  function avatarIcon(cfg, key) {
    const c = window.DDAvatar.norm(cfg); if (key === 'hair') { c.hatS = 'none'; c.hat = false; }
    const id = key + JSON.stringify(c);
    if (avIcons.has(id)) return avIcons.get(id);
    pvInit();
    const g = new T.Group(), parts = {}, [part, dy, r, dir] = AV_SHOT[key];
    buildAvatar(g, parts, c); poseAv(g, parts, 0, 0, 0, 0, EYE, false, 0, 0, null); g.updateMatrixWorld(true);
    let ctr, rad = r;
    if (part === 'all') { const box = new T.Box3().setFromObject(g); ctr = box.getCenter(new T.Vector3()); rad = box.getSize(new T.Vector3()).y / 2; }
    else { ctr = part === 'feet' ? new T.Vector3() : parts[part].getWorldPosition(new T.Vector3()); ctr.y += dy; }
    if (avIcons.size > 400) avIcons.clear();
    const url = pvShot(g, ctr, rad, dir); avIcons.set(id, url); return url;
  }
  window.DDRoom.avatarIcon = avatarIcon;
  // pratinjau pilihan kucing: [bagian yang dibidik, radius, arah kamera]; wajah menghadap +z
  const CAT_HEAD = ['head', 0.22, [0.35, 0.2, 1]], CAT_BODY = ['all', 0, [1, 0.45, 0.75]], CAT_TAIL = ['all', 0, [1, 0.3, -0.25]], CAT_BACK = ['all', 0, [0.8, 0.7, -0.6]];
  const CAT_SHOT = { head: CAT_HEAD, ears: CAT_HEAD, eyes: ['head', 0.14, [0, 0, 1]], pupil: ['head', 0.11, [0, 0, 1]], mouth: ['head', 0.13, [0, -0.1, 1]], whisk: CAT_HEAD, blush: ['head', 0.16, [0, 0, 1]],
    hat: ['head', 0.3, [0.35, 0.2, 1]], glass: ['head', 0.19, [0.3, 0.05, 1]], neck: ['head', 0.24, [0.25, -0.05, 1]], tail: CAT_TAIL, tip: CAT_TAIL, back: CAT_BACK };
  const catIcons = new Map();
  function catIcon(cfg, key) {
    const c = window.DDCat.norm(cfg), id = key + JSON.stringify(c);
    if (catIcons.has(id)) return catIcons.get(id);
    pvInit();
    const built = window.DDCat.build(T, c), g = built.model, [part, r, dir] = CAT_SHOT[key] || CAT_BODY;
    if (key === 'size') g.scale.setScalar(built.size * 0.72);
    g.updateMatrixWorld(true);
    let ctr, rad = r;
    if (part === 'head') { ctr = built.head.getWorldPosition(new T.Vector3()); ctr.y += key === 'hat' ? 0.1 : key === 'neck' ? -0.06 : 0.04; }
    else if (key === 'size') { ctr = new T.Vector3(0, 0.3, 0); rad = 0.6; }
    else { const box = new T.Box3().setFromObject(g); ctr = box.getCenter(new T.Vector3()); rad = box.getSize(new T.Vector3()).length() * 0.4; }
    if (catIcons.size > 500) catIcons.clear();
    const url = pvShot(g, ctr, rad, dir); catIcons.set(id, url); return url;
  }
  const stairImg = (v) => { const im = document.createElement('img'); im.className = 'eb-ic'; im.dataset.s = v; im.alt = ''; return im; };
  const iconBtn = (type, fn) => {
    const b = mk('button', 'eb-fb', '', fn), im = document.createElement('img'); im.className = 'eb-ic'; im.dataset.t = type; im.alt = '';
    b.append(im, document.createTextNode(FURN[type].name)); return b;
  };
  function fillIcons() {
    document.querySelectorAll('.editbar img.eb-ic:not([src])').forEach((im) => {
      try { const u = im.dataset.s !== undefined ? stairIcon(+im.dataset.s) : furnIcon(im.dataset.t); if (u) im.src = u; else im.remove(); } catch (e) { im.remove(); }
    });
  }

  // perabot rumah: dapur, kamar tidur, kamar mandi (use = bisa dipakai untuk memenuhi kebutuhan)
  const white = mat(0xe8eaee, { roughness: 0.4 }), steel = mat(0xb8bec8, { metalness: 0.7, roughness: 0.3 }), dk = mat(0x23262f), cabM = mat(0x5b4636, { roughness: 0.7 });
  const furnF = (name, hw, hd, use, build, extra) => ({ name, col: { type: 'r', hw, hd }, floorOnly: true, use, build, ...extra });
  FURN.kulkas = furnF('Kulkas', 0.4, 0.36, 'kulkas', () => {
    const g = new T.Group(); bx(0.8, 1.9, 0.72, white, [0, 0.95, 0], g); bx(0.78, 0.02, 0.02, dk, [0, 1.35, 0.37], g);
    bx(0.04, 0.4, 0.04, steel, [0.3, 1.6, 0.39], g); bx(0.04, 0.6, 0.04, steel, [0.3, 0.8, 0.39], g); return g;
  });
  FURN.kompor = furnF('Kompor', 0.5, 0.32, 'kompor', () => {
    const g = new T.Group(); bx(1.0, 0.9, 0.64, mat(0xd9dde3), [0, 0.45, 0], g); bx(1.0, 0.04, 0.66, mat(0x2b2f3a), [0, 0.92, 0], g);
    [[-0.23, -0.14], [0.23, -0.14], [-0.23, 0.14], [0.23, 0.14]].forEach(([x, z]) => cy(0.11, 0.11, 0.02, dk, [x, 0.95, z], g));
    cy(0.13, 0.12, 0.08, steel, [-0.23, 1.0, -0.14], g); bx(0.8, 0.4, 0.02, dk, [0, 0.4, 0.33], g); bx(0.6, 0.03, 0.04, steel, [0, 0.62, 0.36], g); return g;
  });
  FURN.galon = furnF('Galon air', 0.22, 0.22, 'galon', () => {
    const g = new T.Group(), blue = mat(0x60b8f0, { transparent: true, opacity: 0.6, roughness: 0.1 });
    bx(0.38, 0.95, 0.36, white, [0, 0.475, 0], g); bx(0.28, 0.26, 0.02, dk, [0, 0.74, 0.17], g); bx(0.28, 0.02, 0.1, steel, [0, 0.62, 0.19], g);
    [[-0.07, 0x2563eb], [0.07, 0xdc2626]].forEach(([x, c]) => bx(0.04, 0.05, 0.06, mat(c), [x, 0.82, 0.2], g));
    cy(0.07, 0.1, 0.07, blue, [0, 0.985, 0], g, 16); cy(0.16, 0.16, 0.38, blue, [0, 1.21, 0], g, 18); cy(0.1, 0.16, 0.05, blue, [0, 1.425, 0], g, 18);
    return g;
  });
  FURN.bakcuci = furnF('Bak cuci', 0.6, 0.32, 'piring', () => {
    const g = new T.Group(); bx(1.2, 0.9, 0.64, cabM, [0, 0.45, 0], g); bx(1.22, 0.04, 0.66, mat(0xcfd3da), [0, 0.92, 0], g); bx(0.5, 0.02, 0.4, mat(0x6b7280), [-0.2, 0.945, 0.02], g);
    cy(0.02, 0.02, 0.25, steel, [-0.2, 1.06, -0.22], g); bx(0.03, 0.03, 0.12, steel, [-0.2, 1.18, -0.16], g); return g;
  });
  FURN.mejamakan = furnF('Meja makan', 0.7, 0.4, null, () => {
    const g = new T.Group(); bx(1.4, 0.06, 0.8, wood, [0, 0.76, 0], g);
    [[-0.64, -0.34], [0.64, -0.34], [-0.64, 0.34], [0.64, 0.34]].forEach(([x, z]) => bx(0.06, 0.73, 0.06, legm, [x, 0.365, z], g));
    [-0.35, 0.35].forEach((x) => bx(0.34, 0.004, 0.26, mat(0xb91c1c, { roughness: 0.95 }), [x, 0.792, 0.1], g)); return g;
  }, { table: { hw: 0.7, hd: 0.4, h: 0.79 } });
  FURN.kasur = furnF('Tempat tidur', 0.85, 1.05, 'kasur', (c) => {
    const g = new T.Group(); bx(1.7, 0.3, 2.1, wood, [0, 0.15, 0], g); bx(1.6, 0.22, 2.0, mat(0xf0eee8), [0, 0.41, 0.02], g); bx(1.62, 0.1, 1.2, mat(c || 0x4b5f8a, { roughness: 0.95 }), [0, 0.55, 0.4], g);
    [-0.4, 0.4].forEach((x) => bx(0.6, 0.12, 0.35, mat(0xffffff), [x, 0.58, -0.8], g)); bx(1.7, 0.9, 0.08, wood, [0, 0.55, -1.04], g); return g;
  });
  FURN.lemari = furnF('Lemari', 0.6, 0.275, null, () => {
    const g = new T.Group(); bx(1.2, 2.0, 0.55, mat(0x6b4a33), [0, 1.0, 0], g); bx(0.02, 1.9, 0.02, dk, [0, 1.0, 0.28], g);
    [-0.08, 0.08].forEach((x) => bx(0.03, 0.2, 0.03, steel, [x, 1.0, 0.29], g)); return g;
  });
  FURN.nakas = furnF('Nakas', 0.225, 0.2, null, () => {
    const g = new T.Group(); bx(0.45, 0.5, 0.4, wood, [0, 0.25, 0], g); cy(0.04, 0.06, 0.18, steel, [0, 0.59, 0], g, 12);
    cy(0.1, 0.14, 0.14, mat(0xffe9b0, { emissive: 0xffd27a, emissiveIntensity: 0.5 }), [0, 0.74, 0], g, 12);
    window.DDHdFx.practical(T, g, 0xffd27a, 2, 3.5, [0, 0.86, 0]); return g;
  });
  FURN.tv = furnF('TV', 0.65, 0.2, 'tv', () => {
    const g = new T.Group(); bx(1.3, 0.5, 0.4, mat(0x2b2f3a), [0, 0.25, 0], g); bx(1.2, 0.7, 0.05, dk, [0, 0.9, 0], g);
    const sc = new T.Mesh(new T.PlaneGeometry(1.1, 0.62), new T.MeshBasicMaterial({ toneMapped: false, map: canvasTex(64, 36, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3b82f6'); gr.addColorStop(1, '#ec4899'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }) }));
    sc.name = 'tvscreen'; sc.position.set(0, 0.9, 0.03); g.add(sc);
    window.DDHdFx.practical(T, g, 0x9ec5ff, 1.6, 3.5, [0, 0.9, 0.4]); return g;
  });
  const tvCartoon = FURN.tv.build; // jangan panggil FURN.tv.build saat runtime: di mode HD sudah dibungkus model HD
  FURN.tvbesar = furnF('TV besar', 1.17, 0.2, 'tv', () => {
    const g = tvCartoon(); g.scale.set(1.8, 1.8, 1); return g;
  });
  FURN.toilet = furnF('Toilet', 0.22, 0.35, 'toilet', () => {
    const g = new T.Group(); bx(0.4, 0.4, 0.18, white, [0, 0.6, -0.28], g); bx(0.3, 0.3, 0.4, white, [0, 0.15, -0.05], g);
    cy(0.2, 0.16, 0.18, white, [0, 0.4, 0.03], g, 16); cy(0.21, 0.21, 0.03, mat(0xdfe3ea), [0, 0.5, 0.05], g, 16); return g;
  });
  FURN.shower = furnF('Shower', 0.45, 0.45, 'shower', () => {
    const g = new T.Group(), glass = new T.MeshStandardMaterial({ color: 0x9ad4ff, transparent: true, opacity: 0.25, roughness: 0.1 });
    bx(0.9, 0.06, 0.9, mat(0xdfe3ea), [0, 0.03, 0], g); [-0.44, 0.44].forEach((x) => bx(0.02, 2.0, 0.9, glass, [x, 1.03, 0], g)); bx(0.9, 2.0, 0.02, mat(0xb9c9d3), [0, 1.03, -0.44], g);
    cy(0.02, 0.02, 0.5, steel, [0, 1.95, -0.4], g, 8); cy(0.12, 0.12, 0.03, steel, [0, 2.1, -0.3], g, 12); return g;
  });
  FURN.cuci = furnF('Wastafel', 0.28, 0.2, 'cuci', () => {
    const g = new T.Group(); cy(0.06, 0.08, 0.7, white, [0, 0.38, -0.05], g, 10); bx(0.55, 0.12, 0.4, white, [0, 0.8, 0], g); cy(0.02, 0.02, 0.2, steel, [0, 0.95, -0.14], g, 8); return g;
  });
  FURN.mesinkopi = furnF('Mesin kopi', 0.38, 0.32, 'seduh', () => {
    const g = new T.Group(), red = mat(0x9f1d2c, { roughness: 0.35, metalness: 0.3 }), mugM = mat(0xf8fafc, { roughness: 0.4 });
    bx(0.76, 0.9, 0.64, cabM, [0, 0.45, 0], g); bx(0.78, 0.04, 0.66, wood, [0, 0.92, 0], g);
    bx(0.46, 0.5, 0.2, red, [-0.06, 1.19, -0.18], g); bx(0.46, 0.14, 0.4, red, [-0.06, 1.37, -0.08], g); bx(0.46, 0.05, 0.4, steel, [-0.06, 0.965, -0.08], g);
    cy(0.035, 0.025, 0.08, steel, [-0.06, 1.26, 0.02], g, 10); cy(0.05, 0.042, 0.1, mugM, [-0.06, 1.04, 0.02], g, 14);
    [-0.2, -0.13].forEach((x) => cy(0.018, 0.018, 0.02, dk, [x, 1.45, 0.02], g, 8));
    [0.2, 0.29].forEach((z) => cy(0.05, 0.042, 0.1, mugM, [0.27, 0.99, z - 0.2], g, 14));
    return g;
  });
  FURN.akuarium = furnF('Akuarium', 0.65, 0.25, 'akuarium', () => {
    const g = new T.Group(), frame = mat(0x1f2430, { roughness: 0.5 }), dyn = (m) => { m.userData.dyn = true; m.castShadow = false; return m; };
    bx(1.24, 0.68, 0.46, cabM, [0, 0.34, 0], g);
    [0.7, 1.32].forEach((y) => bx(1.26, 0.05, 0.48, frame, [0, y, 0], g));
    [-0.61, 0.61].forEach((x) => [-0.22, 0.22].forEach((z) => bx(0.025, 0.6, 0.025, frame, [x, 1.01, z], g)));
    bx(1.2, 0.58, 0.01, mat(0x0b4f7a, { emissive: 0x0a3a5c, emissiveIntensity: 0.7 }), [0, 1.01, -0.215], g);
    bx(1.19, 0.06, 0.43, mat(0xc9a86a, { roughness: 1 }), [0, 0.755, 0], g);
    [[-0.45, 0.2], [-0.38, 0.14], [0.42, 0.26], [0.5, 0.16]].forEach(([x, h], i) => bx(0.025, h, 0.025, mat(i % 2 ? 0x22c55e : 0x15803d), [x, 0.78 + h / 2, -0.1 - (i % 2) * 0.05], g));
    const water = new T.Mesh(new T.BoxGeometry(1.2, 0.54, 0.43), new T.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }));
    water.position.set(0, 1.04, 0); water.renderOrder = 1; water.userData.hdWater = true; g.add(water);
    window.DDHdFx.practical(T, g, 0x7dd3fc, 1.2, 2.5, [0, 1.26, 0.1]);
    const fish = [0xf97316, 0xfacc15, 0xe11d48, 0x22d3ee, 0xf8fafc].map((color, i) => {
      const f = new T.Group(), m = mat(color, { emissive: color, emissiveIntensity: 0.25 });
      const body = dyn(mesh(new T.SphereGeometry(0.05, 12, 8), m, [0, 0, 0], f)); body.scale.set(1.3, 0.75, 0.45);
      const tail = dyn(mesh(new T.ConeGeometry(0.035, 0.06, 4), m, [-0.085, 0, 0], f)); tail.rotation.z = -Math.PI / 2; tail.scale.z = 0.25;
      g.add(f);
      const o = { g: f, tail, amp: 0.32 + (i % 3) * 0.07, y: 0.87 + i * 0.075, z: -0.12 + i * 0.06, sp: 0.35 + i * 0.09, ph: i * 2.1, lift: 0 };
      f.position.set(Math.sin(o.ph) * o.amp, o.y, o.z); return o;
    });
    const fm = mat(0xb45309);
    const flakes = Array.from({ length: 12 }, (_, i) => { const m = dyn(bx(0.016, 0.008, 0.016, fm, [Math.sin(i * 2.4) * 0.32, 1.28, Math.cos(i * 3.7) * 0.14], g)); m.visible = false; return m; });
    g.userData.aqua = { fish, flakes, food: 0 };
    return g;
  });
  const FEED_SEC = 8;
  // ikan berenang bolak-balik; setelah diberi makan mereka naik ke permukaan mengejar pakan
  function swimFish(a, t, dt) {
    a.food = Math.max(0, a.food - dt);
    a.fish.forEach((f, i) => {
      f.lift += ((a.food > 0 ? 1.23 - f.y - (i % 3) * 0.04 : 0) - f.lift) * Math.min(1, dt * 1.6);
      const w = t * f.sp * (a.food > 0 ? 2.2 : 1) + f.ph;
      f.g.position.set(Math.sin(w) * f.amp, f.y + f.lift + Math.sin(t * 1.7 + i) * 0.015, f.z);
      f.g.rotation.y = Math.cos(w) >= 0 ? 0 : Math.PI; f.tail.rotation.y = Math.sin(t * 11 + i) * 0.45;
    });
    a.flakes.forEach((m, i) => { const fall = (FEED_SEC - a.food) * 0.07 - i * 0.012; m.visible = a.food > 0 && fall > 0 && fall < 0.45; m.position.y = 1.3 - Math.max(0, fall); });
  }

  // jendela & pintu: lubang di dinding dengan bingkai
  function makeOpening(w, h, door, style, plain) {
    const g = new T.Group(), t = 0.08, D = 0.4;
    bx(w, t, D, frameMat, [0, h / 2 - t / 2, 0], g); bx(t, h, D, frameMat, [-(w / 2 - t / 2), 0, 0], g); bx(t, h, D, frameMat, [w / 2 - t / 2, 0, 0], g);
    if (door) window.DDDoors.build(T, g, style, w, h);
    else {
      bx(w, t, D, frameMat, [0, -h / 2 + t / 2, 0], g); bx(w + 0.24, 0.05, 0.22, frameMat, [0, -h / 2 + 0.02, 0.15], g);
      bx(0.03, h - 2 * t, 0.04, frameMat, [0, 0, 0], g); bx(w - 2 * t, 0.03, 0.04, frameMat, [0, 0, 0], g);
      const glass = new T.Mesh(new T.PlaneGeometry(w - 2 * t, h - 2 * t), new T.MeshBasicMaterial({ color: 0x9ad4ff, transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false })); g.add(glass);
    }
    g.add(new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ visible: false, side: T.DoubleSide })));
    if (HDM && !plain) HDM.opening(T, g, w, h, door);
    return g;
  }
  const holeF = (name, w, h, y, door, style) => ({ name, wall: true, hole: { w, h, y, door: !!door }, build: () => makeOpening(w, h, door, style) });
  FURN.jendela_k = holeF('Jendela kecil', 1.2, 1.2, 1.9);
  FURN.jendela_l = holeF('Jendela lebar', 2.6, 1.3, 2.0);
  FURN.jendela_t = holeF('Jendela tinggi', 1.0, 2.0, 1.9);
  // pintu kayu memakai id lama 'pintu' agar tata letak tersimpan tetap berlaku
  const doorTypes = window.DDDoors.STYLES.map(([id, name, w]) => {
    const type = id === 'kayu' ? 'pintu' : 'pintu_' + id;
    FURN[type] = holeF(name, w, 2.4, 1.2, true, id);
    return type;
  });
  FGROUPS.find((q) => q[0] === 'Jendela & pintu')[1].splice(-1, 1, ...doorTypes);
  // variasi furnitur: 10 kategori x 20 varian (bawaan + 19), didaftarkan dengan kurung siku
  window.DDFurnVar.LIST.forEach((s) => { FURN[s.type] = window.DDFurnVar.entry({ T, bx, cy, mat }, s.type); });
  // furnitur bertema lantai 2 bawaan (kamar utama, perpustakaan, studio musik, gym)
  window.DDThemes.LIST.forEach((q) => { FURN[q.type] = window.DDThemes.entry({ T, bx, cy, mat }, q.type); });
  // HD: ganti/lengkapi bentuk tiap perabot. Jendela & pintu ditangani makeOpening; kursi & tanaman oleh makeChair & plant.
  if (HDM) for (const [type, F] of Object.entries(FURN)) {
    if (F.hole || type === 'kursi' || type === 'tanaman') continue;
    const build = F.build;
    F.buildBase = build; // model kartun asli, dipakai sebagai salinan murah untuk ruangan yang terlihat dari jauh
    F.build = (c) => HDM.apply(T, type, build(c), c);
  }
  const frontStyle = window.DDDoors.pick(hs.door, 'depan');
  const frontDoor = Perf.bake(T, makeOpening(1.4, 2.4, true, frontStyle)); frontDoor.position.set(-4.5, 1.2, 5.97); frontDoor.rotation.y = Math.PI; scene.add(frontDoor);
  frontDoor.userData.style = frontStyle;
  mkEnt({ id: 'pintu-depan', name: 'Pintu depan', g: frontDoor, wall: true, ww: 0.8, wh: 1.2, dp: 0.03, hole: { w: 1.4, h: 2.4, door: true }, door: true });
  // pintu depan & pintu antarruangan mengikuti model pintu rumah; daunnya diganti, status buka/tutup tetap
  const swapDoor = (e, w, key) => {
    const g = e.g, style = window.DDDoors.pick(hs.door, key); if (g.userData.style === style) return false;
    const fresh = makeOpening(w, 2.4, true, style);
    [...g.children].forEach((o) => { g.remove(o); o.traverse((q) => { if (q.geometry) q.geometry.dispose(); }); });
    while (fresh.children.length) g.add(fresh.children[0]);
    delete g.userData.hinge; Object.assign(g.userData, fresh.userData, { style });
    e.dInit = 0; idleDrawn = false; return true;
  };
  restyleDoors = () => {
    const front = frontDoor.userData.ent;
    if (swapDoor(front, 1.4, 'depan')) Perf.bake(T, frontDoor);
    linkDoors.forEach((e, id) => swapDoor(e, 1.6, id));
  };
  const backWin = Perf.bake(T, makeOpening(3.2, 2.0, false)); backWin.position.set(-4.8, 2.7, -5.97); scene.add(backWin);
  mkEnt({ id: 'jendela-utama', name: 'Jendela', g: backWin, wall: true, ww: 1.7, wh: 1.0, dp: 0.03, hole: { w: 3.2, h: 2.0 } });
  DEF_ROOMS.forEach(mkRoom);
  applyStyle(); rebuildHouse();
  let bowlAt = -1e9;
  function fillBowl(e) {
    bowlAt = performance.now(); e.fill = 1; updateBowl(e); SFX.pour(); saveLayout(); idleDrawn = false;
  }

  function inTable(t, x, z) { const [lx, lz] = toLocal(x - t.g.position.x, z - t.g.position.z, t.g.rotation.y); return Math.abs(lx) <= t.table.hw && Math.abs(lz) <= t.table.hd; }
  function supportAt(x, z, self) { let h = 0; ents.forEach((t) => { if (t.table && t !== self && sameLv(t.base, self && self.base) && inTable(t, x, z)) h = Math.max(h, t.table.h); }); return h; }
  // lantai tempat benda berdiri (tinggi dasar); benda dinding sudah punya y dunia sendiri
  function setBase(e, b) {
    b = b || 0; if (!e.wall && !sameLv(e.base, b)) e.g.position.y += b - (e.base || 0);
    e.base = b; if (e.col) { if (b) e.col.arr.lv = b; else delete e.col.arr.lv; }
  }
  function setSup(e, h) { if (e.sup === h) return; e.g.position.y += h - e.sup; e.sup = h; }
  function carryOf(t) {
    return ents.filter((o) => o !== t && !o.table && o.sup > 0 && inTable(t, o.g.position.x, o.g.position.z)).map((o) => {
      const [lx, lz] = toLocal(o.g.position.x - t.g.position.x, o.g.position.z - t.g.position.z, t.g.rotation.y);
      return { e: o, lx, lz, dr: o.g.rotation.y - t.g.rotation.y };
    });
  }
  const outdoorFit = (x, z, ex, ez) => window.DDGames.fitOutdoor(x, z, ex, ez, rooms, { x0: -FX + 0.2, x1: FX - 0.2, z0: -FX + 0.2, z1: FZ - 0.2 });
  // ruangan baru tidak boleh menimpa perabot halaman
  function hitsOutdoor(room) {
    return ents.some((e) => {
      if (!e.outdoor) return false;
      const g = e.g, c = Math.abs(Math.cos(g.rotation.y)), s = Math.abs(Math.sin(g.rotation.y)), ex = c * e.ext.hx + s * e.ext.hz, ez = s * e.ext.hx + c * e.ext.hz;
      const [ox, oz] = toWorld(e.cl[0], e.cl[1], g.rotation.y), x = g.position.x + ox, z = g.position.z + oz;
      return x + ex > room.x0 && x - ex < room.x1 && z + ez > room.z0 && z - ez < room.z1;
    });
  }
  function setPose(e, x, z, rot, carry) {
    const g = e.g; g.position.x = x; g.position.z = z; g.rotation.y = rot; syncEnt(e);
    if (carry) carry.forEach((c) => { const [a, b] = toWorld(c.lx, c.lz, rot); setPose(c.e, x + a, z + b, rot + c.dr, null); });
  }
  function clampPos(e, x, z, rot) {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)), ex = c * e.ext.hx + s * e.ext.hz, ez = s * e.ext.hx + c * e.ext.hz;
    const [ox, oz] = toWorld(e.cl[0], e.cl[1], rot), cx = x + ox, cz = z + oz;
    if (e.outdoor) {
      const q = outdoorFit(cx, cz, ex, ez);
      return q ? [q[0] - ox, q[1] - oz] : [e.g.position.x, e.g.position.z];
    }
    const r = roomAt(cx, cz, e.base || 0);
    const fit = (v, a, b) => (a > b ? (a + b) / 2 : clamp(v, a, b));
    const nx = fit(cx, r.x0 + 0.1 + ex, r.x1 - 0.1 - ex), nz = fit(cz, r.z0 + 0.1 + ez, r.z1 - 0.1 - ez);
    return [x + nx - cx, z + nz - cz];
  }
  function moveEnt(e, x, z, rot) {
    [x, z] = clampPos(e, x, z, rot);
    if (!e.table && !e.flat) setSup(e, e.floorOnly ? 0 : supportAt(x, z, e));
    setPose(e, x, z, rot, e.carried || (e.table ? carryOf(e) : null)); idleDrawn = false;
  }

  // arrivedOnly: untuk tamu; pesanan yang masih dibawa tukang hanya ikut di simpanan sendiri
  function snapshot(arrivedOnly) {
    const pos = {}, add = [], r3 = (v) => Math.round(v * 1000) / 1000;
    [...ents, ...trash.values()].forEach((e) => {
      if (e.ghost) return; // pratinjau yang belum dipesan
      const g = e.g, q = [r3(g.position.x), r3(g.position.z), r3(g.rotation.y), e.wall ? r3(g.position.y) : e.sup];
      if (e.base) q.push(r3(e.base));
      if (e.added) add.push({ id: e.id, type: e.type, c: e.c, p: q, f: e.bowl ? r3(e.fill) : undefined });
      else if (Math.abs(q[0] - e.home.x) > 0.002 || Math.abs(q[1] - e.home.z) > 0.002 || Math.abs(q[2] - e.home.rot) > 0.002 || q[3] !== (e.wall ? e.home.y : e.home.sup) || q.length > 4) pos[e.id] = q;
    });
    if (delivery && !arrivedOnly) add.push(...delivery.records());
    return { pos, add, gone: [...trash.keys()], v: 18 };
  }
  function saveLayout() {
    if (visiting) return;
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      if (visiting) return;
      if (store) Promise.resolve(store.set({ [LKEY]: snapshot() })).catch(() => {});
      dispatchEvent(new CustomEvent('dd:house-changed'));
    }, 300);
  }
  function spawn(type, id, x, z, rot, sup, c) {
    const F = FURN[type]; if (!F) return null;
    // isi mangkuk kucing diubah-ubah, jadi tidak boleh digabung
    const g = F.build(c); if (g.userData.content) g.userData.content.userData.dyn = true;
    Perf.bake(T, g); scene.add(g); g.position.set(x, F.hole ? (sup || F.hole.y) : F.wallItem ? (sup || 1.9) : 0, z); g.rotation.y = rot;
    g.traverse((o) => { if (o.isPointLight) lights.add(o); else if (o.name === 'marker') o.visible = editing; });
    hdfx.dress(g);
    if (F.wallItem) {
      const data = type === 'catatan' ? window.DDWall.noteData(c) : undefined;
      const e = mkEnt({ id, name: F.name, g, type, c: data, added: true, wall: true, ww: F.wallItem.w / 2, wh: F.wallItem.h / 2, dp: 0.03, use: F.use });
      syncEnt(e); return e;
    }
    if (F.hole) {
      const e = mkEnt({ id, name: F.name, g, type, added: true, wall: true, ww: F.hole.w / 2 + 0.1, wh: F.hole.h / 2, dp: 0.03, hole: F.hole, door: F.hole.door });
      syncEnt(e); return e;
    }
    const e = mkEnt({ id, name: F.name, g, type, c, added: true, table: F.table, flat: F.flat, seat: F.seat, floorOnly: !!F.floorOnly, outdoor: F.outdoor, bowl: F.bowl, use: F.use, fill: F.bowl ? 1 : 0 });
    if (F.bowl) updateBowl(e);
    if (F.reach) e.reach = F.reach;
    if (F.col) {
      const arr = F.col.type === 'r' ? [0, 0, 0, 0] : [0, 0, F.col.r];
      e.col = { arr, type: F.col.type, lx: 0, lz: 0, hw: F.col.hw || 0, hd: F.col.hd || 0 }; (F.col.type === 'r' ? solids : discs).push(arr);
    }
    setSup(e, sup || 0); syncEnt(e); return e;
  }
  function spawnAt(a) {
    const e = spawn(a.type, a.id, a.p[0], a.p[1], a.p[2], a.p[3], a.c); if (e && a.p[4] > 0) setBase(e, a.p[4]);
    return e;
  }
  function removeEnt(e) {
    scene.remove(e.g); e.g.traverse((o) => { if (o.isPointLight) lights.remove(o); if (o.isMesh) { o.geometry.dispose(); if (o.userData.ownMap) [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); } });
    if (e.col) { const l = e.col.type === 'r' ? solids : discs, i = l.indexOf(e.col.arr); if (i >= 0) l.splice(i, 1); }
    ents.splice(ents.indexOf(e), 1);
    ents.forEach((o) => { if (!o.table && !o.flat && o.sup > 0 && !o.floorOnly) { const h = supportAt(o.g.position.x, o.g.position.z, o); if (h !== o.sup) { setSup(o, h); syncEnt(o); } } });
  }
  // objek ruang kerja (meja, alat dev, cermin, dll.) yang dihapus disimpan agar bisa dipasang lagi
  const trash = new Map();
  function trashEnt(e) {
    scene.remove(e.g); e.g.traverse((o) => { if (o.isPointLight) lights.remove(o); });
    if (e.col) { const l = e.col.type === 'r' ? solids : discs, i = l.indexOf(e.col.arr); if (i >= 0) l.splice(i, 1); }
    if (e.it) { scene.remove(e.it.label); e.it.g.traverse((o) => { const i = pickables.indexOf(o); if (i >= 0) pickables.splice(i, 1); }); }
    ents.splice(ents.indexOf(e), 1); trash.set(e.id, e);
    ents.forEach((o) => { if (!o.table && !o.flat && o.sup > 0 && !o.floorOnly) { const h = supportAt(o.g.position.x, o.g.position.z, o); if (h !== o.sup) { setSup(o, h); syncEnt(o); } } });
    goneSync();
  }
  function restoreEnt(e) {
    trash.delete(e.id); ents.push(e); scene.add(e.g); e.cull = undefined; e.g.visible = true;
    e.g.traverse((o) => { if (o.isPointLight) lights.add(o); });
    if (e.col) (e.col.type === 'r' ? solids : discs).push(e.col.arr);
    if (e.it) { scene.add(e.it.label); e.it.g.traverse((o) => { if (o.isMesh && o.userData.item === e.it) pickables.push(o); }); }
    if (e.table) ents.forEach((o) => { if (!o.table && !o.flat && !o.floorOnly && !o.wall && sameLv(o.base, e.base) && inTable(e, o.g.position.x, o.g.position.z)) { setSup(o, supportAt(o.g.position.x, o.g.position.z, o)); syncEnt(o); } });
    else if (!e.wall && !e.floorOnly) setSup(e, supportAt(e.g.position.x, e.g.position.z, e));
    syncEnt(e); goneSync();
  }
  const restoreAll = () => [...trash.values()].forEach(restoreEnt);
  function applyLayout(d) {
    if (!d) return;
    (d.add || []).slice(0, MAXADD).forEach((a) => { if (FURN[a.type] && a.p) { const e = spawnAt(a); if (e) { setPose(e, a.p[0], a.p[1], a.p[2], null); if (e.bowl && typeof a.f === 'number') { e.fill = clamp(a.f, 0, 1); updateBowl(e); } } } });
    ents.filter((e) => !e.added).sort((a, b) => !!b.table - !!a.table).forEach((e) => {
      const q = d.pos && d.pos[e.id]; if (!q) return;
      if (q[4] > 0) setBase(e, q[4]);
      if (e.wall) { setPose(e, q[0], q[1], q[2], null); e.g.position.y = q[3]; return; }
      setSup(e, q[3] || 0); setPose(e, q[0], q[1], q[2], null);
    });
    (d.gone || []).forEach((id) => { const e = ents.find((o) => o.id === id && !o.added && !o.door); if (e) trashEnt(e); });
    idleDrawn = false; rebuildHouse();
  }

  /* HUD edit */
  const mk = (tag, cls, txt, fn) => { const n = document.createElement(tag); if (cls) n.className = cls; if (Array.isArray(txt)) n.append(...txt); else if (txt) n.textContent = txt; if (fn) n.addEventListener('click', () => { fn(); n.blur(); }); return n; };
  const bar = mk('div', 'editbar'), ebSel = mk('span', 'eb-sel', 'Klik objek untuk memilih');
  const delBtn = mk('button', '', DDIcon.label('trash', 'Hapus (Del)'), () => delSel());
  const fcat = mk('div', 'eb-cat'), catBtn = mk('button', '', '', () => setCat(!fcat.classList.contains('open')));
  const setCat = (o) => { fcat.classList.toggle('open', o); catBtn.replaceChildren(...DDIcon.label('package', o ? 'Tutup katalog' : 'Katalog furnitur'), DDIcon(o ? 'chevron-down' : 'chevron-up')); if (o) fillIcons(); };
  // perabot yang punya 20 variasi: klik tombolnya di katalog membuka daftar variasi tepat di bawah barisnya (satu daftar sekali waktu agar pratinjau tidak berat)
  const FVAR = window.DDFurnVar, varOf = Object.fromEntries(FVAR.CATS.map((c) => [FVAR.BASE_OF[c], c]));
  const varRow = mk('div', 'eb-row eb-grp eb-var');
  let varOpen = '';
  const openVar = (type, btn) => {
    fcat.querySelectorAll('button.eb-has').forEach((b) => b.classList.toggle('eb-ok', b === btn && varOpen !== type));
    if (varOpen === type) { varOpen = ''; varRow.remove(); return; }
    varOpen = type; const cat = varOf[type];
    varRow.replaceChildren(mk('b', 'eb-gt', DDIcon.label('package', 'Variasi ' + FVAR.TITLES[cat].toLowerCase() + ' (' + FVAR.BY_CAT[cat].length + ')')), ...FVAR.BY_CAT[cat].map((t) => iconBtn(t, () => startPlace(t))));
    btn.closest('.eb-grp').after(varRow); if (fcat.classList.contains('open')) fillIcons();
  };
  // tangga dalam ruangan: satu tombol di katalog, 20 model di barisnya sendiri (dipasang di ruangan tempat pemain berdiri)
  const stairRow = mk('div', 'eb-row eb-grp eb-var');
  const stairBtn = () => {
    const St = window.DDStairs, b = mk('button', 'eb-fb eb-has', '', () => {
      const open = !stairRow.isConnected; b.classList.toggle('eb-ok', open);
      if (!open) { stairRow.remove(); return; }
      stairRow.replaceChildren(mk('b', 'eb-gt', DDIcon.label('arrow-up', 'Tangga (' + St.VARIANTS.length + ')')),
        ...St.VARIANTS.map((v, i) => (() => { const vb = mk('button', 'eb-fb', '', () => startStair(i)); vb.append(stairImg(i), document.createTextNode(v.name)); return vb; })()),
        mk('button', 'eb-fb', DDIcon.label('trash', 'Hapus tangga terpilih'), () => { if (selEnt && selEnt.stair) delSel(); else { ebSel.textContent = 'Klik tangganya dulu untuk memilih'; SFX.bump(); } }));
      b.closest('.eb-grp').after(stairRow); if (fcat.classList.contains('open')) fillIcons();
    });
    b.append(stairImg(0), document.createTextNode('Tangga'), mk('span', 'eb-n', String(St.VARIANTS.length))); b.title = 'Lihat model tangga (dipasang seperti furnitur, boleh lebih dari satu)';
    return b;
  };  FGROUPS.forEach(([title, list, ic]) => {
    const r = mk('div', 'eb-row eb-grp'); r.append(mk('b', 'eb-gt', DDIcon.label(ic, title)));
    list.forEach((t) => {
      if (t === 'tangga') { r.append(stairBtn()); return; }
      if (!varOf[t]) { r.append(iconBtn(t, () => startPlace(t))); return; }
      const b = iconBtn(t, () => openVar(t, b)); b.classList.add('eb-has'); b.title = 'Lihat variasi'; b.append(mk('span', 'eb-n', String(FVAR.BY_CAT[varOf[t]].length))); r.append(b);
    });
    fcat.append(r);
  });
  setCat(false);
  const phWrap = mk('div', 'eb-cat eb-ph'), phBtn = mk('button', '', '', () => setPh(!phWrap.classList.contains('open')));
  const setPh = (o) => { phWrap.classList.toggle('open', o); phBtn.replaceChildren(...DDIcon.label('image', o ? 'Tutup foto' : 'Foto di dinding'), DDIcon(o ? 'chevron-down' : 'chevron-up')); };
  setPh(false);
  const goneRow = mk('div', 'eb-row eb-grp');
  function goneSync() {
    goneRow.replaceChildren(mk('b', 'eb-gt', DDIcon.label('undo', 'Pasang lagi objek yang dihapus')),
      ...[...trash.values()].map((e) => mk('button', '', e.name, () => { restoreEnt(e); select(e); saveLayout(); SFX.click(); })));
    goneRow.style.display = trash.size ? '' : 'none';
  }
  goneSync();
  bar.append(
    mk('div', 'eb-top', '').appendChild(mk('b', '', DDIcon.label('wrench', 'Edit ruangan'))).parentNode,
    ebSel,
    fcat, phWrap, goneRow,
    (() => { const r = mk('div', 'eb-row'); r.append(catBtn, phBtn, mk('button', '', DDIcon.label('rotate-ccw', 'Putar (Q)'), () => rotSel(-1)), mk('button', '', DDIcon.label('rotate-cw', 'Putar (R)'), () => rotSel(1)), delBtn, mk('button', '', DDIcon.label('undo', 'Reset tata letak'), () => resetLayout()), mk('button', '', DDIcon.label('house', 'Rumah'), () => { cancelPlace(); hbar.classList.toggle('on'); }), mk('button', 'eb-ok', DDIcon.label('check', 'Selesai (Esc)'), () => stopEdit())); return r; })(),
    mk('div', 'eb-hint', 'Seret objek untuk memindahkan, termasuk tangga (boleh dipasang lebih dari satu; R/Q putar, Del hapus) (teks neon, layar lirik & cermin menempel di dinding) · barang di meja ikut saat meja dipindah · seret ruang kosong untuk melihat sekeliling · WASD jalan · K: pandangan orang pertama / kamera (seret: putar, scroll: zoom, WASD: geser, PgUp/PgDn: ganti lantai)'));
  document.body.append(bar);

  function select(e) {
    selEnt = e; selHelper.visible = !!e; selHelper.material.color.setHex(0xf472b6);
    ebSel.textContent = e ? 'Terpilih: ' + e.name : 'Klik objek untuk memilih';
    delBtn.disabled = !e; idleDrawn = false;
  }
  function rotSel(d) {
    if (place && place.stair) { place.stair.rot = window.DDStairs.turn(place.stair.rot + d * (Math.PI / 2)); aimStair(place.stair.x, place.stair.z); SFX.click(); return; }
    if (selEnt && selEnt.stair) { rotStair(selEnt, d); return; }
    if (!selEnt || selEnt.wall) return; const e = selEnt, g = e.g;
    moveEnt(e, g.position.x, g.position.z, g.rotation.y + d * STEP); saveLayout(); SFX.click();
  }
  // pintu bawaan tidak dibuang dari daftar, hanya ditandai hilang di data rumah agar bisa dipasang lagi
  function setDoorGone(e, gone) {
    if (e.link) { const r = rooms.find((q) => q.id === e.id.slice(3)); if (r) r.noDoor = gone || undefined; } else hs.noFront = gone;
  }
  function restoreDoors() {
    hs.noFront = false; rooms.forEach((r) => { delete r.noDoor; }); rebuildHouse(); saveHouse(); idleDrawn = false; SFX.toggle();
  }
  function delSel() {
    if (place) { cancelPlace(); return; }
    const e = selEnt; if (e && e.stair) { removeStair(e); return; }
    if (!e) return;
    select(null);
    if (e.added) { removeEnt(e); if (e.hole) rebuildHouse(); saveLayout(); } else if (e.door) { setDoorGone(e, true); rebuildHouse(); saveHouse(); } else { trashEnt(e); saveLayout(); }
    SFX.close(); idleDrawn = false;
  }
  const addedCount = () => ents.filter((e) => e.added).length + (delivery ? delivery.records().length : 0);
  // barang baru tidak langsung muncul: diambil lagi dari ruangan lalu diantar tukang (delivery.js)
  function orderEnt(e) {
    const g = e.g, x = g.position.x, z = g.position.z;
    const rec = { id: e.id, type: e.type, c: e.c, p: [x, z, g.rotation.y, e.wall ? g.position.y : e.sup] };
    if (e.base) rec.p.push(e.base);
    const size = new T.Box3().setFromObject(g).getSize(new T.Vector3()), name = e.name, hole = e.hole;
    removeEnt(e); if (hole) rebuildHouse();
    delivery.order({
      kind: 'box', label: name, rec, x, z, hw: Math.max(0.15, size.x / 2), hd: Math.max(0.15, size.z / 2), h: Math.max(0.3, Math.min(2.2, size.y)),
      arrive() {
        applyLayout({ add: [rec] });
        const n = ents.find((o) => o.id === rec.id);
        // penopang dihitung ulang: meja di bawahnya bisa saja sudah dipindah selagi diantar
        if (n && !n.wall && !n.table && !n.flat) moveEnt(n, rec.p[0], rec.p[1], rec.p[2]);
        saveLayout(); note(name + ' sudah diantar');
      },
    });
    note('Tukang sedang mengantar ' + name);
  }
  function resetLayout(silent) {
    if (silent !== true && !confirm('Kembalikan semua objek ke posisi awal dan hapus furnitur tambahan?')) return;
    cancelPlace(); delivery.cancel((o) => o.kind === 'box');
    select(null); ents.filter((e) => e.added).forEach(removeEnt); restoreAll();
    ents.forEach((e) => { setSup(e, e.home.sup); setPose(e, e.home.x, e.home.z, e.home.rot, null); if (e.wall) { e.g.position.y = e.home.y; clampWall(e); } });
    applyLayout(seedLayout(null).d); saveLayout(); idleDrawn = false; SFX.toggle();
  }
  async function startEdit() {
    if (editing || flat || visiting) return;
    if (mode === 'open') await closeItem();
    if (mode !== 'free' || flat) return;
    if (document.pointerLockElement) document.exitPointerLock();
    editing = true; keys.clear(); setHover(null); hint.style.opacity = 0; bar.classList.add('on'); canvas.classList.add('edit'); SFX.open(); fillIcons(); lampMarks(true);
  }
  function stopEdit() {
    if (!editing) return;
    editing = false; lampMarks(false); cancelPlace(); if (PH.placing) endPlace(null); egrab = null; select(null); bar.classList.remove('on'); hbar.classList.remove('on'); canvas.classList.remove('edit', 'hot', 'drag'); hint.style.opacity = 1; saveLayout(); SFX.close();
    if (!visiting && dishes.unsupported((at) => ents.some((t) => t.table && inTable(t, at.x, at.z) && Math.abs(t.table.h - at.y) < 0.08))) dishChanged();
    if (!visiting) books.unsupported((at) => ents.some((t) => t.table && inTable(t, at.x, at.z) && Math.abs(t.table.h - at.y) < 0.08));
    bookSync();
  }
  window.DDRoom.edit = { mountPhotos(el) { phWrap.append(el); }, start: startEdit, stop: stopEdit, reset: resetLayout, get active() { return editing; } };

  /* HUD rumah: tambah ruangan, atap, dinding luar, jendela & pintu */
  const hbar = mk('div', 'editbar hbar'), hmsg = mk('span', 'eb-sel', '');
  const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
  const sel = (opts, val, fn) => {
    const s = document.createElement('select'); opts.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; s.append(o); });
    s.value = val; s.addEventListener('change', () => { fn(s.value); s.blur(); }); return s;
  };
  const col = (val, fn) => { const i = document.createElement('input'); i.type = 'color'; i.value = hex(val); i.addEventListener('input', () => fn(parseInt(i.value.slice(1), 16))); return i; };
  const lbl = (t, ...n) => { const l = document.createElement('label'); l.append(t, ...n); return l; };
  const hRoomLbl = mk('span', 'eb-sel', '');
  const seg = (opts, get, set) => {
    const d = mk('div', 'eb-seg'), bs = opts.map(([v, l]) => mk('button', '', l, () => { set(v); d.sync(); }));
    d.sync = () => bs.forEach((b, i) => b.classList.toggle('on', opts[i][0] === get()));
    d.append(...bs); d.sync(); return d;
  };
  const wcIn = col(0x3a4466, (c) => { const r = roomAt(p.x, p.z); if (r.main) return; r.wc = c; r.wm.color.setHex(c); idleDrawn = false; saveHouse(); });
  const fcIn = col(0xffffff, (c) => { const r = roomAt(p.x, p.z); if (r.main) return; r.fc = c; r.fm.color.setHex(c); idleDrawn = false; saveHouse(); });
  let hRoom = null;
  const htTxt = mk('span', 'eb-sel', ''), htIn = document.createElement('input');
  Object.assign(htIn, { type: 'range', step: 0.5, max: 10 });
  htIn.addEventListener('input', () => {
    const r = roomAt(p.x, p.z), err = setRoomH(r, +htIn.value);
    hmsg.textContent = err; hRoom = null; hRefresh();
  });
  htIn.addEventListener('change', () => htIn.blur());
  function hRefresh() {
    const r = roomAt(p.x, p.z);
    if (hRoom !== r) {
      hRoom = r; hRoomLbl.textContent = 'Kamu di: ' + r.name + ' (' + (r.x1 - r.x0) + '×' + (r.z1 - r.z0) + ', tinggi ' + r.h + ')'; wcIn.disabled = fcIn.disabled = r.main; if (!r.main) { wcIn.value = hex(r.wc); fcIn.value = hex(r.fc); }
      htIn.min = r.main ? 4 : 2.5; htIn.value = r.h; htTxt.textContent = r.h + ' m';
    }
  }
  const hrow = (...n) => { const r = mk('div', 'eb-row'); r.append(...n); return r; };
  // gaya atap seluruh rumah menimpa atap hasil desain per ruangan
  const hset = (k, v) => {
    hs[k] = v;
    if (k === 'roof' || k === 'roofC') rooms.forEach((r) => { delete r.roof; if (k === 'roof' && v !== 'datar' && !rooms.some((o) => o.on === r.id)) delete r.stairs; });
    applyStyle(); rebuildHouse(); saveHouse();
  };
  const hsIn = {
    door: sel([[window.DDDoors.MIXED, 'Campuran (bawaan)'], ...window.DDDoors.STYLES.map(([v, l]) => [v, l])], hs.door, (v) => hset('door', v)),
    roof: seg([['pelana', DDIcon.label('house', 'Pelana')], ['limas', DDIcon.label('pyramid', 'Limas')], ['datar', DDIcon.label('minus', 'Datar')], ['tanpa', DDIcon.label('x', 'Tanpa')]], () => hs.roof, (v) => hset('roof', v)), roofC: col(hs.roofC, (c) => hset('roofC', c)),
    wall: sel([['bata', 'Bata'], ['kayu', 'Kayu'], ['beton', 'Beton'], ['polos', 'Polos']], hs.wall, (v) => hset('wall', v)), wallC: col(hs.wallC, (c) => hset('wallC', c)), frame: col(hs.frame, (c) => hset('frame', c)),
  };
  const hSync = () => { Object.keys(hsIn).forEach((k) => { if (hsIn[k].sync) hsIn[k].sync(); else hsIn[k].value = typeof hs[k] === 'number' ? hex(hs[k]) : hs[k]; }); };
  const addHole = startPlace;
  const DEF_HS = { ...hs };
  // kembalikan rumah ke bawaan: ruangan, tinggi, gaya atap/dinding, jendela/pintu, dan perabot
  function resetHouse() {
    if (!confirm('Reset rumah ke bawaan? Ruangan tambahan, tinggi, gaya atap/dinding, jendela/pintu dan semua perabot akan dikembalikan.')) return;
    select(null);
    delivery.cancel();
    Object.assign(hs, DEF_HS);
    rooms.filter((r) => !r.main).forEach(dropRoomObjs); rooms.length = 1;
    delete rooms[0].roof; delete rooms[0].stairs; delete rooms[0].istairs; delete rooms[0].ws; delete rooms[0].floor;
    DEF_ROOMS.forEach((o) => mkRoom({ ...o, link: o.link && { ...o.link } }));
    window.DDRoom.height(5);
    applyStyle(); hSync(); hRoom = null;
    resetLayout(true); rebuildHouse(); const du = defUpper(); saveHouse();
    dispatchEvent(new CustomEvent('dd:house-reset'));
    hmsg.textContent = du ? 'Rumah dikembalikan, tapi lantai 2 gagal dibuat: ' + du : 'Rumah dikembalikan ke bawaan'; SFX.toggle();
  }
  hbar.append(
    mk('div', 'eb-top', '').appendChild(mk('b', '', DDIcon.label('house', 'Atur rumah'))).parentNode, hmsg, hRoomLbl,
    hrow(mk('b', 'eb-gt', DDIcon.label('plus', 'Bangun ruangan & atap')), mk('button', 'eb-ok', DDIcon.label('house', 'Mode bangun (X)'), () => startBuild())),
    hrow(lbl('Tinggi ruangan ini ', htIn), htTxt),
    hrow(lbl('Dinding dalam ', wcIn), lbl('Lantai ', fcIn), mk('button', '', DDIcon.label('trash', 'Hapus ruangan ini'), () => { const r = roomAt(p.x, p.z); if (r.main) { hmsg.textContent = 'Ruang tamu tidak bisa dihapus'; SFX.bump(); } else { removeRoom(r.id); hmsg.textContent = ''; SFX.close(); } })),
    hrow(mk('b', 'eb-gt', DDIcon.label('house', 'Atap')), hsIn.roof, hsIn.roofC),
    hrow(lbl('Dinding luar ', hsIn.wall), hsIn.wallC, lbl('Bingkai ', hsIn.frame)),
    hrow(lbl('Model pintu rumah ', hsIn.door), mk('button', '', DDIcon.label('undo', 'Pasang lagi pintu yang dihapus'), () => restoreDoors())),
    hrow(mk('b', 'eb-gt', DDIcon.label('house', 'Pintu')), ...doorTypes.map((t) => iconBtn(t, () => addHole(t)))),
    hrow(mk('button', '', DDIcon.label('undo', 'Reset rumah'), () => resetHouse()), mk('button', 'eb-ok', DDIcon.label('check', 'Tutup'), () => hbar.classList.remove('on'))),
    mk('div', 'eb-hint', 'Pintu: klik tombolnya, gerakkan mouse ke dinding, lalu klik untuk memasang (klik kanan/Esc batal) · seret untuk menggeser · jendela ada di katalog furnitur · atap & dinding luar berlaku untuk seluruh rumah · jalan keluar lewat pintu'));
  document.body.append(hbar);
  new MutationObserver(() => { if (hbar.classList.contains('on')) { hRoom = null; hSync(); hRefresh(); } }).observe(hbar, { attributes: true, attributeFilter: ['class'] });
  // wallpaper dinding dalam tiap ruangan (ruang utama tetap lewat DDRoom.set)
  window.DDRoom.walls = {
    list: () => rooms.filter((r) => !r.main && !r.open).map((r) => ({ id: r.id, name: r.name, ws: r.ws || {} })),
    set(id, sides, cfg) {
      const r = rooms.find((q) => q.id === id); if (!r || r.main || r.open || visiting) return;
      const ss = sides.filter((s) => SIDES.includes(s)), clean = cfg && cleanWs(Object.fromEntries(ss.map((s) => [s, cfg])));
      if (cfg && !clean) return;
      r.ws = r.ws || {}; let need = false;
      ss.forEach((s) => { const had = !!r.ws[s]; if (clean) r.ws[s] = { ...clean[s] }; else delete r.ws[s]; if (had !== !!clean) need = true; });
      if (!Object.keys(r.ws).length) delete r.ws;
      if (need) rebuildHouse();
      else ss.forEach((s) => { if (r.wsm && r.wsm[s] && r.ws && r.ws[s]) { const W = wallInfo(r, s); wallApply(r, s, r.wsm[s], W.hi - W.lo, true); } });
      saveHouse(); idleDrawn = false;
    },
    refresh() { rebuildHouse(); },
  };
  window.DDRoom.house = { async open() { await startEdit(); if (editing) hbar.classList.add('on'); }, close() { hbar.classList.remove('on'); } };
  // rumah baru (belum pernah disimpan) sudah berlantai dua: lantai atas + tangga dalam di ruang utama, dipasang setelah rumah dan tata letak termuat
  const defUp = { house: false, layout: false, fresh: false };
  const DEF_IST = 0;
  // perabot lantai bawah yang menimpa tangga baru (atau jalan naiknya) digeser ke tempat kosong terdekat di ruangan yang sama
  function clearStairSpot(r) {
    const Hs = window.DDStairs.holesOf(r).map((h) => ({ x0: h.x0 - 0.35, x1: h.x1 + 0.35, z0: h.z0 - 0.35, z1: h.z1 + 0.35 }));
    const sz = (e, rot) => { const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)); return [c * e.ext.hx + s * e.ext.hz, s * e.ext.hx + c * e.ext.hz]; };
    const cen = (e) => { const [ox, oz] = toWorld(e.cl[0], e.cl[1], e.g.rotation.y); return [e.g.position.x + ox, e.g.position.z + oz]; };
    const box = (e, x, z) => { const [ex, ez] = sz(e, e.g.rotation.y); return { x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez }; };
    const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
    const low = ents.filter((e) => !e.wall && !e.door && !e.outdoor && !e.stair && !e.link && !e.ghost && !e.base && e.ext && e.cl && inR(r, e.g.position.x, e.g.position.z));
    const fixed = solids.map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1 }));
    low.filter((e) => !e.flat).forEach((e) => { if (!Hs.some((h) => hit(h, box(e, ...cen(e))))) fixed.push(box(e, ...cen(e))); });
    low.filter((e) => !e.flat && Hs.some((h) => hit(h, box(e, ...cen(e))))).forEach((e) => {
      const [cx, cz] = cen(e), [ex, ez] = sz(e, e.g.rotation.y); let best = null;
      for (let x = r.x0 + 0.15 + ex; x <= r.x1 - 0.15 - ex; x += 0.2) for (let z = r.z0 + 0.15 + ez; z <= r.z1 - 0.15 - ez; z += 0.2) {
        const b = { x0: x - ex - 0.15, x1: x + ex + 0.15, z0: z - ez - 0.15, z1: z + ez + 0.15 };
        if (Hs.some((h) => hit(h, b)) || fixed.some((o) => hit(o, b))) continue;
        const d = (x - cx) ** 2 + (z - cz) ** 2; if (!best || d < best.d) best = { x, z, d };
      }
      if (!best) return;
      moveEnt(e, e.g.position.x + best.x - cx, e.g.position.z + best.z - cz, e.g.rotation.y); fixed.push(box(e, best.x, best.z));
    });
  }
  // lantai 2 bawaan: ruang santai (tangga) + studio musik + kamar utama + perpustakaan + gym, lengkap dengan furnitur bertema
  function defUpperThemed(B, r) {
    const Th = window.DDThemes, main = Th.ROOMS[0];
    if (r.x0 !== -8 || r.x1 !== 8 || r.z0 !== -6 || r.z1 !== 6) return false;
    const holes = { ...HOLES }; ['w', 's', 'n'].forEach((s) => { holes[r.id + s] = [{ a: -1e9, b: 1e9 }]; });
    const avoid = solids.filter((q) => q[1] > r.x0 && q[0] < r.x1 && q[3] > r.z0 && q[2] < r.z1).map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1 }));
    const order = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 0, 1, 2, 3, 4, 5, 6, 7, 8];
    let f = null;
    for (const av of [avoid, []]) { for (const v of order) { const t = B.addIndoor(r, rooms, v, holes, av); if (!t.err && t.ist.rot === -Math.PI / 2) { f = t; break; } } if (f) break; }
    if (!f) return false;
    r.istairs = [f.ist]; clearStairSpot(r);
    const ids = {};
    Th.ROOMS.forEach((d) => {
      ids[d.key] = roomId();
      mkRoom({ id: ids[d.key], name: d.name, x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1, h: f.h, on: r.id, ind: true, wc: d.wc, fc: d.fc, floor: d.floor, link: d.link && { a: ids[d.link.a], side: d.link.side, c: d.link.c } });
    });
    rebuildHouse();
    const y0 = (rooms.find((o) => o.id === ids[main.key]) || {}).y0 || r.h + 0.29;
    const put = (type, x, z, rot, n) => { const e = spawnAt({ type, id: 'w2' + type + n, p: [x, z, rot, 0, y0] }); if (e) setPose(e, x, z, rot, null); };
    let n = 0;
    Th.WINDOWS.forEach(([key, t, x, z, rot]) => {
      const ry = (rooms.find((o) => o.id === ids[key]) || {}).y0 || y0, e = spawnAt({ type: t, id: 'w2' + t + n++, p: [x, z, rot, ry + FURN[t].hole.y, 0] });
      if (e) setPose(e, x, z, rot, null);
    });
    rebuildHouse();
    Th.LOUNGE.forEach(([t, x, z, rot]) => put(t, x, z, rot, n++));
    Th.ROOMS.forEach((d) => { put('lampuplafon', d.key === 'santai' ? 4.5 : (d.x0 + d.x1) / 2, (d.z0 + d.z1) / 2, 0, n++); (Th.LAYOUT[d.key] || []).forEach(([t, x, z, rot]) => put(t, x, z, rot, n++)); });
    saveLayout(); return true;
  }
  function defUpper() {
    const B = window.DDBuild, r = rooms[0];
    if (rooms.some((o) => o.on === r.id)) return;
    if (defUpperThemed(B, r)) { saveHouse(); idleDrawn = false; return; }
    const avoid = solids.filter((q) => q[1] > r.x0 && q[0] < r.x1 && q[3] > r.z0 && q[2] < r.z1).map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1 }));
    let f = { err: 1 };
    for (const av of [avoid, []]) for (let v = DEF_IST; v < 20 && f.err; v++) f = B.addIndoor(r, rooms, v, HOLES, av);
    if (f.err) return f.err;
    r.istairs = [f.ist]; clearStairSpot(r);
    mkRoom({ id: roomId(), name: 'Lantai 2', ...f.rect, h: f.h, on: r.id, ind: true, noDoor: true, wc: r.wc, fc: r.fc, floor: 'kayu' });
    rebuildHouse(); saveHouse(); idleDrawn = false;
  }
  const defUpTry = () => { if (defUp.house && defUp.layout && defUp.fresh) { defUp.fresh = false; defUpper(); } };
  if (store) store.get(HKEY).then((r) => { if (r[HKEY]) loadHouse(r[HKEY]); else defUp.fresh = true; defUp.house = true; defUpTry(); }).catch(() => { defUp.house = true; });

  builder = window.DDBuild.create({
    T, scene, rooms, note, sfx: SFX, check: checkRect, build: buildRoom, roofHere, heightHere, floorHere: addFloorHere,
    player: () => ({ x: p.x, z: p.z, fy: p.fy, ey: p.ey, yaw: p.yaw, pitch: p.pitch }),
    aim: () => {
      if (!bcam.on) return null;
      const pt = planePt(mouse.x, mouse.y, 0);
      return pt ? { x: pt.x, z: pt.z, d: Math.hypot(pt.x - camera.position.x, pt.z - camera.position.z) } : { x: bcam.tx, z: bcam.tz, d: bcam.dist };
    },
    parts: (id) => { const o = PARTS[id], r = rooms.find((q) => q.id === id), d = linkDoors.get(id); return o && r ? { floor: r.fl, walls: o.walls, roof: o.roof, doors: d ? [d.g] : [] } : null; },
    changed: () => { idleDrawn = false; },
    hire: (rect, h, start, cancel) => {
      let id = null;
      delivery.order({
        kind: 'build', label: 'bahan bangunan', x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2, hw: (rect.x1 - rect.x0) / 2, hd: (rect.z1 - rect.z0) / 2, h, cancel,
        arrive() {
          const res = start();
          if (!res.error) { id = res.id; return ''; }
          note(res.error);
          if (res.error.startsWith('Mundur')) return 'retry';
          cancel(); return '';
        },
        working: () => !!id && builder.building === id,
      });
      note('Tukang sedang membawa bahan bangunan');
    },
  });
  // tukang: avatar dengan rompi oranye & helm kuning
  const COURIER = { top: '#f97316', bottom: '#1e3a8a', hatS: 'bisbol', hatC: '#facc15', hair: 'cepak', shoes: 'boots' };
  delivery = window.DDDelivery.create({
    T, scene, sfx: SFX, eye: EYE, gate: { x: GX, z: FZ + 2.5 }, changed: () => { idleDrawn = false; },
    blocked: (x, z) => blocked(x, z, true),
    make() {
      const g = new T.Group(), parts = { head: null, torso: null, arms: [], legs: [], skirt: null };
      buildAvatar(g, parts, window.DDAvatar.norm(COURIER)); scene.add(g); return { g, parts };
    },
    pose: (w, x, z, yaw, moving, bob) => poseAv(w.g, w.parts, x, z, yaw, 0, EYE, false, moving ? 1 : 0, bob, null),
    // pintu tertutup dibuka tukang saat lewat
    door: (x, z) => DOORS.forEach((d) => { if (d.e && !d.e.dOpen && Math.hypot(x - (d.x0 + d.x1) / 2, z - (d.z0 + d.z1) / 2) < 1.4) { d.e.dOpen = 1; SFX.open(); } }),
  });
  const canBuild = () => mode === 'free' && !flat && !inL && !visiting && !pedit;
  function startBuild() {
    if (!canBuild()) return;
    stopEdit(); endAct(true); DDRc.builder.stop(); builder.start();
  }
  function camOn() {
    if (bcam.on || p.sit || !(editing || builder.active) || mode !== 'free') return;
    bcam.saved = { x: p.x, z: p.z, up: p.up, uy: p.uy, fy: p.fy, yaw: p.yaw, pitch: p.pitch };
    bcam.yaw = p.yaw; bcam.up = p.up || null; bcam.pitch = 0.9; bcam.dist = Math.max(bcam.dist, 6);
    bcam.tx = clamp(p.x - Math.sin(p.yaw) * 3, -24, 24); bcam.tz = clamp(p.z - Math.cos(p.yaw) * 3, -24, 24);
    bcam.on = true; p.vx = p.vz = 0; keys.clear(); if (document.pointerLockElement) document.exitPointerLock();
    note('Mode kamera · K: kembali ke orang pertama · PgUp/PgDn: ganti lantai'); idleDrawn = false;
  }
  function camOff() {
    if (!bcam.on) return;
    bcam.on = false; Object.assign(p, bcam.saved); bcam.saved = null; keys.clear(); p.vx = p.vz = 0; viewSig = undefined; idleDrawn = false;
  }
  function camLevel(dir) {
    const L = window.DDBuild.camLevels(rooms), y = upY(bcam.up), i = Math.max(0, L.findIndex((l) => Math.abs(l.y - y) < 0.05)), j = clamp(i + dir, 0, L.length - 1);
    if (j === i) { note(L.length === 1 ? 'Belum ada lantai atas' : 'Lantai ' + (i + 1) + ' (paling ' + (dir > 0 ? 'atas' : 'bawah') + ')'); return; }
    bcam.up = L[j].up; note('Lantai ' + (j + 1) + ' dari ' + L.length); idleDrawn = false;
  }
  addEventListener('keydown', (e) => {
    if (!(editing || builder.active) || mode !== 'free' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'k') { if (!e.repeat) { if (bcam.on) camOff(); else camOn(); } }
    else if (bcam.on && (k === 'pageup' || k === 'pagedown')) { if (!e.repeat) camLevel(k === 'pageup' ? 1 : -1); }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // tombol mode bangun didahulukan dari pintasan lain (Enter, X, [ ], dst.)
  addEventListener('keydown', (e) => {
    if (e.repeat && e.key === 'Enter') return;
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    if (builder.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  // klik kiri ditaruh saat dilepas (lihat pointerup utama), supaya seret tetap bisa untuk menoleh
  canvas.addEventListener('pointerdown', (e) => {
    if (!DDRc.builder.active || e.button !== 2) return;
    e.stopImmediatePropagation(); DDRc.builder.undo();
  }, true);
  canvas.addEventListener('pointerdown', (e) => {
    if (!builder.active || !(locked || TOUCH || bcam.on) || (bcam.on && e.button !== 2)) return;
    e.stopImmediatePropagation();
    if (e.button === 2) builder.cancel(); else if (e.button === 0) builder.click();
  }, true);
  addEventListener('wheel', (e) => { if (!bcam.on || e.target.closest('.editbar')) { if (builder.active && !e.target.closest('.editbar')) builder.wheel(e.deltaY); } else bcam.dist = clamp(bcam.dist * (e.deltaY < 0 ? 0.88 : 1.14), 3, 45); }, { passive: true });

  /* ---------- kunjungi rumah teman: rumah sendiri diganti sementara dengan rumah tuan rumah ---------- */
  let ownHome = null;
  const defHouse = () => ({ v: 4, hs: { ...DEF_HS }, rooms: DEF_ROOMS.map((o) => ({ ...o, link: o.link && { ...o.link } })) });
  function swapHouse(layout, house) {
    select(null);
    ents.filter((e) => e.added).forEach(removeEnt); restoreAll();
    ents.forEach((e) => { setSup(e, e.home.sup); setPose(e, e.home.x, e.home.z, e.home.rot, null); if (e.wall) { e.g.position.y = e.home.y; clampWall(e); } });
    Object.assign(hs, DEF_HS); loadHouse(house && house.v === 4 ? house : defHouse());
    applyLayout(seedLayout(layout || null).d);
  }
  function landAtGate() { p.x = GX; p.z = FZ - 1.6; p.yaw = 0; p.pitch = -0.05; p.sit = null; tw = null; p.vx = p.vz = 0; keys.clear(); idleDrawn = false; }
  function visitEnter(o) {
    if (editing) stopEdit();
    if (pcat) stopPlayerEdit();
    if (!visiting) {
      delivery.flush();
      clearTimeout(saveT);
      ownHome = { layout: snapshot(), house: houseData() };
      if (store) Promise.resolve(store.set({ [LKEY]: ownHome.layout, [HKEY]: ownHome.house })).catch(() => {});
    }
    if (mode === 'open' && cur && !DEVLOCK.has(cur)) closeItem();
    wall.close();
    visiting = true;
    swapHouse(o.layout, o.house); tvOff(true); landAtGate(); dishSync();
  }
  function visitExit() {
    if (!visiting) return;
    cat.setGuest(null);
    swapHouse(ownHome.layout, ownHome.house); ownHome = null; visiting = false; tvOff(true); landAtGate(); if (pcRemote) pcRemote(null);
    dishes.dropGuest(); dishSync();
  }
  window.DDRoom.visit = {
    // null selagi barang diseret, supaya tamu baru melihatnya setelah diletakkan
    data: () => (visiting || (egrab && egrab.moved) ? null : { layout: snapshot(true), house: houseData() }),
    // tamu: tuan rumah mengubah tata letak selagi kita di dalam
    update(layout, house) { if (visiting) { swapHouse(layout, house); idleDrawn = false; } },
  };

  /* ---------- kebutuhan ala The Sims ---------- */
  const NEEDS = {
    hunger: ['drumstick', 'Lapar', 2400], thirst: ['drop', 'Haus', 1500], energy: ['bolt', 'Energi', 3600],
    bladder: ['toilet', 'Toilet', 1800], hygiene: ['shower', 'Mandi', 3000],
  };
  const USES = {
    kulkas: { label: 'Ambil camilan', sec: 3, fx: { hunger: 0.35, thirst: 0.2 }, sfx: 'click', snd: [[2.0, 'munch']], anc: [0, 0.8, 0] },
    kompor: { label: 'Masak', sec: 5, fx: {}, serve: ['masak', { hunger: 1 }], sfx: 'click', snd: [[0.8, 'pour'], [2.4, 'pour'], [4.2, 'click']], anc: [0, 0.8, 0] },
    piring: { label: 'Cuci piring', sec: 4, fx: { hygiene: 0.05 }, sfx: 'pour', snd: [[1.4, 'pour'], [2.8, 'pour']], anc: [0, 0.7, 0] },
    makan: { label: 'Makan', sec: 2.4, fx: {}, snd: [[0.72, 'clink'], [1.65, 'munch']] },
    ngopi: { label: 'Minum', sec: 2.4, fx: {}, snd: [[1.15, 'gulp'], [2.1, 'clink']] },
    galon: { label: 'Minum air galon', sec: 3, fx: { thirst: 1 }, sfx: 'pour', snd: [[1.9, 'gulp']], anc: [0, 0.65, 0] },
    kasur: { label: 'Tidur', sec: 8, fx: { energy: 1, hunger: -0.1, thirst: -0.1 }, sfx: 'click', dark: true, anc: [0, -0.55, Math.PI, true] },
    toilet: { label: 'Buang air', sec: 4, fx: { bladder: 1 }, sfx: 'click', snd: [[3.2, 'pour']], anc: [0, 0.03, Math.PI, true] },
    shower: { label: 'Mandi', sec: 6, fx: { hygiene: 1 }, sfx: 'pour', snd: [[2.5, 'pour'], [4.5, 'pour']], anc: [0, 0, 0, true] },
    cuci: { label: 'Cuci tangan', sec: 3, fx: { hygiene: 0.15 }, sfx: 'pour', snd: [[2.2, 'pour']], anc: [0, 0.7, 0] },
    seduh: { label: 'Seduh kopi', sec: 5, fx: {}, serve: ['kopi', { energy: 0.45, thirst: 0.25, bladder: -0.12 }], sfx: 'click', snd: [[0.6, 'brew']], anc: [0, 0.75, 0] },
    akuarium: { label: 'Beri makan ikan', sec: 3, fx: {}, sfx: 'click', snd: [[1, 'pour']], anc: [0, 0.75, 0] },
    tv: { label: 'Atur TV (YouTube)', sec: 6, fx: {}, sfx: 'click' },
    catur: { label: 'Main catur (2 pemain)' },
    biliar: { label: 'Main biliar' },
    pingpong: { label: 'Main tenis meja' },
    kolam: { label: 'Mancing' },
    kebun: { label: 'Berkebun' },
    karambol: { label: 'Main karambol' },
    ulartangga: { label: 'Main ular tangga' },
    kartu: { label: 'Main kartu warna' },
    ludo: { label: 'Main ludo' },
    mahjong: { label: 'Main mahjong' },
    poker: { label: 'Main poker' },
    domino: { label: 'Main domino' },
    rcpos: { label: 'Balapan RC / bangun arena' },
    perpus: { label: 'Buka perpustakaan' },
    kalender: { label: 'Buka kalender' },
    catatan: { label: 'Baca / tulis catatan' },
    kanban: { label: 'Buka papan kanban' },
    github: { label: 'Buka papan GitHub' },
    piano: { label: 'Main piano' },
    drum: { label: 'Main drum' },
    gitar: { label: 'Main gitar' },
    loker: { label: 'Ganti baju' },
    // studio musik
    amp: { label: 'Setel amplifier', sec: 4, fx: {}, sfx: 'click', snd: [[1, 'riff'], [2.6, 'riff']], anc: [0, 0.7, 0] },
    mixing: { label: 'Atur mixing', sec: 5, fx: {}, sfx: 'click', snd: [[1, 'nada'], [3, 'riff']], anc: [0, 0.7, 0] },
    speaker: { label: 'Tes speaker', sec: 3, fx: {}, sfx: 'click', snd: [[0.8, 'nada']], anc: [0, 0.7, 0] },
    mic: { label: 'Bernyanyi', sec: 5, fx: { thirst: -0.05 }, snd: [[0.6, 'nyanyi'], [2.8, 'nyanyi']], anc: [0, 0.6, 0] },
    panel: { label: 'Tes gema ruangan', sec: 3, fx: {}, snd: [[0.6, 'gema'], [1.8, 'gema']], anc: [0, 0.6, 0] },
    bilik: { label: 'Rekam vokal', sec: 7, fx: { thirst: -0.06 }, sfx: 'click', snd: [[1, 'nyanyi'], [3.2, 'nyanyi'], [5.6, 'click']], anc: [0, 0, Math.PI, true] },
    lesehan: { label: 'Duduk lesehan', sec: 6, fx: { energy: 0.08 }, anc: [0, 0, 0, true] },
    // gym
    treadmill: { label: 'Lari di treadmill', sec: 7, fx: { energy: -0.14, thirst: -0.16, hunger: -0.08, hygiene: -0.12 }, sfx: 'click', snd: [[1.5, 'engah'], [3.5, 'engah'], [5.5, 'engah']], anc: [0, 0.15, 0, true] },
    sepeda: { label: 'Gowes sepeda statis', sec: 7, fx: { energy: -0.1, thirst: -0.12, hunger: -0.06, hygiene: -0.09 }, sfx: 'click', snd: [[1, 'kayuh'], [2.4, 'kayuh'], [3.8, 'engah'], [5.2, 'kayuh']], anc: [0, 0.15, 0, true] },
    bench: { label: 'Bench press', sec: 7, fx: { energy: -0.13, thirst: -0.08, hunger: -0.08, hygiene: -0.08 }, snd: [[1, 'besi'], [3.4, 'engah'], [5.8, 'besi']], anc: [0, -0.45, Math.PI, true] },
    dumbbell: { label: 'Angkat dumbbell', sec: 6, fx: { energy: -0.08, thirst: -0.06, hunger: -0.05, hygiene: -0.06 }, snd: [[0.5, 'besi'], [2.5, 'engah'], [5.4, 'besi']], anc: [0, 0.65, 0] },
    squat: { label: 'Squat', sec: 7, fx: { energy: -0.13, thirst: -0.09, hunger: -0.08, hygiene: -0.09 }, snd: [[0.6, 'besi'], [2.6, 'engah'], [4.6, 'engah'], [6.4, 'besi']], anc: [0, 0, 0, true] },
    kettlebell: { label: 'Ayun kettlebell', sec: 6, fx: { energy: -0.1, thirst: -0.08, hunger: -0.05, hygiene: -0.07 }, snd: [[1.2, 'engah'], [3.3, 'engah'], [5.4, 'besi']], anc: [0, 0.65, 0] },
    tinju: { label: 'Pukul samsak', sec: 6, fx: { energy: -0.1, thirst: -0.09, hunger: -0.05, hygiene: -0.08 }, snd: [[0.7, 'pukul'], [1.15, 'pukul'], [2, 'pukul'], [2.9, 'pukul'], [3.35, 'pukul'], [4.2, 'pukul'], [5, 'engah']], anc: [0, 0.75, 0] },
    plyo: { label: 'Lompat kotak', sec: 6, fx: { energy: -0.1, thirst: -0.08, hunger: -0.05, hygiene: -0.07 }, snd: [[0.75, 'pukul'], [2.25, 'pukul'], [3.75, 'pukul'], [5, 'engah']], anc: [0, 0.65, 0] },
    dayung: { label: 'Mendayung', sec: 7, fx: { energy: -0.12, thirst: -0.12, hunger: -0.07, hygiene: -0.1 }, snd: [[1, 'kayuh'], [3.1, 'kayuh'], [4.2, 'engah'], [5.2, 'kayuh']], anc: [0, 0.25, 0, true] },
    yoga: { label: 'Yoga', sec: 6, fx: { energy: 0.08, hygiene: -0.02 }, snd: [[1.2, 'engah'], [4, 'engah']], anc: [0, 0.3, 0, true] },
    bolasenam: { label: 'Senam bola', sec: 5, fx: { energy: -0.04, thirst: -0.03, hygiene: -0.02 }, snd: [[1.5, 'engah'], [3.5, 'engah']], anc: [0, 0, 0, true] },
    handuk: { label: 'Lap keringat', sec: 3, fx: { hygiene: 0.12 }, sfx: 'click', anc: [0, 0.55, 0] },
    flex: { label: 'Pose di cermin', sec: 4, fx: {}, snd: [[1.2, 'engah']], anc: [0, 0.9, 0] },
    arcade: { label: 'Main arcade' },
    jamfokus: { label: 'Atur Mode Fokus' },
    cuaca: { label: 'Buka stasiun cuaca' },
    sholat: { label: 'Lihat jadwal sholat' },
    robot: { label: 'Tanya robot' },
  };
  const PKEY = 'pneeds', needs = {};
  Object.keys(NEEDS).forEach((k) => { needs[k] = 0.7 + Math.random() * 0.2; });
  const nbar = document.createElement('div'); nbar.className = 'needs';
  const moodEl = document.createElement('div'); moodEl.className = 'nhead'; nbar.append(moodEl);
  const nrows = {};
  Object.entries(NEEDS).forEach(([k, [ic, lb]]) => {
    const row = document.createElement('div'); row.className = 'nrow'; row.title = lb;
    const i = document.createElement('span'); i.append(DDIcon(ic));
    const l = document.createElement('em'); l.textContent = lb;
    const tr = document.createElement('div'); tr.className = 'ntrack'; const fl = document.createElement('div'); tr.append(fl);
    row.append(i, l, tr); nbar.append(row); nrows[k] = { row, fl };
  });
  const actEl = document.createElement('div'); actEl.className = 'actbar';
  const actTxt = document.createElement('span'), actTr = document.createElement('div'), actFl = document.createElement('div');
  actTr.append(actFl); actEl.append(actTxt, actTr);
  const darkEl = document.createElement('div'); darkEl.className = 'sleepfade';
  document.body.append(nbar, actEl, darkEl);
  let pact = null, needsAcc = 0, needsSaveT = 0, moodKey = '';

  function addNeed(k, v) { if (needs[k] !== undefined) needs[k] = clamp(needs[k] + v, 0, 1); }
  function drawNeeds() {
    let sum = 0;
    Object.keys(NEEDS).forEach((k) => {
      const v = needs[k]; sum += v;
      nrows[k].fl.style.width = Math.round(v * 100) + '%';
      nrows[k].row.className = 'nrow' + (v < 0.15 ? ' crit' : v < 0.35 ? ' low' : '');
    });
    const a = sum / Object.keys(NEEDS).length;
    const mood = a > 0.75 ? 'laugh' : a > 0.55 ? 'smile' : a > 0.35 ? 'meh' : a > 0.18 ? 'frown' : 'angry', pct = Math.round(a * 100) + '%';
    if (mood + pct !== moodKey) { moodKey = mood + pct; DDIcon.set(moodEl, mood, pct); }
  }
  function saveNeeds() { if (store) Promise.resolve(store.set({ [PKEY]: { v: { ...needs }, ts: Date.now() } })).catch(() => {}); }
  function endAct(cancel) {
    if (!pact) return;
    if (pact.back && pact.from) aCt.ret = { x: pact.from.x, z: pact.from.z, t: 0.6 };
    const done = pact; pact = null; actEl.classList.remove('on'); darkEl.classList.remove('on');
    if (done.dish) dishSync();
    else if (!cancel && done.u.serve) serveDish(...done.u.serve);
    else if (!cancel && done.k === 'piring') { dishes.wash(); dishChanged(); }
    if (!cancel) saveNeeds();
  }

  /* ---------- piring & cangkir: bawa, taruh di meja, makan sambil duduk, cuci ---------- */
  const DKEY = 'dishes', dishes = window.DDDishes.create();
  const dishG = new T.Group(), heldG = new T.Group();
  scene.add(dishG); camera.add(heldG); heldG.position.set(0.25, -0.31, -0.62); heldG.rotation.set(0.32, 0, 0); heldG.visible = false;
  function dishSync() {
    [dishG, heldG].forEach((grp) => { grp.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); grp.clear(); });
    dishes.list.forEach((d) => {
      if (!d.at || d.at.g !== visiting) return;
      const m = window.DDDishes.build(T, d); m.position.set(d.at.x, d.at.y, d.at.z); m.userData.dish = d.id; dishG.add(m);
    });
    if (dishes.held) {
      const m = window.DDDishes.build(T, dishes.held); let order = 12;
      m.traverse((o) => { if (o.isMesh) { o.material.depthTest = false; o.renderOrder = order++; o.castShadow = false; } });
      heldG.add(m);
    }
    idleDrawn = false;
  }
  function dishChanged() {
    dishSync();
    if (store) Promise.resolve(store.set({ [DKEY]: dishes.save() })).catch(() => {});
  }
  function serveDish(kind, fx) {
    if (!dishes.serve(kind, fx)) return;
    dishChanged(); note(window.DDDishes.KINDS[kind].name + ' siap — taruh di meja, lalu duduk untuk menikmatinya', true);
  }
  if (store) store.get(DKEY).then((r) => { dishes.load(r[DKEY]); dishSync(); }).catch(() => {});

  /* ---------- buku fisik: punggung di rak sesuai jumlah buku, atau rebah di atas meja ---------- */
  let bookState = [], bookKey = '';
  const bookG = new T.Group(); scene.add(bookG);
  // tinggi papan berbeda per model dan per gaya grafis (kartun / HD); rak tinggi tema Perpustakaan punya papan sendiri
  const rackRows = (HDM ? [0.998, 0.548, 1.448, 0.108] : [0.97, 0.52, 1.42, 0.04]).map((y) => [y, -0.54, 0.54]);
  const tallRows = [0.982, 0.51, 1.454, 0.039, 1.926].map((y) => [y, -0.54, 0.54]);
  const rowsOf = (e) => (e.type === 'pp_rak_tinggi' ? tallRows : rackRows);
  const stackRows = [1.275, 0.675, 1.875, 0.075].map((y) => [y, -1.4, 1.4]);
  const bookRacks = () => ents.filter((e) => e.use === 'perpus' && !e.ghost);
  const bookRackKey = () => bookRacks().map((e) => e.id + ':' + e.g.id).join();
  function dropBooks(grp) {
    grp.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); } }); grp.clear();
  }
  function fillShelf(grp, list, rows, k) {
    dropBooks(grp);
    window.DDBooks.shelfSlots(list, rows, k).forEach(({ book, x, y, t, h }) => {
      const m = new T.Mesh(new T.BoxGeometry(t, h, 0.22 * k), new T.MeshStandardMaterial({ color: book.color, roughness: 0.75 }));
      const band = new T.Mesh(new T.BoxGeometry(t * 0.86, 0.012, 0.004), new T.MeshStandardMaterial({ color: 0xe7c873, roughness: 0.4, metalness: 0.5 }));
      m.position.set(x, y + h / 2, 0); m.castShadow = true; band.position.set(0, h * 0.3, 0.11 * k); m.add(band); grp.add(m);
    });
    // satu buku = 2 draw call; digabung per rak
    Perf.bake(T, grp, { deep: true });
  }
  // buku rebah: sampul berjudul di atas, tepi kertas di samping
  function tableBook(b) {
    const t = clamp(0.028 + b.pages / 5000, 0.028, 0.06), g = new T.Group();
    const skin = () => new T.MeshStandardMaterial({ color: b.color, roughness: 0.7 }), paper = () => new T.MeshStandardMaterial({ color: 0xece5d3, roughness: 0.9 });
    const art = window.DDBooks.textCover(b.title, b.color, 0.72);
    const top = new T.MeshStandardMaterial({ map: canvasTex(192, 266, (c) => c.drawImage(art, 0, 0, 192, 266)), roughness: 0.65 });
    const m = new T.Mesh(new T.BoxGeometry(0.19, t, 0.26), [paper(), skin(), top, skin(), paper(), paper()]);
    m.position.y = t / 2; m.castShadow = true; g.add(m);
    g.position.set(b.at.x, b.at.y, b.at.z); g.rotation.y = b.at.r || 0; g.userData.book = b.id;
    return g;
  }
  // rak utama dihapus: bukunya dititipkan ke rak lain supaya tetap bisa dibaca
  const mainRack = (ids) => (trash.has('stack') && ids.length ? [...ids].sort()[0] : 'stack');
  function bookSync() {
    const racks = bookRacks(), ids = racks.map((e) => e.id), onShelf = bookState.filter((b) => !b.at && !b.held);
    const of = (id) => onShelf.filter((b) => window.DDBooks.shelfOf(b, ids, mainRack(ids)) === id);
    fillShelf(stackBooks, of('stack'), stackRows, 1.35);
    racks.forEach((e) => {
      let grp = e.g.userData.books;
      if (!grp) { grp = e.g.userData.books = new T.Group(); e.g.add(grp); }
      fillShelf(grp, of(e.id), rowsOf(e), 1);
    });
    dropBooks(bookG);
    bookState.forEach((b) => { if (b.at && !b.held) bookG.add(tableBook(b)); });
    bookKey = bookRackKey(); idleDrawn = false;
  }
  const nearThing = (x, z) => dishes.list.some((d) => d.at && d.at.g === visiting && Math.hypot(d.at.x - x, d.at.z - z) < 0.22) || bookState.some((b) => b.at && !b.held && Math.hypot(b.at.x - x, b.at.z - z) < 0.24);
  function useBook(e) {
    if (e.shelve) { if (books.shelve(e.shelve)) note('Buku dikembalikan ke rak', true); return; }
    if (e.take) { if (cat.carried()) cat.carry(); books.take(e.take).then((ok) => { if (!ok) note('Buku gagal dibuka'); }); SFX.click(); return; }
    if (nearThing(e.put.x, e.put.z)) { note('Di situ sudah ada barang'); return; }
    books.place({ x: e.put.x, y: e.put.y, z: e.put.z, r: p.yaw });
  }
  // yang dibidik: buku di meja; bila sedang membawa buku: permukaan meja atau rak
  function aimBook(blocker) {
    const held = books.held;
    if (!held && !bookG.children.length) return null;
    const hit = ray.intersectObjects(ents.filter((e) => e.g.visible && !e.ghost).map((e) => e.g).concat(bookG.children, dishG.children), true)[0];
    const item = blocker && blocker.object.userData.item;
    if (held && item && item.id === 'stack' && (!hit || blocker.distance < hit.distance)) return { d: blocker.distance, bowl: { shelve: 'stack', use: 'book', name: 'Rak utama', hint: 'Taruh di rak' } };
    if (!hit || (blocker && blocker.distance < hit.distance - 0.02)) return null;
    let o = hit.object; while (o && o.userData.book === undefined && !o.userData.ent) o = o.parent;
    if (!o) return null;
    if (o.userData.book !== undefined) {
      const b = bookState.find((x) => x.id === o.userData.book);
      return b && !held ? { d: hit.distance, bowl: { take: b.id, use: 'book', name: b.title, hint: 'Ambil buku' } } : null;
    }
    const t = o.userData.ent;
    if (held && t.use === 'perpus') return { d: hit.distance, bowl: { shelve: t.id, use: 'book', name: t.name, hint: 'Taruh di rak' } };
    if (!held || !t.table || Math.abs(hit.point.y - t.table.h) > 0.08) return null;
    return { d: hit.distance, bowl: { put: hit.point.clone(), use: 'book', name: t.name, hint: 'Taruh buku' } };
  }
  function useDish(e) {
    if (pact) return;
    if (e.put) {
      if (nearThing(e.put.x, e.put.z)) { note('Di situ sudah ada barang'); return; }
      if (dishes.place(e.put.x, e.put.y, e.put.z, visiting)) { dishChanged(); SFX.click(); } else note('Di situ sudah ada piring');
      return;
    }
    const d = dishes.find(e.dish); if (!d || !d.at) return;
    if (!p.sit || d.dirty) { dishes.take(d.id); dishChanged(); SFX.click(); return; }
    const dx = d.at.x - p.x, dz = d.at.z - p.z;
    if (Math.hypot(dx, dz) > 1.6) { note('Terlalu jauh — duduk di kursi dekat piringnya'); return; }
    const K = window.DDDishes.KINDS[d.kind], k = K.drink ? 'ngopi' : 'makan';
    const look = clamp(Math.atan2(d.at.y + 0.04 - camera.position.y, Math.hypot(dx, dz)), -1.15, -0.25);
    pact = { u: USES[k], t: 0, si: 0, k, dish: d.id, look, take: (K.drink ? window.DDDishes.SIP : window.DDDishes.BITE).take, taken: false, color: window.DDDishes.BITE_COLOR[d.kind] };
    turnYaw(Math.atan2(-dx, -dz), 300);
    const nth = window.DDDishes.PORTIONS - window.DDDishes.portions(d) + 1;
    actTxt.textContent = `${USES[k].label} ${K.name.toLowerCase()}… (${K.drink ? 'teguk' : 'suap'} ${nth}/${window.DDDishes.PORTIONS})`;
    actFl.style.width = '0'; actEl.classList.add('on'); SFX.click();
  }
  // satu suap / teguk: porsi dan kebutuhan berubah tepat saat diambil, jadi berhenti di tengah tetap konsisten
  function takePortion() {
    const d = dishes.find(pact.dish); pact.taken = true;
    if (!d || !dishes.eat(d.id)) return;
    Object.entries(dishes.gain(d)).forEach(([k, v]) => addNeed(k, v));
    dishChanged(); saveNeeds();
  }
  // yang dibidik: piring, atau permukaan meja bila sedang membawa piring
  function aimDish(blocker) {
    const held = dishes.held;
    if (!held && !dishG.children.length) return null;
    const hit = ray.intersectObjects(ents.filter((e) => e.g.visible && !e.ghost).map((e) => e.g).concat(dishG.children), true)[0];
    if (!hit || hit.distance > 3.2 || (blocker && blocker.distance < hit.distance - 0.02)) return null;
    let o = hit.object; while (o && o.userData.dish === undefined && !o.userData.ent) o = o.parent;
    if (!o) return null;
    if (o.userData.dish !== undefined) {
      const d = dishes.find(o.userData.dish); if (!d) return null;
      const K = window.DDDishes.KINDS[d.kind];
      const left = window.DDDishes.portions(d) + '/' + window.DDDishes.PORTIONS;
      return { d: hit.distance, bowl: { dish: d.id, use: 'dish', name: d.dirty ? K.ware + ' kotor' : K.name + ' (sisa ' + left + ')', hint: p.sit && !d.dirty ? (K.drink ? 'Minum' : 'Makan') : 'Ambil' } };
    }
    const t = o.userData.ent;
    if (!held || !t.table || Math.abs(hit.point.y - t.table.h) > 0.08) return null;
    const K = window.DDDishes.KINDS[held.kind];
    return { d: hit.distance, bowl: { put: hit.point.clone(), use: 'dish', name: t.name, hint: 'Taruh ' + (held.dirty ? K.ware.toLowerCase() + ' kotor' : K.name.toLowerCase()) } };
  }
  function doUse(e) {
    const u = USES[e.use]; if (!u || pact) return;
    if (e.use === 'piring' && !dishes.list.some((d) => !d.at && d.dirty)) { note(dishes.list.some((d) => d.dirty) ? 'Ambil dulu piring kotor di meja' : 'Belum ada piring kotor'); return; }
    if (u.dark && needs.energy > 0.9) { actTxt.textContent = 'Belum ngantuk'; actFl.style.width = '0'; actEl.classList.add('on'); setTimeout(() => !pact && actEl.classList.remove('on'), 1200); SFX.bump(); return; }
    if (p.sit) standUp(true);
    pact = { u, t: 0, si: 0, k: e.use, from: { x: p.x, z: p.z } }; keys.clear(); p.vx = p.vz = 0;
    if (e.use === 'akuarium') e.g.userData.aqua.food = FEED_SEC;
    if (u.anc && AP[e.use]) {
      const r = e.g.rotation.y, c = Math.cos(r), s = Math.sin(r), [lx, lz, ya, back] = u.anc;
      const a = { x: e.g.position.x + lx * c + lz * s, z: e.g.position.z - lx * s + lz * c, yaw: r + ya };
      if (Math.hypot(a.x - p.x, a.z - p.z) < 3) { pact.anchor = a; pact.back = !!back; }
    }
    actTxt.textContent = u.label + '…'; actFl.style.width = '0'; actEl.classList.add('on'); darkEl.classList.toggle('on', !!u.dark);
    if (SFX[u.sfx]) SFX[u.sfx]();
  }
  const gateMenu = (e) => { keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); if (window.DDMulti && DDMulti.openGate) DDMulti.openGate(e && e.tab); else SFX.bump(); };
  const useYard = (e) => { if (yard.use(e)) { SFX.click(); bowlHover = null; idleDrawn = false; } };
  const PARTY_USE = { karambol: 1, ulartangga: 1, kartu: 1, rcpos: 1, ludo: 1, mahjong: 1, poker: 1, domino: 1 };
  const activate = (e) => (e.use === 'dish' ? useDish(e) : e.use === 'book' ? useBook(e) : e.hall ? hallHooks.click && hallHooks.click(e.oi) : e.board ? openBoard() : e.yard ? useYard(e) : e.gate ? gateMenu(e) : e.bike ? mountBike(e.bike) : e.door ? toggleDoor(e) : e.use === 'tv' ? openTv(e) : e.use === 'catur' ? openChess(e) : e.use === 'biliar' || e.use === 'pingpong' ? openSport(e) : Object.hasOwn(PARTY_USE, e.use) || (e.use === 'kompor' && DDPartyApp.cooking(e)) ? openParty(e) : e.use === 'kolam' ? nature.fish(e) : e.use === 'kebun' ? nature.garden(e) : e.use === 'perpus' ? openLibrary(e) : e.use === 'sholat' ? openSholat(e) : e.use === 'loker' ? openLocker(e) : e.use === 'robot' ? openRobot(e) : ['kalender', 'catatan', 'kanban', 'github'].includes(e.use) ? openWall(e) : PLAY[e.use] ? openPlay(e) : e.use ? doUse(e) : fillBowl(e));
  // piano, drum, gitar, arcade, jam fokus, stasiun cuaca: [lebar panggung, tinggi pusat, isi]
  const muted = () => SFX.muted;
  const PLAY = {
    piano: [1.7, 1.45, () => window.DDPlay.piano(s3d, { muted })],
    drum: [1.7, 1.45, () => window.DDPlay.drum(s3d, { muted })],
    gitar: [1.5, 1.45, () => window.DDPlay.guitar(s3d, { muted })],
    arcade: [1.6, 1.45, () => window.DDArcade.page(s3d, { muted, store })],
    jamfokus: [1.7, 1.5, () => window.DDPlay.fokus(s3d, { focus })],
    cuaca: [1.7, 1.45, () => window.DDPlay.cuaca(s3d, { weather, sky, looks: window.DDWeather.LOOKS })],
  };
  function openPlay(e) {
    const [width, y, page] = PLAY[e.use], yaw = e.g.rotation.y, d = FURN[e.type].col.hd + 0.25, at = e.g.position;
    // tinggi layar dihitung dari lantai perabot (studio musik ada di lantai 2)
    if (openScreen({ ...page(), pos: [at.x + Math.sin(yaw) * d, (e.base || 0) + y, at.z + Math.cos(yaw) * d], yaw, width })) SFX.open();
  }
  function openBoard() {
    if (mode !== 'free') return;
    mode = 'busy'; zoom = false; keys.clear(); p.vx = p.vz = 0; setHover(null); hint.style.opacity = 0; SFX.open();
    if (document.pointerLockElement) document.exitPointerLock();
    window.DDWhiteboard.open(() => { if (mode === 'busy') mode = 'free'; hint.style.opacity = 1; idleDrawn = false; SFX.close(); });
  }
  function openWall(e) {
    if (mode !== 'free' || pact) return;
    if (e.use === 'catatan') wall.openNote(e);
    else if (!visiting) { if (e.use === 'github') boards.openGitHub(); else if (e.use === 'kanban') boards.openKanban(); else openCalendar(e); }
    else { actTxt.textContent = ({ github: 'Papan GitHub', kanban: 'Papan Kanban' }[e.use] || 'Kalender') + ' ini pribadi'; actFl.style.width = '0'; actEl.classList.add('on'); setTimeout(() => !pact && actEl.classList.remove('on'), 1200); SFX.bump(); }
  }
  // bertamu: rak & bukunya milik tuan rumah, pembagiannya per rak sama seperti di sana
  function shelfFor(id) {
    const ids = ents.filter((e) => e.use === 'perpus' && !e.ghost).map((e) => e.id).sort();
    return { id, ids, main: mainRack(ids), name: id === 'stack' ? 'Rak utama' : 'Rak ' + (ids.indexOf(id) + 2) };
  }
  function openLibrary(e) {
    if (mode !== 'free' || pact) return;
    const c = new T.Box3().setFromObject(e.g).getCenter(new T.Vector3()), yaw = e.g.rotation.y;
    const fy = new T.Box3().setFromObject(e.g).min.y; // lantai tempat rak berdiri, bukan lantai 1
    books.open(null, { pos: [c.x + Math.sin(yaw) * 0.55, fy + 1.45, c.z + Math.cos(yaw) * 0.55], yaw, width: 2.2 }, shelfFor(e.id));
  }
  // kamera meluncur ke layar 3D; ruangan diam sampai layarnya ditutup
  function openScreen(spec) {
    if (s3d.isOpen || mode !== 'free' || pact) return false;
    mode = 'busy'; zoom = false; keys.clear(); p.vx = p.vz = 0; setHover(null); hint.style.opacity = 0;
    if (document.pointerLockElement) document.exitPointerLock();
    s3d.open({ ...spec, onClose: () => { if (spec.onClose) spec.onClose(); if (mode === 'busy') mode = 'free'; hint.style.opacity = 1; idleDrawn = false; SFX.close(); if (!flat) tryLock(); } });
    return true;
  }
  function openCalendar(e) {
    const c = new T.Box3().setFromObject(e.g).getCenter(new T.Vector3()), yaw = e.g.rotation.y;
    if (openScreen({ ...wall.calendarPage(s3d), pos: [c.x + Math.sin(yaw) * 0.15, Math.max(c.y, 0.65), c.z + Math.cos(yaw) * 0.15], yaw, width: 1.7 })) SFX.open();
  }
  function openSholat(e) {
    const yaw = e.g.rotation.y, at = e.g.position;
    if (openScreen({ ...window.DDSholat.page(s3d), pos: [at.x + Math.sin(yaw) * 0.15, at.y, at.z + Math.cos(yaw) * 0.15], yaw, width: 1.7 })) SFX.open();
  }
  let robot = null; // satu obrolan untuk semua robot
  function openRobot(e) {
    robot = robot || window.DDRobot.create({ s3d, store, fetch: (url, opts) => fetch(url, opts), copilot: window.dd && window.dd.copilot });
    // layar muncul di sisi pemain, ke mana pun robot sedang menghadap
    const at = e.g.position, yaw = Math.atan2(p.x - at.x, p.z - at.z);
    if (openScreen({ ...robot.page(), pos: [at.x + Math.sin(yaw) * 0.6, 1.35, at.z + Math.cos(yaw) * 0.6], yaw, width: 2.2 })) { e.g.rotation.y = yaw; e.g.rotation.z = 0; SFX.open(); }
  }
  function robotTick(dt, t) {
    if (editing || s3d.isOpen) return;
    ents.forEach((e) => {
      if (e.type !== 'robot' || e.ghost) return;
      const g = e.g, pos = { x: g.position.x, z: g.position.z, yaw: g.rotation.y };
      let walking;
      if (visiting) { // tamu tidak menjalankan AI sendiri: ikuti posisi dari host
        if (!e.net) return;
        walking = window.DDRobot.follow(pos, e.net, dt);
      } else walking = roam(e, pos, dt);
      const sway = walking ? Math.sin(t * 9) * 0.06 : 0;
      if (pos.x === g.position.x && pos.z === g.position.z && pos.yaw === g.rotation.y && sway === g.rotation.z) return;
      g.position.x = pos.x; g.position.z = pos.z; g.rotation.y = pos.yaw; g.rotation.z = sway; colSync(e); idleDrawn = false;
    });
  }
  function roam(e, pos, dt) {
    const room = roomAt(pos.x, pos.z);
    // tamu yang mendekat juga membuat robot berhenti
    const near = [...remote.values()].map((r) => ({ x: r.tx - RX, z: r.tz })).concat(p)
      .sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z))[0];
    // area tabraknya sendiri tidak boleh menghalangi langkahnya
    const free = (x, z) => { const r = e.col.arr[2]; e.col.arr[2] = -R; const ok = !blocked(x, z, true) && roomAt(x, z) === room; e.col.arr[2] = r; return ok; };
    const pick = () => { for (let i = 0; i < 8; i++) { const [x, z] = rndPt(room); if (free(x, z)) return [x, z]; } return null; };
    return window.DDRobot.wander(e.bot || (e.bot = {}), pos, dt, { player: near, pick, blocked: (x, z) => !free(x, z) });
  }
  // posisi robot: dikirim host, diterapkan di tamu
  window.DDRoom.robots = {
    get: () => (visiting ? [] : ents.filter((e) => e.type === 'robot' && !e.ghost).map((e) => [e.id, Math.round(e.g.position.x * 100) / 100, Math.round(e.g.position.z * 100) / 100, Math.round(e.g.rotation.y * 100) / 100])),
    set(list) {
      if (!visiting) return;
      list.forEach(([id, x, z, yaw]) => {
        const e = ents.find((n) => n.id === id && n.type === 'robot');
        if (e && [x, z, yaw].every(Number.isFinite)) e.net = { x, z, yaw };
      });
    },
  };
  // Spotify: pemutar piringan hitam di depan dinding lirik
  function openSpotify() {
    const M = window.DDMusic; let off = null;
    if (!openScreen({ id: 'spotify', pos: [-7.2, 1.6, 0], yaw: Math.PI / 2, width: 2.2, size: [1000, 680], tilt: 0.55, extra: [[-340, -205, 225], [340, -205, 225]], refresh: 0.25, draw: M.page, onClose: () => { off(); M.seeking = false; } })) return;
    off = M.sub(() => s3d.redraw()); M.refresh(); SFX.open();
  }
  function sitAtTable() { keys.clear(); p.vx = p.vz = 0; if (document.pointerLockElement) document.exitPointerLock(); }
  function openChess(e) { sitAtTable(); if (window.DDSports) DDSports.close(); DDPartyApp.close(); if (window.DDGames) DDGames.open(e.id, e); }
  function openSport(e) { sitAtTable(); if (window.DDGames) DDGames.close(); DDPartyApp.close(); if (window.DDSports) DDSports.open(e.id, e); }
  function openParty(e) { if (pact) return; sitAtTable(); DDRc.builder.stop(); if (window.DDGames) DDGames.close(); if (window.DDSports) DDSports.close(); DDPartyApp.open(e.id, e); }
  const sportOpen = () => !!(window.DDSports && DDSports.isOpen === true);
  const partyOpen = () => !!(window.DDPartyApp && DDPartyApp.isOpen === true);
  const gameOpen = () => sportOpen() || partyOpen() || !!(window.DDGames && DDGames.isOpen === true);
  const nature = window.DDNature.create({ T, store, note: (text) => note(text, true), visiting: () => visiting, save: () => saveLayout() });
  DDPartyApp.init({ pantry: nature.pantry, quickCook: (e) => doUse(e), feed: (v, recipe) => serveDish(recipe, recipe === 'jus' ? { hunger: v, thirst: 0.4 } : { hunger: v }) });
  // mode bangun arena memakai kursor bebas seperti katalog furnitur
  DDRc.init({ T, scene, player: p, blocked: (x, z) => blocked(x, z, true), canPlace: (x, z) => Math.abs(x) < 25.5 && Math.abs(z) < 26.5 && !inRoom(x, z) && !blocked(x, z, true), note: (text) => note(text, true), visiting: () => visiting, save: (e, c) => { e.c = c; saveLayout(); idleDrawn = false; },
    free: () => { if (document.pointerLockElement) document.exitPointerLock(); },
    cursor: () => { const pt = mouse.off ? null : planePt(mouse.x, mouse.y, 0); return pt && [pt.x, pt.z]; },
    icon: (model) => { try { pvInit(); const box = new T.Box3().setFromObject(model); return pvShot(model, box.getCenter(new T.Vector3()), Math.max(box.getSize(new T.Vector3()).length() / 2, 0.1), [0.9, 0.9, 1.3]); } catch (e) { return ''; } } });
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') mouse.off = true; });
  canvas.addEventListener('pointermove', () => { mouse.off = false; });
  canvas.addEventListener('wheel', (e) => { if (DDRc.builder.active) DDRc.builder.zoom(e.deltaY); }, { passive: true });
  // kamera meluncur ke kursi pemain selama meja catur dibuka
  const seatPos = new T.Vector3(), seatLook = new T.Vector3(), seatQ = new T.Quaternion(), seatM = new T.Matrix4();
  let seatK = 0;
  function seatCam(dt) {
    const v = sportOpen() ? DDSports.view() : partyOpen() ? DDPartyApp.view() : gameOpen() ? DDGames.view() : s3d.view(), prev = seatK;
    if (v) { seatM.lookAt(seatPos.fromArray(v.pos), seatLook.fromArray(v.look), camera.up); seatQ.setFromRotationMatrix(seatM); }
    seatK = clamp(seatK + (v ? dt : -dt) * 3, 0, 1);
    if (seatK !== prev) idleDrawn = false;
    if (!seatK) return;
    const k = seatK * seatK * (3 - 2 * seatK);
    camera.position.lerp(seatPos, k); camera.quaternion.slerp(seatQ, k); camera.updateMatrixWorld();
  }

  /* ---------- animasi interaksi perabot: tangan orang pertama, properti, partikel, dan gerak kamera ---------- */
  scene.add(camera);
  const aSm = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const aMix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * aSm(k));
  const aKf = (t, ks) => { if (t <= ks[0][0]) return ks[0][1].slice(); for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) return aMix(ks[i - 1][1], ks[i][1], (t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0])); return ks[ks.length - 1][1].slice(); };
  const aMir = (a) => [-a[0], a[1], a[2]];
  const aLerp = (a, b, k) => a + (b - a) * k;
  const HR = [0.26, -0.36, -0.36], HL = [-0.26, -0.36, -0.36], RR = [0.55, 0.35, 0], RL = [0.55, -0.35, 0];
  const aPose = (o) => Object.assign({ dy: 0, dp: 0, dr: 0, R: HR, L: HL, rr: RR, lr: RL, on: '', sc: 1, h: true, fx: null }, o);
  // naik di awal aksi dan turun di akhirnya (0..1); aCyc = gerakan berulang 0 -> 1 -> 0
  const aEnv = (t, sec, ramp = 0.6) => aSm(t / ramp) * (1 - aSm((t - sec + ramp) / ramp));
  const aCyc = (t, period) => (t <= 0 ? 0 : 0.5 - 0.5 * Math.cos((t * Math.PI * 2) / period));
  const AP = {
    kulkas: (t) => aPose({
      dp: -0.08 - 0.12 * aSm(t / 0.5),
      R: aKf(t, [[0, HR], [0.7, [0.05, -0.16, -0.62]], [1.2, [0.05, -0.16, -0.62]], [1.9, [0.02, -0.1, -0.3]], [2.7, [0.02, -0.1, -0.3]], [3, HR]]),
      L: aKf(t, [[0, HL], [0.5, [-0.2, -0.2, -0.6]], [1.4, [-0.2, -0.2, -0.6]], [2.0, HL]]),
      on: t > 0.75 && t < 2.75 ? 'apple' : '', sc: t < 2.0 ? 1 : t < 2.3 ? 0.65 : t < 2.6 ? 0.35 : 0.01,
    }),
    kompor: (t) => {
      const stir = (x) => [0.06 + 0.08 * Math.cos(x * 6), -0.32, -0.55 + 0.06 * Math.sin(x * 6)];
      const R = t < 0.7 ? aMix(HR, stir(0.7), t / 0.7) : t < 3.8 ? stir(t) : aKf(t, [[3.8, stir(3.8)], [4.4, [-0.06, -0.24, -0.5]], [5, HR]]);
      return aPose({
        dp: -0.05 - 0.37 * aSm(t / 0.5) * (1 - aSm((t - 4.4) / 0.6)), R,
        L: aKf(t, [[0, HL], [0.7, [-0.22, -0.3, -0.55]], [5, [-0.2, -0.28, -0.5]]]),
        on: (t < 4 ? 'pan ' : 'plate ') + (t < 4.6 ? 'spoon' : ''),
        fx: t > 0.7 && t < 4 ? { steam: true } : null,
      });
    },
    piring: (t) => {
      const B = [0.07, -0.32, -0.45], k = [[0, HR], [0.5, B], [3.4, B], [4, HR]], rub = t > 0.5 && t < 3.4 ? Math.sin(t * 11) * 0.05 : 0, R = aKf(t, k), L = aMir(aKf(t, k));
      R[0] += rub; R[2] += rub * 0.5;
      return aPose({
        dp: -0.5 * aSm(t / 0.4) * (1 - aSm((t - 3.6) / 0.4)), R, L, rr: [0.5, 0.2, 0], lr: [0.5, -0.2, 0], on: t > 0.8 && t < 3.5 ? 'foam' : '',
        fx: t > 0.4 && t < 3.4 ? { drops: { rate: 30, x: [-0.03, 0.03], z: [-0.5, -0.46], y0: 0.15, vy: 1.4, life: 0.28 } } : null,
      });
    },
    // posisi tangan makan/minum dihitung dishHands karena mengikuti letak piring di meja
    makan: (t, a) => {
      const q = window.DDDishes.bitePose(t, [0, 0, -0.6]);
      return aPose({ dp: a.look + 0.22 * q.lift - 0.015 * Math.max(0, Math.sin((t - 1.8) * 16)) * (t > 1.8), on: q.food ? 'sendok bite' : 'sendok' });
    },
    ngopi: (t, a) => aPose({ dp: a.look * (1 - aSm((t - 0.6) / 0.55) * (1 - aSm((t - 1.75) / 0.5))) }),
    galon: (t) => {
      const B = [0.06, -0.34, -0.45], M = [0.03, -0.12, -0.3], k = [[0, HR], [0.6, B], [1.4, B], [2.0, M], [2.6, M], [3, HR]];
      return aPose({
        dp: -0.45 * aSm(t / 0.5) + 0.55 * aSm((t - 1.4) / 0.6) * (1 - aSm((t - 2.6) / 0.4)),
        R: aKf(t, k), L: aMir(aKf(t, k)), rr: [0.5, 0.15, 0], lr: [0.5, -0.15, 0], on: t > 0.6 && t < 2.6 ? 'water' : '',
        fx: t > 0.3 && t < 1.4 ? { drops: { rate: 30, x: [-0.02, 0.02], z: [-0.5, -0.46], y0: 0.15, vy: 1.4, life: 0.28 } } : null,
      });
    },
    cuci: (t) => {
      const B = [0.07, -0.32, -0.45], k = [[0, HR], [0.5, B], [2.4, B], [3, HR]], rub = t > 0.5 && t < 2.4 ? Math.sin(t * 11) * 0.05 : 0, R = aKf(t, k), L = aMir(aKf(t, k));
      R[2] += rub; L[2] -= rub;
      return aPose({
        dp: -0.5 * aSm(t / 0.4) * (1 - aSm((t - 2.6) / 0.4)), R, L, rr: [0.5, 0.2, 0], lr: [0.5, -0.2, 0], on: t > 0.8 && t < 2.7 ? 'foam' : '',
        fx: (t > 0.2 && t < 0.8) || (t > 2.2 && t < 2.8) ? { drops: { rate: 30, x: [-0.03, 0.03], z: [-0.5, -0.46], y0: 0.15, vy: 1.4, life: 0.28 } } : null,
      });
    },
    seduh: (t) => {
      const press = [0.08, -0.2, -0.64], grab = [0.05, -0.3, -0.55];
      return aPose({
        dp: -0.35 * aSm(t / 0.5) * (1 - aSm((t - 4.4) / 0.6)),
        R: aKf(t, [[0, HR], [0.5, press], [0.9, press], [1.5, HR], [3.4, HR], [4, grab], [4.4, grab], [5, HR]]),
        on: t > 4 ? 'mug' : '', fx: t > 1 ? { steam: true } : null,
      });
    },
    akuarium: (t) => {
      const R = aKf(t, [[0, HR], [0.7, [0.05, -0.08, -0.55]], [2.3, [0.05, -0.08, -0.55]], [3, HR]]);
      if (t > 0.7 && t < 2.3) R[0] += Math.sin(t * 16) * 0.015;
      return aPose({ dp: -0.4 * aSm(t / 0.5) * (1 - aSm((t - 2.6) / 0.4)), R });
    },
    toilet: (t) => {
      const sit = aSm(t / 0.8) * (1 - aSm((t - 3.2) / 0.7)), R = aKf(t, [[0, HR], [1.0, [0.12, -0.24, -0.38]], [3.2, [0.12, -0.24, -0.38]], [3.8, HR]]);
      if (t > 1 && t < 3.2) R[1] += 0.012 * Math.sin(t * 5);
      return aPose({ dy: -0.55 * sit, dp: -0.28 * sit, dr: 0.02 * Math.sin(t * 0.9) * sit, R, rr: [0.9, 0.2, 0], L: aKf(t, [[0, HL], [0.8, [-0.22, -0.4, -0.3]], [3.2, [-0.22, -0.4, -0.3]], [3.8, HL]]), on: t > 1 && t < 3.3 ? 'phone' : '' });
    },
    shower: (t) => {
      const wet = aSm(t / 0.7) * (1 - aSm((t - 5.3) / 0.6)), scrub = t > 1.2 && t < 4.6, k = [[0, HR], [1.0, [0.17, 0.1, -0.36]], [4.6, [0.17, 0.1, -0.36]], [5.4, HR]];
      const R = aKf(t, k), L = aMir(aKf(t, k));
      if (scrub) { const s = Math.sin(t * 9) * 0.03, c = Math.cos(t * 9) * 0.035; R[0] += s; R[1] += c; L[0] -= s; L[1] -= c; }
      return aPose({
        dy: -0.03 * wet, dp: 0.2 * wet + 0.02 * Math.sin(t * 1.5), dr: 0.025 * Math.sin(t * 2.2) * wet, R, L, rr: [1.0, 0.25, 0], lr: [1.0, -0.25, 0], on: scrub ? 'foam' : '',
        fx: wet > 0.05 ? { drops: { rate: 90 * wet, x: [-0.4, 0.4], z: [-0.3, -1.3], y0: 0.6, vy: 2.2, life: 0.55 } } : null,
      });
    },
    kasur: (t) => {
      const lie = aSm(t / 1.4) * (1 - aSm((t - 6.7) / 1.3));
      return aPose({ dy: -0.78 * lie + 0.012 * Math.sin(t * 2) * lie, dp: 1.1 * lie, dr: 0.06 * Math.sin(t * 0.7) * lie, h: false });
    },
    /* studio musik */
    amp: (t) => {
      const e = aEnv(t, 4);
      return aPose({ dy: -0.45 * e, dp: -0.35 * e, R: aMix(HR, [0.1, -0.2, -0.55], e), rr: [0.4, 0.2, Math.sin(t * 5) * 0.8 * e] });
    },
    mixing: (t) => {
      const e = aEnv(t, 5), a = Math.sin(t * 3.2) * 0.07, b = Math.sin(t * 2.3 + 2) * 0.07;
      return aPose({ dp: -0.6 * e, R: aMix(HR, [0.18, -0.3, -0.5 + a], e), L: aMix(HL, [-0.18, -0.3, -0.5 + b], e) });
    },
    speaker: (t) => aPose({ dp: -0.12 * aEnv(t, 3), R: aMix(HR, [0.08, -0.14, -0.6], aEnv(t, 3)), dr: 0.03 * Math.sin(t * 6) }),
    mic: (t) => {
      const e = aEnv(t, 5);
      return aPose({ dp: (0.08 * Math.sin(t * 2.4) - 0.05) * e, dr: 0.05 * Math.sin(t * 2.4) * e, R: aMix(HR, [0.07, -0.24, -0.42], e), L: aMix(HL, [-0.07, -0.26, -0.42], e) });
    },
    panel: (t) => {
      const e = aEnv(t, 3), R = aMix(HR, [0.06 + 0.16 * Math.abs(Math.sin(t * 4)), -0.18, -0.48], e);
      return aPose({ R, L: aMir(R), rr: [0.4, 0.6, -0.5], lr: [0.4, -0.6, 0.5] });
    },
    bilik: (t) => {
      const e = aEnv(t, 7), R = aMix(HR, [0.3, -0.04, -0.3], e);
      return aPose({ dp: 0.05 * Math.sin(t * 2) * e, dr: 0.07 * Math.sin(t * 2.6) * e, R, L: aMir(R), rr: [1.1, 0.2, 0], lr: [1.1, -0.2, 0] });
    },
    lesehan: (t) => {
      const e = aEnv(t, 6, 1), R = aMix(HR, [0.22, -0.44, -0.4], e);
      return aPose({ dy: -0.9 * e, dp: (-0.15 + 0.08 * Math.sin(t * 1.3)) * e, dr: 0.04 * Math.sin(t * 0.8) * e, R, L: aMir(R) });
    },
    /* gym */
    treadmill: (t) => {
      const e = aEnv(t, 7), s = Math.sin(t * 9);
      return aPose({
        dy: (0.28 + 0.06 * Math.abs(s)) * e, dp: -0.08 * e, dr: 0.012 * s * e,
        R: aMix(HR, [0.24, -0.3 + 0.08 * s, -0.4 - 0.16 * s], e), L: aMix(HL, [-0.24, -0.3 - 0.08 * s, -0.4 + 0.16 * s], e),
      });
    },
    sepeda: (t) => {
      const e = aEnv(t, 7), s = Math.sin(t * 7), R = aMix(HR, [0.18, -0.3, -0.52], e);
      return aPose({ dy: (-0.12 + 0.03 * Math.abs(s)) * e, dp: -0.18 * e, dr: 0.035 * s * e, R, L: aMir(R), rr: [0.25, 0.1, 0], lr: [0.25, -0.1, 0] });
    },
    // berbaring telentang, barbel didorong menjauh dari dada
    bench: (t) => {
      const e = aEnv(t, 7, 1.2), up = aCyc(t - 1.2, 2.2), R = aMix(HR, [0.26, -0.22, -0.36 - 0.24 * up], e);
      return aPose({ dy: -0.75 * e, dp: 1.1 * e, R, L: aMir(R), rr: [0.1, 0, 0], lr: [0.1, 0, 0], on: t > 0.8 && t < 6.2 ? 'barbell' : '' });
    },
    dumbbell: (t) => {
      const e = aEnv(t, 6), curl = (k) => aMix([0.26, -0.44, -0.42], [0.2, -0.2, -0.36], k);
      return aPose({ dp: -0.22 * e, R: curl(aCyc(t - 0.4, 1.6)), L: aMir(curl(aCyc(t - 1.2, 1.6))), rr: [0.3, 0, 0], lr: [0.3, 0, 0], on: t > 0.3 && t < 5.6 ? 'dumbbell' : '' });
    },
    squat: (t) => {
      const e = aEnv(t, 7), down = aCyc(t - 0.8, 1.9) * e, R = aMix(HR, [0.26, -0.18, -0.44], e);
      return aPose({ dy: -0.55 * down, dp: -0.12 * down, R, L: aMir(R), rr: [0.15, 0, 0], lr: [0.15, 0, 0], on: t > 0.5 && t < 6.5 ? 'barbell' : '' });
    },
    kettlebell: (t) => {
      const e = aEnv(t, 6), up = aCyc(t - 0.4, 1.4) * e, R = [0.07, -0.42 + 0.28 * up, -0.42 - 0.14 * up];
      return aPose({ dy: -0.18 * (1 - up) * e, dp: (-0.45 + 0.5 * up) * e, R, L: aMir(R), rr: [up * 0.6, 0.15, 0], lr: [up * 0.6, -0.15, 0], on: t > 0.3 && t < 5.6 ? 'kettlebell' : '' });
    },
    tinju: (t) => {
      const e = aEnv(t, 6), s = Math.sin(t * 7), r = Math.max(0, s), l = Math.max(0, -s);
      return aPose({
        dp: -0.08 * e, dr: 0.04 * s * e,
        R: aMix(HR, [0.22 - 0.16 * r, -0.22, -0.36 - 0.32 * r], e), L: aMix(HL, [-0.22 + 0.16 * l, -0.22, -0.36 - 0.32 * l], e), on: 'glove',
      });
    },
    plyo: (t) => {
      const e = aEnv(t, 6, 0.3), j = Math.max(0, Math.sin((t * Math.PI * 2) / 1.5)), R = [0.28, -0.36 + 0.16 * j, -0.36 - 0.12 * j];
      return aPose({ dy: (0.55 * j - 0.16 * (1 - j)) * e, dp: -0.3 * (1 - j) * e, R, L: aMir(R) });
    },
    dayung: (t) => {
      const e = aEnv(t, 7), pull = aCyc(t - 0.6, 2.1), R = aMix(HR, [0.14, -0.32, -0.66 + 0.3 * pull], e);
      return aPose({ dy: -0.65 * e, dp: (-0.2 + 0.18 * pull) * e, R, L: aMir(R), rr: [0.15, 0, 0], lr: [0.15, 0, 0], on: t > 0.5 && t < 6.5 ? 'handle' : '' });
    },
    // tangan ke atas, lalu membungkuk menyentuh matras
    yoga: (t) => {
      const R = aKf(t, [[0, HR], [1, [0.14, 0.02, -0.46]], [2.6, [0.14, 0.02, -0.46]], [3.6, [0.18, -0.4, -0.58]], [5, [0.18, -0.4, -0.58]], [6, HR]]);
      const [dy, dp] = aKf(t, [[0, [0, 0]], [1, [0, 0.4]], [2.6, [0, 0.4]], [3.6, [-0.4, -0.95]], [5, [-0.4, -0.95]], [6, [0, 0]]]);
      return aPose({ dy, dp, R, L: aMir(R) });
    },
    bolasenam: (t) => {
      const e = aEnv(t, 5), R = aMix(HR, [0.38, -0.26, -0.4], e);
      return aPose({ dy: (-0.45 + 0.09 * Math.abs(Math.sin(t * 5))) * e, dr: 0.04 * Math.sin(t * 2.5) * e, R, L: aMir(R) });
    },
    handuk: (t) => {
      const R = aKf(t, [[0, HR], [0.7, [0.05, -0.12, -0.34]], [2.3, [0.05, -0.12, -0.34]], [3, HR]]);
      if (t > 0.7 && t < 2.3) R[0] += Math.sin(t * 9) * 0.08;
      return aPose({ dp: -0.1 * aEnv(t, 3), R, on: t > 0.4 && t < 2.7 ? 'towel' : '' });
    },
    flex: (t) => {
      const e = aEnv(t, 4), pump = 0.03 * Math.sin(t * 8), R = aMix(HR, [0.32, -0.1 + pump, -0.46], e);
      return aPose({ R, L: aMir(R), rr: [1.25 * e + 0.2, 0.25, 0], lr: [1.25 * e + 0.2, -0.25, 0] });
    },
  };
  const aSkin = { color: 0xf0c4a0, roughness: 0.8, emissive: 0x3a2414 }, aMat = (o) => { const m = new T.MeshStandardMaterial(Object.assign({ roughness: 0.7, emissive: 0x151515 }, o)); m.depthTest = false; return m; };
  const aCt = { w: 0, pose: null, ret: null }, aG = new T.Group(), fxG = new T.Group();
  aG.visible = false; camera.add(aG, fxG);
  const aBox = (w, h, d, m, p, par) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(...p); o.renderOrder = 10; par.add(o); return o; };
  const aBall = (r, m, p, par, sy = 1) => { const o = new T.Mesh(new T.SphereGeometry(r, 12, 10), m); o.position.set(...p); o.scale.y = sy; o.renderOrder = 10; par.add(o); return o; };
  const SPOON = [-0.11, 0.05, -0.08]; // ujung sendok makan terhadap genggaman
  function mkArm(side) {
    const g = new T.Group(), sk = aMat(aSkin), pr = {};
    aBox(0.08, 0.08, 0.42, aMat({ color: 0x3b82f6, roughness: 0.9, emissive: 0x0a1630 }), [0, 0, 0.23], g); aBox(0.09, 0.045, 0.11, sk, [0, 0, -0.02], g);
    const grp = (n) => { const q = new T.Group(); q.visible = false; g.add(q); pr[n] = q; return q; };
    const apple = grp('apple'); aBall(0.045, aMat({ color: 0xdc2626 }), [0, 0.045, -0.07], apple);
    const spoon = grp('spoon'), steel = aMat({ color: 0xcbd5e1, metalness: 0.6 }); aBox(0.014, 0.014, 0.3, steel, [0, 0.03, -0.17], spoon); aBox(0.06, 0.012, 0.07, steel, [0, 0.03, -0.34], spoon);
    // sendok makan: dipegang menyamping (jempol di atas gagang), ujungnya mengarah ke mulut
    const sendok = grp('sendok'), neck = new T.Vector3(...SPOON), tail = new T.Vector3(0.035, 0.022, 0.005), axis = neck.clone().sub(tail);
    const handle = new T.Mesh(new T.CylinderGeometry(0.006, 0.009, axis.length(), 8), steel); handle.position.copy(tail).addScaledVector(axis, 0.5); handle.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()); handle.renderOrder = 10; sendok.add(handle);
    aBall(0.028, steel, SPOON, sendok, 0.28); aBox(0.028, 0.022, 0.065, sk, [0.012, 0.045, -0.025], sendok).rotation.y = 0.5;
    const bite = grp('bite'), food = aMat({ color: 0xd97706 }); pr.food = food;
    [[0, 0.013, 0, 0.019], [0.012, 0.014, 0.008, 0.011], [-0.011, 0.012, -0.007, 0.012], [0.002, 0.025, -0.002, 0.01]].forEach(([x, y, z, r]) => aBall(r, food, [SPOON[0] + x, SPOON[1] + y, SPOON[2] + z], bite));
    const phone = grp('phone'); aBox(0.075, 0.012, 0.15, aMat({ color: 0x111827 }), [0, 0.035, -0.08], phone); aBox(0.065, 0.003, 0.135, aMat({ color: 0x93c5fd, emissive: 0x60a5fa, emissiveIntensity: 0.8 }), [0, 0.043, -0.08], phone);
    const mug = grp('mug'), mm = aMat({ color: 0xf8fafc }), cup = new T.Mesh(new T.CylinderGeometry(0.042, 0.036, 0.085, 14), mm), ear = new T.Mesh(new T.TorusGeometry(0.026, 0.007, 8, 14), mm);
    cup.position.set(0, 0.065, -0.07); ear.position.set(0.05, 0.065, -0.07); cup.renderOrder = ear.renderOrder = 10; mug.add(cup, ear);
    const water = grp('water'); aBall(0.045, aMat({ color: 0x7dd3fc, transparent: true, opacity: 0.8 }), [0, 0.035, -0.06], water, 0.5);
    const foam = grp('foam'), fm = aMat({ color: 0xffffff }); [[-0.025, 0.04, -0.04], [0.025, 0.045, -0.06], [0, 0.06, -0.09], [0, 0.05, -0.01]].forEach((q) => aBall(0.028, fm, q, foam));
    // alat gym; yang dipegang dua tangan (barbel, kettlebell, gagang dayung) hanya ada di tangan kanan, digeser ke tengah
    const iron = aMat({ color: 0x9aa3ae, metalness: 0.7, roughness: 0.3 }), plate = aMat({ color: 0x1c1d24 });
    const rod = (r, len, m, x, y, z, par) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, len, 16), m); o.position.set(x, y, z); o.rotation.z = Math.PI / 2; o.renderOrder = 10; par.add(o); };
    const db = grp('dumbbell'); rod(0.011, 0.17, iron, 0, 0.055, -0.05, db); [-0.085, 0.085].forEach((x) => rod(0.042, 0.035, plate, x, 0.055, -0.05, db));
    const glove = grp('glove'); aBall(0.075, aMat({ color: 0xdc2626, roughness: 0.5 }), [0, 0.01, -0.07], glove, 0.85);
    if (side > 0) {
      const bar = grp('barbell'); rod(0.012, 1.15, iron, -0.26, 0.055, -0.07, bar); [-0.52, 0.52].forEach((x) => rod(0.11, 0.045, plate, x - 0.26, 0.055, -0.07, bar));
      const kb = grp('kettlebell'); rod(0.012, 0.12, iron, -0.07, 0.05, -0.07, kb); aBall(0.085, plate, [-0.07, -0.04, -0.07], kb);
      const handle = grp('handle'); rod(0.014, 0.42, plate, -0.14, 0.05, -0.07, handle);
      const towel = grp('towel'); aBox(0.16, 0.02, 0.22, aMat({ color: 0xf8fafc, roughness: 1 }), [-0.02, 0.06, -0.08], towel);
    }
    if (side < 0) { const pan = grp('pan'); const cyl = new T.Mesh(new T.CylinderGeometry(0.15, 0.13, 0.05, 20), aMat({ color: 0x1f2937 })); cyl.position.set(0.2, -0.07, -0.05); cyl.renderOrder = 10; pan.add(cyl); aBox(0.2, 0.02, 0.03, aMat({ color: 0x111827 }), [0.09, -0.04, -0.03], pan); const plate = grp('plate'), disc = new T.Mesh(new T.CylinderGeometry(0.13, 0.09, 0.022, 32), aMat({ color: 0xf8fafc, roughness: 0.25 })); disc.position.set(0.17, -0.02, -0.08); disc.renderOrder = 10; plate.add(disc); }
    aG.add(g); g.userData.pr = pr; return g;
  }
  const armR = mkArm(1), armL = mkArm(-1);
  armL.userData.pr.sendok.visible = armL.userData.pr.bite.visible = false;
  const cupG = new T.Group(), dishV = new T.Vector3(), spoonV = new T.Vector3(), spoonE = new T.Euler();
  aG.add(cupG);
  let cupKey = '';
  function dishHands(o) {
    const d = dishes.find(pact.dish); if (!d || !d.at) return;
    camera.worldToLocal(dishV.set(d.at.x, d.at.y + (pact.k === 'makan' ? 0.045 : 0), d.at.z));
    if (dishV.length() > 0.62) dishV.setLength(0.62); // sejajar di layar, tetapi tetap sejangkauan tangan
    const s = dishV.toArray();
    if (pact.k === 'makan') {
      const q = window.DDDishes.bitePose(pact.t, s);
      o.rr = [0.3 + q.tilt * 0.5, 0.25, -q.tilt];
      o.R = spoonV.set(...q.bowl).sub(dishV.set(...SPOON).applyEuler(spoonE.set(...o.rr))).toArray();
      armR.userData.pr.food.color.setHex(pact.color);
      return;
    }
    const q = window.DDDishes.sipPose(pact.t, s), key = d.id + ':' + d.left;
    o.R = q.hand; o.rr = [0.35, 0.5, 0];
    if (key !== cupKey) { cupClear(); cupKey = key; cupG.add(window.DDDishes.build(T, d)); }
    cupG.visible = q.held; cupG.position.set(...q.cup); cupG.rotation.set(q.tilt, 0, 0); cupG.scale.setScalar(1);
    dishG.children.forEach((m) => { if (m.userData.dish === d.id) m.visible = !q.held; });
  }
  // cuci: yang dipegang adalah benda kotornya sendiri (cangkir, gelas, mangkuk, atau piring), bergantian
  function washHands(t) {
    const dirty = dishes.list.filter((d) => !d.at && d.dirty), d = dirty[Math.min(dirty.length - 1, Math.max(0, Math.floor(((t - 0.4) / 3.1) * dirty.length)))];
    cupG.visible = !!d && t < 3.5;
    if (!cupG.visible) return;
    if ('w' + d.id !== cupKey) {
      cupClear(); cupKey = 'w' + d.id;
      const m = window.DDDishes.build(T, d); let order = 1;
      m.traverse((o) => { if (o.isMesh) { o.material.depthTest = false; o.renderOrder = order++; o.castShadow = false; } });
      cupG.add(m);
    }
    const big = window.DDDishes.KINDS[d.kind].drink;
    cupG.position.set(Math.sin(t * 5.5) * 0.012, big ? -0.33 : -0.3, -0.5); cupG.rotation.set(0.6, 0, Math.sin(t * 5.5) * 0.12); cupG.scale.setScalar(big ? 1.4 : 1);
  }
  function cupClear() {
    cupG.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); cupG.clear(); cupKey = '';
  }
  const dropGeo = new T.BoxGeometry(0.006, 0.07, 0.006), dropM = new T.MeshBasicMaterial({ color: 0xaee3ff, transparent: true, opacity: 0.7, depthTest: false });
  const puffGeo = new T.SphereGeometry(0.05, 8, 6), drops = [], puffs = [];
  for (let i = 0; i < 90; i++) { const m = new T.Mesh(dropGeo, dropM); m.visible = false; m.renderOrder = 11; fxG.add(m); drops.push({ m, life: 0, vy: 0 }); }
  for (let i = 0; i < 14; i++) { const m = new T.Mesh(puffGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthTest: false })); m.visible = false; m.renderOrder = 11; fxG.add(m); puffs.push({ m, life: 0 }); }
  let dropAcc = 0, puffAcc = 0;
  function aFx(dt, fx) {
    if (fx && fx.drops) {
      const d = fx.drops; dropAcc += d.rate * dt;
      while (dropAcc >= 1) {
        dropAcc--; const q = drops.find((x) => x.life <= 0); if (!q) break;
        q.life = d.life; q.vy = d.vy * (0.85 + Math.random() * 0.3); q.m.position.set(aLerp(d.x[0], d.x[1], Math.random()), d.y0, aLerp(d.z[0], d.z[1], Math.random())); q.m.visible = true;
      }
    }
    drops.forEach((q) => { if (q.life <= 0) return; q.life -= dt; q.m.position.y -= q.vy * dt; if (q.life <= 0) q.m.visible = false; });
    if (fx && fx.steam) { puffAcc += dt * 5; while (puffAcc >= 1) { puffAcc--; const q = puffs.find((x) => x.life <= 0); if (!q) break; q.life = q.max = 1.3; q.m.position.set(0.02 + (Math.random() - 0.5) * 0.12, -0.3, -0.6 + (Math.random() - 0.5) * 0.1); q.m.scale.setScalar(0.5); q.m.visible = true; } }
    puffs.forEach((q) => { if (q.life <= 0) return; q.life -= dt; q.m.position.y += 0.18 * dt; q.m.scale.addScalar(dt * 0.9); q.m.material.opacity = 0.28 * Math.max(0, q.life / q.max); if (q.life <= 0) q.m.visible = false; });
  }
  function actCam(dt) {
    const on = !!pact && !!AP[pact.k];
    if (on) {
      const a = pact.anchor, o = AP[pact.k](pact.t, pact); aCt.pose = o; aCt.ret = null;
      if (a) { const k = Math.min(1, dt * 5), dy = Math.atan2(Math.sin(a.yaw - p.yaw), Math.cos(a.yaw - p.yaw)); p.x += (a.x - p.x) * k; p.z += (a.z - p.z) * k; p.yaw += dy * k; }
    }
    aCt.w += ((on ? 1 : 0) - aCt.w) * Math.min(1, dt * (on ? 6 : 5)); if (!on && aCt.w < 0.01) aCt.w = 0;
    if (!on && aCt.ret) {
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((k) => keys.has(k))) aCt.ret = null;
      else { const k = Math.min(1, dt * 7); p.x += (aCt.ret.x - p.x) * k; p.z += (aCt.ret.z - p.z) * k; if ((aCt.ret.t -= dt) <= 0) aCt.ret = null; }
    }
    const o = aCt.pose, w = aCt.w;
    if (w > 0 && o) {
      camera.position.set(p.x, camera.position.y + o.dy * w, p.z);
      camera.rotation.set(aLerp(p.pitch, o.dp, w), p.yaw, o.dr * w, 'YXZ'); camera.updateMatrixWorld();
    }
    if (on && pact.k === 'piring') washHands(pact.t);
    else if (on && pact.k === 'ngopi') dishHands(o);
    else { cupG.visible = false; if (on && pact.dish) dishHands(o); }
    const tp = pedit || editing || bcam.on || builder.active;
    aG.visible = w > 0.02 && !!o && o.h && !tp; fxG.visible = w > 0.02 && !tp;
    if (aG.visible) {
      aG.position.y = -(1 - w) * 0.4;
      armR.position.set(...o.R); armR.rotation.set(...o.rr); armL.position.set(...o.L); armL.rotation.set(...o.lr);
      [armR, armL].forEach((a) => Object.entries(a.userData.pr).forEach(([n, g]) => { g.visible = o.on.includes(n); if (g.visible && n === 'apple') g.scale.setScalar(o.sc); }));
    }
    aFx(dt, on ? o.fx : null);
  }

  /* ---------- TV: siaran YouTube. Iframe di-warp (matrix3d) menempel di layar TV; tidak bisa jadi texture karena lintas-origin ---------- */
  // desktop 854x480: sama dengan resolusi stream, dan jauh lebih ringan daripada 720p
  const TVKEY = 'tvlist', TVW = DESKTOP ? 854 : 640, TVH = DESKTOP ? 480 : 360, TVHOME = 'https://www.youtube.com/';
  const TVQUALITY = '(()=>{const p=document.getElementById("movie_player");if(p&&p.setPlaybackQualityRange&&p.getPlaybackQuality()!=="large")p.setPlaybackQualityRange("large","large")})()';
  const tv = { ent: null, on: false, src: '', vol: 70, list: [], sentVol: -1, volT: 0, key: '', heard: 0 }; // heard: volume menurut jarak
  const tvHooks = { set() {} }, screenHooks = { send() {} };
  window.DDRoom.tv = {
    hooks: tvHooks, apply: (s) => tvApply(s), resync: () => { tvPub = ''; tvSt = null; tvPubT = 0; return tv.on; },
    // dipakai tvshare.js: id webview yang boleh distream (0 = jangan), suara host, dan video kiriman host
    // tidak boleh mensyaratkan rumah multiplayer: kamera HP juga merekam TV saat main sendiri
    source: () => { try { return !tvStream && tvReady && (tv.on || tvWebMode()) && tvIsVid(tvWebUrl()) ? tvWeb.getWebContentsId() : 0; } catch (e) { return 0; } },
    shareAudio: (fn) => tvShareAudio(fn), remote: (el) => tvSetRemote(el),
    why: () => `rumah=${inH} tamu=${visiting} webview=${tvReady} nyala=${tv.on} panel=${tvWebMode()} video=${tvIsVid(tvWebUrl())}`,
  };
  // tvSt = posisi terakhir yang dikirim (host); tvWant = posisi yang harus diikuti (tamu)
  let tvPub = '', tvPubT = 0, tvSt = null, tvWant = null, tvSince = 0;
  let tvLocal = null, tvLast = 0; // host saat streaming: pemutar suara lokal
  let tvStream = false, tvVid = null, tvTex = null, tvTexScs = new Map(), tvTexAt = 0; // tamu: layar berasal dari stream host
  const TVSTATE = '(()=>{const v=document.querySelector("video.html5-main-video");if(!v||v.readyState<1)return null;return{t:v.currentTime,paused:v.paused,ad:!!document.querySelector(".ad-showing"),live:!!document.querySelector(".ytp-time-display.ytp-live")}})()';
  const tvKey = (s) => { const y = parseYT(s); return y ? y.kind + ':' + y.id : ''; };
  const tvPos = (s) => s.t + (s.paused ? 0 : (Date.now() - s.when) / 1000);
  function tvShare(src, title, st) {
    const k = tvKey(src); let out = src || null;
    if (k.startsWith('v:')) {
      const u = new URL(/^https?:/.test(src) ? src : 'https://www.youtube.com/watch?v=' + k.slice(2));
      u.searchParams.delete('t'); u.searchParams.delete('dd_p'); u.searchParams.delete('dd_s');
      if (DESKTOP) u.searchParams.set('dd_s', '1'); // tanda untuk tamu: tunggu stream, jangan muat YouTube
      if (st) { u.searchParams.set('t', Math.floor(st.t) + 's'); if (st.paused) u.searchParams.set('dd_p', '1'); }
      out = u.href;
    }
    tvPub = k; tvSt = st || null; tvHooks.set(out, title);
  }
  // di rumah: host mengirim video yang diputar; host ekstensi (tak bisa streaming) juga mengirim posisinya
  function tvSync(dt) {
    if (!inH || tvStream || (tvPubT -= dt) > 0) return;
    tvPubT = 1;
    const web = DESKTOP && tvWeb;
    if (web && (!tvReady || tvWeb.isLoadingMainFrame())) return;
    const url = web && (tv.on || tvWebMode()) ? tvWebUrl() : '', vid = tvIsVid(url);
    if (visiting) {
      const k = tvKey(tv.src);
      if (!tv.on || !vid || tvWebMode() || !k.startsWith('v:')) return;
      if (tvKey(url) !== k) { tvPubT = 5; tvWeb.loadURL(tv.src).catch(() => {}); return; }
      if (!tvWant || tvWant.key !== k) return;
      const pos = tvPos(tvWant);
      tvExec('(()=>{const s=' + TVSTATE + ';if(!s||s.ad||s.live)return;const v=document.querySelector("video.html5-main-video"),p=' + pos + ';'
        + (tvWant.paused ? 'if(!v.paused)v.pause();' : 'if(v.paused&&!v.ended)v.play();') + 'if(Math.abs(v.currentTime-p)>4&&!(p>=v.duration))v.currentTime=p})()');
      return;
    }
    if (web && tvWebMode() && !vid) return;
    if (vid) tv.src = url;
    const src = vid || tv.on ? tv.src : '', k = tvKey(src);
    let st = null;
    if (!DESKTOP && k.startsWith('v:')) st = { t: (Date.now() - tvSince) / 1000, paused: false, when: Date.now() };
    if (k !== tvPub || (st && (!tvSt || st.paused !== tvSt.paused || Math.abs(st.t - tvPos(tvSt)) > 4))) tvShare(src, undefined, st);
  }
  window.DDRoom.screen = { hooks: screenHooks, apply: (url) => { if (pcRemote) pcRemote(url); } };
  const tvFrame = document.createElement('iframe');
  tvFrame.id = 'tvframe'; tvFrame.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture'); tvFrame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  document.body.append(tvFrame);
  // isi layar 3D TV
  let tvMsg = '', tvFound = null, tvLive = false, tvNeedKey = false;
  const tvThumbs = new Map();
  const tvThumb = (url) => {
    let im = tvThumbs.get(url);
    if (!im) { im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => s3d.redraw(); im.src = url; tvThumbs.set(url, im); }
    return im.complete && im.naturalWidth ? im : null;
  };
  const tvSay = (text) => { tvMsg = text; s3d.redraw(); };
  const tvOpen = () => s3d.id === 'tv';
  const tvWebMode = () => !!tvWeb && tvWeb.classList.contains('br');

  /* Desktop: layar TV = browser YouTube sungguhan (webview). Saat panel dibuka bisa diinteraksi penuh;
     saat ditutup, halaman video di-warp ke layar TV dan hanya playernya yang ditampilkan. */
  let tvWeb = null, tvReady = false, tvCssKey = null, tvCssBusy = false;
  const TVCSS = 'html,body{overflow:hidden!important;background:#000!important}'
    + 'ytd-masthead,#masthead-container,#secondary,#below,#related,#chat,ytd-merch-shelf-renderer,tp-yt-paper-dialog,ytd-consent-bump-v2-lightbox{display:none!important}'
    + 'ytd-app,ytd-page-manager,ytd-watch-flexy,#columns,#primary,#primary-inner,#player,#player-container,#player-container-outer,#player-container-inner,#full-bleed-container,#player-full-bleed-container,ytd-player,#ytd-player{contain:none!important;transform:none!important;overflow:visible!important}'
    + '#movie_player{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;background:#000!important}'
    + '#movie_player video.html5-main-video{width:100vw!important;height:100vh!important;left:0!important;top:0!important;object-fit:contain!important}'
    + '.ytp-chrome-bottom,.ytp-chrome-top,.ytp-gradient-bottom,.ytp-gradient-top,.ytp-pause-overlay,.ytp-endscreen-content,.ytp-ce-element,.ytp-cards-teaser,.ytp-paid-content-overlay,.ytp-popup,.ytp-ad-overlay-container,.ytp-watermark,.ytp-videowall-still{display:none!important}';
  const tvIsVid = (u) => { try { return /^\/(watch|live\/|shorts\/)/.test(new URL(u).pathname); } catch (e) { return false; } };
  const tvWebUrl = () => { try { return tvReady ? tvWeb.getURL() : ''; } catch (e) { return ''; } };
  const tvExec = (js) => { if (tvReady) try { tvWeb.executeJavaScript(js).catch(() => {}); } catch (e) { /* belum siap */ } };
  const tvSurf = () => (DESKTOP && tvWeb ? tvWeb : tvFrame);
  async function tvWebStyle() {
    if (!tvWeb || !tvReady || tvCssBusy) return;
    const warp = !tvWebMode() && tv.on;
    if (warp === !!tvCssKey) return;
    tvCssBusy = true;
    try {
      if (warp) tvCssKey = await tvWeb.insertCSS(TVCSS); else { const k = tvCssKey; tvCssKey = null; await tvWeb.removeInsertedCSS(k); }
      [150, 700].forEach((ms) => setTimeout(() => tvExec('window.dispatchEvent(new Event("resize"))'), ms));
    } catch (e) { tvCssKey = null; }
    tvCssBusy = false;
    tvWebStyle();
  }
  function tvWebVol(v) {
    tvLast = v;
    if (!tvReady) return;
    // saat streaming, sumber harus tetap penuh agar tamu mendengar; volume host diatur di pemutar lokal
    const out = tvLocal ? 100 : v;
    if (tvLocal) tvLocal(clamp(v, 0, 100) / 100);
    try { tvWeb.setAudioMuted(out <= 0); } catch (e) { /* belum siap */ }
    tvExec('(()=>{const v=document.querySelector("video");if(v)v.volume=' + (clamp(out, 0, 100) / 100) + '})()');
  }
  function tvShareAudio(fn) {
    tvLocal = fn;
    if (!fn) tv.sentVol = -1;
    tvWebVol(tvWebMode() ? tv.vol : tvLast);
  }
  // tempel video sebagai tekstur layar TV: stream host (tamu) atau tangkapan untuk kamera HP
  // semua TV di rumah memperlihatkan tangkapan yang sama (tiap TV punya materialnya sendiri)
  const tvScreens = () => ents.filter((e) => e.use === 'tv').map((e) => e.g.getObjectByName('tvscreen')).filter(Boolean);
  function tvScreen(list) {
    list = list ? [].concat(list).filter(Boolean) : [];
    for (const [sc, map] of tvTexScs) {
      if (list.includes(sc) && ents.some((e) => e.g === sc.parent)) continue;
      sc.material.map = map; sc.material.needsUpdate = true; tvTexScs.delete(sc); idleDrawn = false;
    }
    if (!list.length || !tvTex || tvVid.readyState < 2) return;
    list.forEach((sc) => { if (!tvTexScs.has(sc)) { tvTexScs.set(sc, sc.material.map); sc.material.map = tvTex; sc.material.needsUpdate = true; tvTexAt = 0; } });
    // video ini tidak terpasang di DOM, jadi requestVideoFrameCallback tidak bisa diandalkan: unggah sendiri ~24fps
    const now = performance.now();
    if (now - tvTexAt >= 40) { tvTexAt = now; tvTex.needsUpdate = true; }
    idleDrawn = false;
  }
  function tvSetRemote(el) {
    tvScreen(null);
    if (tvTex) tvTex.dispose();
    tvVid = el; tvTex = null;
    if (tvOpen()) s3d.redraw();
    if (!el) return;
    tvTex = new T.VideoTexture(el); tvTex.colorSpace = T.SRGBColorSpace;
    el.onresize = () => { if (tvTex) { tvTex.dispose(); tvTexAt = 0; } }; // resolusi WebRTC bisa berubah; tekstur harus dialokasi ulang
  }
  function tvEnsureWeb() {
    if (tvWeb) return tvWeb;
    const w = document.createElement('webview');
    w.id = 'tvweb'; w.setAttribute('partition', 'persist:tv'); w.setAttribute('allowpopups', ''); w.setAttribute('tabindex', '-1');
    w.src = TVHOME; document.body.append(w); tvWeb = w;
    // selama distream ke tamu (480p) sumber tidak perlu HD, juga saat panel TV dibuka
    setInterval(() => { if (tvLocal || (tv.on && !tvWebMode())) tvExec(TVQUALITY); }, 3000);
    w.addEventListener('dom-ready', () => { tvReady = true; tvCssKey = null; tv.sentVol = -1; tvWebStyle(); });
    const nav = (e) => { if (!e || !e.isInPlace) tvCssKey = null; tv.sentVol = -1; tvWebStyle(); };
    w.addEventListener('did-navigate', nav);
    w.addEventListener('did-navigate-in-page', () => { tv.sentVol = -1; });
    // pindah ke halaman non-video (mis. login): hentikan stream saat itu juga
    const guard = (e) => { if (e.isMainFrame !== false && !tvIsVid(e.url) && window.DDTvShare) window.DDTvShare.stop(); };
    ['did-start-navigation', 'did-navigate', 'did-navigate-in-page'].forEach((ev) => w.addEventListener(ev, guard));
    return w;
  }
  // video hanya tampil di TV ruang tamu, TV mana pun yang diklik
  function tvEnt() {
    const all = ents.filter((e) => e.use === 'tv'), main = all.filter((e) => roomAt(e.g.position.x, e.g.position.z).main);
    return main.find((e) => e.type === 'tvbesar') || main[0] || all[0] || null;
  }
  function tvWebOpen(e) {
    if (!openScreen({ ...tvBoard(e, [1000, 700]), draw: tvDrawWeb, onClose: tvWebClose })) return;
    tv.ent = tvEnt();
    const w = tvEnsureWeb();
    w.style.visibility = 'hidden'; w.classList.add('br'); SFX.click();
    tvWebStyle(); tvWebVol(tv.vol);
  }
  // tempelkan browser ke bagian video pada layar 3D (setelah kamera berhenti)
  function tvWebPlace(settled) {
    const r = s3d.screenRect([0, 60, 960, 540]), st = tvWeb.style;
    st.visibility = settled ? 'visible' : 'hidden';
    if (r) Object.assign(st, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  }
  function tvWebClose() {
    tvWeb.classList.remove('br'); Object.assign(tvWeb.style, { left: '', top: '', width: '', height: '', visibility: '' });
    tv.on = tvIsVid(tvWebUrl()); tv.sentVol = -1; tvWebStyle();
    if (tv.on) { const u = tvWebUrl(), a = parseYT(u), b = parseYT(tv.src); if (!b || !a || a.id !== b.id) { tv.src = u; tvShare(u); } }
  }
  if (store) Promise.all([store.get(TVKEY), store.get('ytkey')]).then(([a, b]) => { const r = { ...a, ...b }, d = r[TVKEY]; if (typeof r.ytkey === 'string') tv.key = r.ytkey; if (d) { if (Array.isArray(d.list)) tv.list = d.list.filter((x) => x && typeof x.s === 'string').slice(0, 8); if (typeof d.vol === 'number') tv.vol = clamp(d.vol, 0, 100); } }).catch(() => {});
  const tvSave = () => store && Promise.resolve(store.set({ [TVKEY]: { list: tv.list, vol: tv.vol } })).catch(() => {});

  function parseYT(s) {
    s = String(s || '').trim(); if (!s) return null;
    if (/^(?=.*[\dA-Z_-])[\w-]{11}$/.test(s)) return { kind: 'v', id: s };
    if (/^UC[\w-]{22}$/.test(s)) return { kind: 'c', id: s };
    let u; try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
    const h = u.hostname.replace(/^www\.|^m\./, ''), seg = u.pathname.split('/').filter(Boolean), v = u.searchParams.get('v'), list = u.searchParams.get('list');
    if (h === 'youtu.be' && /^[\w-]{11}$/.test(seg[0] || '')) return { kind: 'v', id: seg[0] };
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(h)) return null;
    if (v && /^[\w-]{11}$/.test(v)) return { kind: 'v', id: v };
    if (['embed', 'live', 'shorts', 'v'].includes(seg[0]) && /^[\w-]{11}$/.test(seg[1] || '')) return { kind: 'v', id: seg[1] };
    if (seg[0] === 'channel' && /^UC[\w-]{22}$/.test(seg[1] || '')) return { kind: 'c', id: seg[1] };
    if (list && /^[\w-]+$/.test(list)) return { kind: 'l', id: list };
    if ((seg[0] || '').startsWith('@')) return { kind: 'handle' };
    return null;
  }
  function tvPost(func, args) {
    if (DESKTOP) { if (func === 'setVolume') tvWebVol(args[0]); return; }
    try { tvFrame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*'); } catch (e) { /* belum siap */ }
  }
  function tvPlay(src, title, o) {
    const y = parseYT(src);
    if (!y) { tvSay('Link tidak dikenali. Tempel link video/live YouTube atau ID channel (UC…).'); return false; }
    if (y.kind === 'handle') { tvSay('Handle @nama tidak bisa dipakai. Buka channelnya, salin link video live atau ID channel (UC…).'); return false; }
    const q = 'autoplay=1&mute=1&controls=0&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&disablekb=1&fs=0&enablejsapi=1' + (o && o.start > 3 ? '&start=' + o.start : '') + (/^https?:$/.test(location.protocol) ? '&origin=' + encodeURIComponent(location.origin) : '');
    tvFrame.src = y.kind === 'v' ? 'https://www.youtube.com/embed/' + y.id + '?' + q + '&loop=1&playlist=' + y.id
      : y.kind === 'c' ? 'https://www.youtube.com/embed/live_stream?channel=' + y.id + '&' + q
      : 'https://www.youtube.com/embed/videoseries?list=' + y.id + '&' + q;
    tv.on = true; tv.src = src.trim(); tv.sentVol = -1; tvSince = Date.now() - ((o && o.start) || 0) * 1000;
    if (!(o && o.remote)) { tv.list = [{ s: tv.src, t: title || (tv.list.find((x) => x.s === tv.src) || {}).t }, ...tv.list.filter((x) => x.s !== tv.src)].slice(0, 8); tvSave(); tvShare(tv.src, title); }
    [900, 2200, 4500].forEach((ms) => setTimeout(() => { if (tv.on) { tv.sentVol = -1; tvPost('unMute'); } }, ms));
    return true;
  }
  function tvOff(quiet) {
    tv.on = false; tvStream = false; tvScreen(null); if (tvVid) tvVid.volume = 0; tvSurf().style.opacity = '0';
    if (DESKTOP && tvWeb) { if (tvReady) tvWeb.loadURL(TVHOME).catch(() => {}); } else tvFrame.src = 'about:blank';
    if (quiet !== true && inH) tvShare(null); else tvPub = '';
  }
  // TV bersama di rumah: pemain lain memutar sumber yang sama, mulai dari posisi tayang sekarang
  function tvApply(s) {
    if (!s || !s.src) { tvWant = null; if (tv.on) tvOff(true); return; }
    const y = parseYT(s.src); if (!y || y.kind === 'handle') return;
    tv.ent = tvEnt();
    if (/[?&]dd_s=1/.test(s.src)) { // host streaming layarnya: tak perlu memuat YouTube di sini
      if (!tvStream) { if (DESKTOP && tvWeb) { if (tvReady) tvWeb.loadURL(TVHOME).catch(() => {}); } else tvFrame.src = 'about:blank'; }
      tvStream = true; tvWant = null; tv.on = true; tv.src = s.src; tvSurf().style.opacity = '0';
      return;
    }
    tvStream = false; tvScreen(null);
    const at = Math.max(0, +s.at || 0); // server mengirim detik berlalu
    const k = tvKey(s.src), q = /[?&]t=(\d+)/.exec(s.src), paused = /[?&]dd_p=1/.test(s.src);
    const off = y.kind === 'v' ? Math.round((q ? +q[1] : 0) + (paused ? 0 : at)) : 0;
    tvWant = y.kind === 'v' && (q || at) ? { key: k, t: off, paused, when: Date.now() } : null;
    tvPub = k; tvSt = null; tvPubT = 3;
    if (tv.on && tvKey(tv.src) === k) { // video sama: cukup samakan posisi, jangan dimuat ulang
      tv.src = s.src;
      if (!DESKTOP && tvWant) { tvPost('seekTo', [off, true]); tvPost(paused ? 'pauseVideo' : 'playVideo'); }
      tvPubT = 0;
      return;
    }
    if (DESKTOP) {
      const w = tvEnsureWeb(), url = y.kind === 'v' ? 'https://www.youtube.com/watch?v=' + y.id + (off > 3 ? '&t=' + off + 's' : '') : s.src.trim();
      tvCssKey = null; tv.on = true; tv.src = s.src; tv.sentVol = -1;
      if (tvReady) w.loadURL(url).catch(() => {}); else w.src = url;
    } else tvPlay(s.src, s.title, { remote: true, start: off });
  }
  const decodeEnt = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
  async function tvSearch(q) {
    q = q.trim(); if (!q) return;
    const key = s3d.get('key').trim() || tv.key;
    if (!key) { tvNeedKey = true; tvSay('Pencarian butuh YouTube Data API key (gratis: aktifkan "YouTube Data API v3" di Google Cloud Console).'); return; }
    tvSay('Mencari…');
    try {
      const u = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&safeSearch=moderate' + (tvLive ? '&eventType=live' : '') + '&q=' + encodeURIComponent(q) + '&key=' + encodeURIComponent(key);
      const r = await fetch(u), j = await r.json();
      if (!r.ok) { tvNeedKey = true; tvSay('Gagal: ' + ((j.error && j.error.message) || r.status)); return; }
      if (key !== tv.key) { tv.key = key; if (store) Promise.resolve(store.set({ ytkey: key })).catch(() => {}); }
      tvNeedKey = false;
      tvFound = (j.items || []).filter((x) => x.id && x.id.videoId).map((x) => {
        const th = x.snippet.thumbnails && (x.snippet.thumbnails.medium || x.snippet.thumbnails.default);
        return { s: 'https://www.youtube.com/watch?v=' + x.id.videoId, t: decodeEnt(x.snippet.title), c: decodeEnt(x.snippet.channelTitle), img: th && th.url };
      });
      tvSay(tvFound.length ? '' : 'Tidak ada hasil.');
    } catch (err) { tvSay('Gagal terhubung ke YouTube.'); }
  }
  function tvGo() {
    const v = s3d.get('url'); tvSay('');
    if (parseYT(v)) { if (tvPlay(v)) closeTv(); } else tvSearch(v);
  }

  // panggung 3D TV (lebar rancangan 1000)
  function tvVolume(ui, x, y, z, w) {
    ui.label('tv-vol-text', 'Volume ' + tv.vol, { x: x - w / 2 - 80, y, z, w: 120, h: 34, size: 18 });
    ui.slider('tv-vol', { x, y, z, w, value: tv.vol / 100, onChange: (k) => { tv.vol = Math.round(k * 20) * 5; if (tvWebMode()) tvWebVol(tv.vol); }, onEnd: () => tvSave() });
  }
  const tvTurnOff = () => { tvOff(); closeTv(); };
  // desktop: bingkai TV 3D; browser YouTube ditempel tepat di bukaannya
  function tvDrawWeb(ui) {
    const bar = (id, x, y, w, h, d, z, color) => ui.add(id, { pos: [x, y, z], sig: 'bar', make: (k) => k.slab(w, h, d, color, { r: 8, metalness: 0.4, roughness: 0.4 }) });
    bar('tv-back-panel', 0, 60, 960, 540, 14, -20, '#050507');
    // saat direkam kamera HP, browser HTML tidak ikut: video tangkapannya ditaruh tepat di belakangnya
    if (tvTex && !tvStream) ui.add('tv-video', { pos: [0, 60, -12], sig: tvTex.uuid, make: (k) => k.group(new T.Mesh(new T.PlaneGeometry(960, 540), new T.MeshBasicMaterial({ map: tvTex, toneMapped: false }))) });
    bar('tv-top', 0, 340, 1000, 20, 36, -8, '#23252e');
    bar('tv-bottom', 0, -220, 1000, 20, 36, -8, '#23252e');
    bar('tv-left', -490, 60, 20, 580, 36, -8, '#23252e');
    bar('tv-right', 490, 60, 20, 580, 36, -8, '#23252e');
    bar('tv-bar', 0, -290, 1010, 90, 30, -30, '#1a1c24');
    const nav = (id, x, label, go) => ui.button(id, { x, y: -290, w: 68, h: 52, label, onClick: () => { if (tvReady) go(); } });
    nav('tv-back', -450, '‹', () => { if (tvWeb.canGoBack()) tvWeb.goBack(); });
    nav('tv-fwd', -374, '›', () => { if (tvWeb.canGoForward()) tvWeb.goForward(); });
    nav('tv-home', -298, '⌂', () => tvWeb.loadURL(TVHOME).catch(() => {}));
    tvVolume(ui, -30, -290, 12, 180);
    ui.button('tv-watch', { x: 195, y: -290, w: 200, h: 52, label: 'Tonton di TV', on: true, onClick: closeTv });
    ui.button('tv-off', { x: 370, y: -290, w: 120, h: 52, label: 'Matikan', color: '#7f1d1d', onClick: tvTurnOff });
    ui.button('tv-x', { x: 465, y: -290, w: 56, h: 52, label: '✕', onClick: closeTv });
  }
  // tamu hanya dapat remote: volume dan tutup
  function tvDrawGuest(ui) {
    ui.add('tv-remote', { pos: [0, 0, -30], sig: 'remote', make: (k) => k.slab(440, 580, 40, '#23252e', { r: 60, metalness: 0.4, roughness: 0.4 }) });
    ui.add('tv-led', { pos: [0, 240, 0], sig: 'led', make: (k) => k.group(k.ball(14, '#ef4444', { emissive: '#ef4444', emissiveIntensity: 0.8 })) });
    ui.label('tv-title', 'TV — YouTube', { x: 0, y: 165, w: 340, h: 60, size: 32, weight: 700 });
    ui.label('tv-note', 'Hanya pemilik rumah', { x: 0, y: 90, w: 340, h: 40, size: 21, color: '#94a3b8' });
    ui.label('tv-note2', 'yang bisa mengganti acara.', { x: 0, y: 48, w: 340, h: 40, size: 21, color: '#94a3b8' });
    ui.label('tv-vol-text', 'Volume ' + tv.vol, { x: 0, y: -45, w: 200, h: 36, size: 22 });
    ui.slider('tv-vol', { x: 0, y: -100, z: 10, w: 300, value: tv.vol / 100, onChange: (k) => { tv.vol = Math.round(k * 20) * 5; }, onEnd: () => tvSave() });
    ui.button('tv-x', { x: 0, y: -205, z: 5, w: 220, h: 68, label: 'Tutup', color: '#7f1d1d', onClick: closeTv });
  }
  // kaset dimasukkan ke pemutar dulu, baru videonya jalan
  let tvInsert = '';
  function tvCassette(x) {
    if (tvInsert) return;
    tvInsert = x.s; SFX.click();
    setTimeout(() => {
      tvInsert = '';
      if (!tvOpen()) return;
      if (tvPlay(x.s, x.t)) closeTv(); else s3d.redraw();
    }, 550);
  }
  function tvDrawMenu(ui) {
    ui.field('url', { x: -140, y: 270, w: 640, h: 66, d: 30, placeholder: 'Cari video, atau tempel link / ID channel (UC…)', onEnter: tvGo });
    ui.button('tv-go', { x: 290, y: 270, w: 180, h: 66, d: 36, label: 'Cari / Putar', on: true, onClick: tvGo });
    ui.button('tv-x', { x: 440, y: 270, w: 72, h: 66, d: 36, label: '✕', color: '#7f1d1d', onClick: closeTv });
    ui.button('tv-live', { x: -340, y: 198, w: 290, h: 46, label: (tvLive ? '● ' : '○ ') + 'Hanya siaran langsung', size: 19, on: tvLive, onClick: () => { tvLive = !tvLive; } });
    if (tvNeedKey || !tv.key) ui.field('key', { x: 165, y: 198, w: 620, h: 46, placeholder: 'YouTube Data API key (untuk pencarian, sekali saja)', mask: true, onEnter: tvGo });
    if (tvMsg) ui.label('tv-msg', tvMsg, { x: 0, y: 147, w: 940, h: 34, size: 18, color: '#fca5a5' });

    const list = (tvFound || tv.list).slice(0, 8);
    if (!list.length) ui.label('tv-empty', 'Belum ada kaset. Cari video atau tempel link di atas.', { x: 0, y: -10, w: 700, h: 70, size: 24, color: '#94a3b8' });
    list.forEach((x, i) => {
      const cx = -345 + (i % 4) * 230, cy = 55 - Math.floor(i / 4) * 145, inserting = tvInsert === x.s;
      const img = x.img && tvThumb(x.img), name = x.t || x.s.replace(/^https?:\/\/(www\.)?/, '');
      ui.add('tv-item:' + x.s, {
        pos: inserting ? [100, -225, 60] : [cx, cy, 0], scale: inserting ? 0.5 : 1, rot: inserting ? [-1.3, 0, 0] : [0, 0, 0],
        hover: [0, 10, 40], sig: [name, x.c, !!img].join('|'), click: () => tvCassette(x),
        make: (k) => k.plate(216, 132, 44, '#15161c', (g) => {
          g.fillStyle = ['#f4efe2', '#fde68a', '#bfdbfe', '#fecaca'][i % 4]; g.fillRect(8, 8, 200, 116);
          if (img) g.drawImage(img, 45, 14, 126, 71);
          else {
            g.fillStyle = '#15161c'; g.fillRect(42, 24, 132, 50);
            [72, 144].forEach((rx) => { g.fillStyle = '#e5e7eb'; g.beginPath(); g.arc(rx, 49, 17, 0, Math.PI * 2); g.fill(); g.fillStyle = '#15161c'; g.beginPath(); g.arc(rx, 49, 6, 0, Math.PI * 2); g.fill(); });
          }
          k.write(g, name, 108, x.c ? 98 : 104, { size: 15, weight: 700, color: '#1f2937', max: 190 });
          if (x.c) k.write(g, x.c, 108, 115, { size: 12, color: '#4b5563', max: 190 });
        }),
      });
      if (!tvFound && !inserting) ui.button('tv-del:' + x.s, { x: cx + 94, y: cy + 56, z: 72, w: 36, h: 32, d: 14, label: '✕', size: 16, color: '#7f1d1d', onClick: () => { tv.list = tv.list.filter((y) => y !== x); tvSave(); } });
    });

    ui.add('tv-vcr', { pos: [0, -235, -20], sig: 'vcr', make: (k) => k.slab(990, 110, 90, '#2b2e38', { r: 12, metalness: 0.55, roughness: 0.35 }) });
    ui.add('tv-slot', { pos: [100, -225, 26], sig: 'slot', make: (k) => k.plate(200, 30, 6, '#050507', (g) => k.write(g, '▲ kaset', 100, 16, { size: 13, color: '#6b7390' })) });
    tvVolume(ui, -170, -235, 40, 260);
    ui.button('tv-off', { x: 290, y: -235, z: 34, w: 130, h: 54, label: 'Matikan', color: '#b91c1c', onClick: tvTurnOff });
    if (tvFound) ui.button('tv-recent', { x: 425, y: -235, z: 34, w: 118, h: 54, label: 'Riwayat', onClick: () => { tvFound = null; tvMsg = ''; } });
  }
  // panggung tepat di depan TV yang diklik
  function tvBoard(e, size = [1000, 660]) {
    const ent = e && e.use === 'tv' ? e : tvEnt(), sc = ent && ent.g.getObjectByName('tvscreen');
    let width = 1.6, yaw = p.yaw;
    const c = new T.Vector3(p.x - Math.sin(p.yaw) * 1.2, 1.4, p.z - Math.cos(p.yaw) * 1.2);
    if (sc) {
      sc.updateMatrixWorld(true);
      const n = new T.Vector3(0, 0, 1).transformDirection(sc.matrixWorld);
      c.setFromMatrixPosition(sc.matrixWorld).addScaledVector(n, 0.15);
      yaw = Math.atan2(n.x, n.z);
      width = Math.max(width, sc.geometry.parameters.width * new T.Vector3().setFromMatrixScale(sc.matrixWorld).x);
    }
    return { id: 'tv', pos: [c.x, Math.max(c.y, (width * size[1]) / size[0] / 2 + 0.1), c.z], yaw, width, size };
  }
  function openTv(e) {
    if (s3d.isOpen) return;
    if (DESKTOP && !visiting) { tvWebOpen(e); return; }
    if (!visiting) tv.ent = tvEnt();
    tvMsg = ''; tvFound = null; tvNeedKey = false; tvInsert = '';
    if (!openScreen({ ...tvBoard(e), tilt: 0.3, draw: visiting ? tvDrawGuest : tvDrawMenu })) return;
    // ditunda supaya tombol E yang membuka TV tidak ikut terketik
    SFX.click(); if (!visiting) setTimeout(() => tvOpen() && s3d.focus('url'), 0);
  }
  function closeTv() { if (tvOpen()) s3d.close(); }
  // homografi: persegi satuan -> 4 titik layar (TL,TR,BR,BL), dipakai sebagai CSS matrix3d
  function tvMatrix(q) {
    const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3];
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1; if (Math.abs(den) < 1e-6) return null;
    const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
    return 'matrix3d(' + [a / TVW, d / TVW, 0, g / TVW, b / TVH, e / TVH, 0, h / TVH, 0, 0, 1, 0, x0, y0, 0, 1].join(',') + ')';
  }
  const tvV = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()], tvC = new T.Vector3(), tvN = new T.Vector3(), tvQ = new T.Vector3();
  // video TV adalah HTML di atas kanvas: bagian yang tertutup benda 3D dipotong lewat clip-path
  const OCX = 32, OCY = 18, ocA = new T.Vector3(), ocB = new T.Vector3(), ocT3 = new T.Vector3(), ocCam = new T.Vector3(), ocS = new T.Sphere(), ocM = new T.Matrix4(), ocI = new T.Matrix4(), ocInv = new T.Matrix4(), ocHid = new Uint8Array(OCX * OCY);
  let ocT = 0, ocClip = '', ocSig = '', ocAge = 0;
  const ocSolid = (m) => { const a = Array.isArray(m) ? m[0] : m; return !!a && a.visible && a.colorWrite && !(a.transparent && (a.opacity < 0.6 || !a.depthWrite)); };
  function tvBlockers(sc, ent) {
    const list = [], dir = ocA.copy(tvC).sub(camera.position), dist = dir.length(), rad = Math.hypot(sc.geometry.parameters.width, sc.geometry.parameters.height) / 2;
    dir.divideScalar(dist || 1);
    scene.traverseVisible((o) => {
      if (!o.isMesh || !o.layers.test(camera.layers) || !ocSolid(o.material)) return;
      for (let q = o; q; q = q.parent) if (q === ent.g) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      ocS.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      const v = ocB.copy(ocS.center).sub(camera.position), t = v.dot(dir);
      if (t < -ocS.radius || t > dist + ocS.radius) return;
      if (Math.sqrt(Math.max(0, v.lengthSq() - t * t)) <= ocS.radius + rad * clamp((t + ocS.radius) / dist, 0, 1)) list.push(o);
    });
    return list;
  }
  // rasterisasi semua segitiga benda o (ruang lokal layar) ke grid oklusi
  function tvRaster(o, inv, cam, w, h) {
    const mat0 = Array.isArray(o.material) ? o.material[0] : o.material, pos = o.geometry.attributes.position, idx = o.geometry.index;
    const n = idx ? idx.count : pos.count, count = o.isInstancedMesh ? o.count : 1;
    let added = 0;
    for (let k = 0; k < count; k++) {
      ocM.multiplyMatrices(inv, o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(k, ocI); ocM.multiply(ocI); }
      let side = mat0.side === T.DoubleSide ? 0 : mat0.side === T.BackSide ? -1 : 1;
      if (ocM.determinant() < 0) side = -side; // skala cermin membalik urutan sudut
      for (let i = 0; i + 2 < n; i += 3) {
        ocA.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(ocM);
        ocB.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(ocM);
        ocT3.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(ocM);
        added += Perf.rasterTri(ocHid, OCX, OCY, w, h, cam, ocA, ocB, ocT3, side);
      }
    }
    return added;
  }
  function tvClipPath(sc, ent) {
    const list = tvBlockers(sc, ent); if (!list.length) return '';
    const w = sc.geometry.parameters.width, h = sc.geometry.parameters.height, cw = TVW / OCX, ch = TVH / OCY;
    const inv = ocInv.copy(sc.matrixWorld).invert(), cam = ocCam.copy(camera.position).applyMatrix4(inv), hid = ocHid.fill(0);
    let hidden = 0;
    for (const o of list) { hidden += tvRaster(o, inv, cam, w, h); if (hidden === OCX * OCY) break; }
    if (!hidden) return '';
    let d = '';
    for (let y = 0; y < OCY; y++) {
      let from = -1;
      for (let x = 0; x <= OCX; x++) {
        const free = x < OCX && !hid[y * OCX + x];
        if (free) { if (from < 0) from = x; } else if (from >= 0) { d += `M${from * cw} ${y * ch}H${x * cw}V${(y + 1) * ch}H${from * cw}Z`; from = -1; }
      }
    }
    return d ? `path("${d}")` : 'inset(100%)';
  }
  function tvTick(dt) {
    tvSync(dt);
    const surf = tvSurf();
    // kamera HP: gambar tangkapan TV harus ada di layar 3D karena video HTML tidak ikut terekam
    if (!tvStream) tvScreen(tvVid && !flat && (tv.on || tvWebMode()) && tv.ent ? tvScreens() : null);
    if (tvWebMode()) { tv.heard = SFX.muted ? 0 : tv.vol; if (ocClip) surf.style.clipPath = ocClip = ''; ocSig = ''; return; }
    // status TV bisa datang sebelum furnitur rumah dimuat, atau rumah dibangun ulang
    if (tv.on && !ents.includes(tv.ent)) tv.ent = tvEnt();
    const ent = tv.ent, sc = tv.on && ent ? ent.g.getObjectByName('tvscreen') : null;
    // video HTML selalu di atas kanvas, jadi disembunyikan selama ada layar 3D terbuka
    let show = !!sc && !flat && !inL && !s3d.isOpen;
    let dist = 0, near = false;
    if (sc && !inL) {
      sc.updateMatrixWorld(true);
      tvC.set(0, 0, 0).applyMatrix4(sc.matrixWorld);
      dist = camera.position.distanceTo(tvC);
      near = roomAt(tvC.x, tvC.z) === roomAt(p.x, p.z) && inRoom(p.x, p.z);
    }
    // suara hanya bergantung jarak dan ruangan, bukan arah pandang
    // TV terdekat di ruangan yang sama menentukan volume
    let ad = near ? dist : Infinity;
    if (tv.on && !inL && inRoom(p.x, p.z)) {
      const mine = roomAt(p.x, p.z), tvs = ents.filter((e) => e.use === 'tv');
      tvs.forEach((e) => { if (e !== ent && roomAt(e.g.position.x, e.g.position.z) === mine) ad = Math.min(ad, camera.position.distanceTo(e.g.position)); });
      // suara bocor lewat pintu terbuka / celah tanpa pintu ke ruangan tetangga: jarak lewat celah + redaman
      portals().forEach((q) => {
        if (q.a !== mine && q.b !== mine) return;
        if (q.door && (q.door.dAmt !== undefined ? q.door.dAmt < 0.3 : q.door.dOpen === 0)) return;
        const other = q.a === mine ? q.b : q.a, gap = camera.position.distanceTo(tvQ.set(q.x, q.y, q.z));
        tvs.forEach((e) => { if (roomAt(e.g.position.x, e.g.position.z) === other) ad = Math.min(ad, gap + tvQ.distanceTo(e.g.position) + 4); });
      });
    }
    const want = isFinite(ad) && !SFX.muted ? Math.round(clamp(1 - (ad - 1.5) / 10, 0, 1) * tv.vol / 5) * 5 : 0;
    tv.heard = want;
    if (tvVid) tvVid.volume = tvStream && tv.on ? want / 100 : 0;
    if (tvStream) {
      tvScreen(flat || !sc ? null : tvScreens()); surf.style.opacity = '0';
      return;
    }
    tv.volT -= dt; if (tv.on && want !== tv.sentVol && tv.volT <= 0) { tv.volT = 0.25; tv.sentVol = want; tvPost('setVolume', [want]); }
    // tangkapan TV sudah jadi tekstur layar 3D: tanpa overlay DOM, tanpa hitung oklusi
    if (sc && tvTexScs.has(sc) && !flat) { if (surf.style.opacity !== '0') surf.style.opacity = '0'; if (ocClip) surf.style.clipPath = ocClip = ''; ocSig = ''; return; }
    if (show) {
      const hw = sc.geometry.parameters.width / 2, hh = sc.geometry.parameters.height / 2;
      [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]].forEach(([x, y], i) => tvV[i].set(x, y, 0).applyMatrix4(sc.matrixWorld));
      tvN.set(0, 0, 1).transformDirection(sc.matrixWorld);
      show = near && tvN.dot(tvQ.copy(camera.position).sub(tvC)) > 0.05 && dist < 14;
      if (show) {
        const q = tvV.map((v) => { const c = tvQ.copy(v).applyMatrix4(camera.matrixWorldInverse); if (c.z > -0.05) return null; v.project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
        const m = q.every(Boolean) ? tvMatrix(q) : null;
        if (m) { surf.style.transform = m; surf.style.opacity = '1'; } else show = false;
      }
      if (show) {
        ocT -= dt;
        if (ocT <= 0) {
          ocT = 0.15; ocAge += 0.15;
          // hitung ulang saat posisi kamera/TV berubah (menoleh tidak mengubah oklusi), selain itu sesekali
          const sig = [...camera.position.toArray(), ...sc.matrixWorld.elements].map((v) => Math.round(v * 200)).join();
          if (sig !== ocSig || ocAge >= 0.9) {
            ocSig = sig; ocAge = 0;
            const clip = tvClipPath(sc, ent); if (clip !== ocClip) surf.style.clipPath = ocClip = clip;
          }
        }
      }
    }
    if (!show && surf.style.opacity !== '0') surf.style.opacity = '0';
  }
  function toggleDoor(e) {
    if (e.dOpen && DOORS.some((d) => d.e === e && p.x > d.x0 - 0.3 && p.x < d.x1 + 0.3 && p.z > d.z0 - 0.3 && p.z < d.z1 + 0.3)) return;
    e.dOpen = e.dOpen ? 0 : 1; e.dAmt = e.dAmt || 0; if (e.dOpen) SFX.open(); else SFX.close();
  }
  function needsTick(dt) {
    if (pact) {
      const u = pact.u, step = Math.min(dt, u.sec - pact.t);
      Object.entries(u.fx).forEach(([k, v]) => addNeed(k, (v * step) / u.sec));
      pact.t += dt; actFl.style.width = Math.min(100, (pact.t / u.sec) * 100) + '%';
      if (pact.dish && !pact.taken && pact.t >= pact.take) takePortion();
      while (u.snd && pact.si < u.snd.length && pact.t >= u.snd[pact.si][0]) { const f = SFX[u.snd[pact.si][1]]; if (f) f(); pact.si++; }
      const mv = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'escape'].some((k) => keys.has(k));
      if (mv) endAct(true); else if (pact.t >= u.sec) endAct(false);
    }
    Object.entries(NEEDS).forEach(([k, n]) => { addNeed(k, (-dt / n[2]) * (k === 'energy' && p.sit ? 0.5 : 1)); });
    needsAcc += dt; needsSaveT += dt;
    if (needsAcc > 0.25) { needsAcc = 0; drawNeeds(); }
    if (needsSaveT > 15) { needsSaveT = 0; saveNeeds(); }
  }
  if (store) store.get(PKEY).then((r) => {
    const d = r[PKEY]; if (!d || !d.v) return;
    const el = Math.min(1800, Math.max(0, (Date.now() - (d.ts || Date.now())) / 1000)) * 0.5;
    Object.keys(NEEDS).forEach((k) => { if (typeof d.v[k] === 'number') needs[k] = clamp(d.v[k] - el / NEEDS[k][2], 0.05, 1); });
  }).catch(() => {});
  drawNeeds();

  /* edit pemain: kamera orang ketiga yang menampilkan karakter langsung */
  const pbar = mk('div', 'editbar pedbar dc cust'), pcont = mk('div', 'pb-body');
  pbar.style.setProperty('--fx', '#f472b6');
  const ptitle = mk('b', ''), phint = mk('div', 'eb-hint', '');
  pbar.append(mk('div', 'eb-top', '').appendChild(ptitle).parentNode, pcont,
    mk('div', 'eb-row', '').appendChild(mk('button', 'eb-ok', DDIcon.label('check', 'Selesai (Esc)'), () => stopPlayerEdit())).parentNode,
    phint);
  document.body.append(pbar);
  async function startEditor(title, subject, content, prepare) {
    if (pedit || editing || flat) return;
    if (mode === 'open') await closeItem();
    if (mode !== 'free' || flat) return;
    if (document.pointerLockElement) document.exitPointerLock();
    if (p.sit) standUp();
    prepare();
    ptitle.replaceChildren(...[].concat(DDIcon.label('user', title)));
    phint.textContent = 'Seret di layar untuk memutar kamera mengelilingi ' + subject;
    pcont.replaceChildren(content());
    pedit = true; pang = 0; mode = 'busy'; keys.clear(); setHover(null); hint.style.opacity = 0; pbar.classList.add('on'); SFX.open();
  }
  function startPlayerEdit() {
    if (!window.DDPlayerUI) return;
    return startEditor('Edit pemain', 'karakter', window.DDPlayerUI, stepBackFromMirror);
  }
  /* dandani kucing: panel yang sama, kameranya menyorot kucing */
  function startCatEdit() {
    if (inL || visiting || cat.guest() || cat.holder()) { SFX.bump(); return; }
    return startEditor('Dandani kucing', 'kucing',
      () => window.DDCat.editor({ get: cat.getLook, set: cat.setLook, icon: catIcon, name: cat.getName, setName: cat.setName }),
      () => { cyaw = cat.pose(true); pcat = true; });
  }
  function catCam() {
    const s = cat.size(), c = cat.pos, a = cyaw + pang, d = 0.8 + 0.55 * s;
    let x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    if (inRoom(c.x, c.z)) { const r = roomAt(c.x, c.z); x = clamp(x, r.x0 + 0.2, r.x1 - 0.2); z = clamp(z, r.z0 + 0.2, r.z1 - 0.2); }
    camera.position.set(x, c.y + 0.12 + 0.55 * s, z);
    // geser sasaran ke kanan supaya kucing tidak tertutup panel
    const shift = innerWidth > 700 ? (394 / innerWidth) * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * d : 0;
    camera.lookAt(c.x + Math.cos(a) * shift, c.y + 0.3 * s, c.z - Math.sin(a) * shift); camera.updateMatrixWorld();
  }
  // mundurkan pemain dari cermin/loker supaya kamera edit (di antara pemain & benda) punya jarak pandang
  function stepBackFrom(g) {
    const m = g.position, r = g.rotation.y, nx = Math.sin(r), nz = Math.cos(r);
    if (Math.hypot(p.x - m.x, p.z - m.z) > 4.5) return;
    const room = roomAt(m.x + nx * 0.6, m.z + nz * 0.6);
    for (const d of [3.6, 3.3, 3.0, 2.7, 2.2, 1.7]) for (const side of [0, 0.6, -0.6, 1.2, -1.2]) {
      const x = m.x + nx * d + nz * side, z = m.z + nz * d - nx * side;
      if (p.up ? upFurn(p.up, x, z) || !window.DDBuild.stairStep(p.up, p.x, p.z, x, z, rooms) : roomAt(x, z) !== room || blocked(x, z)) continue;
      p.x = x; p.z = z; p.vx = p.vz = 0; p.yaw = r; p.pitch = -0.05; tw = null; return;
    }
  }
  const stepBackFromMirror = () => { if (mirrorG.parent) stepBackFrom(mirrorG); };
  function openLocker(e) {
    if (pact || !window.DDPlayerUI) return;
    startEditor('Ganti baju', 'karakter', window.DDPlayerUI, () => stepBackFrom(e.g));
  }
  function stopPlayerEdit() {
    if (!pedit) return;
    if (pcat) { pcat = false; cat.pose(false); }
    pedit = false; mode = 'free'; pbar.classList.remove('on'); canvas.classList.remove('drag'); hint.style.opacity = 1; idleDrawn = false; SFX.close();
  }
  window.DDRoom.playerEdit = { start: startPlayerEdit, stop: stopPlayerEdit, get active() { return pedit; } };
  window.DDRoom.catEdit = { start: startCatEdit };
  const photo = window.DDPhoto.create({
    canvas,
    canEnter: () => mode === 'free' && !flat && !editing && !pedit && !gameOpen() && !mpOpen() && !catNaming() && !tvOpen(),
    enter() {
      if (pact) endAct(true);
      mode = 'busy'; zoom = false; keys.clear(); p.vx = p.vz = 0; setHover(null);
      if (document.pointerLockElement) document.exitPointerLock();
      SFX.open();
      // mulai dari depan karakter, menghadap ke arahnya
      const d = 2.4, cr = roomAt(p.x, p.z), ins = inRoom(p.x, p.z);
      let x = p.x - Math.sin(p.yaw) * d, z = p.z - Math.cos(p.yaw) * d;
      if (ins) { x = clamp(x, cr.x0 + 0.3, cr.x1 - 0.3); z = clamp(z, cr.z0 + 0.3, cr.z1 - 0.3); }
      return { x, y: p.fy + p.ey, z, yaw: Math.atan2(x - p.x, z - p.z), pitch: -Math.atan2(0.45, Math.max(0.5, Math.hypot(x - p.x, z - p.z))), fov: FOV };
    },
    exit() { mode = 'free'; body.visible = false; myEmo = null; idleDrawn = false; SFX.close(); },
    pose(emo) { myEmo = emo; myEmoT = emo ? Infinity : 0; },
    time() { if (yard && !inL) yard.cycleTime(); },
    shoot(filter) {
      // render sekali dengan resolusi tinggi; salin di task yang sama sebelum buffer WebGL dibuang
      renderer.setPixelRatio(Math.min(3840 / innerWidth, Math.max(2, devicePixelRatio || 1))); renderer.setSize(innerWidth, innerHeight, false);
      post.render(scene, camera);
      const out = document.createElement('canvas'), g = out.getContext('2d'); out.width = canvas.width; out.height = canvas.height;
      g.filter = filter; g.drawImage(canvas, 0, 0);
      resize(); post.render(scene, camera); SFX.click();
      return out;
    },
  });
  const books = window.DDBooks.create({
    T, renderer, screen: s3d,
    place() {
      const it = !trash.has('stack') && items.find((i) => i.id === 'stack'), a = it ? it.focus.az : p.yaw;
      const x = it ? it.focus.tx + Math.sin(a) * 0.55 : p.x - Math.sin(a) * 1.5, z = it ? it.focus.tz + Math.cos(a) * 0.55 : p.z - Math.cos(a) * 1.5;
      return { pos: [x, 1.45, z], yaw: a, width: 2.2 };
    },
    enter() { mode = 'busy'; zoom = false; keys.clear(); p.vx = p.vz = 0; setHover(null); hint.style.opacity = 0; if (document.pointerLockElement) document.exitPointerLock(); SFX.open(); },
    exit() { if (mode === 'busy') mode = 'free'; hint.style.opacity = 1; resize(); SFX.close(); },
    restore() { resize(); },
    onChange(list) { bookState = list; bookSync(); },
    sfx() { SFX.click(); },
    skin() { return avCfg.skin; },
    // kedua tangan dipakai buku: kucing diturunkan dulu
    taken() { if (cat.carried()) cat.carry(); },
  });
  addEventListener('wheel', (e) => {
    if (!books.held || mode !== 'free' || DDRc.builder.active || editing || pedit || gameOpen() || e.target !== canvas && !locked || Math.abs(e.deltaY) < 1) return;
    books.zoom(0, Math.exp(-e.deltaY * 0.0015));
  }, { passive: true });
  let pdrag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!pedit || e.button !== 0) return;
    e.stopImmediatePropagation(); pdrag = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.classList.add('drag');
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!pedit || pdrag === null) return;
    e.stopImmediatePropagation(); pang -= (e.clientX - pdrag) * 0.01; pdrag = e.clientX;
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!pedit) return;
    e.stopImmediatePropagation(); pdrag = null; canvas.classList.remove('drag');
  }, true);
  addEventListener('keydown', (e) => {
    if (!pedit || e.key !== 'Escape') return;
    e.stopImmediatePropagation(); e.preventDefault(); stopPlayerEdit();
  }, true);

  /* pilih lokasi barang dulu (lantai atau dinding), baru tukang mengantarnya */
  const SOFT = ['karpet', 'sofa', 'kasur', 'kursisantai', 'beanbag', 'bangku', 'kursimakan'];
  function startPlace(type) {
    cancelPlace();
    const F = FURN[type];
    if (!editing || !F || addedCount() >= MAXADD) { SFX.bump(); return; }
    const floor = !F.hole && !F.wallItem;
    const e = spawn(type, 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), 0, 0, 0, 0, SOFT.includes(type) || window.DDFurnVar.isSoft(type) ? PAL[Math.floor(Math.random() * PAL.length)] : undefined); if (!e) return;
    setBase(e, curBase());
    if (F.outdoor && !outdoorFit(0, 0, Math.max(e.ext.hx, e.ext.hz), Math.max(e.ext.hx, e.ext.hz))) { removeEnt(e); ebSel.textContent = 'Halaman sudah penuh'; SFX.bump(); return; }
    e.ghost = true; place = { e, floor, down: null }; select(null); hbar.classList.remove('on'); setCat(false);
    if (floor) {
      // pratinjau tidak boleh menabrak pemain atau menyeret barang di atas meja
      if (e.col) { const l = e.col.type === 'r' ? solids : discs, i = l.indexOf(e.col.arr); if (i >= 0) l.splice(i, 1); }
      e.carried = [];
      // lapangan diputar kelipatan 90° supaya muat di halaman
      const rot = F.outdoor ? Math.round(p.yaw / (Math.PI / 2)) * (Math.PI / 2) : p.yaw;
      moveEnt(e, p.x - Math.sin(p.yaw) * 2.6, p.z - Math.cos(p.yaw) * 2.6, rot); select(e);
    } else e.g.visible = false;
    ebSel.textContent = floor ? F.name + ': arahkan mouse lalu klik lokasinya · R/Q putar · seret untuk menoleh · klik kanan / Esc batal' : 'Gerakkan mouse ke dinding lalu klik untuk memasang · klik kanan / Esc batal';
    canvas.classList.add('hot'); SFX.click();
  }
  function cancelPlace() {
    if (!place) return;
    if (place.stair) { dropStairGhost(place.stair); place = null; select(null); canvas.classList.remove('hot'); return; }
    const e = place.e; place = null; select(null); removeEnt(e); canvas.classList.remove('hot');
  }
  // barang kecil boleh ditaruh di atas meja, selebihnya ke lantai
  function floorPt(cx, cy, self) {
    if (!self.floorOnly && !self.outdoor) {
      ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects(ents.filter((o) => o.table && o !== self).map((o) => o.g), true)[0];
      if (h) return h.point;
    }
    return planePt(cx, cy, self.base || 0);
  }
  function aimPlace(cx, cy) {
    if (place.stair) { const pt = planePt(cx, cy, curBase()); return pt ? aimStair(pt.x, pt.z) : false; }
    const e = place.e;
    if (place.floor) {
      const pt = floorPt(cx, cy, e); if (pt) moveEnt(e, pt.x, pt.z, e.g.rotation.y);
      return !!pt;
    }
    const w = wallPt(cx, cy); e.g.visible = !!w; if (w) moveWall(e, w);
    return !!w;
  }
  const dragged = (e) => place.down && Math.hypot(e.clientX - place.down.x, e.clientY - place.down.y) > 5;
  canvas.addEventListener('pointermove', (e) => {
    if (!editing || !place) return;
    if (e.buttons) { if (dragged(e)) place.down.moved = true; return; } // sedang menoleh
    e.stopImmediatePropagation(); aimPlace(e.clientX, e.clientY);
  }, true);
  canvas.addEventListener('pointerdown', (e) => {
    if (!editing || !place) return;
    if (e.button === 2) { e.stopImmediatePropagation(); e.preventDefault(); cancelPlace(); ebSel.textContent = 'Klik objek untuk memilih'; return; }
    if (e.button === 0) place.down = { x: e.clientX, y: e.clientY, moved: false };
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!editing || !place || !place.down || e.button !== 0) return;
    const skip = place.down.moved || dragged(e); place.down = null; if (skip) return;
    if (!aimPlace(e.clientX, e.clientY)) { SFX.bump(); return; }
    if (place.stair) { commitStair(); return; }
    const ent = place.e; place = null; canvas.classList.remove('hot'); select(null);
    orderEnt(ent); saveLayout(); SFX.open();
    ebSel.textContent = ent.name + ' dipesan, tunggu tukang datang';
  }, true);
  addEventListener('keydown', (e) => {
    if (!editing || !place || e.key !== 'Escape') return;
    e.stopImmediatePropagation(); e.preventDefault(); cancelPlace();
  }, true);

  function pickEnt(cx, cy) {
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    for (const h of ray.intersectObjects(ents.filter((e) => e.g.visible).concat([...linkDoors.values()], stairEnts.filter((e) => sameLv(e.stair.r.y0, curBase()) && e.g.parent && e.g.parent.visible)).map((e) => e.g), true)) {
      let o = h.object; while (o && !o.userData.ent) o = o.parent;
      if (o) return { ent: o.userData.ent, point: h.point };
    }
    return null;
  }
  function planePt(cx, cy, y) {
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction; if (Math.abs(d.y) < 1e-4) return null;
    const t = (y - o.y) / d.y; return t > 0 && t < 60 ? { x: o.x + d.x * t, z: o.z + d.z * t } : null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!editing || e.button !== 0 || PH.placing || place) return;
    const hit = pickEnt(e.clientX, e.clientY);
    if (!hit) { select(null); return; }
    e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId);
    select(hit.ent); if (hit.ent.link) return; // pintu antarruangan menempel di sambungan: bisa dihapus, tidak digeser
    if (hit.ent.stair) {
      const st = hit.ent.stair, y = st.r.y0 || 0, q = planePt(e.clientX, e.clientY, y) || { x: st.ist.x, z: st.ist.z };
      egrab = { ent: hit.ent, y, ox: st.ist.x - q.x, oz: st.ist.z - q.z, sx: e.clientX, sy: e.clientY, moved: false }; canvas.classList.add('drag'); return;
    }
    hit.ent.carried = hit.ent.table ? carryOf(hit.ent) : null;
    egrab = { ent: hit.ent, y: hit.point.y, ox: hit.ent.g.position.x - hit.point.x, oz: hit.ent.g.position.z - hit.point.z, sx: e.clientX, sy: e.clientY, moved: false };
    canvas.classList.add('drag');
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!editing) return;
    if (egrab) {
      e.stopImmediatePropagation();
      if (!egrab.moved && Math.hypot(e.clientX - egrab.sx, e.clientY - egrab.sy) < 4) return;
      egrab.moved = true;
      if (egrab.ent.stair) { dragStair(egrab, e.clientX, e.clientY); return; }
      if (egrab.ent.wall) { const w = wallPt(e.clientX, e.clientY); if (w) moveWall(egrab.ent, w); return; }
      const pt = planePt(e.clientX, e.clientY, egrab.y);
      if (pt) { const g = egrab.ent.g; moveEnt(egrab.ent, pt.x + egrab.ox, pt.z + egrab.oz, g.rotation.y); }
    } else if (!drag) canvas.classList.toggle('hot', !!pickEnt(e.clientX, e.clientY));
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!editing || !egrab) return;
    e.stopImmediatePropagation(); const g = egrab; egrab = null; g.ent.carried = null; canvas.classList.remove('drag');
    if (g.moved) { if (g.ent.stair) { rebuildHouse(); saveHouse(); } else { if (g.ent.hole) rebuildHouse(); saveLayout(); } SFX.click(); }
  }, true);
  addEventListener('keydown', (e) => {
    if (!editing || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'r' || k === 'q') rotSel(k === 'q' || e.shiftKey ? -1 : 1);
    else if (k === 'delete' || k === 'backspace') delSel();
    else if (k === 'escape' || k === 'enter') stopEdit();
    else if (k !== 'e') return;
    e.stopImmediatePropagation(); e.preventDefault();
  }, true);
  // tata letak lama (tanpa versi) mendapat perabot rumah bawaan sekali saja
  function workPos() {
    const pos = {};
    ents.forEach((e) => {
      if (e.added || e.wall) return;
      if (WORK_DESK.includes(e.id)) pos[e.id] = [e.home.x + 3.0, e.home.z + 12.9, e.home.rot, e.home.sup];
      else if (BACK_HOME.includes(e.id)) pos[e.id] = [e.home.x, e.home.z, e.home.rot, e.home.sup];
      else if (WORK_ABS[e.id]) pos[e.id] = [...WORK_ABS[e.id], e.home.sup];
    });
    return pos;
  }
  // versi 10: WC diperkecil (isinya ikut digeser) serta jam dan kalender terpasang di ruang utama
  // versi 11: papan GitHub terpasang di dinding depan ruang utama
  // versi 12: papan Kanban terpasang di dinding barat ruang kerja (ruang utama bila ruang kerja sudah dihapus)
  // versi 13: mesin kopi di dapur dan akuarium di dinding depan ruang utama
  function upgradeLayout(d) {
    if (!(d.v >= 10)) upgradeV10(d);
    if (!(d.v >= 11) && !d.add.some((a) => a.type === 'github')) d.add.push({ id: 'w0github', type: 'github', p: [-2.2, 5.97, Math.PI, 2.2] });
    if (!(d.v >= 12) && !d.add.some((a) => a.type === 'kanban')) {
      const w = rooms.find((r) => r.id === 'r4');
      d.add.push({ id: 'w0kanban', type: 'kanban', p: w ? [w.x0 + 0.03, (w.z0 + w.z1) / 2, Math.PI / 2, 2.4] : [-4.4, 5.97, Math.PI, 2.2] });
    }
    if (!(d.v >= 13)) {
      const k = rooms.find((r) => r.id === 'r1');
      if (!d.add.some((a) => a.type === 'mesinkopi')) d.add.push({ id: 'w0mesinkopi', type: 'mesinkopi', p: k ? [k.x1 - 1.5, k.z0 + 0.32, 0, 0] : [-1.2, 5.65, Math.PI, 0] });
      if (!d.add.some((a) => a.type === 'akuarium')) d.add.push({ id: 'w0akuarium', type: 'akuarium', p: [1.7, 5.66, Math.PI, 0] });
    }
    if (!(d.v >= 14)) {
      // versi 14: Interaction Recorder pindah ke ruang kerja (tetap di ruang utama bila ruang kerja sudah dihapus)
      const w = rooms.find((r) => r.id === 'r4');
      d.pos = { ...d.pos, recorder: w ? [w.x1 - 0.95, Math.min(w.z1 - 0.8, w.z0 + 3.8), -Math.PI / 2, 0] : [-5.6, -1.4, 0.6, 0] };
    }
    if (!(d.v >= 15)) {
      // versi 15: sisa alat dev di ruang tamu pindah ke ruang kerja (posisi bawaan), papan GitHub ikut
      const w = rooms.find((r) => r.id === 'r4');
      const OLD = { diff: [3.4, -1.8, 0, 0], state: [7.3, -3.2, -Math.PI / 2, 0], dom: [5.6, 1.1, 0, 0], errors: [5.6, 3.0, 0, 0], chaos: [-5.4, 2.0, 0, 0], nav: [5.0, -5.96, 0, 3.1] };
      d.pos = { ...d.pos };
      Object.entries(OLD).forEach(([id, q]) => { if (w) delete d.pos[id]; else d.pos[id] = q; });
      const gh = d.add.find((a) => a.id === 'w0github');
      if (w && gh) gh.p = [w.x0 + 2.7, w.z0 + 0.03, 0, 2.2];
    }
    if (!(d.v >= 16)) {
      // versi 16: furnitur hiburan di ruang tamu
      [['piano', 7.65, -2.7, -Math.PI / 2], ['arcade', 4.6, -5.55, 0], ['jamfokus', -7.75, 1.8, Math.PI / 2], ['cuaca', 7.65, 4.6, -Math.PI / 2]].forEach(([type, x, z, rot]) => {
        if (!d.add.some((a) => a.type === type)) d.add.push({ id: 'w0' + type, type, p: [x, z, rot, 0] });
      });
    }
    if (!(d.v >= 17) && !d.add.some((a) => a.type === 'galon')) {
      // versi 17: galon air di pojok dapur (ruang utama bila dapur sudah dihapus); bak cuci tinggal untuk cuci tangan
      const k = rooms.find((r) => r.id === 'r1');
      d.add.push({ id: 'w0galon', type: 'galon', p: k ? [k.x1 - 0.5, k.z0 + 0.3, 0, 0] : [-2.1, 5.72, Math.PI, 0] });
    }
    // versi 18: ruangan tidak lagi terang sendiri, jadi tiap ruangan diberi lampu
    if (!(d.v >= 18)) window.DDLamps.addDefaults(d.add, rooms);
    d.v = 18;
    return d;
  }
  function upgradeV10(d) {
    const inOld = (q) => q && q[0] >= -19 && q[0] < -14 && q[1] >= 0 && q[1] <= 6;
    const fit = (q, m) => [clamp(q[0], -17 + m, -14 - m), clamp(q[1], 1.5 + m, 4.5 - m), q[2], q[3]];
    const at = (q, x, z) => Math.abs(q[0] - x) < 0.01 && Math.abs(q[1] - z) < 0.01;
    const moved = { toilet: [-17.2, 0.4], cuci: [-18.77, 3.0], shower: [-18.4, 5.4], jendela_k: [-15.6, 0.03] };
    d.add = (d.add || []).filter((a) => !(a.type === 'jendela_k' && a.p && at(a.p, -16.2, 5.97))).map((a) => {
      if (!inOld(a.p)) return a;
      const old = moved[a.type];
      if (old && at(a.p, ...old)) {
        const [, x, z] = a.type === 'jendela_k' ? [a.type, -15.5, 1.53] : DEF_FURN.find((f) => f[0] === a.type);
        return { ...a, p: [x, z, a.p[2], a.p[3]] };
      }
      const F = FURN[a.type];
      return { ...a, p: fit(a.p, F && (F.hole || F.wallItem) ? 0.03 : 0.45) };
    });
    Object.entries(d.pos || {}).forEach(([id, q]) => { if (inOld(q)) d.pos[id] = fit(q, 0.45); });
    [['jam', 3.05], ['kalender', 2.0]].forEach(([type, y]) => {
      if (!d.add.some((a) => a.type === type)) d.add.push({ id: 'w0' + type, type, p: [2.4, -5.97, 0, y] });
    });
    d.v = 10;
  }
  function seedLayout(d) {
    if (d && d.v >= 18) return { d, fresh: false };
    return { d: upgradeLayout(seedBase(d)), fresh: true };
  }
  function seedBase(d) {
    if (d && d.v >= 9) return d;
    if (d && d.v === 5) {
      // migrasi: TV ruang tamu jadi TV besar, rak digeser agar tidak bertabrakan
      d.add = (d.add || []).map((a) => (a.id === 'n3tv' ? { ...a, type: 'tvbesar' } : a.id === 'n4rak' && a.p && Math.abs(a.p[0] + 1.6) < 0.01 ? { ...a, p: [-2.7, a.p[1], a.p[2], a.p[3]] } : a));
      d.v = 6;
    }
    if (d && d.v === 6) {
      // migrasi: tempat makan/minum kucing bawaan, kecuali pemain sudah punya sendiri
      d.add = d.add || [];
      if (!d.add.some((a) => a.type === 'makan' || a.type === 'minum')) d.add.push({ id: 'n90makan', type: 'makan', p: [-5.6, -5.3, 0, 0] }, { id: 'n91minum', type: 'minum', p: [-4.9, -5.3, 0, 0] });
      d.v = 7;
    }
    if (d && d.v === 7) {
      // migrasi: kursi kantor di dapur & teras diganti varian kursi lain, plus beberapa kursi baru
      const R = Math.PI, swap = { d4kursi: 'kursimakan', d5kursi: 'kursimakan', n9kursi: 'kursisantai' };
      d.add = (d.add || []).map((a) => (swap[a.id] && a.type === 'kursi' ? { ...a, type: swap[a.id], p: a.id === 'n9kursi' && a.p && Math.abs(a.p[2] + R / 2) < 0.01 ? [a.p[0], a.p[1], R / 2, a.p[3]] : a.p } : a));
      const have = new Set(d.add.map((a) => a.id));
      [{ id: 'n92kursisantai', type: 'kursisantai', p: [-1.6, 8.0, -R / 2, 0] }, { id: 'n93beanbag', type: 'beanbag', c: 0xe11d48, p: [2.2, -2.2, R + 0.4, 0] },
        { id: 'n94beanbag', type: 'beanbag', c: 0x2563eb, p: [-2.2, -2.2, R - 0.4, 0] }, { id: 'n95bangku', type: 'bangku', c: 0xf59e0b, p: [-11.6, 4.6, 0, 0] }]
        .forEach((a) => { if (!have.has(a.id)) d.add.push(a); });
      d.v = 8;
    }
    // migrasi: TV bawaan kamar tidur dihapus
    const bedTv = (a) => a.type === 'tv' && /^d\d+tv$/.test(a.id);
    if (d && d.v === 8) { d.add = (d.add || []).filter((a) => !bedTv(a)); d.v = 9; return d; }
    const add = ((d && d.add) || []).filter((a) => !/^n\d+/.test(a.id) && !bedTv(a));
    const out = { pos: { ...((d && d.pos) || {}), ...workPos() }, add, v: 9 };
    if (!d || !d.v) DEF_FURN.forEach(([type, x, z, rot, c], i) => out.add.push({ id: 'd' + i + type, type, c, p: [x, z, rot, 0] }));
    NEW_FURN.forEach(([type, x, z, rot, c], i) => out.add.push({ id: 'n' + i + type, type, c, p: [x, z, rot, 0] }));
    return out;
  }
  const loadLayout = (d) => { const s = seedLayout(d); applyLayout(s.d); if (s.fresh) saveLayout(); defUp.layout = true; defUpTry(); };
  if (store) store.get(LKEY).then((r) => loadLayout(r[LKEY])).catch(() => loadLayout(null)); else { defUp.house = defUp.fresh = true; loadLayout(null); }

  /* ---------- buka / tutup fitur ---------- */
  const panels = () => window.DDPanels || {};
  let activeCustom = null;
  function setCustom(id) {
    if (activeCustom && activeCustom !== id) panels()[activeCustom].hide();
    activeCustom = id || null;
    document.body.classList.toggle('custom', !!id);
    document.body.classList.toggle('side', !!(id && panels()[id].side));
    if (id) panels()[id].show();
  }
  function showPanel(id, render) {
    const it = items.find((i) => i.id === id);
    if (it) {
      panel.style.setProperty('--fx', it.color);
      $('pname').textContent = it.title; $('pgroup').textContent = it.group;
      $('picon').replaceChildren(icon(id));
    }
    panel.classList.remove('in'); void panel.offsetWidth;
    if (CUSTOM[id]) setCustom(id);
    else { setCustom(null); if (render) { App.params = {}; if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id); App.open(id); } }
    panel.classList.add('show');
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('in')));
  }
  const DEVLOCK = new Set(['spotify']);
  // isi pengaturan dipasang ke tab Pengaturan di HP (multi.js)
  window.DDRoom.settings = {
    get available() { return !flat; },
    open(el) { if (flat) return; el.append(appHeader); gfx.settings($('gfx')); wall.settings($('gset')); boards.settings($('ghset')); window.DDSholat.settings($('sholatset')); },
  };
  let noteEl = null, noteT = 0;
  function note(msg, quiet) {
    if (!noteEl) { noteEl = document.createElement('div'); noteEl.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:60;padding:8px 16px;border-radius:99px;background:rgba(15,17,23,.92);border:1px solid #3a4258;color:#e6e8ee;font:600 13px system-ui;pointer-events:none;transition:opacity .25s;opacity:0'; document.body.append(noteEl); }
    noteEl.textContent = msg; noteEl.style.opacity = 1; clearTimeout(noteT); noteT = setTimeout(() => { noteEl.style.opacity = 0; }, 2200); if (!quiet) SFX.bump();
  }
  async function openItem(it, direct) {
    if (mode !== 'free') return;
    // rak buku membuka perpustakaan; panel Tech Stack tetap bisa dibuka dari tombol di dalamnya
    if (it.id === 'stack' && !direct) {
      if (books.held) { books.shelve('stack'); return; }
      mode = 'busy'; setHover(null); hint.style.opacity = 0; keys.clear(); SFX.open();
      if (document.pointerLockElement) document.exitPointerLock();
      await turnTo(it, 500);
      mode = 'free';
      if (!flat) books.open(visiting ? null : () => openItem(it, true), undefined, shelfFor('stack'));
      return;
    }
    if (visiting && !DEVLOCK.has(it.id)) { note('Komputer & alat dev di rumah orang tidak bisa dipakai'); return; }
    if (it.id === 'spotify' && window.DDMusic) { openSpotify(); return; }
    if (CUSTOM[it.id] && !panels()[it.id]) return;
    mode = 'busy'; setHover(null); hint.style.opacity = 0; keys.clear(); SFX.open();
    if (document.pointerLockElement) document.exitPointerLock();
    await turnTo(it, 650);
    if (flat) return;
    cur = it.id; mode = 'open';
    showPanel(it.id, true);
    if (it.id === 'pc1' && inH && !visiting && pcSnap) { clearInterval(pcLive); pcSnap(); pcLive = setInterval(pcSnap, 1500); }
  }
  async function closeItem() {
    if (flat || mode !== 'open') return;
    mode = 'busy'; SFX.close(); clearInterval(pcLive); pcLive = 0;
    if (cur === 'pc1' && pcSnap) await pcSnap();
    panel.classList.remove('in'); App.cleanup.forEach((f) => f()); App.cleanup = []; await sleep(250); if (flat) return; panel.classList.remove('show'); setCustom(null);
    mode = 'free'; cur = null; hint.style.opacity = 1;
  }
  addEventListener('hashchange', async () => {
    if (flat || mode !== 'open') return;
    const it = items.find((i) => i.id === location.hash.slice(1));
    if (!it || it.id === cur || (visiting && !DEVLOCK.has(it.id))) return;
    mode = 'busy'; panel.classList.remove('in', 'show');
    await turnTo(it, 700);
    if (flat) return;
    cur = it.id; showPanel(it.id, false); mode = 'open';
  });
  $('closeP').addEventListener('click', closeItem);
  $('mode3d').addEventListener('click', () => { SFX.toggle(); setFlat(!flat); if (store) store.set({ [KEY]: !flat }); });

  function resize() {
    const w = innerWidth, h = innerHeight, V = window.DDPhoneCam;
    // saat merekam, kanvas harus cukup besar untuk frame kamera HP 1080×1920
    const ratio = window.DDPhone && window.DDPhone.recording ? Math.max(pr, V.W / w, V.H / h) : pr;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); idleDrawn = false;
  }
  addEventListener('resize', resize);

  /* ---------- grafis ---------- */
  const MIRROR_SIZE = { low: [160, 240], med: [320, 480], high: [1024, 1536] };
  const fpsEl = document.createElement('div'); fpsEl.id = 'fpsmeter'; document.body.appendChild(fpsEl);
  let envTex = null, envSoft = false, fpsN = 0, fpsAt = performance.now();
  const hdLight = new T.Vector3(), hdSun = new T.Color(1, 0.9, 0.72), hdMoon = new T.Color(0.55, 0.65, 1);
  const lightBlend = window.DDPost.createLightBlend(T);
  // "studio" mini sebagai sumber pantulan (IBL): langit-langit hangat, jendela sejuk, dinding redup.
  // softbox (gaya HD): panel lebar terang dari depan-kiri atas sebagai cahaya utama yang lembut
  function makeEnv(softbox) {
    const env = new T.Scene(), pm = new T.PMREMGenerator(renderer);
    const plane = (w, h, color, k, pos, rx, ry) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
      m.material.color.multiplyScalar(k); m.position.set(...pos); m.rotation.set(rx, ry, 0); env.add(m);
    };
    env.add(new T.Mesh(new T.BoxGeometry(12, 8, 12), new T.MeshBasicMaterial({ color: 0x1b1e2b, side: T.BackSide })));
    plane(5, 5, 0xffd9ac, softbox ? 1.7 : 2.4, [0, 3.9, 0], Math.PI / 2, 0);
    if (softbox) {
      plane(4.5, 3, 0xfff3e4, 4, [-3.4, 2.4, 3.4], 0, 0);
      env.children[env.children.length - 1].lookAt(0, 0, 0);
    }
    plane(6, 3, 0x8fb4ff, 1.4, [-5.9, 0.8, 0], 0, Math.PI / 2);
    plane(6, 2, 0xb794ff, 0.7, [5.9, 0.2, 0], 0, -Math.PI / 2);
    plane(11, 11, 0x5a4334, 0.6, [0, -3.9, 0], -Math.PI / 2, 0);
    const tex = pm.fromScene(env, 0.04).texture;
    pm.dispose();
    env.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return tex;
  }
  function applyGfx() {
    const c = gfx.cfg;
    const max = Math.min(devicePixelRatio, 1.5) * c.res;
    scaler = Perf.createResScaler({ min: Math.min(0.65, max), max }); pr = max;
    const hdOn = gfx.style === 'hd';
    post.configure(hdOn ? { ...c, hd: true, rays: c.hdRays, blur: c.hdBlur, dof: c.hdDof } : c);
    if (hd) hd.configure(c, hdOn);
    hdfx.configure(c, hdOn);
    if (yard) yard.setScatter(hdOn ? c.hdScatter : 0);
    // dengan cahaya lingkungan, hemisfer dikurangi dan matahari dikuatkan agar bentuk benda lebih tegas
    const soft = hdfx.state.softbox;
    if (envTex && envSoft !== soft) { envTex.dispose(); envTex = null; }
    if (c.env && !envTex) { envTex = makeEnv(soft); envSoft = soft; }
    scene.environment = c.env ? envTex : null;
    hemiBase = c.env ? 0.65 : 1.05; sunBase = c.env ? 1.7 : 1.1;
    hemi.intensity = hemiBase * ambK; sun.intensity = sunBase * ambK; sun.color.setHex(c.env ? 0xfff0dc : 0xffffff);
    floorMat.roughness = c.env ? 0.55 : 0.85;
    rooms.forEach((r) => { if (r.fm) r.fm.roughness = floorMat.roughness; });
    sun.castShadow = c.shadow > 0;
    if (c.shadow && sun.shadow.mapSize.x !== c.shadow) {
      sun.shadow.mapSize.set(c.shadow, c.shadow);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    lights.setSize(c.lights);
    // anti-alias pantulan: tepi objek di target render kecil merayap/berkedip saat kamera bergerak
    mirrorQ = c.mirror; mSmallAt = 0;
    const ms = { low: 2, med: 2, high: 4 }[c.mirror];
    mirrorMesh.material = c.mirror === 'high' ? mirrorPlanar : mirrorProbeMat;
    if (mirrorRT.samples !== ms) { mirrorRT.dispose(); mirrorRT.samples = ms; }
    mirrorRT.setSize(...MIRROR_SIZE[c.mirror]);
    scene.traverse((o) => {
      const map = o.material && o.material.map;
      if (map && map.isCanvasTexture && map.anisotropy !== c.aniso) { map.anisotropy = c.aniso; map.needsUpdate = true; }
    });
    fpsEl.style.display = gfx.showFps ? 'block' : 'none';
    renderer.shadowMap.needsUpdate = true;
    resize();
  }
  function countFps(now) {
    fpsN++;
    if (now - fpsAt < 500) return;
    if (gfx.showFps) fpsEl.textContent = Math.round((fpsN * 1000) / (now - fpsAt)) + ' FPS · ' + pr.toFixed(2) + 'x';
    fpsN = 0; fpsAt = now;
  }

  /* ---------- loop ---------- */
  let last = performance.now(), lastBump = 0, frame = 0, lastHit = null, wasFree = false, lockTries = 0, lockAt = 0, shadowSig = '', shadowDirty = false, warmed = false, boot = $('boot');
  // shadow map hanya dihitung ulang bila pencetak bayangan bergerak (cek ulang berkala untuk sisanya)
  function scheduleShadow() {
    // Ruang Bersama & Studio di luar jangkauan bayangan matahari: tidak ada yang perlu dihitung ulang
    if (p.x >= 100) return;
    const doors = [...ents.filter((e) => e.door), ...linkDoors.values()].map((e) => (e.dAmt || 0).toFixed(2)).join();
    const sig = cat.pos.x.toFixed(1) + ',' + cat.pos.z.toFixed(1) + '|' + doors;
    if (sig !== shadowSig || editing || pedit || remote.size) { shadowSig = sig; shadowDirty = true; }
    if ((shadowDirty && frame % 3 === 0) || frame % 30 === 0) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
  }
  // kamera game (vcam.js): memotret karakter untuk meeting di tab browser
  const vCam = new T.PerspectiveCamera(44, 16 / 9, 0.1, 60), vView = new T.Vector4(), vOut = document.createElement('canvas');
  function shootVcam(now) {
    const V = window.DDVcam, atDesk = mode === 'open' && !trash.has('kursi');
    if (myEmo && now > myEmoT) myEmo = null;
    // di depan komputer: duduk di kursi meja; selain itu kamera "selfie" mengikuti pemain, di dalam maupun luar rumah
    if (atDesk) { poseAv(body, parts, chair.position.x, chair.position.z, chair.rotation.y, 0, 1.45, true, 0, 0, myEmo); body.position.y = chair.position.y; holdItems(body, parts, null, myPhone(), 1.45); }
    else poseBody();
    const lv = V.level;
    window.DDAvatar.talk(parts, lv > 0.08 ? { on: true, open: lv * (0.55 + 0.45 * Math.abs(Math.sin(now / 75))), wide: 0.35, round: 0.1 } : null);
    const ax = atDesk ? chair.position.x : p.x, az = atDesk ? chair.position.z : p.z, ay = atDesk ? chair.position.y : p.fy + (p.sit ? p.ey - 1.45 : 0);
    const face = atDesk ? chair.rotation.y : p.yaw, ins = inRoom(ax, az);
    let cx = ax - Math.sin(face) * 1.7, cz = az - Math.cos(face) * 1.7;
    if (ins && !atDesk) { const cr = roomAt(ax, az); cx = clamp(cx, cr.x0 + 0.3, cr.x1 - 0.3); cz = clamp(cz, cr.z0 + 0.3, cr.z1 - 0.3); }
    vCam.position.set(cx, ay + 1.68, cz);
    vCam.lookAt(ax, ay + 1.3, az);

    const cv = renderer.domElement, pxr = renderer.getPixelRatio(), k = Math.min(1, cv.width / V.W, cv.height / V.H);
    const w = Math.floor(V.W * k), h = Math.floor(V.H * k), was = body.visible, viewWas = viewSig, fpV = [aG.visible, fxG.visible, heldG.visible];
    aG.visible = fxG.visible = heldG.visible = false;
    if (vOut.width !== V.W) { vOut.width = V.W; vOut.height = V.H; vOut.getContext('2d', { willReadFrequently: true }); }
    // atap & langit mengikuti posisi kamera ini, bukan kamera pemain
    const skyWas = skyDome.visible, groundWas = ground.visible, skyPos = skyDome.position.clone();
    body.visible = true; applyView(ins ? lvOfCam(ax, az) ?? 0 : null);
    skyDome.visible = ground.visible = ax < 100; skyDome.position.set(vCam.position.x, 0, vCam.position.z);
    renderer.getViewport(vView);
    renderer.setViewport(0, 0, w / pxr, h / pxr); renderer.setScissor(0, 0, w / pxr, h / pxr); renderer.setScissorTest(true);
    renderer.render(scene, vCam);
    // harus disalin di task yang sama, sebelum buffer kanvas dibuang
    vOut.getContext('2d').drawImage(cv, 0, cv.height - h, w, h, 0, 0, V.W, V.H);
    renderer.setScissorTest(false); renderer.setViewport(vView);
    body.visible = was; applyView(viewWas); [aG.visible, fxG.visible, heldG.visible] = fpV;
    skyDome.visible = skyWas; ground.visible = groundWas; skyDome.position.copy(skyPos);
    V.publish(vOut);
  }
  // suara TV untuk rekaman: stream host (tamu) atau tangkapan webview (desktop)
  const tvAudio = () => {
    const stream = tvStream ? tvVid && tvVid.srcObject : window.DDTvShare && window.DDTvShare.audio();
    return stream ? { stream, gain: tv.heard / 100 } : null;
  };
  // kamera HP (phonecam.js): dirender di pojok kanvas lalu disalin, sebelum render utama menimpanya
  const phoneCam = window.DDPhoneCam.create({ note: (text) => note(text), onRecord: () => resize(), canSwitch: () => mode === 'free' && !editing && !pedit && !books.held, tvAudio, playAudio: () => window.DDPlay.audio() });
  window.DDPhone = phoneCam;
  const phoneView = new T.PerspectiveCamera(60, 9 / 16, 0.05, 200);
  let phoneWasLive = false;
  function shootPhone(reading) {
    const atDesk = mode === 'open' && !trash.has('kursi');
    if (myEmo && performance.now() > myEmoT) myEmo = null;
    if (atDesk) { poseAv(body, parts, chair.position.x, chair.position.z, chair.rotation.y, 0, 1.45, true, 0, 0, myEmo); body.position.y = chair.position.y; holdItems(body, parts, null, myPhone(), 1.45); }
    else poseBody();
    if (cat.carried() && !myEmo) cradle(parts);
    const lv = phoneCam.level();
    window.DDAvatar.talk(parts, lv > 0.08 ? { on: true, open: lv * (0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 75))), wide: 0.35, round: 0.1 } : null);
    const who = atDesk ? { x: chair.position.x, z: chair.position.z, y: chair.position.y, eye: 1.45, yaw: chair.rotation.y, pitch: 0 }
      : { x: p.x, z: p.z, y: p.fy, eye: p.ey, yaw: p.yaw, pitch: p.pitch };
    const shot = window.DDPhoneCam.cameraPose(phoneCam.front, who, inRoom(who.x, who.z) ? roomAt(who.x, who.z) : null);
    phoneView.fov = shot.fov; phoneView.updateProjectionMatrix(); phoneView.position.set(...shot.pos); phoneView.lookAt(...shot.target);

    const cv = renderer.domElement, pxr = renderer.getPixelRatio(), V = window.DDPhoneCam, k = Math.min(1, cv.width / V.W, cv.height / V.H);
    const w = Math.floor(V.W * k), h = Math.floor(V.H * k), was = body.visible;
    body.visible = phoneCam.front;
    // tangan aksi (makan, mandi, …) menempel di kamera pemain: kamera belakang melihat persis dari situ, kamera depan tanpa tangan itu
    const hands = aG.visible, fx = fxG.visible, held = heldG.visible, rear = !phoneCam.front, page = rear && books.reading, panel = rear && s3d.isOpen;
    let near = 0.05;
    if (!rear) aG.visible = fxG.visible = heldG.visible = false;
    else if (panel) {
      // panel 3D dibingkai utuh dalam video tegak; benda di belakang mata pemain dipotong agar dinding tidak menghalangi
      phoneView.fov = 80;
      const v = s3d.view(80, V.W / V.H), look = new T.Vector3(...v.look);
      phoneView.position.set(...v.pos); phoneView.lookAt(look);
      near = Math.max(near, phoneView.position.distanceTo(look) - camera.position.distanceTo(look));
    } else if (hands) { phoneView.position.copy(camera.position); phoneView.quaternion.copy(camera.quaternion); }
    phoneView.near = near; phoneView.updateProjectionMatrix();
    renderer.getViewport(vView);
    renderer.setViewport(0, 0, w / pxr, h / pxr); renderer.setScissor(0, 0, w / pxr, h / pxr); renderer.setScissorTest(true);
    if (page) books.overlay(V.W / V.H);
    else {
      phonePost.configure(gfx.style === 'hd' ? { ...gfx.cfg, hd: true, rays: gfx.cfg.hdRays, blur: 0, dof: gfx.cfg.hdDof } : gfx.cfg); phonePost.render(scene, phoneView, [w, h]);
      if (panel) s3d.paint(renderer, phoneView);
      else if (rear && reading) books.overlay(V.W / V.H);
    }
    phoneCam.frame(cv, 0, cv.height - h, w, h);
    renderer.setScissorTest(false); renderer.setViewport(vView);
    body.visible = was; aG.visible = hands; fxG.visible = fx; heldG.visible = held;
  }
  // jendela diminimize/di tray bisa membuat requestAnimationFrame berhenti: kamera tetap harus jalan
  let lastTick = 0;
  setInterval(() => {
    const V = window.DDVcam, now = performance.now();
    if (!V || !V.live || flat || books.reading || now - lastTick < 250) return;
    if (V.due(now)) { shootVcam(now); idleDrawn = false; }
  }, 40);

  const HOVER_C = new T.Color(0x3a4cc8);
  const dbgView = window.DDDebugView.create(T, renderer, scene, {
    canUse: () => !flat && !gameOpen() && !kelEd(),
    wheelFree: (e) => (e.target === canvas || locked) && !bcam.on && !builder.active && !DDRc.builder.active && mode === 'free',
    changed: (on, view) => { idleDrawn = false; note(on ? 'Debug culling: ' + view + ' (F4 ganti kamera)' : 'Debug culling mati', true); },
  });
  // atap & plafon dibuka hanya untuk kamera debug, tangan di depan kamera pemain disembunyikan
  function renderDebug() {
    if (!dbgView.on || photo.active || gameOpen() || s3d.isOpen) { dbgView.hide(); return; }
    const hidden = [...roofs, aG, fxG, heldG];
    Object.values(PARTS).forEach((P) => P.roof.children.forEach((c) => { if (!c.userData.ent) hidden.push(c); }));
    if (!pedit && !(mode === 'open' && !trash.has('kursi'))) poseBody();
    dbgView.render(camera, { player: { x: p.x, y: p.fy, z: p.z, yaw: p.yaw }, show: [body], hidden });
  }
  function tick(now) {
    requestAnimationFrame(tick);
    lastTick = performance.now();
    const focused = document.hasFocus();
    // saat fokus ikuti vsync monitor: membatasi 60 di layar 144Hz membuat jarak antar-frame tidak rata (patah-patah saat menoleh)
    if (!focused && now - last < 32) return; // jendela tak fokus cukup ±30 fps
    const cap = gfx.cfg.fps;
    if (cap && now - last < 1000 / cap - 3) return;
    // editor Studio menutupi layar dan punya viewport sendiri: dunia di belakangnya cukup ±4 fps
    const covered = document.body.classList.contains('kl-editing');
    if (covered && now - last < 250) return;
    // panel TV menutupi hampir seluruh ruangan: sisakan GPU untuk memutar video & meng-encode stream ke tamu
    if (tvWebMode() && seatK === 1 && now - last < 45) return;
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    if (books.active && (mode !== 'busy' || gameOpen() || flat)) books.close();
    if (s3d.isOpen && (mode !== 'busy' || gameOpen() || flat)) s3d.close();
    if (flat) { phoneCam.stop(); return; }
    const camDue = !!window.DDVcam && window.DDVcam.due(now);
    const phoneDue = phoneCam.due(now);
    if (phoneWasLive && !phoneCam.live) phonePost.release();
    phoneWasLive = phoneCam.live;
    if (window.DDTvShare) window.DDTvShare.record(phoneWasLive);
    // jendela tersembunyi: hanya kamera meeting yang tetap digambar
    if (document.hidden) { if (camDue) { shootVcam(now); idleDrawn = false; } return; }
    // arena menutupi seluruh layar: rumah tidak perlu digambar
    if (window.DDArena && window.DDArena.isOpen && !camDue && !phoneDue) return;
    const t = now / 1000;
    // buku di tangan hanya tampil saat berjalan/duduk biasa, bukan saat tangan sedang dipakai hal lain
    const reading = mode === 'free' && !editing && !pedit && !gameOpen() && !pact && !photo.active && !wall.isOpen && aCt.w < 0.02;
    myBook = books.held; books.hud(reading);
    if (myBook && cat.carried()) cat.carry();
    if (bookKey !== bookRackKey()) bookSync();
    stepTween(now);
    // sebelum jeda panel: bola & catur tetap berjalan untuk tamu walau host sedang membuka komputer
    if (window.DDGames && DDGames.update && DDGames.update(dt, ents, { x: p.x, z: p.z, v: Math.hypot(p.vx, p.vz) }, loungeApi.at)) idleDrawn = false;
    if (window.DDSports && DDSports.update(dt, ents)) idleDrawn = false;
    if (DDPartyApp.update(dt, ents)) idleDrawn = false;
    if (nature.update(dt, ents, p)) idleDrawn = false;
    // membaca buku: ruangan tidak digambar, hanya buku (itu pun bila berubah)
    // kanvas baru saja dipakai kamera HP: halaman layar penuh harus digambar ulang
    if (books.reading) { dbgView.hide(); if (phoneDue) { shootPhone(false); books.repaint(); } books.frame(dt); return; }
    // ruangan tanpa lampu gelap; saat mengedit tetap terlihat supaya lampunya bisa dipasang
    const indoor = indoors();
    const amb = window.DDLamps.ambient(indoor, editing || (indoor && window.DDLamps.lit(roomAt(camera.position.x, camera.position.z), ents.filter((e) => e.g.userData.lamp && !e.ghost).map((e) => e.g.position))));
    if (amb.light !== ambK) {
      ambK = Math.abs(amb.light - ambK) < 0.01 ? amb.light : ambK + (amb.light - ambK) * Math.min(1, dt * 4);
      hemi.intensity = hemiBase * ambK; sun.intensity = sunBase * ambK; idleDrawn = false;
    }
    // Mode Fokus: lampu meredup pelan
    const exposure = Math.min(amb.exposure, focus.dimmed ? 0.7 : inL && lMode === 'bioskop' && videoTex ? 0.75 : 1.3), gap = exposure - renderer.toneMappingExposure;
    if (gap) { renderer.toneMappingExposure = Math.abs(gap) < 0.01 ? exposure : renderer.toneMappingExposure + gap * Math.min(1, dt * 2); idleDrawn = false; }
    // panel terbuka menutupi ruangan: gambar sekali saja lalu istirahat
    if (mode === 'open' && idleDrawn && !camDue && !phoneDue && !(activeCustom && panels()[activeCustom].live)) return;
    if (mode !== 'open') idleDrawn = false;
    frame++;
    if (mode === 'free' && focused && !covered && !tvWebMode() && gfx.cfg.adaptive && (!cap || cap >= 60)) {
      const next = scaler.sample(raw, now);
      if (next !== null) { pr = next; resize(); }
    }
    if (editing && p.sit) standUp();
    if (bcam.on && (mode !== 'free' || inL || visiting || pedit || !(editing || builder.active))) camOff();
    if (p.sit) { const k = Math.min(1, dt * 6); p.x += (p.sit.tx - p.x) * k; p.z += (p.sit.tz - p.z) * k; }
    if (mode === 'free' && !p.sit && (pact || DDRc.builder.active)) { p.vx = p.vz = 0; }
    if (bcam.on) {
      const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), r = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), sp = bcam.dist * (keys.has('shift') ? 1.6 : 0.8);
      if (keys.has('arrowleft')) bcam.yaw += dt * 1.8; if (keys.has('arrowright')) bcam.yaw -= dt * 1.8;
      bcam.tx = clamp(bcam.tx + (-Math.sin(bcam.yaw) * f + Math.cos(bcam.yaw) * r) * sp * dt, -24, 24); bcam.tz = clamp(bcam.tz + (-Math.cos(bcam.yaw) * f - Math.sin(bcam.yaw) * r) * sp * dt, -24, 24);
      p.x = bcam.tx; p.z = bcam.tz; p.up = bcam.up; p.uy = upY(bcam.up); p.vx = p.vz = 0; if (f || r) idleDrawn = false;
    }
    if (mode === 'free' && !p.sit && !pact && !DDRc.builder.active && !bcam.on) {
      let f = 0, r = 0;
      if (keys.has('w') || keys.has('arrowup')) f += 1; if (keys.has('s') || keys.has('arrowdown')) f -= 1;
      if (keys.has('d')) r += 1; if (keys.has('a')) r -= 1;
      if (keys.has('arrowleft')) p.yaw += dt * 1.8; if (keys.has('arrowright')) p.yaw -= dt * 1.8;
      const sp = (keys.has('shift') ? 4.6 : 2.8) * (needs.energy < 0.1 ? 0.65 : 1) * (riding ? 2 : 1);
      const wx = -Math.sin(p.yaw) * f + Math.cos(p.yaw) * r, wz = -Math.cos(p.yaw) * f - Math.sin(p.yaw) * r, len = Math.hypot(wx, wz) || 1;
      const k = Math.min(1, dt * 10);
      p.vx += ((f || r ? (wx / len) * sp : 0) - p.vx) * k; p.vz += ((f || r ? (wz / len) * sp : 0) - p.vz) * k;
      const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
      let hit = false;
      const stuck = !p.up && blocked(p.x, p.z), stuckUp = upFurn(p.up, p.x, p.z);
      // di tangga/rooftop posisinya diatur stairStep, di luar itu tumbukan biasa
      const move = (x, z) => {
        const s = p.x > 100 ? undefined : window.DDBuild.stairStep(p.up, p.x, p.z, x, z, rooms);
        if (s) { const c = s.up && rooms.find((o) => o.on === s.up && inR(o, x, z)); if (c && !stuckUp && furnHit(x, z, c.y0)) return false; p.up = s.up; } else if (s === null || (!stuck && blocked(x, z))) return false;
        p.x = x; p.z = z; return true;
      };
      if (!move(nx, p.z)) { if (Math.abs(p.vx) > 1.2) hit = true; p.vx = 0; }
      if (!move(p.x, nz)) { if (Math.abs(p.vz) > 1.2) hit = true; p.vz = 0; }
      if (hit && now - lastBump > 400) { SFX.bump(); lastBump = now; }
      const before = Math.floor(p.bob / (Math.PI / 2));
      p.bob += Math.hypot(p.vx, p.vz) * dt * 2.4;
      if (Math.floor(p.bob / (Math.PI / 2)) !== before) {
        const surface = terrain && p.x < 100 && !p.up && !inRoom(p.x, p.z) ? terrain.step(p.x, p.z, p.yaw) : null;
        SFX.step(keys.has('shift'), surface);
      }
    }
    p.ey += ((p.sit ? p.sit.ey : EYE) - p.ey) * Math.min(1, dt * 7);
    bikeTick();
    // dicek tiap frame: atap bisa diganti atau pemain dipindahkan (gerbang, reset) saat masih di atas
    if (p.up && !bcam.on) { const s = p.x > 100 ? null : window.DDBuild.stairStep(p.up, p.x, p.z, p.x, p.z, rooms); if (s) p.uy = s.y; else p.up = null; }
    p.fy += ((p.up ? p.uy : floorAt(p.sit ? p.sit.tx : p.x, p.sit ? p.sit.tz : p.z)) - p.fy) * Math.min(1, dt * 8);
    if (photo.active && (mode !== 'busy' || gameOpen())) photo.exit();
    { const fov = photo.active ? photo.fov : gameOpen() ? 50 : zoom && mode === 'free' && !pedit && !DDRc.builder.active ? ZOOM_FOV : FOV; if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); idleDrawn = false; } }
    camera.position.set(p.x, p.fy + p.ey + (p.sit ? 0 : Math.sin(p.bob * 2) * 0.022), p.z);
    camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
    // di Ruang Bersama/Studio (x = 200) rumah di kejauhan tertutup dinding: jangan ikut digambar
    { const far = p.x >= 100 ? 120 : 200; if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); } }
    actCam(dt); seatCam(dt);
    const fly = DDRc.builder.fly(dt, keys);
    if (fly) { camera.position.fromArray(fly.pos); camera.lookAt(...fly.look); camera.updateMatrixWorld(); }
    else if (bcam.on) {
      const cp = Math.cos(bcam.pitch), by = upY(bcam.up) + 0.5;
      camera.position.set(bcam.tx + Math.sin(bcam.yaw) * cp * bcam.dist, Math.max(0.4, by + Math.sin(bcam.pitch) * bcam.dist), bcam.tz + Math.cos(bcam.yaw) * cp * bcam.dist);
      camera.lookAt(bcam.tx, by, bcam.tz); camera.updateMatrixWorld(); idleDrawn = false;
    }
    heldG.visible = !!dishes.held && mode === 'free' && !pact && !editing && !pedit && !photo.active && !gameOpen() && !books.held && !fly;
    // animasi daun pintu (berayun halus ke status buka/tutup)
    const animDoor = (e) => {
      const lv = e.g.userData.leaves, D = window.DDDoors; if (!lv) return;
      if (!e.dInit) { e.dInit = 1; if (e.dOpen === undefined) { e.dOpen = 1; e.dAmt = 1; } D.pose(lv, e.dAmt || 0); idleDrawn = false; }
      const tgt = e.dOpen ? 1 : 0, cur = e.dAmt || 0; if (Math.abs(tgt - cur) < 0.002) { if (cur !== tgt) { e.dAmt = tgt; D.pose(lv, tgt); } return; }
      e.dAmt = cur + (tgt - cur) * Math.min(1, dt * 8); D.pose(lv, e.dAmt); idleDrawn = false;
    };
    ents.forEach((e) => { if (e.door) animDoor(e); }); linkDoors.forEach(animDoor);
    // atap disembunyikan saat kamera di dalam rumah, supaya tepi/garis atap tak pernah mengintip dari dalam
    const viewLv = fly ? null : bcam.on ? (builder.active && !bcam.up ? null : upY(bcam.up)) : lvOfCam(camera.position.x, camera.position.z);
    cullRooms(photo.active || pedit || pcat || inL ? null : viewLv, camera);
    if (applyView(viewLv)) idleDrawn = false;
    if (pcat) {
      if (inL) stopPlayerEdit(); else { catCam(); body.visible = false; idleDrawn = false; }
    } else if (pedit) {
      const a = p.yaw + pang, d = 3, cr = roomAt(p.x, p.z), ins = inRoom(p.x, p.z);
      camera.position.set(ins ? clamp(p.x - Math.sin(a) * d, cr.x0 + 0.4, cr.x1 - 0.4) : p.x - Math.sin(a) * d, p.fy + p.ey + 0.15, ins ? clamp(p.z - Math.cos(a) * d, cr.z0 + 0.4, cr.z1 - 0.4) : p.z - Math.cos(a) * d);
      camera.lookAt(p.x, p.fy + p.ey - 0.55, p.z); camera.updateMatrixWorld();
      poseBody(); body.visible = true; idleDrawn = false;
    }
    if (photo.active) {
      const c = photo.update(dt, p);
      camera.position.set(c.x, c.y, c.z); camera.rotation.set(c.pitch, c.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
      poseBody(); if (cat.carried() && !myEmo) cradle(parts); body.visible = true; idleDrawn = false;
      applyView(lvOfCam(c.x, c.z));
    }
    if (mode === 'free') { if ((frame & 1) === 0) lastHit = aim(); setHover(editing || gameOpen() || wall.isOpen || (p.up && !lvRoom()) || builder.active || DDRc.builder.active ? null : lastHit); }
    if (DDRc.builder.active && (mode !== 'free' || editing || pedit || inL || visiting || builder.active)) DDRc.builder.stop();
    if (DDRc.builder.update()) idleDrawn = false;
    if (builder.active && (mode !== 'free' || editing || pedit || inL || visiting)) builder.stop();
    if (builder.update(dt, p.x < 100 && yard ? yard.rainLevel : 0)) idleDrawn = false;
    if (delivery.update(dt)) idleDrawn = false;
    if (editing && selEnt) selBox.setFromObject(selEnt.g);
    const wantLock = !TOUCH && mode === 'free' && !editing && !pedit && !bcam.on && !catNaming() && !tvOpen() && !gameOpen() && !wall.isOpen && !DDRc.builder.active;
    if (wantLock && !wasFree) lockTries = 12;
    if (wantLock && !locked && lockTries > 0 && now - lockAt > 250) { lockAt = now; lockTries--; tryLock(); }
    if (!wantLock || locked) lockTries = 0;
    wasFree = wantLock;
    skyDome.visible = ground.visible = p.x < 100; skyDome.position.set(camera.position.x, 0, camera.position.z);
    if (yard) { yard.update(dt, camera, p.x >= 100, indoors()); SFX.rain(p.x < 100 ? yard.rainLevel : 0, indoors(), yard.storm); }
    if (terrain) { terrain.group.visible = p.x < 100; if (terrain.update(dt, yard ? yard.rainLevel : 0)) idleDrawn = false; }
    if (hd && hd.active) {
      const out = p.x < 100 && !indoors(), si = yard ? yard.skyInfo() : null;
      hd.update(dt, now, { sky: si, outdoors: out });
      if (gfx.cfg.env) scene.environment = (out && hd.skyEnv) || envTex;
      const light = lightBlend.update(dt, out && !!si, sun.position, hdSun, si && hdLight.set(si.sun[0], si.sun[1], si.sun[2]), si && (si.night > 0.5 ? hdMoon : hdSun));
      post.setLight(light.dir, light.color, light.amount);
    } else lightBlend.reset();
    if (p.x < 100) hdfx.update(dt, ents, camera.position);
    // tangan & benda yang dipegang tidak menulis depth: DOF akan memburamkannya
    post.setDof(!editing && !pedit && !aG.visible && !heldG.visible);
    if (editing && (frame % 15) === 0 && hbar.classList.contains('on')) hRefresh();
    // animasi objek
    gsph.rotation.y = t * 0.5;
    ents.forEach((e) => { if (e.type === 'akuarium') swimFish(e.g.userData.aqua, t, dt); });
    if (spinVinyl) spinVinyl(dt);
    if (wall.tick(ents)) idleDrawn = false;
    if (window.DDSholat.tickBoards(ents)) idleDrawn = false;
    if (!inL && boards.tick(ents)) idleDrawn = false;
    robotTick(dt, t); cat.update(dt, t); catBarTick(); tvTick(dt); updateRemotes(dt); needsTick(dt);
    if (hallOn) { if (hallHooks.frame) hallHooks.frame(dt, t); idleDrawn = false; }
    slabs.forEach((m, i) => { m.position.y = 1.2 + i * 0.22 + Math.sin(t * 1.5 + i) * 0.05; m.rotation.y = t * 0.4 + i * 0.5; });
    const blink = 0.5 + 0.5 * Math.sin(t * 7); dome.material.emissiveIntensity = 0.3 + blink; alarmLight.intensity = 1 + blink * 6; beam.rotation.y = t * 6;
    leds.forEach((l) => { l.m.emissiveIntensity = Math.sin(t * l.sp + l.ph) > 0.2 ? 2 : 0.15; });
    recLed.material.emissiveIntensity = Math.sin(t * 3) > 0 ? 2.5 : 0.2;
    knot.rotation.set(t * 0.8, t * 1.1, 0); knot.position.y = 1.45 + Math.sin(t * 2) * 0.08; knot.position.x = (Math.random() - 0.5) * 0.015;
    sparks.forEach((p, i) => { const a = t * (2 + i * 0.3) + p.a; p.m.position.set(Math.cos(a) * p.r, 1.45 + Math.sin(a * 1.7 + i) * 0.35, Math.sin(a) * p.r); p.m.rotation.set(a, a * 2, 0); });
    // hover
    items.forEach((it) => {
      const nh = it.hl + (it.hlT - it.hl) * Math.min(1, dt * 12);
      if (Math.abs(nh - it.hl) > 0.001) {
        it.hl = nh; it.g.scale.setScalar(it.s0 * (1 + nh * 0.04));
        it.mats.forEach((x) => { if (x.basic) x.m.color.setScalar(1 + nh * 0.45); else x.m.emissive.copy(x.e0).lerp(HOVER_C, nh * 0.55); });
        it.label.scale.set(1.75 * (1 + nh * 0.18), 0.3 * (1 + nh * 0.18), 1);
      }
      it.label.position.y = it.label.userData.base + Math.sin(t * 1.6 + it.focus.tx) * 0.04;
      it.label.material.opacity = mode === 'free' && !editing ? it.hl * 0.9 : 0;
    });
    lights.update(camera.position, dt);
    scheduleShadow();
    if (!warmed) { Perf.warmUp(T, renderer, scene, camera, mirrorRT, post.render); warmed = true; }
    if (camDue) shootVcam(now); // sebelum render utama, yang menimpa potongan kamera di kanvas
    if (phoneDue) shootPhone(reading);
    renderMirror();
    post.render(scene, camera);
    renderDebug();
    if (boot) { const el = boot; boot = null; el.classList.add('done'); setTimeout(() => el.remove(), 500); }
    countFps(now);
    if (reading) books.draw(dt, { bob: p.bob, speed: p.sit ? 0 : Math.hypot(p.vx, p.vz) });
    s3d.frame(renderer);
    if (tvWebMode()) tvWebPlace(seatK === 1);
    if (mode === 'open') idleDrawn = true;
  }

  resize(); SFX.ambient(true); dispatchEvent(new Event('dd:room'));
  // beri browser kesempatan menggambar layar loading sebelum kompilasi shader membekukan thread
  requestAnimationFrame(() => setTimeout(() => { applyGfx(); requestAnimationFrame(tick); }, 0));
  if (DESKTOP) $('mode3d').style.display = 'none';
  else if (store) store.get(KEY).then((r) => { if (r[KEY] === false) setFlat(true); else $('mode3d').textContent = 'Tampilan biasa'; });
})();

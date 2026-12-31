/* DevDesk 3D office: ruangan kantor developer, tiap fitur = satu objek. */
(() => {
  const T = THREE;
  const $ = (id) => document.getElementById(id);
  const canvas = $('gl'), panel = $('panel'), tip = $('tip'), hint = $('hint');
  const KEY = 'dd3d';
  const GROUP_COLOR = { Network: '#38bdf8', Page: '#a78bfa', QA: '#fb923c', Sistem: '#9ca3af', Koding: '#34d399', Ruangan: '#f472b6', Musik: '#1ed760' };
  const CUSTOM = { pc1: { title: 'Komputer', group: 'Koding' }, decor: { title: 'Dekorasi Ruangan', group: 'Ruangan' }, spotify: { title: 'Spotify & Lirik', group: 'Musik' } };
  const DESKTOP = !!window.dd;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const store = typeof chrome !== 'undefined' && chrome.storage ? chrome.storage.local : null;

  let flat = false, renderer;
  const setFlat = (f) => {
    flat = f;
    document.body.classList.remove('settings', 'locked');
    if (document.pointerLockElement) document.exitPointerLock();
    document.body.classList.toggle('flat', f);
    $('mode3d').textContent = f ? 'Masuk ke ruangan 3D' : 'Tampilan biasa';
    SFX.ambient(!f);
    if (f) { if (typeof App !== 'undefined' && App.cur) App.open(App.cur.id); }
    else { panel.classList.remove('show', 'in'); mode = 'free'; cur = null; tw = null; hint.style.opacity = 1; resize(); }
  };
  let mode = 'free', cur = null, tw = null; // free | busy | open

  const maxPR = Math.min(devicePixelRatio, 1.5); let pr = maxPR, idleDrawn = false;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' }); }
  catch (e) { setFlat(true); $('mode3d').style.display = 'none'; return; }
  renderer.setPixelRatio(pr);
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;

  const scene = new T.Scene();
  scene.background = new T.Color(0x0b0d14);
  scene.fog = new T.Fog(0x0b0d14, 24, 48);
  const camera = new T.PerspectiveCamera(72, 1, 0.05, 100);

  /* ---------- helpers ---------- */
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.65, metalness: 0.1 }, o));
  const glow = (c, k = 1) => mat(0x000000, { emissive: c, emissiveIntensity: k });
  const mesh = (geo, m, p, parent) => { const o = new T.Mesh(geo, m); if (p) o.position.set(p[0], p[1], p[2]); o.castShadow = o.receiveShadow = true; if (parent) parent.add(o); return o; };
  const bx = (w, h, d, m, p, par) => mesh(new T.BoxGeometry(w, h, d), m, p, par);
  const cy = (rt, rb, h, m, p, par, seg = 28) => mesh(new T.CylinderGeometry(rt, rb, h, seg), m, p, par);
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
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
  const floor = new T.Mesh(new T.PlaneGeometry(16, 12), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0); floor.receiveShadow = true; scene.add(floor);

  let ROOMH = 5;
  const WALL_C = 0x363d5a;
  const wallMats = { back: mat(WALL_C, { roughness: 0.95 }), left: mat(WALL_C, { roughness: 0.95 }), right: mat(WALL_C, { roughness: 0.95 }) };
  const wall = (w, h, p, ry, m) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), m); o.position.set(...p); o.rotation.y = ry; o.receiveShadow = true; o.userData.w = w; scene.add(o); return o; };
  const wallMeshes = [wall(16, 5, [0, 2.5, -6], 0, wallMats.back), wall(12, 5, [-8, 2.5, 0], Math.PI / 2, wallMats.left), wall(12, 5, [8, 2.5, 0], -Math.PI / 2, wallMats.right), wall(16, 5, [0, 2.5, 6], Math.PI, wallMats.back)];
  const base = mat(0x1a1d2b);
  bx(16, 0.18, 0.1, base, [0, 0.09, -5.95], scene); bx(0.1, 0.18, 12, base, [-7.95, 0.09, 0], scene); bx(0.1, 0.18, 12, base, [7.95, 0.09, 0], scene);

  const rug = (c, w, d, x, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ color: c, roughness: 1 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, z); m.receiveShadow = true; scene.add(m); };
  rug(0x1c2850, 7.4, 4.4, 0, -3); rug(0x2c2050, 3.8, 8.4, 6, 0.4); rug(0x4a2a18, 3.8, 6.6, -5.6, 0.2);
  const floorLabel = (txt, color, x, z) => {
    const m = new T.Mesh(new T.PlaneGeometry(3, 0.7), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.85, map: canvasTex(512, 120, (g) => { g.font = '800 78px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillStyle = color; g.fillText(txt, 256, 90); }) }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); scene.add(m);
  };
  floorLabel('NETWORK', '#38bdf8', 0, -0.6); floorLabel('PAGE', '#a78bfa', 6, 4.2); floorLabel('QA', '#fb923c', -5.6, 3.4);

  // jendela
  const win = new T.Group(); win.position.set(-4.8, 2.7, -5.95);
  const sky = new T.Mesh(new T.PlaneGeometry(3.1, 1.9), new T.MeshBasicMaterial({ toneMapped: false, map: canvasTex(64, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1d2a6b'); gr.addColorStop(.6, '#b45f8a'); gr.addColorStop(1, '#fbbf77'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#10131f'; [[4, 40, 14], [22, 30, 20], [44, 46, 12]].forEach(([x, y, ww]) => g.fillRect(x, 128 - y - 20, ww, y + 20)); }) }));
  sky.position.z = 0.02; win.add(sky);
  const fm = mat(0x11131c); bx(3.3, 0.1, 0.12, fm, [0, 1, 0.03], win); bx(3.3, 0.1, 0.12, fm, [0, -1, 0.03], win); bx(0.1, 2.1, 0.12, fm, [-1.6, 0, 0.03], win); bx(0.1, 2.1, 0.12, fm, [1.6, 0, 0.03], win); bx(0.05, 2, 0.1, fm, [0, 0, 0.04], win); bx(3.2, 0.05, 0.1, fm, [0, 0, 0.04], win);
  scene.add(win);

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

  // meja utama
  const wood = mat(0x8a6040, { roughness: 0.55 }), legm = mat(0x23262f, { metalness: 0.5, roughness: 0.4 });
  const desk = new T.Group(); desk.position.set(0, 0, -3.9); scene.add(desk);
  bx(5.6, 0.12, 2.2, wood, [0, 0.94, 0], desk);
  [[-2.6, -0.9], [2.6, -0.9], [-2.6, 0.9], [2.6, 0.9]].forEach(([x, z]) => bx(0.1, 0.88, 0.1, legm, [x, 0.44, z], desk));
  bx(1.1, 0.5, 1.9, mat(0x2f343f), [2.0, 0.62, 0], desk);
  // kursi
  const makeChair = () => {
  const chair = new T.Group();
  const cm = mat(0x22252f, { roughness: 0.8 });
  cy(0.34, 0.34, 0.1, cm, [0, 0.58, 0], chair); bx(0.62, 0.7, 0.09, cm, [0, 1.0, 0.3], chair); cy(0.04, 0.04, 0.45, legm, [0, 0.32, 0], chair);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, arm = bx(0.4, 0.04, 0.06, legm, [Math.sin(a) * 0.2, 0.08, Math.cos(a) * 0.2], chair); arm.rotation.y = a; mesh(new T.SphereGeometry(0.045), cm, [Math.sin(a) * 0.4, 0.045, Math.cos(a) * 0.4], chair); }
  return chair;
  };
  const chair = makeChair(); chair.position.set(0.2, 0, -2.2); chair.rotation.y = 0.25; scene.add(chair);
  // keyboard, mouse, mug, lampu
  const kbTex = canvasTex(256, 90, (g, w, h) => { g.fillStyle = '#1b1e29'; g.fillRect(0, 0, w, h); for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) { g.fillStyle = ['#f87171', '#fbbf24', '#34d399', '#38bdf8', '#a78bfa'][(c + r) % 5]; g.globalAlpha = 0.35; g.fillRect(8 + c * 16, 8 + r * 15, 13, 11); g.globalAlpha = 1; } });
  bx(1.1, 0.04, 0.38, mat(0x242836), [0, 1.02, 0.75], desk);
  const kbTop = new T.Mesh(new T.PlaneGeometry(1.04, 0.32), new T.MeshBasicMaterial({ map: kbTex, toneMapped: false })); kbTop.rotation.x = -Math.PI / 2; kbTop.position.set(0, 1.043, 0.75); desk.add(kbTop);
  const deskMouse = mesh(new T.SphereGeometry(0.07, 16, 12), mat(0x3a3f55), [0.85, 1.05, 0.8], desk); deskMouse.scale.set(1, 0.6, 1.5);
  cy(0.1, 0.09, 0.2, mat(0xe05555), [-1.1, 1.1, 0.8], desk); const handle = mesh(new T.TorusGeometry(0.06, 0.018, 8, 16), mat(0xe05555), [-1.0, 1.1, 0.8], desk); handle.rotation.y = Math.PI / 2;
  const lamp = new T.Group(); lamp.position.set(-2.3, 1, -0.7);
  cy(0.16, 0.18, 0.05, legm, [0, 0.025, 0], lamp); const a1 = cy(0.02, 0.02, 0.7, legm, [0.1, 0.38, 0], lamp); a1.rotation.z = -0.3;
  const a2 = cy(0.02, 0.02, 0.6, legm, [0.1, 0.78, 0], lamp); a2.rotation.z = 0.9; const head = mesh(new T.ConeGeometry(0.15, 0.22, 20, 1, true), mat(0x2f3a55, { side: T.DoubleSide }), [0.42, 1.0, 0], lamp); head.rotation.z = Math.PI + 0.3;
  mesh(new T.SphereGeometry(0.05), glow(0xffe2a8, 2), [0.4, 0.95, 0], lamp); desk.add(lamp);
  const lampLight = new T.PointLight(0xffd6a0, 5, 7); lampLight.position.set(-1.9, 2.0, -0.7); desk.add(lampLight);

  // dekorasi tanaman
  const plant = (x, z, s = 1) => {
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
    cy(0.28, 0.22, 0.5, mat(0xe5e7eb), [0, 0.25, 0], g);
    for (let i = 0; i < 9; i++) { const l = mesh(new T.ConeGeometry(0.1, 0.8, 8), mat(i % 2 ? 0x10b981 : 0x059669), [Math.sin(i) * 0.14, 0.85, Math.cos(i) * 0.14], g); l.rotation.set(Math.cos(i * 2) * 0.5, 0, Math.sin(i * 2) * 0.5); }
    scene.add(g); return g;
  };
  const plant1 = plant(-7.2, -5.2, 1.2), plant2 = plant(3.0, 4.8, 0.9);

  /* ---------- objek fitur ---------- */
  const items = [], pickables = [];
  const viewOf = (id) => (typeof App !== 'undefined' ? App.views : []).find((x) => x.id === id);
  const titleOf = (id) => (id === 'settings' ? 'Pengaturan' : CUSTOM[id] ? CUSTOM[id].title : viewOf(id) ? viewOf(id).title : id);
  const groupOf = (id) => (id === 'settings' ? 'Sistem' : CUSTOM[id] ? CUSTOM[id].group : viewOf(id) ? viewOf(id).group : 'Network');

  function reg(id, g, face, dist) {
    scene.add(g); g.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(g), c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
    const color = GROUP_COLOR[groupOf(id)] || '#7c8cff';
    const it = { id, g, color, title: titleOf(id), group: groupOf(id), hl: 0, hlT: 0, mats: [], s0: g.scale.x,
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
  const metal = mat(0x2c303c, { metalness: 0.6, roughness: 0.4 });
  const radar = new T.Group(); radar.position.set(-1.7, 1.0, -4.5);
  cy(0.3, 0.36, 0.1, legm, [0, 0.05, 0], radar); cy(0.05, 0.07, 0.55, metal, [0, 0.38, 0], radar);
  const dish = new T.Group(); dish.position.set(0, 0.7, 0); dish.rotation.x = Math.PI - 0.6; radar.add(dish);
  mesh(new T.SphereGeometry(0.46, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xcfd6e6, metalness: 0.5, roughness: 0.35, side: T.DoubleSide }), [0, 0, 0], dish);
  cy(0.012, 0.012, 0.4, metal, [0, -0.2, 0], dish); mesh(new T.SphereGeometry(0.05), glow(0x38bdf8, 2.5), [0, -0.4, 0], dish);
  const ringR = mesh(new T.TorusGeometry(0.5, 0.012, 8, 40), glow(0x38bdf8, 1.2), [0, 0.12, 0], radar); ringR.rotation.x = Math.PI / 2;
  reg('watcher', radar, 0, 3);

  const scale = new T.Group(); scale.position.set(3.4, 0, -1.8);
  cy(0.28, 0.32, 0.06, legm, [0, 0.03, 0], scale); cy(0.03, 0.03, 1.0, metal, [0, 0.55, 0], scale);
  const scBeam = new T.Group(); scBeam.position.set(0, 1.05, 0); scBeam.rotation.z = 0.1; scale.add(scBeam);
  bx(1.4, 0.04, 0.05, metal, [0, 0, 0], scBeam);
  [[-0.65, 0xfbbf24], [0.65, 0x38bdf8]].forEach(([x, c]) => {
    cy(0.006, 0.006, 0.5, metal, [x, -0.25, 0], scBeam);
    cy(0.22, 0.17, 0.035, new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, roughness: 0.3 }), [x, -0.5, 0], scBeam);
  });
  reg('diff', scale, 0, 3.4);

  const gauge = new T.Group(); gauge.position.set(1.7, 1.0, -4.5);
  cy(0.3, 0.34, 0.06, legm, [0, 0.03, 0], gauge); cy(0.04, 0.04, 0.5, metal, [0, 0.3, 0], gauge);
  const gDial = new T.Group(); gDial.position.set(0, 0.85, 0); gauge.add(gDial);
  cy(0.4, 0.4, 0.1, mat(0x14161f), [0, 0, 0], gDial).rotation.x = Math.PI / 2;
  mesh(new T.TorusGeometry(0.4, 0.03, 12, 36), metal, [0, 0, 0.05], gDial);
  const gFace = new T.Mesh(new T.CircleGeometry(0.37, 40), new T.MeshBasicMaterial({ toneMapped: false, map: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h); g.lineWidth = 22; g.lineCap = 'butt';
    [['#34d399', 0.75, 1.3], ['#fbbf24', 1.3, 1.75], ['#f87171', 1.75, 2.25]].forEach(([c, a, b]) => { g.strokeStyle = c; g.beginPath(); g.arc(w / 2, h / 2 + 10, 88, a * Math.PI, b * Math.PI); g.stroke(); });
    g.strokeStyle = '#8f9ab8'; g.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = (0.75 + i * 0.15) * Math.PI; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 100, h / 2 + 10 + Math.sin(a) * 100); g.lineTo(w / 2 + Math.cos(a) * 112, h / 2 + 10 + Math.sin(a) * 112); g.stroke(); }
    g.fillStyle = '#e6e8ee'; g.font = '600 20px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText('ms', w / 2, h - 46);
  }) }));
  gFace.position.z = 0.052; gDial.add(gFace);
  const needle = new T.Group(); needle.position.set(0, -0.04, 0.07); needle.rotation.z = -0.6; gDial.add(needle);
  bx(0.025, 0.3, 0.01, glow(0xfb7185, 1.5), [0, 0.15, 0], needle); mesh(new T.SphereGeometry(0.04), metal, [0, 0, 0.005], needle);
  reg('perf', gauge, 0, 3);

  const globe = new T.Group(); globe.position.set(-2.2, 1.0, -3.3);
  cy(0.16, 0.2, 0.05, legm, [0, 0.025, 0], globe);
  const ring = mesh(new T.TorusGeometry(0.46, 0.02, 8, 40, Math.PI), legm, [0, 0.5, 0], globe); ring.rotation.z = 0.0;
  const gsph = mesh(new T.SphereGeometry(0.38, 32, 24), new T.MeshStandardMaterial({ roughness: 0.4, map: canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#1e4f9e'; g.fillRect(0, 0, w, h); g.fillStyle = '#34a56f';
    for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(rnd() * w, 40 + rnd() * (h - 80), 18 + rnd() * 40, 10 + rnd() * 22, rnd() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }) }), [0, 0.5, 0], globe);
  gsph.rotation.z = 0.4; reg('observatory', globe, 0.3, 2.6);

  const laptop = new T.Group(); laptop.position.set(2.2, 1.0, -3.3); laptop.rotation.y = -0.35;
  bx(0.95, 0.04, 0.65, mat(0x9aa0b5, { metalness: 0.7, roughness: 0.35 }), [0, 0.02, 0], laptop);
  const lid = new T.Group(); lid.position.set(0, 0.04, -0.32); lid.rotation.x = -0.3; laptop.add(lid);
  bx(0.95, 0.62, 0.03, mat(0x9aa0b5, { metalness: 0.7, roughness: 0.35 }), [0, 0.31, 0], lid);
  const lscr = new T.Mesh(new T.PlaneGeometry(0.86, 0.54), screenMat('Replay Lab', '#c084fc', 'lines')); lscr.position.set(0, 0.31, 0.017); lid.add(lscr);
  reg('replay', laptop, -0.35, 2.4);

  const cab = new T.Group(); cab.position.set(3.9, 0, -4.85);
  bx(0.9, 1.5, 0.8, mat(0x4b5563, { metalness: 0.5 }), [0, 0.75, 0], cab);
  [0.3, 0.75, 1.2].forEach((y, i) => { bx(0.8, 0.4, 0.03, mat(0x6b7280, { metalness: 0.5 }), [0, y, 0.41], cab); bx(0.3, 0.04, 0.05, mat(0xd1d5db, { metalness: 0.9 }), [0, y + 0.08, 0.45], cab); bx(0.2, 0.06, 0.02, glow([0x38bdf8, 0xfbbf24, 0x34d399][i], 0.6), [0, y - 0.1, 0.43], cab); });
  reg('explorer', cab, 0, 3.2);

  // --- Page ---
  const rack = new T.Group(); rack.position.set(7.3, 0, -3.2); rack.rotation.y = -Math.PI / 2;
  bx(1.0, 2.4, 0.9, mat(0x161821, { metalness: 0.6, roughness: 0.4 }), [0, 1.2, 0], rack);
  const leds = [];
  for (let i = 0; i < 9; i++) {
    bx(0.9, 0.2, 0.03, mat(0x262a38, { metalness: 0.6 }), [0, 0.3 + i * 0.23, 0.46], rack);
    for (let k = 0; k < 3; k++) { const l = bx(0.04, 0.04, 0.03, glow(0x34d399, 1.5), [-0.3 + k * 0.08, 0.3 + i * 0.23, 0.48], rack); leds.push({ m: l.material, ph: rnd() * 6, sp: 1 + rnd() * 4 }); }
  }
  reg('state', rack, -Math.PI / 2, 3.6);

  const shelf = new T.Group(); shelf.position.set(7.7, 0, 0.9); shelf.rotation.y = -Math.PI / 2;
  const sm = mat(0x5b4030);
  bx(3, 2.6, 0.06, sm, [0, 1.3, -0.22], shelf); bx(0.06, 2.6, 0.5, sm, [-1.47, 1.3, 0], shelf); bx(0.06, 2.6, 0.5, sm, [1.47, 1.3, 0], shelf);
  for (let r = 0; r < 5; r++) {
    bx(3, 0.05, 0.5, sm, [0, 0.05 + r * 0.6, 0], shelf);
    let x = -1.35; while (x < 1.2) { const w = 0.07 + rnd() * 0.1, h = 0.35 + rnd() * 0.15; bx(w, h, 0.34, mat(new T.Color().setHSL(rnd(), 0.55, 0.5)), [x + w / 2, 0.075 + r * 0.6 + h / 2, 0], shelf); x += w + 0.01; }
  }
  reg('stack', shelf, -Math.PI / 2, 4.4);

  const safe = new T.Group(); safe.position.set(5.6, 0, -5.2);
  bx(1.1, 1.1, 0.9, mat(0x39404d, { metalness: 0.8, roughness: 0.35 }), [0, 0.55, 0], safe);
  bx(0.92, 0.92, 0.04, mat(0x2a303b, { metalness: 0.8, roughness: 0.3 }), [0, 0.55, 0.46], safe);
  const dial = cy(0.17, 0.17, 0.06, mat(0xd1d5db, { metalness: 0.9, roughness: 0.2 }), [-0.1, 0.55, 0.5], safe); dial.rotation.x = Math.PI / 2;
  bx(0.22, 0.04, 0.05, mat(0xd1d5db, { metalness: 0.9 }), [0.28, 0.55, 0.5], safe); mesh(new T.SphereGeometry(0.035), glow(0x34d399, 2), [0.3, 0.9, 0.49], safe);
  reg('security', safe, 0, 2.8);

  const ped = (x, z) => { const g = new T.Group(); g.position.set(x, 0, z); cy(0.45, 0.5, 0.9, mat(0x2d3140, { metalness: 0.4 }), [0, 0.45, 0], g); return g; };
  const domG = ped(5.6, 1.1), slabs = [];
  [0x7c8cff, 0x38bdf8, 0xc084fc].forEach((c, i) => {
    const s = mesh(new T.BoxGeometry(0.8 - i * 0.1, 0.06, 0.6 - i * 0.05), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, transparent: true, opacity: 0.7, roughness: 0.2 }), [0, 1.2 + i * 0.22, 0], domG);
    s.rotation.y = i * 0.5; slabs.push(s);
  });
  reg('dom', domG, -0.9, 3.0);

  const alarm = new T.Group(); alarm.position.set(5.6, 0, 3.0);
  bx(0.9, 0.06, 0.9, mat(0x2d3140), [0, 0.8, 0], alarm); [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].forEach(([x, z]) => bx(0.06, 0.78, 0.06, legm, [x, 0.39, z], alarm));
  cy(0.24, 0.26, 0.12, mat(0x22252f), [0, 0.89, 0], alarm);
  const dome = mesh(new T.SphereGeometry(0.22, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff1111, emissiveIntensity: 1, transparent: true, opacity: 0.85 }), [0, 0.95, 0], alarm);
  const beam = bx(0.04, 0.12, 0.3, glow(0xffe0e0, 2), [0, 1.08, 0], alarm);
  const alarmLight = new T.PointLight(0xff3030, 4, 5); alarmLight.position.set(0, 1.2, 0); alarm.add(alarmLight);
  reg('errors', alarm, -0.9, 2.8);

  const poster = new T.Group(); poster.position.set(5.0, 3.1, -5.96);
  bx(2.4, 1.7, 0.05, mat(0x1a1d2b), [0, 0, 0], poster);
  const pm = new T.Mesh(new T.PlaneGeometry(2.2, 1.5), new T.MeshBasicMaterial({ toneMapped: false, map: canvasTex(440, 300, (g, w, h) => {
    g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,100,60,.35)'; for (let x = 0; x < w; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const pts = [[60, 220], [150, 120], [260, 170], [350, 70], [390, 210]]; g.setLineDash([10, 8]); g.strokeStyle = '#c2410c'; g.lineWidth = 4; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]);
    pts.forEach(([x, y], i) => { g.fillStyle = i === 4 ? '#16a34a' : '#dc2626'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); });
    g.fillStyle = '#3b2f1e'; g.font = 'bold 28px Georgia, serif'; g.fillText('N', 395, 50);
  }) })); pm.position.z = 0.03; poster.add(pm);
  reg('nav', poster, 0, 3.6);

  // --- QA ---
  const cam = new T.Group(); cam.position.set(-5.6, 0, -1.4); cam.rotation.y = 0.6;
  for (let i = 0; i < 3; i++) { const lg = new T.Group(); lg.rotation.y = (i / 3) * Math.PI * 2; cy(0.03, 0.02, 1.5, legm, [0, 0.75, 0.17], lg).rotation.x = -0.22; cam.add(lg); }
  const cb = new T.Group(); cb.position.y = 1.7; cam.add(cb);
  bx(0.7, 0.42, 0.45, mat(0x1c1e27, { roughness: 0.4 }), [0, 0, 0], cb);
  cy(0.14, 0.17, 0.3, mat(0x0d0e13, { metalness: 0.5 }), [0, 0, 0.35], cb).rotation.x = Math.PI / 2;
  mesh(new T.CircleGeometry(0.1, 20), mat(0x3b82f6, { metalness: 0.8, roughness: 0.1, emissive: 0x0a1a44 }), [0, 0, 0.51], cb);
  [-0.16, 0.16].forEach((x) => cy(0.2, 0.2, 0.06, mat(0x2a2d38), [x, 0.33, -0.05], cb).rotation.x = Math.PI / 2);
  const recLed = mesh(new T.SphereGeometry(0.04), glow(0xff2222, 2), [0.28, 0.12, 0.24], cb);
  reg('recorder', cam, 0.9, 3.4);

  const chaosG = ped(-5.4, 2.0);
  const knot = mesh(new T.TorusKnotGeometry(0.26, 0.075, 90, 12), new T.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xff5a00, emissiveIntensity: 0.9, roughness: 0.3 }), [0, 1.45, 0], chaosG);
  const sparks = []; for (let i = 0; i < 6; i++) { const sp = mesh(new T.TetrahedronGeometry(0.07), glow(0xfde047, 2), [0, 1.45, 0], chaosG); sparks.push({ m: sp, a: i, r: 0.5 + rnd() * 0.2 }); }
  reg('chaos', chaosG, 0.9, 3.0);

  // --- Sistem: kiosk pengaturan (pilih tab, attach, tampilan biasa) ---
  const kiosk = new T.Group(); kiosk.position.set(-3.0, 0, -1.0); kiosk.rotation.y = 0.5;
  cy(0.35, 0.4, 0.08, legm, [0, 0.04, 0], kiosk); cy(0.06, 0.06, 1.0, legm, [0, 0.55, 0], kiosk);
  const kscr = new T.Group(); kscr.position.set(0, 1.3, 0); kscr.rotation.x = -0.35; kiosk.add(kscr);
  bx(0.9, 0.62, 0.06, mat(0x1a1c25), [0, 0, 0], kscr);
  const gearScr = new T.Mesh(new T.PlaneGeometry(0.82, 0.54), new T.MeshBasicMaterial({ toneMapped: false, map: canvasTex(512, 340, (g, w, h) => {
    g.fillStyle = '#10131c'; g.fillRect(0, 0, w, h); g.translate(256, 140); g.fillStyle = '#9ca3af';
    for (let i = 0; i < 8; i++) { g.save(); g.rotate((i * Math.PI) / 4); g.fillRect(-14, -96, 28, 40); g.restore(); }
    g.beginPath(); g.arc(0, 0, 70, 0, 7); g.fill(); g.fillStyle = '#10131c'; g.beginPath(); g.arc(0, 0, 32, 0, 7); g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#e6e8ee'; g.font = '600 36px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText('Pengaturan', 256, 300);
  }) }));
  gearScr.position.z = 0.035; kscr.add(gearScr);
  const ledOn = glow(0x34d399, 2.5), ledOff = glow(0xf87171, 2.5);
  const kioskLed = mesh(new T.SphereGeometry(0.035), ledOff, [0.38, -0.25, 0.04], kscr);
  reg('settings', kiosk, 0.5, 2.4);

  // --- Koding (hanya aplikasi desktop): satu komputer di tengah meja utama ---
  let spinVinyl = null, lyrWall = null;
  if (DESKTOP) {

    const ws = new T.Group(); ws.position.set(0, 1.0, -4.1); ws.scale.setScalar(1.65);
    cy(0.04, 0.06, 0.32, legm, [0, 0.16, -0.2], ws);
    bx(0.5, 0.025, 0.3, mat(0x181a22), [0, 0.0125, -0.2], ws);
    const wm = new T.Group(); wm.position.set(0, 0.667, -0.2); ws.add(wm);
    bx(1.15, 0.7, 0.05, mat(0x14161f), [0, 0, 0], wm);
    const wsScr = new T.Mesh(new T.PlaneGeometry(1.07, 0.62), new T.MeshBasicMaterial({ toneMapped: false, map: canvasTex(512, 296, (g, w, h) => {
      g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h); g.fillStyle = '#12192b'; g.fillRect(0, 0, 90, h);
      g.font = '15px Consolas, monospace'; const cl = ['#34d399', '#38bdf8', '#fbbf24', '#c084fc', '#f472b6'];
      for (let i = 0; i < 12; i++) { g.fillStyle = cl[i % 5]; g.fillRect(110 + (i % 3) * 26, 24 + i * 19, 40 + ((i * 53) % 190), 8); }
      g.fillStyle = '#1b2438'; g.fillRect(90, h - 74, w - 90, 74); g.fillStyle = '#34d399'; g.fillText('$ npm start', 104, h - 40); g.fillText('> _', 104, h - 18);
      g.fillStyle = '#e6e8ee'; g.font = '600 26px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText('Komputer', 300, 170);
    }) }));
    wsScr.position.z = 0.03; wm.add(wsScr);
    reg('pc1', ws, 0, 3.4);

    // Spotify: turntable + layar lirik di dinding kiri belakang
    const sp = new T.Group(); sp.position.set(-7.3, 0, 4.4); sp.rotation.y = Math.PI / 2;
    bx(1.3, 0.07, 0.75, mat(0x1b1d26, { roughness: 0.4 }), [0, 0.78, 0], sp);
    [[-0.6, -0.33], [0.6, -0.33], [-0.6, 0.33], [0.6, 0.33]].forEach(([x, z]) => bx(0.05, 0.76, 0.05, legm, [x, 0.38, z], sp));
    bx(1.1, 0.12, 0.6, mat(0x2a2d3a, { metalness: 0.3 }), [0, 0.88, 0], sp);
    cy(0.26, 0.26, 0.02, mat(0x0c0c0e, { metalness: 0.2 }), [-0.15, 0.95, 0], sp);
    const vinyl = new T.Group(); vinyl.position.set(-0.15, 0.97, 0); sp.add(vinyl);
    cy(0.24, 0.24, 0.015, mat(0x050506, { roughness: 0.25, metalness: 0.5 }), [0, 0, 0], vinyl);
    cy(0.09, 0.09, 0.02, mat(0x1ed760, { emissive: 0x0a6a2a, emissiveIntensity: 0.6 }), [0, 0.01, 0], vinyl);
    bx(0.02, 0.02, 0.1, mat(0xffffff), [0.15, 0.015, 0.0], vinyl);
    const arm = new T.Group(); arm.position.set(0.38, 0.97, -0.2); arm.rotation.y = 0.6; sp.add(arm);
    cy(0.015, 0.015, 0.4, mat(0xc7cbd6, { metalness: 0.9, roughness: 0.2 }), [0, 0.03, 0.2], arm).rotation.x = Math.PI / 2;
    [-0.78, 0.78].forEach((x) => { bx(0.3, 0.75, 0.3, mat(0x14151b), [x, 0.93, 0], sp); cy(0.1, 0.1, 0.02, mat(0x2d313f), [x, 1.12, 0.16], sp).rotation.x = Math.PI / 2; cy(0.07, 0.07, 0.02, mat(0x2d313f), [x, 0.82, 0.16], sp).rotation.x = Math.PI / 2; });
    const lyC = document.createElement('canvas'); lyC.width = 1024; lyC.height = 512;
    const lyTex = new T.CanvasTexture(lyC); lyTex.colorSpace = T.SRGBColorSpace; lyTex.anisotropy = 4;
    const lw = new T.Group(); lw.position.set(-7.96, 3.1, 0); lw.rotation.y = Math.PI / 2; scene.add(lw); lyrWall = lw;
    bx(5.0, 2.6, 0.08, mat(0x111319), [0, 0, 0.04], lw);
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
  {
    const dc = new T.Group(); dc.position.set(-3.0, 0, 3.8);
    cy(0.28, 0.22, 0.45, mat(0xf472b6), [0, 0.22, 0], dc);
    cy(0.03, 0.03, 0.9, mat(0x9ca3af), [0.2, 0.7, 0], dc).rotation.z = -0.5;
    cy(0.07, 0.07, 0.26, mat(0xf9a8d4), [0.42, 1.1, 0], dc).rotation.x = Math.PI / 2;
    bx(0.5, 0.5, 0.01, mat(0xf472b6, { roughness: 0.3 }), [0, 0.8, -0.3], dc);
    reg('decor', dc, 0, 3.2);
  }

  /* ---------- cahaya ---------- */
  scene.add(new T.HemisphereLight(0xaab4ff, 0x3a3028, 1.05));
  const sun = new T.DirectionalLight(0xffffff, 1.1); sun.position.set(5, 9, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 30 }); sun.shadow.bias = -0.0006; scene.add(sun);
  const warm = new T.PointLight(0xffc27a, 28, 16); warm.position.set(0, 3.8, -1.5); scene.add(warm);

  /* ---------- kamera & input ---------- */
  // Pemain: manusia setinggi mata EYE, berjalan di lantai dengan tabrakan sederhana
  const EYE = 1.65, R = 0.3, REACH = 5.5;
  const p = { x: 0, z: -0.4, yaw: 0, pitch: -0.05, vx: 0, vz: 0, bob: 0, ey: EYE, sit: null };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const solids = [[-2.8, 2.8, -5.0, -2.8], [3.4, 4.4, -5.3, -4.4], [5.0, 6.15, -5.7, -4.75], [6.85, 7.75, -3.7, -2.7], [7.4, 8, -0.6, 2.4], [5.15, 6.05, 2.55, 3.45], [-3.4, -2.6, -1.4, -0.6], [3.1, 3.7, -2.1, -1.5]].concat(DESKTOP ? [[-8, -6.6, 3.7, 5.1]] : []);
  const discs = [[5.6, 1.1, 0.5], [-5.4, 2.0, 0.5], [-5.6, -1.4, 0.5], [-7.2, -5.2, 0.45], [3.0, 4.8, 0.35], [0.2, -2.2, 0.4], [-3.0, 3.8, 0.35]];
  const blocked = (x, z) => (x > 100 ? x < 200 - 6.5 || x > 200 + 6.5 || z < -4.5 || z > 4.5 : x < -7.5 || x > 7.5 || z < -5.6 || z > 5.6)
    || solids.some(([a, b, c, d]) => x > a - R && x < b + R && z > c - R && z < d + R)
    || discs.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + R);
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
  const lSolids = [], lDiscs = [];
  {
    const lwall = mat(0x3b3358, { roughness: 0.95 });
    const lfloor = new T.Mesh(new T.PlaneGeometry(14, 10), new T.MeshStandardMaterial({ roughness: 0.7, map: canvasTex(256, 256, (g) => { g.fillStyle = '#7a5a3c'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#5c422b'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.strokeRect(0, i * 32, 256, 32); } }) }));
    lfloor.material.map.wrapS = lfloor.material.map.wrapT = T.RepeatWrapping; lfloor.material.map.repeat.set(5, 3);
    lfloor.rotation.x = -Math.PI / 2; lfloor.position.set(LX, 0, 0); lounge.add(lfloor);
    [[14, [LX, 2.25, -5], 0], [10, [LX - 7, 2.25, 0], Math.PI / 2], [10, [LX + 7, 2.25, 0], -Math.PI / 2], [14, [LX, 2.25, 5], Math.PI]].forEach(([w, pos, ry]) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, 4.5), lwall); m.position.set(...pos); m.rotation.y = ry; lounge.add(m);
    });
    const ceil = new T.Mesh(new T.PlaneGeometry(14, 10), mat(0x2a2540, { roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(LX, 4.5, 0); lounge.add(ceil);
    const rg = new T.Mesh(new T.PlaneGeometry(9, 6.5), new T.MeshStandardMaterial({ color: 0x2c2050, roughness: 1 })); rg.rotation.x = -Math.PI / 2; rg.position.set(LX, 0.01, 0); lounge.add(rg);
    const l1 = new T.PointLight(0xffd9a0, 26, 18); l1.position.set(LX, 3.8, 0); lounge.add(l1);
    const l2 = new T.PointLight(0xa78bfa, 10, 14); l2.position.set(LX, 3.2, -4); lounge.add(l2);
    [[-6.2, -4.2], [6.2, -4.2], [-6.2, 4.2], [6.2, 4.2]].forEach(([x, z]) => { const g = new T.Group(); g.position.set(LX + x, 0, z); cy(0.28, 0.22, 0.5, mat(0xe5e7eb), [0, 0.25, 0], g); for (let i = 0; i < 9; i++) { const l = mesh(new T.ConeGeometry(0.1, 0.8, 8), mat(i % 2 ? 0x10b981 : 0x059669), [Math.sin(i) * 0.14, 0.85, Math.cos(i) * 0.14], g); l.rotation.set(Math.cos(i * 2) * 0.5, 0, Math.sin(i * 2) * 0.5); } lounge.add(g); discs.push([LX + x, z, 0.4]); });
  }
  const lsC = document.createElement('canvas'); lsC.width = 768; lsC.height = 200;
  const lsTex = new T.CanvasTexture(lsC); lsTex.colorSpace = T.SRGBColorSpace;
  const drawLSign = (code) => {
    const g = lsC.getContext('2d'); g.clearRect(0, 0, 768, 200); g.textAlign = 'center'; g.shadowColor = '#a78bfa'; g.shadowBlur = 26; g.fillStyle = '#e4dcff';
    g.font = '800 70px Segoe UI, sans-serif'; for (let i = 0; i < 2; i++) g.fillText('RUANG BERSAMA', 384, 90);
    g.font = '700 54px Consolas, monospace'; g.fillStyle = '#c7f0ff'; g.shadowColor = '#38bdf8'; g.fillText(code ? 'Kode: ' + code : '', 384, 165); lsTex.needsUpdate = true;
  };
  const lSign = new T.Mesh(new T.PlaneGeometry(5, 1.3), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, map: lsTex })); lSign.position.set(LX, 3.3, -4.95); lounge.add(lSign);
  const lTable = new T.Group(); lounge.add(lTable);
  const lwood = mat(0x8a6040, { roughness: 0.55 });
  const lTmp = [], lSeats = [], lSeatGroups = [], remote = new Map();
  const loungeHooks = { sit: null, gaze: null };
  // identik dengan seatPose() di server (server\AGENTS.md): pusat meja (0,0), kursi 0 di +z, berputar ke +x
  function seatPose(shape, n, i) {
    const R = 1.2 + 0.2 * n / 6;
    if (shape !== 'kotak') { const th = (2 * Math.PI * i) / n; return { x: Math.sin(th) * R, z: Math.cos(th) * R, yaw: th }; }
    const per = 8 * R, s = (i / n) * per, c = [[0, R], [R, R], [R, -R], [-R, -R], [-R, R], [0, R]], len = [R, 2 * R, 2 * R, 2 * R, R];
    let k = 0, rest = s; while (k < 4 && rest > len[k]) { rest -= len[k]; k++; }
    const f = rest / len[k], x = c[k][0] + (c[k + 1][0] - c[k][0]) * f, z = c[k][1] + (c[k + 1][1] - c[k][1]) * f;
    return { x, z, yaw: Math.atan2(x, z) };
  }
  function buildLounge(t, code) {
    loungeTable = t; loungeCode = code || loungeCode;
    lTable.children.slice().forEach((c) => { lTable.remove(c); c.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); });
    lTmp.forEach((a) => { let i = solids.indexOf(a); if (i >= 0) solids.splice(i, 1); i = discs.indexOf(a); if (i >= 0) discs.splice(i, 1); });
    lTmp.length = 0; lSeats.length = 0; lSeatGroups.length = 0;
    const n = clamp(((t && t.seats) | 0) || 6, 2, 12), round = !t || t.shape !== 'kotak', R = 1.2 + 0.2 * n / 6, tr = R - 0.55;
    if (round) {
      cy(tr, tr, 0.1, lwood, [LX, 0.94, 0], lTable, 40); cy(0.18, 0.24, 0.9, legm, [LX, 0.45, 0], lTable);
      const a = [LX, 0, tr]; discs.push(a); lTmp.push(a);
    } else {
      bx(tr * 2, 0.1, tr * 2, lwood, [LX, 0.94, 0], lTable);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => bx(0.1, 0.88, 0.1, legm, [LX + sx * (tr - 0.12), 0.44, sz * (tr - 0.12)], lTable));
      const s = [LX - tr, LX + tr, -tr, tr]; solids.push(s); lTmp.push(s);
    }
    for (let i = 0; i < n; i++) {
      const sp = seatPose(round ? 'bulat' : 'kotak', n, i), c = makeChair();
      c.position.set(LX + sp.x, 0, sp.z); c.rotation.y = sp.yaw; c.userData.seat = i; lTable.add(c);
      lSeats.push({ i, x: LX + sp.x, z: sp.z, yaw: sp.yaw, by: null }); lSeatGroups.push(c);
    }
    drawLSign(loungeCode); idleDrawn = false; renderer.shadowMap.needsUpdate = true;
    remote.forEach((r) => placeRemote(r));
    if (p.sit && p.sit.idx != null) { const s = lSeats[p.sit.idx]; if (s) Object.assign(p.sit, { cx: s.x, cz: s.z, tx: s.x, tz: s.z, yaw: s.yaw }); else standUp(true); }
  }

  /* ---------- pemain lain di Ruang Bersama ---------- */
  const nameTex = (txt, eye) => canvasTex(256, 64, (g) => { g.font = '700 30px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillStyle = eye ? 'rgba(217,119,6,.92)' : 'rgba(15,17,23,.7)'; roundRect(g, 8, 8, 240, 48, 20); g.fill(); g.fillStyle = eye ? '#fff' : '#e4e8ff'; g.fillText((eye ? '👀 ' : '') + String(txt).slice(0, eye ? 12 : 16), 128, 42); });
  const retag = (r) => { r.tag.material.map.dispose(); r.tag.material.map = nameTex(r.name, r.eye); r.tag.material.needsUpdate = true; };
  function placeRemote(r) {
    const s = r.seat != null ? lSeats[r.seat] : null;
    if (s) { r.tx = s.x; r.tz = s.z; r.tyaw = s.yaw; } else { r.tx = LX + r.x; r.tz = r.z; r.tyaw = r.yaw; }
  }
  function addRemote(pl) {
    let r = remote.get(pl.id);
    const key = pl.avatar ? JSON.stringify(pl.avatar) : null;
    if (!r) {
      const g = new T.Group(), parts = { head: null, torso: null, arms: [], legs: [], skirt: null };
      const tag = new T.Sprite(new T.SpriteMaterial({ map: nameTex(pl.name || 'Tamu'), transparent: true, depthWrite: false, toneMapped: false })); tag.scale.set(1, 0.25, 1);
      lounge.add(g); lounge.add(tag);
      r = { id: pl.id, g, parts, tag, name: pl.name, key: '', x: 0, z: 3, yaw: 0, pitch: 0, anim: 'idle', seat: null, cx: null, cz: null, cyaw: 0, bob: 0, emo: null, emoT: 0 };
      remote.set(pl.id, r);
    }
    if (key !== null ? r.key !== key : r.key === '') { r.key = key !== null ? key : '{}'; buildAvatar(r.g, r.parts, pl.avatar || {}); }
    if (pl.name && pl.name !== r.name) { r.name = pl.name; retag(r); }
    ['x', 'z', 'yaw', 'pitch', 'anim'].forEach((k) => { if (pl[k] != null) r[k] = pl[k]; });
    if (pl.seat !== undefined) r.seat = pl.seat;
    placeRemote(r); if (r.cx == null) { r.cx = r.tx; r.cz = r.tz; r.cyaw = r.tyaw; }
    return r;
  }
  function dropRemote(id) {
    const r = remote.get(id); if (!r) return;
    if (r.eye && loungeHooks.gaze) setTimeout(() => loungeHooks.gaze([...remote.values()].filter((x) => x.eye).map((x) => x.name)), 0);
    lounge.remove(r.g); lounge.remove(r.tag); if (r.bub) { lounge.remove(r.bub); r.bub.material.map.dispose(); r.bub.material.dispose(); } r.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); r.tag.material.map.dispose(); r.tag.material.dispose(); remote.delete(id);
  }
  function updateRemotes(dt) {
    if (!inL) return;
    const now = performance.now(), k = Math.min(1, dt * 10);
    let gazeChanged = false;
    remote.forEach((r) => {
      const dx = r.tx - r.cx, dz = r.tz - r.cz, dist = Math.hypot(dx, dz);
      if (dist > 6) { r.cx = r.tx; r.cz = r.tz; } else { r.cx += dx * k; r.cz += dz * k; }
      let dy = r.tyaw - r.cyaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.cyaw += dy * k;
      const sit = r.seat != null, moving = !sit && (dist > 0.03 || r.anim === 'walk');
      if (moving) r.bob += dt * 2.4 * 2.8;
      if (r.emo && now > r.emoT) r.emo = null;
      if (r.ly == null) r.ly = r.yaw;
      r.ly += Math.atan2(Math.sin(r.yaw - r.ly), Math.cos(r.yaw - r.ly)) * k;
      const hy = sit ? clamp(Math.atan2(Math.sin(r.ly - r.cyaw), Math.cos(r.ly - r.cyaw)), -1.2, 1.2) : 0;
      poseAv(r.g, r.parts, r.cx, r.cz, r.cyaw, r.pitch, sit ? 1.45 : EYE, sit, moving ? 1 : 0, r.bob, r.emo, hy);
      // apakah dia sedang menatapku? (arah pandang ~12 derajat ke arahku, jarak < 10)
      const ey = sit ? 1.45 : EYE, gx = p.x - r.cx, gy = (p.sit ? 1.45 : EYE) - ey, gz = p.z - r.cz, dd = Math.hypot(gx, gy, gz);
      const cp = Math.cos(r.pitch), dot = dd > 0.3 && dd < 10 ? (gx * -Math.sin(r.ly) * cp + gy * Math.sin(r.pitch) + gz * -Math.cos(r.ly) * cp) / dd : 0;
      r.gz = dot > 0.978 ? Math.min(1, (r.gz || 0) + dt * 4) : Math.max(0, (r.gz || 0) - dt * 4);
      const eye = r.gz > 0.99 || (r.eye && r.gz > 0.1);
      if (eye !== !!r.eye) { r.eye = eye; retag(r); gazeChanged = true; }
      r.tag.position.set(r.cx, (sit ? 1.45 : EYE) + 0.5, r.cz);
      if (r.bub) {
        const age = now - r.bubT;
        if (age > 2400) { lounge.remove(r.bub); r.bub.material.map.dispose(); r.bub.material.dispose(); r.bub = null; }
        else { r.bub.position.set(r.cx, (sit ? 1.45 : EYE) + 0.85 + age * 0.00018, r.cz); r.bub.material.opacity = Math.min(1, (2400 - age) / 500); }
      }
      if (!!r.talk !== !!r.talkOn) { r.talkOn = !!r.talk; r.tag.material.color.setRGB(r.talk ? 0.45 : 1, r.talk ? 1.6 : 1, r.talk ? 0.8 : 1); r.tag.scale.set(r.talk ? 1.15 : 1, r.talk ? 0.29 : 0.25, 1); r.tag.material.needsUpdate = true; }
    });
    if (gazeChanged && loungeHooks.gaze) loungeHooks.gaze([...remote.values()].filter((x) => x.eye).map((x) => x.name));
  }
  const EMO_IC = { wave: '👋', nod: '🙆', shake: '🙅', clap: '👏', laugh: '😂', thumbsup: '👍', think: '🤔', dance: '💃', heart: '❤️', smile: '🙂', sad: '😢', angry: '😠', surprise: '😮', question: '❓' };
  function showBubble(r, name) {
    const ic = EMO_IC[name]; if (!ic) return;
    if (r.bub) { lounge.remove(r.bub); r.bub.material.map.dispose(); r.bub.material.dispose(); }
    const tex = canvasTex(128, 128, (g) => { g.font = '84px Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ic, 64, 70); });
    r.bub = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); r.bub.scale.set(0.5, 0.5, 1); r.bubT = performance.now(); lounge.add(r.bub);
  }
  const loungeApi = {
    get active() { return inL; },
    hooks: loungeHooks,
    enter(t, code) {
      if (!inL) { loungeBack = { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch }; }
      p.sit = null; tw = null; keys.clear(); p.vx = p.vz = 0;
      buildLounge(t, code);
      if (!inL) { p.x = LX; p.z = 4.0; p.yaw = 0; p.pitch = -0.05; }
      inL = true; lounge.visible = true; idleDrawn = false;
    },
    table(t) { if (inL) buildLounge(t, loungeCode); },
    exit() {
      if (!inL) return;
      [...remote.keys()].forEach(dropRemote);
      inL = false; lounge.visible = false; p.sit = null; tw = null; p.vx = p.vz = 0;
      const b = loungeBack || { x: 0, z: -0.4, yaw: 0, pitch: -0.05 }; p.x = b.x; p.z = b.z; p.yaw = b.yaw; p.pitch = b.pitch; loungeBack = null; idleDrawn = false;
    },
    sync(list, me) {
      const ids = new Set((list || []).map((x) => x.id));
      [...remote.keys()].forEach((id) => { if (!ids.has(id) || id === me) dropRemote(id); });
      (list || []).forEach((pl) => { if (pl.id !== me) addRemote(pl); });
    },
    add(pl) { addRemote(pl); },
    drop(id) { dropRemote(id); },
    state(list, me) { (list || []).forEach((u) => { if (u.id !== me && remote.has(u.id)) addRemote(u); }); },
    seatOf(id, seat) { const r = remote.get(id); if (r) { r.seat = seat; placeRemote(r); } },
    seatMe(seat) {
      if (!inL) return;
      if (seat == null) { if (p.sit) standUp(true); return; }
      const s = lSeats[seat]; if (!s) return;
      p.sit = { cx: s.x, cz: s.z, tx: s.x, tz: s.z, yaw: s.yaw, ey: 1.45, idx: seat };
      keys.clear(); p.vx = p.vz = 0; setHover(null); SFX.click(); turnYaw(s.yaw);
    },
    speaking(id, on) { const r = remote.get(id); if (r) r.talk = on; },
    pos(id) { const r = remote.get(id); return r ? { x: r.cx - LX, z: r.cz } : null; },
    emote(id, name) { const r = remote.get(id); if (!r) return; r.emo = name; r.emoT = performance.now() + 2500; showBubble(r, name); },
    get self() { return { x: p.x - LX, z: p.z, yaw: p.yaw, pitch: p.pitch, anim: Math.hypot(p.vx, p.vz) > 0.3 ? 'walk' : 'idle', sit: !!p.sit }; },
    autoSit() {
      if (!inL || p.sit || !lSeats.length) return;
      const free = lSeats.filter((s) => !loungeApi.seatTaken(s.i)).sort((a, b) => Math.hypot(a.x - LX, a.z - 4) - Math.hypot(b.x - LX, b.z - 4))[0];
      if (free) loungeHooks.sit(free.i);
    },
    seatTaken(i) { for (const r of remote.values()) if (r.seat === i) return true; return false; },
  };

  /* ---------- API ruangan (dipakai panel Dekorasi) ---------- */
  const surfMat = { back: wallMats.back, left: wallMats.left, right: wallMats.right, floor: floorMat };
  const LOOK = { back: [0, 0.05], left: [Math.PI / 2, 0.05], right: [-Math.PI / 2, 0.05], floor: [0, -0.95] };
  window.DDRoom = {
    lounge: loungeApi,
    hairs(g) { return HAIRS[g === 'wanita' ? 'wanita' : 'pria'].map((x) => x.slice()); },
    get tools() { return items.filter((i) => !CUSTOM[i.id] && i.id !== 'settings').map((i) => ({ id: i.id, title: i.title, group: i.group, color: i.color })); },
    emote(name) { myEmo = name; myEmoT = performance.now() + 2500; idleDrawn = false; },
    player(cfg) { avCfg = { ...AV_DEF, ...(cfg || {}) }; const hv = HAIRS[avCfg.gender === 'wanita' ? 'wanita' : 'pria'].map((x) => x[0]); if (!hv.includes(avCfg.hair)) avCfg.hair = hv[0]; buildBody(); idleDrawn = false; },
    get playerCfg() { return { ...avCfg }; },
    get playerDefault() { return { ...AV_DEF }; },
    sign(txt) { drawNeon((txt || '').trim().slice(0, 28) || 'My Dev Desk'); idleDrawn = false; },
    size: { back: [16, 5], left: [12, 5], right: [12, 5], floor: [16, 12] },
    get roomHeight() { return ROOMH; },
    height(v) {
      ROOMH = clamp(Math.round((+v || 5) * 2) / 2, 4, 10);
      wallMeshes.forEach((m) => { m.geometry.dispose(); m.geometry = new T.PlaneGeometry(m.userData.w, ROOMH); m.position.y = ROOMH / 2; });
      ['back', 'left', 'right'].forEach((k) => { this.size[k][1] = ROOMH; });
      ents.forEach(clampWall); idleDrawn = false;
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
    const root = new T.Group(), rig = new T.Group(), head = new T.Group(), tail = new T.Group();
    const fur = mat(0xe8913a, { roughness: 0.95 }), cream = mat(0xf6e3c8, { roughness: 0.95 }), stripe = mat(0xb5651d, { roughness: 0.95 }), pink = mat(0xf4a6b0);
    root.add(rig);
    mesh(new T.SphereGeometry(0.17, 18, 14), fur, [0, 0.27, 0], rig).scale.set(0.95, 0.9, 1.7);
    mesh(new T.SphereGeometry(0.12, 14, 10), cream, [0, 0.22, 0.12], rig).scale.set(1, 0.8, 1.1);
    [-0.12, 0, 0.12].forEach((z) => bx(0.2, 0.012, 0.04, stripe, [0, 0.422 - Math.abs(z) * 0.1, z], rig));
    head.position.set(0, 0.36, 0.3); rig.add(head);
    mesh(new T.SphereGeometry(0.13, 18, 14), fur, [0, 0.04, 0], head).scale.set(1.08, 0.95, 0.95);
    [-1, 1].forEach((s) => {
      mesh(new T.ConeGeometry(0.05, 0.1, 4), fur, [s * 0.08, 0.15, -0.01], head).rotation.z = -s * 0.25;
      mesh(new T.ConeGeometry(0.025, 0.06, 4), pink, [s * 0.08, 0.145, 0.012], head).rotation.z = -s * 0.25;
    });
    const eyes = [-1, 1].map((s) => mesh(new T.SphereGeometry(0.022, 10, 8), glow(0x7cfc9a, 1.1), [s * 0.05, 0.06, 0.115], head));
    mesh(new T.SphereGeometry(0.015, 8, 6), pink, [0, 0.02, 0.125], head);
    const legs = [[-0.08, 0.14], [0.08, 0.14], [-0.08, -0.16], [0.08, -0.16]].map(([x, z]) => {
      const g = new T.Group(); g.position.set(x, 0.17, z); rig.add(g);
      cy(0.032, 0.028, 0.17, fur, [0, -0.085, 0], g); mesh(new T.SphereGeometry(0.036, 8, 6), cream, [0, -0.165, 0.012], g); return g;
    });
    tail.position.set(0, 0.3, -0.27); rig.add(tail);
    cy(0.024, 0.015, 0.34, fur, [0, 0.17, 0], tail); mesh(new T.SphereGeometry(0.02, 8, 6), stripe, [0, 0.34, 0], tail);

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

    const st = { mode: 'sit', t: 3, yaw: 0, tx: 0, tz: 0, petT: 0, heartT: 0, meowT: 12, phase: 0, purrAt: -9 };
    const cur = { pitch: 0, y: 0, sq: 1, head: 0, eye: 1 };
    root.position.set(1.5, 0, 0.8);
    root.traverse((o) => { if (o.isMesh) { o.userData.item = catItem; pickables.push(o); } });
    scene.add(root);

    function choose() {
      const r = Math.random();
      if (r < 0.5) {
        for (let i = 0; i < 12; i++) {
          const x = (Math.random() * 2 - 1) * 7, z = (Math.random() * 2 - 1) * 5.2;
          if (!blocked(x, z)) { st.tx = x; st.tz = z; st.mode = 'walk'; st.t = 14; return; }
        }
      }
      st.mode = r < 0.7 ? 'sit' : r < 0.85 ? 'groom' : 'sleep';
      st.t = st.mode === 'sleep' ? 8 + Math.random() * 10 : 3 + Math.random() * 4;
    }
    const turn = (want, k) => { st.yaw += ((((want - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * k; };

    function pet() {
      st.petT = 3; st.mode = 'pet'; spawnHeart(); spawnHeart();
      const now = performance.now() / 1000;
      if (now - st.purrAt > 1.1) { st.purrAt = now; SFX.purr(); }
    }

    function update(dt, t) {
      const pos = root.position; let walking = false;
      if (blocked(pos.x, pos.z)) {
        for (let i = 0; i < 40; i++) { const x = (Math.random() * 2 - 1) * 7, z = (Math.random() * 2 - 1) * 5.2; if (!blocked(x, z)) { pos.x = x; pos.z = z; break; } }
      }
      st.t -= dt;
      if (st.petT > 0) {
        st.petT -= dt; turn(Math.atan2(p.x - pos.x, p.z - pos.z), Math.min(1, dt * 5));
        st.heartT -= dt; if (st.heartT <= 0) { st.heartT = 0.35; spawnHeart(); }
        if (st.petT <= 0) choose();
      } else if (st.mode === 'walk') {
        const dx = st.tx - pos.x, dz = st.tz - pos.z;
        turn(Math.atan2(dx, dz), Math.min(1, dt * 5));
        if (Math.hypot(dx, dz) < 0.15 || st.t <= 0) choose();
        else {
          const nx = pos.x + Math.sin(st.yaw) * 0.8 * dt, nz = pos.z + Math.cos(st.yaw) * 0.8 * dt;
          if (blocked(nx, nz)) choose(); else { pos.x = nx; pos.z = nz; walking = true; }
        }
      } else if (st.t <= 0) choose();

      st.meowT -= dt;
      if (st.meowT <= 0) { st.meowT = 20 + Math.random() * 30; if (st.mode !== 'sleep' && Math.hypot(p.x - pos.x, p.z - pos.z) < 7) SFX.meow(); }

      const m = st.mode, sitting = m === 'sit' || m === 'groom' || m === 'pet', sleeping = m === 'sleep', k = Math.min(1, dt * 6);
      const tg = { pitch: sitting ? -0.5 : 0, y: sitting ? 0.11 : sleeping ? -0.02 : 0, sq: sleeping ? 0.72 : 1,
        head: sleeping ? 0.55 : m === 'groom' ? 0.45 + 0.35 * Math.sin(t * 9) : m === 'pet' ? -0.2 : 0, eye: sleeping || m === 'pet' ? 0.08 : 1 };
      for (const key in tg) cur[key] += (tg[key] - cur[key]) * k;
      st.phase += walking ? dt * 9 : 0;
      rig.rotation.x = cur.pitch;
      rig.position.y = cur.y + (walking ? Math.abs(Math.sin(st.phase)) * 0.012 : 0);
      rig.scale.set(1, cur.sq * (1 + 0.025 * Math.sin(t * (sleeping ? 2 : 3))), 1);
      head.rotation.x = cur.head; eyes.forEach((e) => { e.scale.y = Math.max(0.1, cur.eye); });
      legs.forEach((l, i) => { l.rotation.x = walking ? Math.sin(st.phase + (i === 1 || i === 2 ? Math.PI : 0)) * 0.7 : l.rotation.x * (1 - k); });
      tail.rotation.x = -0.7 - (walking ? 0.3 : 0); tail.rotation.z = Math.sin(t * (m === 'pet' ? 6 : 2)) * 0.35;
      root.rotation.y = st.yaw;
      hearts.forEach((h) => {
        if (h.life <= 0) return;
        h.life -= dt; h.s.position.y += dt * 0.5; h.s.material.opacity = Math.max(0, h.life / 1.4);
        if (h.life <= 0) h.s.visible = false;
      });
    }
    return { update, pet };
  })();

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
  const photoActive = () => mode === 'open' && activeCustom === 'decor';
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
  function aim() {
    ndc.set(locked ? 0 : mouse.nx, locked ? 0 : mouse.ny);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(pickables, false)[0];
    if (!p.sit && !editing) {
      const mh = ray.intersectObject(mirrorMesh, false)[0];
      if (mh && (!h || mh.distance < h.distance)) return { mirror: true, d: mh.distance };
      if (inL && lSeatGroups.length) {
        const lh = ray.intersectObjects(lSeatGroups, true)[0];
        if (lh && (!h || lh.distance < h.distance)) { let o = lh.object; while (o && o.userData.seat === undefined) o = o.parent; if (o) return { seat: { name: loungeApi.seatTaken(o.userData.seat) ? 'Kursi (terisi)' : 'Kursi', lounge: o.userData.seat }, d: lh.distance, pt: lh.point }; }
      }
      const sg = ents.filter((e) => e.seat).map((e) => e.g), sh = sg.length ? ray.intersectObjects(sg, true)[0] : null;
      if (sh && (!h || sh.distance < h.distance)) {
        let o = sh.object; while (o && !(o.userData && o.userData.ent)) o = o.parent;
        if (o) return { seat: o.userData.ent, d: sh.distance, pt: sh.point };
      }
    }
    return h ? { it: h.object.userData.item, d: h.distance } : null;
  }
  // duduk di kursi/sofa: kamera turun ke tinggi mata duduk, berdiri dengan WASD / Esc / Spasi
  let seatHover = null, mirrorHover = false;
  function turnYaw(yaw, ms = 450) {
    const from = { yaw: p.yaw, pitch: p.pitch }, d = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
    tw = { from, to: { yaw: from.yaw + d, pitch: -0.05 }, t0: performance.now(), ms, res() {} };
  }
  function sitOn(h) {
    if (h.seat.lounge !== undefined) { if (loungeHooks.sit && !loungeApi.seatTaken(h.seat.lounge)) loungeHooks.sit(h.seat.lounge); return; }
    const e = h.seat, g = e.g, r = g.rotation.y, sofa = e.seat === 'sofa';
    const [lx] = toLocal(h.pt.x - g.position.x, h.pt.z - g.position.z, r), [ox, oz] = toWorld(sofa ? clamp(lx, -0.5, 0.5) : 0, sofa ? 0.1 : 0, r);
    const yaw = sofa ? r + Math.PI : r;
    p.sit = { cx: g.position.x, cz: g.position.z, tx: g.position.x + ox, tz: g.position.z + oz, yaw, ey: sofa ? 1.2 : 1.45 };
    keys.clear(); p.vx = p.vz = 0; setHover(null); SFX.click(); turnYaw(yaw);
  }
  function standUp(silent) {
    const s = p.sit; if (!s) return; p.sit = null; tw = null;
    if (inL && !silent && loungeHooks.sit) loungeHooks.sit(null);
    for (const d of [1.0, 1.3]) for (const a of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const x = s.cx - Math.sin(s.yaw + a) * d, z = s.cz - Math.cos(s.yaw + a) * d;
      if (!blocked(x, z)) { p.x = x; p.z = z; p.vx = p.vz = 0; SFX.step(false); return; }
    }
  }
  function setHover(hit) {
    const seat = hit && hit.seat && hit.d <= 3.2 ? hit : null; seatHover = seat;
    const mir = !!hit && !!hit.mirror && hit.d <= 4; mirrorHover = mir; if (hit && (hit.seat || hit.mirror)) hit = null;
    const it = hit ? hit.it : null, near = !!hit && hit.d <= REACH;
    const target = near ? it : null;
    if (hover !== target) { if (hover) hover.hlT = 0; hover = target; if (target) { target.hlT = 1; SFX.hover(); } }
    canvas.classList.toggle('hot', near || !!seat || mir);
    if (mir) {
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
    } else tip.style.opacity = 0;
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'free') return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.nx = (e.clientX / innerWidth) * 2 - 1; mouse.ny = -(e.clientY / innerHeight) * 2 + 1;
    if (!drag || locked || mode !== 'free') return;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) drag.moved = true;
    if (drag.moved) { p.yaw -= (e.clientX - drag.x) * 0.004; p.pitch = clamp(p.pitch - (e.clientY - drag.y) * 0.004, -1.4, 1.4); canvas.classList.add('drag'); }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  canvas.addEventListener('pointerup', () => {
    canvas.classList.remove('drag');
    const d = drag; drag = null;
    if (!d || d.moved || mode !== 'free' || editing) return;
    if (hover) { if (hover.pet) cat.pet(); else openItem(hover); }
    else if (seatHover) sitOn(seatHover);
    else if (mirrorHover) startPlayerEdit();
    else if (!locked && canvas.requestPointerLock) canvas.requestPointerLock();
  });
  document.addEventListener('mousemove', (e) => {
    if (!locked || mode !== 'free') return;
    p.yaw -= e.movementX * 0.0022; p.pitch = clamp(p.pitch - e.movementY * 0.0022, -1.4, 1.4);
  });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    document.body.classList.toggle('locked', locked);
    if (locked) SFX.lock();
  });

  const keys = new Set();
  const sndBtn = $('snd');
  const syncSnd = () => { sndBtn.textContent = SFX.muted ? '🔇' : '🔊'; sndBtn.classList.toggle('off', SFX.muted); };
  sndBtn.addEventListener('click', () => { SFX.setMuted(!SFX.muted); syncSnd(); sndBtn.blur(); });
  SFX.load().then(syncSnd);
  addEventListener('pointerdown', () => SFX.unlock(), { capture: true });
  addEventListener('keydown', () => SFX.unlock(), { capture: true });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#panel button, #panel .tab, #panel a, header button, header select');
    if (b && !/^(mode3d|closeP|closeS)$/.test(b.id)) SFX.click();
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (p.sit && mode === 'free') { standUp(); return; } if (activeCustom && document.activeElement.closest('.cust')) return; closeItem(); return; }
    if (e.key.toLowerCase() === 'm' && !flat && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { SFX.setMuted(!SFX.muted); syncSnd(); return; }
    if (flat || mode !== 'free' || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (p.sit && (k === 'e' ? !hover : ['w', 'a', 's', 'd', ' ', 'arrowup', 'arrowdown'].includes(k))) { standUp(); return; }
    if (k === 'e' && hover) { if (hover.pet) cat.pet(); else openItem(hover); return; }
    if (k === 'e' && seatHover) { sitOn(seatHover); return; }
    if (k === 'e' && mirrorHover) { startPlayerEdit(); return; }
    keys.add(k);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  /* ---------- edit tata letak: pindah objek & tambah furnitur ---------- */
  const LKEY = 'layout', MAXADD = 40, STEP = Math.PI / 12;
  const ents = [];
  let editing = false, selEnt = null, egrab = null, saveT = 0;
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
  function syncEnt(e) {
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
    const e = Object.assign({ sup: 0, floorOnly: false }, o), g = e.g, r = g.rotation.y;
    g.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(g), size = box.getSize(new T.Vector3()), q = Math.abs(Math.sin(r)) > 0.7;
    e.ext = { hx: (q ? size.z : size.x) / 2, hz: (q ? size.x : size.z) / 2 };
    e.cl = toLocal(box.getCenter(new T.Vector3()).x - g.position.x, box.getCenter(new T.Vector3()).z - g.position.z, r);
    e.home = { x: g.position.x, z: g.position.z, rot: r, y: g.position.y, sup: e.sup };
    g.userData.ent = e; ents.push(e);
    return e;
  }
  const supOf = (min) => Math.round(min * 20) / 20;
  const BASE_COL = { explorer: [solids[1], 'r'], security: [solids[2], 'r'], state: [solids[3], 'r'], stack: [solids[4], 'r'], errors: [solids[5], 'r'], settings: [solids[6], 'r'], spotify: [solids[8], 'r'], diff: [solids[7], 'r'], dom: [discs[0], 'd'], chaos: [discs[1], 'd'], recorder: [discs[2], 'd'], decor: [discs[6], 'd'] };
  [['meja-utama', 'Meja utama', desk, solids[0], 'r', { table: { hw: 2.8, hd: 1.1, h: 1 }, floorOnly: true }],
    ['kursi', 'Kursi kantor', chair, discs[5], 'd', { floorOnly: true, seat: 'chair' }],
    ['tanaman-1', 'Tanaman', plant1, discs[3], 'd', {}],
    ['tanaman-2', 'Tanaman', plant2, discs[4], 'd', {}]].forEach(([id, name, g, arr, type, extra]) => {
    const e = mkEnt({ id, name, g, ...extra }); attachCol(e, arr, type);
  });
  items.forEach((it) => {
    const g = it.g, box = new T.Box3().setFromObject(g); if (box.min.y > 1.5) return; // panel/poster di dinding tidak dipindah
    const size = box.getSize(new T.Vector3()), sup = box.min.y > 0.5 ? supOf(box.min.y) : 0, r = g.rotation.y;
    const e = mkEnt({ id: it.id, name: it.title, g, it, sup, floorOnly: sup === 0 && (size.y > 1.6 || Math.max(size.x, size.z) > 1.3) });
    const [fx, fz] = toLocal(it.focus.tx - g.position.x, it.focus.tz - g.position.z, r), [lx, lz] = toLocal(it.label.position.x - g.position.x, it.label.position.z - g.position.z, r);
    it.off = { fx, fz, lx, lz }; it.ty0 = it.focus.ty; it.az0 = it.focus.az; it.by0 = it.label.userData.base;
    const c = BASE_COL[it.id]; if (c && c[0]) attachCol(e, c[0], c[1]);
  });

  // cermin dinding: pantulan nyata lewat kamera virtual (dirender hanya saat terlihat)
  const mirrorG = new T.Group(); mirrorG.position.set(0.2, 2.4, 5.95); mirrorG.rotation.y = Math.PI; scene.add(mirrorG);
  const mirrorFrame = bx(1.5, 2.3, 0.06, mat(0x2b2f3a, { metalness: 0.6, roughness: 0.4 }), [0, 0, 0.03], mirrorG);
  const mirrorRT = new T.WebGLRenderTarget(512, 768), mirrorTM = new T.Matrix4(), mirrorCam = new T.PerspectiveCamera();
  const mirrorMesh = new T.Mesh(new T.PlaneGeometry(1.32, 2.12), new T.ShaderMaterial({
    uniforms: { map: { value: mirrorRT.texture }, tm: { value: mirrorTM } },
    vertexShader: 'uniform mat4 tm; varying vec4 vUv; void main(){ vUv = tm * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec4 vUv; void main(){ gl_FragColor = vec4(texture2DProj(map, vUv).rgb * 0.93, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }',
  }));
  mirrorMesh.position.z = 0.065; mirrorG.add(mirrorMesh);
  const mFrus = new T.Frustum(), mPV = new T.Matrix4(), mBox = new T.Box3();
  const mA = new T.Vector3(), mB = new T.Vector3(), mN = new T.Vector3(), mV = new T.Vector3(), mT = new T.Vector3(), mRot = new T.Matrix4();
  // badan pemain: hanya tampak di pantulan cermin (kamera orang pertama tidak menampilkannya); bisa dikustomisasi
  const AV_DEF = { gender: 'pria', head: 'bulat', hair: 'pendek', skin: '#e0b08c', hairC: '#3a2a1c', top: '#3b82f6', bottom: '#2b3245', skirt: false, glasses: false, hat: false };
  const HAIRS = { pria: [['pendek', 'Pendek'], ['cepak', 'Cepak'], ['jambul', 'Jambul'], ['ikal', 'Ikal']], wanita: [['panjang', 'Panjang'], ['bob', 'Bob'], ['kuncir', 'Kuncir'], ['sanggul', 'Sanggul']] };
  let avCfg = { ...AV_DEF }, pedit = false, pang = 0;
  const body = new T.Group(); body.visible = false; scene.add(body);
  const parts = { head: null, torso: null, arms: [], legs: [], skirt: null };
  const hexN = (c, d) => { const n = parseInt(String(c || '').replace('#', ''), 16); return Number.isFinite(n) ? n : d; };
  const shade = (hex, l) => new T.Color(hex).offsetHSL(0, 0, l);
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
    body.children.slice().forEach((o) => { body.remove(o); o.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); });
    const c = { ...AV_DEF, ...cfg }, fem = c.gender === 'wanita';
    const skinC = hexN(c.skin, 0xe0b08c), shirtC = hexN(c.top, 0x3b82f6), pantsC = hexN(c.bottom, 0x2b3245), hairC = hexN(c.hairC, 0x3a2a1c);
    const skin = mat(skinC, { roughness: 0.7 }), shirt = mat(shirtC, { roughness: 0.8 }), trim = mat(shade(shirtC, 0.14), { roughness: 0.8 }), pants = mat(pantsC, { roughness: 0.85 });
    const hairM = mat(hairC, { roughness: 0.6 }), dark = mat(0x1a1420, { roughness: 0.35 }), white = mat(0xffffff, { roughness: 0.3 });
    const shoe = mat(shade(pantsC, -0.1), { roughness: 0.6 }), sole = mat(0xf4f4f4, { roughness: 0.7 });
    const blush = mat(shade(skinC, 0.0).offsetHSL(0.01, 0.3, 0.03), { roughness: 0.9 });
    const ball = (r, m, p, par, sc) => { const o = mesh(new T.SphereGeometry(r, 18, 12), m, p, par); if (sc) o.scale.set(sc[0], sc[1], sc[2]); return o; };

    // kepala besar (chibi), wajah menghadap -z
    const head = new T.Group(); body.add(head); parts.head = head;
    const sq = c.head === 'kotak';
    rbox(0.3, 0.29, 0.28, sq ? 0.03 : 0.085, skin, [0, 0, 0], head);
    [-1, 1].forEach((sd) => {
      rbox(0.03, 0.07, 0.05, 0.012, skin, [sd * 0.158, -0.01, 0.005], head);
      ball(0.034, dark, [sd * 0.07, -0.005, -0.135], head, [0.75, 1.25, 0.35]);
      ball(0.01, white, [sd * 0.07 + 0.008, 0.012, -0.145], head);
      rbox(0.075, 0.017, 0.02, 0.008, hairM, [sd * 0.07, 0.055, -0.137], head).rotation.z = sd * -0.12;
      if (fem) ball(0.026, blush, [sd * 0.1, -0.05, -0.128], head, [1, 0.6, 0.3]);
    });
    ball(0.02, mat(shade(skinC, -0.06).getHex(), { roughness: 0.8 }), [0, -0.035, -0.142], head, [1, 0.85, 0.7]);
    const mouth = new T.Mesh(new T.TorusGeometry(0.03, 0.007, 6, 14, Math.PI), mat(fem ? 0xb83a52 : 0x7a2f2a), undefined); mouth.position.set(0, -0.068, -0.14); mouth.rotation.z = Math.PI; head.add(mouth);

    {
      const valid = HAIRS[fem ? 'wanita' : 'pria'].map((x) => x[0]), hs = valid.includes(c.hair) ? c.hair : valid[0];
      const topY = hs === 'cepak' ? 0.13 : 0.145;
      rbox(0.33, hs === 'cepak' ? 0.07 : 0.1, 0.31, 0.04, hairM, [0, topY, 0.0], head);
      if (hs !== 'bob' && hs !== 'panjang') rbox(0.33, hs === 'cepak' ? 0.13 : 0.2, 0.085, 0.035, hairM, [0, hs === 'cepak' ? 0.08 : 0.055, 0.125], head);
      [-1, 1].forEach((sd) => rbox(0.04, hs === 'cepak' ? 0.1 : 0.17, 0.22, 0.02, hairM, [sd * 0.165, hs === 'cepak' ? 0.09 : 0.065, 0.03], head));
      if (fem) {
        rbox(0.32, 0.075, 0.05, 0.025, hairM, [0, 0.1, -0.14], head);
        [-1, 1].forEach((sd) => rbox(0.09, 0.15, 0.05, 0.025, hairM, [sd * 0.115, 0.055, -0.138], head).rotation.z = sd * 0.25);
      } else if (hs !== 'cepak') {
        [[-0.115, 0.075, 0.07], [-0.04, 0.095, 0.075], [0.04, 0.085, 0.07], [0.115, 0.07, 0.065]].forEach(([x, y, w]) => rbox(w, 0.06, 0.045, 0.02, hairM, [x, y + 0.04, -0.14], head));
      }
      if (hs === 'pendek') {
        rbox(0.1, 0.07, 0.1, 0.03, hairM, [-0.07, 0.215, -0.03], head); rbox(0.09, 0.06, 0.09, 0.03, hairM, [0.08, 0.21, -0.02], head);
      } else if (hs === 'jambul') {
        rbox(0.14, 0.12, 0.22, 0.05, hairM, [0, 0.25, -0.04], head).rotation.x = -0.25; rbox(0.1, 0.09, 0.12, 0.04, hairM, [0, 0.3, -0.12], head);
      } else if (hs === 'ikal') {
        [[-0.09, 0.2, -0.04], [0.0, 0.23, -0.06], [0.09, 0.2, -0.04], [-0.05, 0.22, 0.05], [0.06, 0.22, 0.05], [-0.15, 0.13, 0.02], [0.15, 0.13, 0.02]].forEach(([x, y, z]) => ball(0.065, hairM, [x, y, z], head));
      } else if (hs === 'panjang') {
        rbox(0.35, 0.5, 0.09, 0.04, hairM, [0, -0.12, 0.135], head);
        [-1, 1].forEach((sd) => { rbox(0.06, 0.46, 0.15, 0.03, hairM, [sd * 0.168, -0.1, 0.06], head); rbox(0.055, 0.3, 0.05, 0.02, hairM, [sd * 0.145, -0.1, -0.125], head); });
      } else if (hs === 'bob') {
        rbox(0.35, 0.3, 0.09, 0.04, hairM, [0, -0.02, 0.135], head);
        [-1, 1].forEach((sd) => { rbox(0.06, 0.26, 0.2, 0.03, hairM, [sd * 0.168, -0.03, 0.04], head); rbox(0.06, 0.12, 0.05, 0.02, hairM, [sd * 0.145, -0.04, -0.125], head); });
      } else if (hs === 'kuncir') {
        rbox(0.34, 0.2, 0.09, 0.04, hairM, [0, 0.0, 0.135], head);
        ball(0.04, mat(0xe0527a), [0, 0.07, 0.19], head, [1.2, 0.8, 1.2]);
        rbox(0.09, 0.34, 0.09, 0.04, hairM, [0, -0.12, 0.22], head).rotation.x = -0.18;
      } else if (hs === 'sanggul') {
        ball(0.09, hairM, [0, 0.25, 0.04], head); ball(0.035, mat(0xe0527a), [0, 0.2, 0.04], head, [1.4, 0.7, 1.4]);
        rbox(0.34, 0.2, 0.09, 0.04, hairM, [0, 0.0, 0.135], head);
      }
    }
    if (c.glasses) {
      const rim = mat(0x0c0d12, { roughness: 0.3, metalness: 0.4 }), lens = new T.MeshStandardMaterial({ color: 0x9dd0ff, transparent: true, opacity: 0.3, roughness: 0.05 });
      [-1, 1].forEach((sd) => {
        rbox(0.105, 0.008, 0.012, 0.003, rim, [sd * 0.07, 0.038, -0.147], head); rbox(0.105, 0.008, 0.012, 0.003, rim, [sd * 0.07, -0.05, -0.147], head);
        rbox(0.008, 0.096, 0.012, 0.003, rim, [sd * 0.07 - 0.0485, -0.006, -0.147], head); rbox(0.008, 0.096, 0.012, 0.003, rim, [sd * 0.07 + 0.0485, -0.006, -0.147], head);
        bx(0.1, 0.088, 0.004, lens, [sd * 0.07, -0.006, -0.147], head); rbox(0.006, 0.006, 0.12, 0.002, rim, [sd * 0.153, 0.03, -0.085], head);
      });
      bx(0.03, 0.008, 0.012, rim, [0, 0.03, -0.147], head);
    }
    if (c.hat) {
      const red = mat(0xd63c3c, { roughness: 0.7 });
      rbox(0.34, 0.14, 0.33, 0.06, red, [0, 0.2, 0.0], head); rbox(0.3, 0.025, 0.2, 0.012, red, [0, 0.145, -0.22], head);
      rbox(0.07, 0.07, 0.012, 0.015, white, [0, 0.21, -0.168], head); ball(0.028, white, [0, 0.285, 0], head);
    }

    // badan: pria kotak tebal; wanita berlekuk (bahu sempit, pinggang ramping, pinggul lebar)
    const td = 0.25, tw = fem ? 0.34 : 0.42;
    const torso = new T.Group(); body.add(torso); parts.torso = torso;
    const gold = mat(0xd9b24c, { metalness: 0.8, roughness: 0.3 });
    if (fem) {
      rbox(0.34, 0.2, 0.23, 0.07, shirt, [0, 0.12, 0], torso);
      [-1, 1].forEach((sd) => ball(0.062, shirt, [sd * 0.072, 0.115, -0.1], torso, [1, 0.95, 0.75]));
      rbox(0.26, 0.16, 0.19, 0.06, shirt, [0, -0.04, 0], torso);
      rbox(0.37, 0.2, 0.25, 0.09, pants, [0, -0.19, 0.005], torso);
      rbox(0.27, 0.025, 0.2, 0.01, dark, [0, -0.115, 0], torso);
      rbox(0.045, 0.03, 0.01, 0.008, gold, [0, -0.115, -0.103], torso);
      rbox(0.13, 0.04, 0.2, 0.016, trim, [0, 0.225, 0], torso);
    } else {
      rbox(tw, 0.44, td, 0.07, shirt, [0, 0, 0], torso);
      rbox(tw * 0.42, 0.045, td + 0.01, 0.018, trim, [0, 0.215, 0], torso);
      rbox(tw + 0.012, 0.13, td + 0.012, 0.05, pants, [0, -0.2, 0], torso);
      rbox(tw + 0.016, 0.03, td + 0.016, 0.012, dark, [0, -0.13, 0], torso);
      rbox(0.06, 0.04, 0.012, 0.01, gold, [0, -0.13, -td / 2 - 0.012], torso);
    }

    const armX = tw / 2 + (fem ? 0.055 : 0.065), aw = fem ? 0.075 : 0.095;
    parts.arms = [-1, 1].map((sd) => {
      const arm = new T.Group(); arm.position.x = sd * armX; body.add(arm);
      rbox(fem ? 0.105 : 0.13, 0.17, fem ? 0.12 : 0.14, 0.045, shirt, [0, -0.05, 0], arm);
      rbox(aw, 0.27, aw, 0.035, skin, [0, -0.22, 0], arm);
      rbox(aw + 0.01, 0.1, aw + 0.005, 0.035, skin, [0, -0.39, 0], arm);
      return arm;
    });
    parts.legs = [-1, 1].map((sd) => {
      const leg = new T.Group(); leg.position.x = sd * (fem ? 0.085 : 0.1); body.add(leg);
      const lw = fem ? 0.095 : 0.115;
      rbox(lw, 0.68, lw, 0.035, skin, [0, -0.4, 0], leg);
      if (!c.skirt) rbox(fem ? 0.125 : 0.14, 0.22, fem ? 0.125 : 0.14, 0.05, pants, [0, -0.11, 0], leg);
      rbox(lw + 0.01, 0.09, lw + 0.01, 0.03, white, [0, -0.68, 0], leg);
      rbox(fem ? 0.12 : 0.14, 0.1, fem ? 0.2 : 0.23, 0.04, shoe, [0, -0.78, -0.03], leg);
      rbox(fem ? 0.125 : 0.145, 0.03, fem ? 0.205 : 0.235, 0.012, sole, [0, -0.845, -0.03], leg);
      return leg;
    });
    parts.skirt = c.skirt ? mesh(new T.CylinderGeometry(0.2, 0.33, 0.34, 28, 1, true), mat(pantsC, { roughness: 0.9, side: T.DoubleSide }), [0, 0, 0], body) : null;
  }
  let myEmo = null, myEmoT = 0;
  const poseBody = () => { const sit = !!p.sit; if (myEmo && performance.now() > myEmoT) myEmo = null; poseAv(body, parts, p.x, p.z, p.yaw, p.pitch, p.ey, sit, Math.min(1, Math.hypot(p.vx, p.vz) / 2.8) * (sit ? 0 : 1), p.bob, myEmo); };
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
      a.position.y = e - 0.2; a.rotation.x = i ? sw : -sw; a.rotation.z = (i ? -1 : 1) * 0.06;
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
  function renderMirror() {
    mirrorG.updateMatrixWorld(true);
    mPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); mFrus.setFromProjectionMatrix(mPV);
    if (!mFrus.intersectsBox(mBox.setFromObject(mirrorMesh))) return;
    mA.setFromMatrixPosition(mirrorMesh.matrixWorld); mB.setFromMatrixPosition(camera.matrixWorld);
    mRot.extractRotation(mirrorMesh.matrixWorld); mN.set(0, 0, 1).applyMatrix4(mRot);
    mV.subVectors(mA, mB); if (mV.dot(mN) > 0) return;
    mV.reflect(mN).negate().add(mA);
    mRot.extractRotation(camera.matrixWorld);
    mT.set(0, 0, -1).applyMatrix4(mRot).add(mB); mT.subVectors(mA, mT).reflect(mN).negate().add(mA);
    mirrorCam.position.copy(mV); mirrorCam.up.set(0, 1, 0).applyMatrix4(mRot).reflect(mN); mirrorCam.lookAt(mT);
    mirrorCam.far = camera.far; mirrorCam.updateMatrixWorld(); mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    mirrorCam.matrixWorldInverse.copy(mirrorCam.matrixWorld).invert();
    mirrorTM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse).multiply(mirrorMesh.matrixWorld);
    const cur = renderer.getRenderTarget(), sm = renderer.shadowMap.autoUpdate;
    // kamera virtual berada di belakang dinding: bingkai cermin harus disembunyikan agar sisi belakangnya tidak menutupi seluruh pantulan
    mirrorMesh.visible = false; mirrorFrame.visible = false; renderer.shadowMap.autoUpdate = false; poseBody(); body.visible = true;
    renderer.setRenderTarget(mirrorRT); renderer.clear(); renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(cur); renderer.shadowMap.autoUpdate = sm; mirrorMesh.visible = true; mirrorFrame.visible = true; body.visible = pedit;
  }

  // benda dinding (teks neon, layar lirik): digeser sepanjang dinding belakang/kiri/kanan
  [['neon', 'Teks neon', neon, 4.4, 0.9, 0.05], ['lirik', 'Layar lirik Spotify', lyrWall, 5.0, 2.6, 0.04], ['cermin', 'Cermin', mirrorG, 1.5, 2.3, 0.05]].forEach(([id, name, g, w, h, dp]) => {
    if (g) mkEnt({ id, name, g, wall: true, ww: w / 2, wh: h / 2, dp });
  });
  const clampWallY = (e, y) => clamp(y, e.wh + 0.1, Math.max(e.wh + 0.1, ROOMH - 0.1 - e.wh));
  function clampWall(e) { if (e.wall) e.g.position.y = clampWallY(e, e.g.position.y); }
  function wallPt(cx, cy) {
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction; let best = null;
    [['z', -6, 0], ['z', 6, Math.PI], ['x', -8, Math.PI / 2], ['x', 8, -Math.PI / 2]].forEach(([ax, v, rot]) => {
      if (Math.abs(d[ax]) < 1e-4) return;
      const t = (v - o[ax]) / d[ax]; if (t <= 0 || (best && t >= best.t)) return;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < 0 || y > ROOMH || (ax === 'z' ? Math.abs(x) > 8 : Math.abs(z) > 6)) return;
      best = { t, ax, v, rot, x, y, z };
    });
    return best;
  }
  function moveWall(e, w) {
    const g = e.g, u = w.ax === 'z' ? w.x : w.z, lim = Math.max(0, (w.ax === 'z' ? 7.9 : 5.9) - e.ww), uu = clamp(u, -lim, lim);
    const y = clampWallY(e, w.y), off = w.v + (w.v < 0 ? e.dp : -e.dp);
    if (w.ax === 'z') g.position.set(uu, y, off); else g.position.set(off, y, uu);
    g.rotation.y = w.rot; idleDrawn = false;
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
    sofa: { name: 'Sofa', col: { type: 'r', hw: 0.9, hd: 0.4 }, floorOnly: true, seat: 'sofa',
      build(c) {
        const g = new T.Group(), f = mat(c || 0x4b5f8a, { roughness: 0.95 });
        bx(1.5, 0.3, 0.8, f, [0, 0.3, 0.02], g); bx(1.8, 0.55, 0.2, f, [0, 0.62, -0.3], g);
        [-1, 1].forEach((s) => { bx(0.2, 0.5, 0.8, f, [s * 0.8, 0.4, 0], g); [-0.3, 0.3].forEach((z) => bx(0.05, 0.12, 0.05, legm, [s * 0.8, 0.06, z], g)); });
        return g;
      } },
    rak: { name: 'Rak buku', col: { type: 'r', hw: 0.6, hd: 0.2 }, floorOnly: true,
      build() {
        const g = new T.Group(), w = mat(0x6b4a30, { roughness: 0.7 }), bm = PAL.map((c) => mat(c, { roughness: 0.8 }));
        [-0.58, 0.58].forEach((x) => bx(0.04, 2.0, 0.36, w, [x, 1, 0], g)); bx(1.2, 2.0, 0.02, mat(0x4a3320), [0, 1, -0.17], g);
        [0.02, 0.5, 0.95, 1.4, 1.85].forEach((y) => {
          bx(1.16, 0.04, 0.36, w, [0, y, 0], g);
          if (y < 1.8) for (let i = 0; i < 7; i++) { const h = 0.26 + rnd() * 0.12; bx(0.07 + rnd() * 0.03, h, 0.22, bm[Math.floor(rnd() * bm.length)], [-0.5 + i * 0.165, y + 0.02 + h / 2, 0], g); }
        });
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
  const FORDER = ['meja', 'kopi', 'kursi', 'sofa', 'rak', 'tanaman', 'karpet'];

  function inTable(t, x, z) { const [lx, lz] = toLocal(x - t.g.position.x, z - t.g.position.z, t.g.rotation.y); return Math.abs(lx) <= t.table.hw && Math.abs(lz) <= t.table.hd; }
  function supportAt(x, z, self) { let h = 0; ents.forEach((t) => { if (t.table && t !== self && inTable(t, x, z)) h = Math.max(h, t.table.h); }); return h; }
  function setSup(e, h) { if (e.sup === h) return; e.g.position.y += h - e.sup; e.sup = h; }
  function carryOf(t) {
    return ents.filter((o) => o !== t && !o.table && o.sup > 0 && inTable(t, o.g.position.x, o.g.position.z)).map((o) => {
      const [lx, lz] = toLocal(o.g.position.x - t.g.position.x, o.g.position.z - t.g.position.z, t.g.rotation.y);
      return { e: o, lx, lz, dr: o.g.rotation.y - t.g.rotation.y };
    });
  }
  function setPose(e, x, z, rot, carry) {
    const g = e.g; g.position.x = x; g.position.z = z; g.rotation.y = rot; syncEnt(e);
    if (carry) carry.forEach((c) => { const [a, b] = toWorld(c.lx, c.lz, rot); setPose(c.e, x + a, z + b, rot + c.dr, null); });
  }
  function clampPos(e, x, z, rot) {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)), ex = c * e.ext.hx + s * e.ext.hz, ez = s * e.ext.hx + c * e.ext.hz;
    const [ox, oz] = toWorld(e.cl[0], e.cl[1], rot), cx = x + ox, cz = z + oz;
    const mx = Math.max(0, 7.9 - ex), mz = Math.max(0, 5.9 - ez);
    return [x + clamp(cx, -mx, mx) - cx, z + clamp(cz, -mz, mz) - cz];
  }
  function moveEnt(e, x, z, rot) {
    [x, z] = clampPos(e, x, z, rot);
    if (!e.table && !e.flat) setSup(e, e.floorOnly ? 0 : supportAt(x, z, e));
    setPose(e, x, z, rot, e.carried || (e.table ? carryOf(e) : null)); idleDrawn = false;
  }

  function snapshot() {
    const pos = {}, add = [], r3 = (v) => Math.round(v * 1000) / 1000;
    ents.forEach((e) => {
      const g = e.g, q = [r3(g.position.x), r3(g.position.z), r3(g.rotation.y), e.wall ? r3(g.position.y) : e.sup];
      if (e.added) add.push({ id: e.id, type: e.type, c: e.c, p: q });
      else if (Math.abs(q[0] - e.home.x) > 0.002 || Math.abs(q[1] - e.home.z) > 0.002 || Math.abs(q[2] - e.home.rot) > 0.002 || q[3] !== (e.wall ? e.home.y : e.home.sup)) pos[e.id] = q;
    });
    return { pos, add };
  }
  function saveLayout() {
    clearTimeout(saveT);
    saveT = setTimeout(() => store && Promise.resolve(store.set({ [LKEY]: snapshot() })).catch(() => {}), 300);
  }
  function spawn(type, id, x, z, rot, sup, c) {
    const F = FURN[type]; if (!F) return null;
    const g = F.build(c); scene.add(g); g.position.set(x, 0, z); g.rotation.y = rot;
    const e = mkEnt({ id, name: F.name, g, type, c, added: true, table: F.table, flat: F.flat, seat: F.seat, floorOnly: !!F.floorOnly });
    if (F.col) {
      const arr = F.col.type === 'r' ? [0, 0, 0, 0] : [0, 0, F.col.r];
      e.col = { arr, type: F.col.type, lx: 0, lz: 0, hw: F.col.hw || 0, hd: F.col.hd || 0 }; (F.col.type === 'r' ? solids : discs).push(arr);
    }
    setSup(e, sup || 0); syncEnt(e); return e;
  }
  function removeEnt(e) {
    scene.remove(e.g); e.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    if (e.col) { const l = e.col.type === 'r' ? solids : discs, i = l.indexOf(e.col.arr); if (i >= 0) l.splice(i, 1); }
    ents.splice(ents.indexOf(e), 1);
    ents.forEach((o) => { if (!o.table && !o.flat && o.sup > 0 && !o.floorOnly) { const h = supportAt(o.g.position.x, o.g.position.z, o); if (h !== o.sup) { setSup(o, h); syncEnt(o); } } });
  }
  function applyLayout(d) {
    if (!d) return;
    (d.add || []).slice(0, MAXADD).forEach((a) => { if (FURN[a.type] && a.p) { const e = spawn(a.type, a.id, a.p[0], a.p[1], a.p[2], a.p[3], a.c); if (e) setPose(e, a.p[0], a.p[1], a.p[2], null); } });
    ents.filter((e) => !e.added).sort((a, b) => !!b.table - !!a.table).forEach((e) => {
      const q = d.pos && d.pos[e.id]; if (!q) return;
      if (e.wall) { setPose(e, q[0], q[1], q[2], null); e.g.position.y = q[3]; return; }
      setSup(e, q[3] || 0); setPose(e, q[0], q[1], q[2], null);
    });
    idleDrawn = false;
  }

  /* HUD edit */
  const mk = (tag, cls, txt, fn) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; if (fn) n.addEventListener('click', () => { fn(); n.blur(); }); return n; };
  const bar = mk('div', 'editbar'), ebSel = mk('span', 'eb-sel', 'Klik objek untuk memilih');
  const delBtn = mk('button', '', '🗑️ Hapus (Del)', () => delSel());
  bar.append(
    mk('div', 'eb-top', '').appendChild(mk('b', '', '🛠️ Edit ruangan')).parentNode,
    ebSel,
    (() => { const r = mk('div', 'eb-row'); FORDER.forEach((t) => r.append(mk('button', '', '+ ' + FURN[t].name, () => addFurn(t)))); return r; })(),
    (() => { const r = mk('div', 'eb-row'); r.append(mk('button', '', '⟲ Putar (Q)', () => rotSel(-1)), mk('button', '', '⟳ Putar (R)', () => rotSel(1)), delBtn, mk('button', '', '↩ Reset tata letak', () => resetLayout()), mk('button', 'eb-ok', '✔ Selesai (Esc)', () => stopEdit())); return r; })(),
    mk('div', 'eb-hint', 'Seret objek untuk memindahkan (teks neon, layar lirik & cermin menempel di dinding) · barang di meja ikut saat meja dipindah · seret ruang kosong untuk melihat sekeliling · WASD jalan'));
  document.body.append(bar);

  function select(e) {
    selEnt = e; selHelper.visible = !!e;
    ebSel.textContent = e ? 'Terpilih: ' + e.name + (e.added ? '' : ' (bawaan)') : 'Klik objek untuk memilih';
    delBtn.disabled = !e || !e.added; idleDrawn = false;
  }
  function rotSel(d) {
    if (!selEnt || selEnt.wall) return; const e = selEnt, g = e.g;
    moveEnt(e, g.position.x, g.position.z, g.rotation.y + d * STEP); saveLayout(); SFX.click();
  }
  function delSel() { if (!selEnt || !selEnt.added) return; const e = selEnt; select(null); removeEnt(e); saveLayout(); SFX.close(); idleDrawn = false; }
  function addFurn(type) {
    if (ents.filter((e) => e.added).length >= MAXADD) { SFX.bump(); return; }
    const F = FURN[type], d = 2.6, e = spawn(type, 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), 0, 0, p.yaw, 0, type === 'karpet' || type === 'sofa' ? PAL[Math.floor(Math.random() * PAL.length)] : undefined);
    if (!e || !F) return;
    moveEnt(e, p.x - Math.sin(p.yaw) * d, p.z - Math.cos(p.yaw) * d, p.yaw); select(e); saveLayout(); SFX.open();
  }
  function resetLayout() {
    if (!confirm('Kembalikan semua objek ke posisi awal dan hapus furnitur tambahan?')) return;
    select(null); ents.filter((e) => e.added).forEach(removeEnt);
    ents.forEach((e) => { setSup(e, e.home.sup); setPose(e, e.home.x, e.home.z, e.home.rot, null); if (e.wall) { e.g.position.y = e.home.y; clampWall(e); } });
    if (store) Promise.resolve(store.set({ [LKEY]: { pos: {}, add: [] } })).catch(() => {}); idleDrawn = false; SFX.toggle();
  }
  async function startEdit() {
    if (editing || flat) return;
    if (mode === 'open') await closeItem();
    if (mode !== 'free' || flat) return;
    if (document.pointerLockElement) document.exitPointerLock();
    editing = true; keys.clear(); setHover(null); hint.style.opacity = 0; bar.classList.add('on'); canvas.classList.add('edit'); SFX.open();
  }
  function stopEdit() {
    if (!editing) return;
    editing = false; egrab = null; select(null); bar.classList.remove('on'); canvas.classList.remove('edit', 'hot', 'drag'); hint.style.opacity = 1; saveLayout(); SFX.close();
  }
  window.DDRoom.edit = { start: startEdit, stop: stopEdit, reset: resetLayout, get active() { return editing; } };

  /* edit pemain: kamera orang ketiga yang menampilkan karakter langsung */
  const pbar = mk('div', 'editbar pedbar dc cust'), pcont = mk('div', 'pb-body');
  pbar.style.setProperty('--fx', '#f472b6');
  pbar.append(mk('div', 'eb-top', '').appendChild(mk('b', '', '👤 Edit pemain')).parentNode, pcont,
    mk('div', 'eb-row', '').appendChild(mk('button', 'eb-ok', '✔ Selesai (Esc)', () => stopPlayerEdit())).parentNode,
    mk('div', 'eb-hint', 'Seret di layar untuk memutar kamera mengelilingi karakter'));
  document.body.append(pbar);
  async function startPlayerEdit() {
    if (pedit || editing || flat || !window.DDPlayerUI) return;
    if (mode === 'open') await closeItem();
    if (mode !== 'free' || flat) return;
    if (document.pointerLockElement) document.exitPointerLock();
    if (p.sit) standUp();
    pcont.replaceChildren(window.DDPlayerUI());
    pedit = true; pang = 0; mode = 'busy'; keys.clear(); setHover(null); hint.style.opacity = 0; pbar.classList.add('on'); SFX.open();
  }
  function stopPlayerEdit() {
    if (!pedit) return;
    pedit = false; mode = 'free'; pbar.classList.remove('on'); canvas.classList.remove('drag'); hint.style.opacity = 1; idleDrawn = false; SFX.close();
  }
  window.DDRoom.playerEdit = { start: startPlayerEdit, stop: stopPlayerEdit, get active() { return pedit; } };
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

  function pickEnt(cx, cy) {
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    for (const h of ray.intersectObjects(ents.map((e) => e.g), true)) {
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
    if (!editing || e.button !== 0) return;
    const hit = pickEnt(e.clientX, e.clientY);
    if (!hit) { select(null); return; }
    e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId);
    select(hit.ent); hit.ent.carried = hit.ent.table ? carryOf(hit.ent) : null;
    egrab = { ent: hit.ent, y: hit.point.y, ox: hit.ent.g.position.x - hit.point.x, oz: hit.ent.g.position.z - hit.point.z, sx: e.clientX, sy: e.clientY, moved: false };
    canvas.classList.add('drag');
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!editing) return;
    if (egrab) {
      e.stopImmediatePropagation();
      if (!egrab.moved && Math.hypot(e.clientX - egrab.sx, e.clientY - egrab.sy) < 4) return;
      egrab.moved = true;
      if (egrab.ent.wall) { const w = wallPt(e.clientX, e.clientY); if (w) moveWall(egrab.ent, w); return; }
      const pt = planePt(e.clientX, e.clientY, egrab.y);
      if (pt) { const g = egrab.ent.g; moveEnt(egrab.ent, pt.x + egrab.ox, pt.z + egrab.oz, g.rotation.y); }
    } else if (!drag) canvas.classList.toggle('hot', !!pickEnt(e.clientX, e.clientY));
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!editing || !egrab) return;
    e.stopImmediatePropagation(); const g = egrab; egrab = null; g.ent.carried = null; canvas.classList.remove('drag');
    if (g.moved) { saveLayout(); SFX.click(); }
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
  if (store) store.get(LKEY).then((r) => applyLayout(r[LKEY])).catch(() => {});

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
  async function openItem(it) {
    if (mode !== 'free') return;
    if (CUSTOM[it.id] && !panels()[it.id]) return;
    mode = 'busy'; setHover(null); hint.style.opacity = 0; keys.clear(); SFX.open();
    if (document.pointerLockElement) document.exitPointerLock();
    await turnTo(it, 650);
    if (flat) return;
    cur = it.id; mode = 'open';
    if (it.id === 'settings') { document.body.classList.add('settings'); return; }
    showPanel(it.id, true);
  }
  async function closeItem() {
    if (flat || mode !== 'open') return;
    mode = 'busy'; SFX.close();
    if (cur === 'settings') document.body.classList.remove('settings');
    else { panel.classList.remove('in'); App.cleanup.forEach((f) => f()); App.cleanup = []; await sleep(250); if (flat) return; panel.classList.remove('show'); setCustom(null); }
    mode = 'free'; cur = null; hint.style.opacity = 1;
  }
  addEventListener('hashchange', async () => {
    if (flat || mode !== 'open' || cur === 'settings') return;
    const it = items.find((i) => i.id === location.hash.slice(1));
    if (!it || it.id === cur) return;
    mode = 'busy'; panel.classList.remove('in', 'show');
    await turnTo(it, 700);
    if (flat) return;
    cur = it.id; showPanel(it.id, false); mode = 'open';
  });
  $('closeP').addEventListener('click', closeItem);
  $('closeS').addEventListener('click', closeItem);
  $('mode3d').addEventListener('click', () => { SFX.toggle(); setFlat(!flat); if (store) store.set({ [KEY]: !flat }); });

  function resize() {
    const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); idleDrawn = false;
  }
  addEventListener('resize', resize);

  /* ---------- loop ---------- */
  let last = performance.now(), lastBump = 0, frame = 0, ema = 0.016, lastAdapt = 0, lastHit = null;
  const HOVER_C = new T.Color(0x3a4cc8);
  function tick(now) {
    requestAnimationFrame(tick);
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    if (flat || document.hidden) return;
    const t = now / 1000;
    stepTween(now);
    if (typeof App !== 'undefined' && kioskLed) {
      const m = App.attached ? ledOn : ledOff;
      if (kioskLed.material !== m) { kioskLed.material = m; idleDrawn = false; }
    }
    // panel terbuka menutupi ruangan: gambar sekali saja lalu istirahat
    if (mode === 'open' && idleDrawn && !(activeCustom && panels()[activeCustom].live)) return;
    if (mode !== 'open') idleDrawn = false;
    frame++;
    if (mode === 'free') {
      ema += (raw - ema) * 0.05;
      if (now - lastAdapt > 1500) {
        if (ema > 0.026 && pr > 0.75) { pr = Math.max(0.75, pr - 0.25); lastAdapt = now; resize(); }
        else if (ema < 0.015 && pr < maxPR) { pr = Math.min(maxPR, pr + 0.25); lastAdapt = now; resize(); }
      }
    }
    if (editing && p.sit) standUp();
    if (p.sit) { const k = Math.min(1, dt * 6); p.x += (p.sit.tx - p.x) * k; p.z += (p.sit.tz - p.z) * k; }
    if (mode === 'free' && !p.sit) {
      let f = 0, r = 0;
      if (keys.has('w') || keys.has('arrowup')) f += 1; if (keys.has('s') || keys.has('arrowdown')) f -= 1;
      if (keys.has('d')) r += 1; if (keys.has('a')) r -= 1;
      if (keys.has('arrowleft')) p.yaw += dt * 1.8; if (keys.has('arrowright')) p.yaw -= dt * 1.8;
      const sp = keys.has('shift') ? 4.6 : 2.8;
      const wx = -Math.sin(p.yaw) * f + Math.cos(p.yaw) * r, wz = -Math.cos(p.yaw) * f - Math.sin(p.yaw) * r, len = Math.hypot(wx, wz) || 1;
      const k = Math.min(1, dt * 10);
      p.vx += ((f || r ? (wx / len) * sp : 0) - p.vx) * k; p.vz += ((f || r ? (wz / len) * sp : 0) - p.vz) * k;
      const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
      let hit = false;
      const stuck = blocked(p.x, p.z);
      if (stuck || !blocked(nx, p.z)) p.x = nx; else { if (Math.abs(p.vx) > 1.2) hit = true; p.vx = 0; }
      if (stuck || !blocked(p.x, nz)) p.z = nz; else { if (Math.abs(p.vz) > 1.2) hit = true; p.vz = 0; }
      if (hit && now - lastBump > 400) { SFX.bump(); lastBump = now; }
      const before = Math.floor(p.bob / (Math.PI / 2));
      p.bob += Math.hypot(p.vx, p.vz) * dt * 2.4;
      if (Math.floor(p.bob / (Math.PI / 2)) !== before) SFX.step(keys.has('shift'));
    }
    p.ey += ((p.sit ? p.sit.ey : EYE) - p.ey) * Math.min(1, dt * 7);
    camera.position.set(p.x, p.ey + (p.sit ? 0 : Math.sin(p.bob * 2) * 0.022), p.z);
    camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
    if (pedit) {
      const a = p.yaw + pang, d = 2.6;
      camera.position.set(clamp(p.x - Math.sin(a) * d, -7.6, 7.6), p.ey + 0.15, clamp(p.z - Math.cos(a) * d, -5.6, 5.6));
      camera.lookAt(p.x, p.ey - 0.55, p.z); camera.updateMatrixWorld();
      poseBody(); body.visible = true; idleDrawn = false;
    }
    if (mode === 'free') { if ((frame & 1) === 0) lastHit = aim(); setHover(editing ? null : lastHit); }
    if (editing && selEnt) selBox.setFromObject(selEnt.g);
    // animasi objek
    globe.children[2].rotation.y = t * 0.5;
    if (spinVinyl) spinVinyl(dt);
    cat.update(dt, t); updateRemotes(dt);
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
      it.label.material.opacity = mode === 'free' && !editing ? clamp((15 - camera.position.distanceTo(it.label.position)) / 7, 0.12, 0.8) + it.hl * 0.2 : 0;
    });
    if (frame % 3 === 0) renderer.shadowMap.needsUpdate = true;
    renderMirror();
    renderer.render(scene, camera);
    if (mode === 'open') idleDrawn = true;
  }

  resize(); requestAnimationFrame(tick); SFX.ambient(true); dispatchEvent(new Event('dd:room'));
  if (DESKTOP) $('mode3d').style.display = 'none';
  else if (store) store.get(KEY).then((r) => { if (r[KEY] === false) setFlat(true); else $('mode3d').textContent = 'Tampilan biasa'; });
})();

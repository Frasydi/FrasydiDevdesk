// Mode bangun ala game: tarik area di first-person → cetak biru (hologram) → Build (dianimasikan).
// Bagian atas murni geometri (dites di tests/build.test.js); sisanya memakai Three.js & DOM.
(() => {
  const SIDES = ['n', 's', 'w', 'e'], OPP = { n: 's', s: 'n', w: 'e', e: 'w' };
  const SHAPES = ['pelana', 'limas', 'datar', 'kubah'], MATS = ['genteng', 'seng', 'kayu', 'beton', 'polos'], FLOORS = ['keramik', 'kayu', 'beton', 'karpet'];
  const MIN = 3, MAX = 14, LIM = 24, YARD = 26;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const snap = (v) => Math.round(v * 2) / 2;

  const wallInfo = (r, s) => s === 'n' ? { ax: 'z', v: r.z0, lo: r.x0, hi: r.x1, rot: 0, nx: 0, nz: 1 }
    : s === 's' ? { ax: 'z', v: r.z1, lo: r.x0, hi: r.x1, rot: Math.PI, nx: 0, nz: -1 }
      : s === 'w' ? { ax: 'x', v: r.x0, lo: r.z0, hi: r.z1, rot: Math.PI / 2, nx: 1, nz: 0 }
        : { ax: 'x', v: r.x1, lo: r.z0, hi: r.z1, rot: -Math.PI / 2, nx: -1, nz: 0 };

  // titik di tanah yang sedang ditunjuk; dist = jarak yang dikunci lewat scroll (null = ikut pandangan)
  function aimPoint(x, z, eyeY, yaw, pitch, dist) {
    const d = dist != null ? dist : pitch < -0.08 ? clamp(eyeY / Math.tan(-pitch), 1, 20) : 8;
    return { x: snap(x - Math.sin(yaw) * d), z: snap(z - Math.cos(yaw) * d), d };
  }
  const rectFrom = (a, b) => ({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) });
  const overlaps = (a, b, m = 0) => a.x0 < b.x1 + m - 0.01 && a.x1 > b.x0 - m + 0.01 && a.z0 < b.z1 + m - 0.01 && a.z1 > b.z0 - m + 0.01;

  function check(rect, rooms) {
    const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0;
    if (w < MIN || d < MIN) return 'Terlalu kecil (minimal ' + MIN + ' × ' + MIN + ' m)';
    if (w > MAX || d > MAX) return 'Terlalu besar (maksimal ' + MAX + ' × ' + MAX + ' m)';
    if (Math.max(-rect.x0, rect.x1, -rect.z0, rect.z1) > LIM) return 'Di luar lahan rumah';
    if (rooms.some((o) => overlaps(rect, o))) return 'Bertumpuk dengan ' + (rooms.find((o) => overlaps(rect, o)).name || 'ruangan lain');
    return '';
  }

  // ruangan yang menempel: sisi bersama terpanjang (≥ 2,2 m) mendapat pintu penghubung
  function attach(rect, rooms) {
    let best = null;
    rooms.forEach((p) => {
      if (p.open) return;
      SIDES.forEach((side) => {
        const P = wallInfo(p, side), C = wallInfo(rect, OPP[side]);
        if (Math.abs(P.v - C.v) > 0.06) return;
        const a = Math.max(P.lo, C.lo), b = Math.min(P.hi, C.hi);
        if (b - a >= 2.2 && (!best || b - a > best.len)) best = { a: p.id, side, c: (a + b) / 2, len: b - a };
      });
    });
    return best && { a: best.a, side: best.side, c: best.c };
  }
  // pintu keluar menghadap pemain
  function doorSide(r, px, pz) {
    const dx = (px - (r.x0 + r.x1) / 2) / (r.x1 - r.x0), dz = (pz - (r.z0 + r.z1) / 2) / (r.z1 - r.z0);
    return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'e' : 'w') : (dz > 0 ? 's' : 'n');
  }
  function normRoof(o, base) {
    const b = base || {}, q = o || {};
    return {
      shape: SHAPES.includes(q.shape) ? q.shape : SHAPES.includes(b.shape) ? b.shape : 'pelana',
      pitch: clamp(Number.isFinite(q.pitch) ? q.pitch : 1, 0.5, 1.6),
      color: Number.isFinite(q.color) ? q.color : Number.isFinite(b.color) ? b.color : 0x8a3b2e,
      mat: MATS.includes(q.mat) ? q.mat : 'polos',
      glass: !!q.glass,
    };
  }

  /* ---------- rooftop: tangga luar di sepanjang satu dinding, naik ke atap datar ---------- */
  const deckY = (r) => r.h + 0.29;
  // batas tinggi per ruangan; ruang utama minimal 4 m karena banyak panel menempel di dindingnya
  const H_MIN = 2.5, H_MAX = 10;
  const clampH = (v, main) => Math.min(H_MAX, Math.max(main ? 4 : H_MIN, Math.round((+v || 4) * 2) / 2));
  function stairSpec(r) {
    const W = wallInfo(r, r.stairs), len = Math.min(W.hi - W.lo, Math.max(2.6, r.h * 1.2));
    return { W, len, run: len - 1.1, top: deckY(r), out: -(W.ax === 'z' ? W.nz : W.nx) };
  }
  // u = jarak sepanjang dinding dari ujung bawah tangga, d = jarak ke luar dari dinding
  function local(S, x, z) {
    const W = S.W;
    return { u: (W.ax === 'z' ? x : z) - W.lo, d: ((W.ax === 'z' ? z : x) - W.v) * S.out };
  }
  function pickStairs(r, rooms, avoid = []) {
    return ['e', 'w', 's', 'n'].find((s) => {
      if (avoid.includes(s) || (r.door && r.door.side === s) || (r.link && OPP[r.link.side] === s)) return false;
      const S = stairSpec({ ...r, stairs: s }), W = S.W, a = W.v, b = W.v + S.out * 1.5, u0 = W.lo - 0.8, u1 = W.lo + S.len + 0.3;
      const strip = W.ax === 'z' ? { x0: u0, x1: u1, z0: Math.min(a, b), z1: Math.max(a, b) } : { x0: Math.min(a, b), x1: Math.max(a, b), z0: u0, z1: u1 };
      if (Math.max(-strip.x0, strip.x1, -strip.z0, strip.z1) > YARD) return false;
      // ruangan yang menempel ke dinding ini (termasuk di ujung atas tangga) membatalkan sisi tersebut
      return !rooms.some((o) => o !== r && o.id !== r.id && overlaps(strip, o));
    }) || '';
  }
  const inSolid = (S, l) => l.u > 0.2 && l.u < S.len + 0.3 && l.d > 0 && l.d < 1.4;
  const stairSolid = (x, z, rooms) => rooms.some((r) => r.stairs && (() => { const S = stairSpec(r); return inSolid(S, local(S, x, z)); })());
  function onDeck(r, x, z) {
    // sisi di seberang tangga dipakai dekorasi (bangku, meja, lampu)
    const m = (s) => (s === OPP[r.stairs] ? 1.35 : 0.35);
    return x >= r.x0 + m('w') && x <= r.x1 - m('e') && z >= r.z0 + m('n') && z <= r.z1 - m('s');
  }
  // satu langkah pemain terkait tangga/rooftop: {up, y} boleh, null terhalang, undefined = aturan lantai biasa
  function stairStep(up, px, pz, x, z, rooms) {
    if (!up) {
      for (const r of rooms) {
        if (!r.stairs) continue;
        const S = stairSpec(r), l = local(S, x, z);
        if (!inSolid(S, l)) continue;
        const from = local(S, px, pz), wide = (d) => d >= 0.5 && d <= 1.15;
        if (inSolid(S, from)) continue; // tangga dibangun di tempat pemain berdiri: biarkan keluar
        return from.u <= 0.2 && l.u < 0.8 && wide(l.d) ? { up: r.id, y: clamp(l.u / S.run, 0, 1) * S.top } : null;
      }
      return undefined;
    }
    const r = rooms.find((o) => o.id === up);
    if (!r || !r.stairs) return { up: null, y: 0 };
    const S = stairSpec(r), l = local(S, x, z), lane = l.d >= 0.5 && l.d <= 1.15;
    if (onDeck(r, x, z)) return { up, y: S.top };
    if (l.u >= S.run && l.u <= S.len - 0.05 && l.d >= -0.5 && l.d <= 0.5) return { up, y: S.top };
    if (lane && l.u > 0.2 && l.u <= S.len - 0.05) return { up, y: clamp(l.u / S.run, 0, 1) * S.top };
    if (lane && l.u <= 0.2 && l.u > -0.6) return { up: null, y: 0 };
    return null;
  }

  // urutan animasi: lantai → dinding → atap
  const stage = (t) => ({ floor: clamp(t / 0.8, 0, 1), walls: clamp((t - 0.8) / 1.6, 0, 1), roof: clamp((t - 2.4) / 1, 0, 1), done: t >= 3.4 });

  const pure = { SIDES, OPP, SHAPES, MATS, FLOORS, snap, wallInfo, aimPoint, rectFrom, check, attach, doorSide, normRoof, deckY, clampH, stairSpec, pickStairs, stairSolid, stairStep, onDeck, stage };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* ---------- tekstur & material atap ---------- */
  function roofMaterials(T, canvasTex) {
    const tex = {}, mats = {};
    const draw = {
      genteng: (g) => { g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, 128, 128); for (let r = 0; r < 8; r++) for (let c = -1; c < 9; c++) { g.fillStyle = r % 2 ? '#f4f4f4' : '#e2e2e2'; g.beginPath(); g.arc(c * 16 + (r % 2) * 8 + 8, r * 16 + 6, 8, 0, Math.PI); g.fill(); g.fillRect(c * 16 + (r % 2) * 8, r * 16, 16, 6); } },
      seng: (g) => { for (let x = 0; x < 128; x += 8) { g.fillStyle = '#ffffff'; g.fillRect(x, 0, 4, 128); g.fillStyle = '#b5b5b5'; g.fillRect(x + 4, 0, 4, 128); } },
      kayu: (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#eeeeee' : '#d6d6d6'; g.fillRect(0, i * 16, 128, 15); g.fillStyle = '#8a8a8a'; g.fillRect(0, i * 16 + 15, 128, 1); } },
      beton: (g) => { g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.15 + ')'; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); } },
    };
    const map = (k) => {
      if (!draw[k]) return null;
      if (!tex[k]) { tex[k] = canvasTex(128, 128, draw[k]); tex[k].wrapS = tex[k].wrapT = T.RepeatWrapping; tex[k].repeat.set(4, 3); }
      return tex[k];
    };
    return (roof) => {
      const key = roof.glass ? 'glass' : roof.mat + roof.color;
      if (!mats[key]) {
        mats[key] = roof.glass
          ? new T.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.4, side: T.DoubleSide, depthWrite: false })
          : new T.MeshStandardMaterial({ color: roof.color, map: map(roof.mat), roughness: roof.mat === 'seng' ? 0.35 : 0.85, metalness: roof.mat === 'seng' ? 0.6 : 0, side: T.DoubleSide, flatShading: true });
        mats[key].userData.dyn = true;
      }
      return mats[key];
    };
  }

  /* ---------- dek rooftop + tangga ---------- */
  let deckMats = null;
  function deckGroup(T, r) {
    const g = new T.Group(), S = stairSpec(r), W = S.W, top = S.top;
    const m = (color, extra) => new T.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
    deckMats = deckMats || [m(0x9a6b43), m(0x4a3322), m(0xd9dee8, { metalness: 0.6, roughness: 0.35 }), m(0x2f6f8a), m(0xffd98a, { emissive: 0xffc861, emissiveIntensity: 1.6 })];
    const [wood, dark, metal, cloth, glow] = deckMats;
    const box = (w, h, d, mat, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    // kotak dalam koordinat tangga (u sepanjang dinding, d ke luar)
    const sbox = (u0, u1, d0, d1, y0, y1, mat) => {
      const u = W.lo + (u0 + u1) / 2, v = W.v + S.out * (d0 + d1) / 2, lu = u1 - u0, ld = d1 - d0;
      return box(W.ax === 'z' ? lu : ld, y1 - y0, W.ax === 'z' ? ld : lu, mat, W.ax === 'z' ? u : v, (y0 + y1) / 2, W.ax === 'z' ? v : u);
    };
    const n = Math.ceil(top / 0.2), du = S.run / n;
    for (let i = 0; i < n; i++) { const y = (top * (i + 1)) / n; sbox(i * du, (i + 1) * du + 0.02, 0.08, 1.35, y - 0.1, y, wood); }
    sbox(S.run, S.len, -0.05, 1.35, top - 0.12, top, wood);
    // pegangan tangga di sisi luar
    for (let i = 0; i <= n; i += 3) { const y = (top * i) / n, u = i * du; sbox(u, u + 0.05, 1.3, 1.35, y, y + 1, metal); }
    for (let i = 0; i < n; i++) { const y = (top * (i + 0.5)) / n; sbox(i * du, (i + 1) * du, 1.3, 1.35, y + 0.95, y + 1, metal); }
    sbox(S.run, S.len, 1.3, 1.35, top + 0.95, top + 1, metal);
    [S.run, S.len - 0.05].forEach((u) => { sbox(u, u + 0.05, 1.3, 1.35, 0, top + 1, dark); });
    // lantai dek & pagar keliling, dengan celah di bordes tangga
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    box(r.x1 - r.x0, 0.04, r.z1 - r.z0, wood, cx, top - 0.02, cz);
    SIDES.forEach((s) => {
      const E = wallInfo(r, s), len = E.hi - E.lo, gap = s === r.stairs ? [E.lo + S.run - 0.05, E.lo + S.len] : null;
      (gap ? [[E.lo, gap[0]], [gap[1], E.hi]] : [[E.lo, E.hi]]).forEach(([a, b]) => {
        if (b - a < 0.1) return;
        const v = E.v + (E.ax === 'z' ? E.nz : E.nx) * 0.05;
        [0.5, 1].forEach((h) => box(E.ax === 'z' ? b - a : 0.05, 0.05, E.ax === 'z' ? 0.05 : b - a, metal, E.ax === 'z' ? (a + b) / 2 : v, top + h, E.ax === 'z' ? v : (a + b) / 2));
        const k = Math.max(1, Math.round((b - a) / Math.max(1, len / 6)));
        for (let i = 0; i <= k; i++) { const u = a + ((b - a) * i) / k; box(0.07, 1.02, 0.07, dark, E.ax === 'z' ? u : v, top + 0.51, E.ax === 'z' ? v : u); }
      });
    });
    // sudut nongkrong di seberang tangga: bangku, meja, dan lampu gantung
    const F = wallInfo(r, OPP[r.stairs]), inward = F.ax === 'z' ? F.nz : F.nx, mid = (F.lo + F.hi) / 2, long = Math.min(2.2, F.hi - F.lo - 0.8);
    const at = (w, h, d, mat, u, v, y) => box(F.ax === 'z' ? w : d, h, F.ax === 'z' ? d : w, mat, F.ax === 'z' ? u : F.v + inward * v, top + y, F.ax === 'z' ? F.v + inward * v : u);
    at(long, 0.12, 0.6, cloth, mid, 0.5, 0.4); at(long, 0.5, 0.12, cloth, mid, 0.24, 0.65);
    [-1, 1].forEach((s) => at(0.1, 0.34, 0.55, dark, mid + s * (long / 2 - 0.1), 0.5, 0.17));
    at(0.5, 0.05, 0.4, wood, mid, 1.05, 0.38); at(0.08, 0.36, 0.08, dark, mid, 1.05, 0.18); at(0.1, 0.14, 0.1, glow, mid + 0.14, 1.05, 0.47);
    const lo = F.lo + 0.15, hi = F.hi - 0.15;
    [lo, hi].forEach((u) => at(0.08, 2.2, 0.08, dark, u, 0.2, 1.1));
    for (let i = 0; i <= 10; i++) { const k = i / 10; at(0.08, 0.1, 0.08, glow, lo + (hi - lo) * k, 0.2, 2.15 - Math.sin(k * Math.PI) * 0.25); }
    return g;
  }

  /* ---------- mode bangun: input, hologram, panel, animasi ---------- */
  function create(ctx) {
    const { T, scene } = ctx;
    const draft = { h: 3.5, wc: 0x4a5272, fc: 0x9a8a72, floor: 'kayu', roof: { shape: 'pelana', pitch: 1, color: 0x8a3b2e, mat: 'genteng', glass: false }, deck: false };
    let active = false, a = null, plan = null, dist = null, sig = '', anim = null, waiting = false;
    const holo = new T.Group(); holo.visible = false; scene.add(holo);
    const line = (color) => new T.LineBasicMaterial({ color, depthTest: false });
    const ghost = (color) => new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, side: T.DoubleSide, depthWrite: false });

    function label(text, color) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const g = c.getContext('2d'); g.fillStyle = 'rgba(8,14,24,.85)'; g.fillRect(0, 0, 256, 64); g.fillStyle = color; g.font = '700 34px Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 34);
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false })); s.scale.set(1.3, 0.33, 1); s.renderOrder = 10;
      return s;
    }
    function clearHolo() {
      for (let i = holo.children.length - 1; i >= 0; i--) {
        const o = holo.children[i]; holo.remove(o);
        if (o.geometry && !o.isSprite) o.geometry.dispose();
        if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      }
      sig = '';
    }
    const m = (v) => v.toFixed(1).replace('.', ',') + ' m';
    function drawHolo(cursor, rect, err) {
      const key = JSON.stringify([cursor, rect, err, draft.h, draft.deck]);
      if (key === sig) return;
      clearHolo(); sig = key;
      const color = err ? 0xff5470 : 0x38bdf8, css = err ? '#ff8aa0' : '#7dd3fc';
      const add = (o, x, y, z) => { o.position.set(x, y, z); o.renderOrder = 9; holo.add(o); return o; };
      if (cursor) {
        add(new T.Mesh(new T.RingGeometry(0.18, 0.28, 24), ghost(0xfacc15)), cursor.x, 0.05, cursor.z).rotation.x = -Math.PI / 2;
        add(label(m(cursor.d), '#fde68a'), cursor.x, 0.5, cursor.z);
      }
      if (rect) {
        const w = Math.max(0.05, rect.x1 - rect.x0), d = Math.max(0.05, rect.z1 - rect.z0), cx = (rect.x0 + rect.x1) / 2, cz = (rect.z0 + rect.z1) / 2, h = draft.h;
        const geo = new T.BoxGeometry(w, h, d);
        add(new T.Mesh(geo, ghost(color)), cx, h / 2, cz);
        add(new T.LineSegments(new T.EdgesGeometry(geo), line(color)), cx, h / 2, cz);
        const pts = [];
        for (let x = rect.x0 + 1; x < rect.x1; x++) pts.push(x, 0.03, rect.z0, x, 0.03, rect.z1);
        for (let z = rect.z0 + 1; z < rect.z1; z++) pts.push(rect.x0, 0.03, z, rect.x1, 0.03, z);
        if (pts.length) { const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); add(new T.LineSegments(gg, line(color)), 0, 0, 0); }
        add(label('Lebar ' + m(w), css), cx, h + 0.3, rect.z1);
        add(label('Dalam ' + m(d), css), rect.x1, h + 0.3, cz);
        add(label('Tinggi ' + m(h), css), rect.x0, h / 2, rect.z1);
      }
      holo.visible = true;
    }

    /* panel */
    const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
    const btn = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', () => { b.blur(); fn(); }); return b; };
    const hex = (n) => '#' + n.toString(16).padStart(6, '0');
    const color = (val, fn) => { const i = el('input'); i.type = 'color'; i.value = hex(val); i.addEventListener('input', () => { fn(parseInt(i.value.slice(1), 16)); changed(); }); return i; };
    const select = (opts, val, fn) => {
      const s = el('select'); opts.forEach((v) => { const o = el('option', '', v[0].toUpperCase() + v.slice(1)); o.value = v; s.append(o); });
      s.value = val; s.addEventListener('change', () => { fn(s.value); s.blur(); changed(); }); return s;
    };
    const range = (min, max, step, val, fn) => { const i = el('input'); i.type = 'range'; Object.assign(i, { min, max, step, value: val }); i.addEventListener('input', () => { fn(+i.value); changed(); }); i.addEventListener('change', () => i.blur()); return i; };
    const check_ = (val, fn) => { const i = el('input'); i.type = 'checkbox'; i.checked = val; i.addEventListener('change', () => { fn(i.checked); i.blur(); changed(); }); return i; };
    const row = (text, ...n) => el('label', 'bb-row', el('span', '', text), ...n);
    const status = el('div', 'bb-status'), hTxt = el('b');
    const hIn = range(H_MIN, H_MAX, 0.5, draft.h, (v) => { draft.h = v; });
    const glassIn = check_(false, (v) => { draft.roof.glass = v; if (v) draft.deck = false; });
    const deckIn = check_(false, (v) => { draft.deck = v; if (v) { draft.roof.glass = false; draft.roof.shape = 'datar'; } });
    const shapeIn = select(SHAPES, draft.roof.shape, (v) => { draft.roof.shape = v; if (v !== 'datar') draft.deck = false; });
    const buildBtn = btn('🔨 Build (Enter)', () => build(), 'eb-ok');
    const panel = el('div', 'editbar buildbar',
      el('b', 'bb-title', '🏗️ Mode bangun'), status,
      row('Tinggi dinding', hIn, hTxt),
      btn('Pasang tinggi ini ke ruangan tempatku berdiri', () => ctx.note(ctx.heightHere(draft.h))),
      row('Dinding dalam', color(draft.wc, (v) => { draft.wc = v; })),
      row('Lantai', select(FLOORS, draft.floor, (v) => { draft.floor = v; }), color(draft.fc, (v) => { draft.fc = v; })),
      el('div', 'bb-head', 'Desainer atap'),
      row('Bentuk', shapeIn), row('Kemiringan', range(0.5, 1.6, 0.1, 1, (v) => { draft.roof.pitch = v; })),
      row('Bahan', select(MATS, draft.roof.mat, (v) => { draft.roof.mat = v; }), color(draft.roof.color, (v) => { draft.roof.color = v; })),
      row('Atap kaca', glassIn), row('Rooftop + tangga', deckIn),
      btn('Pasang atap ini ke ruangan tempatku berdiri', () => { const err = ctx.roofHere({ ...draft.roof }, draft.deck); ctx.note(err || 'Atap diganti'); }),
      buildBtn,
      el('div', 'eb-row', btn('Batalkan cetak biru', () => cancel()), btn('Selesai (X)', () => stop())),
      el('div', 'eb-hint', 'Klik: sudut 1 lalu sudut 2 · Scroll: atur jarak (0: ikut pandangan) · [ ]: tinggi · klik kanan: batal · Esc: lepas mouse untuk memakai panel'));
    document.body.append(panel);

    function changed() {
      hIn.value = draft.h; hTxt.textContent = m(draft.h);
      glassIn.checked = draft.roof.glass; deckIn.checked = draft.deck; shapeIn.value = draft.roof.shape;
      sig = ''; ctx.changed();
    }
    changed();

    function cursor() { const p = ctx.player(); return aimPoint(p.x, p.z, p.fy + p.ey, p.yaw, p.pitch, dist); }
    function start() { if (active) return; active = true; a = plan = null; dist = null; panel.classList.add('on'); changed(); ctx.sfx.open(); }
    function stop() { if (!active) return; active = false; a = plan = null; clearHolo(); holo.visible = false; panel.classList.remove('on'); ctx.changed(); ctx.sfx.close(); }
    function cancel() { a = plan = null; dist = null; clearHolo(); ctx.changed(); }
    function click() {
      if (!active || plan) return;
      const c = cursor();
      if (!a) { a = { x: c.x, z: c.z }; dist = null; ctx.sfx.click(); return; }
      const rect = rectFrom(a, c), err = ctx.check(rect);
      if (err) { ctx.note(err); ctx.sfx.bump(); return; }
      plan = rect; ctx.sfx.toggle(); ctx.note('Cetak biru siap · tekan Enter untuk Build');
    }
    function build() {
      if (!plan) { ctx.note('Buat cetak biru dulu: klik dua sudut di tanah'); ctx.sfx.bump(); return; }
      if (anim || waiting) { ctx.note('Tunggu pembangunan sebelumnya selesai'); ctx.sfx.bump(); return; }
      const rect = plan, design = { ...draft, roof: { ...draft.roof } }, err = ctx.check(rect);
      if (err) { ctx.note(err); ctx.sfx.bump(); return; }
      // dipanggil saat tukang tiba (langsung bila tidak ada tukang)
      const begin = () => {
        const res = ctx.build(rect, design);
        if (!res.error) { waiting = false; anim = { id: res.id, t: 0, knock: 0 }; applyAnim(); ctx.sfx.open(); }
        return res;
      };
      if (ctx.hire) { waiting = true; ctx.hire(rect, design.h, begin, () => { waiting = false; }); }
      else { const res = begin(); if (res.error) { ctx.note(res.error); ctx.sfx.bump(); return; } }
      a = plan = null; dist = null; clearHolo(); holo.visible = false;
    }
    function wheel(dy) {
      if (!active || plan) return;
      dist = clamp(snap((dist != null ? dist : cursor().d) + (dy < 0 ? 0.5 : -0.5)), 1, 20); ctx.changed();
    }
    // true = tombol sudah dipakai mode bangun
    function key(e) {
      if (!active) return false;
      const k = e.key.toLowerCase();
      if (k === 'enter') build();
      else if (k === '[' || k === ']') { draft.h = clampH(draft.h + (k === ']' ? 0.5 : -0.5)); changed(); }
      else if (k === '0') { dist = null; ctx.changed(); }
      else if (k === 'backspace' || k === 'delete') cancel();
      else if (k === 'x') stop();
      else return false;
      return true;
    }

    /* debu di kaki dinding selama membangun */
    const dustGeo = new T.BufferGeometry(); dustGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(160 * 3), 3));
    const dust = new T.Points(dustGeo, new T.PointsMaterial({ color: 0xd8c3a0, size: 0.16, transparent: true, opacity: 0.8, depthWrite: false }));
    dust.visible = false; dust.frustumCulled = false; scene.add(dust);
    function moveDust(r, t, h) {
      const pos = dustGeo.attributes.position;
      for (let i = 0; i < 160; i++) {
        const E = wallInfo(r, SIDES[i % 4]), u = E.lo + ((i * 0.6180339) % 1) * (E.hi - E.lo), k = (t * 1.4 + i * 0.137) % 1, v = E.v - (E.ax === 'z' ? E.nz : E.nx) * k * 0.7;
        const y = h + Math.sin(k * Math.PI) * 0.6 * ((i % 5) / 5 + 0.3);
        pos.setXYZ(i, E.ax === 'z' ? u : v, y, E.ax === 'z' ? v : u);
      }
      pos.needsUpdate = true; dust.visible = true;
    }
    // dipanggil juga setelah rumah dibangun ulang di tengah animasi
    function applyAnim() {
      if (!anim) return;
      const parts = ctx.parts(anim.id); if (!parts) { anim = null; dust.visible = false; return; }
      const s = stage(anim.t), ease = (k) => 1 - (1 - k) * (1 - k);
      if (parts.floor) { parts.floor.visible = s.floor > 0; parts.floor.scale.set(Math.max(0.001, ease(s.floor)), Math.max(0.001, ease(s.floor)), 1); }
      parts.walls.visible = s.walls > 0; parts.walls.scale.y = Math.max(0.001, ease(s.walls));
      parts.roof.visible = s.roof > 0; parts.roof.position.y = (1 - ease(s.roof)) * 4;
      parts.doors.forEach((d) => { d.visible = s.walls >= 1; });
    }

    /* hujan di atas atap kaca & rooftop (hujan halaman tidak dijatuhkan di atas ruangan) */
    const rainMat = new T.LineBasicMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.55, depthWrite: false }), rains = new Map();
    function rain(dt, level) {
      const wet = level > 0.02 ? ctx.rooms.filter((r) => r.stairs || (r.roof && r.roof.glass)) : [];
      for (const [r, o] of rains) if (!wet.includes(r)) { scene.remove(o.mesh); o.mesh.geometry.dispose(); rains.delete(r); }
      wet.forEach((r) => {
        let o = rains.get(r);
        if (!o) {
          const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(220 * 6), 3));
          o = { mesh: new T.LineSegments(geo, rainMat), drops: Array.from({ length: 220 }, () => [Math.random(), Math.random() * 5, Math.random()]) };
          o.mesh.frustumCulled = false; scene.add(o.mesh); rains.set(r, o);
        }
        const pos = o.mesh.geometry.attributes.position, base = r.h + (r.stairs ? 0.3 : 0.16);
        o.drops.forEach((d, i) => {
          d[1] = (d[1] - dt * 9 + 5) % 5;
          const x = r.x0 + d[0] * (r.x1 - r.x0), z = r.z0 + d[2] * (r.z1 - r.z0);
          pos.setXYZ(i * 2, x, base + d[1], z); pos.setXYZ(i * 2 + 1, x, base + d[1] + 0.22, z);
        });
        o.mesh.geometry.setDrawRange(0, Math.ceil(220 * Math.min(1, level)) * 2); pos.needsUpdate = true;
      });
      return wet.length > 0;
    }

    // true = ada yang bergerak, layar perlu digambar ulang
    function update(dt, level) {
      let moving = rain(dt, level);
      if (active && !anim) {
        const c = plan ? null : cursor(), rect = plan || (a ? rectFrom(a, c) : null), err = rect && !plan ? ctx.check(rect) : '';
        drawHolo(c, rect, err);
        status.textContent = plan ? 'Cetak biru siap. Atur desain, lalu Build.'
          : !a ? 'Sudut 1: arahkan ke tanah, klik · jarak ' + m(c.d) + (dist != null ? ' (dikunci)' : '')
            : 'Sudut 2: ' + m(rect.x1 - rect.x0) + ' × ' + m(rect.z1 - rect.z0) + ' · jarak ' + m(c.d) + (err ? ' · ' + err : '');
        buildBtn.disabled = !plan;
      }
      if (anim) {
        const r = ctx.rooms.find((o) => o.id === anim.id);
        anim.t += dt; applyAnim(); moving = true;
        const s = stage(anim.t);
        if (r && anim) {
          if (!s.done) moveDust(r, anim.t, s.roof > 0 ? r.h : s.walls * r.h);
          anim.knock -= dt;
          if (anim.knock <= 0) { anim.knock = 0.28; ctx.sfx.step(true); }
          status.textContent = 'Membangun… ' + Math.round(Math.min(1, anim.t / 3.4) * 100) + '%';
        }
        if (anim && s.done) { anim = null; dust.visible = false; ctx.sfx.toggle(); ctx.note('Selesai dibangun'); }
      }
      return moving;
    }

    return { start, stop, click, cancel, wheel, key, update, applyAnim, get active() { return active; }, get building() { return anim && anim.id; } };
  }

  window.DDBuild = { ...pure, roofMaterials, deckGroup, create };
})();

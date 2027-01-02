/* Lukisan permukaan untuk Kelas ("kanvas 3D"). Yang disimpan di skrip bukan gambar, melainkan daftar goresan:
   op dipisah ';', tiap op = jenis + warna 6 hex + ':' + ukuran + ':' + titik (4 huruf per titik: u lalu v, 0..4095).
   jenis: k = goresan kuas, i = isi bidang (poligon), h = penghapus (kembali ke warna dasar). v dihitung dari atas. */
(() => {
  const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const W = 1024, H = 512, MAX = 12000, Q = 4095;
  const OP = /^[kih][0-9a-f]{6}:\d{1,2}:(?:[A-Za-z0-9_-]{4})+$/;
  const KINDS = ['sphere', 'clay', 'box', 'cyl', 'cone', 'torus', 'plane'];

  const valid = (s) => typeof s === 'string' && s.length > 0 && s.length <= MAX && s.split(';').every((p) => OP.test(p));
  const num = (v) => { const q = Math.round(Math.min(1, Math.max(0, v)) * Q); return ALPHA[q >> 6] + ALPHA[q & 63]; };
  const encodeOp = (op) => op.t + op.c.slice(1).toLowerCase() + ':' + Math.round(Math.min(99, Math.max(1, op.s))) + ':' + op.p.map(([u, v]) => num(u) + num(v)).join('');
  const encode = (ops) => ops.filter((o) => o.p.length).map(encodeOp).join(';');
  const read = (s, i) => (ALPHA.indexOf(s[i]) * 64 + ALPHA.indexOf(s[i + 1])) / Q;
  function decode(s) {
    if (!valid(s)) return [];
    return s.split(';').map((part) => {
      const [head, size, pts] = part.split(':'), p = [];
      for (let i = 0; i + 3 < pts.length; i += 4) p.push([read(pts, i), read(pts, i + 2)]);
      return { t: head[0], c: '#' + head.slice(1), s: +size, p };
    });
  }

  // petak tekstur untuk tiap sisi, [u0, v0, lebar, tinggi] dalam UV (v ke atas), supaya sisi bisa dicat sendiri-sendiri
  const RECTS = {
    box: [0, 1, 2, 3, 4, 5].map((i) => [(i % 3) / 3, i < 3 ? 0.5 : 0, 1 / 3, 0.5]),
    cyl: [[0, 0.5, 1, 0.5], [0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5]],
  };
  RECTS.cone = RECTS.cyl;
  // permukaan yang tersambung di tepi tekstur: goresan boleh menyeberang
  const wraps = (kind) => kind === 'sphere' || kind === 'clay' || kind === 'torus';

  function remap(geo, kind) {
    const rects = RECTS[kind], uv = geo.attributes.uv, index = geo.index;
    if (!rects || !uv || !index) return geo;
    const done = new Set();
    geo.groups.forEach((g, gi) => {
      const r = rects[gi % rects.length];
      for (let i = g.start; i < g.start + g.count; i++) {
        const v = index.getX(i);
        if (done.has(v)) continue;
        done.add(v); uv.setXY(v, r[0] + uv.getX(v) * r[2], r[1] + uv.getY(v) * r[3]);
      }
    });
    uv.needsUpdate = true;
    return geo;
  }

  // tanah liat tidak punya UV: dibuat salinan tak berindeks dengan UV bola; base tetap dipakai untuk memahat
  function clayUV(T, base) {
    const src = base.index.array, n = src.length, geo = new T.BufferGeometry(), uv = new Float32Array(n * 2), pos = base.attributes.position;
    for (let t = 0; t < n; t += 3) {
      const u = [], v = [], pole = [];
      for (let k = 0; k < 3; k++) {
        const i = src[t + k], x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), len = Math.hypot(x, y, z) || 1;
        v[k] = Math.acos(Math.max(-1, Math.min(1, y / len))) / Math.PI;
        pole[k] = Math.hypot(x, z) < 1e-6 * len;
        u[k] = (Math.atan2(z, -x) / (2 * Math.PI) + 1) % 1;
      }
      const real = u.filter((_, k) => !pole[k]);
      if (Math.max(...real) - Math.min(...real) > 0.5) u.forEach((x, k) => { if (x < 0.5) u[k] = x + 1; });
      const rest = u.filter((_, k) => !pole[k]), avg = rest.reduce((a, b) => a + b, 0) / rest.length;
      for (let k = 0; k < 3; k++) { uv[(t + k) * 2] = pole[k] ? avg : u[k]; uv[(t + k) * 2 + 1] = 1 - v[k]; }
    }
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.userData.base = base;
    sync(geo);
    return geo;
  }
  function sync(geo) {
    const base = geo.userData.base, src = base.index.array;
    ['position', 'normal'].forEach((name) => {
      const a = base.attributes[name].array, b = geo.attributes[name].array;
      for (let i = 0; i < src.length; i++) for (let c = 0; c < 3; c++) b[i * 3 + c] = a[src[i] * 3 + c];
      geo.attributes[name].needsUpdate = true;
    });
    geo.computeBoundingSphere(); geo.computeBoundingBox();
  }

  // petak yang memuat titik (v kanvas, dari atas); -1 bila permukaannya tidak dibagi petak
  const rectOf = (kind, u, v) => (RECTS[kind] ? RECTS[kind].findIndex(([x, y, w, h]) => u >= x - 1e-6 && u <= x + w + 1e-6 && 1 - v >= y - 1e-6 && 1 - v <= y + h + 1e-6) : -1);
  // lebar cap kuas relatif tingginya, supaya bulat di permukaan (bola menyempit ke kutub)
  const stretch = (kind, v, rect) => (kind === 'sphere' || kind === 'clay' ? 1 / Math.max(0.12, Math.sin(Math.PI * v)) : kind === 'box' ? 4 / 3 : rect > 0 ? 2 : 1);

  // buka sambungan tepi: titik berikutnya selalu diambil dari sisi yang terdekat
  function unwrap(p, axis) {
    let shift = 0;
    return p.map((q, i) => {
      if (i) { const d = q[axis] - p[i - 1][axis]; if (d > 0.5) shift--; else if (d < -0.5) shift++; }
      return q[axis] + shift;
    });
  }

  // keep = tambahkan di atas isi kanvas yang ada (dipakai saat kuas sedang diseret)
  function draw(g, ops, base, kind, keep) {
    if (!keep) { g.fillStyle = base; g.fillRect(0, 0, W, H); }
    ops.forEach((op) => {
      if (!op.p.length) return;
      const rect = rectOf(kind, op.p[0][0], op.p[0][1]);
      if (rect >= 0) { const [rx, ry, rw, rh] = RECTS[kind][rect]; g.save(); g.beginPath(); g.rect(rx * W, (1 - ry - rh) * H, rw * W, rh * H); g.clip(); }
      const u = wraps(kind) ? unwrap(op.p, 0) : op.p.map((q) => q[0]);
      const v = kind === 'torus' ? unwrap(op.p, 1) : op.p.map((q) => q[1]);
      g.fillStyle = op.t === 'h' ? base : op.c;
      (wraps(kind) ? [-1, 0, 1] : [0]).forEach((du) => (kind === 'torus' ? [-1, 0, 1] : [0]).forEach((dv) => {
        const x = (i) => (u[i] + du) * W, y = (i) => (v[i] + dv) * H;
        if (op.t === 'i') {
          g.beginPath(); g.moveTo(x(0), y(0)); for (let i = 1; i < u.length; i++) g.lineTo(x(i), y(i)); g.closePath(); g.fill();
          return;
        }
        const r = op.s * 2;
        const dab = (px, py) => { g.beginPath(); g.ellipse(px, py, r * stretch(kind, Math.min(1, Math.max(0, py / H - dv)), rect), r, 0, 0, Math.PI * 2); g.fill(); };
        dab(x(0), y(0));
        for (let i = 1; i < u.length; i++) {
          const steps = Math.max(1, Math.ceil(Math.hypot(x(i) - x(i - 1), y(i) - y(i - 1)) / Math.max(2, r * 0.4)));
          for (let k = 1; k <= steps; k++) dab(x(i - 1) + ((x(i) - x(i - 1)) * k) / steps, y(i - 1) + ((y(i) - y(i - 1)) * k) / steps);
        }
      }));
      if (rect >= 0) g.restore();
    });
  }

  // 'bumi' = peta siap pakai; selain itu string goresan
  const opsOf = (s) => decode(s === 'bumi' ? earth() : s);

  // { texture, repaint(ops, base, keep) }
  function surface(T, kind) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), texture = new T.CanvasTexture(c);
    texture.colorSpace = T.SRGBColorSpace; texture.wrapS = T.RepeatWrapping; texture.wrapT = kind === 'torus' ? T.RepeatWrapping : T.ClampToEdgeWrapping; texture.anisotropy = 4;
    return { texture, repaint(ops, base, keep) { draw(g, ops, base, kind, keep); texture.needsUpdate = true; } };
  }

  // geometri dengan UV siap lukis (boleh dipanggil berulang)
  function uvGeometry(T, geo, kind) {
    if (geo.userData.paintUV) return geo;
    const out = kind === 'clay' ? clayUV(T, geo) : remap(geo, kind);
    out.userData.paintUV = true;
    return out;
  }

  // pasang kanvas lukis pada mesh; material lama disalin sehingga objek lain tidak ikut berubah.
  // keep = daftar yang nanti di-dispose bersama dunia
  function attach(T, mesh, kind, base, lk, keep) {
    const s = surface(T, kind), geo = uvGeometry(T, mesh.geometry, kind), mat = mesh.material.clone();
    mat.map = s.texture; mat.color.set(0xffffff);
    if (mat.emissiveIntensity > 0 && mat.emissive.getHex()) { mat.emissive.set(0xffffff); mat.emissiveMap = s.texture; }
    mat.needsUpdate = true;
    s.repaint(opsOf(lk), base);
    keep.push(s.texture, mat); if (geo !== mesh.geometry) keep.push(geo);
    mesh.geometry = geo; mesh.material = mat;
    return s;
  }

  /* contoh: Bumi. Garis benua disederhanakan sebagai [bujur, lintang]. */
  const LAND = [
    ['#22c55e', [[-168, 66], [-140, 70], [-95, 72], [-80, 68], [-60, 52], [-70, 42], [-81, 30], [-81, 25], [-90, 30], [-97, 26], [-88, 16], [-78, 8], [-105, 20], [-118, 33], [-125, 48], [-150, 60]]],
    ['#16a34a', [[-78, 8], [-62, 11], [-50, 0], [-35, -6], [-40, -22], [-58, -35], [-68, -55], [-75, -45], [-71, -18], [-81, -5]]],
    ['#e2e8f0', [[-55, 60], [-43, 60], [-20, 70], [-18, 80], [-40, 83], [-68, 80], [-55, 70]]],
    ['#22c55e', [[-10, 36], [-9, 44], [-2, 48], [8, 54], [5, 60], [18, 70], [40, 68], [40, 46], [28, 41], [23, 36], [15, 40], [4, 43]]],
    ['#d9a441', [[-17, 15], [-10, 32], [10, 37], [33, 31], [43, 12], [51, 12], [40, -3], [35, -24], [19, -35], [12, -17], [9, 4], [-8, 4]]],
    ['#65a30d', [[40, 68], [75, 73], [105, 78], [140, 73], [180, 68], [180, 64], [160, 60], [142, 54], [122, 40], [122, 30], [108, 20], [105, 9], [98, 16], [90, 22], [80, 8], [73, 20], [57, 25], [48, 30], [44, 13], [35, 30], [36, 36], [28, 41], [40, 46]]],
    ['#d97706', [[114, -22], [122, -17], [136, -12], [142, -11], [153, -27], [147, -38], [135, -35], [115, -34]]],
    ['#f8fafc', [[-180, -68], [-90, -72], [0, -69], [90, -66], [180, -68], [180, -90], [-180, -90]]],
    ['#f8fafc', [[-180, 90], [180, 90], [180, 81], [60, 83], [-60, 85], [-180, 80]]],
  ];
  const OCEAN = '#1d4ed8';
  const earth = () => encode(LAND.map(([c, pts]) => ({ t: 'i', c, s: 1, p: pts.map(([lon, lat]) => [(lon + 180) / 360, (90 - lat) / 180]) })));

  const api = { W, H, MAX, KINDS, OCEAN, valid, encode, decode, opsOf, draw, unwrap, wraps, rectOf, remap, clayUV, uvGeometry, sync, surface, attach, earth };
  if (typeof window !== 'undefined') window.DDKelasPaint = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

/* Model daun pintu. Bingkai dibuat makeOpening (scene.js); modul ini mengisi daunnya.
   Tiap daun yang bergerak dicatat di g.userData.leaves: {o, ry} untuk berayun, {o, x, dx} untuk bergeser. */
(() => {
  // [id, nama, lebar lubang untuk pintu katalog]
  const STYLES = [
    ['kayu', 'Pintu kayu', 1.4],
    ['putih', 'Pintu panel putih', 1.4],
    ['kaca', 'Pintu kaca', 1.4],
    ['modern', 'Pintu minimalis', 1.4],
    ['lengkung', 'Pintu jendela lengkung', 1.4],
    ['ganda', 'Pintu ganda', 2],
    ['koboi', 'Pintu koboi', 1.6],
    ['gudang', 'Pintu geser gudang', 1.4],
    ['shoji', 'Pintu geser shoji', 1.6],
  ];
  const norm = (id) => (STYLES.some((s) => s[0] === id) ? id : 'kayu');
  // rumah bawaan: tiap pintu beda model. Kunci = id ruangan, 'depan' = pintu depan.
  // Pilihan 'bawaan' memakai daftar ini; pilihan lain menyeragamkan semua pintu rumah.
  const MIXED = 'bawaan';
  const DEFAULTS = { depan: 'lengkung', r1: 'koboi', r2: 'putih', r3: 'modern', r4: 'kaca' };
  const choice = (id) => (STYLES.some((s) => s[0] === id) ? id : MIXED);
  const pick = (id, key) => (choice(id) === MIXED ? DEFAULTS[key] || 'kayu' : id);
  const SWING = 1.5;

  function build(T, g, id, w, h) {
    const style = norm(id), t = 0.08, lw = w - 2 * t, lh = h - t, leaves = [];
    const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.1 }, o));
    const add = (par, geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = !m.transparent; par.add(o); return o; };
    const box = (par, m, bw, bh, bd, x, y, z = 0) => add(par, new T.BoxGeometry(bw, bh, bd), m, x, y, z);
    const both = (fn) => [-1, 1].forEach(fn); // kedua muka daun
    const gold = mat(0xd4af37, { metalness: 0.8, roughness: 0.3 }), steel = mat(0xc3c9d3, { metalness: 0.85, roughness: 0.25 }), dark = mat(0x23262f, { metalness: 0.6, roughness: 0.4 });
    const glass = mat(0xbfe3ff, { transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false, side: T.DoubleSide });
    const knob = (par, m, x) => both((s) => add(par, new T.SphereGeometry(0.04, 16, 12), m, x, -0.1, s * 0.055));
    const group = (par, x, y, z) => { const o = new T.Group(); o.position.set(x, y, z); par.add(o); return o; };
    // daun berengsel: dir 1 = engsel di kiri, -1 = di kanan; keduanya berayun ke sisi +z
    const swing = (dir, width) => {
      const pivot = group(g, -dir * (lw / 2), -t / 2, 0);
      leaves.push({ o: pivot, ry: -dir * SWING });
      return group(pivot, dir * width / 2, 0, 0);
    };
    const slide = () => {
      const o = group(g, 0, -t / 2, 0.26);
      leaves.push({ o, x: 0, dx: -(lw + t) });
      box(g, dark, lw * 2 + 3 * t, 0.045, 0.03, -(lw + t) / 2, h / 2 + 0.06, 0.245);
      for (const s of [-1, 1]) {
        add(o, new T.CylinderGeometry(0.05, 0.05, 0.025, 20), dark, s * lw * 0.32, lh / 2 + 0.085, 0.02).rotation.x = Math.PI / 2;
        box(o, dark, 0.035, 0.16, 0.012, s * lw * 0.32, lh / 2 + 0.02, 0.028);
      }
      return o;
    };

    if (style === 'kayu') {
      const hinge = group(g, -lw / 2, -t / 2, 0);
      const leaf = box(hinge, mat(0x7a5236), lw, lh, 0.05, lw / 2, 0);
      knob(leaf, gold, lw / 2 - 0.12);
      g.userData.hinge = hinge; // bentuk HD menambah panel pada daun ini
      leaves.push({ o: hinge, ry: -SWING });
    } else if (style === 'putih') {
      const d = swing(1, lw), paint = mat(0xf4f1ea, { roughness: 0.45 });
      box(d, paint, lw, lh, 0.05, 0, 0);
      both((s) => [[0.28, 0.3], [-0.09, 0.3], [-0.36, 0.16]].forEach(([y, ph]) => [-1, 1].forEach((c) => {
        box(d, paint, lw * 0.34, lh * ph, 0.014, c * lw * 0.22, lh * y, s * 0.03);
        box(d, paint, lw * 0.24, lh * ph - 0.12, 0.012, c * lw * 0.22, lh * y, s * 0.042);
      })));
      knob(d, steel, lw / 2 - 0.09);
    } else if (style === 'kaca') {
      const d = swing(1, lw), wood = mat(0x9c6b43), st = 0.11;
      for (const s of [-1, 1]) box(d, wood, st, lh, 0.055, s * (lw / 2 - st / 2), 0);
      box(d, wood, lw - 2 * st, st, 0.055, 0, lh / 2 - st / 2);
      box(d, wood, lw - 2 * st, 0.34, 0.055, 0, -lh / 2 + 0.17);
      box(d, wood, 0.03, lh - 0.34 - st, 0.04, 0, (0.34 - st) / 2);
      for (const y of [-0.25, 0.2, 0.65]) box(d, wood, lw - 2 * st, 0.03, 0.04, 0, y);
      box(d, glass, lw - 2 * st, lh - 0.34 - st, 0.01, 0, (0.34 - st) / 2);
      knob(d, gold, lw / 2 - 0.06);
    } else if (style === 'modern') {
      const d = swing(1, lw), slab = mat(0x2f333d, { roughness: 0.5, metalness: 0.25 }), sx = -lw * 0.2, sw = 0.09;
      const left = sx - sw / 2 + lw / 2, right = lw / 2 - (sx + sw / 2);
      box(d, slab, left, lh, 0.05, -lw / 2 + left / 2, 0);
      box(d, slab, right, lh, 0.05, lw / 2 - right / 2, 0);
      for (const s of [-1, 1]) box(d, slab, sw, lh * 0.12, 0.05, sx, s * lh * 0.44);
      box(d, glass, sw, lh * 0.76, 0.012, sx, 0);
      both((s) => {
        for (const y of [-0.3, 0, 0.3]) box(d, steel, right - 0.06, 0.012, 0.006, lw / 2 - right / 2, lh * y, s * 0.028);
        box(d, steel, 0.028, 0.7, 0.028, lw / 2 - 0.1, -0.05, s * 0.075);
        for (const y of [-0.34, 0.24]) box(d, steel, 0.022, 0.022, 0.05, lw / 2 - 0.1, y, s * 0.045);
      });
    } else if (style === 'lengkung') {
      const d = swing(1, lw), paint = mat(0x2f6f5e, { roughness: 0.5 }), trim = mat(0x3d8a75, { roughness: 0.5 });
      const r = lw * 0.32, cy = lh * 0.22;
      box(d, paint, lw, lh, 0.05, 0, 0);
      both((s) => {
        const face = (geo, m, y) => { const o = add(d, geo, m, 0, y, s * 0.028); if (s < 0) o.rotation.y = Math.PI; return o; };
        const sky = mat(0x9fd3f5, { roughness: 0.08, metalness: 0.3 });
        face(new T.CircleGeometry(r, 32, 0, Math.PI), sky, cy);
        face(new T.PlaneGeometry(2 * r, r * 0.9), sky, cy - r * 0.45);
        add(d, new T.TorusGeometry(r, 0.022, 10, 40, Math.PI), trim, 0, cy, s * 0.032);
        for (const x of [-r, 0, r]) box(d, trim, 0.028, r * 0.9, 0.02, x, cy - r * 0.45, s * 0.034);
        box(d, trim, 0.028, r, 0.02, 0, cy + r / 2, s * 0.034);
        for (const y of [cy, cy - r * 0.9]) box(d, trim, 2 * r + 0.04, 0.03, 0.022, 0, y, s * 0.035);
        for (const x of [-1, 1]) box(d, trim, lw * 0.32, lh * 0.28, 0.016, x * lw * 0.2, -lh * 0.28, s * 0.032);
      });
      knob(d, gold, lw / 2 - 0.09);
    } else if (style === 'ganda') {
      const wood = mat(0x6b3f2a), panel = mat(0x84512f), half = lw / 2 - 0.004;
      for (const dir of [1, -1]) {
        const d = swing(dir, half);
        box(d, wood, half, lh, 0.05, 0, 0);
        both((s) => [[0.23, 0.42], [-0.24, 0.36]].forEach(([y, ph]) => box(d, panel, half * 0.64, lh * ph, 0.016, 0, lh * y, s * 0.031)));
        knob(d, gold, dir * (half / 2 - 0.07));
      }
    } else if (style === 'koboi') {
      const wood = mat(0xa8713f), rail = mat(0x7d4f2b), half = lw / 2 - 0.02;
      for (const dir of [1, -1]) {
        const d = swing(dir, half), n = 5, sw = half / n;
        for (let i = 0; i < n; i++) {
          const inner = dir > 0 ? i : n - 1 - i, sh = 0.86 + 0.16 * Math.sin((inner / (n - 1)) * Math.PI * 0.5);
          box(d, wood, sw - 0.012, sh, 0.03, -half / 2 + sw * (i + 0.5), -0.18);
        }
        both((s) => { for (const y of [-0.45, 0.08]) box(d, rail, half, 0.07, 0.015, 0, y, s * 0.022); });
      }
    } else if (style === 'gudang') {
      const d = slide(), wood = mat(0x8c3b2e, { roughness: 0.75 }), brace = mat(0xefe6d5, { roughness: 0.7 }), pw = lw + 0.1, n = 6;
      for (let i = 0; i < n; i++) box(d, wood, pw / n - 0.008, lh, 0.04, -pw / 2 + (pw / n) * (i + 0.5), 0);
      for (const y of [-lh / 2 + 0.12, 0, lh / 2 - 0.12]) box(d, brace, pw, 0.1, 0.018, 0, y, 0.028);
      const run = pw - 0.06, rise = lh / 2 - 0.22;
      for (const s of [-1, 1]) box(d, brace, Math.hypot(run, rise), 0.08, 0.016, 0, s * (lh / 4 - 0.06), 0.027).rotation.z = s * Math.atan2(rise, run);
      box(d, dark, 0.03, 0.26, 0.04, pw / 2 - 0.08, -0.1, 0.055);
    } else if (style === 'shoji') {
      const d = slide(), wood = mat(0x5a3b26), paper = mat(0xf6efdc, { roughness: 0.95, emissive: 0x3a3526 }), pw = lw + 0.08;
      box(d, paper, pw - 0.06, lh - 0.06, 0.015, 0, 0);
      for (const s of [-1, 1]) {
        box(d, wood, 0.06, lh, 0.045, s * (pw / 2 - 0.03), 0);
        box(d, wood, pw - 0.12, 0.06, 0.045, 0, s * (lh / 2 - 0.03));
      }
      box(d, wood, pw - 0.12, 0.28, 0.03, 0, -lh / 2 + 0.2);
      for (let i = 1; i < 4; i++) box(d, wood, 0.018, lh - 0.4, 0.03, -pw / 2 + (pw / 4) * i, 0.14);
      for (let i = 0; i < 5; i++) box(d, wood, pw - 0.12, 0.018, 0.03, 0, -lh / 2 + 0.34 + ((lh - 0.4) / 5) * i);
      box(d, dark, 0.05, 0.14, 0.012, pw / 2 - 0.11, -0.1, 0.028);
    }
    g.userData.leaves = leaves;
    return g;
  }

  // amt: 0 = tertutup, 1 = terbuka
  function pose(leaves, amt) {
    for (const l of leaves) {
      if (l.ry) l.o.rotation.y = l.ry * amt;
      if (l.dx) l.o.position.x = l.x + l.dx * amt;
    }
  }

  const api = { STYLES, MIXED, DEFAULTS, norm, choice, pick, build, pose };
  if (typeof window !== 'undefined') window.DDDoors = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

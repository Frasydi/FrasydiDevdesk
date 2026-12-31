/* Kustomisasi kucing: pilihan, preset, pembangun model 3D, dan panel editornya.
   Model menghadap +z. Semua warna disimpan per-vertex lalu digabung jadi satu mesh per
   bagian yang bergerak, jadi motif serumit apa pun tidak menambah draw call. */
(() => {
  const OPTIONS = {
    pattern: [['polos', 'Polos'], ['belang', 'Belang'], ['klasik', 'Pusaran'], ['tutul', 'Tutul'], ['calico', 'Calico'], ['tortie', 'Tortie'], ['tuxedo', 'Tuxedo'], ['siam', 'Siam'], ['bicolor', 'Dua warna'], ['sapi', 'Sapi'], ['separuh', 'Separuh'], ['gradasi', 'Gradasi'], ['galaksi', 'Galaksi'], ['pelangi', 'Pelangi']],
    paws: [['belly', 'Sarung tangan'], ['sama', 'Sewarna bulu'], ['kaus', 'Kaus kaki panjang'], ['c2', 'Warna corak']],
    tip: [['c2', 'Warna corak'], ['sama', 'Sewarna bulu'], ['belly', 'Warna perut'], ['c3', 'Warna ketiga']],
    size: [['anak', 'Anak kucing'], ['kecil', 'Kecil'], ['normal', 'Normal'], ['besar', 'Besar'], ['jumbo', 'Jumbo']],
    body: [['normal', 'Normal'], ['ramping', 'Ramping'], ['gemuk', 'Gemuk'], ['bulat', 'Bulat banget']],
    legs: [['normal', 'Normal'], ['pendek', 'Pendek (munchkin)'], ['panjang', 'Jenjang']],
    fur: [['pendek', 'Pendek'], ['lebat', 'Lebat'], ['singa', 'Surai singa'], ['botak', 'Botak (sphynx)']],
    head: [['bulat', 'Bulat'], ['pesek', 'Pesek (persia)'], ['lancip', 'Lancip'], ['tembem', 'Pipi tembem']],
    ears: [['tegak', 'Tegak'], ['lipat', 'Terlipat'], ['besar', 'Besar'], ['kecil', 'Mungil'], ['lynx', 'Berjumbai'], ['bundar', 'Bundar']],
    tail: [['panjang', 'Panjang'], ['mekar', 'Mekar'], ['keriting', 'Melingkar'], ['pendek', 'Pendek'], ['pompom', 'Pompom']],
    eyes: [['bulat', 'Bulat'], ['besar', 'Besar'], ['sipit', 'Sipit'], ['ngantuk', 'Ngantuk']],
    pupil: [['celah', 'Celah'], ['bulat', 'Bulat'], ['hati', 'Hati'], ['bintang', 'Bintang'], ['tanpa', 'Tanpa']],
    mouth: [['biasa', 'Kalem'], ['senyum', 'Senyum'], ['melet', 'Melet'], ['taring', 'Bertaring']],
    whisk: [['biasa', 'Biasa'], ['panjang', 'Panjang'], ['tanpa', 'Tanpa']],
    blush: [['tidak', 'Tidak'], ['ya', 'Merona']],
    hat: [['none', 'Tanpa'], ['pita', 'Pita'], ['bunga', 'Bunga'], ['pesta', 'Topi pesta'], ['santa', 'Santa'], ['penyihir', 'Penyihir'], ['mahkota', 'Mahkota'], ['koboi', 'Koboi'], ['peci', 'Peci'], ['koki', 'Koki'], ['jerami', 'Jerami'], ['headphone', 'Headphone'], ['halo', 'Halo'], ['tanduk', 'Tanduk']],
    glass: [['none', 'Tanpa'], ['bulat', 'Bulat'], ['kotak', 'Kotak'], ['hitam', 'Hitam'], ['hati', 'Hati'], ['monokel', 'Monokel']],
    neck: [['none', 'Tanpa'], ['lonceng', 'Kalung lonceng'], ['dasikupu', 'Dasi kupu-kupu'], ['dasi', 'Dasi'], ['bandana', 'Bandana'], ['syal', 'Syal'], ['mutiara', 'Mutiara'], ['bunga', 'Kalung bunga'], ['medali', 'Medali']],
    outfit: [['none', 'Tanpa'], ['sweater', 'Sweater'], ['garis', 'Kaus garis'], ['polkadot', 'Polkadot'], ['rompi', 'Rompi']],
    back: [['none', 'Tanpa'], ['jubah', 'Jubah'], ['malaikat', 'Sayap malaikat'], ['kelelawar', 'Sayap kelelawar'], ['ransel', 'Ransel'], ['pita', 'Pita besar'], ['duri', 'Duri dino']],
    boots: [['none', 'Tanpa'], ['boots', 'Sepatu boots'], ['kaus', 'Kaus kaki'], ['gelang', 'Gelang kaki']],
  };
  const COLOR_KEYS = ['c1', 'c2', 'c3', 'belly', 'eyeC', 'noseC', 'hatC', 'glassC', 'neckC', 'outfitC', 'backC', 'bootsC'];
  const FUR_COLORS = ['#e8913a', '#b5651d', '#f6e3c8', '#f8f8f5', '#1b1b1f', '#4b4f58', '#9aa0ab', '#8a9bb0', '#6b4226', '#3b2a20', '#d9b382', '#f2c48d', '#c98e66', '#e8b4b8', '#f9a8d4', '#8ec5ff', '#a7f3d0', '#c4a7ff', '#fde047', '#dc2626'];
  const EYE_COLORS = ['#7cfc9a', '#facc15', '#f59e0b', '#38bdf8', '#2563eb', '#c084fc', '#f472b6', '#ef4444', '#2dd4bf', '#f8fafc'];
  const ACC_COLORS = ['#dc2626', '#f97316', '#fde047', '#16a34a', '#06b6d4', '#2563eb', '#7c3aed', '#ec4899', '#f9a8d4', '#f8fafc', '#111318', '#7c2d12', '#d6b48a', '#fbbf24'];
  const NOSE_COLORS = ['#f4a6b0', '#e11d74', '#8b5a4a', '#3a2a2a', '#1b1b1f', '#f9c4c4'];

  const DEF = {
    c1: '#e8913a', c2: '#b5651d', c3: '#1b1b1f', belly: '#f6e3c8', pattern: 'belang', paws: 'belly', tip: 'c2',
    size: 'normal', body: 'normal', legs: 'normal', fur: 'pendek', head: 'bulat', ears: 'tegak', tail: 'panjang',
    eyes: 'bulat', pupil: 'celah', eyeC: '#7cfc9a', eye2: 'sama', noseC: '#f4a6b0', mouth: 'biasa', whisk: 'biasa', blush: 'tidak',
    hat: 'none', hatC: '#dc2626', glass: 'none', glassC: '#111318', neck: 'none', neckC: '#dc2626',
    outfit: 'none', outfitC: '#2563eb', back: 'none', backC: '#7c3aed', boots: 'none', bootsC: '#dc2626',
  };

  const PRESETS = [
    ['Mochi (oren)', {}],
    ['Si Hitam', { c1: '#1b1b1f', c2: '#3b2a20', belly: '#1b1b1f', pattern: 'polos', paws: 'sama', tip: 'sama', eyeC: '#facc15', noseC: '#3a2a2a' }],
    ['Salju', { c1: '#f8f8f5', belly: '#f8f8f5', pattern: 'polos', paws: 'sama', tip: 'sama', fur: 'lebat', tail: 'mekar', eyeC: '#38bdf8', eye2: '#facc15' }],
    ['Siam', { c1: '#f6e3c8', c2: '#3b2a20', belly: '#f8f8f5', pattern: 'siam', paws: 'c2', head: 'lancip', ears: 'besar', body: 'ramping', eyeC: '#2563eb', noseC: '#3a2a2a' }],
    ['Persia', { c1: '#f2c48d', c2: '#d9b382', belly: '#f8f8f5', pattern: 'polos', fur: 'lebat', head: 'pesek', ears: 'kecil', tail: 'mekar', body: 'gemuk', eyeC: '#f59e0b' }],
    ['Calico', { c1: '#f8f8f5', c2: '#e8913a', c3: '#1b1b1f', belly: '#f8f8f5', pattern: 'calico', paws: 'sama', tip: 'c3', eyeC: '#facc15' }],
    ['Tuxedo', { c1: '#1b1b1f', belly: '#f8f8f5', pattern: 'tuxedo', paws: 'belly', tip: 'sama', neck: 'dasikupu' }],
    ['British Shorthair', { c1: '#8a9bb0', c2: '#4b4f58', belly: '#9aa0ab', pattern: 'polos', paws: 'sama', tip: 'sama', head: 'tembem', ears: 'kecil', body: 'gemuk', eyeC: '#f59e0b' }],
    ['Sphynx', { c1: '#e8b4b8', c2: '#c98e66', belly: '#f2c48d', pattern: 'polos', paws: 'sama', tip: 'sama', fur: 'botak', ears: 'besar', head: 'lancip', body: 'ramping', whisk: 'tanpa', eyeC: '#2dd4bf' }],
    ['Maine Coon', { c1: '#6b4226', c2: '#3b2a20', belly: '#d9b382', pattern: 'belang', size: 'jumbo', fur: 'lebat', ears: 'lynx', tail: 'mekar' }],
    ['Munchkin', { legs: 'pendek', size: 'kecil', eyes: 'besar', pupil: 'bulat', blush: 'ya' }],
    ['Anak kucing', { size: 'anak', eyes: 'besar', pupil: 'bulat', blush: 'ya', neck: 'lonceng' }],
    ['Kucing sapi', { c1: '#f8f8f5', c2: '#1b1b1f', belly: '#f8f8f5', pattern: 'sapi', paws: 'sama', neck: 'lonceng', neckC: '#16a34a' }],
    ['Raja', { fur: 'singa', hat: 'mahkota', back: 'jubah', backC: '#dc2626', neck: 'medali', body: 'gemuk' }],
    ['Penyihir', { c1: '#1b1b1f', belly: '#3b2a20', pattern: 'polos', paws: 'sama', tip: 'sama', hat: 'penyihir', hatC: '#7c3aed', back: 'jubah', eyeC: '#c084fc' }],
    ['Galaksi', { c1: '#312e81', c2: '#7c3aed', c3: '#f8f8f5', belly: '#4338ca', pattern: 'galaksi', paws: 'sama', eyeC: '#38bdf8', pupil: 'bintang', back: 'malaikat' }],
  ];

  const HEX = /^#[0-9a-f]{6}$/i;
  const has = (k, v) => OPTIONS[k].some(([id]) => id === v);
  function norm(cfg) {
    const c = { ...DEF }, s = cfg && typeof cfg === 'object' ? cfg : {};
    for (const k in OPTIONS) if (has(k, s[k])) c[k] = s[k];
    for (const k of COLOR_KEYS) if (HEX.test(s[k])) c[k] = s[k].toLowerCase();
    if (HEX.test(s.eye2)) c.eye2 = s.eye2.toLowerCase();
    return c;
  }
  // nama ikut ditampilkan sebagai HTML di tooltip & dikirim ke tamu: buang karakter markup
  const cleanName = (n) => String(n || '').replace(/[<>&"'`]/g, '').trim().slice(0, 16);

  function random(rnd = Math.random) {
    const any = (a) => a[Math.floor(rnd() * a.length)], c = {};
    for (const k in OPTIONS) c[k] = any(OPTIONS[k])[0];
    // aksesoris jangan selalu penuh
    for (const k of ['hat', 'glass', 'neck', 'outfit', 'back', 'boots']) if (rnd() < 0.6) c[k] = 'none';
    for (const k of ['c1', 'c2', 'c3', 'belly']) c[k] = any(FUR_COLORS);
    for (const k of ['hatC', 'glassC', 'neckC', 'outfitC', 'backC', 'bootsC']) c[k] = any(ACC_COLORS);
    c.eyeC = any(EYE_COLORS); c.eye2 = rnd() < 0.2 ? any(EYE_COLORS) : 'sama'; c.noseC = any(NOSE_COLORS);
    return norm(c);
  }

  /* ---------- derau deterministik untuk motif ---------- */
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  function noise(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = (t) => t * t * (3 - 2 * t), L = (a, b, t) => a + (b - a) * t;
    const u = f(x - xi), v = f(y - yi), w = f(z - zi), h = (i, j, k) => hash(xi + i, yi + j, zi + k);
    return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w);
  }
  // jarak ke titik acak di sel tetangga (Worley) untuk totol bulat
  function spot(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let best = 9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const a = xi + i, b = yi + j, c = zi + k;
      const d = Math.hypot(a + hash(a, b, c) - x, b + hash(b, c, a) - y, c + hash(c, a, b) - z); if (d < best) best = d;
    }
    return best;
  }

  /* ---------- warna bulu di titik (x, y, z) pada bagian tubuh tertentu ---------- */
  function coat(c, part, x, y, z, ny) {
    const P = c.pattern;
    if (part === 'paw') {
      if (c.paws === 'belly' || c.paws === 'kaus') return c.belly;
      if (c.paws === 'c2') return c.c2;
      part = 'leg';
    }
    if (part === 'tip') {
      if (c.tip === 'c2') return c.c2; if (c.tip === 'c3') return c.c3; if (c.tip === 'belly') return c.belly;
      part = 'tail';
    }
    if (part === 'leg' && c.paws === 'kaus' && y < 0.085) return c.belly;
    if (part === 'muzzle') return P === 'siam' ? c.c2 : P === 'polos' && c.belly === c.c1 ? c.c1 : c.belly;
    const under = (part === 'body' && (ny < -0.45 || (z > 0.17 && y < 0.29))) || (part === 'head' && ny < -0.6);
    switch (P) {
      case 'tuxedo':
        if (part === 'body' && (ny < -0.2 || (z > 0.1 && y < 0.34 && Math.abs(x) < 0.11))) return c.belly;
        if (part === 'head' && z > 0.34 && Math.abs(x) < Math.max(0, 0.43 - y) * 0.6) return c.belly;
        return c.c1;
      case 'siam':
        if (part === 'ear' || part === 'tail' || (part === 'leg' && y < 0.1)) return c.c2;
        if (part === 'head' && z > 0.36 && Math.hypot(x, y - 0.4) < 0.1) return c.c2;
        return under ? c.belly : c.c1;
      case 'calico': case 'tortie': case 'sapi': {
        if (under && P !== 'tortie') return c.belly;
        const f = P === 'tortie' ? 26 : P === 'sapi' ? 11 : 10, n = noise(x * f + 3.1, y * f, z * f);
        if (P === 'sapi') return n > 0.56 ? c.c2 : c.c1;
        if (P === 'tortie') return n > 0.55 ? c.c2 : n < 0.4 ? c.c3 : c.c1;
        return n > 0.57 ? c.c2 : noise(x * f, y * f + 7.7, z * f + 1.3) > 0.6 ? c.c3 : c.c1;
      }
      case 'separuh': return x < 0 ? c.c1 : c.c2;
      case 'bicolor':
        if (part === 'head') return z > 0.33 && y < 0.44 - Math.abs(x) * 0.9 ? c.c2 : c.c1;
        return part === 'body' && y > 0.27 ? c.c1 : part === 'body' || part === 'leg' ? c.c2 : c.c1;
    }
    if (under) return c.belly;
    switch (P) {
      case 'belang':
        if (part === 'body') return y > 0.24 && Math.sin(z * 62 + Math.sin(y * 34) * 1.3) > 0.55 ? c.c2 : c.c1;
        if (part === 'head') return y > 0.45 && z > 0.3 && Math.cos(x * 120) > 0.45 ? c.c2 : c.c1;
        if (part === 'ear') return c.c1;
        return Math.sin((part === 'tail' ? y : y * 1.4) * 95) > 0.5 ? c.c2 : c.c1;
      case 'klasik': return Math.sin(Math.hypot(y - 0.27, part === 'head' ? x : z + 0.02) * 85 + noise(x * 9, y * 9, z * 9) * 3) > 0.3 ? c.c2 : c.c1;
      case 'tutul': return spot(x * 17, y * 17, z * 17) < 0.42 ? c.c2 : c.c1;
      case 'gradasi': return { mix: [c.c1, c.c2], t: Math.min(1, Math.max(0, (0.3 - z) / 0.6)) };
      case 'galaksi': return hash(Math.floor(x * 60), Math.floor(y * 60), Math.floor(z * 60)) > 0.93 ? c.c3 : { mix: [c.c1, c.c2], t: Math.min(1, Math.max(0, (noise(x * 11, y * 11, z * 11) - 0.3) * 2.2)) };
      case 'pelangi': return { hue: (((z + y * 0.5) * 1.5 + 0.55) % 1 + 1) % 1 };
    }
    return c.c1;
  }

  const SIZE = { anak: 0.7, kecil: 0.85, normal: 1, besar: 1.18, jumbo: 1.36 };
  const GIRTH = { normal: [1, 1, 1], ramping: [0.82, 0.88, 1.02], gemuk: [1.28, 1.2, 1.02], bulat: [1.55, 1.42, 1] };
  const LEG = { normal: 0.17, pendek: 0.11, panjang: 0.23 };

  const CACHE = new WeakMap();
  function mats(T) {
    let m = CACHE.get(T);
    if (!m) CACHE.set(T, m = {
      fur: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
      gloss: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55 }),
      glow: new Map(),
    });
    return m;
  }

  /* kumpulkan geometri berwarna, gabungkan jadi satu mesh per material */
  function bag(T) {
    const parts = { fur: [], gloss: [] }, col = new T.Color();
    const paint = (v, ny, color) => {
      const r = typeof color === 'function' ? color(v.x, v.y, v.z, ny) : color;
      if (typeof r === 'string') return col.set(r);
      if (r.hue !== undefined) return col.setHSL(r.hue, 0.75, 0.6);
      return col.set(r.mix[0]).lerp(new T.Color(r.mix[1]), r.t);
    };
    return {
      // o = { p: posisi, r: rotasi, s: skala, gloss }, off = posisi grup di ruang kucing (untuk motif)
      add(geo, color, o = {}, off = [0, 0, 0]) {
        const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose();
        const m = new T.Matrix4().compose(new T.Vector3(...(o.p || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(o.r || [0, 0, 0]))), new T.Vector3(...(o.s || [1, 1, 1])));
        g.applyMatrix4(m);
        const pos = g.attributes.position, nrm = g.attributes.normal, cols = new Float32Array(pos.count * 3), v = new T.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i); v.x += off[0]; v.y += off[1]; v.z += off[2];
          paint(v, nrm.getY(i), color).toArray(cols, i * 3);
        }
        parts[o.gloss ? 'gloss' : 'fur'].push([g, cols]);
      },
      flush(parent) {
        for (const kind in parts) {
          const list = parts[kind]; if (!list.length) continue;
          const n = list.reduce((s, [g]) => s + g.attributes.position.count, 0);
          const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), cols = new Float32Array(n * 3);
          let at = 0;
          for (const [g, c] of list) { pos.set(g.attributes.position.array, at); nrm.set(g.attributes.normal.array, at); cols.set(c, at); at += c.length; g.dispose(); }
          const geo = new T.BufferGeometry();
          geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nrm, 3)); geo.setAttribute('color', new T.BufferAttribute(cols, 3));
          const mesh = new T.Mesh(geo, mats(T)[kind]); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh);
        }
      },
    };
  }

  /* ---------- model: kembalikan { model, rig, head, eyes, legs, tail, height } ---------- */
  function build(T, cfg) {
    const c = norm(cfg), M = mats(T);
    const V = (a) => new T.Vector3(...a);
    const sph = (r, w = 14, h = 10) => new T.SphereGeometry(r, w, h);
    const cyl = (rt, rb, h, s = 12, open) => new T.CylinderGeometry(rt, rb, h, s, 1, !!open);
    const cone = (r, h, s = 14) => new T.ConeGeometry(r, h, s);
    const box = (w, h, d) => new T.BoxGeometry(w, h, d);
    const ring = (r, t, s = 24, arc = Math.PI * 2) => new T.TorusGeometry(r, t, 8, s, arc);
    const tube = (pts, r) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(V)), 24, r, 10);

    const lush = c.fur === 'lebat' || c.fur === 'singa', girth = GIRTH[c.body];
    // bulu lebat: permukaan dibuat bergerigi
    const shag = (geo, amp) => {
      if (!lush) return geo;
      const a = geo.attributes.position, v = new T.Vector3();
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i);
        v.multiplyScalar(1 + amp * (0.35 + hash(Math.round(v.x * 500), Math.round(v.y * 500), Math.round(v.z * 500))));
        a.setXYZ(i, v.x, v.y, v.z);
      }
      return geo;
    };
    const paint = (part) => (x, y, z, ny) => coat(c, part, x, y, z, ny);

    const model = new T.Group(), lift = new T.Group(), rig = new T.Group(), head = new T.Group(), tail = new T.Group();
    const L = LEG[c.legs];
    model.add(lift); lift.add(rig); lift.position.y = L - 0.17;

    /* badan */
    const B = bag(T), bw = 0.17 * 0.95 * girth[0], bh = 0.17 * 0.9 * girth[1], bl = 0.17 * 1.7 * girth[2], by = 0.27;
    B.add(shag(sph(0.17, 44, 34), 0.07), paint('body'), { p: [0, by, 0], s: [bw / 0.17, bh / 0.17, bl / 0.17] });
    // cangkang tipis di atas badan: pita z (atas → bawah kutub) dan sudut keliling
    const shell = (grow, zFrom, zTo, color, phi = 0, len = Math.PI * 2, gloss) => {
      const t0 = Math.acos(zFrom), g = new T.SphereGeometry(1, 40, 20, phi, len, t0, Math.acos(zTo) - t0);
      g.rotateX(Math.PI / 2);
      B.add(g, color, { p: [0, by, 0], s: [bw * grow, bh * grow, bl * grow], gloss });
    };
    const fit = lush ? 1.15 : 1.05;
    if (c.outfit === 'sweater') { shell(fit, 0.6, -0.55, c.outfitC); [0.6, -0.55].forEach((k) => B.add(ring(1, 0.07, 32), '#f8fafc', { p: [0, by, bl * fit * k], s: [bw * fit * Math.sqrt(1 - k * k), bh * fit * Math.sqrt(1 - k * k), 0.14] })); }
    else if (c.outfit === 'garis') shell(fit, 0.6, -0.55, (x, y, z) => (Math.sin(z * 90) > 0 ? c.outfitC : '#f8fafc'));
    else if (c.outfit === 'polkadot') {
      shell(fit, 0.6, -0.55, c.outfitC);
      [0.4, 0.12, -0.16, -0.4].forEach((k, row) => {
        for (let i = 0; i < 9; i++) {
          const a = (i + (row & 1) * 0.5) * Math.PI * 2 / 9, q = Math.sqrt(1 - k * k) * fit;
          const n = [Math.sin(a) * q / bw, Math.cos(a) * q / bh, k * fit / bl];
          B.add(sph(0.022, 10, 6), '#f8fafc', { p: [Math.sin(a) * q * bw, by + Math.cos(a) * q * bh, k * fit * bl], r: [Math.atan2(-n[1], Math.hypot(n[0], n[2])), Math.atan2(n[0], n[2]), 0], s: [1, 1, 0.22] });
        }
      });
    }
    else if (c.outfit === 'rompi') { shell(fit, 0.55, -0.3, c.outfitC); [0.55, -0.3].forEach((k) => B.add(ring(1, 0.05, 32), '#fbbf24', { p: [0, by, bl * fit * k], s: [bw * fit * Math.sqrt(1 - k * k), bh * fit * Math.sqrt(1 - k * k), 0.1], gloss: true })); }
    const top = by + bh * (c.outfit === 'none' ? (lush ? 1.08 : 1) : fit);
    if (c.back === 'jubah') {
      // kain hanya menutupi punggung, melebar ke belakang, dengan lis emas di tepinya
      const g = fit + 0.08, zf = 0.6, zr = -0.92, phi0 = Math.PI * 0.98, len = Math.PI * 1.04;
      const flare = (z) => 1 + Math.max(0, -z / bl) * 0.22;
      const at = (ph, th) => { const z = bl * g * Math.cos(th); return [-Math.cos(ph) * Math.sin(th) * bw * g * flare(z), by - Math.sin(ph) * Math.sin(th) * bh * g, z]; };
      const t0 = Math.acos(zf), t1 = Math.acos(zr), cloth = new T.SphereGeometry(1, 30, 20, phi0, len, t0, t1 - t0);
      cloth.rotateX(Math.PI / 2); cloth.scale(bw * g, bh * g, bl * g);
      const a = cloth.attributes.position;
      for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) * flare(a.getZ(i)));
      B.add(cloth, c.backC, { p: [0, by, 0] });
      const steps = [...Array(9).keys()].map((i) => i / 8);
      [steps.map((u) => at(phi0, t0 + (t1 - t0) * u)), steps.map((u) => at(phi0 + len, t0 + (t1 - t0) * u)), steps.map((u) => at(phi0 + len * u, t1)), steps.map((u) => at(phi0 + len * u, t0))]
        .forEach((pts) => B.add(tube(pts, 0.008), '#fbbf24', { gloss: true }));
    } else if (c.back === 'ransel') {
      B.add(box(0.15, 0.1, 0.15), c.backC, { p: [0, top + 0.035, -0.04] }); B.add(box(0.11, 0.045, 0.02), '#f8fafc', { p: [0, top + 0.02, 0.04] });
      [-0.09, 0.01].forEach((z) => { const k = Math.sqrt(1 - (z / (bl * fit)) ** 2) * 1.015; B.add(ring(1, 0.05, 40), c.backC, { p: [0, by, z], s: [bw * fit * k, bh * fit * k, 0.22] }); });
    } else if (c.back === 'malaikat' || c.back === 'kelelawar') {
      const angel = c.back === 'malaikat';
      [-1, 1].forEach((s) => {
        // bulu tersusun kipas dari pangkal sayap: [sudut, panjang]
        if (angel) [[1.2, 0.13], [0.9, 0.19], [0.6, 0.18], [0.3, 0.15], [0.02, 0.11]].forEach(([a, l], i) => B.add(sph(1, 12, 8), '#f8fafc', { p: [s * (0.075 + Math.cos(a) * l / 2), top - 0.015 + Math.sin(a) * l / 2, -0.03 - i * 0.008], r: [0, 0, s * a], s: [l / 2 + 0.012, 0.028, 0.018] }));
        else {
          // selaput bergerigi ditebalkan tipis
          const wing = new T.Shape();
          wing.moveTo(0, 0); wing.lineTo(0.09, 0.13); wing.lineTo(0.23, 0.17);
          [[0.19, 0.09, 0.2, 0.05], [0.13, 0.05, 0.11, 0.0], [0.06, 0.02, 0, 0]].forEach(([cx, cy, x, y]) => wing.quadraticCurveTo(cx, cy + 0.035, x, y));
          B.add(new T.ExtrudeGeometry(wing, { depth: 0.012, bevelEnabled: false, curveSegments: 6 }), c.backC, { p: [s * 0.07, top - 0.03, -0.04], r: [0, s > 0 ? 0.25 : Math.PI - 0.25, 0.12] });
          B.add(tube([[s * 0.07, top - 0.03, -0.034], [s * 0.155, top + 0.1, -0.055], [s * 0.29, top + 0.14, -0.09]], 0.008), c.backC);
        }
      });
    } else if (c.back === 'pita') {
      [-1, 1].forEach((s) => B.add(cone(0.07, 0.11), c.backC, { p: [s * 0.062, top + 0.04, -0.05], r: [0, 0, s * Math.PI / 2], s: [1, 1, 0.55] }));
      B.add(sph(0.034), c.backC, { p: [0, top + 0.04, -0.05] });
    } else if (c.back === 'duri') [0.16, 0.08, 0, -0.08, -0.16, -0.23].forEach((z, i) => B.add(cone(0.032, 0.085 - Math.abs(i - 2) * 0.008, 4), c.backC, { p: [0, by + bh * Math.sqrt(Math.max(0.1, 1 - (z / bl) ** 2)) * (c.outfit === 'none' ? 1 : fit) + 0.025, z], s: [0.5, 1, 1] }));

    /* surai singa */
    if (c.fur === 'singa') for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, r = i & 1 ? 0.13 : 0.145;
      B.add(cone(0.055, 0.13, 7), c.c2, { p: [Math.sin(a) * r, 0.375 + Math.cos(a) * r, 0.25 - (i & 1) * 0.025], r: [0, 0, -a] });
    }

    /* kalung & sejenisnya: cincin miring di pangkal leher */
    const tilt = -0.8, nk = [0, 0.325, 0.228], nr = 0.116 * Math.max(1, girth[0] * 0.93) * (lush ? 1.1 : 1);
    const onRing = (a, grow = 1) => [nk[0] + Math.sin(a) * nr * grow, nk[1] - Math.cos(a) * nr * grow * Math.cos(tilt), nk[2] - Math.cos(a) * nr * grow * Math.sin(tilt)];
    const front = onRing(0, 1.08);
    if (c.neck === 'lonceng' || c.neck === 'medali' || c.neck === 'dasikupu' || c.neck === 'dasi' || c.neck === 'bandana') B.add(ring(nr, 0.014), c.neckC, { p: nk, r: [tilt, 0, 0] });
    if (c.neck === 'lonceng') { B.add(sph(0.032), '#fbbf24', { p: [front[0], front[1] - 0.022, front[2] + 0.012], gloss: true }); B.add(box(0.04, 0.006, 0.006), '#3a2a1c', { p: [front[0], front[1] - 0.033, front[2] + 0.041] }); }
    else if (c.neck === 'medali') { B.add(cyl(0.04, 0.04, 0.012, 18), '#fbbf24', { p: [front[0], front[1] - 0.04, front[2] + 0.02], r: [Math.PI / 2, 0, 0], gloss: true }); B.add(box(0.022, 0.04, 0.008), '#2563eb', { p: [front[0], front[1] - 0.008, front[2] + 0.012] }); }
    else if (c.neck === 'dasikupu') { [-1, 1].forEach((s) => B.add(cone(0.036, 0.062), c.neckC, { p: [front[0] + s * 0.033, front[1] - 0.008, front[2] + 0.014], r: [0, 0, s * Math.PI / 2], s: [1, 1, 0.5] })); B.add(sph(0.018), c.neckC, { p: [front[0], front[1] - 0.008, front[2] + 0.018] }); }
    else if (c.neck === 'dasi') { B.add(sph(0.018), c.neckC, { p: [front[0], front[1] - 0.008, front[2] + 0.012] }); B.add(cone(0.032, 0.1, 4), c.neckC, { p: [front[0], front[1] - 0.062, front[2] + 0.02], r: [0, Math.PI / 4, 0], s: [1, 1, 0.3] }); }
    else if (c.neck === 'bandana') B.add(cone(0.082, 0.12, 4), c.neckC, { p: [front[0], front[1] - 0.038, front[2] - 0.004], r: [Math.PI, 0, 0], s: [1, 1, 0.28] });
    else if (c.neck === 'syal') { B.add(ring(nr, 0.033), c.neckC, { p: nk, r: [tilt, 0, 0] }); B.add(box(0.05, 0.13, 0.025), c.neckC, { p: [0.045, front[1] - 0.055, front[2] + 0.012], r: [0, 0, 0.18] }); B.add(box(0.05, 0.022, 0.028), '#f8fafc', { p: [0.034, front[1] - 0.115, front[2] + 0.012], r: [0, 0, 0.18] }); }
    else if (c.neck === 'mutiara') for (let i = 0; i < 24; i++) B.add(sph(0.017, 8, 6), '#f8fafc', { p: onRing((i / 24) * Math.PI * 2), gloss: true });
    else if (c.neck === 'bunga') for (let i = 0; i < 16; i++) B.add(sph(0.028, 8, 6), ['#f472b6', '#fde047', '#f8fafc', c.neckC][i % 4], { p: onRing((i / 16) * Math.PI * 2), s: [1, 1, 0.7] });
    B.flush(rig);

    /* kepala */
    const HP = [0, 0.36, 0.3], H = bag(T);
    head.position.set(...HP); rig.add(head);
    const k = c.size === 'anak' ? 1.14 : 1; head.scale.setScalar(k);
    const hs = { bulat: [1.08, 0.95, 0.95], pesek: [1.16, 0.94, 0.9], lancip: [0.98, 0.93, 0.98], tembem: [1.24, 0.96, 0.95] }[c.head];
    const fz = hs[2] * 0.13; // permukaan depan kepala
    H.add(shag(sph(0.13, 40, 30), 0.05), paint('head'), { p: [0, 0.04, 0], s: hs }, HP);
    if (c.head === 'lancip') H.add(cone(0.075, 0.1, 20), paint('muzzle'), { p: [0, 0.012, 0.095], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.7] }, HP);
    if (c.head === 'tembem') [-1, 1].forEach((s) => H.add(sph(0.05), paint('head'), { p: [s * 0.075, 0.002, 0.066], s: [1.1, 0.85, 1] }, HP));
    const mz = c.head === 'pesek' ? fz - 0.02 : c.head === 'lancip' ? fz + 0.006 : fz - 0.014;
    [-1, 1].forEach((s) => H.add(sph(0.032), paint('muzzle'), { p: [s * 0.022, 0.005, mz], s: [1.1, 0.85, 0.8] }, HP));
    const ny = c.head === 'pesek' ? 0.038 : 0.025, nz = mz + 0.027;
    H.add(sph(0.015, 10, 8), c.noseC, { p: [0, ny, nz], s: [1.2, 0.85, 0.8] });
    const ink = '#2a1b1b';
    if (c.mouth === 'senyum' || c.mouth === 'taring' || c.mouth === 'melet') [-1, 1].forEach((s) => H.add(ring(0.014, 0.0028, 12, Math.PI), ink, { p: [s * 0.014, ny - 0.022, nz - 0.001], r: [0, 0, Math.PI] }));
    else H.add(box(0.003, 0.018, 0.003), ink, { p: [0, ny - 0.02, nz - 0.001] });
    if (c.mouth === 'melet') H.add(sph(0.016, 10, 8), '#fb7185', { p: [0, ny - 0.045, nz - 0.008], s: [0.9, 1.3, 0.45] });
    if (c.mouth === 'taring') [-1, 1].forEach((s) => H.add(cone(0.006, 0.022, 6), '#ffffff', { p: [s * 0.018, ny - 0.043, nz - 0.001], r: [Math.PI, 0, 0] }));
    if (c.whisk !== 'tanpa') {
      const len = c.whisk === 'panjang' ? 0.17 : 0.1, rgb = new T.Color(coat(c, 'muzzle', 0, 0, 0, 0)), wc = rgb.r * 0.3 + rgb.g * 0.6 + rgb.b * 0.1 > 0.35 ? '#3a3a42' : '#f8fafc';
      [-1, 1].forEach((s) => [-0.18, 0, 0.18].forEach((a) => H.add(cyl(0.0015, 0.0015, len, 4), wc, { p: [s * (0.045 + Math.cos(a) * len / 2), 0.008 + Math.sin(a) * len / 2, mz + 0.012], r: [0, 0, Math.PI / 2 + s * a] })));
    }
    if (c.blush === 'ya') [-1, 1].forEach((s) => H.add(sph(0.022, 10, 8), '#fb7185', { p: [s * 0.088, 0.018, fz * 0.74], r: [0, s * 0.75, 0], s: [1, 0.65, 0.25] }));

    /* telinga */
    const ear = (s) => {
      const E = { tegak: [0.05, 0.1, 0.15], lipat: [0.052, 0.07, 0.14], besar: [0.068, 0.15, 0.17], kecil: [0.04, 0.062, 0.137], lynx: [0.052, 0.115, 0.155], bundar: [0.05, 0, 0.14] }[c.ears];
      const [r, h, y] = E, x = s * 0.082 * Math.min(1.12, hs[0]), rz = -s * 0.25;
      if (c.ears === 'bundar') {
        H.add(sph(r, 16, 12), paint('ear'), { p: [x, y, -0.01], s: [1, 1, 0.42] }, HP);
        H.add(sph(r * 0.6, 12, 10), c.noseC, { p: [x, y, 0.009], s: [1, 1, 0.3] });
        return;
      }
      const fold = c.ears === 'lipat' ? 1.25 : 0;
      H.add(cone(r, h, 16), paint('ear'), { p: [x, y, -0.01 + (fold ? 0.022 : 0)], r: [fold, 0, rz] }, HP);
      if (!fold) H.add(cone(r * 0.55, h * 0.68, 12), c.noseC, { p: [x, y - 0.006, -0.01 + r * 0.52], r: [-0.06, 0, rz], s: [1, 1, 0.45] });
      if (c.ears === 'lynx') H.add(cone(0.011, 0.075, 6), c.c3, { p: [x + s * 0.022, y + h / 2 + 0.022, -0.01], r: [0, 0, rz * 1.4] });
    };
    ear(-1); ear(1);

    /* topi */
    const hy = 0.04 + 0.13 * hs[1], HC = c.hatC;
    if (c.hat === 'pita') { [-1, 1].forEach((s) => H.add(cone(0.032, 0.056), HC, { p: [0.075 + s * 0.03, hy + 0.008, 0.035], r: [0, 0, s * Math.PI / 2], s: [1, 1, 0.55] })); H.add(sph(0.017), HC, { p: [0.075, hy + 0.008, 0.035] }); }
    else if (c.hat === 'bunga') { for (let i = 0; i < 6; i++) H.add(sph(0.022, 10, 8), HC, { p: [0.08 + Math.cos(i * 1.047) * 0.028, hy + 0.002 + Math.sin(i * 1.047) * 0.028, 0.045], s: [1, 1, 0.45] }); H.add(sph(0.017, 10, 8), '#fde047', { p: [0.08, hy + 0.002, 0.056] }); }
    else if (c.hat === 'pesta') { H.add(cone(0.055, 0.14, 20), (x, y) => (Math.sin(y * 190) > 0 ? HC : '#fde047'), { p: [0, hy + 0.062, -0.005] }); H.add(sph(0.022), '#f8fafc', { p: [0, hy + 0.138, -0.005] }); }
    else if (c.hat === 'santa') { H.add(ring(0.066, 0.02), '#f8fafc', { p: [0, hy - 0.004, -0.01], r: [Math.PI / 2, 0, 0] }); H.add(tube([[0, hy, -0.01], [0.01, hy + 0.08, -0.02], [0.06, hy + 0.11, -0.03], [0.11, hy + 0.07, -0.03]], 0.028), HC); H.add(cyl(0.028, 0.062, 0.06), HC, { p: [0, hy + 0.025, -0.012] }); H.add(sph(0.032), '#f8fafc', { p: [0.118, hy + 0.062, -0.03] }); }
    else if (c.hat === 'penyihir') { H.add(cyl(0.12, 0.12, 0.012, 24), HC, { p: [0, hy - 0.006, -0.012] }); H.add(cone(0.065, 0.19, 18), HC, { p: [0, hy + 0.092, -0.012], r: [-0.12, 0, 0] }); H.add(cyl(0.062, 0.065, 0.028, 18), '#fbbf24', { p: [0, hy + 0.012, -0.012], gloss: true }); }
    else if (c.hat === 'mahkota') { H.add(cyl(0.062, 0.058, 0.04, 20, true), '#fbbf24', { p: [0, hy + 0.012, -0.005], gloss: true }); H.add(cyl(0.055, 0.055, 0.035, 20), HC, { p: [0, hy + 0.008, -0.005] }); for (let i = 0; i < 6; i++) { const a = i * 1.047; H.add(cone(0.018, 0.05, 6), '#fbbf24', { p: [Math.sin(a) * 0.058, hy + 0.055, -0.005 + Math.cos(a) * 0.058], gloss: true }); H.add(sph(0.008, 6, 5), HC, { p: [Math.sin(a) * 0.058, hy + 0.082, -0.005 + Math.cos(a) * 0.058], gloss: true }); } }
    else if (c.hat === 'koboi') { H.add(cyl(0.11, 0.11, 0.012, 24), HC, { p: [0, hy - 0.002, -0.01], s: [1.1, 1, 0.9] }); H.add(cyl(0.048, 0.062, 0.07, 18), HC, { p: [0, hy + 0.036, -0.01] }); H.add(cyl(0.061, 0.063, 0.018, 18), '#3a2a1c', { p: [0, hy + 0.015, -0.01] }); }
    else if (c.hat === 'peci') { H.add(cyl(0.064, 0.07, 0.065, 24), HC, { p: [0, hy + 0.02, -0.012], s: [1, 1, 1.15] }); H.add(ring(0.069, 0.004), '#fbbf24', { p: [0, hy - 0.004, -0.012], r: [Math.PI / 2, 0, 0], s: [1, 1.15, 1] }); }
    else if (c.hat === 'koki') { H.add(cyl(0.055, 0.058, 0.07, 18), '#f8fafc', { p: [0, hy + 0.025, -0.01] }); [[0, 0.09, 0], [-0.04, 0.075, 0], [0.04, 0.075, 0], [0, 0.075, 0.035], [0, 0.075, -0.035]].forEach(([x, y, z]) => H.add(sph(0.042), '#f8fafc', { p: [x, hy + y, z - 0.01] })); }
    else if (c.hat === 'jerami') { H.add(cyl(0.125, 0.125, 0.01, 28), '#e9c46a', { p: [0, hy - 0.006, -0.012] }); H.add(sph(0.066, 18, 10), '#e9c46a', { p: [0, hy - 0.002, -0.012], s: [1, 0.85, 1] }); H.add(cyl(0.067, 0.067, 0.02, 24), HC, { p: [0, hy + 0.008, -0.012] }); }
    else if (c.hat === 'headphone') { H.add(ring(0.145, 0.012, 24, Math.PI), HC, { p: [0, 0.055, -0.02] }); [-1, 1].forEach((s) => { H.add(cyl(0.045, 0.045, 0.04, 18), HC, { p: [s * 0.145, 0.045, -0.02], r: [0, 0, Math.PI / 2] }); H.add(cyl(0.028, 0.028, 0.046, 14), '#111318', { p: [s * 0.15, 0.045, -0.02], r: [0, 0, Math.PI / 2] }); }); }
    else if (c.hat === 'halo') H.add(ring(0.078, 0.012), '#fde047', { p: [0, hy + 0.11, -0.005], r: [Math.PI / 2, 0, 0], gloss: true });
    else if (c.hat === 'tanduk') [-1, 1].forEach((s) => H.add(cone(0.023, 0.085, 10), HC, { p: [s * 0.035, hy + 0.028, 0.03], r: [0.3, 0, -s * 0.3] }));

    /* mata: bulatan menyala + pupil; skala.y dipakai untuk berkedip */
    const er = c.eyes === 'besar' ? 0.031 : 0.023, ex = c.eyes === 'besar' ? 0.055 : 0.05, ez = fz - 0.012;
    const glow = (col) => {
      let m = M.glow.get(col);
      if (!m) M.glow.set(col, m = new T.MeshStandardMaterial({ color: 0x000000, emissive: new T.Color(col), emissiveIntensity: 0.95 }));
      return m;
    };
    const eyes = [-1, 1].map((s) => {
      const g = sph(er, 16, 12); g.scale(1, c.eyes === 'sipit' ? 0.5 : c.eyes === 'ngantuk' ? 0.75 : 1, 0.75);
      const e = new T.Mesh(g, glow(s > 0 && c.eye2 !== 'sama' ? c.eye2 : c.eyeC));
      e.position.set(s * ex, 0.06, ez); head.add(e);
      if (c.pupil !== 'tanpa') {
        const P = bag(T), f = er * 0.76, flat = c.eyes === 'sipit' ? 0.55 : 1;
        if (c.pupil === 'celah') P.add(sph(er * 0.5, 10, 8), '#0b0b10', { p: [0, 0, f - er * 0.1], s: [0.38, 1.3 * flat, 0.5] });
        else if (c.pupil === 'bulat') { P.add(sph(er * 0.62, 12, 10), '#0b0b10', { p: [0, 0, f - er * 0.18], s: [1, flat, 0.55] }); P.add(sph(er * 0.17, 8, 6), '#ffffff', { p: [er * 0.24, er * 0.24 * flat, f + er * 0.14] }); }
        else if (c.pupil === 'hati') { [-1, 1].forEach((d) => P.add(sph(er * 0.3, 8, 6), '#0b0b10', { p: [d * er * 0.22, er * 0.1, f], s: [1, flat, 0.45] })); P.add(cone(er * 0.5, er * 0.62, 10), '#0b0b10', { p: [0, -er * 0.24, f], r: [Math.PI, 0, 0], s: [1, flat, 0.4] }); }
        else for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; P.add(cone(er * 0.17, er * 0.56, 6), '#0b0b10', { p: [-Math.sin(a) * er * 0.26, Math.cos(a) * er * 0.26, f + er * 0.02], r: [0, 0, a], s: [1, 1, 0.4] }); }
        P.flush(e);
      }
      // kelopak setengah turun
      if (c.eyes === 'ngantuk') H.add(box(er * 2.3, er * 0.75, 0.014), paint('head'), { p: [s * ex, 0.06 + er * 0.62, ez + er * 0.5], r: [-0.15, 0, -s * 0.1] }, HP);
      return e;
    });

    /* kacamata */
    if (c.glass !== 'none') {
      const gz = ez + er * 0.75 + 0.012, G = c.glassC, sides = c.glass === 'monokel' ? [1] : [-1, 1];
      sides.forEach((s) => {
        const p = [s * ex, 0.06, gz];
        if (c.glass === 'bulat' || c.glass === 'monokel') H.add(ring(0.036, 0.0048, 20), G, { p, gloss: true });
        else if (c.glass === 'kotak') [[0, 0.028, 0.074, 0.009], [0, -0.028, 0.074, 0.009], [-0.033, 0, 0.009, 0.056], [0.033, 0, 0.009, 0.056]].forEach(([x, y, w, h]) => H.add(box(w, h, 0.008), G, { p: [p[0] + x, p[1] + y, p[2]] }));
        else if (c.glass === 'hitam') H.add(sph(0.041, 16, 12), '#08080c', { p, s: [1, 0.72, 0.2], gloss: true });
        else { [-1, 1].forEach((d) => H.add(sph(0.02, 10, 8), G, { p: [p[0] + d * 0.016, p[1] + 0.008, gz], s: [1, 1, 0.22], gloss: true })); H.add(cone(0.033, 0.038, 12), G, { p: [p[0], p[1] - 0.019, gz], r: [Math.PI, 0, 0], s: [1, 1, 0.2], gloss: true }); }
        H.add(box(0.006, 0.006, 0.11), G, { p: [s * (ex + 0.052), 0.066, gz - 0.052], r: [0, s * 0.35, 0] });
      });
      if (sides.length === 2) H.add(box(0.03, 0.006, 0.006), G, { p: [0, 0.067, gz] });
      else H.add(cyl(0.002, 0.002, 0.11, 4), '#fbbf24', { p: [ex + 0.03, -0.025, gz - 0.012], r: [0, 0, 0.25] });
    }
    H.flush(head);

    /* kaki */
    const fat = (c.body === 'gemuk' ? 1.18 : c.body === 'bulat' ? 1.32 : c.body === 'ramping' ? 0.86 : 1) * (lush ? 1.15 : 1);
    const legs = [[-0.08, 0.14], [0.08, 0.14], [-0.08, -0.16], [0.08, -0.16]].map(([x, z]) => {
      const g = new T.Group(), lx = x * Math.max(0.9, girth[0] * 0.92), P = bag(T), off = [lx, 0.17, z];
      g.position.set(...off); rig.add(g);
      // y untuk motif dihitung dari lantai, bukan dari pinggul
      const fl = [lx, L, z];
      P.add(cyl(0.034 * fat, 0.029 * fat, L, 12), paint('leg'), { p: [0, -L / 2, 0] }, fl);
      P.add(sph(0.037 * fat, 14, 10), paint('paw'), { p: [0, -L + 0.008, 0.012], s: [1, 0.8, 1.15] }, fl);
      if (c.boots === 'boots') { P.add(cyl(0.041 * fat, 0.041 * fat, 0.07, 14), c.bootsC, { p: [0, -L + 0.042, 0] }); P.add(sph(0.044 * fat, 14, 10), c.bootsC, { p: [0, -L + 0.01, 0.018], s: [1, 0.78, 1.3] }); P.add(ring(0.041 * fat, 0.008, 16), '#f8fafc', { p: [0, -L + 0.078, 0], r: [Math.PI / 2, 0, 0] }); }
      else if (c.boots === 'kaus') P.add(cyl(0.0355 * fat, 0.033 * fat, L * 0.62, 14, true), (vx, vy) => (Math.sin(vy * 260) > 0.2 ? '#f8fafc' : c.bootsC), { p: [0, -L * 0.62, 0] }, fl);
      else if (c.boots === 'gelang') P.add(ring(0.033 * fat, 0.009, 16), c.bootsC, { p: [0, -L + 0.052, 0], r: [Math.PI / 2, 0, 0], gloss: true });
      P.flush(g); return g;
    });

    /* ekor: pangkal di (0, .3, -.27), tumbuh ke +y lalu dimiringkan oleh animasi */
    const TP = [0, 0.3, -(bl - 0.019)], Q = bag(T);
    tail.position.set(...TP); rig.add(tail);
    const bald = c.fur === 'botak', thick = (c.tail === 'mekar' ? 0.05 : lush ? 0.036 : bald ? 0.016 : 0.024);
    const path = {
      panjang: [[0, 0, 0], [0, 0.12, -0.01], [0, 0.24, 0.005], [0, 0.34, 0.045]],
      mekar: [[0, 0, 0], [0, 0.11, -0.015], [0, 0.22, 0], [0, 0.32, 0.05]],
      keriting: [[0, 0, 0], [0, 0.14, -0.02], [0, 0.26, 0], [0, 0.29, 0.08], [0, 0.22, 0.11], [0, 0.18, 0.06]],
      pendek: [[0, 0, 0], [0, 0.06, -0.005], [0, 0.12, 0.01]],
      pompom: [[0, 0, 0], [0, 0.03, 0], [0, 0.05, 0]],
    }[c.tail];
    // ujung ekor = sepertiga terakhir, diukur sepanjang kurva (penting untuk ekor melingkar)
    const curve = new T.CatmullRomCurve3(path.map(V)), samples = curve.getPoints(40);
    const tailPaint = (x, y, z, ny) => {
      let best = 0, bd = 9;
      samples.forEach((s, i) => { const d = (x - TP[0] - s.x) ** 2 + (y - TP[1] - s.y) ** 2 + (z - TP[2] - s.z) ** 2; if (d < bd) { bd = d; best = i; } });
      return coat(c, best > 29 ? 'tip' : 'tail', x, y, z, ny);
    };
    if (c.tail === 'pompom') Q.add(shag(sph(0.066, 20, 16), 0.12), (x, y, z, ny) => coat(c, 'tip', x, y, z, ny), { p: [0, 0.045, 0] }, TP);
    else {
      Q.add(new T.TubeGeometry(curve, 28, thick, 10), tailPaint, {}, TP);
      Q.add(sph(thick, 10, 8), tailPaint, { p: path[path.length - 1] }, TP);
      if (c.tail === 'mekar') for (let i = 1; i <= 6; i++) { const v = curve.getPoint(i / 6.3); Q.add(shag(sph(thick * (1.35 - Math.abs(i - 3.5) * 0.07), 14, 10), 0.14).translate(v.x, v.y, v.z), tailPaint, {}, TP); }
    }
    Q.flush(tail);

    model.scale.setScalar(SIZE[c.size]);
    return { model, rig, head, eyes, legs, tail, height: (0.78 + L - 0.17) * SIZE[c.size], size: SIZE[c.size] };
  }

  /* ---------- panel editor ---------- */
  // [judul tab, [[label, kunci, palet warna?], ...]]
  const TABS = [
    ['Bulu', [['Motif', 'pattern'], ['Warna utama', 'c1', FUR_COLORS], ['Warna corak', 'c2', FUR_COLORS], ['Warna ketiga', 'c3', FUR_COLORS], ['Warna perut & moncong', 'belly', FUR_COLORS], ['Kaki', 'paws'], ['Ujung ekor', 'tip']]],
    ['Tubuh', [['Ukuran', 'size'], ['Bentuk badan', 'body'], ['Panjang kaki', 'legs'], ['Jenis bulu', 'fur'], ['Kepala', 'head'], ['Telinga', 'ears'], ['Ekor', 'tail']]],
    ['Wajah', [['Bentuk mata', 'eyes'], ['Warna mata', 'eyeC', EYE_COLORS], ['Mata kanan (odd eyes)', 'eye2', EYE_COLORS], ['Pupil', 'pupil'], ['Hidung & dalam telinga', 'noseC', NOSE_COLORS], ['Mulut', 'mouth'], ['Kumis', 'whisk'], ['Pipi', 'blush']]],
    ['Kepala+', [['Topi', 'hat'], ['Warna topi', 'hatC', ACC_COLORS], ['Kacamata', 'glass'], ['Warna kacamata', 'glassC', ACC_COLORS]]],
    ['Baju', [['Kalung', 'neck'], ['Warna kalung', 'neckC', ACC_COLORS], ['Baju', 'outfit'], ['Warna baju', 'outfitC', ACC_COLORS], ['Punggung', 'back'], ['Warna punggung', 'backC', ACC_COLORS], ['Alas kaki', 'boots'], ['Warna alas kaki', 'bootsC', ACC_COLORS]]],
  ];

  let tabAt = 0;
  // api: { get(), set(cfg), icon(cfg, kunci), name(), setName(n) }
  function editor(api) {
    const el = (tag, attrs, ...kids) => {
      const n = document.createElement(tag);
      for (const k in attrs) { if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]); else if (k === 'style') Object.assign(n.style, attrs[k]); else n.setAttribute(k, attrs[k]); }
      n.append(...kids); return n;
    };
    const root = el('div', { class: 'dc-avatar' });
    let queue = [], busy = false, timer = 0;
    // pratinjau digambar satu per frame supaya membuka tab tidak tersendat
    const step = () => {
      const job = queue.shift(); busy = !!job; if (!job) return;
      if (job[0].isConnected) job[0].src = api.icon(job[1](), job[2]);
      requestAnimationFrame(step);
    };
    let thumbs = [];
    const refresh = () => { queue = thumbs.slice(); if (!busy) { busy = true; requestAnimationFrame(step); } };
    let marks = [];
    const set = (patch) => {
      api.set({ ...api.get(), ...patch });
      marks.forEach((f) => f());
      clearTimeout(timer); timer = setTimeout(refresh, 250);
    };
    const pick = ([label, key, palette]) => {
      if (palette) {
        const odd = key === 'eye2';
        const input = el('input', { type: 'color', oninput: () => set({ [key]: input.value }) });
        const sw = palette.map((col) => el('button', { class: 'av-sw', title: col, style: { background: col }, onclick: () => set({ [key]: col }) }));
        const same = odd ? el('button', { class: 'av-opt-s', onclick: () => set({ eye2: 'sama' }) }, 'Sama') : null;
        marks.push(() => {
          const v = api.get()[key];
          sw.forEach((b, i) => b.classList.toggle('sel', palette[i] === v));
          if (same) same.classList.toggle('on', v === 'sama');
          input.value = HEX.test(v) ? v : api.get().eyeC;
        });
        return [el('div', { class: 'av-t' }, label), el('div', { class: 'av-row' }, ...(same ? [same] : []), ...sw, input)];
      }
      const opts = OPTIONS[key];
      const btns = opts.map(([v, t]) => {
        const img = el('img', { class: 'av-pv', alt: '' });
        thumbs.push([img, () => ({ ...api.get(), [key]: v }), key]);
        return el('button', { class: 'av-opt', onclick: () => set({ [key]: v }) }, img, el('span', {}, t));
      });
      marks.push(() => btns.forEach((b, i) => b.classList.toggle('on', api.get()[key] === opts[i][0])));
      return [el('div', { class: 'av-t' }, label + ' (' + opts.length + ')'), el('div', { class: 'av-row' }, ...btns)];
    };
    const presets = () => {
      const btns = PRESETS.map(([title, cfg]) => {
        const img = el('img', { class: 'av-pv', alt: '' }), full = norm(cfg);
        thumbs.push([img, () => full, 'preset']);
        return el('button', { class: 'av-opt', onclick: () => set(full) }, img, el('span', {}, title));
      });
      return [el('div', { class: 'av-t' }, 'Preset (' + PRESETS.length + ')'), el('div', { class: 'av-row' }, ...btns)];
    };
    const fill = () => {
      thumbs = []; marks = [];
      const names = ['Preset', ...TABS.map(([n]) => n)];
      const tabs = names.map((n, i) => el('button', { class: i === tabAt ? 'on' : '', onclick: () => { tabAt = i; fill(); } }, n));
      const name = el('input', { class: 'cat-name', type: 'text', maxlength: '16', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Nama kucing', onchange: () => { api.setName(name.value); name.value = api.name(); }, onkeydown: (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') name.blur(); } });
      name.value = api.name();
      const dice = el('button', { onclick: () => set(random()) }, 'Acak semua');
      root.replaceChildren(el('div', { class: 'av-row cat-top' }, name, dice), el('div', { class: 'av-row av-tabs' }, ...tabs), ...(tabAt ? TABS[tabAt - 1][1].flatMap(pick) : presets()));
      marks.forEach((f) => f()); refresh();
    };
    fill();
    return root;
  }

  window.DDCat = { OPTIONS, PRESETS, TABS, DEF, norm, random, cleanName, coat, build, editor };
})();

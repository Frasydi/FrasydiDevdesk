/* Karakter pemain: daftar variasi, normalisasi konfigurasi, dan pembuatan mesh. Wajah menghadap -z.
   Dipakai scene.js (badan sendiri & pemain lain) dan decor.js (panel edit). */
(() => {
  const PI = Math.PI;

  /* ---------- rambut: [label, dasar, tambahan, opsi] ---------- */
  const HAIR = {
    pendek: ['Pendek', 'std', (k) => { k.box(0.1, 0.07, 0.1, 0.03, k.hm, [-0.07, 0.215, -0.03], k.head); k.box(0.09, 0.06, 0.09, 0.03, k.hm, [0.08, 0.21, -0.02], k.head); }],
    cepak: ['Cepak', 'short'],
    jambul: ['Jambul', 'std', (k) => { k.box(0.14, 0.12, 0.22, 0.05, k.hm, [0, 0.25, -0.04], k.head).rotation.x = -0.25; k.box(0.1, 0.09, 0.12, 0.04, k.hm, [0, 0.3, -0.12], k.head); }, { tall: 1 }],
    ikal: ['Ikal', 'std', (k) => [[-0.09, 0.2, -0.04], [0, 0.23, -0.06], [0.09, 0.2, -0.04], [-0.05, 0.22, 0.05], [0.06, 0.22, 0.05], [-0.15, 0.13, 0.02], [0.15, 0.13, 0.02]].forEach((p) => k.ball(0.065, k.hm, p, k.head)), { tall: 1 }],
    panjang: ['Panjang', 'long', (k) => { k.box(0.35, 0.5, 0.09, 0.04, k.hm, [0, -0.12, 0.135], k.head); k.both((s) => { k.box(0.06, 0.46, 0.15, 0.03, k.hm, [s * 0.168, -0.1, 0.06], k.head); k.box(0.055, 0.3, 0.05, 0.02, k.hm, [s * 0.145, -0.1, -0.125], k.head); }); }],
    bob: ['Bob', 'long', (k) => { k.box(0.35, 0.3, 0.09, 0.04, k.hm, [0, -0.02, 0.135], k.head); k.both((s) => { k.box(0.06, 0.26, 0.2, 0.03, k.hm, [s * 0.168, -0.03, 0.04], k.head); k.box(0.06, 0.12, 0.05, 0.02, k.hm, [s * 0.145, -0.04, -0.125], k.head); }); }],
    kuncir: ['Kuncir', 'std', (k) => { k.nape(); k.ball(0.04, k.M(0xe0527a), [0, 0.07, 0.19], k.head, [1.2, 0.8, 1.2]); k.box(0.09, 0.34, 0.09, 0.04, k.hm, [0, -0.12, 0.22], k.head).rotation.x = -0.18; }],
    sanggul: ['Sanggul', 'std', (k) => { k.ball(0.09, k.hm, [0, 0.25, 0.04], k.head); k.ball(0.035, k.M(0xe0527a), [0, 0.2, 0.04], k.head, [1.4, 0.7, 1.4]); k.nape(); }, { tall: 1 }],
    botak: ['Botak', 'none'],
    mohawk: ['Mohawk', 'none', (k) => [-0.11, -0.055, 0, 0.055, 0.11].forEach((z, i) => k.box(0.06, [0.11, 0.15, 0.17, 0.14, 0.1][i], 0.055, 0.015, k.hm, [0, 0.18, z], k.head)), { tall: 1 }],
    spike: ['Jabrik', 'std', (k) => [[-0.11, -0.05], [0, -0.07], [0.11, -0.05], [-0.07, 0.05], [0.07, 0.05]].forEach(([x, z]) => { k.cone(0.055, 0.14, k.hm, [x, 0.25, z], k.head, 6).rotation.z = -x * 2.5; }), { tall: 1 }],
    afro: ['Afro', 'std', (k) => { k.ball(0.19, k.hm, [0, 0.21, 0.04], k.head, [1.25, 0.95, 1.05]); k.both((s) => k.ball(0.1, k.hm, [s * 0.18, 0.08, 0.05], k.head)); }, { tall: 1, bare: 1 }],
    belahtengah: ['Belah tengah', 'std', (k) => k.both((s) => { k.box(0.16, 0.07, 0.07, 0.03, k.hm, [s * 0.09, 0.14, -0.13], k.head).rotation.z = s * -0.35; k.box(0.05, 0.2, 0.06, 0.02, k.hm, [s * 0.16, 0.02, -0.11], k.head); }), { bare: 1 }],
    belahsamping: ['Belah samping', 'std', (k) => { k.box(0.27, 0.075, 0.07, 0.03, k.hm, [0.03, 0.14, -0.13], k.head).rotation.z = -0.2; k.box(0.22, 0.06, 0.2, 0.03, k.hm, [0.05, 0.2, -0.02], k.head); }, { bare: 1 }],
    ponirata: ['Poni rata', 'long', (k) => { k.box(0.32, 0.09, 0.045, 0.012, k.hm, [0, 0.1, -0.142], k.head); k.box(0.35, 0.4, 0.09, 0.03, k.hm, [0, -0.07, 0.135], k.head); k.both((s) => k.box(0.055, 0.34, 0.2, 0.02, k.hm, [s * 0.168, -0.06, 0.03], k.head)); }, { bare: 1 }],
    kepangdua: ['Kepang dua', 'std', (k) => { k.nape(); k.both((s) => { [0, 1, 2, 3, 4].forEach((i) => k.ball(0.048 - i * 0.003, k.hm, [s * 0.18, -0.08 - i * 0.075, 0.04], k.head)); k.ball(0.026, k.M(0xe0527a), [s * 0.18, -0.44, 0.04], k.head); }); }],
    kepangsatu: ['Kepang satu', 'std', (k) => { k.nape(); [0, 1, 2, 3, 4, 5].forEach((i) => k.ball(0.06 - i * 0.004, k.hm, [0, -0.04 - i * 0.08, 0.2], k.head)); k.ball(0.03, k.M(0x3b82f6), [0, -0.51, 0.2], k.head); }],
    twintail: ['Kuncir dua', 'std', (k) => { k.nape(); k.both((s) => { k.ball(0.045, k.M(0xe0527a), [s * 0.2, 0.1, 0.05], k.head); k.box(0.09, 0.34, 0.1, 0.045, k.hm, [s * 0.25, -0.06, 0.06], k.head).rotation.z = s * 0.3; }); }],
    cepoldua: ['Cepol dua', 'std', (k) => { k.nape(); k.both((s) => k.ball(0.08, k.hm, [s * 0.14, 0.23, 0.03], k.head)); }, { tall: 1 }],
    gelombang: ['Gelombang', 'long', (k) => [0, 1, 2, 3].forEach((i) => { const y = 0.02 - i * 0.1; k.both((s) => k.ball(0.07, k.hm, [s * (0.165 + (i % 2) * 0.03), y, 0.06], k.head)); [-0.1, 0, 0.1].forEach((x) => k.ball(0.075, k.hm, [x, y, 0.14 + (i % 2) * 0.02], k.head)); })],
    mangkuk: ['Mangkuk', 'none', (k) => { k.cyl(0.2, 0.215, 0.14, k.hm, [0, 0.14, 0.01], k.head); k.ball(0.2, k.hm, [0, 0.2, 0.01], k.head, [1, 0.35, 1]); }],
    undercut: ['Undercut', 'none', (k) => { k.box(0.25, 0.1, 0.3, 0.035, k.hm, [0.02, 0.185, -0.01], k.head).rotation.z = -0.15; k.box(0.31, 0.09, 0.05, 0.02, k.hm, [0, 0.1, 0.135], k.head); }],
    gimbal: ['Gimbal', 'std', (k) => { for (let i = 0; i < 14; i++) { const a = PI * (0.03 + i / 13 * 0.94); k.box(0.045, 0.34, 0.045, 0.02, k.hm, [-Math.cos(a) * 0.18, -0.04, Math.sin(a) * 0.16], k.head); } }],
    mullet: ['Mullet', 'std', (k) => { k.box(0.34, 0.16, 0.09, 0.04, k.hm, [0, 0, 0.135], k.head); k.box(0.3, 0.24, 0.07, 0.03, k.hm, [0, -0.18, 0.17], k.head).rotation.x = -0.2; }],
    ekorkuda: ['Ekor kuda tinggi', 'std', (k) => { k.nape(); k.ball(0.06, k.hm, [0, 0.22, 0.13], k.head); k.box(0.11, 0.4, 0.11, 0.05, k.hm, [0, 0.03, 0.25], k.head).rotation.x = -0.35; }],
  };

  /* ---------- mata: [label, gambar(sisi)] ---------- */
  const dot = (k, s, r, sc, col = 0x1a1420, glint = 1) => { k.ball(r, k.M(col, 0.35), [s * 0.07, -0.005, -0.135], k.head, sc); if (glint) k.ball(0.01, k.M(0xffffff, 0.3), [s * 0.07 + 0.008, 0.012, -0.147], k.head); };
  const line = (k, x, y, w, rz, col = 0x1a1420) => { k.box(w, 0.012, 0.012, 0.004, k.M(col), [x, y, -0.143], k.head).rotation.z = rz; };
  const iris = (col) => (k, s) => { k.ball(0.036, k.M(0xffffff, 0.3), [s * 0.07, -0.005, -0.133], k.head, [0.9, 1.15, 0.35]); k.ball(0.023, k.M(col, 0.3), [s * 0.07, -0.008, -0.142], k.head, [1, 1.2, 0.35]); k.ball(0.008, k.M(0xffffff, 0.3), [s * 0.07 + 0.01, 0.008, -0.151], k.head); };
  const EYES = {
    bulat: ['Bulat', (k, s) => dot(k, s, 0.034, [0.75, 1.25, 0.35])],
    besar: ['Besar', (k, s) => dot(k, s, 0.045, [0.85, 1.2, 0.35])],
    kecil: ['Kecil', (k, s) => dot(k, s, 0.022, [1, 1, 0.4])],
    titik: ['Titik', (k, s) => dot(k, s, 0.014, [1, 1, 0.6], 0x1a1420, 0)],
    lonjong: ['Lonjong', (k, s) => dot(k, s, 0.034, [0.55, 1.6, 0.35])],
    sipit: ['Sipit', (k, s) => dot(k, s, 0.032, [1.15, 0.35, 0.35], 0x1a1420, 0)],
    senyum: ['Senyum', (k, s) => k.arc(0.026, 0.007, k.M(0x1a1420), [s * 0.07, -0.015, -0.143], k.head, PI)],
    tidur: ['Tidur', (k, s) => line(k, s * 0.07, -0.01, 0.055, 0)],
    kedip: ['Kedip', (k, s) => (s < 0 ? dot(k, s, 0.034, [0.75, 1.25, 0.35]) : k.arc(0.026, 0.007, k.M(0x1a1420), [s * 0.07, -0.015, -0.143], k.head, PI))],
    marah: ['Marah', (k, s) => { dot(k, s, 0.028, [1, 0.9, 0.35]); line(k, s * 0.07, 0.03, 0.08, s * 0.45); }],
    sedih: ['Sedih', (k, s) => { dot(k, s, 0.032, [0.9, 1.1, 0.35]); line(k, s * 0.07, 0.035, 0.065, s * -0.35); }],
    kaget: ['Kaget', (k, s) => { k.ball(0.044, k.M(0xffffff, 0.3), [s * 0.07, -0.002, -0.133], k.head, [1, 1.15, 0.35]); k.ball(0.014, k.M(0x1a1420), [s * 0.07, -0.002, -0.149], k.head); }],
    silang: ['Silang', (k, s) => [0.75, -0.75].forEach((r) => line(k, s * 0.07, -0.005, 0.06, r))],
    hati: ['Hati', (k, s) => k.heart(0.034, k.M(0xe11d48), [s * 0.07, -0.005, -0.146], k.head)],
    bintang: ['Bintang', (k, s) => k.star(0.038, k.M(0xf59e0b), [s * 0.07, -0.005, -0.146], k.head)],
    anime: ['Anime', (k, s) => { dot(k, s, 0.046, [0.8, 1.3, 0.3], 0x3b2a6b); k.ball(0.007, k.M(0xffffff, 0.3), [s * 0.07 - 0.012, -0.028, -0.15], k.head); }],
    biru: ['Iris biru', iris(0x2563eb)],
    hijau: ['Iris hijau', iris(0x16a34a)],
    coklat: ['Iris coklat', iris(0x7c4a1e)],
    merah: ['Iris merah', iris(0xdc2626)],
    ungu: ['Iris ungu', iris(0x7c3aed)],
    emas: ['Iris emas', iris(0xd4a017)],
    lentik: ['Bulu lentik', (k, s) => { dot(k, s, 0.034, [0.8, 1.2, 0.35]); [0, 1].forEach((i) => line(k, s * (0.098 + i * 0.004), 0.02 - i * 0.022, 0.03, s * (0.6 - i * 0.5))); }],
  };

  /* ---------- mulut ---------- */
  const lip = (k, col = k.fem ? 0xb83a52 : 0x7a2f2a) => k.M(col);
  const smile = (k, r = 0.03, col, p = [0, -0.068, -0.14]) => k.arc(r, 0.007, lip(k, col), p, k.head, PI, PI);
  const hole = (k, sx, sy, col = 0x5a1f24, y = -0.078) => k.ball(0.03, k.M(col), [0, y, -0.134], k.head, [sx, sy, 0.3]);
  const tooth = (k, x, y, w, h) => k.box(w, h, 0.008, 0.002, k.M(0xffffff, 0.3), [x, y, -0.146], k.head);
  const MOUTH = {
    senyum: ['Senyum', (k) => smile(k)],
    lebar: ['Senyum lebar', (k) => smile(k, 0.05, undefined, [0, -0.062, -0.14])],
    mini: ['Senyum mini', (k) => smile(k, 0.017)],
    datar: ['Datar', (k) => line(k, 0, -0.08, 0.055, 0, 0x7a2f2a)],
    cemberut: ['Cemberut', (k) => k.arc(0.028, 0.007, lip(k), [0, -0.095, -0.14], k.head, PI)],
    o: ['Kaget (O)', (k) => hole(k, 0.8, 1)],
    tawa: ['Tertawa', (k) => { hole(k, 1.5, 1.1); tooth(k, 0, -0.06, 0.06, 0.012); }],
    gigi: ['Nyengir', (k) => { k.box(0.09, 0.034, 0.012, 0.008, k.M(0xffffff, 0.3), [0, -0.08, -0.14], k.head); line(k, 0, -0.08, 0.085, 0, 0x7a2f2a); }],
    kelinci: ['Gigi kelinci', (k) => { smile(k); k.both((s) => tooth(k, s * 0.009, -0.1, 0.016, 0.022)); }],
    taring: ['Taring', (k) => { smile(k, 0.038); k.both((s) => { k.cone(0.008, 0.025, k.M(0xffffff), [s * 0.024, -0.102, -0.14], k.head, 6).rotation.x = PI; }); }],
    lidah: ['Melet', (k) => { smile(k); k.ball(0.022, k.M(0xf06080), [0.008, -0.102, -0.138], k.head, [1, 1, 0.4]); }],
    miring: ['Menyeringai', (k) => { smile(k).rotation.z = PI + 0.35; }],
    kucing: ['Mulut kucing', (k) => k.both((s) => smile(k, 0.018, undefined, [s * 0.018, -0.072, -0.14]))],
    manyun: ['Manyun', (k) => k.ball(0.022, lip(k), [0, -0.078, -0.14], k.head, [1, 0.8, 0.8])],
    bebek: ['Mulut bebek', (k) => k.box(0.08, 0.032, 0.05, 0.014, k.M(0xf59e0b), [0, -0.075, -0.155], k.head)],
    merah: ['Lipstik merah', (k) => k.ball(0.028, k.M(0xd01b3a, 0.3), [0, -0.078, -0.136], k.head, [1.3, 0.55, 0.4])],
    pink: ['Lipstik pink', (k) => k.ball(0.028, k.M(0xf472b6, 0.3), [0, -0.078, -0.136], k.head, [1.3, 0.55, 0.4])],
    ungu: ['Lipstik ungu', (k) => k.ball(0.028, k.M(0x6d28d9, 0.3), [0, -0.078, -0.136], k.head, [1.3, 0.55, 0.4])],
    zigzag: ['Gugup', (k) => [-2, -1, 0, 1, 2].forEach((i) => line(k, i * 0.018, -0.078, 0.024, i % 2 ? -0.6 : 0.6, 0x7a2f2a))],
    peluit: ['Bersiul', (k) => k.ring(0.013, 0.007, lip(k), [0.02, -0.078, -0.142], k.head)],
    permen: ['Makan permen', (k) => { smile(k); k.box(0.008, 0.008, 0.09, 0.002, k.M(0xffffff), [0.035, -0.082, -0.175], k.head); k.ball(0.022, k.M(0xec4899), [0.035, -0.082, -0.225], k.head); }],
    balon: ['Permen karet', (k) => k.ball(0.05, k.M(0xf9a8d4, 0.2), [0, -0.085, -0.18], k.head)],
  };

  /* mulut bicara: rongga, dua bibir, gigi & lidah; menggantikan mulut diam selama bersuara */
  const TALK_LIP = { merah: 0xd01b3a, pink: 0xf472b6, ungu: 0x6d28d9, bebek: 0xf59e0b };
  function talkMouth(k, id) {
    const g = new k.T.Group(); g.position.set(0, -0.082, -0.143); g.visible = false; k.head.add(g);
    const lm = lip(k, TALK_LIP[id]);
    return {
      talk: g,
      cavity: k.ball(0.03, k.M(0x4a1418), [0, 0, 0.006], g),
      up: k.ball(0.03, lm, [0, 0, -0.002], g),
      lo: k.ball(0.03, lm, [0, 0, -0.002], g),
      teeth: k.box(0.03, 0.01, 0.006, 0.002, k.M(0xffffff, 0.3), [0, 0, -0.004], g),
      tongue: k.ball(0.016, k.M(0xf06080), [0, 0, 0], g),
    };
  }
  // v: bentuk dari DDLip (null / v.on false = kembali ke mulut pilihan)
  function talk(parts, v) {
    const m = parts.mouth; if (!m) return;
    const on = !!(v && v.on);
    m.talk.visible = on; m.still.visible = !on;
    if (!on) return;
    m.talk.position.y = -0.082 - 0.009 * v.open; // rahang turun agar bibir atas tidak menabrak hidung
    const w = 0.95 + 0.5 * v.wide - 0.45 * v.round, h = 0.05 + 0.95 * v.open, hy = 0.03 * h;
    m.cavity.scale.set(w, h, 0.25);
    m.up.scale.set(w * 1.05, 0.16, 0.3); m.up.position.y = hy;
    m.lo.scale.set(w * 0.95, 0.2, 0.3); m.lo.position.y = -hy;
    m.teeth.visible = v.teeth || v.open > 0.35; m.teeth.scale.x = w; m.teeth.position.y = v.teeth ? 0 : Math.max(0, hy - 0.009);
    m.tongue.visible = v.open > 0.45; m.tongue.scale.set(w * 1.1, h * 0.6, 0.2); m.tongue.position.y = -hy * 0.5;
  }

  /* ---------- tambahan wajah ---------- */
  const must = (k, w, h, curl) => k.both((s) => { k.box(w, h, 0.022, h / 3, k.hm, [s * w * 0.45, -0.055, -0.148], k.head).rotation.z = s * -0.18; if (curl) k.ball(0.014, k.hm, [s * (w + 0.008), -0.052, -0.146], k.head); });
  const beard = (k, w, h, y) => k.box(w, h, 0.07, 0.025, k.hm, [0, y, -0.12], k.head);
  const sideburn = (k) => k.both((s) => k.box(0.025, 0.16, 0.07, 0.01, k.hm, [s * 0.152, -0.04, -0.1], k.head));
  const patch = (k, col, x, y, w, h, rz = 0) => { k.box(w, h, 0.008, 0.002, k.M(col), [x, y, -0.143], k.head).rotation.z = rz; };
  const FACE = {
    none: ['Tanpa'],
    blush: ['Pipi merona', (k) => k.both((s) => k.ball(0.028, k.M(0xf2788a, 0.9), [s * 0.1, -0.05, -0.129], k.head, [1.1, 0.65, 0.3]))],
    bintik: ['Bintik wajah', (k) => k.both((s) => [[0.085, -0.045], [0.11, -0.035], [0.105, -0.062]].forEach(([x, y]) => k.ball(0.007, k.M(0x9a5b36), [s * x, y, -0.14], k.head)))],
    tahilalat: ['Tahi lalat', (k) => k.ball(0.01, k.M(0x2a1a12), [0.085, -0.075, -0.14], k.head)],
    plester: ['Plester', (k) => { patch(k, 0xd9a577, 0.095, -0.05, 0.065, 0.024, 0.4); patch(k, 0xc08a5c, 0.095, -0.05, 0.022, 0.02, 0.4); }],
    luka: ['Bekas luka', (k) => { patch(k, 0xa8503c, -0.075, 0.01, 0.012, 0.13, 0.35); [0.035, -0.035].forEach((y) => patch(k, 0xa8503c, -0.075 - y * 0.35, y, 0.035, 0.008, 0.35)); }],
    catperang: ['Cat perang', (k) => k.both((s) => [-0.042, -0.064].forEach((y, i) => patch(k, i ? 0x16a34a : 0xdc2626, s * 0.1, y, 0.07, 0.015)))],
    airmata: ['Air mata', (k) => k.ball(0.017, k.M(0x60a5fa, 0.2), [-0.085, -0.055, -0.14], k.head, [0.8, 1.4, 0.6])],
    tato: ['Tato bintang', (k) => k.star(0.024, k.M(0x1d4ed8), [0.102, -0.045, -0.145], k.head)],
    badut: ['Hidung badut', (k) => k.ball(0.035, k.M(0xe11d1d, 0.4), [0, -0.035, -0.155], k.head)],
    mancung: ['Hidung mancung', (k) => { k.cone(0.025, 0.07, k.skin, [0, -0.035, -0.165], k.head, 10).rotation.x = -PI / 2; }],
    masker: ['Masker medis', (k) => { k.box(0.2, 0.11, 0.03, 0.012, k.M(0x8ecae6), [0, -0.08, -0.16], k.head); k.both((s) => k.box(0.065, 0.008, 0.008, 0.002, k.M(0xffffff), [s * 0.13, -0.045, -0.148], k.head)); }],
    maskerhitam: ['Masker hitam', (k) => { k.box(0.22, 0.12, 0.035, 0.016, k.M(0x17181f), [0, -0.08, -0.158], k.head); k.both((s) => k.box(0.055, 0.008, 0.008, 0.002, k.M(0x17181f), [s * 0.137, -0.045, -0.145], k.head)); }],
    kumis: ['Kumis', (k) => must(k, 0.055, 0.022)],
    kumistebal: ['Kumis tebal', (k) => must(k, 0.065, 0.042)],
    kumislancip: ['Kumis lancip', (k) => must(k, 0.07, 0.02, 1)],
    goatee: ['Janggut dagu', (k) => beard(k, 0.075, 0.07, -0.14)],
    jenggot: ['Jenggot', (k) => { beard(k, 0.22, 0.07, -0.135); sideburn(k); }],
    jenggotpanjang: ['Jenggot panjang', (k) => { beard(k, 0.2, 0.08, -0.14); k.cone(0.09, 0.2, k.hm, [0, -0.25, -0.12], k.head, 10).rotation.x = PI; must(k, 0.065, 0.03); }],
    brewok: ['Brewok', (k) => { beard(k, 0.31, 0.085, -0.125); sideburn(k); must(k, 0.065, 0.028); }],
    cambang: ['Cambang', sideburn],
    perban: ['Perban kepala', (k) => { k.box(0.34, 0.045, 0.32, 0.01, k.M(0xf5f5f4), [0, 0.085, 0], k.head).rotation.z = 0.08; k.ball(0.018, k.M(0xdc2626), [0.09, 0.093, -0.163], k.head, [1, 1, 0.3]); }],
  };

  /* ---------- topi: [label, gambar, opsi] (cover = menutup puncak rambut) ---------- */
  const brim = (k, r, y, m = k.hat) => k.cyl(r, r, 0.022, m, [0, y, 0], k.head);
  const beanie = (k) => { k.box(0.35, 0.15, 0.33, 0.07, k.hat, [0, 0.19, 0.005], k.head); k.box(0.36, 0.05, 0.34, 0.015, k.hatDark, [0, 0.13, 0.005], k.head); };
  const cap = (k, dir) => { k.box(0.34, 0.14, 0.33, 0.06, k.hat, [0, 0.2, 0], k.head); k.box(0.3, 0.025, 0.2, 0.012, k.hat, [0, 0.145, dir * 0.22], k.head); };
  const band = (k, m) => k.box(0.355, 0.03, 0.335, 0.01, m, [0, 0.13, 0.005], k.head);
  const ears = (k, draw) => { band(k, k.hatDark); k.both(draw); };
  const bow = (k, m, x, y, z, par, sc = 1) => {
    [-1, 1].forEach((s) => {
      k.box(0.06 * sc, 0.042 * sc, 0.022, 0.01, m, [x + s * 0.034 * sc, y, z], par).rotation.z = s * 0.4;
      k.box(0.02 * sc, 0.065 * sc, 0.012, 0.005, m, [x + s * 0.018 * sc, y - 0.042 * sc, z + 0.004], par).rotation.z = s * 0.35;
    });
    k.ball(0.017 * sc, m, [x, y, z - 0.008], par);
  };
  const flower = (k, m, x, y, z, r, par = k.head) => {
    for (let i = 0; i < 5; i++) k.ball(r * 0.75, m, [x + Math.sin(i * PI * 0.4) * r, y + Math.cos(i * PI * 0.4) * r, z], par, [1, 1, 0.45]);
    k.ball(r * 0.6, k.gold, [x, y, z - r * 0.35], par);
  };
  /* ---------- jilbab: kain dibentuk dari cincin superelips; θ = 0 menghadap depan (-z) ---------- */
  // tudung (koordinat kepala): [y, setengah lebar, depan, belakang, setengah lebar bukaan wajah]
  const HOOD = [
    [0.208, 0.004, 0.004, 0.004, 0], [0.2, 0.078, 0.078, 0.08, 0], [0.18, 0.13, 0.128, 0.132, 0], [0.148, 0.167, 0.161, 0.166, 0],
    [0.11, 0.184, 0.173, 0.181, 0], [0.085, 0.188, 0.176, 0.186, 0.082], [0.05, 0.189, 0.177, 0.188, 0.12], [0.005, 0.187, 0.177, 0.186, 0.134],
    [-0.045, 0.181, 0.174, 0.18, 0.127], [-0.095, 0.17, 0.17, 0.169, 0.102], [-0.128, 0.162, 0.165, 0.16, 0.064], [-0.148, 0.156, 0.161, 0.154, 0],
    [-0.21, 0.15, 0.145, 0.14, 0],
  ];
  // n = eksponen superelips; kepala kotak butuh penampang lebih persegi agar sudutnya tidak menembus kain
  const sup = (v, n) => Math.sign(v) * Math.abs(v) ** (2 / n);
  const rowAt = (rows, y) => {
    let i = 1;
    while (i < rows.length - 1 && rows[i][0] > y) i++;
    const a = rows[i - 1], b = rows[i], t = Math.min(1, Math.max(0, (a[0] - y) / (a[0] - b[0])));
    return a.map((v, j) => v + (b[j] - v) * t);
  };
  const ringPt = ([y, a, f, b], th, lift = 0, n = 2.4) => [sup(Math.sin(th), n) * (a + lift), y, -sup(Math.cos(th), n) * ((Math.cos(th) > 0 ? f : b) + lift)];
  const openAt = ([, a, , , w], n) => (w ? Math.asin(Math.min(1, w / a) ** (n / 2)) : 0);
  const surface = (k, pts, cols, m, par) => {
    if (k.low) { const all = cols + 1; pts = pts.filter((_, i) => i % all % 2 === 0); cols /= 2; }
    const n = cols + 1, idx = [], g = new k.T.BufferGeometry();
    for (let i = 0; i + n + 1 < pts.length; i++) if (i % n < cols) idx.push(i, i + 1, i + n, i + 1, i + n + 1, i + n);
    g.setAttribute('position', new k.T.Float32BufferAttribute(pts.flat(), 3));
    g.setAttribute('uv', new k.T.Float32BufferAttribute(pts.flatMap((_, i) => [(i % n) / cols, Math.floor(i / n) / (pts.length / n)]), 2));
    g.setIndex(idx); g.computeVertexNormals();
    // samakan normal di sambungan depan agar tidak tampak garis
    const nm = g.attributes.normal;
    for (let i = 0; i < pts.length; i += n) {
      const j = i + cols;
      if (Math.hypot(...pts[i].map((v, a) => v - pts[j][a])) > 1e-6) continue;
      const v = new k.T.Vector3().fromBufferAttribute(nm, i).add(new k.T.Vector3().fromBufferAttribute(nm, j)).normalize();
      nm.setXYZ(i, v.x, v.y, v.z); nm.setXYZ(j, v.x, v.y, v.z);
    }
    m.side = k.T.DoubleSide;
    return k.mesh(g, m, [0, 0, 0], par);
  };
  const tube = (k, pts, r, m, par, closed) => k.mesh(new k.T.TubeGeometry(new k.T.CatmullRomCurve3(pts.map((p) => new k.T.Vector3(...p)), closed), pts.length * (k.low ? 1 : 3), r, k.low ? 3 : 6, closed), m, [0, 0, 0], par);
  const hood = (k) => {
    const rows = [];
    for (let i = 1; i < HOOD.length; i++) [0, 0.5].forEach((t) => rows.push(HOOD[i - 1].map((v, j) => v + (HOOD[i][j] - v) * t)));
    rows.push(HOOD[HOOD.length - 1]);
    const n = k.hoodN;
    surface(k, rows.flatMap((r) => { const o = openAt(r, n); return Array.from({ length: 41 }, (_, j) => ringPt(r, o + (2 * PI - 2 * o) * j / 40, 0, n)); }), 40, k.hat, k.head);
    // lis bukaan wajah dan ciput di dahi
    const open = rows.filter((r) => r[4] > 0 && r[0] > -0.145);
    const side = (s) => open.map((r) => ringPt(r, s * openAt(r, n), 0.001, n));
    const top = ringPt(rowAt(HOOD, 0.108), 0, 0, n), chin = ringPt(rowAt(HOOD, -0.145), 0, 0, n);
    tube(k, [top, ...side(1), chin, ...side(-1).reverse()], 0.009, k.hat, k.head, true);
    tube(k, [-0.11, -0.065, 0, 0.065, 0.11].map((x) => [x, 0.098 - x * x * 2.6, -0.163 + x * x * 1.4]), 0.012, k.hatDark, k.head);
  };
  // juntaian menempel di badan (koordinat badan) sehingga tidak ikut berputar bersama kepala
  const drapeRows = (k, kind) => {
    const a = k.tw / 2 + 0.047, f = Math.max(0.172, -k.zf + 0.022), b = 0.162;
    const neck = [[0.262, 0.13, 0.14, 0.125], [0.225, Math.max(0.158, a * 0.7), f * 0.95, 0.145]];
    if (kind === 'sport') return [...neck, [0.19, Math.max(0.185, a * 0.9), f * 0.97, 0.152], [0.135, a * 0.95, f, 0.156]];
    const rows = [...neck, [0.18, a * 0.95, f * 0.98, 0.156], [0.125, a, f, 0.16], [0.035, a * 1.04, f * 1.03, b]];
    if (kind === 'syari') rows.push([-0.06, a * 1.1, f * 1.08, b * 1.04], [-0.17, a * 1.17, f * 1.13, b * 1.08]);
    return rows;
  };
  const drape = (kind) => (k) => {
    const rows = drapeRows(k, kind), last = rows.length - 1;
    const ring = (r, i) => Array.from({ length: 49 }, (_, j) => {
      const th = 2 * PI * j / 48, t = i / last, c = Math.cos(th);
      const fold = 1 + 0.035 * t * t * Math.cos(9 * th), dip = (kind === 'sport' ? 0.025 : c > 0 ? 0.07 : 0.035) * t * t * c ** 4;
      const p = ringPt(r, th);
      return [p[0] * fold, p[1] - dip, p[2] * fold];
    });
    const rings = rows.map(ring);
    surface(k, rings.flat(), 48, k.hat, k.torso);
    tube(k, rings[last].slice(0, 48), 0.007, kind ? k.hatDark : k.hat, k.torso, true);
  };
  const veil = (kind) => ({ cover: 1, noHair: 1, drape: drape(kind) });
  // tempatkan hiasan di permukaan tudung, menghadap keluar
  const onHood = (k, y, th, lift = 0.012) => {
    const r = rowAt(HOOD, y), g = new k.T.Group(), c = Math.cos(th), n = k.hoodN;
    const slope = (v) => Math.sign(v) * Math.abs(v) ** ((2 * (n - 1)) / n);
    g.position.set(...ringPt(r, th, lift, n));
    g.rotation.y = -Math.atan2(slope(Math.sin(th)) / r[1], slope(c) / (c > 0 ? r[2] : r[3]));
    k.head.add(g); return g;
  };
  // pashmina: helai selendang melintang di dada lalu menjuntai di kiri, dengan lipatan
  const sash = (k) => {
    const f = Math.max(0.172, -k.zf + 0.022) + 0.014, a = k.tw / 2;
    const path = new k.T.CatmullRomCurve3([[-a * 0.95, 0.215, -f * 0.7], [-a * 0.35, 0.14, -f], [a * 0.25, 0.1, -f - 0.008], [a * 0.6, 0.02, -f - 0.012], [a * 0.68, -0.14, -f - 0.004]].map((p) => new k.T.Vector3(...p)));
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, p = path.getPoint(t), d = path.getTangent(t), w = 0.03 + t * 0.026;
      const side = new k.T.Vector3(d.y, -d.x, 0).normalize();
      [-1, -0.5, 0, 0.5, 1].forEach((u, j) => pts.push([p.x + side.x * w * u, p.y + side.y * w * u, p.z - (j % 2 ? 0.011 : 0)]));
    }
    surface(k, pts, 4, k.hatDark, k.torso);
  };
  const HATS = {
    none: ['Tanpa'],
    bisbol: ['Topi bisbol', (k) => { cap(k, -1); k.box(0.07, 0.07, 0.012, 0.015, k.M(0xffffff), [0, 0.21, -0.168], k.head); k.ball(0.028, k.M(0xffffff), [0, 0.285, 0], k.head); }, { cover: 1 }],
    terbalik: ['Bisbol terbalik', (k) => { cap(k, 1); k.ball(0.028, k.M(0xffffff), [0, 0.285, 0], k.head); }, { cover: 1 }],
    kupluk: ['Kupluk', beanie, { cover: 1 }],
    pompom: ['Kupluk pompom', (k) => { beanie(k); k.ball(0.065, k.M(0xffffff, 0.9), [0, 0.3, 0], k.head); }, { cover: 1 }],
    fedora: ['Fedora', (k) => { brim(k, 0.25, 0.175); k.cyl(0.13, 0.17, 0.14, k.hat, [0, 0.25, 0], k.head); k.cyl(0.171, 0.174, 0.035, k.M(0x17181f), [0, 0.205, 0], k.head); }, { cover: 1 }],
    koboi: ['Koboi', (k) => { brim(k, 0.31, 0.18); k.cyl(0.11, 0.17, 0.17, k.hat, [0, 0.27, 0], k.head); k.both((s) => { k.box(0.1, 0.02, 0.28, 0.008, k.hat, [s * 0.3, 0.215, 0], k.head).rotation.z = s * 0.6; }); }, { cover: 1 }],
    jerami: ['Topi jerami', (k) => { const m = k.M(0xe8c66a, 0.95); brim(k, 0.32, 0.17, m); k.cyl(0.15, 0.175, 0.11, m, [0, 0.23, 0], k.head); k.cyl(0.176, 0.178, 0.035, k.hat, [0, 0.195, 0], k.head); }, { cover: 1 }],
    pesulap: ['Topi pesulap', (k) => { brim(k, 0.23, 0.185); k.cyl(0.14, 0.14, 0.26, k.hat, [0, 0.32, 0], k.head); k.cyl(0.143, 0.143, 0.045, k.M(0xb91c1c), [0, 0.22, 0], k.head); }, { cover: 1 }],
    wisuda: ['Toga wisuda', (k) => { beanie(k); k.box(0.42, 0.022, 0.42, 0.004, k.hat, [0, 0.285, 0], k.head).rotation.y = PI / 4; k.box(0.012, 0.16, 0.012, 0.003, k.M(0xfacc15), [0.2, 0.21, -0.02], k.head); }, { cover: 1 }],
    mahkota: ['Mahkota', (k) => { const g = k.M(0xf5c542, 0.25, 0.8); k.cyl(0.15, 0.15, 0.07, g, [0, 0.23, 0], k.head); for (let i = 0; i < 6; i++) { const a = i * PI / 3; k.cone(0.035, 0.09, g, [Math.sin(a) * 0.13, 0.305, Math.cos(a) * 0.13], k.head, 4); } k.ball(0.025, k.hat, [0, 0.23, -0.152], k.head); }],
    tiara: ['Tiara', (k) => { const g = k.M(0xe5e7eb, 0.2, 0.9); [-0.1, -0.05, 0, 0.05, 0.1].forEach((x) => k.cone(0.022, 0.1 - Math.abs(x) * 0.5, g, [x, 0.235 - Math.abs(x) * 0.2, -0.12], k.head, 4)); k.ball(0.022, k.hat, [0, 0.215, -0.14], k.head); }],
    pita: ['Pita', (k) => { k.both((s) => { k.box(0.11, 0.08, 0.05, 0.022, k.hat, [0.08 + s * 0.06, 0.225, -0.08], k.head).rotation.z = s * 0.4; }); k.ball(0.03, k.hatDark, [0.08, 0.225, -0.09], k.head); }],
    bandana: ['Bandana', (k) => { k.box(0.35, 0.1, 0.33, 0.04, k.hat, [0, 0.17, 0.003], k.head); k.both((s) => { k.box(0.04, 0.14, 0.03, 0.012, k.hat, [s * 0.04, 0.08, 0.2], k.head).rotation.z = s * 0.5; }); }, { cover: 1 }],
    peci: ['Peci', (k) => k.box(0.3, 0.11, 0.29, 0.03, k.hat, [0, 0.22, 0], k.head), { cover: 1 }],
    proyek: ['Helm proyek', (k) => { k.ball(0.2, k.hat, [0, 0.16, 0], k.head, [1, 0.75, 1]); brim(k, 0.23, 0.155); }, { cover: 1 }],
    sepeda: ['Helm sepeda', (k) => { k.ball(0.2, k.hat, [0, 0.16, 0.01], k.head, [1, 0.7, 1.12]); [-0.08, 0, 0.08].forEach((x) => k.box(0.025, 0.03, 0.3, 0.01, k.M(0x17181f), [x, 0.285 - Math.abs(x) * 0.35, 0.01], k.head)); }, { cover: 1 }],
    koki: ['Topi koki', (k) => { const w = k.M(0xffffff, 0.9); k.cyl(0.15, 0.15, 0.14, w, [0, 0.23, 0], k.head); [[-0.09, 0], [0.09, 0], [0, 0.08], [0, -0.08], [0, 0]].forEach(([x, z]) => k.ball(0.1, w, [x, 0.34, z], k.head)); }, { cover: 1 }],
    penyihir: ['Topi penyihir', (k) => { brim(k, 0.29, 0.18); k.cone(0.17, 0.4, k.hat, [0, 0.39, 0], k.head); k.cyl(0.155, 0.17, 0.04, k.M(0xf5c542), [0, 0.215, 0], k.head); }, { cover: 1 }],
    natal: ['Topi Santa', (k) => { const r = k.M(0xc81e2c); k.cone(0.175, 0.32, r, [0.02, 0.32, 0.02], k.head).rotation.z = -0.3; k.box(0.36, 0.07, 0.34, 0.03, k.M(0xffffff, 0.9), [0, 0.165, 0], k.head); k.ball(0.05, k.M(0xffffff, 0.9), [0.12, 0.46, 0.02], k.head); }, { cover: 1 }],
    pesta: ['Topi pesta', (k) => { k.cone(0.1, 0.28, k.hat, [0, 0.33, 0], k.head); k.ball(0.04, k.M(0xfacc15), [0, 0.48, 0], k.head); }],
    kucing: ['Telinga kucing', (k) => ears(k, (s) => { k.cone(0.065, 0.13, k.hat, [s * 0.11, 0.26, 0], k.head, 4).rotation.z = s * -0.25; k.cone(0.033, 0.07, k.M(0xf9a8d4), [s * 0.11, 0.25, -0.035], k.head, 4).rotation.z = s * -0.25; })],
    kelinci: ['Telinga kelinci', (k) => ears(k, (s) => { k.box(0.08, 0.28, 0.05, 0.03, k.hat, [s * 0.09, 0.36, 0], k.head).rotation.z = s * -0.18; k.box(0.04, 0.2, 0.01, 0.005, k.M(0xf9a8d4), [s * 0.09, 0.36, -0.028], k.head).rotation.z = s * -0.18; })],
    beruang: ['Telinga beruang', (k) => ears(k, (s) => { k.ball(0.07, k.hat, [s * 0.14, 0.23, 0], k.head, [1, 1, 0.6]); k.ball(0.035, k.hatDark, [s * 0.14, 0.23, -0.04], k.head, [1, 1, 0.4]); })],
    tanduk: ['Tanduk', (k) => k.both((s) => { k.cone(0.045, 0.16, k.hat, [s * 0.12, 0.25, -0.05], k.head, 8).rotation.z = s * -0.45; })],
    viking: ['Helm viking', (k) => { k.ball(0.2, k.M(0x9ca3af, 0.3, 0.8), [0, 0.15, 0], k.head, [1, 0.8, 1]); k.both((s) => { k.cone(0.055, 0.22, k.M(0xf5f0dc), [s * 0.24, 0.27, 0], k.head, 10).rotation.z = s * -0.8; }); }, { cover: 1 }],
    halo: ['Halo malaikat', (k) => { k.ring(0.12, 0.018, k.M(0xfde047, 0.3, 0.5), [0, 0.38, 0], k.head).rotation.x = PI / 2; }],
    bunga: ['Mahkota bunga', (k) => { for (let i = 0; i < 10; i++) { const a = i * PI / 5; k.ball(0.038, k.M([0xf472b6, 0xfacc15, 0xf8fafc, 0xa78bfa][i % 4]), [Math.sin(a) * 0.16, 0.19, Math.cos(a) * 0.15], k.head); } }],
    antena: ['Antena alien', (k) => ears(k, (s) => { k.box(0.012, 0.18, 0.012, 0.004, k.hatDark, [s * 0.09, 0.28, 0], k.head).rotation.z = s * -0.3; k.ball(0.035, k.M(0x4ade80), [s * 0.118, 0.37, 0], k.head); })],
    hijab: ['Hijab', hood, veil()],
    hijabpita: ['Hijab pita', (k) => { hood(k); const g = onHood(k, 0.12, 0.9, 0.016); g.rotation.z = -0.25; bow(k, k.M(new k.T.Color(k.hat.color).offsetHSL(0, 0.05, -0.28)), 0, 0, 0, g, 1.7); k.ball(0.014, k.gold, [0, 0, -0.035], g); }, veil()],
    hijabbunga: ['Hijab bunga', (k) => { hood(k); [[0.128, 0.68, 0.031, 0], [0.088, 0.98, 0.024, 1], [0.038, 1.08, 0.019, 0]].forEach(([y, th, r, alt]) => flower(k, alt ? k.M(0xf9a8d4) : k.white, 0, 0, 0, r, onHood(k, y, th, 0.009))); }, veil()],
    pashmina: ['Pashmina', hood, { cover: 1, noHair: 1, drape: (k) => { drape()(k); sash(k); } }],
    syari: ['Hijab syar\'i', hood, veil('syari')],
    hijabsport: ['Hijab sport', (k) => { hood(k); tube(k, Array.from({ length: 32 }, (_, i) => ringPt(rowAt(HOOD, 0.122), i / 32 * 2 * PI, 0.001, k.hoodN)), 0.006, k.white, k.head, true); }, veil('sport')],
  };

  /* ---------- kacamata ---------- */
  const lensM = (k, col, op) => new k.T.MeshStandardMaterial({ color: col, transparent: op < 1, opacity: op, roughness: 0.05 });
  const temple = (k) => k.both((s) => k.box(0.008, 0.008, 0.12, 0.002, k.glass, [s * 0.155, 0.03, -0.09], k.head));
  const bridge = (k) => k.box(0.035, 0.008, 0.012, 0.003, k.glass, [0, 0.015, -0.152], k.head);
  const rect = (k, x, w, h, m) => { k.both((s) => { k.box(w, 0.008, 0.012, 0.003, k.glass, [x, -0.006 + s * h / 2, -0.152], k.head); k.box(0.008, h, 0.012, 0.003, k.glass, [x + s * w / 2, -0.006, -0.152], k.head); }); k.box(w, h, 0.003, 0.001, m, [x, -0.006, -0.15], k.head); };
  const frames = (w, h, col = 0x9dd0ff, op = 0.3) => (k) => { const m = lensM(k, col, op); k.both((s) => rect(k, s * 0.07, w, h, m)); bridge(k); temple(k); };
  const rounds = (r, col = 0x9dd0ff, op = 0.3) => (k) => { const m = lensM(k, col, op); k.both((s) => { k.ring(r, 0.006, k.glass, [s * 0.07, -0.006, -0.153], k.head); k.ball(r, m, [s * 0.07, -0.006, -0.15], k.head, [1, 1, 0.06]); }); bridge(k); temple(k); };
  const shaped = (kind, col) => (k) => { const m = k.M(col, 0.2); k.both((s) => k[kind](0.058, m, [s * 0.07, -0.006, -0.154], k.head)); bridge(k); temple(k); };
  const strap = (k) => k.box(0.335, 0.025, 0.3, 0.006, k.glassDark, [0, 0, 0.002], k.head);
  const GLASSES = {
    none: ['Tanpa'],
    kotak: ['Kotak', frames(0.105, 0.088)],
    bulat: ['Bulat', rounds(0.05)],
    mini: ['Bulat mini', rounds(0.032)],
    jumbo: ['Jumbo', frames(0.13, 0.125)],
    tipis: ['Persegi tipis', frames(0.11, 0.05)],
    hitam: ['Kacamata hitam', frames(0.11, 0.075, 0x0b0d12, 0.95)],
    bulathitam: ['Bulat hitam', rounds(0.05, 0x0b0d12, 0.95)],
    aviator: ['Aviator', rounds(0.058, 0x7a5a20, 0.75)],
    gaya: ['Lensa warna', rounds(0.052, 0xec4899, 0.65)],
    setengah: ['Baca', (k) => { const m = lensM(k, 0x9dd0ff, 0.3); k.both((s) => { k.box(0.1, 0.008, 0.012, 0.003, k.glass, [s * 0.07, -0.05, -0.155], k.head); k.box(0.09, 0.03, 0.003, 0.001, m, [s * 0.07, -0.035, -0.153], k.head); }); temple(k); }],
    catseye: ['Cat eye', (k) => { frames(0.1, 0.066)(k); k.both((s) => { k.box(0.05, 0.022, 0.014, 0.008, k.glass, [s * 0.128, 0.035, -0.152], k.head).rotation.z = s * 0.6; }); }],
    hati: ['Hati', shaped('heart', 0xe11d48)],
    bintang: ['Bintang', shaped('star', 0xf59e0b)],
    monokel: ['Monokel', (k) => { k.ring(0.048, 0.007, k.glass, [0.07, -0.006, -0.153], k.head); k.box(0.006, 0.17, 0.006, 0.002, k.glass, [0.125, -0.09, -0.15], k.head); }],
    tiga: ['Kacamata 3D', (k) => { rect(k, -0.07, 0.11, 0.075, lensM(k, 0xef4444, 0.65)); rect(k, 0.07, 0.11, 0.075, lensM(k, 0x06b6d4, 0.65)); bridge(k); temple(k); }],
    visor: ['Visor futuris', (k) => { k.box(0.29, 0.07, 0.02, 0.008, lensM(k, 0x22d3ee, 0.75), [0, -0.003, -0.155], k.head); temple(k); }],
    ski: ['Goggle ski', (k) => { k.box(0.3, 0.12, 0.04, 0.02, k.glass, [0, 0, -0.15], k.head); k.box(0.27, 0.09, 0.02, 0.008, lensM(k, 0xf97316, 0.9), [0, 0, -0.168], k.head); strap(k); }],
    renang: ['Kacamata renang', (k) => { k.both((s) => k.ball(0.045, k.glass, [s * 0.07, -0.005, -0.148], k.head, [1, 0.75, 0.6])); strap(k); }],
    vr: ['Headset VR', (k) => { k.box(0.3, 0.13, 0.09, 0.035, k.glass, [0, 0, -0.175], k.head); k.box(0.2, 0.015, 0.008, 0.003, k.M(0x38bdf8), [0, 0, -0.222], k.head); strap(k); }],
    bajak: ['Penutup mata', (k) => { k.ball(0.048, k.M(0x111111), [-0.07, -0.005, -0.148], k.head, [1, 1, 0.35]); strap(k); }],
    topeng: ['Topeng pahlawan', (k) => { k.both((s) => k.ring(0.043, 0.022, k.glass, [s * 0.072, -0.005, -0.142], k.head)); strap(k); }],
    piksel: ['Piksel "cool"', (k) => { const m = k.M(0x050505); k.box(0.29, 0.02, 0.014, 0.001, m, [0, 0.025, -0.153], k.head); k.both((s) => { k.box(0.09, 0.03, 0.014, 0.001, m, [s * 0.075, 0, -0.153], k.head); k.box(0.055, 0.025, 0.014, 0.001, m, [s * 0.07, -0.026, -0.153], k.head); }); temple(k); }],
  };

  /* ---------- badan wanita: satu permukaan mulus, baris = [y, setengah lebar, tebal depan, tebal belakang] ---------- */
  const UPPER = [[0.232, 0.06, 0.055, 0.055], [0.222, 0.115, 0.09, 0.09], [0.19, 0.162, 0.11, 0.11], [0.13, 0.172, 0.13, 0.115], [0.085, 0.166, 0.132, 0.113]];
  const HIPS = [[-0.11, 0.146, 0.113, 0.113], [-0.15, 0.174, 0.122, 0.127], [-0.21, 0.185, 0.125, 0.132], [-0.265, 0.178, 0.116, 0.122], [-0.295, 0.13, 0.08, 0.09]];
  const FIT = [...UPPER, [0.025, 0.138, 0.114, 0.106], [-0.04, 0.13, 0.108, 0.103], [-0.11, 0.146, 0.113, 0.113]];
  // atasan longgar (hoodie, jaket, dll.) jatuh lurus, tidak mengikuti pinggang
  const LOOSE = [...UPPER, [0.025, 0.165, 0.127, 0.115], [-0.04, 0.162, 0.124, 0.117], [-0.11, 0.166, 0.126, 0.126]];
  // tonjolan dada di permukaan depan; kain longgar menyamarkannya
  FIT.bust = 0.046; LOOSE.bust = 0.034;
  const bust = (amp, x, y) => {
    if (!amp) return 0;
    const side = Math.abs(x), across = side < 0.066 ? 0.76 + 0.24 * Math.sin(side / 0.066 * PI / 2) : Math.exp(-(((side - 0.066) / 0.055) ** 2));
    return amp * across * Math.exp(-(((y - 0.08) / (y > 0.08 ? 0.07 : 0.042)) ** 2));
  };
  const at = (rows, y) => {
    const i = rows.findIndex((r) => r[0] <= y);
    if (i <= 0) return rows[i ? rows.length - 1 : 0];
    const a = rows[i - 1], b = rows[i], t = (a[0] - y) / (a[0] - b[0]);
    return a.map((v, j) => v + (b[j] - v) * t);
  };
  // penampang persegi membulat: (x/lebar)^4 + (z/tebal)^4 = 1
  const frontDepth = (rows, x, y) => { const [, w, f] = at(rows, y); return f * (1 - Math.min(0.92, Math.abs(x) / w) ** 4) ** 0.25 + bust(rows.bust, x, y); };
  function loft(k, rows, m, v0, vh, cap, amp = rows.bust) {
    const N = k.low ? 16 : 40, pos = [], uv = [], idx = [];
    // baris dirapatkan supaya lekuknya mulus
    const fine = rows.flatMap((r, i) => {
      const next = rows[i + 1];
      if (!next) return [r];
      const n = Math.ceil((r[0] - next[0]) / (k.low ? 0.06 : 0.018)) || 1;
      return Array.from({ length: n }, (_, s) => r.map((v, j) => v + (next[j] - v) * s / n));
    });
    const all = cap ? [[rows[0][0], 0, 0, 0], ...fine, [rows[rows.length - 1][0], 0, 0, 0]] : fine;
    all.forEach(([y, w, f, b]) => {
      for (let j = 0; j <= N; j++) {
        const a = 2 * PI * j / N, c = Math.cos(a), s = Math.sin(a), x = w * Math.sign(c) * Math.sqrt(Math.abs(c));
        const extra = w && s < 0 ? bust(amp, x, y) * Math.min(1, -s * 3) : 0;
        pos.push(x, y, (s < 0 ? f : b) * Math.sign(s) * Math.sqrt(Math.abs(s)) - extra);
        uv.push(Math.abs(j / (N / 2) - 1), (y - v0) / vh);
      }
    });
    for (let r = 0; r < all.length - 1; r++) for (let j = 0; j < N; j++) {
      const a = r * (N + 1) + j, b = a + N + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b); // berlawanan jarum jam dilihat dari luar, kalau dibalik badannya tembus
    }
    const g = new k.T.BufferGeometry();
    g.setAttribute('position', new k.T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new k.T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const o = new k.T.Mesh(g, m); k.torso.add(o); return o;
  }
  // sabuk / obi / karet baju yang melingkari badan
  const belt = (k, y, h, m, extra, depth = 0.265) => {
    if (!k.fem) return k.box(k.tw + extra, h, depth, 0.015, m, [0, y, 0], k.torso);
    const lift = extra / 4 + 0.002;
    return loft(k, [y + h / 2, y, y - h / 2].map((v) => { const [, w, f, b] = at(v < -0.11 ? HIPS : k.shape, v); return [v, w + lift, f + lift, b + lift]; }), m, y - h / 2, h, false, k.shape.bust);
  };
  const bake = (o, move) => {
    o.updateMatrix();
    const old = o.geometry, g = o.geometry = old.clone().applyMatrix4(o.matrix), p = g.attributes.position;
    old.dispose(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
    for (let i = 0; i < p.count; i++) move(p, i);
    p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
  };
  // hiasan depan dibuat untuk dada datar (z -0.125), lalu dilekukkan mengikuti badan wanita
  const hug = (k, from) => k.torso.children.slice(from).forEach((o) => {
    const offset = (x, y) => 0.125 - frontDepth(y < -0.11 ? HIPS : k.shape, x, y);
    if (!o.isMesh) { if (o.position.z < -0.06) o.position.z += offset(o.position.x, o.position.y); return; }
    o.updateMatrix(); o.geometry.computeBoundingBox();
    const c = o.geometry.boundingBox.clone().applyMatrix4(o.matrix);
    if (c.max.z > 0 || c.min.z + c.max.z > -0.12) return;
    // bilah tipis dirapatkan dulu supaya bisa melengkung tanpa terpotong badan
    const { type, parameters: q } = o.geometry;
    if (type === 'BoxGeometry' && q.depth <= 0.013) {
      o.geometry.dispose();
      o.geometry = new k.T.BoxGeometry(q.width, q.height, q.depth, Math.ceil(q.width / 0.022), Math.ceil(q.height / 0.022), 1);
    }
    bake(o, (p, i) => p.setZ(i, p.getZ(i) + offset(p.getX(i), p.getY(i))));
  });

  /* ---------- atasan: [label, lengan (0 tanpa · 1 pendek · 2 panjang), detail, opsi] ---------- */
  const front = (k, w, h, y, m, x = 0, dz = 0, rz = 0) => { const o = k.box(w, h, 0.012, 0.004, m, [x, y, k.zf - dz], k.torso); o.rotation.z = rz; return o; };
  const buttons = (k, m = k.white, x = 0) => [0.12, 0.05, -0.02, -0.09].forEach((y) => k.ball(0.012, m, [x, y, k.zf - 0.01], k.torso));
  const collar = (k, m = k.white) => k.both((s) => front(k, 0.075, 0.04, 0.19, m, s * 0.045, 0.004, s * -0.45));
  const lapel = (k, m) => k.both((s) => front(k, 0.04, 0.19, 0.11, m, s * 0.055, 0.004, s * 0.35));
  const TOPS = {
    kaos: ['Kaos', 1],
    panjang: ['Lengan panjang', 2],
    singlet: ['Singlet', 0],
    polo: ['Polo', 1, (k) => { collar(k, k.trim); [0.14, 0.09].forEach((y) => k.ball(0.011, k.white, [0, y, k.zf - 0.01], k.torso)); }],
    kemeja: ['Kemeja', 2, (k) => { collar(k); buttons(k); }],
    hoodie: ['Hoodie', 2, (k) => {
      // tudung terkulai menempel di punggung atas, kerahnya melingkari leher
      k.ball(0.1, k.shirt, [0, 0.165, 0.1], k.torso, [1.45, 1, 0.75]);
      k.ring(0.088, 0.024, k.shirt, [0, 0.222, 0.012], k.torso).rotation.x = PI / 2;
      belt(k, -0.105, 0.04, k.trim, 0.016); front(k, 0.22, 0.09, -0.035, k.trim);
      k.both((s) => front(k, 0.012, 0.13, 0.12, k.white, s * 0.035, 0.008));
    }, { loose: 1 }],
    jaket: ['Jaket', 2, (k) => { front(k, 0.09, 0.4, 0, k.white); k.both((s) => front(k, 0.012, 0.4, 0, k.dark, s * 0.05, 0.004)); collar(k, k.trim); }, { loose: 1 }],
    kulit: ['Jaket kulit', 2, (k) => { lapel(k, k.dark); front(k, 0.014, 0.4, -0.01, k.gold); k.both((s) => front(k, 0.09, 0.012, -0.08, k.gold, s * 0.1)); }, { color: 0x1c1917, loose: 1 }],
    jas: ['Jas & dasi', 2, (k) => { front(k, 0.11, 0.22, 0.11, k.white); lapel(k, k.trim); front(k, 0.035, 0.2, 0.08, k.accent, 0, 0.008); k.ball(0.014, k.gold, [0, -0.06, k.zf - 0.01], k.torso); }],
    rompi: ['Rompi', 1, (k) => { front(k, 0.1, 0.4, 0, k.white); lapel(k, k.dark); }],
    sweater: ['Sweater', 2, (k) => { [-0.18, 0.2].forEach((y) => belt(k, y, 0.045, k.trim, 0.016)); front(k, 0.22, 0.03, 0.05, k.white); }, { loose: 1 }],
    turtleneck: ['Turtleneck', 2, (k) => k.cyl(0.095, 0.11, 0.09, k.shirt, [0, 0.25, 0], k.torso)],
    jersey: ['Jersey bola', 1, (k) => { front(k, 0.035, 0.14, 0.04, k.white, 0.015, 0.006); front(k, 0.05, 0.03, 0.095, k.white, -0.008, 0.006, 0.5); k.both((s) => {
      const o = k.box(0.015, k.fem ? 0.3 : 0.42, k.fem ? 0.1 : 0.262, 0.004, k.white, [s * (k.tw / 2 + 0.002), k.fem ? 0.03 : 0, 0], k.torso);
      if (k.fem) bake(o, (p, i) => p.setX(i, p.getX(i) + s * (at(k.shape, p.getY(i))[1] - k.tw / 2)));
    }); }],
    varsity: ['Jaket varsity', 2, (k) => { buttons(k); front(k, 0.075, 0.09, 0.08, k.gold, -0.09); belt(k, -0.17, 0.05, k.white, 0.016); }, { sleeve: 0xf1f5f9, loose: 1 }],
    seragam: ['Seragam', 1, (k) => { collar(k, k.trim); buttons(k, k.gold); k.both((s) => front(k, 0.08, 0.06, 0.08, k.trim, s * 0.11)); front(k, 0.04, 0.015, 0.1, k.accent, -0.11, 0.008); }],
    koko: ['Baju koko', 2, (k) => { k.cyl(0.085, 0.09, 0.04, k.trim, [0, 0.24, 0], k.torso); front(k, 0.05, 0.3, 0.06, k.trim); buttons(k); }],
    cardigan: ['Cardigan', 2, (k) => { front(k, 0.1, 0.4, 0, k.white); k.both((s) => front(k, 0.025, 0.4, 0, k.trim, s * 0.062, 0.004)); buttons(k, k.dark, 0.062); }],
    overall: ['Overall', 1, (k) => { front(k, 0.19, 0.18, -0.03, k.denim, 0, 0.006); k.both((s) => { front(k, 0.04, 0.2, 0.14, k.denim, s * 0.09, 0.008); k.ball(0.016, k.gold, [s * 0.075, 0.05, k.zf - 0.018], k.torso); }); }],
    celemek: ['Celemek', 1, (k) => { front(k, 0.22, 0.34, -0.08, k.accent, 0, 0.008); k.both((s) => front(k, 0.018, 0.16, 0.16, k.accent, s * 0.075, 0.008, s * -0.2)); front(k, 0.12, 0.07, -0.12, k.white, 0, 0.016); }],
    kimono: ['Kimono', 2, (k) => { k.both((s) => front(k, 0.05, 0.28, 0.1, k.trim, s * 0.055, s > 0 ? 0.006 : 0.002, s * 0.5)); belt(k, -0.1, 0.08, k.accent, 0.03, 0.28); }, { coat: 0.62 }],
    gaun: ['Gaun', 0, (k) => belt(k, -0.11, 0.035, k.accent, 0.02, 0.27), { coat: 0.52 }],
    jaslab: ['Jas lab', 2, (k) => { lapel(k, k.trim); buttons(k, k.dark, 0.03); front(k, 0.07, 0.07, 0.07, k.trim, 0.11); front(k, 0.012, 0.07, 0.11, k.accent, 0.11, 0.008); }, { color: 0xf8fafc, coat: 0.5, loose: 1 }],
    jubah: ['Gamis / jubah', 2, (k) => { front(k, 0.025, 0.36, 0.02, k.gold); k.ring(0.085, 0.012, k.gold, [0, 0.225, 0], k.torso).rotation.x = PI / 2; }, { coat: 0.78 }],
    zirah: ['Baju zirah', 2, (k) => { const m = k.M(0xb6bec9, 0.25, 0.85); front(k, 0.27, 0.25, 0.04, m, 0, 0.012); k.ball(0.045, k.accent, [0, 0.07, k.zf - 0.025], k.torso, [1, 1, 0.4]); k.arms.forEach((a) => k.ball(0.095, m, [0, 0.02, 0], a, [1, 0.8, 1])); }, { color: 0x8b95a5, loose: 1 }],
    astronot: ['Baju astronot', 2, (k) => { k.box(0.19, 0.12, 0.03, 0.01, k.M(0x94a3b8, 0.3, 0.6), [0, 0.05, k.zf - 0.012], k.torso); [0xef4444, 0x22c55e, 0x3b82f6].forEach((c, i) => k.ball(0.016, k.M(c), [(i - 1) * 0.045, 0.05, k.zf - 0.03], k.torso)); k.ring(0.115, 0.025, k.accent, [0, 0.235, 0], k.torso).rotation.x = PI / 2; }, { color: 0xf1f5f9, loose: 1 }],
  };

  /* ---------- motif atasan (kanvas 128×128) ---------- */
  const each = (step, fn) => { for (let y = 0, r = 0; y < 128; y += step, r++) for (let x = 0, c = 0; x < 128; x += step, c++) fn(x, y, r, c); };
  const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill(); };
  const starPath = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, q = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * q, y - Math.cos(a) * q); } g.fill(); };
  const wave = (g, fy) => { for (let y = 10; y < 140; y += 24) { g.beginPath(); for (let x = 0; x <= 128; x += 4) g.lineTo(x, y + fy(x)); g.stroke(); } };
  const rnd = (i) => { const v = Math.sin(i * 127.1) * 43758.5; return v - Math.floor(v); };
  const MOTIFS = {
    polos: ['Polos'],
    garis: ['Garis datar', (g) => { for (let y = 8; y < 128; y += 32) g.fillRect(0, y, 128, 14); }],
    tegak: ['Garis tegak', (g) => { for (let x = 6; x < 128; x += 24) g.fillRect(x, 0, 9, 128); }],
    miring: ['Garis miring', (g) => { g.lineWidth = 14; for (let x = -128; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 128, 0); g.stroke(); } }],
    catur: ['Papan catur', (g) => each(32, (x, y, r, c) => { if ((r + c) % 2) g.fillRect(x, y, 32, 32); })],
    flanel: ['Flanel', (g) => { g.globalAlpha = 0.5; for (let i = 0; i < 128; i += 40) { g.fillRect(i, 0, 16, 128); g.fillRect(0, i, 128, 16); } }],
    polkadot: ['Polkadot', (g) => each(32, (x, y, r) => circle(g, x + 10 + (r % 2) * 16, y + 14, 7))],
    bintang: ['Bintang', (g) => each(42, (x, y, r) => starPath(g, x + 14 + (r % 2) * 20, y + 18, 13))],
    hati: ['Hati', (g) => each(42, (x, y, r) => { const cx = x + 14 + (r % 2) * 18, cy = y + 16; circle(g, cx - 5, cy, 6); circle(g, cx + 5, cy, 6); g.beginPath(); g.moveTo(cx - 11, cy + 2); g.lineTo(cx, cy + 15); g.lineTo(cx + 11, cy + 2); g.fill(); })],
    loreng: ['Loreng', (g) => { for (let i = 0; i < 34; i++) { g.globalAlpha = i % 2 ? 0.75 : 0.4; g.beginPath(); g.ellipse(rnd(i) * 128, rnd(i + 50) * 128, 8 + rnd(i + 9) * 18, 5 + rnd(i + 3) * 9, rnd(i + 7) * 3, 0, PI * 2); g.fill(); } }],
    kawung: ['Batik kawung', (g) => { g.lineWidth = 3; each(32, (x, y) => { [[16, 4], [16, 28]].forEach(([dx, dy]) => { g.beginPath(); g.ellipse(x + dx, y + dy, 5, 11, 0, 0, PI * 2); g.stroke(); }); [[4, 16], [28, 16]].forEach(([dx, dy]) => { g.beginPath(); g.ellipse(x + dx, y + dy, 11, 5, 0, 0, PI * 2); g.stroke(); }); circle(g, x, y, 3); }); }],
    parang: ['Batik parang', (g) => { g.lineWidth = 4; for (let x = -128; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 128, 0); g.stroke(); for (let t = 8; t < 128; t += 22) { g.beginPath(); g.arc(x + t + 12, 128 - t, 8, PI * 0.2, PI * 1.5); g.stroke(); } } }],
    zigzag: ['Zigzag', (g) => { g.lineWidth = 6; wave(g, (x) => Math.abs((x % 32) - 16) - 8); }],
    ombak: ['Ombak', (g) => { g.lineWidth = 5; wave(g, (x) => Math.sin(x / 128 * PI * 8) * 7); }],
    petir: ['Petir', (g) => each(64, (x, y) => { g.beginPath(); [[34, 4], [14, 34], [28, 34], [20, 60], [50, 24], [34, 24], [46, 4]].forEach(([dx, dy]) => g.lineTo(x + dx, y + dy)); g.fill(); })],
    bunga: ['Bunga', (g) => each(42, (x, y, r) => { const cx = x + 14 + (r % 2) * 16, cy = y + 16; for (let i = 0; i < 5; i++) circle(g, cx + Math.sin(i * PI * 0.4) * 8, cy - Math.cos(i * PI * 0.4) * 8, 6); g.fillStyle = '#fde047'; circle(g, cx, cy, 4); g.fillStyle = g.strokeStyle; })],
    piksel: ['Piksel', (g) => each(16, (x, y, r, c) => { g.globalAlpha = rnd(r * 8 + c) > 0.6 ? rnd(r + c * 13) : 0; g.fillRect(x, y, 16, 16); })],
    argyle: ['Argyle', (g) => { each(64, (x, y) => { g.beginPath(); [[32, 0], [56, 32], [32, 64], [8, 32]].forEach(([dx, dy]) => g.lineTo(x + dx, y + dy)); g.fill(); }); }],
    galaksi: ['Galaksi', (g) => { for (let i = 0; i < 90; i++) circle(g, rnd(i) * 128, rnd(i + 200) * 128, rnd(i + 90) > 0.92 ? 4 : 1.5); }],
    gradasi: ['Gradasi', (g, col) => { const l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, col + '00'); l.addColorStop(1, col); g.fillStyle = l; g.fillRect(0, 0, 128, 128); }],
    pelangi: ['Pelangi', (g) => ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 128 / 6, 128, 128 / 6 + 1); })],
    api: ['Api', (g) => { for (let x = 0; x < 128; x += 32) { g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x - 2, 80, x + 12, 56); g.quadraticCurveTo(x + 14, 90, x + 22, 74); g.quadraticCurveTo(x + 36, 100, x + 32, 128); g.fill(); } }],
  };

  /* ---------- bawahan: [label, opsi] (len = panjang celana, rok = panjang rok) ---------- */
  const thigh = (k, fn) => k.legs.forEach((l, i) => fn(l, i ? 1 : -1));
  const PANTS = {
    panjang: ['Celana panjang', { len: 0.68 }],
    pendek: ['Celana pendek', { len: 0.22 }],
    selutut: ['Selutut', { len: 0.38 }],
    hotpants: ['Hot pants', { len: 0.12 }],
    jogger: ['Jogger', { len: 0.62, extra: (k) => thigh(k, (l) => k.box(k.lw + 0.035, 0.05, k.lw + 0.035, 0.015, k.trimP, [0, -0.62, 0], l)) }],
    cargo: ['Cargo', { len: 0.68, extra: (k) => thigh(k, (l, s) => k.box(0.045, 0.13, 0.11, 0.015, k.trimP, [s * 0.075, -0.3, 0], l)) }],
    jeans: ['Jeans', { len: 0.68, color: 0x3b5b8c, extra: (k) => thigh(k, (l) => { k.box(k.pw + 0.008, 0.035, k.pw + 0.008, 0.01, k.M(0x7ea0cc), [0, -0.64, 0], l); k.box(0.012, 0.6, 0.006, 0.002, k.gold, [0, -0.32, -k.pw / 2 - 0.003], l); }) }],
    sobek: ['Jeans sobek', { len: 0.68, color: 0x4f6f9f, extra: (k) => thigh(k, (l, s) => [-0.27, -0.45].forEach((y, i) => k.box(0.085 - i * 0.02, 0.035, 0.008, 0.003, k.skin, [s * 0.01, y, -k.pw / 2 - 0.002], l))) }],
    training: ['Training', { len: 0.68, extra: (k) => thigh(k, (l, s) => k.box(0.01, 0.66, 0.03, 0.003, k.white, [s * (k.pw / 2 + 0.002), -0.34, 0], l)) }],
    cutbray: ['Cutbray', { len: 0.45, extra: (k) => thigh(k, (l) => k.cyl(0.07, 0.11, 0.3, k.pants, [0, -0.55, 0], l)) }],
    baggy: ['Baggy', { len: 0.66, wide: 0.045 }],
    kulot: ['Kulot', { len: 0.3, extra: (k) => thigh(k, (l) => k.cyl(0.08, 0.125, 0.34, k.pants, [0, -0.42, 0], l)) }],
    legging: ['Legging', { len: 0.68, wide: -0.025 }],
    koloni: ['Celana loreng', { len: 0.68, color: 0x4d5d34, extra: (k) => thigh(k, (l, s) => [-0.15, -0.34, -0.52].forEach((y, i) => k.box(0.06, 0.07, 0.008, 0.003, k.M(i % 2 ? 0x2f3b20 : 0x8a8a56), [s * (i % 2 ? 0.02 : -0.02), y, -k.pw / 2 - 0.002], l))) }],
    rokmini: ['Rok mini', { rok: 0.34 }],
    rokselutut: ['Rok selutut', { rok: 0.48 }],
    rokpanjang: ['Rok panjang', { rok: 0.76, flare: 0.31 }],
    roklipit: ['Rok lipit', { rok: 0.38, seg: 14, flat: 1 }],
    mekar: ['Rok mekar', { rok: 0.42, flare: 0.44 }],
    tutu: ['Tutu', { rok: 0.2, flare: 0.46, seg: 18, flat: 1 }],
    span: ['Rok span', { rok: 0.45, flare: 0.21 }],
    sarung: ['Sarung', { rok: 0.74, flare: 0.23, extra: (k, skirt) => [-0.05, -0.28, -0.48].forEach((y) => k.ring(0.21 + (-y) * 0.03, 0.008, k.white, [0, y, 0], skirt).rotation.x = PI / 2) }],
    hakama: ['Hakama', { rok: 0.72, flare: 0.34, seg: 8, flat: 1 }],
  };

  /* ---------- sepatu ---------- */
  const sole = (k, l, m = k.M(0xf4f4f4, 0.7), h = 0.03, y = -0.845) => k.box(k.sw + 0.005, h, k.sd + 0.005, 0.012, m, [0, y, -0.03], l);
  const upper = (k, l, h = 0.1, y = -0.78) => k.box(k.sw, h, k.sd, 0.04, k.shoe, [0, y, -0.03], l);
  const shaft = (k, l, h) => k.box(k.sw - 0.005, h, 0.14, 0.045, k.shoe, [0, -0.73 + h / 2, 0], l);
  const bare = (k, l) => k.box(k.lw + 0.015, 0.07, 0.17, 0.03, k.skin, [0, -0.77, -0.035], l);
  const wheels = (k, l, zs) => zs.forEach((z) => { k.cyl(0.032, 0.032, 0.05, k.dark, [0, -0.875, z], l, 14).rotation.z = PI / 2; });
  const SHOES = {
    sneakers: ['Sneakers', (k, l) => { upper(k, l); sole(k, l); }],
    pantofel: ['Pantofel', (k, l) => { upper(k, l, 0.075, -0.79); sole(k, l, k.dark); }],
    boots: ['Boots', (k, l) => { upper(k, l); shaft(k, l, 0.14); sole(k, l, k.dark, 0.045); }],
    bootstinggi: ['Boots tinggi', (k, l) => { upper(k, l); shaft(k, l, 0.36); sole(k, l, k.dark, 0.045); }],
    hujan: ['Sepatu hujan', (k, l) => { upper(k, l); shaft(k, l, 0.27); k.box(k.sw + 0.01, 0.035, 0.155, 0.012, k.white, [0, -0.46, 0], l); }],
    hightop: ['High top', (k, l) => { upper(k, l); shaft(k, l, 0.11); sole(k, l); k.box(0.05, 0.1, 0.01, 0.003, k.white, [0, -0.72, -0.078], l); }],
    lari: ['Sepatu lari', (k, l) => { upper(k, l); sole(k, l, k.white, 0.05, -0.84); k.box(k.sw + 0.008, 0.022, 0.09, 0.006, k.white, [0, -0.775, -0.05], l).rotation.x = 0.35; }],
    jepit: ['Sandal jepit', (k, l) => { bare(k, l); sole(k, l, k.shoe, 0.04, -0.82); k.both((s) => { k.box(0.015, 0.012, 0.09, 0.004, k.shoe, [s * 0.028, -0.73, -0.075], l).rotation.y = s * 0.5; }); }],
    gunung: ['Sandal gunung', (k, l) => { bare(k, l); sole(k, l, k.dark, 0.05, -0.815); [-0.09, 0.02].forEach((z) => k.box(k.sw, 0.02, 0.035, 0.006, k.shoe, [0, -0.73, z], l)); }],
    nyeker: ['Nyeker', (k, l) => bare(k, l)],
    hak: ['Hak tinggi', (k, l) => { k.box(k.sw - 0.015, 0.055, k.sd - 0.03, 0.022, k.shoe, [0, -0.79, -0.035], l); k.box(0.035, 0.075, 0.035, 0.008, k.shoe, [0, -0.828, 0.045], l); }],
    flat: ['Flat shoes', (k, l) => { bare(k, l); upper(k, l, 0.05, -0.81); k.ball(0.022, k.accent, [0, -0.775, -0.13], l); }],
    bakiak: ['Bakiak', (k, l) => { bare(k, l); sole(k, l, k.M(0xa16207), 0.075, -0.83); k.box(k.sw, 0.025, 0.055, 0.008, k.shoe, [0, -0.73, -0.075], l); }],
    kelinci: ['Sandal kelinci', (k, l) => { const m = k.shoe; k.box(k.sw + 0.025, 0.11, k.sd + 0.02, 0.055, m, [0, -0.79, -0.035], l); k.both((s) => k.box(0.035, 0.11, 0.03, 0.015, m, [s * 0.035, -0.7, -0.11], l)); k.both((s) => k.ball(0.009, k.dark, [s * 0.028, -0.78, -0.162], l)); }],
    badut: ['Sepatu badut', (k, l) => { k.box(k.sw + 0.04, 0.11, k.sd + 0.14, 0.055, k.shoe, [0, -0.78, -0.09], l); k.ball(0.04, k.M(0xfacc15), [0, -0.72, -0.2], l); }],
    katak: ['Kaki katak', (k, l) => { bare(k, l); k.box(0.19, 0.02, 0.36, 0.008, k.shoe, [0, -0.83, -0.16], l); }],
    bulan: ['Moon boots', (k, l) => { k.box(k.sw + 0.05, 0.19, k.sd + 0.02, 0.08, k.shoe, [0, -0.75, -0.02], l); sole(k, l, k.dark, 0.04); }],
    roda: ['Sepatu roda', (k, l) => { upper(k, l, 0.09, -0.76); shaft(k, l, 0.1); wheels(k, l, [-0.11, -0.035, 0.05]); }],
    skate: ['Skateboard', (k, l) => { upper(k, l, 0.08, -0.77); sole(k, l); k.box(0.17, 0.018, 0.3, 0.008, k.accent, [0, -0.86, -0.03], l); wheels(k, l, [-0.13, 0.08]); }],
    kauskaki: ['Kaus kaki', (k, l) => { k.box(k.lw + 0.022, 0.24, k.lw + 0.022, 0.03, k.shoe, [0, -0.64, 0], l); k.box(k.lw + 0.025, 0.08, 0.18, 0.035, k.shoe, [0, -0.775, -0.035], l); k.box(k.lw + 0.03, 0.02, k.lw + 0.03, 0.006, k.white, [0, -0.54, 0], l); }],
    emas: ['Sepatu emas', (k, l) => { const m = k.M(0xf5c542, 0.2, 0.9); k.box(k.sw, 0.1, k.sd, 0.04, m, [0, -0.78, -0.03], l); sole(k, l); }],
    nyala: ['Sepatu menyala', (k, l) => { upper(k, l); sole(k, l, new k.T.MeshStandardMaterial({ color: 0x000000, emissive: k.accent.color, emissiveIntensity: 1.3 }), 0.045); }],
  };

  /* ---------- aksesoris ---------- */
  const neckRing = (k, m, t = 0.012, r = 0.095) => { const o = k.ring(r, t, m, [0, 0.215, -0.02], k.torso); o.rotation.x = PI / 2 + 0.25; return o; };
  const chain = (k, m, r) => { for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * 2; k.ball(r, m, [a * 0.085, 0.21 - (1 - a * a) * 0.1, k.zf - 0.006], k.torso); } };
  const ACCS = {
    none: ['Tanpa'],
    kalung: ['Kalung emas', (k) => chain(k, k.gold, 0.014)],
    mutiara: ['Kalung mutiara', (k) => chain(k, k.M(0xf8fafc, 0.15, 0.3), 0.018)],
    liontin: ['Liontin', (k) => { chain(k, k.gold, 0.008); k.heart(0.035, k.accent, [0, 0.08, k.zf - 0.02], k.torso); }],
    medali: ['Medali', (k) => { k.both((s) => front(k, 0.022, 0.17, 0.14, k.accent, s * 0.035, 0.008, s * 0.4)); k.ball(0.045, k.gold, [0, 0.04, k.zf - 0.015], k.torso, [1, 1, 0.3]); }],
    idcard: ['Kartu identitas', (k) => { k.both((s) => front(k, 0.012, 0.22, 0.12, k.accent, s * 0.04, 0.012, s * 0.3)); front(k, 0.08, 0.1, -0.03, k.white, 0, 0.018); front(k, 0.05, 0.015, -0.05, k.dark, 0, 0.026); }],
    dasi: ['Dasi', (k) => { front(k, 0.045, 0.035, 0.19, k.accent, 0, 0.016); front(k, 0.055, 0.24, 0.055, k.accent, 0, 0.014); }],
    dasikupu: ['Dasi kupu-kupu', (k) => { k.both((s) => front(k, 0.065, 0.05, 0.19, k.accent, s * 0.035, 0.018, s * 0.2)); k.ball(0.018, k.accent, [0, 0.19, k.zf - 0.028], k.torso); }],
    syal: ['Syal', (k) => { neckRing(k, k.accent, 0.04, 0.105); front(k, 0.07, 0.2, 0.09, k.accent, 0.06, 0.02, -0.1); }],
    syalpanjang: ['Syal panjang', (k) => { neckRing(k, k.accent, 0.045, 0.11); k.both((s) => front(k, 0.075, 0.42, -0.02, k.accent, s * 0.085, 0.022, s * 0.06)); }],
    headphone: ['Headphone', (k) => { k.arc(0.195, 0.018, k.dark, [0, 0.01, 0.02], k.head, PI); k.both((s) => k.box(0.055, 0.11, 0.09, 0.025, k.accent, [s * 0.19, 0, 0.02], k.head)); }],
    headphoneleher: ['Headphone di leher', (k) => { neckRing(k, k.dark, 0.016, 0.11); k.both((s) => k.ball(0.05, k.accent, [s * 0.1, 0.19, -0.1], k.torso, [1, 1, 0.6])); }],
    earphone: ['Earphone', (k) => { k.both((s) => { k.ball(0.022, k.white, [s * 0.175, -0.015, 0], k.head); k.box(0.008, 0.14, 0.008, 0.002, k.white, [s * 0.175, -0.085, -0.01], k.head); }); }],
    anting: ['Anting', (k) => k.both((s) => k.ball(0.018, k.gold, [s * 0.178, -0.055, 0.005], k.head))],
    antingbulat: ['Anting bulat', (k) => k.both((s) => { k.ring(0.035, 0.006, k.gold, [s * 0.18, -0.075, 0.005], k.head).rotation.y = PI / 2; })],
    tindik: ['Tindik hidung', (k) => k.ring(0.013, 0.004, k.gold, [0.018, -0.048, -0.152], k.head)],
    jam: ['Jam tangan', (k) => { k.box(k.aw + 0.02, 0.03, k.aw + 0.02, 0.008, k.dark, [0, -0.34, 0], k.arms[0]); k.box(0.02, 0.055, 0.055, 0.008, k.accent, [-k.aw / 2 - 0.015, -0.34, 0], k.arms[0]); }],
    gelang: ['Gelang', (k) => k.arms.forEach((a) => [-0.34, -0.365].forEach((y, i) => { k.ring(k.aw * 0.68, 0.008, i ? k.accent : k.gold, [0, y, 0], a).rotation.x = PI / 2; }))],
    sarungtangan: ['Sarung tangan', (k) => k.arms.forEach((a) => k.box(k.aw + 0.028, 0.11, k.aw + 0.024, 0.04, k.accent, [0, -0.4, 0], a))],
    stetoskop: ['Stetoskop', (k) => { neckRing(k, k.dark); front(k, 0.012, 0.16, 0.11, k.dark, 0.06, 0.014, 0.2); k.ball(0.028, k.M(0xcbd5e1, 0.2, 0.9), [0.078, 0.02, k.zf - 0.02], k.torso, [1, 1, 0.4]); }],
    kamera: ['Kamera', (k) => { k.both((s) => front(k, 0.014, 0.23, 0.12, k.dark, s * 0.055, 0.012, s * 0.3)); k.box(0.13, 0.09, 0.05, 0.015, k.dark, [0, -0.02, k.zf - 0.035], k.torso); k.cyl(0.032, 0.032, 0.035, k.M(0x64748b, 0.2, 0.8), [0, -0.02, k.zf - 0.072], k.torso, 16).rotation.x = PI / 2; }],
    selempang: ['Selempang juara', (k) => { front(k, 0.075, 0.5, 0, k.accent, 0, 0.016, 0.7); k.star(0.04, k.gold, [-0.08, -0.08, k.zf - 0.03], k.torso); }],
    pin: ['Pin bintang', (k) => k.star(0.045, k.gold, [-0.1, 0.09, k.zf - 0.016], k.torso)],
    bros: ['Bros bunga', (k) => { for (let i = 0; i < 5; i++) k.ball(0.022, k.accent, [-0.1 + Math.sin(i * PI * 0.4) * 0.03, 0.09 + Math.cos(i * PI * 0.4) * 0.03, k.zf - 0.014], k.torso, [1, 1, 0.4]); k.ball(0.016, k.gold, [-0.1, 0.09, k.zf - 0.022], k.torso); }],
    pitakepala: ['Pita kepala', (k) => bow(k, k.accent, 0, 0, 0, onHood(k, 0.13, -0.85), 1.1)],
    pitadada: ['Pita dada', (k) => bow(k, k.accent, 0, 0.14, k.zf - 0.04, k.torso, 1.3)],
    pitabelakang: ['Pita jilbab belakang', (k) => bow(k, k.accent, 0, 0, 0, onHood(k, 0.035, PI, 0.012), 2.3)],
    jepitbunga: ['Jepit bunga', (k) => flower(k, k.accent, 0, 0, 0, 0.024, onHood(k, 0.06, 1.0, 0.01))],
    broshijab: ['Bros hijab', (k) => { const g = onHood(k, -0.172, 0.42, 0.026); flower(k, k.accent, 0, 0, 0, 0.018, g); k.ball(0.011, k.white, [0, -0.044, -0.004], g); }],
    rantaihijab: ['Rantai hijab', (k) => { for (let i = 0; i <= 26; i++) { const a = i / 13 - 1; k.ball(0.0075, k.gold, [0, 0, 0], onHood(k, -(1 - a * a) * 0.175, a * 1.08, 0.014)); } }],
  };
  // beberapa aksesoris bisa ditumpuk; disimpan sebagai "id,id" agar data lama (satu id) tetap terbaca
  const ACC_MAX = 8;
  const accList = (v) => {
    const ids = typeof v === 'string' ? v.split(',') : [];
    return Object.keys(ACCS).filter((id) => id !== 'none' && ids.includes(id)).slice(0, ACC_MAX);
  };
  const toggleAcc = (cur, id) => {
    if (id === 'none') return 'none';
    const list = accList(cur);
    const next = list.includes(id) ? list.filter((x) => x !== id) : list.length < ACC_MAX ? [...list, id] : list;
    return accList(next.join(',')).join(',') || 'none';
  };

  /* ---------- punggung ---------- */
  const pack = (k, w, h, d) => { k.box(w, h, d, 0.05, k.backM, [0, 0, 0.125 + d / 2], k.torso); k.box(w * 0.7, h * 0.4, 0.04, 0.015, k.backDark, [0, -h * 0.18, 0.14 + d], k.torso); k.both((s) => front(k, 0.035, 0.36, 0.03, k.backDark, s * 0.13, 0.008)); };
  const wings = (k, pts, m, y = 0.08) => k.both((s) => { const o = k.flat(pts.map(([x, py]) => [x * s, py]), m, [s * 0.04, y, 0.15], k.torso); o.rotation.y = s * -0.35; });
  const tail = (k, m, tip, r) => { for (let i = 0; i < 7; i++) k.ball(r - Math.abs(i - 3) * r * 0.1, i > 4 ? tip : m, [Math.sin(i * 0.6) * 0.04, -0.2 - i * 0.02 + i * i * 0.011, 0.15 + i * 0.062], k.torso); };
  const rod = (k, len, w, m, x, y, rz) => { const o = k.box(w, len, 0.035, 0.01, m, [x, y, 0.17], k.torso); o.rotation.z = rz; return o; };
  const BACKS = {
    none: ['Tanpa'],
    ransel: ['Ransel', (k) => pack(k, 0.3, 0.34, 0.14)],
    ranselbesar: ['Ransel gunung', (k) => { pack(k, 0.36, 0.52, 0.2); k.cyl(0.07, 0.07, 0.38, k.backDark, [0, 0.31, 0.23], k.torso, 14).rotation.z = PI / 2; }],
    selempangtas: ['Tas selempang', (k) => { front(k, 0.035, 0.52, 0, k.backDark, 0, 0.01, -0.7); k.box(0.07, 0.17, 0.2, 0.025, k.backM, [k.tw / 2 + 0.035, -0.19, 0.01], k.torso); }],
    malaikat: ['Sayap malaikat', (k) => wings(k, [[0, 0], [0.2, 0.3], [0.52, 0.34], [0.42, 0.18], [0.48, 0.08], [0.34, 0.02], [0.38, -0.1], [0.2, -0.08], [0.18, -0.2], [0, -0.12]], k.M(0xf8fafc, 0.9))],
    iblis: ['Sayap iblis', (k) => wings(k, [[0, 0], [0.18, 0.28], [0.54, 0.32], [0.45, -0.02], [0.35, 0.09], [0.29, -0.14], [0.19, 0.02], [0.08, -0.14]], k.backM)],
    kupu: ['Sayap kupu-kupu', (k) => { wings(k, [[0, 0.02], [0.18, 0.32], [0.42, 0.34], [0.45, 0.16], [0.3, 0.02]], k.backM); wings(k, [[0, -0.02], [0.3, -0.01], [0.34, -0.2], [0.2, -0.3], [0.08, -0.18]], k.backDark); }],
    naga: ['Sayap naga', (k) => { wings(k, [[0, 0.02], [0.3, 0.42], [0.68, 0.36], [0.56, 0.12], [0.5, 0.18], [0.42, -0.06], [0.34, 0.05], [0.26, -0.18], [0.18, -0.02], [0.06, -0.14]], k.backM); }],
    jubahpendek: ['Jubah pendek', (k) => { k.box(k.tw + 0.04, 0.42, 0.025, 0.01, k.backM, [0, 0.01, 0.17], k.torso).rotation.x = -0.1; }],
    jubah: ['Jubah pahlawan', (k) => { const o = k.flat([[-0.19, 0], [0.19, 0], [0.33, -0.82], [-0.33, -0.82]], k.backM, [0, 0.21, 0.145], k.torso); o.rotation.x = -0.14; k.both((s) => k.ball(0.028, k.gold, [s * 0.14, 0.2, k.zf + 0.02], k.torso)); }],
    gitar: ['Gitar', (k) => { const m = k.backM; k.ball(0.14, m, [-0.06, -0.14, 0.18], k.torso, [1, 1, 0.3]); k.ball(0.1, m, [0.01, 0.01, 0.18], k.torso, [1, 1, 0.38]); k.ball(0.04, k.dark, [-0.02, -0.06, 0.22], k.torso, [1, 1, 0.2]); rod(k, 0.36, 0.045, k.M(0x6b4423), 0.14, 0.2, -0.62); rod(k, 0.09, 0.075, k.dark, 0.25, 0.35, -0.62); }],
    pedang: ['Pedang', (k) => { const m = k.M(0xd1d5db, 0.2, 0.9); rod(k, 0.55, 0.065, m, -0.03, -0.05, -0.7); rod(k, 0.2, 0.035, k.gold, 0.13, 0.14, 0.87); rod(k, 0.14, 0.035, k.backM, 0.19, 0.22, -0.7); }],
    katana: ['Katana ganda', (k) => k.both((s) => { rod(k, 0.62, 0.035, k.dark, 0, 0, s * 0.65); rod(k, 0.15, 0.03, k.backM, -s * 0.22, 0.29, s * 0.65); })],
    perisai: ['Perisai', (k) => { [[0.2, k.backM], [0.14, k.white], [0.085, k.backDark]].forEach(([r, m], i) => { k.cyl(r, r, 0.035, m, [0, 0, 0.15 + i * 0.012], k.torso, 28).rotation.x = PI / 2; }); k.star(0.065, k.white, [0, 0, 0.196], k.torso); }],
    jetpack: ['Jetpack', (k) => { k.both((s) => { k.cyl(0.07, 0.07, 0.32, k.M(0xcbd5e1, 0.25, 0.8), [s * 0.085, 0, 0.21], k.torso, 16); k.ball(0.07, k.backM, [s * 0.085, 0.16, 0.21], k.torso); k.cone(0.05, 0.17, new k.T.MeshBasicMaterial({ color: 0xfb923c }), [s * 0.085, -0.25, 0.21], k.torso, 10).rotation.x = PI; }); }],
    tabung: ['Tabung selam', (k) => { k.cyl(0.095, 0.095, 0.38, k.backM, [0, 0, 0.23], k.torso, 20); k.ball(0.095, k.backM, [0, 0.19, 0.23], k.torso, [1, 0.6, 1]); k.box(0.05, 0.07, 0.05, 0.012, k.dark, [0, 0.27, 0.23], k.torso); }],
    boneka: ['Gendong boneka', (k) => { k.ball(0.11, k.backM, [0, -0.02, 0.21], k.torso); k.ball(0.09, k.backM, [0, 0.15, 0.22], k.torso); k.both((s) => { k.ball(0.04, k.backM, [s * 0.075, 0.23, 0.22], k.torso); k.ball(0.012, k.dark, [s * 0.03, 0.16, 0.305], k.torso); }); }],
    balon: ['Balon', (k) => { [[-0.24, 0.85, 0], [0, 1.0, 0.04], [0.22, 0.82, -0.02]].forEach(([x, y, z], i) => { k.ball(0.11, i === 1 ? k.backDark : k.backM, [x, y, 0.2 + z], k.torso, [1, 1.2, 1]); const o = k.box(0.005, Math.hypot(x, y - 0.14), 0.005, 0.001, k.white, [x / 2, (y - 0.14) / 2, 0.17 + z / 2], k.torso); o.rotation.z = Math.atan2(-x, y - 0.14); }); }],
    bendera: ['Bendera', (k) => { k.box(0.016, 0.85, 0.016, 0.004, k.M(0x8b5a2b), [0.1, 0.3, 0.17], k.torso); k.box(0.3, 0.09, 0.012, 0.003, k.backM, [0.26, 0.66, 0.17], k.torso); k.box(0.3, 0.09, 0.012, 0.003, k.white, [0.26, 0.57, 0.17], k.torso); }],
    ekorkucing: ['Ekor kucing', (k) => tail(k, k.backM, k.backM, 0.045)],
    ekorrubah: ['Ekor rubah', (k) => tail(k, k.backM, k.white, 0.09)],
    ekornaga: ['Ekor naga', (k) => { tail(k, k.backM, k.backM, 0.07); [1, 3, 5].forEach((i) => k.cone(0.025, 0.08, k.backDark, [Math.sin(i * 0.6) * 0.04, -0.14 - i * 0.02 + i * i * 0.011, 0.15 + i * 0.062], k.torso, 6)); }],
  };

  /* ---------- konfigurasi ---------- */
  const DEF = { gender: 'pria', head: 'bulat', hair: 'pendek', skin: '#e0b08c', hairC: '#3a2a1c', top: '#3b82f6', bottom: '#2b3245', eyes: 'bulat', mouth: 'senyum', face: 'none', hatS: 'none', hatC: '#d63c3c', glassS: 'none', glassC: '#0c0d12', outfit: 'kaos', motif: 'polos', motifC: '#ffffff', pants: 'panjang', shoes: 'sneakers', shoeC: '#1f2430', acc: 'none', accC: '#dc2626', back: 'none', backC: '#7c3aed', skirt: false, glasses: false, hat: false };
  const HEADS = { bulat: ['Bulat'], kotak: ['Kotak'] };
  const LISTS = { head: HEADS, hair: HAIR, eyes: EYES, mouth: MOUTH, face: FACE, hatS: HATS, glassS: GLASSES, outfit: TOPS, motif: MOTIFS, pants: PANTS, shoes: SHOES, acc: ACCS, back: BACKS };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // nuansa perempuan: tidak ditawarkan untuk pria, juga dibuang dari data lama
  const FEM_ONLY = {
    hatS: ['hijab', 'hijabpita', 'hijabbunga', 'pashmina', 'syari', 'hijabsport', 'tiara', 'pita', 'bunga'],
    acc: ['anting', 'antingbulat', 'bros', 'pitakepala', 'pitadada', 'pitabelakang', 'jepitbunga', 'broshijab', 'rantaihijab'],
  };
  const allowed = (key, id, gender) => gender !== 'pria' || !(FEM_ONLY[key] || []).includes(id);

  // nilai dari pemain lain/penyimpanan lama: isi field lama (hat, glasses, skirt) lalu buang yang tak dikenal
  function norm(cfg) {
    const s = cfg && typeof cfg === 'object' ? cfg : {}, c = {};
    const old = { hatS: s.hat ? 'bisbol' : 'none', glassS: s.glasses ? 'kotak' : 'none', pants: s.skirt ? 'rokmini' : 'panjang', hair: s.gender === 'wanita' ? 'panjang' : 'pendek' };
    Object.entries(DEF).forEach(([k, d]) => {
      const v = s[k] !== undefined ? s[k] : has(old, k) ? old[k] : d;
      if (k === 'acc') c[k] = accList(v).join(',') || d;
      else if (has(LISTS, k)) c[k] = typeof v === 'string' && has(LISTS[k], v) ? v : d;
      else if (d[0] === '#') c[k] = /^#[0-9a-f]{6}$/i.test(v) ? v : d;
      else c[k] = v;
    });
    c.gender = c.gender === 'wanita' ? 'wanita' : 'pria';
    if (!allowed('hatS', c.hatS, c.gender)) c.hatS = 'none';
    c.acc = accList(c.acc).filter((id) => allowed('acc', id, c.gender)).join(',') || 'none';
    c.skirt = !!PANTS[c.pants][1].rok; c.glasses = c.glassS !== 'none'; c.hat = c.hatS !== 'none';
    return c;
  }
  // gaya khusus per gender di editor; yang tidak disebut (ikal, afro, mangkuk, gimbal) netral
  const HAIR_ONLY = {
    pria: ['pendek', 'cepak', 'jambul', 'botak', 'mohawk', 'spike', 'belahtengah', 'belahsamping', 'undercut', 'mullet'],
    wanita: ['panjang', 'bob', 'kuncir', 'sanggul', 'ponirata', 'kepangdua', 'kepangsatu', 'twintail', 'cepoldua', 'gelombang', 'ekorkuda'],
  };
  const options = (key, gender) => {
    const hidden = key === 'hair' && gender ? HAIR_ONLY[gender === 'wanita' ? 'pria' : 'wanita'] : [];
    return Object.entries(LISTS[key]).filter(([id]) => !hidden.includes(id) && allowed(key, id, gender)).map(([id, v]) => [id, v[0]]);
  };

  /* ---------- karakter acak untuk NPC ---------- */
  const words = (s) => s.split(' ');
  const WARDROBE = {
    pria: {
      outfit: words('kaos panjang polo kemeja hoodie jaket kulit jas sweater turtleneck jersey varsity koko cardigan'),
      pants: words('panjang pendek selutut jogger cargo jeans training baggy'),
      shoes: words('sneakers pantofel boots lari jepit hightop'),
      hat: words('bisbol terbalik kupluk peci fedora'),
      acc: words('jam gelang headphone kalung idcard'),
    },
    wanita: {
      outfit: words('kaos panjang polo kemeja hoodie jaket sweater turtleneck cardigan gaun jubah'),
      pants: words('panjang jeans rokselutut rokpanjang roklipit kulot span legging'),
      shoes: words('sneakers flat hak boots jepit'),
      hat: words('bisbol kupluk fedora pita bunga'),
      acc: words('anting antingbulat kalung mutiara bros jam'),
    },
  };
  const HIJAB = words('hijab hijabpita hijabbunga pashmina syari hijabsport');
  function random(rand = Math.random) {
    const pick = (a) => a[Math.floor(rand() * a.length)];
    const gender = rand() < 0.5 ? 'pria' : 'wanita', w = WARDROBE[gender];
    const hijab = gender === 'wanita' && rand() < 0.35;
    const colors = words('#111318 #4b5563 #f8fafc #dc2626 #f97316 #f59e0b #16a34a #0d9488 #3b82f6 #1e3a8a #7c3aed #ec4899 #a16207');
    const darks = words('#111318 #2b3245 #4b5563 #1e3a8a #3a2a1c #7c2d12');
    return norm({
      gender, head: rand() < 0.8 ? 'bulat' : 'kotak', hair: pick(options('hair', gender))[0],
      skin: pick(words('#ffe0c4 #f5cba7 #e0b08c #c98e66 #a86b45 #7b4a2e')), hairC: pick(words('#1a1110 #111318 #3a2a1c #6b4a2b #7c2d12 #a16207')),
      eyes: rand() < 0.75 ? 'bulat' : pick(options('eyes'))[0], mouth: 'senyum',
      outfit: hijab ? pick(words('panjang kemeja sweater cardigan jubah')) : pick(w.outfit), top: pick(colors),
      pants: hijab ? pick(words('panjang rokpanjang kulot')) : pick(w.pants), bottom: pick(darks),
      shoes: pick(w.shoes), shoeC: pick(darks.concat('#f8fafc')),
      hatS: hijab ? pick(HIJAB) : rand() < 0.2 ? pick(w.hat) : 'none', hatC: pick(colors),
      glassS: rand() < 0.22 ? pick(words('kotak bulat tipis hitam aviator')) : 'none',
      acc: rand() < 0.3 ? pick(w.acc) : 'none', accC: pick(colors),
      back: rand() < 0.18 ? pick(words('ransel selempangtas gitar')) : 'none', backC: pick(colors),
    });
  }

  /* ---------- pembuatan mesh ---------- */
  const texCache = new Map();
  function motifTex(T, c, base) {
    const key = c.motif + base + c.motifC;
    let t = texCache.get(key);
    if (t) return t;
    if (texCache.size > 80) { texCache.forEach((x) => x.dispose()); texCache.clear(); }
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.fillStyle = g.strokeStyle = c.motifC;
    MOTIFS[c.motif][1](g, c.motifC);
    t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    texCache.set(key, t); return t;
  }

  function kit(lib) {
    const { T, mesh, mat, rbox, low } = lib;
    const flatGeo = (pts) => { const s = new T.Shape(); pts.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); return new T.ShapeGeometry(s); };
    const k = {
      T, box: rbox, mesh, low,
      M: (c, roughness = 0.7, metalness = 0.1) => mat(c, { roughness, metalness }),
      ball: (r, m, p, par, sc) => { const o = mesh(new T.SphereGeometry(r, low ? 8 : 18, low ? 6 : 12), m, p, par); if (sc) o.scale.set(sc[0], sc[1], sc[2]); return o; },
      cyl: (rt, rb, h, m, p, par, seg = 24) => mesh(new T.CylinderGeometry(rt, rb, h, low ? Math.min(seg, 8) : seg), m, p, par),
      cone: (r, h, m, p, par, seg = 20) => mesh(new T.ConeGeometry(r, h, low ? Math.min(seg, 8) : seg), m, p, par),
      ring: (r, t, m, p, par) => mesh(new T.TorusGeometry(r, t, low ? 4 : 8, low ? 10 : 28), m, p, par),
      arc: (r, t, m, p, par, arc, rz = 0) => { const o = mesh(new T.TorusGeometry(r, t, low ? 4 : 6, low ? 8 : 16, arc), m, p, par); o.rotation.z = rz; return o; },
      flat: (pts, m, p, par) => { m.side = T.DoubleSide; return mesh(flatGeo(pts), m, p, par); },
      star: (r, m, p, par) => k.flat(Array.from({ length: 10 }, (_, i) => { const a = i * PI / 5, q = i % 2 ? r * 0.45 : r; return [Math.sin(a) * q, Math.cos(a) * q]; }), m, p, par),
      heart: (r, m, p, par) => k.flat([[0, -r], [-r, -r * 0.05], [-r, r * 0.45], [-r * 0.65, r * 0.8], [-r * 0.3, r * 0.8], [0, r * 0.4], [r * 0.3, r * 0.8], [r * 0.65, r * 0.8], [r, r * 0.45], [r, -r * 0.05]], m, p, par),
      both: (fn) => [-1, 1].forEach(fn),
    };
    return k;
  }

  function build(lib, body, parts, cfg) {
    const { T } = lib, c = norm(cfg), fem = c.gender === 'wanita';
    body.children.slice().forEach((o) => { body.remove(o); o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); });
    const k = kit(lib);
    const hex = (s) => parseInt(s.slice(1), 16), shade = (s, l) => new T.Color(s).offsetHSL(0, 0, l);
    const [, hairBase, hairFn, hairOpt = {}] = HAIR[c.hair];
    const [, hatFn, hatOpt = {}] = HATS[c.hatS];
    const [, sleeve, topFn, topOpt = {}] = TOPS[c.outfit];
    const [, pantOpt] = PANTS[c.pants];

    const topHex = topOpt.color !== undefined && c.top === DEF.top ? '#' + topOpt.color.toString(16).padStart(6, '0') : c.top;
    const botHex = pantOpt.color !== undefined && c.bottom === DEF.bottom ? '#' + pantOpt.color.toString(16).padStart(6, '0') : c.bottom;
    const shirt = k.M(hex(topHex), 0.8);
    if (c.motif !== 'polos') { shirt.color.set(0xffffff); shirt.map = motifTex(T, c, topHex); }
    const skin = k.M(hex(c.skin)); skin.userData.sss = true; // gaya HD: subsurface scattering
    Object.assign(k, {
      fem, shirt, skin, hm: k.M(hex(c.hairC), 0.6), dark: k.M(0x1a1420, 0.35), white: k.M(0xffffff, 0.4), gold: k.M(0xd9b24c, 0.3, 0.8), denim: k.M(0x3b5b8c, 0.85),
      trim: k.M(shade(topHex, 0.14), 0.8), pants: k.M(hex(botHex), 0.85), trimP: k.M(shade(botHex, 0.1), 0.85),
      hat: k.M(hex(c.hatC), 0.7), hatDark: k.M(shade(c.hatC, -0.14), 0.7), glass: k.M(hex(c.glassC), 0.3, 0.4), glassDark: k.M(shade(c.glassC, 0.08), 0.6),
      shoe: k.M(hex(c.shoeC), 0.6), accent: k.M(hex(c.accC), 0.6), backM: k.M(hex(c.backC), 0.7), backDark: k.M(shade(c.backC, -0.14), 0.75),
      tw: fem ? 0.34 : 0.42, zf: fem ? -0.168 : -0.133, aw: fem ? 0.075 : 0.095, lw: fem ? 0.095 : 0.115, sw: fem ? 0.12 : 0.14, sd: fem ? 0.2 : 0.23,
    });

    // kepala besar (chibi)
    const head = k.head = new T.Group(); body.add(head); parts.head = head;
    k.hoodN = c.head === 'kotak' ? 4 : 2.4;
    k.box(0.3, 0.29, 0.28, c.head === 'kotak' ? 0.03 : 0.085, k.skin, [0, 0, 0], head);
    k.both((s) => {
      k.box(0.03, 0.07, 0.05, 0.012, k.skin, [s * 0.158, -0.01, 0.005], head);
      EYES[c.eyes][1](k, s);
      if (c.eyes !== 'marah' && c.eyes !== 'sedih') k.box(0.075, 0.017, 0.02, 0.008, k.hm, [s * 0.07, 0.055, -0.137], head).rotation.z = s * -0.12;
      if (fem && c.face !== 'blush') k.ball(0.026, k.M(shade(c.skin, 0).offsetHSL(0.01, 0.3, 0.03), 0.9), [s * 0.1, -0.05, -0.128], head, [1, 0.6, 0.3]);
    });
    k.ball(0.02, k.M(shade(c.skin, -0.06), 0.8), [0, -0.035, -0.142], head, [1, 0.85, 0.7]);
    const n = head.children.length;
    MOUTH[c.mouth][1](k);
    const still = new T.Group();
    head.children.slice(n).forEach((o) => still.add(o));
    head.add(still);
    parts.mouth = Object.assign(talkMouth(k, c.mouth), { still });
    if (FACE[c.face][1]) FACE[c.face][1](k);

    k.nape = () => k.box(0.34, 0.2, 0.09, 0.04, k.hm, [0, 0, 0.135], head);
    if (!hatOpt.noHair && hairBase !== 'none') {
      const short = hairBase === 'short';
      k.box(0.33, short ? 0.07 : 0.1, 0.31, 0.04, k.hm, [0, short ? 0.13 : 0.145, 0], head);
      if (hairBase !== 'long') k.box(0.33, short ? 0.13 : 0.2, 0.085, 0.035, k.hm, [0, short ? 0.08 : 0.055, 0.125], head);
      k.both((s) => k.box(0.04, short ? 0.1 : 0.17, 0.22, 0.02, k.hm, [s * 0.165, short ? 0.09 : 0.065, 0.03], head));
      if (!hairOpt.bare) {
        if (fem) {
          k.box(0.32, 0.075, 0.05, 0.025, k.hm, [0, 0.1, -0.14], head);
          k.both((s) => { k.box(0.09, 0.15, 0.05, 0.025, k.hm, [s * 0.115, 0.055, -0.138], head).rotation.z = s * 0.25; });
        } else if (!short) [[-0.115, 0.075, 0.07], [-0.04, 0.095, 0.075], [0.04, 0.085, 0.07], [0.115, 0.07, 0.065]].forEach(([x, y, w]) => k.box(w, 0.06, 0.045, 0.02, k.hm, [x, y + 0.04, -0.14], head));
      }
    }
    if (!hatOpt.noHair && hairFn && !(hatOpt.cover && hairOpt.tall)) hairFn(k);
    if (hatFn) hatFn(k);
    if (GLASSES[c.glassS][1]) GLASSES[c.glassS][1](k);

    // badan: pria kotak tebal; wanita berlekuk (bahu sempit, pinggang ramping, pinggul lebar)
    const td = 0.25, tw = k.tw;
    const torso = k.torso = new T.Group(); body.add(torso); parts.torso = torso;
    const hips = pantOpt.rok || topOpt.coat ? (topOpt.coat ? shirt : k.pants) : k.pants;
    if (fem) {
      k.shape = topOpt.loose ? LOOSE : FIT;
      loft(k, k.shape, shirt, -0.11, 0.342, true);
      loft(k, HIPS, hips, -0.295, 0.185, true);
      belt(k, -0.115, 0.025, k.dark, 0);
      k.box(0.045, 0.03, 0.01, 0.008, k.gold, [0, -0.115, -frontDepth(HIPS, 0, -0.115) - 0.008], torso);
      k.box(0.11, 0.035, 0.15, 0.016, k.trim, [0, 0.224, 0], torso);
    } else {
      k.box(tw, 0.44, td, 0.07, shirt, [0, 0, 0], torso);
      k.box(tw * 0.42, 0.045, td + 0.01, 0.018, k.trim, [0, 0.215, 0], torso);
      k.box(tw + 0.012, 0.13, td + 0.012, 0.05, hips, [0, -0.2, 0], torso);
      k.box(tw + 0.016, 0.03, td + 0.016, 0.012, k.dark, [0, -0.13, 0], torso);
      k.box(0.06, 0.04, 0.012, 0.01, k.gold, [0, -0.13, -td / 2 - 0.012], torso);
    }

    // bahu: pria lebar & sejajar puncak badan; wanita sempit, lebih turun (landai), tangan agak keluar agar tak menembus pinggul
    const armX = tw / 2 + (fem ? 0.035 : 0.055), shoulder = { drop: fem ? 0.075 : 0.05, rest: fem ? -0.09 : 0 };
    const sleeveM = topOpt.sleeve !== undefined ? k.M(topOpt.sleeve, 0.8) : shirt;
    k.arms = parts.arms = [-1, 1].map((s) => {
      const arm = new T.Group(); arm.position.x = s * armX; Object.assign(arm.userData, shoulder); body.add(arm);
      const puff = fem && topOpt.loose ? 0.012 : 0;
      if (sleeve) k.box((fem ? 0.105 : 0.13) + puff, 0.17, (fem ? 0.12 : 0.14) + puff, 0.045, sleeveM, [0, -0.05, 0], arm);
      else k.box(k.aw + 0.012, 0.13, k.aw + 0.012, 0.04, k.skin, [0, -0.05, 0], arm);
      k.box(k.aw, 0.27, k.aw, 0.035, k.skin, [0, -0.22, 0], arm);
      if (sleeve === 2) k.box(k.aw + 0.022 + puff, 0.27, k.aw + 0.022 + puff, 0.035, sleeveM, [0, -0.215, 0], arm);
      k.box(k.aw + 0.01, 0.1, k.aw + 0.005, 0.035, k.skin, [0, -0.39, 0], arm);
      return arm;
    });

    const len = topOpt.coat || pantOpt.rok ? Math.min(pantOpt.len || 0, topOpt.coat ? 0.68 : 0) : pantOpt.len;
    k.pw = (fem ? 0.125 : 0.14) + (pantOpt.wide || 0);
    k.legs = parts.legs = [-1, 1].map((s) => {
      const leg = new T.Group(); leg.position.x = s * (fem ? 0.085 : 0.1); body.add(leg);
      k.box(k.lw, 0.68, k.lw, 0.035, k.skin, [0, -0.4, 0], leg);
      if (len) k.box(k.pw, len, k.pw, Math.min(0.05, len / 3), k.pants, [0, -len / 2, 0], leg);
      if (len < 0.55 && c.shoes === 'sneakers') k.box(k.lw + 0.01, 0.09, k.lw + 0.01, 0.03, k.white, [0, -0.68, 0], leg);
      SHOES[c.shoes][1](k, leg);
      return leg;
    });
    if (pantOpt.extra && !pantOpt.rok && !topOpt.coat) pantOpt.extra(k);

    // rok / bagian bawah gaun & jubah: grup yang posisinya diatur animasi badan
    parts.skirt = null;
    const rok = topOpt.coat || pantOpt.rok;
    if (rok) {
      const g = parts.skirt = new T.Group(); g.userData.len = rok; body.add(g);
      const m = (topOpt.coat ? shirt : k.pants).clone(); m.side = T.DoubleSide; m.flatShading = !topOpt.coat && !!pantOpt.flat;
      lib.mesh(new T.CylinderGeometry(0.2, topOpt.coat ? 0.31 : pantOpt.flare || 0.33, rok, (!topOpt.coat && pantOpt.seg) || 28, 1, true), m, [0, 0.17 - rok / 2, 0], g);
      if (!topOpt.coat && pantOpt.extra) pantOpt.extra(k, g);
      // badan wanita tipis: pinggang rok dipipihkan depan-belakang, melebar lagi ke bawah
      if (fem) g.children.forEach((o) => { if (o.isMesh) bake(o, (p, i) => p.setZ(i, p.getZ(i) * (0.68 + 0.32 * Math.max(0, Math.min(1, (0.17 - p.getY(i)) / rok))))); });
    }

    // hiasan atasan, aksesoris, dan tali tas dibuat pada acuan dada datar lalu ditempelkan ke badan
    const flat = (fn) => {
      const n = torso.children.length, zf = k.zf;
      if (fem) k.zf = -0.133;
      fn();
      if (fem) hug(k, n);
      k.zf = zf;
    };
    if (topFn) flat(() => topFn(k));
    if (hatOpt.drape) hatOpt.drape(k);
    flat(() => {
      accList(c.acc).forEach((id) => ACCS[id][1](k));
      if (BACKS[c.back][1]) BACKS[c.back][1](k);
    });
  }

  /* ---------- NPC: karakter pemain yang dilebur jadi satu SkinnedMesh (1 draw call) ----------
     Tulang: 0 badan+kepala, 1-2 kaki, 3-4 tangan. Warna dipindah ke vertex color. */
  let crowdMat = null;
  function lowLib(T) {
    const mesh = (geo, m, p, par) => { const o = new T.Mesh(geo, m); if (p) o.position.set(p[0], p[1], p[2]); if (par) par.add(o); return o; };
    // kotak kecil dibiarkan tajam; yang besar cukup satu potongan sudut (108 segitiga, bukan 192)
    const rbox = (w, h, d, r, m, p, par) => {
      const n = Math.max(w, h, d) < 0.16 ? 1 : 3, g = new T.BoxGeometry(w, h, d, n, n, n);
      if (n > 1) {
        const pos = g.attributes.position, nor = g.attributes.normal, size = [w, h, d], inner = size.map((s) => Math.max(0, s / 2 - r));
        for (let i = 0; i < pos.count; i++) {
          const v = size.map((s, a) => { const x = pos.array[i * 3 + a]; return Math.abs(x) < s / 3 ? Math.sign(x) * inner[a] : x; });
          const q = v.map((x, a) => Math.max(-inner[a], Math.min(inner[a], x))), e = v.map((x, a) => x - q[a]), len = Math.hypot(e[0], e[1], e[2]);
          if (len > 1e-6) { const u = e.map((x) => x / len); nor.setXYZ(i, u[0], u[1], u[2]); pos.setXYZ(i, q[0] + u[0] * r, q[1] + u[1] * r, q[2] + u[2] * r); }
          else pos.setXYZ(i, v[0], v[1], v[2]);
        }
      }
      return mesh(g, m, p, par);
    };
    return { T, mesh, rbox, mat: (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c }, o)), low: true };
  }
  function crowd(T, cfg) {
    const body = new T.Group(), parts = {};
    build(lowLib(T), body, parts, cfg);
    // pose berdiri (sama seperti pemain)
    parts.head.position.y = 1.58; parts.torso.position.y = 1.2;
    parts.arms.forEach((a, i) => { a.position.y = 1.45 - a.userData.drop; a.rotation.z = (i ? -1 : 1) * a.userData.rest; });
    parts.legs.forEach((l) => { l.position.y = 0.9; l.scale.y = 0.9 / 0.87; });
    if (parts.skirt) parts.skirt.position.y = 0.87;
    body.updateMatrixWorld(true);

    const limbs = [...parts.legs, ...parts.arms], pos = [], nor = [], col = [], skin = [];
    // mulut bicara tidak ikut dilebur; rentang mulut diam dicatat agar bisa disembunyikan selagi bicara
    const { talk: talkG, still } = parts.mouth;
    talkG.removeFromParent();
    let range = null;
    const add = (o, bone) => {
      if (!o.visible) return;
      const from = pos.length;
      if (limbs.includes(o)) bone = limbs.indexOf(o) + 1;
      // lensa bening dilewati: setelah dilebur akan jadi buram menutupi mata
      if (o.isMesh && !(o.material.transparent && o.material.opacity < 0.6)) {
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        const c = o.material.color;
        for (let i = 0; i < g.attributes.position.count; i++) {
          pos.push(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
          nor.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i));
          col.push(c.r, c.g, c.b); skin.push(bone);
        }
        g.dispose();
      }
      o.children.forEach((k) => add(k, bone));
      if (o === still) range = [from, pos.length];
    };
    add(body, 0);
    const joints = limbs.map((l) => l.position.clone());
    body.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });

    const geo = new T.BufferGeometry(), n = skin.length;
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    skin.forEach((b, i) => { index[i * 4] = b; weight[i * 4] = 1; });
    geo.setAttribute('skinIndex', new T.BufferAttribute(index, 4));
    geo.setAttribute('skinWeight', new T.BufferAttribute(weight, 4));

    crowdMat = crowdMat || new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: T.DoubleSide });
    const mesh = new T.SkinnedMesh(geo, crowdMat), root = new T.Bone();
    const bones = joints.map((p) => { const b = new T.Bone(); b.position.copy(p); root.add(b); return b; });
    bones.slice(2).forEach((b, i) => { b.rotation.z = (i ? -1 : 1) * parts.arms[i].userData.rest; });
    // bind pada pose diam (tangan sudah miring di geometri), jadi rotasi awal ikut terhitung
    mesh.add(root); mesh.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton([root, ...bones]));

    const face = new T.Group(); face.position.copy(parts.head.position); face.add(talkG); mesh.add(face);
    const attr = geo.attributes.position, saved = attr.array.slice(range[0], range[1]);
    let shown = true;
    const proxy = {
      ...parts.mouth,
      still: {
        set visible(v) {
          if (v === shown) return;
          shown = v;
          if (v) attr.array.set(saved, range[0]); else attr.array.fill(0, range[0], range[1]);
          attr.needsUpdate = true;
        },
      },
    };
    const own = [];
    talkG.children.forEach((o) => own.push(o.geometry, o.material));
    return { mesh, legs: bones.slice(0, 2), arms: bones.slice(2), own, talk: (v) => talk({ mouth: proxy }, v) };
  }

  window.DDAvatar = { DEF, LISTS, ACC_MAX, accList, toggleAcc, norm, options, random, build, crowd, talk };
})();

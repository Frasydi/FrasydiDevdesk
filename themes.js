/* Furnitur bertema untuk lantai 2 bawaan: Kamar utama, Perpustakaan, Studio musik, Gym.
   Tiap tema maksimal 20 furnitur. Bentuk dibuat dari bagian sederhana (kotak, tabung, bola) dan
   ukuran alasnya dihitung dari bagian-bagian itu. LAYOUT berisi tata letak bawaan tiap ruangan. */
(function () {
  const MAXPER = 20;
  const B = (w, h, d, x, y, z, col, o) => ['b', w, h, d, x, y, z, col, o];
  const C = (r, h, x, y, z, col, o) => ['c', r, r, h, x, y, z, col, o];
  const K = (rt, rb, h, x, y, z, col, o) => ['c', rt, rb, h, x, y, z, col, o];
  const S = (r, x, y, z, col, o) => ['s', r, x, y, z, col, o];
  const grid = (nx, nz, fn) => { const out = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push(fn(i, j)); return out; };
  const WD = 0x5a3b24, WL = 0xb98a5a, BK = 0x1c1d24, MT = 0x9aa3ae, WH = 0xf2efe8, GR = 0x3a3f4a, GD = 0xc9a24a, LTH = 0x6b3a22;
  const GLOW = { emissive: 0xffe2a0, emissiveIntensity: 0.6 };
  const MET = { metal: 0.7, rough: 0.3 };
  const books = (w, y, z, n) => grid(n, 1, (i) => B(w / n - 0.012, 0.2 + (i % 3) * 0.04, 0.2, -w / 2 + (i + 0.5) * (w / n), y + 0.1 + (i % 3) * 0.02, z, [0xb91c1c, 0x1d4ed8, 0x15803d, 0xa16207, 0x7e22ce][i % 5]));
  const shelfFrame = (w, h, d, rows, col) => [B(0.04, h, d, -w / 2 + 0.02, h / 2, 0, col), B(0.04, h, d, w / 2 - 0.02, h / 2, 0, col), B(w, h, 0.03, 0, h / 2, -d / 2 + 0.015, col),
    ...grid(1, rows + 1, (_, j) => B(w, 0.035, d, 0, 0.02 + j * ((h - 0.04) / rows), 0, col))];

  const ITEMS = {
    kamar: [
      { id: 'ku_ranjang', name: 'Ranjang suite', use: 'kasur', parts: [B(2.0, 0.3, 2.2, 0, 0.25, 0, WD), B(1.9, 0.26, 2.05, 0, 0.5, 0.02, 0xe9e4da), B(1.9, 0.1, 1.2, 0, 0.66, 0.42, 'a'), B(2.1, 1.25, 0.12, 0, 0.78, -1.1, LTH), B(0.7, 0.16, 0.4, -0.45, 0.7, -0.75, WH), B(0.7, 0.16, 0.4, 0.45, 0.7, -0.75, WH)] },
      { id: 'ku_nakas', name: 'Nakas suite', table: 0.55, parts: [B(0.5, 0.55, 0.4, 0, 0.275, 0, WD), B(0.54, 0.03, 0.44, 0, 0.565, 0, LTH), B(0.4, 0.14, 0.02, 0, 0.4, 0.205, LTH), B(0.08, 0.02, 0.02, 0, 0.4, 0.22, GD, MET), C(0.05, 0.2, 0, 0.67, 0, GD, MET), K(0.07, 0.11, 0.14, 0, 0.84, 0, 0xffe9b0, GLOW)] },
      { id: 'ku_lemari', name: 'Lemari pakaian besar', parts: [B(1.8, 2.2, 0.6, 0, 1.1, 0, WD), B(0.87, 2.05, 0.02, -0.44, 1.1, 0.305, LTH), B(0.87, 2.05, 0.02, 0.44, 1.1, 0.305, LTH), B(0.03, 0.3, 0.03, -0.06, 1.1, 0.33, GD, MET), B(0.03, 0.3, 0.03, 0.06, 1.1, 0.33, GD, MET)] },
      { id: 'ku_rias', name: 'Meja rias', table: 0.75, parts: [B(0.9, 0.05, 0.45, 0, 0.75, 0, WH), B(0.05, 0.73, 0.4, -0.4, 0.365, 0, WH), B(0.05, 0.73, 0.4, 0.4, 0.365, 0, WH), B(0.7, 0.85, 0.03, 0, 1.2, -0.2, 0xcfe4f0, { metal: 0.8, rough: 0.1 }), B(0.76, 0.91, 0.02, 0, 1.2, -0.215, GD)] },
      { id: 'ku_bangku_rias', name: 'Bangku rias', seat: 'chair', parts: [C(0.22, 0.08, 0, 0.44, 0, 'a'), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => C(0.02, 0.42, a * 0.14, 0.21, b * 0.14, GD, MET))] },
      { id: 'ku_bangku_ujung', name: 'Bangku ujung ranjang', seat: 'sofa', parts: [B(1.4, 0.3, 0.45, 0, 0.3, 0, 'a'), B(1.44, 0.06, 0.49, 0, 0.16, 0, WD), B(0.05, 0.14, 0.05, -0.65, 0.07, 0, WD), B(0.05, 0.14, 0.05, 0.65, 0.07, 0, WD)] },
      { id: 'ku_kursi_sayap', name: 'Kursi bersayap', seat: 'chair', parts: [B(0.8, 0.3, 0.8, 0, 0.3, 0, 'a'), B(0.8, 0.85, 0.16, 0, 0.7, -0.32, 'a'), B(0.14, 0.4, 0.6, -0.4, 0.55, 0.05, 'a'), B(0.14, 0.4, 0.6, 0.4, 0.55, 0.05, 'a'), B(0.7, 0.12, 0.6, 0, 0.5, 0.08, 0xe9d8c4), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => B(0.06, 0.16, 0.06, a * 0.33, 0.08, b * 0.33, WD))] },
      { id: 'ku_lampu_lantai', name: 'Lampu lantai', parts: [C(0.16, 0.03, 0, 0.015, 0, BK), C(0.015, 1.5, 0, 0.78, 0, GD, MET), K(0.12, 0.2, 0.3, 0, 1.6, 0, 0xffe9b0, GLOW)] },
      { id: 'ku_konsol_tv', name: 'Konsol TV kamar', table: 0.5, parts: [B(1.6, 0.5, 0.4, 0, 0.25, 0, WD), B(1.66, 0.04, 0.44, 0, 0.52, 0, LTH), B(1.15, 0.65, 0.05, 0, 0.92, 0, BK), B(1.09, 0.59, 0.01, 0, 0.92, 0.03, 0x0b1220, { emissive: 0x16243a, emissiveIntensity: 0.5 }), B(0.3, 0.05, 0.18, 0, 0.57, 0, BK)] },
      { id: 'ku_keranjang', name: 'Keranjang cucian', parts: [K(0.26, 0.22, 0.6, 0, 0.3, 0, 0xc9a86a, { rough: 1 }), K(0.27, 0.27, 0.03, 0, 0.61, 0, 0x8a6a3a, { rough: 1 })] },
      { id: 'ku_cermin', name: 'Cermin besar berdiri', parts: [B(0.75, 1.85, 0.05, 0, 0.93, 0, GD, MET), B(0.65, 1.75, 0.02, 0, 0.93, 0.03, 0xcfe4f0, { metal: 0.9, rough: 0.05 }), B(0.5, 0.05, 0.35, 0, 0.025, 0.05, GD, MET)] },
      { id: 'ku_karpet', name: 'Karpet bulu bulat', flat: true, parts: [C(1.1, 0.03, 0, 0.015, 0, 'a', { rough: 1 }), C(0.7, 0.04, 0, 0.02, 0, WH, { rough: 1 })] },
      { id: 'ku_gantungan', name: 'Gantungan baju', parts: [C(0.2, 0.03, 0, 0.015, 0, BK), C(0.02, 1.7, 0, 0.85, 0, WD), ...[0, 1, 2, 3].map((i) => B(0.3, 0.02, 0.02, 0, 1.6 - (i % 2) * 0.1, 0, WD, { ry: i * 0.8 })), B(0.4, 0.7, 0.06, 0.1, 1.25, 0.1, 'a')] },
      { id: 'ku_koper', name: 'Koper', parts: [B(0.62, 0.4, 0.26, 0, 0.2, 0, 'a'), B(0.5, 0.3, 0.22, 0.02, 0.55, 0, GR), B(0.04, 0.2, 0.02, 0.16, 0.2, 0.14, MT, MET), B(0.04, 0.2, 0.02, -0.16, 0.2, 0.14, MT, MET)] },
    ],
    perpus: [
      { id: 'pp_rak_tinggi', name: 'Rak buku tinggi', use: 'perpus', parts: [...shelfFrame(1.2, 2.4, 0.35, 5, WD)] },
      { id: 'pp_meja_baca', name: 'Meja baca besar', table: 0.78, parts: [B(1.7, 0.06, 0.85, 0, 0.78, 0, WD), B(0.08, 0.75, 0.75, -0.75, 0.375, 0, LTH), B(0.08, 0.75, 0.75, 0.75, 0.375, 0, LTH), B(1.5, 0.3, 0.02, 0, 0.6, 0.38, LTH), B(0.4, 0.04, 0.3, 0, 0.83, 0.05, 0x0f5132)] },
      { id: 'pp_kursi_baca', name: 'Kursi baca kulit', seat: 'chair', parts: [B(0.8, 0.3, 0.8, 0, 0.3, 0, LTH), B(0.8, 0.8, 0.18, 0, 0.7, -0.32, LTH), B(0.14, 0.38, 0.6, -0.4, 0.55, 0.05, LTH), B(0.14, 0.38, 0.6, 0.4, 0.55, 0.05, LTH), B(0.7, 0.1, 0.6, 0, 0.5, 0.08, 0x8a4a2c)] },
      { id: 'pp_tangga', name: 'Tangga perpustakaan', parts: [B(0.05, 2.1, 0.05, -0.25, 1.05, 0, WD, { rx: 0.18 }), B(0.05, 2.1, 0.05, 0.25, 1.05, 0, WD, { rx: 0.18 }), ...[0.3, 0.7, 1.1, 1.5, 1.9].map((y) => B(0.5, 0.03, 0.14, 0, y, -0.18 + y * 0.18, LTH)), C(0.04, 0.04, -0.25, 0.05, 0.2, BK), C(0.04, 0.04, 0.25, 0.05, 0.2, BK)] },
      { id: 'pp_globe', name: 'Globe antik', parts: [C(0.2, 0.03, 0, 0.015, 0, WD), C(0.02, 0.5, 0, 0.27, 0, GD, MET), S(0.3, 0, 0.88, 0, 0x2f6f8f, { rough: 0.4 }), B(0.04, 0.7, 0.04, -0.33, 0.88, 0, GD, MET)] },
      { id: 'pp_lampu_baca', name: 'Lampu baca kuningan', parts: [C(0.17, 0.03, 0, 0.015, 0, GD, MET), C(0.015, 1.4, 0, 0.72, 0, GD, MET), K(0.08, 0.2, 0.22, 0, 1.55, 0, 0x14532d, { rough: 0.4 }), C(0.05, 0.02, 0, 1.44, 0, 0xffe9b0, GLOW)] },
      { id: 'pp_katalog', name: 'Lemari katalog kartu', table: 1.0, parts: [B(1.1, 1.0, 0.5, 0, 0.5, 0, WD), ...grid(4, 5, (i, j) => B(0.24, 0.16, 0.02, -0.41 + i * 0.27, 0.12 + j * 0.18, 0.255, LTH)), ...grid(4, 5, (i, j) => B(0.08, 0.02, 0.02, -0.41 + i * 0.27, 0.12 + j * 0.18, 0.275, GD, MET))] },
      { id: 'pp_chesterfield', name: 'Sofa Chesterfield', seat: 'sofa', parts: [B(1.9, 0.4, 0.9, 0, 0.3, 0, 0x5e1f1f), B(1.9, 0.6, 0.2, 0, 0.7, -0.35, 0x5e1f1f), B(0.2, 0.4, 0.9, -0.85, 0.6, 0, 0x5e1f1f), B(0.2, 0.4, 0.9, 0.85, 0.6, 0, 0x5e1f1f), B(1.5, 0.14, 0.6, 0, 0.55, 0.05, 0x7a2a2a), ...[-0.85, 0.85].map((x) => B(0.06, 0.1, 0.06, x, 0.05, 0.35, WD))] },
      { id: 'pp_rak_majalah', name: 'Rak majalah', parts: [B(0.6, 0.04, 0.3, 0, 0.05, 0, WD), B(0.6, 0.04, 0.3, 0, 0.5, 0, WD), B(0.04, 1.0, 0.3, -0.3, 0.5, 0, WD), B(0.04, 1.0, 0.3, 0.3, 0.5, 0, WD), ...[0.15, 0.55, 0.92].map((y, i) => B(0.5, 0.02, 0.22, 0, y, 0.02, [0xb91c1c, 0x1d4ed8, 0xa16207][i], { rx: -0.4 }))] },
      { id: 'pp_troli', name: 'Troli buku', table: 0.85, parts: [B(0.8, 0.04, 0.4, 0, 0.85, 0, WD), B(0.8, 0.04, 0.4, 0, 0.4, 0, WD), B(0.04, 0.85, 0.4, -0.38, 0.42, 0, WD), B(0.04, 0.85, 0.4, 0.38, 0.42, 0, WD), ...books(0.7, 0.42, 0, 8), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => C(0.04, 0.04, a * 0.33, 0.04, b * 0.15, BK))] },
      { id: 'pp_podium', name: 'Podium kamus', parts: [B(0.5, 0.95, 0.4, 0, 0.475, 0, WD), B(0.6, 0.05, 0.5, 0, 0.98, 0, LTH), B(0.4, 0.1, 0.3, 0, 1.06, 0, 0x7a2a2a, { rx: -0.2 })] },
      { id: 'pp_jam', name: 'Jam kakek', parts: [B(0.5, 2.0, 0.3, 0, 1.0, 0, LTH), B(0.4, 0.4, 0.05, 0, 1.6, 0.16, WH), B(0.3, 0.9, 0.02, 0, 0.9, 0.155, 0x3b2314), C(0.09, 0.03, 0, 0.55, 0.16, GD, MET), B(0.58, 0.08, 0.38, 0, 2.04, 0, WD)] },
      { id: 'pp_karpet', name: 'Karpet Persia', flat: true, parts: [B(2.2, 0.03, 1.5, 0, 0.015, 0, 0x8b1e2d, { rough: 1 }), B(1.9, 0.035, 1.2, 0, 0.02, 0, 0x1e3a5f, { rough: 1 }), B(1.2, 0.04, 0.6, 0, 0.025, 0, GD, { rough: 1 })] },
      { id: 'pp_patung', name: 'Patung dada', parts: [B(0.34, 0.9, 0.34, 0, 0.45, 0, 0xd8d4c8), B(0.4, 0.05, 0.4, 0, 0.92, 0, 0xd8d4c8), B(0.3, 0.26, 0.16, 0, 1.08, 0, 0xeeeae0), S(0.11, 0, 1.3, 0, 0xeeeae0)] },
    ],
    studio: [
      { id: 'sm_drum', name: 'Drum set', use: 'drum', parts: [C(0.25, 0.36, 0, 0.35, 0, 'a'), C(0.14, 0.22, -0.3, 0.85, -0.1, 'a'), C(0.14, 0.22, 0.3, 0.85, -0.1, 'a'), C(0.2, 0.3, 0.55, 0.5, 0.2, 'a'), C(0.17, 0.12, -0.35, 0.55, 0.3, 0xd9dee4, MET), C(0.02, 0.8, -0.65, 0.4, -0.1, MT, MET), C(0.2, 0.015, -0.65, 0.85, -0.1, GD, MET), C(0.02, 0.9, 0.7, 0.45, -0.15, MT, MET), C(0.18, 0.015, 0.7, 0.95, -0.15, GD, MET), B(0.5, 0.02, 0.1, -0.15, 0.12, 0.42, GR)] },
      { id: 'sm_kursi_drum', name: 'Kursi drum', seat: 'chair', parts: [C(0.2, 0.09, 0, 0.5, 0, BK), ...[0, 1, 2].map((i) => B(0.03, 0.5, 0.03, Math.sin(i * 2.1) * 0.15, 0.25, Math.cos(i * 2.1) * 0.15, MT, MET))] },
      { id: 'sm_keyboard', name: 'Keyboard & stand', use: 'piano', table: 0.85, parts: [B(1.1, 0.07, 0.3, 0, 0.85, 0, BK), B(1.0, 0.025, 0.14, 0, 0.9, 0.05, WH), ...grid(8, 1, (i) => B(0.03, 0.03, 0.08, -0.42 + i * 0.12, 0.93, 0.02, BK)), B(0.03, 0.84, 0.03, -0.4, 0.42, 0, MT, MET), B(0.03, 0.84, 0.03, 0.4, 0.42, 0, MT, MET), B(0.9, 0.03, 0.3, 0, 0.03, 0, MT, MET)] },
      { id: 'sm_gitar', name: 'Gitar & stand', use: 'gitar', parts: [B(0.5, 0.03, 0.4, 0, 0.015, 0, BK), B(0.03, 0.4, 0.03, 0, 0.2, -0.1, BK), B(0.3, 0.03, 0.05, 0, 0.42, -0.04, BK), S(0.16, 0, 0.6, 0.02, 'a', { sy: 1.2, sz: 0.35 }), S(0.11, 0, 0.88, 0.02, 'a', { sy: 1.1, sz: 0.35 }), B(0.05, 0.75, 0.03, 0, 1.2, 0.02, 0x3b2314), B(0.07, 0.16, 0.03, 0, 1.63, 0.02, BK)] },
      { id: 'sm_amp', name: 'Amplifier', use: 'amp', parts: [B(0.7, 0.6, 0.35, 0, 0.3, 0, BK), B(0.62, 0.5, 0.02, 0, 0.3, 0.18, 0x3a3a3a), C(0.12, 0.02, -0.16, 0.36, 0.19, GR), C(0.12, 0.02, 0.16, 0.36, 0.19, GR), ...grid(4, 1, (i) => C(0.025, 0.02, -0.22 + i * 0.15, 0.53, 0.19, MT, MET))] },
      { id: 'sm_mixing', name: 'Meja mixing', use: 'mixing', table: 0.8, parts: [B(1.6, 0.06, 0.7, 0, 0.78, 0, WD), B(0.06, 0.76, 0.6, -0.72, 0.38, 0, BK), B(0.06, 0.76, 0.6, 0.72, 0.38, 0, BK), B(0.8, 0.05, 0.4, 0, 0.83, 0, BK), ...grid(10, 1, (i) => B(0.025, 0.02, 0.15, -0.35 + i * 0.078, 0.87, 0, i % 3 ? MT : 0xef4444))] },
      { id: 'sm_speaker', name: 'Speaker monitor & stand', use: 'speaker', parts: [C(0.2, 0.03, 0, 0.015, 0, BK), C(0.02, 1.1, 0, 0.56, 0, MT, MET), B(0.34, 0.5, 0.3, 0, 1.3, 0, BK), C(0.11, 0.02, 0, 1.2, 0.16, GR), C(0.04, 0.02, 0, 1.45, 0.16, GR)] },
      { id: 'sm_mic', name: 'Mikrofon & pop filter', use: 'mic', parts: [C(0.2, 0.03, 0, 0.015, 0, BK), C(0.015, 1.5, 0, 0.78, 0, BK), S(0.05, 0, 1.55, 0.1, MT, MET), C(0.14, 0.01, 0, 1.55, 0.18, GR, { rx: 1.57 })] },
      { id: 'sm_panel', name: 'Panel akustik', use: 'panel', parts: [B(1.2, 1.5, 0.08, 0, 1.0, 0, 'a'), ...grid(4, 3, (i, j) => B(0.26, 0.4, 0.03, -0.45 + i * 0.3, 0.55 + j * 0.45, 0.05, GR)), B(0.08, 0.3, 0.3, -0.5, 0.15, 0, BK), B(0.08, 0.3, 0.3, 0.5, 0.15, 0, BK)] },
      { id: 'sm_rak_piringan', name: 'Rak piringan hitam', use: 'perpus', parts: [...shelfFrame(1.0, 1.3, 0.38, 3, WD), ...[0, 1, 2].flatMap((r) => grid(12, 1, (i) => B(0.03, 0.3, 0.32, -0.45 + i * 0.08, 0.2 + r * 0.42, 0, [0xef4444, 0x111111, 0x3b82f6, 0xfacc15][i % 4])))] },
      { id: 'sm_sofa', name: 'Sofa studio', seat: 'sofa', parts: [B(1.8, 0.38, 0.85, 0, 0.3, 0, 'a'), B(1.8, 0.55, 0.2, 0, 0.65, -0.33, 'a'), B(0.18, 0.35, 0.85, -0.81, 0.55, 0, 'a'), B(0.18, 0.35, 0.85, 0.81, 0.55, 0, 'a'), ...[-0.8, 0.8].map((x) => B(0.05, 0.12, 0.05, x, 0.06, 0.35, BK))] },
      { id: 'sm_bilik', name: 'Bilik vokal', use: 'bilik', parts: [B(1.1, 0.06, 1.0, 0, 0.03, 0, GR), B(1.1, 0.06, 1.0, 0, 2.17, 0, GR), B(0.08, 2.1, 1.0, -0.51, 1.1, 0, GR), B(0.08, 2.1, 1.0, 0.51, 1.1, 0, GR), B(1.1, 2.1, 0.08, 0, 1.1, -0.46, GR), B(0.94, 1.6, 0.02, 0, 1.2, 0.48, 0x9ad4ff, { opacity: 0.3, rough: 0.1 }), ...grid(2, 3, (i, j) => B(0.02, 0.4, 0.3, -0.46 + i * 0.92, 0.5 + j * 0.55, 0, 'a'))] },
      { id: 'sm_karpet', name: 'Karpet studio', use: 'lesehan', flat: true, parts: [B(2.0, 0.03, 1.4, 0, 0.015, 0, 'a', { rough: 1 }), B(1.8, 0.035, 0.2, 0, 0.02, 0.4, BK, { rough: 1 }), B(1.8, 0.035, 0.2, 0, 0.02, -0.4, BK, { rough: 1 })] },
    ],
    gym: [
      { id: 'gm_treadmill', name: 'Treadmill', use: 'treadmill', parts: [B(0.8, 0.15, 1.7, 0, 0.2, 0.1, GR), B(0.6, 0.03, 1.5, 0, 0.29, 0.1, BK), B(0.05, 1.0, 0.05, -0.36, 0.95, -0.65, MT, MET), B(0.05, 1.0, 0.05, 0.36, 0.95, -0.65, MT, MET), B(0.8, 0.3, 0.12, 0, 1.3, -0.7, BK), B(0.35, 0.12, 0.02, 0, 1.3, -0.63, 0x0f766e, { emissive: 0x0f766e, emissiveIntensity: 0.6 })] },
      { id: 'gm_sepeda', name: 'Sepeda statis', use: 'sepeda', parts: [B(0.5, 0.06, 1.0, 0, 0.03, 0, BK), B(0.08, 0.7, 0.08, 0, 0.5, -0.1, 'a', { rx: 0.2 }), C(0.2, 0.06, 0, 0.55, 0.3, BK, { rz: 1.57 }), B(0.3, 0.06, 0.22, 0, 0.92, -0.25, BK), B(0.5, 0.05, 0.05, 0, 1.15, -0.4, MT, MET), B(0.22, 0.1, 0.02, 0, 1.22, -0.4, 0x0f766e, { emissive: 0x0f766e, emissiveIntensity: 0.6 }), B(0.08, 0.8, 0.05, 0, 0.75, -0.42, 'a')] },
      { id: 'gm_bangku', name: 'Bangku angkat beban', use: 'bench', parts: [B(0.32, 0.1, 1.2, 0, 0.45, 0.1, BK), B(0.32, 0.1, 0.4, 0, 0.6, -0.55, BK, { rx: -0.5 }), B(0.06, 0.4, 0.06, -0.12, 0.2, 0.55, MT, MET), B(0.06, 0.4, 0.06, 0.12, 0.2, 0.55, MT, MET), B(0.5, 0.05, 0.05, 0, 0.05, 0.55, MT, MET)] },
      { id: 'gm_rak_dumbbell', name: 'Rak dumbbell', use: 'dumbbell', parts: [B(1.4, 0.06, 0.45, 0, 0.5, 0, BK), B(1.4, 0.06, 0.45, 0, 0.9, 0, BK), B(0.06, 0.9, 0.45, -0.67, 0.45, 0, BK), B(0.06, 0.9, 0.45, 0.67, 0.45, 0, BK), ...[0.56, 0.96].flatMap((y) => grid(5, 1, (i) => ['c', 0.05 + (i % 3) * 0.01, 0.05 + (i % 3) * 0.01, 0.3, -0.5 + i * 0.25, y + 0.05, 0, BK, { rz: 1.57 }]))] },
      { id: 'gm_squat', name: 'Squat rack & barbel', use: 'squat', parts: [B(0.06, 2.1, 0.06, -0.6, 1.05, -0.4, 'a'), B(0.06, 2.1, 0.06, 0.6, 1.05, -0.4, 'a'), B(0.06, 2.1, 0.06, -0.6, 1.05, 0.4, 'a'), B(0.06, 2.1, 0.06, 0.6, 1.05, 0.4, 'a'), B(1.26, 0.06, 0.06, 0, 2.05, -0.4, 'a'), B(1.26, 0.06, 0.06, 0, 2.05, 0.4, 'a'), C(0.015, 1.9, 0, 1.3, 0, MT, { ...MET, rz: 1.57 }), C(0.22, 0.05, -0.75, 1.3, 0, BK, { rz: 1.57 }), C(0.22, 0.05, 0.75, 1.3, 0, BK, { rz: 1.57 })] },
      { id: 'gm_matras', name: 'Matras yoga', use: 'yoga', flat: true, parts: [B(0.65, 0.025, 1.8, 0, 0.0125, 0, 'a', { rough: 1 }), B(0.5, 0.03, 1.6, 0, 0.015, 0, 0xe9e4da, { rough: 1 })] },
      { id: 'gm_plyo', name: 'Kotak plyo', use: 'plyo', parts: [B(0.75, 0.5, 0.6, 0, 0.25, 0, WL), B(0.75, 0.04, 0.6, 0, 0.5, 0, 'a'), B(0.4, 0.06, 0.02, 0, 0.25, 0.31, BK)] },
      { id: 'gm_kettlebell', name: 'Kettlebell set', use: 'kettlebell', parts: [...[0, 1, 2].flatMap((i) => [S(0.1 + i * 0.02, -0.3 + i * 0.3, 0.12 + i * 0.02, 0, i === 1 ? 'a' : BK), ['c', 0.03, 0.03, 0.16, -0.3 + i * 0.3, 0.3 + i * 0.05, 0, BK, null]]), B(1.0, 0.04, 0.35, 0, 0.02, 0, GR)] },
      { id: 'gm_karung', name: 'Punching bag', use: 'tinju', parts: [B(0.5, 0.06, 0.5, 0, 0.03, 0, BK), C(0.02, 2.1, 0, 1.05, -0.2, MT, MET), B(0.04, 0.04, 0.4, 0, 2.08, -0.05, MT, MET), C(0.2, 1.0, 0, 1.2, 0.15, 'a', { rough: 0.8 }), C(0.01, 0.6, 0, 1.95, 0.15, MT)] },
      { id: 'gm_handuk', name: 'Rak handuk', use: 'handuk', parts: [B(0.05, 1.3, 0.05, -0.4, 0.65, 0, MT, MET), B(0.05, 1.3, 0.05, 0.4, 0.65, 0, MT, MET), ...[0.6, 0.9, 1.2].map((y, i) => B(0.85, 0.025, 0.025, 0, y, 0, MT, MET)), B(0.6, 0.02, 0.2, 0, 0.92, 0, WH), B(0.6, 0.02, 0.2, 0, 1.22, 0, 'a'), B(0.5, 0.02, 0.2, 0, 0.62, 0, 0x93c5fd)] },
      { id: 'gm_cermin', name: 'Cermin gym', use: 'flex', parts: [B(1.6, 1.9, 0.05, 0, 1.0, 0, GR), B(1.5, 1.8, 0.02, 0, 1.0, 0.03, 0xcfe4f0, { metal: 0.9, rough: 0.05 }), B(0.12, 0.05, 0.4, -0.6, 0.025, 0.1, GR), B(0.12, 0.05, 0.4, 0.6, 0.025, 0.1, GR)] },
      { id: 'gm_dispenser', name: 'Dispenser air', use: 'galon', parts: [B(0.34, 0.95, 0.34, 0, 0.475, 0, WH), B(0.36, 0.05, 0.36, 0, 0.97, 0, MT, MET), K(0.14, 0.15, 0.4, 0, 1.2, 0, 0x93c5fd, { opacity: 0.6, rough: 0.1 }), B(0.08, 0.04, 0.06, -0.05, 0.75, 0.19, 0x3b82f6), B(0.08, 0.04, 0.06, 0.05, 0.75, 0.19, 0xef4444)] },
      { id: 'gm_loker', name: 'Loker', use: 'loker', parts: [B(0.9, 1.8, 0.45, 0, 0.9, 0, 0x475569), ...grid(3, 1, (i) => B(0.27, 1.7, 0.02, -0.3 + i * 0.3, 0.9, 0.235, 0x64748b)), ...grid(3, 1, (i) => B(0.03, 0.15, 0.02, -0.2 + i * 0.3, 1.0, 0.255, 0xd1d5db, MET))] },
      { id: 'gm_dayung', name: 'Mesin dayung', use: 'dayung', parts: [B(0.3, 0.05, 1.9, 0, 0.3, 0, MT, MET), B(0.08, 0.3, 0.08, 0, 0.15, 0.7, BK), B(0.08, 0.3, 0.08, 0, 0.15, -0.7, BK), B(0.3, 0.08, 0.3, 0, 0.36, 0.25, BK), C(0.25, 0.14, 0, 0.55, -0.85, 'a'), B(0.5, 0.35, 0.08, 0, 0.5, -0.92, BK)] },
      { id: 'gm_bola', name: 'Bola senam', use: 'bolasenam', parts: [S(0.35, 0, 0.35, 0, 'a', { rough: 0.5 })] },
    ],
  };
  const TITLES = { kamar: 'Kamar utama', perpus: 'Perpustakaan', studio: 'Studio musik', gym: 'Gym' };
  const ICONS = { kamar: 'bed', perpus: 'book', studio: 'music', gym: 'heart' };
  const ACCENT = { ku: 0x4b5f8a, pp: 0x5e1f1f, sm: 0x6d28d9, gm: 0xe11d48 };

  // bagian -> kotak pembatas {hw, hd}
  function bounds(parts) {
    let hw = 0, hd = 0;
    parts.forEach((p) => {
      const x = p[0] === 'b' ? p[4] : p[0] === 'c' ? p[4] : p[2], z = p[0] === 'b' ? p[6] : p[0] === 'c' ? p[6] : p[4];
      const o = (p[0] === 'b' ? p[8] : p[0] === 'c' ? p[8] : p[6]) || {};
      const ew = p[0] === 'b' ? p[1] / 2 : p[0] === 'c' ? Math.max(p[1], p[2]) : p[1] * (o.sx || 1);
      const ed = p[0] === 'b' ? p[3] / 2 : p[0] === 'c' ? Math.max(p[1], p[2]) : p[1] * (o.sz || 1);
      hw = Math.max(hw, Math.abs(x) + ew); hd = Math.max(hd, Math.abs(z) + ed);
    });
    return { hw: Math.round(hw * 100) / 100, hd: Math.round(hd * 100) / 100 };
  }
  const LIST = [], BY_THEME = {};
  Object.keys(ITEMS).forEach((theme) => {
    BY_THEME[theme] = [];
    ITEMS[theme].forEach((it) => {
      const f = bounds(it.parts);
      LIST.push({ type: it.id, theme, name: it.name, parts: it.parts, use: it.use, seat: it.seat, flat: !!it.flat, table: it.table ? { hw: f.hw, hd: f.hd, h: it.table } : null, acc: ACCENT[it.id.slice(0, 2)], ...f });
      BY_THEME[theme].push(it.id);
    });
  });
  const SPEC = Object.fromEntries(LIST.map((s) => [s.type, s]));

  function build(h, type, c) {
    const s = SPEC[type]; if (!s) return null;
    const { T, bx, cy, mat } = h, g = new T.Group(), acc = typeof c === 'number' ? c : s.acc;
    const M = (col, o) => { o = o || {}; const a = col === 'a'; return mat(a ? acc : col, { roughness: o.rough != null ? o.rough : 0.65, metalness: o.metal != null ? o.metal : 0.1, ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.emissiveIntensity } : {}), ...(o.opacity ? { transparent: true, opacity: o.opacity } : {}) }); };
    const rot = (m, o) => { if (o) m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); return m; };
    s.parts.forEach((p) => {
      if (p[0] === 'b') rot(bx(p[1], p[2], p[3], M(p[7], p[8]), [p[4], p[5], p[6]], g), p[8]);
      else if (p[0] === 'c') rot(cy(p[1], p[2], p[3], M(p[7], p[8]), [p[4], p[5], p[6]], g, 20), p[8]);
      else {
        const o = p[6] || {}, m = new T.Mesh(new T.SphereGeometry(p[1], 20, 14), M(p[5], o));
        m.position.set(p[2], p[3], p[4]); m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1); m.castShadow = m.receiveShadow = true; g.add(m);
      }
    });
    return g;
  }
  function entry(h, type) {
    const s = SPEC[type], F = { name: s.name, floorOnly: true, build: (c) => build(h, type, c) };
    if (!s.flat) F.col = { type: 'r', hw: s.hw, hd: s.hd };
    if (s.table) F.table = { ...s.table };
    if (s.seat) F.seat = s.seat;
    if (s.use) F.use = s.use;
    if (s.flat) F.flat = true;
    return F;
  }

  /* ---- ruangan lantai 2 bawaan ---- */
  const E = 3; // lantai atas tiap ruangan setinggi 3
  const ROOMS = [
    { key: 'santai', name: 'Ruang santai', x0: 3, x1: 8, z0: -6, z1: 6, wc: 0xd9c9a8, fc: 0x9a7a52, floor: 'kayu', theme: null },
    { key: 'studio', name: 'Studio musik', x0: -3, x1: 3, z0: -6, z1: 0, wc: 0x3b2f5c, fc: 0x2b2b33, floor: 'karpet', theme: 'studio', link: { a: 'santai', side: 'w', c: -3 } },
    { key: 'utama', name: 'Kamar utama', x0: -3, x1: 3, z0: 0, z1: 6, wc: 0xc9d3e6, fc: 0xb98a5a, floor: 'kayu', theme: 'kamar', link: { a: 'santai', side: 'w', c: 3 } },
    { key: 'perpus', name: 'Perpustakaan', x0: -8, x1: -3, z0: -6, z1: 0, wc: 0x4a2e22, fc: 0x6b4a30, floor: 'kayu', theme: 'perpus', link: { a: 'studio', side: 'w', c: -3 } },
    { key: 'gym', name: 'Gym rumahan', x0: -8, x1: -3, z0: 0, z1: 6, wc: 0xd6dde6, fc: 0x3a3f4a, floor: 'beton', theme: 'gym', link: { a: 'utama', side: 'w', c: 3 } },
  ];
  // [tipe, x, z, rotasi]; depan furnitur menghadap +z pada rotasi 0. Dinding: utara rot 0, barat PI/2, timur -PI/2, selatan PI
  const PI = Math.PI, H = PI / 2;
  const LAYOUT = {
    utama: [
      ['ku_ranjang', 0, 4.75, PI], ['ku_nakas', -1.4, 5.7, PI], ['ku_nakas', 1.4, 5.7, PI],
      ['ku_lemari', -2.6, 1.2, H], ['ku_konsol_tv', 0, 0.3, 0], ['ku_rias', 2.7, 1.2, -H],
      ['ku_kursi_sayap', 2.3, 5.2, -2.4], ['ku_lampu_lantai', -2.6, 5.6, 0], ['ku_cermin', -2.75, 4.9, H], ['ku_karpet', 0, 2.6, 0],
    ],
    perpus: [
      ['pp_rak_tinggi', -7.6, -5.2, H], ['pp_rak_tinggi', -7.6, -3.9, H], ['pp_rak_tinggi', -7.6, -2.6, H], ['pp_rak_tinggi', -6.1, -5.7, 0], ['pp_rak_tinggi', -4.9, -5.7, 0],
      ['pp_meja_baca', -6.0, -2.2, 0], ['pp_kursi_baca', -6.0, -1.3, PI], ['pp_globe', -7.3, -0.6, 0],
      ['pp_chesterfield', -4.0, -0.55, PI], ['pp_karpet', -5.4, -3.6, 0], ['pp_jam', -3.8, -5.7, 0],
    ],
    studio: [
      ['sm_drum', -1.7, -4.9, 0], ['sm_kursi_drum', -1.7, -3.9, 0], ['sm_keyboard', 1.0, -5.5, 0], ['sm_gitar', 2.55, -5.3, 0],
      ['sm_amp', 0.0, -5.65, 0], ['sm_mixing', -2.6, -1.2, H], ['sm_speaker', 1.95, -5.6, 0],
      ['sm_panel', -2.83, -5.3, H], ['sm_rak_piringan', 2.7, -1.1, -H], ['sm_sofa', 0.5, -0.6, PI], ['sm_karpet', -0.4, -3.0, 0],
    ],
    gym: [
      ['gm_treadmill', -6.6, 1.1, 0], ['gm_sepeda', -5.4, 0.7, 0], ['gm_bangku', -4.9, 5.0, 0], ['gm_squat', -6.6, 4.0, 0],
      ['gm_rak_dumbbell', -7.74, 5.2, H], ['gm_kettlebell', -4.0, 5.8, PI],
      ['gm_karung', -3.7, 0.5, 0], ['gm_cermin', -7.67, 1.0, H], ['gm_loker', -6.0, 5.7, PI],
    ],
  };


  // ruang santai memakai furnitur katalog yang sudah ada; lubang tangga bawaan di sisi timur (x 5.7..8, z -3.7..-1.4),
  // koridor ke pintu barat (z -3 dan z 3) dibiarkan kosong
  const LOUNGE = [['tvbesar', 5.3, -5.75, 0], ['arcade', 7.5, -5.4, 0], ['sofa', 5.6, 5.55, PI], ['kopi', 5.6, 4.3, 0], ['karpet', 5.6, 4.3, 0], ['rak', 7.6, 3.4, -H], ['tanaman', 7.6, 5.4, 0], ['tanaman', 3.6, 5.5, 0]];
  // jendela dinding luar lantai 2: [ruangan, tipe, x, z, rotasi]; tipe lubang dari katalog (jendela_k/l/t)
  const WINDOWS = [
    ['santai', 'jendela_k', 7.97, 0.3, -H], ['santai', 'jendela_l', 5.6, 5.97, PI],
    ['studio', 'jendela_k', 0.5, -5.97, 0], ['utama', 'jendela_k', 0, 5.97, PI],
    ['perpus', 'jendela_k', -7.97, -1.0, H], ['gym', 'jendela_k', -7.97, 3.0, H], ['gym', 'jendela_k', -4.7, 5.97, PI],
  ];
  const api = { MAXPER, LOUNGE, WINDOWS, LIST, SPEC, BY_THEME, TITLES, ICONS, ROOMS, LAYOUT, FLOOR_H: E, build, entry, bounds };
  if (typeof window !== 'undefined') window.DDThemes = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

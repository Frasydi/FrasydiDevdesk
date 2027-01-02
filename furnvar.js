/* Variasi furnitur: 10 kategori x 20 varian (1 bawaan + 19 varian di sini).
   Data murni + pembangun model parametrik; scene.js mendaftarkannya ke katalog FURN. */
(() => {
  const BASE_OF = {
    meja: 'meja', kursi: 'kursimakan', sofa: 'sofa', kasur: 'kasur', lemari: 'lemari',
    rak: 'rak', kopi: 'kopi', karpet: 'karpet', tanaman: 'tanaman', nakas: 'nakas',
  };
  const TITLES = {
    meja: 'Meja kerja', kursi: 'Kursi', sofa: 'Sofa', kasur: 'Tempat tidur', lemari: 'Lemari',
    rak: 'Rak buku', kopi: 'Meja kopi', karpet: 'Karpet', tanaman: 'Tanaman', nakas: 'Nakas',
  };
  const ICONS = { meja: 'sofa', kursi: 'sofa', sofa: 'sofa', kasur: 'bed', lemari: 'bed', rak: 'package', kopi: 'sofa', karpet: 'package', tanaman: 'pot', nakas: 'bed' };
  const SOFT = ['kursi', 'sofa', 'kasur', 'karpet'];

  /* ---- data varian: [nama, parameter] ---- */
  const WD = { oak: 0xb98a5a, walnut: 0x5b3a26, pine: 0xd8b98a, white: 0xeeeeea, black: 0x23262f, grey: 0x8a8f99, cherry: 0x8a3b2e, teak: 0x9a6b3f, ash: 0xcfc4ad, navy: 0x2b3a5c, sage: 0x8fae8f, pink: 0xe8b4c4 };
  const DATA = {
    meja: [
      ['Meja panel oak', { w: 1.6, d: 0.75, h: 0.95, top: WD.oak, leg: WD.oak, base: 'panel' }],
      ['Meja putih minimalis', { w: 1.4, d: 0.7, h: 0.95, top: WD.white, leg: WD.white, base: 'leg' }],
      ['Meja laci walnut', { w: 1.5, d: 0.75, h: 0.95, top: WD.walnut, leg: WD.walnut, base: 'ped', mon: true }],
      ['Meja lebar gaming', { w: 2.2, d: 0.85, h: 0.95, top: WD.black, leg: 0xef4444, base: 'u', mon: true }],
      ['Meja bulat kecil', { w: 0.9, d: 0.9, h: 0.9, top: WD.pine, leg: WD.black, base: 'col', shape: 'round' }],
      ['Meja bulat besar', { w: 1.3, d: 1.3, h: 0.95, top: WD.walnut, leg: WD.black, base: 'col', shape: 'round' }],
      ['Meja lipat sempit', { w: 1.0, d: 0.5, h: 0.9, top: WD.pine, leg: WD.grey, base: 'x' }],
      ['Meja industrial', { w: 1.8, d: 0.8, h: 1.0, top: WD.teak, leg: WD.black, base: 'x', metal: true }],
      ['Meja kaca', { w: 1.5, d: 0.75, h: 0.95, top: 0x9ad4ff, leg: WD.grey, base: 'leg', metal: true, glass: true }],
      ['Meja berdiri tinggi', { w: 1.3, d: 0.65, h: 1.15, top: WD.ash, leg: WD.black, base: 'u', mon: true }],
      ['Meja jati klasik', { w: 1.8, d: 0.85, h: 0.95, top: WD.teak, leg: WD.teak, base: 'ped' }],
      ['Meja ceri', { w: 1.5, d: 0.7, h: 0.95, top: WD.cherry, leg: WD.cherry, base: 'panel' }],
      ['Meja abu ramping', { w: 1.7, d: 0.6, h: 0.95, top: WD.grey, leg: WD.black, base: 'leg', metal: true }],
      ['Meja sudut kecil', { w: 1.1, d: 1.1, h: 0.95, top: WD.oak, leg: WD.black, base: 'leg' }],
      ['Meja biru navy', { w: 1.5, d: 0.75, h: 0.95, top: WD.navy, leg: WD.white, base: 'u' }],
      ['Meja hijau sage', { w: 1.4, d: 0.7, h: 0.95, top: WD.sage, leg: WD.white, base: 'panel' }],
      ['Meja panjang bersama', { w: 2.6, d: 0.9, h: 0.95, top: WD.pine, leg: WD.black, base: 'x' }],
      ['Meja pink pastel', { w: 1.3, d: 0.65, h: 0.95, top: WD.pink, leg: WD.white, base: 'leg' }],
      ['Meja hitam monitor', { w: 1.6, d: 0.75, h: 0.95, top: WD.black, leg: WD.black, base: 'ped', mon: true }],
    ],
    kursi: [
      ['Kursi tinggi putih', { s: 0.46, top: WD.white, leg: WD.white, back: 'high', legs: 'four' }],
      ['Kursi hitam', { s: 0.46, top: WD.black, leg: WD.black, back: 'high', legs: 'four' }],
      ['Kursi sandaran rendah', { s: 0.46, top: WD.oak, leg: WD.oak, back: 'low', legs: 'four' }],
      ['Kursi bar tinggi', { s: 0.42, top: WD.walnut, leg: WD.black, back: 'none', legs: 'four', stool: 0.78 }],
      ['Kursi bulat pendek', { s: 0.44, top: WD.pink, leg: WD.black, back: 'none', legs: 'cyl', round: true }],
      ['Kursi lengan kayu', { s: 0.5, top: WD.teak, leg: WD.teak, back: 'high', legs: 'four', arm: true }],
      ['Kursi kulit hitam', { s: 0.5, top: 0x1c1c22, leg: WD.grey, back: 'wing', legs: 'sled', arm: true }],
      ['Kursi sled abu', { s: 0.46, top: WD.grey, leg: WD.black, back: 'low', legs: 'sled' }],
      ['Kursi pedestal', { s: 0.48, top: WD.white, leg: WD.grey, back: 'wing', legs: 'ped' }],
      ['Kursi hijau sage', { s: 0.46, top: WD.sage, leg: WD.oak, back: 'low', legs: 'four' }],
      ['Kursi biru navy', { s: 0.46, top: WD.navy, leg: WD.oak, back: 'high', legs: 'four' }],
      ['Kursi merah', { s: 0.46, top: 0xc0392b, leg: WD.black, back: 'high', legs: 'sled' }],
      ['Kursi kuning', { s: 0.46, top: 0xf2c14e, leg: WD.white, back: 'low', legs: 'four' }],
      ['Bangku kayu kotak', { s: 0.42, top: WD.pine, leg: WD.pine, back: 'none', legs: 'four' }],
      ['Kursi bulat jati', { s: 0.44, top: WD.teak, leg: WD.teak, back: 'none', legs: 'cyl', round: true }],
      ['Kursi ceri klasik', { s: 0.48, top: WD.cherry, leg: WD.cherry, back: 'high', legs: 'four', arm: true }],
      ['Kursi kotak besar', { s: 0.56, top: WD.ash, leg: WD.grey, back: 'wing', legs: 'four', arm: true }],
      ['Kursi pink', { s: 0.44, top: WD.pink, leg: WD.white, back: 'low', legs: 'ped' }],
      ['Kursi walnut', { s: 0.46, top: WD.walnut, leg: WD.walnut, back: 'high', legs: 'sled' }],
    ],
    sofa: [
      ['Sofa 2 dudukan kecil', { w: 1.3, d: 0.8, col: 0x9a6b43, arm: 'round', back: 0.5 }],
      ['Sofa 3 dudukan', { w: 2.2, d: 0.85, col: 0x4b5f8a, arm: 'box', back: 0.55 }],
      ['Sofa 4 dudukan', { w: 2.8, d: 0.9, col: 0x6b7280, arm: 'box', back: 0.55 }],
      ['Sofa tanpa lengan', { w: 1.8, d: 0.8, col: 0x2f6f5a, arm: 'none', back: 0.5 }],
      ['Sofa bersandar tinggi', { w: 1.8, d: 0.85, col: 0x7c3aed, arm: 'box', back: 0.8 }],
      ['Sofa rendah lesehan', { w: 1.9, d: 0.9, col: 0xd9a066, arm: 'none', back: 0.38, low: true }],
      ['Sofa kulit coklat', { w: 1.9, d: 0.85, col: 0x6b3f25, arm: 'round', back: 0.6, legs: 'wood' }],
      ['Sofa kulit hitam', { w: 2.0, d: 0.85, col: 0x1c1c22, arm: 'box', back: 0.6, legs: 'steel' }],
      ['Sofa putih', { w: 1.9, d: 0.85, col: 0xeeeeea, arm: 'round', back: 0.55 }],
      ['Sofa merah', { w: 1.9, d: 0.85, col: 0xc0392b, arm: 'round', back: 0.55 }],
      ['Sofa kuning mustard', { w: 1.7, d: 0.8, col: 0xd9a21b, arm: 'box', back: 0.5, legs: 'wood' }],
      ['Sofa pink', { w: 1.6, d: 0.8, col: 0xe8a0b8, arm: 'round', back: 0.5 }],
      ['Sofa bantal', { w: 2.0, d: 0.85, col: 0x3b82f6, arm: 'box', back: 0.55, cushions: true }],
      ['Sofa bantal besar', { w: 2.4, d: 0.9, col: 0x0f766e, arm: 'round', back: 0.6, cushions: true }],
      ['Sofa kayu jati', { w: 2.0, d: 0.8, col: 0xa3b18a, arm: 'wood', back: 0.5, legs: 'wood' }],
      ['Sofa kayu ramping', { w: 1.6, d: 0.75, col: 0xcdb891, arm: 'wood', back: 0.45, legs: 'wood' }],
      ['Sofa panjang abu', { w: 3.2, d: 0.9, col: 0x9ca3af, arm: 'box', back: 0.55 }],
      ['Sofa sudut mini', { w: 1.4, d: 1.1, col: 0x4f46e5, arm: 'box', back: 0.55 }],
      ['Sofa santai hijau', { w: 1.5, d: 0.9, col: 0x84cc16, arm: 'round', back: 0.5, low: true }],
    ],
    kasur: [
      ['Kasur single', { w: 1.0, d: 2.0, frame: WD.oak, col: 0x4b5f8a, head: 'low' }],
      ['Kasur single putih', { w: 1.0, d: 2.0, frame: WD.white, col: 0x9ca3af, head: 'high' }],
      ['Kasur king', { w: 2.0, d: 2.1, frame: WD.walnut, col: 0x6b7280, head: 'high' }],
      ['Kasur queen', { w: 1.6, d: 2.1, frame: WD.teak, col: 0x9a3b3b, head: 'high' }],
      ['Kasur lantai', { w: 1.5, d: 2.0, frame: WD.oak, col: 0x0f766e, head: 'none', floor: true }],
      ['Kasur tanpa sandaran', { w: 1.4, d: 2.0, frame: WD.pine, col: 0x3b82f6, head: 'none' }],
      ['Kasur tingkat', { w: 1.0, d: 2.0, frame: WD.walnut, col: 0x2f6f5a, head: 'low', bunk: true }],
      ['Kasur platform hitam', { w: 1.6, d: 2.1, frame: WD.black, col: 0xe5e7eb, head: 'low', platform: true }],
      ['Kasur platform putih', { w: 1.4, d: 2.0, frame: WD.white, col: 0x60a5fa, head: 'low', platform: true }],
      ['Kasur anak pink', { w: 0.9, d: 1.8, frame: WD.pink, col: 0xf472b6, head: 'high' }],
      ['Kasur anak biru', { w: 0.9, d: 1.8, frame: 0x93c5fd, col: 0x2563eb, head: 'high' }],
      ['Kasur ceri', { w: 1.5, d: 2.0, frame: WD.cherry, col: 0xeeeeea, head: 'high' }],
      ['Kasur jati ukir', { w: 1.8, d: 2.1, frame: WD.teak, col: 0xc9a227, head: 'high' }],
      ['Kasur abu modern', { w: 1.6, d: 2.1, frame: WD.grey, col: 0x374151, head: 'low' }],
      ['Kasur hijau sage', { w: 1.4, d: 2.0, frame: WD.sage, col: 0xeeeeea, head: 'low' }],
      ['Kasur navy', { w: 1.6, d: 2.1, frame: WD.navy, col: 0xe5e7eb, head: 'high' }],
      ['Kasur tingkat putih', { w: 0.95, d: 2.0, frame: WD.white, col: 0x6366f1, head: 'low', bunk: true }],
      ['Kasur ash lebar', { w: 1.9, d: 2.1, frame: WD.ash, col: 0x7c3aed, head: 'low', platform: true }],
      ['Kasur mungil', { w: 0.8, d: 1.7, frame: WD.oak, col: 0xf59e0b, head: 'low' }],
    ],
    lemari: [
      ['Lemari putih 2 pintu', { w: 1.0, h: 2.0, d: 0.5, col: WD.white, doors: 2, hand: 'bar' }],
      ['Lemari 3 pintu', { w: 1.5, h: 2.0, d: 0.55, col: WD.walnut, doors: 3, hand: 'bar' }],
      ['Lemari 4 pintu', { w: 2.0, h: 2.1, d: 0.55, col: WD.oak, doors: 4, hand: 'knob' }],
      ['Lemari pendek', { w: 1.0, h: 1.1, d: 0.45, col: WD.pine, doors: 2, hand: 'knob' }],
      ['Lemari tinggi sempit', { w: 0.7, h: 2.3, d: 0.5, col: WD.grey, doors: 1, hand: 'bar' }],
      ['Lemari kaca pajangan', { w: 1.1, h: 1.9, d: 0.45, col: WD.black, doors: 2, hand: 'knob', glass: true }],
      ['Lemari terbuka', { w: 1.2, h: 2.0, d: 0.5, col: WD.oak, doors: 0, shelves: 5 }],
      ['Lemari sorong', { w: 1.8, h: 2.0, d: 0.6, col: WD.ash, doors: 2, hand: 'slide' }],
      ['Lemari ceri', { w: 1.2, h: 2.0, d: 0.55, col: WD.cherry, doors: 2, hand: 'knob' }],
      ['Lemari jati', { w: 1.4, h: 2.0, d: 0.55, col: WD.teak, doors: 2, hand: 'bar' }],
      ['Lemari navy', { w: 1.2, h: 2.0, d: 0.5, col: WD.navy, doors: 2, hand: 'bar' }],
      ['Lemari sage', { w: 1.0, h: 1.9, d: 0.5, col: WD.sage, doors: 2, hand: 'knob' }],
      ['Lemari pink', { w: 0.9, h: 1.8, d: 0.5, col: WD.pink, doors: 2, hand: 'knob' }],
      ['Lemari laci rendah', { w: 1.2, h: 0.9, d: 0.5, col: WD.walnut, doors: 0, drawers: 4 }],
      ['Lemari laci tinggi', { w: 0.9, h: 1.5, d: 0.5, col: WD.oak, doors: 0, drawers: 6 }],
      ['Lemari pakaian besar', { w: 2.4, h: 2.2, d: 0.6, col: WD.walnut, doors: 4, hand: 'bar' }],
      ['Lemari sudut kecil', { w: 0.8, h: 1.6, d: 0.6, col: WD.teak, doors: 1, hand: 'knob' }],
      ['Lemari hitam', { w: 1.4, h: 2.0, d: 0.55, col: WD.black, doors: 2, hand: 'bar' }],
      ['Lemari sorong putih', { w: 2.0, h: 2.1, d: 0.6, col: WD.white, doors: 2, hand: 'slide' }],
    ],
    rak: [
      ['Rak 3 susun kecil', { w: 0.9, h: 1.1, d: 0.3, col: WD.oak, shelves: 3 }],
      ['Rak 4 susun', { w: 1.0, h: 1.5, d: 0.32, col: WD.pine, shelves: 4 }],
      ['Rak 6 susun tinggi', { w: 1.0, h: 2.2, d: 0.35, col: WD.walnut, shelves: 6 }],
      ['Rak lebar rendah', { w: 1.8, h: 0.9, d: 0.35, col: WD.oak, shelves: 3 }],
      ['Rak lebar tinggi', { w: 1.8, h: 2.0, d: 0.38, col: WD.walnut, shelves: 5 }],
      ['Rak sempit', { w: 0.6, h: 2.0, d: 0.3, col: WD.pine, shelves: 5 }],
      ['Rak putih', { w: 1.2, h: 1.9, d: 0.35, col: WD.white, shelves: 5 }],
      ['Rak hitam', { w: 1.2, h: 1.9, d: 0.35, col: WD.black, shelves: 5 }],
      ['Rak industrial', { w: 1.3, h: 1.9, d: 0.35, col: WD.black, shelves: 4, metal: true, wood: WD.teak }],
      ['Rak industrial lebar', { w: 1.9, h: 1.7, d: 0.38, col: WD.grey, shelves: 4, metal: true, wood: WD.oak }],
      ['Rak tangga', { w: 0.8, h: 1.8, d: 0.4, col: WD.oak, shelves: 5, ladder: true }],
      ['Rak kubus', { w: 1.2, h: 1.2, d: 0.35, col: WD.white, shelves: 3, cube: 3 }],
      ['Rak kubus besar', { w: 1.6, h: 1.6, d: 0.35, col: WD.ash, shelves: 4, cube: 4 }],
      ['Rak jati', { w: 1.4, h: 2.0, d: 0.36, col: WD.teak, shelves: 5 }],
      ['Rak ceri', { w: 1.2, h: 2.0, d: 0.36, col: WD.cherry, shelves: 5 }],
      ['Rak navy', { w: 1.1, h: 1.8, d: 0.33, col: WD.navy, shelves: 4 }],
      ['Rak sage', { w: 1.1, h: 1.8, d: 0.33, col: WD.sage, shelves: 4 }],
      ['Rak pink', { w: 1.0, h: 1.5, d: 0.3, col: WD.pink, shelves: 4 }],
      ['Rak perpustakaan besar', { w: 2.4, h: 2.3, d: 0.4, col: WD.walnut, shelves: 6 }],
    ],
    kopi: [
      ['Meja kopi kayu kecil', { w: 0.8, d: 0.5, h: 0.42, top: WD.oak, leg: WD.oak, base: 'leg' }],
      ['Meja kopi panjang', { w: 1.4, d: 0.5, h: 0.42, top: WD.walnut, leg: WD.black, base: 'leg' }],
      ['Meja kopi bulat kecil', { w: 0.6, d: 0.6, h: 0.45, top: WD.pine, leg: WD.black, base: 'col', shape: 'round' }],
      ['Meja kopi bulat besar', { w: 0.95, d: 0.95, h: 0.42, top: WD.walnut, leg: WD.black, base: 'col', shape: 'round' }],
      ['Meja kopi kaca', { w: 1.1, d: 0.6, h: 0.44, top: 0x9ad4ff, leg: WD.grey, base: 'leg', glass: true, metal: true }],
      ['Meja kopi rendah', { w: 1.2, d: 0.7, h: 0.3, top: WD.teak, leg: WD.teak, base: 'panel' }],
      ['Meja kopi lesehan', { w: 1.0, d: 0.6, h: 0.25, top: WD.pine, leg: WD.pine, base: 'panel' }],
      ['Meja kopi putih', { w: 1.0, d: 0.55, h: 0.42, top: WD.white, leg: WD.white, base: 'leg' }],
      ['Meja kopi hitam', { w: 1.1, d: 0.6, h: 0.42, top: WD.black, leg: WD.black, base: 'leg' }],
      ['Meja kopi X', { w: 1.0, d: 0.6, h: 0.45, top: WD.oak, leg: WD.black, base: 'x', metal: true }],
      ['Meja kopi sled', { w: 1.1, d: 0.6, h: 0.42, top: WD.ash, leg: WD.grey, base: 'u' }],
      ['Meja kopi panel ceri', { w: 1.1, d: 0.6, h: 0.42, top: WD.cherry, leg: WD.cherry, base: 'panel' }],
      ['Meja kopi navy', { w: 0.9, d: 0.55, h: 0.42, top: WD.navy, leg: WD.white, base: 'leg' }],
      ['Meja kopi sage', { w: 0.9, d: 0.55, h: 0.42, top: WD.sage, leg: WD.white, base: 'leg' }],
      ['Meja kopi pink', { w: 0.8, d: 0.8, h: 0.4, top: WD.pink, leg: WD.white, base: 'col', shape: 'round' }],
      ['Meja kopi persegi', { w: 0.9, d: 0.9, h: 0.42, top: WD.walnut, leg: WD.walnut, base: 'panel' }],
      ['Meja kopi industrial', { w: 1.2, d: 0.6, h: 0.45, top: WD.teak, leg: WD.black, base: 'x', metal: true }],
      ['Meja kopi jati bulat', { w: 0.8, d: 0.8, h: 0.42, top: WD.teak, leg: WD.teak, base: 'col', shape: 'round' }],
      ['Meja kopi laci', { w: 1.2, d: 0.6, h: 0.45, top: WD.walnut, leg: WD.walnut, base: 'ped' }],
    ],
    karpet: [
      ['Karpet kecil', { w: 1.2, d: 0.8, k: 'border' }],
      ['Karpet besar', { w: 3.4, d: 2.4, k: 'border' }],
      ['Karpet lorong', { w: 0.8, d: 2.6, k: 'stripes' }],
      ['Karpet bulat kecil', { w: 1.2, d: 1.2, k: 'border', round: true }],
      ['Karpet bulat besar', { w: 2.4, d: 2.4, k: 'border', round: true }],
      ['Karpet polos', { w: 2.4, d: 1.6, k: 'plain' }],
      ['Karpet polos besar', { w: 3.0, d: 2.2, k: 'plain' }],
      ['Karpet garis horizontal', { w: 2.4, d: 1.6, k: 'stripes' }],
      ['Karpet garis lebar', { w: 3.0, d: 2.0, k: 'stripes', wide: true }],
      ['Karpet kotak catur', { w: 2.4, d: 2.4, k: 'check' }],
      ['Karpet kotak kecil', { w: 1.6, d: 1.6, k: 'check' }],
      ['Karpet titik', { w: 2.2, d: 1.6, k: 'dots' }],
      ['Karpet titik bulat', { w: 1.8, d: 1.8, k: 'dots', round: true }],
      ['Karpet ganda', { w: 2.8, d: 1.9, k: 'double' }],
      ['Keset pintu', { w: 0.9, d: 0.55, k: 'plain' }],
      ['Karpet yoga', { w: 0.7, d: 1.8, k: 'plain' }],
      ['Karpet oval', { w: 2.2, d: 1.4, k: 'border', round: true }],
      ['Karpet kamar anak', { w: 2.0, d: 2.0, k: 'dots', round: true }],
      ['Karpet ruang tamu luas', { w: 4.0, d: 2.8, k: 'double' }],
    ],
    tanaman: [
      ['Semak hijau', { kind: 'bush', r: 0.32, pot: 0x9a6b43 }],
      ['Palem tinggi', { kind: 'palm', r: 0.4, pot: 0x6b7280 }],
      ['Kaktus', { kind: 'cactus', r: 0.22, pot: 0xd9a066 }],
      ['Kaktus tinggi', { kind: 'cactus', r: 0.26, pot: 0xb45309, tall: true }],
      ['Bunga merah', { kind: 'flower', r: 0.25, pot: 0xeeeeea, petal: 0xdc2626 }],
      ['Bunga kuning', { kind: 'flower', r: 0.25, pot: 0x6b7280, petal: 0xfacc15 }],
      ['Bunga ungu', { kind: 'flower', r: 0.25, pot: 0x9a6b43, petal: 0x8b5cf6 }],
      ['Bambu', { kind: 'bamboo', r: 0.3, pot: 0x23262f }],
      ['Bonsai', { kind: 'bonsai', r: 0.28, pot: 0x2f6f5a }],
      ['Pakis', { kind: 'fern', r: 0.38, pot: 0x9a6b43 }],
      ['Sukulen kecil', { kind: 'succulent', r: 0.14, pot: 0xe8b4c4 }],
      ['Pohon cemara mini', { kind: 'pine', r: 0.3, pot: 0x6b7280 }],
      ['Monstera', { kind: 'monstera', r: 0.42, pot: 0xeeeeea }],
      ['Lidah mertua', { kind: 'snake', r: 0.25, pot: 0x23262f }],
      ['Pot besar hijau', { kind: 'bush', r: 0.45, pot: 0x2f6f5a, big: true }],
      ['Pohon ara', { kind: 'tree', r: 0.38, pot: 0x9a6b43 }],
      ['Pohon lebat', { kind: 'tree', r: 0.48, pot: 0x6b7280, big: true }],
      ['Bunga matahari', { kind: 'flower', r: 0.28, pot: 0xb45309, petal: 0xf59e0b, tall: true }],
      ['Rumput hias', { kind: 'grass', r: 0.3, pot: 0xd9a066 }],
    ],
    nakas: [
      ['Nakas putih', { w: 0.45, d: 0.4, h: 0.5, col: WD.white, drawers: 1 }],
      ['Nakas 2 laci', { w: 0.5, d: 0.4, h: 0.55, col: WD.oak, drawers: 2 }],
      ['Nakas 3 laci', { w: 0.5, d: 0.4, h: 0.7, col: WD.walnut, drawers: 3 }],
      ['Nakas tinggi', { w: 0.4, d: 0.35, h: 0.85, col: WD.pine, drawers: 3 }],
      ['Nakas rendah', { w: 0.5, d: 0.4, h: 0.38, col: WD.teak, drawers: 1 }],
      ['Nakas lebar', { w: 0.7, d: 0.4, h: 0.5, col: WD.oak, drawers: 2 }],
      ['Nakas terbuka', { w: 0.45, d: 0.38, h: 0.55, col: WD.oak, drawers: 0, shelf: true }],
      ['Nakas hitam', { w: 0.45, d: 0.4, h: 0.5, col: WD.black, drawers: 2 }],
      ['Nakas ceri', { w: 0.45, d: 0.4, h: 0.5, col: WD.cherry, drawers: 2 }],
      ['Nakas jati', { w: 0.5, d: 0.4, h: 0.55, col: WD.teak, drawers: 2 }],
      ['Nakas navy', { w: 0.45, d: 0.4, h: 0.5, col: WD.navy, drawers: 2 }],
      ['Nakas sage', { w: 0.45, d: 0.4, h: 0.5, col: WD.sage, drawers: 2 }],
      ['Nakas pink', { w: 0.45, d: 0.4, h: 0.5, col: WD.pink, drawers: 1 }],
      ['Nakas abu', { w: 0.45, d: 0.4, h: 0.5, col: WD.grey, drawers: 1 }],
      ['Nakas kubus', { w: 0.4, d: 0.4, h: 0.4, col: WD.white, drawers: 0, cube: true }],
      ['Nakas bulat', { w: 0.44, d: 0.44, h: 0.5, col: WD.pine, drawers: 0, round: true }],
      ['Nakas bulat hitam', { w: 0.4, d: 0.4, h: 0.55, col: WD.black, drawers: 0, round: true }],
      ['Nakas lampu sorot', { w: 0.45, d: 0.4, h: 0.5, col: WD.ash, drawers: 1, lamp: true }],
      ['Nakas kaki ramping', { w: 0.5, d: 0.38, h: 0.6, col: WD.walnut, drawers: 1, legs: true }],
    ],
  };

  /* ---- ukuran dan properti katalog ---- */
  function footprint(cat, p) {
    if (cat === 'meja' || cat === 'kopi') return { hw: p.w / 2, hd: p.d / 2 };
    if (cat === 'kursi') return { r: p.s / 2 + 0.06 };
    if (cat === 'sofa') return { hw: p.w / 2, hd: p.d / 2 };
    if (cat === 'kasur') return { hw: p.w / 2 + 0.03, hd: p.d / 2 + 0.03 };
    if (cat === 'lemari' || cat === 'rak' || cat === 'nakas') return { hw: p.w / 2, hd: p.d / 2 };
    if (cat === 'karpet') return { hw: p.w / 2, hd: p.d / 2 };
    return { r: p.r };
  }
  const LIST = [];
  const BY_CAT = {};
  Object.keys(DATA).forEach((cat) => {
    BY_CAT[cat] = [BASE_OF[cat]];
    DATA[cat].forEach(([name, p], i) => {
      const type = cat + '_' + (i + 2), f = footprint(cat, p);
      const spec = { type, cat, name, p, ...f };
      if (cat === 'meja' || cat === 'kopi') spec.table = { hw: f.hw, hd: f.hd, h: p.h };
      if (cat === 'kursi') spec.seat = 'chair';
      if (cat === 'sofa') spec.seat = 'sofa';
      if (cat === 'kasur') spec.use = 'kasur';
      if (cat === 'rak') spec.use = 'perpus';
      if (cat === 'karpet') spec.flat = true;
      if (cat === 'tanaman') spec.floorOnly = false;
      else spec.floorOnly = true;
      spec.soft = SOFT.includes(cat);
      LIST.push(spec); BY_CAT[cat].push(type);
    });
  });
  const SPEC = Object.fromEntries(LIST.map((s) => [s.type, s]));

  /* ---- pembangun model ---- */
  function meja(h, p) {
    const { T, bx, cy, mat } = h, g = new T.Group();
    const top = mat(p.top, p.glass ? { transparent: true, opacity: 0.55, roughness: 0.1 } : { roughness: 0.55 });
    const lg = mat(p.leg, { metalness: p.metal ? 0.5 : 0.1, roughness: 0.45 });
    const H = p.h, t = 0.06, w = p.w, d = p.d, lh = H - t;
    if (p.shape === 'round') cy(w / 2, w / 2, t, top, [0, H - t / 2, 0], g, 28); else bx(w, t, d, top, [0, H - t / 2, 0], g);
    const x0 = w / 2 - 0.08, z0 = d / 2 - 0.08;
    if (p.base === 'leg') [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => bx(0.07, lh, 0.07, lg, [a * x0, lh / 2, b * z0], g));
    else if (p.base === 'panel') { [-1, 1].forEach((a) => bx(0.05, lh, d - 0.1, lg, [a * (w / 2 - 0.06), lh / 2, 0], g)); bx(w - 0.2, Math.min(0.3, lh * 0.5), 0.03, lg, [0, lh - 0.15, -d / 2 + 0.08], g); }
    else if (p.base === 'ped') {
      bx(w * 0.3, lh, d - 0.1, lg, [w / 2 - w * 0.15 - 0.04, lh / 2, 0], g);
      [-1, 1].forEach((b) => bx(0.07, lh, 0.07, lg, [-x0, lh / 2, b * z0], g));
      const dm = mat(0x23262f); [0.25, 0.5, 0.75].forEach((k) => bx(w * 0.2, 0.02, 0.02, dm, [w / 2 - w * 0.15 - 0.04, lh * k + 0.1, d / 2 - 0.04], g));
    } else if (p.base === 'col') { cy(0.05, 0.05, lh, lg, [0, lh / 2, 0], g, 12); cy(Math.min(w, d) * 0.3, Math.min(w, d) * 0.3, 0.03, lg, [0, 0.015, 0], g, 20); }
    else if (p.base === 'x') { [-1, 1].forEach((a) => bx(0.06, lh, d * 0.8, lg, [a * (w / 2 - 0.15), lh / 2, 0], g)); bx(w - 0.3, 0.05, 0.05, lg, [0, 0.25, 0], g); }
    else if (p.base === 'u') [-1, 1].forEach((a) => { bx(0.05, 0.05, d - 0.08, lg, [a * (w / 2 - 0.1), 0.03, 0], g); [-1, 1].forEach((b) => bx(0.05, lh, 0.05, lg, [a * (w / 2 - 0.1), lh / 2, b * (d / 2 - 0.08)], g)); });
    if (p.mon) {
      const dk = mat(0x1d2027);
      bx(0.55, 0.34, 0.04, dk, [-w * 0.2, H + 0.3, -d * 0.2], g); bx(0.06, 0.14, 0.06, dk, [-w * 0.2, H + 0.1, -d * 0.2], g);
      bx(0.42, 0.015, 0.14, dk, [-w * 0.2, H + 0.01, d * 0.12], g);
    }
    return g;
  }
  function kursi(h, p, c) {
    const { T, bx, cy, mat } = h, g = new T.Group(), s = p.s, col = mat(c || p.top, { roughness: 0.8 }), lg = mat(p.leg, { metalness: 0.2, roughness: 0.5 });
    const sh = p.stool || 0.46, e = s / 2;
    if (p.round) cy(e, e, 0.07, col, [0, sh, 0], g, 22); else bx(s, 0.07, s, col, [0, sh, 0], g);
    const lh = sh - 0.035;
    if (p.legs === 'four') [-1, 1].forEach((a) => [-1, 1].forEach((b) => bx(0.05, lh, 0.05, lg, [a * (e - 0.04), lh / 2, b * (e - 0.04)], g)));
    else if (p.legs === 'cyl') [0, 1, 2, 3].forEach((i) => { const a = (i / 4) * Math.PI * 2 + 0.78; cy(0.025, 0.025, lh, lg, [Math.sin(a) * e * 0.7, lh / 2, Math.cos(a) * e * 0.7], g, 8); });
    else if (p.legs === 'sled') [-1, 1].forEach((a) => { bx(0.04, 0.04, s, lg, [a * (e - 0.04), 0.02, 0], g); [-1, 1].forEach((b) => bx(0.04, lh, 0.04, lg, [a * (e - 0.04), lh / 2, b * (e - 0.04)], g)); });
    else { cy(0.04, 0.04, lh, lg, [0, lh / 2, 0], g, 10); cy(0.22, 0.22, 0.03, lg, [0, 0.015, 0], g, 16); }
    const bz = -(e - 0.03);
    if (p.back === 'high') bx(s, 0.5, 0.05, col, [0, sh + 0.3, bz], g);
    else if (p.back === 'low') bx(s, 0.2, 0.05, col, [0, sh + 0.14, bz], g);
    else if (p.back === 'wing') { bx(s, 0.58, 0.08, col, [0, sh + 0.34, bz], g); [-1, 1].forEach((a) => bx(0.07, 0.36, 0.08, col, [a * (e - 0.03), sh + 0.22, bz + 0.05], g)); }
    if (p.arm) [-1, 1].forEach((a) => { bx(0.05, 0.05, s * 0.8, col, [a * (e + 0.02), sh + 0.2, 0], g); bx(0.05, 0.2, 0.05, lg, [a * (e + 0.02), sh + 0.1, s * 0.3], g); });
    return g;
  }
  function sofa(h, p, c) {
    const { T, bx, cy, mat } = h, g = new T.Group(), f = mat(c || p.col, { roughness: 0.95 }), w = p.w, d = p.d;
    const lg = mat(p.legs === 'steel' ? 0xb8bec8 : 0x8a6040, { metalness: p.legs === 'steel' ? 0.7 : 0.1, roughness: 0.4 });
    const base = p.low ? 0.1 : 0.16, sh = p.low ? 0.2 : 0.3, aw = p.arm === 'none' ? 0 : 0.2;
    bx(w - aw * 2, sh, d - 0.1, f, [0, base + sh / 2, 0.02], g);
    bx(w, p.back, 0.2, f, [0, base + sh + p.back / 2 - 0.02, -d / 2 + 0.14], g);
    if (p.arm !== 'none') [-1, 1].forEach((s) => {
      const ah = p.arm === 'wood' ? 0.3 : 0.5;
      bx(aw, ah, d - 0.05, p.arm === 'wood' ? mat(0x8a6040) : f, [s * (w / 2 - aw / 2), base + ah / 2 + (p.arm === 'round' ? 0.02 : 0), 0], g);
      if (p.arm === 'round') cy(aw / 2, aw / 2, d - 0.05, f, [s * (w / 2 - aw / 2), base + 0.52, 0], g, 12).rotation.x = Math.PI / 2;
    });
    if (!p.low) [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => bx(0.05, base, 0.05, lg, [sx * (w / 2 - 0.1), base / 2, sz * (d / 2 - 0.1)], g)));
    if (p.cushions) [-1, 1].forEach((s) => bx(0.4, 0.4, 0.12, mat(0xfacc15, { roughness: 1 }), [s * (w / 2 - aw - 0.3), base + sh + 0.22, -d / 2 + 0.32], g).rotation.x = -0.25);
    return g;
  }
  function kasur(h, p, c) {
    const { T, bx, mat } = h, g = new T.Group(), fr = mat(p.frame, { roughness: 0.6 }), w = p.w, d = p.d;
    const fh = p.floor ? 0.1 : p.platform ? 0.22 : 0.3, cover = mat(c || p.col, { roughness: 0.95 });
    const lift = p.bunk ? 0.9 : 0;
    bx(w, fh, d, fr, [0, fh / 2, 0], g);
    const mh = 0.22, my = fh + mh / 2 + lift;
    if (p.bunk) {
      [-1, 1].forEach((a) => [-1, 1].forEach((b) => bx(0.07, 1.6, 0.07, fr, [a * (w / 2 - 0.04), 0.8, b * (d / 2 - 0.04)], g)));
      bx(w, 0.08, d, fr, [0, 0.95, 0], g); bx(w, 0.24, 0.04, fr, [0, 1.12, d / 2 - 0.02], g);
    }
    bx(w - 0.1, mh, d - 0.1, mat(0xf0eee8), [0, my, 0.02], g);
    bx(w - 0.08, 0.1, d * 0.58, cover, [0, my + mh / 2 + 0.04, d * 0.2], g);
    const n = w > 1.3 ? 2 : 1; for (let i = 0; i < n; i++) bx(Math.min(0.6, (w - 0.2) / n), 0.12, 0.35, mat(0xffffff), [(i - (n - 1) / 2) * (w / (n + 0.2)), my + mh / 2 + 0.06, -d / 2 + 0.3], g);
    if (p.head === 'high') bx(w, 0.9 + lift * 0.4, 0.08, fr, [0, 0.55 + lift * 0.2, -d / 2], g);
    else if (p.head === 'low') bx(w, 0.5 + lift * 0.4, 0.08, fr, [0, 0.35 + lift * 0.2, -d / 2], g);
    return g;
  }
  function lemari(h, p) {
    const { T, bx, cy, mat } = h, g = new T.Group(), m = mat(p.col, { roughness: 0.65 }), dk = mat(0x23262f), st = mat(0xb8bec8, { metalness: 0.7, roughness: 0.3 });
    const w = p.w, H = p.h, d = p.d;
    bx(w, H, d, m, [0, H / 2, 0], g);
    if (p.shelves) { const inner = mat(0x4a3320); bx(w - 0.1, H - 0.1, 0.02, inner, [0, H / 2, d / 2 - 0.02], g); for (let i = 1; i < p.shelves; i++) bx(w - 0.08, 0.03, d - 0.04, m, [0, (H * i) / p.shelves, 0.01], g); return g; }
    if (p.drawers) {
      const dh = (H - 0.1) / p.drawers;
      for (let i = 0; i < p.drawers; i++) { const y = 0.05 + dh * (i + 0.5); bx(w - 0.08, dh - 0.03, 0.02, mat(p.col, { roughness: 0.5 }), [0, y, d / 2 + 0.005], g); bx(0.18, 0.025, 0.03, st, [0, y, d / 2 + 0.03], g); }
      return g;
    }
    const n = p.doors, dw = w / n, glass = mat(0x9ad4ff, { transparent: true, opacity: 0.35, roughness: 0.1 });
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + dw * (i + 0.5);
      bx(dw - 0.03, H - 0.1, 0.02, p.glass ? glass : mat(p.col, { roughness: 0.5 }), [x, H / 2, d / 2 + (p.hand === 'slide' && i % 2 ? 0.0 : 0.012)], g);
      const hx = x + (i % 2 ? -1 : 1) * (dw / 2 - 0.09);
      if (p.hand === 'bar') bx(0.025, 0.24, 0.03, st, [hx, H / 2, d / 2 + 0.04], g);
      else if (p.hand === 'knob') cy(0.02, 0.02, 0.03, st, [hx, H / 2, d / 2 + 0.035], g, 10).rotation.x = Math.PI / 2;
      else bx(0.02, 0.2, 0.02, dk, [hx, H / 2, d / 2 + 0.03], g);
      if (i) bx(0.012, H - 0.1, 0.02, dk, [-w / 2 + dw * i, H / 2, d / 2 + 0.02], g);
    }
    return g;
  }
  function rak(h, p) {
    const { T, bx, mat } = h, g = new T.Group(), w = p.w, H = p.h, d = p.d;
    const fr = mat(p.col, { roughness: 0.7, metalness: p.metal ? 0.5 : 0.05 }), sh = mat(p.wood || p.col, { roughness: 0.7 });
    if (p.ladder) {
      [-1, 1].forEach((a) => bx(0.05, H, 0.05, fr, [a * (w / 2 - 0.03), H / 2, a > 0 ? -d / 2 + 0.05 : d / 2 - 0.05], g).rotation.x = a * 0.12);
      for (let i = 0; i < p.shelves; i++) bx(w - 0.04, 0.04, d * (1 - i * 0.12), sh, [0, 0.1 + ((H - 0.2) * i) / (p.shelves - 1), d * i * 0.04], g);
      return g;
    }
    [-1, 1].forEach((a) => bx(0.04, H, d, fr, [a * (w / 2 - 0.02), H / 2, 0], g));
    if (!p.metal) bx(w, H, 0.02, mat(0x4a3320), [0, H / 2, -d / 2 + 0.01], g);
    for (let i = 0; i <= p.shelves; i++) bx(w - 0.04, 0.04, d, sh, [0, 0.02 + ((H - 0.04) * i) / p.shelves, 0], g);
    if (p.cube) for (let i = 1; i < p.cube; i++) bx(0.03, H, d, fr, [-w / 2 + (w * i) / p.cube, H / 2, 0], g);
    const bc = [0xb91c1c, 0x1d4ed8, 0x15803d, 0xca8a04, 0x7c3aed];
    for (let i = 0; i < Math.min(p.shelves, 4); i++) {
      const y = 0.04 + ((H - 0.04) * i) / p.shelves + 0.1;
      for (let k = 0; k < 3; k++) bx(0.05, 0.2, d * 0.6, mat(bc[(i + k) % 5], { roughness: 0.8 }), [-w / 2 + 0.15 + k * 0.07, y, 0], g);
    }
    return g;
  }
  function kopi(h, p) { return meja(h, p); }
  function karpet(h, p, c) {
    const { T } = h, g = new T.Group(), col = new T.Color(c || 0x7c3aed), dark = col.clone().multiplyScalar(0.55), light = col.clone().lerp(new T.Color(0xffffff), 0.5);
    const mk = (geo, cl, y) => { const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: cl, roughness: 1 })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; g.add(m); return m; };
    const w = p.w, d = p.d, shape = (a, b) => (p.round ? new T.CircleGeometry(1, 32).scale(a / 2, b / 2, 1) : new T.PlaneGeometry(a, b));
    mk(shape(w, d), col, 0.012);
    const inset = Math.min(0.3, Math.min(w, d) * 0.15);
    if (p.k === 'border' || p.k === 'double') mk(shape(w - inset * 2, d - inset * 2), dark, 0.016);
    if (p.k === 'double') mk(shape(w - inset * 4, d - inset * 4), light, 0.02);
    if (p.k === 'stripes') { const n = p.wide ? 3 : 5; for (let i = 0; i < n; i++) mk(new T.PlaneGeometry(w, d / (n * 2)), i % 2 ? light : dark, 0.016).position.z = -d / 2 + (d / n) * (i + 0.5); }
    if (p.k === 'check') { const n = 4; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) { const m = mk(new T.PlaneGeometry(w / n, d / n), dark, 0.016); m.position.x = -w / 2 + (w / n) * (i + 0.5); m.position.z = -d / 2 + (d / n) * (j + 0.5); } }
    if (p.k === 'dots') for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const m = mk(new T.CircleGeometry(Math.min(w, d) * 0.08, 16), light, 0.016); m.position.x = (i - 1) * w * 0.28; m.position.z = (j - 1) * d * 0.28; }
    return g;
  }
  function tanaman(h, p) {
    const { T, bx, cy, mat } = h, g = new T.Group(), r = p.r, pm = mat(p.pot, { roughness: 0.8 }), leaf = mat(0x2f8f4a, { roughness: 0.9 }), leaf2 = mat(0x3fa85d, { roughness: 0.9 }), stem = mat(0x4a7a3a);
    const sc = p.big ? 1.3 : 1, ph = 0.28 * sc;
    cy(r * 0.95, r * 0.7, ph, pm, [0, ph / 2, 0], g, 20); cy(r * 0.9, r * 0.9, 0.02, mat(0x4a3322), [0, ph, 0], g, 20);
    const ball = (rad, y, m, x = 0, z = 0) => { const s = new T.Mesh(new T.SphereGeometry(rad, 14, 10), m); s.position.set(x, y, z); s.castShadow = true; g.add(s); return s; };
    const cone = (rb, ht, y, m, x = 0, z = 0) => { const s = new T.Mesh(new T.ConeGeometry(rb, ht, 10), m); s.position.set(x, y + ht / 2, z); s.castShadow = true; g.add(s); return s; };
    const up = (tall) => (tall ? 1.4 : 1);
    switch (p.kind) {
      case 'bush': ball(r * 1.05, ph + r * 0.8, leaf); ball(r * 0.7, ph + r * 1.3, leaf2, 0.1, 0.05); break;
      case 'palm': cy(0.04, 0.05, 1.2, mat(0x8a6040), [0, ph + 0.6, 0], g, 8); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = cone(0.09, 0.7, ph + 1.15, leaf, Math.sin(a) * 0.3, Math.cos(a) * 0.3); c.rotation.set(Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2); } break;
      case 'cactus': { const H = 0.7 * up(p.tall); cy(0.11, 0.12, H, leaf, [0, ph + H / 2, 0], g, 14); ball(0.11, ph + H, leaf); [-1, 1].forEach((s) => { cy(0.05, 0.05, 0.22, leaf, [s * 0.16, ph + H * 0.55, 0], g, 10); ball(0.05, ph + H * 0.55 + 0.11, leaf, s * 0.16); }); break; }
      case 'flower': { const H = 0.5 * up(p.tall); cy(0.015, 0.015, H, stem, [0, ph + H / 2, 0], g, 6); cy(0.1 * up(p.tall), 0.1 * up(p.tall), 0.03, mat(p.petal, { roughness: 0.6 }), [0, ph + H + 0.02, 0], g, 12); ball(0.05, ph + H + 0.05, mat(0xf59e0b)); [-1, 1].forEach((s) => ball(0.08, ph + 0.12, leaf2, s * 0.14)); break; }
      case 'bamboo': [-0.1, 0, 0.1].forEach((x, i) => { const H = 1.0 + i * 0.25; cy(0.025, 0.025, H, mat(0x7cb342), [x, ph + H / 2, (i - 1) * 0.08], g, 8); ball(0.07, ph + H, leaf2, x, (i - 1) * 0.08); }); break;
      case 'bonsai': cy(0.04, 0.06, 0.3, mat(0x6b4a30), [0, ph + 0.15, 0], g, 8); ball(0.2, ph + 0.4, leaf); ball(0.13, ph + 0.35, leaf2, 0.18, 0.02); break;
      case 'fern': for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, c = cone(0.06, 0.6, ph, leaf2, Math.sin(a) * 0.15, Math.cos(a) * 0.15); c.rotation.set(Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7); } break;
      case 'succulent': for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = cone(0.04, 0.16, ph, leaf2, Math.sin(a) * 0.05, Math.cos(a) * 0.05); c.rotation.set(Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6); } break;
      case 'pine': cone(r * 1.1, 0.5, ph, leaf); cone(r * 0.85, 0.45, ph + 0.35, leaf2); cone(r * 0.6, 0.4, ph + 0.7, leaf); break;
      case 'monstera': for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, s = new T.Mesh(new T.CircleGeometry(0.2, 10), i % 2 ? leaf : leaf2); s.position.set(Math.sin(a) * 0.22, ph + 0.4 + (i % 3) * 0.15, Math.cos(a) * 0.22); s.rotation.y = a; s.rotation.x = -0.3; s.material.side = T.DoubleSide; g.add(s); cy(0.012, 0.012, 0.4 + (i % 3) * 0.15, stem, [Math.sin(a) * 0.1, ph + 0.2 + (i % 3) * 0.07, Math.cos(a) * 0.1], g, 5); } break;
      case 'snake': for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const b = bx(0.06, 0.7 + (i % 3) * 0.15, 0.015, i % 2 ? leaf : leaf2, [Math.sin(a) * 0.08, ph + 0.4 + (i % 3) * 0.08, Math.cos(a) * 0.08], g); b.rotation.y = a; } break;
      case 'tree': cy(0.05, 0.07, 0.9, mat(0x6b4a30), [0, ph + 0.45, 0], g, 8); ball(r * 1.1, ph + 1.05, leaf); ball(r * 0.75, ph + 1.35, leaf2, 0.1, 0.05); ball(r * 0.6, ph + 0.95, leaf2, -0.2, -0.1); break;
      case 'grass': for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, c = cone(0.03, 0.55, ph, i % 2 ? leaf : leaf2, Math.sin(a) * 0.1, Math.cos(a) * 0.1); c.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35); } break;
      default: ball(r, ph + r, leaf);
    }
    return g;
  }
  function nakas(h, p) {
    const { T, bx, cy, mat } = h, g = new T.Group(), m = mat(p.col, { roughness: 0.6 }), st = mat(0xb8bec8, { metalness: 0.7, roughness: 0.3 }), dk = mat(0x23262f);
    const w = p.w, d = p.d, H = p.h, y0 = p.legs ? 0.18 : 0;
    if (p.round) { cy(w / 2, w / 2, H, m, [0, H / 2, 0], g, 24); cy(w / 2 + 0.01, w / 2 + 0.01, 0.03, mat(p.col, { roughness: 0.4 }), [0, H, 0], g, 24); return g; }
    if (p.legs) [-1, 1].forEach((a) => [-1, 1].forEach((b) => bx(0.04, y0, 0.04, dk, [a * (w / 2 - 0.05), y0 / 2, b * (d / 2 - 0.05)], g)));
    bx(w, H - y0, d, m, [0, y0 + (H - y0) / 2, 0], g);
    if (p.shelf) { bx(w - 0.06, 0.02, d - 0.04, mat(0x4a3320), [0, H * 0.45, 0.01], g); bx(w - 0.06, H - 0.2, 0.02, mat(0x4a3320), [0, H * 0.5, d / 2 - 0.01], g); }
    if (p.drawers) {
      const dh = (H - y0 - 0.06) / p.drawers;
      for (let i = 0; i < p.drawers; i++) { const y = y0 + 0.03 + dh * (i + 0.5); bx(w - 0.06, dh - 0.02, 0.02, mat(p.col, { roughness: 0.5 }), [0, y, d / 2 + 0.005], g); bx(0.1, 0.02, 0.03, st, [0, y, d / 2 + 0.03], g); }
    }
    if (p.lamp) { cy(0.03, 0.05, 0.25, st, [0, H + 0.13, 0], g, 10); cy(0.09, 0.13, 0.13, mat(0xffe9b0, { emissive: 0xffd27a, emissiveIntensity: 0.5 }), [0, H + 0.3, 0], g, 12); }
    return g;
  }
  const BUILD = { meja, kursi, sofa, kasur, lemari, rak, kopi, karpet, tanaman, nakas };

  function build(helpers, type, c) {
    const s = SPEC[type]; if (!s) return null;
    return BUILD[s.cat](helpers, s.p, c);
  }
  // definisi katalog FURN untuk satu varian
  function entry(helpers, type) {
    const s = SPEC[type], F = { name: s.name, floorOnly: s.floorOnly, build: (c) => build(helpers, type, c) };
    if (s.r) F.col = { type: 'd', r: s.r };
    else if (!s.flat) F.col = { type: 'r', hw: s.hw, hd: s.hd };
    if (s.table) F.table = { ...s.table };
    if (s.seat) F.seat = s.seat;
    if (s.use) F.use = s.use;
    if (s.flat) F.flat = true;
    return F;
  }

  const api = { LIST, SPEC, BY_CAT, TITLES, ICONS, BASE_OF, CATS: Object.keys(DATA), build, entry, isSoft: (t) => !!(SPEC[t] && SPEC[t].soft), footprint };
  if (typeof window !== 'undefined') window.DDFurnVar = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

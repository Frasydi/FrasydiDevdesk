const test = require('node:test');
const assert = require('node:assert');

globalThis.window = globalThis.window || {};
const DSL = require('../kelasdsl.js');
const K3 = require('../kelas3d.js');

test('skrip contoh + isi tab Objek menghasilkan model, objek, stasiun, dan animasi', () => {
  const OB = require('../kelasobj.js');
  const ex = DSL.split(DSL.EXAMPLE);
  const r = DSL.run(DSL.join({ main: OB.merge(ex.main, OB.demo()), models: ex.models }));
  assert.ok(r.objs.length > 0 && r.tracks.length > 0);
  assert.strictEqual(r.stations.length, 6);
  r.tracks.forEach((t) => assert.ok(t.a >= -1 && t.a < r.stations.length));
});

test('sintaks singkat: bentuk langsung, putar, dan stasiun 1-based', () => {
  const r = DSL.run(`
    const b = kotak(1, 1, 1, { x: 2, y: 1, z: -3, warna: '#ff0000' }).putar(40);
    stasiun('Awal', { x: 1, z: 5 });
    bola(1, { y: 2 }).muncul({ saat: 1 });
  `);
  assert.strictEqual(r.objs.length, 2);
  assert.deepStrictEqual(r.objs[0].p, [2, 1, -3]);
  const spin = r.tracks.find((t) => t.p === 'ry');
  assert.ok(spin && spin.l === 1, 'putar berulang');
  assert.strictEqual(r.tracks.find((t) => t.p === 'vis').a, 0, 'saat:1 = stasiun pertama (indeks 0)');
});

test('galat skrip dilaporkan dan batas jumlah ditegakkan', () => {
  assert.throws(() => DSL.run('kotak({'), /./);
  assert.throws(() => DSL.run('taruh("tidak_ada")'), /./);
  assert.throws(() => DSL.run('for (let i = 0; i < 5000; i++) kotak(1, 1, 1, { x: i });'), /Terlalu banyak/);
  assert.strictEqual(DSL.run('for (let i = 0; i < 10; i++) kotak(1, 1, 1);').objs.length, 10);
});

test('clean menolak data musuh: angka liar dijepit, model hilang ditolak', () => {
  const evil = { models: { m: { nodes: [{ k: 'box', a: [1e9, NaN, 1], c: 'url(x)', p: [1e9, 0, 0], r: [0, 0, 0], s: [1, 1, 1], kids: [] }] } }, objs: [{ m: 'm', p: [1e9, 0, 0], r: [0, 0, 0], s: [1, 1, 1], vis: 1 }], tracks: [{ o: 0, p: 'hack', k: [[0, 1]] }, { o: 9, p: 'x', k: [[0, 1]] }], stations: [{ t: 'x', x: 999, z: -999 }] };
  const c = DSL.clean(evil);
  assert.ok(c.objs[0].p[0] <= 500);
  assert.strictEqual(c.tracks.length, 0);
  assert.strictEqual(c.stations[0].x, DSL.HALL);
  assert.strictEqual(c.stations[0].z, -DSL.HALL);
  assert.throws(() => DSL.clean({ models: {}, objs: [{ m: 'hilang', p: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] }] }), /tidak ada/);
});

test('sample: easing, ulang, bolak-balik, dan tunda', () => {
  const base = { k: [[0, 0], [2, 10]], e: 'l', d: 0 };
  assert.strictEqual(K3.sample({ ...base, l: 0 }, 1), 5);
  assert.strictEqual(K3.sample({ ...base, l: 0 }, 99), 10);
  assert.strictEqual(K3.sample({ ...base, l: 1 }, 3), 5);
  assert.strictEqual(K3.sample({ ...base, l: 2 }, 3), 5);
  assert.strictEqual(K3.sample({ ...base, l: 2 }, 4.5), 2.5 * 1);
  assert.strictEqual(K3.sample({ ...base, l: 0, d: 1 }, 0.5), null);
  assert.ok(K3.sample({ ...base, l: 0, e: 'i' }, 1) < 5, 'ease masuk lebih lambat di awal');
});

test('stationPose: menghadap titik lihat sesuai konvensi yaw', () => {
  const p = K3.stationPose({ x: 0, z: 10, l: [0, 1.6, 0] });
  assert.ok(Math.abs(p.yaw) < 1e-9, 'lihat ke -z berarti yaw 0');
  const q = K3.stationPose({ x: 0, z: 0, l: [10, 1.6, 0] });
  assert.ok(Math.abs(q.yaw - -Math.PI / 2) < 1e-9, 'lihat ke +x berarti yaw -90°');
  assert.strictEqual(K3.stationPose(null), null);
});

test('pemandu: bicara per stasiun, dibersihkan, dan dipilih sesuai stasiun aktif', () => {
  const d = DSL.run("stasiun('A',{x:1,z:1}); stasiun('B',{x:2,z:2}); const p = pemandu({x:3,z:4}); p.bicara('Halo',{saat:1}); p.bicara('Lanjut',{saat:'B',tunda:2,lama:3}); p.bicara('Selalu');");
  assert.strictEqual(d.says.length, 3);
  assert.deepStrictEqual(d.says.map((q) => [q.a, q.d, q.l]), [[0, 0, 0], [1, 2, 3], [-1, 0, 0]]);
  assert.strictEqual(d.objs[0].f, 1);
  assert.strictEqual(d.objs[0].bh, 2.5);
  const c = DSL.clean({ ...d, says: [{ o: 99, t: 'x' }, { o: 0, t: 'y'.repeat(999), a: 7, d: -5 }, { o: 0, t: '' }] });
  assert.strictEqual(c.says.length, 1);
  assert.strictEqual(c.says[0].t.length, DSL.LIM.say);
  assert.deepStrictEqual([c.says[0].a, c.says[0].d], [-1, 0]);
  const acts = [10, 20];
  assert.strictEqual(K3.pickSay(d.says, 0, 11, 0, acts).t, 'Halo');
  assert.strictEqual(K3.pickSay(d.says, 1, 21, 0, acts).t, 'Selalu');
  assert.strictEqual(K3.pickSay(d.says, 1, 22.5, 0, acts).t, 'Lanjut');
  assert.strictEqual(K3.pickSay(d.says, 1, 26, 0, acts).t, 'Selalu');
  assert.throws(() => DSL.run("pemandu().bicara('x',{saat:'Tidak ada'})"), /stasiun/);
});

test('editor objek: blok dibuat, dibaca ulang, dan skrip tangan tidak tersentuh', () => {
  const O = require('../kelasobj.js');
  const a = O.defaults('pemandu', 1), b = { ...O.defaults('kotak', 2), x: 2, putar: 30, padat: true, nama: 'Meja */ "x"', sx: 2, say: [{ t: 'Halo */ <<< EDITOR OBJEK', saat: 'Awal', tunda: 1, lama: 2 }] };
  a.say = [{ t: 'Selamat datang', saat: 'Awal', tunda: 0, lama: 0 }];
  const data = { objs: [a, b, { ...O.defaults('teks', 3), teks: '"; evil(); //' }], stations: [{ ...O.defaultStation(1), t: 'Awal', lihat: true }] };
  const manual = "suasana({ lantai: '#222' });\nstasiun('Tangan', { x: 1, z: 1 });";
  const script = O.merge(manual, data);
  assert.ok(script.startsWith(manual));
  const back = O.extract(script);
  assert.strictEqual(back.found, true);
  assert.strictEqual(back.rest.trim(), manual);
  assert.strictEqual(back.data.objs.length, 3);
  assert.strictEqual(back.data.objs[1].say[0].t, 'Halo */ <<< EDITOR OBJEK');
  assert.strictEqual(O.merge(O.merge(script, back.data), back.data), script);
  const d = DSL.run(script);
  assert.strictEqual(d.objs.length, 3);
  assert.strictEqual(d.stations.length, 2);
  // blok tab Objek dijalankan sebelum skrip tangan, jadi stasiunnya bernomor lebih dulu
  assert.deepStrictEqual(d.says.map((q) => [q.t, q.a]), [['Selamat datang', 0], ['Halo */ <<< EDITOR OBJEK', 0]]);
  assert.deepStrictEqual(d.objs[1].pd, [2, 1]);
  assert.strictEqual(d.tracks.length, 1);
  assert.strictEqual(O.merge(script, { objs: [], stations: [] }).trim(), manual);
  assert.strictEqual(O.extract('/* tidak valid */').found, false);
  assert.strictEqual(O.normalize({ objs: [{ k: 'x', x: 1e9, warna: 'javascript:1' }] }).objs[0].x, 500);
});

test('viewport: matematika sinar, garis, bidang, dan sudut', () => {
  const V = require('../kelasview.js').math;
  assert.ok(Math.abs(V.lineParam([0, 5, 10], [0, 0, -1], [2, 0, 0], [1, 0, 0]) + 2) < 1e-9);
  assert.strictEqual(V.lineParam([0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 0, 0]), null);
  assert.deepStrictEqual(V.planeHit([1, 4, 2], [0, -1, 0], [0, 0, 0], [0, 1, 0]), [1, 0, 2]);
  assert.strictEqual(V.planeHit([0, 4, 0], [0, 1, 0], [0, 0, 0], [0, 1, 0]), null);
  assert.ok(Math.abs(V.angleOn('y', [0, 0, 0], [1, 0, 0]) - Math.PI / 2) < 1e-9);
  assert.strictEqual(V.snap(1.26, 0.5), 1.5);
  assert.ok(Math.abs(V.wrap(3 * Math.PI) - Math.PI) < 1e-9);
});
test('editor objek: toDesc menghasilkan deskripsi yang bisa dibangun, dengan indeks sama', () => {
  const OB = require('../kelasobj.js');
  const d = OB.normalize(null);
  d.objs.push(OB.defaults('kotak', 1), OB.defaults('pemandu', 2)); d.objs[0].putar = 30; d.objs[1].say.push({ t: 'Halo', saat: '', tunda: 0, lama: 0 });
  d.stations.push(OB.defaultStation(1));
  const a = OB.toDesc(d), b = OB.toDesc(d, { anim: true });
  assert.strictEqual(a.objs.length, 2); assert.strictEqual(a.stations.length, 1);
  assert.strictEqual(a.tracks.length, 0); assert.ok(b.tracks.length >= 1);
  assert.ok(a.says.length === 1 && a.objs[1].m === 'o1');
});

test('tanah liat: pahatan disandikan ke string pendek, terbaca ulang, dan lolos DSL', () => {
  const C = require('../kelasclay.js'), OB = require('../kelasobj.js');
  globalThis.window.DDKelasClay = C;
  const f = C.decode('');
  assert.strictEqual(f.length, C.N); assert.ok(f.every((v) => v === 1));
  const top = [0, 1, 0];
  C.stroke(f, top, 'tarik', 0.4, 1, false);
  assert.ok(f[0] > 1.05, 'kutub atas tertarik keluar');
  assert.strictEqual(f[C.N - 1], 1, 'kutub bawah tak tersentuh');
  const s = C.encode(f);
  assert.ok(s.length > 0 && s.length <= C.N && C.valid(s));
  const g = C.decode(s);
  assert.ok(Math.abs(g[0] - f[0]) <= 0.021);
  C.stroke(f, top, 'tekan', 0.4, 1, false); C.stroke(f, top, 'tekan', 0.4, 1, false);
  assert.ok(f[0] < g[0], 'tekan menurunkan');
  const m = C.decode(''); C.stroke(m, [1, 0, 0], 'tarik', 0.3, 1, true);
  const nx = C.dirs.length / 3; let l = 0, r = 0;
  for (let i = 0; i < nx; i++) { if (m[i] > 1) { if (C.dirs[i * 3] > 0.5) r++; else if (C.dirs[i * 3] < -0.5) l++; } }
  assert.ok(l > 0 && r > 0, 'cermin memahat dua sisi');

  const d = OB.normalize(null); const o = OB.defaults('tanah', 1); o.bentuk = s; d.objs.push(o);
  assert.strictEqual(OB.normalize(JSON.parse(JSON.stringify(d))).objs[0].bentuk, s);
  assert.strictEqual(OB.normalize({ objs: [{ k: 'tanah', bentuk: '<bad*/>' }] }).objs[0].bentuk, '');
  const back = OB.extract(OB.merge('', d)).data;
  assert.strictEqual(back.objs[0].bentuk, s);
  const run = DSL.run(OB.merge('', d));
  const out = DSL.clean ? DSL.clean(run) : run;
  const node = out.models[Object.keys(out.models)[0]].nodes[0];
  assert.strictEqual(node.k, 'clay'); assert.strictEqual(node.dv, s);
  assert.strictEqual(OB.toDesc(d).models.o0.nodes[0].dv, s);
});

test('klik objek: ucapan berhalaman dan lompat stasiun lewat DSL, editor, dan clickStep', () => {
  const OB = require('../kelasobj.js');
  const d = DSL.run("stasiun('A',{x:0,z:0}); stasiun('B',{x:1,z:1}); stasiun('C',{x:2,z:2}); const p = pemandu({}); p.bicara(['satu','dua','tiga'], {saat:'A'}); p.klik('berikut'); pemandu({}).klik('C');");
  assert.deepStrictEqual(d.says[0].m, ['dua', 'tiga']);
  assert.strictEqual(d.objs[0].ck, -2);
  assert.strictEqual(d.objs[1].ck, 2);
  assert.strictEqual(DSL.run("pemandu({}).klik(false);").objs[0].ck, -1);
  const S = K3.clickStep;
  assert.deepStrictEqual(S(3, 0, -2, 0, 3), { pg: 1, go: -1 });
  assert.deepStrictEqual(S(3, 2, -2, 0, 3), { pg: 2, go: 1 });
  assert.deepStrictEqual(S(3, 2, -2, 2, 3), { pg: 2, go: -1 });
  assert.deepStrictEqual(S(0, 0, 2, -1, 3), { pg: 0, go: 2 });
  assert.deepStrictEqual(S(1, 0, -1, 0, 3), { pg: 0, go: -1 });
  const data = { objs: [{ k: 'pemandu', klik: '*', say: [{ t: 'Hai | Lanjut | Selesai', saat: '' }] }], stations: [{ t: 'S1' }, { t: 'S2' }] };
  const code = OB.gen(data), back = DSL.run(code);
  assert.deepStrictEqual(back.says[0].m, ['Lanjut', 'Selesai']);
  assert.strictEqual(back.objs[0].ck, -2);
  const td = OB.toDesc(data);
  assert.deepStrictEqual(td.says[0].m, ['Lanjut', 'Selesai']);
  assert.strictEqual(td.objs[0].ck, -2);
});

test('pemandu berwujud karakter pemain: DSL, editor, dan pratinjau membawa konfigurasi yang sama', () => {
  const OB = require('../kelasobj.js');
  assert.deepStrictEqual(DSL.run("pemandu({});").objs[0].av, {});
  const look = { gender: 'wanita', hair: 'panjang', top: '#16a34a' };
  const viaDsl = DSL.run("pemandu({karakter:" + JSON.stringify(look) + "});").objs[0].av;
  assert.deepStrictEqual(viaDsl, look);
  const data = { objs: [{ k: 'pemandu', look }], stations: [] };
  assert.deepStrictEqual(DSL.run(OB.gen(data)).objs[0].av, look);
  assert.deepStrictEqual(OB.toDesc(data).objs[0].av, look);
  const bad = OB.normalize({ objs: [{ k: 'pemandu', look: { hair: { x: 1 }, 'a b': 'x', top: '<b>'.repeat(100) } }] }).objs[0].look;
  assert.deepStrictEqual(Object.keys(bad), ['top']);
  assert.ok(bad.top.length <= 120);
});

test('pemandu benar-benar dibangun sebagai karakter setinggi orang dan bisa diklik', () => {
  const T = require('../lib/three.min.js'), OB = require('../kelasobj.js'), K = require('../kelas3d.js');
  require('../avatar.js');
  for (const desc of [DSL.run('pemandu({x:1,z:2});'), OB.toDesc({ objs: [{ k: 'pemandu', x: 1, z: 2 }], stations: [] })]) {
    const w = K.build(T, desc);
    w.group.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(w.objs[0].g);
    assert.ok(box.max.y > 1.5 && box.max.y < 2.5 && box.min.y > -0.1, 'tinggi ' + box.min.y + '..' + box.max.y);
    assert.ok(box.min.x < 1 && box.max.x > 1 && box.min.z < 2 && box.max.z > 2);
    const hit = w.pick(new T.Ray(new T.Vector3(1, 1.2, 8), new T.Vector3(0, 0, -1)), 14);
    assert.strictEqual(hit && hit.oi, 0);
    w.dispose();
  }
});

test('beberapa bicara() di stasiun yang sama terbaca berurutan saat diklik', () => {
  const K = require('../kelas3d.js');
  const a = { t: 'satu', m: ['dua'], a: 1, d: 0, l: 0 }, b = { t: 'tiga', m: [], a: 1, d: 0, l: 0 }, c = { t: 'lain', m: [], a: 2, d: 0, l: 0 };
  const f = K.flatPages([a, b, c], 1);
  assert.deepStrictEqual(f.pages, ['satu', 'dua', 'tiga']);
  assert.strictEqual(f.base.get(b), 2);
  assert.strictEqual(K.clickStep(f.pages.length, 1, -2, 1, 4).pg, 2);
});

test('alur event: pindah, pesan hanya di stasiunnya, halaman, lompat, dan ulang', () => {
  const T = require('../lib/three.min.js'), K = require('../kelas3d.js');
  require('../avatar.js');
  const before = global.document;
  global.document = fakeDocument().document;
  try {
    const desc = DSL.run("stasiun('A',{x:0,z:0}); stasiun('B',{x:10,z:10}); pemandu({x:5,z:5}).bicara('halo').langkah({pindah:'A'}).langkah({tunggu:'A', bicara:['di A','lagi']}).langkah({tunggu:'klik', pindah:[3,4], lompat:'B'}).ulangi();");
    const w = K.build(T, desc), g = w.objs[0].g;
    let bubble; w.group.traverse((c) => { if (c.isSprite && c.renderOrder === 10) bubble = c; });
    const far = { x: -15, z: -15 }, atA = { x: 0.5, z: 0 };
    w.tick(0, far);
    assert.ok(bubble.visible);
    assert.strictEqual(w.click(0), -1);
    assert.deepStrictEqual([g.position.x, +g.position.z.toFixed(2)], [0, -1.8]);
    w.tick(1, far);
    assert.ok(!bubble.visible, 'belum masuk stasiun: belum ada pesan');
    w.tick(2, atA);
    assert.ok(bubble.visible);
    w.tick(3, far);
    assert.ok(!bubble.visible, 'pesan hanya terlihat di stasiunnya');
    w.tick(4, atA);
    assert.ok(bubble.visible);
    assert.strictEqual(w.click(0), -1, 'halaman 2 dulu');
    assert.strictEqual(g.position.x, 0);
    assert.strictEqual(w.click(0), 1);
    assert.deepStrictEqual([g.position.x, g.position.z], [3, 4]);
    assert.strictEqual(w.click(0), -1);
    assert.strictEqual(g.position.x, 0, 'ulangi() kembali ke langkah pertama');
    w.tick(5, atA);
    assert.ok(bubble.visible, 'langkah stasiun jalan lagi pada putaran berikutnya');
    const other = K.build(T, desc);
    assert.strictEqual(other.objs[0].g.position.x, 5, 'progres tidak dibagi antar dunia/pemain');
    w.dispose(); other.dispose();
  } finally { global.document = before; }
});

test('alur event: langkah menunggu stasiun yang sedang ditempati tidak menyala dua kali tanpa keluar dulu', () => {
  const st = [{ x: 0, z: 0 }], step = { w: 0, to: null, say: ['x'], go: -1 }, f = K3.flowNew(), pos = { x: 0, z: 0 };
  assert.ok(K3.flowEnter(f, [step], 1, st, pos));
  assert.strictEqual(K3.flowEnter(f, [step], 1, st, pos), null);
  K3.flowEnter(f, [step], 1, st, { x: 9, z: 9 });
  assert.ok(K3.flowEnter(f, [step], 1, st, pos));
});

test('alur event: editor menghasilkan langkah yang sama lewat DSL dan data tak sah dibuang', () => {
  const OB = require('../kelasobj.js');
  const data = { objs: [{ k: 'pemandu', ulang: true, alur: [{ pindah: 'S1' }, { tunggu: 'S1', bicara: 'a | b', lompat: 'S2' }, { pindah: '@', x: 2, z: 3, lompat: 'S2' }, { tunggu: 'hilang' }] }], stations: [{ t: 'S1', x: 4, z: 4 }, { t: 'S2' }] };
  const o = DSL.run(OB.gen(data)).objs[0];
  assert.deepStrictEqual(o.fl.map((s) => [s.w, s.say, s.go]), [[-1, [], -1], [0, ['a', 'b'], -1], [-1, [], 1]]);
  assert.deepStrictEqual(o.fl[2].to, [2, 3]);
  assert.strictEqual(o.rp, 1);
  assert.deepStrictEqual(OB.extract(OB.gen(data)).data.objs[0].alur, OB.normalize(data).objs[0].alur);
  const bad = DSL.clean({ models: { m: { nodes: [] } }, objs: [{ m: 'm', fl: [{ w: 5, say: [] }, { w: -1, go: 9, to: [1e9, 'x'], say: 'no' }] }], stations: [] }).objs[0].fl;
  assert.deepStrictEqual(bad, [{ w: -1, go: -1, to: [28, 0], say: [] }]);
});

// skrip tombol Contoh: Utama (+ blok tab Objek) dan berkas model
const contoh = (OB) => { const ex = DSL.split(DSL.EXAMPLE); return DSL.join({ main: OB.merge(ex.main, OB.demo()), models: ex.models }); };

test('berkas model: satu teks dipecah/disatukan, dan galat menyebut modelnya', () => {
  const doc = { main: "taruh('kursi', { x: 2 });", models: [{ name: 'kursi', code: "kotak(1, 1, 1, { warna: 'merah' });" }, { name: 'meja', code: 'bola(1);' }] };
  assert.deepStrictEqual(DSL.split(DSL.join(doc)), doc);
  const r = DSL.run(DSL.join(doc));
  assert.deepStrictEqual(r.models.kursi.nodes.map((n) => n.k), ['box']);
  assert.strictEqual(r.objs.length, 1);
  assert.throws(() => DSL.run(DSL.join({ main: '', models: [{ name: 'rusak', code: 'kotak(' }] })), /rusak/);
});

test('ruangan: editor -> skrip -> desc menempatkan benda, stasiun, dan tautan ruangan', () => {
  const OB = require('../kelasobj.js');
  const data = OB.normalize({
    rooms: [{ n: 'Aula' }, { n: 'Lab', w: 20, d: 999, h: 6 }, { n: 'Lab' }],
    objs: [{ k: 'kotak', nama: 'Pintu', klik: '#Lab' }, { k: 'bola', rm: 'Lab' }],
    stations: [{ t: 'Depan' }, { t: 'Dalam', rm: 'Lab' }],
  });
  assert.deepStrictEqual(data.rooms.map((r) => [r.n, r.d]), [['Aula', 46], ['Lab', 56], ['Lab 2', 46]]);
  const script = OB.gen(data), r = DSL.run(script);
  assert.deepStrictEqual(r.rooms.map((q) => q.n), ['Aula', 'Lab', 'Lab 2']);
  assert.deepStrictEqual(r.stations.map((s) => s.rm || 0), [0, 1]);
  assert.strictEqual(r.objs[0].cr, 1);
  assert.deepStrictEqual(r.objs.map((o) => o.rm || 0), [0, 1]);
  assert.deepStrictEqual(OB.extract(script).data, data);
});

test('ruangan saat dipakai: hanya ruangan aktif yang tampil, stasiun dan klik memindahkan', () => {
  const T = require('../lib/three.min.js');
  const before = global.document;
  global.document = fakeDocument().document;
  try {
    const desc = DSL.run("ruangan('Lab', {w:20, d:20}); stasiun('A',{x:0,z:0}); stasiun('B',{x:1,z:1, ruang:'Lab'}); kotak(1,1,1,{nama:'pintu'}).klik({ruang:'Lab'}); bola(1,{ruang:'Lab'});");
    const w = K3.build(T, desc);
    assert.strictEqual(w.room, 0);
    assert.deepStrictEqual([w.roomOf(0), w.roomOf(1)], [0, 1]);
    assert.deepStrictEqual(w.click(0), { room: 1 });
    w.setActive(1, 0);
    assert.strictEqual(w.room, 1, 'stasiun di Lab membawa pemain ke Lab');
    assert.strictEqual(w.rooms[w.room].n, 'Lab');
    w.setActive(-1, 0);
    assert.strictEqual(w.room, 0);
    w.dispose();
  } finally { global.document = before; }
});

test('tombol Contoh: skrip + isi tab Objek memakai semua fitur dan bisa dibangun', () => {
  const T = require('../lib/three.min.js'), OB = require('../kelasobj.js'), K = require('../kelas3d.js'), P = require('../kelaspaint.js');
  require('../avatar.js');
  const code = contoh(OB), r = DSL.run(code);
  assert.ok(code.length < 60000, 'panjang ' + code.length);
  assert.ok(r.rooms.length >= 2, 'contoh memakai lebih dari satu ruangan');
  const nodes = Object.values(r.models).flatMap((m) => m.nodes);
  for (const k of ['box', 'sphere', 'clay', 'cyl', 'cone', 'torus', 'plane', 'text']) assert.ok(nodes.some((n) => n.k === k), 'bentuk ' + k);
  assert.ok(nodes.filter((n) => n.k === 'clay' && n.dv).length >= 3, 'tanah liat sudah dipahat');
  const painted = nodes.filter((n) => n.lk);
  assert.ok(painted.length >= 4 && painted.every((n) => n.lk === 'bumi' || P.valid(n.lk)));
  for (const p of ['y', 'ry', 's']) assert.ok(r.tracks.some((t) => t.p === p), 'animasi ' + p);
  const pem = r.objs.map((o, i) => [o, i]).filter(([o]) => o.av);
  assert.strictEqual(pem.length, 1, 'contoh hanya punya satu pemandu');
  const data = OB.extract(code).data;
  assert.strictEqual(data.stations.length, 6);
  assert.strictEqual(new Set(r.stations.map((s) => s.rm)).size, 6, 'tiap stasiun punya ruangan sendiri');
  for (const o of data.objs.filter((x) => x.k === 'model')) assert.ok(r.models[o.model].nodes.length, 'skrip model ' + o.model);
  assert.strictEqual(r.objs.filter((o) => o.av)[0].rm, 0, 'pemandu mulai di ruangan pertama');
  assert.strictEqual(data.objs.length, r.objs.length, 'semua benda contoh bisa diubah di tab Objek');
  assert.strictEqual(data.objs.find((o) => o.k === 'pemandu').alur.length, 12, 'teleport pemandu terlihat di Alur interaksi');
  const before = global.document, win = global.window;
  global.document = fakeDocument().document;
  win.DDKelasPaint = P; win.DDKelasClay = require('../kelasclay.js');
  try {
    const w = K.build(T, r), [, gi] = pem[0], g = w.objs[gi].g, st = r.stations;
    let now = 1;
    const atStation = (i) => Math.hypot(g.position.x - st[i].x, g.position.z - st[i].z) < 2;
    const stand = (i) => w.tick((now += 1), { x: st[i].x, z: st[i].z });
    assert.strictEqual(w.click(gi), 0, 'klik membawa pemain ke stasiun 1');
    assert.ok(atStation(0), 'pemandu ikut');
    stand(0);
    while (w.click(gi) === -1);
    assert.ok(atStation(1), 'klik berikutnya ke stasiun 2');
    stand(1);
    for (const i of [2, 5, 3, 0]) { w.setActive(i, now, true); stand(i); assert.ok(atStation(i), 'pemain memilih stasiun ' + (i + 1)); assert.deepStrictEqual([w.room, w.roomOf(gi), g.visible], [st[i].rm, st[i].rm, true], 'pemandu dan pemain di ruangan stasiun ' + (i + 1)); }
    w.setActive(-1, now);
    w.setRoom(st[3].rm);
    stand(3);
    assert.strictEqual(w.active, 3, 'masuk stasiun mengaktifkannya tanpa guru');
    w.setActive(-1, now);
    assert.deepStrictEqual([g.position.x, g.position.z], [3, 6], 'reset memulangkan pemandu');
    w.dispose();
  } finally { global.document = before; }
});

test('pemandu mengucapkan gelembungnya sambil mulutnya bergerak', () => {
  const T = require('../lib/three.min.js'), K = require('../kelas3d.js'), B = require('../bicara.js');
  require('../avatar.js');
  const before = global.document, { crowd } = window.DDAvatar, saved = window.DDBicara;
  global.document = fakeDocument().document;
  const mouth = [];
  window.DDBicara = B;
  window.DDAvatar.crowd = (...a) => { const c = crowd(...a); return { ...c, talk: (v) => mouth.push(v) }; };
  try {
    const w = K.build(T, DSL.run("pemandu({x:0,z:0}).bicara('Selamat datang');"));
    w.tick(1);
    assert.ok(mouth.every((v) => !v), 'pratinjau editor diam');
    w.tick(1.05, { x: 0, z: 3 }); w.tick(1.15, { x: 0, z: 3 });
    assert.ok(mouth.at(-1) && mouth.at(-1).open > 0);
    w.tick(30, { x: 0, z: 3 });
    assert.strictEqual(mouth.at(-1), null);
    w.dispose();
  } finally { global.document = before; window.DDAvatar.crowd = crowd; window.DDBicara = saved; }
});

test('pemandu ikut teleport: saat diklik lompat, saat stasiun diaktifkan, dan pulang saat reset', () => {
  const T = require('../lib/three.min.js'), K = require('../kelas3d.js');
  require('../avatar.js');
  const before = global.document;
  global.document = fakeDocument().document;
  try {
    const desc = DSL.run("stasiun('A',{x:0,z:0}); stasiun('B',{x:10,z:10}); pemandu({x:5,z:5}).klik('B'); pemandu({x:-5,z:5}).bicara('hai',{saat:'B'}); kotak(1,1,1,{x:3}).klik('B');");
    const w = K.build(T, desc), at = (i) => [+w.objs[i].g.position.x.toFixed(2), +w.objs[i].g.position.z.toFixed(2)];
    assert.strictEqual(w.click(2), 1);
    assert.deepStrictEqual(at(2), [3, 0], 'benda biasa tidak ikut');
    assert.strictEqual(w.click(0), 1);
    w.setActive(1, 1);
    assert.strictEqual(at(0)[1], 8.2);
    assert.strictEqual(at(1)[1], 8.2);
    assert.ok(Math.abs(at(0)[0] - at(1)[0]) > 1, 'tidak bertumpuk');
    const spot = at(0);
    w.setActive(1, 2);
    assert.deepStrictEqual(at(0), spot, 'stasiun yang sama tidak memindahkan lagi');
    w.setActive(-1, 3);
    assert.deepStrictEqual([at(0), at(1)], [[5, 5], [-5, 5]]);
    w.dispose();
  } finally { global.document = before; }
});

// kanvas tiruan: cukup mencatat panggilan gambar
function fakeDocument() {
  const calls = [];
  const ctx = () => new Proxy({ measureText: (t) => ({ width: String(t).length * 10 }) }, { get: (o, k) => (k in o ? o[k] : (...a) => calls.push([k, ...a])), set: (o, k, v) => { o[k] = v; calls.push(['=' + String(k), v]); return true; } });
  return { calls, document: { createElement: () => { const c = ctx(); return { getContext: () => c }; } } };
}

test('lukisan: goresan tersimpan ringkas, dibaca kembali, dan data rusak ditolak', () => {
  const P = require('../kelaspaint.js');
  const s = P.encode([{ t: 'k', c: '#FF0000', s: 6, p: [[0, 0], [0.5, 1]] }, { t: 'i', c: '#00ff00', s: 1, p: [[0.1, 0.2], [0.3, 0.2], [0.2, 0.4]] }]);
  const ops = P.decode(s);
  assert.strictEqual(ops.length, 2);
  assert.strictEqual(ops[0].c, '#ff0000');
  assert.ok(Math.abs(ops[0].p[1][0] - 0.5) < 0.001 && ops[0].p[1][1] === 1);
  assert.deepStrictEqual(P.decode('k123456:6:abc'), []);
  assert.deepStrictEqual(P.unwrap([[0.98, 0], [0.02, 0]], 0).map((x) => Math.round(x * 100)), [98, 102], 'goresan menyeberangi sambungan tanpa memutar balik');
  const earth = P.earth();
  assert.ok(P.valid(earth) && earth.length < 2000);
});

test('lukisan: skrip -> editor -> desc membawa opsi lukis', () => {
  const OB = require('../kelasobj.js'), P = require('../kelaspaint.js');
  const lk = P.encode([{ t: 'k', c: '#ff0000', s: 6, p: [[0.2, 0.3]] }]);
  const data = { objs: [{ k: 'bola', lukis: lk }, { k: 'bola', lukis: 'bumi' }, { k: 'teks', lukis: lk }, { k: 'kotak', lukis: '*/ alert(1)' }], stations: [] };
  const r = DSL.run(OB.gen(data));
  assert.strictEqual(r.models[r.objs[0].m].nodes[0].lk, lk);
  assert.strictEqual(r.models[r.objs[1].m].nodes[0].lk, 'bumi');
  assert.strictEqual(r.models[r.objs[2].m].nodes[0].lk, undefined);
  assert.strictEqual(r.models[r.objs[3].m].nodes[0].lk, undefined);
  assert.strictEqual(OB.toDesc(data).models.o0.nodes[0].lk, lk);
  assert.strictEqual(DSL.clean({ models: { m: { nodes: [{ k: 'box', a: [1, 1, 1], lk: 'x<y' }] } }, objs: [] }).models.m.nodes[0].lk, undefined);
});

test('lukisan terpasang di semua bentuk; salinan yang sama berbagi kanvas', () => {
  const T = require('../lib/three.min.js'), OB = require('../kelasobj.js'), P = require('../kelaspaint.js'), C = require('../kelasclay.js');
  const fake = fakeDocument(), had = globalThis.document, win = globalThis.window;
  globalThis.document = fake.document; win.DDKelasPaint = P; win.DDKelasClay = C;
  try {
    const kinds = ['bola', 'tanah', 'kotak', 'silinder', 'kerucut', 'donat', 'bidang'];
    const w = K3.build(T, OB.toDesc({ objs: kinds.map((k) => ({ k, lukis: 'bumi' })).concat({ k: 'bola', warna: '#000000', lukis: 'bumi' }), stations: [] }));
    const meshes = w.objs.map((o) => o.g.children[0]);
    meshes.forEach((m, i) => assert.ok(m.material.map && m.geometry.attributes.uv, 'objek ' + i));
    assert.notStrictEqual(meshes[7].material, meshes[0].material, 'warna dasar beda = kanvas beda');
    const twin = K3.build(T, DSL.run("model('b', (m) => m.bola(1, { lukis: 'bumi' })); taruh('b'); taruh('b');"));
    assert.strictEqual(twin.objs[0].g.children[0].material, twin.objs[1].g.children[0].material);

    // tanah liat yang dilukis tetap bisa dipahat
    const clay = meshes[1].geometry, before = clay.attributes.position.array.slice(), f = C.decode('');
    C.stroke(f, [0, 1, 0], 'tarik', 0.5, 1, false);
    C.fill(clay, 0.5, f);
    assert.notDeepStrictEqual(clay.attributes.position.array, before);
    assert.ok(Math.max(...clay.attributes.uv.array) < 1.6, 'UV sambungan tidak melintang ke seluruh tekstur');

    // sisi kotak punya petak UV sendiri dan goresan diklip di petaknya
    const uv = meshes[2].geometry.attributes.uv, idx = meshes[2].geometry.index, g0 = meshes[2].geometry.groups[0];
    for (let i = g0.start; i < g0.start + g0.count; i++) assert.ok(uv.getX(idx.getX(i)) <= 1 / 3 + 1e-6 && uv.getY(idx.getX(i)) >= 0.5 - 1e-6);
    fake.calls.length = 0;
    P.draw(fake.document.createElement().getContext(), [{ t: 'k', c: '#000000', s: 6, p: [[0.1, 0.1]] }], '#ffffff', 'box');
    assert.ok(fake.calls.some((c) => c[0] === 'clip'));
    w.dispose(); twin.dispose();
  } finally { globalThis.document = had; delete win.DDKelasPaint; delete win.DDKelasClay; }
});


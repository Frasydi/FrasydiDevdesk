const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');

// mode bangun arena hanya ada di peramban: beri DOM tiruan secukupnya
function loadBuilder() {
  const nodes = [];
  const node = () => {
    const on = new Set(), n = {
      children: [], listeners: {}, textContent: '', disabled: false,
      classList: { add: (c) => on.add(c), remove: (c) => on.delete(c), toggle: (c, v) => (v ? on.add(c) : on.delete(c)), contains: (c) => on.has(c) },
      append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); }, replaceChildren(...c) { this.children = c; },
      addEventListener(type, fn) { this.listeners[type] = fn; }, blur() {},
    };
    nodes.push(n); return n;
  };
  global.window = { DDParty: require('../party.js') };
  global.document = { createElement: node, body: node(), activeElement: { tagName: 'BODY' } };
  global.addEventListener = () => {};
  const file = require.resolve('../rc.js');
  delete require.cache[file];
  require(file);
  const rc = global.window.DDRc;
  rc.nodes = nodes;
  return rc;
}
// tombol panel dicari dari tulisannya
const button = (rc, text) => rc.nodes.find((n) => n.listeners.click && n.children.includes(text));

test('panel katalog: pilih potongan bergambar, taruh di titik kursor, hapus, dan Build', () => {
  const rc = loadBuilder(), scene = new T.Scene(), player = { x: 0, z: 0, yaw: 0, pitch: -0.5, fy: 0, ey: 1.6 };
  let saved = null, spot = null, freed = 0, drawn = 0;
  rc.init({ T, scene, player, canPlace: () => true, note() {}, save: (ent, track) => { saved = track; }, cursor: () => spot, free: () => freed++, icon: () => { drawn++; return 'data:x'; } });
  rc.builder.start({ id: 'pos', g: { parent: scene } });
  assert.strictEqual(freed, 1, 'kursor dibebaskan');
  assert.strictEqual(drawn, rc.PIECES.length + 2, 'tiap potongan, jalur cabang, dan lebar ruas punya gambar');
  const press = (text) => { button(rc, text).listeners.click(); rc.builder.update(); };
  const place = (x, z) => { spot = [x, z]; rc.builder.update(); rc.builder.click(); };
  for (const [x, z] of [[-2, 8], [2, 8], [2, 12], [-2, 12]]) place(x, z);
  press('Kerucut'); place(0, 10); place(1, 10);
  press('Hapus'); place(1, 10);
  assert.ok(button(rc, 'Hapus').classList.contains('on'));
  press('Build (Enter)');
  assert.deepStrictEqual(saved.pts, [[-2, 8], [2, 8], [2, 12], [-2, 12]]);
  assert.deepStrictEqual(saved.cones, [[0, 10]]);
});

test('jalur cabang digambar dari jalan utama ke jalan utama, lebarnya diatur per ruas', () => {
  const rc = loadBuilder(), scene = new T.Scene(), player = { x: 0, z: 0, yaw: 0, pitch: -0.5, fy: 0, ey: 1.6 };
  let saved = null, spot = null;
  rc.init({ T, scene, player, canPlace: () => true, note() {}, save: (ent, track) => { saved = track; }, cursor: () => spot });
  rc.builder.start({ id: 'pos', g: { parent: scene } });
  const press = (text) => { button(rc, text).listeners.click(); rc.builder.update(); };
  const place = (x, z) => { spot = [x, z]; rc.builder.update(); rc.builder.click(); };
  const square = [[-4, 8], [4, 8], [4, 16], [-4, 16]];
  for (const [x, z] of square) place(x, z);
  const main = rc.pathOf(square, rc.W, false), at = (i) => [main[i][0], main[i][1]];
  press('Jalur cabang');
  place(...at(Math.round(main.length * 0.1)));
  place(0, 12);
  place(...at(Math.round(main.length * 0.4)));
  rc.builder.update();
  press('Lebar ruas');
  place(...at(Math.round(main.length * 0.04)));
  place(0, 12);
  press('Build (Enter)');
  assert.strictEqual(saved.roads.length, 1);
  assert.strictEqual(saved.roads[0].pts.length, 3);
  assert.deepStrictEqual(saved.pts.map((q) => q[3] > rc.W), [true, false, false, false], 'hanya ruas yang diklik');
  assert.strictEqual(saved.roads[0].pts.filter((q) => q[3] > rc.W).length, 1);
});

test('blueprint: rancangan dan benda yang dipegang tampil sebagai hologram 3D', () => {
  const rc = loadBuilder(), scene = new T.Scene(), player = { x: 0, z: 0, yaw: 0, pitch: -0.5, fy: 0, ey: 1.6 };
  let spot = null;
  rc.init({ T, scene, player, canPlace: () => true, cursor: () => spot });
  rc.builder.start({ id: 'pos', g: { parent: scene } });
  const meshes = () => { const out = []; scene.traverse((o) => { if (o.isMesh && o.material.isMeshBasicMaterial) out.push(o); }); return out; };
  const aim = (x, z) => { spot = [x, z]; rc.builder.update(); };
  for (const [x, z] of [[-2, 8], [2, 8], [2, 12]]) { aim(x, z); rc.builder.click(); }
  aim(-2, 12);
  // jalan rancangan (BufferGeometry berindeks) dan jalan calon titik sama-sama ada
  const roads = () => meshes().filter((m) => m.geometry.type === 'BufferGeometry' && m.geometry.index);
  assert.strictEqual(roads().length, 2);
  assert.ok(meshes().every((m) => m.material.transparent));
  assert.ok(meshes().filter((m) => !m.isInstancedMesh && m.geometry.type !== 'PlaneGeometry').every((m) => m.children.some((c) => c.isLineSegments)));
  rc.builder.key({ key: '5' });
  rc.builder.update();
  assert.strictEqual(roads().length, 1, 'alat selain titik hanya menampilkan bendanya');
  rc.builder.stop();
  assert.strictEqual(scene.children.length, 0);
});

test('blueprint: C menaikkan jalan jadi layang dengan pagar dan tiang, dan tingginya ikut tersimpan', () => {
  const rc = loadBuilder(), scene = new T.Scene(), player = { x: 0, z: 0, yaw: 0, pitch: -0.5, fy: 0, ey: 1.6 };
  let saved = null, spot = null;
  rc.init({ T, scene, player, canPlace: () => true, note() {}, save: (ent, track) => { saved = track; }, cursor: () => spot });
  rc.builder.start({ id: 'pos', g: { parent: scene } });
  const aim = (x, z) => { spot = [x, z]; rc.builder.update(); };
  const press = (key, shiftKey = false) => { rc.builder.key({ key, shiftKey }); rc.builder.update(); };
  for (const [x, z] of [[-2, 8], [2, 8], [2, 12], [-2, 12]]) { aim(x, z); rc.builder.click(); }
  press('C', true); press('C', true);
  const posts = [];
  scene.traverse((o) => { if (o.isInstancedMesh && o.geometry.type === 'CylinderGeometry' && o.count) posts.push(o); });
  assert.ok(posts.length, 'jalan layang punya tiang');
  press('z'); // membidik titik terakhir: hanya titik itu yang turun
  rc.builder.build();
  assert.deepStrictEqual(saved.pts.map((q) => q[2]), [0.5, 0.5, 0.5, 0.25]);
});

test('blueprint: celah lompat hanya bisa ditaruh di jalan dan memotong jalannya', () => {
  const rc = loadBuilder(), scene = new T.Scene(), player = { x: 0, z: 0, yaw: 0, pitch: -0.5, fy: 0, ey: 1.6 };
  let saved = null, spot = null;
  rc.init({ T, scene, player, canPlace: () => true, note() {}, save: (ent, track) => { saved = track; }, cursor: () => spot });
  rc.builder.start({ id: 'pos', g: { parent: scene } });
  const place = (x, z) => { spot = [x, z]; rc.builder.update(); rc.builder.click(); rc.builder.update(); };
  const road = () => { let m = null; scene.traverse((o) => { if (!m && o.isMesh && o.geometry.index && o.geometry.type === 'BufferGeometry') m = o; }); return m.geometry.index.count; };
  rc.builder.key({ key: 'v' });
  for (const [x, z] of [[-4, 8], [-1, 8], [2, 8], [5, 8]]) place(x, z);
  rc.builder.pick(rc.PIECES.findIndex(([key]) => key === 'gaps'));
  const whole = road();
  place(0, 10);
  assert.strictEqual(road(), whole, 'di luar jalan ditolak');
  place(0, 8.1);
  assert.ok(road() < whole);
  const narrow = road();
  spot = [0, 8];
  rc.builder.update();
  rc.builder.key({ key: 'e' }); rc.builder.key({ key: 'e' }); rc.builder.update();
  assert.ok(road() < narrow, 'celah yang dibidik jadi lebih lebar');
  rc.builder.build();
  assert.strictEqual(saved.gaps.length, 1);
  assert.strictEqual(saved.gaps[0][2], 4);
  assert.ok(Math.abs(saved.gaps[0][1] - 8) < 0.05, 'menempel ke tengah jalan');
});

test('kamera melayang: di atas arena, digeser WASD, diputar, di-zoom, dan lepas saat selesai', () => {
  const rc = loadBuilder(), scene = new T.Scene(), player = { x: 0, z: 0, yaw: 0, pitch: 0, fy: 0, ey: 1.6 };
  rc.init({ T, scene, player, canPlace: () => true, note() {} });
  assert.strictEqual(rc.builder.fly(0.1, new Set()), null);
  rc.builder.start({ id: 'pos', g: { parent: scene }, c: { pts: [[-2, 8], [2, 8], [2, 12], [-2, 12]] } });
  const view = (...keys) => rc.builder.fly(0.1, new Set(keys));
  const first = view();
  assert.deepStrictEqual(first.look, [0, 0, 10], 'membidik tengah arena');
  assert.ok(first.pos[1] > 3);
  assert.ok(view('w').look[2] < 10);
  assert.ok(view('d').look[0] > 0);
  rc.builder.zoom(-400);
  assert.ok(view().pos[1] < first.pos[1], 'zoom mendekat');
  rc.builder.orbit(100, 0);
  const turned = view();
  assert.ok(Math.abs(turned.pos[0] - turned.look[0]) > 1, 'memutar mengelilingi titik pandang');
  rc.builder.stop();
  assert.strictEqual(view(), null);
  assert.deepStrictEqual([player.x, player.z, player.yaw], [0, 0, 0]);
});

test('blueprint: V memilih sprint, L mengatur lap, dan keduanya ikut tersimpan', () => {
  const rc = loadBuilder(), scene = new T.Scene(), player = { x: 0, z: 0, yaw: 0, pitch: -0.5, fy: 0, ey: 1.6 };
  let saved = null, spot = null;
  rc.init({ T, scene, player, canPlace: () => true, note() {}, save: (ent, track) => { saved = track; }, cursor: () => spot });
  rc.builder.start({ id: 'pos', g: { parent: scene } });
  const press = (key, shiftKey = false) => { rc.builder.key({ key, shiftKey }); rc.builder.update(); };
  press('l'); press('l'); press('L', true); press('v');
  for (const [x, z] of [[-2, 8], [2, 8], [2, 12], [-2, 12]]) { spot = [x, z]; rc.builder.update(); rc.builder.click(); }
  rc.builder.update();
  rc.builder.build();
  assert.deepStrictEqual([saved.sprint, saved.laps, saved.pts.length], [true, 4, 4]);
});

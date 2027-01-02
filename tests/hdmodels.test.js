const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../lib/three.min.js');
const Geo = require('../hdgeo.js');
const HD = require('../hdmodels.js');
const Perf = require('../perf.js');

const box = (o) => new T.Box3().setFromObject(o);
const triangles = (o) => {
  let n = 0;
  o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  return n;
};
const finite = (o) => o.traverse((m) => {
  if (m.isMesh) assert.ok(Array.from(m.geometry.attributes.position.array).every(Number.isFinite), 'posisi harus berhingga');
});
function hd(fn) {
  const restore = Geo.install(T);
  try { fn(); } finally { restore(); }
}

test('hdgeo: kotak kecil dibevel dengan ukuran & parameters tetap; kotak besar tidak berubah', () => {
  const plain = new T.BoxGeometry(0.8, 0.4, 0.6).attributes.position.count;
  hd(() => {
    const g = new T.BoxGeometry(0.8, 0.4, 0.6);
    assert.ok(g.attributes.position.count >= plain * 4);
    assert.deepStrictEqual([g.parameters.width, g.parameters.height, g.parameters.depth, g.parameters.widthSegments], [0.8, 0.4, 0.6, 1]);
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(new T.Vector3());
    assert.ok(Math.abs(size.x - 0.8) < 1e-5 && Math.abs(size.y - 0.4) < 1e-5 && Math.abs(size.z - 0.6) < 1e-5);
    const n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < n.count; i++) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-4);
    assert.ok(Array.from(uv.array).every((v) => v > -1e-6 && v < 1 + 1e-6));
    assert.strictEqual(g.clone().attributes.position.count, g.attributes.position.count);
    assert.strictEqual(new T.BoxGeometry(12, 3, 0.2).attributes.position.count, plain, 'dinding tetap tajam');
    assert.ok(new T.CylinderGeometry(0.2, 0.2, 0.5, 12).attributes.position.count > 200);
  });
  assert.strictEqual(new T.BoxGeometry(0.8, 0.4, 0.6).attributes.position.count, plain, 'restore');
});

test('hdgeo: hanya aktif bila gaya tersimpan HD', () => {
  assert.strictEqual(Geo.wanted({ getItem: () => '{"style":"hd"}' }), true);
  assert.strictEqual(Geo.wanted({ getItem: () => '{"style":"cartoon"}' }), false);
  assert.strictEqual(Geo.wanted({ getItem: () => null }), false);
});

test('scene: animasi aksi perabot & kamera duduk dijalankan tiap frame', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scene.js'), 'utf8');
  assert.match(src, /^\s+actCam\(dt\); seatCam\(dt\);/m);
});

test('setiap perabot di katalog punya model HD', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scene.js'), 'utf8');
  const literal = src.slice(src.indexOf('const FURN = {'), src.indexOf('function makeBowl'));
  const types = [...literal.matchAll(/^ {4}(\w+): \{ name: /gm), ...src.matchAll(/FURN\.(\w+) = /g)].map((m) => m[1]);
  assert.ok(types.length > 40, `${types.length} tipe terbaca`);
  const known = new Set([...HD.TYPES.build, ...HD.TYPES.decor, 'tvbesar', 'pintu', 'jendela_k', 'jendela_l', 'jendela_t']);
  assert.deepStrictEqual(types.filter((t) => !known.has(t)), []);
});

// [setengah lebar, setengah dalam] sesuai collider di scene.js
const FOOT = {
  meja: [1, 0.45], kopi: [0.6, 0.35], kursi: [0.4, 0.4], kursimakan: [0.3, 0.3], bangku: [0.25, 0.25], kursisantai: [0.45, 0.42],
  beanbag: [0.5, 0.5], sofa: [0.9, 0.4], rak: [0.6, 0.2], tanaman: [0.35, 0.35], karpet: [1.3, 0.9], mejamakan: [0.7, 0.4], kasur: [0.85, 1.05],
  lemari: [0.6, 0.275], nakas: [0.225, 0.2], tv: [0.65, 0.2], kulkas: [0.4, 0.36], kompor: [0.5, 0.32], bakcuci: [0.6, 0.32], toilet: [0.22, 0.35],
  shower: [0.45, 0.45], cuci: [0.28, 0.2], mesinkopi: [0.38, 0.32], galon: [0.22, 0.22], piano: [0.8, 0.66], arcade: [0.42, 0.4], jamfokus: [0.3, 0.22], cuaca: [0.32, 0.26],
};

test('model HD perabot: geometri valid, jauh lebih detail, dan muat di tapak collider', () => {
  assert.deepStrictEqual(HD.TYPES.build.filter((t) => !FOOT[t]), []);
  hd(() => {
    for (const type of HD.TYPES.build) {
      const g = HD.apply(T, type, new T.Group());
      finite(g);
      assert.ok(triangles(g) > 300, `${type}: ${triangles(g)} segitiga`);
      const b = box(g), [hw, hdp] = FOOT[type];
      assert.ok(Math.max(-b.min.x, b.max.x) <= hw + 0.12, `${type} lebar ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}`);
      assert.ok(Math.max(-b.min.z, b.max.z) <= hdp + 0.12, `${type} dalam ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)}`);
      assert.ok(b.min.y > -0.05, `${type} menembus lantai: ${b.min.y}`);
    }
  });
});

test('tambahan HD benda bawaan tetap menempel walau bendanya sudah diposisikan', () => {
  hd(() => {
    const g = new T.Group(); g.position.set(7.96, 3.1, 10.75); g.rotation.y = -Math.PI / 2;
    g.add(new T.Mesh(new T.BoxGeometry(2.4, 1.7, 0.05), new T.MeshStandardMaterial()));
    HD.fixed(T, 'nav', g);
    const b = box(g), size = b.getSize(new T.Vector3());
    assert.ok(b.getCenter(new T.Vector3()).distanceTo(g.position) < 0.1 && size.z < 2.6 && size.y < 1.9, `${size.y} x ${size.z}`);
    assert.deepStrictEqual(g.position.toArray(), [7.96, 3.1, 10.75]);
  });
});

test('tambahan HD untuk benda interaktif, objek ruangan, bukaan, dan halaman bisa dibangun lalu di-bake', () => {
  hd(() => {
    const groups = [];
    const make = (fn) => { const g = new T.Group(); fn(g); finite(g); groups.push(g); return g; };
    // decor hanya menambah detail pada model asli: pakai badan pengganti sebagai model asli
    const base = () => { const m = new T.Mesh(new T.BoxGeometry(0.6, 0.5, 0.6), new T.MeshStandardMaterial()); m.position.y = 0.25; return m; };
    for (const type of HD.TYPES.decor) {
      const g = make((o) => { o.add(base()); HD.apply(T, type, o, {}); });
      assert.ok(g.children.length > 1, `${type} tidak menambah detail`);
    }
    for (const id of HD.TYPES.fixed) make((g) => { g.add(base()); HD.fixed(T, id, g); });
    assert.ok(HD.TYPES.fixed.includes('spotify') && HD.TYPES.fixed.includes('decor'));
    make((g) => HD.desk(T, g));
    for (const door of [true, false]) assert.ok(triangles(make((g) => HD.opening(T, g, 1.4, 2.4, door))) > 100);
    make((g) => HD.yard.bigTree(T, g, 1, new T.MeshStandardMaterial(), new T.MeshStandardMaterial()));
    for (const horiz of [true, false]) {
      const b = box(make((g) => HD.yard.fence(T, g, horiz, -4, 4, 10, new T.MeshStandardMaterial(), new T.MeshStandardMaterial())));
      assert.ok(Math.abs((horiz ? b.min.z + b.max.z : b.min.x + b.max.x) / 2 - 10) < 0.01);
    }
    for (const name of ['crown', 'trunk', 'carBody', 'carCabin', 'wheels', 'bush', 'petals', 'pollen', 'stem', 'rock']) {
      const geo = HD.yard[name](T);
      assert.ok(geo.attributes.position.count > 100 && Array.from(geo.attributes.position.array).every(Number.isFinite), name);
    }
    assert.ok(HD.yard.windowTrim(T, 1.5).attributes.position.count > 0);
    for (const g of groups) finite(Perf.bake(T, g));
  });
});

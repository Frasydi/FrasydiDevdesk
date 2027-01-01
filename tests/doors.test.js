const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const Perf = require('../perf.js');
const Doors = require('../doors.js');

const make = (id, w = 1.4) => Doors.build(T, new T.Group(), id, w, 2.4);
const bounds = (leaves) => {
  const box = new T.Box3();
  leaves.forEach((l) => { l.o.updateWorldMatrix(true, true); box.union(new T.Box3().setFromObject(l.o)); });
  return box;
};

test('tiap model pintu menutup lubang, lalu membukanya ke sisi dalam atau samping', () => {
  for (const [id, , w] of Doors.STYLES) {
    const g = make(id, w), { leaves } = g.userData;
    Perf.bake(T, g);
    const shut = bounds(leaves);
    assert.ok(shut.max.x - shut.min.x > w - 0.25, id + ' selebar lubang');
    Doors.pose(leaves, 1);
    const open = bounds(leaves);
    const slid = open.max.x < 0;
    const swung = open.max.z > shut.max.z + 0.3 && open.min.z > -0.15;
    assert.ok(slid || swung, id + ' tidak membuka');
    Doors.pose(leaves, 0);
    assert.ok(bounds(leaves).min.distanceTo(shut.min) < 1e-6, id + ' kembali tertutup');
  }
});

test('rumah bawaan memakai model berbeda tiap pintu; pilihan tertentu menyeragamkan', () => {
  const keys = ['depan', 'r1', 'r2', 'r3', 'r4'];
  assert.strictEqual(new Set(keys.map((k) => Doors.pick(Doors.MIXED, k))).size, keys.length);
  assert.strictEqual(Doors.pick(undefined, 'r9'), 'kayu');
  assert.deepStrictEqual(keys.map((k) => Doors.pick('shoji', k)), keys.map(() => 'shoji'));
});

test('model tak dikenal jadi pintu kayu; hanya pintu kayu yang punya hinge untuk panel HD', () => {
  assert.strictEqual(Doors.norm('<x>'), 'kayu');
  assert.ok(make('ngawur').userData.hinge);
  for (const [id] of Doors.STYLES.slice(1)) assert.strictEqual(make(id).userData.hinge, undefined, id);
});

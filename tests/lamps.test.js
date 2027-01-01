const test = require('node:test');
const assert = require('node:assert');
const L = require('../lamps.js');

const rooms = [
  { id: 'r0', main: true, x0: -8, x1: 8, z0: -6, z1: 6 },
  { id: 'r1', x0: -14, x1: -8, z0: -6, z1: 0 },
  { id: 'r5', open: true, x0: -8, x1: 0, z0: 6, z1: 9.5 },
];

test('migrasi memberi lampu ke tiap ruangan beratap sekali saja', () => {
  const add = L.addDefaults([], rooms);
  const lamps = add.map((a) => ({ x: a.p[0], z: a.p[1] }));
  assert.ok(L.lit(rooms[0], lamps) && L.lit(rooms[1], lamps));
  assert.ok(!L.lit(rooms[2], lamps), 'teras terbuka tidak diberi lampu');
  const n = add.length;
  assert.strictEqual(L.addDefaults(add, rooms).length, n);
});

test('ruangan yang sudah punya lampu tidak ditambah lampu plafon', () => {
  const add = L.addDefaults([{ id: 'x', type: 'lampulantai', p: [-11, -3, 0, 0] }], rooms);
  assert.ok(!add.some((a) => a.id === 'w0lampu-r1'));
});

test('hanya ruangan tanpa lampu yang digelapkan', () => {
  assert.strictEqual(L.ambient(false, false).light, 1);
  assert.ok(L.ambient(true, false).light < L.ambient(true, true).light);
  assert.ok(L.ambient(true, false).exposure < 1);
});

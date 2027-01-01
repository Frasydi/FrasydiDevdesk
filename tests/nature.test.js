const test = require('node:test');
const assert = require('node:assert');
const N = require('../nature.js');

const SEC = 1000;

test('mancing: ikan menggigit setelah menunggu, lepas kalau terlambat', () => {
  const s = N.newCast(() => 0);
  assert.strictEqual(N.stepCast(s, 1), null);
  assert.strictEqual(N.stepCast(s, 1.1), 'bite');
  assert.strictEqual(N.stepCast(s, 2), 'gone');
});

test('mancing: catatan menyimpan rekor dan 5 warna terakhir', () => {
  let log = { total: 0, species: {}, recent: [] };
  for (const kg of [2, 1, 3, 1, 1, 1]) log = N.record(log, { id: 'nila', color: '#fff', kg });
  assert.strictEqual(log.total, 6);
  assert.deepStrictEqual(log.species.nila, { n: 6, best: 3 });
  assert.strictEqual(log.recent.length, 5);
});

test('kebun: tanam, siram, tumbuh, panen, lalu bibit berikutnya', () => {
  let [s] = N.tend(undefined, 0);
  assert.strictEqual(N.plantState(s), 'dry');
  [s] = N.tend(s, SEC);
  assert.strictEqual(N.plantState(s), 'growing');
  assert.strictEqual(N.advance(s, 1000 * SEC).g, N.WATER, 'tidak tumbuh setelah air habis');
  [s] = N.tend(s, 301 * SEC);
  s = N.advance(s, 601 * SEC);
  assert.strictEqual(N.plantState(s), 'ripe');
  const [after, , got] = N.tend(s, 602 * SEC);
  assert.strictEqual(got, 'tomat');
  assert.strictEqual(N.tend(after, 603 * SEC)[0].p, 'wortel');
});

test('kebun: lama kering jadi layu, data rusak dianggap petak kosong', () => {
  const [s] = N.tend(undefined, 0);
  assert.strictEqual(N.plantState(N.advance(s, N.WILT * SEC)), 'dead');
  const bad = N.advance({ p: '__proto__', g: Infinity, n: -3 }, 0);
  assert.strictEqual(N.plantState(bad), 'empty');
  assert.strictEqual(N.hintOf(bad), 'Tanam Tomat');
});

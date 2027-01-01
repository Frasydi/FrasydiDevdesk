const test = require('node:test');
const assert = require('node:assert');
const D = require('../dishes.js');

test('piring: ditaruh, diambil, dimakan bertahap, lalu dicuci', () => {
  const s = D.create();
  const a = s.serve('masak', { hunger: 1 }), b = s.serve('kopi', { energy: 0.4 });
  assert.strictEqual(s.held, a);
  assert.ok(s.place(0, 0.8, 0));
  assert.strictEqual(s.held, b);
  assert.strictEqual(s.place(0.05, 0.8, 0), false, 'tidak boleh menumpuk');
  assert.ok(s.place(0.5, 0.8, 0));

  s.eat(a.id);
  assert.strictEqual(D.portions(a), 6, 'satu klik hanya satu suap');
  assert.deepStrictEqual(s.gain(a), { hunger: 1 / 7 });
  for (let i = 0; i < 5; i++) s.eat(a.id);
  assert.strictEqual(a.dirty, false);
  s.eat(a.id);
  assert.strictEqual(a.dirty, true, 'habis pada suapan ke-7');
  assert.strictEqual(s.eat(a.id), false);

  assert.strictEqual(s.wash(), 0, 'piring di meja tidak ikut tercuci');
  s.take(a.id);
  assert.strictEqual(s.wash(), 1);
  assert.deepStrictEqual(s.list, [b]);
});

test('ikan bakar: ukurannya tetap, dagingnya berkurang per suap sampai tinggal tulang', () => {
  const T = require('../lib/three.min.js');
  const count = (left, name) => D.build(T, { kind: 'bakar', left, dirty: left <= 0 }).children.filter((m) => m.name === name).length;
  assert.deepStrictEqual([1, 4 / 7, 1 / 7, 0].map((left) => count(left, 'flesh')), [7, 4, 1, 0]);
  assert.ok(count(0, 'bone') > 5 && count(0, 'bone') === count(1, 'bone'));
});

test('animasi: makanan terbawa dari piring ke mulut, cangkir terangkat lalu kembali', () => {
  const plate = [0, 0, -0.6], mouth = D.bitePose(1.6, plate).bowl;
  assert.strictEqual(D.bitePose(0.5, plate).food, false, 'sendok kosong sebelum menyendok');
  assert.ok(Math.abs(D.bitePose(D.BITE.take, plate).bowl[2] - plate[2]) < 0.05, 'menyendok di piring');
  assert.ok(D.bitePose(1.2, plate).food && mouth[2] > -0.3, 'makanan dibawa mendekati mulut');
  assert.strictEqual(D.bitePose(1.7, plate).food, false, 'habis disuap');
  assert.strictEqual(D.sipPose(0.2, plate).held, false);
  assert.ok(D.sipPose(D.SIP.take, plate).held && D.sipPose(D.SIP.take, plate).tilt > 0.5);
  assert.deepStrictEqual(D.sipPose(D.SIP.put, plate).cup, plate);
});

test('piring: meja hilang, rumah orang, dan simpan/muat', () => {
  const s = D.create();
  s.serve('sup', { hunger: 0.6 }); s.place(1, 0.8, 1);
  s.serve('jus', { hunger: 0.4 }); s.place(2, 0.8, 2, true);
  assert.strictEqual(s.save().length, 1, 'piring di rumah orang tidak disimpan');
  s.dropGuest();
  assert.strictEqual(s.list.length, 1);

  const again = D.create();
  again.load(JSON.parse(JSON.stringify(s.save())).concat({ kind: 'racun', fx: {} }, null));
  assert.strictEqual(again.list.length, 1);
  assert.strictEqual(again.unsupported(() => false), 1);
  assert.strictEqual(again.held.kind, 'sup');
});

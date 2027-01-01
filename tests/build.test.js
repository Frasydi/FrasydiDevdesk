const test = require('node:test');
const assert = require('node:assert');
const B = require('../build.js');

const home = { id: 'r0', name: 'Ruang tamu', x0: -8, x1: 8, z0: -6, z1: 6, h: 5 };

test('bidik tanah mengikuti pandangan atau jarak yang dikunci', () => {
  const low = B.aimPoint(0, 0, 1.7, 0, -Math.atan(1.7 / 5), null);
  assert.deepStrictEqual([low.x, low.z, Math.round(low.d)], [0, -5, 5]);
  assert.strictEqual(B.aimPoint(0, 0, 1.7, 0, 0.3, null).d, 8);
  assert.strictEqual(B.aimPoint(0, 0, 1.7, -Math.PI / 2, -1, 12).x, 12);
});

test('area bangun ditolak bila terlalu kecil, di luar lahan, atau bertumpuk', () => {
  assert.strictEqual(B.check({ x0: 8, x1: 14, z0: 0, z1: 5 }, [home]), '');
  assert.match(B.check({ x0: 8, x1: 10, z0: 0, z1: 5 }, [home]), /kecil/);
  assert.match(B.check({ x0: 20, x1: 27, z0: 0, z1: 5 }, [home]), /lahan/);
  assert.match(B.check({ x0: 6, x1: 12, z0: 0, z1: 5 }, [home]), /Ruang tamu/);
});

test('ruangan menempel mendapat pintu penghubung, yang terpisah menghadap pemain', () => {
  assert.deepStrictEqual(B.attach({ x0: 8, x1: 14, z0: 0, z1: 5 }, [home]), { a: 'r0', side: 'e', c: 2.5 });
  const free = { x0: 12, x1: 18, z0: 0, z1: 5 };
  assert.strictEqual(B.attach(free, [home]), null);
  assert.strictEqual(B.doorSide(free, 9, 2), 'w');
});

test('tangga rooftop: naik dari ujung bawah, jalan di atap, tidak bisa tembus dari samping', () => {
  const r = { id: 'a', x0: 12, x1: 18, z0: 0, z1: 6, h: 3, stairs: 'e' }, rooms = [r];
  const S = B.stairSpec(r), at = (u, d) => [18 + d, S.W.lo + u];
  assert.strictEqual(B.stairStep(null, ...at(1.6, 2), ...at(1.6, 0.8), rooms), null);
  assert.strictEqual(B.stairStep(null, ...at(-1, 3), ...at(-1, 2.8), rooms), undefined);
  assert.deepStrictEqual(B.stairStep(null, ...at(0.1, 0.8), ...at(0.3, 0.8), rooms), { up: 'a', y: 0.3 / S.run * S.top });
  assert.strictEqual(B.stairStep('a', ...at(1, 0.8), ...at(1, 1.6), rooms), null);
  assert.strictEqual(B.stairStep('a', ...at(S.run + 0.3, 0.8), ...at(S.run + 0.3, 0.2), rooms).y, S.top);
  assert.deepStrictEqual(B.stairStep('a', ...at(S.run + 0.3, -0.3), 15, 3, rooms), { up: 'a', y: S.top });
  assert.deepStrictEqual(B.stairStep('a', ...at(0.3, 0.8), ...at(0, 0.8), rooms), { up: null, y: 0 });
  assert.strictEqual(B.stairStep('a', 15, 3, 15, -0.2, rooms), null);
  // tangga yang muncul di tempat pemain berdiri tidak menjebaknya
  assert.strictEqual(B.stairStep(null, ...at(1.6, 0.8), ...at(1.6, 0.9), rooms), undefined);
});

test('sisi tangga menghindari pintu dan ruangan sebelah', () => {
  const r = { id: 'a', x0: 12, x1: 18, z0: 0, z1: 6, h: 3, door: { side: 'e', c: 3 } };
  assert.strictEqual(B.pickStairs(r, [r]), 'w');
  assert.strictEqual(B.pickStairs(r, [r, { id: 'b', x0: 8, x1: 12, z0: 0, z1: 6 }]), 's');
});

test('data atap dari rumah lain dinormalkan', () => {
  assert.deepStrictEqual(B.normRoof({ shape: 'x', pitch: 9, color: 'red', mat: 'emas', glass: 1 }), { shape: 'pelana', pitch: 1.6, color: 0x8a3b2e, mat: 'polos', glass: true });
});

test('tinggi ruangan dibatasi per jenis ruangan', () => {
  assert.strictEqual(B.clampH(2, false), 2.5);
  assert.strictEqual(B.clampH(2, true), 4);
  assert.strictEqual(B.clampH(5.3, false), 5.5);
  assert.strictEqual(B.clampH(40, true), 10);
});

test('animasi bangun berurutan: lantai, dinding, atap', () => {
  assert.deepStrictEqual(B.stage(0.8), { floor: 1, walls: 0, roof: 0, done: false });
  assert.strictEqual(B.stage(2).roof, 0);
  assert.strictEqual(B.stage(3.4).done, true);
});

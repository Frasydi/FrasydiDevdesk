const test = require('node:test');
const assert = require('node:assert');
const S = require('../sports.js');

const run = (g) => { for (let i = 0; i < 2000 && g.moving; i++) S.stepBilliard(g, 0.016); };
const only = (g, keep) => g.balls.forEach((b, i) => { if (!(i in keep)) b.in = true; else Object.assign(b, { x: keep[i][0], z: keep[i][1] }); });

test('pukulan pembuka menyebarkan bola tanpa keluar meja', () => {
  const g = S.newBilliard();
  assert.ok(S.shoot(g, 0, 1));
  assert.ok(!S.shoot(g, 0, 1), 'tidak bisa memukul saat bola masih bergerak');
  run(g);
  assert.strictEqual(g.moving, false);
  assert.ok(g.balls.every((b) => b.in || (Math.abs(b.x) <= S.B.hx && Math.abs(b.z) <= S.B.hz)));
});

test('bola masuk menentukan kelompok dan giliran tetap', () => {
  const g = S.newBilliard();
  g.potted = [3]; g.balls[3].in = true;
  S.resolveShot(g);
  assert.deepStrictEqual(g.group, ['solid', 'stripe']);
  assert.strictEqual(g.turn, 0);
  g.potted = []; S.resolveShot(g);
  assert.strictEqual(g.turn, 1);
});

test('bola putih masuk: dikembalikan dan giliran pindah', () => {
  const g = S.newBilliard();
  g.potted = [0]; g.balls[0].in = true;
  S.resolveShot(g);
  assert.strictEqual(g.balls[0].in, false);
  assert.strictEqual(g.turn, 1);
});

test('bola 8: menang hanya kalau bola sendiri sudah habis', () => {
  const early = S.newBilliard();
  early.potted = [8]; early.balls[8].in = true;
  S.resolveShot(early);
  assert.strictEqual(early.winner, 1);

  const done = S.newBilliard();
  done.group = ['solid', 'stripe'];
  done.balls.forEach((b, i) => { if (i >= 1 && i <= 8) b.in = true; });
  done.potted = [8];
  S.resolveShot(done);
  assert.strictEqual(done.winner, 0);
});

test('komputer memasukkan bola yang mudah', () => {
  const g = S.newBilliard();
  only(g, { 0: [0.3, 0], 1: [0.7, 0.28] });
  const s = S.cpuShot(g, () => 0.5);
  S.shoot(g, s.angle, s.power); run(g);
  assert.ok(g.potted.includes(1));
});

test('tenis meja: bet memantulkan bola, luput memberi angka', () => {
  const g = S.newPingpong();
  assert.ok(S.serve(g, () => 0.5));
  let event = null;
  for (let i = 0; i < 300 && event !== 'hit'; i++) event = S.stepPingpong(g, 0.016);
  assert.strictEqual(event, 'hit');
  assert.ok(g.vz > 0, 'dipantulkan balik ke server');
  g.px[0] = S.P.hx;
  for (let i = 0; i < 300 && g.live; i++) event = S.stepPingpong(g, 0.016);
  assert.strictEqual(event, 'point');
  assert.deepStrictEqual(g.score, [0, 1]);
});

test('tenis meja: menang di 11 dengan selisih 2', () => {
  const point = (score) => {
    const g = S.newPingpong();
    Object.assign(g, { score, live: true, z: -1.6, vz: -2, x: 0.5, px: [0, -0.5] });
    S.stepPingpong(g, 0.05);
    return g.winner;
  };
  assert.strictEqual(point([10, 10]), null);
  assert.strictEqual(point([11, 10]), 0);
});

test('kursi: pemain hanya bertindak pada gilirannya, kursi lepas saat keluar', () => {
  const t = S.newTable('biliar');
  assert.ok(!S.seatOp(t, 'x', 'X', { a: 'shot', angle: 0, power: 1 }));
  assert.ok(S.seatOp(t, 'a', 'A', { a: 'sit' }));
  assert.ok(S.seatOp(t, 'b', 'B', { a: 'sit' }));
  assert.ok(!S.seatOp(t, 'c', 'C', { a: 'sit' }));
  assert.ok(!S.seatOp(t, 'b', 'B', { a: 'shot', angle: 0, power: 1 }));
  assert.ok(!S.seatOp(t, 'a', 'A', { a: 'shot', angle: NaN, power: 1 }));
  assert.ok(S.seatOp(t, 'a', 'A', { a: 'shot', angle: 0, power: 1 }));
  assert.ok(S.seatOp(t, 'a', 'A', { a: 'leave' }));
  assert.deepStrictEqual(t.seats, [null, 'b']);
});

const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const R = require('../rc.js');

const ring = { pts: Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 4, Math.sin((i / 8) * Math.PI * 2) * 4]) };

test('lintasan: data rusak ditolak, kurva tertutup lewat semua titik', () => {
  assert.strictEqual(R.cleanTrack(null), null);
  assert.strictEqual(R.cleanTrack({ pts: [[0, 0], [1, 1], [NaN, 2], [2, 999]] }), null);
  const path = R.pathOf(ring.pts);
  ring.pts.forEach(([x, z]) => assert.ok(R.nearest(path, x, z).d < 0.01));
  assert.ok(Math.hypot(path[0][0] - path.at(-1)[0], path[0][1] - path.at(-1)[1]) < 0.3);
});

test('panah turbo searah lintasan di tempatnya ditaruh', () => {
  const path = R.pathOf([[0, 0], [10, 0], [10, 10], [0, 10]]);
  // panah model menghadap -z: putaran y membuatnya menunjuk (-sin, -cos)
  const dir = (x, z) => { const y = R.boostYaw(path, x, z); return [-Math.sin(y), -Math.cos(y)].map((v) => Math.round(v) + 0); };
  assert.deepStrictEqual(dir(5, -1), [1, 0]);
  assert.deepStrictEqual(dir(11, 5), [0, 1]);
  assert.deepStrictEqual(dir(5, 11), [-1, 0]);
});

test('mobil komputer menamatkan 3 lap', () => {
  const t = P.newTable('rc', ring);
  assert.ok(P.seatOp(t, 'me', 'Kamu', { a: 'sit' }));
  assert.ok(P.seatOp(t, 'me', 'Kamu', { a: 'start' }));
  assert.strictEqual(t.s.phase, 'count');
  const track = R.trackOf(ring), car = t.s.cars[1];
  t.s.phase = 'race';
  for (let i = 0; i < 3600 && !car.done; i++) { t.s.time += 1 / 60; R.stepCar(car, R.cpuInput(car, track, 0.9), track, 1 / 60); R.judge(t); }
  assert.ok(car.done);
  assert.strictEqual(t.s.winner, 1);
});

test('jalan pintas tidak menambah kemajuan', () => {
  const track = R.trackOf(ring), car = R.gridCar(track, 0), before = car.prog;
  Object.assign(car, { x: -4, z: 0 });
  for (let i = 0; i < 60; i++) R.stepCar(car, { throttle: 0, steer: 0 }, track, 1 / 60);
  assert.strictEqual(car.prog, before);
});

test('posisi tamu hanya diterima selagi balapan yang sama', () => {
  const t = P.newTable('rc', ring), pos = { a: 'pos', x: 1, z: 2, a2: 0, v: 99, prog: 5 };
  P.seatOp(t, 'g', 'G', { a: 'sit' });
  assert.ok(!P.seatOp(t, 'g', 'G', { ...pos, round: 0 }), 'belum mulai');
  P.seatOp(t, 'g', 'G', { a: 'start' }); t.s.phase = 'race';
  assert.ok(!P.seatOp(t, 'g', 'G', { ...pos, round: 0 }), 'ronde lama');
  assert.ok(P.seatOp(t, 'g', 'G', { ...pos, round: t.s.round }));
  assert.strictEqual(t.s.cars[0].v, 4);
  assert.ok(!P.seatOp(t, 'g', 'G', { ...pos, x: Infinity, round: t.s.round }));
});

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

test('arena: data lama tetap terbaca, potongan baru dan lebar jalan dibersihkan', () => {
  const old = R.cleanTrack({ ...ring, cones: [[1, 1]], boosts: [] });
  assert.strictEqual(old.width, R.W);
  assert.deepStrictEqual(old.walls, []);
  const next = R.cleanTrack({ ...ring, width: 9, walls: [[1, 2, 'x'], [1, 2, 0.5], [NaN, 0, 0]] });
  assert.strictEqual(next.width, R.W);
  assert.deepStrictEqual(next.walls, [[1, 2, 0], [1, 2, 0.5]]);
});

test('penyusun: titik di atas jalan disisipkan, potongan terdekat bisa dihapus, template sah', () => {
  const sq = [[0, 0], [4, 0], [4, 4], [0, 4]];
  assert.strictEqual(R.insertIndex(sq, 4.1, 2, 0.7), 2);
  assert.strictEqual(R.insertIndex(sq, 8, 8, 0.7), 4);
  const data = { ...R.cleanTrack({ pts: sq, cones: [[1, 0.1]] }) };
  assert.strictEqual(R.removeNearest(data, 1, 0), 'cones');
  assert.strictEqual(R.removeNearest(data, 2, 2), null);
  assert.strictEqual(data.pts.length, 4);
  for (let i = 0; i < 3; i++) assert.ok(R.cleanTrack({ pts: R.shapePts(i, 1, 1) }));
});

const raceWith = (extra) => {
  const ctx = { ...ring, ...extra }, t = P.newTable('rc', ctx);
  P.seatOp(t, 'me', 'Kamu', { a: 'sit' });
  P.seatOp(t, 'me', 'Kamu', { a: 'go' });
  assert.strictEqual(t.s.phase, 'count', 'Spasi memulai balapan');
  t.s.phase = 'race';
  return { t, track: R.trackOf(ctx), car: t.s.cars[0] };
};
const idle = { throttle: 0, steer: 0 };

test('kotak memberi senjata; rudal membuat lawan berputar, perisai menahannya', () => {
  const { t, track, car } = raceWith({ boxes: [[4, 0]] }), s = t.s, foe = s.cars[1];
  Object.assign(car, { x: 4, z: 0, a: Math.PI / 2 });
  R.stepWeapons(s, track, 0.01, t.seats, () => 0);
  assert.strictEqual(car.item, 'rudal-api');
  car.item = 'rudal-bom';
  s.cars.forEach((c, i) => { if (i > 1) Object.assign(c, { x: -20, z: -20 }); });
  Object.assign(foe, { x: 4, z: 1 });
  assert.ok(P.seatOp(t, 'me', 'Kamu', { a: 'go' }));
  assert.strictEqual(car.item, null);
  for (let i = 0; i < 40; i++) R.stepWeapons(s, track, 1 / 60, t.seats);
  assert.strictEqual(s.shots.length, 0);
  R.stepCar(foe, { throttle: 1, steer: 0 }, track, 1 / 60);
  assert.ok(foe.spin > 1 && foe.v === 0);
  Object.assign(foe, { spin: 0, shield: 5, x: 4, z: 1 });
  Object.assign(car, { item: 'rudal-bom' });
  R.fire(s, 0);
  for (let i = 0; i < 40; i++) R.stepWeapons(s, track, 1 / 60, t.seats);
  assert.strictEqual(foe.shield, 0);
  R.stepCar(foe, idle, track, 1 / 60);
  assert.strictEqual(foe.spin, 0);
  assert.ok(R.valid(JSON.parse(JSON.stringify(s))));
});

test('ramp melompati oli; tanpa lompat mobil selip; tembok tidak bisa ditembus', () => {
  const { track } = raceWith({ oils: [[4, 0]], walls: [[0, 2, 0]], ramps: [[-4, 0]] });
  const car = { x: 4, z: 0, a: 0, v: 2, prog: 0 };
  R.stepCar(car, idle, track, 1 / 60);
  assert.ok(car.spin > 0);
  const jump = { x: -4, z: 0, a: 0, v: 2, prog: 0 };
  R.stepCar(jump, idle, track, 1 / 60);
  assert.ok(jump.air > 0);
  Object.assign(jump, { x: 4, z: 0 });
  R.stepCar(jump, idle, track, 1 / 60);
  assert.ok(!jump.spin);
  const bump = { x: 0, z: 1.8, a: Math.PI / 2, v: 2.4, prog: 0 };
  for (let i = 0; i < 60; i++) R.stepCar(bump, { throttle: 1, steer: 0 }, track, 1 / 60);
  assert.ok(bump.z < 2);
});

test('komputer tetap tamat walau bumper dan tembok ada di tengah jalan', () => {
  for (let shape = 0; shape < 3; shape++) {
    const pts = R.shapePts(shape, 0, 0), path = R.pathOf(pts), at = (f) => path[Math.floor(path.length * f)];
    const track = R.trackOf({ pts, bumpers: [at(0.35), at(0.7)], walls: [[...at(0.5), 1]], cones: [at(0.15)] });
    const car = R.gridCar(track, 0);
    for (let i = 0; i < 30 * 120 && car.prog < 3 * track.path.length; i++) R.cpuStep(car, track, 0.75, 1 / 30, null, i / 30);
    assert.ok(car.prog >= 3 * track.path.length, 'template ' + shape);
  }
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

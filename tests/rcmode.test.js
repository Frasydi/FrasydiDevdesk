const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const R = require('../rc.js');

const pts = [[0, 0], [5, 0], [8, 3], [8, 8]];

const race = (ctx) => {
  const t = P.newTable('rc', ctx);
  P.seatOp(t, 'me', 'Kamu', { a: 'sit' });
  P.seatOp(t, 'me', 'Kamu', { a: 'start' });
  t.s.phase = 'race';
  return t;
};
// komputer menyetir satu mobil sampai wasit menyatakan finis
const drive = (t, car) => {
  const track = R.trackOf(t.ctx);
  for (let i = 0; i < 30 * 120 && !car.done; i++) { t.s.time += 1 / 30; R.cpuStep(car, track, 0.85, 1 / 30, null, t.s.time); R.judge(t); }
  return car;
};

test('jumlah lap: default 3, di luar 1..10 ditolak, finis mengikuti pengaturan', () => {
  assert.strictEqual(R.cleanTrack({ pts }).laps, R.LAPS);
  for (const laps of [0, 11, 2.5, '4']) assert.strictEqual(R.cleanTrack({ pts, laps }).laps, R.LAPS);
  const t = race({ pts, laps: 1 }), track = R.trackOf(t.ctx), car = drive(t, t.s.cars[1]);
  assert.ok(car.done && car.prog < 2 * track.path.length);
  assert.strictEqual(R.progressOf({ prog: 0 }, track), 'lap 1/1');
});

test('sprint: jalan terbuka, start di depan, finis di ujung tanpa memutar', () => {
  const t = race({ pts, sprint: true }), track = R.trackOf(t.ctx), { path } = track;
  assert.ok(Math.hypot(path[0][0], path[0][1]) < 0.01 && Math.hypot(path.at(-1)[0] - 8, path.at(-1)[1] - 8) < 0.01, 'tidak tertutup');
  assert.ok(t.s.cars.every((c) => c.prog >= 0 && c.prog <= track.start), 'semua mobil di belakang garis start');
  assert.strictEqual(R.progressOf(t.s.cars[0], track), '0%');
  const car = drive(t, t.s.cars[1]);
  assert.ok(car.done);
  assert.ok(car.prog >= track.finish && car.prog <= path.length - 1);
});

const long = [[0, 0], [8, 0], [8, 4], [0, 4]];
// kurva menggembung di antara titik sudut, jadi posisi celah diambil dari jalannya sendiri
const onRoad = (i) => R.pathOf(long)[i].slice(0, 2);
// mobil diberi gas dari sebelum celah di jalan lurus; skill membatasi laju puncaknya
const approach = (skill, half = 2) => {
  const t = race({ pts: [[0, 0], [3, 0], [6, 0], [9, 0]], sprint: true, gaps: [[4.5, 0, half]] }), track = R.trackOf(t.ctx), [hole] = track.holes, car = t.s.cars[0];
  const q = track.path[hole.from - 12], seen = { air: false, fall: false };
  Object.assign(car, { x: q[0], z: q[1], a: 0, v: 2.4 * skill, prog: hole.from - 12 });
  for (let i = 0; i < 300 && !seen.fall && car.prog < hole.to + 5; i++) {
    R.stepCar(car, { throttle: 1, steer: 0, skill }, track, 1 / 60);
    seen.air ||= car.air > 0; seen.fall ||= car.fall > 0;
  }
  return { track, hole, car, seen };
};

test('celah: mobil kencang melompatinya', () => {
  const { hole, car, seen } = approach(1);
  assert.deepStrictEqual(seen, { air: true, fall: false });
  assert.ok(car.prog >= hole.to + 5);
});

test('celah: mobil pelan jatuh lalu muncul lagi dengan ancang-ancang', () => {
  const { track, hole, car, seen } = approach(0.4);
  assert.ok(seen.fall);
  for (let i = 0; i < 120 && car.fall; i++) R.stepCar(car, { throttle: 0, steer: 0 }, track, 1 / 60);
  assert.strictEqual(car.fall, 0);
  assert.ok(car.prog < hole.from - 5 && car.v === 0);
  assert.ok(Math.abs(car.z) < 0.05 && car.x < track.path[hole.from][0]);
});

test('celah: lebar bisa diatur, dan yang terlebar butuh laju lebih tinggi tapi tetap bisa diseberangi', () => {
  const wide = approach(1, 6), slow = approach(0.75, 6), narrow = approach(0.75, 2);
  assert.strictEqual(wide.hole.to - wide.hole.from, 12);
  assert.deepStrictEqual(wide.seen, { air: true, fall: false });
  assert.ok(slow.seen.fall);
  assert.deepStrictEqual(narrow.seen, { air: true, fall: false });
  assert.deepStrictEqual(R.cleanTrack({ pts: long, gaps: [[1, 0], [2, 0, 99], [3, 0, 4]] }).gaps.map((q) => q[2]), [2, 6, 4]);
});

test('celah: komputer bisa menamatkan lap', () => {
  const t = race({ pts: long, gaps: [onRoad(40)], laps: 2 });
  assert.strictEqual(R.trackOf(t.ctx).holes.length, 1);
  assert.ok(drive(t, t.s.cars[1]).done);
});

test('celah: di luar jalan, di garis start, atau berdempetan diabaikan', () => {
  const path = R.pathOf(long);
  assert.strictEqual(R.gapRanges([onRoad(0), [4, 2]], path, R.W).length, 0);
  assert.strictEqual(R.gapRanges([onRoad(40), onRoad(44)], path, R.W).length, 1);
});

test('tanjakan beruntun naik mulus tanpa mendatar di tiap titik', () => {
  const track = R.trackOf({ sprint: true, pts: [[0, 0], [3, 0, 0.5], [6, 0, 1], [9, 0, 1.5]] });
  let last = 0;
  const rise = [];
  for (let x = 0; x <= 9; x += 0.05) {
    const h = R.heightOf({ x, z: 0, prog: (x / 9) * (track.path.length - 1) }, track);
    rise.push(h - last); last = h;
  }
  assert.ok(rise.every((d) => d > -1e-9 && d < 0.015), 'tidak turun dan tidak meloncat');
  assert.ok(rise.slice(50, 130).every((d) => d > 0.005), 'tetap menanjak saat melewati titik');
});

test('sprint: titik baru tidak disisipkan ke ruas penutup yang tidak ada', () => {
  const sq = [[0, 0], [4, 0], [4, 4], [0, 4]];
  assert.strictEqual(R.insertIndex(sq, 0, 2, 0.7), 4);
  assert.strictEqual(R.insertIndex(sq, 0, 2, 0.7, true), 4);
  assert.strictEqual(R.insertIndex(sq, 2, 0, 0.7, true), 1);
  const edges = R.edgesOf(R.pathOf(sq, R.W, true), R.W, true);
  assert.ok(edges.every((e) => e.every((p) => p.every(Number.isFinite))));
});

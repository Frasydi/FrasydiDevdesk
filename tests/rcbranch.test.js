const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const R = require('../rc.js');

const pts = [[0, 0], [12, 0], [12, 8], [0, 8]];
// jalan pintas memotong satu sudut, digambar searah balapan; ujungnya diambil dari jalan utama yang melengkung
const main = R.pathOf(pts, 1.1, false), a = main[60], z = main[140];
const cut = { pts: [[a[0], a[1]], [(a[0] + z[0]) / 2 - 0.8, (a[1] + z[1]) / 2 + 0.8], [z[0], z[1]]], width: 0.55 };

const race = (ctx) => {
  const t = P.newTable('rc', ctx);
  P.seatOp(t, 'me', 'Kamu', { a: 'sit' });
  t.s.phase = 'race';
  return t;
};
const drive = (t, car, skill) => {
  const track = R.trackOf(t.ctx);
  let onFork = 0;
  for (let i = 0; i < 30 * 200 && !car.done; i++) {
    t.s.time += 1 / 30; R.cpuStep(car, track, skill, 1 / 30, null, t.s.time); R.judge(t);
    if (R.nearest(track.path, car.x, car.z).d > 0.8 && track.forks.some((f) => R.nearest(f.path, car.x, car.z).d < 0.3)) onFork++;
  }
  return onFork;
};

test('cabang menempel ke jalan utama, arah gambar bebas, lebarnya sendiri', () => {
  const track = R.trackOf({ pts, width: 1.1, roads: [cut] });
  const [fork] = track.forks, back = R.trackOf({ pts, width: 1.1, roads: [{ ...cut, pts: cut.pts.slice().reverse() }] }).forks[0];
  assert.strictEqual(fork.width, 0.55);
  assert.strictEqual(track.width, 1.1);
  assert.strictEqual(back.from, fork.from);
  assert.strictEqual(back.span, fork.span);
  assert.strictEqual(R.trackOf({ pts, roads: [{ pts: [[3, 4], [4, 4], [5, 4]] }] }).forks.length, 0, 'tidak tersambung');
});

test('komputer kadang lewat cabang dan lap tetap terhitung', () => {
  const ctx = { pts, roads: [cut], laps: 4 };
  let used = 0;
  for (const skill of [0.9, 0.84, 0.8, 0.75]) {
    const t = race(ctx), car = t.s.cars[1];
    used += drive(t, car, skill);
    assert.ok(car.done, 'skill ' + skill + ' finis');
  }
  assert.ok(used > 0);
});

test('titik tengah cabang bisa dihapus; cabang tanpa belokan ikut hilang', () => {
  const data = R.cleanTrack({ pts, roads: [cut] });
  assert.strictEqual(R.removeNearest(data, cut.pts[1][0], cut.pts[1][1]), 'roads');
  assert.strictEqual(data.roads.length, 0);
});

test('lebar diatur per ruas, di jalan utama maupun cabang', () => {
  const data = R.cleanTrack({ pts, roads: [cut] });
  const plain = R.pathOf(pts, R.W, false).filter((q) => q[4] === 3), far = plain[Math.floor(plain.length / 2)];
  const on = R.segmentAt(data, far[0], far[1]);
  assert.deepStrictEqual([on.road, on.seg], [-1, 3]);
  R.cycleWidth(data, on);
  const side = R.segmentAt(data, cut.pts[1][0], cut.pts[1][1]);
  assert.strictEqual(side.road, 0);
  R.cycleWidth(data, side);
  const track = R.trackOf(data), at = (path, seg) => path.filter((q) => q[4] === seg);
  const mid = (list) => list[Math.floor(list.length / 2)][3];
  assert.ok(Math.abs(mid(at(track.path, 3)) - 1.1) < 1e-6, 'ruas yang diubah');
  assert.ok(Math.abs(mid(at(track.path, 1)) - R.W) < 1e-6, 'ruas lain tetap');
  assert.strictEqual(R.cleanTrack(data).pts[3][3], 1.1, 'tersimpan');
  assert.notStrictEqual(mid(at(track.forks[0].path, side.seg)), mid(at(track.forks[0].path, 1 - side.seg)));
});

test('celah lompat di cabang: terlompati bila kencang, jatuh bila pelan', () => {
  const plain = R.trackOf({ pts, width: 1.1, roads: [cut] }), path = plain.forks[0].path, q = path[Math.floor(path.length / 2)];
  const ctx = { pts, width: 1.1, roads: [cut], gaps: [[q[0], q[1], 2]], laps: 4 };
  const track = R.trackOf(ctx), [fork] = track.forks, [hole] = fork.holes;
  assert.strictEqual(track.holes.length, 0);
  assert.ok(hole);
  const run = (v) => {
    const t = race(ctx), car = t.s.cars[0], s = hole.from - 6, a = fork.path[s], b = fork.path[s + 1];
    Object.assign(car, { x: a[0], z: a[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]), v, prog: fork.ks[s] });
    let jumped = false, fell = false;
    for (let i = 0; i < 90; i++) {
      // mobil pelan dijaga lajunya supaya tidak berhenti sebelum celah
      if (v < 1 && !fell) car.v = v;
      R.stepCar(car, { throttle: 1, steer: 0 }, track, 1 / 30, null, i / 30);
      jumped = jumped || car.air > 0;
      if (car.fall > 0) fell = true;
      else if (fell) break;
    }
    return { jumped, fell, car };
  };
  assert.deepStrictEqual([run(2.4).jumped, run(2.4).fell], [true, false]);
  const slow = run(0.9);
  assert.ok(slow.fell);
  assert.ok(R.nearest(fork.path, slow.car.x, slow.car.z).d < 0.05, 'kembali ke cabang');
  assert.ok(R.nearest(fork.path, slow.car.x, slow.car.z).i < hole.from, 'sebelum celah');
  for (const skill of [0.9, 0.84, 0.8, 0.75]) {
    const t = race(ctx), car = t.s.cars[1];
    drive(t, car, skill);
    assert.ok(car.done, 'skill ' + skill + ' finis');
  }
});

test('cabang dari jalan layang keluar rata dulu, baru turun landai', () => {
  const high = pts.map(([x, z]) => [x, z, 0.5]);
  const track = R.trackOf({ pts: high, width: 1.1, roads: [cut] }), [fork] = track.forks;
  fork.path.forEach((q, i) => {
    const d = R.nearest(track.path, q[0], q[1]).d;
    if (d < (1.1 + 0.55) / 2) assert.ok(Math.abs(q[2] - 0.5) < 1e-6, 'masih menempel: setinggi jalan utama');
    const prev = fork.path[i - 1];
    if (prev) assert.ok(Math.abs(q[2] - prev[2]) <= 0.36 * Math.hypot(q[0] - prev[0], q[1] - prev[1]) + 1e-6, 'landai');
  });
  assert.ok(Math.min(...fork.path.map((q) => q[2])) < 0.45, 'tetap turun di tengah');
});

test('minimap memuat seluruh arena', () => {
  const at = R.fitMap(pts, 200);
  pts.forEach(([x, z]) => at(x, z).forEach((v) => assert.ok(v >= 0 && v <= 200)));
});

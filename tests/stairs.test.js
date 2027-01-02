const test = require('node:test');
const assert = require('node:assert');
const St = require('../stairs.js');
const B = require('../build.js');

const room = () => ({ id: 'a', x0: 0, x1: 8, z0: 0, z1: 7, h: 4 });
const big = () => ({ id: 'a', x0: 0, x1: 14, z0: 0, z1: 14, h: 4 });
const world = (S, [u, d]) => St.toWorld(S, u, d);

// jalan kaki sepanjang jalur tangga dengan langkah kecil lewat stairStep; mengembalikan keadaan akhir atau langkah yang tertahan
function walk(rooms, pts, up0) {
  let st = { up: up0, y: 0 }, prev = pts[0], blockedAt = null;
  for (let i = 1; i < pts.length && !blockedAt; i++) {
    const a = prev, b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08));
    for (let k = 1; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n, s = B.stairStep(st.up, prev.x, prev.z, x, z, rooms);
      if (s === null) { blockedAt = { x, z, s }; break; }
      if (s) st = s; prev = { x, z };
    }
    prev = b;
  }
  return { st, blockedAt };
}
function house(v, side) {
  const r = big();
  const ist = St.fromSide(r, side || 'e', 1, v);
  r.istairs = [ist];
  const c = { id: 'b', x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, h: 3, on: 'a', ind: true };
  const rooms = B.levels([r, c]);
  return { r, c, rooms, ist, S: St.spec(r, ist) };
}

test('20 model tangga dengan nama unik', () => {
  assert.strictEqual(St.VARIANTS.length, 20);
  assert.strictEqual(new Set(St.VARIANTS.map((v) => v.name)).size, 20);
  assert.deepStrictEqual(['lurus', 'u', 'spiral'].map((k) => St.VARIANTS.some((v) => v.kind === k)), [true, true, true]);
});

test('setiap model di ruangan 14x14 dan pemain bisa naik lalu turun', () => {
  St.VARIANTS.forEach((_, v) => ['e', 'w', 's', 'n'].forEach((side) => {
    const { r, rooms, S } = house(v, side);
    const inner = (x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
    const up = St.path(S).map((q) => world(S, q));
    assert.ok(up.every((q) => inner(q.x, q.z)), 'jalur di dalam ruangan: ' + S.name + ' ' + side);
    const a = walk(rooms, up, null);
    assert.strictEqual(a.blockedAt, null, 'naik ' + St.VARIANTS[v].name + ' ' + side + ' ' + JSON.stringify(a.blockedAt));
    assert.strictEqual(a.st.up, 'a');
    assert.ok(Math.abs(a.st.y - S.top) < 1e-6, 'sampai lantai atas');
    const down = up.slice().reverse();
    const b = walk(rooms, down, 'a');
    assert.strictEqual(b.blockedAt, null, 'turun ' + St.VARIANTS[v].name + ' ' + side + ' ' + JSON.stringify(b.blockedAt));
    assert.strictEqual(b.st.up, null);
    assert.ok(Math.abs(b.st.y) < 1e-6);
  }));
});

test('tangga tidak bisa dimasuki dari sisi atasnya di lantai bawah, dan lubang tidak bisa diinjak dari lantai atas', () => {
  const { rooms, S } = house(0, 'e');
  const end = world(S, [S.L - 0.2, S.Wd / 2]), out = world(S, [S.L + 0.5, S.Wd / 2]);
  assert.strictEqual(B.stairStep(null, out.x, out.z, end.x, end.z, rooms), null);
  const low = world(S, [0.1, S.Wd / 2]), pre = world(S, [-0.3, S.Wd / 2]);
  const s = B.stairStep(null, pre.x, pre.z, low.x, low.z, rooms);
  assert.strictEqual(s.up, 'a');
  assert.ok(s.y > 0 && s.y < 0.5);
  const mid = world(S, [S.L / 2, S.Wd / 2]);
  assert.strictEqual(B.stairStep('a', out.x, out.z, mid.x, mid.z, rooms), null);
});

test('tangga dalam tanpa lantai atas dipertahankan dan atasnya atap kosong yang bisa dipijak', () => {
  const { r, rooms, ist } = house(0, 'e');
  assert.ok(r.kidsIn && r.istairs.length === 1);
  rooms.pop(); B.levels(rooms);
  assert.ok(r.istairs);
  assert.strictEqual(r.kidsIn, undefined);
  const S = St.spec(r, ist), x = r.x0 + 1, z = (r.z0 + r.z1) / 2;
  assert.deepStrictEqual(B.stairStep('a', x, z, x + 0.1, z, rooms), { up: 'a', y: S.top });
  assert.strictEqual(B.stairStep('a', x, z, r.x0 - 1, z, rooms), null);
  r.open = true; B.levels(rooms);
  assert.strictEqual(r.istairs, undefined);
});

test('pick menghindari pintu dan lubang lantai di bawahnya', () => {
  const r = room(), free = St.pick(r, 0, {});
  const blocked = St.pick(r, 0, { ae: [{ a: 0, b: 7 }], aw: [{ a: 0, b: 7 }] });
  assert.ok(free.x > r.x1 - 5 && blocked.rot !== free.rot && Math.abs(Math.cos(blocked.rot)) < 1e-6 === false);
  const avoid = [St.spec(r, free).hole], next = St.pick(r, 0, {}, avoid);
  const H = St.spec(r, next).hole;
  assert.ok(H.x1 < avoid[0].x0 || H.x0 > avoid[0].x1 || H.z1 < avoid[0].z0 || H.z0 > avoid[0].z1);
});

test('addIndoor menolak ruangan yang sudah punya lantai rooftop dan kamar sempit', () => {
  assert.ok(B.addIndoor({ id: 'a', x0: 0, x1: 8, z0: 0, z1: 7, h: 4, stairs: 'e' }, [], 0, {}).err);
  const ok = B.addIndoor(room(), [room()], 0, {});
  assert.ok(!ok.err && ok.h === B.FLOOR_H && ok.rect.x1 === 8);
  assert.ok(B.addIndoor({ id: 'a', x0: 0, x1: 3, z0: 0, z1: 3, h: 4 }, [], 9, {}).err);
});

test('beberapa tangga di satu ruangan: fit, turn, clean, aroundAll, dan stairProblem', () => {
  const r = big(), a = St.fit(r, { x: r.x0 - 50, z: r.z0 - 50, rot: 0, v: 0 });
  assert.ok(a.x > r.x0 && a.z > r.z0);
  assert.strictEqual(St.turn(1.7), Math.PI / 2);
  const legacy = St.clean({ side: 'e', at: 1, v: 3 }, r);
  assert.ok(legacy && typeof legacy.x === 'number' && legacy.v === 3);
  assert.strictEqual(St.cleanList([legacy, legacy, legacy, legacy, legacy, legacy, legacy, legacy], r).length, St.MAX_PER_ROOM);
  const one = St.fit(r, { x: r.x0 + 4, z: r.z0 + 4, rot: 0, v: 0 }), two = St.fit(r, { x: r.x0 + 9, z: r.z0 + 9, rot: 0, v: 0 });
  r.istairs = [one];
  const rooms = B.levels([r]);
  assert.strictEqual(B.stairProblem(r, rooms, two, null), '');
  assert.ok(B.stairProblem(r, rooms, one, null) === '' ? false : true, 'menimpa diri sendiri tanpa skip');
  assert.ok(B.stairProblem(r, rooms, { ...one, x: one.x + 0.2 }, null), 'tumpang tindih tangga lain');
  assert.strictEqual(B.stairProblem(r, rooms, { ...one, x: one.x + 0.2 }, one), '');
  assert.ok(B.stairProblem(r, rooms, { ...two, x: r.x1 + 5 }, null), 'di luar ruangan');
  const H = St.holesOf({ ...r, istairs: [one, two] }), pieces = St.aroundAll(r, H);
  assert.strictEqual(H.length, 2);
  assert.ok(Array.isArray(pieces) && pieces.length >= 1);
});
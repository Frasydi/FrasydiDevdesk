const test = require('node:test');
const assert = require('node:assert');
const A = require('../arena.js');

const full = () => Array(10).fill(true);
const seeded = (s = 7) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: true }));

test('skor bowling: sempurna, spare, dan bonus yang belum diketahui', () => {
  assert.strictEqual(A.totalScore(Array(12).fill(10), 10), 300);
  assert.strictEqual(A.totalScore(Array(21).fill(5), 10), 150);
  assert.deepStrictEqual(A.scoreFrames([10, 3, 4], 10), [17, 24]);
  assert.deepStrictEqual(A.scoreFrames([10, 10], 10), [null, null]);
  assert.deepStrictEqual(A.scoreFrames([6, 4], 10), [null]);
});

test('giliran bowling: strike pindah pemain, frame terakhir memberi lemparan bonus', () => {
  const s = A.newBowling(players(2), 2), none = Array(10).fill(false);
  assert.ok(A.applyRoll(s, none).strike);
  assert.strictEqual(s.turn, 1);
  A.applyRoll(s, full()); A.applyRoll(s, full());
  assert.deepStrictEqual([s.turn, s.frame], [0, 1]);
  A.applyRoll(s, none);
  assert.deepStrictEqual([s.turn, s.standing.filter(Boolean).length], [0, 10]);
  A.applyRoll(s, none); A.applyRoll(s, none);
  assert.strictEqual(s.turn, 1);
  A.applyRoll(s, full()); A.applyRoll(s, full());
  assert.ok(s.done);
});

test('fisika pin: tembakan ke kantong merobohkan banyak pin, selokan nol', () => {
  const pocket = A.rollOut(full(), { x: 0, angle: 0.006, power: 0.8, spin: 0 });
  assert.ok(A.standingAfter(pocket).filter(Boolean).length <= 4);
  const gutter = A.rollOut(full(), { x: 0.4, angle: 0.08, power: 0.8, spin: 0 });
  assert.ok(gutter.gutter);
  assert.strictEqual(A.standingAfter(gutter).filter(Boolean).length, 10);
});

test('bot sulit jauh lebih baik daripada bot mudah', () => {
  const play = (level) => {
    const rand = seeded(11);
    let sum = 0;
    for (let g = 0; g < 2; g++) {
      const s = A.newBowling(players(1), 5);
      while (!s.done) A.applyRoll(s, A.standingAfter(A.rollOut(s.standing, A.botShot(s.standing, level, rand))));
      sum += A.totalScore(s.players[0].rolls, 5);
    }
    return sum;
  };
  const hard = play('sulit'), easy = play('mudah');
  assert.ok(hard > easy, `sulit ${hard} vs mudah ${easy}`);
});

test('paintball: dinding tidak tertembus dan jalur bot memutarinya', () => {
  const p = { x: -2, z: 0 };
  A.move(p, 4, 0);
  assert.ok(p.x < -1.2);
  const path = A.findPath(p, { x: 2.5, z: 0 });
  assert.ok(path.length && path.every((c) => !A.blocked(c.x, c.z)));
  assert.ok(!A.canSee({ x: -3, z: 0 }, { x: 3, z: 0 }));
});

function duel(mode = 'bebas') {
  const m = A.newMatch([{ id: 'a' }, { id: 'b' }], { mode, rand: seeded() });
  Object.assign(m.players[0], { x: -12, z: 10, shield: 0 });
  Object.assign(m.players[1], { x: -6, z: 10, shield: 0 });
  return m;
}
const shoot = (m) => {
  m.players[0].cool = 0;
  A.fire(m, 0, -Math.PI / 2, 0);
  for (let i = 0; i < 40; i++) A.stepMatch(m, 1 / 60);
};

test('paintball: kena tiga kali = tag, lalu respawn', () => {
  const m = duel();
  shoot(m); shoot(m); shoot(m);
  assert.deepStrictEqual([m.players[0].score, m.players[1].deaths], [1, 1]);
  for (let i = 0; i < 200; i++) A.stepMatch(m, 1 / 60);
  assert.deepStrictEqual([m.players[1].hp, m.players[1].life], [A.HP, 2]);
});

test('paintball: klien tamu tidak menghitung damage; teman setim kebal', () => {
  const guest = duel();
  A.fire(guest, 0, -Math.PI / 2, 0);
  for (let i = 0; i < 40; i++) A.stepMatch(guest, 1 / 60, false);
  assert.strictEqual(guest.players[1].hp, A.HP);
  const team = duel('tim');
  team.players[1].team = team.players[0].team;
  shoot(team);
  assert.strictEqual(team.players[1].hp, A.HP);
});

test('paintball: bot saling menembak sampai ada yang mencetak angka, dan snapshot tersalin', () => {
  const m = A.newMatch(players(4), { mode: 'tim', level: 'sedang', rand: seeded(3) });
  for (let i = 0; i < 60 * 60 && !m.over; i++) { A.stepMatch(m, 1 / 60); m.events.length = 0; }
  assert.ok(m.players.some((p) => p.score > 0));
  assert.ok(m.players.every((p) => p.dead > 0 || !A.blocked(p.x, p.z)));
  const copy = A.newMatch(players(4), { mode: 'tim', rand: seeded(3) });
  const mine = { x: copy.players[0].x, z: copy.players[0].z };
  const snap = JSON.parse(JSON.stringify(A.pack(m)));
  snap.p[0][10] = copy.players[0].life;
  A.unpack(copy, snap, 'p0');
  assert.deepStrictEqual({ x: copy.players[0].x, z: copy.players[0].z }, mine);
  assert.strictEqual(copy.players[1].score, m.players[1].score);
  assert.ok(JSON.stringify(A.pack(m)).length < 2000);
});

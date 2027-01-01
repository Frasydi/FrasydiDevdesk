const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const K = require('../poker.js');

const seeded = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const chips = (s) => s.chips.reduce((a, b) => a + b, 0) + (s.phase === 'over' ? 0 : s.paid.reduce((a, b) => a + b, 0));
// "As Kh" -> nomor kartu
const c = (text) => text.split(' ').map((x) => 'shdc'.indexOf(x.slice(-1)) * 13 + ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'].indexOf(x[0]));

test('poker: urutan kekuatan kombinasi', () => {
  const ladder = ['As Kh 9d 7c 4s 3h 2d', '2s 2h Ad Kc Qs 9h 7d', '3s 3h 2d 2c As 9h 7d', '2s 2h 2d Ac Ks 9h 7d', 'As 2h 3d 4c 5s 9h Jd',
    '2s 3h 4d 5c 6s 9h Jd', '2s 4s 6s 8s Ts 9h Jd', '2s 2h 2d 3c 3s 9h Jd', '2s 2h 2d 2c 3s 9h Jd', 'As 2s 3s 4s 5s 9h Jd'];
  const scores = ladder.map((h) => K.score(c(h)));
  scores.slice(1).forEach((v, i) => assert.ok(v > scores[i], ladder[i + 1]));
  assert.ok(K.score(c('As Ah Kd 7c 4s')) > K.score(c('Ac Ad Qd 7h 4h')), 'kicker');
  assert.strictEqual(K.score(c('As Ks Qd Jc Th 2s 3s')), K.score(c('Ah Kh Qc Jd Ts 4d 5d')), 'seri');
});

test('poker: pot sampingan saat all-in dengan modal berbeda', () => {
  const s = K.create(null, seeded(3));
  Object.assign(s, { phase: 'river', board: c('2s 7h 9d Jc 3s'), hands: [c('As Ah'), c('Ks Kh'), c('Qs Qh'), c('4d 5d')],
    chips: [0, 0, 500, 900], paid: [100, 300, 300, 10], bets: [0, 0, 0, 0], folded: [false, false, false, true], acted: [false, false, false, false], bet: 0, turn: 2 });
  assert.ok(K.act(s, 2, { a: 'call' }));
  assert.strictEqual(s.phase, 'over');
  assert.deepStrictEqual(s.won, [310, 400, 0, 0]);
});

test('poker: giliran, kenaikan minimal, dan all-in kurang tidak membuka taruhan', () => {
  const s = K.create(null, seeded(9));
  const a = s.turn, b = (a + 1) % 4;
  assert.ok(!K.act(s, b, { a: 'call' }), 'bukan gilirannya');
  assert.ok(!K.act(s, a, { a: 'raise', to: 15 }), 'kurang dari kenaikan minimal');
  assert.ok(!K.act(s, a, { a: 'raise', to: 5000 }));
  assert.ok(K.act(s, a, { a: 'raise', to: 30 }));
  s.chips[b] = 40;
  assert.ok(K.act(s, b, { a: 'raise', to: 40 }));
  assert.ok(K.act(s, s.turn, { a: 'fold' }));
  assert.ok(K.act(s, s.turn, { a: 'fold' }));
  assert.strictEqual(s.turn, a);
  assert.ok(!K.view(s, a).canRaise);
  assert.ok(!K.act(s, a, { a: 'raise', to: 100 }));
  assert.ok(K.act(s, a, { a: 'call' }));
  assert.strictEqual(s.phase, 'over', 'lawan all-in: sisa kartu langsung dibuka');
  assert.strictEqual(s.board.length, 5);
});

test('poker: pemain hanya melihat kartunya sendiri', () => {
  const s = K.create(null, seeded(5));
  const v = K.view(s, 0);
  assert.deepStrictEqual(v.hand, s.hands[0]);
  assert.strictEqual(v.reveal, null);
  assert.ok(!('deck' in v) && !('hands' in v));
  assert.deepStrictEqual(K.view(s, -1).hand, []);
  assert.ok(K.valid(v));
  assert.ok(!K.valid({ ...v, chips: [1, 2, 3] }));
});

test('poker: permainan komputer selalu selesai tanpa chip hilang', () => {
  const def = P.GAMES.poker, env = { guest: false, humans: true, broadcast() {} }, rnd = seeded(11);
  const t = { type: 'poker', seats: [null, null, null, null], s: K.create(null, rnd) };
  let total = 4000;
  for (let round = 0; round < 200; round++) {
    for (let i = 0; i < 400 && t.s.phase !== 'over'; i++) { def.simulate('x', t, 3, env); assert.strictEqual(chips(t.s), total); }
    assert.strictEqual(t.s.phase, 'over');
    total += 1000 * t.s.chips.filter((n) => !n).length;
    assert.ok(K.act(t.s, 0, { a: 'next' }, rnd));
    assert.strictEqual(chips(t.s), total);
  }
});

test('poker: model meja dan kartu tergambar', () => {
  const T = require('../lib/three.min.js');
  const mat = () => new T.MeshStandardMaterial();
  const part = (T_, g, geo, color, x, y, z) => { const m = new T.Mesh(geo, mat()); m.position.set(x, y, z); g.add(m); return m; };
  global.window = { THREE: T, DDPartyApp: { part, box: (T_, g, w, h, d, color, x, y, z) => part(T, g, new T.BoxGeometry(w, h, d), color, x, y, z), dyn: (o) => o, canvasMap: () => null } };
  try {
    const e = { g: K.build(T) }, t = { s: K.create(null, seeded(5)) };
    assert.ok(K.draw(e, t, 0.1, 1));
    assert.ok(e.g.getObjectByName('pk1h0').visible);
    assert.ok(!e.g.getObjectByName('pkb0').visible, 'belum ada kartu meja');
    assert.strictEqual(K.draw(e, t, 0.1, 1), false);

    // setiap gerakan dianimasikan, dan setelah selesai semua benda kembali ke tempatnya
    const at = (name) => e.g.getObjectByName(name);
    const settle = () => { let frames = 0; while (K.draw(e, t, 0.05, 1)) assert.ok(++frames < 200); return frames; };
    const rest = () => ['pk1h0', 'pkb0', 'pk0chips'].forEach((n) => assert.ok(at(n).position.distanceTo(at(n).userData.home) < 0.08, n));
    const seat = t.s.turn;
    K.act(t.s, seat, { a: 'call' });
    K.draw(e, t, 0.05, 1);
    assert.ok(at('pk' + seat + 'fly').visible, 'chip melayang ke meja');
    settle();
    assert.ok(!at('pk' + seat + 'fly').visible);
    while (!t.s.board.length) K.act(t.s, t.s.turn, { a: 'call' });
    K.draw(e, t, 0.05, 1);
    assert.ok(!at('pkb0').visible, 'kartu meja menunggu giliran dibagikan');
    assert.ok(settle() > 5);
    assert.ok(at('pkb0').visible);
    rest();
    const folder = t.s.turn;
    K.act(t.s, folder, { a: 'fold' });
    K.draw(e, t, 0.05, 1);
    assert.ok(at('pk' + folder + 'h0').visible, 'kartu fold masih terlihat saat dibuang');
    settle();
    assert.ok(!at('pk' + folder + 'h0').visible);
    while (t.s.phase !== 'over') K.act(t.s, t.s.turn, { a: 'call' });
    K.draw(e, t, 0.05, 1);
    settle();
    assert.ok(!at('pkpot').visible, 'pot sudah pindah ke pemenang');
    K.act(t.s, 0, { a: 'next' }, seeded(8));
    K.draw(e, t, 0.05, 1);
    assert.ok(!at('pk0h0').visible, 'kartu baru dibagikan satu per satu');
    settle();
    assert.ok(at('pk0h0').visible && at('pk0h0').position.distanceTo(at('pk0h0').userData.home) < 1e-6);
  } finally { delete global.window; }
});

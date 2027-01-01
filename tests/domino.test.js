const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const K = require('../domino.js');

const seeded = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const id = (a, b) => K.TILES.findIndex((x) => x[0] === a && x[1] === b);
const total = (s) => s.hands.flat().length + s.chain.length;

test('domino: dibuka balak 6, harus menyambung ujung, dan buntu dimenangkan titik terkecil', () => {
  const s = K.create(null, seeded(3)), first = s.turn;
  assert.ok(s.hands[first].includes(id(6, 6)));
  assert.deepStrictEqual(K.moves(s, first), [{ t: id(6, 6), side: 'r' }]);
  assert.ok(!K.act(s, first, { a: 'pass' }), 'punya kartu cocok tidak boleh lewat');
  s.turn = 0;
  s.hands = [[id(6, 6), id(0, 0)], [id(2, 6), id(1, 1)], [id(2, 3), id(0, 1)], [id(4, 4)]];
  assert.ok(K.act(s, 0, { a: 'play', t: id(6, 6), side: 'r' }));
  assert.ok(!K.act(s, 1, { a: 'play', t: id(1, 1), side: 'r' }));
  assert.ok(K.act(s, 1, { a: 'play', t: id(2, 6), side: 'l' }));
  assert.deepStrictEqual(s.chain.map((c) => [c.l, c.r]), [[2, 6], [6, 6]]);
  assert.ok(K.act(s, 2, { a: 'play', t: id(2, 3), side: 'l' }));
  s.hands[0] = [id(0, 0)]; s.hands[2] = [id(0, 1)];
  [3, 0, 1, 2].forEach((seat) => assert.ok(K.act(s, seat, { a: 'pass' })));
  assert.strictEqual(s.phase, 'over');
  assert.strictEqual(s.winner, 0);
  assert.strictEqual(s.wins[0], 1);
  assert.ok(K.act(s, 1, { a: 'next' }, seeded(9)));
  assert.strictEqual(s.turn, 0, 'pemenang membuka ronde berikutnya');
  assert.strictEqual(K.moves(s, 0).length, 7);
});

test('domino: pemain hanya melihat kartunya sendiri', () => {
  const s = K.create(null, seeded(4)), v = K.view(s, 1);
  assert.deepStrictEqual(v.hand, s.hands[1]);
  assert.ok(!('hands' in v) && v.reveal === null);
  assert.deepStrictEqual(K.view(s, -1).hand, []);
  assert.ok(K.valid(v));
  assert.ok(JSON.stringify(v).length < 2000);
});

test('domino: permainan komputer selalu selesai dan rantainya muat di meja', () => {
  const def = P.GAMES.domino, env = { guest: false, humans: true, broadcast() {} };
  for (let seed = 1; seed <= 60; seed++) {
    const t = { type: 'domino', seats: [null, null, null, null], s: K.create(null, seeded(seed)) };
    for (let i = 0; i < 300 && t.s.phase !== 'over'; i++) { def.simulate('x', t, 2, env); assert.strictEqual(total(t.s), 28); }
    assert.strictEqual(t.s.phase, 'over');
    const c = t.s.chain;
    c.slice(1).forEach((x, i) => assert.strictEqual(c[i].r, x.l));
    K.layout(c, t.s.open).forEach((p) => assert.ok(Math.abs(p.x) <= 0.41 && Math.abs(p.z) <= 0.376, 'keluar meja: ' + p.x + ', ' + p.z));
  }
});

test('domino: kartu beranimasi dari tangan ke meja', () => {
  const T = require('../lib/three.min.js');
  const box = (T_, g, w, h, d) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d)); g.add(m); return m; };
  global.window = { THREE: T, DDPartyApp: { box, dyn: (o) => o, canvasMap: () => null } };
  try {
    const s = K.create(null, seeded(3)), e = { g: K.build(T) }, t = { s }, at = (name) => e.g.getObjectByName(name);
    const settle = () => { let frames = 0; while (K.draw(e, t, 0.05, 0)) assert.ok(++frames < 100); return frames; };
    assert.ok(K.draw(e, t, 0.05, 0));
    assert.strictEqual(K.draw(e, t, 0.05, 0), false);
    const seat = s.turn;
    K.act(s, seat, { a: 'play', t: id(6, 6), side: 'r' });
    K.draw(e, t, 0.05, 0);
    assert.ok(at('dmt' + id(6, 6)).position.length() > 0.8, 'mulai dari tangan');
    assert.ok(settle() > 5);
    assert.ok(Math.hypot(at('dmt' + id(6, 6)).position.x, at('dmt' + id(6, 6)).position.z) < 1e-6);
    assert.ok(!at('dm' + seat + '_6').visible);
    s.phase = 'over';
    K.act(s, 0, { a: 'next' }, seeded(7));
    K.draw(e, t, 0.05, 0);
    assert.ok(!at('dm3_6').visible, 'dibagikan bertahap');
    settle();
    assert.ok(at('dm3_6').visible);
  } finally { delete global.window; }
});

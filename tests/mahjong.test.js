const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const M = require('../mahjong.js');

const seeded = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const total = (s) => s.wall.length + s.hands.flat().length + s.discards.flat().length + s.melds.flat().reduce((sum, m) => sum + (m.k === 'k' || m.k === 'a' ? 4 : 3), 0);

test('mahjong: bentuk menang dan urutan chow', () => {
  assert.ok(M.canWin([0, 1, 2, 3, 4, 5, 9, 9, 9, 27, 27, 27, 31, 31]));
  assert.ok(M.canWin([0, 0, 2, 2, 4, 4, 9, 9, 18, 18, 27, 27, 31, 31]), 'tujuh pasang');
  assert.ok(M.canWin([0, 0, 0, 5, 5], 3));
  assert.ok(!M.canWin([0, 1, 2, 3, 4, 5, 9, 9, 9, 27, 28, 29, 31, 31]), 'angin tidak bisa berurutan');
  assert.ok(!M.canWin([7, 8, 9, 5, 5], 3), 'urutan tidak menyeberang jenis');
  assert.deepStrictEqual(M.chows([0, 1, 3, 4], 2), [0, 1, 2]);
  assert.deepStrictEqual(M.chows([7, 8], 9), []);
});

const table = () => {
  const s = M.create(null, seeded(5));
  s.hands = [[5, 0, 0, 0, 9, 10, 11, 18, 19, 20, 27, 27, 31, 33], [3, 4, 12, 13, 14, 21, 22, 23, 28, 28, 28, 32, 33],
    [5, 5, 15, 16, 17, 24, 25, 26, 29, 29, 30, 30, 1], [5, 6, 7, 9, 9, 10, 10, 11, 11, 15, 15, 16, 16]];
  return s;
};

test('mahjong: hu mengalahkan pung, pung mengalahkan chow', () => {
  const s = table();
  assert.ok(M.act(s, 0, { a: 'discard', t: 5 }));
  assert.strictEqual(s.phase, 'claim');
  assert.deepStrictEqual(Object.keys(s.claims), ['1', '2']);
  assert.ok(M.act(s, 1, { a: 'chow', t: 3 }));
  assert.strictEqual(s.phase, 'claim', 'masih menunggu yang bisa pung');
  assert.ok(M.act(s, 2, { a: 'pung' }));
  assert.deepStrictEqual(s.melds[2], [{ k: 'p', t: 5 }]);
  assert.strictEqual(s.turn, 2);
  assert.strictEqual(s.discards[0].length, 0);
  const h = table();
  h.hands[3] = [3, 4, 9, 9, 9, 10, 10, 10, 11, 11, 11, 15, 15];
  M.act(h, 0, { a: 'discard', t: 5 });
  M.act(h, 3, { a: 'hu' });
  assert.strictEqual(h.winner, 3, 'hu langsung jalan tanpa menunggu yang lain');
});

test('mahjong: pemain hanya melihat ubinnya sendiri dan datanya muat di relay', () => {
  const s = table();
  s.melds[1] = [{ k: 'a', t: 7 }];
  const v = M.view(s, 0);
  assert.deepStrictEqual(v.hand, s.hands[0].slice().sort((a, b) => a - b));
  assert.strictEqual(v.melds[1][0].t, -1);
  assert.strictEqual(v.reveal, null);
  assert.ok(!('wall' in v) && !('hands' in v));
  assert.deepStrictEqual(M.view(s, -1).hand, []);
  v.discards = [0, 1, 2, 3].map(() => Array(30).fill(33));
  assert.ok(M.valid(v));
  assert.ok(JSON.stringify(v).length < 2000);
});

test('mahjong: ubin bergerak dengan animasi lalu berhenti di tempatnya', () => {
  const T = require('../lib/three.min.js');
  const mat = () => new T.MeshStandardMaterial();
  const part = (T_, g, geo, color, x, y, z) => { const m = new T.Mesh(geo, mat()); m.position.set(x, y, z); g.add(m); return m; };
  global.window = { THREE: T, DDPartyApp: { part, box: (T_, g, w, h, d, color, x, y, z) => part(T, g, new T.BoxGeometry(w, h, d), color, x, y, z), dyn: (o) => o, canvasMap: () => null } };
  try {
    const e = { g: M.build(T) }, t = { s: table() }, at = (name) => e.g.getObjectByName(name);
    const settle = () => { let frames = 0; while (M.draw(e, t, 0.05, 0)) assert.ok(++frames < 100); return frames; };
    assert.ok(M.draw(e, t, 0.05, 0));
    assert.strictEqual(M.draw(e, t, 0.05, 0), false);

    M.act(t.s, 0, { a: 'discard', t: 33 });
    M.draw(e, t, 0.05, 0);
    const start = at('mj0d0').position.clone();
    assert.ok(start.z > 0.4, 'ubin buangan mulai dari tangan');
    assert.ok(!at('mj1h13').visible, 'ubin ambilan menunggu buangan mendarat');
    assert.ok(settle() > 5);
    assert.ok(at('mj0d0').scale.x > 1.4 && at('mj0d0').position.z < 0.36 && at('mj1h13').visible, 'buangan diperbesar di tengah');

    t.s = table();
    t.s.gid++;
    M.draw(e, t, 0.05, 0);
    assert.ok(!at('mj0h13').visible, 'permainan baru dibagikan bertahap');
    settle();
    M.act(t.s, 0, { a: 'discard', t: 5 });
    M.draw(e, t, 0.05, 0);
    settle();
    const pool = at('mj0d0').position.clone();
    M.act(t.s, 1, { a: 'skip' });
    M.act(t.s, 2, { a: 'pung' });
    M.draw(e, t, 0.05, 0);
    const claimed = [0, 1, 2].map((i) => at('mj2m' + i).position.clone().applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI));
    assert.ok(claimed.some((p) => p.distanceTo(pool) < 1e-6), 'buangan yang di-pung terbang dari kolam');
    settle();
    assert.ok(Math.abs(at('mj2m0').position.z - 0.44) < 1e-6);
  } finally { delete global.window; }
});

test('mahjong & domino: seluruh sisi ubin tetap tergambar di gaya HD', () => {
  const T = require('../lib/three.min.js'), restore = require('../hdgeo.js').install(T);
  const mat = () => new T.MeshStandardMaterial();
  const box = (T_, g, w, h, d) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat()); g.add(m); return m; };
  const mods = [[require('../mahjong.js'), 'mj0h0'], [require('../domino.js'), 'dm0_0']];
  global.window = { THREE: T, DDPartyApp: { box, part: (T_, g, geo) => { const m = new T.Mesh(geo, mat()); g.add(m); return m; }, dyn: (o) => o, canvasMap: () => null } };
  try {
    for (const [mod, name] of mods) {
      const geo = mod.build(T).getObjectByName(name).geometry, file = name;
      assert.strictEqual(geo.groups.reduce((n, g) => n + g.count, 0), geo.index.count, file);
      // grup muka (indeks material 1) benar-benar sisi atas
      const face = geo.groups.find((g) => g.materialIndex === 1), nor = geo.attributes.normal;
      for (let i = face.start; i < face.start + face.count; i++) assert.ok(nor.getY(geo.index.getX(i)) > 0.5, file);
    }
  } finally { restore(); delete global.window; }
});

test('mahjong: permainan komputer selalu selesai tanpa kehilangan ubin', () => {
  const def = P.GAMES.mahjong, env = { guest: false, humans: true, broadcast() {} };
  let won = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const t = { type: 'mahjong', seats: [null, null, null, null], s: M.create(null, seeded(seed)) };
    for (let i = 0; i < 2000 && t.s.phase !== 'over'; i++) { def.simulate('x', t, 2, env); assert.strictEqual(total(t.s), 136); }
    assert.strictEqual(t.s.phase, 'over');
    if (t.s.winner !== null) { won++; const w = t.s.winner; assert.ok(M.canWin(t.s.hands[w], t.s.melds[w].length)); }
  }
  assert.ok(won > 0);
});

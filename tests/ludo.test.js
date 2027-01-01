const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const L = require('../ludo.js');

const dice = (n) => () => (n - 0.5) / 6;
const rollAs = (s, n) => { s.wait = 0; return L.roll(s, s.turn, dice(n)); };

test('ludo: keluar markas butuh 6, dan 6 memberi giliran lagi', () => {
  const s = L.create();
  assert.ok(rollAs(s, 3));
  assert.strictEqual(s.turn, 1);
  assert.deepStrictEqual(s.tok[0], [-1, -1, -1, -1]);
  rollAs(s, 6);
  assert.deepStrictEqual(s.tok[1], [0, -1, -1, -1]);
  assert.strictEqual(s.turn, 1);
});

test('ludo: menangkap lawan di kotak biasa tetapi tidak di kotak aman', () => {
  const s = L.create();
  s.tok[0][0] = 2; s.tok[1][0] = 44; // kotak lintasan 5 = (13 + 44) % 52
  rollAs(s, 3);
  assert.strictEqual(s.tok[0][0], 5);
  assert.strictEqual(s.tok[1][0], -1);
  assert.strictEqual(s.turn, 0, 'menangkap memberi giliran lagi');
  s.tok[0][0] = 5; s.tok[1][0] = 47; // kotak bintang 8
  rollAs(s, 3);
  assert.strictEqual(s.tok[1][0], 47);
});

test('ludo: pilih bidak, harus pas untuk sampai, tiga kali 6 hangus, dan menang', () => {
  const s = L.create();
  s.tok[0] = [10, 20, L.END, L.END];
  rollAs(s, 2);
  assert.deepStrictEqual(s.choose, [0, 1]);
  assert.ok(!L.move(s, 0, 0), 'menunggu dadu mendarat');
  s.wait = 0;
  assert.ok(!L.move(s, 1, 0));
  assert.ok(L.move(s, 0, 1));
  assert.strictEqual(s.tok[0][1], 22);
  assert.deepStrictEqual(L.movable({ tok: [[54, -1, 55, L.END]] }, 0, 3), []);
  const t = L.create(); t.sixes = 2; t.tok[0][0] = 3;
  rollAs(t, 6);
  assert.strictEqual(t.tok[0][0], 3);
  assert.strictEqual(t.turn, 1);
  const w = L.create(); w.tok[0] = [L.END, L.END, L.END, 54];
  rollAs(w, 2);
  assert.strictEqual(w.winner, 0);
});

test('ludo: meja bisa dilepas lagi saat dipasang atau dibatalkan', () => {
  const fs = require('node:fs'), path = require('node:path');
  const T = require('../lib/three.min.js');
  // removeEnt asli dari scene.js: dipakai ketika perabot baru dipesan ke tukang
  const src = fs.readFileSync(path.join(__dirname, '..', 'scene.js'), 'utf8').match(/ {2}function removeEnt\(e\) \{[\s\S]*?\n {2}\}/)[0];
  const add = (g, geo, map) => { const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map })); g.add(m); return m; };
  global.window = { THREE: T, DDPartyApp: {
    box: (T_, g, w, h, d) => add(g, new T.BoxGeometry(w, h, d), null), dyn: (o) => o, canvasMap: () => new T.Texture(), pips: () => new T.Texture(),
    face: (T_, g, w, d, map) => add(g, new T.PlaneGeometry(w, d), map),
  } };
  try {
    const e = { g: L.build(T) }, ents = [e];
    const removeEnt = new Function('scene', 'lights', 'solids', 'discs', 'ents', src + '\nreturn removeEnt;')({ remove() {} }, new Set(), [], [], ents);
    removeEnt(e);
    assert.strictEqual(ents.length, 0);
  } finally { delete global.window; }
});

test('ludo: bidak melompat saat keluar, berjalan, dan terbang pulang setelah ditangkap', () => {
  const T = require('../lib/three.min.js');
  global.window = { THREE: T };
  try {
    const g = new T.Group(), add = (name) => { const m = new T.Object3D(); m.name = name; g.add(m); return m; };
    add('die');
    for (let o = 0; o < 4; o++) for (let i = 0; i < 4; i++) add('t' + o + i);
    const e = { g }, t = { s: L.create(), seats: ['me', null, null, null] };
    const a = g.getObjectByName('t00'), b = g.getObjectByName('t10');
    const run = (frames) => { let top = 0, moved = []; for (let n = 0; n < frames; n++) { L.draw(e, t, 0.05, 0); top = Math.max(top, a.position.y); moved.push([a.position.x, b.position.y]); } return { top, moved }; };
    t.s.tok[0][0] = 2; t.s.tok[1][0] = 44;
    run(30);
    const ground = a.position.y, from = a.position.x;
    rollAs(t.s, 3);
    const { top, moved } = run(60);
    assert.ok(top > ground + 0.02, 'melompat');
    assert.notStrictEqual(a.position.x, from);
    const flight = moved.findIndex(([, y]) => y > ground + 0.05);
    assert.ok(flight > 0 && Math.abs(moved[flight][0] - a.position.x) < 1e-6, 'lawan baru terbang setelah penangkap tiba');
    assert.ok(Math.abs(b.position.y - ground) < 1e-6);
  } finally { delete global.window; }
});

test('ludo: empat komputer bisa menyelesaikan permainan', () => {
  const t = P.newTable('ludo');
  t.seats[0] = 'me';
  const def = P.GAMES.ludo, env = { guest: false, humans: true, broadcast() {} };
  t.seats[0] = null;
  for (let i = 0; i < 100000 && t.s.winner === null; i++) def.simulate('x', t, 1, env);
  assert.notStrictEqual(t.s.winner, null);
  assert.ok(def.valid(t.s));
});

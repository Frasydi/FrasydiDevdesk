const test = require('node:test');
const assert = require('node:assert');
const G = require('../games.js');

const sq = (s) => (8 - +s[1]) * 8 + (s.charCodeAt(0) - 97);
function fen(f) {
  const [rows, t, c, e] = f.split(' ');
  return { b: rows.replace(/\//g, '').replace(/\d/g, (n) => '.'.repeat(+n)), t, c: c === '-' ? '' : c, e: e === '-' ? -1 : sq(e), h: 0, last: null };
}
function perft(s, d) {
  if (!d) return 1;
  let n = 0;
  for (let from = 0; from < 64; from++) {
    for (const to of G.legalMoves(s, from)) {
      const promos = s.b[from].toLowerCase() === 'p' && (to < 8 || to >= 56) ? 'qrbn' : ' ';
      for (const p of promos) n += perft(G.tryMove(s, from, to, p.trim()), d - 1);
    }
  }
  return n;
}
const run = (moves) => moves.split(' ').reduce((s, m) => { const n = G.tryMove(s, sq(m.slice(0, 2)), sq(m.slice(2, 4))); assert.ok(n, m); return n; }, G.newGame());

test('jumlah langkah legal cocok dengan angka perft baku (rokade, en passant, promosi, pin)', () => {
  assert.strictEqual(perft(G.newGame(), 3), 8902);
  assert.strictEqual(perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), 2), 2039);
  assert.strictEqual(perft(fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'), 3), 2812);
  assert.strictEqual(perft(fen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -'), 2), 264);
});

test('skakmat, pat, dan remis terdeteksi', () => {
  assert.strictEqual(G.status(run('f2f3 e7e5 g2g4 d8h4')), 'mate');
  assert.strictEqual(G.status(fen('7k/5Q2/6K1/8/8/8/8/8 b - -')), 'stalemate');
  assert.strictEqual(G.status(fen('7k/8/6K1/8/8/8/8/6B1 w - -')), 'draw');
  assert.strictEqual(G.status(G.newGame()), 'play');
});

test('catur hanya berjalan bila dua pemain berbeda duduk dan bergiliran', () => {
  const t = G.newTable(), move = (who, m) => G.tableOp(t, who, '', { a: 'move', f: sq(m.slice(0, 2)), to: sq(m.slice(2)) });
  assert.ok(G.tableOp(t, 'a', 'Ani', { a: 'sit', c: 'w' }));
  assert.ok(!G.tableOp(t, 'a', 'Ani', { a: 'sit', c: 'b' }), 'satu orang tidak bisa dua sisi');
  assert.ok(!move('a', 'e2e4'), 'belum ada lawan');
  assert.ok(!G.tableOp(t, 'b', 'Budi', { a: 'sit', c: 'w' }), 'kursi terisi');
  assert.ok(G.tableOp(t, 'b', 'Budi', { a: 'sit', c: 'b' }));
  assert.ok(!move('b', 'e7e5'), 'bukan gilirannya');
  assert.ok(!move('c', 'e2e4'), 'penonton');
  assert.ok(move('a', 'e2e4'));
  assert.ok(!G.tableOp(t, 'c', '', { a: 'reset' }));
  assert.ok(G.tableOp(t, 'b', '', { a: 'leave' }));
  assert.ok(!move('a', 'd2d4'));
});

const roll = (o, sec, kickers) => { for (let i = 0; i < sec * 60; i++) { G.stepBall(o, 1 / 60, kickers); if (o.goal) return true; } return false; };

test('bola: tendangan, gol lewat mulut gawang, dan pantulan dinding', () => {
  const o = G.newBall();
  assert.ok(G.stepBall(o, 1 / 60, [{ x: -0.4, z: 0, v: 4.6 }]));
  assert.ok(o.vx > 3, 'terdorong menjauhi penendang');
  o.x = 3; o.vx = 9;
  assert.ok(roll(o, 2), 'gol');
  assert.deepStrictEqual([o.s, o.x, o.vx], [[1, 0], 0, 0]);
  const w = Object.assign(G.newBall(), { x: 3, z: 2, vx: 9 });
  assert.ok(!roll(w, 4), 'di luar mulut gawang tidak gol');
  assert.ok(Math.abs(w.x) <= G.PITCH.hx && Math.abs(w.z) <= G.PITCH.hz);
});

test('lapangan hanya bisa di halaman: tidak menimpa ruangan dan tetap di dalam pagar', () => {
  const rooms = [{ x0: -8, x1: 8, z0: -6, z1: 6 }], yard = { x0: -26, x1: 26, z0: -26, z1: 27 };
  const inside = G.fitOutdoor(1, 0, 5, 3, rooms, yard);
  assert.ok(inside[0] - 5 >= 8 || inside[0] + 5 <= -8 || inside[1] - 3 >= 6 || inside[1] + 3 <= -6);
  assert.deepStrictEqual(G.fitOutdoor(18, 10, 5, 3, rooms, yard), [18, 10]);
  assert.deepStrictEqual(G.fitOutdoor(99, -99, 5, 3, rooms, yard), [21, -23]);
  assert.strictEqual(G.fitOutdoor(0, 0, 5, 3, [{ x0: -26, x1: 26, z0: -26, z1: 27 }], yard), null);
});

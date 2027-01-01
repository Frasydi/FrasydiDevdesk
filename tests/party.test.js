const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const N = require('../nature.js');

const play = (s) => { for (let i = 0; i < 2000 && s.moving; i++) P.carromStep(s, 0.016); };

test('karambol: pukulan berhenti, buah tetap di papan, giliran pindah bila tak ada yang masuk', () => {
  const s = P.carromSetup();
  assert.ok(P.carromShoot(s, 0, -Math.PI / 2, 0.7));
  assert.ok(!P.carromShoot(s, 0, 0, 0.5), 'tidak bisa memukul saat buah masih bergerak');
  play(s);
  assert.strictEqual(s.moving, false);
  s.discs.filter((d) => !d.in).forEach((d) => assert.ok(Math.abs(d.x) <= P.C.h && Math.abs(d.z) <= P.C.h));
  s.potted = []; P.carromResolve(s);
  assert.strictEqual(s.turn, 1);
});

test('karambol: pelanggaran mengembalikan buah, ratu memberi giliran, habis berarti menang', () => {
  const s = P.carromSetup(), white = s.discs.findIndex((d) => d.k === 'w');
  s.discs[white].in = true; s.potted = [0]; P.carromResolve(s);
  assert.strictEqual(s.discs[white].in, false);
  assert.strictEqual(s.turn, 1);
  s.discs[1].in = true; s.potted = [1]; P.carromResolve(s);
  assert.strictEqual(s.turn, 1);
  s.discs.forEach((d, i) => { if (d.k === 'b') { d.in = true; s.potted = [i]; } }); P.carromResolve(s);
  assert.strictEqual(s.winner, 1);
});

test('ular tangga: tangga, ular, pantulan 100, dan bonus angka 6', () => {
  assert.deepStrictEqual(P.ladderMove(0, 3), { landed: 3, to: 22 });
  assert.strictEqual(P.ladderMove(12, 5).to, 4);
  assert.strictEqual(P.ladderMove(97, 5).landed, 98);
  const s = P.newLadder();
  assert.ok(P.ladderRoll(s, 0, () => 0.99));
  assert.strictEqual(s.turn, 0);
  assert.ok(!P.ladderRoll(s, 0), 'tunggu bidak selesai berjalan');
  s.wait = 0; s.pos[0] = 96;
  P.ladderRoll(s, 0, () => 0.5);
  assert.strictEqual(s.winner, 0);
});

test('dadu: setiap angka bisa dibuat menghadap ke atas', () => {
  const T = require('../lib/three.min.js');
  const normals = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (let n = 1; n <= 6; n++) {
    const [x, z] = P.dieUp(n);
    const up = new T.Vector3(...normals[P.DIE_FACES.indexOf(n)]).applyEuler(new T.Euler(x, 0, z));
    assert.ok(up.y > 0.999, `angka ${n}`);
  }
});

test('kartu: tangan lawan tersembunyi dan aturan dijaga', () => {
  const s = P.newCards(), v = P.cardView(s, 1);
  assert.strictEqual(v.hand, s.hands[1]);
  assert.deepStrictEqual(v.counts, [7, 7, 7, 7]);
  assert.ok(!('hands' in v) && !('deck' in v) && !('pile' in v));
  assert.deepStrictEqual(P.cardView(s, -1).hand, []);
  assert.ok(!P.cardOp(s, 1, { a: 'draw' }), 'bukan gilirannya');
  s.pile = [{ c: 'r', v: '5' }]; s.color = 'r';
  s.hands[0] = [{ c: 'b', v: '7' }, { c: 'r', v: '+2' }, { c: 'w', v: 'wild' }];
  assert.ok(!P.cardOp(s, 0, { a: 'play', i: 0 }));
  assert.ok(!P.cardOp(s, 0, { a: 'play', i: 2, color: 'ungu' }));
  assert.ok(!P.cardOp(s, 0, { a: 'play', i: '__proto__' }));
  assert.ok(P.cardOp(s, 0, { a: 'play', i: 1 }));
  assert.strictEqual(s.hands[1].length, 9);
  assert.strictEqual(s.turn, 2);
});

test('kartu: komputer bisa menyelesaikan satu permainan', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const s = P.newCards(rnd);
  for (let i = 0; i < 3000 && s.winner === null; i++) assert.ok(P.cardOp(s, s.turn, P.cardCpu(s), rnd));
  assert.notStrictEqual(s.winner, null);
  assert.strictEqual(s.deck.length + s.pile.length + s.hands.flat().length, 108);
});

test('kartu: setelah juara 1 permainan lanjut sampai peringkat lengkap', () => {
  const s = P.newCards(), red = (v) => ({ c: 'r', v });
  s.pile = [red('5')]; s.color = 'r';
  s.hands = [[red('1')], [red('2'), red('3')], [red('4')], [red('rev'), red('6')]];
  assert.ok(P.cardOp(s, 0, { a: 'play', i: 0 }));
  assert.deepStrictEqual([s.ranks, s.winner, s.turn], [[0], null, 1]);
  P.cardOp(s, 1, { a: 'play', i: 0 });
  assert.ok(P.cardOp(s, 2, { a: 'play', i: 0 }));
  assert.deepStrictEqual([s.ranks, s.winner, s.turn], [[0, 2], null, 3]);
  // tinggal berdua: balik arah membuat pemain yang sama jalan lagi
  P.cardOp(s, 3, { a: 'play', i: 0 });
  assert.strictEqual(s.turn, 3);
  P.cardOp(s, 3, { a: 'play', i: 0 });
  assert.deepStrictEqual([s.ranks, s.winner], [[0, 2, 3, 1], 0]);
  assert.ok(!P.cardOp(s, 1, { a: 'draw' }));
});

test('ular tangga: bidak melangkah satu per satu dan giliran menunggu animasinya', () => {
  assert.deepStrictEqual(P.ladderPath(0, 3), [1, 2, 3]);
  assert.deepStrictEqual(P.ladderPath(98, 4), [99, 100, 99, 98]);
  const s = P.newLadder();
  P.ladderRoll(s, 0, () => 0.4); // 3: naik tangga ke 22
  assert.deepStrictEqual(s.last, { seat: 0, from: 0, die: 3 });
  assert.ok(s.wait > P.LADDER_TIME.roll + 3 * P.LADDER_TIME.step + P.LADDER_TIME.jump);
});

test('masak: ketuk, tunggu, gosong, dan bahan dari panen', () => {
  const s = P.newCooking();
  assert.ok(!P.cookOp(s, { a: 'start', recipe: '__proto__' }));
  assert.ok(P.cookOp(s, { a: 'start', recipe: 'sup' }));
  for (let i = 0; i < 5; i++) assert.ok(P.cookOp(s, { a: 'tap' }));
  assert.ok(!P.cookOp(s, { a: 'tap' }), 'belum matang');
  assert.strictEqual(P.cookStep(s, 6), true);
  assert.ok(P.cookOp(s, { a: 'tap' }));
  for (let i = 0; i < 4; i++) P.cookOp(s, { a: 'tap' });
  assert.deepStrictEqual([s.result, s.served, s.recipe], ['sup', 1, null]);
  P.cookOp(s, { a: 'start', recipe: 'bakar' });
  for (let i = 0; i < 3; i++) P.cookOp(s, { a: 'tap' });
  P.cookStep(s, 60);
  assert.strictEqual(s.result, 'gosong');
  const stock = N.stockOf({ tomat: 2 }, 3, { tomat: 2, ikan: 1 });
  assert.deepStrictEqual(stock, { tomat: 0, wortel: 0, bunga: 0, ikan: 2 });
  assert.ok(P.canCook(stock, 'bakar') && !P.canCook(stock, 'sup'));
});

test('kursi: duduk, penuh, hanya yang duduk bisa beraksi', () => {
  const t = P.newTable('karambol');
  assert.ok(P.seatOp(t, 'a', 'A', { a: 'sit' }));
  assert.ok(P.seatOp(t, 'b', 'B', { a: 'sit' }));
  assert.ok(!P.seatOp(t, 'c', 'C', { a: 'sit' }));
  assert.ok(!P.seatOp(t, 'b', 'B', { a: 'shot', x: 0, angle: 1, power: 0.5 }), 'bukan gilirannya');
  assert.ok(!P.seatOp(t, 'c', 'C', { a: 'reset' }));
  assert.ok(P.seatOp(t, 'a', 'A', { a: 'leave' }));
  assert.strictEqual(t.seats[0], null);
});

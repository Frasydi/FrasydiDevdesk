const test = require('node:test');
const assert = require('node:assert');
const D = require('../tetris.js');
const A = require('../arcade.js');

const full = 'G'.repeat(9) + '.';
// balok I tegak mengisi kolom kanan
function tetrisReady(s) {
  s.board.splice(-4, 4, full, full, full, full);
  s.piece = { type: 'I', size: 4, cells: [[0, 0], [0, 1], [0, 2], [0, 3]], x: 9, y: 0 };
  return s;
}

test('benih sama menghasilkan urutan balok sama', () => {
  assert.deepStrictEqual([D.create(5).piece.type, D.create(5).queue], [D.create(5).piece.type, D.create(5).queue]);
});

test('empat baris sekaligus: bersih, dapat skor, dan mengirim 4 baris serangan', () => {
  const s = tetrisReady(D.create(1));
  D.hardDrop(s);
  assert.strictEqual(s.lines, 4);
  assert.ok(s.score >= 800);
  assert.strictEqual(s.attack, 4);
  assert.ok(s.board.every((r) => r === '.'.repeat(10)));
});

test('baris sampah tertangkis oleh baris yang dibersihkan, sisanya naik dari bawah', () => {
  let s = tetrisReady(D.create(1));
  D.addGarbage(s, 3);
  D.hardDrop(s);
  assert.deepStrictEqual([s.pending, s.attack], [0, 1]);
  s = D.create(1);
  D.addGarbage(s, 2);
  D.hardDrop(s);
  assert.strictEqual(s.board[19].split('G').length - 1, 9);
  assert.strictEqual(s.board[19], s.board[18]);
});

test('mabar: saling terlihat, mulai bersama, serangan sampai, yang penuh kalah', () => {
  let now = 10000;
  const nets = {}, players = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Budi' }];
  const make = (me) => D.createNet({
    now: () => now,
    net: () => ({ status: 'online', room: {}, me, players, send: (m) => nets[m.to].receive({ from: me, data: m.data }) }),
  });
  nets.a = make('a'); nets.b = make('b');
  // b belum membuka tetris: tidak menjawab
  nets.a.update(0);
  assert.deepStrictEqual(nets.a.lobby(), []);
  now += 2500; nets.b.update(0); nets.a.update(0);
  assert.deepStrictEqual(nets.a.lobby().map((p) => p.name), ['Budi']);
  assert.strictEqual(nets.a.start(), true);
  assert.strictEqual(nets.b.match.seed, nets.a.match.seed);

  tetrisReady(nets.a.match.game);
  D.hardDrop(nets.a.match.game);
  now += 200; nets.a.update(0.01);
  assert.strictEqual(nets.b.match.game.pending, 4);

  nets.b.match.game.over = true;
  now += 200; nets.b.update(0.01); nets.a.update(0.01);
  assert.strictEqual(nets.b.match.result, 'Kamu kalah');
  assert.strictEqual(nets.a.match.result, 'Kamu menang!');
});

test('menu arcade: tiga game, tombol 1-3 memilih, Menu kembali', () => {
  const left = [];
  const fake = (name) => () => ({ draw: (ui) => ui.label(name), onKey: () => true, leave: () => left.push(name) });
  global.window = {
    DDPlay: { arcade: fake('ular'), tone() {} }, DDFighterUI: { page: fake('fighting') },
    DDTetris: { page: fake('tetris'), createNet: () => ({}) },
  };
  try {
    const page = A.page({}, { muted: () => true });
    const seen = () => { const ids = [], clicks = {}; page.draw({ label: (id) => ids.push(id), button: (id, o) => { ids.push(id); clicks[id] = o.onClick; } }); return { ids, clicks }; };
    assert.deepStrictEqual(A.GAMES.map((g) => g[0]), ['ular', 'tetris', 'fighting']);
    assert.ok(seen().ids.includes('menu-fighting'));
    assert.strictEqual(page.onKey({ key: '2' }), true);
    let now = seen();
    assert.ok(now.ids.includes('tetris'));
    now.clicks['menu-back']();
    assert.deepStrictEqual(left, ['tetris']);
    seen().clicks['menu-ular']();
    assert.ok(seen().ids.includes('ular'));
    page.onClose();
    assert.deepStrictEqual(left, ['tetris', 'ular']);
  } finally { delete global.window; }
});

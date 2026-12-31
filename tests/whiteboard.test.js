const test = require('node:test');
const assert = require('node:assert');
const { SEG, createBoard, apply, ordered, segment } = require('../whiteboard.js');

const HOST = 'h', A = 'a', B = 'b';
const seg = (id, p, extra = {}, msg = {}) => ({ k: 'seg', ...msg, s: { id, c: 0, w: 8, at: 0, p, ...extra } });

test('potongan goresan digabung sesuai offset, hanya pemiliknya yang boleh mengubah', () => {
  const b = createBoard();
  assert.ok(apply(b, seg('x', [1, 2]), A, HOST));
  assert.ok(apply(b, seg('x', [3, 4], { at: 2 }), A, HOST));
  assert.deepStrictEqual(b.strokes.get('x').p, [1, 2, 3, 4]);
  assert.ok(!apply(b, seg('x', [9, 9]), B, HOST));
  assert.ok(!apply(b, { k: 'del', id: 'x' }, B, HOST));
  assert.ok(apply(b, { k: 'del', id: 'x' }, A, HOST));
  // potongan yang terlambat tidak menghidupkan goresan yang sudah dihapus
  assert.ok(!apply(b, seg('x', [5, 6], { at: 4 }), A, HOST));
  assert.strictEqual(b.strokes.size, 0);
});

test('hanya host yang bisa menghapus semua dan mengirim atas nama orang lain', () => {
  const b = createBoard();
  apply(b, seg('x', [1, 1], { o: B }), A, HOST);
  assert.strictEqual(b.strokes.get('x').owner, A);
  assert.ok(!apply(b, { k: 'clear' }, A, HOST));
  assert.ok(apply(b, { k: 'clear' }, HOST, HOST));
  assert.strictEqual(b.strokes.size, 0);
});

test('data tidak valid ditolak', () => {
  const b = createBoard();
  for (const bad of [seg('x', [1]), seg('x', [1, -5]), seg('x', [1, 1.5]), seg('x', [1, 1], { c: 99 }), seg('x', [1, 1], { at: 1 }), seg('x', new Array(SEG + 2).fill(1))]) {
    assert.ok(!apply(b, bad, A, HOST));
  }
  assert.strictEqual(b.strokes.size, 0);
});

test('sinkronisasi dari host: potongan muat di batas rtc dan berurutan sebelum goresan baru', () => {
  const src = createBoard();
  const long = Array.from({ length: SEG * 2 + 10 }, () => 1600);
  apply(src, seg('old', long.slice(0, SEG)), B, HOST);
  apply(src, seg('old', long.slice(SEG, SEG * 2), { at: SEG }), B, HOST);
  apply(src, seg('old', long.slice(SEG * 2), { at: SEG * 2 }), B, HOST);

  const dst = createBoard();
  apply(dst, seg('new', [5, 5]), A, HOST);
  for (let at = 0; at < long.length; at += SEG) {
    const data = { wb: 1, k: 'seg', i: 0, s: segment(src.strokes.get('old'), at) };
    assert.ok(JSON.stringify(data).length < 4096);
    assert.ok(apply(dst, data, HOST, HOST));
  }
  assert.deepStrictEqual(dst.strokes.get('old').p, long);
  assert.strictEqual(dst.strokes.get('old').owner, B);
  assert.deepStrictEqual(ordered(dst).map((s) => s.id), ['old', 'new']);
});

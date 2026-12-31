const test = require('node:test');
const assert = require('node:assert');
const { fitDistance, windowStart, ellipsis } = require('../screen3d.js');

const width = (s) => s.length * 10;

test('kamera mundur sampai sisi terlebar muat', () => {
  // fov 90° → tan 45° = 1
  const corners = [[-400, -100, 0], [400, 100, 0]];
  assert.ok(Math.abs(fitDistance(corners, 0, 0, 90, 2, 1) - 200) < 1e-9);
  assert.ok(Math.abs(fitDistance(corners, 0, 0, 90, 1, 1) - 400) < 1e-9);
});

test('benda yang menonjol ke depan dan kamera miring butuh jarak lebih', () => {
  const flat = fitDistance([[500, 340, 0]], 0, 0, 70, 1.6, 1);
  assert.ok(Math.abs(fitDistance([[500, 340, 100]], 0, 0, 70, 1.6, 1) - flat - 100) < 1e-9);
  assert.ok(fitDistance([[500, 340, 0]], 0, 0.3, 70, 1.6, 1) > flat);
});

test('teks panjang digulir mengikuti kursor dan dipotong dengan elipsis', () => {
  assert.strictEqual(windowStart('abcdefgh', 8, 50, width), 3);
  assert.strictEqual(windowStart('abcdefgh', 2, 50, width), 0);
  assert.strictEqual(ellipsis('abc', 50, width), 'abc');
  assert.strictEqual(ellipsis('abcdefgh', 50, width), 'abcd…');
});

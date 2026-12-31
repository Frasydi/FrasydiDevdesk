const test = require('node:test');
const assert = require('node:assert');
const { move, zoomFov } = require('../photo.js');

const cam = () => ({ x: 0, y: 1.6, z: 0, yaw: 0 });
const origin = { x: 0, z: 0 };

test('kamera foto bergerak searah pandang dan tidak lebih cepat saat diagonal', () => {
  const a = move(cam(), new Set(['w']), 1, origin);
  assert.ok(a.z < -1.7 && Math.abs(a.x) < 1e-9);
  const b = move(cam(), new Set(['w', 'd']), 1, origin);
  assert.ok(Math.abs(Math.hypot(b.x, b.z) - 1.8) < 1e-9);
});

test('kamera foto dibatasi jangkauan dan tinggi', () => {
  const c = cam(), keys = new Set(['s', 'e', 'shift']);
  for (let i = 0; i < 100; i++) move(c, keys, 0.5, origin);
  assert.ok(Math.hypot(c.x, c.z) <= 10 + 1e-9);
  assert.strictEqual(c.y, 7);
  for (let i = 0; i < 100; i++) move(c, new Set(['q']), 0.5, origin);
  assert.strictEqual(c.y, 0.25);
});

test('zoom foto dibatasi', () => {
  assert.strictEqual(zoomFov(70, 1e5), 90);
  assert.strictEqual(zoomFov(70, -1e5), 15);
});

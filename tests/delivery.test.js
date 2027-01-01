const test = require('node:test');
const assert = require('node:assert');
const D = require('../delivery.js');

// dinding di z=5 dengan satu pintu di x 2..4
const wall = (x, z) => z > 4.6 && z < 5.4 && !(x > 2 && x < 4);

test('tukang berjalan memutar lewat pintu dan berhenti di dekat tujuan', () => {
  const path = D.findPath(wall, { x: -4, z: 10 }, { x: -4, z: 0 });
  assert.ok(path.length > 2);
  assert.ok(path.some((p) => p.x > 2 && p.x < 4 && Math.abs(p.z - 5) < 1.5), 'lewat celah pintu');
  assert.ok(path.every((p) => !wall(p.x, p.z)));
  const end = path[path.length - 1];
  assert.ok(Math.hypot(end.x + 4, end.z) <= 0.9);
});

test('untuk bangunan tukang berhenti di luar area, dan null bila terkurung', () => {
  const site = { x: 10, z: 0, hw: 3, hd: 3 };
  const end = D.findPath(() => false, { x: 10, z: 12 }, site, 0.4, 1).pop();
  assert.ok(end.z > 3.3 && end.z <= 4.01, String(end.z));
  assert.strictEqual(D.findPath((x, z) => Math.abs(z - 5) < 0.4, { x: 0, z: 10 }, { x: 0, z: 0 }), null);
});

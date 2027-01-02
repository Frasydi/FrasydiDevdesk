const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const { cull } = require('../debugview.js');

test('debug culling hanya menyisakan yang digambar kamera pemain, lalu memulihkannya', () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, 0.1, 50);
  const box = (z, parent = scene) => { const m = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial()); m.position.z = z; parent.add(m); return m; };
  const front = box(-5), behind = box(5), child = box(-10, behind), off = box(-5);
  off.visible = false;
  scene.updateMatrixWorld(true);

  const s = cull(T, scene, camera);
  assert.deepStrictEqual([s.drawn, s.total, s.tris], [2, 4, 24]);
  assert.deepStrictEqual([front.layers.mask, behind.layers.mask, child.layers.mask], [1, 0, 1]);
  assert.strictEqual(behind.visible, true);

  s.restore();
  assert.strictEqual(behind.layers.mask, 1);
});

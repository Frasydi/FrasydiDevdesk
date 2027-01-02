const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const P = require('../perf.js');

const box = (color, x, parent, o) => {
  const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial(Object.assign({ color }, o)));
  m.position.x = x; parent.add(m); return m;
};

test('bake menggabung mesh diam tanpa mengubah bentuk, warna, dan subgrup animasi', () => {
  const root = new T.Group(), hinge = new T.Group();
  box(0xff0000, 0, root); box(0x00ff00, 3, root);
  const animated = box(0x0000ff, 6, root); animated.userData.dyn = true;
  const live = new T.MeshStandardMaterial(); live.userData.dyn = true;
  box(0, 9, root).material = live; box(0, 12, root).material = live;
  root.add(hinge); box(0x111111, 0, hinge); box(0x222222, 2, hinge);
  const before = new T.Box3().setFromObject(root);
  P.bake(T, root);
  assert.strictEqual(root.children.length, 4);
  assert.strictEqual(hinge.children.length, 1);
  assert.ok(root.children.includes(animated) && root.children.some((c) => c.material === live));
  assert.ok(new T.Box3().setFromObject(root).equals(before));
  const merged = root.children.find((c) => c.isMesh && c.material.vertexColors);
  const col = merged.geometry.attributes.color;
  assert.deepStrictEqual([col.getX(0), col.getY(0)], [1, 0]);
  assert.deepStrictEqual([col.getX(col.count - 1), col.getY(col.count - 1)], [0, 1]);
});

test('bake deep menjaga posisi dunia dan arah segitiga pada skala negatif', () => {
  const root = new T.Group(), flipped = new T.Group();
  flipped.scale.x = -1; flipped.position.x = 5; root.add(flipped);
  box(0xffffff, 1, flipped); box(0xffffff, 0, root);
  const before = new T.Box3().setFromObject(root);
  P.bake(T, root, { deep: true });
  const merged = root.children.find((c) => c.isMesh);
  assert.ok(new T.Box3().setFromObject(root).equals(before));
  const g = merged.geometry, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
  for (let i = 0; i < g.attributes.position.count; i += 3) {
    a.fromBufferAttribute(g.attributes.position, i); b.fromBufferAttribute(g.attributes.position, i + 1); c.fromBufferAttribute(g.attributes.position, i + 2);
    n.fromBufferAttribute(g.attributes.normal, i);
    assert.ok(b.sub(a).cross(c.sub(a)).dot(n) > 0);
  }
});

test('kolam lampu memakai K lampu terkuat dan mengabaikan grup tersembunyi', () => {
  const scene = new T.Scene(), hidden = new T.Group(); hidden.visible = false; scene.add(hidden);
  const pool = P.createLightPool(T, scene, 1);
  const lamp = (intensity, x, parent) => { const l = pool.add(new T.PointLight(0xffffff, intensity, 10)); l.position.x = x; parent.add(l); return l; };
  lamp(5, 1, scene); lamp(5, 8, scene); lamp(100, 0, hidden);
  pool.update(new T.Vector3(), 0.016);
  const on = () => scene.children.filter((o) => o.isPointLight && o.visible);
  assert.strictEqual(on().length, 1);
  assert.deepStrictEqual([on()[0].position.x, on()[0].intensity], [1, 5]);
  for (let i = 0; i < 60; i++) pool.update(new T.Vector3(8, 0, 0), 0.05);
  assert.strictEqual(on()[0].position.x, 8);
});

test('pemanasan menggambar semua objek untuk cermin dan layar lalu memulihkan culling', () => {
  const scene = new T.Scene(), mesh = box(0xffffff, 0, scene), always = box(0xffffff, 0, scene), rt = {}, seen = [];
  always.frustumCulled = false;
  const renderer = {
    rt: null, clippingPlanes: [],
    getRenderTarget() { return this.rt; }, setRenderTarget(t) { this.rt = t; },
    render() { seen.push([this.rt, this.clippingPlanes.length, mesh.frustumCulled]); },
  };
  P.warmUp(T, renderer, scene, new T.PerspectiveCamera(), rt);
  assert.deepStrictEqual(seen, [[rt, 1, false], [null, 0, false]]);
  assert.deepStrictEqual([mesh.frustumCulled, always.frustumCulled, renderer.rt], [true, false, null]);

  // dengan post-processing, frame utama dikompilasi lewat draw, bukan render langsung ke layar
  seen.length = 0;
  let drawn = 0;
  P.warmUp(T, renderer, scene, new T.PerspectiveCamera(), rt, () => { drawn++; });
  assert.deepStrictEqual([seen.length, drawn], [1, 1]);
});

test('rasterisasi oklusi menandai hanya sel layar yang tertutup dari kamera', () => {
  // layar 4x2 satuan, grid 4x2 sel, kamera 4 satuan di depan
  const cam = { x: 0, y: 0, z: 4 }, V = (x, y, z) => ({ x, y, z });
  const run = (a, b, c, side) => { const hid = new Uint8Array(8); P.rasterTri(hid, 4, 2, 4, 2, cam, a, b, c, side); return hid.join(''); };
  // segitiga di sisi kiri, di tengah jalan: ukurannya membesar 2x saat diproyeksikan ke layar
  const big = [V(-2, -1, 2), V(0, -1, 2), V(-2, 3, 2)];
  assert.strictEqual(run(...big, 1), '10001000');
  assert.strictEqual(run(...big, -1), '00000000');
  assert.strictEqual(run(big[0], big[2], big[1], 0), '10001000');
  // di belakang layar atau di belakang kamera tidak menutupi apa pun
  assert.strictEqual(run(V(-9, -9, -1), V(9, -9, -1), V(0, 9, -1), 0), '00000000');
  assert.strictEqual(run(V(-9, -9, 5), V(9, -9, 5), V(0, 9, 5), 0), '00000000');
  // melintasi bidang kamera: tetap dipotong dengan benar, bukan terbalik
  assert.strictEqual(run(V(-9, -0.1, 2), V(9, -0.1, 2), V(0, -0.1, 8), 0), '00001111');
});

test('target cermin mengikuti ukuran di layar tanpa bolak-balik di perbatasan', () => {
  assert.strictEqual(P.mirrorHeight(180, 1536, 1536), 384);
  assert.strictEqual(P.mirrorHeight(900, 384, 1536), 1536);
  // sedikit di bawah batas: tetap; jauh di bawah: turun
  assert.strictEqual(P.mirrorHeight(590, 1536, 1536), 1536);
  assert.strictEqual(P.mirrorHeight(400, 1536, 1536), 768);
});

test('portal clipping: benda di luar bingkai pintu tidak dirender', () => {
  const cam = new T.PerspectiveCamera(70, 1, 0.05, 100); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  const door = (x) => P.screenRect(cam, [[x - 0.5, -1, -3], [x + 0.5, -1, -3], [x + 0.5, 1, -3], [x - 0.5, 1, -3]]);
  const at = (x, z = -6) => new T.Box3(new T.Vector3(x - 0.3, -0.3, z - 0.3), new T.Vector3(x + 0.3, 0.3, z + 0.3));
  const rects = [door(0)];
  assert.strictEqual(P.seenThrough(cam, at(0), rects), true);
  assert.strictEqual(P.seenThrough(cam, at(3), rects), false);
  assert.strictEqual(P.seenThrough(cam, at(0, 6), rects), false);
  assert.strictEqual(door(20), null);
  // kusen yang sebagian di belakang kamera tetap dipotong benar, bukan dianggap selayar
  const side = P.screenRect(cam, [[1, -1, 1], [1, -1, -3], [1, 1, -3], [1, 1, 1]]);
  assert.ok(side[0] > 0.4, String(side));
});

test('resolusi adaptif turun saat berat, pulih di 60Hz, dan menunda bila gagal', () => {
  const s = P.createResScaler({ min: 0.75, max: 1.5 });
  let now = 0;
  const run = (frameSec, ms) => { const changes = []; for (const end = now + ms; now < end; now += 16) { const v = s.sample(frameSec, now); if (v !== null) changes.push({ v, now }); } return changes; };
  run(0.033, 8000);
  assert.strictEqual(s.value, 0.75);
  const up = run(1 / 60, 12000);
  assert.ok(up.length > 0 && s.value > 0.75);
  run(0.033, 3000);
  const low = s.value, from = now, again = run(1 / 60, 30000);
  assert.ok(again[0].v > low && again[0].now - from > 10000);
});

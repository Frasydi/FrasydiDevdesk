const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const H = require('../hd.js');
const P = require('../postfx.js');
const Fx = require('../hdfx.js');
const O = require('../outdoor.js');

const DAY = { top: 0x4a8fe0, horizon: 0xbfd8f0, night: 0, cloud: 0.2, sun: [0.3, 0.8, -0.52] };
const NIGHT = { top: 0x05061a, horizon: 0x1a1c3a, night: 1, cloud: 0.2, sun: [0.3, 0.8, -0.52] };
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };

test('langit HDR: terbatas, matahari jauh lebih terang dari sisi berlawanan, malam lebih gelap', () => {
  const toSun = H.skyColor(DAY.sun, DAY), away = H.skyColor(norm([-0.3, 0.5, 0.52]), DAY);
  assert.ok(toSun.every(Number.isFinite) && away.every(Number.isFinite));
  assert.ok(lum(toSun) > 5 && lum(toSun) > lum(away) * 8, `${lum(toSun)} vs ${lum(away)}`);
  const up = [0, 1, 0];
  assert.ok(lum(H.skyColor(up, NIGHT)) < lum(H.skyColor(up, DAY)) * 0.5);
  assert.ok(lum(H.skyColor(norm([1, -0.3, 0]), DAY)) < lum(H.skyColor(norm([1, 0.02, 0]), DAY)), 'di bawah cakrawala lebih gelap');
});

test('skyPixels mengisi seluruh tekstur dengan alfa 1', () => {
  const out = H.skyPixels(16, 8, DAY, new Float32Array(16 * 8 * 4));
  assert.strictEqual(out.length, 512);
  assert.ok(out.every(Number.isFinite));
  for (let i = 3; i < out.length; i += 4) assert.strictEqual(out[i], 1);
  assert.ok(out.some((v, i) => i % 4 === 0 && v > 0.05));
});

test('pantulan planar: titik di lantai jatuh di koordinat layar yang sama pada kamera asli dan cermin', () => {
  const cam = new T.PerspectiveCamera(70, 1.6, 0.05, 200); cam.position.set(2, 1.7, 3); cam.lookAt(-1, 0.4, -2); cam.updateMatrixWorld();
  const virt = new T.PerspectiveCamera(), tm = new T.Matrix4();
  assert.strictEqual(H.reflection(T, cam, virt, tm), true);
  // kamera cermin membalik sumbu x gambar; titik lantai tetap di tinggi layar yang sama
  for (const [x, z] of [[-0.7, -1.4], [1.5, -3], [0, 0.5]]) {
    const w = new T.Vector3(x, 0, z), real = w.clone().project(cam), uv = w.clone().applyMatrix4(tm);
    assert.ok(Math.abs(uv.x - (0.5 - real.x * 0.5)) < 1e-4 && Math.abs(uv.y - (real.y * 0.5 + 0.5)) < 1e-4, `${[x, z]}: ${uv.toArray()} vs ${real.toArray()}`);
  }
  // titik di atas lantai terproyeksi di sisi yang berbeda (cerminan), bukan di tempat yang sama
  const above = new T.Vector3(0.4, 0.8, -1), a = above.clone().applyMatrix4(tm), r = above.clone().project(cam);
  assert.ok(Math.abs(a.y - (r.y * 0.5 + 0.5)) > 0.01);
  cam.position.y = -1; cam.updateMatrixWorld();
  assert.strictEqual(H.reflection(T, cam, virt, tm), false);
});

test('potongan shader HD seimbang dan memakai chunk three.js yang ada', () => {
  for (const [name, src] of Object.entries(H.PARTS)) {
    assert.strictEqual((src.match(/\{/g) || []).length, (src.match(/\}/g) || []).length, name + ' kurung kurawal');
    assert.strictEqual((src.match(/\(/g) || []).length, (src.match(/\)/g) || []).length, name + ' kurung');
  }
  assert.ok(T.ShaderChunk.lights_fragment_begin.includes('RE_Direct'), 'hook SSS bergantung pada RE_Direct');
  assert.ok(T.ShaderChunk.tonemapping_fragment && T.ShaderChunk.normal_fragment_maps);
});

test('efek benda HD menyala hanya di gaya HD dan bisa dikembalikan ke Kartun', () => {
  const scene = new T.Scene(), glass = new T.MeshStandardMaterial();
  const water = new T.Mesh(new T.BoxGeometry(1, 1, 1), glass); water.userData.hdWater = true;
  const bed = new T.Mesh(new T.BoxGeometry(1, 1, 1), glass); bed.userData.hdOnly = true; bed.visible = false;
  scene.add(water, bed);
  const lamp = Fx.practical(T, scene, 0xffd27a, 2, 3, [0, 1, 0]);
  const fx = Fx.create(T, scene), cfg = { hdWater: true, hdLamps: true, hdSteam: false, hdSoftbox: true };
  assert.strictEqual(lamp.intensity, 0);
  fx.configure(cfg, true); fx.dress(scene);
  assert.ok(water.material.isMeshPhysicalMaterial && water.material.transmission === 1);
  assert.deepStrictEqual([lamp.intensity, bed.visible, fx.state.softbox], [2, true, true]);
  fx.update(0.02, [], new T.Vector3(40, 1, 0));
  assert.strictEqual(water.material, glass, 'air jauh tidak memakai transmisi');
  fx.update(0.02, [], new T.Vector3(0, 1, 5));
  assert.strictEqual(water.material, glass, 'air di seberang ruangan tidak memicu render tambahan');
  fx.update(0.02, [], new T.Vector3(2, 1, 0));
  assert.strictEqual(water.material.transmission, 1);
  fx.configure(cfg, false);
  assert.strictEqual(water.material, glass);
  assert.deepStrictEqual([lamp.intensity, bed.visible, fx.state.softbox], [0, false, false]);
});

test('taburan instance tetap di dalam halaman', () => {
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const list = O.scatterPoints(rand, 500, 20, 18);
  assert.ok(list.length > 0 && list.length <= 500);
  const flat = list.map((p) => (Array.isArray(p) ? p : [p.x, p.z]));
  assert.ok(flat.every(([x, z]) => Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= 20 && z >= -20 && z <= 18));
});

test('transisi cahaya dalam ↔ luar rumah bertahap dan sampai tujuan', () => {
  const blend = P.createLightBlend(T), inDir = new T.Vector3(0, 2, 0), outDir = new T.Vector3(1, 0, 0);
  const warm = new T.Color(1, 0.9, 0.7), cool = new T.Color(0.5, 0.6, 1);
  const step = (out) => blend.update(1 / 60, out, inDir, warm, outDir, cool);
  assert.ok(step(false).dir.y > 0.999, 'frame pertama langsung sesuai posisi');
  const indoor = step(false).amount;
  let s = step(true), prev = s.amount;
  assert.ok(s.amount - indoor < 0.05 && s.dir.y > 0.99, 'tidak melompat saat keluar');
  for (let i = 0; i < 300; i++) { s = step(true); assert.ok(s.amount >= prev); prev = s.amount; }
  assert.ok(s.amount === 1 && s.dir.x > 0.999 && s.color.equals(cool));
  assert.ok(step(false).amount > 0.95, 'masuk lagi juga bertahap');
});

test('post-processing: semua shader baru punya main dan uniform yang dipakai komposit', () => {
  assert.strictEqual(P.needsPost({ aa: 'off', ao: 0, dof: 1 }), true);
  for (const k of ['RAYS', 'MBLUR', 'FOCUS', 'DOF', 'COMPOSITE']) assert.ok(/void main\(\)/.test(P.SHADERS[k]), k);
  for (const u of ['tRays', 'tDepth', 'raysAmt', 'hazeAmt', 'lightView', 'chroma', 'grain']) assert.ok(P.SHADERS.COMPOSITE.includes('uniform') && P.SHADERS.COMPOSITE.includes(u), u);
  assert.strictEqual(P.needsPost({ aa: 'off', ao: 0, bloom: 0, grade: false, vignette: false, sharpen: false }), false);
  assert.strictEqual(P.needsPost({ aa: 'off', ao: 0, bloom: 0, grade: false, vignette: false, sharpen: false, blur: 1 }), true);
  assert.strictEqual(P.needsPost({ aa: 'off', ao: 0, bloom: 0, grade: false, vignette: false, sharpen: false, rays: 2 }), true);
});

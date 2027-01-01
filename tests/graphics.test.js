const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const G = require('../graphics.js');
const P = require('../perf.js');

test('GTX 1060 laptop mendapat preset Tinggi, iGPU Rendah, RTX baru Ultra', () => {
  const pc = (gpu, o) => G.recommend({ gpu, cores: 8, memory: 8, pixels: 1920 * 1080, ...o });
  assert.strictEqual(pc('ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 (0x00001C20) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'high');
  assert.strictEqual(pc('ANGLE (Intel, Intel(R) HD Graphics 630 (0x0000591B) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'low');
  assert.strictEqual(pc('Intel(R) Iris(R) Xe Graphics'), 'medium');
  assert.strictEqual(pc('NVIDIA GeForce GTX 1650'), 'medium');
  assert.strictEqual(pc('NVIDIA GeForce RTX 4070 Laptop GPU'), 'ultra');
  assert.strictEqual(pc('NVIDIA GeForce RTX 4070', { pixels: 3840 * 2160 }), 'high');
  assert.strictEqual(pc('NVIDIA GeForce GTX 1060', { cores: 2 }), 'medium');
  assert.strictEqual(pc('Google SwiftShader'), 'low');
  assert.strictEqual(G.shortGpu('ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 (0x00001C20) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'NVIDIA GeForce GTX 1060');
});

test('pengaturan tersimpan: auto mengikuti rekomendasi, kustom divalidasi', () => {
  assert.deepStrictEqual(G.resolve(null, 'high').cfg, G.PRESETS.high);
  assert.deepStrictEqual(G.resolve({ preset: 'low' }, 'high').cfg, G.PRESETS.low);
  assert.strictEqual(G.resolve({ preset: 'ngawur' }, 'medium').preset, 'auto');
  const s = G.resolve({ preset: 'custom', custom: { shadow: 4096, aa: 'salah', bloom: 0 } }, 'high');
  assert.deepStrictEqual([s.cfg.shadow, s.cfg.aa, s.cfg.bloom], [4096, G.PRESETS.high.aa, 0]);
  // setiap nilai preset harus ada di pilihan panel
  for (const cfg of Object.values(G.PRESETS)) for (const [k, , opts] of G.FIELDS) assert.ok(opts.some(([v]) => v === cfg[k]), k);
});

test('gaya grafis: kartun bawaan, HD tersimpan dan opsi HD ada di semua preset', () => {
  assert.strictEqual(G.resolve(null, 'high').style, 'cartoon');
  assert.strictEqual(G.resolve({ preset: 'low', style: 'hd' }, 'high').style, 'hd');
  assert.strictEqual(G.resolve({ style: 'aneh' }, 'high').style, 'cartoon');
  for (const cfg of Object.values(G.PRESETS)) for (const [k] of G.HD_FIELDS) assert.ok(k in cfg, k);
  const c = G.resolve({ preset: 'custom', style: 'hd', custom: { hdRays: 2, hdBlur: 9 } }, 'low').cfg;
  assert.deepStrictEqual([c.hdRays, c.hdBlur], [2, G.PRESETS.low.hdBlur]);
});

test('jumlah slot lampu bisa diubah tanpa kehilangan sumber cahaya', () => {
  const scene = new T.Scene(), pool = P.createLightPool(T, scene, 5);
  for (let i = 0; i < 10; i++) { const l = pool.add(new T.PointLight(0xffffff, 5, 10)); l.position.x = i; scene.add(l); }
  const on = () => scene.children.filter((o) => o.isPointLight && o.visible);
  pool.update(new T.Vector3(), 0.016);
  for (const n of [3, 8]) {
    pool.setSize(n); pool.update(new T.Vector3(), 0.016);
    assert.strictEqual(on().length, n);
    assert.strictEqual(on().filter((l) => l.intensity > 0).length, n);
  }
});

const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const G = require('../ground.js');

const make = () => G.create(T, { scene: new T.Scene() });
const visible = (g) => g.group.children.filter((m) => m.visible).length;

test('halaman tidak seluruhnya rumput, dan tanah tidak menutupi pintu depan', () => {
  G.PATCHES.forEach(([x, z]) => assert.ok(G.isDirt(x, z)));
  assert.ok(!G.isDirt(22, 24));
  assert.ok(!G.isDirt(-4.5, 7));
});

test('tanah dan genangan tidak menimpa benda tembus pandang di atasnya', () => {
  make().group.children.forEach((m) => assert.ok(m.renderOrder < 0));
});

test('genangan terisi saat hujan lalu mengering', () => {
  let level = 0;
  for (let i = 0; i < 60; i++) level = G.wetness(level, 1, 0.5);
  assert.strictEqual(level, 1);
  const after = G.wetness(level, 0, 10);
  assert.ok(after < 1 && after > 0.8);
  assert.strictEqual(G.wetness(after, 0, 200), 0);
});

test('jejak kaki hanya di tanah, lalu hilang', () => {
  const g = make(), base = visible(g), [x, z] = G.PATCHES[3];
  assert.strictEqual(g.step(22, 24, 0), null);
  assert.strictEqual(visible(g), base);
  assert.strictEqual(g.step(x, z, 0), 'print');
  assert.strictEqual(visible(g), base + 1);
  g.update(G.LIFE + 1, 0);
  assert.strictEqual(visible(g), base);
});

test('menginjak genangan membuat percikan, bukan jejak', () => {
  const g = make(), [x, z] = G.PUDDLES[0];
  for (let i = 0; i < 40; i++) g.update(0.5, 1);
  assert.strictEqual(g.step(x, z, 0), 'splash');
});

test('tapak melesak dan normal map miring di tepinya', () => {
  assert.ok(G.soleHeight(0.5, 0.22) < -0.5);
  assert.strictEqual(G.soleHeight(0.02, 0.02), 0);
  const n = G.normalPixels(32, 64, G.soleHeight, 7);
  assert.deepStrictEqual([...n.slice(0, 3)], [128, 128, 255]);
  assert.ok(n.some((v, i) => i % 4 === 0 && Math.abs(v - 128) > 60));
});

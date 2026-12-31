const test = require('node:test');
const assert = require('node:assert');

global.window = {};
const warn = console.warn;
console.warn = () => {};
const T = require('../lib/three.min.js');
console.warn = warn;
require('../cat.js');
const { OPTIONS, PRESETS, DEF, norm, random, cleanName, coat, build } = global.window.DDCat;

const inspect = (cfg) => {
  const built = build(T, cfg);
  let meshes = 0;
  built.model.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    for (const name of ['position', 'color']) {
      const a = o.geometry.attributes[name];
      if (a) assert.ok(a.array.every(Number.isFinite), `${name} tidak valid: ${JSON.stringify(cfg)}`);
    }
    o.geometry.dispose();
  });
  assert.strictEqual(built.eyes.length, 2);
  assert.strictEqual(built.legs.length, 4);
  return meshes;
};

test('data kucing dari penyimpanan/tamu dinormalkan', () => {
  const c = norm({ pattern: '<img>', hat: '__proto__', c1: 'red', c2: '#ABCDEF', size: 'jumbo', extra: 1 });
  assert.deepStrictEqual(c, { ...DEF, c2: '#abcdef', size: 'jumbo' });
  assert.deepStrictEqual(norm(null), DEF);
  assert.strictEqual(cleanName('  <b>"Mochi" & kawan panjang sekali'), 'bMochi  kawan pa');
});

test('setiap pilihan, preset, dan hasil acak bisa dibangun dengan mesh yang sedikit', () => {
  const cfgs = PRESETS.map(([, cfg]) => cfg);
  for (const k in OPTIONS) for (const [id] of OPTIONS[k]) cfgs.push({ [k]: id });
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) {
    const c = random(rnd);
    assert.deepStrictEqual(norm(c), c);
    cfgs.push(c);
  }
  // digabung per bagian bergerak: aksesoris tidak boleh menambah draw call per bentuk
  const most = Math.max(...cfgs.map(inspect));
  assert.ok(most <= 20, `mesh terlalu banyak: ${most}`);
});

test('motif mengikuti pilihan kaki dan corak', () => {
  const at = (cfg, part, x = 0.1) => coat(norm(cfg), part, x, 0.3, 0, 0);
  const colors = { c1: '#111111', c2: '#222222', belly: '#333333' };
  assert.strictEqual(at({ ...colors, paws: 'belly' }, 'paw'), '#333333');
  assert.strictEqual(at({ ...colors, paws: 'c2' }, 'paw'), '#222222');
  assert.strictEqual(at({ ...colors, paws: 'sama', pattern: 'polos' }, 'paw'), '#111111');
  assert.notStrictEqual(at({ ...colors, pattern: 'separuh' }, 'body', -0.1), at({ ...colors, pattern: 'separuh' }, 'body', 0.1));
});

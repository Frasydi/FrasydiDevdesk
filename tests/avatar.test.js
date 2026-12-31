const test = require('node:test');
const assert = require('node:assert');

global.window = {};
require('../avatar.js');
const { options } = global.window.DDAvatar;

test('model rambut dipisah per gender, tiap model tetap bisa dipilih', () => {
  const ids = (g) => options('hair', g).map(([id]) => id);
  const pria = ids('pria'), wanita = ids('wanita'), all = ids();
  assert.ok(pria.includes('pendek') && !pria.includes('panjang'));
  assert.ok(wanita.includes('panjang') && !wanita.includes('pendek'));
  assert.deepStrictEqual([...new Set([...pria, ...wanita])].sort(), [...all].sort());
});

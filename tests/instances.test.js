const test = require('node:test');
const assert = require('node:assert');
const { quitOthers } = require('../desktop/instances');

test('tutup dari tray: menghubungi slot lain yang ada, lalu kembali ke profil sendiri', () => {
  let dir = 'd-2';
  const asked = [], released = [];
  const app = {
    setPath: (_k, v) => { dir = v; },
    // d hidup (lock gagal), d-3 kosong (lock berhasil)
    requestSingleInstanceLock: (data) => { asked.push([dir, data.quitAll]); return dir === 'd-3'; },
    releaseSingleInstanceLock: () => released.push(dir),
  };
  quitOthers({ app, fs: { existsSync: (p) => p !== 'd-4' }, base: 'd', slot: 2 });
  assert.deepStrictEqual(asked, [['d', true], ['d-3', true]]);
  assert.deepStrictEqual(released, ['d-2', 'd-3']);
  assert.strictEqual(dir, 'd-2');
});

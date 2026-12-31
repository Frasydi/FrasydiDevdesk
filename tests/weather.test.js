const test = require('node:test');
const assert = require('node:assert');
const W = require('../weather.js');
const O = require('../outdoor.js');

test('cuaca: kode WMO dipetakan dan data tak lengkap ditolak', () => {
  assert.deepStrictEqual([0, 3, 45, 53, 81, 75, 95].map(W.kind), ['cerah', 'mendung', 'kabut', 'gerimis', 'hujan', 'salju', 'badai']);
  assert.deepStrictEqual(W.parse({ current: { temperature_2m: 25.8, weather_code: 61 } }), { kind: 'hujan', temp: 26 });
  assert.throws(() => W.parse({ error: true }), /tidak lengkap/);
  assert.ok(W.look('hujan').rain > 0 && W.look('cerah').rain === 0);
});

test('cuaca: kota disimpan, kota salah tidak mengubah apa pun, mati menghapus data', async () => {
  const saved = {}, seen = [];
  const store = { get: async () => ({}), set: async (o) => Object.assign(saved, o) };
  const http = async (url) => ({ ok: true, json: async () => (url.includes('geocoding') ? (url.endsWith('Makassar') ? { results: [{ name: 'Makassar', latitude: -5.14861, longitude: 119.43194 }] } : {}) : { current: { temperature_2m: 27, weather_code: 95 } }) });
  const realInterval = globalThis.setInterval;
  globalThis.setInterval = () => 0;
  const weather = W.create({ store, http, changed: (c) => seen.push(c) });
  globalThis.setInterval = realInterval;
  await weather.setCity(' Makassar ');
  assert.deepStrictEqual([saved.cuaca.city, saved.cuaca.lat, saved.cuaca.lon], ['Makassar', -5.15, 119.43]);
  assert.strictEqual(seen.at(-1).name, 'Hujan petir');
  await assert.rejects(weather.setCity('Entah'), /tidak ditemukan/);
  assert.strictEqual(weather.current.city, 'Makassar');
  await weather.disable();
  assert.deepStrictEqual([saved.cuaca, seen.at(-1)], [null, null]);
});

test('waktu & cuaca: default ikut waktu sekarang, pilihan lama dimigrasi, jam ngawur ditolak', () => {
  assert.deepStrictEqual(O.skySelection({}), { auto: true, hour: 12, kind: 'cerah' });
  assert.strictEqual(O.skySelection({ mode: 0 }).auto, true);
  assert.deepStrictEqual(O.skySelection({ mode: 4 }), { auto: false, hour: 21, kind: 'cerah' });
  assert.deepStrictEqual(O.skySelection({ sky: { auto: false, hour: 0, kind: 'salju' } }), { auto: false, hour: 0, kind: 'salju' });
  assert.strictEqual(O.skySelection({ sky: { auto: false, hour: 24 } }).hour, 12);
});

test('cuaca: langit mendung lebih kelabu dan lebih redup, cerah tidak berubah', () => {
  const noon = O.dayState(12), grey = O.overcast(noon, 0.9);
  assert.strictEqual(O.overcast(noon, 0), noon);
  const spread = (n) => Math.max(n >> 16 & 255, n >> 8 & 255, n & 255) - Math.min(n >> 16 & 255, n >> 8 & 255, n & 255);
  assert.ok(spread(grey.top) < spread(noon.top) / 2);
  assert.ok(grey.tint[0] < noon.tint[0]);
});

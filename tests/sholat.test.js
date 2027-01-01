const test = require('node:test');
const assert = require('node:assert');
const S = require('../sholat.js');

// menit UTC sejak tengah malam tanggal yang dihitung (negatif = hari UTC sebelumnya)
const utc = (d) => (d - Date.UTC(2027, 0, 1)) / 6e4;
const near = (d, h, m, tol = 4) => assert.ok(Math.abs(utc(d) - (h * 60 + m)) <= tol, d.toISOString());

test('jadwal Jakarta mendekati jadwal resmi (WIB = UTC+7)', () => {
  const t = S.times(new Date(2027, 0, 1), -6.2088, 106.8456, 'kemenag', 2);
  near(t.subuh, 4 - 7, 19);
  near(t.terbit, 5 - 7, 39);
  near(t.dzuhur, 11 - 7, 59);
  near(t.ashar, 15 - 7, 25);
  near(t.maghrib, 18 - 7, 13);
  near(t.isya, 19 - 7, 29);
});

test('azan jatuh tempo sekali dalam dua menit setelah waktunya', () => {
  const t = S.times(new Date(2027, 0, 1), -6.2088, 106.8456);
  const at = (ms) => new Date(t.dzuhur.getTime() + ms);
  assert.strictEqual(S.due(t, at(-1000), ''), null);
  assert.strictEqual(S.due(t, at(5000), ''), 'dzuhur');
  assert.strictEqual(S.due(t, at(5000), S.dayKey(t.dzuhur) + ':dzuhur'), null);
  assert.strictEqual(S.due(t, at(5 * 60000), ''), null);
});

test('setelah Isya, sholat berikutnya adalah Subuh besok', () => {
  const cfg = S.resolve(null, -420);
  const today = S.times(new Date(2027, 0, 1), cfg.lat, cfg.lon);
  const n = S.next(cfg, new Date(today.isya.getTime() + 60000));
  assert.strictEqual(n.id, 'subuh');
  assert.ok(n.at > today.isya);
});

test('pengaturan rusak kembali ke bawaan sesuai zona waktu', () => {
  const c = S.resolve({ lat: 999, method: 'x', off: ['terbit', 'isya'] }, -480);
  assert.strictEqual(c.city, 'Makassar');
  assert.strictEqual(c.method, 'kemenag');
  assert.deepStrictEqual(c.off, ['isya']);
  assert.ok(Math.abs(c.lat + 5.1477) < 1e-6);
});

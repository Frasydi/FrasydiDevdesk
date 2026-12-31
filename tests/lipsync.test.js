const test = require('node:test');
const assert = require('node:assert');
const { analyze, createLip } = require('../lipsync.js');

const SR = 48000;
// spektrum tiruan: puncak di tiap formant [Hz, dB]
const spectrum = (peaks) => Float32Array.from({ length: 512 }, (_, i) => {
  const f = i * SR / 1024;
  return Math.max(-100, ...peaks.map(([hz, db]) => db - ((f - hz) / 120) ** 2 * 12));
});
const A = spectrum([[750, -30], [1300, -36], [2600, -52]]);
const I = spectrum([[300, -30], [2300, -40], [3000, -48]]);
const U = spectrum([[320, -30], [800, -42], [2300, -62]]);
const S = spectrum([[5500, -35], [6800, -38]]);

test('vokal a terbuka, i lebar, u bulat, s memperlihatkan gigi', () => {
  const a = analyze(A, SR), i = analyze(I, SR), u = analyze(U, SR), s = analyze(S, SR);
  assert.ok(a.open > 0.9 && a.open > i.open && a.open > u.open);
  assert.ok(i.wide > 0.7 && a.wide < 0.3 && u.wide < 0.3);
  assert.ok(u.round > 0.7 && a.round < 0.2 && i.round < 0.3);
  assert.ok(s.teeth && s.open < 0.4);
});

test('mulut membuka saat bersuara, lalu menutup dan kembali diam', () => {
  const lip = createLip();
  let t = 0, v;
  for (; t < 200; t += 16) v = lip(0.4, A, SR, t);
  assert.ok(v.on && v.open > 0.7);
  for (; t < 400; t += 16) v = lip(0.01, A, SR, t);
  assert.ok(v.on && v.open < 0.1);
  for (; t < 700; t += 16) v = lip(0.01, A, SR, t);
  assert.ok(!v.on);
});

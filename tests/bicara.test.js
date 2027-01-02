const test = require('node:test');
const assert = require('node:assert');
const B = require('../bicara.js');

test('teks jadi suku kata; angka diucapkan; emoji saja tidak bersuara', () => {
  assert.strictEqual(B.plan('Kamu gak apa-apa?').segs.map((s) => s.v).join(''), 'auaaaaa');
  assert.strictEqual(B.number(28), 'dua puluh delapan');
  assert.strictEqual(B.plan('💪 12').segs.map((s) => s.v).join(''), 'uaea');
  assert.strictEqual(B.plan('🎶 😝').segs.length, 0);
});

test('bertengkar lebih keras, tinggi, dan nyerocos daripada ngobrol', () => {
  const calm = B.plan('Enak aja!'), angry = B.plan('Enak aja!', { mood: 'angry' });
  const pitch = (p) => p.segs.reduce((a, s) => a + s.f0, 0) / p.segs.length;
  assert.ok(angry.loud > calm.loud && pitch(angry) > pitch(calm) && angry.segs.length === calm.segs.length * 2);
  assert.strictEqual(B.plan('💢', { mood: 'angry' }).segs.length, 2);
});

test('mulut terbuka saat bersuara dan menutup setelah selesai', () => {
  const p = B.plan('Halo!'), s = p.segs[0];
  assert.ok(B.mouth(p, s.at + s.dur / 2).open > 0.5);
  assert.strictEqual(B.mouth(p, p.dur + 0.01), null);
});

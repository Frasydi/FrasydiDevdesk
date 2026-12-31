const test = require('node:test');
const assert = require('node:assert');
const { b64encode, b64decode, parseTime, jwtDecode, hash, regexRun } = require('../utils-app.js');

test('base64 aman untuk UTF-8 dan menerima bentuk URL tanpa padding', () => {
  const s = 'héllo 👋?>';
  assert.strictEqual(b64decode(b64encode(s)), s);
  assert.strictEqual(b64decode(b64encode(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')), s);
});

test('waktu: detik, milidetik, tanggal, dan masukan salah', () => {
  assert.strictEqual(parseTime('1700000000').getTime(), 1700000000000);
  assert.strictEqual(parseTime('1700000000000').getTime(), 1700000000000);
  assert.strictEqual(parseTime('2023-11-14T22:13:20Z').getTime(), 1700000000000);
  assert.strictEqual(parseTime('', 42).getTime(), 42);
  assert.throws(() => parseTime('besok'));
});

test('jwt dan hash', async () => {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  assert.deepStrictEqual(jwtDecode(part({ alg: 'HS256' }) + '.' + part({ sub: '1' }) + '.sig'), { header: { alg: 'HS256' }, payload: { sub: '1' } });
  assert.throws(() => jwtDecode('abc'));
  assert.strictEqual(await hash('SHA-256', 'abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('regex: grup, cocok kosong tidak macet, tanpa g hanya satu', () => {
  assert.deepStrictEqual(regexRun('(\\d)', 'g', 'a1b2').map((m) => [m.index, m.groups[0]]), [[1, '1'], [3, '2']]);
  assert.strictEqual(regexRun('x*', 'gu', '👋a').length, 3);
  assert.strictEqual(regexRun('\\d', '', '12').length, 1);
  assert.throws(() => regexRun('(', 'g', ''));
});

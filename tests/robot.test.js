const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const R = require('../robot.js');
const copilot = require('../desktop/copilot.js');

const history = [{ role: 'assistant', text: 'sisa' }, { role: 'user', text: 'gagal', error: true }, { role: 'assistant', text: 'x', error: true }, { role: 'user', text: 'halo' }];

test('permintaan tiap penyedia berisi riwayat bersih dan key di header', () => {
  const g = R.buildRequest('gemini', { key: 'k', model: '', history });
  assert.ok(g.url.includes(R.PROVIDERS.gemini.model) && !g.url.includes('k='));
  assert.deepStrictEqual(g.body.contents, [{ role: 'user', parts: [{ text: 'halo' }] }]);
  assert.strictEqual(R.buildRequest('claude', { key: 'k', model: 'm', history }).headers['x-api-key'], 'k');
  const o = R.buildRequest('openai', { key: 'k', model: 'm', history });
  assert.strictEqual(o.headers.authorization, 'Bearer k');
  assert.deepStrictEqual(o.body.messages.slice(1), [{ role: 'user', content: 'halo' }]);
});

test('jawaban dan pesan galat dibaca dari format tiap penyedia', () => {
  assert.strictEqual(R.parseReply('gemini', 200, { candidates: [{ content: { parts: [{ text: 'pikir', thought: true }, { text: 'a' }] } }] }), 'a');
  assert.strictEqual(R.parseReply('claude', 200, { content: [{ type: 'thinking' }, { type: 'text', text: 'b' }] }), 'b');
  assert.strictEqual(R.parseReply('openai', 200, { choices: [{ message: { content: 'c' } }] }), 'c');
  assert.throws(() => R.parseReply('openai', 401, { error: { message: 'key salah' } }), /key salah/);
  assert.throws(() => R.parseReply('claude', 200, {}), /kosong/);
});

test('robot berjalan ke tujuan, tidak menembus halangan, dan berhenti saat didekati', () => {
  const env = { player: { x: 50, z: 50 }, pick: () => [1, 0], blocked: (x) => x > 0.5, rnd: () => 0 };
  const st = {}, pos = { x: 0, z: 0, yaw: 0 };
  for (let i = 0; i < 20; i++) R.wander(st, pos, 0.1, env);
  assert.ok(pos.x > 0.4 && pos.x <= 0.5);
  const at = pos.x;
  assert.strictEqual(R.wander({ mode: 'walk', t: 5, tx: -3, tz: 0 }, pos, 0.1, { ...env, player: { x: at + 1, z: 0 } }), false);
  assert.strictEqual(pos.x, at);
});

test('Copilot dijalankan tanpa alat dan menolak masukan yang tidak wajar', async () => {
  const cwd = path.join(os.tmpdir(), 'dd-copilot-unit');
  let seen;
  const run = (cmd, args, opt, done) => { seen = { cmd, args, opt }; done(null, ' hai \n', ''); };
  assert.strictEqual(await copilot.ask('tanya', 'gpt-5', cwd, run), 'hai');
  assert.strictEqual(seen.cmd, 'copilot');
  assert.ok(seen.args.includes('--available-tools=ask_user') && !seen.args.some((a) => a.startsWith('--allow')));
  assert.strictEqual(seen.opt.cwd, cwd);
  assert.throws(() => copilot.args('x', '--allow-all'), /model/);
  assert.throws(() => copilot.args('', ''), /tidak valid/);
});

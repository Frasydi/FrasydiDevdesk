const test = require('node:test');
const assert = require('node:assert');

globalThis.window = globalThis;
require('../focus.js');
require('../boards.js');
const gh = require('../desktop/gh.js');
const { DDFocus: F, DDBoards: B } = globalThis;

const MIN = 60000;

test('pomodoro: fokus → istirahat → selesai, jeda menyimpan sisa waktu', () => {
  const t0 = Date.parse('2026-03-02T09:00:00');
  let s = F.start(F.normalize(null, t0), t0);
  s = F.pause(s, t0 + 10 * MIN);
  assert.strictEqual(F.advance(s, t0 + 60 * MIN).event, null);
  s = F.resume(s, t0 + 60 * MIN);
  assert.strictEqual(F.remaining(s, t0 + 60 * MIN), 15 * MIN);
  const a = F.advance(s, t0 + 75 * MIN);
  assert.deepStrictEqual([a.event, a.state.phase, a.state.done], ['focusDone', 'break', 1]);
  const b = F.advance(a.state, t0 + 80 * MIN);
  assert.deepStrictEqual([b.event, b.state.phase], ['breakDone', 'idle']);
  // aplikasi dibuka lama setelahnya: sesi tetap terhitung, tidak menyisakan istirahat basi
  assert.strictEqual(F.advance(s, t0 + 500 * MIN).state.phase, 'idle');
  assert.strictEqual(F.normalize(a.state, t0 + 24 * 60 * MIN).done, 0);
});

test('kanban: tambah, pindah, hapus, dan data rusak dibuang', () => {
  let c = B.addCard([], '  Tulis tes ');
  c = B.addCard(c, '   ');
  c = B.addCard(c, 'Rilis');
  assert.deepStrictEqual(c.map((k) => k.t), ['Tulis tes', 'Rilis']);
  c = B.moveCard(c, c[0].id, 2);
  assert.deepStrictEqual(c.map((k) => [k.t, k.col]), [['Rilis', 0], ['Tulis tes', 2]]);
  assert.strictEqual(B.moveCard(c, c[0].id, 3), c);
  assert.strictEqual(B.removeCard(c, c[0].id).length, 1);
  assert.deepStrictEqual(B.clean([null, { id: 'a', t: 'x', col: 9 }, c[0]]), [c[0]]);
});

test('github: ringkasan memakai repo dari PR saya dan menolak tautan asing', async () => {
  const asked = [];
  const get = async (path) => {
    asked.push(path);
    if (path.startsWith('repos/')) return { workflow_runs: [{ display_title: 'CI', conclusion: 'failure', html_url: 'javascript:alert(1)' }] };
    return { total_count: 1, items: [{ title: 'PR', number: 7, repository_url: 'https://api.github.com/repos/a/b', html_url: 'https://github.com/a/b/pull/7' }] };
  };
  const d = await B.loadGitHub(get, []);
  assert.strictEqual(d.review.items[0].repo, 'a/b');
  assert.deepStrictEqual(d.ci, [{ repo: 'a/b', title: 'CI', status: 'failure', url: '' }]);
  // semua permintaan yang dibuat papan diizinkan oleh daftar putih gh di desktop
  assert.ok([...asked, 'user'].every(gh.allowed));
  assert.deepStrictEqual(B.repoList('https://github.com/a/b, c/d\nbukan-repo'), ['a/b', 'c/d']);
});

test('github: token disimpan hanya bila valid, dan jalur gh dibatasi', async () => {
  const saved = {};
  const store = { get: async () => ({}), set: async (o) => Object.assign(saved, o) };
  let status = 401;
  const hub = B.github({ store, gh: null, http: async () => ({ status, json: async () => ({ login: 'saya', message: 'Bad credentials' }) }) });
  await assert.rejects(hub.connect('x', ''), /Bad credentials/);
  await assert.rejects(hub.connect('', ''), /Token wajib/);
  assert.strictEqual(saved.github, undefined);
  status = 200;
  await hub.connect('abc', 'a/b');
  assert.deepStrictEqual(saved.github, { token: 'abc', repos: ['a/b'], user: 'saya' });
  await assert.rejects(gh.api('repos/a/b/../../user'), /tidak diizinkan/);
  await assert.rejects(gh.api('repos/a/b/git/refs'), /tidak diizinkan/);
  const res = await gh.api('user', (_cmd, _args, _o, done) => done(new Error('x'), '', 'gh: Not Found (HTTP 404)'));
  assert.strictEqual(res.status, 404);
});

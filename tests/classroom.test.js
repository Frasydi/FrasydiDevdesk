const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'classroom.js'), 'utf8');

function load(host, { navigator, onEl } = {}) {
  const el = () => {
    const n = { style: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, kids: [], on: {}, append(...k) { n.kids.push(...k); }, setAttribute() {}, addEventListener(k, f) { n.on[k] = f; }, play: () => Promise.resolve(), pause() {}, remove() {} };
    if (onEl) onEl(n);
    return n;
  };
  const sent = [];
  const room = { kind: 'lounge', host, table: { shape: 'bulat', seats: 32, mode: 'rapat' } };
  const window = { DDMulti: { room, players: [{ id: 'b' }], send: (m) => sent.push(m) } };
  vm.runInNewContext(src, { window, navigator, document: { createElement: el, body: el(), head: el(), addEventListener() {} }, addEventListener() {}, setInterval() {}, DDIcon: Object.assign(() => '', { label: (_icon, text) => [text] }) });
  const C = window.DDClass;
  C.joined({ id: 'a', table: room.table });
  sent.length = 0;
  return { C, room, sent, window };
}

test('bioskop: server dan klien lama hanya melihat kuliah', () => {
  const { C, sent } = load('a');
  C.setTable('bulat', 32, 'bioskop');
  assert.strictEqual(C.mode, 'bioskop');
  assert.strictEqual(sent.find((m) => m.t === 'table').mode, 'kuliah');
  const state = sent.find((m) => m.t === 'rtc').data;
  assert.strictEqual(state.mode, 'kuliah');
  assert.strictEqual(state.cinema, true);
});

test('bioskop desktop: berbagi layar meminta suara PC tanpa suara game', async () => {
  const asked = [];
  const track = { addEventListener() {}, stop() {} };
  const navigator = { mediaDevices: { getDisplayMedia: async (c) => { asked.push(c.audio); return { getTracks: () => [track], getVideoTracks: () => [track], getAudioTracks: () => [track] }; } } };
  let buttons = [];
  const { C, window } = load('a', { navigator, onEl: (n) => buttons.push(n) });
  window.DDRoom = { lounge: { stand() {}, table() {}, hands() {}, present() {}, front() {} } };
  window.dd = { screenSources: async () => [{ id: 'screen:1:0', name: 'Layar' }], pickScreen: async () => false };
  C.setTable('bulat', 32, 'bioskop');
  const click = async (label) => { const b = buttons.filter((n) => n.kids.includes(label)).pop(); b.on.click(); await new Promise((r) => setImmediate(r)); };
  await click('Bagikan layar');
  await click('Layar');
  assert.strictEqual(asked.length, 1);
  assert.strictEqual(asked[0].restrictOwnAudio, true);
});

test('layar/papan tulis: hanya guru atau peserta yang diizinkan', async () => {
  const lounge = { stand() {}, table() {}, hands() {}, present() {}, front() {} };
  const ask = (C, view) => C.rtc({ from: 'b', kind: 'ice', data: { cls: 1, k: 'view', view } });

  const teacher = load('a');
  teacher.window.DDRoom = { lounge };
  teacher.C.setTable('bulat', 24, 'kelas');
  await ask(teacher.C, 'papan');
  assert.strictEqual(teacher.C.view, 'layar');
  teacher.C.grant('b', true);
  assert.ok(teacher.C.canDraw('b'));
  await ask(teacher.C, 'papan');
  assert.strictEqual(teacher.C.view, 'papan');
  assert.strictEqual(teacher.sent.pop().data.view, 'papan');
  teacher.C.grant('b', false);
  await ask(teacher.C, 'layar');
  assert.strictEqual(teacher.C.view, 'papan');
  assert.ok(!teacher.C.canDraw('b'));

  // murid: tidak bisa mengubah sendiri; setelah diizinkan hanya meminta ke guru
  const student = load('b');
  student.window.DDRoom = { lounge };
  const state = (editors) => student.C.rtc({ from: 'b', kind: 'ice', data: { cls: 1, k: 'state', mode: 'kelas', view: 'layar', editors } });
  await state([]);
  student.sent.length = 0;
  student.C.setView('papan');
  assert.strictEqual(student.sent.length, 0);
  await state(['a']);
  student.C.setView('papan');
  assert.strictEqual(student.sent[0].data.k, 'view');
  assert.strictEqual(student.C.view, 'layar');
});

test('bioskop: penonton mengikuti tanda cinema dari host', async () => {
  const { C, room } = load('b');
  const state = (cinema) => C.rtc({ from: 'b', kind: 'ice', data: { cls: 1, k: 'state', mode: 'kuliah', cinema } });
  await state(true);
  assert.strictEqual(C.mode, 'bioskop');
  room.table = { shape: 'bulat', seats: 32, mode: 'kuliah' }; // pesan `table` dari server
  C.table();
  assert.strictEqual(C.mode, 'bioskop');
  await state(false);
  assert.strictEqual(C.mode, 'kuliah');
});

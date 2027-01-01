const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'homesync.js'), 'utf8');

function host() {
  const sent = [];
  const robot = { id: 'a1', type: 'robot', p: [0, 0, 0, 0] }, rak = { id: 'a2', type: 'rak', p: [1, 1, 0, 0] };
  const window = {
    DDRoom: { visit: { data: () => ({ layout: { add: [robot, rak] }, house: {} }) } },
    DDDecor: { data: () => ({ room: {}, photos: [], h: 3, sign: '' }) },
    DDMulti: { status: 'online', room: { kind: 'house', own: true }, players: [{ id: 'tamu' }], send: (m) => sent.push(m.data) },
  };
  const every = {};
  vm.runInNewContext(SRC, { window, setInterval: (fn, ms) => { every[ms] = fn; } });
  const flush = every[40], tick = every[1000];
  const run = () => { tick(); for (let i = 0; i < 5; i++) flush(); return sent.splice(0).map((d) => d.k); };
  const beat = () => { every[250](); return sent.splice(0); };
  return { run, robot, rak, beat, window };
}

test('posisi robot host dikirim ke tamu dan diterapkan', () => {
  const h = host(), g = host();
  let pos = [['a1', 1, 2, 0]], got;
  h.window.DDRoom.robots = { get: () => pos };
  g.window.DDRoom.robots = { set: (r) => { got = r; } };
  g.window.DDMulti.room.own = false;
  const [data] = h.beat();
  g.window.DDHomeSync.rtc({ data });
  assert.deepStrictEqual(got, pos);
  assert.deepStrictEqual(h.beat(), []); // diam: tidak dikirim tiap saat
  pos = [['a1', 1.5, 2, 0]];
  assert.strictEqual(h.beat().length, 1);
});

test('robot yang jalan sendiri tidak membuat rumah dikirim ulang ke tamu', () => {
  const { run, robot, rak } = host();
  assert.deepStrictEqual(run(), ['a', 'b']);
  robot.p = [2.5, 3, 1.2, 0];
  assert.deepStrictEqual(run(), []);
  rak.p = [2, 1, 0, 0];
  assert.deepStrictEqual(run(), ['a']);
});

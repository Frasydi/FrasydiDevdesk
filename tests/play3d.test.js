const test = require('node:test');
const assert = require('node:assert');
const P = require('../play3d.js');

test('nada piano: A di oktaf 4 = 440 Hz, naik satu oktaf jadi dua kali', () => {
  assert.strictEqual(P.noteFreq(P.KEYMAP.h, 4), 440);
  assert.ok(Math.abs(P.noteFreq(P.KEYMAP.k, 4) - 2 * P.noteFreq(P.KEYMAP.a, 4)) < 1e-9);
});

test('drum & gitar: tombol yang terdaftar dipakai, yang lain tidak', () => {
  const ctl = { redraw() {} }, o = { muted: () => true };
  [[P.drum(ctl, o), P.DRUMS], [P.guitar(ctl, o), P.CHORDS]].forEach(([page, keys]) => {
    Object.keys(keys).forEach((k) => assert.strictEqual(page.onKey({ key: k.toUpperCase() }), true));
    assert.strictEqual(page.onKey({ key: 'q' }), false);
    const pads = [];
    page.draw({ label() {}, add: (id) => pads.push(id) });
    assert.strictEqual(pads.length, Object.keys(keys).length);
  });
});

test('snake: maju, makan, tidak bisa berbalik, mati kena dinding', () => {
  let s = { ...P.newSnake(() => 0), food: [6, 6] };
  assert.deepStrictEqual(P.turnSnake(s, [-1, 0]).next, [1, 0]);
  s = P.stepSnake(s, () => 0);
  assert.strictEqual(s.score, 1);
  assert.strictEqual(s.body.length, 4);
  for (let i = 0; i < P.COLS; i++) s = P.stepSnake(s, () => 0);
  assert.ok(s.over);
  assert.strictEqual(P.stepSnake(s), s);
});

// panggung tiruan: cukup untuk memastikan tiap halaman tergambar dan tombolnya bisa ditekan
function fakeUi() {
  const clicks = {};
  return {
    clicks, get: () => '',
    add() {}, label() {}, field() {}, slider() {},
    button(id, o) { if (!o.disabled && o.onClick) clicks[id] = o.onClick; },
  };
}

test('halaman panggung tergambar dan tombolnya memanggil fitur yang benar', () => {
  global.window = { DDFocus: { remaining: () => 0, clock: () => '25:00' } };
  const ctl = { redraw() {} }, calls = [];
  const focus = { state: { phase: 'idle', focus: 25, brk: 5, sound: 'hujan', vol: 0.5, done: 0 }, choose: (p) => calls.push(p), begin: () => calls.push('begin') };
  const sky = { presets: [['Siang', 12]], get: () => ({ auto: false, hour: 12, kind: 'cerah' }), set: (p) => calls.push(p) };
  const pages = [P.piano(ctl, { muted: () => true }), P.arcade(ctl, { muted: () => true }), P.fokus(ctl, { focus }), P.cuaca(ctl, { weather: {}, sky, looks: { hujan: { name: 'Hujan' } } })];
  const uis = pages.map((page) => { const ui = fakeUi(); page.draw(ui); return ui; });
  uis[2].clicks['focus-50'](); uis[2].clicks.start(); uis[3].clicks['kind-hujan']();
  assert.deepStrictEqual(calls, [{ focus: 50 }, 'begin', { kind: 'hujan' }]);
  assert.strictEqual(pages[0].onKey({ key: 'a' }), true);
  assert.strictEqual(pages[0].onKey({ key: 'q' }), false);
  delete global.window;
});

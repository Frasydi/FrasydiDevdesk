const test = require('node:test');
const assert = require('node:assert');
const F = require('../fighter.js');
const UI = require('../fighterui.js');

const DT = 1 / 60;
const ids = Object.keys(F.CHARS);
const run = (s, sec, input = [{}, {}]) => { for (let i = 0; i < sec / DT; i++) F.step(s, input, DT); return s; };
const ready = (a, b) => run(F.create(a, b, () => 0.5), 2);

test('ada 7 petarung dengan gerak, jurus, dan ulti yang berbeda', () => {
  assert.strictEqual(ids.length, 7);
  ['move', 'moveText'].forEach((k) => assert.strictEqual(new Set(ids.map((id) => F.CHARS[id][k])).size, 7));
  ['skill', 'ult'].forEach((k) => assert.strictEqual(new Set(ids.map((id) => F.CHARS[id][k][0])).size, 7));
});

test('tiap jurus dan ulti melukai lawan', () => {
  for (const id of ids) {
    for (const kind of ['skill', 'ult']) {
      const s = ready(id, 'raka');
      s.p[0].x = -60; s.p[1].x = 60; s.p[0].energy = 100;
      F.step(s, [{ [kind]: true }, {}], DT);
      assert.strictEqual(s.p[0].state, kind, id + ' ' + kind);
      run(s, 3);
      assert.ok(s.p[1].hp < F.CHARS.raka.hp, id + ' ' + kind + ' tidak mengenai');
    }
  }
});

test('ulti butuh energi penuh, jurus punya jeda', () => {
  const s = ready('raka', 'sari');
  F.step(s, [{ ult: true }, {}], DT);
  assert.notStrictEqual(s.p[0].state, 'ult');
  F.step(s, [{ skill: true }, {}], DT);
  run(s, 1);
  F.step(s, [{ skill: true }, {}], DT);
  assert.notStrictEqual(s.p[0].state, 'skill');
});

test('gerak unik: lompat dua kali, meluncur, teleport, melayang, lari, memantul, tahan pukulan', () => {
  const press = (s, input) => F.step(s, [input, {}], DT);
  const twice = (id) => { const s = ready(id, 'raka'); press(s, { jump: true }); run(s, 0.2); press(s, { jump: true }); return s.p[0]; };
  assert.ok(twice('raka').vy > 500);
  assert.ok(twice('sari').dash > 0);

  let s = ready('nimas', 'raka');
  press(s, { tapLeft: true, left: true }); press(s, {});
  const x = s.p[0].x;
  press(s, { tapLeft: true, left: true });
  assert.ok(x - s.p[0].x > 150);

  s = ready('joko', 'raka');
  press(s, { jump: true, up: true });
  run(s, 0.6, [{ up: true }, {}]);
  assert.ok(s.p[0].y > 0 && s.p[0].vy >= -120);

  s = ready('ayu', 'raka');
  s.p[0].x = 400;
  run(s, 1, [{ left: true }, {}]);
  assert.ok(Math.abs(s.p[0].vx) > F.CHARS.ayu.speed * 1.8);

  s = ready('ujang', 'raka');
  run(s, 0.05, [{ left: true }, {}]);
  assert.ok(s.p[0].y > 0);

  s = ready('bagas', 'raka');
  F.damage(s, 0, 10, -1);
  assert.notStrictEqual(s.p[0].state, 'hurt');
});

test('menang dua ronde menamatkan pertandingan', () => {
  const s = ready('raka', 'sari');
  s.p[1].hp = 0;
  F.step(s, [{}, {}], DT);
  assert.strictEqual(s.phase, 'ko');
  run(s, 4);
  assert.strictEqual(s.round, 2);
  s.p[1].hp = 0;
  F.step(s, [{}, {}], DT);
  assert.deepStrictEqual([s.phase, s.winner, s.wins], ['end', 0, [2, 0]]);
});

test('komputer melawan komputer selesai untuk semua petarung', () => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ids.forEach((id, n) => {
    const s = F.create(id, ids[(n + 1) % 7], rand), brains = [F.cpu(rand), F.cpu(rand)];
    for (let i = 0; i < 60 * 240 && s.phase !== 'end'; i++) {
      F.step(s, brains.map((b, p) => b(s, p, DT)), DT);
      s.events.length = 0;
      s.p.forEach((f) => assert.ok(Number.isFinite(f.x + f.y + f.hp) && Math.abs(f.x) <= F.ARENA));
    }
    // ronde seri boleh berulang, tetapi pertarungan harus berjalan
    assert.ok(s.wins[0] + s.wins[1] > 0, id);
  });
});

// panggung tiruan yang benar-benar membuat benda three.js + karakter NPC
function stage() {
  const T = require('../lib/three.min.js');
  global.window = global.window || {};
  require('../avatar.js');
  Object.assign(window, { DDFighter: F, DDScreen: require('../screen3d.js') });
  const mat = (color, extra) => new T.MeshStandardMaterial({ color, ...extra });
  const group = (...kids) => { const g = new T.Group(); if (kids.length) g.add(...kids); return g; };
  // lukisan plakat ikut dijalankan, supaya HUD yang memanggil fungsi tak ada langsung ketahuan
  const painted = [];
  const g2d = { fillRect() {}, beginPath() {}, arc() {}, fill() {}, moveTo() {}, quadraticCurveTo() {}, measureText: () => ({ width: 0 }), createLinearGradient: () => ({ addColorStop() {} }), fillText: (s) => painted.push(s) };
  const kit = { T, mat, group, plate: (w, h, d, color, paint) => { if (paint) paint(g2d, w, h); return group(); } };
  let items = new Map(), seen;
  const add = (id, opt) => {
    let it = items.get(id);
    if (!it || it.sig !== String(opt.sig)) items.set(id, (it = { sig: String(opt.sig), body: opt.make(kit) }));
    it.opt = opt; seen.add(id);
    return it;
  };
  const clicks = {};
  const ui = {
    add, label(id) { seen.add(id); },
    button(id, o) { seen.add(id); clicks[id] = o.onClick; },
  };
  return { ui, clicks, painted, draw(page) { seen = new Set(); page.draw(ui); items.forEach((_, id) => { if (!seen.has(id)) items.delete(id); }); return seen; } };
}

test('halaman: pilih petarung NPC, bertarung, pose dan efek semua petarung tergambar', () => {
  const st = stage();
  const realNow = performance.now;
  let clock = 0;
  performance.now = () => (clock += 50);
  try {
    for (const id of ids) {
      const page = UI.page({}, { muted: () => true, beep() {} });
      assert.ok(st.draw(page).has('fg-pick-' + id));
      st.clicks['fg-name-' + id]();
      st.clicks['fg-go']();
      for (let i = 0; i < 40; i++) st.draw(page);
      for (const code of ['KeyK', 'KeyJ', 'KeyD', 'KeyW']) {
        assert.strictEqual(page.onKey({ code }), true);
        for (let i = 0; i < 12; i++) st.draw(page);
        page.onKeyUp({ code });
      }
      assert.ok(st.draw(page).has('fg-man1'));
      assert.ok(st.painted.some((s) => s.startsWith('Kamu · ')), 'nama di HUD nyawa tergambar');
      page.leave();
      assert.ok(st.draw(page).has('fg-go'));
    }
  } finally { performance.now = realNow; delete global.window; }
});

test('pose berbeda saat berjalan dan mengeluarkan ulti', () => {
  const walk = ids.map((id) => JSON.stringify(UI.pose({ id, state: 'idle', vx: 200, y: 0, vy: 0, t: 0, run: 0.5 }, F.CHARS[id].move, 0.3)));
  const ult = ids.map((id) => JSON.stringify(UI.pose({ id, state: 'ult', vx: 0, y: 0, t: 0.5 }, F.CHARS[id].move, 0.3)));
  assert.strictEqual(new Set(walk).size, 7);
  assert.strictEqual(new Set(ult).size, 7);
});

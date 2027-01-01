const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const W = require('../rcweapons.js');
const Fx = require('../rcfx.js');
const R = require('../rc.js');

const ring = { pts: Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 4, Math.sin((i / 8) * Math.PI * 2) * 4]) };
const race = (extra) => {
  const track = R.trackOf({ ...ring, ...extra }), s = { ...R.newRace({ ...ring, ...extra }), phase: 'race' };
  s.cars.forEach((c, i) => Object.assign(c, { x: -20 - i, z: -20, a: 0, prog: i }));
  Object.assign(s.cars[0], { x: 0, z: 0 });
  Object.assign(s.cars[1], { x: 1, z: 0 });
  return { s, track };
};

test('minimal 100 senjata, masing-masing bernama unik dan berikon SVG berbeda', () => {
  const all = Object.values(W.LIST);
  assert.ok(all.length >= 100);
  assert.strictEqual(new Set(all.map((w) => w.name)).size, all.length);
  assert.strictEqual(new Set(all.map((w) => W.icon(w.id).replace(/aria-label="[^"]*"/, ''))).size, all.length);
  all.forEach((w) => assert.ok(W.icon(w.id).startsWith('<svg') && LongEnough(w)));
  assert.strictEqual(W.icon('__proto__'), '');
});
const LongEnough = (w) => !w.el || !!Fx.LONG[w.el];

test('setiap senjata bisa dipakai dan mengenai lawan di jalurnya', () => {
  for (const id of Object.keys(W.LIST)) {
    const { s, track } = race(), me = s.cars[0], foe = s.cars[1], way = W.get(id).way;
    me.item = id;
    // jebakan di belakang menunggu lawan, lemparan di depan
    if (['jebakan', 'ranjau', 'deret'].includes(way)) Object.assign(foe, { x: -0.3, z: 0 });
    if (way === 'lempar') Object.assign(foe, { x: 1.4, z: 0 });
    assert.ok(R.fire(s, 0), id);
    for (let i = 0; i < 40; i++) R.stepWeapons(s, track, 1 / 60, [0, 0, 0, 0]);
    if (way === 'perisai') assert.ok(me.shield > 0);
    else if (way === 'turbo') assert.strictEqual(me.fxK, 'turbo');
    else assert.strictEqual(foe.fxK, W.get(id).el, id);
    assert.ok(R.valid(JSON.parse(JSON.stringify(s))), id);
  }
});

test('es membekukan, racun membalik setir, magnet menarik mundur', () => {
  const { track } = race();
  const hit = (fxK) => {
    const car = { ...R.gridCar(track, 0), v: 1.5, fxN: 1, fxK }, a = car.a;
    R.stepCar(car, { throttle: 1, steer: 1 }, track, 1 / 60);
    return { v: car.v, turned: car.a - a };
  };
  assert.deepStrictEqual(hit('es'), { v: 0, turned: 0 });
  assert.ok(hit('racun').turned < 0);
  assert.ok(hit('magnet').v < 0);
});

test('animasi: terkena senjata dan jebakan menggerakkan mobil serta bendanya, lalu kembali normal', () => {
  const { s, track } = race({ cones: [[1, 0]] }), group = new T.Group(), cone = new T.Group();
  const fx = Fx.create(T, group, track, { cones: [cone] });
  fx.update(s, 1 / 30);
  Object.assign(s.cars[0], { fxN: 1, fxK: 'bom' });
  let out;
  for (let i = 0; i < 6; i++) out = fx.update(s, 1 / 30);
  assert.ok(out.active && out.cars[0].roll > 0 && out.cars[0].y > 0);
  assert.ok(Math.abs(cone.rotation.x) > 0.1, 'kerucut di bawah mobil lawan terjungkal');
  Object.assign(s.cars[1], { x: 9, z: 9 });
  for (let i = 0; i < 200; i++) out = fx.update(s, 1 / 30);
  assert.deepStrictEqual(out.cars[0], { y: 0, yaw: 0, roll: 0, pitch: 0, sx: 1, sy: 1 });
  assert.ok(Math.abs(cone.rotation.x) < 1e-9);
  assert.strictEqual(out.active, false);
});

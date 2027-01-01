const test = require('node:test');
const assert = require('node:assert');
const N = require('../npcs.js');
const O = require('../outdoor.js');

const PATHS = [{ x: 27.5, z0: -27.5, z1: 28.5 }, { x: 33.5, z0: -33.5, z1: 34.5 }];
const setup = (count = 36) => {
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const people = Array.from({ length: count }, (_, i) => ({ path: PATHS[i % 2], s: i * 6.3, dir: i % 3 ? 1 : -1, v: 1 }));
  return { people, crowd: N.create(people, { point: O.rectPoint, length: O.perimeter, rand }) };
};
const finite = (p) => [p.x, p.z, p.y, p.yaw, p.tilt, p.roll, ...p.legX, ...p.legOut, ...p.armX, ...p.armOut].every(Number.isFinite);

test('minimal 11 kegiatan; tiap kegiatan berkumpul, dijalankan, lalu bubar', () => {
  assert.ok(Object.keys(N.ACTS).length >= 11);
  for (const key of Object.keys(N.ACTS)) {
    const { people, crowd } = setup();
    crowd.update(0.05);
    crowd.acts.length = 0;
    people.forEach((n) => { n.act = null; n.rest = 0; });
    const a = crowd.start(key);
    assert.ok(a, key);
    let performed = false;
    for (let i = 0; i < 1200 && crowd.acts.includes(a); i++) {
      crowd.update(0.05);
      performed = performed || a.go;
      assert.ok(people.every((n) => finite(n.pose)), key);
    }
    assert.ok(performed, `${key} tidak sempat dimulai`);
    assert.ok(!crowd.acts.includes(a) && a.members.every((n) => n.act !== a), `${key} tidak bubar`);
  }
});

test('sutradara memunculkan beragam kegiatan secara acak', () => {
  const { crowd } = setup(), seen = new Set();
  for (let i = 0; i < 12000; i++) {
    crowd.update(0.05);
    crowd.acts.forEach((a) => { if (a.go) seen.add(a.key); });
  }
  assert.ok(seen.size >= 11, [...seen].join());
});

test('hujan dan malam membubarkan kegiatan yang tidak cocok', () => {
  const { people, crowd } = setup();
  crowd.start('rebahan');
  crowd.update(0.05, { wet: true });
  assert.ok(crowd.acts.every((a) => a.def.wet));
  crowd.update(0.05, { active: 10 });
  assert.ok(crowd.acts.every((a) => a.members.every((n) => people.indexOf(n) < 10)));
  assert.strictEqual(people[20].pose, null);
});

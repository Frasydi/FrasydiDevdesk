const test = require('node:test');
const assert = require('node:assert');
const O = require('../outdoor.js');

test('siang terang tanpa lampu, malam gelap, peralihan mulus lewat tengah malam', () => {
  assert.strictEqual(O.dayState(12).night, 0);
  assert.strictEqual(O.dayState(21).night, 1);
  assert.ok(O.dayState(12).tint[0] > O.dayState(21).tint[0]);
  assert.deepStrictEqual(O.dayState(24), O.dayState(0));
  const d = O.dayState(18.75);
  assert.ok(d.night > 0.35 && d.night < 1);
});

test('jalur NPC berkeliling dan tertutup', () => {
  const r = { x: 10, z0: -5, z1: 15 }, L = O.perimeter(r);
  assert.strictEqual(L, 80);
  assert.deepStrictEqual(O.rectPoint(r, 0), O.rectPoint(r, L));
  assert.deepStrictEqual(O.rectPoint(r, -1), O.rectPoint(r, L - 1));
  for (let s = 0; s < L; s += 0.5) {
    const q = O.rectPoint(r, s);
    assert.ok(Math.abs(Math.abs(q.x) - 10) < 1e-9 || q.z === -5 || q.z === 15);
  }
});

test('bidikan memilih yang terdekat dalam jangkauan, mengabaikan yang hilang', () => {
  const o = { x: 0, y: 1, z: 0 }, d = { x: 0, y: 0, z: -1 };
  const it = (z, extra) => ({ x: 0, y: 1, z, r: 0.3, gone: 0, hidden: false, ...extra });
  assert.strictEqual(O.pickItem([it(-2), it(-1)], o, d, 3).i, 1);
  assert.strictEqual(O.pickItem([it(-2), it(-1, { gone: 5 })], o, d, 3).i, 0);
  assert.strictEqual(O.pickItem([it(-5), it(1), it(-1, { hidden: true })], o, d, 3), null);
});

test('rumah tambahan tidak bertumpuk dan tidak menutup halaman atau jalan; kota di luar jangkauan', () => {
  const houses = O.suburbHouses().map(([x, z, ry]) => {
    const turned = Math.abs(Math.sin(ry)) > 0.5;
    return { x, z, hw: turned ? 2.6 : 3.5, hd: turned ? 3.5 : 2.6 };
  });
  assert.ok(houses.length > 90);
  houses.forEach((a, i) => {
    assert.ok(Math.abs(a.x) - a.hw > 34.2 || Math.abs(a.z) - a.hd > 35.2, `di halaman/jalan: ${a.x},${a.z}`);
    for (const b of houses.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= a.hw + b.hw || Math.abs(a.z - b.z) >= a.hd + b.hd, `bertumpuk: ${a.x},${a.z} & ${b.x},${b.z}`);
  });
  let seed = 1;
  const city = O.skyline(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  assert.ok(city.some((b) => b.side < 0) && city.some((b) => b.side > 0));
  city.forEach((b) => assert.ok(Math.abs(b.x) - b.w / 2 > 56));
});

test('rumpun rumput: dua sisi bernormal ke atas, setinggi rumput, warna ditafsirkan sRGB', () => {
  const T = require('../lib/three.min.js');
  let seed = 3;
  const g = O.tuftGeometry(T, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const p = g.attributes.position, n = g.attributes.normal;
  assert.strictEqual(p.count % 6, 0);
  for (let i = 0; i < p.count; i++) {
    assert.deepStrictEqual([n.getX(i), n.getY(i), n.getZ(i)], [0, 1, 0]);
    assert.ok(p.getY(i) >= 0 && p.getY(i) <= 0.55);
  }
  // segitiga kedua adalah kebalikan yang pertama, supaya terlihat dari belakang
  for (let i = 0; i < 3; i++) assert.deepStrictEqual([p.getX(3 + i), p.getZ(3 + i)], [p.getX(2 - i), p.getZ(2 - i)]);
  const linear = new T.Color().setHSL(0.28, 0.4, 0.35), srgb = new T.Color().setHSL(0.28, 0.4, 0.35, T.SRGBColorSpace);
  assert.ok(srgb.g < linear.g);
});

test('memotong mengenai rumpun sekitar, lalu tumbuh lagi', () => {
  const g = [0, 0.5, 3].map((x) => ({ x, z: 0, gone: 0, hidden: false }));
  assert.strictEqual(O.cutAround(g, 0, 0.9), 2);
  assert.strictEqual(g[2].gone, 0);
  assert.strictEqual(O.cutAround(g, 0, 0.9), 0);
  assert.ok(O.grassHeight(g[0].gone) < 0.2);
  assert.strictEqual(O.grassHeight(0), 1);
  assert.ok(O.grassHeight(30) > 0.5);
});

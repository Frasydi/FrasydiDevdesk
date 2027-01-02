const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const V = require('../furnvar.js');

const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c }, o));
const mesh = (geo, m, p, par) => { const o = new T.Mesh(geo, m); if (p) o.position.set(p[0], p[1], p[2]); if (par) par.add(o); return o; };
const H = { T, mat, bx: (w, h, d, m, p, par) => mesh(new T.BoxGeometry(w, h, d), m, p, par), cy: (a, b, h, m, p, par, s = 12) => mesh(new T.CylinderGeometry(a, b, h, s), m, p, par) };

test('10 kategori, masing-masing 20 varian (1 bawaan + 19) dengan id unik', () => {
  assert.strictEqual(V.CATS.length, 10);
  const all = new Set();
  V.CATS.forEach((cat) => {
    const ids = V.BY_CAT[cat];
    assert.strictEqual(ids.length, 20, cat);
    assert.strictEqual(new Set(ids.map((t) => V.SPEC[t] ? V.SPEC[t].name : t)).size, 20, 'nama unik ' + cat);
    ids.forEach((t) => { assert.ok(!all.has(t), t); all.add(t); });
  });
  assert.strictEqual(V.LIST.length, 190);
});

test('setiap varian menghasilkan model dengan ukuran wajar dan properti katalog sesuai kategori', () => {
  V.LIST.forEach((s) => {
    const e = V.entry(H, s.type), g = e.build(0x336699);
    const box = new T.Box3().setFromObject(g), size = box.getSize(new T.Vector3());
    assert.ok(g.children.length > 0, s.type);
    assert.ok(size.x > 0.1 && size.x < 5 && size.z > 0.1 && size.z < 5 && size.y < 3, s.type + ' ' + size.toArray());
    assert.ok(box.min.y > -0.01, s.type + ' tidak boleh tenggelam');
    if (!e.flat) {
      const hw = e.col.hw || e.col.r, hd = e.col.hd || e.col.r;
      assert.ok(size.x <= hw * 2 + 0.6 && size.z <= hd * 2 + 0.6, s.type + ' jejak tabrakan terlalu kecil');
    }
    if (s.cat === 'meja' || s.cat === 'kopi') assert.ok(e.table.h > 0.2 && e.table.hw >= 0.3, s.type);
    if (s.cat === 'kursi' || s.cat === 'sofa') assert.ok(e.seat, s.type);
    if (s.cat === 'karpet') assert.ok(e.flat && size.y < 0.05, s.type);
    assert.strictEqual(e.use, s.cat === 'kasur' ? 'kasur' : s.cat === 'rak' ? 'perpus' : undefined, s.type);
  });
});

test('meja kerja dengan ukuran berbeda punya footprint berbeda', () => {
  const a = V.SPEC.meja_6, b = V.SPEC.meja_18;
  assert.notStrictEqual(a.hw, b.hw);
  assert.ok(b.hw > a.hw);
});

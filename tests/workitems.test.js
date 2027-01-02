const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const Geo = require('../hdgeo.js');
const Perf = require('../perf.js');
const Work = require('../workitems.js');

const build = (style) => {
  const restore = style === 'hd' ? Geo.install(T) : null;
  try {
    const work = Work.create(T, { hd: style === 'hd', geo: Geo, perf: Perf, canvasTex: () => new T.Texture() });
    return Object.fromEntries(work.TYPES.map((id) => [id, work.build(id, { rnd: () => 0.5 })]));
  } finally { if (restore) restore(); }
};
const meshes = (g) => { const l = []; g.traverse((o) => { if (o.isMesh) l.push(o); }); return l; };
const tris = (g) => meshes(g).reduce((n, m) => n + (m.geometry.index || m.geometry.attributes.position).count / 3, 0);

test('benda ruang kerja: kartun dan HD valid, seukuran, dan tetap ringan', () => {
  const cartoon = build('cartoon'), hd = build('hd');
  for (const id of Object.keys(cartoon)) {
    for (const o of [cartoon[id], hd[id]]) {
      for (const m of meshes(o.g)) assert.ok(Array.from(m.geometry.attributes.position.array).every(Number.isFinite), id);
    }
    assert.ok(meshes(cartoon[id].g).length <= 10, `${id}: ${meshes(cartoon[id].g).length} mesh kartun`);
    assert.ok(meshes(hd[id].g).length <= 12, `${id}: ${meshes(hd[id].g).length} mesh HD`);
    assert.ok(tris(cartoon[id].g) <= 2500, `${id}: ${tris(cartoon[id].g)} segitiga kartun`);
    assert.ok(tris(hd[id].g) <= 9000, `${id}: ${tris(hd[id].g)} segitiga HD`);
    assert.ok(tris(hd[id].g) > tris(cartoon[id].g), `${id}: HD harus lebih detail`);
    const a = new T.Box3().setFromObject(cartoon[id].g).getSize(new T.Vector3());
    const b = new T.Box3().setFromObject(hd[id].g).getSize(new T.Vector3());
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(a[k] - b[k]) < 0.3, `${id} ${k}: ${a[k].toFixed(2)} vs ${b[k].toFixed(2)}`);
  }
});

test('bagian bergerak tetap terpisah setelah digabung', () => {
  const o = build('cartoon');
  const parts = [o.observatory.globe, o.errors.dome, o.errors.beam, o.recorder.led, o.chaos.knot, o.spotify.vinyl, o.spotify.arm, o.pc1.monitor, ...o.dom.slabs, ...o.chaos.sparks.map((s) => s.m)];
  for (const p of parts) assert.ok(p && p.parent, 'bagian hilang');
  assert.ok(o.state.leds.length > 0 && o.state.leds.every((l) => l.m.emissive && l.sp > 0));
});

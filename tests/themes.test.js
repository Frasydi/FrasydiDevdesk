const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/three.min.js');
const Th = require('../themes.js');
const B = require('../build.js');
const St = require('../stairs.js');

const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c }, o));
const mesh = (geo, m, p, par) => { const o = new T.Mesh(geo, m); if (p) o.position.set(p[0], p[1], p[2]); if (par) par.add(o); return o; };
const H = { T, mat, bx: (w, h, d, m, p, par) => mesh(new T.BoxGeometry(w, h, d), m, p, par), cy: (a, b, h, m, p, par, s = 12) => mesh(new T.CylinderGeometry(a, b, h, s), m, p, par) };
const rect = (t, x, z, rot) => { const s = Th.SPEC[t], c = Math.abs(Math.cos(rot)), n = Math.abs(Math.sin(rot)); const hx = c * s.hw + n * s.hd, hz = n * s.hw + c * s.hd; return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz }; };

test('tiap tema punya 1..20 furnitur dan id unik', () => {
  assert.deepStrictEqual(Object.keys(Th.BY_THEME).sort(), ['gym', 'kamar', 'perpus', 'studio']);
  Object.entries(Th.BY_THEME).forEach(([k, ids]) => assert.ok(ids.length >= 10 && ids.length <= 20, k + ' ' + ids.length));
  assert.strictEqual(new Set(Th.LIST.map((s) => s.type)).size, Th.LIST.length);
});

test('semua perabot gym & studio musik bisa dipakai atau diduduki, dan tiap aksi lengkap', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'scene.js'), 'utf8');
  const block = (from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
  const uses = block('const USES = {', 'const PKEY'), anim = block('const AP = {', 'const aSkin'), play = block('const PLAY = {', 'function openPlay');
  const has = (text, key) => new RegExp('^\\s+' + key + ': ', 'm').test(text);
  Th.LIST.filter((s) => s.theme === 'gym' || s.theme === 'studio').forEach((s) => {
    assert.ok(s.use || s.seat, s.type + ' tidak bisa dipakai');
    if (!s.use || s.use === 'perpus') return;
    assert.ok(has(uses, s.use), s.use + ' tanpa label');
    if (has(play, s.use) || s.use === 'loker') return;
    assert.ok(has(anim, s.use), s.use + ' tanpa animasi');
  });
});

test('semua model terbangun, tidak tenggelam, dan alasnya mencakup ukuran modelnya', () => {
  Th.LIST.forEach((s) => {
    const e = Th.entry(H, s.type), g = e.build(0x336699), box = new T.Box3().setFromObject(g), sz = box.getSize(new T.Vector3());
    assert.ok(g.children.length > 0 && sz.y < 3, s.type);
    assert.ok(box.min.y > -0.01, s.type + ' tenggelam ' + box.min.y);
    if (!e.flat) {
      assert.ok(e.col.hw >= Math.max(-box.min.x, box.max.x) - 0.15, s.type + ' lebar ' + e.col.hw + ' vs ' + box.max.x);
      assert.ok(e.col.hd >= Math.max(-box.min.z, box.max.z) - 0.15, s.type + ' dalam ' + e.col.hd + ' vs ' + box.max.z);
    }
  });
});

test('tata letak bawaan: masuk ruangan, tidak tumpang tindih, pintu lengkung bebas', () => {
  Th.ROOMS.filter((r) => r.theme).forEach((r) => {
    const items = Th.LAYOUT[r.key], rs = items.map(([t, x, z, rot]) => ({ t, ...rect(t, x, z, rot), flat: Th.SPEC[t].flat, theme: Th.SPEC[t].theme }));
    assert.ok(items.length <= 20, r.key);
    rs.forEach((a) => {
      assert.strictEqual(a.theme, r.theme, a.t + ' bukan tema ' + r.theme);
      assert.ok(a.x0 >= r.x0 + 0.02 && a.x1 <= r.x1 - 0.02 && a.z0 >= r.z0 + 0.02 && a.z1 <= r.z1 - 0.02, r.key + ' ' + a.t + ' keluar ruangan ' + JSON.stringify(a));
    });
    const solid = rs.filter((a) => !a.flat);
    solid.forEach((a, i) => solid.slice(i + 1).forEach((b) => assert.ok(a.x1 <= b.x0 + 0.01 || b.x1 <= a.x0 + 0.01 || a.z1 <= b.z0 + 0.01 || b.z1 <= a.z0 + 0.01, r.key + ' tumpang tindih ' + a.t + ' & ' + b.t)));
    // celah pintu: lebar 1.4 di sepanjang dinding tempat ruangan ini tersambung
    const gaps = [];
    if (r.link) gaps.push({ side: B.OPP[r.link.side], c: r.link.c });
    Th.ROOMS.filter((o) => o.link && o.link.a === r.key).forEach((o) => gaps.push({ side: o.link.side, c: o.link.c }));
    gaps.forEach((gp) => solid.forEach((a) => {
      const x = gp.side === 'w' ? r.x0 : r.x1, near = gp.side === 'w' || gp.side === 'e' ? a.x0 < x + 0.6 && a.x1 > x - 0.6 && a.z1 > gp.c - 0.8 && a.z0 < gp.c + 0.8 : false;
      assert.ok(!near, r.key + ' ' + a.t + ' menutup pintu ' + gp.side);
    }));
  });
});

test('pemain bisa lewat pintu lengkung antarruang lantai atas (indoorStep & wallZone)', () => {
  const kids = Th.ROOMS.map((r) => ({ id: r.key, on: 'r0', ...r, link: r.link && { ...r.link } }));
  const a = kids.find((k) => k.id === 'utama'), l = kids.find((k) => k.id === 'santai');
  assert.strictEqual(B.wallZone(l, 3, 3, kids), 'in', 'celah pintu di dinding barat ruang santai');
  assert.strictEqual(B.wallZone(a, 3, 3, kids), 'in', 'celah pintu di dinding timur kamar utama');
  assert.strictEqual(B.wallZone(a, 3, 1, kids), 'wall');
  assert.strictEqual(B.wallZone(l, 3, 1, kids), 'wall');
});

test('indoorStep: lantai atas berisi banyak ruangan, hanya lewat pintu lengkung', () => {
  const r0 = { id: 'r0', main: true, x0: -8, x1: 8, z0: -6, z1: 6, h: 5 };
  r0.istairs = [St.fromSide(r0, 'e', 2.8, 9)];
  const kids = Th.ROOMS.map((r) => ({ id: r.key, on: 'r0', ind: true, h: 3, ...r, link: r.link && { ...r.link } }));
  const rooms = [r0, ...kids];
  B.levels(rooms);
  const step = (px, pz, x, z) => B.stairStep('r0', px, pz, x, z, rooms);
  assert.ok(step(4, 3, 3.4, 3), 'di ruang santai');
  assert.ok(step(3.4, 3, 2.6, 3), 'lewat pintu ke kamar utama');
  assert.strictEqual(step(3.4, 1, 3, 1), null, 'dinding antara santai dan kamar utama');
  assert.ok(step(2.6, 3, -2.6, 3), 'di kamar utama lalu ke gym lewat pintu barat');
  assert.ok(step(-3.4, 3, -4, 3), 'masuk gym');
});

test('lantai 2 bawaan: dari tangga semua ruangan terjangkau lewat pintu dan tidak terlalu penuh', () => {
  const hole = { x0: 5.7, x1: 8, z0: -3.7, z1: -1.4 }, R = 0.25, step = 0.1;
  const lounge = { tvbesar: [0.6, 0.5], arcade: [0.5, 0.45], sofa: [0.9, 0.4], kopi: [0.6, 0.35], rak: [0.6, 0.2], tanaman: [0.35, 0.35] };
  const boxes = [];
  const add = (hw, hd, x, z, rot) => { const c = Math.abs(Math.cos(rot)), n = Math.abs(Math.sin(rot)); boxes.push({ x0: x - (c * hw + n * hd), x1: x + (c * hw + n * hd), z0: z - (n * hw + c * hd), z1: z + (n * hw + c * hd) }); };
  Th.LOUNGE.filter(([t]) => t !== 'karpet').forEach(([t, x, z, rot]) => add(lounge[t][0], lounge[t][1], x, z, rot));
  Object.values(Th.LAYOUT).forEach((items) => items.forEach(([t, x, z, rot]) => { if (!Th.SPEC[t].flat) add(Th.SPEC[t].hw, Th.SPEC[t].hd, x, z, rot); }));
  const doors = Th.ROOMS.filter((r) => r.link).map((r) => { const a = Th.ROOMS.find((o) => o.key === r.link.a); return { x: r.link.side === 'w' ? r.x1 : r.x0, z: r.link.c, a, r }; });
  const hit = (b, x, z, m) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
  boxes.forEach((b) => assert.ok(!(b.x0 < hole.x1 + 0.3 && b.x1 > hole.x0 - 0.3 && b.z0 < hole.z1 + 0.3 && b.z1 > hole.z0 - 0.3), 'furnitur menutup tangga'));
  const inWall = (x, z) => [-3, 3].some((wx) => Math.abs(x - wx) < R && !doors.some((d) => d.x === wx && Math.abs(z - d.z) <= 0.8 - R));
  const free = (x, z) => x > -8 + R && x < 8 - R && z > -6 + R && z < 6 - R && !boxes.some((b) => hit(b, x, z, R)) && !hit(hole, x, z, 0) && !inWall(x, z);
  const key = (i, j) => i + ',' + j, at = (v, o) => Math.round((v - o) / step);
  const seen = new Set(), q = [];
  for (let x = hole.x0 - 0.8; x <= hole.x1 + 0.8; x += step) for (let z = hole.z0 - 0.8; z <= hole.z1 + 0.8; z += step) if (free(x, z) && !seen.has(key(at(x, -8), at(z, -6)))) { seen.add(key(at(x, -8), at(z, -6))); q.push([x, z]); }
  while (q.length) {
    const [x, z] = q.pop();
    [[step, 0], [-step, 0], [0, step], [0, -step]].forEach(([dx, dz]) => { const nx = x + dx, nz = z + dz, k = key(at(nx, -8), at(nz, -6)); if (!seen.has(k) && free(nx, nz)) { seen.add(k); q.push([nx, nz]); } });
  }
  Th.ROOMS.forEach((r) => {
    let total = 0, reach = 0;
    for (let x = r.x0 + R; x < r.x1 - R; x += step) for (let z = r.z0 + R; z < r.z1 - R; z += step) if (free(x, z)) { total++; if (seen.has(key(at(x, -8), at(z, -6)))) reach++; }
    assert.ok(total > 0 && reach / total > 0.85, r.key + ' terjangkau ' + reach + '/' + total);
  });
  doors.forEach((d) => assert.ok(seen.has(key(at(d.x, -8), at(d.z, -6))), 'pintu ' + d.r.key + ' terjangkau'));
});
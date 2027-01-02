const test = require('node:test');
const assert = require('node:assert');

global.window = {};
require('../avatar.js');
const { options, norm, toggleAcc, accList, ACC_MAX } = global.window.DDAvatar;

test('aksesoris bisa ditumpuk, data lama satu aksesoris tetap terbaca', () => {
  assert.strictEqual(norm({ acc: 'kalung' }).acc, 'kalung');
  assert.strictEqual(norm({ gender: 'wanita', acc: 'anting,x,kalung,anting,none,__proto__' }).acc, 'kalung,anting');
  assert.strictEqual(norm({ acc: ['kalung'] }).acc, 'none');

  assert.strictEqual(toggleAcc('none', 'anting'), 'anting');
  assert.strictEqual(toggleAcc('anting', 'kalung'), 'kalung,anting');
  assert.strictEqual(toggleAcc('kalung,anting', 'kalung'), 'anting');
  assert.strictEqual(toggleAcc('anting', 'anting'), 'none');
  assert.strictEqual(toggleAcc('kalung,anting', 'none'), 'none');

  const ids = options('acc').map(([id]) => id).filter((id) => id !== 'none');
  const full = ids.slice(0, ACC_MAX).join(',');
  assert.strictEqual(toggleAcc(full, ids[ACC_MAX]), full);
  assert.strictEqual(accList(ids.join(',')).length, ACC_MAX);
});

test('hiasan atasan wanita menempel di badan (tidak melayang bila dilihat dari samping)', () => {
  const T = require('../lib/three.min.js');
  const mesh = (g, m, p = [0, 0, 0], par) => { const o = new T.Mesh(g, m); o.position.set(...p); if (par) par.add(o); return o; };
  const lib = { T, mesh, rbox: (w, h, d, r, m, p, par) => mesh(new T.BoxGeometry(w, h, d, 4, 4, 4), m, p, par), mat: (c) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }) };
  for (const [outfit] of options('outfit')) {
    const body = new T.Group(), parts = {};
    global.window.DDAvatar.build(lib, body, parts, { gender: 'wanita', outfit, pants: 'panjang' });
    const meshes = parts.torso.children.filter((o) => o.isMesh);
    meshes.forEach((o) => { o.updateMatrixWorld(true); o.geometry.computeBoundingBox(); });
    const box = (o) => o.geometry.boundingBox.clone().applyMatrix4(o.matrix);
    // dua permukaan badan = mesh loft (BufferGeometry polos) pertama
    const skin = meshes.filter((o) => o.geometry.type === 'BufferGeometry').slice(0, 2);
    for (const o of meshes) {
      const b = box(o);
      if (skin.includes(o) || b.max.z > -0.05) continue;
      let gap = Infinity;
      const p = o.geometry.attributes.position, v = new T.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrix);
        const hit = new T.Raycaster(new T.Vector3(v.x, v.y, -1), new T.Vector3(0, 0, 1)).intersectObjects(skin)[0];
        if (hit) gap = Math.min(gap, hit.point.z - v.z);
      }
      // 3 cm: lapisan sah (mis. lampu di atas panel dada); bug lama melayang 4–7 cm
      assert.ok(gap < 0.03, `${outfit}: hiasan melayang ${gap.toFixed(3)} di y=${((b.min.y + b.max.y) / 2).toFixed(2)}`);
    }
  }
});

test('jilbab menutupi kepala bulat maupun kotak (sudut tidak menembus kain)', () => {
  const T = require('../lib/three.min.js');
  const mesh = (g, m, p = [0, 0, 0], par) => { const o = new T.Mesh(g, m); o.position.set(...p); if (par) par.add(o); return o; };
  // kotak membulat seperti di game
  const rbox = (w, h, d, r, m, p, par) => {
    const g = new T.BoxGeometry(w, h, d, 4, 4, 4), pos = g.attributes.position, v = new T.Vector3(), q = new T.Vector3();
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, cl = (x, a) => Math.max(-a, Math.min(a, x));
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); q.set(cl(v.x, hx), cl(v.y, hy), cl(v.z, hz));
      v.sub(q); if (v.lengthSq() > 1e-12) { v.normalize(); pos.setXYZ(i, q.x + v.x * r, q.y + v.y * r, q.z + v.z * r); }
    }
    return mesh(g, m, p, par);
  };
  const lib = { T, mesh, rbox, mat: (c) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }) };
  for (const head of ['bulat', 'kotak']) for (const hatS of ['hijab', 'hijabpita', 'hijabbunga', 'pashmina', 'syari', 'hijabsport']) {
    const body = new T.Group(), parts = {};
    global.window.DDAvatar.build(lib, body, parts, { gender: 'wanita', head, hatS });
    const skull = parts.head.children[0], hood = parts.head.children.find((o) => o.isMesh && o.geometry.type === 'BufferGeometry');
    hood.updateMatrixWorld(true);
    const p = skull.geometry.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // lewati bukaan wajah (depan-tengah) dan puncak (jauh di bawah ujung tudung)
      if ((v.z < 0 && Math.abs(v.x) < 0.135) || v.z < -0.1 || Math.hypot(v.x, v.z) < 0.01) continue;
      const flat = new T.Vector3(v.x, 0, v.z), hit = new T.Raycaster(new T.Vector3(0, v.y, 0), flat.clone().normalize()).intersectObject(hood)[0];
      assert.ok(hit && hit.distance > flat.length(), `${hatS}/${head}: kepala menembus di ${v.toArray().map((n) => n.toFixed(3))}`);
    }
  }
});

test('badan wanita punya lekuk dada yang terlihat dari samping', () => {
  const T = require('../lib/three.min.js');
  const mesh = (g, m, p = [0, 0, 0], par) => { const o = new T.Mesh(g, m); o.position.set(...p); if (par) par.add(o); return o; };
  const lib = { T, mesh, rbox: (w, h, d, r, m, p, par) => mesh(new T.BoxGeometry(w, h, d), m, p, par), mat: (c) => new T.MeshBasicMaterial({ color: c }) };
  for (const [outfit, min] of [['kaos', 0.05], ['hoodie', 0.025]]) {
    const body = new T.Group(), parts = {};
    global.window.DDAvatar.build(lib, body, parts, { gender: 'wanita', outfit });
    const top = parts.torso.children.find((o) => o.isMesh && o.geometry.type === 'BufferGeometry');
    top.updateMatrixWorld(true);
    const depth = (y) => -new T.Raycaster(new T.Vector3(0.066, y, -1), new T.Vector3(0, 0, 1)).intersectObject(top)[0].point.z;
    assert.ok(depth(0.08) - depth(-0.04) > min, `${outfit}: dada rata (${(depth(0.08) - depth(-0.04)).toFixed(3)})`);
  }
});

test('badan wanita tidak tembus pandang (permukaan menghadap keluar)', () => {
  const T = require('../lib/three.min.js');
  const mesh = (g, m, p = [0, 0, 0], par) => { const o = new T.Mesh(g, m); o.position.set(...p); if (par) par.add(o); return o; };
  // material satu sisi seperti di game: sinar hanya mengenai sisi luar
  const lib = { T, mesh, rbox: (w, h, d, r, m, p, par) => mesh(new T.BoxGeometry(w, h, d), m, p, par), mat: (c) => new T.MeshBasicMaterial({ color: c }) };
  for (const outfit of ['kaos', 'hoodie']) {
    const body = new T.Group(), parts = {};
    global.window.DDAvatar.build(lib, body, parts, { gender: 'wanita', outfit });
    const [top, hips] = parts.torso.children.filter((o) => o.isMesh && o.geometry.type === 'BufferGeometry');
    for (const [surface, y] of [[top, 0.1], [top, -0.05], [hips, -0.21]]) {
      surface.updateMatrixWorld(true);
      for (const [x, z] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const ray = new T.Raycaster(new T.Vector3(x, y, z), new T.Vector3(-x, 0, -z));
        const hit = ray.intersectObject(surface)[0];
        assert.ok(hit && hit.point.x * x + hit.point.z * z > 0, `${outfit}: sisi (${x},${z}) di y=${y} tembus`);
      }
    }
  }
});

test('pria tidak mendapat jilbab/aksesoris wanita, di editor maupun dari data lama', () => {
  const ids = (key, g) => options(key, g).map(([id]) => id);
  for (const [key, id] of [['hatS', 'hijab'], ['hatS', 'syari'], ['hatS', 'tiara'], ['acc', 'anting'], ['acc', 'broshijab']]) {
    assert.ok(!ids(key, 'pria').includes(id), id);
    assert.ok(ids(key, 'wanita').includes(id), id);
  }
  const man = norm({ gender: 'pria', hatS: 'hijab', acc: 'anting,jam' });
  assert.deepStrictEqual([man.hatS, man.hat, man.acc], ['none', false, 'jam']);
  assert.strictEqual(norm({ gender: 'wanita', hatS: 'hijab' }).hatS, 'hijab');
});

test('NPC acak memakai karakter pemain yang dilebur jadi satu mesh ringan', () => {
  const T = require('../lib/three.min.js');
  const { random, crowd, LISTS } = global.window.DDAvatar;
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const seen = new Set();
  let tris = 0;
  for (let i = 0; i < 80; i++) {
    const cfg = random(rand);
    seen.add(cfg.gender);
    for (const key of ['hair', 'hatS', 'acc']) for (const id of cfg[key].split(',')) assert.ok(options(key, cfg.gender).some(([x]) => x === id), `${cfg.gender} ${key} ${id}`);
    for (const key of ['outfit', 'pants', 'shoes', 'back', 'glassS', 'eyes']) assert.ok(LISTS[key][cfg[key]], `${key} ${cfg[key]}`);
    const npc = crowd(T, cfg), g = npc.mesh.geometry;
    assert.ok(npc.mesh.isSkinnedMesh && npc.legs.length === 2 && npc.arms.length === 2);
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    assert.deepStrictEqual([...new Set(g.attributes.skinIndex.array.filter((_, j) => j % 4 === 0))].sort(), [0, 1, 2, 3, 4]);
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y > -0.1 && g.boundingBox.max.y < 2.3, `tinggi ${g.boundingBox.min.y}..${g.boundingBox.max.y}`);
    tris = Math.max(tris, g.attributes.position.count / 3);
  }
  assert.strictEqual(seen.size, 2);
  assert.ok(tris < 9000, `segitiga per NPC terlalu banyak: ${tris}`);
});

test('mulut warga/pemandu bergerak saat bicara lalu kembali seperti semula', () => {
  const T = require('../lib/three.min.js'), { crowd, DEF } = global.window.DDAvatar;
  for (const mouth of ['senyum', 'gigi', 'lidah']) {
    const npc = crowd(T, { ...DEF, mouth }), pos = npc.mesh.geometry.attributes.position;
    const before = pos.array.slice(), talkG = npc.mesh.children.at(-1).children[0];
    assert.strictEqual(talkG.visible, false);
    npc.talk({ on: true, open: 0.8, wide: 0.3, round: 0, teeth: false });
    assert.ok(talkG.visible, mouth);
    assert.ok(pos.array.some((v, i) => v !== before[i]), 'mulut diam disembunyikan');
    npc.talk(null);
    assert.ok(!talkG.visible && pos.array.every((v, i) => v === before[i]), mouth);
  }
});

test('model rambut dipisah per gender, tiap model tetap bisa dipilih', () => {
  const ids = (g) => options('hair', g).map(([id]) => id);
  const pria = ids('pria'), wanita = ids('wanita'), all = ids();
  assert.ok(pria.includes('pendek') && !pria.includes('panjang'));
  assert.ok(wanita.includes('panjang') && !wanita.includes('pendek'));
  assert.deepStrictEqual([...new Set([...pria, ...wanita])].sort(), [...all].sort());
});

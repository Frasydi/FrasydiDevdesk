/* Luar rumah: siang/malam, kompleks perumahan, NPC latar, rumput yang bisa dipotong, batu yang bisa dipungut.
   Semua memakai instancing / static batching dan tanpa lampu tambahan supaya tetap ringan. */
(() => {
  /* ---------- waktu ---------- */
  // [jam, langit atas, cakrawala, pengali warna benda luar, kadar malam]
  const KEYS = [
    [0, 0x050718, 0x1c1f40, [0.34, 0.4, 0.66], 1],
    [5, 0x0a0d28, 0x2a2850, [0.36, 0.42, 0.68], 1],
    [6.5, 0x4b5fa0, 0xf6a66a, [1.05, 0.88, 0.82], 0.3],
    [8, 0x4f97e0, 0xcfe8ff, [1.5, 1.5, 1.38], 0],
    [16, 0x4f97e0, 0xcfe8ff, [1.5, 1.5, 1.38], 0],
    [18, 0x4a4a90, 0xff8a55, [1.15, 0.84, 0.72], 0.35],
    [19.5, 0x050718, 0x1c1f40, [0.34, 0.4, 0.66], 1],
    [24, 0x050718, 0x1c1f40, [0.34, 0.4, 0.66], 1],
  ];
  const MODES = [['Waktu sekarang', null], ['Pagi', 7.6], ['Siang', 12], ['Sore', 17.8], ['Malam', 21]];
  // pilihan tersimpan: auto = ikut jam & cuaca asli; selain itu jam dan cuaca diatur sendiri
  function skySelection(saved) {
    const o = saved && typeof saved === 'object' ? saved : {};
    const old = !o.sky && MODES[o.mode | 0];
    const sky = o.sky || (old && old[1] !== null ? { auto: false, hour: old[1] } : {});
    const hour = Number(sky.hour);
    return { auto: sky.auto !== false, hour: hour >= 0 && hour < 24 ? hour : 12, kind: typeof sky.kind === 'string' ? sky.kind : 'cerah' };
  }
  const hhmm = (h) => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0');
  const mix = (a, b, t) => a + (b - a) * t;
  const mixHex = (a, b, t) => [16, 8, 0].reduce((n, s) => n | (Math.round(mix((a >> s) & 255, (b >> s) & 255, t)) << s), 0);

  function dayState(hour) {
    const h = ((hour % 24) + 24) % 24;
    let i = 0;
    while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = (h - a[0]) / (b[0] - a[0]);
    return { top: mixHex(a[1], b[1], t), horizon: mixHex(a[2], b[2], t), tint: a[3].map((v, k) => mix(v, b[3][k], t)), night: mix(a[4], b[4], t) };
  }

  // langit mendung: warna ditarik ke kelabu, benda luar sedikit lebih gelap
  function overcast(state, cloud) {
    if (!cloud) return state;
    const grey = (n) => {
      const l = Math.round((((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) * 0.85);
      return mixHex(n, (l << 16) | (l << 8) | Math.min(255, l + 8), cloud);
    };
    const avg = (state.tint[0] + state.tint[1] + state.tint[2]) / 3;
    return { top: grey(state.top), horizon: grey(state.horizon), tint: state.tint.map((v) => mix(v, avg, cloud * 0.6) * (1 - 0.25 * cloud)), night: state.night };
  }

  /* ---------- jalur NPC: keliling persegi { x, z0, z1 } ---------- */
  const perimeter = (r) => 2 * (2 * r.x + (r.z1 - r.z0));
  function rectPoint(r, s) {
    const w = 2 * r.x, d = r.z1 - r.z0;
    let u = ((s % perimeter(r)) + perimeter(r)) % perimeter(r);
    if (u < w) return { x: -r.x + u, z: r.z0, dx: 1, dz: 0 };
    u -= w; if (u < d) return { x: r.x, z: r.z0 + u, dx: 0, dz: 1 };
    u -= d; if (u < w) return { x: r.x - u, z: r.z1, dx: -1, dz: 0 };
    u -= w; return { x: -r.x, z: r.z1 - u, dx: 0, dz: -1 };
  }

  /* ---------- memilih rumput/batu yang dibidik (sinar vs bola) ---------- */
  function pickItem(items, o, d, reach) {
    let best = -1, bd = reach;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.hidden || it.gone > 0) continue;
      const vx = it.x - o.x, vy = it.y - o.y, vz = it.z - o.z, t = vx * d.x + vy * d.y + vz * d.z;
      if (t < 0 || t >= bd) continue;
      if (vx * vx + vy * vy + vz * vz - t * t <= it.r * it.r) { best = i; bd = t; }
    }
    return best < 0 ? null : { i: best, d: bd };
  }
  const REGROW = 180, GROW = 60, RESPAWN = 240;
  // tinggi rumput (0..1) menurut sisa waktu tumbuh
  const grassHeight = (gone) => (gone <= 0 ? 1 : 0.16 + 0.84 * Math.max(0, Math.min(1, (GROW - gone) / GROW)));
  function cutAround(items, i, radius) {
    const c = items[i];
    let n = 0;
    for (const it of items) if (!it.hidden && it.gone <= 0 && Math.hypot(it.x - c.x, it.z - c.z) <= radius) { it.gone = REGROW + GROW; n++; }
    return n;
  }

  const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- tata letak perumahan & kota ---------- */
  const REACH = 45; // batas jalan pemain (lihat walkable di scene.js)
  const FAR_ROAD = { x: 54.2, z0: -54.5, z1: 54.5 }, FAR_WALK = { x: 52.4, z0: -53, z1: 53 };
  // [x, z, arah hadap] rumah tambahan; bagian depan menghadap halaman
  function suburbHouses() {
    const list = [];
    // mengisi celah di antara rumah utama
    for (const x of [-39.5, 39.5]) for (const z of [-39.5, 39.5]) list.push([x, z, z < 0 ? 0 : Math.PI]);
    list.push([-12, -40, 0], [12, -40, 0], [-11, 40.5, Math.PI], [14.5, 40.5, Math.PI]);
    list.push([-39.5, -11.5, Math.PI / 2], [-39.5, 11.5, Math.PI / 2], [39.5, -12.5, -Math.PI / 2], [39.5, 9, -Math.PI / 2]);
    // deretan jauh di depan & belakang
    for (const z of [50, 59, 68]) for (let x = -45; x <= 45; x += 9) list.push([x, -z, 0], [x, z, Math.PI]);
    // satu deret di kiri & kanan, sebelum batas kota
    for (let z = -36; z <= 36; z += 9) list.push([-49, z, Math.PI / 2], [49, z, -Math.PI / 2]);
    // distrik luar: rumah di tepi jalan lingkar luar dan tiga deret padat di belakang bangunan-bangunan wisata
    for (const x of [-54, -46, -12, -4, 4, 12, 44, 52]) list.push([x, 88, Math.PI]);
    for (const x of [-54, -46, -6, 2, 10, 18, 44, 53]) list.push([x, -88, 0]);
    for (const z of [106, 115, 124]) for (let x = -54; x <= 54; x += 9) list.push([x, -z, 0], [x, z, Math.PI]);
    for (let z = -84; z <= 84; z += 9) if (Math.abs(z) > 58) list.push([-67, z, Math.PI / 2], [67, z, -Math.PI / 2]);
    return list;
  }
  // gedung pencakar langit di sisi kiri & kanan; layer 1 = deret belakang (lebih tinggi dan berkabut)
  function skyline(rand) {
    const list = [];
    for (const side of [-1, 1]) {
      for (const [layer, x, step, low, high] of [[0, 88, 8, 12, 28], [0, 97, 9, 16, 36], [1, 109, 9.5, 24, 52]]) {
        for (let z = -120 + (x % 5); z <= 120; z += step) {
          const w = 4 + rand() * 2.5, d = step * (0.55 + rand() * 0.3), h = low + rand() * (high - low);
          list.push({ side, layer, x: side * (x + rand() * 2), z, w, d, h, c: (rand() * 6) | 0, top: rand(), u: (rand() * 8) | 0, v: (rand() * 8) | 0 });
        }
      }
    }
    return list;
  }

  /* Rumpun rumput: bilah melengkung, gelap di pangkal dan terang di ujung. Tiap segitiga punya kembaran
     terbalik dengan normal yang sama (ke atas): dengan material dua sisi, sisi belakangnya jadi hitam. */
  function tuftGeometry(T, rand, count = 18) {
    const pos = [], nor = [], col = [];
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = 0.22 + rand() * 0.33, lean = 0.06 + rand() * 0.14, turn = a + (rand() - 0.5) * 1.6, w = 0.016 + rand() * 0.01;
      const dx = Math.cos(turn), dz = Math.sin(turn), wx = -dz * w, wz = dx * w;
      const bl = [x - wx, 0, z - wz, 0.45], br = [x + wx, 0, z + wz, 0.45];
      const mx = x + dx * lean * 0.3, mz = z + dz * lean * 0.3;
      const ml = [mx - wx * 0.7, h * 0.65, mz - wz * 0.7, 0.85], mr = [mx + wx * 0.7, h * 0.65, mz + wz * 0.7, 0.85];
      const tip = [x + dx * lean, h, z + dz * lean, 1.25];
      for (const [p, q, s] of [[bl, br, mr], [bl, mr, ml], [ml, mr, tip]]) {
        for (const v of [p, q, s, s, q, p]) { pos.push(v[0], v[1], v[2]); nor.push(0, 1, 0); col.push(v[3], v[3], v[3]); }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return g;
  }

  const SCATTER = [0, 900, 1600];
  // sebaran merata (grid yang diacak posisinya) agar tidak bergerombol atau bolong
  function scatterPoints(rand, count, FX, FZ) {
    const w = (FX - 1) * 2, d = FX + FZ - 2, cols = Math.max(1, Math.round(Math.sqrt(count * w / d))), rows = Math.ceil(count / cols);
    const out = [];
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + ((i % cols) + rand()) / cols * w, z = -FX + 1 + (Math.floor(i / cols) + rand()) / rows * d;
      out.push({ x, z, s: 0.3 + rand() * 0.18, a: rand() * 6, bloom: rand() < 0.07 });
    }
    return out;
  }

  /* ---------- pembuatan dunia luar ----------
     opts: { scene, sky, mat, canvasTex, bake, solids, discs, extra: [material/objek luar], free(x,z), roofed(x,z), FX, FZ, GX } */
  function create(T, opts) {
    const { scene, sky, mat, canvasTex, bake, solids, discs, free, FX, FZ, GX } = opts;
    // daftar persegi [x0, x1, z0, z1] (jalan penghubung dll.): rumah dan pohon yang titik tengahnya di sana dibuang
    const cleared = ([x, z]) => !(opts.clear || []).some((c) => x > c[0] && x < c[1] && z > c[2] && z < c[3]);
    const rand = rng(20240), root = new T.Group(); scene.add(root);
    const hdm = typeof window !== 'undefined' && window.DDGeo && window.DDGeo.active ? window.DDHdModels : null;
    if (hdm) window.DDGeo.setBevel(false); // latar jauh; dipulihkan sebelum NPC
    const still = new T.Group(); root.add(still);
    const box = (w, h, d, m, x, y, z, par) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); (par || still).add(o); return o; };
    const dummy = new T.Object3D(), color = new T.Color();
    const instanced = (geo, m, n) => { const o = new T.InstancedMesh(geo, m, n); o.frustumCulled = false; root.add(o); return o; };
    const put = (m, i, x, y, z, ry, sx, sy, sz) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); };

    /* ----- jalan & trotoar ----- */
    const road = mat(0x3a3d46, { roughness: 1 }), walk = mat(0x9c988e, { roughness: 1 }), stripe = mat(0xe8e4c8, { roughness: 1 });
    const ring = (rect, width, m, y) => {
      const zc = (rect.z0 + rect.z1) / 2, len = rect.z1 - rect.z0;
      for (const z of [rect.z0, rect.z1]) box(2 * rect.x + width, 0.02, width, m, 0, y, z);
      for (const s of [-1, 1]) box(width, 0.02, len - width, m, s * rect.x, y, zc);
    };
    const LANE = { x: 30.5, z0: -30.5, z1: 31.5 };
    const WALKS = [{ x: 27.5, z0: -27.5, z1: 28.5 }, { x: 33.5, z0: -33.5, z1: 34.5 }];
    ring(LANE, 4.4, road, -0.025);
    WALKS.forEach((w) => ring(w, 1.4, walk, -0.012));
    for (let s = 0; s < perimeter(LANE); s += 3.4) { const q = rectPoint(LANE, s); box(q.dx ? 1.4 : 0.12, 0.02, q.dx ? 0.12 : 1.4, stripe, q.x, -0.012, q.z); }

    /* ----- rumah tetangga ----- */
    const glass = mat(0x7fa8c8, { roughness: 0.3, emissive: 0xffc870, emissiveIntensity: 0 }); glass.userData.dyn = true;
    const trim = mat(0xf1f5f9), door = mat(0x5a3a28), pole0 = hdm && mat(0x8b8f99, { roughness: 0.9 });
    const WALLC = [0xd9a066, 0x8fb4c9, 0xc98f9e, 0xb8c98f, 0xe0d5b0, 0xa99bd0], ROOFC = [0x8a3b2e, 0x33475f, 0x4f6b45, 0x6b4c33];
    const HOUSES = [
      [-24, -39.5, 0], [0, -39.5, 0], [24, -39.5, 0],
      [-25, 40.5, Math.PI], [4, 40.5, Math.PI], [25, 40.5, Math.PI],
      [-39.5, -23, Math.PI / 2], [-39.5, 0, Math.PI / 2], [-39.5, 23, Math.PI / 2],
      [39.5, -22, -Math.PI / 2], [39.5, -3, -Math.PI / 2], [39.5, 20, -Math.PI / 2],
    ].filter(cleared);
    const roofShape = new T.Shape(); roofShape.moveTo(-3.9, 0); roofShape.lineTo(3.9, 0); roofShape.lineTo(0, 1.9); roofShape.closePath();
    const mainDetail = [], mainGroups = []; // hiasan HD rumah utama; ikut culling jarak (houseLod)
    HOUSES.forEach(([x, z, ry], i) => {
      const h = new T.Group(); h.position.set(x, 0, z); h.rotation.y = ry; still.add(h); mainGroups.push(h);
      const tall = i % 3 === 1 ? 4.6 : 3, wall = mat(WALLC[i % WALLC.length], { roughness: 0.9 });
      box(7, tall, 5.2, wall, 0, tall / 2, 0, h);
      const roof = new T.Mesh(new T.ExtrudeGeometry(roofShape, { depth: 5.8, bevelEnabled: false }), mat(ROOFC[i % ROOFC.length], { roughness: 0.8, flatShading: true }));
      roof.position.set(0, tall, -2.9); h.add(roof);
      box(1.1, 2.1, 0.06, door, 0, 1.05, 2.62, h);
      for (const wx of [-2.2, 2.2]) for (const wy of tall > 4 ? [1.5, 3.4] : [1.5]) {
        box(1.55, 1.15, 0.05, trim, wx, wy, 2.61, h); box(1.35, 0.95, 0.05, glass, wx, wy, 2.64, h);
      }
      box(0.5, 1, 0.5, door, 2.2, tall + 1.3, -1, h);
      if (hdm) {
        for (const y of tall > 4 ? [1.5, 3.4] : [1.5]) h.add(new T.Mesh(hdm.yard.windowTrim(T, y), trim));
        // fondasi, cerobong bertutup, talang, kanopi & anak tangga pintu
        box(7.12, 0.24, 5.32, pole0, 0, 0.12, 0, h);
        box(0.66, 0.12, 0.66, trim, 2.2, tall + 1.84, -1, h);
        for (const s of [-1, 1]) { box(0.14, 0.1, 5.9, trim, s * 3.8, tall + 0.02, 0, h); box(0.08, tall, 0.08, trim, s * 3.46, tall / 2, 2.65, h); }
        box(1.6, 0.1, 0.6, door, 0, 2.3, 2.9, h);
        box(1.5, 0.12, 0.5, pole0, 0, 0.06, 2.9, h);
        for (const s of [-1, 1]) box(0.08, 2.15, 0.08, trim, s * 0.63, 1.07, 2.64, h);
        const knob = new T.Mesh(new T.SphereGeometry(0.055, 12, 8), trim); knob.position.set(0.38, 1.05, 2.69); h.add(knob);
        const extra = new T.Mesh(hdm.yard.houseDetail(T, tall, true), mat(ROOFC[(i + 2) % ROOFC.length], { roughness: 0.8 }));
        h.add(extra); extra.userData.lod = true; mainDetail.push({ o: extra, x, z });
      }
      const turned = Math.abs(Math.sin(ry)) > 0.5, hw = turned ? 2.7 : 3.6, hd = turned ? 3.6 : 2.7;
      solids.push([x - hw, x + hw, z - hd, z + hd]);
    });

    const pole = mat(0x2b2f3a), lamp = mat(0xfff1c4, { emissive: 0xffd98a, emissiveIntensity: 0 }); lamp.userData.dyn = true;

    /* ----- perumahan padat: semua rumah tambahan berbagi beberapa InstancedMesh ----- */
    const town = rng(777), white = mat(0xffffff, { roughness: 0.85 });
    const mergeBoxes = (parts) => {
      const pos = [], nor = [];
      for (const [w, h, d, x, y, z] of parts) {
        const g = new T.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
        pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose();
      }
      const out = new T.BufferGeometry();
      out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      return out;
    };
    const extraHouses = suburbHouses().filter(cleared);
    const walls = instanced(new T.BoxGeometry(7, 1, 5.2).translate(0, 0.5, 0), white, extraHouses.length);
    const roofs = instanced(new T.ExtrudeGeometry(roofShape, { depth: 5.8, bevelEnabled: false }).translate(0, 0, -2.9), mat(0xffffff, { roughness: 0.8, flatShading: true }), extraHouses.length);
    const windows = instanced(mergeBoxes([[1.35, 0.95, 0.05, -2.2, 1.5, 2.63], [1.35, 0.95, 0.05, 2.2, 1.5, 2.63]]), glass, extraHouses.length);
    const upper = instanced(mergeBoxes([[1.35, 0.95, 0.05, -2.2, 3.4, 2.63], [1.35, 0.95, 0.05, 2.2, 3.4, 2.63]]), glass, extraHouses.length);
    const doors = instanced(mergeBoxes([[1.1, 2.1, 0.06, 0, 1.05, 2.62]]), door, extraHouses.length);
    const trims = hdm && [1.5, 3.4].map((y) => instanced(hdm.yard.windowTrim(T, y), trim, extraHouses.length));
    const details = hdm && [3, 4.6].map((t) => instanced(hdm.yard.houseDetail(T, t, false), white, extraHouses.length));
    const detailAt = [];
    extraHouses.forEach(([x, z, ry], i) => {
      const tall = town() < 0.4 ? 4.6 : 3;
      if (details) {
        const a = tall > 4 ? 1 : 0;
        detailAt.push({ i, x, z, ry, k: a }); put(details[1 - a], i, x, 0, z, ry, 0, 0, 0);
        details[a].setColorAt(i, color.setHex(ROOFC[(i * 7 + 1) % ROOFC.length])); details[1 - a].setColorAt(i, color.setHex(0xffffff));
      }
      if (trims) { put(trims[0], i, x, 0, z, ry, 1, 1, 1); put(trims[1], i, x, 0, z, ry, 1, tall > 4 ? 1 : 0, 1); }
      put(walls, i, x, 0, z, ry, 1, tall, 1); put(roofs, i, x, tall, z, ry, 1, 0.8 + town() * 0.4, 1);
      put(windows, i, x, 0, z, ry, 1, 1, 1); put(upper, i, x, 0, z, ry, 1, tall > 4 ? 1 : 0, 1); put(doors, i, x, 0, z, ry, 1, 1, 1);
      walls.setColorAt(i, color.setHex(WALLC[(town() * WALLC.length) | 0])); roofs.setColorAt(i, color.setHex(ROOFC[(town() * ROOFC.length) | 0]));
      if (Math.abs(x) < 64 && Math.abs(z) < 110) {
        const turned = Math.abs(Math.sin(ry)) > 0.5, hw = turned ? 2.7 : 3.6, hd = turned ? 3.6 : 2.7;
        solids.push([x - hw, x + hw, z - hd, z + hd]);
      }
    });

    /* culling jarak: rumah utama & rumah padat yang jauh tidak digambar sama sekali; hiasan HD hanya untuk yang dekat */
    const DETAIL_FAR = 42, DETAIL_NEAR = 38, HOUSE_FAR = 96, HOUSE_NEAR = 90;
    const houseBase = [walls, roofs, windows, upper, doors, ...(trims || [])];
    const baseMat = houseBase.map((m) => m.instanceMatrix.array.slice());
    const mainHouses = mainGroups;
    const townOn = new Uint8Array(extraHouses.length).fill(1);
    let lodX = 1e9, lodZ = 1e9, nextView = 0;
    const viewM = new T.Matrix4(), viewF = new T.Frustum(), hs = new T.Sphere(new T.Vector3(), 5.5);
    const inView = (f, x, z) => { hs.center.set(x, 2.5, z); return f.intersectsSphere(hs); };
    const houseLod = (camera, force) => {
      const cam = camera.position || camera, now = performance.now();
      if (now >= nextView || force) {
        nextView = now + 100;
        // rumah di luar jangkauan atau di luar pandangan kamera tidak digambar (yang dekat tetap ada agar pantulan cermin utuh)
        const f = camera.projectionMatrix ? viewF.setFromProjectionMatrix(viewM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)) : null;
        const want = (x, z, was) => { const d = Math.hypot(x - cam.x, z - cam.z); return d < 8 || (d < (was ? HOUSE_FAR : HOUSE_NEAR) && (!f || inView(f, x, z))); };
        for (const g of mainHouses) g.visible = want(g.position.x, g.position.z, g.visible);
        let changed = false;
        extraHouses.forEach(([x, z], i) => {
          const on = want(x, z, townOn[i]) ? 1 : 0;
          if (on === townOn[i] && !force) return;
          townOn[i] = on; changed = true;
          houseBase.forEach((m, k) => { const a = m.instanceMatrix.array; for (let j = i * 16; j < i * 16 + 16; j++) a[j] = on ? baseMat[k][j] : 0; });
        });
        if (changed) for (const m of houseBase) m.instanceMatrix.needsUpdate = true;
      }
      if (!hdm || (!force && Math.hypot(cam.x - lodX, cam.z - lodZ) < 2)) return;
      lodX = cam.x; lodZ = cam.z;
      for (const m of mainDetail) { const d = Math.hypot(m.x - cam.x, m.z - cam.z); m.o.visible = d < (m.o.visible ? DETAIL_FAR : DETAIL_NEAR); }
      for (const a of detailAt) {
        const d = Math.hypot(a.x - cam.x, a.z - cam.z), on = d < (a.on ? DETAIL_FAR : DETAIL_NEAR);
        if (on === a.on && !force) continue;
        a.on = on; put(details[a.k], a.i, a.x, 0, a.z, a.ry, on ? 1 : 0, on ? 1 : 0, on ? 1 : 0);
        details[a.k].instanceMatrix.needsUpdate = true;
      }
    };
    houseLod({ x: 0, z: 0 }, true);
    for (const z of [-63.5, -54.5, 54.5, 63.5]) box(108.4, 0.02, z * z > 3000 ? 2 : 2.6, road, 0, -0.025, z);
    for (const s of [-1, 1]) box(2.6, 0.02, 109 - 2.6, road, s * FAR_ROAD.x, -0.025, 0);

    const treeAt = [];
    for (const x of [-49, -40, -31, -22, -13, -4, 5, 14, 23, 32, 41, 49]) for (const z of [-72, 72]) treeAt.push([x + town() * 3, z + town() * 2]);
    for (const x of [-49, 49]) for (const z of [-68, -59, -48, -42, 42, 48, 59, 68]) treeAt.push([x + town() * 1.5, z + town() * 2]);
    for (const x of [-57.5, 57.5]) for (let z = -54; z <= 54; z += 7.2) treeAt.push([x, z + town()]);
    // jalan lingkar luar: pohon di tepi jalan dan kebun di sela-sela
    for (const sz of [-1, 1]) {
      for (let x = -52; x <= 52; x += 6.5) treeAt.push([x + town() * 2, sz * (83 + town() * 1.5)]);
      for (let x = -52; x <= 52; x += 8) for (const z of [97, 101, 110, 119]) treeAt.push([x + town() * 3, sz * (z + town() * 2)]);
      for (let x = -50; x <= 50; x += 9) treeAt.push([x + town() * 2, sz * (73.2 + town())]); // sisi dalam jalan lingkar luar
      for (const sx of [-1, 1]) for (let z = 57; z < 78; z += 7.5) treeAt.push([sx * (58.6 + town()), sz * (z + town())]); // tepi luar jalan samping
    }
    treeAt.splice(0, treeAt.length, ...treeAt.filter(cleared));
    // pohon peneduh di kedua sisi jalan penghubung (tidak disaring: memang di dalam area bebas rumah)
    for (const [ax, off, sz, z0] of [[-4, 3.7, 1, 37], [-6, 2.8, -1, 47]]) {
      for (let z = z0; z < 73; z += 8) { if (z > 51 && z < 67) continue; for (const s of [-1, 1]) treeAt.push([ax + s * off, sz * z]); }
    }
    const trunks = instanced(hdm ? hdm.yard.trunk(T, 14, 5) : new T.CylinderGeometry(0.18, 0.26, 1.6, 6).translate(0, 0.8, 0), hdm ? mat(0x5a3a28, { roughness: 0.95, vertexColors: true }) : door, treeAt.length);
    const crowns = instanced(hdm ? hdm.yard.crown(T, 300, 1.6) : new T.ConeGeometry(1.4, 3.4, 7).translate(0, 3, 0), mat(hdm ? 0x2f7a3a : 0x1f5a35, hdm ? { roughness: 0.8, vertexColors: true } : { roughness: 1, flatShading: true }), treeAt.length);
    treeAt.forEach(([x, z], i) => {
      const s = 0.7 + town() * 0.6, turn = town() * 6;
      put(trunks, i, x, 0, z, turn, s, s, s); put(crowns, i, x, 0, z, turn, s, s, s);
      // warna tiap pohon sedikit beda (tanpa town() supaya susunan kota tidak bergeser)
      if (hdm) crowns.setColorAt(i, color.setHSL(0.16 + (i % 7) * 0.02, 0.35, 0.74 + (i % 5) * 0.06));
    });

    /* ----- kota: gedung pencakar langit (hanya pemandangan, di luar jangkauan pemain) ----- */
    const facade = (night) => {
      const lit = rng(99);
      const t = canvasTex(128, 128, (g) => {
        g.fillStyle = night ? '#141a2c' : '#f4f6fa'; g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 64; i++) {
          g.fillStyle = night ? (lit() < 0.38 ? ['#ffd98a', '#ffefc2', '#a9d4ff'][(lit() * 3) | 0] : '#232b42') : ['#5f7fa6', '#6f93ba', '#86a9cc'][(lit() * 3) | 0];
          g.fillRect((i % 8) * 16 + 4, ((i / 8) | 0) * 16 + 4, 10, 9);
        }
      });
      t.wrapS = t.wrapT = T.RepeatWrapping; return t;
    };
    const dayTex = facade(false), nightTex = facade(true), haze = new T.Color();
    const cityMats = [0.14, 0.42].map((amt) => {
      const m = new T.MeshBasicMaterial({ map: dayTex, vertexColors: true, fog: false, toneMapped: false });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uHaze = { value: haze }; sh.uniforms.uAmt = { value: amt };
        sh.fragmentShader = 'uniform vec3 uHaze; uniform float uAmt;\n' + sh.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, uAmt);');
      };
      return m;
    });
    const CITY = [0xcfd8e6, 0xb6c6dc, 0xe2d6c8, 0xa9bccb, 0xd5cfe0, 0xc4d6d2].map((c) => new T.Color(c));
    const buffers = new Map();
    const tower = (b, side, x, z, w, d, y0, y1, c) => {
      const key = side + ':' + b.layer;
      if (!buffers.has(key)) buffers.set(key, { layer: b.layer, pos: [], uv: [], col: [] });
      const g = buffers.get(key), x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, inner = side > 0 ? x0 : x1;
      const face = (p, len, shade, flat) => {
        const u0 = flat ? 0 : b.u / 8, v0 = flat ? 0 : (b.v + y0 / 1.4) / 8, du = flat ? 0.001 : len / 12.8, dv = flat ? 0.001 : (y1 - y0) / 11.2;
        const uv = [[u0, v0], [u0 + du, v0], [u0 + du, v0 + dv], [u0, v0 + dv]];
        for (const k of [0, 1, 2, 0, 2, 3]) { g.pos.push(...p[k]); g.uv.push(...uv[k]); g.col.push(c.r * shade, c.g * shade, c.b * shade); }
      };
      // sisi yang membelakangi halaman tidak pernah terlihat, jadi tidak dibuat
      const zs = side > 0 ? [inner, inner, z0, z1] : [inner, inner, z1, z0];
      face([[zs[0], y0, zs[2]], [zs[1], y0, zs[3]], [zs[1], y1, zs[3]], [zs[0], y1, zs[2]]], d, 1);
      face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], w, 0.72);
      face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], w, 0.72);
      face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], w, 0.5, true);
    };
    skyline(rng(4242)).forEach((b) => {
      const c = CITY[b.c];
      tower(b, b.side, b.x, b.z, b.w, b.d, 0, b.h, c);
      if (b.top < 0.55) tower(b, b.side, b.x, b.z, b.w * 0.65, b.d * 0.65, b.h, b.h * (1.12 + b.top * 0.3), c);
      if (b.top < 0.2) tower(b, b.side, b.x, b.z, 0.25, 0.25, b.h * (1.12 + b.top * 0.3), b.h * 1.35 + 2, c);
    });
    buffers.forEach(({ layer, pos, uv, col }) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      g.computeBoundingSphere();
      root.add(new T.Mesh(g, cityMats[layer]));
    });

    /* ----- mobil lalu lalang (latar; berhenti bila pemain ada di depannya) ----- */
    const CARS = 18;
    const bodies = instanced(hdm ? hdm.yard.carBody(T) : new T.BoxGeometry(1.7, 0.55, 3.5).translate(0, 0.62, 0), white, CARS);
    const cabins = instanced(hdm ? hdm.yard.carCabin(T) : new T.BoxGeometry(1.55, 0.5, 1.8).translate(0, 1.14, -0.2), mat(0x2b3a52, { roughness: 0.25 }), CARS);
    const wheels = instanced(hdm ? hdm.yard.wheels(T) : new T.CylinderGeometry(0.34, 0.34, 1.82, 10).rotateZ(Math.PI / 2).translate(0, 0.34, 0), mat(0x16171c, hdm ? { roughness: 0.55, metalness: 0.4 } : { roughness: 1 }), CARS * 2);
    const beams = instanced(mergeBoxes([[0.32, 0.14, 0.04, -0.55, 0.66, 1.76], [0.32, 0.14, 0.04, 0.55, 0.66, 1.76]]), lamp, CARS);
    const CARC = [0xdc2626, 0x2563eb, 0xf8fafc, 0x111827, 0xfacc15, 0x10b981, 0x9ca3af];
    const cars = Array.from({ length: CARS }, (_, i) => {
      const path = i < 10 ? LANE : FAR_ROAD, dir = i % 2 ? 1 : -1, n = i < 10 ? 10 : CARS - 10;
      bodies.setColorAt(i, color.setHex(CARC[i % CARC.length]));
      return { path, dir, off: dir * (i < 10 ? 1.05 : 0.62), k: i < 10 ? 1 : 0.72, v: (i < 10 ? 4 : 5.5) + (dir > 0 ? 0.8 : 0), s: ((i % n) / n) * perimeter(path) };
    });
    function driveCars(dt, eye) {
      cars.forEach((a, i) => {
        let q = rectPoint(a.path, a.s);
        const ahead = (eye.x - q.x) * q.dx * a.dir + (eye.z - q.z) * q.dz * a.dir;
        const side = Math.abs((eye.x - q.x) * q.dz - (eye.z - q.z) * q.dx);
        if (!(ahead > 0 && ahead < 4.5 && side < 2.2)) { a.s += a.dir * a.v * dt; q = rectPoint(a.path, a.s); }
        const dx = q.dx * a.dir, dz = q.dz * a.dir, x = q.x - dz * Math.abs(a.off), z = q.z + dx * Math.abs(a.off), ry = Math.atan2(dx, dz);
        put(bodies, i, x, 0, z, ry, a.k, a.k, a.k); put(cabins, i, x, 0, z, ry, a.k, a.k, a.k); put(beams, i, x, 0, z, ry, a.k, a.k, a.k);
        for (const k of [0, 1]) { const o = (k ? 1.15 : -1.15) * a.k; put(wheels, i * 2 + k, x + dx * o, 0, z + dz * o, ry, a.k, a.k, a.k); }
      });
      for (const m of [bodies, cabins, wheels, beams]) m.instanceMatrix.needsUpdate = true;
    }

    /* ----- lampu jalan: kepala berpendar + lingkaran cahaya palsu di tanah ----- */
    const lampAt = [];
    for (let s = 5; s < perimeter(WALKS[1]) - 4; s += 13) lampAt.push(rectPoint(WALKS[1], s));
    lampAt.forEach((q) => { box(0.12, 3.2, 0.12, pole, q.x, 1.6, q.z); box(0.4, 0.22, 0.4, lamp, q.x, 3.25, q.z); });
    const glowTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,214,140,.55)'); r.addColorStop(1, 'rgba(255,214,140,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const glowM = new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 });
    const glows = instanced(new T.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), glowM, lampAt.length);
    lampAt.forEach((q, i) => put(glows, i, q.x, 0.03, q.z, 0, 1, 1, 1));

    /* ----- semak & bunga hias di halaman ----- */
    const bushM = mat(0x2f7a42, hdm ? { roughness: 0.85, vertexColors: true } : { roughness: 1, flatShading: true });
    const bushAt = [];
    for (let x = -FX + 2; x <= FX - 2; x += 4.3) { bushAt.push([x, -FX + 0.9]); if (Math.abs(x - GX) > 3) bushAt.push([x, FZ - 0.9]); }
    for (let z = -FX + 4; z <= FZ - 4; z += 4.3) bushAt.push([-FX + 0.9, z], [FX - 0.9, z]);
    const bushes = instanced(hdm ? hdm.yard.bush(T) : new T.IcosahedronGeometry(0.55, 1), bushM, bushAt.length);
    bushAt.forEach(([x, z], i) => { const s = 0.75 + rand() * 0.6; put(bushes, i, x, 0.3 * s, z, rand() * 6, s, s * 0.8, s); });

    const flowers = [];
    for (let z = 11; z < FZ - 2.5; z += 0.5) for (const s of [-1, 1]) flowers.push({ x: GX + s * (1.15 + rand() * 0.35), z: z + rand() * 0.3 });
    const petals = instanced(hdm ? hdm.yard.petals(T) : new T.IcosahedronGeometry(0.09, 0), mat(0xffffff, hdm ? { roughness: 0.65, vertexColors: true } : { roughness: 0.8, flatShading: true }), flowers.length);
    const stems = instanced(hdm ? hdm.yard.stem(T) : new T.CylinderGeometry(0.012, 0.012, 0.18, 4), mat(0x3f8f4a, hdm ? { vertexColors: true } : {}), flowers.length);
    const pollen = hdm && instanced(hdm.yard.pollen(T), mat(0xfacc15, { roughness: 0.7 }), flowers.length);
    const PETAL = [0xf472b6, 0xfbbf24, 0xf87171, 0xa78bfa, 0xffffff];
    flowers.forEach((f, i) => petals.setColorAt(i, color.setHex(PETAL[i % PETAL.length])));

    /* ----- rumput panjang & batu ----- */
    const tuftG = tuftGeometry(T, rand);
    const spot = (margin) => ({ x: (rand() * 2 - 1) * (FX - margin), z: -FX + margin + rand() * (FX + FZ - 2 * margin) });
    const clearOfGate = (q) => !(Math.abs(q.x - GX) < 1.9 && q.z > 8);
    const grass = [];
    for (let c = 0; c < 46; c++) {
      const mid = spot(2);
      for (let i = 0; i < 9; i++) {
        const q = { x: mid.x + (rand() - 0.5) * 1.8, z: mid.z + (rand() - 0.5) * 1.8 };
        if (clearOfGate(q)) grass.push({ ...q, y: 0.3, r: 0.34, s: 0.8 + rand() * 0.55, a: rand() * 6, gone: 0, hidden: false });
      }
    }
    const tufts = instanced(tuftG, mat(0xffffff, { roughness: 1, vertexColors: true }), grass.length);
    // HSL dibaca sebagai sRGB; tanpa ini warnanya jadi hijau neon
    grass.forEach((q, i) => tufts.setColorAt(i, color.setHSL(0.25 + rand() * 0.06, 0.4, 0.31 + rand() * 0.09, T.SRGBColorSpace)));
    const rocks = [];
    while (rocks.length < 48) { const q = spot(1.6); if (clearOfGate(q)) rocks.push({ ...q, y: 0.1, r: 0.22, s: 0.7 + rand() * 0.8, a: rand() * 6, gone: 0, hidden: false }); }
    const stones = instanced(hdm ? hdm.yard.rock(T) : new T.DodecahedronGeometry(0.14, 0), mat(0xffffff, { roughness: 0.95, flatShading: !hdm }), rocks.length);
    rocks.forEach((q, i) => stones.setColorAt(i, color.setHSL(0.08, 0.08, 0.42 + rand() * 0.2)));

    const drawGrass = (i) => { const q = grass[i], s = q.hidden ? 0 : q.s; put(tufts, i, q.x, 0, q.z, q.a, s, s * grassHeight(q.gone), s); tufts.instanceMatrix.needsUpdate = true; };
    const drawRock = (i) => { const q = rocks[i], s = q.hidden || q.gone > 0 ? 0 : q.s; put(stones, i, q.x, 0.06 * q.s, q.z, q.a, s, s * 0.7, s); stones.instanceMatrix.needsUpdate = true; };
    /* ----- gaya HD: rumput pendek & bunga kecil disebar rapat (dibuat saat pertama dipakai) ----- */
    let scatter = null;
    function setScatter(level) {
      const want = SCATTER[level] || 0;
      if (scatter && scatter.want === want) return;
      if (scatter) { root.remove(scatter.blades, scatter.blooms); scatter.blades.geometry.dispose(); scatter.blooms.geometry.dispose(); scatter.blades.dispose(); scatter.blooms.dispose(); scatter = null; }
      if (!want) return;
      const r = rng(777);
      const list = scatterPoints(r, want, FX, FZ).filter(clearOfGate);
      const blades = instanced(tuftGeometry(T, r, 7), tufts.material, list.length);
      // Octahedron sengaja: Icosahedron dihaluskan gaya HD (320 segitiga per bunga sekecil ini)
      const blooms = instanced(new T.OctahedronGeometry(0.022, 0), mat(0xffffff, { roughness: 0.7 }), list.length);
      list.forEach((q, i) => {
        blades.setColorAt(i, color.setHSL(0.24 + r() * 0.08, 0.42, 0.3 + r() * 0.1, T.SRGBColorSpace));
        blooms.setColorAt(i, color.setHex([0xffffff, 0xfff3b0, 0xffd1e3][i % 3], T.SRGBColorSpace));
        q.hidden = null;
      });
      scatter = { want, list, blades, blooms };
      refitScatter();
    }
    function refitScatter() {
      if (!scatter) return;
      const bare = opts.bare || (() => false), { list, blades, blooms } = scatter;
      let changed = false;
      list.forEach((q, i) => {
        const hidden = !free(q.x, q.z) || bare(q.x, q.z);
        if (hidden === q.hidden) return;
        q.hidden = hidden; changed = true;
        const s = hidden ? 0 : q.s, b = hidden || !q.bloom ? 0 : 1;
        put(blades, i, q.x, 0, q.z, q.a, s, s * 0.75, s); put(blooms, i, q.x, 0.13 * q.s, q.z, q.a, b, b, b);
      });
      if (changed) blades.instanceMatrix.needsUpdate = blooms.instanceMatrix.needsUpdate = true;
    }

    // sembunyikan yang tertimpa ruangan atau perabot (rumah bisa diperluas kapan saja)
    function refit() {
      refitScatter();
      const bare = opts.bare || (() => false); // petak tanah tidak ditumbuhi rumput & bunga
      grass.forEach((q, i) => { const hidden = !free(q.x, q.z) || bare(q.x, q.z); if (hidden !== q.hidden) { q.hidden = hidden; drawGrass(i); } });
      rocks.forEach((q, i) => { const hidden = !free(q.x, q.z); if (hidden !== q.hidden) { q.hidden = hidden; drawRock(i); } });
      flowers.forEach((f, i) => {
        const s = free(f.x, f.z) && !bare(f.x, f.z) ? 1 : 0;
        put(petals, i, f.x, 0.2, f.z, i, s, s, s); put(stems, i, f.x, 0.09, f.z, hdm ? i : 0, s, s, s);
        if (pollen) put(pollen, i, f.x, 0.2, f.z, i, s, s, s);
      });
      petals.instanceMatrix.needsUpdate = stems.instanceMatrix.needsUpdate = true;
      if (pollen) pollen.instanceMatrix.needsUpdate = true;
    }
    grass.forEach((_, i) => drawGrass(i)); rocks.forEach((_, i) => drawRock(i));

    if (hdm) window.DDGeo.setBevel(true);

    /* ----- NPC latar (tanpa tabrakan dan interaksi) ----- */
    const COUNT = 60, looks = rng(3636);
    // jalur warga di distrik luar: trotoar dalam dan luar jalan lingkar luar + sisi jalan samping
    const OUTER_WALKS = [{ x: 52.4, z0: -75.8, z1: 75.8 }, { x: 56.6, z0: -82.6, z1: 82.6 }];
    const npcs = Array.from({ length: COUNT }, (_, i) => {
      const path = i < 22 ? WALKS[i % 2] : i < 36 ? FAR_WALK : OUTER_WALKS[i % 2];
      // karakter yang sama dengan pemain, hanya diacak
      const look = window.DDAvatar.random(looks), body = window.DDAvatar.crowd(T, look);
      root.add(body.mesh);
      const armZ = body.arms.map((a) => a.rotation.z);
      body.mesh.rotation.order = 'YXZ';
      // pose kegiatan bisa keluar jauh dari kotak batas pose diam
      body.mesh.frustumCulled = false;
      return { path, body, armZ, female: look.gender === 'wanita', voice: null, said: null, s: rand() * perimeter(path), dir: rand() < 0.5 ? -1 : 1, v: 0.8 + rand() * 0.7, h: 0.9 + rand() * 0.18 };
    });
    const crowd = window.DDNpcs.create(npcs, { point: rectPoint, length: perimeter, rand: rng(Date.now() % 100000 + 1) });
    // balon ucapan: tekstur dipakai ulang per kalimat, sprite dibuat saat pertama bicara
    const bubbles = new Map();
    const bubble = (text) => {
      let m = bubbles.get(text);
      if (m) return m;
      // penghitung push-up bisa terus naik; buang balon lama agar tekstur tidak menumpuk
      if (bubbles.size > 80) { bubbles.forEach((x) => { x.map.dispose(); x.dispose(); }); bubbles.clear(); npcs.forEach((n) => { if (n.sprite) { root.remove(n.sprite); n.sprite = null; } }); }
      const map = canvasTex(256, 72, (g) => {
        g.clearRect(0, 0, 256, 72);
        g.font = 'bold 28px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const w = Math.min(252, g.measureText(text).width + 30);
        g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.roundRect(128 - w / 2, 4, w, 52, 20); g.fill();
        g.beginPath(); g.moveTo(118, 54); g.lineTo(128, 70); g.lineTo(140, 54); g.fill();
        g.fillStyle = '#111827'; g.fillText(text, 128, 31, 236);
      });
      m = new T.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
      bubbles.set(text, m);
      return m;
    };
    const balls = instanced(new T.SphereGeometry(0.16, 10, 8), mat(0xef4444, { roughness: 0.5 }), 4);
    // payung semua NPC dalam satu draw call: tudung memakai warna acak, tangkainya gelap
    const umbrellaGeo = (() => {
      const top = new T.Vector3(0.04, 2.24, -0.1), grip = new T.Vector3(0.26, 1.2, -0.5), axis = top.clone().sub(grip);
      const canopy = new T.ConeGeometry(0.72, 0.28, 10, 1, true).translate(0.04, 2.14, -0.1);
      const shaft = new T.CylinderGeometry(0.016, 0.016, axis.length(), 5)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.clone().normalize()))
        .translate((top.x + grip.x) / 2, (top.y + grip.y) / 2, (top.z + grip.z) / 2);
      const pos = [], nor = [], col = [];
      [[canopy, 1], [shaft, 0.12]].forEach(([part, shade]) => {
        const g = part.toNonIndexed();
        pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
        for (let i = 0; i < g.attributes.position.count; i++) col.push(shade, shade, shade);
        part.dispose(); g.dispose();
      });
      const geo = new T.BufferGeometry();
      [['position', pos], ['normal', nor], ['color', col]].forEach(([name, data]) => geo.setAttribute(name, new T.Float32BufferAttribute(data, 3)));
      return geo;
    })();
    const umbrellas = instanced(umbrellaGeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide }), COUNT);
    const umbrellaColors = [0xd93a3a, 0x2f6fd6, 0x2e9e5b, 0xf2b63c, 0x7a4fc4, 0xe86aa6, 0x2b2f38, 0x1fa3b5];
    npcs.forEach((_, i) => umbrellas.setColorAt(i, new T.Color(umbrellaColors[i * 3 % umbrellaColors.length])));
    umbrellas.visible = false;
    const noUmbrella = new T.Matrix4().makeScale(0, 0, 0);
    // suara warga: hanya yang dekat, paling banyak 4 sekaligus; mulutnya mengikuti suara
    const HEAR = 14, VOICES = 4;
    function voiceNpcs(camera, indoors) {
      const B = window.DDBicara;
      if (!B) return;
      const now = performance.now() / 1000, eye = camera.position, right = camera.matrixWorld.elements;
      let busy = npcs.filter((n) => B.view(n.voice, now)).length;
      npcs.map((n, i) => ({ n, i, d: n.pose ? Math.hypot(n.pose.x - eye.x, n.pose.z - eye.z) : Infinity }))
        .sort((a, b) => a.d - b.d)
        .forEach(({ n, i, d }) => {
          const line = n.pose && n.pose.say;
          if (!line) n.said = null;
          else if (line !== n.said && d < HEAR && (B.view(n.voice, now) || busy < VOICES)) {
            if (!B.view(n.voice, now)) busy++;
            n.said = line;
            B.stop(n.voice);
            const mood = n.act && n.act.key === 'bertengkar' ? 'angry' : /🎵|🎸|🎤/u.test(line) ? 'sing' : 'talk';
            const dx = n.pose.x - eye.x, dz = n.pose.z - eye.z;
            n.voice = B.say(line, { female: n.female, seed: i, mood }, now, (1 - d / HEAR) ** 1.3 * (indoors ? 0.25 : 1), (dx * right[0] + dz * right[2]) / (d || 1) * 0.8);
          }
          if (!n.voice) return;
          const v = n.pose ? B.view(n.voice, now) : null;
          n.body.talk(v);
          if (!v) { B.stop(n.voice); n.voice = null; }
        });
    }
    function walkNpcs(dt, night, eye) {
      const active = night > 0.6 ? COUNT / 2 : COUNT, wet = !!weather && weather.rain > 0;
      umbrellas.visible = wet;
      crowd.update(Math.min(dt, 0.1), { active, wet });
      npcs.forEach((n, i) => {
        const { mesh, legs, arms } = n.body, p = n.pose;
        mesh.visible = !!p && Math.hypot(p.x - eye.x, p.z - eye.z) < 110;
        if (n.sprite) n.sprite.visible = false;
        if (!p || !mesh.visible) { umbrellas.setMatrixAt(i, noUmbrella); return; }
        mesh.position.set(p.x, p.y * n.h, p.z); mesh.rotation.set(p.tilt, p.yaw, p.roll); mesh.scale.setScalar(n.h);
        for (const k of [0, 1]) {
          legs[k].rotation.x = p.legX[k]; legs[k].rotation.z = Math.sign(legs[k].position.x) * p.legOut[k];
          arms[k].rotation.x = p.armX[k]; arms[k].rotation.z = n.armZ[k] + Math.sign(arms[k].position.x) * p.armOut[k];
        }
        const umbrella = wet && p.umbrella;
        if (umbrella) {
          const k = arms[0].position.x > arms[1].position.x ? 0 : 1;
          arms[k].rotation.x = 1.25; arms[k].rotation.z = n.armZ[k];
          mesh.updateMatrix(); umbrellas.setMatrixAt(i, mesh.matrix);
        } else if (wet) umbrellas.setMatrixAt(i, noUmbrella);
        if (p.say && Math.hypot(p.x - eye.x, p.z - eye.z) < 30) {
          const m = bubble(p.say);
          if (!n.sprite) { n.sprite = new T.Sprite(m); n.sprite.scale.set(1.5, 0.42, 1); root.add(n.sprite); }
          n.sprite.material = m; n.sprite.visible = true;
          const head = p.tilt ? 1 : 2.15 + p.y + (umbrella ? 0.4 : 0);
          n.sprite.position.set(p.x, head * n.h, p.z);
        }
      });
      if (wet) umbrellas.instanceMatrix.needsUpdate = true;
      const flying = crowd.acts.filter((a) => a.go && a.ball);
      for (let i = 0; i < 4; i++) { const b = flying[i] && flying[i].ball; put(balls, i, b ? b.x : 0, b ? b.y : 0, b ? b.z : 0, 0, b ? 1 : 0, b ? 1 : 0, b ? 1 : 0); }
      balls.instanceMatrix.needsUpdate = true;
    }

    bake(T, still, { deep: true });

    /* ----- langit: gradasi, matahari/bulan, bintang ----- */
    const skyCanvas = sky.material.map.image, skyG = skyCanvas.getContext('2d');
    const heaven = new T.Group(); root.add(heaven);
    const orbM = new T.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
    const orb = new T.Mesh(new T.CircleGeometry(4, 24), orbM); heaven.add(orb);
    const starPos = [];
    for (let i = 0; i < 260; i++) { const a = rand() * Math.PI * 2, e = 0.12 + rand() * 1.35; starPos.push(Math.cos(a) * Math.cos(e) * 165, Math.sin(e) * 165, Math.sin(a) * Math.cos(e) * 165); }
    const starG = new T.BufferGeometry(); starG.setAttribute('position', new T.Float32BufferAttribute(starPos, 3));
    const starM = new T.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false, opacity: 0 });
    const stars = new T.Points(starG, starM); stars.frustumCulled = false; heaven.add(stars);

    /* ----- hujan & salju: satu draw call, seluruh lapisan digeser turun (tanpa update per tetes) -----
       Tiap tetes punya salinan setinggi H di atasnya sehingga gerakannya berulang mulus. */
    const H = 9, AREA = 34, roofed = opts.roofed || (() => false);
    function precip(total, length, material, speed) {
      const r = rng(777 + total), size = length ? 2 : 1;
      const drops = Array.from({ length: total }, () => [(r() * 2 - 1) * AREA, r() * H, (r() * 2 - 1) * AREA]);
      const geo = new T.BufferGeometry();
      const attr = new T.BufferAttribute(new Float32Array(total * size * 6), 3);
      geo.setAttribute('position', attr);
      const mesh = length ? new T.LineSegments(geo, material) : new T.Points(geo, material);
      mesh.frustumCulled = false; mesh.visible = false; root.add(mesh);
      let amount = 0, sig = '', fall = 0;
      // tetes di atas ruangan dibuang supaya tidak hujan di dalam rumah
      const fit = () => {
        const n = Math.round(total * amount);
        let at = 0, kept = 0, hash = 0;
        for (let i = 0; i < n; i++) {
          const [x, y, z] = drops[i];
          if (roofed(x, z)) continue;
          kept++; hash = (hash + i * i) % 1000003;
          for (const lift of [0, H]) {
            attr.array.set([x, y + lift, z], at); at += 3;
            if (length) { attr.array.set([x + length * 0.12, y + lift + length, z], at); at += 3; }
          }
        }
        const next = kept + ':' + hash;
        if (next === sig) return;
        sig = next; geo.setDrawRange(0, at / 3); attr.needsUpdate = true;
      };
      return {
        set(a) { amount = a; mesh.visible = a > 0; if (a > 0) fit(); },
        fit() { if (amount > 0) fit(); },
        update(dt, t) {
          if (!amount) return;
          fall = (fall + dt * speed) % H;
          mesh.position.set(length ? 0 : Math.sin(t * 0.8) * 0.35, -fall, 0);
        },
      };
    }
    const rain = precip(2600, 0.42, new T.LineBasicMaterial({ color: 0xb8cbe8, transparent: true, opacity: 0.45, depthWrite: false }), 11);
    const snow = precip(2200, 0, new T.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false }), 1.1);
    let weather = null, age = 0;

    /* ----- pewarnaan menurut waktu: hanya benda luar, jadi interior tidak ikut gelap ----- */
    const tinted = new Set();
    const collect = (o) => {
      if (o.isMaterial) tinted.add(o);
      else o.traverse((c) => { if (c.material && c.material.isMeshStandardMaterial) tinted.add(c.material); });
    };
    collect(root); (opts.extra || []).forEach(collect);
    tinted.forEach((m) => { m.userData.base = m.color.clone(); });

    /* ----- antarmuka ----- */
    const store = (() => { try { return JSON.parse(localStorage.getItem('ddYard')) || {}; } catch (e) { return {}; } })();
    const bag = { grass: store.grass | 0, rocks: store.rocks | 0 };
    let sel = skySelection(store), state = null, hudTxt = '', skyAt = 0, fitAt = 0, outside = false, real = null;
    const persist = () => { try { localStorage.setItem('ddYard', JSON.stringify({ grass: bag.grass, rocks: bag.rocks, sky: sel })); } catch (e) { /* penyimpanan penuh */ } };
    const applySky = () => {
      weather = sel.auto ? real : window.DDWeather.look(sel.kind);
      rain.set(weather ? weather.rain : 0); snow.set(weather ? weather.snow : 0); skyAt = 0;
    };
    const hud = document.createElement('div'); hud.className = 'yhud'; document.body.append(hud);
    const ents = [{ yard: 'grass', name: 'Rumput panjang', label: 'Potong rumput' }, { yard: 'rock', name: 'Batu', label: 'Pungut batu' }];
    const clock = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
    const bg = new T.Color();

    function paint() {
      const hour = sel.auto ? null : sel.hour;
      const cloud = weather ? weather.cloud : 0;
      const next = overcast(dayState(hour === null ? clock() : hour), cloud);
      state = next;
      const hex = (n) => '#' + n.toString(16).padStart(6, '0');
      const gr = skyG.createLinearGradient(0, 0, 0, skyCanvas.height);
      gr.addColorStop(0, hex(next.top)); gr.addColorStop(0.5, hex(next.horizon)); gr.addColorStop(1, hex(next.horizon));
      skyG.fillStyle = gr; skyG.fillRect(0, 0, skyCanvas.width, skyCanvas.height);
      sky.material.map.needsUpdate = true;
      const [r, g, b] = next.tint, dark = next.night > 0.5;
      haze.setRGB(((next.horizon >> 16) & 255) / 255, ((next.horizon >> 8) & 255) / 255, (next.horizon & 255) / 255);
      cityMats.forEach((m) => { m.map = dark ? nightTex : dayTex; if (dark) m.color.setRGB(1, 1, 1); else m.color.setRGB(r * 0.6, g * 0.6, b * 0.6); });
      tinted.forEach((m) => { const c = m.userData.base; m.color.setRGB(c.r * r, c.g * g, c.b * b); });
      glass.emissiveIntensity = next.night * 0.9; lamp.emissiveIntensity = next.night * 2.2; glowM.opacity = next.night * 0.8;
      starM.opacity = next.night * (1 - cloud); stars.visible = next.night > 0.05 && cloud < 0.9;
      orb.visible = cloud < 0.6;
      const moon = next.night > 0.5, h = hour === null ? clock() : hour;
      const a = (((h - (moon ? 18 : 6) + 24) % 24) / 12) * Math.PI;
      orb.position.set(-Math.cos(a) * 116, 20 + Math.max(0, Math.sin(a)) * 72, -101); orb.lookAt(0, 0, 0);
      orbM.color.setHex(moon ? 0xdbe4ff : 0xfff1a8); orb.scale.setScalar(moon ? 1 : 1.45);
    }

    applySky();

    return {
      setScatter,
      // dipanggil tiap frame; lounge = kamera berada di Ruang Bersama
      update(dt, camera, lounge, indoors) {
        root.visible = !lounge;
        if (scene.fog) {
          if (lounge) { scene.fog.color.setHex(0x2a2545); scene.fog.near = 24; scene.fog.far = 60; }
          else if (state) {
            // kabut cuaca hanya di luar, supaya ruangan tetap jernih
            const thick = weather && !indoors ? weather.fog : 0;
            scene.fog.color.copy(bg.setHex(state.horizon)); scene.fog.near = 40 - 34 * thick; scene.fog.far = 130 - 80 * thick;
          }
        }
        outside = !lounge && !indoors;
        const label = sel.auto && weather ? weather.name + ' ' + weather.temp + '° · ' + weather.city : '';
        const mode = sel.auto ? 'Waktu sekarang' : hhmm(sel.hour) + (weather ? ' · ' + weather.name : '');
        const txt = outside ? [bag.grass, bag.rocks, mode + ' (P)', ...(label ? [label] : [])].join('|') : '';
        if (txt !== hudTxt) {
          hudTxt = txt; hud.classList.toggle('on', !!txt);
          const parts = txt ? txt.split('|') : [];
          hud.replaceChildren(...parts.flatMap((v, i) => DDIcon.label(['grass', 'rock', 'clock', 'cloud'][i], v + (i < parts.length - 1 ? '\u2003' : ''))));
        }
        if (lounge) return;
        houseLod(camera);
        if ((skyAt -= dt) <= 0) { skyAt = 5; paint(); }
        if ((fitAt -= dt) <= 0) { fitAt = 1; refit(); rain.fit(); snow.fit(); }
        age += dt; rain.update(dt, age); snow.update(dt, age);
        heaven.position.set(camera.position.x, 0, camera.position.z);
        grass.forEach((q, i) => { if (q.gone > 0) { const was = grassHeight(q.gone); q.gone = Math.max(0, q.gone - dt); if (grassHeight(q.gone) !== was) drawGrass(i); } });
        rocks.forEach((q, i) => { if (q.gone > 0) { q.gone = Math.max(0, q.gone - dt); if (!q.gone) drawRock(i); } });
        walkNpcs(dt, state.night, camera.position);
        voiceNpcs(camera, indoors);
        driveCars(dt, camera.position);
      },
      pick(origin, dir, reach) {
        const g = pickItem(grass, origin, dir, reach);
        const r = pickItem(rocks, origin, dir, reach);
        const hit = r && (!g || r.d < g.d + 0.3) ? { kind: 1, ...r } : g ? { kind: 0, ...g } : null;
        if (!hit) return null;
        ents[hit.kind].i = hit.i;
        return { ent: ents[hit.kind], d: hit.d };
      },
      use(ent) {
        if (ent.yard === 'rock') {
          const q = rocks[ent.i];
          if (!q || q.gone > 0 || q.hidden) return false;
          q.gone = RESPAWN; drawRock(ent.i); bag.rocks++;
        } else {
          const q = grass[ent.i];
          if (!q || q.gone > 0 || q.hidden) return false;
          const was = grass.map((x) => x.gone);
          bag.grass += cutAround(grass, ent.i, 0.9);
          grass.forEach((x, i) => { if (x.gone !== was[i]) drawGrass(i); });
        }
        persist();
        return true;
      },
      get rainLevel() { return weather ? weather.rain : 0; },
      get storm() { return !!(weather && weather.storm); },
      // keadaan langit saat ini untuk gaya HD (langit HDR, berkas cahaya)
      skyInfo() {
        if (!state) return null;
        const p = orb.position, l = Math.hypot(p.x, p.y, p.z) || 1;
        return { top: state.top, horizon: state.horizon, night: state.night, cloud: weather ? weather.cloud : 0, sun: [p.x / l, p.y / l, p.z / l], tint: state.tint };
      },
      presets: MODES.slice(1),
      sky: () => ({ ...sel }),
      setSky(patch) { sel = skySelection({ sky: { ...sel, ...patch } }); persist(); applySky(); },
      // dipakai photo mode: menggilir waktu sekarang → pagi → siang → sore → malam
      cycleTime() {
        const i = (sel.auto ? 0 : MODES.findIndex((m) => m[1] === sel.hour)) + 1, [name, hour] = MODES[i % MODES.length];
        this.setSky(hour === null ? { auto: true } : { auto: false, hour });
        return name;
      },
      // w: cuaca asli dari DDWeather ({ name, temp, city, cloud, fog, rain, snow }) atau null
      setWeather(w) { real = w; applySky(); },
      // material yang warnanya diganti pemilik rumah (atap, tembok): catat warna dasarnya lagi
      rebase(list) { list.forEach((m) => { m.userData.base = m.color.clone(); }); skyAt = 0; },
    };
  }

  const api = { create, scatterPoints, tuftGeometry, dayState, overcast, skySelection, rectPoint, perimeter, pickItem, cutAround, grassHeight, suburbHouses, skyline };
  if (typeof window !== 'undefined') window.DDOutdoor = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

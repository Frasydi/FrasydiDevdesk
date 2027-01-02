/* Mancing di kolam dan berkebun di petak halaman. */
(() => {
  /* ---------- ikan ---------- */
  const FISH = [
    { id: 'nila', name: 'Nila', color: '#94a3b8', w: 34, kg: [0.2, 1.2] },
    { id: 'lele', name: 'Lele', color: '#475569', w: 28, kg: [0.3, 2] },
    { id: 'mas', name: 'Ikan mas', color: '#f59e0b', w: 20, kg: [0.5, 3] },
    { id: 'gurame', name: 'Gurame', color: '#f472b6', w: 11, kg: [0.6, 3.5] },
    { id: 'arwana', name: 'Arwana', color: '#dc2626', w: 5, kg: [1, 4] },
    { id: 'koi', name: 'Koi emas', color: '#fde047', w: 2, kg: [1.5, 6] },
  ];
  function rollFish(rnd = Math.random) {
    let r = rnd() * FISH.reduce((n, f) => n + f.w, 0);
    const fish = FISH.find((f) => (r -= f.w) < 0) || FISH[0];
    return { id: fish.id, name: fish.name, color: fish.color, kg: Math.round((fish.kg[0] + rnd() * (fish.kg[1] - fish.kg[0])) * 10) / 10 };
  }

  const BITE = 1.4;
  const newCast = (rnd = Math.random) => ({ mode: 'wait', t: 2 + rnd() * 5 });
  // hasil: 'bite' | 'gone' | null
  function stepCast(s, dt) {
    s.t -= dt;
    if (s.t > 0) return null;
    if (s.mode === 'wait') { s.mode = 'bite'; s.t = BITE; return 'bite'; }
    s.mode = 'done';
    return 'gone';
  }

  function record(log, fish) {
    const old = log.species[fish.id] || { n: 0, best: 0 };
    return { total: log.total + 1, species: { ...log.species, [fish.id]: { n: old.n + 1, best: Math.max(old.best, fish.kg) } }, recent: [fish.color, ...log.recent].slice(0, 5) };
  }

  /* ---------- kebun ---------- */
  const PLANTS = {
    tomat: { name: 'Tomat', sec: 600, fruit: 0xdc2626, h: 0.4 },
    wortel: { name: 'Wortel', sec: 900, fruit: 0xf97316, h: 0.22 },
    bunga: { name: 'Bunga matahari', sec: 1500, fruit: 0xfacc15, h: 0.7 },
  };
  const ORDER = Object.keys(PLANTS);
  const WATER = 300, WILT = 6 * 3600;
  const finite = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
  // p: jenis, g: detik tumbuh, w: sisa detik air, d: detik kering, t: terakhir dihitung, n: giliran bibit
  function advance(s, now) {
    const c = s || {}, p = Object.hasOwn(PLANTS, c.p) ? c.p : null, n = Math.floor(finite(c.n)) % ORDER.length;
    if (!p) return { p: null, g: 0, w: 0, d: 0, t: now, n };
    const dt = Math.max(0, (now - (Number.isFinite(c.t) ? c.t : now)) / 1000), need = Math.max(0, PLANTS[p].sec - finite(c.g));
    const wet = Math.min(dt, finite(c.w)), grown = Math.min(wet, need), ripe = grown >= need;
    return { p, g: finite(c.g) + grown, w: finite(c.w) - wet, d: ripe ? 0 : (wet < dt ? (wet > 0 ? 0 : finite(c.d)) + dt - wet : 0), t: now, n };
  }
  function plantState(s) {
    if (!s.p) return 'empty';
    if (s.d >= WILT) return 'dead';
    if (s.g >= PLANTS[s.p].sec) return 'ripe';
    return s.w > 0 ? 'growing' : 'dry';
  }
  // aksi saat petak diklik: [keadaan baru, pesan, hasil panen]
  function tend(s, now) {
    const c = advance(s, now), state = plantState(c), empty = (n) => ({ p: null, g: 0, w: 0, d: 0, t: now, n });
    if (state === 'empty') { const p = ORDER[c.n]; return [{ p, g: 0, w: 0, d: 0, t: now, n: c.n }, PLANTS[p].name + ' ditanam. Klik lagi untuk menyiram.', null]; }
    if (state === 'dead') return [empty(c.n), 'Tanaman layu dibersihkan.', null];
    if (state === 'ripe') return [empty((c.n + 1) % ORDER.length), PLANTS[c.p].name + ' dipanen!', c.p];
    if (c.w > WATER * 0.8) return [c, 'Tanahnya masih basah.', null];
    return [{ ...c, w: WATER, d: 0 }, 'Tanaman disiram.', null];
  }
  function hintOf(s) {
    const state = plantState(s), name = s.p ? PLANTS[s.p].name : '';
    if (state === 'empty') return 'Tanam ' + PLANTS[ORDER[s.n]].name;
    if (state === 'dead') return 'Bersihkan tanaman layu';
    if (state === 'ripe') return 'Panen ' + name;
    const pct = Math.floor((s.g / PLANTS[s.p].sec) * 100) + '%';
    return state === 'dry' ? 'Siram ' + name + ' (' + pct + ', kering)' : name + ' tumbuh ' + pct;
  }

  // sisa bahan masak: hasil panen per tanaman + jumlah ikan, dikurangi yang sudah terpakai
  function stockOf(harvest, fish, used) {
    const left = (total, k) => Math.max(0, (total || 0) - (used[k] || 0));
    return { tomat: left(harvest.tomat, 'tomat'), wortel: left(harvest.wortel, 'wortel'), bunga: left(harvest.bunga, 'bunga'), ikan: left(fish, 'ikan') };
  }
  const api = { FISH, rollFish, newCast, stepCast, record, PLANTS, WATER, WILT, advance, plantState, tend, hintOf, stockOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;

  /* ---------- model 3D ---------- */
  function part(T, g, geo, color, x, y, z, extra) {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.8, ...extra }));
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  }
  const dyn = (o) => { o.traverse((m) => { m.userData.dyn = true; m.castShadow = false; }); return o; };
  const POND = { hx: 1.3, hz: 0.95 };

  function buildPond(T) {
    const g = new T.Group();
    const water = part(T, g, new T.CylinderGeometry(1, 1, 0.04, 36), 0x0e7490, 0, 0.03, 0, { roughness: 0.08, metalness: 0.3 });
    water.scale.set(POND.hx, 1, POND.hz); water.userData.dyn = water.userData.hdWater = true;
    const stone = new T.DodecahedronGeometry(0.14);
    // dasar kolam: hanya tampil saat pembiasan air aktif (gaya HD), supaya ada yang terlihat menembus air
    const bed = (o) => { o.userData.dyn = o.userData.hdOnly = true; o.visible = false; return o; };
    bed(part(T, g, new T.CylinderGeometry(1, 1, 0.004, 36), 0x1d6a78, 0, 0.004, 0)).scale.set(POND.hx, 1, POND.hz);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 0.18 + (i % 5) * 0.14;
      bed(part(T, g, stone, [0x9ca3af, 0xc2a878, 0x7c8a8f][i % 3], Math.cos(a) * r * POND.hx, 0.008, Math.sin(a) * r * POND.hz)).scale.set(0.5, 0.12, 0.4);
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, s = part(T, g, stone, i % 3 ? 0x9ca3af : 0x6b7280, Math.cos(a) * POND.hx, 0.06, Math.sin(a) * POND.hz);
      s.scale.set(1, 0.6 + (i % 4) * 0.1, 1); s.rotation.y = i;
    }
    [[-0.5, 0.2], [0.55, -0.3], [0.2, 0.45]].forEach(([x, z]) => part(T, g, new T.CylinderGeometry(0.14, 0.14, 0.008, 16, 1, false, 0.5, 5.5), 0x16a34a, x, 0.056, z));
    const bob = new T.Group(); bob.name = 'bob'; bob.visible = false;
    part(T, bob, new T.SphereGeometry(0.05, 12, 10), 0xdc2626, 0, 0.03, 0);
    part(T, bob, new T.SphereGeometry(0.046, 12, 10), 0xf8fafc, 0, 0, 0);
    const mark = part(T, bob, new T.ConeGeometry(0.06, 0.18, 8), 0xfacc15, 0, 0.4, 0, { emissive: 0xfacc15, emissiveIntensity: 1 });
    mark.rotation.x = Math.PI; mark.name = 'mark';
    g.add(dyn(bob));
    return g;
  }

  const SPOTS = [[-0.35, -0.16], [0, -0.16], [0.35, -0.16], [-0.35, 0.16], [0, 0.16], [0.35, 0.16]];
  function buildPlot(T) {
    const g = new T.Group();
    for (const s of [-1, 1]) {
      part(T, g, new T.BoxGeometry(1.2, 0.18, 0.07), 0x8a5a33, 0, 0.09, s * 0.37);
      part(T, g, new T.BoxGeometry(0.07, 0.18, 0.74), 0x8a5a33, s * 0.6, 0.09, 0);
    }
    const soil = part(T, g, new T.BoxGeometry(1.14, 0.12, 0.68), 0x7c5b3f, 0, 0.07, 0); soil.name = 'soil'; dyn(soil);
    const crop = new T.Group(); crop.name = 'crop'; crop.userData.dyn = true; g.add(crop);
    return g;
  }
  // tanaman dibangun ulang hanya saat tahapnya berubah
  function drawPlot(T, g, s) {
    const state = plantState(s), stage = !s.p ? 0 : state === 'ripe' ? 4 : 1 + Math.min(2, Math.floor((s.g / PLANTS[s.p].sec) * 3));
    const key = (s.p || '') + '|' + stage + '|' + (s.w > 0 ? 1 : 0) + '|' + (state === 'dead' ? 1 : 0);
    if (g.userData.cropKey === key) return false;
    g.userData.cropKey = key;
    const soil = g.getObjectByName('soil'), crop = g.getObjectByName('crop');
    if (!soil || !crop) return false;
    soil.material.color.setHex(s.w > 0 ? 0x3f2a1a : 0x7c5b3f);
    crop.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    crop.clear();
    if (!s.p) return true;
    const info = PLANTS[s.p], dead = state === 'dead', green = dead ? 0x8a7a4a : 0x16a34a, k = stage / 4, h = info.h * k;
    SPOTS.forEach(([x, z], i) => {
      const one = new T.Group(); one.position.set(x, 0.13, z); one.rotation.set(0, i, dead ? 0.6 : 0); crop.add(one);
      part(T, one, new T.CylinderGeometry(0.008, 0.012, h + 0.02, 6), green, 0, h / 2, 0);
      [-1, 1].forEach((side) => { part(T, one, new T.SphereGeometry(0.03 + k * 0.035, 8, 6), green, side * (0.03 + k * 0.02), h * 0.55 + 0.02, 0).scale.y = 0.35; });
      if (stage < 4 || dead) return;
      if (s.p === 'bunga') {
        part(T, one, new T.CylinderGeometry(0.09, 0.09, 0.02, 14), info.fruit, 0, h + 0.02, 0).rotation.x = 1.2;
        part(T, one, new T.SphereGeometry(0.04, 10, 8), 0x78350f, 0, h + 0.03, 0.012);
      } else if (s.p === 'wortel') part(T, one, new T.ConeGeometry(0.045, 0.1, 10), info.fruit, 0, 0.02, 0).rotation.x = Math.PI;
      else [[0.04, 0.6], [-0.045, 0.75], [0.01, 0.95]].forEach(([dx, dy]) => part(T, one, new T.SphereGeometry(0.035, 10, 8), info.fruit, dx, h * dy, 0.03));
    });
    return true;
  }

  /* ---------- keadaan & interaksi ---------- */
  // env: { T, store, note(text), save(), visiting(), akuarium ikut memakai warna hasil pancingan }
  function create(env) {
    const FKEY = 'dd-fishing', HKEY = 'dd-harvest', CKEY = 'dd-cooked';
    let log = { total: 0, species: {}, recent: [] }, harvest = {}, used = {}, version = 0, cast = null, at = null, clock = 0, gardenT = 0;
    const store = env.store;
    const put = (key, value) => { if (store) Promise.resolve(store.set({ [key]: value })).catch(() => {}); };
    if (store) {
      store.get(FKEY).then((r) => { const d = r[FKEY]; if (d && d.species && Array.isArray(d.recent)) { log = d; version++; } }).catch(() => {});
      store.get(HKEY).then((r) => { if (r[HKEY]) harvest = r[HKEY]; }).catch(() => {});
      store.get(CKEY).then((r) => { if (r[CKEY]) used = r[CKEY]; }).catch(() => {});
    }
    // bahan masak = semua hasil panen & pancingan dikurangi yang sudah dimasak
    const pantry = {
      stock: () => stockOf(harvest, log.total, used),
      take(need) {
        const have = pantry.stock();
        if (Object.entries(need).some(([k, n]) => (have[k] || 0) < n)) return false;
        used = { ...used };
        Object.entries(need).forEach(([k, n]) => { used[k] = (used[k] || 0) + n; });
        put(CKEY, used); return true;
      },
    };
    const sfx = (name) => { const S = window.SFX; if (S && S.play) S.play(name); };

    function stopFishing() {
      if (!at) return;
      const bob = at.g.getObjectByName('bob'); if (bob) bob.visible = false;
      cast = at = null;
    }
    // klik kolam: lempar, lalu tarik saat ikan menggigit
    function fish(e) {
      if (cast && at === e) {
        if (cast.mode === 'bite') {
          const f = rollFish();
          log = record(log, f); version++; put(FKEY, log);
          env.note('Dapat ' + f.name + ' ' + f.kg + ' kg! Total tangkapan: ' + log.total); sfx('catch');
        } else { env.note('Terlalu cepat, kail ditarik.'); sfx('miss'); }
        stopFishing(); return;
      }
      stopFishing();
      cast = newCast(); at = e; sfx('cast');
      env.note('Kail dilempar. Tunggu tanda kuning, lalu klik lagi.');
    }
    function garden(e) {
      if (env.visiting()) { env.note('Hanya pemilik rumah yang bisa berkebun di sini.'); return; }
      const [next, message, got] = tend(e.c, Date.now());
      e.c = next; e.hint = hintOf(next); env.save();
      if (got) { harvest = { ...harvest, [got]: (harvest[got] || 0) + 1 }; put(HKEY, harvest); env.note(message + ' Total ' + PLANTS[got].name.toLowerCase() + ': ' + harvest[got]); sfx('harvest'); } else { env.note(message); sfx(/siram|disiram/i.test(message) ? 'splash' : 'dig'); }
    }

    function tintAquarium(e) {
      const a = e.g.userData.aqua;
      if (!a || e.fishVersion === version || !log.recent.length) return false;
      e.fishVersion = version;
      a.fish.forEach((f, i) => {
        const color = log.recent[i % log.recent.length];
        f.g.traverse((o) => { if (o.isMesh) { if (!o.userData.tinted) { o.material = o.material.clone(); o.userData.tinted = true; o.userData.ownMat = true; } o.material.color.set(color); } });
      });
      return true;
    }

    // hasil true bila perlu gambar ulang
    function update(dt, ents, player) {
      let redraw = false, alive = false;
      clock += dt; gardenT -= dt;
      const tick = gardenT <= 0; if (tick) gardenT = 1;
      ents.forEach((e) => {
        if (e === at) alive = true;
        if (e.type === 'kebun' && (tick || !e.g.userData.cropKey)) {
          const s = advance(e.c, Date.now()); e.hint = hintOf(s);
          if (drawPlot(env.T, e.g, s)) redraw = true;
        } else if (e.type === 'akuarium' && tintAquarium(e)) redraw = true;
        else if (e.type === 'kolam') e.hint = at === e && cast ? (cast.mode === 'bite' ? 'TARIK SEKARANG!' : 'Tarik kail') : 'Mancing';
      });
      if (!cast) return redraw;
      if (!alive || Math.hypot(player.x - at.g.position.x, player.z - at.g.position.z) > 5) { stopFishing(); return true; }
      const event = stepCast(cast, dt);
      if (event === 'bite') { env.note('Ikan menggigit! Klik sekarang!'); sfx('splash'); } else if (event === 'gone') { env.note('Ikannya lepas.'); sfx('miss'); stopFishing(); return true; }
      const bob = at.g.getObjectByName('bob');
      if (bob) {
        const bite = cast.mode === 'bite';
        bob.visible = true; bob.position.set(0, bite ? 0.02 + Math.abs(Math.sin(clock * 18)) * 0.03 : 0.07 + Math.sin(clock * 2.5) * 0.012, 0);
        const mark = bob.getObjectByName('mark'); if (mark) mark.visible = bite;
      }
      return true;
    }

    return { fish, garden, update, pantry };
  }

  window.DDNature = Object.assign(api, { buildPond, buildPlot, create });
})();

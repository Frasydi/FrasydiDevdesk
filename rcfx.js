/* Animasi balapan RC saat kena jebakan atau senjata: pose mobil dan partikel.
   Hanya membaca keadaan yang tersinkron, jadi tampil sama di layar pemilik maupun tamu. */
(() => {
  const W = (typeof window !== 'undefined' && window.DDWeapons) || require('./rcweapons.js');
  const LONG = { api: 2.5, es: 1.5, petir: 2.5, oli: 1.1, lumpur: 3, bom: 1.5, angin: 1.2, racun: 3, magnet: 0.8, kerdil: 4, turbo: 1.6,
    oils: 0.9, muds: 0.7, bumpers: 0.45, walls: 0.4, cones: 0.6, spinners: 0.9, boxes: 0.5, boosts: 0.8, shield: 0.5, land: 0.3 };
  const DIZZY = ['oli', 'oils', 'spinners', 'bom', 'racun'];
  const PARTICLES = 140;

  // tinggi jalan di posisi mobil
  function floorOf(track, car) {
    const path = track.path, n = path ? path.length : 0;
    const q = n && path[((Math.round(car.prog || 0) % n) + n) % n];
    // di luar jalan utama: mungkin sedang di cabang
    if (q && Math.hypot(car.x - q[0], car.z - q[1]) > (q[3] || track.width) / 2) {
      for (const f of track.forks || []) {
        const p = f.path.find((s) => Math.hypot(car.x - s[0], car.z - s[1]) < (s[3] || f.width) / 2);
        if (p) return p[2] || 0;
      }
    }
    return (q && q[2]) || 0;
  }

  // potongan arena yang sedang disentuh mobil, [jenis, nomor]
  function touching(track, car, time) {
    if (car.air > 0) return null;
    const high = floorOf(track, car);
    const near = (x, z) => Math.hypot(car.x - x, car.z - z);
    const segment = (x, z, angle, len) => {
      const ux = Math.cos(angle), uz = Math.sin(angle), k = Math.max(-len / 2, Math.min(len / 2, (car.x - x) * ux + (car.z - z) * uz));
      return near(x + ux * k, z + uz * k);
    };
    const checks = [
      ['spinners', (q, i) => segment(q[0], q[1], time * 2 + i, 0.62) < 0.13], ['walls', (q) => segment(q[0], q[1], q[2], 0.5) < 0.12],
      ['bumpers', (q) => near(q[0], q[1]) < 0.22], ['cones', (q) => near(q[0], q[1]) < 0.18], ['oils', (q) => near(q[0], q[1]) < 0.19],
      ['muds', (q) => near(q[0], q[1]) < 0.28], ['boosts', (q) => near(q[0], q[1]) < 0.22], ['boxes', (q) => near(q[0], q[1]) < 0.2],
    ];
    for (const [kind, test] of checks) {
      const i = (track[kind] || []).findIndex((q, k) => Math.abs(((track.levels && track.levels[kind] && track.levels[kind][k]) || 0) - high) < 0.2 && test(q, k));
      if (i >= 0) return [kind, i];
    }
    return null;
  }

  function create(T, group, track, parts) {
    const basic = (color, opacity = 1) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const add = (mesh, parent = group) => { mesh.visible = false; parent.add(mesh); return mesh; };
    const cube = new T.BoxGeometry(1, 1, 1);
    const dots = Array.from({ length: PARTICLES }, () => ({ m: add(new T.Mesh(cube, basic(0xffffff))), t: 0 }));
    const rings = Array.from({ length: 6 }, () => ({ m: add(new T.Mesh(new T.TorusGeometry(1, 0.05, 6, 32), basic(0xffffff))), t: 0 }));
    const bolts = Array.from({ length: 4 }, () => {
      const g = new T.Group(), material = basic(0xfde047);
      for (let i = 0; i < 6; i++) {
        const m = new T.Mesh(cube, material); m.scale.set(0.035, 0.24, 0.035);
        m.position.set(i % 2 ? 0.06 : -0.06, 0.2 + i * 0.2, 0); m.rotation.z = i % 2 ? 0.55 : -0.55; g.add(m);
      }
      return { m: add(g), material, t: 0 };
    });
    const cars = Array.from({ length: 4 }, () => {
      const ice = add(new T.Mesh(new T.BoxGeometry(0.36, 0.22, 0.28), basic(0xa5f3fc, 0.5)));
      const stars = add(new T.Group());
      for (let i = 0; i < 3; i++) {
        const star = new T.Mesh(new T.OctahedronGeometry(0.028), basic(0xfde047));
        star.position.set(Math.cos((i * Math.PI * 2) / 3) * 0.13, 0, Math.sin((i * Math.PI * 2) / 3) * 0.13); stars.add(star);
      }
      return { ice, stars, list: [], fxN: 0, shield: 0, air: 0, touch: '' };
    });
    let next = 0, round = null, cast = 0, clock = 0, base = 0; // base = tinggi jalan tempat efek muncul
    const rand = (v) => (Math.random() - 0.5) * 2 * v;

    function burst(x, y, z, color, n, { speed = 0.6, up = 0.6, g = 2.5, life = 0.5, size = 0.03 } = {}) {
      for (let i = 0; i < n; i++) {
        const d = dots[next++ % PARTICLES];
        d.t = d.life = life * (0.6 + Math.random() * 0.6); d.g = g; d.size = size * (0.6 + Math.random() * 0.8);
        d.v = [rand(speed), up * (0.4 + Math.random()), rand(speed)];
        d.floor = base + 0.015;
        d.m.position.set(x + rand(0.05), base + y, z + rand(0.05)); d.m.scale.setScalar(d.size); d.m.material.color.set(color); d.m.visible = true;
      }
    }
    function ring(x, z, color, radius, life = 0.45) {
      const r = rings.find((q) => q.t <= 0) || rings[0];
      Object.assign(r, { t: life, life, radius });
      r.m.position.set(x, base + 0.08, z); r.m.rotation.x = Math.PI / 2; r.m.material.color.set(color); r.m.visible = true; r.m.scale.setScalar(0.05);
    }
    function bolt(i, x, z, color) {
      const b = bolts[i]; b.t = 0.35; b.m.position.set(x, base, z); b.material.color.set(color); b.m.visible = true;
    }

    // kejadian sekali di awal animasi
    function trigger(i, car, kind, index = -1) {
      const c = cars[i], { x, z } = car;
      c.list = c.list.filter((q) => q.kind !== kind);
      c.list.push({ kind, t: 0, dur: LONG[kind], index });
      if (kind === 'bom') { ring(x, z, 0xf97316, 0.7); burst(x, 0.08, z, 0xf97316, 18, { speed: 1.2, up: 1.2 }); burst(x, 0.1, z, 0xfde047, 10, { speed: 0.8 }); burst(x, 0.12, z, 0x374151, 10, { speed: 0.3, g: -0.4, life: 1.1, size: 0.08 }); }
      else if (kind === 'petir') { bolt(i, x, z, 0xfde047); burst(x, 0.1, z, 0xfef08a, 10); }
      else if (kind === 'es') burst(x, 0.15, z, 0xe0f2fe, 14, { speed: 0.5 });
      else if (kind === 'angin') ring(x, z, 0xccfbf1, 0.5);
      else if (kind === 'kerdil') { ring(x, z, 0x60a5fa, 0.35); burst(x, 0.15, z, 0x93c5fd, 12); }
      else if (kind === 'oli' || kind === 'oils') burst(x, 0.05, z, 0x1e1b4b, 14, { speed: 0.9 });
      else if (kind === 'lumpur' || kind === 'muds') burst(x, 0.05, z, 0x6b4423, 16, { speed: 0.8, up: 0.9, size: 0.045 });
      else if (kind === 'bumpers') { ring(x, z, 0xec4899, 0.4); burst(x, 0.1, z, 0xfbcfe8, 8); }
      else if (kind === 'walls') burst(x, 0.08, z, 0xfde68a, 14, { speed: 1.1, size: 0.018, life: 0.35 });
      else if (kind === 'cones') burst(x, 0.1, z, 0xfb923c, 10);
      else if (kind === 'spinners') { ring(x, z, 0xf97316, 0.4); burst(x, 0.1, z, 0xfed7aa, 14, { speed: 1 }); }
      else if (kind === 'boxes') [0xa855f7, 0xfacc15, 0x22d3ee].forEach((color) => burst(x, 0.15, z, color, 7, { up: 1.1 }));
      else if (kind === 'shield') { ring(x, z, 0x22d3ee, 0.45); burst(x, 0.12, z, 0x67e8f9, 18, { speed: 1 }); }
      else if (kind === 'land') burst(x, 0.03, z, 0xd6d3d1, 10, { speed: 0.7, up: 0.2, size: 0.05 });
    }

    // efek berkelanjutan dan pose mobil untuk satu animasi
    function animate(q, dt, car, pose) {
      const { kind, t, dur } = q, p = t / dur, fade = 1 - p, { x, z } = car;
      const every = (rate) => Math.floor(t * rate) !== Math.floor((t - dt) * rate);
      const behind = (color, o) => burst(x - Math.cos(car.a) * 0.16, 0.08, z - Math.sin(car.a) * 0.16, color, 2, o);
      const hop = (len, height) => (t < len ? Math.sin((Math.PI * t) / len) * height : 0);
      if (kind === 'bom') { pose.y += hop(0.8, 0.4); pose.roll += Math.min(1, t / 0.8) * Math.PI * 2; if (every(12)) burst(x, 0.15, z, 0x52525b, 1, { speed: 0.1, g: -0.5, size: 0.06 }); }
      else if (kind === 'angin') { pose.y += hop(1.1, 0.45); pose.yaw += p * Math.PI * 4; pose.roll += Math.sin(t * 9) * 0.4 * fade; if (every(25)) burst(x, 0.15, z, 0xf0fdfa, 2, { speed: 0.5, up: 0.2, g: -0.3, size: 0.022 }); }
      else if (kind === 'spinners') { pose.y += hop(0.5, 0.2); pose.pitch += Math.sin(t * 16) * 0.35 * fade; }
      else if (kind === 'oli' || kind === 'oils') { pose.roll += Math.sin(t * 18) * 0.3 * fade; if (every(16)) burst(x, 0.03, z, 0x312e81, 1, { speed: 0.5, up: 0.3 }); }
      else if (kind === 'api') { pose.roll += Math.sin(t * 30) * 0.08; if (every(30)) burst(x, 0.11, z, Math.random() < 0.5 ? 0xf97316 : 0xfde047, 2, { speed: 0.12, up: 0.35, g: -0.9, size: 0.045, life: 0.35 }); }
      else if (kind === 'petir') { pose.sy *= 1 + (every(14) ? 0.25 : 0); pose.roll += Math.sin(t * 45) * 0.1 * fade; if (every(9)) burst(x, 0.12, z, 0xfde047, 3, { speed: 0.7, size: 0.014, life: 0.2 }); }
      else if (kind === 'lumpur' || kind === 'muds') { pose.y -= 0.012 * fade; pose.pitch += Math.sin(t * 14) * 0.07; if (every(10)) behind(0x78350f, { speed: 0.4, up: 0.6, size: 0.04 }); }
      else if (kind === 'racun') { pose.roll += Math.sin(t * 7) * 0.22 * fade; if (every(14)) burst(x, 0.12, z, 0x4ade80, 1, { speed: 0.15, up: 0.25, g: -0.4, size: 0.04, life: 0.8 }); }
      else if (kind === 'magnet') { pose.pitch += 0.18 * Math.sin(Math.PI * p); if (every(12)) ring(x - Math.cos(car.a) * 0.3, z - Math.sin(car.a) * 0.3, 0xf472b6, 0.16, 0.3); }
      else if (kind === 'kerdil') { const k = 1 - 0.45 * Math.min(1, t * 5, (dur - t) * 5); pose.sx *= k; pose.sy *= k; }
      else if (kind === 'turbo' || kind === 'boosts') { pose.pitch += 0.12 * fade; pose.sx *= 1 + 0.12 * fade; if (every(40)) behind(Math.random() < 0.5 ? 0xf97316 : 0x38bdf8, { speed: 0.1, up: 0.1, g: 0, size: 0.04, life: 0.25 }); }
      else if (kind === 'bumpers') { const k = Math.sin(Math.PI * p); pose.sx *= 1 + 0.3 * k; pose.sy *= 1 - 0.4 * k; pose.y += 0.08 * k; }
      else if (kind === 'walls') { pose.roll += Math.sin(t * 50) * 0.25 * fade; pose.pitch -= Math.sin(Math.PI * p) * 0.25; }
      else if (kind === 'cones') pose.roll += Math.sin(t * 30) * 0.2 * fade;
      else if (kind === 'land') { const k = Math.sin(Math.PI * p); pose.sy *= 1 - 0.35 * k; pose.sx *= 1 + 0.15 * k; }
    }

    // benda arena ikut bereaksi saat ditabrak
    function prop(q) {
      const m = q.index >= 0 && parts[q.kind] && parts[q.kind][q.index];
      if (!m) return;
      const k = q.t >= q.dur ? 0 : Math.sin(Math.PI * (q.t / q.dur));
      if (q.kind === 'cones') { m.rotation.x = k * 1.5; m.position.y = (m.userData.y0 || 0) + k * 0.12; }
      else if (q.kind === 'bumpers') m.scale.set(1 + 0.45 * k, 1 - 0.3 * k, 1 + 0.45 * k);
    }

    return {
      update(s, dt, ready = true) {
        let active = false;
        clock += dt;
        if (s.round !== round) {
          round = s.round; cast = s.cast ? s.cast.n : 0;
          cars.forEach((c, i) => { const car = s.cars[i] || {}; c.list.forEach((q) => { q.t = q.dur; prop(q); }); Object.assign(c, { list: [], fxN: car.fxN || 0, shield: 0, air: 0, touch: '' }); });
        }
        const racing = s.phase === 'race';
        if (s.cast && s.cast.n !== cast) {
          cast = s.cast.n;
          const w = W.get(s.cast.w), from = s.cars[s.cast.by];
          if (w && from) {
            if (w.way === 'gelombang') { base = floorOf(track, from); ring(from.x, from.z, w.color, 1.5, 0.6); }
            else { base = floorOf(track, from); burst(from.x, 0.15, from.z, w.color, 8, { speed: 0.4, up: 0.9 }); }
            if (w.way === 'sambar' || w.way === 'badai') (s.cast.to || []).forEach((i) => { if (s.cars[i]) { base = floorOf(track, s.cars[i]); bolt(i, s.cars[i].x, s.cars[i].z, w.color); } });
          }
        }
        const poses = cars.map((c, i) => {
          const car = s.cars[i], pose = { y: 0, yaw: 0, roll: 0, pitch: 0, sx: 1, sy: 1 };
          if (!car || !ready || s.phase === 'idle') { c.ice.visible = c.stars.visible = false; return pose; }
          base = floorOf(track, car);
          if (car.fxN && car.fxN !== c.fxN && LONG[car.fxK]) trigger(i, car, car.fxK);
          c.fxN = car.fxN || 0;
          if (racing) {
            // perisai hilang sebelum waktunya berarti pecah terkena serangan
            if (c.shield > 0.25 && !car.shield) trigger(i, car, 'shield');
            if (c.air > 0 && !(car.air > 0)) trigger(i, car, 'land');
            const hit = touching(track, car, s.time), key = hit ? hit.join() : '';
            const taken = hit && hit[0] === 'boxes' && s.time < (s.taken[hit[1]] || 0) - 4.5;
            if (key && key !== c.touch && (hit[0] !== 'boxes' || taken)) trigger(i, car, hit[0], hit[1]);
            if (!hit || hit[0] !== 'boxes' || taken) c.touch = key;
          }
          c.shield = car.shield || 0; c.air = car.air || 0;
          // frame terakhir juga digambar ulang supaya es dan bintang ikut hilang
          if (c.list.length) active = true;
          c.list = c.list.filter((q) => {
            q.t += dt; prop(q);
            if (q.t >= q.dur) { if (q.kind === 'es') burst(car.x, 0.12, car.z, 0xbae6fd, 20, { speed: 0.9 }); return false; }
            animate(q, dt, car, pose); return true;
          });
          const has = (kinds) => c.list.some((q) => kinds.includes(q.kind));
          c.ice.visible = has(['es']); c.ice.position.set(car.x, base + 0.12, car.z); c.ice.rotation.y = -car.a;
          c.stars.visible = has(DIZZY); c.stars.position.set(car.x, base + 0.3 + pose.y, car.z); c.stars.rotation.y = clock * 7;
          return pose;
        });
        for (const d of dots) {
          if (d.t <= 0) continue;
          active = true; d.t -= dt; d.v[1] -= d.g * dt;
          const m = d.m;
          m.position.set(m.position.x + d.v[0] * dt, Math.max(d.floor, m.position.y + d.v[1] * dt), m.position.z + d.v[2] * dt);
          m.rotation.x += dt * 6; m.rotation.y += dt * 4; m.material.opacity = Math.max(0, Math.min(1, (d.t / d.life) * 1.6)); m.visible = d.t > 0;
        }
        for (const r of rings) {
          if (r.t <= 0) continue;
          active = true; r.t -= dt;
          const p = 1 - Math.max(0, r.t) / r.life;
          r.m.scale.setScalar(Math.max(0.05, p * r.radius)); r.m.material.opacity = 1 - p; r.m.visible = r.t > 0;
        }
        for (const b of bolts) {
          if (b.t <= 0) continue;
          active = true; b.t -= dt; b.material.opacity = Math.max(0, Math.min(1, b.t * 5)); b.m.visible = b.t > 0;
        }
        return { cars: poses, active };
      },
    };
  }

  const api = { create, touching, LONG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.DDRcFx = api;
})();

/* Balapan RC di halaman: arenanya dibangun sendiri dari sudut pandang orang pertama,
   lalu dibalap lawan komputer dan tamu. Kursi & jaringannya menumpang kerangka party.js. */
(() => {
  const P = typeof window === 'undefined' ? require('./party.js') : window.DDParty;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = Number.isFinite;
  const mod = (v, n) => ((v % n) + n) % n;

  const W = 0.7, LAPS = 3, MINPTS = 4, MAXPTS = 40, MAXCONES = 30, MAXBOOSTS = 15, SPACING = 0.12;

  /* ---------- lintasan ---------- */
  function cleanTrack(c) {
    const list = (a, max) => (Array.isArray(a) ? a : []).slice(0, max)
      .filter((q) => Array.isArray(q) && num(q[0]) && num(q[1]) && Math.abs(q[0]) <= 40 && Math.abs(q[1]) <= 40).map((q) => [q[0], q[1]]);
    if (!c || typeof c !== 'object') return null;
    const pts = list(c.pts, MAXPTS);
    return pts.length < MINPTS ? null : { pts, cones: list(c.cones, MAXCONES), boosts: list(c.boosts, MAXBOOSTS) };
  }
  // kurva Catmull-Rom tertutup lewat semua titik, disampel berjarak rata
  function pathOf(pts) {
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = pts[mod(i - 1, n)], b = pts[i], c = pts[mod(i + 1, n)], d = pts[mod(i + 2, n)];
      const steps = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / SPACING));
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
      }
    }
    return out;
  }
  // titik lintasan terdekat; bila `from` diisi hanya dicari di sekitar sana (jalan pintas tidak dihitung)
  function nearest(path, x, z, from, span) {
    const n = path.length;
    let best = 0, bd = Infinity;
    for (let k = from == null ? 0 : -span; k <= (from == null ? n - 1 : span); k++) {
      const i = from == null ? k : mod(from + k, n), d = Math.hypot(path[i][0] - x, path[i][1] - z);
      if (d < bd) { bd = d; best = i; }
    }
    return { i: best, d: bd };
  }
  // putaran pad turbo agar panahnya (menghadap -z) searah balapan di titik lintasan terdekat
  function boostYaw(path, x, z) {
    if (path.length < 2) return 0;
    const i = path.length > 2 ? nearest(path, x, z).i : 0, a = path[i], b = path[(i + 1) % path.length];
    return Math.atan2(a[0] - b[0], a[1] - b[1]);
  }
  const trackCache = new Map();
  function trackOf(c) {
    const key = JSON.stringify(c || null);
    if (!trackCache.has(key)) {
      if (trackCache.size > 20) trackCache.clear();
      const clean = cleanTrack(c);
      trackCache.set(key, clean && { ...clean, path: pathOf(clean.pts) });
    }
    return trackCache.get(key);
  }

  /* ---------- mobil ---------- */
  function gridCar(track, seat) {
    const path = track.path, n = path.length, back = 3 + seat * 3;
    const i = mod(-back, n), a = Math.atan2(path[(i + 1) % n][1] - path[i][1], path[(i + 1) % n][0] - path[i][0]);
    const side = (seat % 2 ? 1 : -1) * 0.16;
    return { x: path[i][0] - Math.sin(a) * side, z: path[i][1] + Math.cos(a) * side, a, v: 0, prog: -back, done: false, time: 0, boost: 0 };
  }
  function stepCar(car, input, track, dt, blocked) {
    const path = track.path, n = path.length;
    const off = nearest(path, car.x, car.z).d > W / 2;
    car.boost = Math.max(0, car.boost - dt);
    if (track.boosts.some(([x, z]) => Math.hypot(car.x - x, car.z - z) < 0.22)) car.boost = 1.2;
    const max = (car.boost ? 3.6 : 2.4) * (off ? 0.4 : 1) * (input.skill || 1);
    if (input.throttle > 0) car.v = car.v < max ? Math.min(max, car.v + 2.4 * dt) : Math.max(max, car.v - 5 * dt);
    else if (input.throttle < 0) car.v = Math.max(-0.8, car.v - 4 * dt);
    else car.v = Math.abs(car.v) < 0.02 ? 0 : car.v - Math.sign(car.v) * Math.min(Math.abs(car.v), 1.6 * dt);
    car.a += clamp(input.steer, -1, 1) * 3.2 * dt * clamp(car.v / 0.7, -1, 1);
    const x = car.x + Math.cos(car.a) * car.v * dt, z = car.z + Math.sin(car.a) * car.v * dt;
    if (blocked && blocked(x, z)) car.v *= -0.3; else { car.x = x; car.z = z; }
    for (const [cx, cz] of track.cones) {
      const dx = car.x - cx, dz = car.z - cz, d = Math.hypot(dx, dz);
      if (d >= 0.15 || d < 1e-6) continue;
      car.x = cx + (dx / d) * 0.15; car.z = cz + (dz / d) * 0.15; car.v *= 0.5;
    }
    const at = mod(Math.round(car.prog), n), near = nearest(path, car.x, car.z, at, Math.max(3, Math.floor(n / 8)));
    // terlalu jauh dari lintasan: kemajuan dibekukan sampai kembali
    if (near.d <= W) car.prog += mod(near.i - at + Math.floor(n / 2), n) - Math.floor(n / 2);
    return car;
  }
  function cpuInput(car, track, skill) {
    const path = track.path, n = path.length, at = mod(Math.round(car.prog), n);
    const aim = path[(at + 6) % n], far = path[(at + 14) % n];
    const turn = (q) => { const d = Math.atan2(q[1] - car.z, q[0] - car.x) - car.a; return Math.atan2(Math.sin(d), Math.cos(d)); };
    return { steer: turn(aim) * 2.5, throttle: Math.abs(turn(far)) > 1 && car.v > 1.2 ? 0 : 1, skill };
  }
  const lapOf = (car, n) => clamp(Math.floor(car.prog / n) + 1, 1, LAPS);
  const standing = (s) => s.cars.map((car, seat) => ({ car, seat })).sort((a, b) => (a.car.done && b.car.done ? a.car.time - b.car.time : b.car.done - a.car.done || b.car.prog - a.car.prog));

  /* ---------- aturan balapan ---------- */
  function newRace(ctx, round = 0) {
    const track = trackOf(ctx);
    return { phase: 'idle', t: 0, time: 0, round, winner: null, cars: track ? [0, 1, 2, 3].map((i) => gridCar(track, i)) : [] };
  }
  function raceOp(t, seat, op) {
    const s = t.s;
    if (op.a === 'start') {
      if ((s.phase !== 'idle' && s.phase !== 'done') || !trackOf(t.ctx)) return false;
      t.s = { ...newRace(t.ctx, s.round + 1), phase: 'count', t: 3 };
      return true;
    }
    if (op.a === 'stop') { t.s = newRace(t.ctx, s.round + 1); return true; }
    if (op.a === 'pos' && s.phase === 'race' && op.round === s.round && [op.x, op.z, op.a2, op.v, op.prog].every(num)) {
      Object.assign(s.cars[seat], { x: op.x, z: op.z, a: op.a2, v: clamp(op.v, -1, 4), prog: op.prog });
      return true;
    }
    return false;
  }
  // wasit: tandai yang finis dan akhiri balapan
  function judge(t) {
    const s = t.s, track = trackOf(t.ctx), n = track.path.length;
    s.cars.forEach((car, i) => {
      if (car.done || car.prog < LAPS * n) return;
      car.done = true; car.time = s.time;
      if (s.winner === null) s.winner = i;
    });
    const humans = t.seats.map((x, i) => (x === null ? null : s.cars[i])).filter(Boolean);
    if (s.phase === 'race' && s.winner !== null && (humans.every((c) => c.done) || s.time - s.cars[s.winner].time > 20)) s.phase = 'done';
  }
  const valid = (s) => ['idle', 'count', 'race', 'done'].includes(s.phase) && num(s.t) && num(s.time) && Array.isArray(s.cars) && s.cars.length <= 4
    && s.cars.every((c) => c && [c.x, c.z, c.a, c.v, c.prog].every(num));

  const pure = { W, LAPS, MINPTS, cleanTrack, pathOf, nearest, boostYaw, trackOf, gridCar, stepCar, cpuInput, lapOf, standing, newRace, raceOp, judge, valid };
  if (typeof module !== 'undefined' && module.exports) module.exports = pure;

  /* ---------- sesi balapan ---------- */
  const game = {
    seats: 4, title: 'Balapan RC', create: (ctx) => newRace(ctx), op: raceOp, view: (s) => s, valid,
    ctxKey: (c) => JSON.stringify(c || null),
    quiet: (op) => !!op && op.a === 'pos',
    merge(t, next, seat) {
      // mobil sendiri disimulasikan di sini; wasit hanya menentukan finisnya
      const mine = seat >= 0 && t.s.round === next.round && t.s.phase !== 'count' && t.s.cars[seat];
      if (mine && next.cars[seat]) next.cars[seat] = { ...mine, done: next.cars[seat].done, time: next.cars[seat].time };
      t.s = next;
    },
  };
  P.register('rc', game);
  if (typeof window === 'undefined') return;

  const SKILL = [0.9, 0.84, 0.8, 0.75];
  const COLORS = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b];
  const CSS = COLORS.map((c) => '#' + c.toString(16).padStart(6, '0'));
  let env = { T: null, scene: null, blocked: () => false, canPlace: () => true, player: null, camera: null, note() {}, save() {}, visiting: () => false };
  const BKEY = 'dd-rcbest';
  const bestOf = (key) => { try { return JSON.parse(localStorage.getItem(BKEY) || '{}')[key] || 0; } catch { return 0; } };
  const saveBest = (key, sec) => { try { const all = JSON.parse(localStorage.getItem(BKEY) || '{}'); all[key] = sec; localStorage.setItem(BKEY, JSON.stringify(all)); } catch { /* penyimpanan penuh */ } };
  const lapTimes = new Map(); // id pos -> { round, lap, start }
  const idOfTrack = (c) => { const t = cleanTrack(c); return t ? t.pts.length + ':' + t.pts.flat().map((v) => v.toFixed(1)).join(',').slice(0, 200) : ''; };

  game.simulate = (id, t, dt, api) => {
    const s = t.s, track = trackOf(t.ctx);
    if (!track || s.phase === 'idle') return;
    if (!api.humans && !api.guest) { t.s = newRace(t.ctx, s.round + 1); return; }
    if (s.phase === 'count') {
      const before = Math.ceil(s.t);
      s.t = Math.max(0, s.t - dt);
      if (Math.ceil(s.t) !== before && api.held) api.sound(s.t ? 'beep' : 'go');
      if (!s.t && !api.guest) { s.phase = 'race'; api.broadcast(); }
      return;
    }
    s.time += dt;
    const n = track.path.length, held = api.held;
    const key = (...k) => !!held && k.some((x) => held.has(x));
    s.cars.forEach((car, i) => {
      if (i === api.seat) {
        const drive = car.done ? { throttle: 0, steer: 0 } : { throttle: (key('w', 'arrowup') ? 1 : 0) - (key('s', 'arrowdown') ? 1 : 0), steer: (key('d', 'arrowright') ? 1 : 0) - (key('a', 'arrowleft') ? 1 : 0) };
        const speed = car.v, boost = car.boost;
        stepCar(car, drive, track, dt, env.blocked);
        if (held) {
          if (car.boost > boost) { if (!boost) api.sound('boost'); }
          // kecepatan anjlok mendadak berarti menabrak
          if (Math.abs(speed) > 0.8 && (car.v * speed < 0 || Math.abs(car.v) < Math.abs(speed) * 0.6)) api.sound('crash');
          t.motor = (t.motor || 0) - dt;
          if (t.motor <= 0 && !car.done) { t.motor = 0.09; api.sound('motor', Math.abs(car.v) / 3.6); }
        }
      } else if (t.seats[i] === null && !api.guest) {
        stepCar(car, car.done ? { throttle: 0, steer: 0 } : cpuInput(car, track, SKILL[i]), track, dt, env.blocked);
        car.stuck = Math.abs(car.v) < 0.15 && !car.done ? (car.stuck || 0) + dt : 0;
        if (car.stuck > 2) { const q = track.path[mod(Math.round(car.prog), n)]; Object.assign(car, { x: q[0], z: q[1], v: 0, stuck: 0 }); }
      } else {
        car.x += Math.cos(car.a) * car.v * dt; car.z += Math.sin(car.a) * car.v * dt;
      }
    });
    const mine = s.cars[api.seat];
    if (mine) {
      let lt = lapTimes.get(id);
      if (!lt || lt.round !== s.round) lapTimes.set(id, (lt = { round: s.round, lap: 0, start: 0 }));
      const lap = Math.floor(mine.prog / n);
      if (lap > lt.lap && lap <= LAPS) {
        const sec = s.time - lt.start, k = idOfTrack(t.ctx), best = bestOf(k);
        lt.lap = lap; lt.start = s.time;
        if (!best || sec < best) { saveBest(k, sec); env.note('Rekor lap baru: ' + sec.toFixed(1) + ' dtk'); } else env.note('Lap ' + sec.toFixed(1) + ' dtk');
        api.sound('lap');
      }
      if (api.guest && s.phase === 'race') {
        t.sendT = (t.sendT || 0) + dt;
        if (t.sendT >= api.interval) { t.sendT = 0; api.send({ a: 'pos', round: s.round, x: mine.x, z: mine.z, a2: mine.a, v: mine.v, prog: mine.prog }); }
      }
    }
    if (!api.guest) { const phase = s.phase; judge(t); t.dirty = true; if (s.phase !== phase) api.broadcast(); }
  };

  game.signature = (s) => [s.phase, Math.ceil(s.t), Math.floor(s.time), s.winner,
    s.cars.length ? standing(s).map(({ car, seat }) => [seat, Math.floor(car.prog / 20), car.done]) : 0];
  game.hud = (t, s, seat, ui) => {
    const { el } = ui, track = trackOf(t.ctx), out = [];
    const building = !env.visiting();
    const buildBtn = () => el('button', '', track ? 'Bangun ulang arena' : 'Bangun arena', () => { const e = ui.open; ui.close(); builder.start(e); });
    if (!track) {
      out.push(el('div', 'ch-msg', 'Arena belum dibangun.'));
      if (building) out.push(buildBtn()); else out.push(el('div', 'ch-hint', 'Hanya pemilik rumah yang bisa membangunnya.'));
      return out;
    }
    const n = track.path.length, running = s.phase === 'count' || s.phase === 'race';
    standing(s).forEach(({ car, seat: i }, place) => {
      const row = el('div', 'ch-player' + (i === seat ? ' turn' : '')), name = el('span', '', (place + 1) + '. ' + ui.seatName(t, i));
      name.style.borderLeft = '4px solid ' + CSS[i]; name.style.paddingLeft = '6px';
      row.append(name, el('b', '', car.done ? car.time.toFixed(1) + ' dtk' : 'lap ' + lapOf(car, n) + '/' + LAPS)); out.push(row);
    });
    const msg = s.phase === 'count' ? String(Math.ceil(s.t)) : s.phase === 'race' ? 'GO! ' + Math.floor(s.time) + ' dtk'
      : s.phase === 'done' ? ui.seatName(t, s.winner) + ' menang!' : LAPS + ' lap · lawan komputer & tamu';
    out.push(el('div', 'ch-msg', msg), el('div', 'ch-hint', 'W/S gas & mundur · A/D belok'));
    const best = bestOf(idOfTrack(t.ctx));
    if (best) out.push(el('div', 'ch-hint', 'Rekor lapmu: ' + best.toFixed(1) + ' dtk'));
    if (seat >= 0) out.push(running ? el('button', '', 'Hentikan balapan', () => ui.act({ a: 'stop' })) : el('button', '', 'Mulai balapan (Spasi)', () => ui.act({ a: 'start' })));
    if (building && !running) out.push(buildBtn(), el('button', '', 'Hapus arena', () => { env.save(ui.open, null); ui.close(); }));
    return out;
  };
  game.camera = (e, t, seat) => {
    const track = trackOf(t.ctx), car = t.s.cars[seat];
    if (!track) return null;
    if (car && t.s.phase !== 'idle') {
      const c = Math.cos(car.a), s = Math.sin(car.a);
      return { pos: [car.x - c * 0.9, 0.62, car.z - s * 0.9], look: [car.x + c * 0.5, 0.08, car.z + s * 0.5] };
    }
    const xs = track.pts.map((q) => q[0]), zs = track.pts.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 3);
    return { pos: [cx, size * 1.1 + 2, cz + size * 0.6 + 1], look: [cx, 0, cz] };
  };

  /* ---------- gambar lintasan ---------- */
  const arenas = new Map(); // id pos -> { group, key, cars, road, curbs, props, rise }
  let rising = null; // arena yang baru saja di-Build naik bertahap
  const mat = (color, extra) => new env.T.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
  function coneModel() {
    const T = env.T, g = new T.Group();
    const a = new T.Mesh(new T.ConeGeometry(0.07, 0.18, 12), mat(0xf97316)); a.position.y = 0.09;
    const b = new T.Mesh(new T.CylinderGeometry(0.038, 0.05, 0.035, 12), mat(0xffffff)); b.position.y = 0.08;
    const c = new T.Mesh(new T.BoxGeometry(0.16, 0.02, 0.16), mat(0xf97316)); c.position.y = 0.01;
    g.add(a, b, c); return g;
  }
  function boostModel() {
    const T = env.T, g = new T.Group(), glow = mat(0xfacc15, { emissive: 0xfacc15, emissiveIntensity: 0.8 });
    const pad = new T.Mesh(new T.CircleGeometry(0.2, 20), mat(0x1f2937)); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.02; g.add(pad);
    for (let i = 0; i < 2; i++) { const m = new T.Mesh(new T.ConeGeometry(0.08, 0.11, 3), glow); m.position.y = 0.035 + i * 0.002; m.rotation.x = -Math.PI / 2; m.scale.z = 0.15; m.position.z = 0.06 - i * 0.1; g.add(m); }
    return g;
  }
  function carModel(color) {
    const T = env.T, g = new T.Group();
    const box = (w, h, d, c, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c, { roughness: 0.4 })); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
    box(0.24, 0.05, 0.13, color, 0, 0.065, 0); box(0.1, 0.045, 0.1, color, -0.02, 0.11, 0); box(0.04, 0.012, 0.11, 0x93c5fd, 0.035, 0.112, 0);
    box(0.035, 0.012, 0.15, 0x111827, -0.115, 0.12, 0);
    for (const x of [-0.08, 0.08]) for (const z of [-0.075, 0.075]) box(0.065, 0.065, 0.03, 0x111827, x, 0.033, z);
    const aerial = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.14, 5), mat(0xd1d5db)); aerial.position.set(-0.08, 0.19, 0); g.add(aerial);
    return g;
  }
  function buildArena(track) {
    const T = env.T, group = new T.Group(), path = track.path, n = path.length;
    group.userData.dyn = true;
    const verts = [], index = [], side = (i) => {
      const a = path[mod(i - 1, n)], b = path[mod(i + 1, n)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    };
    for (let i = 0; i <= n; i++) {
      const q = path[i % n], [nx, nz] = side(i % n);
      verts.push(q[0] + nx * W / 2, 0.016, q[1] + nz * W / 2, q[0] - nx * W / 2, 0.016, q[1] - nz * W / 2);
      if (i < n) { const k = i * 2; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); geo.setIndex(index); geo.computeVertexNormals();
    const road = new T.Mesh(geo, mat(0x3f4451, { side: T.DoubleSide, roughness: 0.95 })); road.receiveShadow = true; group.add(road);

    const every = 2, count = Math.ceil(n / every);
    const curbs = [0xef4444, 0xf8fafc].map((color) => { const m = new T.InstancedMesh(new T.BoxGeometry(SPACING * every, 0.045, 0.06), mat(color), count); m.count = 0; m.frustumCulled = false; group.add(m); return m; });
    const o = new T.Object3D(), used = [0, 0];
    for (let i = 0, k = 0; i < n; i += every, k++) {
      const q = path[i], [nx, nz] = side(i), c = k % 2;
      for (const s of [-1, 1]) {
        o.position.set(q[0] + nx * s * (W / 2 + 0.03), 0.028, q[1] + nz * s * (W / 2 + 0.03)); o.rotation.y = Math.atan2(nx, nz); o.updateMatrix();
        if (used[c] < count) curbs[c].setMatrixAt(used[c]++, o.matrix);
      }
    }

    const props = [];
    const [sx, sz] = path[0], [nx, nz] = side(0), yaw = Math.atan2(-nx, nz);
    const start = new T.Group(); start.position.set(sx, 0, sz); start.rotation.y = -yaw;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) {
      const m = new T.Mesh(new T.BoxGeometry(0.07, 0.004, W / 10), mat((i + j) % 2 ? 0x111827 : 0xffffff)); m.position.set((j - 0.5) * 0.07, 0.019, (i - 4.5) * (W / 10)); start.add(m);
    }
    for (const s of [-1, 1]) { const m = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.6, 8), mat(0xd1d5db)); m.position.set(0, 0.3, s * (W / 2 + 0.08)); start.add(m); }
    const banner = new T.Mesh(new T.BoxGeometry(0.03, 0.09, W + 0.18), mat(0x7c3aed)); banner.position.y = 0.6; start.add(banner);
    group.add(start); props.push(start);
    track.cones.forEach(([x, z]) => { const m = coneModel(); m.position.set(x, 0, z); group.add(m); props.push(m); });
    track.boosts.forEach(([x, z]) => {
      const m = boostModel();
      m.position.set(x, 0, z); m.rotation.y = boostYaw(path, x, z); group.add(m); props.push(m);
    });
    const cars = COLORS.map((c) => { const m = carModel(c); group.add(m); return m; });
    return { group, road, curbs, used, props, cars, total: index.length };
  }
  function reveal(a, k) {
    a.road.geometry.setDrawRange(0, Math.floor((a.total * k) / 6) * 6);
    a.curbs.forEach((m, i) => { m.count = Math.floor(a.used[i] * k); });
    a.props.forEach((p, i) => { const f = clamp((k - (i / a.props.length) * 0.6) / 0.4, 0, 1); p.visible = f > 0; p.position.y = (1 - f) * 1.2; });
    a.cars.forEach((c) => { c.userData.ready = k >= 1; });
  }
  function drop(id) {
    const a = arenas.get(id); if (!a) return;
    env.scene.remove(a.group);
    a.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    arenas.delete(id);
  }
  game.sweep = (seen) => {
    let changed = false;
    for (const id of arenas.keys()) if (!seen.has(id)) { drop(id); changed = true; }
    return changed;
  };
  game.draw = (e, t, dt) => {
    if (!env.scene) return false;
    const key = game.ctxKey(t.ctx), track = trackOf(t.ctx);
    let a = arenas.get(e.id), changed = false;
    if (a && a.key !== key) { drop(e.id); a = null; changed = true; }
    if (!a) {
      if (!track) return changed;
      a = { ...buildArena(track), key, rise: rising === e.id ? 0 : 1, knock: 0 };
      if (rising === e.id) rising = null;
      env.scene.add(a.group); arenas.set(e.id, a); reveal(a, a.rise); changed = true;
    }
    if (a.rise < 1) {
      a.rise = Math.min(1, a.rise + dt / 3); reveal(a, a.rise); changed = true;
      a.knock -= dt;
      if (a.knock <= 0 && window.SFX) { a.knock = 0.22; window.SFX.step(true); }
      if (a.rise >= 1) env.note('Arena balap selesai dibangun');
    }
    a.cars.forEach((m, i) => {
      const car = t.s.cars[i], show = !!car && !!m.userData.ready;
      if (m.visible !== show) { m.visible = show; changed = true; }
      if (!show) return;
      if (Math.abs(m.position.x - car.x) + Math.abs(m.position.z - car.z) + Math.abs(m.rotation.y + car.a) < 1e-4) return;
      m.position.set(car.x, 0.015, car.z); m.rotation.y = -car.a; changed = true;
    });
    return changed;
  };

  /* ---------- membangun arena dari sudut pandang orang pertama ---------- */
  const TOOLS = [['pts', 'Titik lintasan', MAXPTS], ['cones', 'Kerucut', MAXCONES], ['boosts', 'Turbo', MAXBOOSTS]];
  let b = null, hud = null, status = null;
  const builder = {
    get active() { return !!b; },
    start(ent) {
      if (!env.T || env.visiting() || !ent) return;
      builder.stop();
      b = { ent, pts: [], cones: [], boosts: [], tool: 0, order: [], group: new env.T.Group(), at: null, dirty: true };
      b.group.userData.dyn = true;
      b.ghost = new env.T.Mesh(new env.T.TorusGeometry(W / 2, 0.025, 6, 32), mat(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 0.9 }));
      b.ghost.rotation.x = Math.PI / 2; b.marks = new env.T.Group(); b.group.add(b.ghost, b.marks); env.scene.add(b.group);
      if (!hud) {
        hud = document.createElement('div'); hud.className = 'editbar buildbar';
        const add = (tag, cls, txt) => { const n = document.createElement(tag); n.className = cls || ''; n.textContent = txt || ''; hud.append(n); return n; };
        add('b', 'bb-title', 'Bangun arena balap');
        status = add('div', 'bb-status');
        add('div', 'eb-hint', 'Arahkan ke tanah halaman lalu klik. 1 titik lintasan · 2 kerucut · 3 turbo · Backspace urungkan · Enter Build · X batal. Titik pertama jadi garis start.');
        document.body.append(hud);
      }
      hud.classList.add('on'); env.note('Mode bangun arena: jalan di halaman dan klik untuk menaruh titik');
    },
    stop() {
      if (!b) return;
      env.scene.remove(b.group); b.group.traverse((o) => { if (o.isMesh || o.isLine) { o.geometry.dispose(); o.material.dispose(); } });
      b = null; if (hud) hud.classList.remove('on');
    },
    click() {
      if (!b || !b.at) return;
      const [key, name, max] = TOOLS[b.tool], list = b[key], [x, z] = b.at;
      if (!env.canPlace(x, z)) { env.note('Taruh di halaman yang kosong'); return; }
      if (list.length >= max) { env.note(name + ' sudah maksimal'); return; }
      if (key === 'pts' && list.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.8)) { env.note('Terlalu dekat dengan titik lain'); return; }
      list.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100]); b.order.push(key); b.dirty = true;
      if (window.SFX) window.SFX.click();
    },
    undo() { if (b && b.order.length) { b[b.order.pop()].pop(); b.dirty = true; } },
    build() {
      if (!b) return;
      if (b.pts.length < MINPTS) { env.note('Minimal ' + MINPTS + ' titik lintasan'); return; }
      if (pathOf(b.pts).some(([x, z]) => !env.canPlace(x, z))) { env.note('Lintasan menabrak rumah atau benda. Geser titiknya.'); return; }
      const ent = b.ent, track = { pts: b.pts, cones: b.cones, boosts: b.boosts };
      builder.stop(); rising = ent.id; env.save(ent, track);
    },
    // true = tombol sudah dipakai mode bangun arena
    key(e) {
      if (!b) return false;
      const k = e.key.toLowerCase();
      if (k === '1' || k === '2' || k === '3') { b.tool = Number(k) - 1; b.dirty = true; }
      else if (k === 'enter') builder.build();
      else if (k === 'backspace' || k === 'delete') builder.undo();
      else if (k === 'x') builder.stop();
      else return false;
      return true;
    },
    // hasil true bila perlu gambar ulang
    update() {
      if (!b) return false;
      if (!b.ent.g.parent) { builder.stop(); return true; }
      const p = env.player, d = p.pitch < -0.08 ? clamp((p.fy + p.ey) / Math.tan(-p.pitch), 0.6, 14) : 6;
      const at = [p.x - Math.sin(p.yaw) * d, p.z - Math.cos(p.yaw) * d];
      const moved = !b.at || Math.hypot(at[0] - b.at[0], at[1] - b.at[1]) > 0.01;
      if (!moved && !b.dirty) return false;
      b.at = at; b.ghost.position.set(at[0], 0.05, at[1]);
      const ok = env.canPlace(at[0], at[1]);
      b.ghost.material.color.set(ok ? 0x38bdf8 : 0xef4444); b.ghost.material.emissive.set(ok ? 0x38bdf8 : 0xef4444);
      b.ghost.scale.setScalar(b.tool ? 0.4 : 1);
      if (b.dirty) { b.dirty = false; preview(); }
      status.textContent = 'Alat: ' + TOOLS[b.tool][1] + ' · titik ' + b.pts.length + ' · kerucut ' + b.cones.length + ' · turbo ' + b.boosts.length
        + (b.pts.length < MINPTS ? ' · butuh ' + (MINPTS - b.pts.length) + ' titik lagi' : ' · Enter untuk Build');
      return true;
    },
  };
  function preview() {
    const T = env.T;
    b.marks.traverse((o) => { if (o.isMesh || o.isLine) { o.geometry.dispose(); o.material.dispose(); } });
    b.marks.clear();
    b.pts.forEach(([x, z], i) => { const m = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, i ? 0.25 : 0.5, 10), mat(i ? 0x38bdf8 : 0x22c55e)); m.position.set(x, i ? 0.125 : 0.25, z); b.marks.add(m); });
    b.cones.forEach(([x, z]) => { const m = coneModel(); m.position.set(x, 0, z); b.marks.add(m); });
    const path = b.pts.length > 2 ? pathOf(b.pts) : b.pts;
    b.boosts.forEach(([x, z]) => { const m = boostModel(); m.position.set(x, 0, z); m.rotation.y = boostYaw(path, x, z); b.marks.add(m); });
    if (b.pts.length > 1) {
      const geo = new T.BufferGeometry().setFromPoints([...path, path[0]].map(([x, z]) => new T.Vector3(x, 0.06, z)));
      b.marks.add(new T.Line(geo, new T.LineBasicMaterial({ color: 0x7dd3fc })));
    }
  }
  addEventListener('keydown', (e) => {
    if (!b || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    if (e.repeat && e.key === 'Enter') return;
    if (builder.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // tiang pos balap: bendera kotak-kotak dan remote di atas meja kecil
  function buildPost(T) {
    const { box, part } = window.DDPartyApp, g = new T.Group();
    box(T, g, 0.5, 0.05, 0.34, 0x5b3a24, 0, 0.62, 0);
    for (const x of [-0.2, 0.2]) box(T, g, 0.05, 0.6, 0.05, 0x374151, x, 0.3, 0);
    box(T, g, 0.2, 0.05, 0.14, 0x111827, -0.06, 0.67, 0.04);
    for (const x of [-0.1, -0.02]) part(T, g, new T.CylinderGeometry(0.018, 0.018, 0.05, 8), 0xef4444, x, 0.715, 0.04);
    part(T, g, new T.CylinderGeometry(0.018, 0.018, 1.5, 8), 0xd1d5db, 0.2, 0.75, -0.14);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) box(T, g, 0.09, 0.08, 0.012, (i + j) % 2 ? 0x111827 : 0xf8fafc, 0.26 + i * 0.09, 1.44 - j * 0.08, -0.14);
    return g;
  }

  window.DDRc = { ...pure, builder, buildPost, init(next) { env = { ...env, ...next }; } };
})();

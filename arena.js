/* Arena di luar rumah: aturan & simulasi bowling dan paintball (murni, tanpa DOM; dites di tests/arena.test.js). */
(() => {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand() * 0.999999)) * Math.cos(2 * Math.PI * rand());
  const LEVELS = ['mudah', 'sedang', 'sulit'];

  /* ---------- bowling: lintasan pada bidang x (samping) dan z (jarak dari garis lempar) ---------- */
  const LANE = { hw: 0.53, head: 12, gap: 0.305, ballR: 0.109, pinR: 0.06, end: 13.6 };
  const PINS = [];
  for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) PINS.push({ x: (i - r / 2) * LANE.gap, z: LANE.head + r * LANE.gap * 0.866 });
  const STEP = 1 / 240, BALL_M = 6.8, PIN_M = 1.55;

  const cleanShot = (s) => ({
    x: clamp(+s.x || 0, -0.42, 0.42), angle: clamp(+s.angle || 0, -0.09, 0.09),
    power: clamp(+s.power || 0, 0, 1), spin: clamp(+s.spin || 0, -1, 1),
  });

  function createRoll(standing, shot) {
    const s = cleanShot(shot), v = 5.5 + s.power * 4.5;
    return {
      t: 0, acc: 0, done: false, gutter: false, spin: s.spin, hits: 0,
      ball: { x: s.x, z: 0, vx: Math.sin(s.angle) * v, vz: Math.cos(s.angle) * v },
      pins: PINS.map((p, i) => (standing[i] ? { i, x: p.x, z: p.z, x0: p.x, z0: p.z, vx: 0, vz: 0, down: false, dx: 0, dz: 1 } : null)),
    };
  }

  function collide(a, b, ra, rb, ma, mb, e) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = ra + rb;
    if (d >= min || d === 0) return 0;
    const nx = dx / d, nz = dz / d, push = (min - d) / (ma + mb);
    a.x -= nx * push * mb; a.z -= nz * push * mb; b.x += nx * push * ma; b.z += nz * push * ma;
    const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rel >= 0) return 0;
    const j = (-(1 + e) * rel) / (1 / ma + 1 / mb);
    a.vx -= (j * nx) / ma; a.vz -= (j * nz) / ma; b.vx += (j * nx) / mb; b.vz += (j * nz) / mb;
    return -rel;
  }

  function substep(sim) {
    const b = sim.ball, pins = sim.pins;
    sim.t += STEP;
    if (b.z < LANE.end) {
      if (!sim.gutter && b.z > 5 && b.z < LANE.head + 0.5) b.vx += sim.spin * 0.95 * STEP;
      b.x += b.vx * STEP; b.z += b.vz * STEP;
      if (!sim.gutter && Math.abs(b.x) > LANE.hw && b.z < LANE.head - 0.15) { sim.gutter = true; b.x = Math.sign(b.x) * (LANE.hw + 0.09); b.vx = 0; }
    }
    // bola yang sudah melewati lantai pin jatuh ke bak belakang
    const live = !sim.gutter && b.z < LANE.head + 1.1;
    for (const p of pins) {
      if (!p) continue;
      p.x += p.vx * STEP; p.z += p.vz * STEP;
      const v = Math.hypot(p.vx, p.vz);
      if (v > 0) {
        const k = Math.max(0, v - (p.down ? 2.6 : 5) * STEP) / v;
        p.vx *= k; p.vz *= k;
      }
      // pantulan dinding samping (kickback) bisa merobohkan pin lain
      if (Math.abs(p.x) > LANE.hw + 0.12) { p.x = Math.sign(p.x) * (LANE.hw + 0.12); p.vx *= -0.55; }
      if (p.z > LANE.end) { p.z = LANE.end; p.vz = 0; }
    }
    // pin roboh rebah, jadi jangkauan sapuannya lebih lebar
    const R = (p) => (p.down ? LANE.pinR * 1.65 : LANE.pinR);
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i];
      if (!p) continue;
      if (live) sim.hits = Math.max(sim.hits, collide(b, p, LANE.ballR, R(p), BALL_M, PIN_M, 0.75));
      for (let j = i + 1; j < pins.length; j++) if (pins[j]) sim.hits = Math.max(sim.hits, collide(p, pins[j], R(p), R(pins[j]), PIN_M, PIN_M, 0.72));
    }
    let moving = false;
    for (const p of pins) {
      if (!p) continue;
      const v = Math.hypot(p.vx, p.vz);
      if (!p.down && (v > 0.32 || Math.hypot(p.x - p.x0, p.z - p.z0) > 0.045)) { p.down = true; p.dx = p.vx / (v || 1); p.dz = p.vz / (v || 1); }
      if (v > 0.06) moving = true;
    }
    if (sim.t > 9 || (b.z >= LANE.end && !moving)) sim.done = true;
  }

  function stepRoll(sim, dt) {
    sim.acc += Math.min(dt, 0.25);
    while (sim.acc >= STEP && !sim.done) { sim.acc -= STEP; substep(sim); }
    return sim.done;
  }

  function rollOut(standing, shot) {
    const sim = createRoll(standing, shot);
    while (!sim.done) substep(sim);
    return sim;
  }
  const standingAfter = (sim) => sim.pins.map((p) => !!p && !p.down);

  /* ---------- bowling: skor & giliran ---------- */
  const FULL = () => Array(10).fill(true);

  // membagi lemparan satu pemain ke frame; frame terakhir boleh 3 lemparan
  function splitFrames(rolls, n) {
    const frames = [];
    let i = 0;
    for (let f = 0; f < n && i < rolls.length; f++) {
      if (f < n - 1) {
        const len = rolls[i] === 10 ? 1 : 2;
        frames.push(rolls.slice(i, i + len));
        i += len;
      } else frames.push(rolls.slice(i, i + 3));
    }
    return frames;
  }

  function frameDone(frame, f, n) {
    if (!frame) return false;
    if (f < n - 1) return frame[0] === 10 || frame.length === 2;
    return frame.length === 3 || (frame.length === 2 && frame[0] + frame[1] < 10);
  }

  // skor kumulatif per frame; null selama bonus belum diketahui
  function scoreFrames(rolls, n = 10) {
    const out = [];
    let i = 0, total = 0, open = false;
    splitFrames(rolls, n).forEach((fr, f) => {
      let pts = null;
      if (f === n - 1) { if (frameDone(fr, f, n)) pts = fr.reduce((a, b) => a + b, 0); } else if (fr[0] === 10) {
        if (i + 2 < rolls.length) pts = 10 + rolls[i + 1] + rolls[i + 2];
      } else if (fr.length === 2) {
        if (fr[0] + fr[1] < 10) pts = fr[0] + fr[1]; else if (i + 2 < rolls.length) pts = 10 + rolls[i + 2];
      }
      i += fr.length;
      if (pts === null || open) { open = true; out.push(null); } else out.push((total += pts));
    });
    return out;
  }
  const totalScore = (rolls, n) => scoreFrames(rolls, n).reduce((a, v) => (v === null ? a : v), 0);

  function newBowling(players, frames = 10) {
    return { frames, players: players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, rolls: [] })), turn: 0, frame: 0, standing: FULL(), done: false, n: 0 };
  }

  function applyRoll(state, standing) {
    if (state.done) return null;
    const p = state.players[state.turn], down = state.standing.filter((v, i) => v && !standing[i]).length;
    const before = state.standing.filter(Boolean).length;
    p.rolls.push(down);
    state.n++;
    const n = state.frames, frame = splitFrames(p.rolls, n)[state.frame], cleared = down === before;
    const res = { down, strike: cleared && before === 10, spare: cleared && before < 10, gone: false };
    if (!frameDone(frame, state.frame, n)) {
      // rak baru setelah strike/spare (hanya mungkin di frame terakhir)
      state.standing = cleared ? FULL() : standing.slice();
      return res;
    }
    state.standing = FULL();
    res.gone = true;
    if (++state.turn >= state.players.length) { state.turn = 0; if (++state.frame >= n) { state.done = true; state.frame = n - 1; } }
    return res;
  }

  function botShot(standing, level = 'sedang', rand = Math.random) {
    const up = PINS.filter((_, i) => standing[i]);
    const front = up.reduce((a, p) => (p.z < a.z ? p : a), up[0] || PINS[0]);
    const cx = up.reduce((a, p) => a + p.x, 0) / (up.length || 1);
    const full = up.length === 10;
    let best = null;
    for (const spin of full ? [0.35, -0.35, 0] : [0]) {
      for (const tx of full ? [-0.11, -0.08, -0.05, 0.05, 0.08, 0.11] : [cx, front.x, (cx + front.x) / 2, front.x - 0.09, front.x + 0.09]) {
        for (const x of [-0.25, 0, 0.25]) {
          // kompensasi belokan spin agar bola tiba di sekitar tx
          const power = 0.75, v = 5.5 + power * 4.5, hookT = (front.z - 5) / v, drift = 0.5 * spin * 0.95 * hookT * hookT;
          const shot = cleanShot({ x, angle: Math.atan((tx - drift - x) / front.z), power, spin });
          const sim = rollOut(standing, shot);
          const down = up.length - standingAfter(sim).filter(Boolean).length;
          if (!best || down > best.down) best = { shot, down };
        }
        if (best.down === up.length) break;
      }
      if (best.down === up.length) break;
    }
    const err = { mudah: 2.6, sedang: 1.1, sulit: 0.25 }[level] ?? 1.1;
    return cleanShot({
      x: best.shot.x + gauss(rand) * 0.07 * err, angle: best.shot.angle + gauss(rand) * 0.016 * err,
      power: best.shot.power + gauss(rand) * 0.18 * err, spin: best.shot.spin + gauss(rand) * 0.4 * err,
    });
  }

  /* ---------- paintball ---------- */
  const MAP = { hw: 16, hd: 12 };
  const B = (x, z, w, d, h = 1.9) => ({ x, z, w, d, h });
  // simetris supaya kedua tim adil
  const BOXES = [
    B(0, 0, 2.4, 2.4, 2.2), B(0, -8, 5, 0.8), B(0, 8, 5, 0.8),
    ...[-1, 1].flatMap((s) => [
      B(s * 5, -4, 0.8, 4), B(s * 5, 4.6, 3.2, 0.8), B(s * 9.5, 0, 0.8, 5), B(s * 10, -7.5, 3.4, 0.8),
      B(s * 10, 7.5, 1.4, 1.4, 1.1), B(s * 2.8, 2.8, 1.1, 1.1, 0.9), B(s * 2.8, -2.8, 1.1, 1.1, 0.9), B(s * 13, -3, 1.2, 1.2, 1.1),
    ]),
  ];
  const BODY_R = 0.34, EYE = 1.5, MUZZLE = 1.4, HP = 3, AMMO = 15, COOL = 0.24, RELOAD = 1.4, SPEED = 4.2, BALL_V = 32, GRAV = 5;

  const inBox = (b, x, z, r) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r;
  const blocked = (x, z, r = BODY_R) => Math.abs(x) > MAP.hw - r || Math.abs(z) > MAP.hd - r || BOXES.some((b) => inBox(b, x, z, r));

  // geser per sumbu supaya pemain meluncur di sepanjang dinding
  function move(p, dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
    for (let i = 0; i < n; i++) {
      if (!blocked(p.x + dx / n, p.z)) p.x += dx / n;
      if (!blocked(p.x, p.z + dz / n)) p.z += dz / n;
    }
  }

  // irisan ruas dengan kotak (slab test): t terkecil 0..1 beserta normalnya, atau null
  function hitBox(b, a, c) {
    const lo = [b.x - b.w / 2, 0, b.z - b.d / 2], hi = [b.x + b.w / 2, b.h, b.z + b.d / 2];
    let t0 = 0, t1 = 1, axis = -1, sign = 0;
    for (let i = 0; i < 3; i++) {
      const d = c[i] - a[i];
      if (Math.abs(d) < 1e-9) { if (a[i] < lo[i] || a[i] > hi[i]) return null; continue; }
      let n = (lo[i] - a[i]) / d, f = (hi[i] - a[i]) / d, s = -1;
      if (n > f) { [n, f] = [f, n]; s = 1; }
      if (n > t0) { t0 = n; axis = i; sign = s; }
      if (f < t1) t1 = f;
      if (t0 > t1) return null;
    }
    const nrm = [0, 0, 0];
    if (axis < 0) nrm[1] = 1; else nrm[axis] = sign;
    return { t: t0, n: nrm };
  }

  // permukaan pertama yang ditabrak peluru: kotak, lantai, atau pagar arena
  function hitWorld(a, c) {
    let best = null;
    const take = (h) => { if (h && (!best || h.t < best.t)) best = h; };
    for (const b of BOXES) take(hitBox(b, a, c));
    if (c[1] <= 0) take({ t: a[1] / (a[1] - c[1] || 1), n: [0, 1, 0] });
    for (const [i, lim] of [[0, MAP.hw], [2, MAP.hd]]) {
      if (Math.abs(c[i]) > lim) {
        const s = Math.sign(c[i]), n = [0, 0, 0];
        n[i] = -s;
        take({ t: clamp((s * lim - a[i]) / (c[i] - a[i] || 1), 0, 1), n });
      }
    }
    return best;
  }
  const canSee = (a, b) => !BOXES.some((o) => hitBox(o, [a.x, EYE, a.z], [b.x, 1.2, b.z]));

  // jarak ruas peluru ke silinder badan; mengembalikan t atau null
  function hitBody(p, a, c) {
    const dx = c[0] - a[0], dz = c[2] - a[2], fx = a[0] - p.x, fz = a[2] - p.z;
    const A = dx * dx + dz * dz, R = BODY_R + 0.06;
    let t = 0;
    if (A > 1e-9) {
      const Bq = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - R * R, disc = Bq * Bq - 4 * A * C;
      if (disc < 0) return null;
      t = Math.max(0, (-Bq - Math.sqrt(disc)) / (2 * A));
      if (t > 1 || (-Bq + Math.sqrt(disc)) / (2 * A) < 0) return null;
    } else if (Math.hypot(fx, fz) > R) return null;
    const y = a[1] + (c[1] - a[1]) * t;
    return y >= 0 && y <= 1.85 ? t : null;
  }

  const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  /* navigasi bot: BFS pada petak 1 m */
  const GW = MAP.hw * 2, GD = MAP.hd * 2;
  const cellOf = (x, z) => [clamp(Math.floor(x + MAP.hw), 0, GW - 1), clamp(Math.floor(z + MAP.hd), 0, GD - 1)];
  const centre = (i, j) => ({ x: i - MAP.hw + 0.5, z: j - MAP.hd + 0.5 });
  const GRID = [];
  for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) { const c = centre(i, j); GRID.push(blocked(c.x, c.z, 0.42)); }

  function findPath(from, to) {
    const [si, sj] = cellOf(from.x, from.z), [ti, tj] = cellOf(to.x, to.z);
    const start = sj * GW + si, goal = tj * GW + ti, prev = new Int16Array(GW * GD).fill(-1), q = [start];
    prev[start] = start;
    for (let h = 0; h < q.length && prev[goal] < 0; h++) {
      const c = q[h], i = c % GW, j = (c - i) / GW;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const x = i + di, z = j + dj, n = z * GW + x;
        if (x < 0 || z < 0 || x >= GW || z >= GD || prev[n] >= 0 || GRID[n]) continue;
        if (di && dj && (GRID[j * GW + x] || GRID[z * GW + i])) continue;
        prev[n] = c; q.push(n);
      }
    }
    if (prev[goal] < 0) return [];
    const path = [];
    for (let c = goal; c !== start; c = prev[c]) path.unshift(centre(c % GW, Math.floor(c / GW)));
    return path;
  }

  const FFA_SPAWNS = [[-14, -10], [14, 10], [14, -10], [-14, 10], [0, -10.5], [0, 10.5], [-14, 0], [14, 0]];
  const enemies = (m, a, b) => a !== b && (m.mode !== 'tim' || a.team !== b.team);

  function spawn(m, p) {
    const side = p.team ? 1 : -1;
    const spots = m.mode === 'tim' ? [-9, -5, 0, 5, 9].map((z) => [side * 14.2, z]) : FFA_SPAWNS;
    let best = spots[0], bs = -1;
    for (const s of spots) {
      let near = 99;
      for (const o of m.players) if (o !== p && o.dead <= 0 && o.placed) near = Math.min(near, Math.hypot(o.x - s[0], o.z - s[1]) + (enemies(m, p, o) ? 0 : 20));
      const v = Math.min(near, 40) + m.rand() * 2;
      if (v > bs) { bs = v; best = s; }
    }
    Object.assign(p, { x: best[0], z: best[1], yaw: yawTo(-best[0], -best[1]), pitch: 0, hp: HP, dead: 0, shield: 1.5, ammo: AMMO, reload: 0, cool: 0, placed: true, life: (p.life || 0) + 1 });
    p.brain = { seen: 0, strafe: 1, strafeT: 0, path: [], repath: 0, goal: null };
  }

  function newMatch(players, opts = {}) {
    const m = {
      mode: opts.mode === 'bebas' ? 'bebas' : 'tim', level: LEVELS.includes(opts.level) ? opts.level : 'sedang',
      time: opts.time || 180, target: 0, over: false, shots: [], events: [], rand: opts.rand || Math.random, players: [],
    };
    m.target = m.mode === 'tim' ? 25 : 15;
    m.players = players.map((p, i) => ({ id: p.id, name: p.name, bot: !!p.bot, team: m.mode === 'tim' ? i % 2 : i, score: 0, deaths: 0, x: 0, z: 0, walk: 0 }));
    m.players.forEach((p) => spawn(m, p));
    return m;
  }

  const teamScore = (m, team) => m.players.reduce((a, p) => a + (p.team === team ? p.score : 0), 0);
  function winners(m) {
    const by = m.mode === 'tim' ? (p) => teamScore(m, p.team) : (p) => p.score;
    const top = Math.max(...m.players.map(by));
    return m.players.filter((p) => by(p) === top);
  }

  function reload(p) { if (p.dead <= 0 && p.reload <= 0 && p.ammo < AMMO) p.reload = RELOAD; }

  function fire(m, idx, yaw, pitch) {
    const p = m.players[idx];
    if (!p || m.over || p.dead > 0 || p.cool > 0 || p.reload > 0) return false;
    if (p.ammo <= 0) { reload(p); return false; }
    p.ammo--; p.cool = COOL; p.shield = 0;
    const d = dirOf(yaw, pitch), o = [p.x, MUZZLE, p.z];
    m.shots.push({ by: idx, p: o, v: d.map((v) => v * BALL_V), t: 0 });
    m.events.push({ k: 'shot', by: idx, p: o.slice(), d });
    if (!p.ammo) reload(p);
    return true;
  }
  // peluru pemain lain yang diterima klien: hanya untuk digambar, tidak memberi damage
  function addShot(m, by, o, d) { m.shots.push({ by, p: o.slice(), v: d.map((v) => v * BALL_V), t: 0 }); }

  function damage(m, by, to, dmg) {
    const a = m.players[by], b = m.players[to];
    if (!a || !b || b.dead > 0 || b.shield > 0 || !enemies(m, a, b)) return;
    b.hp -= dmg;
    m.events.push({ k: 'hit', by, to });
    if (b.hp > 0) return;
    b.hp = 0; b.dead = 3; b.deaths++; a.score++;
    m.events.push({ k: 'tag', by, to });
    if ((m.mode === 'tim' ? teamScore(m, a.team) : a.score) >= m.target) m.over = true;
  }

  function stepShots(m, dt, auth) {
    for (let i = m.shots.length - 1; i >= 0; i--) {
      const s = m.shots[i], a = s.p.slice();
      s.t += dt;
      s.v[1] -= GRAV * dt;
      for (let k = 0; k < 3; k++) s.p[k] += s.v[k] * dt;
      const wall = hitWorld(a, s.p);
      let who = -1, t = wall ? wall.t : 1.001;
      m.players.forEach((p, j) => {
        if (j === s.by || p.dead > 0 || !m.players[s.by] || !enemies(m, m.players[s.by], p)) return;
        const h = hitBody(p, a, s.p);
        if (h !== null && h < t) { t = h; who = j; }
      });
      if (who >= 0) {
        if (auth) damage(m, s.by, who, a[1] + (s.p[1] - a[1]) * t > 1.42 ? 2 : 1);
        m.shots.splice(i, 1);
      } else if (wall) {
        m.events.push({ k: 'splat', by: s.by, p: a.map((v, k) => v + (s.p[k] - v) * wall.t), n: wall.n });
        m.shots.splice(i, 1);
      } else if (s.t > 2) m.shots.splice(i, 1);
    }
  }

  const BOT = {
    mudah: { react: 0.8, err: 0.085, turn: 3, gap: 0.65 },
    sedang: { react: 0.45, err: 0.045, turn: 5, gap: 0.4 },
    sulit: { react: 0.22, err: 0.018, turn: 8, gap: 0.27 },
  };

  function think(m, i, dt) {
    const p = m.players[i], br = p.brain, k = BOT[m.level];
    let foe = null, far = 24;
    for (const o of m.players) {
      if (!enemies(m, p, o) || o.dead > 0) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < far && canSee(p, o)) { far = d; foe = o; }
    }
    let mx = 0, mz = 0;
    if (foe) {
      br.seen += dt; br.goal = { x: foe.x, z: foe.z }; br.path = [];
      const want = yawTo(foe.x - p.x, foe.z - p.z), off = wrap(want - p.yaw);
      p.yaw += clamp(off, -k.turn * dt, k.turn * dt);
      // bidik sedikit ke atas untuk mengimbangi peluru yang turun
      const air = far / BALL_V;
      p.pitch = Math.atan2(1.15 - MUZZLE + 0.5 * GRAV * air * air, far);
      if (br.seen >= k.react && Math.abs(off) < 0.2 && p.cool <= 0 && fire(m, i, p.yaw + gauss(m.rand) * k.err, p.pitch + gauss(m.rand) * k.err * 0.5)) p.cool = k.gap * (0.8 + m.rand() * 0.6);
      if ((br.strafeT -= dt) <= 0) { br.strafeT = 0.5 + m.rand(); br.strafe = m.rand() < 0.5 ? -1 : 1; }
      const fx = (foe.x - p.x) / (far || 1), fz = (foe.z - p.z) / (far || 1), close = far > 11 ? 1 : far < 4 ? -0.7 : 0;
      mx = -fz * br.strafe * 0.8 + fx * close; mz = fx * br.strafe * 0.8 + fz * close;
    } else {
      br.seen = 0;
      br.repath -= dt;
      if (br.goal && Math.hypot(br.goal.x - p.x, br.goal.z - p.z) < 1.2) br.goal = null;
      if (br.repath <= 0 || !br.goal) {
        br.repath = 1.5;
        if (!br.goal) {
          const foes = m.players.filter((o) => enemies(m, p, o) && o.dead <= 0);
          const o = foes.length && m.rand() < 0.65 ? foes[Math.floor(m.rand() * foes.length)] : null;
          br.goal = o ? { x: o.x, z: o.z } : centre(Math.floor(m.rand() * GW), Math.floor(m.rand() * GD));
        }
        br.path = findPath(p, br.goal);
        if (!br.path.length) br.goal = null;
      }
      while (br.path.length && Math.hypot(br.path[0].x - p.x, br.path[0].z - p.z) < 0.35) br.path.shift();
      const w = br.path[0];
      if (w) {
        mx = w.x - p.x; mz = w.z - p.z;
        p.yaw += clamp(wrap(yawTo(mx, mz) - p.yaw), -6 * dt, 6 * dt);
        p.pitch = 0;
      }
    }
    const len = Math.hypot(mx, mz);
    if (len > 0.01) {
      const v = (foe ? SPEED * 0.65 : SPEED * 0.85) * dt, bx = p.x, bz = p.z;
      move(p, (mx / len) * v, (mz / len) * v);
      if (Math.hypot(p.x - bx, p.z - bz) < v * 0.2) { br.strafe *= -1; br.repath = 0; }
    }
  }

  // auth = pemegang aturan (host / main sendiri): menggerakkan bot, menghitung kena, waktu, dan respawn
  function stepMatch(m, dt, auth = true) {
    if (!m.over) {
      m.players.forEach((p, i) => {
        p.cool = Math.max(0, p.cool - dt); p.shield = Math.max(0, p.shield - dt);
        if (p.reload > 0 && (p.reload -= dt) <= 0) { p.reload = 0; p.ammo = AMMO; }
        if (!auth) return;
        if (p.dead > 0) { if ((p.dead -= dt) <= 0) spawn(m, p); } else if (p.bot) think(m, i, dt);
      });
      if (auth && (m.time -= dt) <= 0) { m.time = 0; m.over = true; }
    }
    stepShots(m, dt, auth);
  }

  const r2 = (v) => Math.round(v * 100) / 100;
  const pack = (m) => ({
    t: r2(m.time), o: m.over ? 1 : 0,
    p: m.players.map((p) => [p.id, r2(p.x), r2(p.z), r2(p.yaw), r2(p.pitch), p.hp, r2(p.dead), r2(p.shield), p.score, p.deaths, p.life]),
  });
  // tamu: posisi dirinya sendiri dipegang lokal, kecuali baru respawn
  function unpack(m, snap, myId) {
    if (!snap || !Array.isArray(snap.p)) return;
    m.time = +snap.t || 0; m.over = !!snap.o;
    const ids = new Set(snap.p.map((a) => a[0]));
    m.players.forEach((p) => { if (!ids.has(p.id)) { p.gone = true; p.dead = 999; } });
    for (const a of snap.p) {
      const p = m.players.find((o) => o.id === a[0]);
      if (!p) continue;
      const [, x, z, yaw, pitch, hp, dead, shield, score, deaths, life] = a;
      if (p.id !== myId) Object.assign(p, { x, z, yaw, pitch });
      else if (life !== p.life) Object.assign(p, { x, z, yaw, pitch, ammo: AMMO, reload: 0 });
      Object.assign(p, { hp, dead, shield, score, deaths, life });
    }
  }

  const api = {
    LEVELS, LANE, PINS, createRoll, stepRoll, rollOut, standingAfter, cleanShot, botShot,
    splitFrames, frameDone, scoreFrames, totalScore, newBowling, applyRoll,
    MAP, BOXES, EYE, HP, AMMO, SPEED, dirOf, blocked, move, hitWorld, canSee, findPath,
    newMatch, stepMatch, fire, addShot, reload, teamScore, winners, pack, unpack,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.DDArenaCore = api;
})();

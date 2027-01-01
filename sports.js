/* Biliar dan tenis meja. Kursi kosong dimainkan komputer; tamu yang membuka meja mengambil alihnya.
   Tuan rumah jadi wasit: tamu mengirim aksi, host menjalankan permainan lalu menyiarkan keadaan lewat relay `rtc`. */
(() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = Number.isFinite;

  /* ---------- biliar (8-ball sederhana), koordinat lokal meja ---------- */
  const B = { hx: 1, hz: 0.5, r: 0.028, pocket: 0.072, max: 3.6, decel: 0.28, head: -0.5 };
  const POCKETS = [[-B.hx, -B.hz], [0, -B.hz], [B.hx, -B.hz], [-B.hx, B.hz], [0, B.hz], [B.hx, B.hz]];
  const ball = (x, z) => ({ x, z, vx: 0, vz: 0, in: false });
  function rack() {
    const balls = [ball(B.head, 0)], order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
    let i = 0;
    for (let row = 0; row < 5; row++) {
      for (let k = 0; k <= row; k++) balls[order[i++]] = ball(0.35 + row * B.r * 1.75, (k - row / 2) * B.r * 2.02);
    }
    return balls;
  }
  const newBilliard = () => ({ balls: rack(), turn: 0, group: [null, null], winner: null, potted: [], msg: '', moving: false });
  const groupOf = (n) => (n > 0 && n < 8 ? 'solid' : n > 8 ? 'stripe' : '');

  function shoot(g, angle, power) {
    if (g.moving || g.winner !== null || !num(angle) || !num(power)) return false;
    const c = g.balls[0], v = 0.35 + clamp(power, 0, 1) * (B.max - 0.35);
    c.vx = Math.cos(angle) * v; c.vz = Math.sin(angle) * v; g.moving = true; g.potted = []; g.msg = '';
    return true;
  }
  // gerakkan bola; nomor yang masuk lubang dicatat di g.potted. Hasil: jumlah benturan antar bola
  function stepBilliard(g, dt) {
    if (!g.moving) return 0;
    let hits = 0;
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, list = g.balls;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < list.length; i++) {
        const a = list[i]; if (a.in) continue;
        a.x += a.vx * h; a.z += a.vz * h;
        if (POCKETS.some(([px, pz]) => Math.hypot(a.x - px, a.z - pz) < B.pocket)) { a.in = true; a.vx = a.vz = 0; g.potted.push(i); continue; }
        if (Math.abs(a.x) > B.hx - B.r) { a.x = Math.sign(a.x) * (B.hx - B.r); a.vx *= -0.8; }
        if (Math.abs(a.z) > B.hz - B.r) { a.z = Math.sign(a.z) * (B.hz - B.r); a.vz *= -0.8; }
        const v = Math.hypot(a.vx, a.vz);
        if (v > 0) { const nv = Math.max(0, v - (B.decel + v * 0.35) * h), k = nv < 0.02 ? 0 : nv / v; a.vx *= k; a.vz *= k; }
      }
      for (let i = 0; i < list.length; i++) {
        const a = list[i]; if (a.in) continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j]; if (b.in) continue;
          const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
          if (d >= B.r * 2 || d < 1e-9) continue;
          const nx = dx / d, nz = dz / d, push = (B.r * 2 - d) / 2;
          a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
          const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          if (rel <= 0) continue;
          const j2 = rel * 0.975;
          a.vx -= nx * j2; a.vz -= nz * j2; b.vx += nx * j2; b.vz += nz * j2; hits++;
        }
      }
    }
    g.moving = list.some((b) => !b.in && (b.vx || b.vz));
    return hits;
  }
  const left = (g, group) => g.balls.filter((b, i) => !b.in && groupOf(i) === group).length;
  // dipanggil sekali setelah semua bola berhenti
  function resolveShot(g) {
    const me = g.turn, foe = 1 - me, scratch = g.potted.includes(0), had = g.group[me];
    const cleared = had && !g.balls.some((b, i) => groupOf(i) === had && (!b.in || g.potted.includes(i)));
    if (g.potted.includes(8)) {
      g.winner = cleared && !scratch ? me : foe;
      g.msg = g.winner === me ? 'Bola 8 masuk!' : 'Bola 8 masuk terlalu cepat';
      return;
    }
    const first = g.potted.find((i) => i > 0);
    if (!had && first !== undefined && !scratch) { g.group[me] = groupOf(first); g.group[foe] = g.group[me] === 'solid' ? 'stripe' : 'solid'; }
    const own = g.potted.some((i) => groupOf(i) === g.group[me]);
    if (scratch) {
      const c = g.balls[0]; c.in = false; c.z = 0; c.x = B.head; c.vx = c.vz = 0;
      while (g.balls.some((b, i) => i && !b.in && Math.hypot(b.x - c.x, b.z - c.z) < B.r * 2)) c.x -= B.r;
      g.msg = 'Bola putih masuk';
    }
    if (scratch || !own) g.turn = foe;
  }
  // apakah jalur lurus a → b bebas dari bola lain
  function clear(balls, a, b, skip) {
    const dx = b.x - a.x, dz = b.z - a.z, len = dx * dx + dz * dz;
    return balls.every((o, i) => {
      if (o.in || skip.includes(i)) return true;
      const t = len ? clamp(((o.x - a.x) * dx + (o.z - a.z) * dz) / len, 0, 1) : 0;
      return Math.hypot(o.x - a.x - dx * t, o.z - a.z - dz * t) >= B.r * 1.9;
    });
  }
  // pukulan komputer: cari pasangan bola-lubang termudah, lalu beri sedikit meleset
  function cpuShot(g, rnd = Math.random) {
    const c = g.balls[0], group = g.group[g.turn];
    let targets = g.balls.map((b, i) => i).filter((i) => i && !g.balls[i].in && (group ? groupOf(i) === group : i !== 8));
    if (!targets.length) targets = [8];
    let best = null;
    targets.forEach((i) => {
      const o = g.balls[i];
      POCKETS.forEach(([px, pz]) => {
        const d2 = Math.hypot(px - o.x, pz - o.z), ux = (px - o.x) / d2, uz = (pz - o.z) / d2;
        const ghost = { x: o.x - ux * B.r * 2, z: o.z - uz * B.r * 2 };
        const d1 = Math.hypot(ghost.x - c.x, ghost.z - c.z), cut = d1 ? ((ghost.x - c.x) * ux + (ghost.z - c.z) * uz) / d1 : 0;
        if (cut < 0.25 || !clear(g.balls, c, ghost, [0, i]) || !clear(g.balls, o, { x: px, z: pz }, [0, i])) return;
        const score = cut * 2 - d1 - d2;
        if (!best || score > best.score) best = { score, angle: Math.atan2(ghost.z - c.z, ghost.x - c.x), power: clamp((d1 + d2) * 0.22 / cut, 0.18, 0.85) };
      });
    });
    const o = g.balls[targets[0]];
    const pick = best || { angle: Math.atan2(o.z - c.z, o.x - c.x), power: 0.55 };
    return { angle: pick.angle + (rnd() - 0.5) * 0.045, power: pick.power };
  }

  /* ---------- tenis meja: kursi 0 di ujung +z, kursi 1 di ujung -z ---------- */
  const P = { hx: 0.76, hz: 1.37, line: 1.32, reach: 0.15, speed: 1.6, max: 3, win: 11, cpu: 0.8 };
  const newPingpong = () => ({ x: 0, z: 0, vx: 0, vz: 0, px: [0, 0], score: [0, 0], server: 0, live: false, winner: null, aim: 0 });
  function serve(g, rnd = Math.random) {
    if (g.live || g.winner !== null) return false;
    const dir = g.server ? 1 : -1;
    g.x = g.px[g.server]; g.z = -dir * P.line; g.vz = dir * P.speed; g.vx = (rnd() - 0.5) * 0.8; g.live = true;
    return true;
  }
  // hasil: 'hit' | 'wall' | 'point' | null
  function stepPingpong(g, dt) {
    if (!g.live) return null;
    let event = null;
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) {
      g.x += g.vx * h; g.z += g.vz * h;
      if (Math.abs(g.x) > P.hx) { g.x = Math.sign(g.x) * P.hx; g.vx *= -1; event = 'wall'; }
      const side = g.z > 0 ? 0 : 1, crossing = Math.abs(g.z) >= P.line && (side === 0 ? g.vz > 0 : g.vz < 0);
      if (crossing && Math.abs(g.z) < P.line + 0.06 && Math.abs(g.x - g.px[side]) <= P.reach) {
        const speed = Math.min(P.max, Math.abs(g.vz) * 1.06);
        g.z = Math.sign(g.z) * P.line; g.vz = -Math.sign(g.vz) * speed; g.vx = clamp((g.x - g.px[side]) / P.reach, -1, 1) * speed * 0.6; event = 'hit';
      } else if (Math.abs(g.z) > P.hz + 0.25) {
        const winner = 1 - side;
        g.score[winner]++; g.live = false; g.vx = g.vz = 0;
        g.server = Math.floor((g.score[0] + g.score[1]) / 2) % 2;
        if (g.score[winner] >= P.win && g.score[winner] - g.score[side] >= 2) g.winner = winner;
        return 'point';
      }
    }
    return event;
  }
  // bet komputer: kejar titik jatuh bola dengan kecepatan terbatas, bidiknya sedikit meleset
  function cpuPaddle(g, side, dt, rnd = Math.random) {
    const coming = g.live && (side === 0 ? g.vz > 0 : g.vz < 0);
    let want = 0;
    if (coming) {
      const t = Math.abs((side === 0 ? P.line : -P.line) - g.z) / Math.abs(g.vz);
      // lipat posisi karena bola memantul di sisi meja
      const w = P.hx * 4, u = (((g.x + g.vx * t + P.hx) % w) + w) % w;
      want = (u > P.hx * 2 ? w - u : u) - P.hx + g.aim;
    } else g.aim = (rnd() - 0.5) * 0.24;
    g.px[side] += clamp(want - g.px[side], -P.cpu * dt, P.cpu * dt);
  }

  /* ---------- kursi ---------- */
  const NEW = { biliar: newBilliard, pingpong: newPingpong };
  const newTable = (type) => ({ type, seats: [null, null], names: ['', ''], g: NEW[type]() });
  function seatOp(t, from, name, op) {
    const at = t.seats.indexOf(from);
    if (op.a === 'sit') {
      const free = t.seats.indexOf(null);
      if (at >= 0 || free < 0) return false;
      t.seats[free] = from; t.names[free] = name; t.g = NEW[t.type](); return true;
    }
    if (op.a === 'leave') { if (at < 0) return false; t.seats[at] = null; t.names[at] = ''; return true; }
    if (at < 0) return false;
    if (op.a === 'reset') { t.g = NEW[t.type](); return true; }
    if (t.type === 'biliar') return op.a === 'shot' && at === t.g.turn && shoot(t.g, op.angle, op.power);
    if (op.a === 'paddle' && num(op.x)) { t.g.px[at] = clamp(op.x, -P.hx, P.hx); return true; }
    return op.a === 'serve' && at === t.g.server && serve(t.g);
  }

  const api = { B, P, POCKETS, newBilliard, groupOf, shoot, stepBilliard, resolveShot, cpuShot, left, newPingpong, serve, stepPingpong, cpuPaddle, newTable, seatOp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;

  /* ---------- model 3D ---------- */
  const TOP = 0.8, PTOP = 0.76;
  const COLORS = [0xf8fafc, 0xfacc15, 0x2563eb, 0xdc2626, 0x7c3aed, 0xf97316, 0x16a34a, 0x7f1d1d, 0x111827];
  function part(T, g, geo, color, x, y, z, extra) {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.6, ...extra }));
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  }
  const dyn = (o) => { o.traverse((m) => { m.userData.dyn = true; m.castShadow = false; }); return o; };
  const box = (T, g, w, h, d, color, x, y, z, extra) => part(T, g, new T.BoxGeometry(w, h, d), color, x, y, z, extra);

  function buildBilliard(T) {
    const g = new T.Group(), wood = 0x5a3a22;
    box(T, g, B.hx * 2 + 0.22, 0.12, B.hz * 2 + 0.22, wood, 0, TOP - B.r - 0.08, 0);
    box(T, g, B.hx * 2, 0.02, B.hz * 2, 0x15803d, 0, TOP - B.r - 0.01, 0, { roughness: 1 });
    for (const s of [-1, 1]) {
      box(T, g, B.hx * 2 + 0.22, 0.06, 0.08, wood, 0, TOP - 0.015, s * (B.hz + 0.07));
      box(T, g, 0.08, 0.06, B.hz * 2 + 0.22, wood, s * (B.hx + 0.07), TOP - 0.015, 0);
      for (const z of [-1, 1]) box(T, g, 0.12, TOP - 0.16, 0.12, wood, s * (B.hx - 0.05), (TOP - 0.16) / 2, z * (B.hz - 0.05));
    }
    POCKETS.forEach(([x, z]) => part(T, g, new T.CylinderGeometry(B.pocket * 0.8, B.pocket * 0.8, 0.004, 20), 0x05070a, x, TOP - B.r + 0.002, z));
    const geo = new T.SphereGeometry(B.r, 16, 12), band = new T.CylinderGeometry(B.r * 0.93, B.r * 0.93, B.r * 0.9, 16, 1, true);
    rack().forEach((b, i) => {
      const m = part(T, g, geo, i > 8 ? COLORS[0] : COLORS[i], b.x, TOP, b.z, { roughness: 0.15 });
      if (i > 8) { const ring = part(T, m, band, COLORS[i - 8], 0, 0, 0, { roughness: 0.15 }); ring.scale.setScalar(1.06); }
      m.name = 'b' + i; dyn(m);
    });
    // stik: pangkal di titik putar, memanjang ke belakang bola putih
    const cue = new T.Group(); cue.name = 'cue'; cue.visible = false;
    part(T, cue, new T.CylinderGeometry(0.008, 0.016, 0.9, 10), 0xd6b077, -0.45, 0, 0).rotation.z = -Math.PI / 2;
    const guide = box(T, cue, 0.4, 0.003, 0.004, 0xffffff, 0.25, 0, 0, { emissive: 0xffffff, emissiveIntensity: 0.8 }); guide.name = 'guide';
    g.add(dyn(cue));
    return g;
  }
  function buildPingpong(T) {
    const g = new T.Group(), white = 0xf8fafc;
    box(T, g, P.hx * 2, 0.04, P.hz * 2, 0x1d4ed8, 0, PTOP - 0.02, 0);
    for (const s of [-1, 1]) {
      box(T, g, 0.02, 0.002, P.hz * 2, white, s * (P.hx - 0.01), PTOP + 0.001, 0);
      box(T, g, P.hx * 2, 0.002, 0.02, white, 0, PTOP + 0.001, s * (P.hz - 0.01));
      for (const z of [-1, 1]) box(T, g, 0.06, PTOP - 0.04, 0.06, 0x1f2937, s * 0.62, (PTOP - 0.04) / 2, z * 1.05);
    }
    box(T, g, 0.006, 0.002, P.hz * 2, white, 0, PTOP + 0.001, 0);
    box(T, g, P.hx * 2 + 0.16, 0.14, 0.01, 0xe2e8f0, 0, PTOP + 0.07, 0, { transparent: true, opacity: 0.55 });
    const b = part(T, g, new T.SphereGeometry(0.025, 14, 10), 0xffb020, 0, PTOP + 0.05, 0, { emissive: 0xffb020, emissiveIntensity: 0.35 });
    b.name = 'ball'; dyn(b);
    [0xdc2626, 0x111827].forEach((color, side) => {
      const bat = new T.Group(); bat.name = 'bat' + side; bat.position.set(0, PTOP + 0.1, side ? -P.line - 0.04 : P.line + 0.04);
      part(T, bat, new T.CylinderGeometry(0.085, 0.085, 0.018, 20), color, 0, 0, 0).rotation.x = Math.PI / 2;
      box(T, bat, 0.028, 0.09, 0.02, 0xd6b077, 0, -0.12, 0);
      g.add(dyn(bat));
    });
    return g;
  }

  /* ---------- keadaan & jaringan ---------- */
  const own = new Map(), theirs = new Map();
  const M = () => window.DDMulti;
  let me = null;
  const role = () => { const x = M(), R = x && x.room; return R && R.kind === 'house' && x.status === 'online' ? (R.own ? 'host' : 'guest') : 'solo'; };
  const store = () => (role() === 'guest' ? theirs : own);
  const myId = () => (role() === 'solo' ? 'me' : me);
  const others = () => (M() ? M().players.map((p) => p.id).filter((id) => id !== me) : []);
  const nameOf = (id) => ((M() && M().players.find((p) => p.id === id)) || {}).name || 'Tamu';
  const send = (to, data) => M().send({ t: 'rtc', to, kind: 'ice', data: { game: 1, k: 'sp', ...data } });
  function table(map, id, type) {
    let t = map.get(id);
    if (!t || t.type !== type) { if (map.size > 100) map.clear(); map.set(id, (t = newTable(type))); }
    return t;
  }
  const pack = (id, t) => ({ id, type: t.type, seats: t.seats, names: t.names, g: t.g });
  const broadcast = (id, t, extra) => { if (role() === 'host') others().forEach((to) => send(to, { ...pack(id, t), ...extra })); };

  function hostOp(id, type, from, op) {
    const t = table(own, id, type), name = from === 'me' ? 'Kamu' : nameOf(from);
    const ok = !!op && seatOp(t, from, name, op);
    if (!ok) { if (role() === 'host' && from !== me) send(from, pack(id, t)); return; }
    if (op.a === 'paddle') { t.dirty = true; return; }
    if (op.a === 'shot') { sound('cue', op.power); broadcast(id, t, { shot: 1 }); } else broadcast(id, t);
    panelSig = '';
  }
  function act(op) {
    if (!openId) return;
    if (role() === 'guest') others().forEach((to) => send(to, { id: openId, type: openType, op }));
    else hostOp(openId, openType, myId(), op);
  }

  const validBilliard = (g) => g && Array.isArray(g.balls) && g.balls.length === 16 && g.balls.every((b) => b && [b.x, b.z, b.vx, b.vz].every(num));
  const validPingpong = (g) => g && [g.x, g.z, g.vx, g.vz].every(num) && Array.isArray(g.px) && g.px.every(num) && Array.isArray(g.score);
  function rtc(msg) {
    const d = msg.data, r = role();
    if (typeof d.id !== 'string' || d.id.length > 40 || !Object.hasOwn(NEW, d.type)) return;
    if (d.op) { if (r === 'host') hostOp(d.id, d.type, msg.from, d.op); return; }
    if (r !== 'guest' || !Array.isArray(d.seats) || !(d.type === 'biliar' ? validBilliard : validPingpong)(d.g)) return;
    const t = table(theirs, d.id, d.type), at = d.seats.indexOf(me);
    t.seats = [d.seats[0], d.seats[1]]; t.names = [String((d.names || [])[0] || ''), String((d.names || [])[1] || '')];
    if (d.type === 'biliar') {
      // hasil akhir ditahan sampai animasi lokal selesai
      if (t.g.moving && !d.g.moving && !d.shot) t.pending = d.g; else { t.g = d.g; t.pending = null; if (d.shot) sound('cue'); }
    } else {
      const mine = at >= 0 ? t.g.px[at] : null;
      if (d.g.score[0] + d.g.score[1] > t.g.score[0] + t.g.score[1]) sound('ding');
      else if (d.g.vz * t.g.vz < 0) sound('paddle');
      t.g = d.g; if (mine !== null) t.g.px[at] = mine;
    }
    panelSig = '';
  }
  function joined(id) { close(); me = id; theirs.clear(); own.forEach((t) => { t.seats = [null, null]; t.names = ['', '']; t.g = NEW[t.type](); }); }
  function add(id) { if (role() === 'host') own.forEach((t, k) => send(id, pack(k, t))); }
  function leave(id) {
    if (role() !== 'host') return;
    own.forEach((t, k) => { if (seatOp(t, id, '', { a: 'leave' })) broadcast(k, t); });
    panelSig = '';
  }

  const sound = (name, k) => { const S = window.SFX; if (S && S.play) S.play(name, k); };

  /* ---------- sesi bermain ---------- */
  let openId = null, openType = '', openEnt = null;
  let aim = 0, charge = -1, cpuWait = 0, sendT = 0, sentX = 0, soundT = 0;
  let panel = null, panelSig = '', bar = null, msgEl = null;
  const el = (tag, cls, txt, fn) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; if (fn) n.addEventListener('click', () => { n.blur(); fn(); }); return n; };
  const current = () => table(store(), openId, openType);
  const mySeat = (t) => t.seats.indexOf(myId());
  const held = new Set();

  function open(id, ent) {
    close();
    openId = id; openEnt = ent; openType = ent.type; charge = -1; aim = 0; panelSig = ''; held.clear();
    if (!panel) {
      panel = el('div', 'chess sport'); msgEl = el('div', 'ch-msg'); bar = el('i');
      document.body.append(panel);
    }
    panel.classList.add('on');
    // sisa kursi dari sesi online tidak boleh mengunci meja saat sudah offline
    if (role() === 'solo') current().seats.forEach((s, i) => { if (s !== null && s !== 'me') current().seats[i] = null; });
    if (mySeat(current()) < 0) act({ a: 'sit' });
  }
  function close() {
    if (!openId) return;
    act({ a: 'leave' });
    openId = openEnt = null; openType = ''; charge = -1; held.clear();
    if (panel) panel.classList.remove('on');
  }

  const seatName = (t, i) => (t.seats[i] === null ? 'Komputer' : t.seats[i] === myId() ? 'Kamu' : t.names[i] || 'Tamu');
  function statusText(t) {
    const g = t.g, seat = mySeat(t);
    if (g.winner !== null) return (g.msg ? g.msg + ' · ' : '') + seatName(t, g.winner) + ' menang!';
    if (openType === 'pingpong') return g.live ? 'Rally!' : g.server === seat ? 'Giliranmu servis (klik / spasi)' : seatName(t, g.server) + ' bersiap servis';
    const turn = g.turn === seat ? 'Giliranmu: arahkan, tahan, lalu lepas' : 'Giliran ' + seatName(t, g.turn);
    return g.msg ? g.msg + ' · ' + turn : turn;
  }
  function renderPanel(t) {
    const g = t.g;
    const rows = [0, 1].map((i) => {
      let detail = '';
      if (openType === 'pingpong') detail = String(g.score[i]);
      else if (g.group[i]) detail = (g.group[i] === 'solid' ? 'polos' : 'setrip') + ' · sisa ' + left(g, g.group[i]);
      return [seatName(t, i), detail, openType === 'pingpong' ? g.server === i : g.turn === i];
    });
    const status = statusText(t), sig = JSON.stringify([openType, rows, status]);
    if (sig === panelSig) return;
    panelSig = sig;
    const card = el('div', 'ch-card'), head = el('div', 'ch-head');
    head.append(el('b', '', openType === 'biliar' ? 'Biliar' : 'Tenis meja'), el('button', '', 'Tutup (Esc)', close));
    card.append(head, ...rows.map(([name, detail, turn]) => {
      const row = el('div', 'ch-player' + (turn && g.winner === null ? ' turn' : ''));
      row.append(el('span', '', name), el('b', '', detail)); return row;
    }));
    msgEl.textContent = status;
    card.append(msgEl);
    if (openType === 'biliar') { const power = el('div', 'sp-power'); power.append(bar); card.append(power); }
    else card.append(el('div', 'ch-hint', 'Gerakkan mouse atau A/D · pertama ke ' + P.win));
    if (mySeat(t) >= 0) card.append(el('button', 'ch-reset', 'Ulang permainan', () => act({ a: 'reset' })));
    panel.replaceChildren(card);
  }

  // titik sinar pada permukaan meja, dalam koordinat lokal meja
  function onTable(ray) {
    const T = window.THREE, g = openEnt.g;
    g.updateMatrixWorld(true);
    const y = g.position.y + (openType === 'biliar' ? TOP : PTOP);
    const hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), new T.Vector3());
    return hit ? g.worldToLocal(hit) : null;
  }
  function movePaddle(x) {
    const t = current(), seat = mySeat(t);
    if (seat >= 0) t.g.px[seat] = clamp(x, -P.hx, P.hx);
  }
  function pointer(type, ray) {
    if (!openId) return;
    const t = current(), g = t.g, seat = mySeat(t), at = onTable(ray);
    if (seat < 0) return;
    if (openType === 'pingpong') {
      if (at) movePaddle(at.x);
      if (type === 'down' && !g.live) act({ a: 'serve' });
      return;
    }
    if (at) aim = Math.atan2(at.z - g.balls[0].z, at.x - g.balls[0].x);
    if (type === 'down' && !g.moving && g.turn === seat && g.winner === null) charge = 0;
    else if (type === 'up' && charge >= 0) {
      act({ a: 'shot', angle: aim, power: power() }); charge = -1;
    }
  }
  // kekuatan naik turun selama tombol ditahan
  const power = () => (charge < 0 ? 0 : 1 - Math.abs(((charge / 1.1) % 2) - 1));

  const TYPING = /^(INPUT|SELECT|TEXTAREA)$/;
  addEventListener('keydown', (e) => {
    if (!openId || TYPING.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); return; }
    if (openType !== 'pingpong') return;
    if (k === ' ') { e.preventDefault(); if (!e.repeat) act({ a: 'serve' }); }
    else if (['a', 'd', 'arrowleft', 'arrowright'].includes(k)) { e.preventDefault(); held.add(k); }
  }, true);
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()), true);
  addEventListener('blur', () => { held.clear(); charge = -1; });

  function view() {
    if (!openId || !openEnt) return null;
    const g = openEnt.g, far = openType === 'pingpong' && mySeat(current()) === 1 ? -1 : 1;
    g.updateMatrixWorld(true);
    const at = (x, y, z) => g.localToWorld(new window.THREE.Vector3(x, y, z)).toArray();
    return openType === 'biliar'
      ? { pos: at(0, TOP + 1.9, 0.9), look: at(0, TOP, 0.06) }
      : { pos: at(0, PTOP + 1.25, far * 2.55), look: at(0, PTOP - 0.1, far * 0.1) };
  }

  /* ---------- tiap frame ---------- */
  function simulate(id, t, dt, guest) {
    const g = t.g, humans = t.seats.some((s) => s !== null);
    if (t.type === 'biliar') {
      if (g.moving) {
        const sunk = g.potted.length;
        if (stepBilliard(g, dt) && soundT <= 0) { soundT = 0.05; sound('clack', Math.hypot(g.balls[0].vx, g.balls[0].vz) / B.max); }
        if (g.potted.length > sunk) sound('pocket');
        if (!g.moving && !guest) { resolveShot(g); broadcast(id, t); }
      } else if (guest) {
        if (t.pending) { t.g = t.pending; t.pending = null; }
      } else if (humans && g.winner === null && t.seats[g.turn] === null) {
        t.cpuWait = (t.cpuWait || 0) + dt;
        if (t.cpuWait > 1.2) { t.cpuWait = 0; const s = cpuShot(g); shoot(g, s.angle, s.power); sound('cue', s.power); broadcast(id, t, { shot: 1 }); }
      }
      return;
    }
    if (guest) { // perkiraan di antara dua kiriman host
      if (g.live) { g.x = clamp(g.x + g.vx * dt, -P.hx, P.hx); g.z = clamp(g.z + g.vz * dt, -P.hz - 0.2, P.hz + 0.2); }
      return;
    }
    if (!humans) return;
    [0, 1].forEach((side) => { if (t.seats[side] === null) cpuPaddle(g, side, dt); });
    if (!g.live && g.winner === null && t.seats[g.server] === null) {
      t.cpuWait = (t.cpuWait || 0) + dt;
      if (t.cpuWait > 1.2) { t.cpuWait = 0; serve(g); t.dirty = true; }
    }
    const event = stepPingpong(g, dt);
    if (event) { sound(event === 'point' ? 'ding' : event === 'hit' ? 'paddle' : 'table'); t.dirty = true; }
  }

  function draw(e, t) {
    const g = t.g, obj = e.g;
    if (t.type === 'biliar') {
      let changed = false;
      g.balls.forEach((b, i) => {
        const m = obj.getObjectByName('b' + i); if (!m) return;
        if (m.visible === !b.in && Math.abs(m.position.x - b.x) + Math.abs(m.position.z - b.z) < 1e-5) return;
        m.visible = !b.in; m.position.x = b.x; m.position.z = b.z; changed = true;
      });
      const cue = obj.getObjectByName('cue');
      if (cue) {
        const show = e.id === openId && !g.moving && g.winner === null && g.turn === mySeat(t);
        if (cue.visible !== show) changed = true;
        cue.visible = show;
        if (show) {
          const c = g.balls[0], back = B.r + 0.02 + power() * 0.2, x = c.x - Math.cos(aim) * back, z = c.z - Math.sin(aim) * back;
          if (Math.abs(cue.position.x - x) + Math.abs(cue.position.z - z) + Math.abs(cue.rotation.y + aim) > 1e-4) changed = true;
          cue.position.set(x, TOP, z); cue.rotation.y = -aim;
          const guide = cue.getObjectByName('guide'); if (guide) guide.position.x = back + 0.24;
        }
      }
      return changed;
    }
    const b = obj.getObjectByName('ball'), bats = [obj.getObjectByName('bat0'), obj.getObjectByName('bat1')];
    let changed = false;
    if (b) {
      // lengkungan pantulan hanya tampilan: memantul sekali di sisi penerima
      const toward = g.vz >= 0 ? 1 : -1, u = clamp((g.z * toward + P.line) / (P.line * 2), 0, 1);
      if (g.live && e.bounceU < 0.72 && u >= 0.72) sound('table');
      e.bounceU = u;
      const y = g.live ? PTOP + 0.025 + (u < 0.72 ? Math.sin((u / 0.72) * Math.PI) * 0.22 + (1 - u / 0.72) * 0.08 : Math.sin(((u - 0.72) / 0.28) * Math.PI / 2) * 0.12) : PTOP + 0.05;
      const x = g.live ? g.x : g.px[g.server], z = g.live ? g.z : (g.server ? -1 : 1) * (P.line - 0.05);
      if (Math.abs(b.position.x - x) + Math.abs(b.position.z - z) + Math.abs(b.position.y - y) > 1e-4) { b.position.set(x, y, z); changed = true; }
    }
    bats.forEach((bat, side) => { if (bat && Math.abs(bat.position.x - g.px[side]) > 1e-4) { bat.position.x = g.px[side]; changed = true; } });
    return changed;
  }

  // hasil true bila perlu gambar ulang
  function update(dt, ents) {
    let redraw = false, found = false;
    const r = role(), guest = r === 'guest', map = store(), dtc = Math.min(dt, 0.05);
    soundT -= dt;
    if (openId) {
      if (openType === 'biliar' && charge >= 0) { charge += dt; if (bar) bar.style.width = Math.round(power() * 100) + '%'; }
      else if (bar) bar.style.width = '0';
      if (openType === 'pingpong' && held.size) {
        const t = current(), seat = mySeat(t), dir = (held.has('d') || held.has('arrowright') ? 1 : 0) - (held.has('a') || held.has('arrowleft') ? 1 : 0);
        if (seat >= 0) movePaddle(t.g.px[seat] + dir * (seat ? -1 : 1) * 1.3 * dtc);
      }
    }
    sendT += dt;
    const guests = r === 'host' ? others() : [], due = sendT >= Math.max(1 / 15, guests.length / 24);
    ents.forEach((e) => {
      if (!NEW[e.type]) return;
      if (e.id === openId) found = true;
      const t = table(map, e.id, e.type);
      simulate(e.id, t, dtc, guest);
      if (draw(e, t)) redraw = true;
      const winner = t.g.winner;
      if (t.lastWinner === null && winner !== null) sound(mySeat(t) >= 0 && winner !== mySeat(t) ? 'lose' : 'win');
      t.lastWinner = winner;
      if (due && t.dirty && guests.length) { broadcast(e.id, t); t.dirty = false; sendT = 0; }
    });
    if (openId) {
      if (!found) close();
      else {
        const t = current(), seat = mySeat(t);
        if (guest && due && openType === 'pingpong' && seat >= 0 && Math.abs(t.g.px[seat] - sentX) > 0.004) {
          sentX = t.g.px[seat]; sendT = 0; act({ a: 'paddle', x: sentX });
        }
        renderPanel(t);
      }
    }
    return redraw;
  }

  window.DDSports = Object.assign(api, { buildBilliard, buildPingpong, open, close, view, pointer, update, rtc, joined, add, leave });
  Object.defineProperty(window.DDSports, 'isOpen', { get: () => !!openId });
})();

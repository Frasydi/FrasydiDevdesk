/* Tampilan dan sesi permainan party.js (juga balapan rc.js): model 3D, HUD, kontrol, dan jaringan.
   Tuan rumah jadi wasit; tamu mengirim aksi lalu menerima keadaan (hanya yang boleh ia lihat) lewat relay `rtc`. */
(() => {
  const P = window.DDParty, { C, CORNERS, GAMES } = P;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- model ---------- */
  function part(T, g, geo, color, x, y, z, extra) {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.6, ...extra }));
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  }
  const box = (T, g, w, h, d, color, x, y, z, extra) => part(T, g, new T.BoxGeometry(w, h, d), color, x, y, z, extra);
  const dyn = (o) => { o.traverse((m) => { m.userData.dyn = true; m.castShadow = false; }); return o; };
  function canvasMap(T, w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  // bidang bergambar; ownMap membuat teksturnya ikut dibuang saat perabot dihapus
  function face(T, g, w, d, map, y) {
    const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ map, roughness: 0.7 }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; m.userData.ownMap = true; g.add(m); return m;
  }
  const legs = (T, g, x, z, h, color) => [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => box(T, g, 0.06, h, 0.06, color, sx * x, h / 2, sz * z)));

  const CY = 0.72;
  function buildCarrom(T) {
    const g = new T.Group(), wood = 0x5a3a22;
    box(T, g, C.h * 2 + 0.14, 0.04, C.h * 2 + 0.14, wood, 0, CY - 0.03, 0);
    face(T, g, C.h * 2, C.h * 2, canvasMap(T, 512, 512, (c) => {
      const k = 512 / (C.h * 2), at = (v) => 256 + v * k;
      c.fillStyle = '#e8c98e'; c.fillRect(0, 0, 512, 512);
      c.strokeStyle = '#7c2d12'; c.lineWidth = 3;
      for (const s of [-1, 1]) {
        c.strokeRect(at(-C.slide), at(s * C.base) - 12, C.slide * 2 * k, 24);
        c.strokeRect(at(s * C.base) - 12, at(-C.slide), 24, C.slide * 2 * k);
      }
      c.beginPath(); c.arc(256, 256, 0.1 * k, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#1c1917'; CORNERS.forEach(([x, z]) => { c.beginPath(); c.arc(at(x), at(z), C.pocket * k * 0.75, 0, Math.PI * 2); c.fill(); });
    }), CY - 0.008);
    for (const s of [-1, 1]) {
      box(T, g, C.h * 2 + 0.14, 0.04, 0.07, wood, 0, CY, s * (C.h + 0.035));
      box(T, g, 0.07, 0.04, C.h * 2, wood, s * (C.h + 0.035), CY, 0);
    }
    legs(T, g, C.h - 0.02, C.h - 0.02, CY - 0.05, wood);
    const color = { w: 0xfdf6e3, b: 0x1c1917, q: 0xdc2626, s: 0x38bdf8 };
    P.carromSetup().discs.forEach((d, i) => {
      const r = d.k === 's' ? C.sr : C.r, m = part(T, g, new T.CylinderGeometry(r, r, 0.012, 18), color[d.k], d.x, CY, d.z, { roughness: 0.3 });
      m.name = 'd' + i; dyn(m);
    });
    const guide = new T.Group(); guide.name = 'guide'; guide.visible = false;
    box(T, guide, 0.22, 0.002, 0.004, 0xffffff, 0.14, 0, 0, { emissive: 0xffffff, emissiveIntensity: 0.8 });
    g.add(dyn(guide));
    return g;
  }

  const TOKENS = ['#dc2626', '#2563eb', '#16a34a', '#f59e0b'];
  const SQ = 0.08;
  // kotak 1 di kiri bawah, baris berikutnya berbalik arah
  function squareXZ(n) {
    const i = Math.max(1, n) - 1, row = Math.floor(i / 10), col = row % 2 ? 9 - (i % 10) : i % 10;
    return [(col - 4.5) * SQ, (4.5 - row) * SQ];
  }
  function buildLadder(T) {
    const g = new T.Group(), wood = 0x7c4a2a;
    box(T, g, 0.9, 0.05, 0.9, wood, 0, 0.5, 0);
    legs(T, g, 0.38, 0.38, 0.48, wood);
    // warna diredam: papan pucat terlalu silau saat bloom menyala di grafik tinggi
    const board = face(T, g, SQ * 10, SQ * 10, canvasMap(T, 640, 640, (c) => {
      const at = (n) => squareXZ(n).map((v) => 320 + v * (640 / (SQ * 10)));
      for (let n = 1; n <= 100; n++) {
        const [x, y] = at(n);
        c.fillStyle = (n + Math.floor((n - 1) / 10)) % 2 ? '#c9b47e' : '#7fa6bd'; c.fillRect(x - 32, y - 32, 64, 64);
        c.fillStyle = '#172033'; c.font = '600 18px sans-serif'; c.fillText(String(n), x - 28, y - 14);
      }
      c.lineCap = 'round';
      Object.entries(P.JUMPS).forEach(([from, to]) => {
        const [x1, y1] = at(Number(from)), [x2, y2] = at(to), a = Math.atan2(y2 - y1, x2 - x1), ox = -Math.sin(a) * 11, oy = Math.cos(a) * 11;
        if (to > Number(from)) {
          c.strokeStyle = '#92400e'; c.lineWidth = 6;
          for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x1 + ox * s, y1 + oy * s); c.lineTo(x2 + ox * s, y2 + oy * s); c.stroke(); }
          for (let t = 0.1; t < 1; t += 0.12) { const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x - ox, y - oy); c.stroke(); }
        } else {
          c.strokeStyle = '#16a34a'; c.lineWidth = 12; c.beginPath(); c.moveTo(x1, y1);
          c.bezierCurveTo(x1 + ox * 5, y1 + (y2 - y1) * 0.3, x2 - ox * 5, y1 + (y2 - y1) * 0.7, x2, y2); c.stroke();
          c.fillStyle = '#15803d'; c.beginPath(); c.arc(x1, y1, 12, 0, Math.PI * 2); c.fill();
        }
      });
    }), 0.527);
    board.material.color.setHex(0xb4b4b4); board.material.roughness = 1;
    TOKENS.forEach((color, i) => { const m = part(T, g, new T.ConeGeometry(0.022, 0.06, 12), color, -0.43, 0.56, 0.3 - i * 0.09); m.name = 'p' + i; dyn(m); });
    const die = new T.Mesh(new T.BoxGeometry(DIE, DIE, DIE), P.DIE_FACES.map((n) => new T.MeshStandardMaterial({ roughness: 0.9, color: 0xb4b4b4, map: pips(T, n) })));
    die.position.set(...DIE_REST); die.name = 'die'; die.userData.ownMap = true; g.add(dyn(die));
    return g;
  }
  const DIE = 0.075, DIE_REST = [0.43, 0.563, 0], ROLL = P.LADDER_TIME.roll, SHOW = 0.6;
  const PIPS = [[[1, 1]], [[0, 0], [2, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 0], [0, 2], [2, 2]], [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]]];
  const pips = (T, n) => canvasMap(T, 64, 64, (c) => {
    c.fillStyle = '#e7e2d3'; c.fillRect(0, 0, 64, 64);
    c.fillStyle = n === 1 ? '#b91c1c' : '#111827';
    PIPS[n - 1].forEach(([x, y]) => { c.beginPath(); c.arc(16 + x * 16, 16 + y * 16, n === 1 ? 9 : 6, 0, Math.PI * 2); c.fill(); });
  });
  const rolling = (e) => !!e.dice && e.dice.t < ROLL;

  // dadu dilempar ke tengah papan, memantul, diam sebentar, lalu digeser ke pinggir
  function rollDie(T, e, s, dt) {
    const die = e.g.getObjectByName('die');
    if (!die) return false;
    if (e.rolls !== s.rolls) {
      // papan yang baru dibuka tidak memutar ulang lemparan lama
      e.dice = e.rolls === undefined || !s.rolls ? { t: ROLL + SHOW + 1 } : { t: 0, spin: s.rolls * 2.4 };
      e.rolls = s.rolls;
      const [x, z] = P.dieUp(s.die || 1);
      die.userData.end = new T.Quaternion().setFromEuler(new T.Euler(x, 0, z));
      if (!e.dice.spin) { die.position.set(...DIE_REST); die.quaternion.copy(die.userData.end); return true; }
      sound('dice');
    }
    const d = e.dice;
    if (!d || !d.spin || d.t > ROLL + SHOW + 0.4) return false;
    const was = d.t; d.t += dt;
    const k = Math.min(1, d.t / ROLL), left = 1 - k;
    [[0.2, 1], [0.6, 0.5]].forEach(([at, force]) => { if (was < at * ROLL && d.t >= at * ROLL) sound('dicehit', force); });
    if (was < ROLL && d.t >= ROLL) sound('dicehit', 0.2);
    const slide = clamp((d.t - ROLL - SHOW) / 0.4, 0, 1);
    die.position.set(
      (0.4 * left * left) * (1 - slide) + DIE_REST[0] * slide,
      DIE_REST[1] + Math.abs(Math.cos(k * Math.PI * 2.5)) * 0.3 * left * (1 - slide),
      0.3 * left * left * (1 - slide));
    die.quaternion.setFromEuler(new T.Euler(left * left * 17 + 0, left * left * d.spin, left * left * 13)).multiply(die.userData.end);
    return true;
  }

  // posisi bidak i di kotak n; 0 = belum masuk papan
  function spot(n, i) {
    if (!n) return [-0.43, 0.3 - i * 0.09];
    const [x, z] = squareXZ(n);
    return [x + ((i % 2) - 0.5) * 0.03, z + (Math.floor(i / 2) - 0.5) * 0.03];
  }
  const busy = (e) => rolling(e) || !!e.walk;
  // lemparan baru: bidak akan berjalan kotak demi kotak setelah dadu mendarat
  function planWalk(e, s) {
    if (e.walked === s.rolls) return;
    const old = e.walked === undefined || !s.rolls || !s.last;
    e.walked = s.rolls;
    if (old) { e.walk = null; return; }
    const { seat, from, die } = s.last;
    e.walk = { seat, squares: [from, ...P.ladderPath(from, die)], to: s.pos[seat], t: 0, i: 0, at: from };
  }
  // titik di sepanjang badan ular, sama dengan kurva yang digambar di papan (px kanvas -> meter)
  function slither(a, b, u) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), bend = 55 * (SQ * 10 / 640), ox = -Math.sin(ang) * bend, dz = b[1] - a[1];
    const v = 1 - u, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
    const xs = [a[0], a[0] + ox, b[0] - ox, b[0]], zs = [a[1], a[1] + dz * 0.3, a[1] + dz * 0.7, b[1]];
    return [k.reduce((sum, w, i) => sum + w * xs[i], 0), k.reduce((sum, w, i) => sum + w * zs[i], 0)];
  }
  function walkToken(e, m, dt) {
    const w = e.walk, { step, jump } = P.LADDER_TIME, steps = w.squares.length - 1, landed = w.squares[steps];
    const was = w.t; w.t += dt;
    const i = Math.min(steps, Math.floor(w.t / step));
    if (i > w.i) { w.i = i; w.at = w.squares[i]; sound('hop'); }
    let x, z, y = 0.56;
    if (w.t < steps * step) {
      const u = w.t / step - i, a = spot(w.squares[i], w.seat), b = spot(w.squares[i + 1], w.seat);
      x = a[0] + (b[0] - a[0]) * u; z = a[1] + (b[1] - a[1]) * u; y += Math.sin(Math.PI * u) * 0.05;
    } else if (w.to !== landed && w.t < steps * step + jump) {
      if (was < steps * step) sound(w.to > landed ? 'ladder' : 'snake');
      const u = (w.t - steps * step) / jump, a = spot(landed, w.seat), b = spot(w.to, w.seat);
      [x, z] = w.to > landed ? [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u] : slither(a, b, u);
      y += 0.012;
    } else {
      [x, z] = spot(w.to, w.seat);
      e.walk = null;
    }
    m.position.set(x, y, z);
  }

  const HEX = { r: '#dc2626', y: '#ca8a04', g: '#16a34a', b: '#2563eb', w: '#111827' };
  const LABEL = { skip: '⊘', rev: '⇄', wild: '★' };
  const label = (v) => (Object.hasOwn(LABEL, v) ? LABEL[v] : v);
  const SEATS = [[0, 0.36], [-0.36, 0], [0, -0.36], [0.36, 0]];
  function drawCard(c, card, color) {
    c.fillStyle = '#f8fafc'; c.fillRect(0, 0, 128, 192);
    c.fillStyle = HEX[card.c === 'w' && color ? color : card.c] || HEX.w; c.fillRect(8, 8, 112, 176);
    c.fillStyle = '#fff'; c.font = '800 64px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label(card.v), 64, 98);
  }
  function buildCards(T) {
    const g = new T.Group(), wood = 0x4a2f1c;
    part(T, g, new T.CylinderGeometry(0.55, 0.55, 0.05, 40), wood, 0, 0.72, 0);
    part(T, g, new T.CylinderGeometry(0.5, 0.5, 0.008, 40), 0x166534, 0, 0.748, 0, { roughness: 1 });
    part(T, g, new T.CylinderGeometry(0.06, 0.09, 0.7, 12), wood, 0, 0.35, 0);
    part(T, g, new T.CylinderGeometry(0.28, 0.3, 0.04, 24), wood, 0, 0.02, 0);
    const top = face(T, g, 0.12, 0.18, canvasMap(T, 128, 192, (c) => drawCard(c, { c: 'w', v: 'wild' })), 0.756); top.name = 'top'; dyn(top);
    const deck = box(T, g, 0.12, 0.03, 0.18, 0x1e293b, -0.17, 0.77, 0); dyn(deck);
    // kartu yang sedang terbang (tersembunyi saat diam)
    const fly = face(T, g, 0.12, 0.18, canvasMap(T, 128, 192, (c) => drawCard(c, { c: 'w', v: 'wild' })), 0.79); fly.name = 'flyface'; fly.visible = false; dyn(fly);
    for (let i = 0; i < 4; i++) { const m = box(T, g, 0.085, 0.004, 0.125, 0x7f1d1d, 0, 0.8, 0); m.name = 'fly' + i; m.visible = false; dyn(m); }
    SEATS.forEach(([x, z], seat) => {
      const fan = new T.Group(); fan.name = 'fan' + seat; fan.position.set(x, 0.76, z); fan.rotation.y = Math.atan2(x, z); fan.userData.dyn = true;
      for (let i = 0; i < 10; i++) dyn(box(T, fan, 0.075, 0.004, 0.11, 0x7f1d1d, (i - 4.5) * 0.03, i * 0.0012, 0));
      g.add(fan);
    });
    return g;
  }

  /* ---------- keadaan & jaringan ---------- */
  const TYPES = { karambol: 'karambol', ulartangga: 'ular', kartu: 'kartu', rcpos: 'rc', ludo: 'ludo', mahjong: 'mahjong', poker: 'poker', domino: 'domino' };
  const own = new Map(), theirs = new Map(), ctx = new Map();
  const M = () => window.DDMulti;
  let me = null, env = { pantry: null, quickCook: null, feed() {} };
  const role = () => { const x = M(), R = x && x.room; return R && R.kind === 'house' && x.status === 'online' ? (R.own ? 'host' : 'guest') : 'solo'; };
  const store = () => (role() === 'guest' ? theirs : own);
  const myId = () => (role() === 'solo' ? 'me' : me);
  const others = () => (M() ? M().players.map((p) => p.id).filter((id) => id !== me) : []);
  const nameOf = (id) => ((M() && M().players.find((p) => p.id === id)) || {}).name || 'Tamu';
  const send = (to, data) => M().send({ t: 'rtc', to, kind: 'ice', data: { game: 1, k: 'pt', ...data } });
  const typeOf = (e) => (e.use === 'kompor' ? 'masak' : Object.hasOwn(TYPES, e.type) && GAMES[TYPES[e.type]] ? TYPES[e.type] : null);
  const sound = (name, k) => { const S = window.SFX; if (S && S.play) S.play(name, k); };

  function table(map, id, type) {
    let t = map.get(id);
    const c = ctx.get(id), def = GAMES[type];
    if (!t || t.type !== type) { if (map.size > 100) map.clear(); map.set(id, (t = P.newTable(type, c))); }
    else if (def.ctxKey && t.ctx !== c) {
      // arena berubah: balapan diulang, kursi tetap
      if (def.ctxKey(t.ctx) !== def.ctxKey(c) && map === own) t.s = def.create(c);
      t.ctx = c;
    }
    return t;
  }
  const packFor = (id, t, to, extra) => ({ id, type: t.type, seats: t.seats, names: t.names, s: GAMES[t.type].view(t.s, t.seats.indexOf(to)), ...extra });
  const broadcast = (id, t, extra) => { if (role() === 'host') others().forEach((to) => send(to, packFor(id, t, to, extra))); };

  function hostOp(id, type, from, op) {
    const def = GAMES[type], t = table(own, id, type), name = from === 'me' ? 'Kamu' : nameOf(from);
    const served = t.s.served;
    const ok = !!op && P.seatOp(t, from, name, op);
    if (def.quiet && def.quiet(op)) { if (ok) t.dirty = true; return; }
    if (ok) {
      broadcast(id, t, op.a === 'shot' ? { shot: 1 } : undefined);
      if (type === 'masak' && t.s.served > served && t.seats.includes(myId())) env.feed(P.RECIPES[t.s.result].fill, t.s.result);
    } else if (role() === 'host' && from !== me) send(from, packFor(id, t, from));
    panelSig = '';
  }
  function actOn(id, type, op) {
    if (role() === 'guest') others().forEach((to) => send(to, { id, type, op }));
    else hostOp(id, type, myId(), op);
  }
  const act = (op) => { if (openId) actOn(openId, openType, op); };

  function rtc(msg) {
    const d = msg.data, r = role();
    if (typeof d.id !== 'string' || d.id.length > 40 || !Object.hasOwn(GAMES, d.type)) return;
    if (d.op) { if (r === 'host') hostOp(d.id, d.type, msg.from, d.op); return; }
    const def = GAMES[d.type];
    if (r !== 'guest' || !Array.isArray(d.seats) || d.seats.length !== def.seats || !d.s || !def.valid(d.s)) return;
    let t = theirs.get(d.id);
    const fresh = !t || t.type !== d.type;
    if (fresh) theirs.set(d.id, (t = { type: d.type, ctx: ctx.get(d.id), s: d.s }));
    const before = t.s;
    t.seats = d.seats.slice(); t.names = d.seats.map((x, i) => String((d.names || [])[i] || ''));
    const seat = t.seats.indexOf(me);
    if (d.type === 'karambol') {
      // simulasi tamu masih berjalan: hasil wasit dipakai setelah buahnya berhenti
      if (!fresh && before.moving && !d.s.moving && !d.shot) t.pending = d.s; else { t.s = d.s; t.pending = null; }
    } else if (def.merge && !fresh) def.merge(t, d.s, seat); else t.s = d.s;
    if (d.type === 'masak' && !fresh && d.s.served > before.served && seat >= 0 && Object.hasOwn(P.RECIPES, d.s.result)) env.feed(P.RECIPES[d.s.result].fill, d.s.result);
    panelSig = '';
  }
  function joined(id) { close(); me = id; theirs.clear(); own.forEach((t) => { t.seats.fill(null); t.names.fill(''); }); }
  function add(id) { if (role() === 'host') own.forEach((t, k) => send(id, packFor(k, t, id))); }
  function leave(id) {
    if (role() !== 'host') return;
    own.forEach((t, k) => { if (P.seatOp(t, id, '', { a: 'leave' })) broadcast(k, t); });
    panelSig = '';
  }

  /* ---------- sesi bermain ---------- */
  let openId = null, openType = '', openEnt = null;
  let aim = -Math.PI / 2, charge = -1, slide = 0, pick = -1;
  let panel = null, panelSig = '', bar = null;
  const held = new Set();
  const el = (tag, cls, txt, fn) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; if (fn) n.addEventListener('click', () => { n.blur(); fn(); }); return n; };
  const current = () => table(store(), openId, openType);
  const mySeat = (t) => t.seats.indexOf(myId());
  const seatName = (t, i) => (t.seats[i] === null ? 'Komputer' + (t.seats.length > 2 ? ' ' + (i + 1) : '') : t.seats[i] === myId() ? 'Kamu' : t.names[i] || 'Tamu');
  const power = () => (charge < 0 ? 0 : 1 - Math.abs(((charge / 1.1) % 2) - 1));
  const viewOf = (t) => (role() === 'guest' ? t.s : GAMES[t.type].view(t.s, mySeat(t)));

  function open(id, ent) {
    close();
    const type = typeOf(ent); if (!type) return;
    ctx.set(id, ent.c);
    openId = id; openEnt = ent; openType = type; charge = -1; slide = 0; pick = -1; panelSig = ''; held.clear();
    if (!panel) { panel = el('div', 'chess party'); bar = el('i'); document.body.append(panel); }
    panel.classList.add('on');
    const t = current();
    if (role() === 'solo') t.seats.forEach((s, i) => { if (s !== null && s !== 'me') t.seats[i] = null; });
    if (mySeat(t) < 0) act({ a: 'sit' });
    aim = mySeat(current()) === 1 ? Math.PI / 2 : -Math.PI / 2;
  }
  function close() {
    if (!openId) return;
    act({ a: 'leave' });
    openId = openEnt = null; openType = ''; charge = -1; held.clear();
    if (panel) panel.classList.remove('on');
  }

  /* ---------- HUD ---------- */
  function playerRows(t, detail, turn, over) {
    return t.seats.map((s, i) => {
      const row = el('div', 'ch-player' + (turn === i && !over ? ' turn' : ''));
      row.append(el('span', '', seatName(t, i)), el('b', '', detail(i))); return row;
    });
  }
  const winText = (t, s) => seatName(t, s.winner) + (s.winner === mySeat(t) ? ' menang! 🎉' : ' menang!');
  const HUD = {
    karambol(t, s, seat) {
      const msg = s.winner !== null ? winText(t, s) : s.turn === seat ? 'Giliranmu: A/D geser striker, tahan klik lalu lepas' : 'Giliran ' + seatName(t, s.turn);
      const meter = el('div', 'sp-power'); meter.append(bar);
      return [...playerRows(t, (i) => (i ? 'hitam ' : 'putih ') + P.carromLeft(s, i ? 'b' : 'w'), s.turn, s.winner !== null), el('div', 'ch-msg', (s.msg ? s.msg + ' · ' : '') + msg), meter];
    },
    ular(t, s, seat) {
      const e = openEnt, flying = e && rolling(e), walking = e && !flying && e.walk;
      const moving = flying || walking;
      const msg = flying ? 'Dadu dilempar…' : walking ? 'Bidak berjalan…' : s.winner !== null ? winText(t, s) : s.turn === seat ? 'Giliranmu: lempar dadu (Spasi)' : 'Giliran ' + seatName(t, s.turn);
      // selama animasi, angka kotak mengikuti bidak agar hasilnya tidak bocor duluan
      const at = (i) => (moving && e.walk && e.walk.seat === i ? e.walk.at : s.pos[i]);
      const out = [...playerRows(t, (i) => 'kotak ' + at(i), s.turn, s.winner !== null && !moving), el('div', 'ch-msg', moving ? msg : (s.die ? '🎲 ' + s.die + ' · ' : '') + (s.msg ? s.msg + ' · ' : '') + msg)];
      if (!moving && s.turn === seat && s.winner === null) out.push(el('button', '', 'Lempar dadu', () => act({ a: 'roll' })));
      return out;
    },
    kartu(t, s, seat) {
      const mine = s.turn === seat && s.winner === null, place = (i) => s.ranks.indexOf(i) + 1;
      const done = seat >= 0 && place(seat) > 0;
      const msg = s.winner !== null ? 'Selesai! ' + s.ranks.map((i, k) => (k + 1) + '. ' + seatName(t, i)).join(' · ')
        : (done ? 'Kamu juara ' + place(seat) + '! ' : s.ranks.length ? 'Mencari juara ' + (s.ranks.length + 1) + ' · ' : '') + (mine ? 'Giliranmu' : 'Giliran ' + seatName(t, s.turn));
      // animasi HUD hanya untuk perubahan sejak tampilan terakhir
      const seen = openEnt && openEnt.hud, newer = !!seen && s.moves > seen.moves, key = s.top.c + s.top.v + s.color;
      const top = el('div', 'pt-card' + (newer && seen.top !== key ? ' pt-drop' : ''), label(s.top.v)); top.style.background = HEX[s.top.c === 'w' ? s.color : s.top.c];
      const now = el('div', 'pt-now'); now.append(top, el('span', '', (s.msg ? s.msg + ' · ' : '') + msg + (s.dir < 0 && s.winner === null ? ' · arah terbalik' : '')));
      const out = [...playerRows(t, (i) => (place(i) ? 'juara ' + place(i) : s.counts[i] + ' kartu'), s.turn, s.winner !== null), now];
      const had = newer ? seen.hand : s.hand.length;
      if (openEnt) openEnt.hud = { moves: s.moves, top: key, hand: s.hand.length };
      if (pick >= 0 && (!mine || !s.hand[pick] || s.hand[pick].c !== 'w')) pick = -1;
      if (pick >= 0) {
        const row = el('div', 'pt-hand'); row.append(el('span', '', 'Pilih warna:'));
        P.COLORS.forEach((color) => { const b = el('button', 'pt-card', '★', () => { const i = pick; pick = -1; panelSig = ''; act({ a: 'play', i, color }); }); b.style.background = HEX[color]; row.append(b); });
        out.push(row);
      }
      const hand = el('div', 'pt-hand');
      s.hand.forEach((card, i) => {
        const ok = mine && (s.drawn === null || s.drawn === i) && P.playable(card, s.top, s.color);
        const b = el('button', 'pt-card', label(card.v), () => { if (card.c === 'w') { pick = i; panelSig = ''; } else act({ a: 'play', i }); });
        b.style.background = HEX[card.c]; b.disabled = !ok; if (i >= had) b.classList.add('pt-new'); hand.append(b);
      });
      out.push(hand);
      if (mine) out.push(s.drawn === null ? el('button', '', 'Ambil kartu', () => act({ a: 'draw' })) : el('button', '', 'Lewati', () => act({ a: 'pass' })));
      return out;
    },
    masak(t, s) {
      const stock = env.pantry ? env.pantry.stock() : {};
      const out = [el('div', 'ch-hint', 'Bahanmu: ' + Object.entries(P.FOODS).map(([k, name]) => name + ' ' + (stock[k] || 0)).join(' · '))];
      if (!s.recipe) {
        if (s.result) out.push(el('div', 'ch-msg', s.result === 'gosong' ? 'Yah, gosong! Bahannya terbuang.' : P.RECIPES[s.result].name + ' matang. Selamat makan!'));
        Object.entries(P.RECIPES).forEach(([id, r]) => {
          const b = el('button', '', r.name + ' (' + Object.entries(r.need).map(([k, n]) => n + ' ' + P.FOODS[k]).join(', ') + ')', () => {
            if (env.pantry && env.pantry.take(r.need)) act({ a: 'start', recipe: id });
          });
          b.disabled = !P.canCook(stock, id); out.push(b);
        });
        if (env.quickCook) out.push(el('button', '', 'Masak biasa saja', () => { const e = openEnt; close(); env.quickCook(e); }));
        out.push(el('div', 'ch-hint', 'Bahan didapat dari petak kebun dan kolam pancing.'));
        return out;
      }
      const r = P.RECIPES[s.recipe], step = r.steps[s.i], ready = !step.sec || s.t >= step.sec;
      const progress = step.sec ? (ready ? 'angkat sekarang! ' + Math.max(0, Math.ceil(step.sec + P.BURN - s.t)) + ' dtk lagi gosong' : Math.ceil(step.sec - s.t) + ' dtk') : s.count + ' / ' + step.n;
      out.push(el('div', 'ch-msg', r.name + ' · langkah ' + (s.i + 1) + '/' + r.steps.length), el('div', 'ch-msg', step.name + ': ' + progress));
      const b = el('button', 'pt-big', (step.sec ? 'Angkat' : step.name) + ' (Spasi)', () => act({ a: 'tap' })); b.disabled = !ready; out.push(b);
      const cooks = t.seats.map((x, i) => (x === null ? '' : seatName(t, i))).filter(Boolean);
      out.push(el('div', 'ch-hint', 'Di dapur: ' + cooks.join(', ') + '. Teman bisa ikut memotong dan mengaduk.'));
      return out;
    },
  };
  function renderPanel(t) {
    const def = GAMES[openType], s = viewOf(t), seat = mySeat(t);
    const what = def.signature ? def.signature(s, seat) : s;
    const sig = JSON.stringify([openType, t.seats, t.names, what, pick, openType === 'ular' && openEnt && [rolling(openEnt), openEnt.walk && openEnt.walk.i], openType === 'masak' && env.pantry ? env.pantry.stock() : 0],
      (k, v) => (k === 'discs' ? v.filter((d) => d.in).length : k === 't' ? Math.ceil(v) : v));
    if (sig === panelSig) return;
    panelSig = sig;
    const card = el('div', 'ch-card'), head = el('div', 'ch-head');
    head.append(el('b', '', def.title), el('button', '', 'Tutup (Esc)', close));
    card.append(head, ...(def.hud ? def.hud(t, s, seat, { el, seatName, act, open: openEnt, close }) : HUD[openType](t, s, seat)));
    if (seat >= 0 && openType !== 'masak' && !def.hud) card.append(el('button', '', s.winner === null ? 'Ulang permainan' : 'Main lagi', () => act({ a: 'reset' })));
    if (seat < 0) card.append(el('div', 'ch-hint', 'Kursi penuh, kamu menonton.'));
    panel.replaceChildren(card);
  }

  /* ---------- kontrol ---------- */
  function pointer(type, ray) {
    // masak: klik di mana saja pada dapur dihitung sebagai satu ketukan
    if (openId && openType === 'masak' && type === 'down') { act({ a: 'tap' }); return; }
    const def = openId && GAMES[openType];
    if (def && def.pointer) { def.pointer(type, ray, openEnt, current(), mySeat(current()), act); return; }
    if (!openId || openType !== 'karambol') return;
    const T = window.THREE, g = openEnt.g, t = current(), s = t.s, seat = mySeat(t);
    if (seat < 0) return;
    g.updateMatrixWorld(true);
    const hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -(g.position.y + CY)), new T.Vector3());
    if (hit) { const at = g.worldToLocal(hit); aim = Math.atan2(at.z - (seat ? -C.base : C.base), at.x - slide); }
    if (type === 'down' && !s.moving && s.turn === seat && s.winner === null) charge = 0;
    else if (type === 'up' && charge >= 0) { act({ a: 'shot', x: slide, angle: aim, power: power() }); charge = -1; }
  }
  const TYPING = /^(INPUT|SELECT|TEXTAREA)$/;
  const STEER = ['a', 'd', 'w', 's', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'];
  const SPACE = { ular: 'roll', ludo: 'roll', masak: 'tap', rc: 'go' };
  addEventListener('keydown', (e) => {
    if (!openId || TYPING.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); return; }
    if (k === ' ') {
      e.preventDefault();
      if (!e.repeat && SPACE[openType]) act({ a: SPACE[openType] });
    } else if (STEER.includes(k) && (openType === 'rc' || openType === 'karambol')) { e.preventDefault(); held.add(k); }
  }, true);
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()), true);
  addEventListener('blur', () => { held.clear(); charge = -1; });

  function view() {
    if (!openId || !openEnt) return null;
    const def = GAMES[openType], g = openEnt.g, t = current();
    if (def.camera) return def.camera(openEnt, t, mySeat(t));
    g.updateMatrixWorld(true);
    const at = (x, y, z) => g.localToWorld(new window.THREE.Vector3(x, y, z)).toArray();
    if (openType === 'karambol') { const f = mySeat(t) === 1 ? -1 : 1; return { pos: at(0, CY + 0.85, f * 0.5), look: at(0, CY, f * 0.03) }; }
    if (openType === 'ular') return { pos: at(0, 1.6, 0.62), look: at(0, 0.5, 0.04) };
    if (openType === 'kartu') return { pos: at(0, 1.7, 0.85), look: at(0, 0.72, 0.05) };
    if (openType === 'masak') return { pos: at(0, 1.92, 0.74), look: at(0, 0.95, -0.02) };
    return null;
  }

  /* ---------- tiap frame ---------- */
  function simulate(id, t, dt, guest) {
    const def = GAMES[t.type], humans = t.seats.some((x) => x !== null), s = t.s;
    if (def.simulate) {
      def.simulate(id, t, dt, { guest, humans, seat: mySeat(t), held: id === openId ? held : null, interval: Math.max(1 / 12, others().length / 24),
        broadcast: () => broadcast(id, t), send: (op) => actOn(id, t.type, op), sound });
    } else if (t.type === 'karambol') {
      if (s.moving && !t.wasMoving) sound('flick');
      t.wasMoving = s.moving;
      if (s.moving) {
        t.clack = Math.max(0, (t.clack || 0) - dt);
        const sunk = s.potted.length;
        if (P.carromStep(s, dt) && !t.clack) { t.clack = 0.06; sound('clack', Math.hypot(s.discs[0].vx, s.discs[0].vz) / C.max); }
        if (s.potted.length > sunk) sound('pocket');
        if (!s.moving && !guest) { P.carromResolve(s); broadcast(id, t); }
      } else if (guest) {
        if (t.pending) { t.s = t.pending; t.pending = null; }
      } else if (humans && s.winner === null && t.seats[s.turn] === null) {
        t.think = (t.think || 0) + dt;
        if (t.think > 1.2) { t.think = 0; const c = P.carromCpu(s); P.carromShoot(s, c.x, c.angle, c.power); broadcast(id, t, { shot: 1 }); }
      }
    } else if (t.type === 'masak') {
      // tamu hanya menghitung mundur untuk tampilan; gosong atau matang diputuskan tuan rumah
      if (guest) { if (s.recipe) s.t = Math.min(s.t + dt, 60); } else if (humans && P.cookStep(s, dt)) broadcast(id, t);
    } else if (!guest) {
      if (t.type === 'ular') s.wait = Math.max(0, s.wait - dt);
      if (!humans || s.winner !== null || t.seats[s.turn] !== null || s.wait > 0) { t.think = 0; return; }
      t.think = (t.think || 0) + dt;
      if (t.think < 1.1) return;
      t.think = 0;
      if (t.type === 'ular') P.ladderRoll(s, s.turn); else P.cardOp(s, s.turn, P.cardCpu(s));
      broadcast(id, t);
    }
  }

  const TAP_SOUND = { cut: 'chop', peel: 'peel', blend: 'blend', season: 'shake', stir: 'stir', flip: 'sizzle', decorate: 'hop' };
  // bunyi dapur dibaca dari perubahan keadaan, jadi tamu juga mendengarnya
  function cookSound(e, s, dt) {
    const was = e.cook, step = s.recipe ? P.RECIPES[s.recipe].steps[s.i] : null;
    const ready = !!step && !!step.sec && s.t >= step.sec;
    e.cook = { recipe: s.recipe, i: s.i, count: s.count, served: s.served, result: s.result, ready };
    if (!was) return;
    if (s.served > was.served) sound('ding');
    else if (s.result === 'gosong' && was.result !== 'gosong') sound('burnt');
    else if (was.recipe && s.recipe && (s.i > was.i || (s.i === was.i && s.count > was.count))) {
      sound(TAP_SOUND[window.DDCook3d.stageOf(P.RECIPES[was.recipe].steps[was.i])] || 'piece');
    }
    if (ready && !was.ready) sound('alert');
    if (!step || !step.sec) return;
    const began = was.recipe !== s.recipe || was.i !== s.i;
    e.simmer = began ? 0 : (e.simmer || 0) - dt;
    if (e.simmer <= 0 && e.id === openId) { e.simmer = 0.9; sound(step.name === 'Rebus' ? 'bubble' : 'sizzle'); }
  }

  function cardSound(e, v, seat) {
    const was = e.cards;
    e.cards = { counts: v.counts.slice(), msg: v.msg, ranks: v.ranks.length, moves: v.moves };
    if (!was || v.moves < was.moves) return;
    if (v.counts.some((n, i) => n < was.counts[i])) sound('card');
    if (v.counts.some((n, i) => n > was.counts[i])) sound('deal');
    if (v.msg === 'Tinggal satu kartu!' && was.msg !== v.msg) sound('alert');
    const placed = v.ranks.slice(was.ranks);
    if (placed.length) sound(!placed.includes(seat) ? 'ding' : seat === v.ranks[3] ? 'lose' : 'win');
  }

  const FLY = 0.45, DECK_AT = [-0.17, 0.8, 0], PILE_AT = [0, 0.762, 0];
  // kartu yang dibuang terbang dari tangan ke tumpukan, kartu yang diambil dari dek ke tangan
  function flyCards(T, e, v, dt) {
    const face = e.g.getObjectByName('flyface'), was = e.flown;
    e.flown = { counts: v.counts.slice(), moves: v.moves };
    if (!e.flights) e.flights = [];
    if (!face) return false;
    const backs = [0, 1, 2, 3].map((i) => e.g.getObjectByName('fly' + i));
    // permainan diulang: tidak ada yang diterbangkan
    if (was && v.moves < was.moves) { e.flights.forEach((f) => { f.mesh.visible = false; }); e.flights = []; return true; }
    if (was && v.moves > was.moves) {
      let delay = 0;
      v.counts.forEach((n, seat) => {
        if (n >= was.counts[seat]) return;
        drawCard(face.material.map.image.getContext('2d'), v.top, v.color); face.material.map.needsUpdate = true;
        e.flights = e.flights.filter((f) => f.mesh !== face);
        e.flights.push({ mesh: face, from: [SEATS[seat][0], 0.79, SEATS[seat][1]], at: PILE_AT, t: 0, played: true, yaw: Math.atan2(...SEATS[seat]) });
        delay = FLY * 0.7;
      });
      v.counts.forEach((n, seat) => {
        for (let k = 0; k < Math.min(4, n - was.counts[seat]); k++) {
          const mesh = backs.find((m) => m && !e.flights.some((f) => f.mesh === m));
          if (mesh) e.flights.push({ mesh, from: DECK_AT, at: [SEATS[seat][0], 0.775, SEATS[seat][1]], t: -delay - k * 0.14, to: seat, yaw: Math.atan2(...SEATS[seat]) });
        }
      });
    }
    if (!e.flights.length) return false;
    e.flights = e.flights.filter((f) => {
      f.t += dt;
      const u = clamp(f.t / FLY, 0, 1), s = u * u * (3 - 2 * u);
      f.mesh.visible = f.t >= 0 && u < 1;
      f.mesh.position.set(...f.from.map((a, i) => a + (f.at[i] - a) * s + (i === 1 ? Math.sin(Math.PI * u) * 0.22 : 0)));
      // kartu dibuang berputar satu kali lalu rebah lurus di tumpukan
      if (f.played) f.mesh.rotation.set(-Math.PI / 2, 0, f.yaw * (1 - s) + Math.PI * 2 * s);
      else f.mesh.rotation.set(0, f.yaw * s, 0);
      return u < 1;
    });
    return true;
  }

  function move(obj, x, y, z) {
    if (Math.abs(obj.position.x - x) + Math.abs(obj.position.y - y) + Math.abs(obj.position.z - z) < 1e-4) return false;
    obj.position.set(x, y, z); return true;
  }
  function draw(e, t, dt) {
    const def = GAMES[t.type], s = t.s, g = e.g;
    if (def.draw) return def.draw(e, t, dt, mySeat(t));
    let changed = false;
    if (t.type === 'masak') {
      cookSound(e, s, dt);
      changed = window.DDCook3d.draw(window.THREE, e, s, { dt, open: e.id === openId, live: t.seats.some((x) => x !== null),
        steps: s.recipe ? P.RECIPES[s.recipe].steps : [], stock: () => (env.pantry ? env.pantry.stock() : {}) });
    } else if (t.type === 'karambol') {
      const seat = mySeat(t), aiming = e.id === openId && !s.moving && s.winner === null && s.turn === seat;
      s.discs.forEach((d, i) => {
        const m = g.getObjectByName('d' + i); if (!m) return;
        if (m.visible === d.in) { m.visible = !d.in; changed = true; }
        if (move(m, i === 0 && aiming ? slide : d.x, CY, i === 0 && aiming ? (seat ? -C.base : C.base) : d.z)) changed = true;
      });
      const guide = g.getObjectByName('guide');
      if (guide) {
        if (guide.visible !== aiming) { guide.visible = aiming; changed = true; }
        if (aiming) {
          if (move(guide, slide, CY + 0.012, seat ? -C.base : C.base)) changed = true;
          if (Math.abs(guide.rotation.y + aim) > 1e-4) { guide.rotation.y = -aim; changed = true; }
        }
      }
    } else if (t.type === 'ular') {
      planWalk(e, s);
      if (rollDie(window.THREE, e, s, dt)) changed = true;
      // bidak menunggu dadu mendarat
      if (!rolling(e)) s.pos.forEach((n, i) => {
        const m = g.getObjectByName('p' + i); if (!m) return;
        if (e.walk && e.walk.seat === i) { walkToken(e, m, dt); changed = true; return; }
        const [tx, tz] = spot(n, i);
        const k = Math.min(1, dt * 5), far = Math.hypot(tx - m.position.x, tz - m.position.z);
        if (far > 0.002) { m.position.set(m.position.x + (tx - m.position.x) * k, 0.56 + Math.min(0.08, far * 0.4), m.position.z + (tz - m.position.z) * k); changed = true; }
        else if (move(m, tx, 0.56, tz)) changed = true;
      });
    } else if (t.type === 'kartu') {
      const v = viewOf(t), key = v.top.c + v.top.v + v.color, top = g.getObjectByName('top');
      cardSound(e, v, mySeat(t));
      if (flyCards(window.THREE, e, v, dt)) changed = true;
      // kartu teratas baru terlihat setelah kartu yang terbang mendarat
      if (top && e.topKey !== key && !e.flights.some((f) => f.played)) {
        e.topKey = key;
        const map = top.material.map; drawCard(map.image.getContext('2d'), v.top, v.color); map.needsUpdate = true; changed = true;
      }
      v.counts.forEach((n, seat) => {
        const fan = g.getObjectByName('fan' + seat); if (!fan) return;
        const shown = n - e.flights.filter((f) => f.to === seat).length;
        fan.children.forEach((m, i) => { const show = i < shown; if (m.visible !== show) { m.visible = show; changed = true; } });
      });
    }
    return changed;
  }

  function update(dt, ents) {
    let redraw = false, found = false;
    const r = role(), guest = r === 'guest', map = store(), step = Math.min(dt, 0.05), seen = new Set();
    if (openId && openType === 'karambol') {
      const dir = (held.has('d') || held.has('arrowright') ? 1 : 0) - (held.has('a') || held.has('arrowleft') ? 1 : 0);
      slide = clamp(slide + dir * (mySeat(current()) === 1 ? -1 : 1) * 0.28 * step, -C.slide, C.slide);
      if (charge >= 0) charge += dt;
      bar.style.width = Math.round(power() * 100) + '%';
    }
    ents.forEach((e) => {
      const type = typeOf(e); if (!type || e.ghost) return;
      if (e.id === openId) { found = true; openEnt = e; }
      seen.add(e.id); ctx.set(e.id, e.c);
      // kompor yang tidak dipakai tidak perlu disimulasikan
      if (type === 'masak' && !map.has(e.id)) return;
      const t = table(map, e.id, type);
      simulate(e.id, t, step, guest);
      if (draw(e, t, step)) redraw = true;
      // ular tangga: sorak menang menunggu bidaknya sampai; peringkat kartu dibunyikan di cardSound
      if (type !== 'kartu' && !(type === 'ular' && busy(e))) {
        const winner = t.s.winner === undefined ? null : t.s.winner;
        if (t.lastWinner === null && winner !== null) sound(mySeat(t) >= 0 && winner !== mySeat(t) ? 'lose' : 'win');
        t.lastWinner = winner;
      }
      if (t.dirty && r === 'host') { t.send = (t.send || 0) + dt; if (t.send >= Math.max(1 / 12, others().length / 24)) { t.send = 0; t.dirty = false; broadcast(e.id, t); } }
    });
    Object.values(GAMES).forEach((def) => { if (def.sweep && def.sweep(seen)) redraw = true; });
    if (openId) { if (!found) close(); else renderPanel(current()); }
    return redraw;
  }

  // kompor membuka panel masak hanya bila ada bahan atau sedang ada yang memasak
  function cooking(e) {
    const t = store().get(e.id), stock = env.pantry ? env.pantry.stock() : {};
    return !!(t && t.s.recipe) || Object.keys(P.RECIPES).some((id) => P.canCook(stock, id));
  }

  window.DDPartyApp = {
    init(next) { env = { ...env, ...next }; },
    buildCarrom, buildLadder, buildCards, part, box, dyn, canvasMap, face, pips,
    open, close, view, pointer, update, rtc, joined, add, leave, cooking,
    get isOpen() { return !!openId; },
    // duduk di balapan RC (bukan penonton): avatarnya memegang remote
    get driving() { return !!openId && openType === 'rc' && mySeat(current()) >= 0; },
  };
})();

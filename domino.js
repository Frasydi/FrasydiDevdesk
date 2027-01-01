/* Meja domino (gaple): 28 kartu, 4 pemain, masing-masing 7. Ronde pertama dibuka pemegang balak 6,
   berikutnya oleh pemenang. Habis duluan menang; kalau buntu, jumlah titik paling kecil yang menang.
   Kursi & jaringannya menumpang kerangka party.js; tiap pemain hanya menerima kartunya sendiri. */
(() => {
  const P = typeof window === 'undefined' ? require('./party.js') : window.DDParty;

  const TILES = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) TILES.push([a, b]);
  const DOUBLE_SIX = TILES.length - 1;
  const isTile = (t) => Number.isInteger(t) && t >= 0 && t < TILES.length;
  const pips = (hand) => hand.reduce((sum, t) => sum + TILES[t][0] + TILES[t][1], 0);
  const tileName = (t) => TILES[t][0] + '|' + TILES[t][1];

  function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function create(ctx, rnd = Math.random) {
    const s = { gid: Math.floor(rnd() * 1e9), no: 0, wins: [0, 0, 0, 0], moves: 0, winner: null };
    deal(s, rnd);
    return s;
  }
  function deal(s, rnd) {
    const deck = shuffle(TILES.map((x, i) => i), rnd);
    const opener = s.winner !== null ? s.winner : s.no ? (s.starter + 1) % 4 : -1;
    s.hands = [0, 1, 2, 3].map(() => deck.splice(0, 7));
    s.no++;
    s.turn = s.starter = opener >= 0 ? opener : s.hands.findIndex((h) => h.includes(DOUBLE_SIX));
    // chain: urut dari ujung kiri ke kanan; `open` = posisi kartu pembuka di dalamnya
    Object.assign(s, { chain: [], open: 0, phase: 'play', passes: 0, winner: null, last: null, msg: '' });
  }

  const ends = (chain) => (chain.length ? [chain[0].l, chain[chain.length - 1].r] : null);
  function moves(s, seat) {
    if (s.phase !== 'play' || seat !== s.turn) return [];
    const e = ends(s.chain), out = [];
    s.hands[seat].forEach((t) => {
      if (!e) { if (s.no > 1 || t === DOUBLE_SIX) out.push({ t, side: 'r' }); return; }
      const [a, b] = TILES[t];
      if (a === e[0] || b === e[0]) out.push({ t, side: 'l' });
      // kedua ujung sama: cukup satu pilihan
      if ((a === e[1] || b === e[1]) && !(e[0] === e[1] && (a === e[0] || b === e[0]))) out.push({ t, side: 'r' });
    });
    return out;
  }

  function finish(s, winner, msg) {
    s.phase = 'over'; s.winner = winner; s.msg = msg;
    if (winner !== null) s.wins[winner]++;
  }

  function act(s, seat, op, rnd = Math.random) {
    if (op.a === 'next') {
      if (s.phase !== 'over') return false;
      deal(s, rnd); s.moves++;
      return true;
    }
    if (s.phase !== 'play' || seat !== s.turn) return false;
    const list = moves(s, seat);
    if (op.a === 'pass') {
      if (list.length) return false;
      s.passes++; s.last = { seat, pass: true }; s.msg = 'Lewat';
      if (s.passes >= 4) {
        const sums = s.hands.map(pips), low = Math.min(...sums), best = sums.map((v, i) => (v === low ? i : -1)).filter((i) => i >= 0);
        finish(s, best.length === 1 ? best[0] : null, best.length === 1 ? 'Buntu! Titik paling kecil menang' : 'Buntu, seri');
      } else s.turn = (seat + 1) % 4;
    } else if (op.a === 'play') {
      if (!list.some((m) => m.t === op.t && m.side === op.side)) return false;
      const [a, b] = TILES[op.t], e = ends(s.chain);
      s.hands[seat].splice(s.hands[seat].indexOf(op.t), 1);
      if (!e) s.chain.push({ t: op.t, l: a, r: b });
      else if (op.side === 'l') { s.chain.unshift({ t: op.t, l: a === e[0] ? b : a, r: e[0] }); s.open++; }
      else s.chain.push({ t: op.t, l: e[1], r: a === e[1] ? b : a });
      s.passes = 0; s.last = { seat, t: op.t }; s.msg = '';
      if (!s.hands[seat].length) finish(s, seat, 'Domino! Kartunya habis');
      else s.turn = (seat + 1) % 4;
    } else return false;
    s.moves++;
    return true;
  }

  function cpu(s, seat) {
    const list = moves(s, seat);
    if (!list.length) return { a: 'pass' };
    // buang balak lebih dulu, lalu kartu bertitik besar
    const value = (m) => (TILES[m.t][0] === TILES[m.t][1] ? 20 : 0) + TILES[m.t][0] + TILES[m.t][1];
    return { a: 'play', ...list.slice().sort((a, b) => value(b) - value(a))[0] };
  }

  function view(s, seat) {
    const mine = seat >= 0;
    return {
      gid: s.gid, no: s.no, hand: mine ? s.hands[seat].slice() : [], counts: s.hands.map((h) => h.length),
      chain: s.chain, open: s.open, turn: s.turn, phase: s.phase, options: mine ? moves(s, seat) : [], last: s.last,
      reveal: s.phase === 'over' ? s.hands : null, winner: s.winner, wins: s.wins, moves: s.moves, msg: s.msg,
    };
  }
  const tiles = (l, max) => Array.isArray(l) && l.length <= max && l.every(isTile);
  const four = (l, ok) => Array.isArray(l) && l.length === 4 && l.every(ok);
  const valid = (v) => tiles(v.hand, 7) && four(v.counts, (n) => Number.isInteger(n) && n >= 0 && n <= 7) && four(v.wins, Number.isInteger)
    && Array.isArray(v.chain) && v.chain.length <= 28 && v.chain.every((c) => c && isTile(c.t) && TILES[c.t].includes(c.l) && TILES[c.t].includes(c.r))
    && Number.isInteger(v.open) && Array.isArray(v.options) && (v.reveal === null || four(v.reveal, (h) => tiles(h, 7)))
    && Number.isInteger(v.turn) && v.turn >= 0 && v.turn < 4;

  function simulate(id, t, dt, env) {
    const s = t.s;
    if (env.guest || !env.humans || s.phase === 'over' || t.seats[s.turn] !== null) { t.think = 0; return; }
    t.think = (t.think || 0) + dt;
    // saat baru dibagikan, tunggu animasinya selesai
    if (t.think < (s.chain.length ? 1 : 1.8)) return;
    t.think = 0;
    act(s, s.turn, cpu(s, s.turn));
    env.broadcast();
  }

  /* ---------- gambar kartu (dipakai di meja dan di HUD) ---------- */
  const SPOTS = [[], [[1, 1]], [[0, 0], [2, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 0], [0, 2], [2, 2]], [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]]];
  function drawFace(c, t) {
    c.fillStyle = '#f8f4e6'; c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#94a3b8'; c.fillRect(63, 6, 2, 52);
    TILES[t].forEach((n, half) => {
      c.fillStyle = n === 1 || n === 4 ? '#b91c1c' : '#111827';
      SPOTS[n].forEach(([x, y]) => { c.beginPath(); c.arc(half * 64 + 14 + x * 18, 14 + y * 18, 7, 0, Math.PI * 2); c.fill(); });
    });
  }

  /* ---------- model ---------- */
  const L = 0.11, S = 0.056, D = 0.022, TOP = 0.722, HAND = 0.5, GAP = 0.002, TILT = 0.35, EDGE = 0.4, ROW = 0.125;
  let shared = null;
  const faces = new Map();
  function kit(T) {
    if (shared) return shared;
    const geo = new T.BoxGeometry(L, D, S * 0.96);
    // urutan sisi BoxGeometry: +x -x +y -y +z -z; +y = muka
    // jumlah indeks per sisi dihitung: di gaya HD kotak bertepi bulat punya segmen lebih banyak
    const n = geo.index.count / 6;
    geo.clearGroups(); geo.addGroup(0, 2 * n, 0); geo.addGroup(2 * n, n, 1); geo.addGroup(3 * n, 3 * n, 0);
    shared = { geo, ivory: new T.MeshStandardMaterial({ color: 0xd8d2be, roughness: 0.5 }), back: new T.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }) };
    return shared;
  }
  function faceMat(T, t) {
    if (!faces.has(t)) faces.set(t, new T.MeshStandardMaterial({ color: 0xc4c4c4, roughness: 0.8, map: window.DDPartyApp.canvasMap(T, 128, 64, (c) => drawFace(c, t)) }));
    return faces.get(t);
  }

  function build(T) {
    const { box, dyn } = window.DDPartyApp, k = kit(T), g = new T.Group(), wood = 0x5b3a24;
    box(T, g, 1.18, 0.05, 1.18, wood, 0, 0.69, 0);
    box(T, g, 1.12, 0.008, 1.12, 0x7f1d1d, 0, TOP - 0.006, 0, { roughness: 1 });
    [-1, 1].forEach((s) => { box(T, g, 1.18, 0.03, 0.03, wood, 0, TOP, s * 0.575); box(T, g, 0.03, 0.03, 1.12, wood, s * 0.575, TOP, 0); });
    [-1, 1].forEach((x) => [-1, 1].forEach((z) => box(T, g, 0.07, 0.68, 0.07, wood, x * 0.52, 0.34, z * 0.52)));
    const tile = (parent, name) => {
      const m = new T.Mesh(k.geo, [k.ivory, k.back]);
      m.name = name; m.receiveShadow = true; m.visible = false; parent.add(dyn(m));
    };
    const group = (name, turn) => {
      const side = new T.Group(); side.name = name; side.rotation.y = turn; side.userData.dyn = true; g.add(side); return side;
    };
    for (let seat = 0; seat < 4; seat++) {
      const side = group('dm' + seat, (seat * Math.PI) / 2);
      for (let j = 0; j < 7; j++) tile(side, 'dm' + seat + '_' + j);
    }
    const mid = group('dmmid', 0);
    TILES.forEach((x, t) => tile(mid, 'dmt' + t));
    return g;
  }

  // susunan rantai berkelok: lengan kanan membelok ke arah depan, lengan kiri ke belakang
  function layout(chain, open) {
    const out = [];
    if (!chain.length) return out;
    const width = (c) => (c.l === c.r ? S : L);
    const first = chain[open];
    out[open] = { x: 0, z: 0, turn: first.l === first.r ? Math.PI / 2 : first.l === TILES[first.t][0] ? 0 : Math.PI };
    [1, -1].forEach((arm) => {
      let dir = arm, edge = width(first) / 2 * arm, z = 0;
      for (let i = open + arm; i >= 0 && i < chain.length; i += arm) {
        const c = chain[i], w = width(c);
        if (Math.abs(edge + dir * (w + GAP)) > EDGE) { dir = -dir; z += arm * ROW; }
        const inner = arm > 0 ? c.l : c.r;
        // sisi yang menyambung harus menghadap kartu sebelumnya
        const turn = c.l === c.r ? Math.PI / 2 : (inner === TILES[c.t][0]) === (dir > 0) ? 0 : Math.PI;
        out[i] = { x: edge + dir * (GAP + w / 2), z, turn };
        edge += dir * (GAP + w);
      }
    });
    return out;
  }

  const sound = (name) => { const F = typeof window !== 'undefined' && window.SFX; if (F && F.play) F.play(name); };

  // delay negatif = masih menunggu giliran bergerak
  function advanceFx(e, dt) {
    e.fx = e.fx.filter((f) => {
      f.t += dt;
      const m = f.m, x = Math.max(0, Math.min(1, f.t / f.dur)), k = 1 - (1 - x) * (1 - x);
      m.visible = f.t >= 0 || !f.hide;
      m.position.lerpVectors(f.from, f.to, k);
      m.position.y += Math.sin(k * Math.PI) * f.high;
      m.quaternion.slerpQuaternions(f.fromQ, f.toQ, k);
      if (x < 1) return true;
      if (f.sfx) sound(f.sfx);
      return false;
    });
  }

  function draw(e, t, dt, seat) {
    const T = window.THREE, g = e.g, mid = g.getObjectByName('dmmid');
    if (!mid) return false;
    if (!e.fx) e.fx = [];
    const key = [t.s.gid, t.s.moves, seat].join();
    if (e.dm === key) {
      if (!e.fx.length) return false;
      advanceFx(e, dt);
      return true;
    }
    const v = t.s.counts ? t.s : view(t.s, seat), was = e.seen;
    const me = Math.max(0, seat), quarter = Math.PI / 2, up = new T.Vector3(0, 1, 0);
    const now = { gid: v.gid, no: v.no, moves: v.moves, view: seat, over: v.phase === 'over', hands: [], chain: new Set(v.chain.map((c) => c.t)) };
    e.dm = key; e.seen = now; e.fx = [];
    mid.rotation.y = me * quarter;
    const place = (m, x, y, z, rx, ry) => {
      m.visible = true; m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
      return { m, pos: m.position.clone(), q: m.quaternion.clone() };
    };
    for (let i = 0; i < 4; i++) {
      const known = v.reveal ? v.reveal[i] : i === seat ? v.hand : null, n = v.counts[i], slots = [];
      now.hands.push(slots);
      for (let j = 0; j < 7; j++) {
        const m = g.getObjectByName('dm' + i + '_' + j);
        if (j >= n) { m.visible = false; continue; }
        const rx = v.reveal ? 0 : i === seat ? TILT : quarter, id = known ? known[j] : -1;
        m.material = [m.material[0], id < 0 ? kit(T).ivory : faceMat(T, id)];
        const y = TOP + (L / 2) * Math.sin(rx) + (D / 2) * Math.cos(rx);
        slots.push({ id, ...place(m, (j - (n - 1) / 2) * (S + 0.006), y, HAND, rx, quarter) });
      }
    }
    const spots = layout(v.chain, v.open), table = new Map();
    TILES.forEach((x, id) => { g.getObjectByName('dmt' + id).visible = false; });
    v.chain.forEach((c, i) => {
      const m = g.getObjectByName('dmt' + c.t), s = spots[i];
      m.material = [m.material[0], faceMat(T, c.t)];
      table.set(c.t, place(m, s.x, TOP + D / 2, s.z, 0, s.turn));
    });

    // duduk atau berdiri hanya mengganti sudut pandang, tidak ada kartu yang berpindah
    const fresh = !!was && (was.gid !== v.gid || was.no !== v.no);
    if (was && (fresh || (was.view === seat && was.moves !== v.moves))) {
      const move = (slot, from, o) => e.fx.push({ m: slot.m, from: from.pos.clone(), fromQ: from.q.clone(), to: slot.pos, toQ: slot.q,
        t: -(o.delay || 0), dur: o.dur || 0.3, high: o.high || 0, hide: !!o.hide, sfx: o.sfx || '' });
      if (fresh) {
        // bagikan dari tengah meja, satu per satu berkeliling
        const center = { pos: new T.Vector3(0, TOP + D, 0), q: new T.Quaternion() };
        now.hands.forEach((slots, i) => slots.forEach((slot, j) => move(slot, center, { delay: (j * 4 + i) * 0.045, high: 0.1, hide: true, sfx: i ? '' : 'clack' })));
      } else {
        v.chain.forEach((c) => {
          if (was.chain.has(c.t) || !v.last) return;
          const i = v.last.seat, old = was.hands[i], source = old.find((s) => s.id === c.t) || old[old.length - 1];
          if (!source) return;
          // dari grup kursi pemain ke grup tengah
          const turn = (i - me) * quarter;
          const from = { pos: source.pos.clone().applyAxisAngle(up, turn), q: new T.Quaternion().setFromAxisAngle(up, turn).multiply(source.q) };
          move(table.get(c.t), from, { dur: 0.45, high: 0.14, sfx: 'clack' });
        });
        const reveal = now.over && !was.over, passed = v.last && v.last.pass ? v.last.seat : -1;
        now.hands.forEach((slots, i) => {
          const old = was.hands[i], played = v.last && v.last.seat === i ? v.last.t : -1;
          const rest = old.filter((s) => s.id < 0 || s.id !== played);
          slots.forEach((slot, j) => {
            const source = (slot.id >= 0 && old.find((s) => s.id === slot.id)) || rest[j] || slot;
            if (reveal) move(slot, source, { delay: 0.3 + j * 0.05, high: 0.04 });
            // lewat: kartu diketuk di meja
            else if (i === passed) move(slot, slot, { dur: 0.25, high: 0.035, sfx: j ? '' : 'clack' });
            else if (source.pos.distanceTo(slot.pos) > 0.001) move(slot, source, { dur: 0.25 });
          });
        });
        if (reveal) sound('alert');
      }
    }
    advanceFx(e, 0);
    return true;
  }

  function camera(ent, t, seat) {
    const a = (Math.max(0, seat) * Math.PI) / 2, g = ent.g;
    g.updateMatrixWorld(true);
    const at = (y, r) => g.localToWorld(new window.THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)).toArray();
    return { pos: at(1.62, 0.72), look: at(0.72, 0.12) };
  }

  function hud(t, s, seat, { el, seatName, act: send }) {
    const tile = (id, fn) => {
      const b = el('button', 'pt-card mj-tile dm-tile mj-show', '', fn), c = document.createElement('canvas');
      c.width = 64; c.height = 128;
      const x = c.getContext('2d'); x.translate(64, 0); x.rotate(Math.PI / 2); drawFace(x, id);
      b.title = tileName(id); b.append(c);
      if (!fn) b.disabled = true;
      return b;
    };
    const over = s.phase === 'over', mine = !over && seat === s.turn, e = ends(s.chain);
    const out = t.seats.map((x, i) => {
      const row = el('div', 'ch-player' + (s.turn === i && !over ? ' turn' : ''));
      row.append(el('span', '', seatName(t, i)), el('b', '', s.counts[i] + ' kartu · menang ' + s.wins[i]));
      return row;
    });
    const msg = over ? s.msg + (s.winner === null ? '' : ': ' + seatName(t, s.winner) + (s.winner === seat ? ' 🎉' : ''))
      : (s.msg ? s.msg + '. ' : '') + (mine ? 'Giliranmu' : 'Giliran ' + seatName(t, s.turn));
    out.push(el('div', 'ch-msg', msg), el('div', 'ch-hint', e ? 'Ujung kiri: ' + e[0] + ' · ujung kanan: ' + e[1] : s.no > 1 ? 'Meja kosong' : 'Dibuka dengan balak 6'));
    if (seat >= 0) {
      const hand = el('div', 'pt-hand');
      s.hand.forEach((id) => {
        const sides = s.options.filter((m) => m.t === id).map((m) => m.side);
        const col = el('div', 'dm-col'), play = (side) => () => send({ a: 'play', t: id, side });
        col.append(tile(id, sides.length === 1 ? play(sides[0]) : null));
        // cocok di dua ujung: pilih sisinya
        if (sides.length > 1) {
          const pick = el('div', 'dm-sides');
          pick.append(el('button', '', '◀', play('l')), el('button', '', '▶', play('r')));
          col.append(pick);
        }
        if (mine && sides.length) col.classList.add('dm-ok');
        hand.append(col);
      });
      out.push(hand);
      if (mine && !s.options.length) out.push(el('button', 'pt-big', 'Lewat (tidak ada yang cocok)', () => send({ a: 'pass' })));
    }
    if (over) out.push(el('button', 'pt-big', 'Bagikan lagi', () => send({ a: 'next' })));
    if (seat >= 0) out.push(el('button', '', 'Ulang permainan', () => send({ a: 'reset' })));
    return out;
  }

  P.register('domino', {
    seats: 4, title: 'Domino', create: (ctx) => create(ctx),
    op: (t, seat, op) => act(t.s, seat, op),
    view, valid, simulate, draw, camera, hud,
    signature: (s, seat) => [s.gid, s.moves, s.phase, seat],
  });

  const api = { TILES, create, moves, act, cpu, view, valid, layout, build, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.DDDomino = api;
})();

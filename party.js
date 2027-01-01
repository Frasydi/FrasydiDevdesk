/* Aturan permainan ramai-ramai: karambol, ular tangga, kartu warna, dan masak bareng.
   Satu kerangka kursi untuk semuanya: kursi kosong dimainkan komputer. Tampilannya di partyui.js. */
(() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = Number.isFinite;
  const GAMES = {};

  /* ---------- karambol ---------- */
  const C = { h: 0.37, r: 0.016, sr: 0.022, pocket: 0.038, base: 0.27, slide: 0.23, max: 2.6 };
  const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * (C.h - 0.012), z * (C.h - 0.012)]);
  const disc = (k, x, z) => ({ k, x, z, vx: 0, vz: 0, in: false });
  function carromSetup() {
    const discs = [disc('s', 0, C.base), disc('q', 0, 0)];
    const ring = (n, dist, kind, off) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + off; discs.push(disc(kind(i), Math.cos(a) * dist, Math.sin(a) * dist)); } };
    ring(6, C.r * 2.05, (i) => (i % 2 ? 'b' : 'w'), 0);
    ring(12, C.r * 4.1, (i) => (i % 2 ? 'w' : 'b'), 0.1);
    return { discs, turn: 0, winner: null, potted: [], moving: false, msg: '' };
  }
  function carromShoot(s, x, angle, power) {
    if (s.moving || s.winner !== null || ![x, angle, power].every(num)) return false;
    const k = s.discs[0], v = 0.3 + clamp(power, 0, 1) * (C.max - 0.3);
    k.x = clamp(x, -C.slide, C.slide); k.z = s.turn ? -C.base : C.base; k.in = false;
    k.vx = Math.cos(angle) * v; k.vz = Math.sin(angle) * v;
    s.moving = true; s.potted = []; s.msg = '';
    return true;
  }
  // hasil: jumlah benturan antar buah (untuk bunyi)
  function carromStep(s, dt) {
    if (!s.moving) return 0;
    let hits = 0;
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, list = s.discs;
    const rad = (d) => (d.k === 's' ? C.sr : C.r), mass = (d) => (d.k === 's' ? 2.4 : 1);
    for (let step = 0; step < n; step++) {
      list.forEach((a, i) => {
        if (a.in) return;
        a.x += a.vx * h; a.z += a.vz * h;
        if (CORNERS.some(([px, pz]) => Math.hypot(a.x - px, a.z - pz) < C.pocket)) { a.in = true; a.vx = a.vz = 0; s.potted.push(i); return; }
        const lim = C.h - rad(a);
        if (Math.abs(a.x) > lim) { a.x = Math.sign(a.x) * lim; a.vx *= -0.75; }
        if (Math.abs(a.z) > lim) { a.z = Math.sign(a.z) * lim; a.vz *= -0.75; }
        const v = Math.hypot(a.vx, a.vz);
        if (v > 0) { const nv = Math.max(0, v - (0.35 + v * 0.5) * h), f = nv < 0.015 ? 0 : nv / v; a.vx *= f; a.vz *= f; }
      });
      for (let i = 0; i < list.length; i++) {
        const a = list[i]; if (a.in) continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j]; if (b.in) continue;
          const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = rad(a) + rad(b);
          if (d >= min || d < 1e-9) continue;
          const nx = dx / d, nz = dz / d, push = (min - d) / 2;
          a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
          const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          if (rel <= 0) continue;
          const imp = (1.92 * rel) / (1 / mass(a) + 1 / mass(b));
          a.vx -= (imp / mass(a)) * nx; a.vz -= (imp / mass(a)) * nz; b.vx += (imp / mass(b)) * nx; b.vz += (imp / mass(b)) * nz; hits++;
        }
      }
    }
    s.moving = list.some((d) => !d.in && (d.vx || d.vz));
    return hits;
  }
  const carromLeft = (s, kind) => s.discs.filter((d) => d.k === kind && !d.in).length;
  // putih milik pemain 1, hitam milik pemain 2; ratu memberi giliran tambahan
  function carromResolve(s) {
    const me = s.turn, mine = me ? 'b' : 'w', striker = s.discs[0];
    const own = s.potted.some((i) => s.discs[i].k === mine), queen = s.potted.some((i) => s.discs[i].k === 'q');
    const foul = s.potted.includes(0);
    if (foul) {
      const back = s.discs.find((d) => d.k === mine && d.in);
      if (back) Object.assign(back, { x: 0, z: 0, vx: 0, vz: 0, in: false });
      s.msg = 'Striker masuk lubang';
    } else if (queen) s.msg = 'Ratu merah masuk!';
    if (!carromLeft(s, 'w')) s.winner = 0; else if (!carromLeft(s, 'b')) s.winner = 1;
    if (foul || (!own && !queen)) s.turn = 1 - me;
    Object.assign(striker, { x: 0, z: s.turn ? -C.base : C.base, in: false, vx: 0, vz: 0 });
    s.potted = [];
  }
  function carromCpu(s, rnd = Math.random) {
    const mine = s.turn ? 'b' : 'w', bz = s.turn ? -C.base : C.base;
    let best = null;
    s.discs.forEach((o) => {
      if (o.in || (o.k !== mine && o.k !== 'q')) return;
      CORNERS.forEach(([px, pz]) => {
        const d2 = Math.hypot(px - o.x, pz - o.z), ux = (px - o.x) / d2, uz = (pz - o.z) / d2;
        const gx = o.x - ux * (C.r + C.sr), gz = o.z - uz * (C.r + C.sr);
        for (let x = -C.slide; x <= C.slide; x += 0.046) {
          const d1 = Math.hypot(gx - x, gz - bz), cut = ((gx - x) * ux + (gz - bz) * uz) / (d1 || 1);
          const score = cut * 2 - d1 - d2;
          if (cut > 0.3 && (!best || score > best.score)) best = { score, x, angle: Math.atan2(gz - bz, gx - x), power: clamp(((d1 + d2) * 0.35) / cut, 0.25, 0.8) };
        }
      });
    });
    const o = s.discs.find((d) => !d.in && d.k === mine) || s.discs[1];
    const pick = best || { x: 0, angle: Math.atan2(o.z - bz, o.x), power: 0.55 };
    return { x: pick.x, angle: pick.angle + (rnd() - 0.5) * 0.05, power: pick.power };
  }

  /* ---------- ular tangga ---------- */
  const JUMPS = { 3: 22, 8: 30, 28: 55, 40: 59, 51: 72, 63: 81, 71: 92, 17: 4, 54: 34, 62: 19, 64: 43, 87: 36, 93: 73, 98: 79 };
  const newLadder = () => ({ pos: [0, 0, 0, 0], turn: 0, die: 0, rolls: 0, last: null, winner: null, wait: 0, msg: '' });
  // lama animasi (detik): dadu, satu langkah bidak, naik tangga/meluncur di ular
  const LADDER_TIME = { roll: 1, step: 0.28, jump: 0.7 };
  // angka pada sisi kotak, urutan material BoxGeometry: +x -x +y -y +z -z
  const DIE_FACES = [2, 5, 1, 6, 3, 4];
  // putaran (x, z) yang membuat angka n menghadap ke atas
  const dieUp = (n) => [[0, 0], [0, Math.PI / 2], [-Math.PI / 2, 0], [Math.PI / 2, 0], [0, -Math.PI / 2], [Math.PI, 0]][n - 1] || [0, 0];
  function ladderMove(from, die) {
    let to = from + die;
    if (to > 100) to = 200 - to; // lewat dari 100 dipantulkan
    return { landed: to, to: JUMPS[to] || to };
  }
  // kotak yang dilewati satu per satu, termasuk berbalik di 100
  const ladderPath = (from, die) => Array.from({ length: die }, (_, i) => { const n = from + i + 1; return n > 100 ? 200 - n : n; });
  function ladderRoll(s, seat, rnd = Math.random) {
    if (s.winner !== null || seat !== s.turn || s.wait > 0) return false;
    const die = 1 + Math.floor(rnd() * 6), move = ladderMove(s.pos[seat], die);
    s.last = { seat, from: s.pos[seat], die };
    s.die = die; s.rolls++; s.pos[seat] = move.to;
    // giliran berikutnya menunggu animasi selesai
    s.wait = LADDER_TIME.roll + die * LADDER_TIME.step + (move.to === move.landed ? 0 : LADDER_TIME.jump) + 0.3;
    s.msg = move.to > move.landed ? 'Naik tangga ke ' + move.to : move.to < move.landed ? 'Digigit ular, turun ke ' + move.to : '';
    if (move.to === 100) s.winner = seat; else if (die !== 6) s.turn = (seat + 1) % 4;
    return true;
  }

  /* ---------- kartu warna ---------- */
  const COLORS = ['r', 'y', 'g', 'b'];
  function shuffle(a, rnd = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function newDeck(rnd = Math.random) {
    const deck = [];
    for (const c of COLORS) {
      deck.push({ c, v: '0' });
      for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2']) deck.push({ c, v }, { c, v });
    }
    for (let i = 0; i < 4; i++) deck.push({ c: 'w', v: 'wild' }, { c: 'w', v: '+4' });
    return shuffle(deck, rnd);
  }
  function newCards(rnd = Math.random) {
    const deck = newDeck(rnd), hands = [0, 1, 2, 3].map(() => deck.splice(0, 7));
    const first = deck.findIndex((c) => /^\d$/.test(c.v)), top = deck.splice(first, 1)[0];
    // ranks: urutan pemain yang habis kartunya; winner baru terisi saat semua peringkat sudah ada
    return { deck, pile: [top], color: top.c, hands, turn: 0, dir: 1, ranks: [], moves: 0, winner: null, drawn: null, wait: 0, msg: '' };
  }
  const playable = (card, top, color) => card.c === 'w' || card.c === color || (card.v === top.v && top.c !== 'w');
  function take(s, seat, n, rnd) {
    for (let i = 0; i < n; i++) {
      // dek habis: buangan dikocok lagi, kartu teratas tetap di meja
      if (!s.deck.length) s.deck = shuffle(s.pile.splice(0, s.pile.length - 1), rnd);
      if (s.deck.length) s.hands[seat].push(s.deck.pop());
    }
  }
  // pemain yang sudah juara dilewati
  function nextSeat(s, from, n = 1) {
    let at = from;
    for (let i = 0; i < n; i++) do at = (at + s.dir + 4) % 4; while (s.ranks.includes(at));
    return at;
  }
  function cardOp(s, seat, op, rnd = Math.random) {
    if (s.winner !== null || seat !== s.turn) return false;
    if (op.a === 'draw') {
      if (s.drawn !== null) return false;
      const before = s.hands[seat].length;
      take(s, seat, 1, rnd); s.msg = '';
      const i = s.hands[seat].length - 1;
      if (i >= before && playable(s.hands[seat][i], s.pile[s.pile.length - 1], s.color)) s.drawn = i; else s.turn = nextSeat(s, seat);
    } else if (op.a === 'pass') {
      if (s.drawn === null) return false;
      s.drawn = null; s.turn = nextSeat(s, seat);
    } else if (op.a === 'play') {
      const card = Number.isInteger(op.i) ? s.hands[seat][op.i] : null;
      if (!card || (s.drawn !== null && op.i !== s.drawn) || !playable(card, s.pile[s.pile.length - 1], s.color)) return false;
      if (card.c === 'w' && !COLORS.includes(op.color)) return false;
      s.hands[seat].splice(op.i, 1); s.pile.push(card); s.color = card.c === 'w' ? op.color : card.c; s.drawn = null;
      s.msg = s.hands[seat].length === 1 ? 'Tinggal satu kartu!' : '';
      const out = !s.hands[seat].length;
      if (out) s.ranks.push(seat);
      if (s.ranks.length === 3) {
        s.ranks.push([0, 1, 2, 3].find((i) => !s.ranks.includes(i)));
        s.winner = s.ranks[0]; s.moves++;
        return true;
      }
      if (card.v === 'rev') s.dir *= -1;
      let step = 1;
      // tinggal berdua: balik arah berlaku seperti lompati
      if (card.v === 'skip' || (card.v === 'rev' && !out && s.ranks.length === 2)) step = 2;
      if (card.v === '+2' || card.v === '+4') { take(s, nextSeat(s, seat), Number(card.v), rnd); step = 2; }
      s.turn = nextSeat(s, seat, step);
    } else return false;
    s.moves++;
    return true;
  }
  function cardCpu(s) {
    const hand = s.hands[s.turn], top = s.pile[s.pile.length - 1];
    const count = (c) => hand.filter((x) => x.c === c).length, color = COLORS.slice().sort((a, b) => count(b) - count(a))[0];
    const rank = (x) => (x.c === 'w' ? 0 : /^\d$/.test(x.v) ? 1 : 2);
    let best = -1;
    hand.forEach((card, i) => { if ((s.drawn === null || i === s.drawn) && playable(card, top, s.color) && (best < 0 || rank(card) > rank(hand[best]))) best = i; });
    if (best >= 0) return { a: 'play', i: best, color };
    return { a: s.drawn === null ? 'draw' : 'pass' };
  }
  // pemain hanya menerima kartunya sendiri
  function cardView(s, seat) {
    return { hand: seat >= 0 ? s.hands[seat] : [], counts: s.hands.map((h) => h.length), top: s.pile[s.pile.length - 1], color: s.color, turn: s.turn, dir: s.dir,
      ranks: s.ranks, moves: s.moves, winner: s.winner, drawn: seat === s.turn ? s.drawn : null, msg: s.msg };
  }

  /* ---------- masak bareng ---------- */
  const FOODS = { tomat: 'tomat', wortel: 'wortel', bunga: 'bunga matahari', ikan: 'ikan' };
  const tap = (name, n) => ({ name, n }), wait = (name, sec) => ({ name, sec });
  const RECIPES = {
    sup: { name: 'Sup tomat', need: { tomat: 1 }, fill: 0.6, steps: [tap('Potong', 5), wait('Rebus', 6), tap('Aduk', 4)] },
    jus: { name: 'Jus wortel', need: { wortel: 1 }, fill: 0.4, steps: [tap('Kupas', 4), tap('Blender', 6)] },
    bakar: { name: 'Ikan bakar', need: { ikan: 1 }, fill: 0.8, steps: [tap('Bumbui', 3), wait('Bakar sisi pertama', 6), tap('Balik ikan', 1), wait('Bakar sisi kedua', 5), tap('Sajikan', 1)] },
    pesta: { name: 'Hidangan pesta', need: { ikan: 1, tomat: 1, wortel: 1, bunga: 1 }, fill: 1, steps: [tap('Potong', 10), wait('Panggang', 8), tap('Aduk', 6), tap('Hias dengan biji bunga', 4)] },
  };
  const BURN = 5;
  const canCook = (stock, id) => Object.entries(RECIPES[id].need).every(([k, n]) => (stock[k] || 0) >= n);
  const newCooking = () => ({ recipe: null, i: 0, count: 0, t: 0, result: '', served: 0 });
  // hasil true saat masakan siap diangkat atau gosong
  function cookStep(s, dt) {
    if (!s.recipe) return false;
    const step = RECIPES[s.recipe].steps[s.i];
    if (!step.sec) return false;
    const before = s.t; s.t += dt;
    if (s.t >= step.sec + BURN) { Object.assign(s, { recipe: null, result: 'gosong' }); return true; }
    return before < step.sec && s.t >= step.sec;
  }
  function cookOp(s, op) {
    if (op.a === 'start') {
      if (s.recipe || !Object.hasOwn(RECIPES, op.recipe)) return false;
      Object.assign(s, { recipe: op.recipe, i: 0, count: 0, t: 0, result: '' }); return true;
    }
    if (op.a !== 'tap' || !s.recipe) return false;
    const steps = RECIPES[s.recipe].steps, step = steps[s.i];
    if (step.sec) { if (s.t < step.sec) return false; } else if (++s.count < step.n) return true;
    s.i++; s.count = 0; s.t = 0;
    if (s.i >= steps.length) { s.result = s.recipe; s.recipe = null; s.served++; }
    return true;
  }

  /* ---------- kursi (dipakai semua permainan, juga balapan di rc.js) ---------- */
  const register = (type, def) => { GAMES[type] = def; };
  const newTable = (type, ctx) => {
    const def = GAMES[type];
    return { type, ctx, seats: Array(def.seats).fill(null), names: Array(def.seats).fill(''), s: def.create(ctx) };
  };
  function seatOp(t, from, name, op) {
    const def = GAMES[t.type], at = t.seats.indexOf(from);
    if (op.a === 'sit') {
      const free = t.seats.indexOf(null);
      if (at >= 0 || free < 0) return false;
      t.seats[free] = from; t.names[free] = name; return true;
    }
    if (at < 0) return false;
    if (op.a === 'leave') { t.seats[at] = null; t.names[at] = ''; return true; }
    if (op.a === 'reset') { t.s = def.create(t.ctx); return true; }
    return def.op(t, at, op);
  }

  register('karambol', {
    seats: 2, title: 'Karambol', create: carromSetup,
    op: (t, seat, op) => op.a === 'shot' && seat === t.s.turn && carromShoot(t.s, op.x, op.angle, op.power),
    view: (s) => s,
    valid: (s) => Array.isArray(s.discs) && s.discs.length === 20 && s.discs.every((d) => d && [d.x, d.z, d.vx, d.vz].every(num)),
  });
  register('ular', {
    seats: 4, title: 'Ular tangga', create: newLadder,
    op: (t, seat, op) => op.a === 'roll' && ladderRoll(t.s, seat),
    view: (s) => s,
    valid: (s) => Array.isArray(s.pos) && s.pos.length === 4 && s.pos.every((p) => Number.isInteger(p) && p >= 0 && p <= 100),
  });
  register('kartu', {
    seats: 4, title: 'Kartu warna', create: () => newCards(),
    op: (t, seat, op) => cardOp(t.s, seat, op),
    view: cardView,
    valid: (s) => Array.isArray(s.hand) && s.hand.length <= 108 && s.hand.every((c) => c && typeof c.v === 'string' && typeof c.c === 'string')
      && Array.isArray(s.counts) && Array.isArray(s.ranks) && !!s.top && typeof s.top.v === 'string',
  });
  register('masak', {
    seats: 4, title: 'Masak bareng', create: newCooking,
    op: (t, seat, op) => cookOp(t.s, op),
    view: (s) => s,
    valid: (s) => s.recipe === null || (Object.hasOwn(RECIPES, s.recipe) && !!RECIPES[s.recipe].steps[s.i]),
  });

  const api = { C, CORNERS, carromSetup, carromShoot, carromStep, carromResolve, carromCpu, carromLeft,
    JUMPS, DIE_FACES, dieUp, LADDER_TIME, newLadder, ladderMove, ladderPath, ladderRoll, COLORS, newCards, newDeck, playable, cardOp, cardCpu, cardView,
    RECIPES, FOODS, BURN, canCook, newCooking, cookOp, cookStep, register, newTable, seatOp, GAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.DDParty = api;
})();

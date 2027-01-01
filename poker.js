/* Meja poker (Texas Hold'em, chip mainan): 4 kursi, blind 5/10, modal 1000, chip habis diisi ulang.
   Kursi & jaringannya menumpang kerangka party.js; tiap pemain hanya menerima kartunya sendiri. */
(() => {
  const P = typeof window === 'undefined' ? require('./party.js') : window.DDParty;

  const SB = 5, BB = 10, STACK = 1000;
  // kartu 0-51: angka = k % 13 (0 = dua, 12 = As), jenis = k / 13
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const SUITS = ['♠', '♥', '♦', '♣'];
  const HANDS = ['Kartu tinggi', 'Sepasang', 'Dua pasang', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  const isCard = (k) => Number.isInteger(k) && k >= 0 && k < 52;
  const cardName = (k) => RANKS[k % 13] + SUITS[Math.floor(k / 13)];

  function straightHigh(ranks) {
    const has = new Set(ranks);
    if (has.has(12)) has.add(-1);
    for (let hi = 12; hi >= 3; hi--) if ([0, 1, 2, 3, 4].every((d) => has.has(hi - d))) return hi;
    return -1;
  }
  // nilai terbaik dari 2-7 kartu; makin besar makin kuat
  function score(cards) {
    const value = (cat, list) => [0, 1, 2, 3, 4].reduce((v, i) => v * 13 + (list[i] || 0), cat);
    const ranks = cards.map((k) => k % 13).sort((a, b) => b - a);
    const flush = [0, 1, 2, 3].map((s) => cards.filter((k) => Math.floor(k / 13) === s).map((k) => k % 13).sort((a, b) => b - a)).find((l) => l.length >= 5);
    if (flush && straightHigh(flush) >= 0) return value(8, [straightHigh(flush)]);
    const count = new Map();
    ranks.forEach((r) => count.set(r, (count.get(r) || 0) + 1));
    const groups = [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const [top, n] = groups[0], second = groups[1] || [0, 0];
    const kickers = (skip, len) => ranks.filter((r) => !skip.includes(r)).slice(0, len);
    if (n === 4) return value(7, [top, ...kickers([top], 1)]);
    if (n === 3 && second[1] >= 2) return value(6, [top, second[0]]);
    if (flush) return value(5, flush.slice(0, 5));
    if (straightHigh(ranks) >= 0) return value(4, [straightHigh(ranks)]);
    if (n === 3) return value(3, [top, ...kickers([top], 2)]);
    if (n === 2 && second[1] === 2) return value(2, [top, second[0], ...kickers([top, second[0]], 1)]);
    if (n === 2) return value(1, [top, ...kickers([top], 3)]);
    return value(0, ranks.slice(0, 5));
  }
  const category = (v) => Math.floor(v / 13 ** 5);

  /* ---------- aturan ---------- */
  const SEATS = [0, 1, 2, 3];
  const pot = (s) => s.paid.reduce((a, b) => a + b, 0);
  const live = (s) => SEATS.filter((i) => !s.folded[i]);
  const after = (seat) => [1, 2, 3, 4].map((d) => (seat + d) % 4);
  const canRaise = (s, seat) => !s.acted[seat] && s.chips[seat] > s.bet - s.bets[seat];

  function pay(s, seat, amount) {
    const n = Math.min(amount, s.chips[seat]);
    s.chips[seat] -= n; s.bets[seat] += n; s.paid[seat] += n;
  }
  function deal(s, rnd) {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    s.chips = s.chips.map((c) => c || STACK);
    s.hand++; s.dealer = (s.dealer + 1) % 4; s.deck = deck;
    s.hands = SEATS.map(() => deck.splice(0, 2));
    Object.assign(s, { board: [], bets: [0, 0, 0, 0], paid: [0, 0, 0, 0], folded: [false, false, false, false], acted: [false, false, false, false],
      bet: BB, minRaise: BB, phase: 'preflop', won: null, msg: '' });
    pay(s, (s.dealer + 1) % 4, SB);
    pay(s, (s.dealer + 2) % 4, BB);
    advance(s, (s.dealer + 2) % 4);
  }
  function create(ctx, rnd = Math.random) {
    const s = { gid: Math.floor(rnd() * 1e9), chips: [STACK, STACK, STACK, STACK], dealer: Math.floor(rnd() * 4), hand: 0, moves: 0, turn: 0 };
    deal(s, rnd);
    return s;
  }

  function finish(s) {
    const left = live(s), won = [0, 0, 0, 0];
    if (left.length === 1) { won[left[0]] = pot(s); s.msg = 'Semua lain fold.'; } else {
      const scores = SEATS.map((i) => (s.folded[i] ? -1 : score([...s.hands[i], ...s.board])));
      // pot sampingan: tiap tingkat taruhan diperebutkan hanya oleh yang ikut membayarnya
      const levels = [...new Set(left.map((i) => s.paid[i]))].sort((a, b) => a - b);
      let prev = 0;
      levels.forEach((level, n) => {
        const top = n === levels.length - 1 ? Infinity : level;
        const amount = s.paid.reduce((sum, p) => sum + Math.min(p, top) - Math.min(p, prev), 0);
        const in_ = left.filter((i) => s.paid[i] >= level), best = Math.max(...in_.map((i) => scores[i]));
        const winners = after(s.dealer).filter((i) => in_.includes(i) && scores[i] === best);
        winners.forEach((i, k) => { won[i] += Math.floor(amount / winners.length) + (k < amount % winners.length ? 1 : 0); });
        prev = level;
      });
      s.msg = 'Adu kartu: ' + HANDS[category(Math.max(...scores))] + '.';
    }
    won.forEach((n, i) => { s.chips[i] += n; });
    s.won = won; s.phase = 'over';
  }
  function nextStreet(s) {
    if (s.phase === 'river') { finish(s); return; }
    const n = s.phase === 'preflop' ? 3 : 1;
    s.phase = s.phase === 'preflop' ? 'flop' : s.phase === 'flop' ? 'turn' : 'river';
    s.board.push(...s.deck.splice(0, n));
    s.bets = [0, 0, 0, 0]; s.acted = [false, false, false, false]; s.bet = 0; s.minRaise = BB;
    advance(s, s.dealer);
  }
  // cari pemain berikutnya yang masih harus bertindak; bila tak ada, lanjut ke kartu berikutnya
  function advance(s, from) {
    if (live(s).length === 1) { finish(s); return; }
    const able = live(s).filter((i) => s.chips[i] > 0);
    const next = after(from).find((i) => able.includes(i) && (s.bets[i] < s.bet || (!s.acted[i] && able.length > 1)));
    if (next === undefined) nextStreet(s); else s.turn = next;
  }

  function act(s, seat, op, rnd = Math.random) {
    if (op.a === 'next') {
      if (s.phase !== 'over') return false;
      deal(s, rnd); s.moves++;
      return true;
    }
    if (s.phase === 'over' || seat !== s.turn) return false;
    const need = s.bet - s.bets[seat];
    if (op.a === 'fold') s.folded[seat] = true;
    else if (op.a === 'call') pay(s, seat, need);
    else if (op.a === 'raise') {
      const to = op.to, max = s.bets[seat] + s.chips[seat];
      if (!canRaise(s, seat) || !Number.isInteger(to) || to <= s.bet || to > max || (to - s.bet < s.minRaise && to !== max)) return false;
      // all-in yang kurang dari satu kenaikan penuh tidak membuka taruhan lagi
      if (to - s.bet >= s.minRaise) { s.minRaise = to - s.bet; s.acted = [false, false, false, false]; }
      s.bet = to; pay(s, seat, to - s.bets[seat]);
    } else return false;
    s.acted[seat] = true; s.moves++;
    advance(s, seat);
    return true;
  }

  function strength(s, seat) {
    const [a, b] = s.hands[seat], x = a % 13, y = b % 13;
    if (!s.board.length) {
      return Math.min(1, (x + y) / 40 + (x === y ? 0.4 + x / 40 : 0) + (Math.floor(a / 13) === Math.floor(b / 13) ? 0.08 : 0) + (Math.abs(x - y) === 1 ? 0.05 : 0));
    }
    const cat = category(score([...s.hands[seat], ...s.board]));
    // kombinasi yang sudah ada di meja dipunyai semua orang
    if (cat <= category(score(s.board))) return 0.15 + Math.max(x, y) / 60;
    return [0.15, 0.5, 0.7, 0.78, 0.83, 0.87, 0.93, 0.97, 1][cat];
  }
  function cpu(s, seat, rnd = Math.random) {
    const power = strength(s, seat) + (rnd() - 0.5) * 0.15, need = Math.min(s.bet - s.bets[seat], s.chips[seat]);
    if (power > 0.72 && canRaise(s, seat) && rnd() < 0.5) {
      const to = Math.min(s.bets[seat] + s.chips[seat], s.bet + Math.max(s.minRaise, Math.round(pot(s) / 20) * 10));
      return { a: 'raise', to };
    }
    if (!need || power > 0.18 + (need / (pot(s) + need)) * 0.5 + (need / (s.chips[seat] + need)) * 0.35) return { a: 'call' };
    return { a: 'fold' };
  }

  function view(s, seat) {
    const mine = seat >= 0, shown = s.phase === 'over' && live(s).length > 1;
    return {
      gid: s.gid, no: s.hand, hand: mine ? s.hands[seat].slice() : [], board: s.board.slice(), chips: s.chips.slice(), bets: s.bets.slice(), pot: pot(s),
      folded: s.folded.slice(), dealer: s.dealer, turn: s.turn, phase: s.phase, bet: s.bet, minRaise: s.minRaise, canRaise: mine && canRaise(s, seat),
      reveal: shown ? s.hands.map((h, i) => (s.folded[i] ? null : h.slice())) : null, won: s.won, moves: s.moves, msg: s.msg,
    };
  }
  const cards = (l, max) => Array.isArray(l) && l.length <= max && l.every(isCard);
  const four = (l, ok) => Array.isArray(l) && l.length === 4 && l.every(ok);
  const amount = (n) => Number.isInteger(n) && n >= 0;
  const valid = (v) => cards(v.hand, 2) && cards(v.board, 5) && four(v.chips, amount) && four(v.bets, amount) && four(v.folded, (x) => typeof x === 'boolean')
    && [v.pot, v.bet, v.minRaise, v.no].every(amount) && [v.turn, v.dealer].every((n) => amount(n) && n < 4)
    && (v.reveal === null || four(v.reveal, (h) => h === null || cards(h, 2))) && (v.won === null || four(v.won, amount));

  function simulate(id, t, dt, env) {
    const s = t.s;
    if (env.guest || !env.humans || s.phase === 'over' || t.seats[s.turn] !== null) { t.think = 0; return; }
    t.think = (t.think || 0) + dt;
    // sesudah kartu baru dibagikan, beri waktu untuk animasinya
    if (t.think < (s.acted.some(Boolean) ? 0.9 : 2)) return;
    t.think = 0;
    act(s, s.turn, cpu(s, s.turn));
    env.broadcast();
  }

  /* ---------- gambar kartu (dipakai di meja dan di HUD) ---------- */
  function drawFace(c, k) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (k < 0) {
      c.fillStyle = '#f8fafc'; c.fillRect(0, 0, 48, 64);
      c.fillStyle = '#9f1239'; c.fillRect(4, 4, 40, 56);
      return;
    }
    const suit = Math.floor(k / 13);
    c.fillStyle = '#f8fafc'; c.fillRect(0, 0, 48, 64);
    c.fillStyle = suit === 1 || suit === 2 ? '#b91c1c' : '#111827';
    c.font = '800 24px sans-serif'; c.fillText(RANKS[k % 13], 24, 18);
    c.font = '30px serif'; c.fillText(SUITS[suit], 24, 45);
  }

  /* ---------- model ---------- */
  const TOP = 0.722, CW = 0.07, CH = 0.098;
  const faces = new Map();
  let shared = null;
  function kit(T) {
    if (!shared) shared = { geo: new T.BoxGeometry(CW, 0.004, CH), edge: new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 }) };
    return shared;
  }
  function faceMat(T, k) {
    if (!faces.has(k)) faces.set(k, new T.MeshStandardMaterial({ color: 0xbdbdbd, roughness: 0.8, map: window.DDPartyApp.canvasMap(T, 48, 64, (c) => drawFace(c, k)) }));
    return faces.get(k);
  }

  function build(T) {
    const { part, box, dyn } = window.DDPartyApp, k = kit(T), g = new T.Group(), wood = 0x4a2f1c;
    part(T, g, new T.CylinderGeometry(0.55, 0.55, 0.05, 40), wood, 0, 0.69, 0);
    part(T, g, new T.CylinderGeometry(0.5, 0.5, 0.008, 40), 0x14532d, 0, TOP - 0.006, 0, { roughness: 1 });
    const rim = part(T, g, new T.TorusGeometry(0.525, 0.025, 10, 48), 0x1c1917, 0, TOP - 0.008, 0); rim.rotation.x = Math.PI / 2;
    part(T, g, new T.CylinderGeometry(0.07, 0.09, 0.64, 16), wood, 0, 0.345, 0);
    part(T, g, new T.CylinderGeometry(0.28, 0.3, 0.035, 24), wood, 0, 0.018, 0);
    const card = (parent, name, x, z) => {
      const m = new T.Mesh(k.geo, [k.edge, k.edge, k.edge, k.edge, k.edge, k.edge]);
      m.name = name; m.position.set(x, TOP + 0.002, z); m.userData.home = m.position.clone(); m.receiveShadow = true; m.visible = false; parent.add(dyn(m));
    };
    const chips = (parent, name, color, x, z) => {
      const m = box(T, parent, 0.04, 0.01, 0.04, color, x, TOP + 0.005, z);
      m.geometry = new T.CylinderGeometry(0.024, 0.024, 0.01, 20); m.name = name; m.userData.home = m.position.clone(); m.visible = false; dyn(m);
    };
    for (let seat = 0; seat < 4; seat++) {
      const side = new T.Group(); side.rotation.y = (seat * Math.PI) / 2; side.userData.dyn = true;
      [0, 1].forEach((i) => card(side, 'pk' + seat + 'h' + i, (i - 0.5) * (CW + 0.008), 0.38));
      chips(side, 'pk' + seat + 'chips', [0xdc2626, 0x2563eb, 0xeab308, 0x7c3aed][seat], 0.13, 0.38);
      chips(side, 'pk' + seat + 'bet', 0xf8fafc, 0, 0.25);
      // chip yang sedang melayang: taruhan dan kemenangan
      chips(side, 'pk' + seat + 'fly', 0xf8fafc, 0, 0.25);
      chips(side, 'pk' + seat + 'win', 0x16a34a, 0, 0);
      ['fly', 'win'].forEach((n) => { side.getObjectByName('pk' + seat + n).scale.y = 3; });
      g.add(side);
    }
    const mid = new T.Group(); mid.name = 'pkmid'; mid.userData.dyn = true;
    for (let i = 0; i < 5; i++) card(mid, 'pkb' + i, (i - 2) * (CW + 0.008), 0);
    chips(mid, 'pkpot', 0x16a34a, 0, -0.14);
    g.add(mid);
    const button = part(T, g, new T.CylinderGeometry(0.028, 0.028, 0.008, 24), 0xfacc15, 0, TOP + 0.004, 0); button.name = 'pkd'; dyn(button);
    return g;
  }

  const sound = (name) => { const S = typeof window !== 'undefined' && window.SFX; if (S && S.play) S.play(name); };

  /* ---------- animasi ---------- */
  function tween(e, f) {
    const m = f.m;
    if (f.delay > 0) { if (f.hide) m.visible = false; return false; }
    if (f.sfx) { sound(f.sfx); f.sfx = ''; }
    f.t = Math.min(1, f.t + e.step / f.dur);
    const k = 1 - (1 - f.t) * (1 - f.t), left = 1 - k;
    m.visible = true;
    m.position.lerpVectors(f.from, f.to, k);
    m.position.y += Math.sin(k * Math.PI) * f.high;
    // flip: terbalik lalu membuka; close: terbuka lalu menutup
    m.rotation.set(0, f.spin ? left * Math.PI * 2 : 0, f.flip ? left * Math.PI : f.close ? k * Math.PI : 0);
    if (f.t < 1) return false;
    m.rotation.set(0, 0, 0);
    if (f.gone) m.visible = false;
    if (f.done) f.done();
    return true;
  }
  function advanceFx(e, dt) {
    e.step = dt;
    e.fx = e.fx.filter((f) => { if (f.delay > 0) f.delay -= dt; return !tween(e, f); });
  }
  // keadaan baru datang: selesaikan dulu gerakan lama
  function finishFx(e) {
    e.step = 99;
    e.fx.forEach((f) => { f.delay = 0; f.sfx = ''; tween(e, f); });
    e.fx = [];
  }

  function draw(e, t, dt, seat) {
    const T = window.THREE, g = e.g;
    if (!g.getObjectByName('pkmid')) return false;
    if (!e.fx) e.fx = [];
    const key = [t.s.gid, t.s.moves, seat].join();
    if (e.pk === key) {
      if (!e.fx.length) return false;
      advanceFx(e, dt);
      return true;
    }
    finishFx(e);
    const v = t.s.deck ? view(t.s, seat) : t.s, was = e.prev;
    e.pk = key; e.prev = v;
    const me = Math.max(0, seat), quarter = Math.PI / 2;
    const get = (name) => g.getObjectByName(name);
    const anim = (m, from, to, o) => {
      const f = { m, from: from.clone(), to: to.clone(), t: 0, delay: 0, dur: 0.35, high: 0.06, ...o };
      e.fx.push(f);
      if (f.hide && f.delay > 0) m.visible = false;
    };
    const put = (name, k) => {
      const m = get(name);
      m.visible = k !== undefined;
      m.position.copy(m.userData.home); m.rotation.set(0, 0, 0);
      if (m.visible) { const list = m.material.slice(); list[2] = faceMat(T, k); list[3] = faceMat(T, -1); m.material = list; }
    };
    const stack = (name, value) => {
      const m = get(name), n = Math.min(14, Math.ceil(value / 100));
      m.visible = n > 0; m.scale.y = n || 1; m.position.set(m.userData.home.x, TOP + n * 0.005, m.userData.home.z);
    };
    // titik pada sudut meja tertentu, dinyatakan dalam koordinat grup yang diputar `turn`
    const point = (angle, r, turn, y = TOP + 0.03) => new T.Vector3(Math.sin(angle - turn) * r, y, Math.cos(angle - turn) * r);

    const fresh = !!was && (was.gid !== v.gid || was.no !== v.no);
    const acted = !!was && !fresh && was.moves !== v.moves;
    const newCards = acted ? v.board.length - was.board.length : 0;
    const ended = acted && v.phase === 'over' && was.phase !== 'over';
    const street = newCards > 0 || ended;
    const runout = street ? 0.65 + newCards * 0.25 : 0;

    for (let i = 0; i < 4; i++) {
      const known = i === seat ? v.hand : v.reveal && v.reveal[i], turn = i * quarter;
      [0, 1].forEach((c) => put('pk' + i + 'h' + c, v.folded[i] ? undefined : known ? known[c] : -1));
      stack('pk' + i + 'chips', v.chips[i]);
      stack('pk' + i + 'bet', v.phase === 'over' ? 0 : v.bets[i]);
      get('pk' + i + 'fly').visible = get('pk' + i + 'win').visible = false;
    }
    for (let i = 0; i < 5; i++) put('pkb' + i, v.board[i]);
    stack('pkpot', v.phase === 'over' ? 0 : v.pot);
    // kartu meja menghadap penonton
    get('pkmid').rotation.y = me * quarter;

    const button = get('pkd'), spotD = new T.Vector3(-0.13, TOP + 0.004, 0.38).applyAxisAngle(new T.Vector3(0, 1, 0), v.dealer * quarter);
    const oldD = button.position.clone();
    button.position.copy(spotD);
    if (was && oldD.distanceTo(spotD) > 0.001) anim(button, oldD, spotD, { dur: 0.5, high: 0.1 });
    if (!was) return true;

    for (let i = 0; i < 4; i++) {
      const turn = i * quarter, chips = get('pk' + i + 'chips'), bet = get('pk' + i + 'bet'), fly = get('pk' + i + 'fly');
      const pocket = chips.userData.home.clone().setY(TOP + 0.02), table = bet.userData.home.clone().setY(TOP + 0.01), middle = point(me * quarter + Math.PI, 0.14, turn, TOP + 0.01);
      const paid = fresh ? v.bets[i] : acted ? was.chips[i] + (ended ? v.won[i] : 0) - v.chips[i] : 0;
      const cards = [0, 1].map((c) => get('pk' + i + 'h' + c));

      if (fresh) {
        // bagikan satu per satu, mulai dari kiri bandar
        cards.forEach((m, c) => {
          if (v.folded[i]) return;
          anim(m, point(v.dealer * quarter, 0.2, turn), m.userData.home, { delay: 0.35 + (c * 4 + ((i - v.dealer + 3) % 4)) * 0.12, high: 0.1, spin: true, hide: true, sfx: 'clack' });
        });
      }
      if (paid > 0) {
        if (!street) { stack(bet.name, fresh ? 0 : was.bets[i]); }
        anim(fly, pocket, table, { delay: fresh ? 0.1 : 0, high: 0.09, gone: true, sfx: 'clack', done: street ? null : () => stack(bet.name, v.bets[i]) });
      }
      // putaran taruhan selesai: chip di depan pemain didorong ke pot
      if (street && (paid > 0 || was.bets[i] > 0)) anim(fly, table, middle, { delay: paid > 0 ? 0.4 : 0.1, high: 0.05, gone: true, sfx: 'clack' });

      if (acted && v.folded[i] && !was.folded[i]) {
        cards.forEach((m, c) => {
          m.visible = true;
          anim(m, m.userData.home, point(v.dealer * quarter, 0.14, turn), { delay: c * 0.06, dur: 0.45, close: i === seat, gone: true });
        });
      } else if (acted && !street && was.turn === i && paid <= 0) {
        // check: kartu diketuk di meja
        cards.forEach((m) => anim(m, m.userData.home, m.userData.home, { dur: 0.25, high: 0.035, sfx: 'clack' }));
      }
      if (ended && v.reveal && v.reveal[i] && i !== seat) cards.forEach((m, c) => anim(m, m.userData.home, m.userData.home, { delay: runout + c * 0.1, dur: 0.45, high: 0.09, flip: true }));
      if (ended && v.won[i] > 0) {
        const win = get('pk' + i + 'win');
        stack(chips.name, v.chips[i] - v.won[i]);
        stack('pkpot', was.pot);
        anim(win, middle, pocket, { delay: runout + 0.9, dur: 0.7, high: 0.12, gone: true, sfx: 'clack', done: () => { stack(chips.name, v.chips[i]); get('pkpot').visible = false; } });
      }
    }
    for (let i = v.board.length - Math.max(0, newCards); i < v.board.length; i++) {
      const m = get('pkb' + i), order = i - (v.board.length - newCards);
      anim(m, point(v.dealer * quarter, 0.24, me * quarter), m.userData.home, { delay: 0.65 + order * 0.25, dur: 0.4, high: 0.1, flip: true, hide: true, sfx: 'clack' });
    }
    // langsung pasang posisi awal, supaya benda tidak sempat terlihat di tujuan
    advanceFx(e, 0);
    return true;
  }

  function camera(ent, t, seat) {
    const a = (Math.max(0, seat) * Math.PI) / 2, g = ent.g;
    g.updateMatrixWorld(true);
    const at = (y, r) => g.localToWorld(new window.THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)).toArray();
    return { pos: at(1.6, 0.75), look: at(0.72, 0.1) };
  }

  function hud(t, s, seat, { el, seatName, act: send }) {
    const cardEl = (k) => {
      const b = el('button', 'pt-card mj-tile mj-show'), c = document.createElement('canvas');
      c.width = 48; c.height = 64; drawFace(c.getContext('2d'), k); b.title = k < 0 ? 'Tertutup' : cardName(k); b.disabled = true; b.append(c);
      return b;
    };
    const strip = (label, list) => { const row = el('div', 'pt-hand'); row.append(el('span', '', label), ...list.map(cardEl)); return row; };
    const over = s.phase === 'over';
    const out = t.seats.map((x, i) => {
      const row = el('div', 'ch-player' + (s.turn === i && !over ? ' turn' : ''));
      const state = over ? (s.won[i] ? ' · +' + s.won[i] : '') : s.folded[i] ? ' · fold' : !s.chips[i] ? ' · all-in' : s.bets[i] ? ' · taruh ' + s.bets[i] : '';
      row.append(el('span', '', (s.dealer === i ? 'Ⓓ ' : '') + seatName(t, i)), el('b', '', s.chips[i] + ' chip' + state));
      return row;
    });
    out.push(el('div', 'ch-msg', over ? s.msg : seat === s.turn ? 'Giliranmu' : 'Giliran ' + seatName(t, s.turn)), el('div', 'ch-hint', 'Pot: ' + s.pot));
    if (s.board.length) out.push(strip('Meja:', s.board));
    if (s.reveal) s.reveal.forEach((h, i) => { if (h && i !== seat) out.push(strip(seatName(t, i) + ' (' + HANDS[category(score([...h, ...s.board]))] + '):', h)); });
    if (seat < 0) return out;
    out.push(strip(s.folded[seat] ? 'Kartumu (fold):' : s.board.length ? 'Kartumu (' + HANDS[category(score([...s.hand, ...s.board]))] + '):' : 'Kartumu:', s.hand));
    if (!over && seat === s.turn) {
      const need = s.bet - s.bets[seat], max = s.bets[seat] + s.chips[seat];
      out.push(el('button', 'pt-big', !need ? 'Check' : need >= s.chips[seat] ? 'Call all-in ' + s.chips[seat] : 'Call ' + need, () => send({ a: 'call' })));
      if (s.canRaise) {
        const least = Math.min(max, s.bet + s.minRaise), full = Math.min(max, Math.max(least, s.bet + s.pot + need));
        [...new Set([least, full, max])].forEach((to) => out.push(el('button', '', to === max ? 'All-in ' + to : 'Naik ke ' + to, () => send({ a: 'raise', to }))));
      }
      out.push(el('button', '', 'Fold', () => send({ a: 'fold' })));
    }
    if (over) out.push(el('button', 'pt-big', 'Bagikan lagi', () => send({ a: 'next' })));
    out.push(el('button', '', 'Ulang permainan', () => send({ a: 'reset' })));
    return out;
  }

  P.register('poker', {
    seats: 4, title: 'Poker', create: (ctx) => create(ctx),
    op: (t, seat, op) => act(t.s, seat, op),
    view, valid, simulate, draw, camera, hud,
    signature: (s, seat) => [s.gid, s.moves, s.phase, seat],
  });

  const api = { score, category, create, act, cpu, view, valid, build, draw, cardName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.DDPoker = api;
})();

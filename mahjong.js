/* Meja mahjong (aturan ringkas): 136 ubin tanpa bunga, 13 ubin di tangan, Chow / Pung / Kong / Hu.
   Menang = 4 set + sepasang, atau tujuh pasang. Tanpa hitungan poin; tumpukan habis berarti seri.
   Kursi & jaringannya menumpang kerangka party.js; tiap pemain hanya menerima ubinnya sendiri. */
(() => {
  const P = typeof window === 'undefined' ? require('./party.js') : window.DDParty;

  // 0-8 karakter, 9-17 lingkaran, 18-26 bambu, 27-30 angin, 31-33 naga
  const KINDS = 34;
  const SUITS = ['Karakter', 'Lingkaran', 'Bambu'];
  const HONORS = ['Angin Timur', 'Angin Selatan', 'Angin Barat', 'Angin Utara', 'Naga Merah', 'Naga Hijau', 'Naga Putih'];
  const WINDS = ['Timur', 'Selatan', 'Barat', 'Utara'];
  const isKind = (k) => Number.isInteger(k) && k >= 0 && k < KINDS;
  const tileName = (k) => (k < 27 ? (k % 9) + 1 + ' ' + SUITS[Math.floor(k / 9)] : HONORS[k - 27]);
  const count = (list) => list.reduce((c, k) => { c[k]++; return c; }, Array(KINDS).fill(0));
  const sorted = (list) => list.slice().sort((a, b) => a - b);

  function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function create(ctx, rnd = Math.random) {
    const wall = shuffle(Array.from({ length: KINDS * 4 }, (_, i) => i % KINDS), rnd);
    const s = { gid: Math.floor(rnd() * 1e9), wall, hands: [0, 1, 2, 3].map(() => wall.splice(0, 13)), melds: [[], [], [], []], discards: [[], [], [], []],
      turn: 0, phase: 'discard', drawn: null, last: null, claims: {}, answers: {}, winner: null, self: false, moves: 0, msg: '', order: [] };
    drawTile(s, 0);
    return s;
  }
  function drawTile(s, seat) {
    s.turn = seat; s.claims = {}; s.answers = {};
    if (!s.wall.length) { s.phase = 'over'; s.drawn = null; s.msg = 'Tumpukan habis, seri'; return; }
    s.drawn = s.wall.pop(); s.hands[seat].push(s.drawn); s.phase = 'discard';
  }

  function sets(c) {
    const i = c.findIndex((n) => n > 0);
    if (i < 0) return true;
    if (c[i] >= 3) { c[i] -= 3; const ok = sets(c); c[i] += 3; if (ok) return true; }
    if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
      c[i]--; c[i + 1]--; c[i + 2]--;
      const ok = sets(c);
      c[i]++; c[i + 1]++; c[i + 2]++;
      if (ok) return true;
    }
    return false;
  }
  function canWin(hand, melds = 0) {
    if (hand.length !== 14 - 3 * melds) return false;
    const c = count(hand);
    if (!melds && c.every((n) => n % 2 === 0)) return true;
    return c.some((n, i) => {
      if (n < 2) return false;
      c[i] -= 2; const ok = sets(c); c[i] += 2;
      return ok;
    });
  }
  // awal urutan yang bisa dibentuk bersama ubin buangan
  function chows(hand, tile) {
    if (tile >= 27) return [];
    const c = count(hand), base = tile - (tile % 9);
    return [tile - 2, tile - 1, tile].filter((a) => a >= base && a <= base + 6 && [a, a + 1, a + 2].every((k) => k === tile || c[k] > 0));
  }
  function claimsFor(s, seat, from, tile) {
    const hand = s.hands[seat], n = count(hand)[tile], o = {};
    if (canWin([...hand, tile], s.melds[seat].length)) o.hu = true;
    if (n >= 2) o.pung = true;
    if (n >= 3 && s.wall.length) o.kong = true;
    if (seat === (from + 1) % 4) { const list = chows(hand, tile); if (list.length) o.chow = list; }
    return Object.keys(o).length ? o : null;
  }
  // kong milik sendiri: empat di tangan, atau menambah pung yang sudah dibuka
  function selfKongs(s, seat) {
    if (s.phase !== 'discard' || seat !== s.turn || s.drawn === null || !s.wall.length) return [];
    const c = count(s.hands[seat]);
    return c.map((n, k) => (n === 4 || (n && s.melds[seat].some((m) => m.k === 'p' && m.t === k)) ? k : -1)).filter((k) => k >= 0);
  }
  const canSelfHu = (s, seat) => s.phase === 'discard' && seat === s.turn && s.drawn !== null && canWin(s.hands[seat], s.melds[seat].length);

  const remove = (hand, k, n = 1) => { for (let i = 0; i < n; i++) hand.splice(hand.indexOf(k), 1); };
  const RANK = { skip: 0, chow: 1, pung: 2, kong: 2, hu: 3 };
  const best = (o) => (o.hu ? 3 : o.pung || o.kong ? 2 : 1);

  function win(s, seat, self) {
    s.winner = seat; s.self = self; s.phase = 'over'; s.claims = {}; s.answers = {};
    s.msg = self ? 'Hu dari ambilan sendiri!' : 'Hu dari buangan!';
  }
  // jalankan klaim begitu tak ada lagi pemain yang bisa mendahului
  function resolve(s) {
    const from = s.last.seat, order = (seat) => (seat - from + 4) % 4;
    const ahead = (a, b) => a.rank > b.rank || (a.rank === b.rank && order(a.seat) < order(b.seat));
    let top = { rank: 0, seat: -1 };
    Object.entries(s.answers).forEach(([k, v]) => { const x = { rank: RANK[v.a], seat: Number(k), ...v }; if (x.rank && (top.seat < 0 || ahead(x, top))) top = x; });
    const open = Object.keys(s.claims).map(Number).filter((k) => !s.answers[k]);
    if (open.some((k) => top.seat < 0 || ahead({ rank: best(s.claims[k]), seat: k }, top))) return;
    if (top.seat < 0) { drawTile(s, (from + 1) % 4); return; }
    const seat = top.seat, tile = s.last.tile, hand = s.hands[seat];
    s.discards[from].pop(); s.order.pop();
    if (top.a === 'hu') { hand.push(tile); win(s, seat, false); return; }
    if (top.a === 'chow') {
      [top.t, top.t + 1, top.t + 2].filter((k) => k !== tile).forEach((k) => remove(hand, k));
      s.melds[seat].push({ k: 'c', t: top.t });
    } else {
      remove(hand, tile, top.a === 'kong' ? 3 : 2);
      s.melds[seat].push({ k: top.a === 'kong' ? 'k' : 'p', t: tile });
    }
    s.msg = { chow: 'Chow!', pung: 'Pung!', kong: 'Kong!' }[top.a];
    if (top.a === 'kong') drawTile(s, seat);
    else { s.turn = seat; s.phase = 'discard'; s.drawn = null; s.claims = {}; s.answers = {}; }
  }

  function act(s, seat, op) {
    if (s.phase === 'over') return false;
    if (s.phase === 'claim') {
      const o = Object.hasOwn(s.claims, seat) ? s.claims[seat] : null;
      if (!o || s.answers[seat]) return false;
      if (op.a !== 'skip' && !(Object.hasOwn(o, op.a) && (op.a !== 'chow' || o.chow.includes(op.t)))) return false;
      s.answers[seat] = { a: op.a, t: op.t };
      s.moves++; resolve(s);
      return true;
    }
    if (seat !== s.turn) return false;
    const hand = s.hands[seat];
    if (op.a === 'hu') {
      if (!canSelfHu(s, seat)) return false;
      win(s, seat, true);
    } else if (op.a === 'kong') {
      if (!selfKongs(s, seat).includes(op.t)) return false;
      const pung = s.melds[seat].find((m) => m.k === 'p' && m.t === op.t);
      remove(hand, op.t, pung ? 1 : 4);
      if (pung) pung.k = 'k'; else s.melds[seat].push({ k: 'a', t: op.t });
      s.msg = 'Kong!'; drawTile(s, seat);
    } else if (op.a === 'discard') {
      if (!isKind(op.t) || !hand.includes(op.t)) return false;
      remove(hand, op.t);
      s.discards[seat].push(op.t); s.order.push(seat);
      s.last = { seat, tile: op.t }; s.drawn = null; s.msg = '';
      const claims = {};
      for (let i = 1; i < 4; i++) { const k = (seat + i) % 4, o = claimsFor(s, k, seat, op.t); if (o) claims[k] = o; }
      if (Object.keys(claims).length) { s.phase = 'claim'; s.claims = claims; s.answers = {}; } else drawTile(s, (seat + 1) % 4);
    } else return false;
    s.moves++;
    return true;
  }

  // nilai simpan sebuah ubin: pasangan dan tetangga urutan lebih berharga
  function worth(c, k) {
    let v = (c[k] - 1) * 10;
    if (k < 27) {
      const n = k % 9;
      [[-1, 4], [1, 4], [-2, 2], [2, 2]].forEach(([d, w]) => { if (n + d >= 0 && n + d <= 8 && c[k + d]) v += w; });
      v += 1 - Math.abs(n - 4) / 8;
    }
    return v;
  }
  function cpu(s, seat) {
    if (s.phase === 'claim') {
      const o = s.claims[seat], tile = s.last.tile, c = count(s.hands[seat]);
      if (o.hu) return { a: 'hu' };
      if (o.kong) return { a: 'kong' };
      if (o.pung) return { a: 'pung' };
      // chow hanya bila tidak memecah pasangan
      const t = (o.chow || []).find((a) => [a, a + 1, a + 2].every((k) => k === tile || c[k] === 1) && !c[tile]);
      return t === undefined ? { a: 'skip' } : { a: 'chow', t };
    }
    if (canSelfHu(s, seat)) return { a: 'hu' };
    const c = count(s.hands[seat]), kongs = selfKongs(s, seat);
    if (kongs.length) return { a: 'kong', t: kongs[0] };
    return { a: 'discard', t: sorted(s.hands[seat]).sort((a, b) => worth(c, a) - worth(c, b))[0] };
  }

  function view(s, seat) {
    const mine = seat >= 0;
    return {
      gid: s.gid, hand: mine ? sorted(s.hands[seat]) : [], counts: s.hands.map((h) => h.length),
      melds: s.melds.map((list, i) => list.map((m) => (m.k === 'a' && i !== seat && s.phase !== 'over' ? { k: 'a', t: -1 } : m))),
      discards: s.discards, order: s.order, turn: s.turn, phase: s.phase, drawn: seat === s.turn ? s.drawn : null, last: s.last, left: s.wall.length,
      options: mine && s.phase === 'claim' && Object.hasOwn(s.claims, seat) && !s.answers[seat] ? s.claims[seat] : null,
      hu: mine && canSelfHu(s, seat), kongs: mine ? selfKongs(s, seat) : [],
      reveal: s.phase === 'over' ? s.hands.map(sorted) : null, winner: s.winner, moves: s.moves, msg: s.msg,
    };
  }
  const tiles = (l, max) => Array.isArray(l) && l.length <= max && l.every(isKind);
  const valid = (v) => tiles(v.hand, 14) && Array.isArray(v.counts) && v.counts.length === 4 && v.counts.every((n) => Number.isInteger(n) && n >= 0 && n <= 14)
    && Array.isArray(v.order) && v.order.length <= 136 && v.order.every((i) => i >= 0 && i < 4)
    && Array.isArray(v.discards) && v.discards.length === 4 && v.discards.every((l) => tiles(l, 40))
    && Array.isArray(v.melds) && v.melds.length === 4 && v.melds.every((l) => Array.isArray(l) && l.length <= 4 && l.every((m) => m && 'cpka'.includes(m.k) && (isKind(m.t) || m.t === -1)))
    && Array.isArray(v.kongs) && Number.isInteger(v.turn) && v.turn >= 0 && v.turn < 4;

  function simulate(id, t, dt, env) {
    const s = t.s;
    if (env.guest || !env.humans || s.phase === 'over') { t.think = 0; return; }
    const seat = s.phase === 'claim' ? Object.keys(s.claims).map(Number).find((k) => t.seats[k] === null && !s.answers[k]) : t.seats[s.turn] === null ? s.turn : undefined;
    if (seat === undefined) { t.think = 0; return; }
    t.think = (t.think || 0) + dt;
    if (t.think < (s.phase === 'claim' ? 0.5 : 1)) return;
    t.think = 0;
    act(s, seat, cpu(s, seat));
    env.broadcast();
  }

  /* ---------- gambar ubin (dipakai di meja dan di HUD) ---------- */
  const NUMERALS = '一二三四五六七八九';
  const DOTS = [[[1, 1]], [[1, 0], [1, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 0], [0, 2], [2, 2]], [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]], [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [0, 0.67], [2, 0.67], [0, 1.33], [2, 1.33], [0, 2], [2, 2]], [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]];
  function drawFace(c, k) {
    c.fillStyle = '#f5f0e1'; c.fillRect(0, 0, 48, 64);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const text = (v, y, size, color) => { c.fillStyle = color; c.font = '800 ' + size + 'px serif'; c.fillText(v, 24, y); };
    if (k < 9) { text(NUMERALS[k], 22, 28, '#1e3a8a'); text('萬', 47, 26, '#b91c1c'); }
    else if (k < 27) {
      DOTS[(k % 9)].forEach(([x, y]) => {
        const px = 11 + x * 13, py = 18 + y * 17;
        if (k < 18) { c.fillStyle = '#1d4ed8'; c.beginPath(); c.arc(px, py, 6, 0, Math.PI * 2); c.fill(); }
        else { c.fillStyle = '#15803d'; c.fillRect(px - 3, py - 7, 6, 14); }
      });
    } else if (k < 31) text('東南西北'[k - 27], 34, 34, '#111827');
    else if (k === 33) { c.strokeStyle = '#1d4ed8'; c.lineWidth = 4; c.strokeRect(10, 12, 28, 40); }
    else text(k === 31 ? '中' : '發', 34, 34, k === 31 ? '#b91c1c' : '#15803d');
    // angka kecil di pojok supaya mudah dibaca
    if (k < 27) { c.fillStyle = '#475569'; c.font = '700 11px sans-serif'; c.fillText(String((k % 9) + 1), 42, 7); }
  }

  /* ---------- model ---------- */
  // ubin sengaja dibuat besar supaya mukanya terbaca dari kursi
  const W = 0.056, H = 0.076, D = 0.028, TOP = 0.722, HAND = 0.525, TILT = 0.35, WALL = 0.372, POOL = { h: 14, d: 32, m: 16 };
  // buangan semua pemain dikumpulkan di tengah, menghadap penonton, dan diperbesar supaya terbaca
  const BIG = 1.5, COLS = 8, ROWS = 6, MELD = 1.25;
  function poolSpot(n) {
    const col = n % COLS, row = Math.floor(n / COLS) % ROWS, layer = Math.floor(n / (COLS * ROWS));
    return [(col - (COLS - 1) / 2) * (W * BIG + 0.001), TOP + D * BIG * (layer + 0.5), (row - (ROWS - 1) / 2) * (H * BIG + 0.001)];
  }
  let shared = null;
  const faces = new Map();
  function kit(T) {
    if (shared) return shared;
    const geo = new T.BoxGeometry(W * 0.95, D, H);
    // urutan sisi BoxGeometry: +x -x +y -y +z -z; +y = muka, -y = punggung
    // jumlah indeks per sisi dihitung: di gaya HD kotak bertepi bulat punya segmen lebih banyak
    const n = geo.index.count / 6;
    geo.clearGroups(); geo.addGroup(0, 2 * n, 0); geo.addGroup(2 * n, n, 1); geo.addGroup(3 * n, n, 2); geo.addGroup(4 * n, 2 * n, 0);
    shared = { geo, ivory: new T.MeshStandardMaterial({ color: 0xcfc8b4, roughness: 0.5 }), back: new T.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5 }) };
    return shared;
  }
  function faceMat(T, k) {
    if (k < 0) return kit(T).ivory;
    if (!faces.has(k)) {
      faces.set(k, new T.MeshStandardMaterial({ color: 0xbdbdbd, roughness: 0.8, map: window.DDPartyApp.canvasMap(T, 96, 128, (c) => { c.scale(2, 2); drawFace(c, k); }) }));
    }
    return faces.get(k);
  }

  function build(T) {
    const { box, dyn } = window.DDPartyApp, k = kit(T), g = new T.Group(), wood = 0x4a2f1c;
    box(T, g, 1.18, 0.05, 1.18, wood, 0, 0.69, 0);
    box(T, g, 1.12, 0.008, 1.12, 0x14532d, 0, TOP - 0.006, 0, { roughness: 1 });
    [-1, 1].forEach((s) => { box(T, g, 1.18, 0.03, 0.03, wood, 0, TOP, s * 0.575); box(T, g, 0.03, 0.03, 1.12, wood, s * 0.575, TOP, 0); });
    [-1, 1].forEach((x) => [-1, 1].forEach((z) => box(T, g, 0.07, 0.68, 0.07, wood, x * 0.52, 0.34, z * 0.52)));
    for (let seat = 0; seat < 4; seat++) {
      const side = new T.Group(); side.name = 'mj' + seat; side.rotation.y = (seat * Math.PI) / 2; side.userData.dyn = true;
      for (const [key, n] of Object.entries(POOL)) {
        for (let i = 0; i < n; i++) {
          const m = new T.Mesh(k.geo, [k.ivory, k.ivory, k.back]);
          m.name = 'mj' + seat + key + i; m.receiveShadow = true; m.visible = false; side.add(dyn(m));
        }
      }
      const wall = box(T, side, 0.52, D * 2, 0.018, 0x0f766e, 0, TOP + D, WALL); wall.name = 'wall' + seat; dyn(wall);
      g.add(side);
    }
    return g;
  }

  const sound = (name) => { const S = typeof window !== 'undefined' && window.SFX; if (S && S.play) S.play(name); };
  const meldTiles = (m) => (m.k === 'c' ? [m.t, m.t + 1, m.t + 2] : m.k === 'p' ? [m.t, m.t, m.t] : m.k === 'a' ? [-2, m.t, m.t, -2] : [m.t, m.t, m.t, m.t]);

  /* ---------- animasi ---------- */
  // delay negatif = masih menunggu giliran bergerak
  function advanceFx(e, dt) {
    e.fx = e.fx.filter((f) => {
      f.t += dt;
      const m = f.m, x = Math.max(0, Math.min(1, f.t / f.dur)), k = 1 - (1 - x) * (1 - x);
      m.visible = f.t >= 0 || !f.hide;
      m.position.lerpVectors(f.from, f.to, k);
      m.scale.setScalar(f.fromS + (f.toS - f.fromS) * k);
      m.position.y += Math.sin(k * Math.PI) * f.high;
      m.quaternion.slerpQuaternions(f.fromQ, f.toQ, k);
      if (x < 1) return true;
      if (f.sfx) sound(f.sfx);
      return false;
    });
  }

  // cari asal tiap ubin: posisi lamanya, ubin yang meninggalkan tangan, buangan yang diklaim, atau tumpukan
  function animate(e, T, was, now, seat) {
    const fresh = was.gid !== now.gid, up = new T.Vector3(0, 1, 0), quarter = Math.PI / 2;
    const wallSpot = () => ({ pos: new T.Vector3(0, TOP + D * 3, WALL), q: new T.Quaternion(), s: 1 });
    // pindahkan posisi dari grup kursi `from` ke grup kursi `to`
    const across = (slot, from, to) => {
      const turn = (from - to) * quarter;
      return { pos: slot.pos.clone().applyAxisAngle(up, turn), q: new T.Quaternion().setFromAxisAngle(up, turn).multiply(slot.q), s: slot.s };
    };
    const move = (slot, source, o) => {
      e.fx.push({ m: slot.m, from: source.pos.clone(), fromQ: source.q.clone(), fromS: source.s, to: slot.pos, toQ: slot.q, toS: slot.s, t: -(o.delay || 0), dur: o.dur || 0.35, high: o.high || 0, hide: !!o.hide, sfx: o.sfx || '' });
    };
    if (fresh) {
      now.seats.forEach((s, i) => s.h.forEach((slot, j) => move(slot, wallSpot(), { delay: Math.floor(j / 4) * 0.16 + i * 0.04, high: 0.12, hide: true, sfx: i ? '' : 'clack' })));
      return;
    }
    let claimed = null;
    now.seats.forEach((s, i) => { const old = was.seats[i].d; if (s.d.length < old.length) claimed = { seat: i, slot: old[old.length - 1] }; });
    const thrown = now.seats.some((s, i) => s.d.length > was.seats[i].d.length);
    const reveal = now.over && !was.over;

    now.seats.forEach((s, i) => {
      const old = was.seats[i], left = old.h.slice();
      const take = (kind) => {
        const j = left.findIndex((slot) => slot && slot.kind === kind);
        if (j < 0) return null;
        const slot = left[j]; left[j] = null; return slot;
      };
      // tangan sendiri dicocokkan menurut gambar ubin, tangan lawan menurut urutan
      const sources = s.h.map((slot, j) => {
        if (i === seat) return take(slot.kind);
        const source = left[j] || null; left[j] = null; return source;
      });
      const leaving = left.filter(Boolean);
      const fromHand = (kind) => {
        const j = Math.max(0, leaving.findIndex((slot) => slot.kind === kind));
        return leaving.splice(j, 1)[0] || old.h[old.h.length - 1] || wallSpot();
      };
      let stolen = claimed && claimed.seat !== i ? claimed : null;
      const fromClaim = () => { const source = across(stolen.slot, stolen.seat, i); stolen = null; return source; };

      s.m.forEach((slot, j) => {
        const source = old.m[j];
        if (source) { if (source.pos.distanceTo(slot.pos) > 0.001) move(slot, source, { dur: 0.25 }); return; }
        const taken = stolen && (slot.kind === stolen.slot.kind);
        move(slot, taken ? fromClaim() : fromHand(slot.kind), { dur: 0.45, high: 0.09, sfx: 'clack' });
      });
      s.d.slice(old.d.length).forEach((slot) => move(slot, fromHand(slot.kind), { dur: 0.35, high: 0.11, sfx: 'clack' }));
      s.h.forEach((slot, j) => {
        const source = sources[j];
        if (source) {
          if (reveal) move(slot, source, { delay: 0.25 + j * 0.04, dur: 0.3, high: 0.04, sfx: j % 4 ? '' : 'clack' });
          else if (source.pos.distanceTo(slot.pos) > 0.001) move(slot, source, { dur: 0.25 });
        } else if (reveal && stolen) {
          move(slot, fromClaim(), { dur: 0.45, high: 0.12 });
        } else {
          // ambil ubin baru, setelah buangan sebelumnya mendarat
          move(slot, wallSpot(), { delay: thrown ? 0.4 : 0.1, dur: 0.35, high: 0.1, hide: true, sfx: 'clack' });
        }
      });
    });
  }

  function draw(e, t, dt, seat) {
    const T = window.THREE, g = e.g;
    if (!g.getObjectByName('mj0h0')) return false;
    if (!e.fx) e.fx = [];
    const key = [t.s.gid, t.s.moves, seat].join();
    if (e.mj === key) {
      if (!e.fx.length) return false;
      advanceFx(e, dt);
      return true;
    }
    const v = t.s.counts ? t.s : view(t.s, seat), was = e.seen;
    const opened = v.melds.reduce((n, l) => n + l.length, 0);
    if (was && was.gid === v.gid && opened > was.opened) sound('alert');
    const now = { gid: v.gid, moves: v.moves, view: seat, over: !!v.reveal, opened, seats: [] };
    e.mj = key; e.seen = now; e.fx = [];
    const put = (m, kind, x, y, z, rx, ry = 0, s = 1) => {
      m.visible = true; m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.scale.setScalar(s);
      m.material = [m.material[0], faceMat(T, kind), m.material[2]];
      return { m, kind, pos: m.position.clone(), q: m.quaternion.clone(), s };
    };
    const me = Math.max(0, seat), order = v.order || [], up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < 4; i++) {
      const get = (key2, n) => g.getObjectByName('mj' + i + key2 + n);
      const slots = { h: [], d: [], m: [] };
      now.seats.push(slots);
      for (const [key2, n] of Object.entries(POOL)) for (let j = 0; j < n; j++) get(key2, j).visible = false;
      const known = i === seat ? v.hand : v.reveal ? v.reveal[i] : null, n = v.counts[i];
      for (let j = 0; j < Math.min(n, POOL.h); j++) {
        const x = (j - (n - 1) / 2) * W;
        // permainan selesai: ubin direbahkan terbuka. Ubin sendiri dimiringkan supaya mukanya menghadap kamera
        const rx = v.reveal ? 0 : i === seat ? TILT : Math.PI / 2;
        const y = TOP + (H / 2) * Math.sin(rx) + (D / 2) * Math.cos(rx);
        slots.h.push(put(get('h', j), v.reveal ? known[j] : known ? known[j] : -1, x, y, HAND, rx));
      }
      // urutan keberapa tiap buangan kursi ini di antara semua buangan
      const nth = order.reduce((list, who, n) => (who === i ? [...list, n] : list), []), turn = ((me - i) * Math.PI) / 2;
      v.discards[i].slice(0, POOL.d).forEach((kind, j) => {
        const n = nth[j] === undefined ? j * 4 + i : nth[j], spot = new T.Vector3(...poolSpot(n));
        // buangan terakhir sedikit terangkat supaya mudah ditemukan
        if (n === order.length - 1 && !v.reveal) spot.y += 0.015;
        spot.applyAxisAngle(up, turn);
        slots.d.push(put(get('d', j), kind, spot.x, spot.y, spot.z, 0, turn, BIG));
      });
      let at = 0;
      const total = v.melds[i].flatMap(meldTiles).length, mw = Math.min(W * MELD, 0.95 / (total + v.melds[i].length * 0.3));
      v.melds[i].forEach((meld, group) => {
        meldTiles(meld).forEach((kind) => {
          if (at >= POOL.m) return;
          const m = get('m', at), x = 0.39 - mw / 2 - (at + group * 0.3) * mw;
          // ubin tertutup pada kong rahasia: punggung di atas
          slots.m.push(put(m, kind < 0 ? -1 : kind, x, TOP + (D / 2) * (mw / W), 0.44, kind < 0 ? Math.PI : 0, 0, mw / W));
          at++;
        });
      });
      const wall = g.getObjectByName('wall' + i), share = Math.max(0, Math.min(1, (v.left - i * 21) / 21));
      if (wall) { wall.visible = share > 0; wall.scale.x = share || 1; }
    }
    // duduk atau berdiri hanya mengganti sudut pandang, tidak ada ubin yang berpindah
    if (was && (was.gid !== v.gid || (was.view === seat && was.moves !== v.moves))) animate(e, T, was, now, seat);
    advanceFx(e, 0);
    return true;
  }

  function camera(ent, t, seat) {
    const a = (Math.max(0, seat) * Math.PI) / 2, g = ent.g;
    g.updateMatrixWorld(true);
    const at = (y, r) => g.localToWorld(new window.THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)).toArray();
    return { pos: at(1.62, 0.72), look: at(0.72, 0.13) };
  }

  function hud(t, s, seat, { el, seatName, act: send }) {
    const tile = (k, cls, fn) => {
      const b = el('button', 'pt-card mj-tile' + cls, '', fn), c = document.createElement('canvas');
      c.width = 96; c.height = 128; const x = c.getContext('2d'); x.scale(2, 2); drawFace(x, k); b.title = tileName(k); b.append(c);
      if (!fn) b.disabled = true;
      return b;
    };
    const strip = (label, kinds) => { const row = el('div', 'pt-hand'); row.append(el('span', '', label), ...kinds.map((k) => tile(k, ' mj-show'))); return row; };
    const over = s.phase === 'over', mine = !over && s.phase === 'discard' && seat === s.turn;
    const rows = t.seats.map((x, i) => {
      const row = el('div', 'ch-player' + (s.turn === i && !over ? ' turn' : ''));
      row.append(el('span', '', WINDS[i] + ' · ' + seatName(t, i)), el('b', '', s.counts[i] + ' ubin' + (s.melds[i].length ? ' · ' + s.melds[i].length + ' set' : ''))); return row;
    });
    const msg = over ? (s.winner === null ? '' : seatName(t, s.winner) + (s.winner === seat ? ' menang! 🎉' : ' menang!'))
      : s.options ? 'Mau ambil buangan ini?' : s.phase === 'claim' ? 'Menunggu klaim…' : mine ? 'Giliranmu: klik ubin yang dibuang' : 'Giliran ' + seatName(t, s.turn);
    const out = [...rows, el('div', 'ch-msg', (s.msg ? s.msg + ' ' : '') + msg), el('div', 'ch-hint', 'Sisa tumpukan: ' + s.left)];
    if (s.last && !over) out.push(strip('Buangan ' + seatName(t, s.last.seat) + ':', [s.last.tile]));
    if (over && s.winner !== null) out.push(strip('Tangan:', [...s.melds[s.winner].flatMap(meldTiles).filter((k) => k >= 0), ...s.reveal[s.winner]]));
    if (s.options) {
      const o = s.options;
      if (o.hu) out.push(el('button', 'pt-big', 'Hu!', () => send({ a: 'hu' })));
      if (o.pung) out.push(el('button', '', 'Pung', () => send({ a: 'pung' })));
      if (o.kong) out.push(el('button', '', 'Kong', () => send({ a: 'kong' })));
      (o.chow || []).forEach((a) => out.push(el('button', '', 'Chow ' + [a, a + 1, a + 2].map((k) => (k % 9) + 1).join('-') + ' ' + SUITS[Math.floor(a / 9)], () => send({ a: 'chow', t: a }))));
      out.push(el('button', '', 'Lewati', () => send({ a: 'skip' })));
    }
    if (mine && s.hu) out.push(el('button', 'pt-big', 'Hu!', () => send({ a: 'hu' })));
    if (mine) s.kongs.forEach((k) => out.push(el('button', '', 'Kong ' + tileName(k), () => send({ a: 'kong', t: k }))));
    if (seat >= 0) {
      const melds = s.melds[seat].flatMap(meldTiles).filter((k) => k >= 0);
      if (melds.length && !over) out.push(strip('Set terbuka:', melds));
      const hand = el('div', 'pt-hand');
      let marked = false;
      s.hand.forEach((k) => {
        const isNew = !marked && mine && k === s.drawn;
        marked = marked || isNew;
        hand.append(tile(k, isNew ? ' mj-drawn' : '', mine ? () => send({ a: 'discard', t: k }) : null));
      });
      out.push(hand, el('button', '', over ? 'Main lagi' : 'Ulang permainan', () => send({ a: 'reset' })));
    }
    return out;
  }

  P.register('mahjong', {
    seats: 4, title: 'Mahjong', create: (ctx) => create(ctx),
    op: (t, seat, op) => act(t.s, seat, op),
    view, valid, simulate, draw, camera, hud,
    signature: (s, seat) => [s.gid, s.moves, s.phase, seat],
  });

  const api = { KINDS, create, canWin, chows, act, cpu, view, valid, tileName, drawFace, build, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.DDMahjong = api;
})();

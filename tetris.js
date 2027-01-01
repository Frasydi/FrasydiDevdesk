/* Tetris untuk mesin arcade: logika murni, halaman panggung 3D, dan mabar (sampai 4 pemain).
   Mabar menumpang relay rtc room/rumah (data.arc), jadi server tidak perlu diubah. */
(() => {
  const COLS = 10, ROWS = 20, MAX_PLAYERS = 4;
  const SHAPES = {
    I: [4, [[0, 1], [1, 1], [2, 1], [3, 1]]], O: [2, [[0, 0], [1, 0], [0, 1], [1, 1]]], T: [3, [[1, 0], [0, 1], [1, 1], [2, 1]]],
    S: [3, [[1, 0], [2, 0], [0, 1], [1, 1]]], Z: [3, [[0, 0], [1, 0], [1, 1], [2, 1]]], J: [3, [[0, 0], [0, 1], [1, 1], [2, 1]]], L: [3, [[2, 0], [0, 1], [1, 1], [2, 1]]],
  };
  const COLORS = { I: '#22d3ee', O: '#facc15', T: '#a855f7', S: '#22c55e', Z: '#ef4444', J: '#3b82f6', L: '#f97316', G: '#64748b' };
  const LINE_SCORE = [0, 100, 300, 500, 800];
  const ATTACK = [0, 0, 1, 2, 4]; // baris sampah yang dikirim ke lawan
  const EMPTY = '.'.repeat(COLS);

  // acak berbenih: semua pemain mabar mendapat urutan balok yang sama
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function draw7(s) {
    const bag = Object.keys(SHAPES);
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(s.rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    s.queue.push(...bag);
  }

  const cells = (p) => p.cells.map(([x, y]) => [p.x + x, p.y + y]);
  const fits = (s, p) => cells(p).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && (y < 0 || s.board[y][x] === '.'));

  function spawn(s) {
    if (s.queue.length < 7) draw7(s);
    const type = s.queue.shift(), [size, shape] = SHAPES[type];
    s.piece = { type, size, cells: shape.map((c) => [...c]), x: Math.floor((COLS - size) / 2), y: type === 'I' ? -1 : 0 };
    s.fall = 0; s.ground = 0; s.resets = 0;
    if (!fits(s, s.piece)) s.over = true;
  }

  function create(seed = Math.floor(Math.random() * 1e9)) {
    const s = { board: Array(ROWS).fill(EMPTY), queue: [], piece: null, score: 0, lines: 0, level: 1, over: false, pending: 0, attack: 0, cleared: 0, fall: 0, ground: 0, resets: 0, rand: rng(seed), holes: rng(seed ^ 0x5f3759df) };
    spawn(s);
    return s;
  }

  function tryPiece(s, next) {
    if (s.over || !fits(s, next)) return false;
    s.piece = next;
    if (s.resets < 12) { s.ground = 0; s.resets++; }
    return true;
  }
  const move = (s, dx) => tryPiece(s, { ...s.piece, x: s.piece.x + dx });
  function rotate(s, dir = 1) {
    const p = s.piece, n = p.size;
    const turned = p.cells.map(([x, y]) => (dir > 0 ? [n - 1 - y, x] : [y, n - 1 - x]));
    // geser sedikit bila mentok dinding atau balok lain
    return [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]].some(([kx, ky]) => tryPiece(s, { ...p, cells: turned, x: p.x + kx, y: p.y + ky }));
  }

  function lock(s) {
    const grid = s.board.map((r) => r.split(''));
    let above = false;
    cells(s.piece).forEach(([x, y]) => { if (y < 0) above = true; else grid[y][x] = s.piece.type; });
    const kept = grid.map((r) => r.join('')).filter((r) => r.includes('.'));
    const n = ROWS - kept.length;
    s.board = [...Array(n).fill(EMPTY), ...kept];
    s.cleared = n;
    if (n) {
      s.lines += n; s.score += LINE_SCORE[n] * s.level; s.level = 1 + Math.floor(s.lines / 10);
      // baris yang dibersihkan menangkis sampah masuk dulu, sisanya menyerang
      let out = ATTACK[n];
      const block = Math.min(out, s.pending);
      s.pending -= block; out -= block; s.attack += out;
    } else if (s.pending) {
      raise(s, s.pending); s.pending = 0;
    }
    if (above && !n) s.over = true;
    if (!s.over) spawn(s);
  }

  // dorong baris sampah dari bawah, satu lubang per kiriman
  function raise(s, count) {
    const hole = Math.floor(s.holes() * COLS), row = 'G'.repeat(hole) + '.' + 'G'.repeat(COLS - hole - 1);
    const n = Math.min(ROWS, count);
    if (s.board.slice(0, n).some((r) => r !== EMPTY)) s.over = true;
    s.board = [...s.board.slice(n), ...Array(n).fill(row)];
  }
  const addGarbage = (s, n) => { if (!s.over) s.pending = Math.min(12, s.pending + n); };

  const gravity = (level) => Math.max(0.07, 0.8 - (level - 1) * 0.07);
  const down = (s) => {
    const next = { ...s.piece, y: s.piece.y + 1 };
    if (!fits(s, next)) return false;
    s.piece = next; s.ground = 0;
    return true;
  };
  function softDrop(s) { if (!s.over && down(s)) { s.score++; s.fall = 0; } }
  function hardDrop(s) {
    if (s.over) return;
    while (down(s)) s.score += 2;
    lock(s);
  }
  function tick(s, dt) {
    if (s.over) return;
    if (!fits(s, { ...s.piece, y: s.piece.y + 1 })) {
      s.ground += dt;
      if (s.ground >= 0.45) lock(s);
      return;
    }
    s.fall += dt;
    const step = gravity(s.level);
    while (s.fall >= step && down(s)) s.fall -= step;
  }

  // papan + balok yang sedang jatuh sebagai 200 karakter (untuk digambar dan dikirim ke lawan)
  function snapshot(s) {
    const grid = s.board.join('').split('');
    if (!s.over) cells(s.piece).forEach(([x, y]) => { if (y >= 0) grid[y * COLS + x] = s.piece.type; });
    return grid.join('');
  }
  const ghost = (s) => {
    let p = s.piece;
    while (fits(s, { ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
    return cells(p);
  };
  const validBoard = (b) => typeof b === 'string' && b.length === COLS * ROWS && /^[.IOTSZJLG]+$/.test(b);

  /* ---------- mabar ---------- */
  // o: { net: () => DDMulti | undefined, now: () => ms }
  function createNet(o) {
    const peers = new Map(); // id -> { seen, board, score, lines, over, playing }
    let match = null, lastHi = -1e9, lastState = -1e9, lastSig = '', lastUpdate = -1e9;
    const net = () => o.net();
    const online = () => { const m = net(); return !!(m && m.status === 'online' && m.room && m.me); };
    const others = () => (online() ? net().players.map((p) => p.id).filter((id) => id !== net().me) : []);
    const nameOf = (id) => ((online() && net().players.find((p) => p.id === id)) || {}).name || 'Pemain';
    const send = (to, data) => net().send({ t: 'rtc', to, kind: 'ice', data: { arc: 1, ...data } });
    const broadcast = (ids, data) => ids.forEach((id) => send(id, data));
    const peer = (id) => { let p = peers.get(id); if (!p) peers.set(id, (p = { seen: 0, board: '.'.repeat(COLS * ROWS), score: 0, lines: 0, over: false, playing: false })); return p; };

    function begin(seed, ids) {
      const foes = ids.filter((id) => id !== net().me);
      foes.forEach((id) => Object.assign(peer(id), { seen: o.now(), board: '.'.repeat(COLS * ROWS), score: 0, lines: 0, over: false, playing: true }));
      match = { seed, foes, turn: 0, result: '', game: create(seed) };
      lastState = -1e9; lastSig = '';
    }
    function start() {
      const now = o.now(), ready = [...peers].filter(([id, p]) => now - p.seen < 6000 && !p.playing && others().includes(id)).map(([id]) => id).slice(0, MAX_PLAYERS - 1);
      if (!ready.length || !online()) return false;
      const seed = Math.floor(Math.random() * 1e9), ids = [net().me, ...ready];
      broadcast(ready, { k: 'start', seed, ids });
      begin(seed, ids);
      return true;
    }
    function receive(msg) {
      const d = msg && msg.data, from = msg && msg.from;
      // halaman tetris tertutup: jangan menjawab, supaya tidak tampak "siap" di teman
      if (!d || !online() || o.now() - lastUpdate > 3000 || !others().includes(from)) return;
      const p = peer(from);
      p.seen = o.now();
      const foe = match && match.foes.includes(from);
      if (d.k === 'hi') { p.playing = !!d.playing; if (!d.re) send(from, { k: 'hi', re: 1, playing: !!(match && !match.result) }); }
      else if (d.k === 'start' && Number.isFinite(d.seed) && Array.isArray(d.ids) && d.ids.length <= MAX_PLAYERS && d.ids.includes(net().me) && (!match || match.result)) begin(d.seed, d.ids.filter((id) => typeof id === 'string'));
      else if (d.k === 'st' && foe && validBoard(d.b)) Object.assign(p, { board: d.b, score: d.score | 0, lines: d.lines | 0, over: !!d.over });
      else if (d.k === 'atk' && foe && !match.result) addGarbage(match.game, Math.max(0, Math.min(8, d.n | 0)));
      else if (d.k === 'bye') { peers.delete(from); }
    }
    // dipanggil tiap frame selama halaman tetris terbuka
    function update(dt) {
      if (!online()) { if (match && !match.result) match.result = 'Koneksi terputus'; return; }
      const now = o.now();
      lastUpdate = now;
      if (now - lastHi > 2000) { lastHi = now; broadcast(others(), { k: 'hi', playing: !!(match && !match.result) }); }
      if (!match) return;
      const s = match.game;
      if (!match.result) tick(s, dt);
      const alive = match.foes.filter((id) => { const p = peers.get(id); return p && !p.over && now - p.seen < 8000 && others().includes(id); });
      if (s.attack) {
        if (alive.length) send(alive[match.turn++ % alive.length], { k: 'atk', n: s.attack });
        s.attack = 0;
      }
      const board = snapshot(s), sig = board + s.score + s.over;
      if ((sig !== lastSig && now - lastState > 160) || now - lastState > 2000) {
        lastSig = sig; lastState = now;
        broadcast(match.foes.filter((id) => others().includes(id)), { k: 'st', b: board, score: s.score, lines: s.lines, over: s.over });
      }
      if (!match.result && (s.over || !alive.length)) {
        match.result = s.over ? 'Kamu kalah' : 'Kamu menang!';
        lastSig = ''; lastState = -1e9;
      }
    }
    function leave() {
      if (online()) broadcast(others().filter((id) => peers.has(id)), { k: 'bye' });
      peers.clear(); match = null; lastHi = -1e9; lastUpdate = -1e9;
    }
    return {
      receive, update, start, leave, nameOf, online,
      quit() { if (match) { if (online()) broadcast(match.foes.filter((id) => others().includes(id)), { k: 'st', b: snapshot(match.game), score: match.game.score, lines: match.game.lines, over: true }); match = null; } },
      get match() { return match; },
      foes: () => (match ? match.foes.map((id) => ({ id, name: nameOf(id), ...peer(id) })) : []),
      lobby: () => { const now = o.now(); return [...peers].filter(([id, p]) => now - p.seen < 6000 && others().includes(id)).map(([id, p]) => ({ id, name: nameOf(id), playing: p.playing })); },
    };
  }

  /* ---------- gambar ---------- */
  function paintBoard(g, board, w, h, shadow) {
    const c = w / COLS;
    g.fillStyle = '#0b1020'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1b2440'; g.lineWidth = 1;
    for (let x = 1; x < COLS; x++) { g.beginPath(); g.moveTo(x * c, 0); g.lineTo(x * c, h); g.stroke(); }
    for (let y = 1; y < ROWS; y++) { g.beginPath(); g.moveTo(0, y * c); g.lineTo(w, y * c); g.stroke(); }
    if (shadow) shadow.forEach(([x, y]) => { if (y >= 0) { g.strokeStyle = '#6b7aa8'; g.lineWidth = 2; g.strokeRect(x * c + 2, y * c + 2, c - 4, c - 4); } });
    for (let i = 0; i < board.length; i++) {
      const t = board[i]; if (t === '.') continue;
      const x = (i % COLS) * c, y = Math.floor(i / COLS) * c;
      g.fillStyle = COLORS[t]; g.fillRect(x + 1, y + 1, c - 2, c - 2);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + 1, y + 1, c - 2, c * 0.18);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + 1, y + c - 1 - c * 0.18, c - 2, c * 0.18);
    }
  }

  const KEYS = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'cw', w: 'cw', x: 'cw', z: 'ccw', arrowdown: 'soft', s: 'soft', ' ': 'hard' };

  // o: { muted(), store, beep(freq, sec), net }
  function page(ctl, o) {
    const online = o.net;
    let solo = create(), running = false, last = 0, best = 0, lines = 0, over = false;
    if (o.store) o.store.get('tetris').then((r) => { best = Math.max(best, +r.tetris || 0); ctl.redraw(); }).catch(() => {});
    const game = () => (online.match ? online.match.game : solo);
    const live = () => (online.match ? !online.match.result : running);

    function start() {
      if (online.match && !online.match.result) return;
      online.quit();
      if (solo.over) solo = create();
      running = true; last = 0; o.beep(660, 0.12);
    }
    function act(name) {
      if (!live()) { if (name === 'hard') start(); return; }
      const s = game();
      if (name === 'left') move(s, -1);
      else if (name === 'right') move(s, 1);
      else if (name === 'cw') rotate(s, 1);
      else if (name === 'ccw') rotate(s, -1);
      else if (name === 'soft') softDrop(s);
      else { hardDrop(s); o.beep(220, 0.06); }
    }
    function advance() {
      const now = performance.now(), dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (running && !online.match) tick(solo, dt);
      online.update(dt);
      const s = game();
      if (online.match) running = false;
      if (s.lines > lines) o.beep(990, 0.18);
      lines = s.lines;
      if (s.over && !over) {
        o.beep(130, 0.5); running = false;
        if (s.score > best) { best = s.score; if (o.store) Promise.resolve(o.store.set({ tetris: best })).catch(() => {}); }
      }
      over = s.over;
    }

    function board(ui, id, x, y, w, str, shadow) {
      ui.add(id, { pos: [x, y, -14], sig: str + (shadow ? shadow.join(';') : ''), make: (k) => k.plate(w, w * 2, 14, '#0b1020', (g) => paintBoard(g, str, w, w * 2, shadow), { r: 6 }) });
    }

    function draw(ui) {
      advance();
      const s = game(), match = online.match, foes = online.foes();
      const mainX = foes.length ? -320 : -150;
      board(ui, 'tet-board', mainX, -10, 250, snapshot(s), s.over ? null : ghost(s));
      const side = foes.length ? -110 : 90;
      ui.label('tet-score', 'Skor ' + s.score, { x: side, y: 220, w: 150, h: 46, size: 22 });
      ui.label('tet-lines', 'Baris ' + s.lines + ' · Lv ' + s.level, { x: side, y: 170, w: 150, h: 34, size: 16, color: '#aab1cc' });
      const next = s.queue.slice(0, 3);
      ui.add('tet-next', {
        pos: [side, 60, -6], sig: next.join(''),
        make: (k) => k.plate(110, 160, 10, '#11182c', (g) => next.forEach((t, i) => {
          g.fillStyle = COLORS[t];
          SHAPES[t][1].forEach(([x, y]) => g.fillRect(25 + x * 15 + (t === 'O' ? 15 : t === 'I' ? 0 : 8), 20 + i * 48 + y * 15, 14, 14));
        })),
      });
      if (s.pending) ui.label('tet-pending', 'Serangan +' + s.pending, { x: side, y: -50, w: 150, h: 34, size: 16, color: '#fca5a5', bg: '#4c0519' });

      if (foes.length) {
        const w = foes.length === 1 ? 200 : foes.length === 2 ? 170 : 130;
        foes.forEach((f, i) => {
          const x = 100 + (i + 0.5) * (w + 14) - (foes.length === 1 ? -40 : 0) - 50;
          board(ui, 'tet-foe' + i, x, -10, w, f.board);
          ui.label('tet-foename' + i, f.name + (f.over ? ' · K.O.' : ' · ' + f.score), { x, y: w + 20, w, h: 34, size: 15, color: f.over ? '#fca5a5' : '#e6e8ee' });
        });
        if (match.result) {
          ui.label('tet-result', match.result, { x: mainX, y: 40, z: 40, w: 300, h: 70, size: 34, bg: '#312e81' });
          ui.button('tet-again', { x: side, y: -110, w: 150, h: 54, label: 'Selesai', color: '#15803d', onClick: () => { online.quit(); solo = create(); } });
        } else ui.button('tet-quit', { x: side, y: -110, w: 150, h: 54, label: 'Menyerah', color: '#9f1239', onClick: () => { match.game.over = true; } });
      } else {
        ui.label('tet-best', 'Terbaik ' + Math.max(best, s.score), { x: side, y: -100, w: 150, h: 34, size: 16, color: '#fbbf24' });
        ui.button('tet-start', { x: 310, y: 210, w: 260, h: 60, color: '#15803d', label: running ? 'Bermain…' : s.over ? 'Main lagi' : 'Main sendiri', disabled: running, onClick: start });
        const lobby = online.lobby(), ready = lobby.filter((p) => !p.playing);
        ui.label('tet-mabar', 'Mabar (maks ' + MAX_PLAYERS + ' orang)', { x: 310, y: 130, w: 260, h: 40, size: 20 });
        const hint = !online.online() ? ['Sambung ke room atau rumah', 'teman untuk mabar'] : lobby.length ? lobby.slice(0, 3).map((p) => p.name + (p.playing ? ' (sedang main)' : ' siap')) : ['Menunggu teman membuka', 'Tetris di mesin arcade'];
        hint.forEach((t, i) => ui.label('tet-lobby' + i, t, { x: 310, y: 86 - i * 36, w: 260, h: 32, size: 15, color: '#aab1cc' }));
        ui.button('tet-versus', { x: 310, y: -40, w: 260, h: 60, color: '#7c3aed', label: 'Mulai mabar', disabled: !ready.length, onClick: () => { running = false; online.start(); } });
      }
      const pad = foes.length ? [] : [['left', '◀', 235, -150], ['cw', '⟳', 310, -130], ['right', '▶', 385, -150], ['soft', '▼', 260, -225], ['hard', '⤓', 360, -225]];
      pad.forEach(([id, label, x, y]) => ui.button('tet-' + id, { x, y, w: 70, h: 62, label, onClick: () => act(id) }));
      ui.label('tet-hint', '←→ geser · ↑ putar · ↓ turun · spasi jatuhkan', { x: -150, y: -290, w: 420, h: 30, size: 15, color: '#aab1cc' });
    }

    return {
      draw,
      onKey(e) {
        const a = KEYS[e.key.toLowerCase()];
        if (!a) return false;
        if (!(e.repeat && (a === 'hard' || a === 'cw' || a === 'ccw'))) act(a);
        return true;
      },
      leave() { online.leave(); running = false; },
    };
  }

  const api = { COLS, ROWS, create, move, rotate, softDrop, hardDrop, tick, lock, addGarbage, snapshot, ghost, validBoard, rng, createNet, page };
  if (typeof window !== 'undefined') window.DDTetris = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

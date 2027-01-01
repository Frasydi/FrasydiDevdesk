/* Permainan di rumah: catur (wajib dua pemain) dan lapangan sepak bola (hanya di halaman).
   Tuan rumah jadi wasit: tamu mengirim aksi, host memvalidasi lalu menyiarkan keadaan lewat relay `rtc`. */
(() => {
  /* ---------- aturan catur ----------
     Papan = string 64 karakter, indeks 0 = a8 (urutan FEN). Huruf besar = putih, '.' = kosong. */
  const START = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR';
  const newGame = () => ({ b: START, t: 'w', c: 'KQkq', e: -1, h: 0, last: null });
  const sideOf = (p) => (p === '.' ? '' : p === p.toUpperCase() ? 'w' : 'b');
  const other = (s) => (s === 'w' ? 'b' : 'w');
  const on = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;
  const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function attacked(b, sq, by) {
    const r = sq >> 3, f = sq & 7, is = (rr, ff, types) => { if (!on(rr, ff)) return false; const p = b[rr * 8 + ff]; return sideOf(p) === by && types.includes(p.toLowerCase()); };
    const pr = by === 'w' ? r + 1 : r - 1;
    if (is(pr, f - 1, 'p') || is(pr, f + 1, 'p')) return true;
    if (KN.some(([dr, df]) => is(r + dr, f + df, 'n'))) return true;
    if (DIAG.concat(ORTH).some(([dr, df]) => is(r + dr, f + df, 'k'))) return true;
    const ray = (dirs, types) => dirs.some(([dr, df]) => {
      for (let rr = r + dr, ff = f + df; on(rr, ff); rr += dr, ff += df) if (b[rr * 8 + ff] !== '.') return is(rr, ff, types);
      return false;
    });
    return ray(DIAG, 'bq') || ray(ORTH, 'rq');
  }
  const inCheck = (b, side) => attacked(b, b.indexOf(side === 'w' ? 'K' : 'k'), other(side));

  function pseudo(s, from) {
    const b = s.b, p = b[from], me = sideOf(p), r = from >> 3, f = from & 7, out = [];
    if (me !== s.t) return out;
    const add = (rr, ff) => { if (on(rr, ff) && sideOf(b[rr * 8 + ff]) !== me) out.push(rr * 8 + ff); };
    const slide = (dirs) => dirs.forEach(([dr, df]) => {
      for (let rr = r + dr, ff = f + df; on(rr, ff); rr += dr, ff += df) { add(rr, ff); if (b[rr * 8 + ff] !== '.') break; }
    });
    const t = p.toLowerCase();
    if (t === 'p') {
      const d = me === 'w' ? -1 : 1, start = me === 'w' ? 6 : 1;
      if (on(r + d, f) && b[(r + d) * 8 + f] === '.') {
        out.push((r + d) * 8 + f);
        if (r === start && b[(r + 2 * d) * 8 + f] === '.') out.push((r + 2 * d) * 8 + f);
      }
      [f - 1, f + 1].forEach((ff) => { if (on(r + d, ff)) { const to = (r + d) * 8 + ff; if (sideOf(b[to]) === other(me) || to === s.e) out.push(to); } });
    } else if (t === 'n') KN.forEach(([dr, df]) => add(r + dr, f + df));
    else if (t === 'b') slide(DIAG);
    else if (t === 'r') slide(ORTH);
    else if (t === 'q') slide(DIAG.concat(ORTH));
    else {
      DIAG.concat(ORTH).forEach(([dr, df]) => add(r + dr, f + df));
      // rokade: hak masih ada, jalur kosong, raja tidak sedang/melewati skak (kotak tujuan dicek oleh filter legal)
      const home = me === 'w' ? 60 : 4, rook = me === 'w' ? 'R' : 'r', foe = other(me);
      if (from === home && !attacked(b, home, foe)) {
        const [k, q] = me === 'w' ? ['K', 'Q'] : ['k', 'q'];
        if (s.c.includes(k) && b[home + 3] === rook && b[home + 1] === '.' && b[home + 2] === '.' && !attacked(b, home + 1, foe)) out.push(home + 2);
        if (s.c.includes(q) && b[home - 4] === rook && b[home - 1] === '.' && b[home - 2] === '.' && b[home - 3] === '.' && !attacked(b, home - 1, foe)) out.push(home - 2);
      }
    }
    return out;
  }

  const CASTLE_SQ = { 60: 'KQ', 63: 'K', 56: 'Q', 4: 'kq', 7: 'k', 0: 'q' };
  // jalankan langkah tanpa memeriksa keabsahan
  function play(s, from, to, promo) {
    const b = s.b.split(''), p = b[from], t = p.toLowerCase(), cap = b[to] !== '.';
    b[from] = '.';
    b[to] = p;
    if (t === 'p') {
      if (to === s.e) b[(from >> 3) * 8 + (to & 7)] = '.';
      if (to < 8 || to >= 56) { const x = 'qrbn'.includes(promo) && promo ? promo : 'q'; b[to] = s.t === 'w' ? x.toUpperCase() : x; }
    }
    if (t === 'k' && Math.abs(to - from) === 2) {
      const [a, z] = to > from ? [from + 3, from + 1] : [from - 4, from - 1];
      b[z] = b[a]; b[a] = '.';
    }
    const lost = (CASTLE_SQ[from] || '') + (CASTLE_SQ[to] || '');
    return {
      b: b.join(''), t: other(s.t), c: [...s.c].filter((x) => !lost.includes(x)).join(''),
      e: t === 'p' && Math.abs(to - from) === 16 ? (from + to) / 2 : -1,
      h: t === 'p' || cap ? 0 : s.h + 1, last: [from, to],
    };
  }
  const legalMoves = (s, from) => pseudo(s, from).filter((to) => !inCheck(play(s, from, to).b, s.t));
  const tryMove = (s, from, to, promo) => (legalMoves(s, from).includes(to) ? play(s, from, to, promo) : null);
  function status(s) {
    let any = false;
    for (let i = 0; i < 64 && !any; i++) if (sideOf(s.b[i]) === s.t && legalMoves(s, i).length) any = true;
    const chk = inCheck(s.b, s.t);
    if (!any) return chk ? 'mate' : 'stalemate';
    const rest = s.b.replace(/[.kK]/g, '');
    if (s.h >= 100 || rest === '' || /^[nNbB]$/.test(rest)) return 'draw';
    return chk ? 'check' : 'play';
  }

  /* ---------- meja catur: dua kursi pemain ---------- */
  const newTable = () => ({ st: newGame(), w: null, b: null, wn: '', bn: '' });
  const ready = (t) => t.w != null && t.b != null && t.w !== t.b;
  function tableOp(t, from, name, op) {
    if (!op || from == null) return false;
    const seat = t.w === from ? 'w' : t.b === from ? 'b' : '';
    if (op.a === 'sit') {
      if (seat || (op.c !== 'w' && op.c !== 'b') || t[op.c] != null) return false;
      t[op.c] = from; t[op.c + 'n'] = name || 'Tamu'; return true;
    }
    if (op.a === 'leave') { if (!seat) return false; t[seat] = null; t[seat + 'n'] = ''; return true; }
    if (op.a === 'reset') { if (!seat && (t.w != null || t.b != null)) return false; t.st = newGame(); return true; }
    if (op.a === 'move') {
      if (!ready(t) || seat !== t.st.t || status(t.st) === 'draw') return false;
      const next = tryMove(t.st, op.f, op.to, op.p);
      if (!next) return false;
      t.st = next; return true;
    }
    return false;
  }

  /* ---------- fisika bola (koordinat lokal lapangan) ---------- */
  const PITCH = { hx: 4.5, hz: 2.8, goal: 1.2, depth: 0.6, ball: 0.16, player: 0.3, max: 9 };
  const newBall = () => ({ x: 0, z: 0, vx: 0, vz: 0, s: [0, 0] });
  // kickers: [{ x, z, v }] dengan v = kecepatan jalan pemain; hasil true bila bola berubah
  function stepBall(o, dt, kickers = []) {
    const P = PITCH, x0 = o.x, z0 = o.z;
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) {
      for (const k of kickers) {
        const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz), R = P.ball + P.player;
        if (d >= R) continue;
        const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
        const sp = Math.min(P.max, k.v > 0.3 ? Math.max(3, k.v * 1.7) : 1);
        o.x = k.x + nx * R; o.z = k.z + nz * R;
        if (o.vx * nx + o.vz * nz < sp) { o.vx = nx * sp; o.vz = nz * sp; }
      }
      o.x += o.vx * h; o.z += o.vz * h;
      const mouth = Math.abs(o.z) < P.goal - P.ball;
      if (mouth && Math.abs(o.x) > P.hx + P.ball) {
        o.s[o.x > 0 ? 0 : 1]++; o.x = o.z = o.vx = o.vz = 0; o.goal = true; return true;
      }
      if (!mouth && Math.abs(o.x) > P.hx - P.ball) { o.x = Math.sign(o.x) * (P.hx - P.ball); o.vx *= -0.65; }
      if (Math.abs(o.z) > P.hz - P.ball) { o.z = Math.sign(o.z) * (P.hz - P.ball); o.vz *= -0.65; }
      const f = Math.exp(-1.1 * h); o.vx *= f; o.vz *= f;
      if (Math.hypot(o.vx, o.vz) < 0.08) o.vx = o.vz = 0;
    }
    return o.x !== x0 || o.z !== z0;
  }

  /* ---------- penempatan di halaman ---------- */
  // titik terdekat dari (x,z) untuk kotak setengah-ukuran (ex,ez) yang di dalam pagar dan tidak menimpa ruangan; null bila tak ada
  function fitOutdoor(x, z, ex, ez, rooms, yard) {
    const m = 0.35, x0 = yard.x0 + ex, x1 = yard.x1 - ex, z0 = yard.z0 + ez, z1 = yard.z1 - ez;
    if (x0 > x1 || z0 > z1) return null;
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const free = (a, c) => !rooms.some((r) => a + ex > r.x0 - m + 1e-6 && a - ex < r.x1 + m - 1e-6 && c + ez > r.z0 - m + 1e-6 && c - ez < r.z1 + m - 1e-6);
    // titik bebas terdekat di antara kotak sejajar sumbu selalu ada di salah satu koordinat ini
    const xs = [cl(x, x0, x1), x0, x1], zs = [cl(z, z0, z1), z0, z1];
    rooms.forEach((r) => { xs.push(r.x0 - m - ex, r.x1 + m + ex); zs.push(r.z0 - m - ez, r.z1 + m + ez); });
    let best = null, bd = Infinity;
    for (const a of xs) {
      if (a < x0 - 1e-6 || a > x1 + 1e-6) continue;
      for (const c of zs) {
        const d = (a - x) ** 2 + (c - z) ** 2;
        if (d < bd && c >= z0 - 1e-6 && c <= z1 + 1e-6 && free(a, c)) { best = [a, c]; bd = d; }
      }
    }
    return best;
  }

  const api = { newGame, legalMoves, tryMove, status, inCheck, newTable, tableOp, ready, PITCH, newBall, stepBall, fitOutdoor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;

  /* ---------- model 3D ---------- */
  const PROMO = { q: ['queen', 'Menteri'], r: ['rook', 'Benteng'], b: ['bishop', 'Gajah'], n: ['knight', 'Kuda'] };
  const SQ = 0.9 / 8, BY = 0.782; // lebar petak & tinggi papan (lokal meja)
  // papan hanya petak dan sorotan; bidaknya model 3D
  function drawBoard(tex, st, sel = -1, targets = []) {
    const g = tex.image.getContext('2d'); if (!g) return;
    const chk = inCheck(st.b, st.t) ? st.b.indexOf(st.t === 'w' ? 'K' : 'k') : -1;
    for (let i = 0; i < 64; i++) {
      const x = (i & 7) * 64, y = (i >> 3) * 64, dark = ((i >> 3) + i) % 2;
      g.fillStyle = i === sel ? '#4ade80' : i === chk ? '#ef4444' : st.last && st.last.includes(i) ? (dark ? '#a8923a' : '#d9c765') : dark ? '#8b5e3c' : '#e9d3ae';
      g.fillRect(x, y, 64, 64);
      if (!targets.includes(i)) continue;
      g.fillStyle = g.strokeStyle = 'rgba(16,185,129,.9)'; g.lineWidth = 6;
      g.beginPath(); g.arc(x + 32, y + 32, st.b[i] === '.' ? 11 : 28, 0, Math.PI * 2);
      if (st.b[i] === '.') g.fill(); else g.stroke();
    }
    tex.needsUpdate = true;
  }

  // gabungkan beberapa geometri (bagian satu bidak) menjadi satu
  function fuse(T, list) {
    const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
    const out = new T.BufferGeometry();
    for (const name of ['position', 'normal']) {
      const all = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
      parts.reduce((at, g) => { all.set(g.attributes[name].array, at); return at + g.attributes[name].array.length; }, 0);
      out.setAttribute(name, new T.BufferAttribute(all, 3));
    }
    return out;
  }
  let shapes = null;
  // ukuran dalam satuan lebar petak
  function pieceShapes(T) {
    if (shapes) return shapes;
    const lathe = (pts) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 14);
    const foot = [[0, 0], [0.36, 0], [0.36, 0.1], [0.27, 0.18]];
    const ball = (r, x, y, z) => new T.SphereGeometry(r, 10, 8).translate(x, y, z);
    const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
    const horse = new T.Shape();
    [[-0.2, 0], [0.22, 0], [0.2, 0.45], [0.12, 0.62], [0.36, 0.55], [0.38, 0.72], [0.1, 0.96], [0.06, 1.1], [-0.06, 0.95], [-0.22, 0.72]].forEach(([x, y], i) => (i ? horse.lineTo(x, y) : horse.moveTo(x, y)));
    // kepala kuda menghadap -z
    const head = new T.ExtrudeGeometry(horse, { depth: 0.22, bevelEnabled: false }).translate(0, 0, -0.11).rotateY(Math.PI / 2).translate(0, 0.2, 0);
    const list = {
      p: [lathe([...foot, [0.13, 0.55], [0.22, 0.6], [0.08, 0.65], [0, 0.65]]), ball(0.19, 0, 0.8, 0)],
      r: [lathe([...foot, [0.21, 0.75], [0.3, 0.8], [0.3, 0.98], [0, 0.98]]), ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => box(0.17, 0.15, 0.17, x * 0.19, 1.05, z * 0.19))],
      n: [lathe([...foot, [0.24, 0.24], [0, 0.24]]), head],
      b: [lathe([...foot, [0.12, 0.75], [0.23, 0.82], [0.1, 0.88], [0.21, 1.08], [0.14, 1.28], [0, 1.4]]), ball(0.07, 0, 1.43, 0)],
      q: [lathe([...foot, [0.14, 0.9], [0.25, 0.97], [0.14, 1.04], [0.27, 1.4], [0.16, 1.36], [0, 1.44]]), ball(0.11, 0, 1.54, 0)],
      k: [lathe([...foot, [0.15, 1.0], [0.27, 1.08], [0.16, 1.16], [0.24, 1.46], [0, 1.54]]), box(0.09, 0.4, 0.09, 0, 1.72, 0), box(0.28, 0.09, 0.09, 0, 1.76, 0)],
    };
    shapes = {};
    Object.keys(list).forEach((k) => { shapes[k] = fuse(T, list[k]).scale(SQ, SQ, SQ); });
    return shapes;
  }

  const squarePos = (i) => [((i & 7) - 3.5) * SQ, ((i >> 3) - 3.5) * SQ];
  // letakkan semua bidak; anim = { from, to, t } menggeser satu bidak dengan lompatan kecil
  function placePieces(g) {
    const u = sets.get(g), a = u.anim, count = {};
    for (const k in u.pieces) { count[k] = 0; u.squares[k] = []; }
    for (let i = 0; i < 64; i++) {
      const k = u.board[i]; if (k === '.') continue;
      const m = u.pieces[k], n = count[k]++;
      let [x, z] = squarePos(i), y = BY;
      if (a && a.to === i) {
        const [fx, fz] = squarePos(a.from), t = a.t * a.t * (3 - 2 * a.t);
        x = fx + (x - fx) * t; z = fz + (z - fz) * t; y += Math.sin(Math.PI * t) * 0.12;
      }
      u.dummy.position.set(x, y, z); u.dummy.rotation.y = sideOf(k) === 'w' ? 0 : Math.PI; u.dummy.updateMatrix();
      m.setMatrixAt(n, u.dummy.matrix); u.squares[k][n] = i;
    }
    for (const k in u.pieces) {
      const m = u.pieces[k];
      m.count = count[k]; m.instanceMatrix.needsUpdate = true;
      m.computeBoundingBox(); m.computeBoundingSphere(); // dipakai untuk culling & klik
    }
  }
  function setBoard(g, st) {
    const u = sets.get(g), prev = u && u.board;
    if (!u || prev === st.b) return;
    const moved = prev && st.last && prev[st.last[0]] !== '.' && st.b[st.last[0]] === '.';
    u.board = st.b; u.anim = moved ? { from: st.last[0], to: st.last[1], t: 0 } : null;
    placePieces(g);
  }

  // bukan di userData: userData ikut diserialisasi saat objek di-clone
  const sets = new WeakMap();
  // geser bidak yang baru jalan; true selama masih bergerak
  function animate(g, dt) {
    const u = sets.get(g); if (!u || !u.anim) return false;
    u.anim.t = Math.min(1, u.anim.t + dt / 0.3);
    placePieces(g);
    if (u.anim.t >= 1) u.anim = null;
    return true;
  }
  // petak yang ditunjuk sinar: bidak didahulukan, lalu papan; -1 bila meleset
  function squareAt(g, ray) {
    const u = sets.get(g); if (!u) return -1;
    g.updateMatrixWorld(true);
    const hit = ray.intersectObjects(Object.values(u.pieces), false)[0];
    if (hit) return u.squares[hit.object.name.slice(5)][hit.instanceId];
    const board = ray.intersectObject(g.getObjectByName('chessboard'), false)[0];
    if (!board) return -1;
    const at = g.worldToLocal(board.point.clone()), x = Math.floor(at.x / SQ + 4), y = Math.floor(at.z / SQ + 4);
    return x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1;
  }

  const part = (T, g, geo, color, x, y, z, extra) => {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.7, ...extra }));
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  function canvasPlane(T, g, w, h, pw, ph, name, y) {
    const c = document.createElement('canvas'); c.width = pw; c.height = ph;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; m.name = name; m.userData.ownMap = true; g.add(m); return tex;
  }
  function buildChess(T) {
    const g = new T.Group();
    part(T, g, new T.BoxGeometry(1.04, 0.06, 1.04), 0x5a3a22, 0, 0.75, 0);
    part(T, g, new T.CylinderGeometry(0.08, 0.1, 0.72, 12), 0x3f2a1a, 0, 0.36, 0);
    part(T, g, new T.CylinderGeometry(0.36, 0.4, 0.05, 20), 0x3f2a1a, 0, 0.03, 0);
    drawBoard(canvasPlane(T, g, 0.9, 0.9, 512, 512, 'chessboard', BY), newGame());
    const sides = [new T.MeshStandardMaterial({ color: 0xf4ead6, roughness: 0.4 }), new T.MeshStandardMaterial({ color: 0x24201f, roughness: 0.35, metalness: 0.25 })];
    const geo = pieceShapes(T), u = { pieces: {}, squares: {}, dummy: new T.Object3D() };
    sets.set(g, u);
    for (const k of 'PNBRQKpnbrqk') {
      const m = new T.InstancedMesh(geo[k.toLowerCase()], sides[sideOf(k) === 'w' ? 0 : 1], k.toLowerCase() === 'p' ? 8 : k.toLowerCase() === 'k' ? 1 : 10);
      m.name = 'piece' + k; u.pieces[k] = m; g.add(m);
    }
    setBoard(g, newGame());
    return g;
  }
  function buildPitch(T) {
    const g = new T.Group(), P = PITCH;
    const tex = canvasPlane(T, g, P.hx * 2 + 0.4, P.hz * 2 + 0.4, 470, 300, 'pitch', 0.022), c = tex.image.getContext('2d');
    if (c) {
      for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#3c8a46' : '#46994f'; c.fillRect(i * 47, 0, 47, 300); }
      c.strokeStyle = '#eef7ee'; c.lineWidth = 3; c.strokeRect(10, 10, 450, 280);
      c.beginPath(); c.moveTo(235, 10); c.lineTo(235, 290); c.stroke();
      c.beginPath(); c.arc(235, 150, 45, 0, Math.PI * 2); c.stroke();
      c.strokeRect(10, 75, 60, 150); c.strokeRect(400, 75, 60, 150);
    }
    for (const s of [-1, 1]) {
      const post = (x, z, h) => part(T, g, new T.CylinderGeometry(0.05, 0.05, h, 10), 0xf8fafc, x, h / 2, z);
      const bar = (w, d, x, y, z) => part(T, g, new T.BoxGeometry(w, 0.07, d), 0xf8fafc, x, y, z);
      for (const z of [-P.goal, P.goal]) { post(s * P.hx, z, 1.2); post(s * (P.hx + P.depth), z, 0.7); bar(P.depth, 0.05, s * (P.hx + P.depth / 2), 0.7, z); }
      bar(0.07, P.goal * 2 + 0.1, s * P.hx, 1.2, 0); bar(0.05, P.goal * 2, s * (P.hx + P.depth), 0.7, 0);
    }
    const ball = part(T, g, new T.IcosahedronGeometry(P.ball, 1), 0xf8fafc, 0, P.ball + 0.03, 0, { flatShading: true });
    ball.castShadow = false; ball.name = 'ball'; ball.userData.dyn = true;
    const spot = part(T, ball, new T.IcosahedronGeometry(P.ball * 0.55, 0), 0x111827, 0, P.ball * 0.55, 0, { flatShading: true });
    spot.castShadow = false;
    return g;
  }

  /* ---------- keadaan & jaringan ---------- */
  const own = { chess: new Map(), balls: new Map() }, theirs = { chess: new Map(), balls: new Map() };
  const M = () => window.DDMulti;
  let me = null, rev = 1, sendT = 0, dirty = new Set();

  const role = () => { const x = M(), R = x && x.room; return R && R.kind === 'house' && x.status === 'online' ? (R.own ? 'host' : 'guest') : 'solo'; };
  const store = () => (role() === 'guest' ? theirs : own);
  const get = (map, id, make) => { let v = map.get(id); if (!v) { if (map.size > 100) map.clear(); map.set(id, (v = make())); } return v; };
  const others = () => (M() ? M().players.map((p) => p.id).filter((id) => id !== me) : []);
  const nameOf = (id) => ((M() && M().players.find((p) => p.id === id)) || {}).name || 'Tamu';
  const send = (to, data) => M().send({ t: 'rtc', to, kind: 'ice', data: { game: 1, ...data } });
  const tableData = (id, t) => ({ k: 'chess', id, st: t.st, w: t.w, b: t.b, wn: t.wn, bn: t.bn });
  const ballData = (id, o) => ({ k: 'ball', id, x: o.x, z: o.z, vx: o.vx, vz: o.vz, s: o.s });
  const changed = () => { rev++; renderPanel(); };

  function hostOp(id, from, op) {
    const t = get(own.chess, id, newTable);
    const ok = tableOp(t, from, nameOf(from), op);
    if (ok) changed();
    // ditolak pun dikirim balik supaya layar tamu kembali sama dengan host
    others().forEach((to) => { if (ok || to === from) send(to, tableData(id, t)); });
  }
  function act(id, op) {
    const r = role();
    if (r === 'host') hostOp(id, me, op);
    else if (r === 'guest') others().forEach((to) => send(to, { k: 'op', id, op }));
  }

  const validSt = (s) => s && typeof s.b === 'string' && s.b.length === 64 && /^[.pnbrqkPNBRQK]+$/.test(s.b) && s.b.includes('k') && s.b.includes('K') && (s.t === 'w' || s.t === 'b') && typeof s.c === 'string';
  function rtc(msg) {
    const d = msg.data, r = role();
    if (typeof d.id !== 'string' || d.id.length > 40) return;
    if (d.k === 'sp') { if (window.DDSports) window.DDSports.rtc(msg); return; }
    if (d.k === 'pt') { if (window.DDPartyApp) window.DDPartyApp.rtc(msg); return; }
    if (d.k === 'op') { if (r === 'host') hostOp(d.id, msg.from, d.op); return; }
    if (r !== 'guest') return;
    if (d.k === 'chess' && validSt(d.st)) {
      const t = get(theirs.chess, d.id, newTable);
      Object.assign(t, { st: d.st, w: d.w, b: d.b, wn: String(d.wn || ''), bn: String(d.bn || '') });
      changed();
    } else if (d.k === 'ball' && [d.x, d.z, d.vx, d.vz].every(Number.isFinite) && Array.isArray(d.s)) {
      const o = get(theirs.balls, d.id, newBall), s = [d.s[0] | 0, d.s[1] | 0];
      if (s[0] + s[1] > o.s[0] + o.s[1] && o.tx !== undefined) sound('goal');
      else if (o.tx !== undefined) kickSound(o, Math.hypot(o.vx, o.vz), Math.hypot(d.vx, d.vz));
      Object.assign(o, { tx: d.x, tz: d.z, vx: d.vx, vz: d.vz, s });
    }
  }

  function joined(id) {
    if (window.DDSports) window.DDSports.joined(id);
    if (window.DDPartyApp) window.DDPartyApp.joined(id);
    me = id; theirs.chess.clear(); theirs.balls.clear(); dirty.clear();
    own.chess.forEach((t) => { t.w = t.b = null; t.wn = t.bn = ''; });
    close(); rev++;
  }
  function add(id) {
    if (window.DDSports) window.DDSports.add(id);
    if (window.DDPartyApp) window.DDPartyApp.add(id);
    if (role() !== 'host') return;
    own.chess.forEach((t, k) => send(id, tableData(k, t)));
    own.balls.forEach((o, k) => send(id, ballData(k, o)));
    renderPanel();
  }
  function leave(id) {
    if (window.DDSports) window.DDSports.leave(id);
    if (window.DDPartyApp) window.DDPartyApp.leave(id);
    if (role() !== 'host') { renderPanel(); return; }
    own.chess.forEach((t, k) => {
      if (tableOp(t, id, '', { a: 'leave' })) { others().forEach((to) => { if (to !== id) send(to, tableData(k, t)); }); rev++; }
    });
    renderPanel();
  }

  const sound = (name, k) => { const S = window.SFX; if (S && S.play) S.play(name, k); };
  // bola yang mendadak lebih cepat berarti baru ditendang
  function kickSound(o, before, after) {
    const now = Date.now();
    if (after - before > 0.8 && !(now - o.kickAt < 150)) { o.kickAt = now; sound('kick', after / PITCH.max); }
  }
  function chessSound(e, st) {
    const was = e.lastBoard; e.lastBoard = st.b;
    if (!was || was === st.b) return;
    const count = (b) => b.replace(/\./g, '').length;
    if (count(st.b) > count(was)) return; // papan disusun ulang
    sound(count(st.b) < count(was) ? 'capture' : 'piece');
    const res = status(st);
    if (res === 'check') sound('alert'); else if (res === 'mate') sound('win');
  }

  /* ---------- tiap frame: simulasi bola, gambar papan ---------- */
  const score = document.createElement('div'); score.className = 'gscore'; document.body.append(score);
  let scoreTxt = '';
  // ents: perabot rumah; self: { x, z, v }; at(id): posisi pemain lain. Hasil true bila perlu gambar ulang.
  function update(dt, ents, self, at) {
    let redraw = false, near = '', found = false;
    const r = role(), S = store(), guests = r === 'host' ? others() : [];
    for (const e of ents) {
      if (e.type === 'catur') {
        const mine = e.id === openId;
        if (mine) { openEnt = e; found = true; }
        if (e.gameRev !== rev) {
          e.gameRev = rev;
          const st = get(S.chess, e.id, newTable).st, m = e.g.getObjectByName('chessboard');
          chessSound(e, st);
          setBoard(e.g, st);
          if (m) drawBoard(m.material.map, st, mine ? sel : -1, mine && sel >= 0 ? legalMoves(st, sel) : []);
          redraw = true;
        }
        if (animate(e.g, dt)) redraw = true;
      } else if (e.type === 'bola') {
        const o = get(S.balls, e.id, newBall), g = e.g, c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
        const local = (x, z) => [(x - g.position.x) * c - (z - g.position.z) * s, (x - g.position.x) * s + (z - g.position.z) * c];
        const [lx, lz] = local(self.x, self.z);
        if (Math.abs(lx) < PITCH.hx + 2 && Math.abs(lz) < PITCH.hz + 2) near = o.s[0] + ' – ' + o.s[1];
        if (r === 'guest') {
          if (o.tx !== undefined) {
            const f = Math.exp(-1.1 * dt), k = Math.min(1, dt * 12);
            o.tx += o.vx * dt; o.tz += o.vz * dt; o.vx *= f; o.vz *= f;
            o.tx = Math.max(-PITCH.hx - PITCH.depth, Math.min(PITCH.hx + PITCH.depth, o.tx)); o.tz = Math.max(-PITCH.hz, Math.min(PITCH.hz, o.tz));
            if (Math.hypot(o.tx - o.x, o.tz - o.z) > 3) { o.x = o.tx; o.z = o.tz; } else { o.x += (o.tx - o.x) * k; o.z += (o.tz - o.z) * k; }
          }
        } else {
          const kick = [{ x: lx, z: lz, v: self.v }];
          guests.forEach((id) => { const q = at(id); if (q) { const [x, z] = local(q.x, q.z); kick.push({ x, z, v: 2.8 }); } });
          const speed = Math.hypot(o.vx, o.vz);
          if (stepBall(o, dt, kick)) dirty.add(e.id);
          if (o.goal) { o.goal = false; sound('goal'); } else kickSound(o, speed, Math.hypot(o.vx, o.vz));
        }
        const b = g.getObjectByName('ball');
        if (b) {
          const dx = o.x - b.position.x, dz = o.z - b.position.z;
          if (Math.abs(dx) + Math.abs(dz) > 0.0005) {
            b.position.x = o.x; b.position.z = o.z; b.rotation.z -= dx / PITCH.ball; b.rotation.x += dz / PITCH.ball; redraw = true;
          }
        }
      }
    }
    // total pesan rtc dijaga di bawah 24/dtk (batas server 60/dtk, sinkron rumah memakai 25/dtk)
    sendT += dt;
    if (dirty.size && guests.length && sendT >= Math.max(1 / 12, (guests.length * dirty.size) / 24)) {
      sendT = 0;
      dirty.forEach((id) => guests.forEach((to) => send(to, ballData(id, own.balls.get(id)))));
      dirty.clear();
    } else if (!guests.length) dirty.clear();
    if (near !== scoreTxt) {
      scoreTxt = near; score.classList.toggle('on', !!near);
      if (near) DDIcon.set(score, 'ball', near); else score.textContent = '';
    }
    if (openId && !found) close(); // mejanya sudah tidak ada
    return redraw;
  }

  /* ---------- panel catur ---------- */
  let box = null, openId = null, openEnt = null, sel = -1, promo = null;
  // isi berupa teks, atau larik simpul (mis. ikon + teks)
  const el = (tag, cls, txt, fn) => { const n = document.createElement(tag); if (cls) n.className = cls; if (Array.isArray(txt)) n.append(...txt); else if (txt) n.textContent = txt; if (fn) n.addEventListener('click', fn); return n; };
  function open(id, ent) {
    if (!box) { box = el('div', 'chess'); document.body.append(box); }
    openId = id; openEnt = ent || null; sel = -1; promo = null; box.classList.add('on'); changed();
  }
  function close() { if (openId) rev++; openId = openEnt = null; sel = -1; promo = null; if (box) box.classList.remove('on'); }
  function info() {
    const r = role(), t = get(store().chess, openId, newTable), st = t.st;
    const seat = r === 'solo' ? '' : t.w === me ? 'w' : t.b === me ? 'b' : '';
    const res = status(st), both = ready(t), over = res === 'mate' || res === 'stalemate' || res === 'draw';
    return { r, t, st, seat, res, both, over, mine: both && !over && seat === st.t };
  }
  function move(f, to, p) { sel = -1; promo = null; act(openId, { a: 'move', f, to, p }); changed(); }
  // klik di meja 3D
  function click(ray) {
    if (!openId || !openEnt) return;
    const { st, seat, mine } = info(), i = squareAt(openEnt.g, ray);
    if (!mine || i < 0) return;
    if (sel >= 0 && legalMoves(st, sel).includes(i)) {
      if (st.b[sel].toLowerCase() === 'p' && (i < 8 || i >= 56)) { promo = [sel, i]; changed(); } else move(sel, i);
      return;
    }
    sel = sideOf(st.b[i]) === seat ? i : -1; promo = null; changed();
  }
  // posisi kamera pemain: di belakang warnanya sendiri (penonton dari sisi putih)
  function view() {
    if (!openId || !openEnt) return null;
    const g = openEnt.g, d = info().seat === 'b' ? -0.7 : 0.7, p = g.position;
    return { pos: [p.x + Math.sin(g.rotation.y) * d, p.y + 1.7, p.z + Math.cos(g.rotation.y) * d], look: [p.x, p.y + 0.74, p.z], fov: 50 };
  }
  function renderPanel() {
    if (!openId || !box) return;
    const { r, t, st, seat, res, both, over, mine } = info();
    const nm = (c) => (c === 'w' ? t.wn || 'Putih' : t.bn || 'Hitam');
    let msg;
    if (r === 'solo') msg = 'Catur butuh 2 pemain. Sambungkan lalu undang teman berkunjung ke rumahmu.';
    else if (res === 'mate') msg = 'Skakmat! ' + nm(other(st.t)) + ' menang';
    else if (res === 'stalemate') msg = 'Remis: pat';
    else if (res === 'draw') msg = 'Remis';
    else if (!both) msg = 'Menunggu 2 pemain (putih & hitam harus orang berbeda)';
    else msg = 'Giliran ' + nm(st.t) + (st.t === seat ? ' (kamu)' : '') + (res === 'check' ? ' — skak!' : '');

    if (!mine) { sel = -1; promo = null; }

    const player = (c, label) => {
      const taken = t[c] != null, row = el('div', 'ch-player' + (st.t === c && both && !over ? ' turn' : ''));
      row.append(el('span', '', [el('i', 'ch-dot ' + c), el('span', '', label + ': ' + (taken ? nm(c) + (seat === c ? ' (kamu)' : '') : 'kosong'))]));
      if (seat === c) row.append(el('button', '', 'Berdiri', () => { act(openId, { a: 'leave' }); renderPanel(); }));
      else if (!taken && !seat && r !== 'solo') row.append(el('button', '', 'Main di sini', () => { act(openId, { a: 'sit', c }); renderPanel(); }));
      return row;
    };
    const card = el('div', 'ch-card');
    const head = el('div', 'ch-head'); head.append(el('b', '', DDIcon.label('pawn', 'Catur')), el('button', '', DDIcon.label('x', 'Tutup (Esc)'), close));
    card.append(head, player('b', 'Hitam'), player('w', 'Putih'), el('div', 'ch-msg', res === 'mate' && r !== 'solo' ? DDIcon.label('trophy', msg) : msg));
    if (mine) card.append(el('div', 'ch-hint', 'Klik bidakmu di meja, lalu klik petak tujuannya.'));
    if (promo) {
      const row = el('div', 'ch-promo', 'Promosi jadi: ');
      'qrbn'.split('').forEach((x) => { const b = el('button', '', [DDIcon(PROMO[x][0])], () => move(promo[0], promo[1], x)); b.title = PROMO[x][1]; row.append(b); });
      card.append(row);
    }
    if (seat || (r !== 'solo' && t.w == null && t.b == null)) card.append(el('button', 'ch-reset', DDIcon.label('undo', 'Ulang permainan'), () => { act(openId, { a: 'reset' }); renderPanel(); }));
    box.replaceChildren(card);
  }
  addEventListener('keydown', (e) => {
    if (openId && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); }
  }, true);

  window.DDGames = Object.assign(api, { buildChess, buildPitch, update, open, close, click, view, rtc, joined, add, leave });
  Object.defineProperty(api, 'isOpen', { get: () => !!openId });
})();

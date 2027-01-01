/* Whiteboard bersama di ruang rapat. Sinkron lewat relay rtc (data.wb) sehingga server tidak perlu diubah. */
(() => {
  const W = 1600, H = 760, BG = '#f8fafc';
  const COLORS = ['#111827', '#dc2626', '#2563eb', '#16a34a', '#f59e0b', '#9333ea', BG];
  const ERASER = COLORS.length - 1;
  // angka = koordinat (x,y bergantian); satu pesan rtc harus tetap di bawah 4 KB
  const SEG = 300, MAX_NUMS = 1600, MAX_TOTAL = 60000, MAX_STROKES = 600, MAX_DEAD = 2000;

  const createBoard = () => ({ strokes: new Map(), dead: new Set(), seq: 0 });
  const ordered = (b) => [...b.strokes.values()].sort((x, y) => x.ord - y.ord);
  const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

  function remove(b, id) {
    b.strokes.delete(id); b.dead.add(id);
    if (b.dead.size > MAX_DEAD) b.dead.delete(b.dead.values().next().value);
  }
  function trim(b) {
    let total = 0;
    for (const s of b.strokes.values()) total += s.p.length;
    if (total <= MAX_TOTAL && b.strokes.size <= MAX_STROKES) return;
    for (const s of ordered(b)) {
      if (total <= MAX_TOTAL && b.strokes.size <= MAX_STROKES) break;
      total -= s.p.length; b.strokes.delete(s.id);
    }
  }
  // pesan dari pemain lain; kembalikan true bila papan berubah
  function apply(b, d, from, host) {
    if (!d) return false;
    if (d.k === 'clear') {
      if (from !== host) return false;
      [...b.strokes.keys()].forEach((id) => remove(b, id));
      return true;
    }
    if (d.k === 'del') {
      const s = b.strokes.get(d.id);
      if (typeof d.id !== 'string' || (s && s.owner !== from && from !== host)) return false;
      remove(b, d.id);
      return !!s;
    }
    const g = d.k === 'seg' && d.s;
    if (!g || typeof g.id !== 'string' || !g.id || g.id.length > 40 || b.dead.has(g.id)) return false;
    if (!int(g.c, 0, ERASER) || !int(g.w, 1, 60) || !int(g.at, 0, MAX_NUMS) || g.at % 2) return false;
    if (!Array.isArray(g.p) || !g.p.length || g.p.length % 2 || g.p.length > SEG || g.at + g.p.length > MAX_NUMS || !g.p.every((v) => int(v, 0, W))) return false;
    // hanya host (saat membalas sinkronisasi) yang boleh mengirim atas nama pemilik lain
    const synced = from === host && int(d.i, 0, MAX_STROKES);
    const owner = from === host && g.o != null ? g.o : from;
    let s = b.strokes.get(g.id);
    if (s && s.owner !== owner && from !== host) return false;
    if (!s) b.strokes.set(g.id, (s = { id: g.id, owner, c: g.c, w: g.w, p: [], ord: ++b.seq }));
    // goresan hasil sinkronisasi lebih tua daripada yang digambar setelah kita masuk
    if (synced) s.ord = d.i - 1e6;
    g.p.forEach((v, i) => { s.p[g.at + i] = v; });
    trim(b);
    return true;
  }
  function segment(s, at) {
    const p = [];
    for (let i = at; i < at + SEG && s.p[i] !== undefined; i++) p.push(s.p[i]);
    return { id: s.id, c: s.c, w: s.w, o: s.owner, at, p };
  }

  function draw(ctx, b) {
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const s of ordered(b)) {
      ctx.strokeStyle = ctx.fillStyle = COLORS[s.c];
      ctx.lineWidth = s.w;
      let prev = null;
      for (let i = 0; i < s.p.length; i += 2) {
        const x = s.p[i], y = s.p[i + 1];
        // lubang = potongan yang belum sampai
        if (x === undefined) { prev = null; continue; }
        ctx.beginPath();
        if (prev) { ctx.moveTo(prev[0], prev[1]); ctx.lineTo(x, y); ctx.stroke(); } else { ctx.arc(x, y, s.w / 2, 0, Math.PI * 2); ctx.fill(); }
        prev = [x, y];
      }
    }
  }

  const core = { W, H, SEG, MAX_NUMS, ERASER, createBoard, apply, ordered, segment };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  /* ---------- jaringan ---------- */
  const M = () => window.DDMulti;
  let board = createBoard(), me = null;
  const hostId = () => { const r = M() && M().room; return r ? r.host : null; };
  // di kelas/kuliah hanya guru/dosen dan yang diizinkannya yang boleh menulis
  const mayDraw = (id) => { const c = window.DDClass; return !c || !c.canDraw || c.canDraw(id); };
  let ctrl = [], syncQ = [], timer = 0, nextAt = 0;
  const dirty = new Map(); // id goresanku -> jumlah angka yang sudah terkirim
  const peers = () => (M() ? M().players.map((p) => p.id).filter((id) => id !== me) : []);

  function next() {
    if (ctrl.length) return ctrl.shift();
    for (const [id, at] of dirty) {
      const s = board.strokes.get(id);
      // goresan yang masih digambar tetap diantre walau untuk saat ini sudah terkirim semua
      if (!s || at >= s.p.length) { if (!s || !s.live) dirty.delete(id); continue; }
      const g = segment(s, at);
      delete g.o;
      dirty.set(id, at + g.p.length);
      return { data: { wb: 1, k: 'seg', s: g } };
    }
    while (syncQ.length) {
      const q = syncQ.shift(), s = board.strokes.get(q.id);
      if (s) return { to: q.to, data: { wb: 1, k: 'seg', i: q.i, s: segment(s, q.at) } };
    }
    return null;
  }
  const pending = () => ctrl.length || syncQ.length || [...dirty].some(([id, at]) => { const s = board.strokes.get(id); return s && at < s.p.length; });
  function kick() { if (!timer && me != null) timer = setTimeout(pump, Math.max(0, nextAt - Date.now())); }
  function pump() {
    timer = 0;
    const msg = next();
    if (!msg) return;
    const to = msg.to != null ? [msg.to] : peers();
    to.forEach((id) => M().send({ t: 'rtc', to: id, kind: 'ice', data: msg.data }));
    // satu pesan per penerima: jeda mengikuti jumlah penerima agar tidak melewati batas rtc server
    nextAt = Date.now() + Math.max(120, (to.length * 1000) / 30);
    if (pending()) kick();
  }
  function queueSync(to) {
    syncQ = syncQ.filter((q) => q.to !== to);
    ordered(board).forEach((s, i) => { for (let at = 0; at < s.p.length; at += SEG) syncQ.push({ to, id: s.id, at, i }); });
    kick();
  }

  /* ---------- tampilan ---------- */
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const listeners = [];
  let raf = 0;
  const paint = () => { raf = 0; draw(ctx, board); listeners.forEach((f) => f()); };
  const repaint = () => { if (!raf) raf = requestAnimationFrame(paint); };
  draw(ctx, board);

  const h = DD.h;
  let color = 0, width = 8, cur = null, onClose = null, root = null, clearBtn = null, tools = [];
  const locked = () => me != null && !mayDraw(me);
  const isOpen = () => !!root && root.classList.contains('on');

  function refresh() {
    if (!clearBtn) return;
    const off = locked();
    if (off) endStroke();
    tools.forEach((b) => { b.disabled = off; });
    canvas.style.cursor = off ? 'default' : '';
    root.title = off ? 'Hanya lihat: minta izin guru/dosen untuk menulis' : '';
    clearBtn.disabled = me != null && hostId() !== me;
    clearBtn.title = clearBtn.disabled ? 'Hanya host yang bisa menghapus semua' : 'Hapus semua';
  }
  function endStroke() {
    if (cur) { const s = board.strokes.get(cur.id); if (s) s.live = false; }
    cur = null;
  }
  function newStroke(points) {
    const id = DD.uid();
    const s = { id, owner: me, c: color, w: color === ERASER ? Math.min(60, width * 5) : width, p: points, ord: ++board.seq, live: true };
    board.strokes.set(id, s); dirty.set(id, 0); cur = s; trim(board);
  }
  const point = (e) => {
    const r = canvas.getBoundingClientRect(), fit = (v, max) => Math.round(Math.min(max, Math.max(0, v)));
    return [fit(((e.clientX - r.left) * W) / r.width, W), fit(((e.clientY - r.top) * H) / r.height, H)];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || locked()) return;
    e.preventDefault(); canvas.setPointerCapture(e.pointerId);
    newStroke(point(e)); repaint(); kick();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!cur) return;
    // papan dibersihkan host saat masih menggambar
    if (board.strokes.get(cur.id) !== cur) { cur = null; return; }
    const [x, y] = point(e), p = cur.p, lx = p[p.length - 2], ly = p[p.length - 1];
    if (Math.abs(x - lx) + Math.abs(y - ly) < 3) return;
    if (p.length >= MAX_NUMS) { endStroke(); newStroke([lx, ly, x, y]); } else p.push(x, y);
    repaint(); kick();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => canvas.addEventListener(t, () => { endStroke(); kick(); }));

  function undo() {
    if (locked()) return;
    endStroke();
    const mine = ordered(board).filter((s) => s.owner === me).pop();
    if (!mine) return;
    remove(board, mine.id); dirty.delete(mine.id);
    ctrl.push({ data: { wb: 1, k: 'del', id: mine.id } });
    repaint(); kick();
  }
  function clearAll() {
    if ((me != null && hostId() !== me) || !board.strokes.size || !confirm('Hapus semua isi whiteboard untuk semua orang?')) return;
    endStroke(); dirty.clear(); syncQ = [];
    [...board.strokes.keys()].forEach((id) => remove(board, id));
    ctrl.push({ data: { wb: 1, k: 'clear' } });
    repaint(); kick();
  }
  function save() {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = h('a', { href: URL.createObjectURL(blob), download: 'whiteboard-' + new Date().toISOString().slice(0, 10) + '.png' });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  }

  function build() {
    const bar = h('div', { class: 'wb-bar' });
    const group = (items, pick) => items.map(([v, el], n) => {
      el.addEventListener('click', () => { pick(v); items.forEach(([, o]) => o.classList.toggle('on', o === el)); });
      if (n === 0) el.classList.add('on');
      return el;
    });
    const swatches = COLORS.slice(0, ERASER).map((c, i) => [i, h('button', { class: 'wb-c', title: 'Warna', style: { background: c } })]);
    swatches.push([ERASER, h('button', { title: 'Penghapus' }, 'Penghapus')]);
    const sizes = group([[8, h('button', {}, 'Sedang')], [4, h('button', {}, 'Tipis')], [18, h('button', {}, 'Tebal')]], (v) => { width = v; });
    let undoBtn = null;
    bar.append(h('strong', {}, 'Whiteboard'), ...group(swatches, (v) => { color = v; }),
      h('span', { class: 'wb-sep' }), ...sizes,
      h('span', { class: 'wb-grow' }),
      (undoBtn = h('button', { title: 'Urungkan goresanku (Ctrl+Z)', onclick: undo }, 'Urungkan')),
      (clearBtn = h('button', { onclick: clearAll }, 'Hapus semua')),
      h('button', { onclick: save }, 'Simpan PNG'),
      h('button', { onclick: () => close() }, 'Tutup (Esc)'));
    // pemilih warna/ketebalan + urungkan: dimatikan bila hanya boleh melihat
    tools = [...bar.querySelectorAll('.wb-c, button[title="Penghapus"]'), ...sizes, undoBtn];
    root = h('div', { id: 'wb' }, bar, canvas);
    document.body.append(root);
  }
  function open(closed) {
    if (isOpen()) return;
    if (!root) build();
    onClose = closed || null; root.classList.add('on'); refresh();
  }
  function close() {
    if (!isOpen()) return;
    endStroke(); root.classList.remove('on');
    const f = onClose; onClose = null; if (f) f();
  }
  addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    const k = e.key.toLowerCase();
    // tombol suara & F-keys tetap diteruskan
    if (['v', 't', 'm'].includes(k) && !e.ctrlKey && !e.metaKey) return;
    if (/^f\d+$/.test(k)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (k === 'escape') close(); else if (k === 'z' && (e.ctrlKey || e.metaKey)) undo();
  }, true);

  function reset() {
    close(); clearTimeout(timer); timer = 0; nextAt = 0; ctrl = []; syncQ = []; dirty.clear(); cur = null; me = null;
    board = createBoard(); repaint();
  }

  window.DDWhiteboard = {
    canvas, open, close, reset, refresh, get isOpen() { return isOpen(); },
    onChange(f) { listeners.push(f); },
    joined(id, host) { reset(); me = id; if (host != null && host !== id) { ctrl.push({ to: host, data: { wb: 1, k: 'sync' } }); kick(); } },
    leave(id) { syncQ = syncQ.filter((q) => q.to !== id); },
    rtc(m) {
      const d = m.data;
      if (d.k === 'sync') { if (hostId() === me) queueSync(m.from); return; }
      if (m.from !== hostId() && !mayDraw(m.from)) return;
      if (apply(board, d, m.from, hostId())) repaint();
    },
  };
})();

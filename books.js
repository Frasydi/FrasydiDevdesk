/* Perpustakaan: impor PDF jadi buku, atur sampul, baca sebagai buku 3D (1 halaman buku = 1 halaman PDF). */
(() => {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // bentangan 0 = [kosong, hal 1], bentangan k = [hal 2k, hal 2k+1]; 0 berarti tidak ada halaman
  const spreadCount = (n) => Math.floor(n / 2) + 1;
  const spreadPages = (s, n) => [s > 0 && s * 2 <= n ? s * 2 : 0, s >= 0 && s * 2 + 1 <= n ? s * 2 + 1 : 0];
  const spreadOfPage = (p, n) => clamp(Math.floor(p / 2), 0, spreadCount(n) - 1);
  // muat persegi w×h ke dalam W×H tanpa mengubah rasio
  function contain(w, h, W, H) {
    const k = Math.min(W / w, H / h);
    return { x: (W - w * k) / 2, y: (H - h * k) / 2, w: w * k, h: h * k };
  }
  // lengkungan lembar saat dibalik (lebar 1): theta 0 = rata di kanan, PI = rata di kiri; ujung luar tertinggal dari punggung
  function leafShape(theta, curl, dir, segs) {
    const out = [[0, 0]];
    for (let i = 0, x = 0, z = 0; i < segs; i++) {
      const phi = clamp(theta - dir * curl * Math.sin(theta) * ((i + 0.5) / segs), 0, Math.PI);
      x += Math.cos(phi) / segs; z += Math.sin(phi) / segs; out.push([x, z]);
    }
    return out;
  }

  // buku yang dibawa (tinggi halaman 2): jarak & geser kamera overlay. fill = porsi tinggi layar, mid = pusat buku (NDC)
  // opt: { zoom 1..2.5 mendekatkan kamera, focus = satu halaman saja (side -1 kiri / 1 kanan) }
  function heldView(W, aspect, big, closed, fov = 26, opt = {}) {
    const tan = Math.tan((fov * Math.PI) / 360), focus = !!opt.focus, zoom = clamp(opt.zoom || 1, 1, 2.5);
    const fill = focus ? 0.9 : big ? 0.8 : 0.42, mid = focus ? 0.02 : big ? 0.05 : -0.44, halfW = focus || closed ? W / 2 : W;
    const d = Math.max(1 / (tan * fill), (halfW + 0.12) / (tan * aspect * (focus || big ? 0.94 : 0.7))) / zoom;
    return { d, x: closed ? W / 2 : focus ? (opt.side < 0 ? -W / 2 : W / 2) : 0, y: -mid * d * tan };
  }
  // info buku dari pemain lain: hanya judul & warna yang valid
  function bookInfo(v) {
    if (!v || typeof v.title !== 'string' || !/^#[0-9a-f]{6}$/i.test(v.color)) return null;
    return { title: v.title.slice(0, 60), color: v.color };
  }
  // tiap rak punya katalog sendiri; buku lama atau yang raknya sudah dihapus masuk rak utama
  const MAIN_SHELF = 'stack';
  const shelfOf = (meta, ids, main = MAIN_SHELF) => (meta.shelf && ids.includes(meta.shelf) ? meta.shelf : main);
  const fileSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  // susunan punggung buku di rak; rows = [[y, x0, x1]] menurut urutan diisi, buku yang tidak muat tidak digambar
  function shelfSlots(books, rows, k = 1) {
    const out = [];
    let r = 0, x = rows[0][1];
    for (const b of books) {
      const t = clamp(0.035 + (b.pages || 0) / 4000, 0.035, 0.075) * k, h = (0.26 + ([...String(b.id)].reduce((n, c) => n + c.charCodeAt(0), 0) % 9) * 0.01) * k;
      while (r < rows.length && x + t > rows[r][2]) { r++; if (r < rows.length) x = rows[r][1]; }
      if (r >= rows.length) break;
      out.push({ book: b, x: x + t / 2, y: rows[r][0], t, h });
      x += t + 0.008;
    }
    return out;
  }

  const PAL = ['#7c2d3a', '#1f4e79', '#2f6b45', '#8a5a14', '#4b3b78', '#1f6f6b', '#8b3a1d', '#374151'];
  const BASE = () => new URL('lib/pdfjs/', document.baseURI).href;
  let libP = null;
  const pdfLib = () => (libP ||= import(BASE() + 'pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = BASE() + 'pdf.worker.min.mjs'; return m; }));
  async function openPdf(blob) {
    const lib = await pdfLib();
    return lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), useWasm: false, wasmUrl: BASE() + 'wasm/', standardFontDataUrl: BASE() + 'standard_fonts/' }).promise;
  }
  const closePdf = (pdf) => { if (pdf) pdf.loadingTask.destroy().catch(() => {}); };

  /* ---------- penyimpanan lokal (IndexedDB): meta+sampul dipisah dari berkas PDF ---------- */
  let dbP = null;
  const db = () => (dbP ||= new Promise((res, rej) => {
    const q = indexedDB.open('devdesk-books', 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('meta', { keyPath: 'id' }); q.result.createObjectStore('files', { keyPath: 'id' }); };
    q.onsuccess = () => res(q.result); q.onerror = () => { dbP = null; rej(q.error); };
  }));
  async function tx(stores, mode, fn) {
    const t = (await db()).transaction(stores, mode);
    return new Promise((res, rej) => {
      const r = fn(t);
      t.oncomplete = () => res(r && r.result); t.onerror = t.onabort = () => rej(t.error);
    });
  }
  const store = {
    list: async () => (await tx(['meta'], 'readonly', (t) => t.objectStore('meta').getAll())).sort((a, b) => b.added - a.added),
    file: async (id) => (await tx(['files'], 'readonly', (t) => t.objectStore('files').get(id)))?.blob,
    add: (meta, blob) => tx(['meta', 'files'], 'readwrite', (t) => { t.objectStore('meta').put(meta); t.objectStore('files').put({ id: meta.id, blob }); }),
    put: (meta) => tx(['meta'], 'readwrite', (t) => { t.objectStore('meta').put(meta); }),
    del: (id) => tx(['meta', 'files'], 'readwrite', (t) => { t.objectStore('meta').delete(id); t.objectStore('files').delete(id); }),
  };
  // selama bertamu, rak membaca dari tuan rumah (bookshare.js); null = kembali ke bukuku
  let remote = null;
  const source = () => remote || store;
  function setRemote(next) {
    if (remote === next) return;
    remote = next;
    dispatchEvent(new CustomEvent('dd:books', { detail: 'source' }));
  }

  /* ---------- gambar halaman & sampul ---------- */
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  async function pageCanvas(pdf, n, W, H) {
    const page = await pdf.getPage(n), base = page.getViewport({ scale: 1 }), fit = contain(base.width, base.height, W, H);
    const viewport = page.getViewport({ scale: fit.w / base.width }), tmp = mkCanvas(viewport.width, viewport.height);
    await page.render({ canvas: tmp, viewport }).promise;
    const c = mkCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(tmp, fit.x, fit.y);
    return c;
  }
  function textCover(title, color, aspect) {
    const H = 768, c = mkCanvas(H * aspect, H), g = c.getContext('2d'), W = c.width;
    g.fillStyle = color; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 0, W * 0.07, H);
    g.strokeStyle = '#e7c873'; g.lineWidth = 6; g.strokeRect(W * 0.12, H * 0.06, W * 0.8, H * 0.88);
    const size = Math.round(Math.min(64, W * 0.11));
    g.font = '700 ' + size + 'px Georgia, serif'; g.fillStyle = '#fdf6e3'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const max = W * 0.7, lines = [''];
    for (const word of String(title).split(/\s+/)) {
      const last = lines.length - 1, next = lines[last] ? lines[last] + ' ' + word : word;
      if (lines[last] && g.measureText(next).width > max) lines.push(word); else lines[last] = next;
    }
    const shown = lines.slice(0, 7);
    shown.forEach((l, i) => g.fillText(l, W * 0.52, H * 0.42 + (i - (shown.length - 1) / 2) * size * 1.25, max));
    return c;
  }
  async function imageCover(file, aspect) {
    const bmp = await createImageBitmap(file), H = 768, c = mkCanvas(H * aspect, H), k = Math.max(c.width / bmp.width, H / bmp.height);
    c.getContext('2d').drawImage(bmp, (c.width - bmp.width * k) / 2, (H - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
    bmp.close();
    return c;
  }
  const jpeg = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.86));
  async function blobCanvas(blob) {
    const bmp = await createImageBitmap(blob), c = mkCanvas(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
    return c;
  }

  /* ---------- buku kecil di tangan avatar (cermin, mode foto, pemain lain) ---------- */
  const props = new Map();
  function heldProp(T, color, title) {
    const key = color + '|' + title;
    let g = props.get(key);
    if (!g) {
      g = new T.Group(); g.name = 'heldBook';
      const basic = (c, map) => new T.MeshBasicMaterial({ color: map ? 0xffffff : c, map: map || null });
      const tex = new T.CanvasTexture(textCover(title, color, 0.72)); tex.colorSpace = T.SRGBColorSpace;
      const cover = basic(color), art = basic(color, tex), paper = basic(0xf4efe2), ink = basic(0x8a8577);
      const part = (w, h, d, m, x, y, z, par) => { const q = new T.Mesh(new T.BoxGeometry(w, h, d), m); q.position.set(x, y, z); par.add(q); return q; };
      for (const s of [-1, 1]) {
        const half = new T.Group(); half.rotation.y = -s * 0.28; g.add(half);
        // sisi -Z = sampul (terlihat orang lain), sisi +Z = halaman (menghadap pembaca)
        part(0.19, 0.26, 0.012, s < 0 ? [cover, cover, cover, cover, cover, art] : cover, s * 0.095, 0, 0, half);
        part(0.172, 0.24, 0.016, paper, s * 0.088, 0, 0.014, half);
        for (let i = 0; i < 7; i++) part(0.13, 0.006, 0.002, ink, s * 0.09, 0.08 - i * 0.026, 0.023, half);
      }
      props.set(key, g);
      if (props.size > 12) props.delete(props.keys().next().value);
    }
    const c = g.clone(); c.userData.key = key; return c;
  }

  /* ---------- UI ---------- */
  // o: { T, renderer, enter(), exit(), restore(), onChange(list), sfx(), skin(), taken() }
  function create(o) {
    const T = o.T, renderer = o.renderer;
    let active = false, list = [], rd = null, token = 0, sc = null, openStack = null, dropEditor = null;
    let view = '', big = false, chain = Promise.resolve();
    const jobs = [];
    const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
    const btn = (icon, text, fn, cls) => {
      const b = el('button', cls || ''); b.type = 'button'; window.DDIcon.set(b, icon, text);
      b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); fn(); }); return b;
    };
    const root = el('div'); root.id = 'bookui'; document.body.append(root);
    const screen = o.screen;
    let message = '', selected = '', sureId = '', libPage = 0;
    const say = (text) => { message = text || ''; screen.redraw(); };

    // sampul sebagai kanvas (tekstur dari ImageBitmap akan terbalik), dimuat sekali per blob
    const covers = new WeakMap();
    function coverOf(meta) {
      const blob = meta.cover;
      if (!blob) return null;
      if (!covers.has(blob)) { covers.set(blob, null); blobCanvas(blob).then((c) => { covers.set(blob, c); screen.redraw(); }).catch(() => {}); }
      return covers.get(blob);
    }
    const readingClass = (on) => document.body.classList.toggle('reading', on);
    const showScreen = (id, draw, onClose, onWheel) => screen.open({ id, ...at, size: [1000, 680], tilt: 0.2, turn: id === 'rak' ? 0.14 : 0.3, near: 130, draw, onClose, onWheel });
    const hideScreen = () => { if (screen.id === 'rak' || screen.id === 'sampul') screen.hide(); };
    let at = null, shelfNow = null; // null = tampilkan semua buku (mis. saat bertamu)
    const mine = () => (shelfNow ? list.filter((m) => shelfOf(m, shelfNow.ids, shelfNow.main) === shelfNow.id) : list);

    /* ----- letak buku: di rak (at kosong), di atas meja (at), atau di tangan ----- */
    const guestAt = new Map(); // bertamu: buku tuan rumah hanya dipindah di layar sendiri
    const atOf = (m) => (remote && guestAt.has(m.id) ? guestAt.get(m.id) : m.at) || null;
    const changed = () => o.onChange(list.map((m) => ({ id: m.id, title: m.title, color: m.color, pages: m.pages, shelf: m.shelf, at: atOf(m), held: !!(rd && rd.carry && rd.meta.id === m.id) })));
    function setSpot(id, patch) {
      const listed = list.find((m) => m.id === id);
      if (remote) guestAt.set(id, patch.at);
      else {
        [listed, rd && rd.meta.id === id ? rd.meta : null].forEach((m) => { if (m) Object.assign(m, patch); });
        const meta = rd && rd.meta.id === id ? rd.meta : listed;
        if (meta) store.put(meta).catch(() => {});
      }
      changed();
    }
    function place(at) {
      if (!rd || !rd.carry) return false;
      setSpot(rd.meta.id, { at }); putAway();
      return true;
    }
    function shelve(shelf) {
      if (!rd || !rd.carry) return false;
      setSpot(rd.meta.id, { shelf, at: null }); putAway();
      return true;
    }
    async function take(id) { const m = list.find((x) => x.id === id); return !!m && (await carry(m, true)) !== false; }
    // meja dipindah atau dihapus: bukunya kembali ke rak
    function unsupported(ok) { list.filter((m) => atOf(m) && !ok(atOf(m))).forEach((m) => setSpot(m.id, { at: null })); }

    async function refresh() {
      try { list = await source().list(); } catch (e) { list = []; say('Penyimpanan buku tidak bisa dibuka: ' + (e && e.message)); }
      changed();
      screen.redraw();
    }

    /* ----- daftar buku ----- */
    const fileInput = (accept, multiple) => {
      const i = el('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.style.display = 'none'; document.body.append(i); return i;
    };
    const picker = fileInput('application/pdf,.pdf', true), imagePicker = fileInput('image/*', false);
    picker.addEventListener('change', () => { importFiles([...picker.files]); picker.value = ''; });

    const STEPS = { wait: ['Menunggu giliran', 4], open: ['Membaca PDF…', 30], cover: ['Membuat sampul…', 65], save: ['Menyimpan…', 85], done: ['Masuk rak', 100], fail: ['', 100] };
    function drawQueue(ui) {
      // pekerjaan yang belum selesai lebih dulu, lalu yang terbaru
      const busy = jobs.filter((j) => j.state !== 'done' && j.state !== 'fail');
      (busy.length ? busy : jobs.slice(-1)).slice(0, 1).forEach((j, i) => {
        const x = -220, y = -336, pct = STEPS[j.state][1], color = j.state === 'fail' ? '#ef4444' : '#22c55e';
        const now = j.meta && (list.find((q) => q.id === j.meta.id) || j.meta);
        ui.label('job' + i, j.name + ' · ' + (j.error || STEPS[j.state][0] + ' ' + fileSize(j.size)), { x, y, z: 120, w: 380, h: 34, size: 17, color: j.state === 'fail' ? '#fca5a5' : '#e6e8ee' });
        ui.add('jobbar' + i, { pos: [x - 180 + 1.8 * pct, y - 22, 128], sig: pct + color, make: (k) => k.slab(Math.max(6, 3.6 * pct), 9, 12, color, { r: 4 }) });
        if (now) ui.button('jobread' + i, { x: x + 160, y, z: 138, w: 60, h: 28, d: 14, label: 'Baca', size: 16, on: true, onClick: () => read(now) });
      });
      if (jobs.length && !busy.length) ui.button('clear', { x: 80, y: -336, z: 120, w: 130, h: 34, label: 'Bersihkan', size: 18, onClick: () => { jobs.length = 0; } });
    }

    async function remove(m) {
      if (sureId !== m.id) { sureId = m.id; screen.redraw(); return; }
      sureId = '';
      // dilepas dulu: unload menyimpan posisi baca, jadi tidak boleh terjadi setelah dihapus
      if (rd && rd.meta.id === m.id) unload();
      try { await store.del(m.id); } catch (e) { say('Gagal menghapus buku'); return; }
      for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].meta && jobs[i].meta.id === m.id) jobs.splice(i, 1);
      await refresh();
    }

    const PER_ROW = 8, PER_PAGE = PER_ROW * 2;
    const pageCount = () => Math.max(1, Math.ceil(mine().length / PER_PAGE));
    const turnShelf = (d) => { libPage = clamp(libPage + d, 0, pageCount() - 1); };
    const carriedId = () => (rd && rd.carry ? rd.meta.id : '');

    // ukuran buku: tebal mengikuti jumlah halaman, tinggi sedikit bervariasi
    const bookSize = (m) => {
      const h = 170 + ([...m.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 30);
      return { t: clamp(34 + m.pages / 12, 34, 62), h, d: clamp(h * m.aspect, 100, 170) };
    };
    // buku sungguhan: sampul di sisi +x, punggung berjudul di sisi +z
    function bookMesh(k, m, { t, h, d }, cover) {
      const paper = k.mat('#ece5d3', { roughness: 0.9 }), skin = k.mat(m.color);
      const art = k.mat(cover ? 0xffffff : m.color, { map: cover ? k.texture(d, h, (g) => g.drawImage(cover, 0, 0, d, h)) : null });
      const spine = k.mat(0xffffff, { map: k.texture(t, h, (g) => {
        g.fillStyle = m.color; g.fillRect(0, 0, t, h);
        g.fillStyle = '#e7c873'; g.fillRect(0, 10, t, 4); g.fillRect(0, h - 14, t, 4);
        g.translate(t / 2, h / 2); g.rotate(Math.PI / 2);
        k.write(g, m.title, 0, 0, { size: Math.min(19, t * 0.46), weight: 700, color: '#fdf6e3', max: h - 40 });
      }, 2) });
      return k.group(k.box(t, h, d, [art, skin, paper, paper, spine, paper]));
    }
    function shelf(ui, id, x, y, z, w, h, d, color) {
      ui.add(id, { pos: [x, y, z], sig: [w, h, d, color].join(), make: (k) => k.slab(w, h, d, color, { r: 4, roughness: 0.8 }) });
    }

    function drawLibrary(ui) {
      const books = mine();
      ui.label('title', (shelfNow ? shelfNow.name : 'Perpustakaan') + (remote ? ' tuan rumah' : '') + ' · ' + books.length + ' buku', { x: -310, y: 305, z: 20, w: 340, h: 48, d: 20, size: 24, bg: '#5a3d26', color: '#fdf6e3' });
      if (!remote) ui.button('pick', { x: -20, y: 305, z: 20, w: 200, h: 48, label: '+ Tambah PDF', color: '#15803d', size: 22, onClick: () => picker.click() });
      if (openStack) ui.button('stack', { x: 230, y: 305, z: 20, w: 240, h: 48, label: 'Tech Stack halaman', size: 21, onClick: () => { const f = openStack; close(); f(); } });
      ui.button('close', { x: 430, y: 305, z: 20, w: 110, h: 48, label: '✕ Tutup', size: 22, color: '#7f1d1d', onClick: close });
      ui.label('hint', message || (remote ? 'Klik buku untuk mengambilnya · hanya bisa dibaca' : 'Klik buku untuk mengambilnya · seret & lepas PDF ke sini'), { x: -180, y: 253, z: 0, w: 580, h: 32, size: 17, color: message ? '#fca5a5' : '#cbd5e1' });
      drawQueue(ui);

      // lemari kayu
      shelf(ui, 'back', -180, -20, -100, 620, 500, 16, '#3f2a1a');
      shelf(ui, 'side-l', -498, -20, -5, 18, 500, 200, '#6b4a2f');
      shelf(ui, 'side-r', 138, -20, -5, 18, 500, 200, '#6b4a2f');
      [['top', 221], ['mid', 4], ['low', -246]].forEach(([id, y]) => shelf(ui, 'board-' + id, -180, y, -5, 620, 22, 200, '#7a5436'));

      libPage = clamp(libPage, 0, pageCount() - 1);
      const cur = books.find((m) => m.id === selected) || books.find((m) => m.id === carriedId());
      if (!books.length) ui.label('empty', remote ? remote.status || 'Rak tuan rumah masih kosong.' : 'Rak masih kosong. Tambahkan PDF pertamamu.', { x: -180, y: 110, z: 40, w: 500, h: 56, size: 23 });
      const page = books.slice(libPage * PER_PAGE, (libPage + 1) * PER_PAGE);
      if (cur && !page.includes(cur)) page.push(cur);
      let x = -470;
      page.forEach((m, i) => {
        const size = bookSize(m), row = Math.floor(i / PER_ROW), top = row ? -235 : 15, cover = coverOf(m);
        if (i % PER_ROW === 0) x = -470;
        // punggung buku rata di depan supaya tidak saling menutupi
        const home = [x + size.t / 2, top + size.h / 2, 80 - size.d / 2];
        x += size.t + 8;
        const out = m === cur;
        ui.add('book' + m.id, {
          pos: out ? [310, 90, 130] : home, rot: out ? [0, -Math.PI / 2 + 0.22, 0] : [0, 0, 0], scale: out ? 1.35 : 1,
          hover: out ? [0, 12, 0] : [0, 0, 70],
          sig: [ui.ref(cover), m.color, m.title, size.t, m.aspect].join('|'),
          make: (k) => bookMesh(k, m, size, cover),
          click: () => { if (selected === m.id) read(m); else { selected = m.id; sureId = ''; } },
        });
      });
      if (pageCount() > 1) {
        ui.button('shelf-prev', { x: -440, y: -288, z: 70, w: 60, h: 44, label: '‹', disabled: !libPage, onClick: () => turnShelf(-1) });
        ui.label('shelf-page', libPage + 1 + ' / ' + pageCount(), { x: -180, y: -288, z: 70, w: 120, h: 36, size: 20 });
        ui.button('shelf-next', { x: 80, y: -288, z: 70, w: 60, h: 44, label: '›', disabled: libPage >= pageCount() - 1, onClick: () => turnShelf(1) });
      }
      if (!cur) return;

      const carried = cur.id === carriedId(), last = cur.lastPage || 1;
      ui.label('cur-title', cur.title, { x: 320, y: -68, z: 90, w: 320, h: 36, size: 20 });
      ui.label('cur-info', (carried ? 'Dibawa · ' : atOf(cur) ? 'Di atas meja · ' : '') + cur.pages + ' halaman' + (last > 1 ? ' · hal. ' + last : ''), { x: 320, y: -104, z: 90, w: 320, h: 28, size: 16, color: '#94a3b8' });
      const act = (id, y, text, fn, color) => ui.button(id, { x: 320, y, z: 110, w: 300, h: 46, label: text, color, size: 21, onClick: fn });
      act('read', -148, 'Baca', () => read(cur), '#4c5fd5');
      act('carry', -200, carried ? 'Taruh' : 'Bawa sambil jalan', () => { if (carried) putAway(); else carry(cur); });
      if (remote) return;
      act('cover', -252, 'Atur sampul', () => editCover(cur));
      act('delete', -304, sureId === cur.id ? 'Yakin hapus?' : 'Hapus', () => remove(cur), '#7f1d1d');
    }

    function showLibrary() {
      view = 'lib'; root.className = ''; root.replaceChildren(); readingClass(false);
      showScreen('rak', drawLibrary, close, turnShelf);
    }

    async function runJob(job, file) {
      const set = (state) => { job.state = state; screen.redraw(); };
      let pdf = null;
      try {
        set('open');
        pdf = await openPdf(file);
        const first = (await pdf.getPage(1)).getViewport({ scale: 1 }), aspect = clamp(first.width / first.height, 0.4, 2.2);
        set('cover');
        const cover = await jpeg(await pageCanvas(pdf, 1, 768 * aspect, 768));
        set('save');
        const meta = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title: job.name, pages: pdf.numPages, aspect,
          color: PAL[Math.floor(Math.random() * PAL.length)], coverType: 'page', coverPage: 1, cover, lastPage: 1, added: Date.now(), shelf: job.shelf };
        await store.add(meta, file);
        job.meta = meta; job.state = 'done'; selected = meta.id;
        await refresh();
      } catch (e) {
        job.error = e && e.name === 'PasswordException' ? 'PDF berpassword belum didukung' : 'Gagal diimpor (' + ((e && e.message) || e) + ')';
        set('fail');
      } finally { closePdf(pdf); }
    }
    // satu per satu supaya PDF besar tidak diurai bersamaan
    function importFiles(files) {
      if (remote) return chain;
      files.forEach((file) => {
        const job = { name: file.name.replace(/\.pdf$/i, ''), size: file.size || 0, state: 'wait', shelf: shelfNow ? shelfNow.id : MAIN_SHELF };
        jobs.push(job);
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { job.state = 'fail'; job.name = file.name; job.error = 'Bukan berkas PDF'; return; }
        chain = chain.then(() => runJob(job, file));
      });
      screen.redraw();
      return chain;
    }

    /* ----- atur sampul ----- */
    async function editCover(meta) {
      if (rd && rd.meta.id === meta.id) unload();
      view = 'edit'; message = '';
      let pdf = null, file = null, result = null, preview = null, seq = 0;
      let kind = meta.coverType || 'page', color = meta.color, pageNo = meta.coverPage || 1, title = meta.title;
      const aspect = meta.aspect, pageNum = () => clamp(Math.round(+pageNo) || 1, 1, meta.pages);
      async function update() {
        const me = ++seq;
        try {
          let c = null;
          if (kind === 'text') c = textCover(title || meta.title, color, aspect);
          else if (kind === 'image') c = file ? await imageCover(file, aspect) : null;
          else {
            if (!pdf) pdf = await openPdf(await store.file(meta.id));
            c = await pageCanvas(pdf, pageNum(), 768 * aspect, 768);
          }
          if (me !== seq || !c) return;
          result = preview = c; say('');
        } catch (e) { say('Sampul gagal dibuat: ' + ((e && e.message) || e)); }
      }
      const drop = () => { seq++; closePdf(pdf); pdf = null; dropEditor = null; imagePicker.onchange = null; };
      dropEditor = drop;
      const done = () => { drop(); if (active) showLibrary(); };
      imagePicker.value = '';
      imagePicker.onchange = () => { file = imagePicker.files[0] || null; update(); };
      const setKind = (k) => { kind = k; result = null; update(); };
      const save = async () => {
        const next = { ...meta, title: title.trim() || meta.title, color, coverType: kind, coverPage: pageNum() };
        if (kind === 'text') result = textCover(next.title, next.color, aspect);
        try { if (result) next.cover = await jpeg(result); await store.put(next); } catch (e) { say('Gagal menyimpan sampul'); return; }
        await refresh(); done();
      };
      const draw = (ui) => {
        const shown = preview || coverOf(meta), size = { t: 54, h: 420, d: clamp(420 * aspect, 180, 400) };
        ui.add('preview', {
          pos: [-290, -10, 0], rot: [0, -Math.PI / 2 + 0.35, 0], fromRot: [0, Math.PI / 2, 0], hover: [0, 10, 0],
          sig: [ui.ref(shown), color, title].join('|'),
          make: (k) => bookMesh(k, { color, title: title || meta.title }, size, shown),
        });
        const step = (d) => { pageNo = clamp(pageNum() + d, 1, meta.pages); ui.set('page', pageNo); update(); };
        const tag = (id, str, x, y, w) => ui.label(id, str, { x, y, w, h: 30, size: 17, color: '#cbd5e1' });
        ui.label('edit-title', 'Atur sampul', { x: 200, y: 310, w: 520, h: 50, d: 20, size: 28 });
        tag('l-title', 'Judul (klik lalu ketik)', 200, 255, 260);
        ui.field('title', { x: 200, y: 205, w: 520, value: meta.title, max: 120, onEnter: save, onInput: (v) => { title = v; if (kind === 'text') update(); } });
        [['page', 'Halaman PDF'], ['image', 'Gambar sendiri'], ['text', 'Judul + warna']].forEach(([v, text], i) => ui.button('kind-' + v, { x: 25 + i * 175, y: 125, w: 165, h: 54, label: text, size: 19, on: kind === v, onClick: () => setKind(v) }));
        if (kind === 'page') {
          ui.button('page-less', { x: -30, y: 50, w: 60, h: 54, label: '‹', onClick: () => step(-1) });
          ui.field('page', { x: 70, y: 50, w: 120, value: pageNo, max: 5, onInput: (v) => { pageNo = v; if (+v >= 1) update(); } });
          ui.button('page-more', { x: 170, y: 50, w: 60, h: 54, label: '›', onClick: () => step(1) });
          tag('l-page', 'halaman dari ' + meta.pages, 340, 50, 230);
        } else if (kind === 'image') ui.button('image', { x: 200, y: 50, w: 320, h: 54, label: file ? 'Ganti gambar…' : 'Pilih gambar…', onClick: () => imagePicker.click() });
        tag('l-color', 'Warna buku', 200, -20, 200);
        // kaleng cat
        [...new Set([...PAL, meta.color])].forEach((c, i) => {
          const on = color === c;
          ui.add('color' + i, {
            pos: [-40 + i * 60, -80, on ? 40 : 0], rot: [Math.PI / 2 - 0.5, 0, 0], scale: on ? 1.2 : 1, hover: [0, 8, 14], sig: c,
            make: (k) => { const can = k.cyl(24, 44, '#cbd5e1', { metalness: 0.7, roughness: 0.35 }), paint = k.cyl(20, 6, c); paint.position.y = 23; return k.group(can, paint); },
            click: () => { color = c; if (kind === 'text') update(); },
          });
        });
        if (message) ui.label('edit-msg', message, { x: 200, y: -140, w: 520, h: 34, size: 17, color: '#fca5a5' });
        ui.button('save', { x: 100, y: -215, w: 300, h: 70, d: 40, label: 'Simpan', color: '#15803d', onClick: save });
        ui.button('cancel', { x: 370, y: -215, w: 190, h: 70, d: 40, label: 'Batal', onClick: done });
      };
      showScreen('sampul', draw, done);
    }

    /* ----- pembaca 3D ----- */
    const H = 2, SEGS = 24;
    function paperTex(color) {
      const c = mkCanvas(8, 8), g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 8, 8);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
    }
    const pageMat = (map, side) => new T.MeshBasicMaterial({ map, toneMapped: false, side: side || T.FrontSide });
    function buildScene() {
      const scene = new T.Scene(); scene.background = new T.Color(0x14111c);
      const camera = new T.PerspectiveCamera(26, 1, 0.1, 60), book = new T.Group(); book.rotation.x = -0.07; scene.add(book);
      const paper = paperTex('#f7f2e6');
      const flat = (mat) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), mat); book.add(m); return m; };
      const box = (color) => { const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color, toneMapped: false })); book.add(m); return m; };
      const left = flat(pageMat(paper)), right = flat(pageMat(paper));
      const boardL = box(0x333333), boardR = box(0x333333);
      // tumpukan tepi kertas: tiap lapis sedikit lebih lebar agar terlihat seperti lembaran
      const stacks = [-1, 1].map((s) => Array.from({ length: 6 }, (_, i) => box(i % 2 ? 0xd8d0bc : 0xf1ead8)));
      const leafGeo = new T.PlaneGeometry(1, 1, SEGS, 1), backGeo = leafGeo.clone(), uv = backGeo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      const front = new T.Mesh(leafGeo, pageMat(paper)), back = new T.Mesh(backGeo, pageMat(paper, T.BackSide));
      front.frustumCulled = back.frustumCulled = false; book.add(front, back);
      // tangan 3D yang memegang buku (hanya saat dibawa): bahan berlampu, ruas jari dan sendi bulat, ibu jari di atas halaman, lengan di bawah
      scene.add(new T.HemisphereLight(0xfff4e6, 0x2a2438, 1.05));
      const sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(-1.5, 2.5, 4); scene.add(sun);
      const skin = new T.MeshStandardMaterial({ color: (o.skin && o.skin()) || 0xf0c4a0, roughness: 0.62, metalness: 0 }), sleeve = new T.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.85, metalness: 0 });
      const Y = new T.Vector3(0, 1, 0);
      const hands = [-1, 1].map((s) => {
        const g = new T.Group(), P = (x, y, z) => new T.Vector3(s * x, y, z);
        const ball = (p, r, mat, sx, sy, sz) => { const m = new T.Mesh(new T.SphereGeometry(r, 16, 12), mat || skin); m.position.copy(p); m.scale.set(sx || 1, sy || 1, sz || 1); g.add(m); return m; };
        const limb = (a, b, r0, r1, mat) => {
          const d = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.CylinderGeometry(r1, r0, d.length(), 14, 1), mat || skin);
          m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(Y, d.normalize()); g.add(m); return m;
        };
        // telapak tangan di tepi luar buku
        ball(P(0.02, 0.0, -0.02), 0.15, skin, 1.0, 1.05, 0.62);
        // tiga jari melingkar di tepi luar sampul, tiap jari dua ruas dengan sendi
        [0, 1, 2].forEach((i) => {
          const y = -0.07 + i * 0.13, k = [P(0.1, y, -0.05), P(0.22, y + 0.005, -0.1), P(0.22, y + 0.01, -0.2), P(0.09, y + 0.015, -0.24)];
          limb(k[0], k[1], 0.046, 0.04); ball(k[1], 0.042); limb(k[1], k[2], 0.04, 0.036); ball(k[2], 0.037); limb(k[2], k[3], 0.036, 0.03); ball(k[3], 0.03);
        });
        // ibu jari menekan tepi halaman ke dalam
        const th = [P(-0.05, -0.08, 0.02), P(-0.13, 0.06, 0.08), P(-0.22, 0.2, 0.085)];
        limb(th[0], th[1], 0.065, 0.055); ball(th[1], 0.057); limb(th[1], th[2], 0.055, 0.045); ball(th[2], 0.047, skin, 1, 1.1, 0.9);
        // lengan turun keluar layar
        const wrist = P(0.1, -0.2, -0.06), elbow = P(0.42, -0.95, -0.18);
        limb(wrist, elbow, 0.12, 0.19, sleeve); ball(wrist, 0.125, sleeve); ball(elbow, 0.19, sleeve);
        limb(P(0.07, -0.12, -0.04), wrist, 0.1, 0.11, skin);
        g.visible = false; book.add(g); return g;
      });      return { scene, camera, book, paper, left, right, boardL, boardR, stacks, front, back, skin, hands, bg: scene.background };
    }
    const setMap = (mesh, tex) => { if (mesh.material.map !== tex) mesh.material.map = tex; };

    function setSide(s, stack, board, layers, show) {
      const W = rd.W;
      board.visible = show;
      board.scale.set(W + 0.09, H + 0.14, 0.04); board.position.set(s * (W + 0.09) / 2, 0, -0.2);
      stack.forEach((m, i) => {
        m.visible = show && i < layers;
        const d = 0.024, w = W + 0.008 * (i + 1);
        m.scale.set(w, H + 0.008 * (i + 1), d); m.position.set(s * w / 2, 0, -d * (i + 0.5) - 0.002);
      });
    }

    const tex = (page) => (page && rd.cache.get(page)?.tex) || (page ? sc.paper : null);
    // susun buku sesuai bentangan sekarang / balikan yang sedang berjalan
    function pose() {
      const { W, meta } = rd, f = rd.flip, cur = rd.s, last = spreadCount(meta.pages) - 1;
      const coverFlip = f && (f.from < 0 || f.to < 0), closed = !f && cur < 0;
      // saat membalik: kiri diam = bentangan terendah, kanan diam = bentangan tertinggi
      const lo = f ? Math.min(f.from, f.to) : cur, hi = f ? Math.max(f.from, f.to) : cur;
      const leftPage = spreadPages(lo, meta.pages)[0], rightPage = spreadPages(hi, meta.pages)[1];
      const showLeft = !coverFlip && !closed;
      const s = Math.max(0, f ? Math.min(f.from, f.to) : cur), frac = last ? s / last : 0.5;
      setSide(-1, sc.stacks[0], sc.boardL, 1 + Math.round(frac * 5), showLeft);
      setSide(1, sc.stacks[1], sc.boardR, closed || coverFlip ? 6 : 1 + Math.round((1 - frac) * 5), true);
      const leftTex = leftPage ? tex(leftPage) : rd.endpaper, rightTex = rightPage ? tex(rightPage) : sc.paper;
      sc.left.visible = showLeft; sc.right.visible = !closed;
      sc.left.scale.set(W, H, 1); sc.left.position.set(-W / 2, 0, 0); setMap(sc.left, leftTex);
      sc.right.scale.set(W, H, 1); sc.right.position.set(W / 2, 0, 0); setMap(sc.right, rightTex);

      let theta = 0, curl = 0, dir = 1, lift = 0.012, leaf = closed;
      if (closed) { setMap(sc.front, rd.cover); setMap(sc.back, rd.endpaper); }
      if (f) {
        leaf = true; const k = f.k * f.k * (3 - 2 * f.k); dir = f.to > f.from ? 1 : -1;
        theta = dir > 0 ? k * Math.PI : (1 - k) * Math.PI;
        if (coverFlip) {
          const l = spreadPages(hi, meta.pages)[0];
          setMap(sc.front, rd.cover); setMap(sc.back, l ? tex(l) : rd.endpaper);
        } else {
          curl = 0.9; lift = 0.004;
          const front = spreadPages(lo, meta.pages)[1], back = spreadPages(hi, meta.pages)[0];
          setMap(sc.front, front ? tex(front) : sc.paper); setMap(sc.back, back ? tex(back) : sc.paper);
        }
      }
      sc.front.visible = sc.back.visible = leaf;
      if (leaf) {
        const shape = leafShape(theta, curl, dir, SEGS), lit = 1 - 0.22 * Math.sin(theta);
        for (const mesh of [sc.front, sc.back]) {
          const p = mesh.geometry.attributes.position;
          for (let row = 0; row < 2; row++) for (let i = 0; i <= SEGS; i++) p.setXYZ(row * (SEGS + 1) + i, shape[i][0] * W, (row ? -1 : 1) * H / 2, shape[i][1] * W + lift);
          p.needsUpdate = true; mesh.material.color.setScalar(lit);
        }
      }
      // bayangan halus di halaman yang tertimpa lembar
      const shade = Math.sin(theta) * 0.18;
      sc.right.material.color.setScalar(theta < Math.PI / 2 ? 1 - shade : 1);
      sc.left.material.color.setScalar(theta >= Math.PI / 2 ? 1 - shade : 1);
    }

    const closedNow = () => { const f = rd.flip; return f ? f.to < 0 : rd.s < 0; };
    function layout() {
      const c = renderer.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
      rd.vw = innerWidth; rd.vh = innerHeight;
      renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false);
      sc.camera.aspect = w / h; sc.camera.updateProjectionMatrix(); rd.dirty = true; rd.sharpAt = 0;
    }
    function fitDist(halfW) {
      const tan = Math.tan((sc.camera.fov * Math.PI) / 360), reserve = Math.min(0.3, 130 / Math.max(300, innerHeight));
      return Math.max((H / 2 + 0.08) / (tan * (1 - reserve)), (halfW + 0.12) / (tan * sc.camera.aspect));
    }
    // tinggi tekstur mengikuti ukuran halaman di layar (plus zoom) supaya teks tajam tanpa boros memori
    function wantedHeight() {
      const tan = Math.tan((sc.camera.fov * Math.PI) / 360), px = renderer.domElement.height;
      const onScreen = (H / (2 * tan * (fitDist(rd.W) / rd.zoom))) * px;
      return Math.round(clamp(onScreen * 1.1, 500, Math.min(2600, Math.sqrt(5e6 / rd.meta.aspect))));
    }

    function wanted() {
      const s = Math.max(0, rd.s), n = rd.meta.pages, spreads = rd.flip ? [rd.flip.to, rd.flip.from] : [s];
      spreads.push(s + 1, s - 1);
      if (rd.s < 0) spreads.unshift(spreadOfPage(rd.meta.lastPage || 1, n));
      const out = [];
      spreads.forEach((k) => { if (k >= 0) spreadPages(k, n).forEach((p) => { if (p && !out.includes(p)) out.push(p); }); });
      return out;
    }
    async function pump() {
      if (!rd || rd.busy) return;
      const me = rd, pages = wanted(), h = me.texH;
      me.cache.forEach((v, p) => { if (!pages.includes(p)) { v.tex.dispose(); me.cache.delete(p); } });
      const next = pages.find((p) => { const v = me.cache.get(p); return !v || Math.abs(v.h - h) > h * 0.2; });
      if (!next) return;
      me.busy = true;
      let c = null;
      try {
        c = await pageCanvas(me.pdf, next, h * me.meta.aspect, h);
        // bayangan lipatan: halaman genap ada di kiri (punggung di kanan), ganjil di kanan
        const g = c.getContext('2d'), x0 = next % 2 ? 0 : c.width, x1 = next % 2 ? c.width * 0.07 : c.width * 0.93, gr = g.createLinearGradient(x0, 0, x1, 0);
        gr.addColorStop(0, 'rgba(60,40,20,.28)'); gr.addColorStop(1, 'rgba(60,40,20,0)'); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), c.height);
      } catch (e) {
        if (rd !== me) return;
        c = textCover('Halaman ' + next + ' gagal ditampilkan', '#6b7280', me.meta.aspect);
      }
      if (rd !== me) return;
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      me.cache.get(next)?.tex.dispose(); me.cache.set(next, { tex: t, h });
      me.busy = false; me.dirty = true; pump();
    }

    let pageText = null, slider = null, saveT = 0;
    function label() {
      if (!rd) return;
      const s = rd.flip ? rd.flip.to : rd.s;
      let pages = s < 0 ? [] : spreadPages(s, rd.meta.pages).filter(Boolean);
      if (rd.focus && rd.carry && view !== 'read' && pages.length > 1) pages = [spreadPages(s, rd.meta.pages)[rd.side < 0 ? 0 : 1]];
      const text = s < 0 ? 'Sampul' : 'Halaman ' + pages.join('–') + ' / ' + rd.meta.pages;
      heldText.textContent = text;
      if (view !== 'read') return;
      pageText.textContent = text;
      if (pages.length && document.activeElement !== slider) slider.value = pages[pages.length - 1];
    }
    // buku ditulis balik ke sumber asalnya, jadi posisi baca buku tuan rumah tidak masuk ke rakku
    const persist = () => { clearTimeout(saveT); if (rd) rd.from.put(rd.meta).catch(() => {}); };
    function remember(s) {
      if (s < 0) return;
      rd.meta.lastPage = spreadPages(s, rd.meta.pages).find(Boolean) || 1;
      const listed = list.find((x) => x.id === rd.meta.id); if (listed) listed.lastPage = rd.meta.lastPage;
      clearTimeout(saveT); saveT = setTimeout(persist, 600);
    }
    function go(to, animate = true) {
      if (!rd) return;
      if (rd.flip) { rd.s = rd.flip.to; rd.flip = null; }
      to = clamp(to, -1, spreadCount(rd.meta.pages) - 1);
      rd.dirty = true;
      if (to === rd.s) { label(); return; }
      if (animate) { rd.flip = { from: rd.s, to, k: 0 }; if (o.sfx) o.sfx(); } else rd.s = to;
      remember(to); label(); pump();
    }
    const step = (d) => {
      if (!rd) return;
      const s = rd.flip ? rd.flip.to : rd.s;
      go(s < 0 && d > 0 ? spreadOfPage(rd.meta.lastPage || 1, rd.meta.pages) : s + d);
    };
    function setZoom(z) {
      if (!rd) return;
      rd.zoom = clamp(z, 1, 4); if (rd.zoom === 1) rd.pan.x = rd.pan.y = 0;
      rd.dirty = true; rd.sharpAt = performance.now() + 250;
    }

    // bg = dimuat tanpa layar terbuka (diambil dari meja)
    async function load(meta, bg) {
      if (rd && rd.meta.id === meta.id) return true;
      const me = ++token; say('Membuka buku…');
      const from = source();
      let pdf = null, cover = null;
      try {
        const blob = await from.file(meta.id, (part) => { if (me === token) say('Mengunduh buku… ' + Math.floor(part * 100) + '%'); });
        if (me !== token) return false;
        pdf = await openPdf(blob);
        cover = meta.cover ? await blobCanvas(meta.cover) : textCover(meta.title, meta.color, meta.aspect);
      } catch (e) { closePdf(pdf); say('Buku gagal dibuka: ' + ((e && e.message) || e)); return false; }
      if (me !== token || (!active && !bg)) { closePdf(pdf); return false; }
      say(''); unload();
      if (!sc) sc = buildScene();
      const coverTex = new T.CanvasTexture(cover); coverTex.colorSpace = T.SRGBColorSpace; coverTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const tint = new T.Color(meta.color);
      sc.boardL.material.color.copy(tint); sc.boardR.material.color.copy(tint);
      const endpaper = paperTex('#' + tint.clone().lerp(new T.Color('#f3ecdc'), 0.72).getHexString());
      rd = { from, meta: { ...meta }, pdf, cover: coverTex, endpaper, W: H * meta.aspect, s: -1, flip: null, cache: new Map(), busy: false, zoom: 1, pan: { x: 0, y: 0 }, cam: { x: H * meta.aspect / 2, y: 0, d: 0 }, dirty: true, sharpAt: 0, texH: 0, carry: false, hz: 1, focus: false, side: 1, intro: 1, tilt: -0.32, autoOpen: false };
      return true;
    }
    // membaca = memegang buku di tangan (bukan layar penuh); sampul dibuka setelah buku terangkat. Layar penuh tetap ada lewat Enter
    async function read(meta) { if (!(await load(meta))) return; rd.autoOpen = rd.s < 0; carry(); }

    function enterReader() {
      view = 'read'; message = ''; hideScreen(); readingClass(true);
      sc.scene.background = sc.bg; sc.book.position.set(0, 0, 0); sc.book.rotation.x = -0.07;
      sc.hands.forEach((h) => { h.visible = false; });
      rd.zoom = 1; rd.pan.x = rd.pan.y = 0; rd.cam.d = 0;
      showReader(); layout(); rd.texH = wantedHeight(); pump(); veil(root, 320);
    }
    // tirai gelap yang memudar: peralihan halus antara dunia & layar penuh
    function veil(parent, ms) {
      const v = el('div'); v.style.cssText = 'position:fixed;inset:0;background:#14111c;pointer-events:none;z-index:60';
      parent.append(v);
      const a = v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); a.onfinish = a.oncancel = () => v.remove();
    }

    /* ----- bawa buku sambil jalan ----- */
    const heldBar = el('div'); heldBar.id = 'heldbar';
    const heldText = el('span', 'bk-page');
    const keyed = (icon, text, key, fn) => { const b = btn(icon, text, fn); b.append(el('kbd', '', key)); return b; };
    let sizeBtn = null, focusBtn = null;
    function buildBar() {
      const prev = keyed('chevron-left', '', 'Q', () => flip(-1)), next = keyed('chevron-right', '', 'R', () => flip(1));
      prev.title = 'Halaman sebelumnya'; next.title = 'Halaman berikutnya';
      sizeBtn = keyed('search', 'Besarkan', '2', () => resizeHeld());
      focusBtn = keyed('eye', '1 halaman', '1', () => focusHeld());
      const zout = keyed('minus', '', '-', () => zoomHeld(-1)), zin = keyed('plus', '', '+', () => zoomHeld(1));
      zout.title = 'Jauhkan (- atau scroll turun)'; zin.title = 'Dekatkan (+ atau scroll naik)';
      heldBar.replaceChildren(prev, heldText, next, sizeBtn, focusBtn, zout, zin, keyed('expand', 'Layar penuh', 'Enter', () => expand()), el('small', '', 'Scroll zoom · Bidik meja / rak lalu E untuk menaruh'));
    }
    buildBar(); document.body.append(heldBar);
    const hud = (show) => heldBar.classList.toggle('on', !!show && !!(rd && rd.carry) && !active);
    // resolusi cukup untuk ukuran besar, jadi ganti ukuran tidak merender ulang halaman
    const handHeight = () => Math.round(clamp(innerHeight * Math.min(2, devicePixelRatio || 1) * 0.85, 700, Math.min(1800, Math.sqrt(4e6 / rd.meta.aspect))));

    function toHand() {
      sc.scene.background = null; sc.hands.forEach((h) => { h.visible = true; });
      if (o.skin) sc.skin.color.set(o.skin() || 0xf0c4a0);
      if (rd.flip) { rd.s = rd.flip.to; rd.flip = null; }
      rd.cam.d = 0; rd.intro = 0; rd.tilt = tiltOf(); rd.dirty = true; rd.texH = handHeight(); label(); pump();
    }
    async function carry(meta, bg) {
      if (meta && !(await load(meta, bg))) return false;
      if (!rd) return false;
      rd.carry = true;
      setSpot(rd.meta.id, { at: null });
      if (rd.s < 0 && rd.meta.lastPage > 1 && !rd.autoOpen) rd.s = spreadOfPage(rd.meta.lastPage, rd.meta.pages);
      const wasReading = view === 'read';
      if (active) { active = false; view = ''; if (dropEditor) dropEditor(); hideScreen(); readingClass(false); root.className = ''; root.replaceChildren(); o.exit(); }
      toHand(); if (wasReading) veil(document.body, 280);
      if (o.taken) o.taken();
    }
    function putAway() {
      if (!rd || !rd.carry) return;
      if (view === 'read') { rd.carry = false; changed(); } else unload();
      hud(false); if (o.sfx) o.sfx();
    }
    // mode 1 halaman: membalik maju/mundur per halaman (kiri lalu kanan), lembar baru dibalik setelah sisi kedua
    function flip(d) {
      if (!rd || !rd.carry || active) return;
      if (rd.focus && !rd.flip && rd.s >= 0) {
        const pg = spreadPages(rd.s, rd.meta.pages);
        if (d > 0 && rd.side < 0 && pg[1]) { rd.side = 1; rd.dirty = true; label(); if (o.sfx) o.sfx(); return; }
        if (d < 0 && rd.side > 0 && pg[0]) { rd.side = -1; rd.dirty = true; label(); if (o.sfx) o.sfx(); return; }
      }
      step(d);
      if (rd.focus) { const t = rd.flip ? rd.flip.to : rd.s, pg = t < 0 ? [0, 0] : spreadPages(t, rd.meta.pages); rd.side = d > 0 ? (pg[0] ? -1 : 1) : (pg[1] ? 1 : -1); label(); }
    }
    const tiltOf = () => (rd.focus ? -0.12 : big ? -0.06 : -0.32);
    function focusHeld() {
      if (!rd || !rd.carry || active) return;
      rd.focus = !rd.focus;
      if (rd.focus && rd.s >= 0) rd.side = spreadPages(rd.s, rd.meta.pages)[1] ? 1 : -1;
      window.DDIcon.set(focusBtn, 'eye', rd.focus ? '2 halaman' : '1 halaman'); focusBtn.append(el('kbd', '', '1'));
      label(); if (o.sfx) o.sfx();
    }
    // dir: +1/-1 = satu langkah tombol; factor = kelipatan kontinu (scroll mouse)
    function zoomHeld(dir, factor) {
      if (!rd || !rd.carry || active) return;
      rd.hz = clamp(rd.hz * (factor || (dir > 0 ? 1.25 : 0.8)), 1, 2.5); if (rd.hz < 1.02) rd.hz = 1;
    }
    function resizeHeld() {
      if (!rd || !rd.carry || active) return;
      big = !big; window.DDIcon.set(sizeBtn, 'search', big ? 'Kecilkan' : 'Besarkan'); sizeBtn.append(el('kbd', '', '2'));
      if (o.sfx) o.sfx();
    }
    function expand() {
      if (!rd || !rd.carry || active) return;
      active = true; openStack = null; hud(false); o.enter(); enterReader();
    }
    // lapisan di atas ruangan yang sudah digambar; move = { bob, speed }
    function draw(dt, move) {
      if (!rd || !rd.carry || active) return;
      if (rd.flip) {
        rd.flip.k = Math.min(1, rd.flip.k + dt / 0.55); rd.dirty = true;
        if (rd.flip.k >= 1) { rd.s = rd.flip.to; rd.flip = null; pump(); }
      }
      const aspect = innerWidth / innerHeight, v = heldView(rd.W, aspect, big, closedNow(), undefined, { zoom: rd.hz, focus: rd.focus, side: rd.side }), cam = rd.cam, k = cam.d ? 1 - Math.exp(-dt * 9) : 1;
      cam.x += (v.x - cam.x) * k; cam.y += (v.y - cam.y) * k; cam.d += (v.d - cam.d) * k;
      if (sc.camera.aspect !== aspect) { sc.camera.aspect = aspect; sc.camera.updateProjectionMatrix(); }
      sc.camera.position.set(cam.x, cam.y, cam.d); sc.camera.lookAt(cam.x, cam.y, 0);
      // buku terangkat dari bawah layar sambil dimiringkan; sampul dibuka setelah hampir sampai
      if (rd.intro < 1) rd.intro = Math.min(1, rd.intro + dt / 0.8);
      const lift = Math.pow(1 - rd.intro, 3);
      if (rd.autoOpen && rd.intro > 0.7 && !rd.flip) { rd.autoOpen = false; if (rd.s < 0) { go(spreadOfPage(rd.meta.lastPage || 1, rd.meta.pages)); rd.side = (rd.meta.lastPage || 1) % 2 === 0 ? -1 : 1; } }
      const sway = move ? Math.min(1, move.speed / 2.8) : 0, bob = move ? move.bob : 0, t = performance.now() / 1000;
      sc.book.position.set(Math.sin(bob) * 0.04 * sway, Math.sin(bob * 2) * 0.05 * sway + Math.sin(t * 1.6) * 0.012 - lift * 1.9, -lift * 0.6);
      rd.tilt += (tiltOf() - rd.tilt) * k;
      sc.book.rotation.x = rd.tilt - lift * 0.5; sc.book.rotation.z = Math.sin(bob) * 0.02 * sway + Math.sin(t * 1.1) * 0.006;
      if (rd.dirty) { rd.dirty = false; pose(); }
      const left = closedNow() ? 0 : -rd.W;
      sc.hands[0].position.set(left + 0.06, -H / 2 + 0.12, 0); sc.hands[1].position.set(rd.W - 0.06, -H / 2 + 0.12, 0);
      const auto = renderer.autoClear;
      renderer.autoClear = false; renderer.clearDepth(); renderer.render(sc.scene, sc.camera); renderer.autoClear = auto;
    }

    // buku untuk kamera belakang HP (halaman layar penuh atau buku di tangan), di viewport aktif dengan rasio layar HP
    function overlay(aspect) {
      const reader = view === 'read';
      if (!rd || (!reader && (!rd.carry || active))) return;
      const old = sc.camera.aspect, auto = renderer.autoClear;
      sc.camera.aspect = aspect; sc.camera.updateProjectionMatrix();
      let v;
      if (reader) {
        const closed = closedNow();
        v = { x: (closed ? rd.W / 2 : 0) + rd.pan.x, y: rd.pan.y - 0.09 / rd.zoom, d: fitDist(closed ? rd.W / 2 : rd.W) / rd.zoom };
      } else v = heldView(rd.W, aspect, big, closedNow(), undefined, { zoom: rd.hz, focus: rd.focus, side: rd.side });
      sc.camera.position.set(v.x, v.y, v.d); sc.camera.lookAt(v.x, v.y, 0);
      if (!reader) { renderer.autoClear = false; renderer.clearDepth(); }
      renderer.render(sc.scene, sc.camera); renderer.autoClear = auto;
      sc.camera.aspect = old; sc.camera.updateProjectionMatrix();
    }

    const repaint = () => { if (rd) rd.dirty = true; };

    function showReader() {
      root.className = 'on read';
      const stage = el('div', 'bk-stage');
      let drag = null;
      stage.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; stage.setPointerCapture(e.pointerId); });
      stage.addEventListener('pointermove', (e) => {
        if (!drag || !rd) return;
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
        if (drag.moved && rd.zoom > 1) {
          const k = (2 * Math.tan((sc.camera.fov * Math.PI) / 360) * rd.cam.d) / innerHeight;
          rd.pan.x = clamp(rd.pan.x - (e.clientX - drag.x) * k, -rd.W, rd.W); rd.pan.y = clamp(rd.pan.y + (e.clientY - drag.y) * k, -H / 2, H / 2); rd.dirty = true;
        }
        drag.x = e.clientX; drag.y = e.clientY;
      });
      stage.addEventListener('pointerup', (e) => {
        const d = drag; drag = null;
        if (!d || !rd) return;
        const dx = e.clientX - d.sx;
        if (d.moved) { if (rd.zoom === 1 && Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); return; }
        step(closedNow() || e.clientX > innerWidth / 2 ? 1 : -1);
      });
      stage.addEventListener('wheel', (e) => { e.preventDefault(); if (rd) setZoom(rd.zoom * Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
      pageText = el('span', 'bk-page');
      slider = el('input'); slider.type = 'range'; slider.min = 1; slider.max = rd.meta.pages; slider.value = rd.meta.lastPage || 1;
      slider.addEventListener('input', () => go(spreadOfPage(+slider.value, rd.meta.pages), false));
      slider.addEventListener('change', () => slider.blur());
      const jump = el('input', 'bk-jump'); jump.type = 'number'; jump.min = 1; jump.max = rd.meta.pages; jump.placeholder = 'hal.';
      jump.addEventListener('change', () => { if (jump.value) go(spreadOfPage(clamp(Math.round(+jump.value), 1, rd.meta.pages), rd.meta.pages), false); jump.value = ''; jump.blur(); });
      root.replaceChildren(stage,
        el('div', 'bk-top', el('b', '', rd.meta.title), btn('hand', 'Pegang di tangan', () => carry(), 'bk-main'), btn('arrow-left', 'Daftar buku', back), btn('x', 'Tutup', close)),
        el('div', 'bk-bar', btn('chevron-left', '', () => step(-1)), pageText, slider, jump, btn('chevron-right', '', () => step(1)),
          btn('minus', '', () => setZoom(rd.zoom / 1.3)), btn('plus', '', () => setZoom(rd.zoom * 1.3)),
          el('small', '', 'Klik / ← → balik · Scroll zoom · Seret geser · Esc kembali')));
      label();
    }

    function unload() {
      token++;
      if (!rd) return;
      persist();
      const held = rd.carry;
      rd.cache.forEach((v) => v.tex.dispose()); rd.cover.dispose(); rd.endpaper.dispose(); closePdf(rd.pdf); rd = null;
      // lepaskan referensi tekstur dari material agar memorinya bisa dibuang
      [sc.left, sc.right, sc.front, sc.back].forEach((m) => { m.material.map = sc.paper; });
      hud(false); o.restore();
      if (held) changed();
    }
    // keluar dari layar penuh: buku yang sedang dibawa tetap di tangan
    function leaveReader() {
      if (!rd) return;
      if (!rd.carry) { unload(); return; }
      persist(); o.restore(); view = ''; toHand();
    }
    async function back() { view = ''; leaveReader(); await refresh(); if (active) showLibrary(); }

    // place = posisi layar rak; tanpa argumen dipakai rak buku utama. shelf = { id, ids, name }
    async function open(stack, place, shelf) {
      if (active) return;
      if ((shelf && shelf.id) !== (shelfNow && shelfNow.id)) { libPage = 0; selected = ''; }
      shelfNow = shelf || null;
      active = true; openStack = stack || null; at = place || o.place(); message = ''; sureId = ''; hud(false); o.enter(); showLibrary();
      await refresh();
    }
    function close() {
      if (!active) return;
      active = false; if (dropEditor) dropEditor();
      const reading = view === 'read'; view = '';
      if (reading) leaveReader(); else if (rd && !rd.carry) unload();
      hideScreen(); readingClass(false); root.className = ''; root.replaceChildren(); o.exit();
    }

    // dipanggil tiap frame selama perpustakaan terbuka; hanya menggambar bila ada yang berubah
    function frame(dt) {
      if (!rd || view !== 'read') return;
      if (innerWidth !== rd.vw || innerHeight !== rd.vh) { layout(); rd.sharpAt = performance.now() + 250; }
      if (rd.flip) {
        rd.flip.k = Math.min(1, rd.flip.k + dt / 0.65); rd.dirty = true;
        if (rd.flip.k >= 1) { rd.s = rd.flip.to; rd.flip = null; pump(); }
      }
      if (rd.sharpAt && performance.now() >= rd.sharpAt) { rd.sharpAt = 0; rd.texH = wantedHeight(); pump(); }
      const closed = closedNow(), tx0 = (closed ? rd.W / 2 : 0) + rd.pan.x, ty = rd.pan.y - 0.09 / rd.zoom, td = fitDist(closed ? rd.W / 2 : rd.W) / rd.zoom;
      const cam = rd.cam, k = cam.d ? Math.min(1, dt * 9) : 1;
      if (Math.abs(tx0 - cam.x) + Math.abs(ty - cam.y) + Math.abs(td - cam.d) > 0.001) { cam.x += (tx0 - cam.x) * k; cam.y += (ty - cam.y) * k; cam.d += (td - cam.d) * k; rd.dirty = true; }
      if (!rd.dirty) return;
      rd.dirty = false; pose();
      sc.camera.position.set(cam.x, cam.y, cam.d); sc.camera.lookAt(cam.x, cam.y, 0);
      renderer.render(sc.scene, sc.camera);
    }

    // tangkap tombol lebih dulu supaya karakter & pintasan ruangan tidak ikut bereaksi
    addEventListener('keydown', (e) => {
      if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'range';
      const k = e.key.toLowerCase();
      if (!typing && (['v', 't', 'm'].includes(k) || /^f\d/.test(k))) return;
      e.stopImmediatePropagation();
      if (k === 'escape') { e.preventDefault(); if (e.repeat) return; if (view === 'read') { if (rd.carry) close(); else back(); } else close(); return; }
      if (typing || view !== 'read') return;
      const act = { arrowright: () => step(1), pagedown: () => step(1), ' ': () => step(1), arrowleft: () => step(-1), pageup: () => step(-1),
        home: () => go(0), end: () => go(spreadCount(rd.meta.pages) - 1), '+': () => setZoom(rd.zoom * 1.3), '=': () => setZoom(rd.zoom * 1.3), '-': () => setZoom(rd.zoom / 1.3), 0: () => setZoom(1) }[k];
      if (act) { e.preventDefault(); act(); }
    }, true);
    addEventListener('dragover', (e) => { if (view === 'lib') e.preventDefault(); });
    addEventListener('drop', (e) => { if (view !== 'lib' || !e.dataTransfer) return; e.preventDefault(); importFiles([...e.dataTransfer.files]); });

    // daftar buku tuan rumah berubah, atau rak berpindah pemilik (bukunya harus dilepas)
    addEventListener('dd:books', (e) => {
      if (e.detail === 'source') {
        close(); if (rd) rd.carry = false; unload();
        selected = ''; libPage = 0; jobs.length = 0; guestAt.clear();
      }
      refresh();
    });
    refresh();
    return { open, close, frame, draw, overlay, repaint, hud, flip, resize: resizeHeld, focus: focusHeld, zoom: zoomHeld, expand, putAway, place, shelve, take, unsupported, get active() { return active; }, get reading() { return active && view === 'read'; },
      get held() { return rd && rd.carry ? { title: rd.meta.title.slice(0, 60), color: rd.meta.color } : null; } };
  }

  const api = { spreadCount, spreadPages, spreadOfPage, contain, leafShape, heldView, bookInfo, heldProp, shelfOf, shelfSlots, textCover, create, local: store, setRemote };
  if (typeof window !== 'undefined') window.DDBooks = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

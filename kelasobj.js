/* Editor objek Kelas (bagian data): objek & stasiun yang dibuat lewat formulir disimpan DI DALAM skrip, di antara dua penanda,
   sebagai komentar JSON + kode DSL hasil buatan. Jadi server tetap hanya menyimpan satu teks skrip, dan bagian skrip buatan
   tangan di luar penanda tidak pernah tersentuh. Semua nilai teks melewati JSON.stringify, jadi tidak ada penyuntikan kode. */
(() => {
  const BEGIN = '// >>> EDITOR OBJEK (dibuat otomatis; ubah lewat tab Objek, jangan diedit manual)';
  const END = '// <<< EDITOR OBJEK';
  const MAX = { objs: 300, stations: 40, says: 20, steps: 30, rooms: 12 };
  const ROOM_DEF = { n: 'Aula', w: 46, d: 46, h: 10, floor: '', wall: '', ceil: '' };
  const KINDS = {
    tanah: { label: 'Tanah liat', dims: [['Radius', 0.5]], y: 0.5 },
    kotak: { label: 'Kotak', dims: [['Panjang', 1], ['Tinggi', 1], ['Lebar', 1]], y: 0.5 },
    bola: { label: 'Bola', dims: [['Radius', 0.5]], y: 0.5 },
    silinder: { label: 'Silinder', dims: [['Radius', 0.5], ['Tinggi', 1]], y: 0.5 },
    kerucut: { label: 'Kerucut', dims: [['Radius', 0.5], ['Tinggi', 1]], y: 0.5 },
    donat: { label: 'Donat', dims: [['Radius', 0.5], ['Tebal', 0.15]], y: 0.65 },
    bidang: { label: 'Bidang', dims: [['Lebar', 2], ['Tinggi', 1]], y: 1 },
    teks: { label: 'Teks', dims: [], y: 2 },
    pemandu: { label: 'Pemandu', dims: [], y: 0 },
    model: { label: 'Model skrip', dims: [], y: 0 },
  };
  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#f97316', '#a855f7', '#ec4899', '#f8fafc', '#94a3b8', '#92400e'];

  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r3 = (v) => Math.round(v * 1000) / 1000;
  // JSON aman untuk ditaruh di kode maupun komentar: tanpa "*/" dan tanpa penanda awal/akhir blok
  const js = (v) => JSON.stringify(v).replace(/\*\//g, '*\\/').replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

  const clayOk = (s) => typeof s === 'string' && s.length <= 700 && /^[A-Za-z0-9_-]*$/.test(s);
  const paintable = (k) => k !== 'teks' && k !== 'pemandu' && k !== 'model';
  const paintOk = (s) => typeof s === 'string' && s.length <= 12000 && /^(bumi|[kih][0-9a-f]{6}:\d{1,2}:[A-Za-z0-9_-]+(;[kih][0-9a-f]{6}:\d{1,2}:[A-Za-z0-9_-]+)*)$/.test(s);
  function defaults(kind, n) {
    const K = KINDS[kind] || KINDS.kotak;
    return {
      id: n, nama: K.label + ' ' + n, k: KINDS[kind] ? kind : 'kotak', x: 0, y: K.y, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1,
      a: K.dims.map((d) => d[1]), bentuk: '', lukis: '', warna: kind === 'pemandu' ? '#3b82f6' : kind === 'tanah' ? '#d9926b' : COLORS[(n - 1) % COLORS.length], terang: 0, tembus: 1, logam: 0,
      padat: false, tampil: true, teks: 'Judul', ukuran: 0.5, hadap: true, tinggi: 2.5, putar: 0, melayang: 0, melayangDt: 2, denyut: 0, denyutDt: 1, klik: '', look: {}, say: [], alur: [], ulang: false, rm: '', model: '',
    };
  }
  const defaultRoom = (n) => ({ ...ROOM_DEF, n: 'Ruangan ' + n, w: 24, d: 24, h: 8 });
  // ruangan pertama selalu ada (tempat pemain muncul); nama harus unik
  function roomsOf(list) {
    const src = Array.isArray(list) && list.length ? list.slice(0, MAX.rooms) : [ROOM_DEF], used = new Set();
    return src.map((r, i) => {
      r = r && typeof r === 'object' ? r : {};
      const base = String(r.n || (i ? 'Ruangan ' + (i + 1) : ROOM_DEF.n)).slice(0, 36);
      let n = base; for (let k = 2; used.has(n); k++) n = base + ' ' + k;
      used.add(n);
      const color = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '');
      return { n, w: clamp(num(r.w, ROOM_DEF.w), 8, 56), d: clamp(num(r.d, ROOM_DEF.d), 8, 56), h: clamp(num(r.h, ROOM_DEF.h), 3, 20), floor: color(r.floor), wall: color(r.wall), ceil: color(r.ceil) };
    });
  }
  // tampilan pemandu = konfigurasi avatar pemain (kunci & nilai disaring, validasi penuh ada di DDAvatar.norm)
  const avLook = (v) => { const r = {}; if (v && typeof v === 'object') Object.keys(v).slice(0, 30).forEach((k) => { if (/^[A-Za-z]{1,12}$/.test(k) && (typeof v[k] === 'boolean' || typeof v[k] === 'string')) r[k] = typeof v[k] === 'string' ? v[k].slice(0, 120) : v[k]; }); return r; };
  // halaman ucapan dipisah dengan |
  const pagesOf = (t) => String(t || '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 12);
  // satu langkah alur event: tunggu '' = diklik (atau judul stasiun); pindah '' = tetap, '@' = titik x,z (atau judul stasiun)
  const defaultStep = () => ({ tunggu: '', pindah: '', x: 0, z: 0, bicara: '', lompat: '' });
  const stepOf = (s) => {
    s = s && typeof s === 'object' ? s : {};
    const t = (v) => (typeof v === 'string' ? v.slice(0, 80) : '');
    return { tunggu: t(s.tunggu), pindah: t(s.pindah), x: clamp(num(s.x, 0), -500, 500), z: clamp(num(s.z, 0), -500, 500), bicara: String(s.bicara || '').slice(0, 600), lompat: t(s.lompat) };
  };
  const defaultStation = (n) => ({ t: 'Stasiun ' + n, x: 0, z: 0, lihat: false, lx: 0, ly: 2, lz: -10, d: '' });

  // data dari komentar bisa berasal dari skrip siapa saja: bentuk & rentang dipaksa sah
  function normalize(data) {
    const src = data && typeof data === 'object' ? data : {};
    const rooms = roomsOf(src.rooms);
    // '' = ruangan pertama
    const rm = (v) => (rooms.some((r, i) => i && r.n === v) ? v : '');
    const objs = (Array.isArray(src.objs) ? src.objs : []).slice(0, MAX.objs).map((o, i) => {
      o = o && typeof o === 'object' ? o : {};
      const base = defaults(KINDS[o.k] ? o.k : 'kotak', i + 1);
      const n = (k, lo, hi) => clamp(num(o[k], base[k]), lo, hi);
      return {
        id: i + 1, nama: String(o.nama == null ? base.nama : o.nama).slice(0, 40), k: base.k,
        x: n('x', -500, 500), y: n('y', -500, 500), z: n('z', -500, 500), rx: n('rx', -3600, 3600), ry: n('ry', -3600, 3600), rz: n('rz', -3600, 3600),
        sx: n('sx', -200, 200), sy: n('sy', -200, 200), sz: n('sz', -200, 200),
        a: base.a.map((d, j) => clamp(num(Array.isArray(o.a) ? o.a[j] : null, d), 0.001, 200)),
        warna: /^#[0-9a-f]{6}$/i.test(o.warna) ? o.warna.toLowerCase() : base.warna, terang: n('terang', 0, 5), tembus: n('tembus', 0, 1), logam: n('logam', 0, 1),
        bentuk: base.k === 'tanah' && clayOk(o.bentuk) ? o.bentuk : '',
        lukis: paintable(base.k) && paintOk(o.lukis) ? o.lukis : '',
        padat: !!o.padat, tampil: o.tampil !== false, teks: String(o.teks == null ? base.teks : o.teks).slice(0, 300), ukuran: n('ukuran', 0.05, 20),
        hadap: o.hadap !== false, tinggi: n('tinggi', 0, 50), putar: n('putar', -3600, 3600), melayang: n('melayang', -100, 100), melayangDt: n('melayangDt', 0.1, 600),
        denyut: n('denyut', -10, 10), denyutDt: n('denyutDt', 0.1, 600),
        look: base.k === 'pemandu' ? avLook(o.look) : {},
        rm: rm(o.rm), model: base.k === 'model' && typeof o.model === 'string' ? o.model.slice(0, 40) : '',
        klik: typeof o.klik === 'string' ? o.klik.slice(0, 80) : '',
        alur: (Array.isArray(o.alur) ? o.alur : []).slice(0, MAX.steps).map(stepOf), ulang: !!o.ulang,
        say: (Array.isArray(o.say) ? o.say : []).slice(0, MAX.says).map((q) => ({ t: String((q && q.t) || '').slice(0, 600), saat: q && q.saat != null && q.saat !== '' ? String(q.saat).slice(0, 80) : '', tunda: clamp(num(q && q.tunda, 0), 0, 3600), lama: clamp(num(q && q.lama, 0), 0, 3600) })),
      };
    });
    const stations = (Array.isArray(src.stations) ? src.stations : []).slice(0, MAX.stations).map((s, i) => {
      s = s && typeof s === 'object' ? s : {};
      return { t: String(s.t == null ? 'Stasiun ' + (i + 1) : s.t).slice(0, 80), x: clamp(num(s.x, 0), -500, 500), z: clamp(num(s.z, 0), -500, 500), lihat: !!s.lihat, lx: clamp(num(s.lx, 0), -500, 500), ly: clamp(num(s.ly, 2), -500, 500), lz: clamp(num(s.lz, -10), -500, 500), d: String(s.d || '').slice(0, 300), rm: rm(s.rm) };
    });
    return { v: 1, rooms, objs, stations };
  }

  function footprint(o) {
    const sx = Math.abs(o.sx), sz = Math.abs(o.sz), a = o.a;
    switch (o.k) {
      case 'kotak': return [a[0] * sx, a[2] * sz];
      case 'bola': case 'tanah': case 'silinder': case 'kerucut': return [2 * a[0] * sx, 2 * a[0] * sz];
      case 'donat': return [2 * (a[0] + a[1]) * sx, 2 * (a[0] + a[1]) * sz];
      case 'bidang': return [a[0] * sx, 0.3];
      case 'pemandu': return [0.9 * sx, 0.9 * sz];
      default: return [1, 1];
    }
  }

  function objCode(o, stationTitles, roomNames) {
    const p = [], add = (k, v) => p.push(k + ': ' + v);
    const head = '// ' + o.nama.replace(/[\r\n]/g, ' ') + '\n';
    // '#Nama' = ruangan
    const roomRef = (v) => (typeof v === 'string' && v[0] === '#' && roomNames.includes(v.slice(1)) ? '{ruang: ' + js(v.slice(1)) + '}' : null);
    ['x', 'y', 'z'].forEach((k) => { if (o[k]) add(k, r3(o[k])); });
    const rot = o.k === 'pemandu' ? ['ry'] : ['rx', 'ry', 'rz'];
    rot.forEach((k) => { if (o[k]) add(k, r3(o[k])); });
    if (o.sx === o.sy && o.sy === o.sz) { if (o.sx !== 1) add('skala', r3(o.sx)); } else add('skala', '[' + [o.sx, o.sy, o.sz].map(r3).join(', ') + ']');
    if (o.k === 'pemandu') { add('tinggi', r3(o.tinggi)); if (!o.hadap) add('hadap', 'false');
      if (Object.keys(o.look).length) add('karakter', js(o.look)); } else if (o.k !== 'model') {
      add('warna', js(o.warna));
      if (o.terang > 0) add('terang', r3(o.terang));
      if (o.tembus < 1) add('tembus', r3(o.tembus));
      if (o.logam > 0) add('logam', r3(o.logam));
      if (o.k === 'teks') add('ukuran', r3(o.ukuran));
      if (o.k === 'tanah' && o.bentuk) add('bentuk', js(o.bentuk));
      if (o.lukis) add('lukis', js(o.lukis));
    }
    if (o.padat && o.k !== 'teks') add('padat', '[' + footprint(o).map((v) => r3(Math.max(0.1, v))).join(', ') + ']');
    if (!o.tampil) add('tampil', 'false');
    if (o.rm) add('ruang', js(o.rm));
    add('nama', js(o.nama));
    const opt = '{' + p.join(', ') + '}', a = o.a.map(r3).join(', ');
    let call;
    if (o.k === 'pemandu') call = 'pemandu(' + opt + ')';
    else if (o.k === 'model') call = 'taruh(' + js(o.model) + ', ' + opt + ')';
    else if (o.k === 'teks') call = 'teks(' + js(o.teks) + ', ' + opt + ')';
    else call = o.k + '(' + a + ', ' + opt + ')';
    const chain = [];
    if (o.putar) chain.push('.putar(' + r3(o.putar) + ')');
    if (o.melayang) chain.push('.melayang(' + r3(o.melayang) + ', ' + r3(o.melayangDt) + ')');
    if (o.denyut) chain.push('.denyut(' + r3(o.denyut) + ', ' + r3(o.denyutDt) + ')');
    o.say.forEach((q) => {
      const pg = pagesOf(q.t); if (!pg.length) return;
      const so = [];
      if (q.saat && stationTitles.includes(q.saat)) so.push('saat: ' + js(q.saat));
      if (q.tunda) so.push('tunda: ' + r3(q.tunda));
      if (q.lama) so.push('lama: ' + r3(q.lama));
      chain.push('.bicara(' + (pg.length > 1 ? '[' + pg.map(js).join(', ') + ']' : js(pg[0])) + (so.length ? ', {' + so.join(', ') + '}' : '') + ')');
    });
    if (o.klik === '*') chain.push('.klik(' + js('berikut') + ')');
    else if (o.klik && stationTitles.includes(o.klik)) chain.push('.klik(' + js(o.klik) + ')');
    else if (roomRef(o.klik)) chain.push('.klik(' + roomRef(o.klik) + ')');
    let steps = 0;
    o.alur.forEach((s) => {
      if (s.tunggu && !stationTitles.includes(s.tunggu)) return;
      const so = ['tunggu: ' + (s.tunggu ? js(s.tunggu) : js('klik'))], pg = pagesOf(s.bicara);
      if (s.pindah === '@') so.push('pindah: [' + r3(s.x) + ', ' + r3(s.z) + ']');
      else if (stationTitles.includes(s.pindah)) so.push('pindah: ' + js(s.pindah));
      else if (roomRef(s.pindah)) so.push('pindah: ' + roomRef(s.pindah));
      if (pg.length) so.push('bicara: ' + (pg.length > 1 ? '[' + pg.map(js).join(', ') + ']' : js(pg[0])));
      if (!s.tunggu && stationTitles.includes(s.lompat)) so.push('lompat: ' + js(s.lompat));
      else if (!s.tunggu && roomRef(s.lompat)) so.push('lompat: ' + roomRef(s.lompat));
      chain.push('\n  .langkah({' + so.join(', ') + '})'); steps++;
    });
    if (steps && o.ulang) chain.push('.ulangi()');
    return head + call + chain.join('') + ';';
  }

  const customRooms = (rooms) => rooms.length > 1 || Object.keys(ROOM_DEF).some((k) => rooms[0][k] !== ROOM_DEF[k]);
  function gen(data) {
    const d = normalize(data);
    if (!d.objs.length && !d.stations.length && !customRooms(d.rooms)) return '';
    const titles = d.stations.map((s) => s.t), names = d.rooms.map((r) => r.n);
    const lines = [BEGIN, '/*@EO ' + js(d) + ' */'];
    if (customRooms(d.rooms)) d.rooms.forEach((r, i) => {
      const o = ['lebar: ' + r3(r.w), 'panjang: ' + r3(r.d), 'tinggi: ' + r3(r.h)];
      [['lantai', 'floor'], ['dinding', 'wall'], ['atap', 'ceil']].forEach(([k, e]) => { if (r[e]) o.push(k + ': ' + js(r[e])); });
      if (!i) o.push('utama: true');
      lines.push('ruangan(' + js(r.n) + ', {' + o.join(', ') + '});');
    });
    d.stations.forEach((s) => {
      const o = ['x: ' + r3(s.x), 'z: ' + r3(s.z)];
      if (s.lihat) o.push('lihat: [' + [s.lx, s.ly, s.lz].map(r3).join(', ') + ']');
      if (s.d) o.push('teks: ' + js(s.d));
      if (s.rm) o.push('ruang: ' + js(s.rm));
      lines.push('stasiun(' + js(s.t) + ', {' + o.join(', ') + '});');
    });
    d.objs.forEach((o) => { if (o.k !== 'model' || o.model) lines.push(objCode(o, titles, names)); });
    lines.push(END);
    return lines.join('\n');
  }

  const BLOCK = /\n*\/\/ >>> EDITOR OBJEK[^\n]*\n\/\*@EO ([\s\S]*?) \*\/[\s\S]*?\/\/ <<< EDITOR OBJEK[^\n]*\n?/;
  // { data, rest }: data = objek editor (kosong bila belum ada), rest = skrip tanpa blok editor
  function extract(script) {
    const s = String(script == null ? '' : script).replace(/\r\n/g, '\n'), m = BLOCK.exec(s);
    if (!m) return { data: normalize(null), rest: s, found: false };
    let data = null; try { data = JSON.parse(m[1]); } catch (e) { data = null; }
    return { data: normalize(data), rest: s.replace(BLOCK, '\n'), found: true };
  }
  // blok editor selalu di akhir skrip supaya stasiun buatan tangan di atasnya lebih dulu ada
  function merge(script, data) {
    const rest = extract(script).rest.replace(/\s+$/, ''), block = gen(data);
    return block ? (rest ? rest + '\n\n' : '') + block + '\n' : rest + (rest ? '\n' : '');
  }

  /* ---------- data editor -> desc (format keluaran DSL), untuk pratinjau viewport tanpa Worker ---------- */
  const SHAPE = { kotak: 'box', bola: 'sphere', tanah: 'clay', silinder: 'cyl', kerucut: 'cone', donat: 'torus', bidang: 'plane', teks: 'text' };
  const rad = (d) => (d * Math.PI) / 180;
  const node = (k, a, c, p, extra) => ({ k, a, c, p: p || [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1], ...(extra || {}) });
  function nodesOf(o) {
    if (o.k === 'pemandu') return [];
    const ex = {};
    if (o.terang > 0) ex.em = o.terang;
    if (o.tembus < 1) ex.op = o.tembus;
    if (o.logam > 0) ex.mt = o.logam;
    if (o.k === 'tanah' && o.bentuk) ex.dv = o.bentuk;
    if (o.lukis) ex.lk = o.lukis;
    return [node(SHAPE[o.k], o.k === 'teks' ? [o.teks, o.ukuran] : o.a.slice(), o.warna, null, ex)];
  }
  // opt.anim: sertakan animasi (putar/melayang/denyut) supaya terlihat bergerak di viewport
  // opt.models: model hasil kompilasi berkas model (untuk benda jenis "model")
  function toDesc(data, opt) {
    const d = normalize(data), models = {}, titles = d.stations.map((s) => s.t), tracks = [];
    const roomAt = (n) => Math.max(0, d.rooms.findIndex((r) => r.n === n));
    const objs = d.objs.map((o, i) => {
      const own = o.k === 'model' && opt && opt.models && opt.models[o.model];
      // model yang belum ada berkasnya ditandai kubus ungu
      const nodes = o.k === 'model' ? [node('box', [1, 1, 1], '#a855f7', [0, 0.5, 0], { op: 0.5 })] : nodesOf(o);
      models['o' + i] = own || { nodes, count: nodes.length };
      if (opt && opt.anim) {
        const add = (p, k, l, e) => tracks.push({ o: i, n: null, p, k, l, e, d: 0, a: -1 });
        if (o.putar) add('ry', [[0, rad(o.ry)], [360 / Math.abs(o.putar), rad(o.ry) + Math.sign(o.putar) * Math.PI * 2]], 1, 'l');
        if (o.melayang) add('y', [[0, o.y], [o.melayangDt / 2, o.y + o.melayang]], 2, 'io');
        if (o.denyut) add('s', [[0, o.sx], [o.denyutDt / 2, o.sx * (1 + o.denyut)]], 2, 'io');
      }
      const r = { id: i, m: 'o' + i, p: [o.x, o.y, o.z], r: [rad(o.rx), rad(o.ry), rad(o.rz)], s: [o.sx, o.sy, o.sz], vis: 1, bh: o.k === 'pemandu' || o.say.length ? o.tinggi : undefined };
      if (o.k === 'pemandu') { r.av = o.look; if (o.hadap) r.f = 1; }
      r.rm = roomAt(o.rm);
      if (o.klik === '*') r.ck = -2; else if (titles.includes(o.klik)) r.ck = titles.indexOf(o.klik); else if (o.klik[0] === '#') r.cr = roomAt(o.klik.slice(1));
      return r;
    });
    const says = [];
    d.objs.forEach((o, i) => o.say.forEach((q) => { { const pg = pagesOf(q.t); if (pg.length) says.push({ o: i, t: pg[0], m: pg.slice(1), a: titles.indexOf(q.saat), d: q.tunda, l: q.lama }); } }));
    const stations = d.stations.map((s) => ({ t: s.t, x: s.x, z: s.z, l: s.lihat ? [s.lx, s.ly, s.lz] : null, d: s.d, rm: roomAt(s.rm) }));
    const rooms = d.rooms.map((r) => ({ n: r.n, w: r.w, d: r.d, h: r.h, ...(r.floor ? { floor: r.floor } : {}), ...(r.wall ? { wall: r.wall } : {}), ...(r.ceil ? { ceil: r.ceil } : {}) }));
    return { v: 1, env: {}, rooms, models, objs, tracks, stations, says, log: [] };
  }

  /* ---------- isi tab Objek untuk tombol Contoh (sisi kiri aula) ---------- */
  function demo() {
    const C = (typeof window !== 'undefined' && window.DDKelasClay) || require('./kelasclay.js');
    const P = (typeof window !== 'undefined' && window.DDKelasPaint) || require('./kelaspaint.js');
    // pahatan: [kuas, arah, ukuran, ulangan, cermin]
    const sculpt = (list) => {
      const f = C.decode('');
      list.forEach(([brush, d, size, n, mirror]) => { const l = Math.hypot(...d); for (let i = 0; i < n; i++) C.stroke(f, d.map((v) => v / l), brush, size, 1, mirror); });
      return C.encode(f);
    };
    const op = (t, c, s, p) => ({ t, c, s, p });
    const rect = (c, u, v, w, h) => op('i', c, 1, [[u, v], [u + w, v], [u + w, v + h], [u, v + h]]);
    // bintik di sisi depan bola (u = 0.25)
    const spots = P.encode([op('k', '#9a3412', 14, [[0.2, 0.42]]), op('k', '#9a3412', 8, [[0.28, 0.55]]), op('k', '#ea580c', 5, [[0.1, 0.65], [0.18, 0.7], [0.3, 0.68], [0.4, 0.72]])]);
    const stars = P.encode(['#fef08a', '#bfdbfe', '#fecaca', '#fef08a', '#bfdbfe', '#fecaca'].flatMap((c, i) => {
      const u = (i % 3) / 3, v = i < 3 ? 0 : 0.5, pts = [[u + 0.06, v + 0.1], [u + 0.13, v + 0.28], [u + 0.22, v + 0.2], [u + 0.27, v + 0.4]];
      return [op('k', '#64748b', 2, pts), ...pts.map((p) => op('k', c, 6, [p]))];
    }));
    const jupiter = P.encode([...[[0.18, 0.1, '#b45309'], [0.36, 0.07, '#d97706'], [0.55, 0.12, '#92400e'], [0.75, 0.08, '#b45309']].map(([v, h, c]) => rect(c, 0, v, 1, h)), op('k', '#b91c1c', 16, [[0.23, 0.62], [0.27, 0.62]])]);

    let n = 0;
    const obj = (k, nama, extra) => ({ ...defaults(k, ++n), nama, ...extra });
    const label = (teks, x, y, z) => obj('teks', teks, { teks, x, y, z, ukuran: 0.6, warna: '#f8fafc' });
    const step = (extra) => ({ ...defaultStep(), ...extra });
    const clayT = 'Permukaan Planet', paintT = 'Lukis Planet';
    const tour = [
      ['Selamat datang', 'Halo! Aku pemandu tata surya. | Klik aku untuk lanjut, atau jalan sendiri ke stasiun mana pun.'],
      ['Matahari', 'Ini Matahari, bintang terdekat kita.'],
      ['Bumi', 'Bumi kita punya satu bulan. | Satelit buatan juga mengitarinya.'],
      ['Delapan Planet', 'Empat planet dalam berbatu. | Empat planet luar raksasa.'],
      [clayT, 'Gunung Mars, kawah Bulan, dan asteroid dari tanah liat. | Di tab Objek, pakai mode Pahat.'],
      [paintT, 'Planet-planet ini dicat langsung di permukaannya. | Tur selesai! Klik untuk mengulang.'],
    ];
    // per stasiun: klik = pemandu & pemain teleport; masuk stasiun = pemandu teleport lalu bicara
    const alur = tour.flatMap(([t, bicara]) => [step({ pindah: t, lompat: t }), step({ tunggu: t, pindah: t, bicara })]);
    const solid = (k, nama, x, y, z, a, warna, extra) => obj(k, nama, { x, y, z, a, warna, ...extra });
    const nama = (t, x) => obj('teks', 'Nama ' + t, { teks: t, x, y: 3.4, z: -4, ukuran: 0.25, warna: '#f8fafc' });
    // benda gabungan = model berskrip (berkasnya ada di DSL.EXAMPLE)
    const model = (nama, file, x, y, z, extra) => obj('model', nama, { model: file, x, y, z, ...extra });
    // tiap stasiun punya ruangannya sendiri; posisi benda dihitung dari tengah ruangan
    const room = (rm, list) => list.map((o) => Object.assign(o, { rm }));
    const objs = [
      // ruang 1: Aula
      ...room('', [
        obj('teks', 'Judul Tata Surya', { teks: 'Tata Surya', x: 0, y: 6, z: -10, ukuran: 1.5, warna: '#f8fafc', terang: 1, melayang: 0.2, melayangDt: 4 }),
        obj('donat', 'Garis orbit', { x: 0, y: 2.5, z: -8, a: [2, 0.05], warna: '#06b6d4', terang: 1.2, putar: 60 }),
      ]),
      ...room('Ruang Matahari', [
        solid('bola', 'Matahari', 0, 3, -6, [2], '#facc15', { terang: 1.5, putar: 10 }),
        obj('bola', 'Bintik Matahari', { x: -6, y: 1.4, z: -2, a: [1], warna: '#facc15', lukis: spots, terang: 0.3, putar: 10 }),
        model('Komet', 'komet', 6, 4, -4, { melayang: 0.5 }),
      ]),
      ...room('Ruang Bumi', [
        solid('bola', 'Bumi', 0, 2.5, -5, [1.2], '#1d4ed8', { lukis: 'bumi', putar: 40 }),
        solid('bola', 'Bulan', 2.6, 2.5, -5, [0.3], '#f8fafc', { melayang: 0.4, melayangDt: 3 }),
        solid('donat', 'Orbit Bulan', 0, 2.5, -5, [2.6, 0.02], '#94a3b8', { rx: 90, tembus: 0.5 }),
        model('Satelit', 'satelit', 0, 5, -5, { denyut: 0.15, denyutDt: 0.8 }),
        model('Teleskop', 'teleskop', -6, 0, 1, { padat: true }),
      ]),
      ...room('Ruang Planet', [
        obj('teks', 'Judul Delapan Planet', { teks: 'Delapan Planet', x: 0, y: 5.5, z: -6, ukuran: 0.8, warna: '#facc15' }),
        nama('Merkurius', -11), solid('bola', 'Merkurius', -11, 1.5, -4, [0.25], '#94a3b8', { melayang: 0.7, melayangDt: 1.2 }),
        nama('Venus', -8.5), solid('bola', 'Venus', -8.5, 1.5, -4, [0.4], '#f97316', { putar: -8 }),
        solid('bola', 'Atmosfer Venus', -8.5, 1.5, -4, [0.5], '#facc15', { tembus: 0.35, denyut: 0.08, denyutDt: 2 }),
        nama('Bumi', -6), solid('bola', 'Bumi kecil', -6, 1.5, -4, [0.45], '#3b82f6', { lukis: 'bumi', putar: 40 }),
        nama('Mars', -3.5), solid('bola', 'Mars', -3.5, 1.5, -4, [0.35], '#ef4444', { melayang: 0.4, melayangDt: 2.5 }),
        nama('Jupiter', -0.5), solid('bola', 'Jupiter besar', -0.5, 1.8, -4, [0.9], '#fde68a', { lukis: jupiter, putar: 60, padat: true }),
        nama('Saturnus', 3), model('Saturnus', 'saturnus', 3, 1.8, -4),
        nama('Uranus', 6.5), model('Uranus', 'uranus', 6.5, 1.6, -4, { putar: 30 }),
        nama('Neptunus', 9.5), solid('bola', 'Neptunus', 9.5, 1.6, -4, [0.48], '#3b82f6', { terang: 0.4, denyut: 0.15, denyutDt: 3 }),
        model('Sabuk Asteroid', 'sabuk asteroid', -11, 0, 5, { putar: 12 }),
        obj('teks', 'Judul sabuk', { teks: 'Sabuk Asteroid', x: -11, y: 2.6, z: 5, ukuran: 0.35, warna: '#f8fafc' }),
        obj('model', 'Roket model', { model: 'roket', x: 11, z: 2, padat: true }),
        model('Astronot', 'astronot', 8, 0, 4, { padat: true }),
      ]),
      ...room('Laboratorium', [
        label('Tanah liat: pilih lalu tekan B untuk memahat', 0, 3.8, -5),
        obj('tanah', 'Mars dan Olympus Mons', { x: -3.5, y: 1.3, z: -5, a: [1.2], warna: '#c2410c', putar: 10, bentuk: sculpt([['tarik', [0, 1, 0.4], 0.7, 10], ['tekan', [0, 1, 0.4], 0.25, 5], ['tekan', [0.9, -0.1, 0.5], 0.5, 4]]) }),
        obj('tanah', 'Asteroid', { x: 0, y: 1.2, z: -5, a: [0.9], warna: '#78716c', putar: 30, bentuk: sculpt([['tarik', [1, 0.2, 0], 0.8, 10], ['tarik', [-0.8, -0.4, 0.3], 0.6, 7], ['tekan', [0, 0.9, 0.4], 0.7, 7], ['tekan', [0.2, -0.3, 1], 0.4, 5]]) }),
        obj('tanah', 'Bulan berkawah', { x: 3.5, y: 1.5, z: -5, a: [0.9], warna: '#cbd5e1', melayang: 0.3, melayangDt: 3, putar: 20, bentuk: sculpt([['tekan', [0, 0, 1], 0.6, 6], ['tekan', [0.8, 0.4, 0.4], 0.4, 6], ['tekan', [-0.7, -0.3, 0.6], 0.5, 5], ['haluskan', [0, 0, 1], 0.8, 1]]) }),
      ]),
      ...room('Galeri Lukis', [
        label('Lukis: pilih lalu tekan P untuk mengecat', 0, 3.8, -5),
        obj('bola', 'Bumi (contoh)', { x: -5, y: 1.4, z: -4, a: [1], lukis: 'bumi', putar: 25 }),
        obj('bola', 'Jupiter', { x: -2, y: 1.4, z: -5, a: [1], warna: '#fde68a', lukis: jupiter, putar: 35 }),
        obj('kotak', 'Kubus rasi bintang', { x: 1, y: 0.8, z: -5, a: [1.4, 1.4, 1.4], warna: '#1e1b4b', lukis: stars, padat: true }),
        obj('kerucut', 'Moncong roket', { x: 4, y: 0.8, z: -4, a: [0.6, 1.6], warna: '#fbbf24', logam: 0.9, denyut: 0.2, denyutDt: 1.5 }),
        obj('bidang', 'Kaca observatorium', { x: 6.5, y: 1.2, z: -2, a: [1.6, 2], warna: '#38bdf8', tembus: 0.35 }),
      ]),
      // pemandu mulai di Aula, lalu teleport dari ruangan ke ruangan
      obj('pemandu', 'Pemandu tata surya', {
        x: 3, z: 6, look: { gender: 'wanita', hair: 'panjang', top: '#7c3aed' }, melayang: 0.1,
        say: [{ t: 'Klik aku untuk memulai tur.', saat: '', tunda: 0, lama: 0 }],
        alur, ulang: true,
      }),
    ];
    const station = (n, t, rm, z, look, d) => ({ ...defaultStation(n), t, rm, x: 0, z, lihat: true, lx: look[0], ly: look[1], lz: look[2], d });
    const stations = [
      station(1, 'Selamat datang', '', 9, [0, 3, -10], 'Kita mulai dari sini.'),
      station(2, 'Matahari', 'Ruang Matahari', 7, [0, 3, -6], 'Pusat tata surya.'),
      station(3, 'Bumi', 'Ruang Bumi', 6, [0, 2.5, -5], 'Planet tempat kita tinggal.'),
      station(4, 'Delapan Planet', 'Ruang Planet', 9, [0, 2, -4], 'Merkurius sampai Neptunus.'),
      station(5, clayT, 'Laboratorium', 5, [0, 1.5, -5], 'Permukaan benda langit.'),
      station(6, paintT, 'Galeri Lukis', 5, [0, 1.5, -5], 'Planet yang dilukis.'),
    ];
    const space = (n, w, d, h, floor, wall) => ({ ...ROOM_DEF, n, w, d, h, floor, wall });
    return normalize({
      rooms: [
        space(ROOM_DEF.n, 28, 28, 10, '#0f172a', '#1e1b4b'),
        space('Ruang Matahari', 24, 24, 10, '#431407', '#7c2d12'),
        space('Ruang Bumi', 24, 24, 10, '#064e3b', '#0c4a6e'),
        space('Ruang Planet', 32, 26, 9, '#020617', '#172554'),
        space('Laboratorium', 22, 22, 7, '#334155', '#cbd5e1'),
        space('Galeri Lukis', 22, 22, 7, '#78350f', '#f1f5f9'),
      ],
      objs, stations,
    });
  }

  const api = { KINDS, COLORS, MAX, ROOM_DEF, defaults, defaultRoom, defaultStation, defaultStep, normalize, gen, extract, merge, toDesc, demo };
  if (typeof window !== 'undefined') window.DDKelasObj = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

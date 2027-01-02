/* Skrip Kelas: bahasa kecil (DSL) untuk membuat model & animasi 3D dengan sintaks ringkas.
   Skrip ditulis pemilik kelas dan dijalankan di SETIAP peserta, jadi dijalankan di Web Worker terpisah (tanpa DOM, penyimpanan,
   maupun jaringan) dengan batas waktu. Worker hanya mengembalikan DATA (model, objek, animasi, stasiun); data itu dibersihkan
   ulang (clean) sebelum dibangun menjadi objek THREE di kelas3d.js. Skrip tidak pernah berjalan di thread utama.
   Semua satuan: meter, sudut dalam derajat, waktu dalam detik. Bentuk diletakkan dengan PUSATNYA di (x,y,z). */
(() => {
  const LIM = { objects: 400, nodes: 4000, inst: 8000, tracks: 1000, keys: 64, stations: 40, models: 450, rooms: 12, text: 300, say: 160, pages: 12, steps: 30, says: 80, log: 40, code: 60000, time: 3000 };
  const HALL = 23; // setengah sisi aula bawaan (m); sama dengan meetroom.js (ROOMS.aula)
  // ukuran ruangan (m); lebar/panjang dibatasi 56 karena server menjepit posisi pemain ke ±30
  const ROOM = { n: 'Aula', w: 46, d: 46, h: 10, min: 8, max: 56, minH: 3, maxH: 20 };
  const PROPS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's', 'sx', 'sy', 'sz', 'vis'];
  const KINDS = ['box', 'sphere', 'cyl', 'cone', 'torus', 'plane', 'text', 'group', 'clay'];
  const DIMS = { box: [1, 1, 1], sphere: [0.5], clay: [0.5], cyl: [0.5, 1], cone: [0.5, 1], torus: [0.5, 0.15], plane: [1, 1], text: [], group: [] };

  /* ---------- berkas: satu teks = skrip Utama, lalu satu bagian "//=== MODEL: nama" per model ---------- */
  function split(src) {
    const parts = String(src == null ? '' : src).replace(/\r\n/g, '\n').split(/^\/\/=== MODEL:(.*)$/m), models = [];
    for (let i = 1; i < parts.length; i += 2) models.push({ name: parts[i].trim().slice(0, 40), code: parts[i + 1].replace(/^\n/, '').replace(/\n+$/, '') });
    return { main: parts.length > 1 ? parts[0].replace(/\n+$/, '') : parts[0], models };
  }
  function join(doc) {
    if (!doc.models.length) return doc.main;
    return doc.main.replace(/\n+$/, '') + doc.models.map((m) => '\n\n//=== MODEL: ' + m.name + '\n' + m.code.replace(/\n+$/, '')).join('') + '\n';
  }

  // dijalankan di dalam worker: harus berdiri sendiri (tanpa merujuk apa pun di luar fungsi ini; split & ROOM dioper masuk)
  function factory(LIM, split, ROOM) {
    const COLORS = { merah: '#ef4444', biru: '#3b82f6', hijau: '#22c55e', kuning: '#facc15', oranye: '#f97316', ungu: '#a855f7', pink: '#ec4899', putih: '#f8fafc', hitam: '#111827', abu: '#94a3b8', coklat: '#92400e', cyan: '#06b6d4', emas: '#fbbf24', perak: '#cbd5e1' };
    const PROPS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's', 'sx', 'sy', 'sz', 'vis'];
    const fin = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const rad = (d) => (d * Math.PI) / 180;
    const fail = (m) => { throw new Error(m); };
    const hex = (c, d) => {
      if (typeof c !== 'string') return d;
      const k = c.trim().toLowerCase();
      if (COLORS[k]) return COLORS[k];
      return /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(k) ? k : d;
    };
    const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const avLook = (v) => { const r = {}; if (v && typeof v === 'object') Object.keys(v).slice(0, 30).forEach((k) => { if (/^[A-Za-z]{1,12}$/.test(k) && (typeof v[k] === 'boolean' || typeof v[k] === 'string')) r[k] = typeof v[k] === 'string' ? v[k].slice(0, 120) : v[k]; }); return r; };
    const pick = (o, keys) => { const r = {}; keys.forEach((k) => { if (o && o[k] !== undefined) r[k] = o[k]; }); return r; };

    function run(code) {
      if (typeof code !== 'string') fail('Skrip harus berupa teks');
      if (code.length > LIM.code) fail('Skrip terlalu panjang (maks ' + LIM.code + ' karakter)');
      if (/\bimport\s*\(|\bimportScripts\b/.test(code)) fail('import tidak diizinkan di skrip studio');
      const S = { models: Object.create(null), objs: [], tracks: [], stations: [], says: [], rooms: [{ n: ROOM.n, w: ROOM.w, d: ROOM.d, h: ROOM.h }], env: {}, log: [], nodes: 0, inst: 0, anon: 0 };
      const roomName = (v) => (v == null || v === '' ? null : str(v, 40));

      const nodeOf = (k, a, o) => {
        o = o || {};
        const n = { k, a, c: hex(o.warna, '#cbd5e1'), p: [fin(o.x, 0), fin(o.y, 0), fin(o.z, 0)], r: [rad(fin(o.rx, 0)), rad(fin(o.ry, 0)), rad(fin(o.rz, 0))], s: [1, 1, 1] };
        if (typeof o.skala === 'number') n.s = [o.skala, o.skala, o.skala];
        else if (Array.isArray(o.skala)) n.s = [fin(o.skala[0], 1), fin(o.skala[1], 1), fin(o.skala[2], 1)];
        if (o.terang) n.em = clamp(fin(o.terang, 0), 0, 5);
        if (o.tembus != null) n.op = clamp(fin(o.tembus, 1), 0, 1);
        if (o.logam) n.mt = clamp(fin(o.logam, 0), 0, 1);
        if (o.latar) n.bg = hex(o.latar, '');
        if (k === 'clay' && typeof o.bentuk === 'string') n.dv = o.bentuk.slice(0, 700);
        if (typeof o.lukis === 'string' && k !== 'text' && k !== 'group') n.lk = o.lukis.slice(0, 12000);
        if (typeof o.nama === 'string') n.n = o.nama.slice(0, 40);
        return n;
      };
      const dim = (v, d) => clamp(fin(v, d), 0.001, 200);

      // pembangun bentuk: dipakai di dalam model() dan grup()
      function builder(list) {
        const add = (k, a, o) => {
          if (++S.nodes > LIM.nodes) fail('Terlalu banyak bentuk (maks ' + LIM.nodes + ' per skrip)');
          const n = nodeOf(k, a, o); list.push(n); return n;
        };
        const b = {
          kotak: (w, h, d, o) => { add('box', [dim(w, 1), dim(h, 1), dim(d, 1)], o); return b; },
          bola: (r, o) => { add('sphere', [dim(r, 0.5)], o); return b; },
          tanah: (r, o) => { add('clay', [dim(r, 0.5)], o); return b; },
          silinder: (r, h, o) => { add('cyl', [dim(r, 0.5), dim(h, 1)], o); return b; },
          kerucut: (r, h, o) => { add('cone', [dim(r, 0.5), dim(h, 1)], o); return b; },
          donat: (r, tebal, o) => { add('torus', [dim(r, 0.5), dim(tebal, 0.15)], o); return b; },
          bidang: (w, h, o) => { add('plane', [dim(w, 1), dim(h, 1)], o); return b; },
          teks: (t, o) => { add('text', [str(t, LIM.text), clamp(fin(o && o.ukuran, 0.5), 0.05, 20)], o); return b; },
          grup: (o, fn) => {
            const g = add('group', [], o); g.kids = [];
            if (typeof fn === 'function') fn(builder(g.kids));
            return b;
          },
        };
        return b;
      }
      const countNodes = (nodes) => nodes.reduce((a, n) => a + 1 + (n.kids ? countNodes(n.kids) : 0), 0);
      const findNode = (nodes, name) => {
        for (const n of nodes) {
          if (n.n === name) return n;
          const f = n.kids && findNode(n.kids, name); if (f) return f;
        }
        return null;
      };
      const deg = (r) => (r * 180) / Math.PI;

      function model(name, fn) {
        if (typeof name !== 'string' || !name) fail('model() butuh nama');
        if (typeof fn !== 'function') fail('model("' + name + '") butuh fungsi pembangun: model("nama", (m) => { ... })');
        if (!S.models[name] && Object.keys(S.models).length >= LIM.models) fail('Terlalu banyak model');
        const nodes = []; fn(builder(nodes));
        S.models[name] = { nodes, count: countNodes(nodes) };
      }

      const stationIndex = (v) => {
        if (v == null) return -1;
        const i = typeof v === 'number' ? v - 1 : S.stations.findIndex((s) => s.t === v);
        if (!(i >= 0 && i < S.stations.length)) fail('saat: stasiun "' + v + '" belum dibuat (buat stasiun() lebih dulu)');
        return i;
      };

      // berdiri 1,8 m di depan pemain yang ada di stasiun, ke arah pandangnya (di ruangan stasiun itu)
      const standAt = (s) => {
        const dx = s.l ? s.l[0] - s.x : 0, dz = s.l ? s.l[2] - s.z : -1, d = Math.hypot(dx, dz) || 1;
        return [s.x + (dx / d) * 1.8, s.z + (dz / d) * 1.8, s.rm];
      };
      const isRoom = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.ruang === 'string';

      function handle(obj, part) {
        const base = () => {
          if (!part) return obj;
          const n = findNode(S.models[obj.m].nodes, part);
          if (!n) fail('Bagian "' + part + '" tidak ada di model "' + obj.m + '"');
          return n;
        };
        const b = base();
        const bv = (prop) => {
          const i = 'xyz'.indexOf(prop);
          if (i >= 0) return b.p[i];
          if (prop[0] === 'r') return deg(b.r[prop === 'rx' ? 0 : prop === 'ry' ? 1 : 2]);
          if (prop === 's') return b.s[0];
          if (prop[0] === 's') return b.s['xyz'.indexOf(prop[1])];
          return 1;
        };
        const track = (prop, keys, o) => {
          o = o || {};
          if (!PROPS.includes(prop)) fail('Properti animasi tidak dikenal: ' + prop + ' (pakai ' + PROPS.join(', ') + ')');
          if (S.tracks.length >= LIM.tracks) fail('Terlalu banyak animasi (maks ' + LIM.tracks + ')');
          if (!Array.isArray(keys) || !keys.length) fail('Animasi butuh minimal satu kunci [waktu, nilai]');
          const k = keys.slice(0, LIM.keys).map((q) => [Math.max(0, fin(q && q[0], 0)), fin(q && q[1], 0) * (prop[0] === 'r' ? Math.PI / 180 : 1)]).sort((p, q) => p[0] - q[0]);
          const loop = o.ulang === 'bolakbalik' ? 2 : o.ulang ? 1 : 0;
          const ease = { masuk: 'i', keluar: 'o', halus: 'io' }[o.ease] || 'l';
          S.tracks.push({ o: obj.id, n: part || null, p: prop, k, l: loop, e: ease, d: Math.max(0, fin(o.tunda, 0)), a: stationIndex(o.saat) });
        };
        const h = {
          id: obj.id,
          anim(prop, dari, ke, detik, o) { track(prop, [[0, dari == null ? bv(prop) : dari], [Math.max(0.001, fin(detik, 1)), ke]], o); return h; },
          kunci(prop, keys, o) { track(prop, keys, o); return h; },
          putar(v, o) {
            const sp = typeof v === 'number' ? { y: v } : v || {};
            ['x', 'y', 'z'].forEach((ax) => {
              const w = fin(sp[ax], 0); if (!w) return;
              const p = 'r' + ax, v0 = bv(p);
              track(p, [[0, v0], [360 / Math.abs(w), v0 + Math.sign(w) * 360]], { ...o, ulang: true });
            });
            return h;
          },
          melayang(tinggi, detik, o) { const y0 = bv('y'), d = Math.max(0.1, fin(detik, 2)); track('y', [[0, y0], [d / 2, y0 + fin(tinggi, 0.3)]], { ease: 'halus', ...o, ulang: 'bolakbalik' }); return h; },
          denyut(jumlah, detik, o) { const s0 = bv('s'), d = Math.max(0.1, fin(detik, 1)); track('s', [[0, s0], [d / 2, s0 * (1 + fin(jumlah, 0.15))]], { ease: 'halus', ...o, ulang: 'bolakbalik' }); return h; },
          pindah(ke, detik, o) { Object.keys(pick(ke, ['x', 'y', 'z'])).forEach((k) => h.anim(k, null, ke[k], detik, o)); return h; },
          muncul(o) { b.vis = 0; b.h = 1; track('vis', [[0, 0], [0.001, 1]], o); return h; },
          hilang(o) { track('vis', [[0, 1], [0.001, 0]], o); return h; },
          // gelembung ucapan di atas objek; tampil saat stasiun "saat" aktif (atau selalu bila tanpa saat)
          bicara(teks, o) {
            o = o || {};
            if (S.says.length >= LIM.says) fail('Terlalu banyak ucapan (maks ' + LIM.says + ')');
            if (o.tinggi != null) obj.bh = clamp(fin(o.tinggi, 2.5), 0, 50);
            else if (obj.bh == null) obj.bh = 2.5;
            const pg = (Array.isArray(teks) ? teks : [teks]).slice(0, LIM.pages);
            S.says.push({ o: obj.id, t: str(pg[0], LIM.say), m: pg.slice(1).map((x) => str(x, LIM.say)), a: stationIndex(o.saat), d: Math.max(0, fin(o.tunda, 0)), l: Math.max(0, fin(o.lama, 0)) });
            return h;
          },
          // klik objek: lanjutkan ucapan berhalaman, lalu (bila diatur) pemain langsung lompat ke stasiun 'berikut' / nomor / judul; klik(false) mematikan
          klik(ke) {
            delete obj.cr;
            if (isRoom(ke)) { obj.cr = roomName(ke.ruang); obj.ck = -1; } else obj.ck = ke === false ? -1 : ke == null || ke === true || ke === 'berikut' ? -2 : stationIndex(ke);
            return h;
          },
          // alur event (berlaku per pemain): tunggu diklik / masuk stasiun, lalu objek pindah, bicara, atau pemain dilompatkan
          langkah(o) {
            o = o || {};
            const list = obj.fl || (obj.fl = []);
            if (list.length >= LIM.steps) fail('Terlalu banyak langkah (maks ' + LIM.steps + ' per objek)');
            const w = o.tunggu == null || o.tunggu === 'klik' ? -1 : stationIndex(o.tunggu);
            let to = null;
            if (Array.isArray(o.pindah)) { to = [fin(o.pindah[0], 0), fin(o.pindah[1], 0)]; if (o.pindah[2] != null) to.push(roomName(o.pindah[2])); }
            else if (isRoom(o.pindah)) to = [0, 0, roomName(o.pindah.ruang)];
            else if (o.pindah != null) to = standAt(S.stations[stationIndex(o.pindah)]);
            const say = o.bicara == null ? [] : (Array.isArray(o.bicara) ? o.bicara : [o.bicara]).slice(0, LIM.pages).map((x) => str(x, LIM.say));
            const step = { w, to, say, go: w < 0 && o.lompat != null && !isRoom(o.lompat) ? stationIndex(o.lompat) : -1 };
            if (w < 0 && isRoom(o.lompat)) step.gr = roomName(o.lompat.ruang);
            list.push(step);
            return h;
          },
          ulangi() { obj.rp = 1; return h; },
          bagian(nama) { return handle(obj, nama); },
        };
        return h;
      }

      function taruh(name, o) {
        o = o || {};
        const m = S.models[name];
        if (!m) fail('Model "' + name + '" belum dibuat. Buat dulu: model("' + name + '", (m) => { ... })');
        if (S.objs.length >= LIM.objects) fail('Terlalu banyak objek (maks ' + LIM.objects + ')');
        S.inst += m.count;
        if (S.inst > LIM.inst) fail('Terlalu banyak bentuk setelah digandakan (maks ' + LIM.inst + ')');
        const sc = typeof o.skala === 'number' ? [o.skala, o.skala, o.skala] : Array.isArray(o.skala) ? [fin(o.skala[0], 1), fin(o.skala[1], 1), fin(o.skala[2], 1)] : [1, 1, 1];
        const obj = { id: S.objs.length, m: name, p: [fin(o.x, 0), fin(o.y, 0), fin(o.z, 0)], r: [rad(fin(o.rx, 0)), rad(fin(o.ry, 0)), rad(fin(o.rz, 0))], s: sc, vis: o.tampil === false ? 0 : 1, h: o.tampil === false ? 1 : 0 };
        if (o.padat) { const w = Array.isArray(o.padat) ? o.padat : [o.padat, o.padat]; obj.pd = [clamp(fin(w[0], 1), 0.1, 40), clamp(fin(w[1], 1), 0.1, 40)]; }
        if (o.ruang != null) obj.rm = roomName(o.ruang);
        if (o.nama != null) obj.nm = str(o.nama, 40);
        S.objs.push(obj);
        return handle(obj, null);
      }

      // bentuk tunggal tanpa model: kotak(1,1,1,{x:2}) sama dengan model 1 bentuk lalu taruh()
      const single = (k, a, o) => {
        const name = '_' + (S.anon++), nodes = [];
        nodes.push(nodeOf(k, a, pick(o, ['warna', 'terang', 'tembus', 'logam', 'latar', 'ukuran', 'bentuk', 'lukis'])));
        if (++S.nodes > LIM.nodes) fail('Terlalu banyak bentuk (maks ' + LIM.nodes + ' per skrip)');
        S.models[name] = { nodes, count: 1 };
        return taruh(name, pick(o, ['x', 'y', 'z', 'rx', 'ry', 'rz', 'skala', 'padat', 'tampil', 'ruang', 'nama']));
      };

      // ruangan terpisah di dalam studio; {utama:true} mengubah ruangan pertama (tempat pemain muncul)
      function ruangan(nama, o) {
        o = o || {};
        const n = roomName(nama) || fail('ruangan() butuh nama');
        let r = o.utama ? S.rooms[0] : S.rooms.find((x) => x.n === n);
        if (!r) {
          if (S.rooms.length >= LIM.rooms) fail('Terlalu banyak ruangan (maks ' + LIM.rooms + ')');
          r = { n, w: ROOM.w, d: ROOM.d, h: ROOM.h }; S.rooms.push(r);
        }
        r.n = n;
        [['lebar', 'w', ROOM.min, ROOM.max], ['panjang', 'd', ROOM.min, ROOM.max], ['tinggi', 'h', ROOM.minH, ROOM.maxH]].forEach(([k, p, lo, hi]) => { if (o[k] != null) r[p] = clamp(fin(o[k], r[p]), lo, hi); });
        [['lantai', 'floor'], ['dinding', 'wall'], ['atap', 'ceil']].forEach(([k, e]) => { const c = hex(o[k], ''); if (c) r[e] = c; });
        return n;
      }
      // ambil objek yang sudah ada menurut namanya (termasuk yang dibuat di tab Objek)
      function cari(nama) {
        const obj = S.objs.find((x) => x.nm === nama);
        if (!obj) fail('cari: objek "' + nama + '" tidak ada');
        return handle(obj, null);
      }

      function stasiun(judul, o) {
        o = o || {};
        if (S.stations.length >= LIM.stations) fail('Terlalu banyak stasiun (maks ' + LIM.stations + ')');
        const l = Array.isArray(o.lihat) ? [fin(o.lihat[0], 0), fin(o.lihat[1], 1.5), fin(o.lihat[2], 0)] : null;
        const s = { t: str(judul, 80), x: fin(o.x, 0), z: fin(o.z, 0), l, d: str(o.teks, LIM.text) };
        if (o.ruang != null) s.rm = roomName(o.ruang);
        S.stations.push(s);
        return S.stations.length;
      }
      // pemandu: tokoh siap pakai (bisa diganti model sendiri lewat {model:'nama'}) yang bisa bicara lewat .bicara('teks', {saat})
      function pemandu(o) {
        o = o || {};
        let name = o.model;
        if (name != null && !S.models[name]) fail('Model "' + name + '" belum dibuat');
        if (name == null) {
          name = '_pemandu' + (S.anon++);
          S.models[name] = { nodes: [], count: 0 };
        }
        const hd = taruh(name, pick(o, ['x', 'y', 'z', 'rx', 'ry', 'rz', 'skala', 'padat', 'tampil', 'ruang', 'nama']));
        const obj = S.objs[S.objs.length - 1];
        if (o.model == null) obj.av = avLook(o.karakter);
        obj.bh = clamp(fin(o.tinggi, 2.5), 0, 50);
        if (o.hadap !== false) obj.f = 1;
        return hd;
      }
      const suasana = (o) => { o = o || {}; [['lantai', 'floor'], ['dinding', 'wall'], ['atap', 'ceil']].forEach(([k, e]) => { const c = hex(o[k], ''); if (c) S.env[e] = c; }); };
      const cetak = (...a) => { if (S.log.length < LIM.log) S.log.push(a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ').slice(0, 200)); };
      // pengacak berbenih: hasil sama di semua komputer
      const acak = (seed) => { let s = (fin(seed, 1) >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

      const api = {
        model, taruh, stasiun, pemandu, suasana, ruangan, cari, cetak, acak, WARNA: COLORS,
        kotak: (w, h, d, o) => single('box', [dim(w, 1), dim(h, 1), dim(d, 1)], o),
        bola: (r, o) => single('sphere', [dim(r, 0.5)], o),
        tanah: (r, o) => single('clay', [dim(r, 0.5)], o),
        silinder: (r, h, o) => single('cyl', [dim(r, 0.5), dim(h, 1)], o),
        kerucut: (r, h, o) => single('cone', [dim(r, 0.5), dim(h, 1)], o),
        donat: (r, t, o) => single('torus', [dim(r, 0.5), dim(t, 0.15)], o),
        bidang: (w, h, o) => single('plane', [dim(w, 1), dim(h, 1)], o),
        teks: (t, o) => single('text', [str(t, LIM.text), clamp(fin(o && o.ukuran, 0.5), 0.05, 20)], o),
      };
      const names = Object.keys(api);
      // nama global berbahaya dibayangi undefined; pertahanan utamanya ada di bootstrap worker
      const shadow = ['self', 'globalThis', 'window', 'document', 'fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts', 'postMessage', 'Worker', 'navigator', 'localStorage', 'indexedDB', 'setTimeout', 'setInterval'];
      // setiap berkas dikompilasi sendiri supaya galatnya menyebut berkas yang salah
      const exec = (body, keys, vals, label) => {
        let fn;
        try { fn = new Function(...keys, ...shadow, '"use strict";\nreturn (function () {\n' + body + '\n})();'); } catch (e) { fail(label + 'Sintaks skrip salah: ' + e.message); }
        try { fn(...vals); } catch (e) { fail(label + String((e && e.message) || e)); }
      };
      const files = split(code);
      const shapes = ['kotak', 'bola', 'tanah', 'silinder', 'kerucut', 'donat', 'bidang', 'teks', 'grup'];
      files.models.forEach((f) => {
        const label = 'Model "' + f.name + '": ';
        model(f.name, (m) => exec(f.code, [...shapes, 'm', 'acak', 'WARNA'], [...shapes.map((k) => m[k]), m, acak, COLORS], label));
      });
      // blok tab Objek jalan lebih dulu, supaya skrip Utama bisa mengatur benda & ruangannya
      const blockRe = /^\/\/ >>> EDITOR OBJEK[\s\S]*?^\/\/ <<< EDITOR OBJEK[^\n]*$/m, block = blockRe.exec(files.main);
      const values = names.map((k) => api[k]);
      if (block) exec(block[0], names, values, 'Tab Objek: ');
      exec(files.main.replace(blockRe, ''), names, values, '');
      const room = (n) => {
        if (n == null) return 0;
        const i = S.rooms.findIndex((r) => r.n === n);
        if (i < 0) fail('Ruangan "' + n + '" belum dibuat (buat dengan ruangan())');
        return i;
      };
      S.objs.forEach((o) => {
        o.rm = room(o.rm);
        if (o.cr != null) o.cr = room(o.cr);
        // to[2] hanya ada bila tujuannya ruangan/stasiun; stasiun tanpa ruang = ruangan pertama
        (o.fl || []).forEach((s) => { if (s.to && s.to.length > 2) s.to[2] = room(s.to[2]); if (s.gr != null) s.gr = room(s.gr); });
      });
      S.stations.forEach((s) => { s.rm = room(s.rm); });
      return { v: 1, env: S.env, rooms: S.rooms, models: S.models, objs: S.objs, tracks: S.tracks, stations: S.stations, says: S.says, log: S.log };
    }
    return { run };
  }

  // dijalankan di dalam worker sebelum skrip pengguna: cabut akses jaringan/penyimpanan dari global worker
  function boot(factoryFn, lim, splitFn, room) {
    const post = self.postMessage.bind(self), dsl = factoryFn(lim, splitFn, room);
    ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'Worker', 'SharedWorker', 'BroadcastChannel', 'WebTransport', 'navigator', 'postMessage', 'close']
      .forEach((k) => { try { Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false }); } catch { /* tidak bisa dicabut */ } });
    self.onmessage = (ev) => {
      let out;
      try { out = { ok: true, res: dsl.run(ev.data) }; } catch (e) { out = { ok: false, err: String((e && e.message) || e) }; }
      post(out);
    };
  }
  const workerSource = () => '(' + boot.toString() + ')(' + factory.toString() + ',' + JSON.stringify(LIM) + ',' + split.toString() + ',' + JSON.stringify(ROOM) + ')';

  /* ---------- pembersihan data dari worker (tidak dipercaya) ---------- */
  const fin = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const avLook = (v) => { const r = {}; if (v && typeof v === 'object') Object.keys(v).slice(0, 30).forEach((k) => { if (/^[A-Za-z]{1,12}$/.test(k) && (typeof v[k] === 'boolean' || typeof v[k] === 'string')) r[k] = typeof v[k] === 'string' ? v[k].slice(0, 120) : v[k]; }); return r; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const color = (c, d) => (typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(c) ? c : d);
  const vec = (v, d, lo, hi) => [0, 1, 2].map((i) => clamp(fin(Array.isArray(v) ? v[i] : undefined, d), lo, hi));
  const nodeCount = (nodes) => nodes.reduce((a, n) => a + 1 + (n.kids ? nodeCount(n.kids) : 0), 0);

  function cleanNode(n, budget, depth) {
    if (!n || !KINDS.includes(n.k) || depth > 8 || --budget.n < 0) return null;
    const a = Array.isArray(n.a) ? n.a : [];
    const out = { k: n.k, c: color(n.c, '#cbd5e1'), p: vec(n.p, 0, -500, 500), r: vec(n.r, 0, -100, 100), s: vec(n.s, 1, -200, 200) };
    out.a = n.k === 'text' ? [String(a[0] == null ? '' : a[0]).slice(0, LIM.text), clamp(fin(a[1], 0.5), 0.05, 20)] : DIMS[n.k].map((d, i) => clamp(fin(a[i], d), 0.001, 200));
    if (n.em) out.em = clamp(fin(n.em, 0), 0, 5);
    if (n.op != null) out.op = clamp(fin(n.op, 1), 0, 1);
    if (n.mt) out.mt = clamp(fin(n.mt, 0), 0, 1);
    if (n.bg) out.bg = color(n.bg, '');
    if (n.k === 'clay' && typeof n.dv === 'string' && n.dv.length <= 700 && /^[A-Za-z0-9_-]*$/.test(n.dv) && n.dv) out.dv = n.dv;
    if (n.k !== 'text' && n.k !== 'group' && typeof n.lk === 'string' && n.lk.length <= 12000 && /^(bumi|[kih][0-9a-f]{6}:\d{1,2}:[A-Za-z0-9_-]+(;[kih][0-9a-f]{6}:\d{1,2}:[A-Za-z0-9_-]+)*)$/.test(n.lk)) out.lk = n.lk;
    if (typeof n.n === 'string') out.n = n.n.slice(0, 40);
    if (n.h) out.h = 1;
    if (n.k === 'group') out.kids = (Array.isArray(n.kids) ? n.kids : []).map((k) => cleanNode(k, budget, depth + 1)).filter(Boolean);
    return out;
  }

  function clean(res) {
    if (!res || typeof res !== 'object') throw new Error('Hasil skrip tidak valid');
    const budget = { n: LIM.nodes }, models = Object.create(null);
    Object.keys(res.models || {}).slice(0, LIM.models).forEach((name) => {
      const src = res.models[name];
      const nodes = (src && Array.isArray(src.nodes) ? src.nodes : []).map((n) => cleanNode(n, budget, 0)).filter(Boolean);
      models[String(name).slice(0, 40)] = { nodes, count: nodeCount(nodes) };
    });
    let inst = 0;
    const rooms = (Array.isArray(res.rooms) && res.rooms.length ? res.rooms : [ROOM]).slice(0, LIM.rooms).map((r, i) => {
      r = r || {};
      const out = { n: String(r.n || 'Ruangan ' + (i + 1)).slice(0, 40), w: clamp(fin(r.w, ROOM.w), ROOM.min, ROOM.max), d: clamp(fin(r.d, ROOM.d), ROOM.min, ROOM.max), h: clamp(fin(r.h, ROOM.h), ROOM.minH, ROOM.maxH) };
      ['floor', 'wall', 'ceil'].forEach((k) => { const c = color(r[k], ''); if (c) out[k] = c; });
      return out;
    });
    const room = (v) => (Number.isInteger(v) && v >= 0 && v < rooms.length ? v : 0);
    const objs = (Array.isArray(res.objs) ? res.objs : []).slice(0, LIM.objects).map((o, i) => {
      if (!o || !models[o.m]) return null;
      inst += models[o.m].count;
      const r = { id: i, m: String(o.m).slice(0, 40), p: vec(o.p, 0, -500, 500), r: vec(o.r, 0, -100, 100), s: vec(o.s, 1, -200, 200), vis: o.vis ? 1 : 0, rm: room(o.rm) };
      if (o.cr != null) r.cr = room(o.cr);
      if (Array.isArray(o.pd)) r.pd = [clamp(fin(o.pd[0], 1), 0.1, 40), clamp(fin(o.pd[1], 1), 0.1, 40)];
      if (o.bh != null) r.bh = clamp(fin(o.bh, 2.5), 0, 50);
      if (o.f) r.f = 1;
      if (o.av && typeof o.av === 'object') r.av = avLook(o.av);
      if (Number.isInteger(o.ck) && o.ck >= -2) r.ck = o.ck;
      if (Array.isArray(o.fl)) {
        const n = Math.min(LIM.stations, Array.isArray(res.stations) ? res.stations.length : 0), st = (v) => (Number.isInteger(v) && v >= 0 && v < n ? v : -1);
        // langkah yang menunggu stasiun tak dikenal dibuang, bukan diubah jadi "diklik"
        r.fl = o.fl.slice(0, LIM.steps).filter((s) => s && (s.w === -1 || st(s.w) >= 0)).map((s) => {
          const out = { w: s.w, go: st(s.go), to: null, say: (Array.isArray(s.say) ? s.say : []).slice(0, LIM.pages).map((x) => String(x == null ? '' : x).slice(0, LIM.say)) };
          if (s.gr != null) out.gr = room(s.gr);
          if (Array.isArray(s.to)) {
            const named = s.to.length > 2, rm = named ? rooms[room(s.to[2])] : null, hw = rm ? rm.w / 2 : ROOM.max / 2, hd = rm ? rm.d / 2 : ROOM.max / 2;
            out.to = [clamp(fin(s.to[0], 0), -hw, hw), clamp(fin(s.to[1], 0), -hd, hd)];
            if (named) out.to.push(room(s.to[2]));
          }
          return out;
        });
        if (o.rp) r.rp = 1;
      }
      return r;
    });
    if (objs.includes(null)) throw new Error('Objek merujuk model yang tidak ada');
    if (inst > LIM.inst) throw new Error('Terlalu banyak bentuk setelah digandakan');
    const stations = (Array.isArray(res.stations) ? res.stations : []).slice(0, LIM.stations).map((s) => {
      const rm = room(s && s.rm), hw = rooms[rm].w / 2, hd = rooms[rm].d / 2;
      return { t: String((s && s.t) || '').slice(0, 80), x: clamp(fin(s && s.x, 0), -hw, hw), z: clamp(fin(s && s.z, 0), -hd, hd), rm, l: s && Array.isArray(s.l) ? vec(s.l, 0, -500, 500) : null, d: String((s && s.d) || '').slice(0, LIM.text) };
    });
    const tracks = (Array.isArray(res.tracks) ? res.tracks : []).slice(0, LIM.tracks).map((t) => {
      if (!t || !PROPS.includes(t.p) || !Number.isInteger(t.o) || t.o < 0 || t.o >= objs.length || !Array.isArray(t.k)) return null;
      const keys = t.k.slice(0, LIM.keys).map((q) => [clamp(fin(q && q[0], 0), 0, 3600), clamp(fin(q && q[1], 0), -1e4, 1e4)]).sort((a, b) => a[0] - b[0]);
      if (!keys.length) return null;
      return { o: t.o, n: typeof t.n === 'string' ? t.n.slice(0, 40) : null, p: t.p, k: keys, l: t.l === 1 || t.l === 2 ? t.l : 0, e: ['i', 'o', 'io'].includes(t.e) ? t.e : 'l', d: clamp(fin(t.d, 0), 0, 3600), a: Number.isInteger(t.a) && t.a >= 0 && t.a < stations.length ? t.a : -1 };
    }).filter(Boolean);
    const says = (Array.isArray(res.says) ? res.says : []).slice(0, LIM.says).map((q) => {
      if (!q || !Number.isInteger(q.o) || q.o < 0 || q.o >= objs.length) return null;
      const t = String(q.t == null ? '' : q.t).slice(0, LIM.say);
      return t ? { o: q.o, t, m: (Array.isArray(q.m) ? q.m : []).slice(0, LIM.pages - 1).map((x) => String(x == null ? '' : x).slice(0, LIM.say)), a: Number.isInteger(q.a) && q.a >= 0 && q.a < stations.length ? q.a : -1, d: clamp(fin(q.d, 0), 0, 3600), l: clamp(fin(q.l, 0), 0, 3600) } : null;
    }).filter(Boolean);
    const env = {};
    ['floor', 'wall', 'ceil'].forEach((k) => { const c = color(res.env && res.env[k], ''); if (c) env[k] = c; });
    const log = (Array.isArray(res.log) ? res.log : []).slice(0, LIM.log).map((l) => String(l).slice(0, 200));
    return { v: 1, env, rooms, models, objs, tracks, stations, says, log };
  }

  function compile(code) {
    return new Promise((resolve, reject) => {
      if (typeof Worker === 'undefined' || typeof Blob === 'undefined') { reject(new Error('Web Worker tidak tersedia, skrip tidak bisa dijalankan dengan aman')); return; }
      let w, url;
      try { url = URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' })); w = new Worker(url); } catch (e) { reject(new Error('Worker gagal dibuat: ' + e.message)); return; }
      let timer = 0;
      const done = (fn, v) => { clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url); fn(v); };
      timer = setTimeout(() => done(reject, new Error('Skrip berjalan terlalu lama (>' + LIM.time / 1000 + ' dtk). Ada perulangan tak berujung?')), LIM.time);
      w.onmessage = (ev) => {
        const d = ev.data;
        if (d && d.ok) { let r; try { r = clean(d.res); } catch (e) { done(reject, e); return; } done(resolve, r); } else done(reject, new Error((d && d.err) || 'Skrip gagal'));
      };
      w.onerror = (e) => done(reject, new Error((e && e.message) || 'Skrip gagal'));
      w.postMessage(code);
    });
  }

  // semua benda, ruangan, stasiun, dan alur pemandu contoh ada di tab Objek (kelasobj.demo), supaya bisa diklik & diubah
  const EXAMPLE = `// Skrip Utama: event untuk seluruh map. Tur tata surya; benda, ruangan, dan alur pemandu diubah lewat tab Objek.
suasana({ lantai: '#0f172a', dinding: '#1e1b4b' });
// cari('nama objek') mengambil benda yang dibuat di tab Objek
cari('Roket model').bicara('Aku dirakit dari berkas model "roket". Pilih aku di tab Objek untuk melihat skripnya!', { saat: 'Delapan Planet' });

//=== MODEL: roket
// satu berkas = satu model; bentuk bisa langsung dipanggil
silinder(0.35, 1.4, { y: 1.3, warna: 'putih', logam: 0.5 });
kerucut(0.35, 0.7, { y: 2.35, warna: 'merah' });
[-0.4, 0.4].forEach((x) => kotak(0.25, 0.5, 0.1, { x, y: 0.8, warna: 'merah' }));

//=== MODEL: astronot
kotak(0.75, 0.9, 0.45, { y: 1, warna: '#f8fafc' });
bola(0.34, { y: 1.75, warna: '#f8fafc' });
bola(0.24, { y: 1.75, z: 0.16, warna: '#fbbf24', logam: 0.9 });
[-0.2, 0.2].forEach((x) => silinder(0.13, 0.55, { x, y: 0.28, warna: '#cbd5e1' }));

//=== MODEL: teleskop
silinder(0.08, 1.2, { y: 0.6, warna: '#cbd5e1', logam: 0.8 });
silinder(0.22, 1.4, { y: 1.35, rx: -60, warna: '#f8fafc' });

//=== MODEL: saturnus
bola(0.65, { warna: '#fbbf24' });
donat(1, 0.08, { rx: 70, warna: '#92400e' });

//=== MODEL: uranus
bola(0.5, { warna: '#67e8f9' });
donat(0.75, 0.02, { warna: '#cbd5e1', logam: 0.9 });

//=== MODEL: komet
bola(0.3, { warna: '#f8fafc', terang: 1.5 });
kerucut(0.22, 1.2, { x: -0.8, rz: 90, warna: '#67e8f9', tembus: 0.5 });

//=== MODEL: satelit
kotak(0.4, 0.4, 0.4, { warna: '#cbd5e1', terang: 0.6 });
[-0.65, 0.65].forEach((x) => kotak(0.8, 0.3, 0.04, { x, warna: '#1d4ed8', logam: 0.6 }));

//=== MODEL: sabuk asteroid
// perulangan: 12 batu melingkar
const batu = ['#94a3b8', '#92400e', '#cbd5e1'];
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2, s = 0.18 + (i % 4) * 0.07;
  kotak(s, s, s, { x: Math.cos(a) * 3, y: 0.6 + (i % 3) * 0.4, z: Math.sin(a) * 3, ry: i * 40, warna: batu[i % 3] });
}
`;

  const HELP = `BERKAS (tab Skrip)
  Utama = event seluruh map: stasiun, ruangan, pemandu, taruh(), animasi, alur.
  + Model = satu berkas untuk satu model; nama berkas = nama model. Isinya langsung bentuk: kotak(1,1,1,{y:1}); grup({nama:'kepala'}, (g) => g.bola(.4));
  Pakai di Utama dengan taruh('nama', {...}) atau di tab Objek dengan jenis "Model".
RUANGAN (ruang terpisah di dalam satu studio; pemain hanya melihat ruangan tempatnya berada)
  ruangan('Lab', { lebar:20, panjang:16, tinggi:6, lantai, dinding, atap })   lebar/panjang ${ROOM.min}-${ROOM.max} m, tinggi ${ROOM.minH}-${ROOM.maxH} m. Ruangan pertama bernama 'Aula'.
  Taruh benda/stasiun di ruangan lain dengan opsi ruang:'Lab'. Memilih stasiun di ruangan lain otomatis memindahkan pemain ke sana.
  Pindah langsung: p.klik({ ruang:'Lab' })  /  langkah({ lompat:{ ruang:'Lab' } })  /  langkah({ pindah:{ ruang:'Lab' } })
  cari('nama') = ambil benda (termasuk dari tab Objek) untuk diberi event: cari('Pemandu 1').bicara('Halo')
BENTUK (pusat di x,y,z; opsi: x y z rx ry rz skala warna terang tembus logam nama)
  kotak(p,t,l,o)  bola(r,o)  tanah(r,{bentuk})  silinder(r,t,o)  kerucut(r,t,o)  donat(r,tebal,o)  bidang(p,t,o)  teks('isi',{ukuran})
  tanah = bola tanah liat yang dipahat di tab Objek (mode Pahat); hasil pahatan tersimpan di opsi bentuk.
  lukis = cat di permukaan (tab Objek, mode Lukis). Contoh siap pakai: bola(2, {warna:'#1d4ed8', lukis:'bumi'})
  Langsung ditaruh di studio & mengembalikan objek yang bisa dianimasikan. Opsi tambahan: padat:[p,l] (menghalangi jalan), tampil:false.
MODEL (gabungan bentuk, bisa dipakai berulang)
  model('robot', (m) => { m.kotak(1,1,1,{y:1}); m.grup({nama:'kepala',y:2}, (g) => g.bola(.4)); });
  const r = taruh('robot', { x:2, z:-5, ry:45, skala:1.5 });
  Di dalam model: m.kotak m.bola m.tanah m.silinder m.kerucut m.donat m.bidang m.teks m.grup. Beri nama untuk animasi per bagian: r.bagian('kepala')
ANIMASI (bisa dirantai)
  .putar(derajatPerDetik | {x,y,z})   .melayang(tinggi, detik)   .denyut(jumlah, detik)   .pindah({x,y,z}, detik)
  .anim('y', dari, ke, detik, opsi)   .kunci('x', [[0,0],[1,3],[2,0]], opsi)   .muncul(opsi)   .hilang(opsi)
  opsi: ulang:true | 'bolakbalik', ease:'masuk'|'keluar'|'halus', tunda:detik, saat:nomor/judul stasiun (mulai saat stasiun itu aktif)
  properti: x y z rx ry rz s sx sy sz vis
STASIUN (titik tujuan; aktif untuk pemain yang masuk atau memilihnya)
  stasiun('Judul', { x, z, lihat:[x,y,z], teks:'penjelasan' })   -> nomor stasiun (mulai 1)
PEMANDU (tokoh yang bisa bicara lewat gelembung ucapan)
  const p = pemandu({ x, z, skala, tinggi, hadap:false, karakter:{...}, model:'namaModelSendiri' })   (menghadap pemain secara default)
  Pemandu berwujud karakter pemain. karakter memakai kunci yang sama dengan Edit pemain: gender, hair, hairC, skin, outfit, top, pants, bottom, shoes, hatS, hatC, glassS, acc, back ... (paling mudah diatur lewat tab Objek)
  p.bicara('teks', { saat:nomor/judul stasiun, tunda:detik, lama:detik })   -> tampil saat stasiun aktif (tanpa saat = selalu). Objek apa pun juga punya .bicara().
  p.bicara(['halaman 1', 'halaman 2', 'halaman 3'], { saat:1 })   -> ucapan berhalaman: pemain KLIK objeknya untuk melanjutkan
  p.klik('berikut')  /  p.klik(3)  /  p.klik('Judul stasiun')   -> setelah ucapan habis, klik objek membuat pemain langsung lompat ke stasiun itu (klik(false) = mati)
ALUR EVENT (berurutan, progres & posisi berlaku per pemain saja; tidak memengaruhi pemain lain)
  p.langkah({ tunggu:'klik' | stasiun, pindah:stasiun | [x,z], bicara:'teks' | ['hal 1','hal 2'], lompat:stasiun }).ulangi()
  tunggu 'klik' (default) = saat objek diklik; tunggu stasiun = saat pemain masuk stasiun itu, pesannya hanya terlihat di sana.
  pindah = objek teleport (stasiun = berdiri di depan pemain); lompat = pemain dipindah (hanya langkah 'klik'). ulangi() = kembali ke langkah pertama.
LAIN-LAIN
  suasana({ lantai, dinding, atap })  cetak(...)  acak(benih)()  WARNA  Math
  Warna: merah biru hijau kuning oranye ungu pink putih hitam abu coklat cyan emas perak, atau '#rrggbb'.
  Batas: ${LIM.objects} objek, ${LIM.nodes} bentuk, ${LIM.stations} stasiun, ${LIM.rooms} ruangan, ${LIM.code} karakter untuk semua berkas. Skrip berhenti bila >${LIM.time / 1000} dtk.`;

  const api = { LIM, HALL, ROOM, PROPS, split, join, factory, workerSource, clean, compile, run: (code) => clean(factory(LIM, split, ROOM).run(code)), EXAMPLE, HELP };
  if (typeof window !== 'undefined') window.DDKelasDSL = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

/* Samakan tampilan rumah host di layar tamu: perabot, ruangan, wallpaper, lantai, neon, foto.
   Dikirim lewat relay `rtc` yang opaque (data ≤4 KB), dipotong-potong. */
(() => {
  const CHUNK = 2500, MAXN = 3000;
  const M = () => window.DDMulti;
  const sent = new Map(); // id tamu -> { a, b } isi terakhir yang dikirim
  const buf = new Map(), applied = {};
  let queue = [], me = null, seq = 0;

  const role = () => { const x = M(), R = x && x.room; return R && R.kind === 'house' && x.status === 'online' ? (R.own ? 'host' : 'guest') : ''; };

  function parts() {
    const V = window.DDRoom && window.DDRoom.visit, v = V && V.data(), D = window.DDDecor && window.DDDecor.data();
    if (!v || !D) return null;
    const a = { layout: v.layout, house: v.house, h: D.h, sign: D.sign };
    // isi mangkuk berubah terus: jangan dianggap perubahan tata letak
    return { a: [a, JSON.stringify(a, (k, x) => (k === 'f' ? undefined : x))], b: [{ room: D.room, photos: D.photos }] };
  }

  function tick() {
    if (role() !== 'host') { sent.clear(); queue = []; return; }
    const ids = M().players.map((p) => p.id).filter((id) => id !== me);
    [...sent.keys()].forEach((id) => { if (!ids.includes(id)) sent.delete(id); });
    queue = queue.filter((q) => ids.includes(q.to));
    const P = ids.length && parts();
    if (!P) return;
    for (const k of ['a', 'b']) {
      const json = JSON.stringify(P[k][0]), key = P[k][1] || json, n = Math.ceil(json.length / CHUNK);
      if (n > MAXN) continue;
      for (const to of ids) {
        const s = sent.get(to) || {}; sent.set(to, s);
        if (s[k] === key) continue;
        s[k] = key;
        const id = ++seq;
        queue = queue.filter((q) => q.to !== to || q.data.k !== k);
        const add = [];
        for (let i = 0; i < n; i++) add.push({ to, data: { home: 1, k, id, i, n, s: json.slice(i * CHUNK, (i + 1) * CHUNK) } });
        // perabot didahulukan agar tidak menunggu foto yang besar
        queue = k === 'a' ? [...add, ...queue] : [...queue, ...add];
      }
    }
  }

  // 25 pesan/dtk: di bawah batas rtc server (60/dtk)
  setInterval(() => { const q = queue.shift(); if (q && role() === 'host') M().send({ t: 'rtc', to: q.to, kind: 'ice', data: q.data }); }, 40);
  setInterval(tick, 1000);

  function apply(k, json) {
    const v = JSON.parse(json), D = window.DDDecor, V = window.DDRoom && window.DDRoom.visit;
    if (!D || !V) return;
    const key = k === 'a' ? JSON.stringify(v, (n, x) => (n === 'f' ? undefined : x)) : json;
    if (applied[k] === key) return;
    if (k === 'a') { D.apply({ h: v.h, sign: v.sign }); V.update(v.layout, v.house); } else D.apply({ room: v.room, photos: v.photos });
    applied[k] = key;
    M().log('ok', k === 'a' ? 'Rumah host diterapkan (perabot & ruangan)' : 'Rumah host diterapkan (wallpaper, lantai, foto)');
  }

  window.DDHomeSync = {
    rtc(msg) {
      const d = msg.data;
      if (role() !== 'guest' || !(d.k === 'a' || d.k === 'b') || !(d.n > 0 && d.n <= MAXN) || !(d.i >= 0 && d.i < d.n) || typeof d.s !== 'string') return;
      let b = buf.get(d.k);
      if (!b || b.id !== d.id || b.from !== msg.from) { b = { id: d.id, from: msg.from, got: 0, s: new Array(d.n) }; buf.set(d.k, b); }
      if (b.s[d.i] === undefined) { b.s[d.i] = d.s; b.got++; }
      if (b.got < b.s.length) return;
      buf.delete(d.k);
      try { apply(d.k, b.s.join('')); } catch (e) { M().log('warn', 'Rumah host gagal diterapkan: ' + e.message); }
    },
    // masuk rumah/room lain: buang kiriman lama dan kembalikan dekorasi sendiri
    joined(myId) { me = myId; sent.clear(); queue = []; buf.clear(); delete applied.a; delete applied.b; if (window.DDDecor) window.DDDecor.restore(); },
    add(id) { sent.delete(id); },
  };
})();

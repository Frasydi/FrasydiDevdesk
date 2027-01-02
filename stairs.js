/* Tangga dalam ruangan: 20 model (lurus, bentuk U, spiral) yang naik menembus plafon ke lantai atas.
   Bagian atas murni geometri/data (dites di tests/stairs.test.js), pembangun model 3D ada di bawahnya.
   Koordinat lokal tangga: u sepanjang dinding dari ujung bawah tangga, d = jarak ke dalam ruangan dari dinding. */
(() => {
  const SIDES = ['n', 's', 'w', 'e'];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const MAX_RISER = 0.22, DECK = 0.29; // tebal plafon + lantai atas (sama dengan build.js)

  const WD = { oak: 0xb98a5a, walnut: 0x5b3a26, pine: 0xd8b98a, white: 0xeeeeea, black: 0x23262f, grey: 0x8a8f99, teak: 0x9a6b3f, ash: 0xcfc4ad, concrete: 0xa9adb3, copper: 0xb8713f, glass: 0x9ad4ff };
  // body: open (papan + balok samping), closed (anak tangga penuh), float (menempel di dinding), glass
  // rail: bar (tiang + pegangan), bal (teralis rapat), glass (panel kaca), cable (kabel baja)
  const V = (kind, body, c, sc, rail, rc, extra) => ({ kind, body, c, sc, rail, rc, tread: 0.24, w: 1, R: 1.15, ...extra });
  const DATA = [
    ['Lurus kayu terbuka', V('lurus', 'open', WD.oak, WD.black, 'bar', WD.black)],
    ['Lurus kayu tertutup', V('lurus', 'closed', WD.walnut, WD.walnut, 'bal', WD.walnut)],
    ['Lurus putih minimalis', V('lurus', 'closed', WD.white, WD.white, 'glass', WD.grey)],
    ['Lurus beton', V('lurus', 'closed', WD.grey, WD.concrete, 'bar', WD.grey, { tread: 0.26 })],
    ['Lurus besi industri', V('lurus', 'open', WD.grey, WD.black, 'bar', WD.black, { tread: 0.26 })],
    ['Lurus kayu apung', V('lurus', 'float', WD.ash, WD.ash, 'cable', WD.grey)],
    ['Lurus curam hemat tempat', V('lurus', 'open', WD.pine, WD.teak, 'bar', WD.teak, { tread: 0.2 })],
    ['Lurus landai lebar', V('lurus', 'closed', WD.teak, WD.teak, 'bal', WD.teak, { tread: 0.3, w: 1.4 })],
    ['Lurus kaca', V('lurus', 'glass', WD.glass, WD.grey, 'cable', WD.grey)],
    ['Bentuk U kayu terbuka', V('u', 'open', WD.oak, WD.black, 'bar', WD.black)],
    ['Bentuk U kayu tertutup', V('u', 'closed', WD.walnut, WD.walnut, 'bal', WD.walnut)],
    ['Bentuk U putih', V('u', 'closed', WD.white, WD.white, 'glass', WD.grey)],
    ['Bentuk U beton', V('u', 'closed', WD.grey, WD.concrete, 'bar', WD.grey, { tread: 0.26 })],
    ['Bentuk U besi industri', V('u', 'open', WD.grey, WD.black, 'bar', WD.black, { tread: 0.26 })],
    ['Bentuk U kayu apung', V('u', 'float', WD.ash, WD.ash, 'cable', WD.grey)],
    ['Spiral besi hitam', V('spiral', 'open', WD.black, WD.black, 'bar', WD.black)],
    ['Spiral kayu', V('spiral', 'open', WD.oak, WD.walnut, 'bar', WD.walnut)],
    ['Spiral putih', V('spiral', 'closed', WD.white, WD.white, 'cable', WD.grey)],
    ['Spiral kaca', V('spiral', 'glass', WD.glass, WD.grey, 'cable', WD.grey)],
    ['Spiral tembaga', V('spiral', 'open', WD.copper, WD.copper, 'bar', WD.copper)],
  ];
  const VARIANTS = DATA.map(([name, p]) => ({ name, ...p }));
  const TURNS = 0.75, LAND = 1, GAP = 0.1;

  const wallOf = (r, s) => s === 'n' ? { ax: 'z', v: r.z0, lo: r.x0, hi: r.x1 } : s === 's' ? { ax: 'z', v: r.z1, lo: r.x0, hi: r.x1 }
    : s === 'w' ? { ax: 'x', v: r.x0, lo: r.z0, hi: r.z1 } : { ax: 'x', v: r.x1, lo: r.z0, hi: r.z1 };
  // sudut awal (u = 0) dan putaran model: lokal x = u sepanjang dinding, lokal z = ke dalam ruangan
  const ORIGIN = { n: (r, at) => ({ x: r.x0 + at, z: r.z0, phi: 0 }), s: (r, at) => ({ x: r.x1 - at, z: r.z1, phi: Math.PI }), w: (r, at) => ({ x: r.x0, z: r.z1 - at, phi: Math.PI / 2 }), e: (r, at) => ({ x: r.x1, z: r.z0 + at, phi: -Math.PI / 2 }) };

  const cache = new WeakMap();
  // ist = anggota r.istairs (ruangan boleh punya beberapa) = { x, z (titik tengah), rot (kelipatan 90°), v (0..19) }; diletakkan bebas seperti furnitur
  function spec(r, ist) {
    const key = [r.x0, r.x1, r.z0, r.z1, r.h, r.y0 || 0, ist.x, ist.z, ist.rot, ist.v].join();
    const hit = cache.get(ist); if (hit && hit.key === key) return hit.S;
    const P = VARIANTS[ist.v], rise = r.h + DECK, n = Math.max(1, Math.ceil(rise / MAX_RISER - 1e-9)), riser = rise / n, w = P.w, tread = P.tread;
    const S = { ...P, v: ist.v, rot: ist.rot, n, riser, rise, base: r.y0 || 0, top: (r.y0 || 0) + rise };
    if (P.kind === 'lurus') { S.L = n * tread; S.Wd = w; }
    else if (P.kind === 'u') { S.n1 = Math.ceil(n / 2); S.n2 = n - S.n1; S.a = S.n1 * tread; S.tl = S.n1 / n; S.L = S.a + LAND; S.Wd = 2 * w + GAP; }
    else { S.L = S.Wd = 2 * P.R; }
    S.phi = ist.rot; S.cos = Math.cos(S.phi); S.sin = Math.sin(S.phi);
    S.O = { x: ist.x - (S.L / 2) * S.cos - (S.Wd / 2) * S.sin, z: ist.z + (S.L / 2) * S.sin - (S.Wd / 2) * S.cos };
    const c = [[0, 0], [S.L, 0], [0, S.Wd], [S.L, S.Wd]].map(([u, d]) => toWorld(S, u, d));
    S.hole = { x0: Math.min(...c.map((q) => q.x)), x1: Math.max(...c.map((q) => q.x)), z0: Math.min(...c.map((q) => q.z)), z1: Math.max(...c.map((q) => q.z)) };
    cache.set(ist, { key, S });
    return S;
  }
  const toWorld = (S, u, d) => ({ x: S.O.x + u * S.cos + d * S.sin, z: S.O.z - u * S.sin + d * S.cos });
  const toLocal = (S, x, z) => ({ u: (x - S.O.x) * S.cos - (z - S.O.z) * S.sin, d: (x - S.O.x) * S.sin + (z - S.O.z) * S.cos });
  const inFp = (S, l) => l.u >= 0 && l.u <= S.L && l.d >= 0 && l.d <= S.Wd;
  const mod2pi = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  // kemajuan 0..1 di atas anak tangga yang bisa diinjak pada titik lokal l, null bila bukan anak tangga
  function prog(S, l) {
    const { u, d } = l;
    if (S.kind === 'lurus') return u >= 0 && u <= S.L && d >= 0.02 && d <= S.Wd - 0.02 ? clamp(u / S.L, 0, 1) : null;
    if (S.kind === 'u') {
      const w = S.w;
      if (u < 0 || u > S.L || d < 0.02 || d > S.Wd - 0.02) return null;
      if (u >= S.a) return S.tl;
      if (d <= w - 0.02) return S.tl * (u / S.a);
      if (d >= w + GAP + 0.02) return S.n2 ? S.tl + (1 - S.tl) * clamp((S.a - u) / (S.n2 * S.tread), 0, 1) : 1;
      return null;
    }
    const dx = u - S.R, dz = d - S.R, rho = Math.hypot(dx, dz);
    if (rho < 0.3 || rho > S.R + 0.15) return null;
    const raw = mod2pi(Math.atan2(dz, dx) - Math.PI) / (2 * Math.PI);
    return raw > TURNS ? null : raw / TURNS;
  }
  // titik tengah jalur naik (lokal) dari pintu masuk di bawah sampai pintu keluar di atas, untuk pengujian dan pemandu
  function path(S) {
    const pts = [], seg = (a, b) => { const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1)); for (let i = 1; i <= k; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]); };
    if (S.kind === 'lurus') { pts.push([-0.5, S.w / 2]); seg([-0.5, S.w / 2], [S.L + 0.5, S.w / 2]); }
    else if (S.kind === 'u') {
      const d1 = S.w / 2, d2 = S.w + GAP + S.w / 2;
      pts.push([-0.5, d1]); seg([-0.5, d1], [S.a + LAND / 2, d1]); seg([S.a + LAND / 2, d1], [S.a + LAND / 2, d2]); seg([S.a + LAND / 2, d2], [-0.5, d2]);
    } else {
      const R = S.R, rho = 0.8, at = (th) => [R + rho * Math.cos(th), R + rho * Math.sin(th)];
      pts.push([-0.5, R]); seg([-0.5, R], at(Math.PI));
      const k = 60; for (let i = 1; i <= k; i++) pts.push(at(Math.PI + (i / k) * TURNS * 2 * Math.PI));
      seg(at(Math.PI + TURNS * 2 * Math.PI), [R + 0.4, S.Wd + 0.5]);
    }
    return pts;
  }

  // sisa persegi R setelah lubang H dibuang: daftar persegi (tanpa yang kosong)
  function around(R, H) {
    const out = [], add = (x0, x1, z0, z1) => { if (x1 - x0 > 0.001 && z1 - z0 > 0.001) out.push({ x0, x1, z0, z1 }); };
    const h = { x0: clamp(H.x0, R.x0, R.x1), x1: clamp(H.x1, R.x0, R.x1), z0: clamp(H.z0, R.z0, R.z1), z1: clamp(H.z1, R.z0, R.z1) };
    add(R.x0, h.x0, R.z0, R.z1); add(h.x1, R.x1, R.z0, R.z1); add(h.x0, h.x1, R.z0, h.z0); add(h.x0, h.x1, h.z1, R.z1);
    return out;
  }

  const holesOf = (r) => (r.istairs || []).map((ist) => spec(r, ist).hole);
  // sisa persegi R setelah semua lubang H dibuang
  const aroundAll = (R, Hs) => Hs.reduce((rects, H) => rects.flatMap((q) => around(q, H)), [R]);
  const QUARTER = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const turn = (rot) => QUARTER[(((Math.round(rot / (Math.PI / 2)) % 4) + 4) % 4)];
  const dims = (r, v) => spec(r, { x: 0, z: 0, rot: 0, v });
  // tangga yang menempel dinding `side` sejauh `at` dari sudut, dalam bentuk titik tengah + putaran
  function fromSide(r, side, at, v) {
    const S = dims(r, v), o = ORIGIN[side](r, at), c = Math.cos(o.phi), s = Math.sin(o.phi);
    return { x: o.x + (S.L / 2) * c + (S.Wd / 2) * s, z: o.z - (S.L / 2) * s + (S.Wd / 2) * c, rot: turn(o.phi), v };
  }
  // titik tengah digeser agar seluruh tangga berada di dalam ruangan (sisa `m` dari dinding)
  function fit(r, ist, m = 0.1) {
    const H = spec(r, { ...ist, x: 0, z: 0 }).hole, hx = (H.x1 - H.x0) / 2, hz = (H.z1 - H.z0) / 2, mid = (v, a, b) => (a > b ? (a + b) / 2 : clamp(v, a, b));
    return { ...ist, x: mid(ist.x, r.x0 + m + hx, r.x1 - m - hx), z: mid(ist.z, r.z0 + m + hz, r.z1 - m - hz) };
  }
  // tempat tangga: dinding, jarak dari sudut, menghindari pintu/jendela dan persegi `avoid`; null bila tidak muat
  function pick(r, v, holes = {}, avoid = []) {
    const P = VARIANTS[v]; if (!P) return null;
    const probe = dims(r, v), pad = P.kind === 'lurus' ? 0.7 : 0.4;
    for (const side of ['e', 'w', 's', 'n']) {
      const W = wallOf(r, side), len = W.hi - W.lo, depth = W.ax === 'z' ? r.z1 - r.z0 : r.x1 - r.x0;
      if (depth < probe.Wd + (P.kind === 'spiral' ? 1.2 : 0.9)) continue;
      for (let at = 0.8; at + probe.L + pad <= len + 1e-6; at += 0.5) {
        const ist = fromSide(r, side, at, v), S = spec(r, ist), ax = W.ax === 'z' ? [S.hole.x0, S.hole.x1] : [S.hole.z0, S.hole.z1];
        if ((holes[r.id + side] || []).some((h) => h.a < ax[1] + 0.6 && h.b > ax[0] - 0.6)) continue;
        if (avoid.some((q) => S.hole.x0 < q.x1 + 0.8 && S.hole.x1 > q.x0 - 0.8 && S.hole.z0 < q.z1 + 0.8 && S.hole.z1 > q.z0 - 0.8)) continue;
        return ist;
      }
    }
    return null;
  }
  // data dari simpanan/teman: {x,z,rot,v}; format lama {side,at,v} diubah memakai ruangan r
  function clean(o, r) {
    if (!o || typeof o !== 'object' || !Number.isInteger(o.v) || o.v < 0 || o.v >= VARIANTS.length) return null;
    if (Number.isFinite(o.x) && Number.isFinite(o.z) && Number.isFinite(o.rot)) return { x: clamp(o.x, -1000, 1000), z: clamp(o.z, -1000, 1000), rot: turn(o.rot), v: o.v };
    if (r && SIDES.includes(o.side) && Number.isFinite(o.at)) return fromSide(r, o.side, clamp(o.at, 0, 60), o.v);
    return null;
  }
  const MAX_PER_ROOM = 6;
  const cleanList = (a, r) => (Array.isArray(a) ? a : a ? [a] : []).map((o) => clean(o, r)).filter(Boolean).slice(0, MAX_PER_ROOM);

  const pure = { VARIANTS, SIDES, spec, toWorld, toLocal, inFp, prog, path, around, aroundAll, holesOf, fit, turn, pick, clean, cleanList, fromSide, MAX_PER_ROOM, DECK };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }
  window.DDStairs = pure;

  /* ---------- model 3D ---------- */
  const mats = new Map();
  function build(T, r, ist) {
    const S = spec(r, ist), g = new T.Group();
    g.position.set(S.O.x, 0, S.O.z); g.rotation.y = S.phi;
    const mat = (c, o) => { const k = c + JSON.stringify(o || {}); if (!mats.has(k)) mats.set(k, new T.MeshStandardMaterial({ color: c, roughness: 0.6, ...o })); return mats.get(k); };
    const wood = mat(S.c, S.body === 'glass' ? { transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.3 } : S.c === WD.grey || S.c === WD.copper || S.c === WD.black ? { metalness: 0.6, roughness: 0.4 } : {});
    const side = mat(S.sc, S.sc === WD.grey || S.sc === WD.black || S.sc === WD.copper ? { metalness: 0.6, roughness: 0.4 } : {});
    const rcol = mat(S.rc, S.rc === WD.grey || S.rc === WD.black || S.rc === WD.copper ? { metalness: 0.7, roughness: 0.3 } : {});
    const glass = mat(WD.glass, { transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.3, side: T.DoubleSide, depthWrite: false });
    const put = (o) => { o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const box = (u0, u1, y0, y1, d0, d1, m) => { const o = new T.Mesh(new T.BoxGeometry(u1 - u0, y1 - y0, d1 - d0), m); o.position.set((u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2); return put(o); };
    // balok tipis dari titik a ke b (u, y, d)
    const seg = (a, b, tw, th, m) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
      const o = new T.Mesh(new T.BoxGeometry(tw, th, len), m);
      o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      o.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ'); return put(o);
    };
    const H = 0.92;
    const rail = (a, b) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (len < 0.05) return;
      const at = (k, up) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + up, a[2] + (b[2] - a[2]) * k];
      seg(at(0, H), at(1, H), 0.05, 0.05, rcol);
      const post = (k, thick) => { const p = at(k, 0); box(p[0] - thick / 2, p[0] + thick / 2, p[1], p[1] + H, p[2] - thick / 2, p[2] + thick / 2, rcol); };
      if (S.rail === 'glass') { seg(at(0, 0.05 + 0.4), at(1, 0.05 + 0.4), 0.02, 0.8, glass); post(0, 0.05); post(1, 0.05); return; }
      const count = Math.max(1, Math.round(len / (S.rail === 'bal' ? 0.13 : 0.9)));
      for (let i = 0; i <= count; i++) post(i / count, S.rail === 'bal' ? 0.025 : 0.05);
      if (S.rail === 'cable') [0.3, 0.6].forEach((h) => seg(at(0, h), at(1, h), 0.012, 0.012, rcol));
    };
    // satu anak tangga: dari u0 ke u1, bagian d0..d1, permukaan di ketinggian yt
    const tread = (u0, u1, yt, d0, d1) => {
      if (S.body === 'closed') { box(u0, u1, 0, yt - 0.04, d0, d1, side); box(u0 - 0.02, u1 + 0.02, yt - 0.04, yt, d0, d1, wood); }
      else if (S.body === 'float') box(u0, u1 + 0.02, yt - 0.07, yt, d0, d1, wood);
      else box(u0, u1 + 0.03, yt - 0.05, yt, d0, d1, wood);
    };
    const { n, riser, rise, w } = S;
    const flat = (u0, d0, u1, d1) => rail([u0, rise, d0], [u1, rise, d1]);
    if (S.kind === 'lurus') {
      for (let i = 0; i < n; i++) tread(i * S.tread, (i + 1) * S.tread, (i + 1) * riser, 0, w);
      if (S.body === 'open' || S.body === 'glass') [0.03, w - 0.03].forEach((d) => seg([0, 0, d], [S.L, rise - 0.08, d], 0.05, 0.22, side));
      rail([0, 0, w - 0.04], [S.L, rise, w - 0.04]);
      flat(0, 0, 0, w); flat(0, w, S.L, w);
    } else if (S.kind === 'u') {
      const { a, n1, n2, L, Wd } = S, y1 = n1 * riser, d2 = w + GAP;
      for (let i = 0; i < n1; i++) tread(i * S.tread, (i + 1) * S.tread, (i + 1) * riser, 0, w);
      for (let j = 0; j < n2; j++) tread(a - (j + 1) * S.tread, a - j * S.tread, (n1 + j + 1) * riser, d2, Wd);
      const end = a - n2 * S.tread; if (end > 0.02) box(0, end, rise - 0.05, rise, d2, Wd, wood);
      box(a, L, y1 - 0.08, y1, 0, Wd, wood); box(a, a + 0.08, 0, y1 - 0.08, 0, Wd, side);
      if (S.body === 'open' || S.body === 'glass') {
        [0.03, w - 0.03].forEach((d) => seg([0, 0, d], [a, y1 - 0.08, d], 0.05, 0.22, side));
        [d2 + 0.03, Wd - 0.03].forEach((d) => seg([a, y1 - 0.08, d], [end, rise - 0.08, d], 0.05, 0.22, side));
      }
      rail([0, 0, w - 0.04], [a, y1, w - 0.04]); rail([a, y1, Wd - 0.04], [end, rise, Wd - 0.04]); rail([a, y1, d2 + 0.04], [end, rise, d2 + 0.04]);
      rail([L - 0.04, y1, 0], [L - 0.04, y1, Wd]);
      flat(0, 0, 0, w + GAP / 2); flat(0, Wd, L, Wd); flat(L, 0, L, Wd);
    } else {
      const R = S.R, cx = R, cz = R, step = (TURNS * 2 * Math.PI) / n;
      const col = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, rise + 0.95, 12), side); col.position.set(cx, (rise + 0.95) / 2, cz); put(col);
      for (let i = 0; i < n; i++) {
        const a1 = Math.PI + i * step, a2 = a1 + step + 0.02, yt = (i + 1) * riser, h = S.body === 'closed' ? yt : S.body === 'float' ? 0.07 : 0.05;
        const geo = new T.CylinderGeometry(R, R, h, 6, 1, false, Math.PI / 2 - a2, a2 - a1);
        const o = new T.Mesh(geo, wood); o.position.set(cx, yt - h / 2, cz); put(o);
      }
      const ring = (i, up) => { const th = Math.PI + i * step; return [cx + (R - 0.05) * Math.cos(th), (i + 1) * riser + up, cz + (R - 0.05) * Math.sin(th)]; };
      for (let i = 0; i < n; i++) rail(ring(i, 0), ring(i + 1, 0));
      flat(0, 0, 0, S.Wd); flat(S.Wd, 0, S.Wd, S.Wd); flat(0, S.Wd, R, S.Wd);
    }
    return g;
  }
  pure.build = build;
})();

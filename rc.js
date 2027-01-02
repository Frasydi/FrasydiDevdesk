/* Balapan RC di halaman: arenanya dibangun sendiri dari sudut pandang orang pertama,
   lalu dibalap lawan komputer dan tamu. Kursi & jaringannya menumpang kerangka party.js. */
(() => {
  const P = typeof window === 'undefined' ? require('./party.js') : window.DDParty;
  const Weapons = (typeof window !== 'undefined' && window.DDWeapons) || require('./rcweapons.js');
  const Fx = (typeof window !== 'undefined' && window.DDRcFx) || null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = Number.isFinite;
  const mod = (v, n) => ((v % n) + n) % n;

  const W = 0.7, LAPS = 3, MAXLAPS = 10, MINPTS = 4, MAXPTS = 80, SPACING = 0.12, AIR = 0.55, MAXH = 1.5, HSTEP = 0.25;
  // celah lompat: setengah panjang bawaan dan terbesar (sampel), lama jatuh, dan jarak ancang-ancang
  const GAP = 2, GAPMAX = 6, FALL = 0.9, RUNUP = 10;
  // celah makin lebar, laju minimum untuk menyeberang makin tinggi (tetap bisa tanpa turbo)
  const jumpSpeed = (half) => 1.1 + 0.15 * half;
  const gapLength = (half) => (2 * half * SPACING).toFixed(2).replace('.', ',') + ' m';
  const WIDTHS = [W, 1.1, 0.55], WIDTHNAMES = ['normal', 'lebar', 'sempit'];
  // jalur cabang: jumlah maksimal, titik maksimal per cabang, dan panjang jalan utama minimal yang dilewatinya (sampel)
  const MAXROADS = 4, MAXBRANCH = 20, MINSPAN = 8, FORK = 11; // FORK = nomor alat cabang di katalog, sesudah semua PIECES
  const SLOPE = 0.35; // tanjakan paling curam di cabang (naik per meter)
  // potongan arena: [kunci data, nama, jumlah maksimal]; urutannya = tombol 1..9, 0
  const PIECES = [['pts', 'Titik lintasan', MAXPTS], ['cones', 'Kerucut', 60], ['boosts', 'Turbo', 20], ['ramps', 'Ramp loncat', 12], ['walls', 'Tembok', 40],
    ['oils', 'Tumpahan oli', 20], ['muds', 'Lumpur', 20], ['bumpers', 'Bumper', 30], ['spinners', 'Palang putar', 10], ['boxes', 'Kotak senjata', 16], ['gaps', 'Celah lompat', 6]];
  const ITEMS = Weapons.LIST;
  const MAXSHOTS = 12, MAXDROPS = 16, WALL = 0.5, BAR = 0.62;

  /* ---------- lintasan ---------- */
  function cleanTrack(c) {
    const list = (a, max) => (Array.isArray(a) ? a : []).slice(0, max)
      .filter((q) => Array.isArray(q) && num(q[0]) && num(q[1]) && Math.abs(q[0]) <= 40 && Math.abs(q[1]) <= 40);
    if (!c || typeof c !== 'object') return null;
    const out = { width: WIDTHS.includes(c.width) ? c.width : W, laps: Number.isInteger(c.laps) && c.laps >= 1 && c.laps <= MAXLAPS ? c.laps : LAPS, sprint: c.sprint === true };
    PIECES.forEach(([key, , max]) => {
      out[key] = list(c[key], max).map((q) => (key === 'walls' ? [q[0], q[1], num(q[2]) ? q[2] : 0] : key === 'pts' ? withH(q, num(q[2]) ? q[2] : 0)
        : key === 'gaps' ? [q[0], q[1], Number.isInteger(q[2]) ? clamp(q[2], 1, GAPMAX) : GAP] : [q[0], q[1]]));
    });
    out.roads = (Array.isArray(c.roads) ? c.roads : []).slice(0, MAXROADS).map((r) => ({
      pts: list(r && r.pts, MAXBRANCH).map((q) => withH(q, num(q[2]) ? q[2] : 0)), width: r && WIDTHS.includes(r.width) ? r.width : W,
    })).filter((r) => r.pts.length >= 3);
    return out.pts.length < MINPTS ? null : out;
  }
  // titik lintasan [x, z] di tanah, [x, z, tinggi] bila melayang, [x, z, tinggi, lebar] bila ruas sesudahnya punya lebar sendiri
  const withH = (q, h) => { const v = clamp(h, 0, MAXH); return WIDTHS.includes(q[3]) ? [q[0], q[1], v, q[3]] : v ? [q[0], q[1], v] : [q[0], q[1]]; };
  // lebar jalan di satu sampel lintasan [x, z, tinggi, lebar, ruas]
  const widthAt = (q, fallback) => (q && q[3]) || fallback;
  // apakah (x, z) berada di atas jalan ini
  const within = (path, x, z, width, slack = 0) => { const q = nearest(path, x, z); return q.d <= widthAt(path[q.i], width) / 2 + slack; };
  // nomor sampel: lintasan tertutup (sirkuit) melingkar, lintasan terbuka (sprint) mentok di ujung
  const idx = (i, n, open) => (open ? clamp(i, 0, n - 1) : mod(i, n));
  // sampel ulang kurva agar berjarak rata
  function resample(list, open) {
    const n = list.length, segs = open ? n - 1 : n;
    const lens = Array.from({ length: segs }, (_, i) => Math.hypot(list[(i + 1) % n][0] - list[i][0], list[(i + 1) % n][1] - list[i][1]));
    const total = lens.reduce((sum, v) => sum + v, 0), count = Math.max(3, Math.round(total / SPACING)), out = [];
    for (let k = 0, i = 0, done = 0; k < count + (open ? 1 : 0); k++) {
      const s = (k * total) / count;
      while (i < segs - 1 && done + lens[i] < s) done += lens[i++];
      const a = list[i], b = list[(i + 1) % n], f = lens[i] ? (s - done) / lens[i] : 0;
      // elemen ke-4 = nomor ruas, tidak diinterpolasi
      out.push(a.map((v, j) => (j === 4 ? v : v + (b[j] - v) * f)));
    }
    return out;
  }
  // bulatkan belokan yang lebih tajam daripada jari-jari minimum, supaya jalannya tidak terlipat
  function round(list, open) {
    let path = list;
    for (let pass = 0; pass < 400; pass++) {
      const n = path.length;
      let sharp = 0;
      for (let i = open ? 1 : 0; i < (open ? n - 1 : n); i++) {
        const a = path[mod(i - 1, n)], b = path[i], c = path[(i + 1) % n];
        const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
        const ds = (Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2;
        if (Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) <= ds / (b[3] * 0.65) + 1e-3) continue;
        sharp++;
        for (const j of [0, 1]) b[j] += ((a[j] + c[j]) / 2 - b[j]) * 0.6;
      }
      if (!sharp) return pass ? resample(path, open) : path;
      if (pass % 20 === 19) path = resample(path, open);
    }
    return resample(path, open);
  }
  // kurva Catmull-Rom sentripetal (tidak membentuk simpul) lewat semua titik, disampel [x, z, tinggi]
  function pathOf(pts, width = W, open = false) {
    const n = pts.length, out = [];
    const gap = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
    // di ujung lintasan terbuka, titik bayangan dibuat dengan mencerminkan tetangganya
    const mirror = (p, q) => [2 * p[0] - q[0], 2 * p[1] - q[1]];
    // tinggi memakai kurva monoton: tanjakan beruntun menyambung tanpa mendatar di tiap titik, dan tidak melampaui titiknya
    const hAt = (i) => pts[open ? clamp(i, 0, n - 1) : mod(i, n)][2] || 0;
    const span = (i) => { const p = pts[open ? clamp(i, 0, n - 1) : mod(i, n)], q = pts[open ? clamp(i + 1, 0, n - 1) : mod(i + 1, n)]; return Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-3; };
    const slope = (i) => {
      if (open && (i <= 0 || i >= n - 1)) return 0;
      const s0 = (hAt(i) - hAt(i - 1)) / span(i - 1), s1 = (hAt(i + 1) - hAt(i)) / span(i);
      return s0 * s1 > 0 ? (2 * s0 * s1) / (s0 + s1) : 0;
    };
    for (let i = 0; i < (open ? n - 1 : n); i++) {
      const b = pts[i], c = pts[mod(i + 1, n)];
      const a = open && i === 0 ? mirror(b, c) : pts[mod(i - 1, n)], d = open && i + 2 >= n ? mirror(c, b) : pts[mod(i + 2, n)];
      const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d);
      const steps = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / SPACING)), h0 = b[2] || 0, h1 = c[2] || 0;
      const m0 = slope(i) * span(i), m1 = slope(i + 1) * span(i);
      for (let s = 0; s < steps; s++) {
        const u = s / steps, t = t1 + (t2 - t1) * u;
        const mix = (p, q, from, to) => p + (q - p) * ((t - from) / (to - from));
        const [x, z] = [0, 1].map((k) => {
          const a1 = mix(a[k], b[k], 0, t1), a2 = mix(b[k], c[k], t1, t2), a3 = mix(c[k], d[k], t2, t3);
          return mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2);
        });
        const u2 = u * u, u3 = u2 * u;
        out.push([x, z, h0 * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + h1 * (3 * u2 - 2 * u3) + m1 * (u3 - u2), b[3] || width, b[4] ?? i]);
      }
    }
    if (open && n > 1) out.push([pts[n - 1][0], pts[n - 1][1], pts[n - 1][2] || 0, out[out.length - 1][3], out[out.length - 1][4]]);
    // peralihan lebar antar ruas dibuat melandai
    const widths = out.map((q) => q[3]), m = out.length;
    if (widths.some((w) => w !== widths[0])) {
      out.forEach((q, i) => {
        let sum = 0;
        for (let k = -3; k <= 3; k++) sum += widths[open ? clamp(i + k, 0, m - 1) : mod(i + k, m)];
        q[3] = sum / 7;
      });
    }
    return n < 3 ? out : round(out, open);
  }
  // titik potong dua ruas, atau null
  function cross(a, b, c, d) {
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + rx * t, a[1] + rz * t] : null;
  }
  // tepi kiri dan kanan jalan; lipatan kecil di sisi dalam tikungan dipangkas jadi satu titik
  function edgesOf(path, width, open = false, extra = 0) {
    const n = path.length, segs = open ? n - 1 : n;
    return [0.5, -0.5].map((side) => {
      const edge = path.map((q, i) => {
        const a = path[idx(i - 1, n, open)], b = path[idx(i + 1, n, open)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const w = widthAt(q, width) + extra;
        return [q[0] - ((b[1] - a[1]) / len) * side * w, q[1] + ((b[0] - a[0]) / len) * side * w];
      });
      for (let i = 0; i < segs; i++) {
        for (let j = Math.min(i + Math.min(40, n - 2), open ? segs - 1 : Infinity); j >= i + 2; j--) {
          const p = cross(edge[i % n], edge[(i + 1) % n], edge[j % n], edge[(j + 1) % n]);
          if (!p) continue;
          for (let k = i + 1; k <= j; k++) edge[k % n] = p;
          i = j; break;
        }
      }
      return edge;
    });
  }
  // tinggi jalan di sekitar (x, z); di luar jalan berarti di tanah
  function levelAt(path, x, z, width) {
    if (!path.length) return 0;
    const near = nearest(path, x, z);
    return near.d <= widthAt(path[near.i], width) / 2 + 0.1 ? path[near.i][2] || 0 : 0;
  }
  // selagi masih menempel di jalan utama, cabang setinggi jalan utama; sesudah lepas baru naik atau turun landai.
  // Tanpa ini cabang anjlok di bawah jalan layang dan mulutnya tertutup kerb serta pagar
  function rampBranch(bp, path, width, branchWidth, from, to, open) {
    const m = bp.length;
    const walk = (s, dir, at) => {
      let last = null;
      for (; s >= 0 && s < m; s += dir) {
        const q = bp[s], near = nearest(path, q[0], q[1], at, 12, open);
        if (near.d > (widthAt(path[near.i], width) + widthAt(q, branchWidth)) / 2 + 0.06) break;
        at = near.i; q[2] = path[at][2] || 0; last = s;
      }
      return last === null ? (dir > 0 ? 0 : m - 1) : last;
    };
    const a = walk(0, 1, from), z = walk(m - 1, -1, to);
    if (z <= a) return;
    const along = [0];
    for (let s = a + 1; s <= z; s++) along.push(along[along.length - 1] + Math.hypot(bp[s][0] - bp[s - 1][0], bp[s][1] - bp[s - 1][1]));
    const total = along[along.length - 1], h0 = bp[a][2], h1 = bp[z][2];
    for (let s = a + 1; s < z; s++) {
      const d = along[s - a], lo = Math.max(h0 - SLOPE * d, h1 - SLOPE * (total - d)), hi = Math.min(h0 + SLOPE * d, h1 + SLOPE * (total - d));
      bp[s][2] = lo > hi ? h0 + ((h1 - h0) * d) / total : clamp(bp[s][2], lo, hi);
    }
  }
  // cabang disambungkan ke jalan utama; tiap sampelnya diberi nomor sampel jalan utama yang setara (ks),
  // jadi lap, finis, dan klasemen tetap dihitung dari jalan utama. null = ujungnya tidak menempel
  function branchesOf(roads, path, width, open = false) {
    const n = path.length;
    return (roads || []).map((road) => {
      if (n < 2 || road.pts.length < 3) return null;
      let pts = road.pts, a = nearest(path, pts[0][0], pts[0][1]), b = nearest(path, pts[pts.length - 1][0], pts[pts.length - 1][1]);
      if (a.d > widthAt(path[a.i], width) / 2 + 0.15 || b.d > widthAt(path[b.i], width) / 2 + 0.15) return null;
      const ahead = () => (open ? b.i - a.i : mod(b.i - a.i, n));
      // lebar tiap ruas cabang beserta nomor ruas aslinya
      const segs = road.pts.slice(0, -1).map((q, i) => [q[3] || road.width, i]);
      // arah digambar bebas: dibalik bila berlawanan dengan arah balapan
      if (open ? ahead() < 0 : ahead() > n / 2) { pts = pts.slice().reverse(); segs.reverse(); [a, b] = [b, a]; }
      const from = a.i, span = ahead();
      if (span < MINSPAN) return null;
      const end = (i) => [path[i][0], path[i][1], path[i][2] || 0];
      const ctrl = [end(from), ...pts.slice(1, -1), end(b.i)].map((q, i) => [q[0], q[1], q[2] || 0, ...segs[Math.min(i, segs.length - 1)]]);
      const bp = pathOf(ctrl, road.width, true);
      rampBranch(bp, path, width, road.width, from, b.i, open);
      return { path: bp, width: road.width, from, span, ks: bp.map((q, s) => idx(from + Math.round((s / (bp.length - 1)) * span), n, open)) };
    });
  }
  // jalan (utama atau cabang) yang paling menaungi titik (x, z)
  function roadAt(track, x, z) {
    const main = { path: track.path, width: track.width, open: !!track.sprint };
    const edge = (road) => { const q = nearest(road.path, x, z); return q.d - widthAt(road.path[q.i], road.width) / 2; };
    let best = main, score = track.path.length ? edge(main) : Infinity;
    for (const f of track.forks || []) {
      const s = edge(f);
      if (s < score) { score = s; best = { path: f.path, width: f.width, open: true }; }
    }
    return best;
  }
  // ruas yang ada di (x, z): road -1 = jalan utama, selainnya nomor cabang; null bila tidak di atas jalan
  function segmentAt(data, x, z) {
    if (data.pts.length < 2) return null;
    const path = pathOf(data.pts, data.width, data.sprint);
    let best = null, score = 0.05;
    [{ path, width: data.width }, ...branchesOf(data.roads, path, data.width, data.sprint)].forEach((r, j) => {
      if (!r) return;
      const q = nearest(r.path, x, z), s = q.d - widthAt(r.path[q.i], r.width) / 2;
      if (s > score) return;
      const seg = r.path[q.i][4], road = j ? data.roads[j - 1] : null;
      score = s;
      best = { road: j - 1, seg, width: (road || data).pts[seg][3] || (road || data).width, path: r.path.filter((p) => p[4] === seg) };
    });
    return best;
  }
  // ganti lebar satu ruas: normal, lebar, sempit
  function cycleWidth(data, hit) {
    const road = hit.road < 0 ? data : data.roads[hit.road], next = WIDTHS[(WIDTHS.indexOf(hit.width) + 1) % WIDTHS.length], q = road.pts[hit.seg];
    const pts = road.pts.slice();
    pts[hit.seg] = withH([q[0], q[1], q[2] || 0, next === road.width ? 0 : next], q[2] || 0);
    if (hit.road < 0) data.pts = pts; else data.roads[hit.road] = { ...road, pts };
    return next;
  }
  // sampel terdekat di semua jalan, dibatasi di sekitar kemajuan `at`; road 0 = jalan utama, k = nomor jalan utama setara
  function locate(track, x, z, at, span) {
    const path = track.path, n = path.length, open = !!track.sprint, near = nearest(path, x, z, at, span, open);
    let best = { k: near.i, s: near.i, d: near.d, width: widthAt(path[near.i], track.width), road: 0 };
    (track.forks || []).forEach((f, j) => f.path.forEach((q, s) => {
      const k = f.ks[s], off = open ? k - at : mod(k - at + Math.floor(n / 2), n) - Math.floor(n / 2);
      if (Math.abs(off) > span) return;
      const d = Math.hypot(q[0] - x, q[1] - z), width = widthAt(q, f.width);
      if (d - width / 2 < best.d - best.width / 2) best = { k, s, d, width, road: j + 1 };
    }));
    return best;
  }
  // posisi mobil diproyeksikan ke garis tengah di sekitarnya: titik, tinggi, dan jarak sampingnya (kontinu, jadi tanjakan mulus)
  function onPath(car, track) {
    const n0 = track.path.length, main = idx(Math.round(car.prog), n0, !!track.sprint);
    const loc = track.forks && track.forks.length ? locate(track, car.x, car.z, main, Math.max(3, Math.floor(n0 / 8))) : null;
    const fork = loc && loc.road ? track.forks[loc.road - 1] : null;
    const path = fork ? fork.path : track.path, n = path.length, open = fork ? true : !!track.sprint, at = fork ? loc.s : main;
    const width = fork ? fork.width : track.width;
    let best = { x: path[at][0], z: path[at][1], h: path[at][2] || 0, d: Math.hypot(car.x - path[at][0], car.z - path[at][1]), width: widthAt(path[at], width) };
    for (let k = -3; k < 3; k++) {
      const i = open ? at + k : mod(at + k, n);
      if (i < 0 || (open && i > n - 2)) continue;
      const a = path[i], b = path[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1];
      const u = clamp(((car.x - a[0]) * dx + (car.z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const x = a[0] + dx * u, z = a[1] + dz * u, d = Math.hypot(car.x - x, car.z - z);
      if (d <= best.d) best = { x, z, h: (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * u, d, width: widthAt(a, width) + (widthAt(b, width) - widthAt(a, width)) * u };
    }
    return best;
  }
  const heightOf = (car, track) => onPath(car, track).h;
  // rentang sampel yang terpotong untuk tiap celah; yang di luar jalan, dekat start/finis, atau berdempetan diabaikan
  function gapRanges(list, path, width, open = false, ends = 0) {
    const n = path.length, lo = ends || (open ? marks(n, true).start + 4 : 5), hi = ends ? n - 1 - ends : open ? n - 6 : n - 14, out = [];
    for (const [x, z, half = GAP] of list || []) {
      const near = nearest(path, x, z), from = near.i - half, to = near.i + half;
      // sesudah tiap celah harus ada ruang ancang-ancang sebelum celah berikutnya
      if (near.d > widthAt(path[near.i], width) / 2 + 0.1 || from < lo || to > hi || out.some((h) => from < h.to + RUNUP + 2 && h.from < to + RUNUP + 2)) continue;
      out.push({ from, to, half });
    }
    return out;
  }
  // celah dibagi ke jalan terdekatnya: [milik jalan utama, milik cabang 1, ...]
  function roadGaps(list, path, width, forks, open = false) {
    const roads = [{ path, width }, ...forks], split = roads.map(() => []);
    for (const q of list || []) {
      let best = 0, score = Infinity;
      roads.forEach((r, j) => {
        const near = nearest(r.path, q[0], q[1]), s = near.d - widthAt(r.path[near.i], r.width) / 2;
        if (s < score) { score = s; best = j; }
      });
      split[best].push(q);
    }
    // di cabang, celah dijauhkan dari kedua persimpangan
    return split.map((gaps, j) => (j ? gapRanges(gaps, roads[j].path, roads[j].width, true, 8) : gapRanges(gaps, path, width, open)));
  }
  // titik baru yang diklik di atas jalan disisipkan di ruas itu; selain itu ditambahkan di ujung
  function insertIndex(pts, x, z, width, open = false) {
    let best = pts.length, bd = Infinity;
    if (pts.length >= MINPTS) {
      pts.forEach((a, i) => {
        if (open && i === pts.length - 1) return;
        const c = pts[(i + 1) % pts.length], dx = c[0] - a[0], dz = c[1] - a[1];
        const k = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const d = Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k);
        if (d < bd && d < widthAt(a, width) / 2) { bd = d; best = i + 1; }
      });
    }
    return best;
  }
  // sisipkan titik; ruas yang terbelah (atau disambung) mempertahankan lebarnya
  function insertPoint(pts, x, z, h, width, open = false) {
    const at = insertIndex(pts, x, z, width, open), prev = pts[at - 1];
    pts.splice(at, 0, withH([x, z, h, prev && prev[3]], h));
    return pts;
  }
  function removeNearest(data, x, z, reach = 0.4) {
    let found = null, bd = reach;
    PIECES.forEach(([key]) => data[key].forEach((q, i) => {
      const d = Math.hypot(q[0] - x, q[1] - z);
      if (d < bd) { bd = d; found = [key, i]; }
    }));
    // ujung cabang menempel di jalan utama, jadi yang bisa dihapus hanya titik tengahnya
    (data.roads || []).forEach((r, j) => r.pts.slice(1, -1).forEach((q, i) => {
      const d = Math.hypot(q[0] - x, q[1] - z);
      if (d < bd) { bd = d; found = ['roads', i + 1, j]; }
    }));
    if (found && found[0] === 'roads') {
      const road = data.roads[found[2]], pts = road.pts.filter((q, i) => i !== found[1]);
      if (pts.length < 3) data.roads.splice(found[2], 1); else data.roads[found[2]] = { ...road, pts };
    } else if (found) data[found[0]].splice(found[1], 1);
    return found ? found[0] : null;
  }
  const SHAPES = [
    ['Oval', [[-2, -1.5], [0, -1.8], [2, -1.5], [2.8, 0], [2, 1.5], [0, 1.8], [-2, 1.5], [-2.8, 0]]],
    ['Angka delapan', [[1.4, -1.2], [2.8, 0], [1.4, 1.2], [0, 0], [-1.4, -1.2], [-2.8, 0], [-1.4, 1.2], [0, 0]]],
    ['Berliku', [[-2.5, -1.8], [0, -1.8], [2.5, -1.8], [2.5, 0], [1, 0.2], [0.5, 1.8], [-2.5, 1.8], [-1.4, 0]]],
  ];
  const shapePts = (i, x, z) => SHAPES[i % SHAPES.length][1].map(([px, pz]) => [Math.round((x + px) * 100) / 100, Math.round((z + pz) * 100) / 100]);
  // titik lintasan terdekat; bila `from` diisi hanya dicari di sekitar sana (jalan pintas tidak dihitung)
  function nearest(path, x, z, from, span, open) {
    const n = path.length;
    let best = 0, bd = Infinity;
    for (let k = from == null ? 0 : -span; k <= (from == null ? n - 1 : span); k++) {
      const i = from == null ? k : idx(from + k, n, open), d = Math.hypot(path[i][0] - x, path[i][1] - z);
      if (d < bd) { bd = d; best = i; }
    }
    return { i: best, d: bd };
  }
  // putaran pad turbo agar panahnya (menghadap -z) searah balapan di titik lintasan terdekat
  function boostYaw(path, x, z, open = false) {
    if (path.length < 2) return 0;
    const near = path.length > 2 ? nearest(path, x, z).i : 0, i = open ? Math.min(near, path.length - 2) : near, a = path[i], b = path[(i + 1) % path.length];
    return Math.atan2(a[0] - b[0], a[1] - b[1]);
  }
  // garis start (nomor sampel) dan kemajuan yang harus dicapai untuk finis
  const marks = (n, sprint, laps = LAPS) => (sprint ? { start: Math.min(11, Math.floor(n / 4)), finish: Math.max(1, n - 3) } : { start: 0, finish: laps * n });
  const trackCache = new Map();
  function trackOf(c) {
    const key = JSON.stringify(c || null);
    if (!trackCache.has(key)) {
      if (trackCache.size > 20) trackCache.clear();
      const clean = cleanTrack(c);
      const path = clean && pathOf(clean.pts, clean.width, clean.sprint);
      const forks = clean && branchesOf(clean.roads, path, clean.width, clean.sprint).filter(Boolean);
      const level = (x, z) => { const r = roadAt({ ...clean, path, forks }, x, z); return levelAt(r.path, x, z, r.width); };
      const levels = clean && Object.fromEntries(PIECES.slice(1).map(([k]) => [k, clean[k].map(([x, z]) => level(x, z))]));
      const [holes, ...forkHoles] = clean ? roadGaps(clean.gaps, path, clean.width, forks, clean.sprint) : [];
      if (clean) forks.forEach((f, i) => { f.holes = forkHoles[i]; });
      trackCache.set(key, clean && { ...clean, path, forks, levels, holes, ...marks(path.length, clean.sprint, clean.laps) });
    }
    return trackCache.get(key);
  }

  /* ---------- mobil ---------- */
  function gridCar(track, seat) {
    const path = track.path, n = path.length, back = 3 + seat * 3;
    // sprint tidak punya jalan di belakang titik awal, jadi barisan start ada di depannya
    const prog = track.sprint ? Math.max(0, track.start + 1 - back) : -back;
    const i = idx(prog, n, track.sprint), next = path[idx(i + 1, n, track.sprint)], a = Math.atan2(next[1] - path[i][1], next[0] - path[i][0]);
    const side = (seat % 2 ? 1 : -1) * 0.16;
    return { x: path[i][0] - Math.sin(a) * side, z: path[i][1] + Math.cos(a) * side, a, v: 0, prog, done: false, time: 0, boost: 0 };
  }
  // efek senjata dicatat wasit (fxN/fxK); yang menyimulasikan mobilnya yang menerapkan, jadi berlaku juga untuk mobil tamu
  function applyFx(car) {
    if (!car.fxN || car.fxN === car.seen) return;
    car.seen = car.fxN;
    const k = car.fxK;
    if (k === 'turbo') car.boost = 1.6;
    else if (k === 'petir') car.slow = 2.5;
    else if (k === 'oli') spinOut(car, 1.1, 0.4);
    else if (k === 'bom') spinOut(car, 1.5, 0);
    else if (k === 'api') { spinOut(car, 0.6, 0.6); car.burn = 2.5; }
    else if (k === 'es') { car.freeze = 1.5; car.grace = 2.3; car.v = 0; }
    else if (k === 'lumpur') car.mud = 3;
    else if (k === 'angin') { car.air = car.hang = AIR; car.grace = 1.4; car.v *= -0.3; }
    else if (k === 'racun') car.confuse = 3;
    else if (k === 'magnet') car.drag = 0.8;
    else if (k === 'kerdil') car.tiny = 4;
  }
  function spinOut(car, sec, keep) { car.spin = sec; car.grace = sec + 0.8; car.v *= keep; }
  // jarak mobil ke ruas (tembok/palang) yang berpusat di (x,z); mendorong mobil keluar bila menembus
  function pushOff(car, x, z, angle, len) {
    const ux = Math.cos(angle), uz = Math.sin(angle), k = clamp((car.x - x) * ux + (car.z - z) * uz, -len / 2, len / 2);
    const dx = car.x - x - ux * k, dz = car.z - z - uz * k, d = Math.hypot(dx, dz);
    if (d >= 0.1) return false;
    const [nx, nz] = d < 1e-6 ? [-uz, ux] : [dx / d, dz / d];
    car.x += nx * (0.1 - d); car.z += nz * (0.1 - d);
    return true;
  }
  // celah yang memuat sampel ke-i, termasuk satu sampel bibir lompatan sebelumnya
  const holeAt = (track, i) => (track.holes || []).find((h) => i >= h.from - 1 && i <= h.to);
  // sesudah jatuh ke celah: kembali ke jalan dengan ancang-ancang
  function rescue(car, track) {
    const path = track.path, n = path.length, open = track.sprint;
    const fork = car.gapRoad ? (track.forks || [])[car.gapRoad - 1] : null;
    if (fork) {
      const s = Math.max(0, car.gap - RUNUP), q = fork.path[s], next = fork.path[s + 1], diff = idx(Math.round(car.prog), n, open) - fork.ks[s];
      const prog = car.prog - (open ? diff : mod(diff + Math.floor(n / 2), n) - Math.floor(n / 2));
      Object.assign(car, { x: q[0], z: q[1], a: Math.atan2(next[1] - q[1], next[0] - q[0]), v: 0, prog, boost: 0, grace: 1 });
      return;
    }
    const ahead = idx(Math.round(car.prog), n, open) - car.gap, back = (open ? ahead : mod(ahead + Math.floor(n / 2), n) - Math.floor(n / 2)) + RUNUP;
    const prog = open ? Math.max(0, car.prog - back) : car.prog - back, i = idx(Math.round(prog), n, open), q = path[i], next = path[(i + 1) % n];
    Object.assign(car, { x: q[0], z: q[1], a: Math.atan2(next[1] - q[1], next[0] - q[0]), v: 0, prog, boost: 0, grace: 1 });
  }
  function stepCar(car, input, track, dt, blocked, time = 0) {
    const path = track.path, n = path.length, width = track.width;
    applyFx(car);
    if (car.fall > 0) {
      car.fall = Math.max(0, car.fall - dt); car.v = 0;
      if (!car.fall) rescue(car, track);
      return car;
    }
    const air = car.air > 0, spinning = car.spin > 0, high = heightOf(car, track);
    // potongan di ketinggian lain (kolong jembatan) tidak kena
    const same = (key, i) => Math.abs(((track.levels && track.levels[key][i]) || 0) - high) < 0.2;
    const on = (key, r) => !air && track[key].some(([x, z], i) => same(key, i) && Math.hypot(car.x - x, car.z - z) < r);
    const frozen = car.freeze > 0, dragged = car.drag > 0, flip = car.confuse > 0 ? -1 : 1;
    for (const k of ['air', 'spin', 'slow', 'grace', 'boost', 'freeze', 'burn', 'mud', 'confuse', 'drag', 'tiny']) car[k] = Math.max(0, (car[k] || 0) - dt);
    const off = !air && !within(path, car.x, car.z, width) && !(track.forks || []).some((f) => within(f.path, car.x, car.z, f.width));
    if (on('boosts', 0.22)) car.boost = 1.2;
    const max = (car.boost ? 3.6 : 2.4) * (off ? 0.4 : 1) * (car.slow ? 0.55 : 1) * (on('muds', 0.28) || car.mud ? 0.4 : 1) * (car.burn ? 0.75 : 1) * (car.tiny ? 0.65 : 1) * (input.skill || 1);
    if (frozen) car.v = 0;
    else if (dragged) car.v = -0.8;
    else if (car.leap && car.air) { /* melompati celah: laju dipertahankan */ }
    else if (spinning) car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 2.5 * dt);
    else if (input.throttle > 0) car.v = car.v < max ? Math.min(max, car.v + 2.4 * dt) : Math.max(max, car.v - 5 * dt);
    else if (input.throttle < 0) car.v = Math.max(-0.8, car.v - 4 * dt);
    else car.v = Math.abs(car.v) < 0.02 ? 0 : car.v - Math.sign(car.v) * Math.min(Math.abs(car.v), 1.6 * dt);
    if (!air && !spinning && !frozen && !dragged) car.a += clamp(input.steer, -1, 1) * flip * 3.2 * dt * clamp(car.v / 0.7, -1, 1);
    const x = car.x + Math.cos(car.a) * car.v * dt, z = car.z + Math.sin(car.a) * car.v * dt;
    if (blocked && blocked(x, z)) car.v *= -0.3; else { car.x = x; car.z = z; }
    if (!air) {
      track.cones.forEach(([cx, cz], i) => {
        const dx = car.x - cx, dz = car.z - cz, d = Math.hypot(dx, dz);
        if (!same('cones', i) || d >= 0.15 || d < 1e-6) return;
        car.x = cx + (dx / d) * 0.15; car.z = cz + (dz / d) * 0.15; car.v *= 0.5;
      });
      track.bumpers.forEach(([bx, bz], i) => {
        const dx = car.x - bx, dz = car.z - bz, d = Math.hypot(dx, dz);
        if (!same('bumpers', i) || d >= 0.18 || d < 1e-6) return;
        car.x = bx + (dx / d) * 0.18; car.z = bz + (dz / d) * 0.18;
        const hx = Math.cos(car.a) * Math.sign(car.v || 1), hz = Math.sin(car.a) * Math.sign(car.v || 1), dot = (hx * dx + hz * dz) / d;
        if (dot < 0) car.a = Math.atan2(hz - 2 * dot * (dz / d), hx - 2 * dot * (dx / d));
        car.v = Math.max(1.2, Math.abs(car.v) * 0.9);
      });
      track.walls.forEach(([wx, wz, rot], i) => { if (same('walls', i) && pushOff(car, wx, wz, rot, WALL)) car.v *= 0.4; });
      track.spinners.forEach(([sx, sz], i) => { if (same('spinners', i) && pushOff(car, sx, sz, time * 2 + i, BAR) && !car.grace) spinOut(car, 0.8, 0.3); });
      if (!car.grace && Math.abs(car.v) > 0.5 && on('oils', 0.18)) spinOut(car, 0.9, 0.7);
      if (car.v > 0.8 && on('ramps', 0.2)) car.air = car.hang = AIR;
    }
    const open = track.sprint, at = idx(Math.round(car.prog), n, open), near = locate(track, car.x, car.z, at, Math.max(3, Math.floor(n / 8)));
    // terlalu jauh dari lintasan: kemajuan dibekukan sampai kembali
    if (near.d <= near.width) car.prog += open ? near.k - at : mod(near.k - at + Math.floor(n / 2), n) - Math.floor(n / 2);
    if (!car.air) car.leap = false;
    // celah di cabang diukur dengan sampel cabangnya sendiri
    const now = near.road ? near.s : idx(Math.round(car.prog), n, open), hole = holeAt(near.road ? track.forks[near.road - 1] : track, now);
    if (hole && !car.air && near.d <= near.width / 2 + 0.15) {
      if (now <= hole.from + 1 && car.v >= jumpSpeed(hole.half)) {
        // lama melayang diperpanjang bila perlu, supaya mendaratnya pasti sesudah celah
        car.air = car.hang = Math.max(AIR, (2 * hole.half * SPACING + 0.36) / car.v); car.leap = true;
      }
      else if (now >= hole.from) { car.fall = FALL; car.gap = hole.from; car.gapRoad = near.road; car.v = 0; }
    }
    // jalan layang berpagar: mobil tidak bisa jatuh ke samping
    if (high > 0.08) {
      const q = onPath(car, track), edge = q.width / 2 - 0.08;
      if (q.d > edge) { car.x = q.x + ((car.x - q.x) * edge) / q.d; car.z = q.z + ((car.z - q.z) * edge) / q.d; car.v *= 0.93; }
    }
    return car;
  }
  function cpuInput(car, track, skill) {
    const path = track.path, n = path.length, at = idx(Math.round(car.prog), n, track.sprint);
    let point = (a) => path[idx(at + a, n, track.sprint)];
    for (const [j, f] of (track.forks || []).entries()) {
      const rel = track.sprint ? at - f.from : mod(at - f.from + Math.floor(n / 2), n) - Math.floor(n / 2);
      if (rel < -14 || rel >= f.span) continue;
      // tiap lap tiap komputer memilih lagi, tetap sama selama satu lap
      const lap = track.sprint ? 0 : Math.round((car.prog - rel - f.from) / n), roll = Math.sin(skill * 977 + j * 131 + lap * 71.3) * 43758.5453;
      if (roll - Math.floor(roll) < 0.5) continue;
      const near = nearest(f.path, car.x, car.z);
      if (rel >= 0 && near.d > widthAt(f.path[near.i], f.width)) continue;
      const main = point, s = rel < 0 ? rel : near.i, m = f.path.length;
      point = (a) => (s + a < 0 ? main(a) : s + a < m ? f.path[s + a] : path[idx(f.from + f.span + s + a - m + 1, n, track.sprint)]);
      break;
    }
    const aim = point(6), far = point(14);
    const turn = (q) => { const d = Math.atan2(q[1] - car.z, q[0] - car.x) - car.a; return Math.atan2(Math.sin(d), Math.cos(d)); };
    let steer = turn(aim) * 2.5;
    // menghindari rintangan yang tepat di depan
    for (const [x, z] of [...(track.cones || []), ...(track.bumpers || []), ...(track.walls || [])]) {
      const dx = x - car.x, dz = z - car.z, ahead = Math.cos(car.a) * dx + Math.sin(car.a) * dz, side = Math.cos(car.a) * dz - Math.sin(car.a) * dx;
      if (ahead > 0 && ahead < 0.7 && Math.abs(side) < 0.25) steer += side > 0 ? -1.5 : 1.5;
    }
    // di depan celah gas tetap diinjak supaya sampai ke seberang
    const soon = (holes, i) => (holes || []).some((h) => h.from > i && h.from - i <= 14);
    const leap = soon(track.holes, at) || (track.forks || []).some((f) => within(f.path, car.x, car.z, f.width) && soon(f.holes, nearest(f.path, car.x, car.z).i));
    return { steer, throttle: !leap && Math.abs(turn(far)) > 1 && car.v > 1.2 ? 0 : 1, skill };
  }
  function cpuStep(car, track, skill, dt, blocked, time) {
    stepCar(car, car.done ? { throttle: 0, steer: 0 } : cpuInput(car, track, skill), track, dt, blocked, time);
    if (car.fall) return car;
    // tidak maju selama 3 detik (tersangkut/berputar-putar): dipindah melewati rintangannya
    if (car.done || car.spin || car.best === undefined || car.prog > car.best + 3) { car.best = car.prog; car.stuck = 0; return car; }
    if ((car.stuck += dt) > 3) {
      const n = track.path.length;
      let prog = track.sprint ? Math.min(car.best + 6, n - 1) : car.best + 6;
      while (holeAt(track, idx(Math.round(prog), n, track.sprint))) prog++;
      const i = idx(Math.round(prog), n, track.sprint), q = track.path[i];
      const from = track.sprint ? Math.min(i, n - 2) : i, a = track.path[from], next = track.path[(from + 1) % n];
      Object.assign(car, { x: q[0], z: q[1], a: Math.atan2(next[1] - a[1], next[0] - a[0]), v: 0, prog, best: prog, stuck: 0 });
    }
    return car;
  }
  const lapOf = (car, n, laps = LAPS) => clamp(Math.floor(car.prog / n) + 1, 1, laps);
  // tulisan kemajuan di papan: lap untuk sirkuit, persen untuk sprint
  const progressOf = (car, track) => (track.sprint
    ? clamp(Math.floor((100 * (car.prog - track.start)) / (track.finish - track.start)), 0, 99) + '%'
    : 'lap ' + lapOf(car, track.path.length, track.laps) + '/' + track.laps);
  const standing = (s) => s.cars.map((car, seat) => ({ car, seat })).sort((a, b) => (a.car.done && b.car.done ? a.car.time - b.car.time : b.car.done - a.car.done || b.car.prog - a.car.prog));

  // letak titik arena (x, z) di minimap berukuran size piksel, seluruh arena muat di tengah
  function fitMap(points, size, pad = 16) {
    const xs = points.map((q) => q[0]), zs = points.map((q) => q[1]), mid = (v) => (Math.min(...v) + Math.max(...v)) / 2;
    const scale = (size - 2 * pad) / Math.max(1, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)), cx = mid(xs), cz = mid(zs);
    return Object.assign((x, z) => [size / 2 + (x - cx) * scale, size / 2 + (z - cz) * scale], { scale });
  }

  /* ---------- senjata (hanya wasit yang menjalankan) ---------- */
  function hit(car, kind) {
    if (car.done) return;
    if (kind !== 'turbo' && car.shield > 0) { car.shield = 0; return; }
    car.fxN = (car.fxN || 0) + 1; car.fxK = kind;
  }
  function fire(s, seat, track) {
    const car = s.cars[seat];
    if (s.phase !== 'race' || !car || car.done || !car.item) return false;
    const w = Weapons.get(car.item), c = Math.cos(car.a), z = Math.sin(car.a), to = [];
    const h = track ? heightOf(car, track) : 0;
    car.item = null;
    if (!w) return false;
    const e = w.el;
    const push = (list, max, q) => { list.push(q); if (list.length > max) list.shift(); };
    const shot = (angle, speed, life, home) => push(s.shots, MAXSHOTS, { x: car.x + c * 0.2, z: car.z + z * 0.2, a: car.a + angle, by: seat, t: life, s: speed, home, e, h });
    // jarak positif = di belakang mobil, negatif = di depan
    const drop = (k, dist, r) => push(s.drops, MAXDROPS, { k, e, r, h, x: car.x - c * dist, z: car.z - z * dist, by: seat, age: 0 });
    const strike = (i) => { to.push(i); hit(s.cars[i], e); };
    const rivals = s.cars.map((o, i) => i).filter((i) => i !== seat && !s.cars[i].done);
    if (w.way === 'perisai') car.shield = 6;
    else if (w.way === 'turbo') hit(car, 'turbo');
    else if (w.way === 'rudal') shot(0, 4.5, 2.5, true);
    else if (w.way === 'peluru') shot(0, 7, 1.5, false);
    else if (w.way === 'sebar') [-0.28, 0, 0.28].forEach((angle) => shot(angle, 4.5, 1.4, false));
    else if (w.way === 'jebakan') drop('pool', 0.3, 0.2);
    else if (w.way === 'ranjau') drop('mine', 0.25, 0.17);
    else if (w.way === 'deret') [0.3, 0.75, 1.2].forEach((d) => drop('pool', d, 0.15));
    else if (w.way === 'lempar') drop('pool', -1.4, 0.3);
    else if (w.way === 'gelombang') rivals.filter((i) => Math.hypot(s.cars[i].x - car.x, s.cars[i].z - car.z) < 1.5).forEach(strike);
    else if (w.way === 'sambar') {
      // lawan tepat di depan; bila tidak ada, yang terdekat di belakang
      const ahead = rivals.filter((i) => s.cars[i].prog > car.prog).sort((a, b) => s.cars[a].prog - s.cars[b].prog);
      const target = ahead.length ? ahead[0] : rivals.sort((a, b) => s.cars[b].prog - s.cars[a].prog)[0];
      if (target !== undefined) strike(target);
    } else rivals.forEach(strike);
    s.cast = { n: ((s.cast && s.cast.n) || 0) + 1, by: seat, w: w.id, to };
    return true;
  }
  const pickItem = (s, car, rnd) => Weapons.pick(s.cars.every((o) => o.prog <= car.prog), rnd);
  function stepWeapons(s, track, dt, seats, rnd = Math.random) {
    s.cars.forEach((car, i) => {
      if (car.shield) car.shield = Math.max(0, car.shield - dt);
      if (car.done) return;
      if (!car.item) {
        const b = track.boxes.findIndex(([x, z], k) => s.time >= (s.taken[k] || 0) && Math.hypot(car.x - x, car.z - z) < 0.2
          && Math.abs(((track.levels && track.levels.boxes[k]) || 0) - heightOf(car, track)) < 0.2);
        if (b >= 0) { car.item = pickItem(s, car, rnd); car.hold = 0; s.taken[b] = Math.round((s.time + 5) * 10) / 10; }
      } else if (seats[i] === null && (car.hold = (car.hold || 0) + dt) > 1 + i * 0.4) fire(s, i, track);
    });
    const level = (car, q) => Math.abs(heightOf(car, track) - (q.h || 0)) < 0.4;
    s.shots = s.shots.filter((q) => {
      // sedikit membelok ke mobil lain yang ada di depannya
      for (const [i, car] of s.cars.entries()) {
        if (i === q.by || car.done) continue;
        const d = Math.atan2(car.z - q.z, car.x - q.x) - q.a, turn = Math.atan2(Math.sin(d), Math.cos(d));
        if (q.home && Math.abs(turn) < 0.8 && Math.hypot(car.x - q.x, car.z - q.z) < 2.5) { q.a += clamp(turn, -2.5 * dt, 2.5 * dt); break; }
      }
      q.x += Math.cos(q.a) * q.s * dt; q.z += Math.sin(q.a) * q.s * dt; q.t -= dt;
      const target = s.cars.find((car, i) => i !== q.by && !car.done && level(car, q) && Math.hypot(car.x - q.x, car.z - q.z) < 0.18);
      if (target) { hit(target, q.e); return false; }
      return q.t > 0;
    });
    s.drops = s.drops.filter((q) => {
      q.age += dt;
      const target = s.cars.find((car, i) => !car.done && !(car.air > 0) && (i !== q.by || q.age > 1) && level(car, q) && Math.hypot(car.x - q.x, car.z - q.z) < q.r);
      if (target) { hit(target, q.e); return false; }
      return q.age < 20;
    });
  }

  /* ---------- aturan balapan ---------- */
  function newRace(ctx, round = 0) {
    const track = trackOf(ctx);
    return { phase: 'idle', rule: track ? (track.sprint ? 'sprint' : track.laps) : 0, t: 0, time: 0, round, winner: null, cars: track ? [0, 1, 2, 3].map((i) => gridCar(track, i)) : [], shots: [], drops: [], taken: [] };
  }
  function raceOp(t, seat, op) {
    const s = t.s;
    // Spasi: memulai balapan, atau memakai senjata saat sedang balapan
    if (op.a === 'go') return s.phase === 'race' ? fire(s, seat, trackOf(t.ctx)) : raceOp(t, seat, { a: 'start' });
    if (op.a === 'start') {
      if ((s.phase !== 'idle' && s.phase !== 'done') || !trackOf(t.ctx)) return false;
      t.s = { ...newRace(t.ctx, s.round + 1), phase: 'count', t: 3 };
      return true;
    }
    if (op.a === 'stop') { t.s = newRace(t.ctx, s.round + 1); return true; }
    if (op.a === 'pos' && s.phase === 'race' && op.round === s.round && [op.x, op.z, op.a2, op.v, op.prog].every(num)) {
      const { air, hang, spin, fall, gap, gapRoad } = op;
      Object.assign(s.cars[seat], { x: op.x, z: op.z, a: op.a2, v: clamp(op.v, -1, 4), prog: op.prog, air: num(air) ? clamp(air, 0, 1.5) : 0, hang: num(hang) ? clamp(hang, AIR, 1.5) : AIR, spin: num(spin) ? clamp(spin, 0, 2) : 0, fall: num(fall) ? clamp(fall, 0, FALL) : 0, gap: num(gap) ? gap : 0, gapRoad: Number.isInteger(gapRoad) ? clamp(gapRoad, 0, MAXROADS) : 0 });
      return true;
    }
    return false;
  }
  // wasit: tandai yang finis dan akhiri balapan
  function judge(t) {
    const s = t.s, track = trackOf(t.ctx);
    s.cars.forEach((car, i) => {
      if (car.done || car.prog < track.finish) return;
      car.done = true; car.time = s.time;
      if (s.winner === null) s.winner = i;
    });
    const humans = t.seats.map((x, i) => (x === null ? null : s.cars[i])).filter(Boolean);
    if (s.phase === 'race' && s.winner !== null && (humans.every((c) => c.done) || s.time - s.cars[s.winner].time > 20)) s.phase = 'done';
  }
  const valid = (s) => ['idle', 'count', 'race', 'done'].includes(s.phase) && num(s.t) && num(s.time) && Array.isArray(s.cars) && s.cars.length <= 4
    && s.cars.every((c) => c && [c.x, c.z, c.a, c.v, c.prog].every(num))
    && [[s.shots, MAXSHOTS], [s.drops, MAXDROPS]].every(([list, max]) => Array.isArray(list) && list.length <= max && list.every((q) => q && num(q.x) && num(q.z)))
    && Array.isArray(s.taken);

  const pure = { fitMap, branchesOf, segmentAt, cycleWidth, W, LAPS, MAXLAPS, jumpSpeed, heightOf, gapRanges, progressOf, MINPTS, MAXH, PIECES, ITEMS, edgesOf, levelAt, cleanTrack, insertIndex, removeNearest, shapePts, pathOf, nearest, boostYaw, trackOf, gridCar, stepCar, cpuInput, cpuStep, lapOf, standing, newRace, raceOp, judge, valid, fire, stepWeapons };
  if (typeof module !== 'undefined' && module.exports) module.exports = pure;

  /* ---------- sesi balapan ---------- */
  const game = {
    seats: 4, title: 'Balapan RC', create: (ctx) => newRace(ctx), op: raceOp, view: (s) => s, valid,
    ctxKey: (c) => JSON.stringify(c || null),
    quiet: (op) => !!op && op.a === 'pos',
    merge(t, next, seat) {
      // mobil sendiri disimulasikan di sini; wasit hanya menentukan finisnya
      const mine = seat >= 0 && t.s.round === next.round && t.s.phase !== 'count' && t.s.cars[seat];
      if (mine && next.cars[seat]) {
        const { done, time, item, shield, fxN, fxK } = next.cars[seat];
        next.cars[seat] = { ...mine, done, time, item, shield, fxN, fxK };
      }
      t.s = next;
    },
  };
  P.register('rc', game);
  if (typeof window === 'undefined') return;

  const SKILL = [0.9, 0.84, 0.8, 0.75];
  const COLORS = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b];
  const CSS = COLORS.map((c) => '#' + c.toString(16).padStart(6, '0'));
  let env = { T: null, scene: null, blocked: () => false, canPlace: () => true, player: null, camera: null, note() {}, save() {}, visiting: () => false };
  const BKEY = 'dd-rcbest';
  const bestOf = (key) => { try { return JSON.parse(localStorage.getItem(BKEY) || '{}')[key] || 0; } catch { return 0; } };
  const saveBest = (key, sec) => { try { const all = JSON.parse(localStorage.getItem(BKEY) || '{}'); all[key] = sec; localStorage.setItem(BKEY, JSON.stringify(all)); } catch { /* penyimpanan penuh */ } };
  const lapTimes = new Map(); // id pos -> { round, lap, start }
  const idOfTrack = (c) => { const t = cleanTrack(c); return t ? t.pts.length + ':' + t.pts.flat().map((v) => v.toFixed(1)).join(',').slice(0, 200) + (t.sprint ? ':sprint' : '')
    + (t.roads.length ? ':' + t.roads.map((r) => r.width + ' ' + r.pts.flat().map((v) => v.toFixed(1)).join(',')).join(';').slice(0, 200) : '') : ''; };

  game.simulate = (id, t, dt, api) => {
    const s = t.s, track = trackOf(t.ctx);
    if (!track || s.phase === 'idle') return;
    if (!api.humans && !api.guest) { t.s = newRace(t.ctx, s.round + 1); return; }
    if (s.phase === 'count') {
      const before = Math.ceil(s.t);
      s.t = Math.max(0, s.t - dt);
      if (Math.ceil(s.t) !== before && api.held) api.sound(s.t ? 'beep' : 'go');
      if (!s.t && !api.guest) { s.phase = 'race'; api.broadcast(); }
      return;
    }
    s.time += dt;
    const n = track.path.length, held = api.held;
    const key = (...k) => !!held && k.some((x) => held.has(x));
    s.cars.forEach((car, i) => {
      if (i === api.seat) {
        const drive = car.done ? { throttle: 0, steer: 0 } : { throttle: (key('w', 'arrowup') ? 1 : 0) - (key('s', 'arrowdown') ? 1 : 0), steer: (key('d', 'arrowright') ? 1 : 0) - (key('a', 'arrowleft') ? 1 : 0) };
        const speed = car.v, boost = car.boost;
        stepCar(car, drive, track, dt, env.blocked, s.time);
        if (held) {
          if (car.item && !t.hadItem) api.sound('beep');
          t.hadItem = !!car.item;
          if (car.boost > boost) { if (!boost) api.sound('boost'); }
          // kecepatan anjlok mendadak berarti menabrak
          if (Math.abs(speed) > 0.8 && (car.v * speed < 0 || Math.abs(car.v) < Math.abs(speed) * 0.6)) api.sound('crash');
          t.motor = (t.motor || 0) - dt;
          if (t.motor <= 0 && !car.done) { t.motor = 0.09; api.sound('motor', Math.abs(car.v) / 3.6); }
        }
      } else if (t.seats[i] === null && !api.guest) {
        cpuStep(car, track, SKILL[i], dt, env.blocked, s.time);
      } else {
        car.x += Math.cos(car.a) * car.v * dt; car.z += Math.sin(car.a) * car.v * dt;
      }
    });
    const mine = s.cars[api.seat];
    if (mine) {
      let lt = lapTimes.get(id);
      if (!lt || lt.round !== s.round) lapTimes.set(id, (lt = { round: s.round, lap: 0, start: 0 }));
      // sprint dihitung sebagai satu lap dari start sampai finis
      const lap = track.sprint ? (mine.prog >= track.finish ? 1 : 0) : Math.floor(mine.prog / n);
      if (lap > lt.lap && lap <= (track.sprint ? 1 : track.laps)) {
        const sec = s.time - lt.start, k = idOfTrack(t.ctx), best = bestOf(k), what = track.sprint ? 'sprint' : 'lap';
        lt.lap = lap; lt.start = s.time;
        if (!best || sec < best) { saveBest(k, sec); env.note('Rekor ' + what + ' baru: ' + sec.toFixed(1) + ' dtk'); } else env.note('Waktu ' + what + ' ' + sec.toFixed(1) + ' dtk');
        api.sound('lap');
      }
      if (api.guest && s.phase === 'race') {
        t.sendT = (t.sendT || 0) + dt;
        if (t.sendT >= api.interval) { t.sendT = 0; api.send({ a: 'pos', round: s.round, x: mine.x, z: mine.z, a2: mine.a, v: mine.v, prog: mine.prog, air: mine.air, hang: mine.hang, spin: mine.spin, fall: mine.fall, gap: mine.gap, gapRoad: mine.gapRoad }); }
      }
    }
    if (!api.guest) { const phase = s.phase; if (phase === 'race') stepWeapons(s, track, dt, t.seats); judge(t); t.dirty = true; if (s.phase !== phase) api.broadcast(); }
  };

  game.signature = (s) => [s.phase, s.rule, Math.ceil(s.t), Math.floor(s.time), s.winner,
    s.cars.length ? standing(s).map(({ car, seat }) => [seat, Math.floor(car.prog / 20), car.done, car.item]) : 0];
  game.hud = (t, s, seat, ui) => {
    const { el } = ui, track = trackOf(t.ctx), out = [];
    const building = !env.visiting();
    const buildBtn = () => el('button', '', track ? 'Ubah arena' : 'Bangun arena', () => { const e = ui.open; ui.close(); builder.start(e); });
    if (!track) {
      out.push(el('div', 'ch-msg', 'Arena belum dibangun.'));
      if (building) out.push(buildBtn()); else out.push(el('div', 'ch-hint', 'Hanya pemilik rumah yang bisa membangunnya.'));
      return out;
    }
    const running = s.phase === 'count' || s.phase === 'race', rule = track.sprint ? 'Sprint' : track.laps + ' lap';
    // mengubah aturan tanpa membangun ulang arena
    const change = (next) => env.save(ui.open, { ...cleanTrack(ui.open.c), ...next });
    standing(s).forEach(({ car, seat: i }, place) => {
      const row = el('div', 'ch-player' + (i === seat ? ' turn' : '')), name = el('span', '', (place + 1) + '. ' + ui.seatName(t, i));
      name.style.borderLeft = '4px solid ' + CSS[i]; name.style.paddingLeft = '6px';
      const info = el('b', '', car.done ? car.time.toFixed(1) + ' dtk' : progressOf(car, track));
      if (!car.done && Weapons.get(car.item)) { const pic = el('i', 'rc-mini'); pic.innerHTML = Weapons.icon(car.item, 22); pic.title = Weapons.get(car.item).name; info.prepend(pic); }
      row.append(name, info); out.push(row);
    });
    const msg = s.phase === 'count' ? String(Math.ceil(s.t)) : s.phase === 'race' ? 'GO! ' + Math.floor(s.time) + ' dtk'
      : s.phase === 'done' ? ui.seatName(t, s.winner) + ' menang!' : rule + ' · lawan komputer & tamu';
    out.push(el('div', 'ch-msg', msg), el('div', 'ch-hint', 'W/S gas & mundur · A/D belok · Spasi senjata'));
    const item = seat >= 0 && s.cars[seat] && Weapons.get(s.cars[seat].item);
    if (item) {
      const btn = el('button', 'pt-big rc-item' + (t.shownItem !== item.id ? ' rc-new' : ''), '', () => ui.act({ a: 'go' }));
      const text = el('span'); text.append(el('b', '', item.name + ' (Spasi)'), el('small', '', item.desc));
      btn.innerHTML = Weapons.icon(item.id); btn.append(text); out.push(btn);
    }
    t.shownItem = item ? item.id : null;
    const best = bestOf(idOfTrack(t.ctx));
    if (best) out.push(el('div', 'ch-hint', (track.sprint ? 'Rekor sprintmu: ' : 'Rekor lapmu: ') + best.toFixed(1) + ' dtk'));
    if (seat >= 0) out.push(running ? el('button', '', 'Hentikan balapan', () => ui.act({ a: 'stop' })) : el('button', '', 'Mulai balapan (Spasi)', () => ui.act({ a: 'start' })));
    if (building && !running) {
      out.push(el('button', '', 'Mode: ' + (track.sprint ? 'Sprint' : 'Sirkuit') + ' (ganti)', () => change({ sprint: !track.sprint })));
      if (!track.sprint) {
        const row = el('div', 'ch-player'), step = (d) => () => change({ laps: clamp(track.laps + d, 1, MAXLAPS) });
        row.append(el('button', '', '− lap', step(-1)), el('b', '', rule), el('button', '', '+ lap', step(1))); out.push(row);
      }
    }
    if (building && !running) out.push(buildBtn(), el('button', '', 'Hapus arena', () => { env.save(ui.open, null); ui.close(); }));
    return out;
  };
  game.camera = (e, t, seat) => {
    const track = trackOf(t.ctx), car = t.s.cars[seat];
    if (!track) return null;
    if (car && t.s.phase !== 'idle') {
      const c = Math.cos(car.a), s = Math.sin(car.a), h = heightOf(car, track);
      return { pos: [car.x - c * 0.9, h + 0.62, car.z - s * 0.9], look: [car.x + c * 0.5, h + 0.08, car.z + s * 0.5] };
    }
    const xs = track.pts.map((q) => q[0]), zs = track.pts.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 3);
    return { pos: [cx, size * 1.1 + 2, cz + size * 0.6 + 1], look: [cx, 0, cz] };
  };

  /* ---------- gambar lintasan ---------- */
  const arenas = new Map(); // id pos -> { group, key, cars, road, curbs, props, rise }
  let rising = null; // arena yang baru saja di-Build naik bertahap
  const mat = (color, extra) => new env.T.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
  function coneModel() {
    const T = env.T, g = new T.Group();
    const a = new T.Mesh(new T.ConeGeometry(0.07, 0.18, 12), mat(0xf97316)); a.position.y = 0.09;
    const b = new T.Mesh(new T.CylinderGeometry(0.038, 0.05, 0.035, 12), mat(0xffffff)); b.position.y = 0.08;
    const c = new T.Mesh(new T.BoxGeometry(0.16, 0.02, 0.16), mat(0xf97316)); c.position.y = 0.01;
    g.add(a, b, c); return g;
  }
  function boostModel() {
    const T = env.T, g = new T.Group(), glow = mat(0xfacc15, { emissive: 0xfacc15, emissiveIntensity: 0.8 });
    const pad = new T.Mesh(new T.CircleGeometry(0.2, 20), mat(0x1f2937)); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.02; g.add(pad);
    for (let i = 0; i < 2; i++) { const m = new T.Mesh(new T.ConeGeometry(0.08, 0.11, 3), glow); m.position.y = 0.035 + i * 0.002; m.rotation.x = -Math.PI / 2; m.scale.z = 0.15; m.position.z = 0.06 - i * 0.1; g.add(m); }
    return g;
  }
  function carModel(color) {
    const T = env.T, g = new T.Group();
    const box = (w, h, d, c, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c, { roughness: 0.4 })); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
    box(0.24, 0.05, 0.13, color, 0, 0.065, 0); box(0.1, 0.045, 0.1, color, -0.02, 0.11, 0); box(0.04, 0.012, 0.11, 0x93c5fd, 0.035, 0.112, 0);
    box(0.035, 0.012, 0.15, 0x111827, -0.115, 0.12, 0);
    for (const x of [-0.08, 0.08]) for (const z of [-0.075, 0.075]) box(0.065, 0.065, 0.03, 0x111827, x, 0.033, z);
    const aerial = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.14, 5), mat(0xd1d5db)); aerial.position.set(-0.08, 0.19, 0); g.add(aerial);
    return g;
  }
  // satu model per jenis potongan; panah/ramp menghadap -z, tembok memanjang di x
  function pieceModel(key, half = GAP) {
    const T = env.T;
    if (key === 'cones') return coneModel();
    if (key === 'boosts') return boostModel();
    const g = new T.Group();
    const add = (geo, color, x, y, z, extra) => { const m = new T.Mesh(geo, mat(color, extra)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    const disc = (r, color, y, extra) => { const m = add(new T.CircleGeometry(r, 24), color, 0, y, 0, extra); m.rotation.x = -Math.PI / 2; return m; };
    const cyl = (r, h, color, y, extra) => add(new T.CylinderGeometry(r, r, h, 20), color, 0, y, 0, extra);
    if (key === 'ramps') {
      add(new T.BoxGeometry(0.36, 0.02, 0.3), 0x38bdf8, 0, 0.06, 0).rotation.x = 0.35;
      add(new T.BoxGeometry(0.36, 0.1, 0.02), 0x0369a1, 0, 0.05, -0.14);
    } else if (key === 'gaps') {
      // hanya untuk katalog dan hologram; di arena jadi, jalannya sendiri yang terpotong
      const len = 2 * half * SPACING;
      add(new T.BoxGeometry(0.4, 0.004, len), 0x07070b, 0, 0.014, 0);
      for (const s of [-1, 1]) {
        add(new T.BoxGeometry(0.4, 0.015, 0.18), 0x64748b, 0, 0.045, s * (len / 2 + 0.09)).rotation.x = s * 0.3;
        for (let i = 0; i < 6; i++) add(new T.BoxGeometry(0.4 / 6, 0.016, 0.035), i % 2 ? 0x111827 : 0xfacc15, -0.2 + (i + 0.5) * (0.4 / 6), 0.075, s * (len / 2 + 0.01));
      }
    } else if (key === 'walls') {
      for (let i = 0; i < 5; i++) add(new T.BoxGeometry(WALL / 5, 0.14, 0.08), i % 2 ? 0xf8fafc : 0xef4444, -WALL / 2 + (i + 0.5) * (WALL / 5), 0.07, 0);
    } else if (key === 'oils') {
      disc(0.18, 0x0b0b10, 0.021, { roughness: 0.15, metalness: 0.5 }); disc(0.07, 0x3b2f63, 0.022, { roughness: 0.15 }).position.set(0.07, 0.022, -0.04);
    } else if (key === 'muds') {
      disc(0.28, 0x6b4423, 0.02, { roughness: 1 });
      [[-0.1, 0.06], [0.12, -0.05], [0.02, 0.13]].forEach(([x, z]) => add(new T.SphereGeometry(0.035, 8, 6), 0x53331a, x, 0.018, z, { roughness: 1 }).scale.y = 0.4);
    } else if (key === 'bumpers') {
      cyl(0.11, 0.1, 0xec4899, 0.05); cyl(0.07, 0.04, 0xfde047, 0.12, { emissive: 0xfde047, emissiveIntensity: 0.4 });
    } else if (key === 'spinners') {
      cyl(0.04, 0.18, 0x374151, 0.09);
      const bar = new T.Group(); bar.name = 'bar'; g.add(bar);
      const m = new T.Mesh(new T.BoxGeometry(BAR, 0.05, 0.05), mat(0xf97316)); m.position.y = 0.08; bar.add(m);
    } else if (key === 'boxes') {
      const cube = add(new T.BoxGeometry(0.13, 0.13, 0.13), 0xa855f7, 0, 0.13, 0, { emissive: 0xa855f7, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 });
      cube.rotation.set(0.6, 0.6, 0);
    }
    return g;
  }
  const rotOf = (key, q, path, open) => (key === 'walls' ? -q[2] : key === 'boosts' || key === 'ramps' ? boostYaw(path, q[0], q[1], open) : 0);
  // bagian arena yang diam (jalan, kerb, gerbang start, potongan); dipakai arena jadi maupun blueprint
  function buildScenery(track, gate = true) {
    const T = env.T, group = new T.Group(), path = track.path, n = path.length, W = track.width, open = !!track.sprint;
    group.userData.dyn = true;
    const props = [], parts = { boxes: [], spinners: [], cones: [], bumpers: [] }, used = [0, 0];
    let road = null, curbs = [], total = 0;
    const high = (i) => (path[mod(i, n)] && path[mod(i, n)][2]) || 0;
    const [holes, ...forkHoles] = roadGaps(track.gaps, path, W, track.forks || [], open);
    // ruas i (sampel i ke i+1) yang dipotong celah
    const cutIn = (list, i) => list.some((h) => i >= h.from && i < h.to);
    const cut = (i) => cutIn(holes, mod(i, n));
    // lubang gelap di tanah, bibir lompatan dan pendaratan bergaris kuning-hitam
    const pitAt = (p, list, left, right, base) => {
      for (const { from, to } of list) {
        const pit = [], faces = [];
        for (let i = from; i <= to; i++) {
          pit.push(left[i][0], 0.012, left[i][1], right[i][0], 0.012, right[i][1]);
          if (i < to) { const k = (i - from) * 2; faces.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
        }
        const hole = new T.BufferGeometry(); hole.setAttribute('position', new T.Float32BufferAttribute(pit, 3)); hole.setIndex(faces); hole.computeVertexNormals();
        const dark = new T.Mesh(hole, mat(0x07070b, { side: T.DoubleSide, roughness: 1 })); group.add(dark); props.push(dark);
        for (const [i, dir] of [[from, 1], [to, -1]]) {
          const q = p[i], a = p[i - 1], c = p[i + 1], w = widthAt(q, base), y = q[2] || 0;
          const lip = new T.Group(); lip.position.set(q[0], y, q[1]); lip.rotation.y = -Math.atan2(c[1] - a[1], c[0] - a[0]); lip.userData.y0 = y;
          const slab = new T.Mesh(new T.BoxGeometry(0.18, 0.012, w), mat(0x64748b)); slab.position.set(-dir * 0.09, 0.04, 0); slab.rotation.z = dir * 0.28; lip.add(slab);
          for (let k = 0; k < 8; k++) { const m = new T.Mesh(new T.BoxGeometry(0.03, 0.014, w / 8), mat(k % 2 ? 0x111827 : 0xfacc15)); m.position.set(-dir * 0.012, 0.068, (k - 3.5) * (w / 8)); lip.add(m); }
          group.add(lip); props.push(lip);
        }
      }
    };
    const o = new T.Object3D(); o.rotation.order = 'YXZ';
    // balok satuan dipasang dari titik ke titik (mengikuti tanjakan)
    const span = (mesh, i, a, ha, b, hb, y) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 0.02) return false;
      o.position.set((a[0] + b[0]) / 2, (ha + hb) / 2 + y, (a[1] + b[1]) / 2);
      o.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(hb - ha, len)); o.scale.set(Math.hypot(len, hb - ha) + 0.006, 1, 1); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix); return true;
    };
    const many = (geo, material, count) => { const m = new T.InstancedMesh(geo, material, count); m.frustumCulled = false; group.add(m); return m; };
    const roads = [{ path, width: W }, ...(track.forks || [])];
    // tepi yang berada di dalam jalan lain (persimpangan) tidak diberi kerb atau pagar
    const covered = (a, b, h, self) => {
      const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
      return roads.some((r, i) => i !== self && r.path.some((q) => Math.abs((q[2] || 0) - h) < 0.2 && Math.hypot(q[0] - x, q[1] - z) < widthAt(q, r.width) / 2 - 0.02));
    };
    (track.forks || []).forEach((f, j) => {
      const p = f.path, m = p.length, [left, right] = edgesOf(p, f.width, true), outer = edgesOf(p, f.width, true, 0.06), verts = [], index = [], gaps = forkHoles[j];
      const h = (i) => p[i][2] || 0, count = Math.ceil(m / 2);
      for (let i = 0; i < m; i++) {
        verts.push(left[i][0], h(i) + 0.0152, left[i][1], right[i][0], h(i) + 0.0152, right[i][1]);
        if (i < m - 1 && !cutIn(gaps, i)) { const k = i * 2; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); geo.setIndex(index); geo.computeVertexNormals();
      pitAt(p, gaps, left, right, f.width);
      const ribbon = new T.Mesh(geo, mat(0x3f4451, { side: T.DoubleSide, roughness: 0.95 })); ribbon.receiveShadow = true; group.add(ribbon); props.push(ribbon);
      const kerbs = [0xef4444, 0xf8fafc].map((color) => many(new T.BoxGeometry(1, 0.045, 0.06), mat(color), count)), n2 = [0, 0];
      const raised = p.some((q) => q[2] > 0.08), rails = raised ? many(new T.BoxGeometry(1, 0.025, 0.018), mat(0xcbd5e1, { metalness: 0.4 }), count * 2) : null;
      let r = 0;
      for (let i = 0, k = 0; i < m - 1; i += 2, k++) {
        const c = k % 2, to = Math.min(i + 2, m - 1);
        if (cutIn(gaps, i) || cutIn(gaps, i + 1)) continue;
        for (const edge of outer) {
          if (covered(edge[i], edge[to], h(i), j + 1)) continue;
          if (n2[c] < count && span(kerbs[c], n2[c], edge[i], h(i), edge[to], h(to), 0.028)) n2[c]++;
          if (rails && Math.max(h(i), h(to)) > 0.08 && span(rails, r, edge[i], h(i), edge[to], h(to), 0.11)) r++;
        }
      }
      kerbs.forEach((k, i) => { k.count = n2[i]; props.push(k); });
      if (!rails) return;
      rails.count = r; props.push(rails);
      for (let i = 3; i < m; i += 7) {
        const q = p[i];
        if (h(i) <= 0.12 || gaps.some((g) => i >= g.from && i <= g.to) || roads.some((o2) => o2.path.some((w) => (w[2] || 0) < h(i) - 0.2 && Math.hypot(w[0] - q[0], w[1] - q[1]) < widthAt(w, o2.width) / 2 + 0.05))) continue;
        const post = new T.Mesh(new T.CylinderGeometry(0.03, 0.035, h(i), 8), mat(0x64748b)); post.position.set(q[0], h(i) / 2, q[1]); post.userData.y0 = h(i) / 2;
        group.add(post); props.push(post);
      }
    });
    if (n > 1) {
      const [left, right] = edgesOf(path, W, open), verts = [], index = [], segs = open ? n - 1 : n;
      for (let i = 0; i <= segs; i++) {
        const l = left[i % n], r = right[i % n], y = high(i) + 0.016;
        verts.push(l[0], y, l[1], r[0], y, r[1]);
        if (i < segs && !cut(i)) { const k = i * 2; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); geo.setIndex(index); geo.computeVertexNormals();
      road = new T.Mesh(geo, mat(0x3f4451, { side: T.DoubleSide, roughness: 0.95 })); road.receiveShadow = true; group.add(road);
      total = index.length;

      const every = 2, count = Math.ceil(n / every), outer = edgesOf(path, W, open, 0.06);
      curbs = [0xef4444, 0xf8fafc].map((color) => many(new T.BoxGeometry(1, 0.045, 0.06), mat(color), count));
      for (let i = 0, k = 0; i < segs; i += every, k++) {
        const c = k % 2, to = Math.min(i + every, segs);
        if (cut(i) || cut(i + 1)) continue;
        for (const edge of outer) if (used[c] < count && !covered(edge[i], edge[to % n], high(i), 0) && span(curbs[c], used[c], edge[i], high(i), edge[to % n], high(to), 0.028)) used[c]++;
      }
      curbs.forEach((m, i) => { m.count = used[i]; });

      // jalan layang: pagar di kedua tepi dan tiang penyangga
      if (path.some((q) => q[2] > 0.08)) {
        const rails = many(new T.BoxGeometry(1, 0.025, 0.018), mat(0xcbd5e1, { metalness: 0.4 }), count * 2);
        const posts = many(new T.CylinderGeometry(0.03, 0.035, 1, 8), mat(0x64748b), Math.ceil(n / 7));
        let r = 0, p = 0;
        for (let i = 0; i < segs; i += every) {
          const to = Math.min(i + every, segs);
          if (cut(i) || cut(i + 1)) continue;
          if (Math.max(high(i), high(to)) > 0.08) for (const edge of outer) if (!covered(edge[i], edge[to % n], high(i), 0) && span(rails, r, edge[i], high(i), edge[to % n], high(to), 0.11)) r++;
        }
        for (let i = 0; i < n; i += 7) {
          const q = path[i], h = high(i);
          // tanpa tiang bila ada jalan lain di kolongnya
          if (h <= 0.12 || holes.some((g) => i >= g.from && i <= g.to) || roads.some((r) => r.path.some((w) => (w[2] || 0) < h - 0.2 && Math.hypot(w[0] - q[0], w[1] - q[1]) < widthAt(w, r.width) / 2 + 0.05))) continue;
          o.position.set(q[0], h / 2, q[1]); o.rotation.set(0, 0, 0); o.scale.set(1, h, 1); o.updateMatrix(); posts.setMatrixAt(p++, o.matrix);
        }
        rails.count = r; posts.count = p; props.push(rails, posts);
      }

      pitAt(path, holes, left, right, W);

      // garis kotak-kotak melintang dengan dua tiang dan spanduk di sampel ke-i
      const arch = (i, color) => {
        const [sx, sz] = path[i], a = path[idx(i - 1, n, open)], c = path[idx(i + 1, n, open)];
        const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
        const nx = -(c[1] - a[1]) / len, nz = (c[0] - a[0]) / len, yaw = Math.atan2(-nx, nz);
        const post = new T.Group(); post.position.set(sx, high(i), sz); post.rotation.y = -yaw; post.userData.y0 = high(i);
        const w = widthAt(path[i], W);
        for (let k = 0; k < 10; k++) for (let j = 0; j < 2; j++) {
          const m = new T.Mesh(new T.BoxGeometry(0.07, 0.004, w / 10), mat((k + j) % 2 ? 0x111827 : 0xffffff)); m.position.set((j - 0.5) * 0.07, 0.019, (k - 4.5) * (w / 10)); post.add(m);
        }
        for (const s of [-1, 1]) { const m = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.6, 8), mat(0xd1d5db)); m.position.set(0, 0.3, s * (w / 2 + 0.08)); post.add(m); }
        const banner = new T.Mesh(new T.BoxGeometry(0.03, 0.09, w + 0.18), mat(color)); banner.position.y = 0.6; post.add(banner);
        group.add(post); props.push(post);
      };
      if (gate) {
        // sprint: gerbang start hijau dan gerbang finis ungu
        const { start, finish } = marks(n, open);
        arch(start, open ? 0x22c55e : 0x7c3aed);
        if (open) arch(finish, 0x7c3aed);
      }
    }
    PIECES.slice(1).forEach(([key]) => key !== 'gaps' && (track[key] || []).forEach((q) => {
      const m = pieceModel(key), at = n > 1 ? roadAt(track, q[0], q[1]) : { path, width: W, open }, y = n > 1 ? levelAt(at.path, q[0], q[1], at.width) : 0;
      m.position.set(q[0], y, q[1]); m.userData.y0 = y; m.rotation.y = rotOf(key, q, at.path, at.open); group.add(m); props.push(m);
      if (parts[key]) parts[key].push(m);
    }));
    return { group, road, curbs, used, props, parts, total };
  }
  function buildArena(track) {
    const T = env.T, scenery = buildScenery(track), group = scenery.group;
    const pool = (count, make) => Array.from({ length: count }, () => { const m = make(); m.visible = false; group.add(m); return m; });
    const shots = pool(MAXSHOTS, () => {
      const g = new T.Group(), body = new T.Mesh(new T.ConeGeometry(0.035, 0.16, 10), mat(0xef4444, { emissive: 0xf97316, emissiveIntensity: 0.8 }));
      body.rotation.z = -Math.PI / 2; body.position.y = 0.08; g.add(body); return g;
    });
    const drops = pool(MAXDROPS, () => {
      const g = new T.Group(), puddle = new T.Mesh(new T.CircleGeometry(1, 20), mat(0xffffff, { roughness: 0.2, metalness: 0.3 }));
      const mine = new T.Mesh(new T.SphereGeometry(0.055, 12, 8), mat(0x111827, { emissive: 0xdc2626, emissiveIntensity: 0.9 }));
      puddle.rotation.x = -Math.PI / 2; puddle.position.y = 0.022; mine.position.y = 0.05;
      puddle.name = 'pool'; mine.name = 'mine'; g.add(puddle, mine); return g;
    });
    const cars = COLORS.map((c) => {
      const m = carModel(c), shield = new T.Mesh(new T.SphereGeometry(0.19, 16, 12), mat(0x67e8f9, { emissive: 0x22d3ee, emissiveIntensity: 0.5, transparent: true, opacity: 0.3 }));
      shield.position.y = 0.08; shield.visible = false; m.userData.shield = shield; m.add(shield); group.add(m); return m;
    });
    return { ...scenery, cars, shots, drops, fx: Fx && Fx.create(T, group, track, scenery.parts) };
  }
  function reveal(a, k) {
    a.road.geometry.setDrawRange(0, Math.floor((a.total * k) / 6) * 6);
    a.curbs.forEach((m, i) => { m.count = Math.floor(a.used[i] * k); });
    a.props.forEach((p, i) => { const f = clamp((k - (i / a.props.length) * 0.6) / 0.4, 0, 1); p.visible = f > 0; p.position.y = (p.userData.y0 || 0) + (1 - f) * 1.2; });
    a.cars.forEach((c) => { c.userData.ready = k >= 1; });
  }
  /* ---------- minimap: semua jalan dan posisi tiap mobil, utara di atas ---------- */
  const MAPSIZE = 200;
  let map = null;
  function hideMap(id) { if (map && map.id === id) { map.id = map.pose = null; map.el.classList.remove('on'); } }
  function drawMap(id, track, s, seat) {
    if (!map) {
      const el = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
      el.className = 'rcmap'; el.width = el.height = Math.round(MAPSIZE * dpr);
      el.getContext('2d').scale(dpr, dpr); document.body.append(el);
      map = { el, id: null, pose: null };
    }
    const pose = JSON.stringify([track.path.length, track.forks.length, seat, s.cars.map((c) => [c.x.toFixed(2), c.z.toFixed(2), c.a.toFixed(1)])]);
    if (map.id === id && map.pose === pose) return;
    map.id = id; map.pose = pose; map.el.classList.add('on');
    const g = map.el.getContext('2d'), roads = [{ path: track.path, width: track.width, open: track.sprint }, ...track.forks.map((f) => ({ ...f, open: true }))];
    const at = fitMap(roads.flatMap((r) => r.path), MAPSIZE);
    g.clearRect(0, 0, MAPSIZE, MAPSIZE); g.lineCap = g.lineJoin = 'round';
    // garis tepi semua jalan dulu, baru aspalnya, supaya persimpangan menyatu
    for (const [color, extra] of [['#e2e8f0', 3], ['#475569', 0]]) {
      g.strokeStyle = color;
      for (const r of roads) {
        // digambar per potongan karena tiap ruas boleh berbeda lebar
        for (let i = 0; i < r.path.length - (r.open ? 1 : 0); i++) {
          const q = r.path[i], next = r.path[(i + 1) % r.path.length];
          g.lineWidth = Math.max(3, widthAt(q, r.width) * at.scale) + extra; g.beginPath();
          g.moveTo(...at(q[0], q[1])); g.lineTo(...at(next[0], next[1])); g.stroke();
        }
      }
    }
    // celah lompat tampak sebagai potongan gelap
    for (const r of [{ path: track.path, width: track.width, holes: track.holes }, ...track.forks]) {
      for (const { from, to } of r.holes || []) {
        g.strokeStyle = '#020617'; g.lineCap = 'butt'; g.lineWidth = Math.max(3, widthAt(r.path[from], r.width) * at.scale); g.beginPath();
        g.moveTo(...at(r.path[from][0], r.path[from][1])); g.lineTo(...at(r.path[to][0], r.path[to][1])); g.stroke();
      }
    }
    const { start, finish } = marks(track.path.length, track.sprint);
    for (const [i, color] of track.sprint ? [[start, '#22c55e'], [finish, '#a855f7']] : [[0, '#a855f7']]) {
      const [x, y] = at(track.path[i][0], track.path[i][1]);
      g.fillStyle = color; g.fillRect(x - 3, y - 3, 6, 6);
    }
    // mobil sendiri digambar terakhir supaya selalu di atas
    s.cars.map((car, i) => [car, i]).sort((a, b) => (a[1] === seat) - (b[1] === seat)).forEach(([car, i]) => {
      const [x, y] = at(car.x, car.z), k = i === seat ? 1.4 : 1;
      g.save(); g.translate(x, y); g.rotate(car.a);
      g.beginPath(); g.moveTo(7 * k, 0); g.lineTo(-5 * k, -4.5 * k); g.lineTo(-5 * k, 4.5 * k); g.closePath();
      g.fillStyle = CSS[i]; g.strokeStyle = i === seat ? '#fff' : '#0f172a'; g.lineWidth = i === seat ? 2 : 1; g.fill(); g.stroke(); g.restore();
    });
  }
  function drop(id) {
    hideMap(id);
    const a = arenas.get(id); if (!a) return;
    env.scene.remove(a.group);
    a.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    arenas.delete(id);
  }
  game.sweep = (seen) => {
    let changed = false;
    for (const id of arenas.keys()) if (!seen.has(id)) { drop(id); changed = true; }
    return changed;
  };
  game.draw = (e, t, dt, seat) => {
    if (!env.scene) return false;
    const key = game.ctxKey(t.ctx), track = trackOf(t.ctx);
    if (track && seat >= 0) drawMap(e.id, track, t.s, seat); else hideMap(e.id);
    let a = arenas.get(e.id), changed = false;
    if (a && a.key !== key) { drop(e.id); a = null; changed = true; }
    if (!a) {
      if (!track) return changed;
      a = { ...buildArena(track), key, rise: rising === e.id ? 0 : 1, knock: 0 };
      if (rising === e.id) rising = null;
      env.scene.add(a.group); arenas.set(e.id, a); reveal(a, a.rise); changed = true;
    }
    if (a.rise < 1) {
      a.rise = Math.min(1, a.rise + dt / 3); reveal(a, a.rise); changed = true;
      a.knock -= dt;
      if (a.knock <= 0 && window.SFX) { a.knock = 0.22; window.SFX.step(true); }
      if (a.rise >= 1) env.note('Arena balap selesai dibangun');
    }
    const s = t.s;
    if (s.phase === 'race' || s.phase === 'count') {
      a.parts.spinners.forEach((m, i) => { const bar = m.getObjectByName('bar'); bar.rotation.y = -(s.time * 2 + i); });
      a.parts.boxes.forEach((m) => { m.rotation.y += dt * 2; });
      changed = true;
    }
    const toggle = (m, show) => { if (m.visible !== show) { m.visible = show; changed = true; } };
    if (a.rise >= 1) a.parts.boxes.forEach((m, i) => toggle(m, s.phase !== 'race' || s.time >= (s.taken[i] || 0)));
    a.shots.forEach((m, i) => {
      const q = s.shots[i]; toggle(m, !!q);
      if (!q) return;
      const body = m.children[0].material, color = Weapons.colorOf(q.e);
      body.color.set(color); body.emissive.set(color); m.position.set(q.x, q.h || 0, q.z); m.rotation.y = -q.a; changed = true;
    });
    a.drops.forEach((m, i) => {
      const q = s.drops[i]; toggle(m, !!q);
      if (!q) return;
      m.position.set(q.x, q.h || 0, q.z);
      const [puddle, mine] = m.children, color = Weapons.colorOf(q.e);
      puddle.visible = q.k === 'pool'; mine.visible = q.k === 'mine'; puddle.scale.setScalar(q.r || 0.17);
      puddle.material.color.set(color); mine.material.emissive.set(color);
    });
    const poses = a.fx && a.fx.update(s, dt, a.rise >= 1);
    if (poses && poses.active) changed = true;
    a.cars.forEach((m, i) => {
      const car = s.cars[i], show = !!car && !!m.userData.ready;
      toggle(m, show);
      if (!show) return;
      toggle(m.userData.shield, car.shield > 0);
      const o = (poses && poses.cars[i]) || { y: 0, yaw: 0, roll: 0, pitch: 0, sx: 1, sy: 1 };
      // tinggi diambil di hidung dan ekor mobil, jadi dongakannya berubah halus di tanjakan
      const end = (k) => heightOf({ x: car.x + Math.cos(car.a) * k, z: car.z + Math.sin(car.a) * k, prog: car.prog }, track);
      const slope = Math.atan2(end(0.12) - end(-0.12), 0.24), high = heightOf(car, track);
      const sink = car.fall > 0 ? 1 - car.fall / FALL : 0;
      const y = 0.015 + high - sink * (high + 0.2) + (car.air > 0 ? Math.sin(clamp(1 - car.air / (car.hang || AIR), 0, 1) * Math.PI) * 0.3 : 0) + o.y, pitch = o.pitch + slope - sink * 0.9;
      const turn = -car.a + (car.spin || 0) * Math.PI * 4 + o.yaw;
      const pose = [car.x, y, car.z, turn, o.roll, pitch, o.sx, o.sy].map((v) => v.toFixed(4)).join();
      if (m.userData.pose === pose) return;
      m.userData.pose = pose; m.rotation.order = 'YXZ';
      m.position.set(car.x, y, car.z); m.rotation.set(o.roll, turn, pitch); m.scale.set(o.sx, o.sy, o.sx); changed = true;
    });
    return changed;
  };

  /* ---------- membangun arena dari sudut pandang orang pertama ---------- */
  let b = null, hud = null, status = null, syncHud = null;
  // gambar katalog: titik lintasan berupa sepotong jalan, sisanya model potongannya sendiri
  function thumbModel(key) {
    if (key !== 'pts' && key !== 'roads') return pieceModel(key);
    const T = env.T, g = new T.Group();
    const add = (w, h, d, color, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color)); m.position.set(x, y, z); g.add(m); return m; };
    if (key === 'roads') {
      add(0.22, 0.02, 0.75, 0x3f4451, -0.2, 0.01, 0);
      add(0.16, 0.02, 0.34, 0x64748b, 0.02, 0.012, 0.18).rotation.y = -0.75;
      add(0.16, 0.02, 0.34, 0x64748b, 0.02, 0.012, -0.18).rotation.y = 0.75;
      add(0.16, 0.02, 0.22, 0x64748b, 0.14, 0.012, 0);
      return g;
    }
    add(0.5, 0.02, 0.7, 0x3f4451, 0, 0.01, 0);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add(0.06, 0.045, 0.175, i % 2 ? 0xf8fafc : 0xef4444, s * 0.28, 0.022, -0.2625 + i * 0.175);
    add(0.08, 0.26, 0.08, 0xfacc15, 0, 0.15, 0);
    return g;
  }
  // panel bangun ala katalog furnitur: klik gambar potongan, lalu taruh dengan mouse
  function buildHud() {
    const el = (tag, cls, txt) => { const n = document.createElement(tag); n.className = cls || ''; n.textContent = txt || ''; return n; };
    const lab = (icon, text) => (window.DDIcon ? window.DDIcon.label(icon, text) : [text]);
    const btn = (text, fn, cls, icon) => {
      const n = el('button', cls);
      n.append(...(icon ? lab(icon, text) : [text]));
      n.addEventListener('click', () => { if (b) fn(); n.blur(); });
      return n;
    };
    const row = (...items) => { const r = el('div', 'eb-row'); r.append(...items); return r; };
    const key = (k) => () => builder.key({ key: k });
    const card = (name, model, fn) => {
      const n = btn(name, fn, 'eb-fb'), url = model && env.icon && env.icon(model());
      if (url) { const im = el('img', 'eb-ic'); im.src = url; im.alt = ''; n.prepend(im); }
      return n;
    };
    hud = el('div', 'editbar buildbar rcbar');
    status = el('div', 'bb-status');
    const tools = PIECES.map(([id, name], i) => card(name, () => thumbModel(id), () => builder.pick(i)));
    const forkTool = card('Jalur cabang', () => thumbModel('roads'), () => builder.pick(FORK));
    const widthTool = card('Lebar ruas', () => thumbModel('pts'), () => builder.pick(FORK + 1));
    const eraser = card('Hapus', null, () => builder.pick(-1));
    if (window.DDIcon) eraser.prepend(window.DDIcon('trash'));
    const mode = btn('', key('v')), lapDown = btn('Lap −', () => builder.key({ key: 'l', shiftKey: true })), lapUp = btn('Lap +', key('l'));
    syncHud = () => {
      tools.forEach((n, i) => n.classList.toggle('on', !b.erasing && b.tool === i));
      eraser.classList.toggle('on', b.erasing);
      forkTool.classList.toggle('on', !b.erasing && b.tool === FORK);
      widthTool.classList.toggle('on', !b.erasing && b.tool === FORK + 1);
      mode.textContent = 'Mode: ' + (b.data.sprint ? 'Sprint' : 'Sirkuit ' + b.data.laps + ' lap');
      lapDown.disabled = lapUp.disabled = !!b.data.sprint;
    };
    hud.append(el('b', 'bb-title', 'Bangun arena balap'), status, row(...tools, forkTool, widthTool, eraser),
      row(btn('Putar tembok', key('q'), '', 'rotate-ccw'), btn('Putar tembok', key('e'), '', 'rotate-cw'),
        btn('Naikkan jalan', () => builder.tilt(HSTEP, false, true)), btn('Turunkan jalan', () => builder.tilt(-HSTEP, false, true)),
        btn('Template', key('t'))),
      row(btn('Celah −', () => builder.gapSize(-1, true)), btn('Celah +', () => builder.gapSize(1, true))),
      row(mode, lapDown, lapUp),
      row(btn('Urungkan', () => builder.undo(), '', 'undo'), btn('Build (Enter)', () => builder.build(), 'eb-ok', 'check'), btn('Batal (Esc)', () => builder.stop())),
      el('div', 'eb-hint', 'Pilih potongan, arahkan mouse ke tanah, lalu klik untuk menaruh · klik kanan urungkan'),
      el('div', 'eb-hint', 'Kamera melayang: WASD/panah geser (Shift cepat) · seret putar dan miringkan · scroll zoom'),
      el('div', 'eb-hint', 'Titik pertama jadi start (di sprint, titik terakhir finis); klik di atas jalan untuk menyisipkan titik'),
      el('div', 'eb-hint', 'Jalur cabang (J): klik di jalan utama, klik titik belokannya, lalu klik lagi di jalan utama'),
      el('div', 'eb-hint', 'Lebar ruas: pilih alatnya lalu klik ruas jalan (atau tekan R) untuk ganti normal, lebar, sempit'),
      el('div', 'eb-hint', 'Celah lompat: Q/E atau tombol Celah mengatur lebarnya; arahkan ke celah yang sudah ada untuk mengubah yang itu'),
      el('div', 'eb-hint', 'C/Z naik-turunkan titik di bawah kursor (arahkan ke kaki tiangnya) · Shift+C/Z seluruh arena · G hapus di bawah kursor'));
    document.body.append(hud);
  }
  const copy = (d) => JSON.parse(JSON.stringify(d));
  const remember = () => { b.history.push(copy(b.data)); if (b.history.length > 60) b.history.shift(); b.dirty = true; };
  const disposeAll = (root) => root.traverse((o) => { if (o.isMesh || o.isLine) { o.geometry.dispose(); o.material.dispose(); if (o.isInstancedMesh) o.dispose(); } });
  const BLUE = 0x38bdf8, BAD = 0xef4444, HOLD = 0xfacc15;
  // model asli dijadikan hologram blueprint: isi tembus pandang ditambah garis rusuk
  function blueprint(root, color, opacity = 0.3) {
    const T = env.T, shared = { color, transparent: true, depthWrite: false, toneMapped: false };
    const fill = new T.MeshBasicMaterial({ ...shared, opacity, side: T.DoubleSide }), line = new T.LineBasicMaterial({ ...shared, opacity: 0.95 });
    const meshes = [];
    root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const m of meshes) {
      m.material.dispose(); m.material = fill; m.castShadow = m.receiveShadow = false;
      if (!m.isInstancedMesh) m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry, 25), line));
    }
    return root;
  }
  // alas kertas gambar berkotak-kotak di bawah seluruh rancangan
  function sheet(spots) {
    const T = env.T, g = new T.Group(), M = 0.8;
    const xs = spots.map((q) => q[0]), zs = spots.map((q) => q[1]);
    const x0 = Math.floor(Math.min(...xs) - M), x1 = Math.ceil(Math.max(...xs) + M), z0 = Math.floor(Math.min(...zs) - M), z1 = Math.ceil(Math.max(...zs) + M);
    const paper = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), new T.MeshBasicMaterial({ color: 0x1e3a8a, transparent: true, opacity: 0.45, depthWrite: false }));
    paper.rotation.x = -Math.PI / 2; paper.position.set((x0 + x1) / 2, 0.006, (z0 + z1) / 2);
    const pts = [];
    for (let x = x0; x <= x1; x += 0.5) pts.push(new T.Vector3(x, 0.009, z0), new T.Vector3(x, 0.009, z1));
    for (let z = z0; z <= z1; z += 0.5) pts.push(new T.Vector3(x0, 0.009, z), new T.Vector3(x1, 0.009, z));
    const grid = new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.35, depthWrite: false }));
    g.add(paper, grid); return g;
  }
  // arena yang sudah jadi disembunyikan selagi diubah, supaya tidak menumpuk dengan blueprint
  const showBuilt = (id, on) => { const a = arenas.get(id); if (a) a.group.visible = on; };
  const tooClose = (list, x, z) => list.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.8);
  const builder = {
    get active() { return !!b; },
    start(ent) {
      if (!env.T || env.visiting() || !ent) return;
      builder.stop();
      const old = cleanTrack(ent.c), data = { width: old ? old.width : W, laps: old ? old.laps : LAPS, sprint: !!old && old.sprint };
      PIECES.forEach(([key]) => { data[key] = old ? copy(old[key]) : []; });
      data.roads = old ? copy(old.roads) : [];
      b = { ent, data, tool: 0, rot: 0, shape: 0, height: 0, gap: GAP, draft: [], history: [], group: new env.T.Group(), at: null, dirty: true };
      b.group.userData.dyn = true;
      b.ghost = new env.T.Mesh(new env.T.TorusGeometry(0.5, 0.035, 6, 32), mat(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 0.9 }));
      b.ghost.rotation.x = Math.PI / 2; b.marks = new env.T.Group(); b.hold = new env.T.Group(); b.group.add(b.ghost, b.marks, b.hold); env.scene.add(b.group);
      if (!hud) buildHud();
      // kamera melayang di atas arena yang diubah, atau di depan pemain bila arenanya baru
      const p = env.player, xs = data.pts.map((q) => q[0]), zs = data.pts.map((q) => q[1]), mid = (v) => (Math.min(...v) + Math.max(...v)) / 2;
      const size = xs.length ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) : 0;
      b.cam = { x: xs.length ? mid(xs) : p.x - Math.sin(p.yaw) * 3, z: zs.length ? mid(zs) : p.z - Math.cos(p.yaw) * 3, yaw: p.yaw, pitch: 0.95, dist: clamp(size * 1.1 + 3, 6, 20) };
      // kursor dibebaskan supaya katalog bisa diklik, seperti mode edit furnitur
      if (env.free) env.free();
      hud.classList.add('on'); env.note('Mode bangun arena: pilih potongan di katalog, lalu klik di tanah');
    },
    pick(i) { if (b) { b.erasing = i < 0; if (i >= 0) b.tool = i; if (i !== FORK) b.draft = []; b.dirty = true; } },
    // ganti lebar ruas (jalan utama atau cabang) yang ada di titik bidik
    widen(at) {
      if (!b) return;
      const hit = at && segmentAt(b.data, at[0], at[1]);
      if (!hit) { env.note('Arahkan ke ruas jalan yang mau diubah lebarnya'); return; }
      remember();
      env.note('Lebar ruas: ' + WIDTHNAMES[WIDTHS.indexOf(cycleWidth(b.data, hit))]);
      if (window.SFX) window.SFX.click();
    },
    stop() {
      if (!b) return;
      showBuilt(b.ent.id, true); env.scene.remove(b.group); disposeAll(b.group);
      b = null; if (hud) hud.classList.remove('on');
    },
    click() {
      if (!b || !b.at) return;
      if (b.erasing) { builder.erase(); return; }
      const [key, name, max] = toolOf(b.tool), list = b.data[key];
      const [x, z] = b.at.map((v) => Math.round(v * 100) / 100);
      if (key === 'widen') { builder.widen(b.at); return; }
      if (!env.canPlace(x, z)) { env.note('Taruh di halaman yang kosong'); return; }
      if (list.length >= max) { env.note(name + ' sudah maksimal'); return; }
      if (key === 'roads') { draw(x, z); return; }
      if (key === 'pts' && tooClose(list, x, z)) { env.note('Terlalu dekat dengan titik lain'); return; }
      if (key === 'gaps' && !gapSpot(x, z)) { env.note('Taruh di atas jalan, jauh dari start, finis, dan celah lain'); return; }
      remember();
      const target = b.data[key];
      if (key === 'pts') insertPoint(target, x, z, b.height, b.data.width, b.data.sprint);
      else if (key === 'gaps') target.push(gapSpot(x, z));
      else target.push(key === 'walls' ? [x, z, wallAngle()] : [x, z]);
      if (window.SFX) window.SFX.click();
    },
    undo() {
      if (!b) return;
      if (b.draft.length) { b.draft.pop(); b.dirty = true; } else if (b.history.length) { b.data = b.history.pop(); b.dirty = true; }
    },
    erase() {
      if (!b || !b.at) return;
      const before = copy(b.data);
      if (!removeNearest(b.data, b.at[0], b.at[1])) { env.note('Tidak ada potongan di titik bidik'); return; }
      b.history.push(before); b.dirty = true;
    },
    build() {
      if (!b) return;
      if (b.data.pts.length < MINPTS) { env.note('Minimal ' + MINPTS + ' titik lintasan'); return; }
      if (b.draft.length) { env.note('Selesaikan cabang dulu: klik di jalan utama (Esc membatalkannya)'); return; }
      const path = pathOf(b.data.pts, b.data.width, b.data.sprint), forks = branchesOf(b.data.roads, path, b.data.width, b.data.sprint);
      if (forks.includes(null)) { env.note('Ada cabang merah yang tidak tersambung ke jalan utama. Hapus atau geser jalannya.'); return; }
      if ([path, ...forks.map((f) => f.path)].some((p) => p.some(([x, z]) => !env.canPlace(x, z)))) { env.note('Lintasan menabrak rumah atau benda. Geser titiknya.'); return; }
      const ent = b.ent, track = copy(b.data);
      builder.stop(); rising = ent.id; env.save(ent, track);
    },
    // naik/turunkan titik yang dibidik; bila tidak membidik titik, atur tinggi titik berikutnya
    tilt(step, all, nextOnly) {
      if (!b) return;
      const lift = (q) => withH(q, (q[2] || 0) + step), clampH = (v) => clamp(v, 0, MAXH);
      const near = b.at && !nextOnly ? b.data.pts.findIndex((q) => Math.hypot(q[0] - b.at[0], q[1] - b.at[1]) < 0.35) : -1;
      let fork = null;
      if (b.at && !nextOnly && near < 0) b.data.roads.forEach((r, j) => r.pts.slice(1, -1).forEach((q, i) => { if (Math.hypot(q[0] - b.at[0], q[1] - b.at[1]) < 0.35) fork = [j, i + 1]; }));
      if (all) { remember(); b.data.pts = b.data.pts.map(lift); b.data.roads = b.data.roads.map((r) => ({ ...r, pts: r.pts.map(lift) })); b.height = clampH(b.height + step); }
      else if (near >= 0) { remember(); b.data.pts[near] = lift(b.data.pts[near]); }
      else if (fork) { remember(); const pts = b.data.roads[fork[0]].pts; pts[fork[1]] = lift(pts[fork[1]]); }
      else { b.height = clampH(b.height + step); b.dirty = true; }
      env.note((all ? 'Seluruh arena ' + (step > 0 ? 'dinaikkan' : 'diturunkan') : fork ? 'Titik cabang: ' + (b.data.roads[fork[0]].pts[fork[1]][2] || 0) + ' m' : 'Tinggi ' + (near >= 0 ? 'titik ' + (near + 1) + ': ' + (b.data.pts[near][2] || 0) : 'titik berikutnya: ' + b.height) + ' m'));
    },
    // lebar celah: yang sedang dibidik diubah; bila tidak membidik celah, untuk celah berikutnya
    gapSize(step, nextOnly) {
      if (!b) return;
      const { gaps, width, sprint } = b.data;
      const near = b.at && !nextOnly ? gaps.findIndex(([x, z, half]) => Math.hypot(x - b.at[0], z - b.at[1]) < half * SPACING + 0.2) : -1;
      const half = clamp((near >= 0 ? gaps[near][2] : b.gap) + step, 1, GAPMAX);
      if (near >= 0) {
        const next = gaps.map((q, i) => (i === near ? [q[0], q[1], half] : q)), path = previewPath(), forks = previewForks(path);
        const count = (list) => roadGaps(list, path, width, forks, sprint).flat().length;
        if (count(next) < count(gaps)) { env.note('Tidak muat: terlalu dekat start, finis, atau celah lain'); return; }
        if (half !== gaps[near][2]) { remember(); b.data.gaps = next; }
      }
      b.gap = half; b.dirty = true;
      env.note('Lebar celah: ' + gapLength(half));
    },
    // true = tombol sudah dipakai mode bangun arena
    key(e) {
      if (!b) return false;
      const k = e.key.toLowerCase();
      if (/^[0-9]$/.test(k)) builder.pick((Number(k) + 9) % 10);
      else if (k === 'j') builder.pick(FORK);
      else if (k === 'escape' && b.draft.length) { b.draft = []; b.dirty = true; }
      else if (k === 'q' || k === 'e') {
        if (!b.erasing && toolOf(b.tool)[0] === 'gaps') builder.gapSize(k === 'e' ? 1 : -1);
        else { b.rot += k === 'q' ? 1 : -1; b.dirty = true; }
      }
      else if (k === 'r') builder.widen(b.at);
      else if (k === 'c' || k === 'z') builder.tilt(k === 'c' ? HSTEP : -HSTEP, e.shiftKey);
      else if (k === 'v') { remember(); b.data.sprint = !b.data.sprint; env.note(b.data.sprint ? 'Mode sprint: dari titik pertama ke titik terakhir' : 'Mode sirkuit: ' + b.data.laps + ' lap'); }
      else if (k === 'l') {
        if (b.data.sprint) env.note('Sprint tidak memakai lap (V untuk sirkuit)');
        else { remember(); b.data.laps = mod(b.data.laps - 1 + (e.shiftKey ? -1 : 1), MAXLAPS) + 1; env.note('Jumlah lap: ' + b.data.laps); }
      }
      else if (k === 't' && b.at) { remember(); b.data.pts = shapePts(b.shape++, b.at[0], b.at[1]).map((q) => withH(q, b.height)); b.data.roads = []; b.draft = []; env.note('Template: ' + SHAPES[(b.shape - 1) % SHAPES.length][0]); }
      else if (k === 'g') builder.erase();
      else if (k === 'enter') builder.build();
      else if (k === 'backspace' || k === 'delete') builder.undo();
      else if (k === 'x' || k === 'escape') builder.stop();
      else return false;
      return true;
    },
    // kamera melayang: seret memutar, roda mouse zoom, WASD/panah menggeser
    orbit(dx, dy) { if (b) { b.cam.yaw -= dx * 0.005; b.cam.pitch = clamp(b.cam.pitch + dy * 0.004, 0.35, 1.5); } },
    zoom(delta) { if (b) b.cam.dist = clamp(b.cam.dist * Math.exp(delta * 0.001), 2, 28); },
    fly(dt, keys) {
      if (!b) return null;
      const c = b.cam, on = (...k) => (k.some((v) => keys.has(v)) ? 1 : 0);
      c.yaw += (on('arrowleft') - on('arrowright')) * dt * 1.8;
      const f = on('w', 'arrowup') - on('s', 'arrowdown'), r = on('d') - on('a'), sp = (c.dist * 0.7 * (on('shift') ? 2 : 1) * dt) / (Math.hypot(f, r) || 1);
      const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), flat = Math.cos(c.pitch) * c.dist;
      c.x = clamp(c.x + (cos * r - sin * f) * sp, -26, 26); c.z = clamp(c.z - (sin * r + cos * f) * sp, -27, 27);
      return { pos: [c.x + sin * flat, Math.sin(c.pitch) * c.dist, c.z + cos * flat], look: [c.x, 0, c.z] };
    },
    // hasil true bila perlu gambar ulang
    update() {
      if (!b) return false;
      if (!b.ent.g.parent) { builder.stop(); return true; }
      showBuilt(b.ent.id, false);
      // hologram mengikuti kursor; tanpa kursor (di atas panel/langit) jatuh ke tengah pandangan
      const at = (env.cursor && env.cursor()) || [b.cam.x, b.cam.z];
      const moved = !b.at || Math.hypot(at[0] - b.at[0], at[1] - b.at[1]) > 0.01 || Math.abs(b.cam.yaw - b.yaw) > 0.02;
      if (!moved && !b.dirty) return false;
      b.at = at; b.yaw = b.cam.yaw;
      const [key, name, max] = toolOf(b.tool), point = key === 'pts' || key === 'roads';
      b.ghost.position.set(at[0], 0.05 + (point ? b.height : 0), at[1]);
      const ok = !b.erasing && (key === 'widen' ? !!segmentAt(b.data, at[0], at[1])
        : env.canPlace(at[0], at[1]) && b.data[key].length < max && !(key === 'pts' && tooClose(b.data.pts, at[0], at[1])) && (key !== 'gaps' || !!gapSpot(at[0], at[1])));
      b.ghost.material.color.set(ok ? BLUE : BAD); b.ghost.material.emissive.set(ok ? BLUE : BAD);
      b.ghost.scale.setScalar(!b.erasing && point ? (key === 'pts' ? b.data.width : W) : 0.4);
      const redraw = b.dirty;
      if (b.dirty) { b.dirty = false; preview(); syncHud(); }
      if (b.erasing) { b.ghost.position.y = 0.05; disposeAll(b.hold); b.hold.clear(); b.held = null; }
      else hold(key, ok, at, redraw);
      const count = b.data.pts.length;
      const tool = key === 'widen' ? 'Alat: ' + name + ' · klik ruas jalan' : 'Alat: ' + name + ' (' + (b.data[key] || []).length + '/' + max + ')';
      status.textContent = (b.erasing ? 'Hapus: klik potongan atau kaki tiang titik' : tool) + ' · ' + (b.data.sprint ? 'sprint' : 'sirkuit ' + b.data.laps + ' lap')
        + (key === 'roads' && !b.erasing ? (b.draft.length ? ' · klik titik belokan, akhiri di jalan utama' : ' · mulai dari jalan utama') : '')
        + (key === 'gaps' && !b.erasing ? ' · lebar celah ' + gapLength(b.gap) : '')
        + (b.height ? ' · tinggi ' + b.height + ' m' : '')
        + (b.blocked ? ' · merah: lintasan menabrak rumah/benda' : count < MINPTS ? ' · butuh ' + (MINPTS - count) + ' titik lagi' : ' · Enter untuk Build');
      return true;
    },
  };
  // tembok melintang terhadap arah pandang, diputar per 15° dengan Q/E
  const wallAngle = () => Math.round((b.rot * Math.PI / 12 - b.cam.yaw) * 100) / 100;
  const previewPath = () => (b.data.pts.length > 1 ? pathOf(b.data.pts, b.data.width, b.data.sprint) : b.data.pts);
  const previewForks = (path) => branchesOf(b.data.roads, path, b.data.width, b.data.sprint).filter(Boolean);
  const toolOf = (i) => PIECES[i] || (i === FORK ? ['roads', 'Jalur cabang', MAXROADS] : ['widen', 'Lebar ruas', 0]);
  const onMain = (at) => b.data.pts.length >= MINPTS && !!at && within(previewPath(), at[0], at[1], b.data.width);
  // satu klik saat menggambar cabang: mulai di jalan utama, titik belokan, lalu berakhir di jalan utama
  function draw(x, z) {
    const main = onMain([x, z]), path = previewPath();
    const snap = () => path[nearest(path, x, z).i].slice(0, 2).map((v) => Math.round(v * 100) / 100);
    if (!b.draft.length) {
      if (!main) { env.note('Mulai cabang dengan klik di atas jalan utama'); return; }
      b.draft = [snap()];
    } else if (main) {
      if (b.draft.length < 2) { env.note('Klik dulu minimal satu titik di luar jalan utama'); return; }
      const road = { pts: [...b.draft, snap()], width: W };
      if (!branchesOf([road], path, b.data.width, b.data.sprint)[0]) { env.note('Ujungnya terlalu dekat dengan pangkal cabang'); return; }
      remember(); b.data.roads.push(road); b.draft = [];
    } else {
      if (b.draft.length >= MAXBRANCH - 1) { env.note('Titik cabang sudah maksimal'); return; }
      if (tooClose(b.draft, x, z)) { env.note('Terlalu dekat dengan titik lain'); return; }
      b.draft.push(withH([x, z], b.height));
    }
    b.dirty = true;
    if (window.SFX) window.SFX.click();
  }
  // celah hanya bisa ditaruh di ruas jalan yang memenuhi syarat; posisinya ditempelkan ke tengah jalan
  function gapSpot(x, z) {
    const path = previewPath(), forks = previewForks(path), { gaps, width, sprint } = b.data;
    if (path.length < 2) return null;
    const road = roadAt({ path, width, sprint, forks }, x, z), near = nearest(road.path, x, z), q = road.path[near.i];
    if (near.d > widthAt(q, road.width) / 2 + 0.1) return null;
    const spot = [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100, b.gap];
    const count = (list) => roadGaps(list, path, width, forks, sprint).flat().length;
    return count([...gaps, spot]) > count(gaps) ? spot : null;
  }
  // hologram benda yang sedang dipegang; untuk titik lintasan: bentuk jalan bila titik itu ditaruh
  function hold(key, ok, at, redraw) {
    const T = env.T, point = key === 'pts' || key === 'roads';
    const moved = (point || key === 'widen') && (!b.heldAt || Math.hypot(at[0] - b.heldAt[0], at[1] - b.heldAt[1]) > 0.12);
    if (redraw || moved || b.held !== key + ok + b.height) {
      disposeAll(b.hold); b.hold.clear(); b.held = key + ok + b.height; b.heldAt = at;
      let model;
      if (point) {
        const tall = b.height + 0.4;
        model = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, tall, 12), mat(HOLD)); model.position.y = tall / 2;
        model = new T.Group().add(model);
        if (key === 'roads') {
          if (ok && b.draft.length) {
            const road = blueprint(buildScenery({ width: W, sprint: true, path: pathOf([...b.draft, withH(at, b.height)], W, true) }, false).group, HOLD, 0.18);
            road.position.y = 0.006; b.hold.add(road);
          }
        } else if (ok && b.data.pts.length) {
          const { width, sprint } = b.data, next = insertPoint(b.data.pts.slice(), at[0], at[1], b.height, width, sprint);
          const road = blueprint(buildScenery({ width, sprint, path: pathOf(next, width, sprint) }, false).group, HOLD, 0.18);
          road.position.y = 0.006; b.hold.add(road);
        }
      } else if (key === 'widen') {
        // ruas yang dibidik disorot
        const hit = segmentAt(b.data, at[0], at[1]);
        if (hit) b.hold.add(blueprint(buildScenery({ width: hit.width, sprint: true, path: hit.path }, false).group, HOLD, 0.35));
        model = new T.Group();
      } else model = pieceModel(key, b.gap);
      b.mark = blueprint(model, ok ? HOLD : BAD, 0.45);
      b.hold.add(b.mark);
    }
    const on = !point && b.data.pts.length > 1 ? roadAt({ path: previewPath(), width: b.data.width, sprint: b.data.sprint, forks: branchesOf(b.data.roads, previewPath(), b.data.width, b.data.sprint).filter(Boolean) }, at[0], at[1]) : { path: previewPath(), width: b.data.width, open: b.data.sprint };
    b.mark.position.set(at[0], point ? 0 : levelAt(on.path, at[0], at[1], on.width), at[1]);
    b.mark.rotation.y = key === 'walls' ? -wallAngle() : key === 'boosts' || key === 'ramps' || key === 'gaps' ? boostYaw(on.path, at[0], at[1], on.open) : 0;
  }
  // seluruh rancangan digambar sebagai arena utuh bergaya blueprint
  function preview() {
    const T = env.T, data = b.data, path = previewPath();
    disposeAll(b.marks); b.marks.clear();
    const resolved = branchesOf(data.roads, path, data.width, data.sprint), forks = resolved.filter(Boolean);
    b.blocked = data.pts.length > 1 && [path, ...forks.map((f) => f.path)].some((p) => p.some(([x, z]) => !env.canPlace(x, z)));
    const spots = [path, ...PIECES.map(([key]) => data[key]), ...data.roads.map((r) => r.pts), b.draft].flat();
    if (!spots.length) return;
    b.marks.add(sheet(spots), blueprint(buildScenery({ ...data, path, forks }).group, b.blocked ? BAD : BLUE));
    // cabang yang ujungnya lepas dari jalan utama digambar merah
    data.roads.forEach((r, i) => {
      if (!resolved[i]) b.marks.add(blueprint(buildScenery({ width: r.width, sprint: true, path: pathOf(r.pts, r.width, true) }, false).group, BAD));
    });
    [...data.roads.flatMap((r) => r.pts.slice(1, -1)), ...b.draft].forEach(([x, z, h = 0]) => {
      const m = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, h + 0.18, 10), mat(0)); m.position.set(x, (h + 0.18) / 2, z);
      b.marks.add(blueprint(new T.Group().add(m), 0xa855f7, 0.55));
    });
    data.pts.forEach(([x, z, h = 0], i) => {
      const tall = h + (i ? 0.22 : 0.45), m = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, tall, 10), mat(0)); m.position.set(x, tall / 2, z);
      // tiang hijau = start, merah = finis (khusus sprint)
      const end = data.sprint && i === data.pts.length - 1;
      b.marks.add(blueprint(new T.Group().add(m), !i ? 0x22c55e : end ? BAD : BLUE, 0.55));
    });
  }
  addEventListener('keydown', (e) => {
    if (!b || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    if (e.repeat && e.key === 'Enter') return;
    if (builder.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // tiang pos balap: bendera kotak-kotak dan remote di atas meja kecil
  function buildPost(T) {
    const { box, part } = window.DDPartyApp, g = new T.Group();
    box(T, g, 0.5, 0.05, 0.34, 0x5b3a24, 0, 0.62, 0);
    for (const x of [-0.2, 0.2]) box(T, g, 0.05, 0.6, 0.05, 0x374151, x, 0.3, 0);
    box(T, g, 0.2, 0.05, 0.14, 0x111827, -0.06, 0.67, 0.04);
    for (const x of [-0.1, -0.02]) part(T, g, new T.CylinderGeometry(0.018, 0.018, 0.05, 8), 0xef4444, x, 0.715, 0.04);
    part(T, g, new T.CylinderGeometry(0.018, 0.018, 1.5, 8), 0xd1d5db, 0.2, 0.75, -0.14);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) box(T, g, 0.09, 0.08, 0.012, (i + j) % 2 ? 0x111827 : 0xf8fafc, 0.26 + i * 0.09, 1.44 - j * 0.08, -0.14);
    return g;
  }

  window.DDRc = { ...pure, builder, buildPost, init(next) { env = { ...env, ...next }; } };
})();

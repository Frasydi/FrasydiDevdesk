/* Aula Kelas 3D: ruangan besar + dunia buatan skrip (kelasdsl.js). Bentuk, animasi, dan stasiun dibangun dari data yang sudah dibersihkan.
   Koordinat dunia relatif terhadap pusat aula (scene.js memasang grup ini di offset ruang bersama). */
(() => {
  const HALL = 23, HEIGHT = 10;
  const EASE = { l: (f) => f, i: (f) => f * f, o: (f) => 1 - (1 - f) * (1 - f), io: (f) => (f < 0.5 ? 2 * f * f : 1 - ((-2 * f + 2) ** 2) / 2) };

  // nilai animasi pada waktu t (detik sejak mulai); null = belum berlaku
  function sample(tr, t) {
    const ks = tr.k;
    if (!ks.length) return null;
    t -= tr.d;
    if (t < 0) return null;
    const D = ks[ks.length - 1][0];
    if (D > 0) {
      if (tr.l === 1) t %= D;
      else if (tr.l === 2) { const m = t % (2 * D); t = m > D ? 2 * D - m : m; } else if (t > D) t = D;
    } else t = 0;
    if (t <= ks[0][0]) return ks[0][1];
    for (let i = 1; i < ks.length; i++) {
      if (t <= ks[i][0]) {
        const a = ks[i - 1], b = ks[i], f = b[0] === a[0] ? 1 : (t - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * (EASE[tr.e] || EASE.l)(f);
      }
    }
    return ks[ks.length - 1][1];
  }

  // yaw pemain (0 = menghadap -z) agar menghadap titik (x,z)
  const yawTo = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));
  function stationPose(s) {
    if (!s) return null;
    return { x: s.x, z: s.z, yaw: s.l ? yawTo(s.x, s.z, s.l[0], s.l[2]) : 0, pitch: s.l ? Math.atan2(s.l[1] - 1.6, Math.hypot(s.l[0] - s.x, s.l[2] - s.z)) : -0.05 };
  }

  function applyProp(o, prop, v) {
    switch (prop) {
      case 'x': o.position.x = v; break;
      case 'y': o.position.y = v; break;
      case 'z': o.position.z = v; break;
      case 'rx': o.rotation.x = v; break;
      case 'ry': o.rotation.y = v; break;
      case 'rz': o.rotation.z = v; break;
      case 's': o.scale.set(v, v, v); break;
      case 'sx': o.scale.x = v; break;
      case 'sy': o.scale.y = v; break;
      case 'sz': o.scale.z = v; break;
      case 'vis': o.visible = v > 0.5; break;
      default: break;
    }
  }

  function textTexture(T, text, color, bg) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 512, 128); }
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 84; g.font = '700 ' + size + 'px Segoe UI, sans-serif';
    while (size > 16 && g.measureText(text).width > 480) { size -= 4; g.font = '700 ' + size + 'px Segoe UI, sans-serif'; }
    g.fillText(text, 256, 68);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }

  // gelembung ucapan: kotak membulat + ekor, teks dipotong per baris
  function bubbleTexture(T, text, mark) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d'), font = '600 34px Segoe UI, sans-serif';
    g.font = font;
    const lines = []; let cur = '';
    String(text).split(/\s+/).forEach((w) => { const t = cur ? cur + ' ' + w : w; if (cur && g.measureText(t).width > 456) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur);
    if (lines.length > 4) { lines.length = 4; lines[3] = lines[3].replace(/.{0,2}$/, '') + '…'; }
    const lh = 42, bh = lines.length * lh + 28 + (mark ? 26 : 0), top = 224 - bh;
    g.fillStyle = 'rgba(30,41,59,.94)'; g.strokeStyle = '#64748b'; g.lineWidth = 4;
    g.beginPath(); g.roundRect(10, top, 492, bh, 22); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(236, 224); g.lineTo(256, 252); g.lineTo(276, 224); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(236, 224); g.lineTo(256, 252); g.lineTo(276, 224); g.stroke();
    g.fillRect(241, 220, 30, 5);
    g.fillStyle = '#cbd5e1'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, 256, top + 14 + lh / 2 + i * lh));
    if (mark) { g.fillStyle = '#7dd3fc'; g.font = '700 22px Segoe UI, sans-serif'; g.textAlign = 'right'; g.fillText(mark, 460, top + bh - 20); g.beginPath(); g.moveTo(468, top + bh - 32); g.lineTo(484, top + bh - 20); g.lineTo(468, top + bh - 8); g.closePath(); g.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }

  // ucapan yang sedang berlaku untuk satu objek: ucapan khusus stasiun mengalahkan yang "selalu"; lalu yang terakhir dimulai menang
  function pickSay(list, active, now, t0, acts) {
    let best = null;
    for (const q of list) {
      if (q.a >= 0 && q.a !== active) continue;
      const base = q.a < 0 ? t0 : acts[q.a];
      if (base == null) continue;
      const el = now - base;
      if (el < q.d || (q.l > 0 && el >= q.d + q.l)) continue;
      if (!best || (q.a >= 0) > (best.a >= 0) || ((q.a >= 0) === (best.a >= 0) && q.d >= best.d)) best = q;
    }
    return best;
  }

  // semua halaman ucapan satu objek pada stasiun yang sama digabung, sehingga beberapa bicara() terbaca berurutan
  function flatPages(list, a) {
    const pages = [], base = new Map();
    list.filter((q) => q.a === a).forEach((q) => { base.set(q, pages.length); pages.push(q.t, ...(q.m || [])); });
    return { pages, base };
  }

  // klik pada objek: lanjut halaman ucapan; bila sudah habis dan objek punya tujuan, lompat ke stasiun (ck -2 = berikutnya)
  function clickStep(pages, pg, ck, active, n) {
    if (pg + 1 < pages) return { pg: pg + 1, go: -1 };
    if (ck == null || ck === -1) return { pg, go: -1 };
    const go = ck === -2 ? active + 1 : ck;
    return { pg, go: go >= 0 && go < n ? go : -1 };
  }

  /* ---------- alur event per objek (hanya di sisi pemain ini, tidak disinkronkan) ----------
     langkah: { w: -1 (diklik) | indeks stasiun, to: [x,z] | null, say: [halaman], go: indeks stasiun lompat | -1 }
     Pesan dari langkah "masuk stasiun" hanya terlihat selama pemain berada di stasiun itu. */
  const NEAR = 2.5;
  const inside = (s, pos) => !!s && !!pos && Math.hypot(pos.x - s.x, pos.z - s.z) <= NEAR;
  const flowNew = () => ({ next: 0, cur: null, pg: 0, block: -1 });
  function flowRun(f, steps, loop) {
    f.cur = steps[f.next]; f.pg = 0; f.next++;
    if (loop && f.next >= steps.length) f.next = 0;
    return f.cur;
  }
  // dipanggil tiap frame; mengembalikan langkah yang baru berjalan karena pemain masuk stasiun
  function flowEnter(f, steps, loop, stations, pos) {
    if (f.block >= 0 && !inside(stations[f.block], pos)) f.block = -1;
    const s = steps[f.next];
    if (!s || s.w < 0 || s.w === f.block || !inside(stations[s.w], pos)) return null;
    f.block = s.w;
    return flowRun(f, steps, loop);
  }
  const flowMore = (f) => !!f.cur && f.pg + 1 < f.cur.say.length;
  const flowClickable = (f, steps) => flowMore(f) || (!!steps[f.next] && steps[f.next].w < 0);
  // klik: habiskan halaman dulu, baru jalankan langkah "diklik" berikutnya
  function flowClick(f, steps, loop) {
    if (flowMore(f)) { f.pg++; return null; }
    return flowClickable(f, steps) ? flowRun(f, steps, loop) : null;
  }
  const flowText = (f, stations, pos) => (f.cur && f.cur.say.length && (f.cur.w < 0 || inside(stations[f.cur.w], pos)) ? f.cur.say[f.pg] : '');

  /* ---------- ruangan ---------- */
  const DEF_ROOM = { n: 'Aula', w: HALL * 2, d: HALL * 2, h: HEIGHT };
  // titik pemain muncul saat masuk ruangan: dekat dinding +z, menghadap tengah
  const roomEntry = (r) => ({ x: 0, z: r.d / 2 - Math.min(5, r.d / 4), yaw: 0, pitch: -0.05 });

  function hall({ T, mesh, mat, canvasTex, lights }) {
    const g = new T.Group(), shell = new T.Group(); g.add(shell);
    const tileTex = canvasTex(256, 256, (c) => { c.fillStyle = '#e5e7eb'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#cbd5e1'; c.fillRect(0, 0, 128, 128); c.fillRect(128, 128, 128, 128); });
    tileTex.wrapS = tileTex.wrapT = T.RepeatWrapping;
    const floor = new T.MeshStandardMaterial({ roughness: 0.55, map: tileTex, color: 0x64748b });
    const wall = mat(0xdfe6f0, { roughness: 0.95 }), ceil = mat(0xf1f5f9, { roughness: 1 });
    wall.side = ceil.side = T.DoubleSide;
    const trim = mat(0x334155, { roughness: 0.7 }), glow = new T.MeshBasicMaterial({ color: 0xfff7e0, toneMapped: false }), pillar = mat(0xe2e8f0, { roughness: 0.6 });
    const lamps = [0xfff1dc, 0xfff1dc, 0xffffff, 0xffffff].map((color, i) => { const l = lights.add(new T.PointLight(color, i < 2 ? 34 : 26, i < 2 ? 34 : 30)); l.userData.power = l.intensity; g.add(l); return l; });
    let built = '';
    g.userData.setRoom = (r) => {
      const { w, d, h } = r || DEF_ROOM, key = [w, d, h].join();
      if (key === built) return;
      built = key;
      shell.children.slice().forEach((m) => { shell.remove(m); m.geometry.dispose(); });
      const W = w / 2, D = d / 2;
      tileTex.repeat.set(W, D);
      const f = mesh(new T.PlaneGeometry(w, d), floor, [0, 0, 0], shell); f.rotation.x = -Math.PI / 2; f.castShadow = false;
      const c = mesh(new T.PlaneGeometry(w, d), ceil, [0, h, 0], shell); c.rotation.x = Math.PI / 2; c.castShadow = false;
      [[0, -D, 0, w], [0, D, Math.PI, w], [-W, 0, Math.PI / 2, d], [W, 0, -Math.PI / 2, d]].forEach(([x, z, ry, len]) => { const m = mesh(new T.PlaneGeometry(len, h), wall, [x, h / 2, z], shell); m.rotation.y = ry; m.castShadow = false; });
      [-D + 0.05, D - 0.05].forEach((z) => mesh(new T.BoxGeometry(w, 0.5, 0.1), trim, [0, 0.25, z], shell));
      [-W + 0.05, W - 0.05].forEach((x) => mesh(new T.BoxGeometry(0.1, 0.5, d), trim, [x, 0.25, 0], shell));
      for (const x of [-0.52, 0, 0.52]) for (const z of [-0.52, 0, 0.52]) mesh(new T.BoxGeometry(Math.min(5, w / 6), 0.08, 1), glow, [x * W, h - 0.06, z * D], shell).castShadow = false;
      if (w >= 24 && d >= 24) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => mesh(new T.CylinderGeometry(0.6, 0.6, h, 20), pillar, [x * W * 0.7, h / 2, z * D * 0.7], shell));
      [[-0.48, 0], [0.48, 0], [0, -0.57], [0, 0.57]].forEach(([x, z], i) => lamps[i].position.set(x * W, h * 0.75, z * D));
    };
    g.userData.setRoom(DEF_ROOM);
    g.userData.setEnv = (e) => {
      floor.color.set(e && e.floor ? e.floor : 0x64748b);
      wall.color.set(e && e.wall ? e.wall : 0xdfe6f0);
      ceil.color.set(e && e.ceil ? e.ceil : 0xf1f5f9);
    };
    return g;
  }

  /* ---------- dunia buatan skrip ---------- */
  function build(T, desc) {
    const group = new T.Group(), mats = new Map(), painted = new Map(), disposables = [];
    const material = (n) => {
      const key = [n.c, n.em || 0, n.op == null ? 1 : n.op, n.mt || 0].join('|');
      if (!mats.has(key)) {
        const m = new T.MeshStandardMaterial({ color: n.c, roughness: 0.6, metalness: n.mt || 0, emissive: n.em ? n.c : 0x000000, emissiveIntensity: n.em || 0, transparent: n.op != null && n.op < 1, opacity: n.op == null ? 1 : n.op });
        m.side = T.DoubleSide; mats.set(key, m);
      }
      return mats.get(key);
    };
    function node(n, parts) {
      let o;
      if (n.k === 'group') { o = new T.Group(); n.kids.forEach((k) => o.add(node(k, parts))); } else {
        let geo;
        if (n.k === 'box') geo = new T.BoxGeometry(...n.a);
        else if (n.k === 'sphere') geo = new T.SphereGeometry(n.a[0], 24, 16);
        else if (n.k === 'clay') { const C = window.DDKelasClay; geo = C ? C.geometry(T, n.a[0], C.decode(n.dv)) : new T.SphereGeometry(n.a[0], 24, 16); }
        else if (n.k === 'cyl') geo = new T.CylinderGeometry(n.a[0], n.a[0], n.a[1], 24);
        else if (n.k === 'cone') geo = new T.ConeGeometry(n.a[0], n.a[1], 24);
        else if (n.k === 'torus') geo = new T.TorusGeometry(n.a[0], n.a[1], 12, 32);
        else if (n.k === 'text') {
          const tex = textTexture(T, n.a[0], n.c, n.bg);
          geo = new T.PlaneGeometry(n.a[1] * 4, n.a[1]);
          const m = new T.MeshBasicMaterial({ map: tex, transparent: true, side: T.DoubleSide, toneMapped: false });
          disposables.push(tex, m);
          o = new T.Mesh(geo, m);
        } else geo = new T.PlaneGeometry(n.a[0], n.a[1]);
        disposables.push(geo);
        if (!o) {
          o = new T.Mesh(geo, material(n)); o.castShadow = n.k !== 'plane'; o.receiveShadow = true; if (n.k === 'clay') o.userData.clay = n.a[0];
          const P = window.DDKelasPaint;
          if (P) {
            o.userData.paint = { kind: n.k, base: n.c };
            if (n.lk) {
              // lukisan yang sama pada banyak salinan cukup satu kanvas
              const key = [n.k, n.c, n.em || 0, n.op, n.mt || 0, n.lk].join('|'), hit = painted.get(key);
              if (hit) { o.geometry = P.uvGeometry(T, o.geometry, n.k); if (o.geometry !== geo) disposables.push(o.geometry); o.material = hit; } else { P.attach(T, o, n.k, n.c, n.lk, disposables); painted.set(key, o.material); }
            }
          }
        }
      }
      o.position.set(...n.p); o.rotation.set(...n.r); o.scale.set(...n.s); o.visible = !n.h;
      if (n.n) (parts[n.n] = parts[n.n] || []).push(o);
      return o;
    }
    // tiap ruangan punya grup sendiri; hanya ruangan pemain yang terlihat
    const rooms = desc.rooms && desc.rooms.length ? desc.rooms : [DEF_ROOM];
    const layers = rooms.map((r, i) => { const l = new T.Group(); l.visible = !i; group.add(l); return l; });
    const home = desc.objs.map((d) => (layers[d.rm] ? d.rm : 0)), where = home.slice();
    const stRoom = desc.stations.map((s) => (layers[s.rm] ? s.rm : 0));
    let room = 0;
    const objs = desc.objs.map((d, oi) => {
      const parts = {}, g = new T.Group();
      desc.models[d.m].nodes.forEach((n) => g.add(node(n, parts)));
      // pemandu berwujud karakter pemain (depan avatar menghadap -z, jadi diputar setengah lingkaran)
      let av = null;
      if (d.av && window.DDAvatar) {
        const c = window.DDAvatar.crowd(T, window.DDAvatar.norm(d.av)), w = new T.Group();
        c.mesh.castShadow = true;
        w.rotation.y = Math.PI; w.add(c.mesh); g.add(w); disposables.push(c.mesh.geometry, c.mesh.skeleton, ...(c.own || []));
        av = { talk: c.talk, female: d.av.gender === 'wanita' };
        // membidik mesh bertulang menghitung ulang tiap titiknya; cukup kotak seukuran badan
        c.mesh.raycast = (r, hits) => {
          const box = new T.Box3(new T.Vector3(-0.35, 0, -0.35), new T.Vector3(0.35, 1.8, 0.35)).applyMatrix4(c.mesh.matrixWorld);
          const point = r.ray.intersectBox(box, new T.Vector3());
          if (point) hits.push({ distance: r.ray.origin.distanceTo(point), point, object: c.mesh });
        };
      }
      g.position.set(...d.p); g.rotation.set(...d.r); g.scale.set(...d.s); g.visible = !!d.vis;
      layers[where[oi]].add(g);
      return { g, parts, av };
    });
    const solidsOf = () => desc.objs.filter((d, i) => d.pd && !d.fl && where[i] === room).map((d) => [d.p[0] - d.pd[0] / 2, d.p[0] + d.pd[0] / 2, d.p[2] - d.pd[1] / 2, d.p[2] + d.pd[1] / 2]);
    const flows = desc.objs.map((d) => (d.fl && d.fl.length ? flowNew() : null)), pops = new Map(), bubbles = [];
    let last = 0, here = null, carry = null;
    // stasiun ruangan lain dianggap tidak ada (koordinatnya relatif ruangan masing-masing)
    const stationsHere = () => desc.stations.map((s, i) => (stRoom[i] === room ? s : null));
    // pemandu (tokoh) non-alur ikut teleport ke stasiun bersama pemain
    const guide = (i) => !flows[i] && !!(desc.objs[i].av || desc.objs[i].f);
    const move = (oi, x, z, rm) => {
      const g = objs[oi].g, to = rm != null && layers[rm] ? rm : where[oi];
      if (g.position.x === x && g.position.z === z && to === where[oi]) return;
      if (to !== where[oi]) {
        where[oi] = to; layers[to].add(g);
        const b = bubbles.find((q) => q.oi === oi); if (b) layers[to].add(b.sp);
      }
      g.position.x = x; g.position.z = z; pops.set(oi, last);
    };
    // geser ke samping bila titiknya sudah ditempati tokoh lain
    const put = (oi, x, z, sx, sz, ignore, rm) => {
      const to = rm != null ? rm : where[oi];
      const free = (k) => desc.objs.every((d, j) => j === oi || ignore.has(j) || where[j] !== to || !(d.av || d.f) || Math.hypot(objs[j].g.position.x - x - sx * k, objs[j].g.position.z - z - sz * k) > 0.8);
      const k = [0, 1.3, -1.3, 2.6, -2.6, 3.9].find(free) || 0;
      move(oi, x + sx * k, z + sz * k, to);
    };
    // bawa ke stasiun i: pemandu yang punya ucapan di sana, plus yang baru diklik
    const bring = (i) => {
      const s = desc.stations[i], list = new Set(carry && carry.go === i ? [carry.oi] : []);
      (desc.says || []).forEach((q) => { if (q.a === i && guide(q.o)) list.add(q.o); });
      const dx = s.l ? s.l[0] - s.x : 0, dz = s.l ? s.l[2] - s.z : -1, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, wait = new Set(list);
      list.forEach((oi) => { wait.delete(oi); put(oi, s.x + ux * 1.8, s.z + uz * 1.8, -uz, ux, wait, stRoom[i]); });
    };
    // di depan pintu masuk ruangan
    const atEntry = (oi, rm) => { const e = roomEntry(rooms[rm]); put(oi, e.x, e.z - 1.8, 1, 0, new Set(), rm); };
    // jalankan aksi sebuah langkah; "to" memindahkan objek (dengan efek muncul), [x, z, ruangan]
    const act = (oi, step) => {
      if (!step || !step.to) return;
      const [x, z, rm] = step.to;
      if (rm != null && !x && !z) atEntry(oi, rm); else put(oi, x, z, 1, 0, new Set(), rm);
    };
    const bound = desc.tracks.map((tr) => ({ tr, targets: tr.n ? objs[tr.o].parts[tr.n] || [] : [objs[tr.o].g] }));

    // penanda stasiun: cincin di lantai, nomor + judul melayang, dan sorotan cahaya saat aktif
    const marks = desc.stations.map((s, i) => {
      const m = new T.Group(); m.position.set(s.x, 0, s.z);
      const ringMat = new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, side: T.DoubleSide, toneMapped: false });
      const ring = new T.Mesh(new T.RingGeometry(0.55, 0.78, 40), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
      const beamMat = new T.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false });
      const beam = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 6, 24, 1, true), beamMat); beam.position.y = 3; beam.visible = false;
      const tex = textTexture(T, (i + 1) + '. ' + s.t, '#ffffff', 'rgba(15,23,42,.78)');
      const labMat = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
      const lab = new T.Sprite(labMat); lab.scale.set(2.4, 0.6, 1); lab.position.y = 2.3;
      m.add(ring, beam, lab); layers[stRoom[i]].add(m);
      disposables.push(ring.geometry, ringMat, beam.geometry, beamMat, tex, labMat);
      return { ring, ringMat, beam, beamMat, lab };
    });

    // gelembung ucapan per objek (sprite dibuat sekali, teksnya hanya diganti bila berubah)
    const says = desc.says || [];
    new Set(says.map((q) => q.o).concat(desc.objs.map((d, i) => (flows[i] ? i : -1)).filter((i) => i >= 0))).forEach((oi) => {
      const mat = new T.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
      const sp = new T.Sprite(mat); sp.scale.set(3, 1.5, 1); sp.visible = false; sp.renderOrder = 10;
      layers[where[oi]].add(sp); disposables.push(mat);
      bubbles.push({ oi, sp, mat, list: says.filter((q) => q.o === oi), shown: null, key: '', pg: 0, tex: null, bh: desc.objs[oi].bh == null ? 2.5 : desc.objs[oi].bh });
    });
    const bubOf = (oi) => bubbles.find((b) => b.oi === oi);
    const nPages = (b) => (b.shown ? b.fp.pages.length : 0);
    const pageOf = (b) => (b.shown ? Math.min(nPages(b) - 1, Math.max(b.pg, b.fp.base.get(b.shown))) : 0);
    // pemandu bisa diklik untuk lanjut ke stasiun berikutnya kecuali dimatikan dengan klik(false)
    const goOf = (oi) => { const o = desc.objs[oi]; return o.ck != null ? o.ck : o.av ? -2 : -1; };
    const rc = new T.Raycaster();
    const facers = desc.objs.map((d, i) => (d.f ? i : -1)).filter((i) => i >= 0);

    const acts = desc.stations.map(() => null);
    let active = -1, near = -1, t0 = null, animated = bound.length > 0;
    const paintMarks = () => marks.forEach((k, j) => { k.beam.visible = j === active; k.ringMat.color.setHex(j === active ? 0xfde047 : 0x38bdf8); });
    const api = {
      group, animated, objs, rooms,
      get solids() { return solidsOf(); },
      get active() { return active; },
      get room() { return room; },
      roomOf: (oi) => where[oi],
      setRoom(i) {
        room = layers[i] ? i : 0; near = -1;
        layers.forEach((l, j) => { l.visible = j === room; });
        if (active >= 0 && stRoom[active] !== room) { active = -1; paintMarks(); }
      },
      // stasiun aktif hanya milik pemain ini; sync = pemain memilih stasiun sendiri, alur ikut ke langkah "masuk stasiun" itu
      setActive(i, now, sync) {
        const next = i >= 0 && i < marks.length ? i : -1;
        if (next >= 0 && stRoom[next] !== room) api.setRoom(stRoom[next]);
        active = next;
        flows.forEach((f, j) => {
          if (!f) return;
          if (active < 0) { Object.assign(f, flowNew()); move(j, desc.objs[j].p[0], desc.objs[j].p[2], home[j]); return; }
          const steps = desc.objs[j].fl, k = sync ? steps.findIndex((s) => s.w === active) : -1;
          if (k >= 0 && f.cur !== steps[k]) { f.next = k; f.block = -1; }
        });
        if (active >= 0) { acts[active] = now; last = now; bring(active); }
        else { carry = null; objs.forEach((o, j) => { if (guide(j)) move(j, desc.objs[j].p[0], desc.objs[j].p[2], home[j]); }); api.setRoom(0); }
        paintMarks();
      },
      tick(now, cam) {
        if (t0 == null) t0 = now;
        last = now;
        if (cam) {
          here = { x: cam.x, z: cam.z };
          const at = stationsHere().findIndex((s) => inside(s, here));
          if (at !== near) { near = at; if (at >= 0 && at !== active) api.setActive(at, now); }
          const sh = stationsHere();
          flows.forEach((f, i) => { if (f && objs[i].g.visible) act(i, flowEnter(f, desc.objs[i].fl, desc.objs[i].rp, sh, here)); });
        }
        pops.forEach((at, i) => {
          const k = Math.min(1, (now - at) / 0.35), s = desc.objs[i].s, m = 0.2 + 0.8 * k;
          objs[i].g.scale.set(s[0] * m, s[1] * m, s[2] * m);
          if (k >= 1) pops.delete(i);
        });
        if (cam) facers.forEach((i) => { const g = objs[i].g; g.rotation.y = Math.atan2(cam.x - g.position.x, cam.z - g.position.z); });
        bound.forEach(({ tr, targets }) => {
          const base = tr.a < 0 ? t0 : acts[tr.a];
          if (base == null) return;
          const v = sample(tr, now - base);
          if (v != null) targets.forEach((o) => applyProp(o, tr.p, v));
        });
        bubbles.forEach((b) => {
          const g = objs[b.oi].g, f = flows[b.oi], flowing = f && f.cur;
          // sebelum langkah pertama berjalan, ucapan biasa tetap tampil; sesudahnya alur yang mengatur
          const q = g.visible && !flowing ? pickSay(b.list, active, now, t0, acts) : null;
          if (q !== b.shown) { if (!q || !b.shown || q.a !== b.shown.a) b.pg = 0; b.shown = q; b.fp = q ? flatPages(b.list, q.a) : null; }
          const text = flowing ? (g.visible && where[b.oi] === room ? flowText(f, stationsHere(), here) : '') : q ? b.fp.pages[pageOf(b)] : '';
          let mark = '';
          if (text) {
            const n = flowing ? f.cur.say.length : nPages(b), pg = flowing ? f.pg : pageOf(b);
            mark = pg + 1 < n ? (pg + 1) + '/' + n : (f ? flowClickable(f, desc.objs[b.oi].fl) : goOf(b.oi) !== -1) ? 'Lanjut' : '';
          }
          const key = text ? mark + '|' + text : '';
          if (key !== b.key) {
            b.key = key;
            if (b.tex) { b.tex.dispose(); b.tex = null; }
            if (text) { b.tex = bubbleTexture(T, text, mark); b.mat.map = b.tex; b.mat.needsUpdate = true; }
          }
          b.sp.visible = !!text;
          if (text) b.sp.position.set(g.position.x, g.position.y + b.bh * g.scale.y + 0.75 + Math.sin(now * 2) * 0.04, g.position.z);
          // pemandu mengucapkan isi gelembungnya; tanpa cam (pratinjau editor) tetap diam
          const av = objs[b.oi].av, B = window.DDBicara;
          if (!av || !av.talk || !B) return;
          const spoken = cam && where[b.oi] === room ? text : '';
          if (spoken !== b.said) {
            b.said = spoken;
            B.stop(b.voice);
            b.voice = spoken ? B.say(spoken, { female: av.female, seed: b.oi }, now, Math.max(0, Math.min(1, 1.2 - Math.hypot(cam.x - g.position.x, cam.z - g.position.z) / 18))) : null;
          }
          const v = B.view(b.voice, now);
          av.talk(v);
          if (!v) b.voice = null;
        });
        if (active >= 0) { const k = marks[active], w = 0.5 + 0.5 * Math.sin(now * 4); k.beamMat.opacity = 0.14 + 0.16 * w; k.lab.position.y = 2.3 + Math.sin(now * 2) * 0.08; }
      },
      // objek yang bisa diklik di bawah sinar (ray); hanya objek dengan ucapan berhalaman tersisa atau tujuan klik
      pick(ray, maxD) {
        rc.ray.copy(ray); rc.far = maxD || 14;
        let best = null;
        objs.forEach((o, oi) => {
          if (!o.g.visible || where[oi] !== room) return;
          const f = flows[oi], b = bubOf(oi), ck = goOf(oi), cr = desc.objs[oi].cr, more = f && f.cur ? flowMore(f) : b && b.shown && pageOf(b) + 1 < nPages(b);
          if (!more && (f ? !flowClickable(f, desc.objs[oi].fl) : ck === -1 && cr == null)) return;
          const hit = rc.intersectObject(o.g, true)[0];
          if (hit && (!best || hit.distance < best.d)) best = { oi, d: hit.distance, hint: more ? 'Lanjutkan ucapan' : f ? 'Lanjut' : cr != null && rooms[cr] ? 'Ke ruangan ' + rooms[cr].n : ck === -2 ? 'Ke stasiun berikutnya' : 'Ke stasiun ' + (ck + 1) };
        });
        return best;
      },
      // mengembalikan indeks stasiun tujuan, { room } untuk pindah ruangan, atau -1 bila hanya memajukan halaman
      click(oi) {
        const b = bubOf(oi), o = desc.objs[oi], f = flows[oi]; if (!o) return -1;
        // ucapan pembuka (sebelum langkah pertama) dibaca habis dulu
        if (f && (f.cur || !(b && b.shown && pageOf(b) + 1 < nPages(b)))) {
          const step = flowClick(f, o.fl, o.rp); act(oi, step);
          if (step && step.gr != null && rooms[step.gr]) return { room: step.gr };
          return step && step.go >= 0 && step.go < marks.length ? step.go : -1;
        }
        const pages = b && b.shown ? nPages(b) : 0, page = b ? pageOf(b) : 0;
        if (!f && o.cr != null && rooms[o.cr] && page + 1 >= pages) { if (guide(oi)) atEntry(oi, o.cr); return { room: o.cr }; }
        const s = clickStep(pages, page, f ? -1 : goOf(oi), active, marks.length);
        if (b && b.shown) b.pg = s.pg;
        if (s.go >= 0 && guide(oi)) { carry = { oi, go: s.go }; bring(s.go); }
        return s.go;
      },
      own: disposables,
      dispose() { bubbles.forEach((b) => { if (b.tex) b.tex.dispose(); if (window.DDBicara) window.DDBicara.stop(b.voice); }); group.parent && group.parent.remove(group); disposables.forEach((d) => d.dispose && d.dispose()); mats.forEach((m) => m.dispose()); },
    };
    return api;
  }

  window.DDKelas3D = { HALL, HEIGHT, NEAR, DEF_ROOM, roomEntry, flowNew, flowEnter, flowClick, flowClickable, flowText, pickSay, sample, stationPose, yawTo, applyProp, hall, build, clickStep, flatPages };
  if (typeof module !== 'undefined' && module.exports) module.exports = window.DDKelas3D;
})();

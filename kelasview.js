/* Viewport 3D editor Kelas (ala Blender): kamera orbit, pilih objek dengan klik, gizmo pindah/putar/skala, mode modal G/R/S + X/Y/Z.
   Viewport tidak memegang data: ia memutasi objek data editor (kelasobj.js) lalu memberi tahu lewat onLive/onCommit.
   Matematika sinar/garis/bidang dipisah di `math` (murni, tanpa THREE) supaya bisa diuji dengan node. */
(() => {
  const AXES = ['x', 'y', 'z'];
  const AXV = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const AXC = { x: 0xef4444, y: 0x22c55e, z: 0x3b82f6 };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a; };

  const math = {
    // parameter t pada garis (o + t*d) yang paling dekat ke sinar (ro + s*rd); null bila sejajar
    lineParam(ro, rd, o, d) {
      const w = sub(o, ro), a = dot(d, d), b = dot(d, rd), c = dot(rd, rd), dd = dot(d, w), e = dot(rd, w), den = a * c - b * b;
      return Math.abs(den) < 1e-9 ? null : (b * e - c * dd) / den;
    },
    // titik potong sinar dengan bidang (titik p, normal n); null bila sejajar / di belakang
    planeHit(ro, rd, p, n) {
      const den = dot(rd, n);
      if (Math.abs(den) < 1e-9) return null;
      const t = dot(sub(p, ro), n) / den;
      return t < 0 ? null : [ro[0] + rd[0] * t, ro[1] + rd[1] * t, ro[2] + rd[2] * t];
    },
    // sudut titik p mengelilingi sumbu (aturan tangan kanan) terhadap pusat c
    angleOn(axis, c, p) {
      const d = sub(p, c);
      return axis === 'x' ? Math.atan2(d[2], d[1]) : axis === 'y' ? Math.atan2(d[0], d[2]) : Math.atan2(d[1], d[0]);
    },
    snap: (v, step) => (step ? Math.round(v / step) * step : v),
    wrap,
  };

  function create(opt) {
    const { T, K3, OB, host } = opt;
    const renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    renderer.setClearColor(0x1b2130);
    const cv = renderer.domElement; cv.tabIndex = 0; cv.style.cssText = 'width:100%;height:100%;display:block;outline:0;touch-action:none';
    host.append(cv);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 1, 0.1, 600);
    scene.add(new T.HemisphereLight(0xffffff, 0x64748b, 1.05));
    const sun = new T.DirectionalLight(0xffffff, 1.4); sun.position.set(12, 24, 16); scene.add(sun);
    const H = K3.HALL;
    const floor = new T.Mesh(new T.PlaneGeometry(H * 2, H * 2), new T.MeshBasicMaterial({ color: 0x232c3f })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const grid = new T.GridHelper(H * 2, H, 0x64748b, 0x3b4560); grid.position.y = 0.01; scene.add(grid);
    const walls = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(H * 2, 10, H * 2)), new T.LineBasicMaterial({ color: 0x475569 })); walls.position.y = 5; scene.add(walls);
    const axes = [];
    const axisLine = (a, b, c) => { const l = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(...a), new T.Vector3(...b)]), new T.LineBasicMaterial({ color: c })); l.position.y = 0.02; scene.add(l); axes.push(l); };
    axisLine([-H, 0, 0], [H, 0, 0], 0xef4444); axisLine([0, 0, -H], [0, 0, H], 0x3b82f6);
    const back = new T.Group(), proxies = new T.Group(); scene.add(back, proxies);
    // lantai/kisi/dinding mengikuti ukuran ruangan yang sedang diedit
    let envFloor = '';
    const roomIdx = () => (opt.room ? opt.room() : 0);
    function showRoom() {
      const r = (data().rooms || [])[roomIdx()]; if (!r) return;
      const kx = r.w / (H * 2), kz = r.d / (H * 2);
      floor.scale.set(kx, kz, 1); grid.scale.set(kx, 1, kz); walls.scale.set(kx, r.h / 10, kz); walls.position.y = r.h / 2;
      axes.forEach((l) => l.scale.set(kx, 1, kz));
      floor.material.color.set(r.floor || envFloor || 0x232c3f);
      if (st.world) st.world.setRoom(roomIdx());
      if (st.backW) st.backW.setRoom(roomIdx());
      proxies.children.forEach((m, i) => { const s = data().stations[i]; m.visible = !!s && stationRoom(s) === roomIdx(); });
      st.dirty = true;
    }
    const stationRoom = (s) => Math.max(0, (data().rooms || []).findIndex((r) => r.n === s.rm));

    const cam = { yaw: 0.7, pitch: 0.55, dist: 34, target: new T.Vector3(0, 1, 0) };
    const st = { sel: null, mode: 'move', snap: false, anim: false, sculpt: null, brush: { k: 'tarik', size: 0.35, str: 0.6, mirror: false }, paint: null, pen: { k: 'k', c: '#22c55e', s: 6 }, drag: null, modal: null, dirty: true, world: null, backW: null, mouse: { x: 0, y: 0 }, cmd: null };
    const ray = new T.Raycaster();

    /* ---------- kamera ---------- */
    function placeCamera() {
      cam.pitch = Math.min(1.5, Math.max(-0.2, cam.pitch)); cam.dist = Math.min(150, Math.max(1.5, cam.dist));
      const c = Math.cos(cam.pitch);
      camera.position.set(cam.target.x + Math.sin(cam.yaw) * c * cam.dist, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * c * cam.dist);
      camera.lookAt(cam.target); st.dirty = true;
    }
    function resize() {
      const w = Math.max(50, host.clientWidth), h = Math.max(50, host.clientHeight);
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); st.dirty = true;
    }

    /* ---------- data & dunia ---------- */
    const data = () => opt.data();
    const target = () => { const s = st.sel, d = data(); return s ? (s.t === 'o' ? d.objs[s.i] : d.stations[s.i]) : null; };
    const gOf = (i) => st.world && st.world.objs[i] && st.world.objs[i].g;
    const rad = (d) => (d * Math.PI) / 180;
    function syncObj(i) {
      const o = data().objs[i], g = gOf(i); if (!o || !g) return;
      g.position.set(o.x, o.y, o.z); g.rotation.set(rad(o.rx), rad(o.ry), rad(o.rz)); g.scale.set(o.sx, o.sy, o.sz); st.dirty = true;
    }
    function rebuild() {
      if (st.world) { st.world.dispose(); st.world = null; }
      const d = data(), desc = OB.toDesc(d, { anim: st.anim, models: opt.models && opt.models() });
      st.world = K3.build(T, desc); scene.add(st.world.group);
      st.world.objs.forEach((o, i) => { o.g.userData.idx = i; });
      st.world.setActive(-1, 0); st.world.tick(performance.now() / 1000);
      cursor.visible = false; st.sculpt = null; st.paint = null;
      proxies.children.slice().forEach((m) => { proxies.remove(m); m.geometry.dispose(); m.material.dispose(); });
      d.stations.forEach((s, i) => {
        const m = new T.Mesh(new T.CylinderGeometry(0.75, 0.75, 2.2, 16), new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.1, depthWrite: false }));
        m.position.set(s.x, 1.1, s.z); m.userData.st = i; proxies.add(m);
      });
      if (st.sel && !target()) st.sel = null;
      showRoom(); buildGizmo(); st.dirty = true;
    }
    function setBackdrop(desc) {
      if (st.backW) { st.backW.dispose(); st.backW = null; }
      envFloor = (desc && desc.env && desc.env.floor) || '';
      if (!desc) { showRoom(); st.dirty = true; return; }
      st.backW = K3.build(T, desc); back.add(st.backW.group); st.backW.setActive(-1, 0); st.backW.tick(performance.now() / 1000);
      showRoom(); st.dirty = true;
    }

    /* ---------- gizmo ---------- */
    const gizmo = new T.Group(); gizmo.renderOrder = 999; scene.add(gizmo);
    const box = new T.BoxHelper(new T.Object3D(), 0xfbbf24); box.visible = false; scene.add(box);
    const gmat = (c) => new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.95, toneMapped: false });
    function buildGizmo() {
      gizmo.children.slice().forEach((c) => { gizmo.remove(c); c.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); });
      const s = st.sel; box.visible = !!s && s.t === 'o'; gizmo.visible = !!s && !st.anim;
      if (!s || st.anim) return;
      const isSt = s.t === 's', mode = isSt ? 'move' : st.mode;
      if (mode === 'select' || mode === 'sculpt' || mode === 'paint') { gizmo.visible = false; return; }
      AXES.forEach((a) => {
        if (isSt && a === 'y') return;
        const grp = new T.Group(), mat = gmat(AXC[a]); grp.userData.axis = a;
        if (mode === 'move') {
          const sh = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.85, 8), mat); sh.position.y = 0.425;
          const tip = new T.Mesh(new T.ConeGeometry(0.11, 0.3, 14), mat); tip.position.y = 1;
          const hit = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 1.2, 6), new T.MeshBasicMaterial({ visible: false })); hit.position.y = 0.6;
          grp.add(sh, tip, hit); grp.rotation.set(a === 'x' ? 0 : a === 'z' ? Math.PI / 2 : 0, 0, a === 'x' ? -Math.PI / 2 : 0);
          if (a === 'z') grp.rotation.set(Math.PI / 2, 0, 0);
        } else if (mode === 'rot') {
          const ring = new T.Mesh(new T.TorusGeometry(1, 0.025, 8, 64), mat), hit = new T.Mesh(new T.TorusGeometry(1, 0.09, 6, 48), new T.MeshBasicMaterial({ visible: false }));
          grp.add(ring, hit); if (a === 'x') grp.rotation.y = Math.PI / 2; else if (a === 'y') grp.rotation.x = Math.PI / 2;
        } else {
          const sh = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.9, 8), mat); sh.position.y = 0.45;
          const tip = new T.Mesh(new T.BoxGeometry(0.2, 0.2, 0.2), mat); tip.position.y = 1;
          const hit = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 1.2, 6), new T.MeshBasicMaterial({ visible: false })); hit.position.y = 0.6;
          grp.add(sh, tip, hit); grp.rotation.set(a === 'z' ? Math.PI / 2 : 0, 0, a === 'x' ? -Math.PI / 2 : 0);
        }
        grp.traverse((m) => { m.renderOrder = 999; });
        gizmo.add(grp);
      });
      if (mode === 'scale') {
        const c = new T.Mesh(new T.BoxGeometry(0.26, 0.26, 0.26), gmat(0xe2e8f0)); c.userData.uniform = true; c.renderOrder = 999; gizmo.add(c);
      }
    }
    // gizmo skala mengikuti orientasi objek; yang lain sejajar dunia
    function placeGizmo() {
      const s = st.sel, t = target(); if (!s || !t) return;
      const c = new T.Vector3(t.x, s.t === 'o' ? t.y : 0.05, t.z);
      gizmo.position.copy(c); gizmo.scale.setScalar(Math.max(0.3, camera.position.distanceTo(c) * 0.13));
      if (s.t === 'o' && st.mode === 'scale') gizmo.rotation.set(rad(t.rx), rad(t.ry), rad(t.rz)); else gizmo.rotation.set(0, 0, 0);
      if (s.t === 'o') { const g = gOf(s.i); if (g) box.setFromObject(g); }
    }
    const axisWorld = (a) => {
      const v = new T.Vector3(...AXV[a]);
      if (st.sel && st.sel.t === 'o' && st.mode === 'scale' && !st.modal) { const t = target(); v.applyEuler(new T.Euler(rad(t.rx), rad(t.ry), rad(t.rz))); }
      return v;
    };

    /* ---------- pahat tanah liat ---------- */
    const Clay = window.DDKelasClay;
    const cursor = new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshBasicMaterial({ color: 0xfacc15, wireframe: true, transparent: true, opacity: 0.55, depthTest: false }));
    cursor.visible = false; cursor.renderOrder = 998; scene.add(cursor);
    const clayMesh = (i) => { const g = gOf(i); let m = null; if (g) g.traverse((o) => { if (!m && o.userData && o.userData.clay != null) m = o; }); return m; };
    const selClay = () => { const s = st.sel; return s && s.t === 'o' && !st.anim && Clay && data().objs[s.i] && data().objs[s.i].k === 'tanah' ? clayMesh(s.i) : null; };
    function sculptAt(ev) {
      const sc = st.sculpt, mesh = sc ? sc.mesh : selClay();
      if (!mesh) { cursor.visible = false; return false; }
      setRay(ev);
      const hit = ray.intersectObject(mesh, false)[0];
      if (!hit) { cursor.visible = false; st.dirty = true; return false; }
      const b = st.brush, g = mesh.parent, avg = (Math.abs(g.scale.x) + Math.abs(g.scale.y) + Math.abs(g.scale.z)) / 3;
      cursor.position.copy(hit.point); cursor.scale.setScalar(Math.max(0.02, b.size * mesh.userData.clay * avg)); cursor.visible = true; st.dirty = true;
      if (sc) {
        const l = mesh.worldToLocal(hit.point.clone()).normalize();
        Clay.stroke(sc.f, [l.x, l.y, l.z], b.k, b.size, b.str, b.mirror);
        Clay.fill(mesh.geometry, mesh.userData.clay, sc.f);
      }
      return true;
    }
    function startSculpt(ev) {
      const mesh = selClay(); if (!mesh) return false;
      const o = data().objs[st.sel.i];
      st.sculpt = { mesh, o, f: Clay.decode(o.bentuk) };
      if (!sculptAt(ev)) { st.sculpt = null; return false; }
      return true;
    }
    function endSculpt() {
      const sc = st.sculpt; if (!sc) return; st.sculpt = null;
      sc.o.bentuk = Clay.encode(sc.f);
      Clay.fill(sc.mesh.geometry, sc.mesh.userData.clay, Clay.decode(sc.o.bentuk));
      st.dirty = true; if (opt.onCommit) opt.onCommit();
    }

    /* ---------- lukis permukaan ---------- */
    const Paint = window.DDKelasPaint;
    const paintMesh = (i) => { const g = gOf(i); let m = null; if (g) g.traverse((o) => { if (!m && o.userData && o.userData.paint) m = o; }); return m; };
    // mesh objek terpilih, sudah dipasangi kanvas miliknya sendiri
    function selPaint() {
      const s = st.sel; if (!Paint || !s || s.t !== 'o' || st.anim) return null;
      const mesh = paintMesh(s.i), o = data().objs[s.i]; if (!mesh || !o) return null;
      const info = mesh.userData.paint;
      if (!info.surface) info.surface = Paint.attach(T, mesh, info.kind, info.base, o.lukis, st.world.own);
      return mesh;
    }
    function paintHit(ev, mesh) {
      setRay(ev);
      const hit = ray.intersectObject(mesh, false)[0];
      if (!hit || !hit.uv) { cursor.visible = false; st.dirty = true; return null; }
      const kind = mesh.userData.paint.kind, u = Paint.wraps(kind) ? ((hit.uv.x % 1) + 1) % 1 : hit.uv.x, v = kind === 'torus' ? (((1 - hit.uv.y) % 1) + 1) % 1 : 1 - hit.uv.y;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const g = mesh.parent, avg = (Math.abs(g.scale.x) + Math.abs(g.scale.y) + Math.abs(g.scale.z)) / 3;
      cursor.position.copy(hit.point); cursor.scale.setScalar(Math.max(0.02, mesh.geometry.boundingSphere.radius * avg * st.pen.s * 0.012)); cursor.visible = true; st.dirty = true;
      return [u, v];
    }
    const newOp = (p) => ({ t: st.pen.k, c: st.pen.c, s: st.pen.s, p: [p] });
    function startPaint(ev) {
      const mesh = selPaint(); if (!mesh) return false;
      const p = paintHit(ev, mesh); if (!p) return false;
      const o = data().objs[st.sel.i], info = mesh.userData.paint;
      st.paint = { mesh, o, info, done: Paint.opsOf(o.lukis), op: newOp(p) };
      strokeShow(st.paint.op.p);
      return true;
    }
    // tampilkan goresan sambil diseret: hanya ruas terbaru yang ditambahkan ke kanvas
    function strokeShow(pts) {
      const s = st.paint, op = s.op.t === 'i' ? { ...s.op, t: 'k', s: 1, p: pts } : { ...s.op, p: pts };
      s.info.surface.repaint([op], s.info.base, true); st.dirty = true;
    }
    function movePaint(ev) {
      const s = st.paint, p = paintHit(ev, s.mesh); if (!p) { s.gap = true; return; }
      const kind = s.info.kind, last = s.op.p[s.op.p.length - 1];
      // pindah sisi (kotak/silinder) atau sempat keluar objek: mulai goresan baru
      if ((s.gap && s.op.t !== 'i') || Paint.rectOf(kind, p[0], p[1]) !== Paint.rectOf(kind, s.op.p[0][0], s.op.p[0][1])) {
        if (s.op.t === 'i') return;
        s.done.push(s.op); s.op = newOp(p); s.gap = false; strokeShow(s.op.p); return;
      }
      s.gap = false;
      if (Math.hypot((p[0] - last[0]) * Paint.W, (p[1] - last[1]) * Paint.H) < 3) return;
      s.op.p.push(p); strokeShow([last, p]);
    }
    function commitPaint(o, info, ops) {
      const lukis = Paint.encode(ops);
      const full = lukis.length > Paint.MAX;
      if (full && opt.onNotice) opt.onNotice('Lukisan objek ini sudah penuh. Goresan terakhir dibatalkan; pakai "Isi bidang" atau hapus lukisan.');
      else o.lukis = lukis;
      info.surface.repaint(Paint.opsOf(o.lukis), info.base); st.dirty = true;
      if (!full && opt.onCommit) opt.onCommit();
    }
    function endPaint() {
      const s = st.paint; if (!s) return; st.paint = null;
      if (s.op.t === 'i' && s.op.p.length < 3) { s.info.surface.repaint(s.done, s.info.base); st.dirty = true; return; }
      commitPaint(s.o, s.info, s.done.concat(s.op));
    }
    function setPen(p) {
      Object.assign(st.pen, p); st.pen.s = Math.min(40, Math.max(1, Math.round(st.pen.s)));
      if (opt.onPen) opt.onPen({ ...st.pen });
    }

    /* ---------- pointer ---------- */
    function setRay(ev) {
      const r = cv.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1)), camera);
      return { ro: ray.ray.origin.toArray(), rd: ray.ray.direction.toArray() };
    }
    function pick(ev) {
      setRay(ev);
      if (gizmo.visible) {
        const hit = ray.intersectObjects(gizmo.children, true)[0];
        if (hit) { let o = hit.object; while (o && o.userData.axis == null && !o.userData.uniform) o = o.parent; if (o) return { gizmo: o.userData.uniform ? 'uniform' : o.userData.axis }; }
      }
      // raycaster mengabaikan visibility, jadi saring sendiri yang beda ruangan
      const gs = []; (st.world ? st.world.objs : []).forEach((o, i) => { if (st.world.roomOf(i) === st.world.room) gs.push(o.g); });
      const ho = ray.intersectObjects(gs, true)[0];
      const hs = ray.intersectObjects(proxies.children.filter((m) => m.visible), false)[0];
      if (ho && (!hs || ho.distance <= hs.distance)) { let o = ho.object; while (o && o.userData.idx == null) o = o.parent; if (o) return { obj: o.userData.idx }; }
      if (hs) return { st: hs.object.userData.st };
      return null;
    }
    const snapOn = (ev) => st.snap !== !!(ev && ev.ctrlKey);

    function snapshot() { const t = target(); return { ...t, a: t.a ? t.a.slice() : null }; }
    function restore(snap) { const t = target(); Object.assign(t, snap); if (snap.a) t.a = snap.a.slice(); if (st.sel.t === 'o') syncObj(st.sel.i); else moveProxy(); }
    function moveProxy() { const s = data().stations[st.sel.i], m = proxies.children[st.sel.i]; if (m && s) m.position.set(s.x, 1.1, s.z); st.dirty = true; }

    function startDrag(kind, axis, ev) {
      const t = target(); if (!t) return null;
      const r = setRay(ev), pos = [t.x, st.sel.t === 'o' ? t.y : 0, t.z], d = { kind, axis, snap0: snapshot(), pos, r0: r };
      if (kind === 'move') {
        if (axis) d.p0 = math.lineParam(r.ro, r.rd, pos, axisWorld(axis).toArray());
        else d.h0 = math.planeHit(r.ro, r.rd, pos, [0, 1, 0]);
      } else if (kind === 'rot') {
        d.axis = axis || 'y'; d.h0 = math.planeHit(r.ro, r.rd, pos, AXV[d.axis]); d.a0 = d.h0 ? math.angleOn(d.axis, pos, d.h0) : null;
      } else if (axis && axis !== 'uniform') d.p0 = math.lineParam(r.ro, r.rd, pos, axisWorld(axis).toArray());
      else { const c = new T.Vector3(...pos).project(camera), rc = cv.getBoundingClientRect(); d.cx = rc.left + ((c.x + 1) / 2) * rc.width; d.cy = rc.top + ((1 - c.y) / 2) * rc.height; d.dist0 = Math.max(20, Math.hypot(ev.clientX - d.cx, ev.clientY - d.cy)); d.y0 = ev.clientY; }
      return d;
    }
    function applyDrag(ev) {
      const d = st.drag, t = target(); if (!d || !t) return;
      const r = setRay(ev), sn = snapOn(ev), s0 = d.snap0, isO = st.sel.t === 'o';
      if (d.kind === 'move') {
        let dv = null;
        if (d.axis) { const p = math.lineParam(r.ro, r.rd, d.pos, axisWorld(d.axis).toArray()); if (p == null || d.p0 == null) return; dv = axisWorld(d.axis).multiplyScalar(math.snap(p - d.p0, sn ? 0.5 : 0)).toArray(); }
        else { const h = math.planeHit(r.ro, r.rd, d.pos, [0, 1, 0]); if (!h || !d.h0) return; dv = [math.snap(h[0] - d.h0[0], sn ? 0.5 : 0), 0, math.snap(h[2] - d.h0[2], sn ? 0.5 : 0)]; }
        t.x = Math.max(-500, Math.min(500, s0.x + dv[0])); t.z = Math.max(-500, Math.min(500, s0.z + dv[2])); if (isO) t.y = Math.max(-500, Math.min(500, s0.y + dv[1]));
      } else if (d.kind === 'rot' && isO) {
        const h = math.planeHit(r.ro, r.rd, d.pos, AXV[d.axis]); if (!h || d.a0 == null) return;
        const k = 'r' + d.axis; t[k] = s0[k] + math.snap((math.wrap(math.angleOn(d.axis, d.pos, h) - d.a0) * 180) / Math.PI, sn ? 15 : 0);
      } else if (d.kind === 'scale' && isO) {
        let f = 1;
        if (d.axis && d.axis !== 'uniform') { const p = math.lineParam(r.ro, r.rd, d.pos, axisWorld(d.axis).toArray()); if (p == null || d.p0 == null || Math.abs(d.p0) < 0.05) return; f = p / d.p0; } else if (d.axis === 'uniform') f = Math.exp((d.y0 - ev.clientY) / 150); else f = Math.hypot(ev.clientX - d.cx, ev.clientY - d.cy) / d.dist0;
        f = Math.min(50, Math.max(0.02, f));
        const keys = d.axis && d.axis !== 'uniform' ? ['s' + d.axis] : ['sx', 'sy', 'sz'];
        keys.forEach((k) => { t[k] = Math.max(0.001, math.snap(s0[k] * f, sn ? 0.1 : 0)); });
      }
      if (isO) syncObj(st.sel.i); else moveProxy();
      if (opt.onLive) opt.onLive();
    }
    function endDrag(commit) {
      const d = st.drag; if (!d) return; st.drag = null; st.modal = null;
      if (!commit) { restore(d.snap0); if (opt.onLive) opt.onLive(); } else if (opt.onCommit) opt.onCommit();
      st.dirty = true;
    }

    const select = (sel, silent) => {
      st.sel = sel; buildGizmo(); st.dirty = true;
      if (!silent && opt.onSelect) opt.onSelect(sel);
    };
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    let cam0 = null;
    cv.addEventListener('pointerdown', (e) => {
      cv.focus({ preventScroll: true }); st.mouse = { x: e.clientX, y: e.clientY };
      if (st.modal) { e.preventDefault(); if (e.button === 0) endDrag(true); else endDrag(false); return; }
      if (e.button === 1 || e.button === 2) { cam0 = { x: e.clientX, y: e.clientY, pan: e.shiftKey }; cv.setPointerCapture(e.pointerId); e.preventDefault(); return; }
      if (e.button !== 0) return;
      if (st.mode === 'sculpt' && startSculpt(e)) { cv.setPointerCapture(e.pointerId); return; }
      if (st.mode === 'paint' && startPaint(e)) { cv.setPointerCapture(e.pointerId); return; }
      const p = pick(e);
      if (p && p.gizmo) { st.drag = startDrag(st.mode, p.gizmo, e); if (st.drag) cv.setPointerCapture(e.pointerId); return; }
      if (p && p.obj != null) select({ t: 'o', i: p.obj }); else if (p && p.st != null) select({ t: 's', i: p.st }); else if (st.mode !== 'paint') select(null);
    });
    cv.addEventListener('pointermove', (e) => {
      st.mouse = { x: e.clientX, y: e.clientY };
      if (cam0) {
        const dx = e.clientX - cam0.x, dy = e.clientY - cam0.y; cam0.x = e.clientX; cam0.y = e.clientY;
        if (cam0.pan || e.shiftKey) {
          const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), k = cam.dist * 0.0016;
          cam.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
        } else { cam.yaw -= dx * 0.008; cam.pitch += dy * 0.008; }
        placeCamera(); return;
      }
      if (st.sculpt) { sculptAt(e); return; }
      if (st.paint) { movePaint(e); return; }
      if (st.drag) applyDrag(e); else if (st.mode === 'sculpt') sculptAt(e); else if (st.mode === 'paint' && selPaint()) paintHit(e, selPaint()); else if (cursor.visible) { cursor.visible = false; st.dirty = true; }
    });
    const up = (e) => { if (cam0) { cam0 = null; try { cv.releasePointerCapture(e.pointerId); } catch { /* sudah lepas */ } return; } if (st.sculpt) { endSculpt(); return; } if (st.paint) { endPaint(); return; } if (st.drag && !st.modal) endDrag(true); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist *= Math.exp(e.deltaY * 0.0012); placeCamera(); }, { passive: false });

    /* ---------- tombol ---------- */
    function modal(kind) {
      if (!st.sel || st.anim || (st.sel.t === 's' && kind !== 'move')) return;
      const fake = { clientX: st.mouse.x, clientY: st.mouse.y };
      st.modal = { kind }; st.drag = startDrag(kind, null, fake); if (!st.drag) st.modal = null;
    }
    cv.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase(); st.mouse = st.mouse || { x: 0, y: 0 };
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z' || k === 'y') { e.preventDefault(); e.stopPropagation(); if (opt.onCommand) opt.onCommand(k === 'z' && !e.shiftKey ? 'undo' : 'redo'); }
        return;
      }
      if (st.modal) {
        e.preventDefault(); e.stopPropagation();
        if (k === 'escape') endDrag(false); else if (k === 'enter') endDrag(true);
        else if (AXES.includes(k) && !(st.modal.kind === 'move' && k === 'y' && st.sel.t === 's')) {
          const d = st.drag, axis = d.axis === k ? null : k; restore(d.snap0);
          st.drag = startDrag(st.modal.kind, axis, { clientX: st.mouse.x, clientY: st.mouse.y }); if (st.drag) st.drag.snap0 = d.snap0; else endDrag(false);
        }
        return;
      }
      if (k === 'g' || k === 'r' || k === 's') { e.preventDefault(); e.stopPropagation(); modal(k === 'g' ? 'move' : k === 'r' ? 'rot' : 'scale'); return; }
      if (k === 'f') { e.preventDefault(); e.stopPropagation(); focus(); return; }
      if (k === 'b') { e.preventDefault(); e.stopPropagation(); const m = st.mode === 'sculpt' ? 'move' : 'sculpt'; setMode(m); if (opt.onMode) opt.onMode(m); return; }
      if (k === 'p') { e.preventDefault(); e.stopPropagation(); const m = st.mode === 'paint' ? 'move' : 'paint'; setMode(m); if (opt.onMode) opt.onMode(m); return; }
      if (st.mode === 'paint' && !e.shiftKey) {
        const pi = '123'.indexOf(k);
        if (pi >= 0 && k.length === 1) { e.preventDefault(); e.stopPropagation(); setPen({ k: 'kih'[pi] }); return; }
        if (k === '[' || k === ']') { e.preventDefault(); e.stopPropagation(); setPen({ s: k === ']' ? st.pen.s * 1.3 + 1 : st.pen.s / 1.3 }); return; }
      }
      if (st.mode === 'sculpt' && !e.shiftKey) {
        const bi = Clay ? '1234'.indexOf(k) : -1;
        if (bi >= 0 && k.length === 1) { e.preventDefault(); e.stopPropagation(); setBrush({ k: Clay.brushes[bi] }); return; }
        if (k === '[' || k === ']') { e.preventDefault(); e.stopPropagation(); setBrush({ size: st.brush.size * (k === ']' ? 1.2 : 1 / 1.2) }); return; }
        if (k === 'm') { e.preventDefault(); e.stopPropagation(); setBrush({ mirror: !st.brush.mirror }); return; }
      }
      if (k === 'delete' || k === 'backspace' || k === 'x') { if (st.sel) { e.preventDefault(); e.stopPropagation(); if (opt.onCommand) opt.onCommand('delete'); } return; }
      if (k === 'd' && e.shiftKey) { e.preventDefault(); e.stopPropagation(); if (opt.onCommand) opt.onCommand('dup'); return; }
      if (k === 'escape' && st.sel) { e.preventDefault(); e.stopPropagation(); select(null); }
    });

    function focus() {
      const t = target();
      if (t) cam.target.set(t.x, st.sel.t === 'o' ? t.y : 1, t.z); else cam.target.set(0, 1, 0);
      placeCamera();
    }
    function setMode(m) { st.mode = m; cursor.visible = false; buildGizmo(); st.dirty = true; }
    function setBrush(b) {
      Object.assign(st.brush, b); st.brush.size = Math.min(1.2, Math.max(0.08, st.brush.size)); st.brush.str = Math.min(1, Math.max(0.05, st.brush.str));
      if (opt.onBrush) opt.onBrush({ ...st.brush });
    }
    function setAnim(on) { st.anim = !!on; rebuild(); }

    /* ---------- render ---------- */
    let raf = 0, alive = true;
    const frame = () => {
      if (!alive) return; raf = requestAnimationFrame(frame);
      if (!host.offsetParent) return;
      if (st.anim && st.world) { st.world.tick(performance.now() / 1000); st.dirty = true; }
      if (!st.dirty) return; st.dirty = false;
      placeGizmo();
      proxies.children.forEach((m, i) => { m.material.opacity = st.sel && st.sel.t === 's' && st.sel.i === i ? 0.35 : 0.1; });
      renderer.render(scene, camera);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null; if (ro) ro.observe(host);
    placeCamera(); resize(); frame();

    return {
      groundPoint: () => ({ x: Math.round(cam.target.x * 2) / 2, z: Math.round(cam.target.z * 2) / 2 }),
      rebuild, setBackdrop, showRoom, select, setMode, setBrush, setPen, get brush() { return { ...st.brush }; }, get pen() { return { ...st.pen }; }, setAnim, focus, resize, syncObj, markDirty() { st.dirty = true; },
      get sel() { return st.sel; }, get mode() { return st.mode; }, get snap() { return st.snap; }, set snap(v) { st.snap = !!v; },
      dispose() { alive = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (st.world) st.world.dispose(); if (st.backW) st.backW.dispose(); renderer.dispose(); cv.remove(); },
    };
  }

  const api = { math, create };
  if (typeof window !== 'undefined') window.DDKelasView = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

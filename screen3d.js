/* Panggung 3D: benda-benda bertebal di dalam dunia (seperti meja catur). Kamera meluncur ke depan panggung,
   setiap benda diklik/diseret lewat raycast, dan teks diketik langsung di plakat (input HTML tersembunyi hanya menampung ketikan).
   Halaman memakai ui.* di spec.draw(ui); benda dicocokkan lewat id sehingga perubahan posisinya teranimasi.
   Satuan rancangan: x kanan, y atas, z ke arah pemain, titik nol di tengah panggung. */
(() => {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // jarak kamera terdekat agar semua titik [x,y,z] (relatif pusat panggung) muat, untuk kamera yang berputar turn lalu mendongak tilt
  const fitDistance = (points, turn, tilt, fov, aspect, margin = 1.05) => {
    const tan = Math.tan((fov * Math.PI) / 360), st = Math.sin(turn), ct = Math.cos(turn), su = Math.sin(tilt), cu = Math.cos(tilt);
    return Math.max(...points.map(([x, y, z]) => {
      const right = x * ct - z * st, up = y * cu - (x * st + z * ct) * su, near = (x * st + z * ct) * cu + y * su;
      return near + (margin / tan) * Math.max(Math.abs(up), Math.abs(right) / aspect);
    }));
  };
  // indeks awal teks yang terlihat supaya kursor tidak keluar kotak
  const windowStart = (text, caret, max, width) => {
    let a = 0;
    while (a < caret && width(text.slice(a, caret)) > max) a++;
    return a;
  };
  const ellipsis = (text, max, width) => {
    if (width(text) <= max) return text;
    let n = text.length;
    while (n > 0 && width(text.slice(0, n) + '…') > max) n--;
    return text.slice(0, n) + '…';
  };

  const FONT = 'Segoe UI, system-ui, sans-serif';
  const RES = 1.6; // piksel tekstur per satuan rancangan

  function write(g, str, x, y, { size = 28, color = '#e6e8ee', weight = 400, align = 'center', max } = {}) {
    g.font = weight + ' ' + size + 'px ' + FONT; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
    g.fillText(max ? ellipsis(String(str), max, (s) => g.measureText(s).width) : String(str), x, y);
  }

  // alat pembuat benda; semuanya mengembalikan Object3D
  function makeKit(T) {
    const mat = (color, extra) => new T.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, toneMapped: false, ...extra });
    const solid = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
    const mesh = (geo, m) => solid(new T.Mesh(geo, m));
    function texture(w, h, paint, res = RES) {
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * res)); c.height = Math.max(1, Math.round(h * res));
      const g = c.getContext('2d'); g.scale(res, res); paint(g, w, h);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
    }
    // gambar/tulisan tipis yang menempel di permukaan benda
    const face = (w, h, paint, z = 0, res) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: texture(w, h, paint, res), transparent: true, alphaTest: 0.02, toneMapped: false }));
      m.position.z = z; return m;
    };
    // balok bersudut bulat dengan tepi miring; muka depan di z = +d/2
    function slab(w, h, d, color, { r = 10, bevel = Math.min(4, d / 4, w / 8, h / 8), metalness, roughness } = {}) {
      const x = w / 2 - bevel, y = h / 2 - bevel, k = clamp(r, 0.1, Math.min(x, y)), s = new T.Shape();
      s.moveTo(-x + k, -y); s.lineTo(x - k, -y); s.quadraticCurveTo(x, -y, x, -y + k); s.lineTo(x, y - k); s.quadraticCurveTo(x, y, x - k, y);
      s.lineTo(-x + k, y); s.quadraticCurveTo(-x, y, -x, y - k); s.lineTo(-x, -y + k); s.quadraticCurveTo(-x, -y, -x + k, -y);
      const depth = Math.max(0.1, d - bevel * 2);
      const geo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
      geo.translate(0, 0, -depth / 2);
      return mesh(geo, mat(color, { metalness: metalness ?? 0.05, roughness: roughness ?? 0.6 }));
    }
    // balok dengan tulisan/gambar di muka depannya
    function plate(w, h, d, color, paint, opt) {
      const g = new T.Group(); g.add(slab(w, h, d, color, opt));
      if (paint) g.add(face(w, h, paint, d / 2 + 0.6));
      return g;
    }
    const cyl = (r, h, color, extra, seg = 40) => mesh(new T.CylinderGeometry(r, r, h, seg), mat(color, extra));
    const ball = (r, color, extra) => mesh(new T.SphereGeometry(r, 24, 16), mat(color, extra));
    const box = (w, h, d, material) => mesh(new T.BoxGeometry(w, h, d), material);
    const group = (...kids) => { const g = new T.Group(); if (kids.length) g.add(...kids); return g; };
    return { T, mat, solid, mesh, texture, face, slab, plate, cyl, ball, box, group, write };
  }

  function disposeTree(root) {
    root.traverse((m) => {
      if (!m.geometry) return;
      if (m.skeleton) m.skeleton.dispose();
      m.geometry.dispose();
      [].concat(m.material).forEach((x) => { if (x.map) x.map.dispose(); x.dispose(); });
    });
  }

  // o: { T, canvas, camera }
  function create(o) {
    const T = o.T, camera = o.camera, kit = makeKit(T);
    const scene = new T.Scene(), group = new T.Group();
    const sun = new T.DirectionalLight(0xfff4e0, 1.9);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.004;
    scene.add(group, new T.HemisphereLight(0xffffff, 0x3b3550, 1.9), sun, sun.target);
    const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane();
    const va = new T.Vector3(), vb = new T.Vector3(), qa = new T.Quaternion(), eu = new T.Euler();
    let spec = null, W = 0, H = 0, unit = 1, born = 0, drawnAt = 0, last = 0, dirty = false, dim = null;
    let fields = {}, order = [], active = '', hover = '', drag = null, downId = '';
    const items = new Map(), pressed = {}, refs = new WeakMap();
    let refN = 0;
    const measure = document.createElement('canvas').getContext('2d');

    const input = document.createElement('input');
    input.id = 's3in'; input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false;
    input.setAttribute('aria-label', 'Input panggung 3D');
    input.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.append(input);
    input.addEventListener('input', () => { const f = fields[active]; if (!f) return; f.value = input.value; if (f.onInput) f.onInput(f.value); dirty = true; });
    document.addEventListener('selectionchange', () => { if (spec && document.activeElement === input) dirty = true; });

    function focus(name) {
      const f = fields[name];
      active = f ? name : ''; dirty = true;
      if (!f) { input.blur(); return; }
      input.value = f.value; input.maxLength = f.max || 500;
      input.focus({ preventScroll: true }); input.setSelectionRange(f.value.length, f.value.length);
    }
    const set = (name, value) => {
      const f = (fields[name] ||= {});
      f.value = String(value);
      if (name === active) input.value = f.value;
      dirty = true;
    };
    const get = (name) => (fields[name] ? fields[name].value : '');
    // nomor tetap untuk sebuah objek, dipakai di sig
    const ref = (obj) => { if (!obj) return 0; let n = refs.get(obj); if (!n) refs.set(obj, (n = ++refN)); return n; };

    /* ---------- benda ---------- */
    // opt: { pos, rot, scale, from, fromRot, sig, make(kit), click(point), drag(point), end(point), hover:[x,y,z], spin, text }
    function add(id, opt) {
      let it = items.get(id);
      const sig = String(opt.sig ?? ''), fresh = !it;
      if (fresh) {
        it = { id, holder: new T.Group(), body: null, sig: null, rest: new T.Vector3() };
        it.holder.userData.item = id;
        items.set(id, it); group.add(it.holder);
      }
      if (it.sig !== sig) {
        const spun = it.body ? it.body.rotation.y : 0;
        if (it.body) { it.holder.remove(it.body); disposeTree(it.body); }
        it.sig = sig; it.body = opt.make(kit); it.holder.add(it.body);
        if (opt.spin !== undefined) it.body.rotation.y = spun;
      }
      it.opt = opt; it.seen = true;
      if (fresh) {
        const p = opt.pos || [0, 0, 0];
        it.rest.fromArray(opt.from || [p[0], p[1], p[2] - 40]);
        it.holder.position.copy(it.rest);
        const r = opt.fromRot || opt.rot || [0, 0, 0];
        it.holder.quaternion.setFromEuler(eu.set(r[0], r[1], r[2]));
        it.holder.scale.setScalar(opt.scale || 1);
      }
      return it;
    }

    function button(id, { x = 0, y = 0, z = 0, w = 120, h = 56, d = 26, label = '', color = '#3b4466', ink = '#fff', size, on, disabled, rot, onClick }) {
      const bg = disabled ? '#2a2f3f' : on ? '#5b6ee1' : color, fs = size || Math.min(28, h * 0.46);
      const up = rot && rot[0] < -1 ? [0, 9, 0] : [0, 0, 12];
      add(id, {
        pos: [x, y, z], rot, hover: disabled ? null : up, click: disabled ? null : onClick,
        sig: [w, h, d, label, bg, ink, fs, !!disabled].join('|'),
        make: (k) => k.plate(w, h, d, bg, (g) => write(g, label, w / 2, h / 2 + 1, { size: fs, weight: 700, color: disabled ? '#6b7390' : ink, max: w - 12 })),
      });
    }

    function label(id, str, { x = 0, y = 0, z = 0, w = 300, h = 40, d = 12, size = 24, color = '#e6e8ee', bg = '#1d2233', weight = 600, align = 'center', rot, from } = {}) {
      add(id, {
        pos: [x, y, z], rot, from, sig: [str, w, h, d, size, color, bg, weight, align].join('|'),
        make: (k) => k.plate(w, h, d, bg, (g) => write(g, str, align === 'center' ? w / 2 : align === 'right' ? w - 14 : 14, h / 2 + 1, { size, color, weight, align, max: w - 24 })),
      });
    }

    function field(name, { x = 0, y = 0, z = 0, w = 300, h = 56, d = 22, value = '', placeholder = '', mask, max, onEnter, onInput, bg = '#f4efe2', ink = '#1f2937' }) {
      const f = (fields[name] ||= { value: String(value) });
      Object.assign(f, { max, onEnter, onInput });
      order.push(name);
      const on = active === name, size = Math.min(28, h * 0.48), pad = 16, font = '400 ' + size + 'px ' + FONT;
      measure.font = font;
      const width = (s) => measure.measureText(s).width, shown = mask ? '•'.repeat(f.value.length) : f.value;
      const caret = on ? input.selectionStart ?? shown.length : 0, end = on ? input.selectionEnd ?? caret : 0;
      const from = windowStart(shown, end, w - pad * 2, width), blink = on && Math.floor(performance.now() / 500) % 2 === 0;
      add('field:' + name, {
        pos: [x, y, z], text: true, hover: [0, 0, 6],
        sig: [w, h, d, shown, placeholder, on, caret, end, from, blink, bg].join('|'),
        click: (pt) => {
          focus(name);
          measure.font = font;
          const px = pt.x - (x - w / 2) - pad;
          let i = from; while (i < shown.length && width(shown.slice(from, i + 1)) - width(shown[i]) / 2 < px) i++;
          input.setSelectionRange(i, i);
        },
        make: (k) => {
          const body = k.plate(w, h, d, on ? '#fff8dc' : bg, (g) => {
            g.save(); g.beginPath(); g.rect(pad - 2, 0, w - pad * 2 + 4, h); g.clip();
            g.font = font;
            const wide = (a, b) => g.measureText(shown.slice(a, b)).width;
            if (on && end > caret) { g.fillStyle = '#b9c2f5'; g.fillRect(pad + wide(from, Math.max(from, caret)), h * 0.18, wide(Math.max(from, caret), end), h * 0.64); }
            if (shown) write(g, shown.slice(from), pad, h / 2 + 1, { size, color: ink, align: 'left' });
            else write(g, placeholder, pad, h / 2 + 1, { size, color: '#8a8577', align: 'left', max: w - pad * 2 });
            if (blink) { g.fillStyle = '#111827'; g.fillRect(pad + wide(from, end), h * 0.2, 3, h * 0.6); }
            g.restore();
          });
          if (on) { const rim = k.slab(w + 10, h + 10, d / 2, '#6366f1'); rim.position.z = -d / 4; body.add(rim); }
          return body;
        },
      });
      return f.value;
    }

    // batang dengan bola geser
    function slider(id, { x = 0, y = 0, z = 0, w = 300, value = 0, onChange, onEnd, color = '#818cf8' }) {
      const k0 = clamp(value || 0, 0, 1), at = (p) => clamp((p.x - (x - w / 2)) / w, 0, 1);
      const handlers = { drag: (p) => onChange(at(p)), end: onEnd && ((p) => onEnd(at(p))) };
      add(id + ':rod', {
        pos: [x, y, z], ...handlers, sig: w,
        make: (k) => {
          const rod = k.cyl(7, w, '#2b3148', { metalness: 0.5 }, 16); rod.rotation.z = Math.PI / 2;
          return k.group(rod, k.box(w + 30, 40, 4, new T.MeshBasicMaterial({ visible: false })));
        },
      });
      add(id + ':fill', {
        pos: [x - w / 2 + (w * k0) / 2, y, z], ...handlers, sig: [Math.round(w * k0), color].join('|'),
        make: (k) => { const m = k.cyl(9, Math.max(1, w * k0), color, { emissive: color, emissiveIntensity: 0.25 }, 16); m.rotation.z = Math.PI / 2; return k.group(m); },
      });
      add(id + ':knob', { pos: [x - w / 2 + w * k0, y, z + 6], ...handlers, hover: [0, 0, 5], sig: color, make: (k) => k.ball(18, '#f8fafc', { metalness: 0.4, roughness: 0.25 }) });
    }

    const ui = {
      kit, add, button, label, field, slider, set, get, focus, ref,
      get active() { return active; },
      close: () => close(),
    };

    function draw() {
      dirty = false; drawnAt = performance.now(); order = [];
      items.forEach((it) => { it.seen = false; });
      spec.draw(ui);
      items.forEach((it, id) => {
        if (it.seen) return;
        group.remove(it.holder); disposeTree(it.holder); items.delete(id);
      });
    }

    /* ---------- buka / tutup ---------- */
    // s: { id, pos:[x,y,z], yaw, width (dunia), size:[W,H] (rancangan), tilt, turn, near (z terdepan), extra:[[x,y,z]] yang juga harus terlihat,
    //      draw(ui), onClose(), refresh (detik), onWheel(dir), onKey(event) -> true bila dipakai }
    function open(s) {
      hide();
      spec = s; [W, H] = s.size; born = last = performance.now(); unit = s.width / W;
      // HUD HTML tidak boleh menimpa benda-benda panggung
      document.body.classList.add('staging');
      group.position.fromArray(s.pos); group.rotation.set(0, s.yaw || 0, 0); group.scale.setScalar(unit); group.updateMatrixWorld(true);
      dim = new T.Mesh(new T.PlaneGeometry(W * 14, H * 14), new T.MeshBasicMaterial({ color: 0x07060d, transparent: true, opacity: 0.55, depthWrite: false }));
      dim.position.z = -W * 0.3; dim.renderOrder = -1; group.add(dim);
      // cahaya dari kiri atas depan, bayangan mengikuti ukuran panggung
      sun.position.set(-0.45, 0.8, 0.75).multiplyScalar(s.width * 1.6).applyAxisAngle(va.set(0, 1, 0), s.yaw || 0).add(group.position);
      sun.target.position.copy(group.position); sun.target.updateMatrixWorld(true);
      const c = sun.shadow.camera, r = s.width * 0.8;
      c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.05; c.far = s.width * 4; c.updateProjectionMatrix();
      draw();
    }
    function hide() {
      if (!spec) return;
      spec = null; fields = {}; order = []; active = ''; hover = ''; drag = null; input.value = ''; input.blur(); o.canvas.style.cursor = '';
      document.body.classList.remove('staging');
      items.forEach((it) => disposeTree(it.holder)); items.clear();
      disposeTree(dim); group.clear(); dim = null;
    }
    function close() {
      if (!spec) return;
      const done = spec.onClose; hide(); if (done) done();
    }

    // fov/aspect lain dipakai kamera HP (video tegak)
    function view(fov = camera.fov, aspect = camera.aspect) {
      if (!spec) return null;
      const near = spec.near ?? 60, p = group.position, yaw = (spec.yaw || 0) + (spec.turn || 0), tilt = spec.tilt || 0;
      const corners = [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]].map(([x, y]) => [x, y, near]);
      const d = fitDistance([...corners, ...(spec.extra || [])], spec.turn || 0, tilt, fov, aspect) * unit;
      return { pos: [p.x + Math.sin(yaw) * Math.cos(tilt) * d, p.y + Math.sin(tilt) * d, p.z + Math.cos(yaw) * Math.cos(tilt) * d], look: [p.x, p.y, p.z] };
    }
    // posisi piksel layar (CSS) dari persegi [tengahX, tengahY, w, h] di panggung, untuk menempelkan elemen HTML
    function screenRect([cx, cy, w, h], z = 0) {
      if (!spec) return null;
      const pts = [[cx - w / 2, cy + h / 2], [cx + w / 2, cy - h / 2]].map(([x, y]) => {
        va.set(x, y, z).applyMatrix4(group.matrixWorld).project(camera);
        return [((va.x + 1) / 2) * innerWidth, ((1 - va.y) / 2) * innerHeight];
      });
      return { left: pts[0][0], top: pts[0][1], width: pts[1][0] - pts[0][0], height: pts[1][1] - pts[0][1] };
    }

    function animate(now) {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const k = 1 - Math.exp(-dt * 13);
      items.forEach((it) => {
        const h = it.opt.hover, r = it.opt.rot || [0, 0, 0];
        va.fromArray(it.opt.pos || [0, 0, 0]);
        if (h && hover === it.id) va.add(vb.fromArray(h));
        if (it.opt.snap) it.rest.copy(va); else it.rest.lerp(va, k);
        it.holder.position.copy(it.rest);
        if (h && now - (pressed[it.id] || 0) < 140) it.holder.position.sub(vb.fromArray(h).multiplyScalar(1.6));
        it.holder.quaternion.slerp(qa.setFromEuler(eu.set(r[0], r[1], r[2])), k);
        it.holder.scale.setScalar(it.holder.scale.x + ((it.opt.scale || 1) - it.holder.scale.x) * k);
        if (it.opt.spin) it.body.rotation.y -= it.opt.spin * dt;
      });
      const grow = clamp((now - born) / 260, 0, 1);
      group.scale.setScalar(unit * (0.85 + 0.15 * grow));
      group.updateMatrixWorld(true);
    }

    function frame(renderer) {
      if (!spec) return;
      const now = performance.now();
      if (dirty || (spec.refresh && now - drawnAt > spec.refresh * 1000) || (active && Math.floor(now / 500) !== Math.floor(drawnAt / 500))) draw();
      animate(now);
      paint(renderer);
    }
    // gambar panggung di atas isi viewport, tanpa memajukan animasi
    function paint(renderer, cam = camera) {
      if (!spec) return;
      const auto = renderer.autoClear;
      renderer.autoClear = false; renderer.clearDepth();
      if (renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, cam); renderer.autoClear = auto;
    }

    /* ---------- pointer & keyboard ---------- */
    const aimRay = (e) => ray.setFromCamera(ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    // titik (satuan rancangan) di bidang muka benda
    function pointOn(it) {
      va.set(0, 0, 1).applyQuaternion(it.holder.getWorldQuaternion(qa));
      plane.setFromNormalAndCoplanarPoint(va, it.holder.getWorldPosition(vb));
      const hit = ray.ray.intersectPlane(plane, new T.Vector3());
      return hit ? group.worldToLocal(hit) : new T.Vector3();
    }
    function locate(e) {
      aimRay(e);
      group.updateMatrixWorld(true);
      const hit = ray.intersectObjects([...items.values()].map((it) => it.holder), true)[0];
      let n = hit && hit.object;
      while (n && !n.userData.item) n = n.parent;
      const it = n && items.get(n.userData.item);
      return it && (it.opt.click || it.opt.drag) ? it : null;
    }
    o.canvas.addEventListener('pointerdown', (e) => {
      if (!spec) return;
      e.preventDefault(); if (e.button !== 0) return;
      const it = locate(e);
      downId = it ? it.id : '';
      if (it && it.opt.drag) { drag = it; o.canvas.setPointerCapture(e.pointerId); it.opt.drag(pointOn(it)); dirty = true; }
    });
    o.canvas.addEventListener('pointermove', (e) => {
      if (!spec) return;
      if (drag) { aimRay(e); drag.opt.drag(pointOn(drag)); dirty = true; return; }
      const it = locate(e);
      o.canvas.style.cursor = !it ? '' : it.opt.text ? 'text' : 'pointer';
      hover = it ? it.id : '';
    });
    o.canvas.addEventListener('pointerup', (e) => {
      if (!spec || e.button !== 0) return;
      if (drag) { const it = drag; drag = null; aimRay(e); if (it.opt.end) it.opt.end(pointOn(it)); dirty = true; return; }
      const it = locate(e);
      if (!it || it.id !== downId) { if (active) focus(''); return; }
      pressed[it.id] = performance.now();
      if (!it.opt.text && active) focus('');
      if (it.opt.click) it.opt.click(pointOn(it));
      dirty = true;
    });
    o.canvas.addEventListener('pointercancel', () => { drag = null; });
    o.canvas.addEventListener('wheel', (e) => {
      if (!spec) return;
      e.preventDefault(); e.stopPropagation();
      if (spec.onWheel && Math.abs(e.deltaY) >= 1) { spec.onWheel(Math.sign(e.deltaY)); dirty = true; }
    }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!spec || /^F\d+$/.test(e.key)) return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) close(); return; }
      if (!active && spec.onKey && !e.ctrlKey && !e.metaKey && !e.altKey && spec.onKey(e)) { e.preventDefault(); dirty = true; return; }
      if (e.key === 'Tab') {
        e.preventDefault();
        if (order.length) focus(order[(order.indexOf(active) + (e.shiftKey ? order.length - 1 : 1)) % order.length]);
        return;
      }
      if (e.key === 'Enter') { e.preventDefault(); const f = fields[active]; if (f && f.onEnter && !e.repeat) f.onEnter(f.value); dirty = true; return; }
      // halaman tidak boleh ikut menggulir saat tidak ada kolom aktif
      if (!active && (e.key === ' ' || e.key.startsWith('Arrow'))) e.preventDefault();
      dirty = true;
    }, true);
    // untuk permainan yang tombolnya ditahan
    addEventListener('keyup', (e) => { if (spec && spec.onKeyUp) spec.onKeyUp(e); }, true);
    addEventListener('blur', () => { if (spec && spec.onBlur) spec.onBlur(); });

    return {
      open, close, hide, view, frame, paint, screenRect, set, get, focus,
      redraw() { if (spec) dirty = true; },
      get isOpen() { return !!spec; },
      get id() { return spec ? spec.id : ''; },
      // untuk tes
      item: (id) => items.get(id), ids: () => [...items.keys()], scene,
    };
  }

  const api = { create, fitDistance, windowStart, ellipsis, write };
  if (typeof window !== 'undefined') window.DDScreen = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

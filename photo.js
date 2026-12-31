/* Photo mode: kamera bebas, zoom, filter, pose karakter, simpan PNG. */
(() => {
  const FILTERS = [['Asli', 'none'], ['Hangat', 'sepia(.25) saturate(1.3)'], ['Sejuk', 'hue-rotate(12deg) saturate(1.1) brightness(1.03)'],
    ['Hitam putih', 'grayscale(1) contrast(1.1)'], ['Retro', 'sepia(.6) contrast(.95) brightness(1.05)'], ['Cerah', 'brightness(1.08) saturate(1.45)']];
  const POSES = [['Santai', null], ['Lambai', 'wave'], ['Jempol', 'thumbsup'], ['Hati', 'heart'], ['Tertawa', 'laugh'], ['Joget', 'dance']];
  const RADIUS = 10, MINY = 0.25, MAXY = 7;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const zoomFov = (fov, delta) => clamp(fov + delta * 0.03, 15, 90);
  // gerakkan kamera {x,y,z,yaw} sesuai tombol; tetap dalam jangkauan titik jangkar (pemain)
  function move(c, keys, dt, anchor) {
    const has = (...k) => k.some((x) => keys.has(x)) ? 1 : 0;
    const f = has('w', 'arrowup') - has('s', 'arrowdown'), r = has('d', 'arrowright') - has('a', 'arrowleft'), u = has('e', ' ') - has('q');
    const v = (has('shift') ? 4 : 1.8) * dt / (Math.hypot(f, r) || 1);
    c.x += (-Math.sin(c.yaw) * f + Math.cos(c.yaw) * r) * v;
    c.z += (-Math.cos(c.yaw) * f - Math.sin(c.yaw) * r) * v;
    c.y = clamp(c.y + u * (has('shift') ? 4 : 1.8) * dt, MINY, MAXY);
    const dx = c.x - anchor.x, dz = c.z - anchor.z, d = Math.hypot(dx, dz);
    if (d > RADIUS) { c.x = anchor.x + dx / d * RADIUS; c.z = anchor.z + dz / d * RADIUS; }
    return c;
  }

  // o: { canvas, canEnter(), enter() -> {x,y,z,yaw,pitch,fov}, exit(), pose(emo), time(), shoot(filter) -> canvas }
  function create(o) {
    let cam = null, start = null, fi = 0, po = 0, drag = null;
    const keys = new Set(), body = document.body;
    const bar = document.createElement('div'); bar.id = 'photobar';
    const row = document.createElement('div'); row.className = 'ph-row';
    const btn = (a, icon, fn) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.a = a;
      b.addEventListener('click', () => { b.blur(); fn(); }); row.append(b); return (text) => window.DDIcon.set(b, icon, text);
    };
    const shootText = btn('shoot', 'camera', shoot), filterText = btn('filter', 'image', () => filter(fi + 1)),
      poseText = btn('pose', 'smile', () => pose(po + 1)), hideText = btn('hide', 'eye', clean), exitText = btn('exit', 'x', exit);
    const tip = document.createElement('div'); tip.className = 'ph-tip';
    tip.textContent = 'Seret: putar · Scroll: zoom · WASD: geser · Q/E: turun/naik · R: reset · P: waktu · Enter: jepret · H: sembunyikan · Esc/O: keluar';
    bar.append(row, tip); body.append(bar);

    function filter(i) { fi = i % FILTERS.length; o.canvas.style.filter = fi ? FILTERS[fi][1] : ''; filterText('Filter: ' + FILTERS[fi][0] + ' (F)'); }
    function pose(i) { po = i % POSES.length; o.pose(POSES[po][1]); poseText('Pose: ' + POSES[po][0] + ' (G)'); }
    function clean() { body.classList.toggle('photo-clean'); }
    function enter() {
      const c = o.enter(); if (!c) return;
      cam = c; start = { ...c }; keys.clear(); drag = null; body.classList.add('photo');
      shootText('Jepret'); hideText('Sembunyikan (H)'); exitText('Keluar'); filter(0); pose(0);
    }
    function exit() {
      if (!cam) return;
      cam = null; keys.clear(); body.classList.remove('photo', 'photo-clean'); o.canvas.style.filter = ''; o.canvas.classList.remove('drag'); o.exit();
    }
    function shoot() {
      if (!cam) return;
      o.shoot(FILTERS[fi][1]).toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a'), url = URL.createObjectURL(blob);
        a.href = url; a.download = 'devdesk-' + new Date().toISOString().slice(0, 19).replace(/\D/g, '') + '.png'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }, 'image/png');
      body.classList.add('photo-flash'); setTimeout(() => body.classList.remove('photo-flash'), 180);
    }

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase();
      if (!cam) {
        if (k === 'o' && !e.repeat && o.canEnter()) { e.preventDefault(); e.stopImmediatePropagation(); enter(); }
        return;
      }
      // mic & bisu tetap berfungsi selama memotret
      if (['v', 't', 'm'].includes(k) || /^f\d/.test(k)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (k === 'escape' || k === 'o') { if (!e.repeat) exit(); }
      else if (k === 'enter') { if (!e.repeat) shoot(); }
      else if (k === 'h') clean();
      else if (k === 'f') filter(fi + 1);
      else if (k === 'g') pose(po + 1);
      else if (k === 'p') o.time();
      else if (k === 'r') Object.assign(cam, start);
      else keys.add(k);
    }, true);
    addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => keys.clear());

    const own = (type, fn) => o.canvas.addEventListener(type, (e) => { if (!cam) return; e.stopImmediatePropagation(); fn(e); }, { capture: true, passive: false });
    own('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; o.canvas.setPointerCapture(e.pointerId); o.canvas.classList.add('drag'); });
    own('pointermove', (e) => {
      if (!drag) return;
      const s = cam.fov / 70;
      cam.yaw += (e.clientX - drag.x) * 0.005 * s; cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.005 * s, -1.4, 1.4);
      drag = { x: e.clientX, y: e.clientY };
    });
    own('pointerup', () => { drag = null; o.canvas.classList.remove('drag'); });
    own('wheel', (e) => { e.preventDefault(); cam.fov = zoomFov(cam.fov, e.deltaY); });

    return {
      get active() { return !!cam; },
      get fov() { return cam ? cam.fov : 0; },
      update(dt, anchor) { return move(cam, keys, dt, anchor); },
      exit,
    };
  }

  const api = { FILTERS, POSES, move, zoomFov, create };
  if (typeof window !== 'undefined') window.DDPhoto = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

/* Pemandangan arena paintball: langit, pegunungan, hutan, tribun, dan rintangan bertekstur.
   Hanya tampilan. Ukuran rintangan & pagar mengikuti arena.js (tabrakan dan cipratan cat bergantung padanya). */
(() => {
  'use strict';

  const HORIZON = '#cfe8f7';

  function build(T, scene, { MAP, BOXES, rand }) {
    const { hw, hd } = MAP, flags = [], cache = new Map();
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const between = (a, b) => a + rand() * (b - a);

    function canvasTex(key, w, h, paint, rx = 1, ry = 1) {
      const id = key + '|' + rx + '|' + ry;
      if (cache.has(id)) return cache.get(id);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      paint(cv.getContext('2d'), w, h);
      const t = new T.CanvasTexture(cv);
      t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
      t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry);
      cache.set(id, t);
      return t;
    }
    const lambert = (color, extra) => new T.MeshLambertMaterial({ color, ...extra });
    const basic = (color, extra) => new T.MeshBasicMaterial({ color, ...extra });
    function mesh(geo, material, x, y, z, parent = scene) {
      const o = new T.Mesh(geo, material);
      o.position.set(x, y, z); parent.add(o);
      return o;
    }
    const box = (w, h, d, material, x, y, z, parent) => mesh(new T.BoxGeometry(w, h, d), material, x, y, z, parent);
    const speckle = (g, w, h, colors, n, size) => { for (let i = 0; i < n; i++) { g.fillStyle = pick(colors); g.fillRect(rand() * w, rand() * h, size, size); } };

    // banyak benda serupa digambar sekali jalan
    const dummy = new T.Object3D();
    function instanced(geo, material, list) {
      const o = new T.InstancedMesh(geo, material, list.length);
      list.forEach((it, i) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.ry || 0, 0);
        dummy.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
        dummy.updateMatrix();
        o.setMatrixAt(i, dummy.matrix);
        if (it.color !== undefined) o.setColorAt(i, new T.Color(it.color));
      });
      o.frustumCulled = false;
      scene.add(o);
      return o;
    }

    /* ---------- langit ---------- */
    scene.background = new T.Color(HORIZON);
    scene.fog = new T.Fog(new T.Color(HORIZON), 42, 140);
    const sky = canvasTex('sky', 8, 512, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#1f66c9'); grad.addColorStop(0.28, '#55a3ec'); grad.addColorStop(0.44, '#a9d6f5'); grad.addColorStop(0.5, HORIZON); grad.addColorStop(1, HORIZON);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
    mesh(new T.SphereGeometry(95, 32, 20), basic(0xffffff, { map: sky, side: T.BackSide, fog: false, depthWrite: false }), 0, 0, 0).renderOrder = -2;

    const puff = canvasTex('cloud', 256, 128, (g) => {
      for (const [x, y, r] of [[70, 78, 38], [112, 60, 48], [160, 70, 44], [196, 84, 30], [130, 86, 40]]) {
        const grad = g.createRadialGradient(x, y, 2, x, y, r);
        grad.addColorStop(0, 'rgba(255,255,255,.95)'); grad.addColorStop(0.65, 'rgba(255,255,255,.75)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    });
    const clouds = new T.Group(); scene.add(clouds);
    const cloudMat = basic(0xffffff, { map: puff, transparent: true, depthWrite: false, fog: false, side: T.DoubleSide });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.4, r = between(60, 80), s = between(14, 26);
      const c = mesh(new T.PlaneGeometry(s, s / 2), cloudMat, Math.sin(a) * r, between(20, 42), Math.cos(a) * r, clouds);
      c.rotation.y = a + Math.PI;
    }
    const sunTex = canvasTex('sun', 128, 128, (g) => {
      const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
      grad.addColorStop(0, '#fffef2'); grad.addColorStop(0.22, '#fff3b0'); grad.addColorStop(0.35, 'rgba(255,220,120,.45)'); grad.addColorStop(1, 'rgba(255,220,120,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    });
    const sun = mesh(new T.PlaneGeometry(24, 24), basic(0xffffff, { map: sunTex, transparent: true, depthWrite: false, fog: false }), 40, 48, 56);
    sun.lookAt(0, 0, 0);

    /* ---------- pegunungan & daratan ---------- */
    const meadow = canvasTex('meadow', 128, 128, (g, w, h) => {
      g.fillStyle = '#6ea752'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, ['#65994a', '#7bb55c', '#86bd63', '#5f9247'], 900, 2);
    }, 40, 40);
    const land = mesh(new T.CircleGeometry(95, 48), lambert(0xffffff, { map: meadow }), 0, -0.04, 0);
    land.rotation.x = -Math.PI / 2;
    const peaks = [], caps = [], hills = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rand() * 0.15, r = between(70, 82), h = between(13, 27), rad = between(10, 17);
      const x = Math.sin(a) * r, z = Math.cos(a) * r, ry = rand() * 3;
      peaks.push({ x, y: h / 2 - 0.5, z, ry, sx: rad, sy: h, sz: rad, color: pick([0x6f86a8, 0x7a92b3, 0x627a9c]) });
      if (h > 18) caps.push({ x, y: h * 0.86 - 0.45, z, ry, sx: rad * 0.29, sy: h * 0.29, sz: rad * 0.29 });
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + rand() * 0.2, r = between(50, 60);
      hills.push({ x: Math.sin(a) * r, y: -1.5, z: Math.cos(a) * r, sx: between(8, 14), sy: between(4, 8), sz: between(8, 14), color: pick([0x5c8f4c, 0x4f8244, 0x699a52]) });
    }
    instanced(new T.ConeGeometry(1, 1, 7), lambert(0xffffff, { flatShading: true }), peaks);
    instanced(new T.ConeGeometry(1.04, 1.02, 7), lambert(0xf4f8ff, { flatShading: true }), caps);
    instanced(new T.SphereGeometry(1, 14, 8), lambert(0xffffff), hills);

    /* ---------- hutan & semak ---------- */
    const trunks = [], pines = [], crowns = [], bushes = [];
    for (let i = 0; i < 520 && pines.length + crowns.length < 210; i++) {
      const a = rand() * Math.PI * 2, r = between(23, 52), x = Math.sin(a) * r, z = Math.cos(a) * r;
      // sisakan tempat untuk tribun, tenda, dan papan
      if ((Math.abs(x) < 18 && Math.abs(z) < 24) || (Math.abs(x) < 29 && Math.abs(z) < 10)) continue;
      const s = between(0.8, 1.5);
      trunks.push({ x, y: 0.7 * s, z, sx: s, sy: s, sz: s });
      if (rand() < 0.65) pines.push({ x, y: 2.4 * s, z, sx: s, sy: s, sz: s, color: pick([0x2f6b3c, 0x3a7d45, 0x27603a]) });
      else crowns.push({ x, y: 2.1 * s, z, sx: s, sy: s * between(0.85, 1.15), sz: s, color: pick([0x5da04a, 0x7ab648, 0x4b8f3f, 0xd9a13b]) });
    }
    for (let i = 0; i < 90; i++) {
      const side = i % 2 ? -1 : 1, s = between(0.25, 0.55), alongX = i % 4 < 2;
      bushes.push({ x: alongX ? between(-hw, hw) : side * (hw + between(0.7, 1.3)), y: s * 0.6, z: alongX ? side * (hd + between(0.7, 1.3)) : between(-hd, hd), sx: s, sy: s * 0.85, sz: s, color: pick([0x3f7f3a, 0x549a45, 0x6aa84a]) });
    }
    instanced(new T.CylinderGeometry(0.16, 0.24, 1.4, 6), lambert(0x6b4a31), trunks);
    instanced(new T.ConeGeometry(1.1, 2.9, 8), lambert(0xffffff, { flatShading: true }), pines);
    instanced(new T.IcosahedronGeometry(1.25, 1), lambert(0xffffff, { flatShading: true }), crowns);
    instanced(new T.IcosahedronGeometry(1, 1), lambert(0xffffff, { flatShading: true }), bushes);

    /* ---------- lantai lapangan ---------- */
    const field = canvasTex('field', 1024, 768, (g, w, h) => {
      const sx = w / (hw * 2), sz = h / (hd * 2), X = (x) => (x + hw) * sx, Z = (z) => (z + hd) * sz;
      for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#5f9c45' : '#69a84c'; g.fillRect((i * w) / 16, 0, w / 16 + 1, h); }
      speckle(g, w, h, ['rgba(30,70,20,.35)', 'rgba(150,200,90,.35)', 'rgba(90,130,50,.4)'], 9000, 3);
      // bercak tanah bekas diinjak
      for (let i = 0; i < 34; i++) {
        const x = rand() * w, y = rand() * h, r = between(20, 60), grad = g.createRadialGradient(x, y, 2, x, y, r);
        grad.addColorStop(0, 'rgba(146,112,66,.6)'); grad.addColorStop(1, 'rgba(146,112,66,0)');
        g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (const [side, rgb] of [[-1, '220,50,50'], [1, '50,110,235']]) {
        g.fillStyle = 'rgba(' + rgb + ',.28)'; g.fillRect(side < 0 ? 0 : X(12.4), 0, 3.6 * sx, h);
        g.fillStyle = 'rgba(' + rgb + ',.9)'; g.fillRect(X(side * 12.4) - 4, 0, 8, h);
      }
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 6;
      g.strokeRect(8, 8, w - 16, h - 16);
      g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2, 3.2 * sx, 0, Math.PI * 2); g.stroke();
      // bayangan lembut di kaki rintangan
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 22; g.fillStyle = 'rgba(20,35,15,.45)';
      for (const b of BOXES) g.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), b.w * sx, b.d * sz);
    });
    const ground = mesh(new T.PlaneGeometry(hw * 2, hd * 2), lambert(0xffffff, { map: field }), 0, 0, 0);
    ground.rotation.x = -Math.PI / 2;
    const tufts = [];
    for (let i = 0; i < 420; i++) {
      const x = between(-hw + 0.2, hw - 0.2), z = between(-hd + 0.2, hd - 0.2);
      if (BOXES.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.1 && Math.abs(z - b.z) < b.d / 2 + 0.1)) continue;
      const s = between(0.6, 1.3);
      tufts.push({ x, y: 0.07 * s, z, ry: rand() * 3, sx: s, sy: s, sz: s, color: pick([0x5d9a40, 0x79b552, 0x8cc25c]) });
    }
    instanced(new T.ConeGeometry(0.05, 0.16, 4), lambert(0xffffff), tufts);

    /* ---------- pagar: spanduk + jaring ---------- */
    const banner = (len) => canvasTex('banner', 1024, 192, (g, w, h) => {
      const ads = [['DEVDESK', '#111827', '#fcd34d'], ['PAINTBALL', '#b91c1c', '#ffffff'], ['SPLAT ZONE', '#f59e0b', '#1f2937'], ['FAIR PLAY', '#1d4ed8', '#ffffff']];
      ads.forEach(([text, bg, fg], i) => {
        const x = (i * w) / 4;
        g.fillStyle = bg; g.fillRect(x, 0, w / 4, h);
        g.fillStyle = fg; g.font = '800 38px Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 8, h / 2, w / 4 - 30);
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.strokeRect(x + 8, 8, w / 4 - 16, h - 16);
      });
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h - 22, w, 22);
    }, len / 10, 1);
    const net = (len) => canvasTex('net', 64, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(20,28,40,.65)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
    }, len * 2, 4);
    const rail = lambert(0x2b3445), pad = lambert(0x1f2937), posts = [];
    for (const side of [-1, 1]) {
      for (const [len, along] of [[hw * 2, true], [hd * 2, false]]) {
        const at = side * ((along ? hd : hw) + 0.15);
        const ad = lambert(0xffffff, { map: banner(len) }), faces = along ? [pad, pad, pad, pad, ad, ad] : [ad, ad, pad, pad, pad, pad];
        box(along ? len + 0.6 : 0.3, 1.4, along ? 0.3 : len, faces, along ? 0 : at, 0.7, along ? at : 0);
        box(along ? len + 0.6 : 0.36, 0.12, along ? 0.36 : len, rail, along ? 0 : at, 1.44, along ? at : 0);
        const mesh2 = mesh(new T.PlaneGeometry(len, 2), basic(0xffffff, { map: net(len), transparent: true, depthWrite: false, side: T.DoubleSide }), along ? 0 : at, 2.5, along ? at : 0);
        mesh2.rotation.y = along ? 0 : Math.PI / 2;
        box(along ? len : 0.07, 0.07, along ? 0.07 : len, rail, along ? 0 : at, 3.5, along ? at : 0);
        for (let d = -len / 2; d <= len / 2; d += 4) posts.push({ x: along ? d : at, y: 1.8, z: along ? at : d });
      }
    }
    instanced(new T.CylinderGeometry(0.07, 0.07, 3.6, 8), lambert(0x475569), posts);

    /* ---------- rintangan ---------- */
    const paint = {
      container: (base) => (g, w, h) => {
        g.fillStyle = base; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + 4, 0, 10, h); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 18, 0, 10, h); }
        speckle(g, w, h, ['rgba(90,45,20,.4)', 'rgba(0,0,0,.18)'], 140, 3);
        g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
      },
      crate: (g, w, h) => {
        g.fillStyle = '#c99354'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(90,50,15,.45)'; g.fillRect(0, y, w, 3); }
        speckle(g, w, h, ['rgba(120,75,30,.35)', 'rgba(240,200,140,.3)'], 300, 3);
        g.strokeStyle = '#7c4a1e'; g.lineWidth = 22; g.strokeRect(11, 11, w - 22, h - 22);
        g.beginPath(); g.moveTo(20, 20); g.lineTo(w - 20, h - 20); g.stroke();
        g.fillStyle = '#3f2a14'; for (const x of [14, w - 20]) for (const y of [14, h - 20]) g.fillRect(x, y, 6, 6);
      },
      sandbag: (g, w, h) => {
        g.fillStyle = '#7d6b47'; g.fillRect(0, 0, w, h);
        for (let row = 0; row < 5; row++) {
          for (let i = -1; i < 4; i++) {
            const x = i * 86 + (row % 2) * 43, y = (row * h) / 5;
            g.fillStyle = pick(['#c9b487', '#bfa878', '#d3bf93']);
            g.beginPath(); g.ellipse(x + 43, y + h / 10, 45, h / 10 + 1, 0, 0, Math.PI * 2); g.fill();
            g.strokeStyle = 'rgba(80,62,34,.7)'; g.lineWidth = 3; g.stroke();
          }
        }
        speckle(g, w, h, ['rgba(90,70,40,.35)', 'rgba(255,240,200,.3)'], 500, 2);
      },
      wood: (g, w, h) => {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = pick(['#9a6b3f', '#a87746', '#8c5f36']); g.fillRect((i * w) / 8, 0, w / 8, h);
          g.fillStyle = 'rgba(40,20,8,.6)'; g.fillRect((i * w) / 8, 0, 3, h);
        }
        speckle(g, w, h, ['rgba(60,35,12,.4)', 'rgba(225,180,120,.25)'], 400, 3);
        g.fillStyle = '#5b3a1e'; g.fillRect(0, 30, w, 18); g.fillRect(0, h - 48, w, 18);
      },
    };
    const styleOf = (b) => {
      if (b.x === 0 && b.z === 0) return { key: 'gold', draw: paint.container('#e69416'), top: 0x8a5a10, unit: 2.4 };
      if (b.h < 1) return { key: 'crate', draw: paint.crate, top: 0x9a6a36, unit: 1.1 };
      if (b.h < 1.3) return { key: 'sandbag', draw: paint.sandbag, top: 0xb7a274, unit: 1.4 };
      if (b.x === 0) return { key: 'wood', draw: paint.wood, top: 0x6f4a28, unit: 2.5 };
      return b.x < 0 ? { key: 'red', draw: paint.container('#b83a35'), top: 0x7a2420, unit: 2 } : { key: 'blue', draw: paint.container('#3760b8'), top: 0x22407f, unit: 2 };
    };
    for (const b of BOXES) {
      const st = styleOf(b), top = lambert(st.top);
      const face = (len) => lambert(0xffffff, { map: canvasTex(st.key, 256, 256, st.draw, Math.max(1, Math.round(len / st.unit)), 1) });
      const fx = face(b.d), fz = face(b.w);
      box(b.w, b.h, b.d, [fx, fx, top, top, fz, fz], b.x, b.h / 2, b.z);
      box(b.w + 0.02, 0.07, b.d + 0.02, lambert(0x2b2f3a), b.x, b.h - 0.01, b.z);
    }
    // menara bendera di tengah (di atas rintangan, tidak ikut tabrakan)
    const mast = lambert(0xd7dee8);
    function flag(x, y, z, color, size = 1) {
      mesh(new T.CylinderGeometry(0.035, 0.045, 1.6 * size, 6), mast, x, y + 0.8 * size, z);
      const pivot = new T.Group(); pivot.position.set(x, y + 1.35 * size, z); scene.add(pivot);
      mesh(new T.PlaneGeometry(0.9 * size, 0.5 * size), lambert(color, { side: T.DoubleSide }), 0.46 * size, 0, 0, pivot);
      flags.push({ pivot, phase: rand() * 6 });
    }
    flag(0, 2.2, 0, 0xfacc15, 1.5);

    /* ---------- tribun & penonton ---------- */
    const heads = [], bodies = [];
    const stand = lambert(0x8b95a7), seat = lambert(0x394357), roofMat = lambert(0xe11d48);
    for (const side of [-1, 1]) {
      for (let row = 0; row < 4; row++) {
        const z = side * (hd + 2.6 + row * 0.95), y = 0.55 + row * 0.55;
        box(24, y, 0.9, row % 2 ? stand : seat, 0, y / 2, z);
        for (let x = -11.5; x <= 11.5; x += 0.75) {
          if (rand() < 0.22) continue;
          const px = x + between(-0.15, 0.15);
          bodies.push({ x: px, y: y + 0.28, z, color: pick([0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15, 0xf8fafc, 0xa855f7, 0xfb923c]) });
          heads.push({ x: px, y: y + 0.72, z, color: pick([0xf2c7a0, 0xc98f62, 0x8d5a3b, 0xe8b48a]) });
        }
      }
      for (const x of [-12, -4, 4, 12]) box(0.14, 4.6, 0.14, rail, x, 2.3, side * (hd + 6.4));
      const roof = box(25, 0.14, 3.4, roofMat, 0, 4.65, side * (hd + 5));
      roof.rotation.x = side * 0.12;
    }
    instanced(new T.CylinderGeometry(0.17, 0.22, 0.56, 7), lambert(0xffffff), bodies);
    instanced(new T.SphereGeometry(0.16, 8, 6), lambert(0xffffff), heads);

    /* ---------- tenda tim, lampu, papan, umbul-umbul ---------- */
    const white = lambert(0xf1f5f9);
    for (const [side, color] of [[-1, 0xdc2626], [1, 0x2563eb]]) {
      for (const z of [-6, 6]) {
        const x = side * (hw + 4);
        for (const dx of [-1.4, 1.4]) for (const dz of [-1.4, 1.4]) box(0.1, 2.4, 0.1, white, x + dx, 1.2, z + dz);
        const roof = mesh(new T.ConeGeometry(2.35, 1.4, 4), lambert(color, { flatShading: true }), x, 3.1, z);
        roof.rotation.y = Math.PI / 4;
        box(1.8, 0.8, 0.7, lambert(0x6b4a31), x, 0.4, z);
        for (let i = 0; i < 3; i++) mesh(new T.CylinderGeometry(0.16, 0.16, 0.34, 10), lambert(color), x - 0.5 + i * 0.5, 0.97, z);
      }
      for (const z of [-hd + 1, 0, hd - 1]) flag(side * (hw + 1), 1.5, z, color, 1.6);
      const sign = canvasTex('sign', 1024, 384, (g, w, h) => {
        const grad = g.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#1e1b4b'); grad.addColorStop(1, '#831843');
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 26; i++) { g.fillStyle = pick(['#ef4444', '#3b82f6', '#22c55e', '#facc15']); const x = rand() * w, y = rand() * h; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(x + between(-28, 28), y + between(-28, 28), between(5, 18), 0, Math.PI * 2); g.fill(); } }
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = '#0b1020'; g.fillStyle = '#fff';
        g.font = '900 130px Segoe UI, sans-serif'; g.strokeText('PAINTBALL', w / 2, h * 0.4); g.fillText('PAINTBALL', w / 2, h * 0.4);
        g.font = '800 62px Segoe UI, sans-serif'; g.fillStyle = '#fde68a'; g.strokeText('DEVDESK ARENA', w / 2, h * 0.74); g.fillText('DEVDESK ARENA', w / 2, h * 0.74);
      });
      const x = side * (hw + 9);
      for (const z of [-3.6, 3.6]) box(0.3, 5, 0.3, rail, x, 2.5, z);
      box(0.3, 3.8, 10, rail, x, 6, 0);
      const face = mesh(new T.PlaneGeometry(9.6, 3.5), basic(0xffffff, { map: sign }), x - side * 0.17, 6, 0);
      face.rotation.y = -side * Math.PI / 2;
    }
    const lamp = basic(0xfff7d6);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = sx * (hw + 3), z = sz * (hd + 3);
        mesh(new T.CylinderGeometry(0.12, 0.22, 8, 8), rail, x, 4, z);
        const head = new T.Group(); head.position.set(x, 8.2, z); scene.add(head);
        box(1.8, 0.9, 0.2, rail, 0, 0, 0, head);
        for (const dx of [-0.55, 0, 0.55]) for (const dy of [-0.22, 0.22]) box(0.4, 0.3, 0.06, lamp, dx, dy, 0.12, head);
        head.lookAt(0, 1, 0);
      }
    }
    const pennants = [], line = lambert(0x334155);
    for (const side of [-1, 1]) {
      const z = side * (hd + 0.15);
      box(hw * 2, 0.02, 0.02, line, 0, 4.25, z);
      for (const x of [-hw, 0, hw]) box(0.06, 0.8, 0.06, line, x, 3.9, z);
      for (let x = -hw + 0.4, i = 0; x < hw; x += 0.65, i++) pennants.push({ x, y: 4.05, z, sx: 1, sy: 1, sz: 0.1, color: [0xef4444, 0xfacc15, 0x3b82f6, 0x22c55e, 0xffffff][i % 5] });
    }
    // segitiga terbalik
    const tri = new T.ConeGeometry(0.22, 0.4, 3); tri.rotateX(Math.PI);
    instanced(tri, lambert(0xffffff), pennants);

    return {
      update(t) {
        clouds.rotation.y = t * 0.004;
        for (const f of flags) { f.pivot.rotation.y = Math.sin(t * 2.2 + f.phase) * 0.35; f.pivot.rotation.z = Math.sin(t * 3.1 + f.phase) * 0.06; }
      },
    };
  }

  window.DDPaintballScene = { build };
})();

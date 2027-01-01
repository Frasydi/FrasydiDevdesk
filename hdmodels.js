/* Model HD per benda: bentuk dan detail baru untuk perabot, objek ruangan, dan halaman. Hanya dipakai saat
   gaya grafis HD aktif (lihat hdgeo.js); gaya Kartun memakai model asli. Ukuran tapak, tinggi dudukan/permukaan
   meja, dan bagian interaktif (layar TV, daun pintu, isi mangkuk, ikan) dipertahankan. */
(() => {
  const Geo = (typeof window !== 'undefined' && window.DDGeo) || (typeof require === 'function' ? require('./hdgeo.js') : null);
  const PAL = [0x7c3aed, 0x0ea5e9, 0xe11d48, 0x16a34a, 0xf59e0b, 0x64748b, 0x0f766e, 0x9a3412];

  /* ---------- tekstur bersih (serat kayu & ubin), dibuat sekali per proses ---------- */
  const texCache = new Map();
  function tex(T, key, w, h, draw) {
    if (typeof document === 'undefined') return null;
    if (!texCache.has(key)) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
      texCache.set(key, t);
    }
    return texCache.get(key);
  }
  const grain = (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const y = (i * 97) % h;
      g.strokeStyle = `rgba(90,52,24,${0.07 + (i % 5) * 0.025})`; g.lineWidth = 1 + (i % 3);
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + ((i % 7) - 3) * 2, w * 0.65, y - ((i % 5) - 2) * 3, w, y); g.stroke();
    }
  };
  const tiles = (g, w, h) => {
    g.fillStyle = '#f7fafc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b9c6d2'; g.lineWidth = 3;
    for (let x = 0; x <= w; x += w / 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += h / 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  };

  /* ---------- alat bantu ---------- */
  function kit(T) {
    const mats = new Map();
    const M = (color, rough = 0.6, metal = 0.05, extra) => {
      const key = [color, rough, metal, extra ? JSON.stringify(extra) : ''].join();
      if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
      return mats.get(key);
    };
    const add = (geo, m, x = 0, y = 0, z = 0, par) => {
      const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; if (par) par.add(o); return o;
    };
    // kotak dengan radius tepi tertentu; benda kecil cukup satu segmen lengkung per sisi
    const boxGeo = (w, h, d, r, k = Math.max(w, h, d) < 0.15 ? 1 : 2) =>
      Geo.roundBox(new T.BoxGeometry(w, h, d, 2 * k + 1, 2 * k + 1, 2 * k + 1), [w, h, d], Math.max(0.001, Math.min(r, w * 0.49, h * 0.49, d * 0.49)), k);
    const rb = (par, m, w, h, d, x, y, z, r = 0.02) => add(boxGeo(w, h, d, r), m, x, y, z, par);
    // bantalan empuk: kotak membulat yang menggembung di atas, bawah, depan, dan belakang
    const soft = (par, m, w, h, d, x, y, z, r = 0.08, bulge = 0.03) => {
      const geo = boxGeo(w, h, d, r, 3), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const u = Math.max(0, 1 - (2 * px / w) ** 2), v = Math.max(0, 1 - (2 * pz / d) ** 2), s = Math.max(0, 1 - (2 * py / h) ** 2);
        p.setXYZ(i, px, py + Math.sign(py) * bulge * u * v, pz + Math.sign(pz) * bulge * 0.6 * u * s);
      }
      smooth(geo); return add(geo, m, x, y, z, par);
    };
    function smooth(geo) {
      geo.computeVertexNormals();
      const p = geo.attributes.position, n = geo.attributes.normal, sum = new Map(), keys = [];
      for (let i = 0; i < p.count; i++) {
        const k = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4);
        keys.push(k);
        const s = sum.get(k) || [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); sum.set(k, s);
      }
      for (let i = 0; i < p.count; i++) { const s = sum.get(keys[i]), l = Math.hypot(...s) || 1; n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); }
      geo.computeBoundingBox(); geo.computeBoundingSphere();
    }
    const cyl = (par, m, rt, rb2, h, x, y, z, seg = 32) => add(new T.CylinderGeometry(rt, rb2, h, seg), m, x, y, z, par);
    const sph = (par, m, r, x, y, z, ws = 20, hs = 14) => add(new T.SphereGeometry(r, ws, hs), m, x, y, z, par);
    const lathe = (par, m, pts, x, y, z, seg = 36) => add(new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), seg), m, x, y, z, par);
    const tube = (par, m, pts, r, closed = false) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), closed), Math.max(12, pts.length * 8), r, 10, closed), m, 0, 0, 0, par);
    const torus = (par, m, R, t, x, y, z, flat = false, arc = Math.PI * 2) => { const o = add(new T.TorusGeometry(R, t, 12, 48, arc), m, x, y, z, par); if (flat) o.rotation.x = Math.PI / 2; return o; };
    // profil kaki bubut: sepatu, leher ramping, gelembung, batang mengecil, kerah
    const legGeo = (h, r) => new T.LatheGeometry([[0, 0], [0.62, 0], [0.72, 0.03], [0.5, 0.07], [0.46, 0.12], [0.85, 0.2], [0.95, 0.26], [0.6, 0.32], [0.55, 0.36], [0.72, 0.6], [0.88, 0.8], [1, 0.84], [0.8, 0.88], [1, 0.91], [1, 1], [0, 1]]
      .map(([a, b]) => new T.Vector2(a * r, b * h)), 24);
    const leg = (par, m, x, z, h, r = 0.04, y = 0) => add(legGeo(h, r), m, x, y, z, par);
    // gagang lengkung yang menonjol ke +z
    const handle = (par, m, x, y, z, len, vertical = false, r = 0.008) => {
      const a = len / 2, pts = [[-a, 0, 0], [-a * 0.85, 0, 0.032], [0, 0, 0.04], [a * 0.85, 0, 0.032], [a, 0, 0]];
      const o = tube(par, m, pts.map(([u, , w]) => (vertical ? [x, y + u, z + w] : [x + u, y, z + w])), r);
      return o;
    };
    const knob = (par, m, x, y, z, r = 0.022) => { const o = lathe(par, m, [[0, 0], [r * 0.45, 0], [r * 0.4, r * 0.7], [r, r * 1.1], [r * 0.85, r * 1.7], [0, r * 1.9]], x, y, z, 20); o.rotation.x = Math.PI / 2; return o; };
    // daun melengkung: pangkal di origin, tumbuh ke +y, ujung melengkung ke +z
    const leaf = (par, m, len, wid, x, y, z, yaw, tilt) => {
      const geo = new T.PlaneGeometry(wid, len, 6, 10), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = p.getY(i) / len + 0.5, k = Math.sin(Math.PI * Math.min(0.96, t * 0.9 + 0.06));
        const px = p.getX(i) * k;
        p.setXYZ(i, px, t * len, t * t * len * 0.35 + Math.abs(px) * 0.5);
      }
      smooth(geo);
      const o = add(geo, m, x, y, z, par); o.rotation.order = 'YXZ'; o.rotation.set(tilt, yaw, 0); return o;
    };
    const wood = (color, rough = 0.42) => {
      const map = tex(T, 'grain', 256, 256, grain);
      return M(color, rough, 0.04, map ? { map } : undefined);
    };
    const brass = () => M(0xd4af37, 0.25, 0.85), chrome = () => M(0xd5dae2, 0.18, 0.9), black = () => M(0x17181e, 0.45, 0.3);
    return { T, M, add, rb, soft, smooth, cyl, sph, lathe, tube, torus, leg, legGeo, handle, knob, leaf, wood, brass, chrome, black };
  }

  const clear = (g) => { for (const o of g.children.slice()) { g.remove(o); o.traverse((q) => { if (q.geometry) q.geometry.dispose(); }); } };
  const bounds = (T, g) => new T.Box3().setFromObject(g);
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- detail umum: kaki kotak jadi kaki bubut, daun meja diberi rangka ---------- */
  function refine(k, g) {
    const legs = [], tops = [];
    g.traverse((o) => {
      if (!o.isMesh || o.name || Object.keys(o.userData).filter((n) => n !== 'item').length) return;
      const q = o.geometry.parameters;
      if (o.geometry.type !== 'BoxGeometry' || !q || Math.abs(o.rotation.x) + Math.abs(o.rotation.z) > 0.01) return;
      const side = Math.max(q.width, q.depth);
      if (q.height >= 0.2 && side <= 0.13 && q.height >= 4 * side) legs.push([o, q]);
      else if (q.height >= 0.04 && q.height <= 0.14 && q.width >= 0.5 && q.depth >= 0.4 && o.position.y > 0.3) tops.push([o, q]);
    });
    for (const [o, q] of legs) {
      o.geometry.dispose();
      o.geometry = k.legGeo(q.height, Math.max(q.width, q.depth) * 0.62).translate(0, -q.height / 2, 0);
    }
    for (const [o, q] of tops) {
      const y = o.position.y - q.height / 2 - 0.035, { x, z } = o.position, w = q.width - 0.16, d = q.depth - 0.16, par = o.parent;
      for (const s of [-1, 1]) {
        k.rb(par, o.material, w, 0.07, 0.025, x, y, z + s * d / 2, 0.008);
        k.rb(par, o.material, 0.025, 0.07, d, x + s * w / 2, y, z, 0.008);
      }
    }
  }

  /* ---------- model pengganti (isi grup dibuang lalu dibangun ulang) ---------- */
  const BUILD = {
    meja(k, g) {
      const w = k.wood(0xa8713f), dark = k.wood(0x6e4526), br = k.brass();
      k.rb(g, w, 2.0, 0.07, 0.9, 0, 0.965, 0, 0.03);
      for (const s of [-1, 1]) { k.rb(g, dark, 1.78, 0.08, 0.03, 0, 0.89, s * 0.38); k.rb(g, dark, 0.03, 0.08, 0.74, s * 0.9, 0.89, 0); }
      for (const x of [-0.91, 0.91]) for (const z of [-0.37, 0.37]) k.leg(g, dark, x, z, 0.93, 0.05);
      k.rb(g, dark, 0.52, 0.36, 0.76, 0.6, 0.75, 0, 0.015);
      for (let i = 0; i < 2; i++) {
        const y = 0.665 + i * 0.165;
        k.rb(g, w, 0.46, 0.145, 0.02, 0.6, y, 0.385, 0.006); k.handle(g, br, 0.6, y, 0.393, 0.14);
      }
      k.cyl(g, k.black(), 0.045, 0.045, 0.012, -0.75, 1.003, -0.3); k.torus(g, br, 0.045, 0.006, -0.75, 1.008, -0.3, true);
    },
    kopi(k, g) {
      const w = k.wood(0x9a6536), dark = k.wood(0x5c3a20);
      k.rb(g, w, 1.2, 0.055, 0.7, 0, 0.472, 0, 0.027);
      k.rb(g, dark, 1.0, 0.03, 0.5, 0, 0.18, 0, 0.012);
      for (const x of [-1, 1]) for (const z of [-1, 1]) { const l = k.leg(g, dark, x * 0.52, z * 0.27, 0.45, 0.038); l.rotation.set(-z * 0.04, 0, x * 0.04); }
      for (let i = 0; i < 3; i++) k.rb(g, k.M(PAL[i * 2], 0.7), 0.3 - i * 0.02, 0.028, 0.22, -0.2, 0.21 + i * 0.03, 0.02, 0.006).rotation.y = i * 0.18 - 0.1;
      k.torus(g, k.brass(), 0.1, 0.008, 0.25, 0.2, 0, true);
    },
    kursi(k, g) {
      const cloth = k.M(0x2a2e3a, 0.88), plastic = k.M(0x17181f, 0.42, 0.25), ch = k.chrome();
      k.soft(g, cloth, 0.6, 0.085, 0.58, 0, 0.59, 0, 0.04, 0.012);
      k.rb(g, plastic, 0.46, 0.035, 0.44, 0, 0.53, 0, 0.012);
      // sandaran melengkung
      const back = k.soft(g, cloth, 0.54, 0.66, 0.06, 0, 1.06, 0.3, 0.03, 0.008), p = back.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) - (x / 0.27) ** 2 * 0.06 + Math.cos((y / 0.33) * 2.4) * 0.02); p.setX(i, x * (1 - Math.max(0, y / 0.33) * 0.14)); }
      k.smooth(back.geometry);
      k.soft(g, plastic, 0.34, 0.1, 0.04, 0, 0.93, 0.27, 0.018, 0.006);
      k.tube(g, plastic, [[0, 0.53, 0.14], [0, 0.56, 0.32], [0, 0.72, 0.36], [0, 1.02, 0.345]], 0.022);
      for (const s of [-1, 1]) {
        k.tube(g, plastic, [[s * 0.23, 0.54, 0.08], [s * 0.34, 0.56, 0.08], [s * 0.35, 0.74, 0.05]], 0.018);
        k.rb(g, plastic, 0.075, 0.035, 0.3, s * 0.35, 0.755, 0.02, 0.016);
      }
      k.cyl(g, ch, 0.03, 0.03, 0.3, 0, 0.37, 0); k.cyl(g, plastic, 0.048, 0.055, 0.2, 0, 0.2, 0);
      k.cyl(g, plastic, 0.075, 0.085, 0.07, 0, 0.11, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a);
        k.tube(g, plastic, [[sn * 0.04, 0.125, cs * 0.04], [sn * 0.22, 0.12, cs * 0.22], [sn * 0.4, 0.09, cs * 0.4]], 0.026);
        k.cyl(g, ch, 0.012, 0.012, 0.04, sn * 0.4, 0.075, cs * 0.4, 12);
        for (const s of [-1, 1]) { const wl = k.cyl(g, plastic, 0.042, 0.042, 0.022, sn * 0.4 + cs * s * 0.018, 0.042, cs * 0.4 - sn * s * 0.018, 20); wl.rotation.order = 'YXZ'; wl.rotation.set(0, a, Math.PI / 2); }
      }
    },
    kursimakan(k, g, c) {
      const w = k.wood(c || 0x9b6a40, 0.5);
      k.rb(g, w, 0.46, 0.05, 0.46, 0, 0.465, 0, 0.022);
      k.soft(g, k.M(0xd8c3a5, 0.95), 0.4, 0.035, 0.38, 0, 0.5, -0.02, 0.016, 0.014);
      for (const x of [-0.19, 0.19]) { k.leg(g, w, x, -0.19, 0.45, 0.03); k.tube(g, w, [[x, 0, 0.21], [x, 0.4, 0.19], [x, 0.75, 0.205], [x, 1.01, 0.235]], 0.024); }
      k.tube(g, w, [[-0.22, 0.98, 0.23], [0, 1.02, 0.25], [0.22, 0.98, 0.23]], 0.032);
      k.tube(g, w, [[-0.19, 0.66, 0.2], [0, 0.66, 0.215], [0.19, 0.66, 0.2]], 0.018);
      for (const x of [-0.09, 0, 0.09]) k.tube(g, w, [[x, 0.66, 0.212], [x * 1.15, 0.82, 0.22], [x, 0.99, 0.245]], 0.012);
      for (const x of [-0.19, 0.19]) k.tube(g, w, [[x, 0.18, -0.19], [x, 0.18, 0.2]], 0.012);
      k.tube(g, w, [[-0.19, 0.18, 0], [0.19, 0.18, 0]], 0.012);
    },
    bangku(k, g, c) {
      const w = k.wood(0xb88a5a, 0.55), cloth = k.M(c || 0x3b82f6, 0.92);
      k.cyl(g, w, 0.23, 0.24, 0.05, 0, 0.51, 0, 40);
      k.lathe(g, cloth, [[0, 0], [0.23, 0], [0.252, 0.018], [0.245, 0.048], [0.19, 0.07], [0.09, 0.076], [0.02, 0.066], [0, 0.066]], 0, 0.53, 0, 48);
      k.sph(g, cloth, 0.022, 0, 0.597, 0);
      k.torus(g, k.M(0x1f2937, 0.8), 0.247, 0.007, 0, 0.545, 0, true);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a);
        k.tube(g, w, [[sn * 0.21, 0, cs * 0.21], [sn * 0.175, 0.28, cs * 0.175], [sn * 0.14, 0.5, cs * 0.14]], 0.026);
      }
      k.torus(g, k.brass(), 0.18, 0.011, 0, 0.2, 0, true);
    },
    kursisantai(k, g, c) {
      const f = k.M(c || 0x2f6f5a, 0.96), pip = k.M(new k.T.Color(c || 0x2f6f5a).multiplyScalar(0.6).getHex(), 0.9), w = k.wood(0x5c3a20);
      k.rb(g, f, 0.86, 0.18, 0.76, 0, 0.23, 0.02, 0.05);
      k.soft(g, f, 0.6, 0.14, 0.66, 0, 0.385, 0.07, 0.06, 0.025);
      const back = k.soft(g, f, 0.72, 0.56, 0.18, 0, 0.67, -0.27, 0.085, 0.03); back.rotation.x = -0.09;
      for (const s of [-1, 1]) {
        k.rb(g, f, 0.14, 0.24, 0.72, s * 0.37, 0.42, 0.03, 0.05);
        k.cyl(g, f, 0.085, 0.085, 0.72, s * 0.385, 0.56, 0.03).rotation.x = Math.PI / 2;
        k.torus(g, pip, 0.082, 0.007, s * 0.385, 0.56, 0.392);
        k.sph(g, pip, 0.018, s * 0.385, 0.56, 0.392);
        for (const z of [-0.3, 0.33]) k.leg(g, w, s * 0.34, z, 0.14, 0.038);
      }
      k.tube(g, pip, [[-0.29, 0.455, 0.39], [0, 0.468, 0.405], [0.29, 0.455, 0.39]], 0.008);
      const pil = k.soft(g, k.M(0xf2c14e, 0.95), 0.3, 0.28, 0.1, 0.1, 0.61, -0.12, 0.048, 0.03); pil.rotation.set(-0.22, 0.12, 0.1);
    },
    beanbag(k, g, c) {
      const col = c || 0xe11d48, f = k.M(col, 0.96), pip = k.M(new k.T.Color(col).multiplyScalar(0.55).getHex(), 0.9);
      const blob = (r, sx, sy, sz, y, z, dent) => {
        const geo = new k.T.SphereGeometry(r, 56, 40), p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), yy = p.getY(i), zz = p.getZ(i), a = Math.atan2(zz, x), t = yy / r;
          const wr = 1 + 0.028 * Math.sin(a * 9 + t * 5) * (1 - t * t) + 0.02 * Math.sin(a * 4 - t * 11) * (1 - t * t);
          const sag = dent * Math.max(0, t) * Math.exp(-(x * x + zz * zz) / (r * r * 0.35));
          p.setXYZ(i, x * wr * sx, Math.max(-r * 0.72, yy - sag) * sy, zz * wr * sz);
        }
        k.smooth(geo); return k.add(geo, f, 0, y, z, g);
      };
      blob(0.5, 1, 0.58, 1, 0.21, 0, 0.14);
      blob(0.36, 1.05, 0.95, 0.55, 0.52, -0.3, 0.02);
      k.tube(g, pip, [...Array(16).keys()].map((i) => { const a = (i / 16) * Math.PI * 2; return [Math.cos(a) * 0.5, 0.19, Math.sin(a) * 0.5]; }), 0.008, true);
    },
    sofa(k, g, c) {
      const col = c || 0x4b5f8a, f = k.M(col, 0.96), pip = k.M(new k.T.Color(col).multiplyScalar(0.62).getHex(), 0.9), w = k.wood(0x5c3a20);
      k.rb(g, f, 1.56, 0.2, 0.76, 0, 0.23, 0.02, 0.05);
      for (const s of [-1, 1]) {
        k.soft(g, f, 0.72, 0.15, 0.62, s * 0.362, 0.4, 0.09, 0.06, 0.028);
        const back = k.soft(g, f, 0.72, 0.42, 0.17, s * 0.362, 0.69, -0.22, 0.08, 0.04); back.rotation.x = -0.11;
        k.tube(g, pip, [[s * 0.362 - 0.33, 0.47, 0.395], [s * 0.362, 0.484, 0.41], [s * 0.362 + 0.33, 0.47, 0.395]], 0.007);
        k.rb(g, f, 0.18, 0.34, 0.8, s * 0.81, 0.33, 0, 0.06);
        k.cyl(g, f, 0.105, 0.105, 0.8, s * 0.82, 0.54, 0).rotation.x = Math.PI / 2;
        k.torus(g, pip, 0.1, 0.008, s * 0.82, 0.54, 0.4); k.sph(g, pip, 0.022, s * 0.82, 0.54, 0.4);
        for (const z of [-0.31, 0.31]) k.leg(g, w, s * 0.79, z, 0.16, 0.042);
      }
      k.rb(g, f, 1.72, 0.52, 0.13, 0, 0.57, -0.34, 0.06);
      [[-0.56, 0xf2c14e, 0.18], [0.57, 0xe9e4da, -0.16]].forEach(([x, cc, r]) => {
        const p = k.soft(g, k.M(cc, 0.95), 0.32, 0.3, 0.11, x, 0.63, -0.09, 0.052, 0.032); p.rotation.set(-0.24, r, r * 0.7);
      });
    },
    rak(k, g) {
      const w = k.wood(0x7a5032), dark = k.wood(0x4a3020), br = k.brass();
      for (const x of [-0.58, 0.58]) { k.rb(g, w, 0.045, 1.96, 0.36, x, 1.0, 0, 0.012); for (const z of [-0.1, 0.1]) k.rb(g, dark, 0.008, 1.8, 0.04, x + Math.sign(x) * 0.026, 1.0, z, 0.003); }
      for (let i = 0; i < 9; i++) k.rb(g, dark, 0.124, 1.96, 0.014, -0.52 + i * 0.13, 1.0, -0.172, 0.004);
      k.rb(g, w, 1.24, 0.045, 0.4, 0, 1.98, 0, 0.018); k.rb(g, w, 1.2, 0.03, 0.38, 0, 2.015, 0, 0.012);
      k.rb(g, dark, 1.2, 0.07, 0.37, 0, 0.035, 0, 0.012);
      [0.09, 0.53, 0.98, 1.43, 1.88].forEach((y, row) => {
        k.rb(g, w, 1.13, 0.035, 0.35, 0, y, 0, 0.01);
        if (row === 1) k.lathe(g, k.M(0x2f6f8f, 0.2, 0.1), [[0, 0], [0.06, 0], [0.095, 0.07], [0.07, 0.15], [0.032, 0.2], [0.045, 0.25], [0.036, 0.25]], 0.42, y + 0.018, 0);
        if (row === 3) { k.cyl(g, br, 0.05, 0.065, 0.025, 0.4, y + 0.03, 0); k.sph(g, k.M(0x2b6cb0, 0.35), 0.09, 0.4, y + 0.135, 0, 32, 24); k.torus(g, br, 0.104, 0.007, 0.4, y + 0.135, 0, false, Math.PI * 1.3).rotation.z = -0.6; }
      });
    },
    tanaman(k, g) {
      const pot = k.M(0xe9e6df, 0.28, 0.05), soil = k.M(0x3b2a1c, 1), stem = k.M(0x4d6b2f, 0.8);
      const greens = [0x1f8a4c, 0x2fa35a, 0x176b3f].map((c) => k.M(c, 0.55, 0.05, { side: k.T.DoubleSide }));
      k.lathe(g, pot, [[0, 0], [0.18, 0], [0.2, 0.02], [0.22, 0.06], [0.27, 0.3], [0.29, 0.44], [0.305, 0.47], [0.305, 0.5], [0.27, 0.5], [0.255, 0.45], [0, 0.45]], 0, 0, 0, 48);
      k.torus(g, k.brass(), 0.283, 0.008, 0, 0.4, 0, true);
      k.cyl(g, soil, 0.255, 0.255, 0.02, 0, 0.455, 0, 40);
      for (let i = 0; i < 14; i++) k.sph(g, soil, 0.018 + rnd() * 0.014, Math.cos(i * 2.4) * (0.06 + (i % 5) * 0.036), 0.47, Math.sin(i * 2.4) * (0.06 + (i % 5) * 0.036), 10, 8);
      for (let i = 0; i < 30; i++) {
        const a = i * 2.39996, lift = i / 30, h = 0.52 + lift * 0.55, r = 0.16 * (1 - lift * 0.5);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        k.tube(g, stem, [[x * 0.25, 0.46, z * 0.25], [x * 0.7, (0.46 + h) / 2, z * 0.7], [x, h, z]], 0.007);
        k.leaf(g, greens[i % 3], 0.3 - lift * 0.08, 0.13 - lift * 0.03, x, h, z, Math.PI / 2 - a, 0.95 - lift * 0.75);
      }
    },
    karpet(k, g, c) {
      const col = new k.T.Color(c || 0x7c3aed), hex = '#' + col.getHexString();
      const map = tex(k.T, 'rug' + hex, 520, 360, (x, w, h) => {
        const shade = (f) => '#' + col.clone().multiplyScalar(f).getHexString();
        x.fillStyle = hex; x.fillRect(0, 0, w, h);
        x.fillStyle = shade(0.55); x.fillRect(22, 22, w - 44, h - 44); x.fillStyle = '#e8dcc0'; x.fillRect(40, 40, w - 80, h - 80); x.fillStyle = shade(0.75); x.fillRect(52, 52, w - 104, h - 104);
        const diamond = (cx, cy, rx, ry, f) => { x.fillStyle = f; x.beginPath(); x.moveTo(cx - rx, cy); x.lineTo(cx, cy - ry); x.lineTo(cx + rx, cy); x.lineTo(cx, cy + ry); x.closePath(); x.fill(); };
        diamond(w / 2, h / 2, 150, 105, shade(0.45)); diamond(w / 2, h / 2, 110, 76, '#e8dcc0'); diamond(w / 2, h / 2, 72, 50, hex); diamond(w / 2, h / 2, 28, 20, '#f2c14e');
        for (const [cx, cy] of [[90, 90], [w - 90, 90], [90, h - 90], [w - 90, h - 90]]) { diamond(cx, cy, 30, 24, '#e8dcc0'); diamond(cx, cy, 14, 11, shade(0.45)); }
        for (let i = 60; i < w - 50; i += 24) { diamond(i, 31, 8, 7, '#f2c14e'); diamond(i, h - 31, 8, 7, '#f2c14e'); }
      });
      const m = map ? k.M(0xffffff, 1, 0, { map }) : k.M(col.getHex(), 1);
      k.rb(g, k.M(col.clone().multiplyScalar(0.7).getHex(), 1), 2.6, 0.014, 1.8, 0, 0.008, 0, 0.006).castShadow = false;
      const top = k.add(new k.T.PlaneGeometry(2.58, 1.78), m, 0, 0.0165, 0, g); top.rotation.x = -Math.PI / 2; top.castShadow = false;
      const fringe = k.M(0xeadfc8, 1);
      for (const s of [-1, 1]) for (let i = 0; i < 44; i++) { const t = k.cyl(g, fringe, 0.005, 0.007, 0.11, s * 1.35, 0.008, -0.86 + i * 0.04, 7); t.rotation.z = Math.PI / 2; t.rotation.y = ((i % 3) - 1) * 0.09; t.castShadow = false; }
    },
    mejamakan(k, g) {
      const w = k.wood(0xa06a3c), dark = k.wood(0x6e4526), st = k.chrome();
      k.rb(g, w, 1.4, 0.055, 0.8, 0, 0.762, 0, 0.026);
      for (const s of [-1, 1]) { k.rb(g, dark, 1.2, 0.07, 0.025, 0, 0.7, s * 0.31); k.rb(g, dark, 0.025, 0.07, 0.6, s * 0.61, 0.7, 0); }
      for (const x of [-0.63, 0.63]) for (const z of [-0.33, 0.33]) k.leg(g, dark, x, z, 0.735, 0.042);
      k.rb(g, k.M(0xb33a3a, 0.95), 0.34, 0.006, 0.82, 0, 0.793, 0, 0.002);
      for (const x of [-0.38, 0.38]) {
        k.rb(g, k.M(0xd9c7a3, 0.95), 0.32, 0.004, 0.26, x, 0.792, 0.08, 0.002);
        for (const s of [-1, 1]) { k.rb(g, st, 0.014, 0.006, 0.15, x + s * 0.175, 0.794, 0.08, 0.003); k.sph(g, st, 0.018, x + s * 0.175, 0.795, 0.005).scale.set(0.8, 0.25, 1.4); }
      }
      k.lathe(g, k.M(0x2f6f8f, 0.2, 0.1), [[0, 0], [0.045, 0], [0.07, 0.06], [0.03, 0.14], [0.042, 0.19], [0.033, 0.19]], 0, 0.796, -0.14);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.055, y = 1.08 + (i % 2) * 0.05;
        k.tube(g, k.M(0x3f7d3a, 0.8), [[0, 0.95, -0.14], [x * 0.6, 1.03, -0.14], [x, y, -0.13]], 0.004);
        for (let p = 0; p < 6; p++) k.sph(g, k.M([0xf472b6, 0xfacc15, 0xfb7185][i], 0.7), 0.017, x + Math.cos(p) * 0.022, y, -0.13 + Math.sin(p) * 0.022, 10, 8).scale.y = 0.55;
        k.sph(g, k.brass(), 0.012, x, y + 0.008, -0.13, 10, 8);
      }
    },
    kasur(k, g, c) {
      const w = k.wood(0x7a4d2c), linen = k.M(0xf2efe8, 0.95), quilt = k.M(c || 0x4b5f8a, 0.94), tuft = k.M(0xcbb89a, 0.95);
      k.rb(g, w, 1.7, 0.18, 2.08, 0, 0.21, 0, 0.03);
      for (const x of [-0.82, 0.82]) {
        for (const [z, h] of [[-1.01, 1.08], [1.01, 0.52]]) { k.rb(g, w, 0.09, h, 0.09, x, h / 2, z, 0.02); k.lathe(g, w, [[0, 0], [0.04, 0], [0.025, 0.02], [0.055, 0.06], [0.045, 0.1], [0, 0.12]], x, h, z, 28); }
      }
      k.rb(g, w, 1.58, 0.62, 0.05, 0, 0.66, -1.04, 0.02); k.rb(g, w, 1.72, 0.07, 0.09, 0, 1.0, -1.03, 0.03);
      k.soft(g, tuft, 1.42, 0.46, 0.07, 0, 0.69, -0.99, 0.03, 0.012);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) k.sph(g, w, 0.018, -0.48 + i * 0.24, 0.62 + j * 0.17, -0.947, 10, 8);
      k.rb(g, w, 1.58, 0.24, 0.05, 0, 0.31, 1.02, 0.02);
      k.soft(g, linen, 1.58, 0.22, 1.98, 0, 0.41, 0.01, 0.08, 0.008);
      // selimut berlipat dengan tepi yang menjuntai
      const geo = new k.T.PlaneGeometry(1.74, 1.3, 70, 52), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = -p.getY(i), over = Math.max(0, Math.abs(x) - 0.78), end = Math.max(0, z - 0.6);
        const fold = 0.012 * Math.sin(x * 11 + z * 5) + 0.009 * Math.sin(z * 17 - x * 7);
        p.setXYZ(i, Math.sign(x) * (Math.min(Math.abs(x), 0.78) + Math.min(over, 0.04)), 0.556 + fold - over * 1.9 - end * 1.6, z);
      }
      k.smooth(geo); k.add(geo, quilt, 0, 0, 0.35, g);
      quilt.side = k.T.DoubleSide;
      k.soft(g, linen, 1.62, 0.07, 0.2, 0, 0.58, -0.28, 0.032, 0.012);
      for (const x of [-0.4, 0.4]) { const pl = k.soft(g, k.M(0xffffff, 0.95), 0.6, 0.12, 0.38, x, 0.6, -0.72, 0.058, 0.045); pl.rotation.set(-0.08, x * 0.12, 0); }
      k.soft(g, k.M(0xf2c14e, 0.95), 0.3, 0.26, 0.09, 0, 0.68, -0.56, 0.042, 0.028).rotation.x = -0.35;
    },
    lemari(k, g) {
      const w = k.wood(0x7b5336), dark = k.wood(0x55371f), br = k.brass();
      k.rb(g, w, 1.18, 1.86, 0.52, 0, 1.01, -0.01, 0.015);
      k.rb(g, dark, 1.22, 0.05, 0.55, 0, 1.955, 0, 0.018); k.rb(g, w, 1.2, 0.04, 0.54, 0, 1.995, 0, 0.012);
      k.rb(g, dark, 1.2, 0.09, 0.54, 0, 0.085, 0, 0.015);
      for (const x of [-0.53, 0.53]) for (const z of [-0.2, 0.2]) k.lathe(g, dark, [[0, 0], [0.028, 0], [0.045, 0.02], [0.032, 0.045], [0, 0.045]], x, 0, z, 24);
      for (const s of [-1, 1]) {
        k.rb(g, w, 0.56, 1.72, 0.022, s * 0.29, 1.03, 0.262, 0.008);
        for (const [y, h] of [[1.43, 0.78], [0.58, 0.66]]) {
          for (const q of [-1, 1]) { k.rb(g, dark, 0.44, 0.028, 0.016, s * 0.29, y + q * h / 2, 0.278, 0.007); k.rb(g, dark, 0.028, h, 0.016, s * 0.29 + q * 0.21, y, 0.278, 0.007); }
          k.rb(g, w, 0.34, h - 0.12, 0.012, s * 0.29, y, 0.275, 0.006);
        }
        k.handle(g, br, s * 0.055, 1.03, 0.278, 0.2, true, 0.009);
        for (const y of [0.35, 1.7]) k.cyl(g, br, 0.01, 0.01, 0.07, s * 0.575, y, 0.274, 10);
      }
    },
    nakas(k, g) {
      const w = k.wood(0x8a5a36), dark = k.wood(0x5c3a20), br = k.brass();
      k.rb(g, w, 0.45, 0.03, 0.4, 0, 0.485, 0, 0.014);
      k.rb(g, w, 0.41, 0.32, 0.36, 0, 0.31, 0, 0.012);
      for (const y of [0.23, 0.39]) { k.rb(g, dark, 0.36, 0.135, 0.016, 0, y, 0.186, 0.006); k.knob(g, br, 0, y, 0.193); }
      for (const x of [-0.18, 0.18]) for (const z of [-0.155, 0.155]) k.leg(g, dark, x, z, 0.15, 0.026);
      k.lathe(g, br, [[0, 0], [0.085, 0], [0.09, 0.012], [0.03, 0.028], [0.05, 0.08], [0.056, 0.11], [0.02, 0.16], [0.012, 0.22], [0, 0.22]], -0.04, 0.5, 0);
      k.lathe(g, k.M(0xffe9b0, 0.8, 0, { emissive: 0xffd27a, emissiveIntensity: 0.55, side: k.T.DoubleSide }), [[0.14, 0], [0.135, 0.015], [0.095, 0.145], [0.09, 0.16]], -0.04, 0.66, 0, 48);
      for (const [r, y] of [[0.139, 0.662], [0.092, 0.818]]) k.torus(g, br, r, 0.005, -0.04, y, 0, true);
      k.tube(g, br, [[0.04, 0.7, 0.04], [0.05, 0.63, 0.06], [0.05, 0.6, 0.065]], 0.0025); k.sph(g, br, 0.008, 0.05, 0.595, 0.065, 8, 6);
      k.rb(g, k.M(0x0f766e, 0.7), 0.1, 0.025, 0.14, 0.13, 0.514, 0.06, 0.005).rotation.y = 0.3;
    },
    tv(k, g) {
      const screen = g.getObjectByName('tvscreen'); if (screen) g.remove(screen);
      clear(g);
      const w = k.wood(0x4a3426), dark = k.black(), br = k.brass(), ch = k.chrome();
      k.rb(g, w, 1.3, 0.035, 0.4, 0, 0.478, 0, 0.016);
      k.rb(g, w, 1.24, 0.32, 0.36, 0, 0.3, -0.005, 0.014);
      for (const s of [-1, 1]) {
        k.rb(g, w, 0.38, 0.27, 0.018, s * 0.4, 0.3, 0.184, 0.007); k.knob(g, br, s * 0.25, 0.3, 0.19, 0.016);
        for (const z of [-0.14, 0.14]) { const l = k.leg(g, w, s * 0.56, z, 0.15, 0.028); l.rotation.z = s * 0.1; }
      }
      k.rb(g, dark, 0.38, 0.27, 0.012, 0, 0.3, 0.178, 0.004);
      k.rb(g, dark, 0.34, 0.055, 0.22, 0, 0.23, 0.07, 0.012); k.sph(g, k.M(0x22d3ee, 0.4, 0, { emissive: 0x22d3ee, emissiveIntensity: 1.2 }), 0.006, 0.13, 0.23, 0.182, 8, 6);
      k.rb(g, dark, 0.36, 0.018, 0.2, 0, 0.505, 0.02, 0.008);
      k.rb(g, ch, 0.07, 0.09, 0.025, 0, 0.55, -0.015, 0.01);
      k.rb(g, dark, 1.16, 0.68, 0.04, 0, 0.9, 0, 0.012);
      for (const y of [0.578, 1.222]) k.rb(g, ch, 1.15, 0.008, 0.012, 0, y, 0.022, 0.003);
      for (const x of [-0.571, 0.571]) k.rb(g, ch, 0.008, 0.64, 0.012, x, 0.9, 0.022, 0.003);
      k.rb(g, dark, 0.7, 0.42, 0.05, 0, 0.87, -0.04, 0.02);
      if (screen) g.add(screen);
      for (const s of [-1, 1]) {
        k.rb(g, dark, 0.1, 0.24, 0.13, s * 0.55, 0.615, 0.08, 0.025);
        for (const [y, r] of [[0.665, 0.026], [0.575, 0.038]]) { k.torus(g, ch, r, 0.005, s * 0.55, y, 0.147); k.sph(g, k.M(0x2d313f, 0.7), r * 0.75, s * 0.55, y, 0.14, 14, 10).scale.z = 0.4; }
      }
      k.rb(g, dark, 0.05, 0.018, 0.15, 0.24, 0.506, 0.08, 0.008).rotation.y = -0.4;
    },
    kulkas(k, g) {
      const body = k.M(0xe6e9ee, 0.22, 0.35), seal = k.M(0x9aa1ad, 0.6), ch = k.chrome(), dark = k.black();
      k.rb(g, body, 0.8, 1.84, 0.66, 0, 0.98, -0.025, 0.07);
      for (const x of [-0.32, 0.32]) for (const z of [-0.28, 0.25]) k.cyl(g, dark, 0.035, 0.028, 0.06, x, 0.03, z, 16);
      for (const [y, h] of [[1.625, 0.52], [0.72, 1.24]]) { k.rb(g, seal, 0.77, h + 0.015, 0.02, 0, y, 0.31, 0.008); k.rb(g, body, 0.78, h, 0.06, 0, y, 0.345, 0.028); }
      for (const [y, h] of [[1.57, 0.34], [0.92, 0.6]]) {
        k.tube(g, ch, [[0.31, y - h / 2, 0.37], [0.31, y - h / 2 + 0.04, 0.425], [0.31, y + h / 2 - 0.04, 0.425], [0.31, y + h / 2, 0.37]], 0.016);
      }
      k.rb(g, dark, 0.26, 0.34, 0.012, -0.14, 1.04, 0.377, 0.005); k.rb(g, k.M(0x2d313f, 0.3, 0.6), 0.2, 0.2, 0.012, -0.14, 0.99, 0.383, 0.004);
      for (const x of [-0.19, -0.09]) k.cyl(g, ch, 0.012, 0.018, 0.05, x, 1.07, 0.395, 12);
      k.sph(g, k.M(0x22d3ee, 0.4, 0, { emissive: 0x22d3ee, emissiveIntensity: 1.4 }), 0.008, -0.14, 1.17, 0.384, 8, 6);
      for (let i = 0; i < 6; i++) k.rb(g, dark, 0.62, 0.007, 0.008, 0, 0.09 + i * 0.012, 0.31, 0.002);
      [[-0.22, 1.7, 0xef4444], [-0.08, 1.58, 0xfacc15], [0.1, 1.72, 0x22c55e]].forEach(([x, y, c]) => k.cyl(g, k.M(c, 0.35), 0.03, 0.03, 0.014, x, y, 0.382, 20).rotation.x = Math.PI / 2);
      k.rb(g, k.M(0xffffff, 0.9), 0.13, 0.16, 0.004, -0.2, 1.52, 0.378, 0.001).rotation.z = 0.08;
    },
    kompor(k, g) {
      const body = k.M(0xd9dde3, 0.25, 0.55), dark = k.black(), ch = k.chrome(), iron = k.M(0x202127, 0.55, 0.6);
      k.rb(g, body, 1.0, 0.82, 0.62, 0, 0.49, -0.01, 0.025); k.rb(g, dark, 0.96, 0.08, 0.56, 0, 0.045, -0.02, 0.01);
      k.rb(g, k.M(0x14151b, 0.12, 0.4), 1.0, 0.035, 0.66, 0, 0.917, 0, 0.015);
      k.rb(g, body, 1.0, 0.2, 0.03, 0, 1.03, -0.31, 0.012);
      for (const x of [-0.23, 0.23]) for (const z of [-0.14, 0.14]) {
        k.cyl(g, ch, 0.095, 0.105, 0.012, x, 0.94, z, 40); k.cyl(g, iron, 0.045, 0.055, 0.018, x, 0.953, z);
        k.torus(g, iron, 0.105, 0.009, x, 0.97, z, true);
        for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4; k.rb(g, iron, 0.075, 0.016, 0.016, x + Math.cos(a) * 0.075, 0.97, z + Math.sin(a) * 0.075, 0.006).rotation.y = -a; }
      }
      k.lathe(g, ch, [[0, 0], [0.108, 0], [0.122, 0.012], [0.126, 0.105], [0.134, 0.112], [0.12, 0.116], [0, 0.116]], -0.23, 0.98, -0.14, 48);
      k.lathe(g, ch, [[0, 0.03], [0.06, 0.022], [0.126, 0]], -0.23, 1.096, -0.14, 48); k.sph(g, dark, 0.022, -0.23, 1.135, -0.14);
      for (const s of [-1, 1]) k.torus(g, dark, 0.035, 0.008, -0.23 + s * 0.13, 1.07, -0.14, true);
      for (let i = 0; i < 5; i++) { k.cyl(g, dark, 0.028, 0.034, 0.035, -0.36 + i * 0.18, 0.82, 0.318, 24).rotation.x = Math.PI / 2; k.rb(g, ch, 0.007, 0.04, 0.007, -0.36 + i * 0.18, 0.82, 0.339, 0.002); }
      k.rb(g, ch, 0.86, 0.5, 0.012, 0, 0.42, 0.301, 0.005); k.rb(g, k.M(0x0d0e13, 0.08, 0.5), 0.74, 0.36, 0.012, 0, 0.39, 0.307, 0.005);
      k.tube(g, ch, [[-0.32, 0.62, 0.3], [-0.3, 0.62, 0.365], [0.3, 0.62, 0.365], [0.32, 0.62, 0.3]], 0.016);
    },
    bakcuci(k, g) {
      const w = k.wood(0x6b5040), stone = k.M(0xd9dce2, 0.18, 0.15), ch = k.chrome();
      k.rb(g, w, 1.18, 0.8, 0.6, 0, 0.5, -0.015, 0.012); k.rb(g, k.black(), 1.14, 0.1, 0.54, 0, 0.05, -0.03, 0.008);
      for (const x of [-0.29, 0.29]) {
        k.rb(g, w, 0.55, 0.58, 0.022, x, 0.43, 0.292, 0.008); k.rb(g, w, 0.4, 0.43, 0.012, x, 0.43, 0.306, 0.006);
        k.handle(g, ch, x + (x < 0 ? 0.2 : -0.2), 0.56, 0.31, 0.16, true);
        k.rb(g, w, 0.55, 0.13, 0.022, x, 0.81, 0.292, 0.008); k.handle(g, ch, x, 0.81, 0.303, 0.14);
      }
      // meja atas mengelilingi bak yang benar-benar cekung
      k.rb(g, stone, 1.22, 0.045, 0.1, 0, 0.92, -0.28, 0.015); k.rb(g, stone, 1.22, 0.045, 0.1, 0, 0.92, 0.28, 0.015);
      k.rb(g, stone, 0.17, 0.045, 0.47, -0.525, 0.92, 0, 0.012); k.rb(g, stone, 0.57, 0.045, 0.47, 0.325, 0.92, 0, 0.012);
      k.rb(g, ch, 0.5, 0.012, 0.42, -0.19, 0.906, 0.002, 0.004);
      for (const s of [-1, 1]) { k.rb(g, ch, 0.5, 0.04, 0.012, -0.19, 0.93, s * 0.205, 0.005); k.rb(g, ch, 0.012, 0.04, 0.42, -0.19 + s * 0.245, 0.93, 0, 0.005); }
      k.cyl(g, k.black(), 0.028, 0.028, 0.006, -0.19, 0.914, 0.02);
      k.cyl(g, ch, 0.028, 0.035, 0.05, -0.19, 0.97, -0.27);
      k.tube(g, ch, [[-0.19, 0.97, -0.27], [-0.19, 1.19, -0.27], [-0.19, 1.25, -0.2], [-0.19, 1.22, -0.1], [-0.19, 1.16, -0.08]], 0.017);
      for (const s of [-1, 1]) { k.cyl(g, ch, 0.018, 0.022, 0.05, -0.19 + s * 0.1, 0.967, -0.28, 20); k.rb(g, ch, 0.065, 0.012, 0.012, -0.19 + s * 0.12, 1.0, -0.28, 0.005); }
      for (let i = 0; i < 6; i++) k.rb(g, ch, 0.012, 0.006, 0.3, 0.17 + i * 0.05, 0.945, 0.01, 0.002);
      k.lathe(g, k.M(0x2f6f8f, 0.25), [[0, 0], [0.038, 0], [0.04, 0.11], [0.015, 0.135], [0.012, 0.17], [0, 0.17]], 0.52, 0.943, -0.2, 28);
    },
    galon(k, g) {
      const body = k.M(0xf1f3f6, 0.25), ch = k.chrome(), dark = k.black();
      const water = k.M(0x60b8f0, 0.06, 0.1, { transparent: true, opacity: 0.55 });
      k.rb(g, body, 0.38, 0.9, 0.34, 0, 0.5, -0.01, 0.045); k.rb(g, dark, 0.34, 0.05, 0.3, 0, 0.025, -0.01, 0.01);
      k.rb(g, dark, 0.29, 0.27, 0.012, 0, 0.75, 0.163, 0.005);
      k.rb(g, ch, 0.28, 0.018, 0.08, 0, 0.62, 0.17, 0.006);
      for (let i = -3; i <= 3; i++) k.rb(g, dark, 0.008, 0.003, 0.06, i * 0.034, 0.631, 0.17, 0.001);
      for (const [x, c] of [[-0.07, 0x2563eb], [0.07, 0xdc2626]]) {
        const tap = k.M(c, 0.25);
        k.cyl(g, tap, 0.018, 0.018, 0.05, x, 0.83, 0.185, 20).rotation.x = Math.PI / 2;
        k.cyl(g, tap, 0.01, 0.014, 0.04, x, 0.805, 0.2, 16); k.rb(g, tap, 0.04, 0.012, 0.03, x, 0.86, 0.19, 0.004);
      }
      k.rb(g, body, 0.28, 0.34, 0.012, 0, 0.33, 0.163, 0.005); k.handle(g, ch, 0, 0.44, 0.17, 0.12);
      k.cyl(g, ch, 0.11, 0.12, 0.03, 0, 0.965, 0);
      k.lathe(g, water, [[0, 0.975], [0.045, 0.975], [0.05, 1.03], [0.15, 1.08], [0.165, 1.11], [0.165, 1.2], [0.153, 1.215], [0.165, 1.23], [0.165, 1.32], [0.153, 1.335], [0.165, 1.35], [0.165, 1.41], [0.13, 1.45], [0, 1.455]], 0, 0, 0, 40);
    },
    toilet(k, g) {
      const china = k.M(0xf4f6f8, 0.1, 0.05), ch = k.chrome();
      k.rb(g, china, 0.42, 0.34, 0.16, 0, 0.64, -0.27, 0.055); k.rb(g, china, 0.45, 0.05, 0.19, 0, 0.83, -0.27, 0.022);
      k.cyl(g, ch, 0.035, 0.035, 0.012, 0, 0.861, -0.27);
      const bowl = k.lathe(g, china, [[0, 0], [0.12, 0], [0.125, 0.03], [0.09, 0.09], [0.095, 0.18], [0.16, 0.27], [0.2, 0.36], [0.205, 0.43], [0.18, 0.445], [0.14, 0.42], [0.1, 0.33], [0, 0.31]], 0, 0, 0.03, 48);
      bowl.scale.set(0.98, 1, 1.18);
      const seat = k.torus(g, k.M(0xffffff, 0.22), 0.158, 0.035, 0, 0.462, 0.05, true); seat.scale.set(1, 1.2, 0.45);
      k.cyl(g, k.M(0x7dd3fc, 0.05, 0.3), 0.105, 0.105, 0.004, 0, 0.345, 0.03, 40);
      const lid = k.soft(g, china, 0.36, 0.42, 0.025, 0, 0.68, -0.17, 0.012, 0.004); lid.rotation.x = -0.08;
      k.rb(g, china, 0.24, 0.3, 0.2, 0, 0.17, -0.2, 0.06);
      for (const x of [-0.1, 0.1]) { k.cyl(g, ch, 0.012, 0.012, 0.04, x, 0.47, -0.15, 12).rotation.z = Math.PI / 2; k.sph(g, ch, 0.015, x, 0.025, 0.06, 10, 8); }
      k.tube(g, ch, [[-0.19, 0.5, -0.33], [-0.21, 0.3, -0.33], [-0.16, 0.14, -0.31]], 0.01);
    },
    shower(k, g) {
      const map = tex(k.T, 'tiles', 128, 256, tiles), tile = k.M(0xcfe0ea, 0.15, 0.05, map ? { map } : undefined), ch = k.chrome(), tray = k.M(0xf4f6f8, 0.12);
      const glass = k.M(0xbfe4ff, 0.04, 0.2, { transparent: true, opacity: 0.2, depthWrite: false });
      k.rb(g, tray, 0.9, 0.05, 0.9, 0, 0.025, 0, 0.02);
      for (const s of [-1, 1]) { k.rb(g, tray, 0.9, 0.05, 0.04, 0, 0.06, s * 0.43, 0.015); k.rb(g, tray, 0.04, 0.05, 0.9, s * 0.43, 0.06, 0, 0.015); }
      k.cyl(g, ch, 0.045, 0.045, 0.006, 0, 0.054, 0); for (let i = -2; i <= 2; i++) k.rb(g, k.black(), 0.06, 0.003, 0.005, 0, 0.058, i * 0.013, 0.001);
      k.rb(g, tile, 0.9, 2.0, 0.035, 0, 1.03, -0.435, 0.006);
      for (const x of [-0.44, 0.44]) {
        k.rb(g, glass, 0.012, 1.94, 0.84, x, 1.05, 0.005, 0.004).castShadow = false;
        for (const y of [0.09, 2.03]) k.rb(g, ch, 0.025, 0.025, 0.88, x, y, 0, 0.008);
        k.rb(g, ch, 0.025, 1.96, 0.025, x, 1.06, 0.43, 0.008);
      }
      k.handle(g, ch, 0.44, 1.1, 0.34, 0.22, true, 0.012);
      k.tube(g, ch, [[0, 1.25, -0.41], [0, 2.08, -0.41], [0, 2.14, -0.34], [0, 2.11, -0.28]], 0.016);
      k.lathe(g, ch, [[0, 0.06], [0.025, 0.055], [0.04, 0.025], [0.125, 0.012], [0.128, 0], [0, 0]], 0, 2.05, -0.28, 48);
      for (let i = 0; i < 19; i++) { const a = i * 2.39996, r = 0.024 * Math.sqrt(i); k.cyl(g, k.black(), 0.006, 0.006, 0.006, Math.cos(a) * r, 2.047, -0.28 + Math.sin(a) * r, 8); }
      k.cyl(g, ch, 0.065, 0.065, 0.025, 0, 1.18, -0.405).rotation.x = Math.PI / 2; k.rb(g, ch, 0.016, 0.09, 0.016, 0, 1.15, -0.38, 0.006);
      k.tube(g, ch, [[0.05, 1.2, -0.4], [0.17, 0.9, -0.36], [0.24, 1.15, -0.37], [0.22, 1.55, -0.39]], 0.009);
      const hand = k.cyl(g, ch, 0.04, 0.022, 0.1, 0.22, 1.6, -0.375, 24); hand.rotation.x = 0.5;
      k.rb(g, ch, 0.2, 0.012, 0.1, -0.24, 1.15, -0.37, 0.004);
      [[-0.29, 0x22c55e], [-0.22, 0xf472b6]].forEach(([x, c]) => k.lathe(g, k.M(c, 0.3), [[0, 0], [0.03, 0], [0.031, 0.12], [0.012, 0.14], [0.012, 0.165], [0, 0.165]], x, 1.156, -0.37, 24));
    },
    cuci(k, g) {
      const china = k.M(0xf4f6f8, 0.1, 0.05), ch = k.chrome();
      k.lathe(g, china, [[0, 0], [0.13, 0], [0.135, 0.03], [0.075, 0.09], [0.058, 0.4], [0.065, 0.62], [0.1, 0.72], [0, 0.72]], 0, 0.01, -0.05, 40);
      const basin = k.lathe(g, china, [[0, 0], [0.11, 0], [0.21, 0.05], [0.25, 0.12], [0.255, 0.145], [0.235, 0.15], [0.21, 0.125], [0.16, 0.07], [0, 0.055]], 0, 0.72, 0.005, 56);
      basin.scale.set(1.08, 1, 0.78);
      k.rb(g, china, 0.55, 0.05, 0.11, 0, 0.845, -0.15, 0.02);
      k.cyl(g, ch, 0.022, 0.022, 0.005, 0, 0.778, 0.02);
      k.cyl(g, ch, 0.022, 0.028, 0.06, 0, 0.9, -0.15); k.tube(g, ch, [[0, 0.91, -0.15], [0, 1.02, -0.14], [0, 1.03, -0.08], [0, 0.99, -0.055]], 0.013);
      for (const s of [-1, 1]) { k.cyl(g, ch, 0.015, 0.018, 0.035, s * 0.09, 0.888, -0.15, 20); k.sph(g, ch, 0.018, s * 0.09, 0.915, -0.15, 14, 10); }
      k.lathe(g, k.M(0x2f6f8f, 0.25), [[0, 0], [0.028, 0], [0.03, 0.08], [0.01, 0.1], [0.009, 0.125], [0, 0.125]], 0.22, 0.87, -0.15, 24);
      k.tube(g, ch, [[-0.15, 0.6, -0.16], [-0.17, 0.66, -0.17], [-0.16, 0.74, -0.15]], 0.01);
    },
    mesinkopi(k, g) {
      const w = k.wood(0x6b4a33), top = k.wood(0x9a6a40), red = k.M(0xa81f30, 0.16, 0.35), ch = k.chrome(), china = k.M(0xf8fafc, 0.14), dark = k.black();
      k.rb(g, w, 0.74, 0.86, 0.62, 0, 0.47, -0.01, 0.012); k.rb(g, dark, 0.7, 0.07, 0.56, 0, 0.035, -0.03, 0.008);
      k.rb(g, top, 0.78, 0.045, 0.66, 0, 0.92, 0, 0.018);
      k.rb(g, w, 0.66, 0.17, 0.02, 0, 0.77, 0.305, 0.007); k.handle(g, ch, 0, 0.77, 0.315, 0.18);
      for (const x of [-0.17, 0.17]) { k.rb(g, w, 0.32, 0.54, 0.02, x, 0.37, 0.305, 0.007); k.handle(g, ch, x - Math.sign(x) * 0.1, 0.46, 0.315, 0.14, true); }
      k.rb(g, red, 0.46, 0.48, 0.18, -0.06, 1.19, -0.2, 0.06); k.rb(g, red, 0.46, 0.15, 0.4, -0.06, 1.38, -0.09, 0.055);
      k.rb(g, ch, 0.47, 0.012, 0.41, -0.06, 1.305, -0.09, 0.005);
      k.rb(g, ch, 0.46, 0.035, 0.4, -0.06, 0.96, -0.09, 0.012); for (let i = 0; i < 9; i++) k.rb(g, dark, 0.012, 0.004, 0.22, -0.18 + i * 0.03, 0.979, 0.01, 0.001);
      k.cyl(g, ch, 0.052, 0.052, 0.04, -0.06, 1.29, 0.02); k.cyl(g, ch, 0.04, 0.032, 0.035, -0.06, 1.252, 0.02);
      k.tube(g, dark, [[-0.06, 1.252, 0.055], [-0.06, 1.245, 0.11], [-0.06, 1.23, 0.17]], 0.017);
      for (const s of [-1, 1]) k.cyl(g, ch, 0.006, 0.008, 0.03, -0.06 + s * 0.018, 1.222, 0.02, 10);
      const mug = [[0, 0], [0.038, 0], [0.043, 0.006], [0.052, 0.1], [0.046, 0.102], [0.04, 0.015], [0, 0.015]];
      const cup = (x, y, z) => { k.lathe(g, china, mug, x, y, z, 32); k.torus(g, china, 0.028, 0.007, x + 0.056, y + 0.052, z); };
      cup(-0.06, 0.98, 0.02); cup(0.26, 0.943, 0.02); cup(0.26, 0.943, 0.16); cup(-0.14, 1.455, -0.1);
      k.tube(g, ch, [[0.16, 1.31, -0.06], [0.2, 1.2, 0], [0.19, 1.06, 0.03]], 0.009);
      for (const x of [-0.2, -0.12, 0.08]) k.cyl(g, ch, 0.02, 0.022, 0.016, x, 1.38, 0.115, 24).rotation.x = Math.PI / 2;
      k.cyl(g, china, 0.034, 0.034, 0.01, -0.02, 1.38, 0.114, 32).rotation.x = Math.PI / 2; k.torus(g, ch, 0.036, 0.005, -0.02, 1.38, 0.118);
      k.rb(g, dark, 0.003, 0.028, 0.002, -0.013, 1.388, 0.121, 0.001).rotation.z = -0.7;
    },
    piano(k, g) {
      const body = k.M(0x101116, 0.09, 0.35), ivory = k.M(0xf7f3e8, 0.18), br = k.brass();
      k.rb(g, body, 1.46, 1.08, 0.32, 0, 0.66, -0.11, 0.035);
      k.rb(g, body, 1.56, 0.045, 0.42, 0, 1.225, -0.09, 0.02); k.rb(g, body, 1.5, 0.08, 0.38, 0, 0.075, -0.09, 0.025);
      for (const x of [-0.74, 0.74]) {
        k.rb(g, body, 0.08, 1.2, 0.36, x, 0.61, -0.1, 0.03); k.rb(g, body, 0.08, 0.16, 0.28, x, 0.73, 0.15, 0.05);
        const l = k.leg(g, body, x * 0.945, 0.27, 0.66, 0.045); l.scale.z = 1;
      }
      k.rb(g, body, 1.4, 0.07, 0.26, 0, 0.7, 0.17, 0.018);
      for (let i = 0; i < 21; i++) k.rb(g, ivory, 0.062, 0.028, 0.19, -0.66 + i * 0.066, 0.75, 0.2, 0.007);
      for (let i = 0; i < 20; i++) if (i % 7 !== 2 && i % 7 !== 6) k.rb(g, body, 0.034, 0.034, 0.11, -0.627 + i * 0.066, 0.778, 0.165, 0.009);
      k.rb(g, k.M(0x8f1d2c, 0.95), 1.38, 0.012, 0.016, 0, 0.769, 0.098, 0.004);
      k.rb(g, body, 0.7, 0.34, 0.02, 0, 1.0, 0.065, 0.008).rotation.x = -0.14; k.rb(g, br, 0.72, 0.018, 0.035, 0, 0.84, 0.1, 0.006);
      for (const x of [-0.13, 0.13]) {
        const s = k.rb(g, k.M(0xfaf6e8, 0.9), 0.25, 0.29, 0.005, x, 0.995, 0.087, 0.001); s.rotation.x = -0.14;
        for (let i = 0; i < 5; i++) k.rb(g, k.black(), 0.2, 0.003, 0.002, x, 0.9 + i * 0.045, 0.104 - i * 0.0063, 0.0005);
      }
      for (const x of [-0.09, 0, 0.09]) k.tube(g, br, [[x, 0.11, 0.05], [x, 0.065, 0.13], [x, 0.06, 0.18]], 0.012);
      for (const x of [-0.5, 0.5]) { k.cyl(g, br, 0.012, 0.018, 0.1, x, 1.3, -0.08, 16); k.cyl(g, k.M(0xf6f2e4, 0.7), 0.018, 0.018, 0.12, x, 1.41, -0.08, 16); k.sph(g, k.M(0xffb347, 0.5, 0, { emissive: 0xff9a20, emissiveIntensity: 2 }), 0.014, x, 1.49, -0.08, 10, 8).scale.y = 1.8; }
      k.soft(g, k.M(0x7a1f2b, 0.9), 0.78, 0.075, 0.3, 0, 0.46, 0.62, 0.032, 0.016); k.rb(g, body, 0.74, 0.045, 0.26, 0, 0.41, 0.62, 0.012);
      for (const x of [-0.34, 0.34]) for (const z of [0.52, 0.72]) k.leg(g, body, x, z, 0.4, 0.032);
    },
    arcade(k, g) {
      const body = k.M(0x4c1d95, 0.38, 0.15), dark = k.M(0x14151d, 0.5, 0.2), ch = k.chrome();
      const lit = (c) => k.M(c, 0.35, 0, { emissive: c, emissiveIntensity: 0.9 });
      // dinding samping dengan siluet mesin arcade (x = depan-belakang, y = tinggi)
      const outline = [[-0.35, 0], [0.33, 0], [0.33, 0.9], [0.4, 0.96], [0.4, 1.02], [0.14, 1.1], [0.07, 1.74], [0.22, 1.85], [0.22, 2.04], [0.05, 2.09], [-0.35, 2.09]];
      const shape = new k.T.Shape(); outline.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y))); shape.closePath();
      for (const s of [-1, 1]) {
        const side = k.add(new k.T.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3 }), body, s * 0.39 - 0.015, 0, 0, g);
        side.rotation.y = -Math.PI / 2; side.position.x = s * 0.39 + 0.015;
        k.tube(g, lit(0xec4899), outline.slice(1, -1).map(([z, y]) => [s * 0.39, y, z]), 0.012);
        for (let i = 0; i < 3; i++) k.tube(g, lit([0x22d3ee, 0xfacc15, 0xec4899][i]), [[s * 0.416, 0.12 + i * 0.08, -0.3], [s * 0.416, 0.45 + i * 0.08, 0], [s * 0.416, 0.5 + i * 0.08, 0.3]], 0.009);
      }
      k.rb(g, body, 0.74, 0.9, 0.62, 0, 0.47, -0.02, 0.015); k.rb(g, dark, 0.74, 1.14, 0.36, 0, 1.49, -0.17, 0.012);
      k.rb(g, dark, 0.75, 0.06, 0.42, 0, 2.06, -0.14, 0.012);
      k.rb(g, lit(0xfacc15), 0.7, 0.15, 0.02, 0, 1.945, 0.19, 0.006);
      [[-0.22, 0.07], [-0.11, 0.05], [0, 0.09], [0.11, 0.05], [0.22, 0.07]].forEach(([x, w]) => k.rb(g, dark, w, 0.07, 0.008, x, 1.945, 0.202, 0.003));
      const scr = k.rb(g, dark, 0.74, 0.62, 0.025, 0, 1.43, 0.085, 0.008); scr.rotation.x = -0.1;
      k.rb(g, k.M(0x05070f, 0.06, 0.3), 0.62, 0.5, 0.008, 0, 1.43, 0.103, 0.003).rotation.x = -0.1;
      [[-0.12, 0], [-0.04, 0], [0.04, 0], [0.04, 0.08], [0.04, 0.16], [0.12, 0.16]].forEach(([x, y]) => k.rb(g, lit(0x22c55e), 0.068, 0.068, 0.008, x, 1.34 + y, 0.119 - y * 0.1, 0.012));
      k.sph(g, lit(0xef4444), 0.035, 0.2, 1.3, 0.122, 16, 12).scale.z = 0.25;
      for (let i = 0; i < 10; i++) k.rb(g, ch, 0.03, 0.004, 0.004, -0.24 + i * 0.053, 1.735, 0.1, 0.001);
      k.rb(g, dark, 0.76, 0.06, 0.34, 0, 0.99, 0.21, 0.025);
      k.cyl(g, ch, 0.045, 0.05, 0.012, -0.18, 1.026, 0.22); k.cyl(g, ch, 0.012, 0.012, 0.12, -0.18, 1.08, 0.22, 14); k.sph(g, lit(0xef4444), 0.04, -0.18, 1.15, 0.22, 24, 18);
      [[0.04, 0.24, 0x38bdf8], [0.15, 0.2, 0xfacc15], [0.26, 0.24, 0x22c55e], [0.09, 0.31, 0xef4444], [0.2, 0.31, 0xa855f7]].forEach(([x, z, c]) => { k.torus(g, ch, 0.034, 0.006, x, 1.025, z, true); k.sph(g, lit(c), 0.03, x, 1.025, z, 20, 12).scale.y = 0.55; });
      k.rb(g, k.M(0x2b2f3a, 0.3, 0.7), 0.34, 0.4, 0.012, 0, 0.42, 0.298, 0.005);
      for (const x of [-0.08, 0.08]) { k.rb(g, ch, 0.07, 0.11, 0.008, x, 0.5, 0.307, 0.003); k.rb(g, lit(0xf97316), 0.008, 0.07, 0.004, x, 0.5, 0.313, 0.001); }
      k.rb(g, dark, 0.18, 0.08, 0.008, 0, 0.3, 0.307, 0.003); k.sph(g, ch, 0.012, 0.13, 0.57, 0.305, 10, 8);
    },
    jamfokus(k, g) {
      const w = k.wood(0x6b3f24, 0.3), dark = k.wood(0x43261a, 0.35), br = k.brass(), face = k.M(0xfaf4e2, 0.6), ink = k.M(0x14171f, 0.4, 0.3);
      k.rb(g, dark, 0.56, 0.07, 0.4, 0, 0.035, 0, 0.018); k.rb(g, w, 0.5, 0.09, 0.36, 0, 0.115, 0, 0.03);
      k.rb(g, w, 0.38, 1.12, 0.26, 0, 0.72, 0, 0.015);
      for (const x of [-0.19, 0.19]) { k.lathe(g, dark, [[0, 0], [0.032, 0], [0.032, 0.04], [0.019, 0.07], [0.017, 0.98], [0.03, 1.02], [0.03, 1.06], [0, 1.06]], x, 0.17, 0.13, 20); }
      k.rb(g, dark, 0.5, 0.06, 0.36, 0, 1.3, 0, 0.022);
      k.rb(g, w, 0.52, 0.5, 0.34, 0, 1.57, 0, 0.02);
      for (const x of [-0.23, 0.23]) k.lathe(g, br, [[0, 0], [0.022, 0], [0.012, 0.03], [0.012, 0.4], [0.022, 0.44], [0, 0.46]], x, 1.33, 0.17, 20);
      k.rb(g, dark, 0.6, 0.045, 0.4, 0, 1.84, 0, 0.018);
      const arch = k.add(new k.T.CylinderGeometry(0.25, 0.25, 0.32, 48, 1, false, -Math.PI / 2, Math.PI), w, 0, 1.86, 0, g); arch.rotation.x = -Math.PI / 2; arch.scale.z = 0.55;
      k.torus(g, br, 0.17, 0.008, 0, 1.86, 0.166, false, Math.PI).scale.y = 0.55;
      for (const [x, y] of [[-0.26, 1.86], [0, 1.99], [0.26, 1.86]]) k.lathe(g, br, [[0, 0], [0.025, 0], [0.01, 0.02], [0.03, 0.05], [0.012, 0.075], [0, 0.11]], x, y, 0.05, 20);
      k.cyl(g, face, 0.2, 0.2, 0.014, 0, 1.57, 0.178, 56).rotation.x = Math.PI / 2;
      k.torus(g, br, 0.205, 0.018, 0, 1.57, 0.187); k.torus(g, br, 0.13, 0.003, 0, 1.57, 0.187);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.rb(g, ink, 0.008, i % 3 ? 0.022 : 0.038, 0.004, Math.sin(a) * 0.163, 1.57 + Math.cos(a) * 0.163, 0.187, 0.001).rotation.z = -a; }
      k.rb(g, ink, 0.012, 0.13, 0.006, 0, 1.625, 0.194, 0.002); k.rb(g, ink, 0.1, 0.016, 0.006, 0.042, 1.57, 0.199, 0.002); k.sph(g, br, 0.015, 0, 1.57, 0.204, 12, 10);
      k.rb(g, k.M(0x120d09, 0.9), 0.24, 0.76, 0.006, 0, 0.74, 0.132, 0.002);
      for (const x of [-0.13, 0.13]) k.rb(g, dark, 0.03, 0.82, 0.026, x, 0.74, 0.14, 0.01);
      for (const y of [0.33, 1.15]) k.rb(g, dark, 0.29, 0.035, 0.026, 0, y, 0.14, 0.01);
      k.rb(g, br, 0.008, 0.46, 0.005, 0, 0.86, 0.141, 0.002); k.sph(g, br, 0.072, 0, 0.58, 0.145, 32, 20).scale.z = 0.18;
      for (const x of [-0.065, 0.065]) { k.cyl(g, br, 0.02, 0.02, 0.17, x, 0.93 - Math.abs(x), 0.142, 20); k.tube(g, br, [[x, 1.01 - Math.abs(x), 0.142], [x, 1.14, 0.138]], 0.002); }
      k.rb(g, k.M(0xbfe4ff, 0.04, 0.3, { transparent: true, opacity: 0.16, depthWrite: false }), 0.23, 0.76, 0.004, 0, 0.74, 0.158, 0.001).castShadow = false;
      k.knob(g, br, 0.095, 0.75, 0.16, 0.012);
    },
    cuaca(k, g) {
      const w = k.wood(0x7a5032), br = k.brass(), ch = k.chrome();
      k.rb(g, w, 0.62, 0.045, 0.46, 0, 0.765, 0, 0.018); k.rb(g, w, 0.5, 0.025, 0.36, 0, 0.28, 0, 0.01);
      for (const s of [-1, 1]) { k.rb(g, w, 0.5, 0.06, 0.018, 0, 0.71, s * 0.18, 0.006); for (const z of [-0.18, 0.18]) k.leg(g, w, s * 0.26, z, 0.75, 0.032); }
      k.rb(g, w, 0.5, 0.34, 0.09, -0.04, 0.97, -0.1, 0.035);
      k.rb(g, br, 0.45, 0.29, 0.008, -0.04, 0.975, -0.052, 0.003);
      k.rb(g, k.M(0x0ea5e9, 0.15, 0.2, { emissive: 0x0a6fa8, emissiveIntensity: 0.8 }), 0.42, 0.26, 0.008, -0.04, 0.975, -0.047, 0.003);
      const sun = k.M(0xfacc15, 0.4, 0, { emissive: 0xfacc15, emissiveIntensity: 1 }), cloud = k.M(0xf8fafc, 0.9);
      k.sph(g, sun, 0.046, -0.16, 1.025, -0.04, 24, 18).scale.z = 0.35;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.rb(g, sun, 0.007, 0.026, 0.004, -0.16 + Math.cos(a) * 0.066, 1.025 + Math.sin(a) * 0.066, -0.042, 0.002).rotation.z = a - Math.PI / 2; }
      [[0.0, 0.94, 0.036], [0.05, 0.96, 0.05], [0.1, 0.94, 0.038]].forEach(([x, y, r]) => k.sph(g, cloud, r, x, y, -0.042, 20, 14).scale.z = 0.4);
      for (let i = 0; i < 3; i++) k.sph(g, k.M(0x7dd3fc, 0.2), 0.009, 0.01 + i * 0.045, 0.875, -0.04, 10, 8).scale.y = 1.7;
      k.cyl(g, br, 0.075, 0.075, 0.03, -0.17, 0.865, 0.1).rotation.x = Math.PI / 2;
      k.cyl(g, cloud, 0.062, 0.062, 0.004, -0.17, 0.865, 0.118).rotation.x = Math.PI / 2; k.torus(g, br, 0.067, 0.009, -0.17, 0.865, 0.118);
      k.rb(g, k.M(0xdc2626, 0.5), 0.006, 0.048, 0.003, -0.156, 0.878, 0.123, 0.001).rotation.z = -0.8;
      k.rb(g, w, 0.16, 0.012, 0.09, -0.17, 0.794, 0.1, 0.004);
      k.lathe(g, br, [[0, 0], [0.055, 0], [0.05, 0.02], [0.012, 0.035], [0, 0.035]], 0.24, 0.79, 0.1);
      k.cyl(g, br, 0.009, 0.012, 0.42, 0.24, 1.0, 0.1, 16);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2, x = 0.24 + Math.cos(a) * 0.1, z = 0.1 + Math.sin(a) * 0.1;
        k.tube(g, br, [[0.24, 1.21, 0.1], [x, 1.21, z]], 0.005);
        const cup = k.add(new k.T.SphereGeometry(0.032, 20, 12, 0, Math.PI), k.M(0xd5dae2, 0.2, 0.9, { side: k.T.DoubleSide }), x, 1.21, z, g); cup.rotation.y = -a;
      }
      k.sph(g, ch, 0.018, 0.24, 1.22, 0.1, 14, 10);
      k.lathe(g, k.M(0xbfe4ff, 0.04, 0.2, { transparent: true, opacity: 0.4, side: k.T.DoubleSide }), [[0, 0], [0.026, 0], [0.028, 0.14], [0.032, 0.15]], 0.06, 0.79, 0.13, 24);
      k.cyl(g, k.M(0x38bdf8, 0.15), 0.022, 0.022, 0.06, 0.06, 0.822, 0.13, 24);
    },
  };

  /* ---------- tambahan detail (struktur asli dipertahankan) ---------- */
  // bingkai berprofil untuk papan/benda di dinding
  function frame(k, g, color, metal = false) {
    const b = bounds(k.T, g), w = b.max.x - b.min.x, h = b.max.y - b.min.y, cx = (b.max.x + b.min.x) / 2, cy = (b.max.y + b.min.y) / 2, z = b.max.z - 0.012;
    const m = metal ? k.M(color, 0.25, 0.85) : k.wood(color, 0.35), br = k.brass();
    for (const s of [-1, 1]) {
      k.rb(g, m, w + 0.05, 0.035, 0.035, cx, cy + s * (h / 2 + 0.006), z, 0.014);
      k.rb(g, m, 0.035, h + 0.05, 0.035, cx + s * (w / 2 + 0.006), cy, z, 0.014);
      k.rb(g, br, w - 0.06, 0.005, 0.006, cx, cy + s * (h / 2 - 0.018), z + 0.018, 0.002);
      k.rb(g, br, 0.005, h - 0.06, 0.006, cx + s * (w / 2 - 0.018), cy, z + 0.018, 0.002);
      for (const t of [-1, 1]) k.sph(g, br, 0.014, cx + s * (w / 2 + 0.006), cy + t * (h / 2 + 0.006), z + 0.018, 14, 10).scale.z = 0.5;
    }
  }
  // hiasan meja permainan: sudut logam dan sekrup di sekeliling bagian atas
  function corners(k, g, b) {
    const br = k.brass();
    for (const x of [b.min.x + 0.02, b.max.x - 0.02]) for (const z of [b.min.z + 0.02, b.max.z - 0.02]) {
      k.sph(g, br, 0.022, x, b.max.y - 0.012, z, 14, 10).scale.y = 0.6;
    }
  }
  const tableDeco = (k, g) => { const b = bounds(k.T, g); refine(k, g); corners(k, g, b); };
  // meja dengan benda tinggi di atasnya: sudutnya dipasang setinggi daun meja, bukan puncak model
  const deskDeco = (y) => (k, g) => { const b = bounds(k.T, g); b.max.y = y; refine(k, g); corners(k, g, b); };

  const DECOR = {
    catur: tableDeco, karambol: tableDeco, ulartangga: tableDeco, kartu: tableDeco, ludo: deskDeco(0.534), mahjong: deskDeco(0.749), poker: deskDeco(0.739), domino: deskDeco(0.749),
    biliar(k, g) {
      const b = bounds(k.T, g); refine(k, g); corners(k, g, b);
      const pearl = k.M(0xf4f1e6, 0.2, 0.3), y = b.max.y - 0.004;
      for (let i = -3; i <= 3; i++) if (i) for (const s of [-1, 1]) k.sph(g, pearl, 0.012, i * (b.max.x - b.min.x) / 8, y, s * (b.max.z - 0.045), 10, 8).scale.y = 0.3;
    },
    pingpong(k, g) {
      const b = bounds(k.T, g); refine(k, g);
      const ch = k.chrome(), dark = k.black();
      for (const s of [-1, 1]) {
        k.cyl(g, ch, 0.014, 0.014, 0.2, s * (b.max.x - 0.015), b.max.y - 0.09, 0, 16); k.sph(g, ch, 0.02, s * (b.max.x - 0.015), b.max.y + 0.015, 0, 14, 10);
        k.rb(g, dark, 0.07, 0.035, 0.06, s * (b.max.x - 0.04), b.max.y - 0.2, 0, 0.01);
      }
    },
    bola(k, g) {
      const b = bounds(k.T, g), pole = k.M(0xf8fafc, 0.4), flag = k.M(0xef4444, 0.8, 0, { side: k.T.DoubleSide });
      for (const x of [b.min.x + 0.08, b.max.x - 0.08]) for (const z of [b.min.z + 0.08, b.max.z - 0.08]) {
        k.cyl(g, pole, 0.018, 0.022, 0.7, x, 0.35, z, 14); k.sph(g, k.brass(), 0.03, x, 0.72, z, 12, 8);
        k.leaf(g, flag, 0.24, 0.16, x, 0.6, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI / 2);
      }
    },
    kolam(k, g) {
      const stone = [0x8d8f96, 0x70737b, 0xa7a49c].map((c) => k.M(c, 0.75)), reed = k.M(0x3f7d3a, 0.7, 0, { side: k.T.DoubleSide }), pad = k.M(0x2f8f4e, 0.55, 0, { side: k.T.DoubleSide });
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2, r = 0.075 + rnd() * 0.06;
        const s = k.add(new k.T.DodecahedronGeometry(r, 1), stone[i % 3], Math.cos(a) * 1.24, r * 0.4, Math.sin(a) * 0.9, g); s.scale.y = 0.6; s.rotation.set(rnd(), rnd() * 3, rnd());
      }
      for (let c = 0; c < 4; c++) {
        const a = c * 1.7 + 0.5, x = Math.cos(a) * 1.12, z = Math.sin(a) * 0.8;
        for (let i = 0; i < 7; i++) k.leaf(g, reed, 0.32 + rnd() * 0.28, 0.035, x + (rnd() - 0.5) * 0.14, 0.02, z + (rnd() - 0.5) * 0.14, rnd() * 6.28, 0.05 + rnd() * 0.3);
        k.cyl(g, k.M(0x5b3a24, 0.9), 0.022, 0.022, 0.13, x, 0.55, z, 12); k.cyl(g, reed, 0.005, 0.005, 0.55, x, 0.28, z, 8);
      }
      const top = bounds(k.T, g);
      [[-0.45, 0.3], [0.5, -0.2], [0.15, 0.42]].forEach(([x, z], i) => {
        const y = Math.min(0.14, top.max.y);
        k.add(new k.T.CircleGeometry(0.1, 28, 0.4, Math.PI * 2 - 0.8), pad, x, y, z, g).rotation.x = -Math.PI / 2;
        if (i === 1) for (let p = 0; p < 8; p++) k.leaf(g, k.M(0xf9a8d4, 0.6, 0, { side: k.T.DoubleSide }), 0.07, 0.035, x, y + 0.005, z, (p / 8) * Math.PI * 2, 0.9);
      });
    },
    kebun(k, g) {
      const w = k.wood(0x8a6040, 0.75), rope = k.M(0xd8c3a5, 1), pebble = k.M(0x9c988e, 0.85);
      for (const x of [-0.65, 0.65]) for (const z of [-0.42, 0.42]) { k.rb(g, w, 0.06, 0.34, 0.06, x, 0.17, z, 0.015); k.sph(g, w, 0.04, x, 0.35, z, 14, 10); }
      for (const z of [-0.42, 0.42]) k.tube(g, rope, [[-0.65, 0.28, z], [0, 0.25, z], [0.65, 0.28, z]], 0.006);
      for (const x of [-0.65, 0.65]) k.tube(g, rope, [[x, 0.28, -0.42], [x, 0.26, 0], [x, 0.28, 0.42]], 0.006);
      for (let i = 0; i < 26; i++) k.add(new k.T.DodecahedronGeometry(0.018 + rnd() * 0.014, 0), pebble, (rnd() - 0.5) * 1.35, 0.012, (i % 2 ? 1 : -1) * (0.45 + rnd() * 0.04), g);
      k.rb(g, w, 0.14, 0.09, 0.015, 0.48, 0.3, 0.44, 0.004); k.rb(g, w, 0.022, 0.26, 0.012, 0.48, 0.13, 0.433, 0.003);
    },
    lampuplafon(k, g) {
      const head = g.getObjectByName('head') || g, ch = k.chrome();
      k.torus(head, ch, 0.34, 0.012, 0, -0.42, 0, true);
      k.torus(head, k.brass(), 0.14, 0.01, 0, -0.26, 0, true);
      k.torus(head, ch, 0.1, 0.008, 0, -0.04, 0, true);
    },
    lampulantai(k, g) {
      const br = k.brass();
      k.torus(g, br, 0.19, 0.01, 0, 0.04, 0, true);
      k.torus(g, br, 0.22, 0.008, 0, 1.45, 0, true);
      k.torus(g, br, 0.14, 0.008, 0, 1.75, 0, true);
      k.sph(g, br, 0.025, 0, 1.78, 0, 16, 12);
    },
    rcpos(k, g) {
      const b = bounds(k.T, g), ch = k.chrome();
      refine(k, g);
      k.tube(g, ch, [[b.max.x - 0.03, b.max.y - 0.1, 0], [b.max.x, b.max.y + 0.25, 0], [b.max.x + 0.01, b.max.y + 0.45, 0]], 0.006);
      k.sph(g, k.M(0xef4444, 0.4, 0, { emissive: 0xef4444, emissiveIntensity: 1 }), 0.02, b.max.x + 0.01, b.max.y + 0.46, 0, 12, 8);
      k.torus(g, ch, Math.max(b.max.x, b.max.z) * 0.8, 0.012, 0, 0.012, 0, true);
    },
    robot(k, g) {
      const b = bounds(k.T, g), ch = k.chrome(), glow = k.M(0x22d3ee, 0.3, 0, { emissive: 0x22d3ee, emissiveIntensity: 1.2 });
      const h = b.max.y, front = b.max.z;
      k.torus(g, ch, b.max.x * 0.86, 0.014, 0, h * 0.08, 0, true);
      for (const s of [-1, 1]) {
        k.cyl(g, ch, 0.04, 0.04, 0.035, s * b.max.x * 0.88, h * 0.52, 0, 24).rotation.z = Math.PI / 2;
        k.sph(g, glow, 0.012, s * b.max.x * 0.93, h * 0.52, 0, 10, 8);
      }
      for (let i = 0; i < 4; i++) k.rb(g, k.black(), 0.09, 0.008, 0.008, 0, h * 0.22 + i * 0.022, front * 0.82, 0.003);
      for (let i = 0; i < 3; i++) k.torus(g, ch, 0.02 - i * 0.004, 0.004, 0, h - 0.06 + i * 0.018, 0, true);
    },
    makan(k, g) {
      const content = g.userData.content, bits = [0x8a5a2b, 0x9c6a33, 0x6f451f].map((c) => k.M(c, 0.85));
      if (content) for (let i = 0; i < 34; i++) { const a = i * 2.39996, r = 0.022 * Math.sqrt(i); const p = k.add(new k.T.DodecahedronGeometry(0.017, 0), bits[i % 3], Math.cos(a) * r, 0.018 + (1 - r / 0.14) * 0.012, Math.sin(a) * r, content); p.scale.y = 0.65; p.rotation.y = a; }
      k.torus(g, k.M(0x9f1239, 0.35), 0.135, 0.012, 0, 0.008, 0, true);
    },
    minum(k, g) {
      const content = g.userData.content;
      if (content) for (const r of [0.045, 0.09]) { const t = k.torus(content, k.M(0xbae6fd, 0.05, 0.4), r, 0.003, 0, 0.016, 0, true); t.castShadow = false; }
      k.torus(g, k.M(0x1e40af, 0.35), 0.135, 0.012, 0, 0.008, 0, true);
    },
    kalender: (k, g) => frame(k, g, 0x8a5a36), catatan(k, g) {
      const b = bounds(k.T, g);
      k.sph(g, k.M(0xdc2626, 0.2), 0.024, (b.min.x + b.max.x) / 2, b.max.y - 0.04, b.max.z + 0.014, 20, 14);
      k.cyl(g, k.chrome(), 0.005, 0.005, 0.02, (b.min.x + b.max.x) / 2, b.max.y - 0.04, b.max.z + 0.002, 10).rotation.x = Math.PI / 2;
    },
    github: (k, g) => frame(k, g, 0x8b949e, true), kanban: (k, g) => frame(k, g, 0x8a5a36), jadwalsholat: (k, g) => frame(k, g, 0xc9a227, true),
    jam(k, g) {
      const b = bounds(k.T, g), r = (b.max.x - b.min.x) / 2, x = (b.max.x + b.min.x) / 2, y = (b.max.y + b.min.y) / 2, z = b.max.z - 0.015, br = k.brass();
      k.torus(g, k.wood(0x5c3a20, 0.3), r + 0.008, 0.028, x, y, z); k.torus(g, br, r - 0.022, 0.007, x, y, z + 0.015);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.sph(g, br, i % 3 ? 0.007 : 0.011, x + Math.sin(a) * (r + 0.008), y + Math.cos(a) * (r + 0.008), z + 0.028, 10, 8); }
    },
    akuarium(k, g) {
      const w = k.wood(0x5b4636), ch = k.chrome(), pebbles = [0xd6c29a, 0x8d8f96, 0xb0785a, 0xe8dcc0].map((c) => k.M(c, 0.7));
      for (const x of [-0.31, 0.31]) { k.rb(g, w, 0.56, 0.54, 0.018, x, 0.34, 0.236, 0.007); k.rb(g, w, 0.42, 0.4, 0.01, x, 0.34, 0.248, 0.004); k.handle(g, ch, x - Math.sign(x) * 0.22, 0.38, 0.252, 0.14, true); }
      k.rb(g, k.black(), 1.28, 0.08, 0.5, 0, 1.39, 0, 0.03);
      k.rb(g, k.M(0xe0f2fe, 0.3, 0, { emissive: 0xbae6fd, emissiveIntensity: 1.2 }), 1.0, 0.008, 0.1, 0, 1.344, 0, 0.002).castShadow = false;
      for (let i = 0; i < 70; i++) { const s = k.add(new k.T.DodecahedronGeometry(0.012 + rnd() * 0.012, 0), pebbles[i % 4], (rnd() - 0.5) * 1.14, 0.79, (rnd() - 0.5) * 0.38, g); s.scale.y = 0.6; }
      [[-0.2, 0.06], [0.24, 0.08]].forEach(([x, r]) => { const rock = k.add(new k.T.DodecahedronGeometry(r, 1), pebbles[1], x, 0.81, -0.08, g); rock.scale.set(1.4, 0.9, 1); });
      const weed = k.M(0x22a352, 0.6, 0, { side: k.T.DoubleSide });
      for (const [x, z] of [[-0.46, -0.1], [0.47, -0.08], [0.08, -0.15]]) for (let i = 0; i < 6; i++) { const l = k.leaf(g, weed, 0.14 + rnd() * 0.2, 0.03, x + (rnd() - 0.5) * 0.07, 0.785, z + (rnd() - 0.5) * 0.05, rnd() * 6.28, 0.1 + rnd() * 0.25); l.castShadow = false; }
      k.tube(g, k.M(0x334155, 0.5), [[-0.55, 1.36, -0.2], [-0.57, 1.0, -0.19], [-0.54, 0.82, -0.17]], 0.012);
      const aqua = g.userData.aqua;
      if (aqua) for (const f of aqua.fish) {
        const body = f.g.children[0], m = body.material;
        const live = (o) => { o.userData.dyn = true; o.castShadow = false; return o; };
        for (const s of [-1, 1]) {
          live(k.sph(f.g, k.M(0xffffff, 0.2), 0.009, 0.042, 0.009, s * 0.019, 10, 8));
          live(k.sph(f.g, k.black(), 0.0048, 0.047, 0.01, s * 0.0255, 8, 6));
          const fin = live(k.add(new k.T.ConeGeometry(0.016, 0.04, 4), m, -0.005, -0.012, s * 0.028, f.g)); fin.rotation.set(s * 0.9, 0, 2.2); fin.scale.z = 0.2;
        }
        const top = live(k.add(new k.T.ConeGeometry(0.022, 0.035, 4), m, -0.01, 0.04, 0, f.g)); top.rotation.z = 0.5; top.scale.z = 0.15;
      }
    },
  };

  // jendela & pintu: panel timbul, gagang, ambang berprofil, dan tirai di sisi dalam (+z)
  function opening(k, g, w, h, door) {
    const first = g.children.find((o) => o.isMesh), trim = first ? first.material : k.M(0xf1f5f9, 0.5), br = k.brass();
    for (const z of [-0.205, 0.205]) {
      k.rb(g, trim, w + 0.16, 0.06, 0.035, 0, h / 2 + 0.01, z, 0.014);
      k.rb(g, trim, w + 0.2, 0.022, 0.05, 0, h / 2 + 0.05, z, 0.01);
      for (const s of [-1, 1]) k.rb(g, trim, 0.055, h, 0.028, s * (w / 2 - 0.015), 0, z, 0.012);
    }
    if (door) {
      const hinge = g.userData.hinge, leaf = hinge && hinge.children.find((o) => o.isMesh);
      if (!leaf) return;
      const q = leaf.geometry.parameters, lw = q.width, lh = q.height, panel = k.wood(0x8a5e3e, 0.35);
      for (const side of [-1, 1]) {
        const z = side * 0.03;
        for (const [y, ph] of [[lh * 0.27, lh * 0.32], [-lh * 0.04, lh * 0.18], [-lh * 0.31, lh * 0.26]]) for (const x of [-lw * 0.22, lw * 0.22]) {
          const pw = lw * 0.32;
          for (const t of [-1, 1]) { k.rb(leaf, panel, pw, 0.025, 0.016, x, y + t * ph / 2, z, 0.007); k.rb(leaf, panel, 0.025, ph, 0.016, x + t * pw / 2, y, z, 0.007); }
          k.rb(leaf, panel, pw - 0.08, ph - 0.08, 0.012, x, y, z * 0.96, 0.005);
        }
        const hx = lw / 2 - 0.12;
        k.rb(leaf, br, 0.05, 0.16, 0.008, hx, -0.1, side * 0.042, 0.004);
        k.tube(leaf, br, [[hx, -0.1, side * 0.046], [hx, -0.1, side * 0.085], [hx - 0.1, -0.1, side * 0.088]], 0.012);
      }
      for (const y of [-lh * 0.38, 0, lh * 0.38]) k.cyl(leaf, br, 0.012, 0.012, 0.11, -lw / 2, y, 0.032, 12);
      return;
    }
    const cloth = k.M(0xe8dcc8, 0.95, 0, { side: k.T.DoubleSide });
    for (const s of [-1, 1]) {
      const cw = Math.min(0.34, w * 0.2), ch = h + 0.22, geo = new k.T.PlaneGeometry(cw, ch, 28, 24), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / cw, v = p.getY(i) / ch + 0.5, tie = 1 - 0.45 * Math.exp(-((v - 0.36) ** 2) / 0.012);
        p.setXYZ(i, (u * s - 0.5) * cw * tie * s + s * cw * 0.5, p.getY(i), Math.sin(u * 26) * 0.022 * tie);
      }
      k.smooth(geo); k.add(geo, cloth, s * (w / 2 - cw * 0.45), -0.02, 0.26, g);
      k.rb(g, br, cw * 0.62, 0.028, 0.06, s * (w / 2 - cw * 0.28), -0.14 * h + 0.01, 0.265, 0.012);
      k.sph(g, br, 0.032, s * (w / 2 + 0.11), h / 2 + 0.11, 0.26, 16, 12);
    }
    k.cyl(g, br, 0.014, 0.014, w + 0.2, 0, h / 2 + 0.11, 0.26, 16).rotation.z = Math.PI / 2;
  }

  /* ---------- objek fitur di ruang kerja (hanya ditambah detail) ---------- */
  const screws = (k, g, list, r = 0.012) => list.forEach(([x, y, z]) => k.sph(g, k.chrome(), r, x, y, z, 10, 8));
  const FIXED = {
    watcher(k, g) {
      const ch = k.chrome();
      k.torus(g, ch, 0.33, 0.01, 0, 0.1, 0, true);
      screws(k, g, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * 1.047) * 0.27, 0.105, Math.sin(i * 1.047) * 0.27]));
      k.tube(g, k.black(), [[0.05, 0.66, 0], [0.16, 0.45, 0.04], [0.18, 0.18, 0.12], [0.28, 0.06, 0.16]], 0.009);
      for (const y of [0.25, 0.4, 0.55]) k.torus(g, ch, 0.062, 0.007, 0, y, 0, true);
    },
    diff(k, g) {
      const br = k.brass();
      k.lathe(g, br, [[0, 0], [0.06, 0], [0.04, 0.03], [0.055, 0.07], [0.02, 0.1], [0, 0.15]], 0, 1.06, 0);
      k.torus(g, br, 0.28, 0.012, 0, 0.065, 0, true);
      for (const y of [0.12, 0.55, 0.98]) k.torus(g, br, 0.042, 0.01, 0, y, 0, true);
    },
    perf(k, g) {
      screws(k, g, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * 0.785) * 0.4, 0.85 + Math.sin(i * 0.785) * 0.4, 0.085]));
      k.torus(g, k.brass(), 0.45, 0.012, 0, 0.85, 0);
      k.lathe(g, k.chrome(), [[0, 0], [0.2, 0], [0.16, 0.03], [0.06, 0.06], [0, 0.06]], 0, 0.06, 0);
    },
    observatory(k, g) {
      const br = k.brass();
      k.torus(g, br, 0.43, 0.009, 0, 0.5, 0).rotation.y = 0.7;
      for (const y of [0.05, 0.96]) k.sph(g, br, 0.035, 0, y, 0);
      k.cyl(g, br, 0.018, 0.018, 0.09, 0, 0.08, 0);
      k.torus(g, br, 0.18, 0.008, 0, 0.045, 0, true);
    },
    replay(k, g) {
      const key = k.M(0x2a2d38, 0.5), ch = k.chrome();
      for (let r = 0; r < 5; r++) for (let c = 0; c < 13; c++) k.rb(g, key, 0.056, 0.012, 0.052, -0.39 + c * 0.065, 0.045, -0.2 + r * 0.06, 0.006);
      k.rb(g, k.M(0x8b90a3, 0.2, 0.6), 0.26, 0.004, 0.15, 0, 0.042, 0.2, 0.002);
      for (const x of [-0.32, 0.32]) k.cyl(g, ch, 0.018, 0.018, 0.14, x, 0.045, -0.32, 16).rotation.z = Math.PI / 2;
    },
    explorer(k, g) {
      const ch = k.chrome(), metal = k.M(0x374151, 0.35, 0.7);
      k.rb(g, metal, 0.96, 0.05, 0.86, 0, 1.52, 0, 0.018);
      for (const x of [-0.39, 0.39]) for (const z of [-0.34, 0.34]) k.cyl(g, metal, 0.04, 0.055, 0.05, x, 0.015, z, 20);
      for (const y of [0.3, 0.75, 1.2]) { k.rb(g, k.M(0xf1f5f9, 0.9), 0.2, 0.055, 0.006, -0.22, y + 0.08, 0.43, 0.001); screws(k, g, [[-0.37, y + 0.17, 0.43], [0.37, y + 0.17, 0.43]]); }
      [0x2563eb, 0xf59e0b, 0x16a34a].forEach((c, i) => { k.rb(g, k.M(c, 0.7), 0.06, 0.24, 0.3, -0.3 + i * 0.07, 1.665, 0, 0.008); });
      k.torus(g, ch, 0.035, 0.007, 0.3, 1.44, 0.43);
    },
    state(k, g) {
      const ch = k.chrome();
      for (const s of [-1, 1]) {
        k.rb(g, ch, 0.035, 2.3, 0.025, s * 0.47, 1.2, 0.47, 0.008);
        for (let i = 0; i < 12; i++) k.rb(g, k.black(), 0.006, 0.05, 0.55, s * 0.503, 0.35 + i * 0.16, 0, 0.002);
        screws(k, g, Array.from({ length: 9 }, (_, i) => [s * 0.42, 0.3 + i * 0.23, 0.485]), 0.009);
      }
      [0x2563eb, 0xfacc15, 0xef4444, 0x22c55e].forEach((c, i) => k.tube(g, k.M(c, 0.5), [[0.1 + i * 0.07, 2.4, -0.2], [0.14 + i * 0.07, 2.52, -0.1], [0.4, 2.48, -0.36 + i * 0.05], [0.52, 1.6, -0.4 + i * 0.05], [0.52, 0.05, -0.38 + i * 0.06]], 0.012));
    },
    stack(k, g) {
      const w = k.wood(0x6b4a30, 0.4), br = k.brass();
      k.rb(g, w, 3.1, 0.09, 0.58, 0, 2.645, 0.02, 0.03); k.rb(g, w, 3.04, 0.05, 0.54, 0, 2.57, 0.01, 0.018);
      k.rb(g, w, 3.06, 0.06, 0.56, 0, 0.0, 0.01, 0.018);
      for (const x of [-1.47, 1.47]) { k.rb(g, w, 0.1, 2.56, 0.04, x, 1.3, 0.25, 0.015); k.sph(g, br, 0.03, x, 2.57, 0.28).scale.z = 0.5; }
      for (let r = 0; r < 5; r++) k.rb(g, br, 2.8, 0.01, 0.006, 0, 0.05 + r * 0.6, 0.253, 0.002);
    },
    security(k, g) {
      const ch = k.chrome(), steel = k.M(0x525a68, 0.25, 0.85);
      for (const y of [0.22, 0.88]) k.cyl(g, ch, 0.028, 0.028, 0.16, 0.5, y, 0.47, 18);
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; k.tube(g, ch, [[-0.1, 0.55, 0.54], [-0.1 + Math.cos(a) * 0.24, 0.55 + Math.sin(a) * 0.24, 0.54]], 0.01); k.sph(g, ch, 0.022, -0.1 + Math.cos(a) * 0.24, 0.55 + Math.sin(a) * 0.24, 0.54, 10, 8); }
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) screws(k, g, [[-0.5 + i * 0.25, 0.55 + s * 0.51, 0.455], [s * 0.51, 0.06 + i * 0.245, 0.455]], 0.018);
      for (const x of [-0.46, 0.46]) for (const z of [-0.36, 0.36]) k.cyl(g, steel, 0.07, 0.08, 0.05, x, 0.005, z, 20);
    },
    errors(k, g) {
      const ch = k.chrome();
      refine(k, g);
      for (let i = 0; i < 4; i++) k.torus(g, ch, 0.24, 0.006, 0, 0.95, 0, false, Math.PI).rotation.y = (i * Math.PI) / 4;
      k.torus(g, ch, 0.245, 0.014, 0, 0.955, 0, true);
      screws(k, g, [0, 1, 2, 3].map((i) => [Math.cos(i * 1.571 + 0.785) * 0.35, 0.835, Math.sin(i * 1.571 + 0.785) * 0.35]), 0.02);
    },
    nav(k, g) { frame(k, g, 0x8a5a36); screws(k, g, [[-1.04, 0.68, 0.04], [1.04, 0.68, 0.04], [-1.04, -0.68, 0.04], [1.04, -0.68, 0.04]], 0.024); },
    recorder(k, g) {
      const dark = k.black(), ch = k.chrome(), china = k.M(0xf8fafc, 0.15);
      refine(k, g);
      k.cyl(g, dark, 0.06, 0.07, 0.02, -0.42, 0.91, 0.04); k.tube(g, ch, [[-0.42, 0.92, 0.04], [-0.43, 1.05, 0.02], [-0.38, 1.13, 0.08]], 0.008);
      k.sph(g, k.M(0x374151, 0.6, 0.6), 0.04, -0.37, 1.14, 0.09).scale.set(1, 1.4, 1);
      k.lathe(g, china, [[0, 0], [0.04, 0], [0.048, 0.1], [0.042, 0.102], [0.036, 0.012], [0, 0.012]], 0.45, 0.9, -0.02);
      k.torus(g, china, 0.026, 0.007, 0.5, 0.95, -0.02);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) k.rb(g, k.M(0x3a3f55, 0.5), 0.05, 0.012, 0.048, -0.34 + c * 0.06, 0.94, 0.125 + r * 0.056, 0.005);
    },
    dom(k, g) { pedestal(k, g); }, chaos(k, g) { pedestal(k, g); },
    // turntable Spotify: kaki bubut, cincin kerucut speaker, tombol, dan tepi piringan
    spotify(k, g) {
      const ch = k.chrome(), dark = k.black(), w = k.wood(0x5c3a20, 0.3);
      refine(k, g);
      k.rb(g, w, 1.34, 0.03, 0.78, 0, 0.815, 0, 0.012);
      k.torus(g, ch, 0.265, 0.008, -0.15, 0.962, 0, true);
      for (let i = 0; i < 3; i++) k.cyl(g, ch, 0.022, 0.026, 0.02, 0.26 + i * 0.08, 0.95, 0.2, 20);
      k.cyl(g, ch, 0.035, 0.045, 0.06, 0.38, 0.965, -0.2);
      for (const x of [-0.78, 0.78]) {
        k.torus(g, ch, 0.105, 0.012, x, 1.12, 0.17); k.torus(g, ch, 0.075, 0.01, x, 0.82, 0.17);
        k.sph(g, dark, 0.04, x, 1.12, 0.17).scale.z = 0.45; k.sph(g, dark, 0.028, x, 0.82, 0.17).scale.z = 0.45;
        k.rb(g, w, 0.33, 0.035, 0.33, x, 1.32, 0, 0.014); k.rb(g, w, 0.33, 0.035, 0.33, x, 0.54, 0, 0.014);
        k.tube(g, dark, [[x, 0.54, -0.15], [x, 0.2, -0.24], [x * 0.5, 0.03, -0.3]], 0.008);
      }
    },
    // ember & rol cat
    decor(k, g) {
      const ch = k.chrome(), paint = k.M(0xf472b6, 0.15);
      for (const [r, y] of [[0.285, 0.44], [0.26, 0.28], [0.232, 0.06]]) k.torus(g, ch, r, 0.01, 0, y, 0, true);
      k.cyl(g, paint, 0.255, 0.255, 0.012, 0, 0.452, 0, 40);
      k.tube(g, ch, [[-0.29, 0.38, 0], [-0.25, 0.6, 0.06], [0, 0.68, 0.1], [0.25, 0.6, 0.06], [0.29, 0.38, 0]], 0.008);
      k.tube(g, paint, [[0.18, 0.445, 0.18], [0.23, 0.38, 0.22], [0.235, 0.27, 0.225]], 0.018); k.sph(g, paint, 0.028, 0.235, 0.26, 0.226);
      for (const x of [0.29, 0.55]) k.torus(g, ch, 0.072, 0.008, x, 1.1, 0).rotation.y = Math.PI / 2;
      const br = k.brass();
      [0x38bdf8, 0xfacc15, 0x34d399].forEach((c, i) => k.rb(g, k.M(c, 0.4), 0.12, 0.12, 0.008, -0.14 + i * 0.14, 0.8, -0.29, 0.003));
      for (const s of [-1, 1]) { k.rb(g, br, 0.54, 0.02, 0.02, 0, 0.8 + s * 0.26, -0.295, 0.008); k.rb(g, br, 0.02, 0.54, 0.02, s * 0.26, 0.8, -0.295, 0.008); }
    },
    pc1(k, g) {
      const dark = k.black();
      k.rb(g, dark, 0.52, 0.018, 0.17, 0, 0.014, 0.09, 0.008);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) k.rb(g, k.M(0x2d3140, 0.5), 0.033, 0.012, 0.032, -0.23 + c * 0.0385, 0.028, 0.032 + r * 0.038, 0.004);
      k.sph(g, k.M(0x242836, 0.3, 0.3), 0.035, 0.34, 0.02, 0.09).scale.set(1, 0.55, 1.5);
      k.sph(g, k.chrome(), 0.012, 0, 1.032, -0.17);
      k.sph(g, k.M(0x22d3ee, 0.4, 0, { emissive: 0x22d3ee, emissiveIntensity: 1.5 }), 0.007, 0.52, 0.335, -0.172);
    },
  };
  function pedestal(k, g) {
    const br = k.brass(), stone = k.M(0x3a3f52, 0.3, 0.35);
    k.lathe(g, stone, [[0, 0], [0.56, 0], [0.56, 0.05], [0.52, 0.08], [0.5, 0.12], [0, 0.12]], 0, 0, 0, 48);
    k.lathe(g, stone, [[0, 0], [0.46, 0], [0.5, 0.03], [0.52, 0.07], [0, 0.07]], 0, 0.86, 0, 48);
    k.torus(g, br, 0.5, 0.014, 0, 0.13, 0, true); k.torus(g, br, 0.465, 0.012, 0, 0.84, 0, true);
  }

  // meja utama: laci, keycap, sendi lampu
  function desk(k, g) {
    refine(k, g);
    const w = k.wood(0x8a6040), ch = k.chrome();
    for (let i = 0; i < 3; i++) { const y = 0.47 + i * 0.15; k.rb(g, w, 0.98, 0.135, 0.025, 2.0, y, 0.955, 0.01); k.handle(g, ch, 2.0, y, 0.965, 0.22); }
    const caps = [0xf87171, 0xfbbf24, 0x34d399, 0x38bdf8, 0xa78bfa].map((c) => k.M(c, 0.5, 0.1, { emissive: c, emissiveIntensity: 0.18 }));
    for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) k.rb(g, caps[(r + c) % 5], 0.058, 0.02, 0.05, -0.483 + c * 0.069, 1.049, 0.628 + r * 0.061, 0.007);
    for (const [x, y] of [[-2.3, 1.06], [-2.09, 1.72], [-1.9, 1.98]]) k.sph(g, ch, 0.035, x, y, -0.7);
    k.cyl(g, k.M(0x3b2314, 0.15), 0.085, 0.085, 0.004, -1.1, 1.196, 0.8, 32);
    k.torus(g, k.M(0xe05555, 0.4), 0.097, 0.008, -1.1, 1.2, 0.8, true);
    for (const x of [-2.55, 2.55]) k.rb(g, ch, 0.06, 0.012, 2.1, x, 1.006, 0, 0.005);
  }

  /* ---------- halaman ---------- */
  // gabungkan beberapa geometri (posisi + normal) menjadi satu untuk InstancedMesh
  function merge(T, list) {
    const pos = [], nor = [];
    for (const src of list) {
      const g = src.index ? src.toNonIndexed() : src;
      for (const v of g.attributes.position.array) pos.push(v);
      for (const v of g.attributes.normal.array) nor.push(v);
      if (g !== src) g.dispose();
      src.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.computeBoundingBox(); out.computeBoundingSphere();
    return out;
  }
  /* Helai daun/kelopak: titik tengahnya terlipat sedikit. Tiap segitiga punya kembaran terbalik dengan
     normal yang sama, supaya sisi belakangnya tidak hitam tanpa perlu material dua sisi. */
  function foliage(T) {
    const pos = [], nor = [], col = [];
    const v = (a) => new T.Vector3(...a);
    return {
      // dari pangkal `base` sepanjang `len` ke arah `dir`, selebar `wide`; `up` arah permukaannya
      leaf(base, dir, up, len, wide, shade, lift = 0.12, tint = [1, 1, 1]) {
        const b = v(base), d = v(dir).normalize(), n = v(up).normalize();
        const side = new T.Vector3().crossVectors(d, n);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize();
        const at = (t, w, h) => b.clone().addScaledVector(d, len * t).addScaledVector(side, wide * w).addScaledVector(n, len * h);
        const mid = at(0.55, 0, lift * 0.4), l = at(0.6, -0.5, lift), r = at(0.6, 0.5, lift), tip = at(1, 0, lift * 0.8);
        for (const tri of [[b, r, mid], [b, mid, l], [mid, r, tip], [mid, tip, l]]) {
          for (const p of [...tri, tri[0], tri[2], tri[1]]) {
            const s = shade * (p === b ? 0.72 : p === tip ? 1.12 : 1);
            pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(s * tint[0], s * tint[1], s * tint[2]);
          }
        }
      },
      solid(src, shade) {
        const g = src.index ? src.toNonIndexed() : src;
        for (const x of g.attributes.position.array) pos.push(x);
        for (const x of g.attributes.normal.array) nor.push(x);
        // shade: satu nilai, atau satu nilai per vertex geometri asli (berindeks)
        const idx = src.index;
        for (let i = 0; i < g.attributes.position.count; i++) { const s = Array.isArray(shade) ? shade[idx ? idx.getX(i) : i] : shade; col.push(s, s, s); }
        if (g !== src) g.dispose();
        src.dispose();
      },
      geometry() {
        const out = new T.BufferGeometry();
        out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        out.computeBoundingBox(); out.computeBoundingSphere();
        return out;
      },
    };
  }
  const yard = {
    // semak rimbun pengganti bola bersudut (radius ±0.55, berpusat di titik asal); pakai vertexColors
    bush(T) {
      const f = foliage(T), N = 300;
      let s = 91; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      f.solid(new T.IcosahedronGeometry(0.34, 2), 0.55);
      for (let i = 0; i < N; i++) {
        // sebaran spiral supaya daun merata; bagian paling bawah tertanam di tanah
        const y = 1 - (i / N) * 1.45, rad = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
        const n = [Math.cos(a) * rad, y, Math.sin(a) * rad], out = 0.3 + r() * 0.14;
        const dir = [n[0] * 0.5 + r() - 0.5, n[1] * 0.5 + r() - 0.3, n[2] * 0.5 + r() - 0.5];
        f.leaf(n.map((c) => c * out), dir, n, 0.13 + r() * 0.08, 0.075 + r() * 0.04, 0.8 + r() * 0.55);
      }
      return f.geometry();
    },
    // mahkota bunga: dua lapis kelopak melengkung; diwarnai per instance
    petals(T) {
      const f = foliage(T);
      for (const [n, len, rise, y, shade] of [[7, 0.105, 0.18, 0, 1], [5, 0.075, 0.7, 0.012, 1.12]]) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + y * 40, c = Math.cos(a), z = Math.sin(a);
          f.leaf([c * 0.015, y, z * 0.015], [c, rise, z], [-c * rise, 1, -z * rise], len, len * 0.65, shade, 0.2);
        }
      }
      return f.geometry();
    },
    // putik bunga di tengah mahkota
    pollen(T) {
      const parts = [new T.SphereGeometry(0.026, 12, 8).scale(1, 0.7, 1).translate(0, 0.02, 0)];
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; parts.push(new T.SphereGeometry(0.007, 6, 4).translate(Math.cos(a) * 0.028, 0.026, Math.sin(a) * 0.028)); }
      return merge(T, parts);
    },
    // tangkai melengkung berdaun, setinggi tangkai lama (y -0.09 sampai 0.09); pakai vertexColors
    stem(T) {
      const f = foliage(T);
      const curve = new T.QuadraticBezierCurve3(new T.Vector3(0, -0.09, 0), new T.Vector3(0.025, 0, 0), new T.Vector3(0, 0.1, 0));
      f.solid(new T.TubeGeometry(curve, 8, 0.01, 6, false), 1);
      for (const [a, y, len] of [[0.3, -0.075, 0.12], [2.4, -0.06, 0.1], [4.4, -0.08, 0.11], [1.4, -0.01, 0.075]]) {
        f.leaf([0, y, 0], [Math.cos(a), 0.65, Math.sin(a)], [0, 1, 0], len, len * 0.42, 1.15, 0.18);
      }
      return f.geometry();
    },
    // batu tak beraturan dengan permukaan halus (radius ±0.14)
    rock(T) {
      const g = new T.IcosahedronGeometry(0.14, 4), p = g.attributes.position, nor = g.attributes.normal, q = new T.Vector3();
      for (let i = 0; i < p.count; i++) {
        q.fromBufferAttribute(p, i).normalize();
        nor.setXYZ(i, q.x, q.y, q.z);
        const bump = 1 + 0.17 * Math.sin(q.x * 4.1 + q.y * 2.3) * Math.cos(q.z * 3.7 - q.y) + 0.06 * Math.sin(q.x * 11 + q.z * 9) * Math.sin(q.y * 10);
        p.setXYZ(i, q.x * 0.14 * bump, q.y * 0.14 * bump, q.z * 0.14 * bump);
      }
      g.computeBoundingBox(); g.computeBoundingSphere();
      return g;
    },
    // tajuk rimbun dari helai daun (radius ±1.4, dari y 1.3 sampai 4.7); pakai vertexColors.
    // Pohon jauh memakai daun lebih sedikit tapi lebih besar.
    crown(T, leaves = 520, size = 1.25) {
      const f = foliage(T);
      let s = 47; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const clumps = [[0, 2.3, 0, 0.85], [0.72, 1.95, 0.25, 0.55], [-0.7, 2.1, -0.35, 0.58], [0.1, 1.9, -0.8, 0.5], [-0.3, 1.85, 0.78, 0.52], [0.5, 2.75, -0.35, 0.62], [-0.55, 2.9, 0.3, 0.58], [0.2, 3.15, 0.5, 0.52], [-0.15, 3.55, -0.3, 0.6], [0.15, 4.1, 0.1, 0.45]];
      const area = clumps.reduce((n, c) => n + c[3] * c[3], 0);
      for (const [x, y, z, rad] of clumps) {
        f.solid(new T.IcosahedronGeometry(rad * 0.48, 1).translate(x, y, z), 0.42);
        const count = Math.round((leaves * rad * rad) / area);
        for (let i = 0; i < count; i++) {
          const v = 1 - ((i + 0.5) / count) * 2, q = Math.sqrt(1 - v * v), a = i * 2.39996 + r() * 0.5;
          const n = [Math.cos(a) * q, v, Math.sin(a) * q], out = rad * (0.62 + r() * 0.46);
          const base = [x + n[0] * out, y + n[1] * out, z + n[2] * out];
          const dir = [n[0] * 0.6 + r() - 0.5, n[1] * 0.4 - 0.25 + r() * 0.5, n[2] * 0.6 + r() - 0.5];
          const len = (0.17 + r() * 0.1) * size;
          // atas & luar lebih terang, bawah & dalam lebih gelap, sebagian daun menguning
          f.leaf(base, dir, [n[0], n[1] + 0.6, n[2]], len, len * 0.62, 0.55 + (base[1] - 1.3) * 0.2 + r() * 0.4, 0.14, r() < 0.12 ? [1.45, 1.15, 0.7] : [1, 1, 1]);
        }
      }
      return f.geometry();
    },
    // batang berserat dengan akar melebar dan dahan bercabang; pakai vertexColors
    trunk(T, seg = 28, sides = 9) {
      const f = foliage(T);
      const bark = (geo) => {
        const p = geo.attributes.position, col = [];
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
          const ridge = Math.sin(a * 11 + Math.sin(y * 7) * 1.3), k = 1 + ridge * 0.09 + Math.sin(y * 23 + a * 5) * 0.035;
          p.setXYZ(i, x * k, y, z * k);
          col.push(0.95 + ridge * 0.3 + Math.sin(y * 31 + a * 3) * 0.12);
        }
        geo.computeVertexNormals();
        f.solid(geo, col);
      };
      bark(new T.LatheGeometry([[0, 0], [0.34, 0], [0.27, 0.14], [0.23, 0.45], [0.2, 1.1], [0.17, 1.65], [0.1, 2.1], [0, 2.15]].map(([a, b]) => new T.Vector2(a, b)), seg));
      // dahan: silinder meruncing dari `from` ke `to`
      const up = new T.Vector3(0, 1, 0);
      const limb = (from, to, r0, r1) => {
        const a = new T.Vector3(...from), d = new T.Vector3(...to).sub(a), geo = new T.CylinderGeometry(r1, r0, d.length(), sides, sides > 5 ? 3 : 1).translate(0, d.length() / 2, 0);
        geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize())).translate(a.x, a.y, a.z);
        f.solid(geo, 0.9);
      };
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, len = 0.5 + (i % 3) * 0.09; limb([Math.cos(a) * 0.14, 0.2, Math.sin(a) * 0.14], [Math.cos(a) * len, 0.01, Math.sin(a) * len], 0.11, 0.02); }
      for (let i = 0; i < 6; i++) {
        const a = i * 2.39996, y = 1.05 + i * 0.16, mid = [Math.cos(a) * 0.5, y + 0.45, Math.sin(a) * 0.5], end = [Math.cos(a) * 0.9, y + 0.95, Math.sin(a) * 0.9];
        limb([0, y, 0], mid, 0.095 - i * 0.007, 0.05); limb(mid, end, 0.05, 0.012);
        limb(mid, [Math.cos(a + 0.7) * 0.75, y + 0.65, Math.sin(a + 0.7) * 0.75], 0.035, 0.008);
      }
      return f.geometry();
    },
    carBody(T) {
      const round = (w, h, d, r, x, y, z, k = 2) => Geo.roundBox(new T.BoxGeometry(w, h, d, 2 * k + 1, 2 * k + 1, 2 * k + 1), [w, h, d], r, k).translate(x, y, z);
      const arches = [];
      for (const x of [-0.86, 0.86]) for (const z of [-1.1, 1.1]) arches.push(new T.TorusGeometry(0.4, 0.055, 6, 12, Math.PI).rotateY(Math.PI / 2).translate(x, 0.34, z));
      return merge(T, [round(1.7, 0.5, 3.5, 0.2, 0, 0.62, 0), round(1.62, 0.12, 3.56, 0.05, 0, 0.42, 0), ...arches,
        ...[-1, 1].map((s) => round(0.18, 0.12, 0.2, 0.05, s * 0.92, 0.94, 0.62, 1))]);
    },
    carCabin(T) {
      const g = new T.BoxGeometry(1.55, 0.54, 1.9, 7, 7, 7); Geo.roundBox(g, [1.55, 0.54, 1.9], 0.22, 3);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 0.54 + 0.5; p.setZ(i, p.getZ(i) * (1 - t * 0.26) - t * 0.08); p.setX(i, p.getX(i) * (1 - t * 0.12)); }
      g.computeVertexNormals();
      return g.translate(0, 1.13, -0.2);
    },
    // sepasang roda (kiri & kanan) dengan ban bulat, pelek, dan jari-jari
    wheels(T) {
      const parts = [];
      for (const x of [-0.86, 0.86]) {
        parts.push(new T.TorusGeometry(0.25, 0.095, 8, 16).rotateY(Math.PI / 2).translate(x, 0.34, 0));
        parts.push(new T.CylinderGeometry(0.19, 0.19, 0.1, 12).rotateZ(Math.PI / 2).translate(x, 0.34, 0));
        parts.push(new T.SphereGeometry(0.06, 8, 6).translate(x * 1.07, 0.34, 0));
        for (let i = 0; i < 5; i++) parts.push(new T.BoxGeometry(0.03, 0.04, 0.34).rotateX((i * Math.PI) / 5).translate(x * 1.065, 0.34, 0));
      }
      return merge(T, parts);
    },
    // kusen dan palang jendela rumah tetangga; upper = lantai dua
    windowTrim(T, y) {
      const parts = [], bar = (w, h, d, x, yy) => parts.push(new T.BoxGeometry(w, h, d).translate(x, yy, 2.665));
      for (const x of [-2.2, 2.2]) {
        bar(1.55, 0.08, 0.06, x, y + 0.5); bar(1.72, 0.11, 0.16, x, y - 0.54); bar(0.08, 1.05, 0.06, x - 0.72, y); bar(0.08, 1.05, 0.06, x + 0.72, y);
        bar(0.045, 0.98, 0.03, x, y); bar(1.38, 0.045, 0.03, x, y);
      }
      return merge(T, parts);
    },
    // tajuk bergerombol untuk satu pohon besar di pinggir halaman
    bigTree(T, g, s, trunkMat, leafMat) {
      const add = (geo, m, y) => { const o = new T.Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
      trunkMat.vertexColors = leafMat.vertexColors = true;
      add(yard.trunk(T).scale(s * 1.5, s * 1.4, s * 1.5), trunkMat, 0);
      add(yard.crown(T, 1500, 0.9).scale(s * 1.6, s * 1.2, s * 1.6), leafMat, s * 0.2);
    },
    // bilah pagar runcing di antara tiang, dan tutup tiang
    fence(T, g, horiz, a, b, c, post, rail) {
      const n = Math.max(1, Math.round((b - a) / 2)), st = (b - a) / n;
      const shape = new T.Shape(); shape.moveTo(-0.055, 0); shape.lineTo(0.055, 0); shape.lineTo(0.055, 0.98); shape.lineTo(0, 1.09); shape.lineTo(-0.055, 0.98); shape.closePath();
      const slat = new T.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 }).translate(0, 0.08, -0.012);
      const cap = new T.SphereGeometry(0.11, 14, 10);
      const put = (geo, m, t, y) => { const o = new T.Mesh(geo, m); o.position.set(horiz ? t : c, y, horiz ? c : t); if (!horiz) o.rotation.y = Math.PI / 2; o.castShadow = o.receiveShadow = true; g.add(o); };
      for (let i = 0; i <= n; i++) {
        put(cap, post, a + i * st, 1.34);
        if (i < n) for (let j = 1; j < 8; j++) put(slat, rail, a + i * st + (j * st) / 8, 0);
      }
    },
  };

  /* ---------- pintu masuk ---------- */
  function apply(T, type, g, c) {
    const k = kit(T);
    seed = 5 + type.length * 31;
    if (type === 'tvbesar') return g;
    if (BUILD[type]) { if (type !== 'tv') clear(g); BUILD[type](k, g, c); }
    else if (DECOR[type]) DECOR[type](k, g, c);
    return g;
  }
  const api = {
    apply, yard,
    fixed(T, id, g) {
      if (!FIXED[id]) return g;
      // detail dihitung di koordinat lokal: benda bawaan sudah diposisikan saat dipanggil
      const pos = g.position.clone(), rot = g.quaternion.clone();
      g.position.set(0, 0, 0); g.quaternion.identity();
      seed = 5 + id.length * 31; FIXED[id](kit(T), g);
      g.position.copy(pos); g.quaternion.copy(rot);
      return g;
    },
    desk(T, g) { desk(kit(T), g); return g; },
    opening(T, g, w, h, door) { opening(kit(T), g, w, h, door); return g; },
    refine(T, g) { refine(kit(T), g); return g; },
    TYPES: { build: Object.keys(BUILD), decor: Object.keys(DECOR), fixed: Object.keys(FIXED) },
  };
  if (typeof window !== 'undefined') window.DDHdModels = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

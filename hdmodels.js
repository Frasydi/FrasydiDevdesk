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
    const softGeo = (w, h, d, r = 0.08, bulge = 0.03) => {
      const geo = boxGeo(w, h, d, r, 3), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const u = Math.max(0, 1 - (2 * px / w) ** 2), v = Math.max(0, 1 - (2 * pz / d) ** 2), s = Math.max(0, 1 - (2 * py / h) ** 2);
        p.setXYZ(i, px, py + Math.sign(py) * bulge * u * v, pz + Math.sign(pz) * bulge * 0.6 * u * s);
      }
      smooth(geo); return geo;
    };
    const soft = (par, m, w, h, d, x, y, z, r = 0.08, bulge = 0.03) => add(softGeo(w, h, d, r, bulge), m, x, y, z, par);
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
    return { T, M, add, rb, boxGeo, softGeo, soft, smooth, cyl, sph, lathe, tube, torus, leg, legGeo, handle, knob, leaf, wood, brass, chrome, black };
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
      const w = k.wood(0x7a5032), dark = k.wood(0x4a3020);
      for (const x of [-0.58, 0.58]) { k.rb(g, w, 0.045, 1.96, 0.36, x, 1.0, 0, 0.012); for (const z of [-0.1, 0.1]) k.rb(g, dark, 0.008, 1.8, 0.04, x + Math.sign(x) * 0.026, 1.0, z, 0.003); }
      for (let i = 0; i < 9; i++) k.rb(g, dark, 0.124, 1.96, 0.014, -0.52 + i * 0.13, 1.0, -0.172, 0.004);
      k.rb(g, w, 1.24, 0.045, 0.4, 0, 1.98, 0, 0.018); k.rb(g, w, 1.2, 0.03, 0.38, 0, 2.015, 0, 0.012);
      k.rb(g, dark, 1.2, 0.07, 0.37, 0, 0.035, 0, 0.012);
      [0.09, 0.53, 0.98, 1.43, 1.88].forEach((y, row) => {
        k.rb(g, w, 1.13, 0.035, 0.35, 0, y, 0, 0.01);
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
    // hiasan HD rumah tetangga: daun jendela, kotak bunga, panel pintu, lampu teras, pagar tanaman, jalan batu, kotak pos; roof = garis genteng & bubungan
    houseDetail(T, tall, roof) {
      const parts = [], box = (w, h, d, x, y, z) => parts.push(new T.BoxGeometry(w, h, d).translate(x, y, z));
      for (const wy of tall > 4 ? [1.5, 3.4] : [1.5]) for (const x of [-2.2, 2.2]) {
        for (const s of [-1, 1]) box(0.3, 1.08, 0.05, x + s * 0.98, wy, 2.67);
        box(1.7, 0.16, 0.3, x, wy - 0.76, 2.78); box(1.5, 0.16, 0.2, x, wy - 0.62, 2.78);
      }
      for (const y of [0.65, 1.5]) for (const s of [-1, 1]) box(0.4, 0.7, 0.03, s * 0.25, y, 2.68);
      box(0.12, 0.2, 0.12, 0.95, 1.8, 2.7); box(0.3, 0.16, 0.03, -0.95, 1.7, 2.66);
      box(1.2, 0.02, 1.8, 0, 0.011, 3.6);
      for (const s of [-1, 1]) box(1.8, 0.6, 0.55, s * 2.5, 0.3, 3.3);
      box(0.06, 1, 0.06, 3.6, 0.5, 3.9); box(0.32, 0.24, 0.42, 3.6, 1.08, 3.9);
      // talang air turun di kedua sudut depan, keset, dan pot tanaman di samping pintu
      for (const s of [-1, 1]) {
        box(0.07, tall, 0.07, s * 3.5, tall / 2, 2.7);
        parts.push(new T.CylinderGeometry(0.2, 0.15, 0.4, 10).translate(s * 1.0, 0.2, 3.1), new T.SphereGeometry(0.24, 10, 8).translate(s * 1.0, 0.58, 3.1));
      }
      box(1.0, 0.03, 0.6, 0, 0.03, 3.0);
      if (roof) {
        box(0.16, 0.1, 5.95, 0, tall + 1.92, 0);
        const a = Math.atan2(1.9, 3.9);
        for (const s of [-1, 1]) for (const t of [0.25, 0.5, 0.75]) parts.push(new T.BoxGeometry(0.06, 0.05, 5.9).rotateZ(-s * a).translate(s * 3.9 * (1 - t), tall + 1.9 * t + 0.04, 0));
      }
      return merge(T, parts);
    },
    // sepeda kota HD: depan di -z, roda berporos x. Mengembalikan geometri per bahan: frame (berwarna), dark (karet/sadel), chrome (logam), lalu tire & rim
    // untuk satu roda (berpusat di titik asal, diputar lewat rotation.x). Roda diletakkan di (0, 0.35, ±0.55)
    bike(T) {
      const V = (x, y, z) => new T.Vector3(x, y, z), up = new T.Vector3(0, 1, 0);
      const tube = (a, b, r) => {
        const d = V(...b).sub(V(...a)), g = new T.CylinderGeometry(r, r, d.length(), 8).translate(0, d.length() / 2, 0);
        return g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.clone().normalize())).translate(...a);
      };
      const round = (w, h, d, r, x, y, z, k = 2) => Geo.roundBox(new T.BoxGeometry(w, h, d, 2 * k + 1, 2 * k + 1, 2 * k + 1), [w, h, d], r, k).translate(x, y, z);
      const BB = [0, 0.32, 0.08], S = [0, 0.95, 0.24], TT = [0, 0.84, 0.19], HT = [0, 0.86, -0.42], HB = [0, 0.7, -0.44];
      const frame = [tube(BB, S, 0.022), tube(TT, HT, 0.021), tube(BB, HB, 0.025), tube(HB, HT, 0.03)];
      for (const s of [-1, 1]) {
        frame.push(tube([s * 0.05, 0.32, 0.08], [s * 0.05, 0.35, 0.55], 0.014), tube([s * 0.05, 0.84, 0.2], [s * 0.05, 0.35, 0.55], 0.012), tube([0, 0.7, -0.44], [s * 0.06, 0.35, -0.55], 0.017));
      }
      // spakbor depan & belakang
      frame.push(new T.TorusGeometry(0.37, 0.014, 5, 14, 2.4).rotateZ(0.35).rotateY(Math.PI / 2).translate(0, 0.35, 0.55));
      frame.push(new T.TorusGeometry(0.37, 0.014, 5, 14, 2.4).rotateZ(0.35).rotateY(Math.PI / 2).translate(0, 0.35, -0.55));
      frame.push(round(0.3, 0.02, 0.3, 0.008, 0, 0.6, 0.66, 1), new T.BoxGeometry(0.06, 0.05, 0.02).translate(0, 0.5, 0.95)); // rak belakang & lampu belakang
      const dark = [round(0.17, 0.06, 0.3, 0.025, 0, 0.99, 0.27, 3), tube([0, 0.95, 0.24], [0, 0.99, 0.22], 0.012)];
      for (const s of [-1, 1]) {
        dark.push(new T.CylinderGeometry(0.02, 0.02, 0.13, 8).rotateZ(Math.PI / 2).translate(s * 0.31, 1.02, -0.42));
        dark.push(round(0.1, 0.03, 0.06, 0.008, s * 0.17, 0.26 - s * 0.1, 0.08 + s * 0.12, 1));
      }
      const chrome = [tube([0, 0.86, -0.42], [0, 1.0, -0.44], 0.015), tube([-0.31, 1.02, -0.44], [0.31, 1.02, -0.44], 0.011), new T.TorusGeometry(0.075, 0.01, 6, 20).rotateY(Math.PI / 2).translate(0.03, 0.32, 0.08)];
      for (const s of [-1, 1]) {
        chrome.push(tube([s * 0.075, 0.32, 0.08], [s * 0.075, 0.26 - s * 0.1, 0.08 + s * 0.12], 0.01));
        chrome.push(tube([s * 0.31, 1.02, -0.44], [s * 0.3, 1.02, -0.5], 0.011));
      }
      chrome.push(new T.SphereGeometry(0.05, 12, 8).scale(1, 0.9, 1.2).translate(0, 0.98, -0.51)); // lampu depan
      chrome.push(new T.SphereGeometry(0.025, 10, 6).translate(0.2, 1.05, -0.44)); // bel
      const tire = new T.TorusGeometry(0.3, 0.045, 10, 28).rotateY(Math.PI / 2);
      const rim = [new T.TorusGeometry(0.265, 0.01, 6, 28).rotateY(Math.PI / 2), new T.CylinderGeometry(0.03, 0.03, 0.09, 10).rotateZ(Math.PI / 2)];
      for (let i = 0; i < 16; i++) rim.push(new T.BoxGeometry(0.006, 0.53, 0.006).rotateX((i * Math.PI) / 16));
      return { frame: merge(T, frame), dark: merge(T, dark), chrome: merge(T, chrome), tire: merge(T, [tire]), rim: merge(T, rim) };
    },
    windowTrim(T, y) { // kusen dan palang jendela rumah tetangga; y = tinggi jendela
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

  /* ---------- perabot bertema (kamar utama, perpustakaan, studio, gym): model HD buatan tangan ---------- */
  const THEME_ACC = { ku: 0x4b5f8a, pp: 0x5e1f1f, sm: 0x6d28d9, gm: 0xe11d48 };
  const THEMED = {};
  const WDC = 0x5a3b24, LTHC = 0x6b3a22, GDC = 0xc9a24a, BKC = 0x1c1d24, WHC = 0xf2efe8;
  const fabricM = (k, c, r = 0.92) => k.M(c, r, 0);
  const leather = (k, c) => k.M(c, 0.4, 0.06);
  const lamp = (k, c = 0xffe2a0, extra) => k.M(c, 0.6, 0, { emissive: 0xffe2a0, emissiveIntensity: 0.6, side: k.T.DoubleSide, ...extra });
  const four = (w, d, fn) => { for (const a of [-1, 1]) for (const b of [-1, 1]) fn(a * w, b * d); };
  // tombol kancing kulit (tufting) dalam grid
  const studs = (k, g, m, nx, ny, x0, y0, z, dx, dy, r = 0.014) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) k.sph(g, m, r, x0 + i * dx, y0 + j * dy, z, 10, 8).scale.z = 0.6; };
  const bunFoot = (k, g, m, x, z, h = 0.1, r = 0.04) => k.lathe(g, m, [[0, 0], [r * 0.7, 0], [r, h * 0.25], [r * 0.8, h * 0.6], [r * 0.5, h * 0.9], [0, h]], x, 0, z, 16);
  const spine = (k, g, cols, w, y, z, h = 0.22, d = 0.2) => { let x = -w / 2; cols.forEach((c, i) => { const t = 0.03 + (i % 3) * 0.008; k.rb(g, k.M(c, 0.7), t, h + (i % 4) * 0.02, d, x + t / 2, y + (h + (i % 4) * 0.02) / 2, z, 0.004); x += t + 0.004; }); };
  const BCOL = [0xb91c1c, 0x1d4ed8, 0x15803d, 0xa16207, 0x7e22ce, 0x0f766e];

  THEMED.ku_ranjang = (k, g, a) => {
    const wd = k.wood(WDC, 0.38), lt = leather(k, LTHC), sheet = fabricM(k, 0xe9e4da), duv = fabricM(k, a), pil = fabricM(k, WHC, 0.95);
    k.rb(g, wd, 2.0, 0.2, 2.2, 0, 0.26, 0, 0.03); k.rb(g, wd, 2.06, 0.05, 2.24, 0, 0.385, 0, 0.02);
    four(0.92, 1.02, (x, z) => k.leg(g, wd, x, z, 0.16, 0.05));
    k.soft(g, sheet, 1.9, 0.26, 2.05, 0, 0.52, 0.02, 0.07, 0.025);
    k.soft(g, duv, 1.94, 0.12, 1.3, 0, 0.68, 0.38, 0.05, 0.03); k.rb(g, duv, 1.94, 0.05, 0.16, 0, 0.58, 1.03, 0.02);
    for (const x of [-0.45, 0.45]) { k.soft(g, pil, 0.7, 0.16, 0.4, x, 0.72, -0.75, 0.07, 0.035); k.soft(g, fabricM(k, a, 0.9), 0.4, 0.12, 0.22, x * 0.9, 0.8, -0.6, 0.05, 0.03).rotation.x = -0.35; }
    k.rb(g, lt, 2.1, 1.25, 0.12, 0, 0.78, -1.1, 0.04); k.rb(g, wd, 2.16, 0.08, 0.16, 0, 1.43, -1.1, 0.025);
    for (const x of [-1.04, 1.04]) k.rb(g, wd, 0.09, 1.3, 0.16, x, 0.8, -1.1, 0.02);
    studs(k, g, k.brass(), 9, 3, -0.96, 0.95, -1.035, 0.24, 0.2);
    k.rb(g, lt, 1.9, 0.04, 0.08, 0, 0.34, 1.12, 0.015);
  };
  THEMED.ku_nakas = (k, g, a) => {
    const wd = k.wood(WDC, 0.36), lt = k.wood(LTHC, 0.3), br = k.brass();
    four(0.2, 0.15, (x, z) => k.leg(g, wd, x, z, 0.11, 0.028));
    k.rb(g, wd, 0.5, 0.4, 0.4, 0, 0.3, 0, 0.02); k.rb(g, lt, 0.54, 0.03, 0.44, 0, 0.555, 0, 0.012);
    for (const y of [0.22, 0.4]) { k.rb(g, lt, 0.42, 0.15, 0.02, 0, y, 0.21, 0.008); k.rb(g, wd, 0.36, 0.1, 0.006, 0, y, 0.222, 0.004); k.handle(g, br, 0, y, 0.222, 0.08); }
    k.lathe(g, br, [[0, 0], [0.07, 0], [0.065, 0.02], [0.02, 0.04], [0.02, 0.18], [0.03, 0.2], [0.012, 0.22], [0, 0.22]], 0, 0.57, 0, 20);
    k.lathe(g, lamp(k, 0xffe9b0), [[0.08, 0], [0.11, 0], [0.06, 0.16], [0.05, 0.16]], 0, 0.76, 0, 24);
    k.rb(g, k.M(0xe9e4da, 0.8), 0.14, 0.015, 0.1, 0.12, 0.58, 0.1, 0.004);
  };
  THEMED.ku_lemari = (k, g, a) => {
    const wd = k.wood(WDC, 0.4), lt = k.wood(LTHC, 0.34), br = k.brass();
    k.rb(g, wd, 1.76, 0.1, 0.56, 0, 0.09, 0, 0.02); k.rb(g, wd, 1.8, 2.0, 0.6, 0, 1.14, 0, 0.02);
    k.rb(g, wd, 1.9, 0.08, 0.66, 0, 2.18, 0, 0.025); k.rb(g, wd, 1.84, 0.1, 0.62, 0, 2.08, 0, 0.015);
    for (const s of [-1, 1]) {
      const x = s * 0.44; k.rb(g, lt, 0.87, 1.92, 0.025, x, 1.1, 0.305, 0.012);
      k.rb(g, wd, 0.66, 1.5, 0.012, x, 1.15, 0.323, 0.008); k.rb(g, lt, 0.58, 1.42, 0.008, x, 1.15, 0.33, 0.006);
      k.handle(g, br, s * 0.06, 1.1, 0.318, 0.32, true);
    }
    four(0.8, 0.24, (x, z) => bunFoot(k, g, wd, x, z, 0.09, 0.045));
    k.rb(g, k.M(0x2a2a2a, 0.4), 1.7, 0.012, 0.02, 0, 0.14, 0.31, 0.004);
  };
  THEMED.ku_rias = (k, g, a) => {
    const wh = k.M(WHC, 0.32), br = k.brass(), gl = k.M(0xcfe4f0, 0.04, 0.9);
    four(0.4, 0.17, (x, z) => k.leg(g, wh, x, z, 0.72, 0.033));
    k.rb(g, wh, 0.9, 0.05, 0.45, 0, 0.75, 0, 0.02); k.rb(g, wh, 0.8, 0.1, 0.4, 0, 0.68, 0, 0.015);
    k.rb(g, wh, 0.5, 0.08, 0.02, 0, 0.68, 0.205, 0.008); k.handle(g, br, 0, 0.68, 0.21, 0.1);
    for (const x of [-0.28, 0.28]) { k.rb(g, wh, 0.18, 0.08, 0.02, x, 0.68, 0.205, 0.008); k.knob(g, br, x, 0.68, 0.22, 0.014); }
    const f = k.torus(g, br, 0.33, 0.03, 0, 1.2, -0.21); f.scale.y = 1.3;
    const m = k.cyl(g, gl, 0.32, 0.32, 0.012, 0, 1.2, -0.215, 40); m.rotation.x = Math.PI / 2; m.scale.z = 1.3;
    k.lathe(g, gl, [[0, 0], [0.03, 0], [0.03, 0.06], [0.012, 0.09], [0.012, 0.13], [0, 0.13]], 0.3, 0.775, 0.05, 16);
    k.rb(g, k.M(a, 0.5), 0.2, 0.08, 0.14, -0.24, 0.815, 0.08, 0.02);
  };
  THEMED.ku_bangku_rias = (k, g, a) => {
    const br = k.brass();
    k.lathe(g, fabricM(k, a), [[0, 0.4], [0.2, 0.4], [0.225, 0.42], [0.22, 0.46], [0.16, 0.49], [0, 0.5]], 0, 0, 0, 32);
    k.torus(g, br, 0.22, 0.012, 0, 0.4, 0, true);
    four(0.14, 0.14, (x, z) => { k.cyl(g, br, 0.014, 0.02, 0.4, x, 0.2, z, 12); k.sph(g, br, 0.02, x, 0.02, z, 10, 8); });
    k.torus(g, br, 0.17, 0.008, 0, 0.14, 0, true);
  };
  THEMED.ku_bangku_ujung = (k, g, a) => {
    const wd = k.wood(WDC, 0.4), fb = fabricM(k, a);
    k.rb(g, wd, 1.44, 0.06, 0.49, 0, 0.17, 0, 0.02); k.soft(g, fb, 1.4, 0.3, 0.45, 0, 0.32, 0, 0.09, 0.035);
    studs(k, g, k.brass(), 6, 1, -0.5, 0.47, 0.01, 0.2, 0, 0.012);
    for (const x of [-0.65, 0.65]) for (const z of [-0.17, 0.17]) k.leg(g, wd, x, z, 0.16, 0.035);
  };
  THEMED.ku_kursi_sayap = (k, g, a) => {
    const fb = fabricM(k, a), wd = k.wood(WDC, 0.4);
    k.soft(g, fb, 0.8, 0.3, 0.8, 0, 0.3, 0, 0.08, 0.03); k.soft(g, fabricM(k, 0xe9d8c4), 0.7, 0.13, 0.6, 0, 0.5, 0.08, 0.06, 0.03);
    k.soft(g, fb, 0.8, 0.85, 0.16, 0, 0.7, -0.32, 0.08, 0.035);
    for (const s of [-1, 1]) {
      k.soft(g, fb, 0.14, 0.42, 0.6, s * 0.4, 0.55, 0.05, 0.06, 0.02);
      k.soft(g, fb, 0.14, 0.7, 0.26, s * 0.4, 0.72, -0.24, 0.06, 0.02);
      k.cyl(g, fb, 0.07, 0.07, 0.62, s * 0.4, 0.78, 0.05, 20).rotation.x = Math.PI / 2;
    }
    studs(k, g, k.brass(), 3, 3, -0.2, 0.55, -0.236, 0.2, 0.17);
    four(0.33, 0.33, (x, z) => k.leg(g, wd, x, z, 0.16, 0.032));
  };
  THEMED.ku_lampu_lantai = (k, g, a) => {
    const br = k.brass();
    k.lathe(g, br, [[0, 0], [0.16, 0], [0.16, 0.012], [0.08, 0.03], [0.02, 0.05], [0, 0.05]], 0, 0, 0, 32);
    k.cyl(g, br, 0.013, 0.013, 1.5, 0, 0.78, 0, 12); k.sph(g, br, 0.025, 0, 1.3, 0, 12, 8); k.sph(g, br, 0.02, 0, 1.5, 0, 12, 8);
    k.lathe(g, lamp(k, 0xffe9b0, { roughness: 0.8 }), [[0.2, 0], [0.12, 0.3]], 0, 1.45, 0, 32); k.torus(g, br, 0.2, 0.005, 0, 1.45, 0, true); k.torus(g, br, 0.12, 0.005, 0, 1.75, 0, true);
    k.sph(g, k.M(0xfff3c4, 0.3, 0, { emissive: 0xffe9a0, emissiveIntensity: 1.5 }), 0.04, 0, 1.58, 0, 12, 8);
  };
  THEMED.ku_konsol_tv = (k, g, a) => {
    const wd = k.wood(WDC, 0.4), lt = k.wood(LTHC, 0.3), bk = k.M(BKC, 0.3, 0.3), br = k.brass();
    four(0.7, 0.14, (x, z) => k.leg(g, wd, x, z, 0.1, 0.03));
    k.rb(g, wd, 1.6, 0.4, 0.4, 0, 0.3, 0, 0.02); k.rb(g, lt, 1.66, 0.04, 0.44, 0, 0.52, 0, 0.015);
    for (let i = 0; i < 3; i++) { const x = -0.53 + i * 0.53; k.rb(g, lt, 0.5, 0.3, 0.02, x, 0.3, 0.205, 0.008); k.rb(g, wd, 0.4, 0.2, 0.006, x, 0.3, 0.218, 0.004); k.knob(g, br, x, 0.3, 0.226, 0.016); }
    k.rb(g, bk, 1.15, 0.65, 0.05, 0, 0.92, 0, 0.015); k.rb(g, k.M(0x0b1220, 0.08, 0.3, { emissive: 0x16243a, emissiveIntensity: 0.5 }), 1.09, 0.59, 0.01, 0, 0.92, 0.028, 0.004);
    k.rb(g, bk, 0.3, 0.05, 0.18, 0, 0.57, 0, 0.012); k.rb(g, bk, 0.08, 0.04, 0.05, 0, 0.6, 0, 0.01);
  };
  THEMED.ku_keranjang = (k, g, a) => {
    const w = k.M(0xc9a86a, 0.95), d = k.M(0x8a6a3a, 0.95);
    k.lathe(g, w, [[0, 0], [0.22, 0], [0.235, 0.05], [0.255, 0.3], [0.265, 0.6], [0.245, 0.6], [0.23, 0.3], [0.2, 0.06], [0, 0.04]], 0, 0, 0, 36);
    for (let i = 0; i < 8; i++) k.torus(g, d, 0.22 + i * 0.006 + (i > 3 ? 0.012 : 0), 0.007, 0, 0.07 + i * 0.07, 0, true);
    k.torus(g, d, 0.265, 0.018, 0, 0.6, 0, true);
    k.lathe(g, d, [[0, 0], [0.27, 0], [0.275, 0.02], [0.1, 0.04], [0, 0.045]], 0, 0.6, 0, 36);
    k.torus(g, d, 0.05, 0.01, 0, 0.66, 0, false);
  };
  THEMED.ku_cermin = (k, g, a) => {
    const br = k.brass(), gl = k.M(0xcfe4f0, 0.04, 0.9);
    k.rb(g, br, 0.75, 0.08, 0.05, 0, 1.81, 0, 0.02); k.rb(g, br, 0.75, 0.08, 0.05, 0, 0.09, 0, 0.02);
    for (const s of [-1, 1]) k.rb(g, br, 0.08, 1.85, 0.05, s * 0.335, 0.93, 0, 0.02);
    k.rb(g, gl, 0.6, 1.72, 0.015, 0, 0.95, 0.012, 0.003);
    const top = k.cyl(g, br, 0.375, 0.375, 0.05, 0, 1.85, 0, 24); top.rotation.x = Math.PI / 2; top.scale.z = 0.3; top.scale.x = 0.99;
    k.sph(g, br, 0.04, 0, 1.92, 0, 12, 10);
    for (const s of [-1, 1]) { k.rb(g, br, 0.05, 0.05, 0.4, s * 0.22, 0.04, 0.08, 0.02); k.tube(g, br, [[s * 0.33, 0.7, 0.02], [s * 0.3, 0.3, 0.08], [s * 0.22, 0.06, 0.16]], 0.014); }
  };
  THEMED.ku_karpet = (k, g, a) => {
    const sh = fabricM(k, a, 1), wh = fabricM(k, WHC, 1);
    k.lathe(g, sh, [[0, 0], [1.08, 0], [1.1, 0.012], [1.09, 0.028], [0.9, 0.032], [0, 0.032]], 0, 0, 0, 48);
    k.lathe(g, wh, [[0, 0.03], [0.68, 0.03], [0.7, 0.04], [0.6, 0.044], [0, 0.044]], 0, 0, 0, 48);
    for (let i = 0; i < 3; i++) k.torus(g, wh, 0.82 + i * 0.07, 0.008, 0, 0.034, 0, true);
  };
  THEMED.ku_gantungan = (k, g, a) => {
    const wd = k.wood(WDC, 0.38), br = k.brass();
    k.lathe(g, wd, [[0, 0], [0.2, 0], [0.2, 0.02], [0.13, 0.05], [0.04, 0.08], [0.03, 0.12], [0, 0.12]], 0, 0, 0, 32);
    k.cyl(g, wd, 0.018, 0.026, 1.6, 0, 0.9, 0, 16); k.sph(g, br, 0.04, 0, 1.73, 0, 14, 10);
    for (let i = 0; i < 4; i++) { const an = i * 0.8; k.tube(g, wd, [[0, 1.56 - (i % 2) * 0.1, 0], [Math.sin(an) * 0.14, 1.6 - (i % 2) * 0.1, Math.cos(an) * 0.14], [Math.sin(an) * 0.24, 1.55 - (i % 2) * 0.1, Math.cos(an) * 0.24]], 0.01); k.sph(g, br, 0.016, Math.sin(an) * 0.24, 1.55 - (i % 2) * 0.1, Math.cos(an) * 0.24, 8, 6); }
    k.soft(g, fabricM(k, a), 0.4, 0.7, 0.06, 0.1, 1.2, 0.1, 0.03, 0.02); k.tube(g, br, [[0.1, 1.56, 0.1], [0.1, 1.6, 0.1]], 0.006);
  };
  THEMED.ku_koper = (k, g, a) => {
    const sh = k.M(a, 0.35, 0.1), ch = k.chrome(), bag = fabricM(k, 0x3a3f4a);
    k.rb(g, sh, 0.62, 0.4, 0.26, 0, 0.25, 0, 0.045);
    for (let i = -2; i <= 2; i++) k.rb(g, sh, 0.02, 0.36, 0.275, i * 0.11, 0.25, 0, 0.008);
    four(0.26, 0.09, (x, z) => k.cyl(g, k.black(), 0.028, 0.028, 0.04, x, 0.04, z, 14).rotation.z = Math.PI / 2);
    for (const s of [-1, 1]) k.rb(g, ch, 0.05, 0.02, 0.03, s * 0.16, 0.44, 0.135, 0.005);
    k.rb(g, ch, 0.04, 0.2, 0.012, 0.1, 0.25, 0.135, 0.004); k.rb(g, ch, 0.04, 0.2, 0.012, -0.1, 0.25, 0.135, 0.004);
    k.soft(g, bag, 0.5, 0.3, 0.22, 0.02, 0.6, 0, 0.06, 0.02); k.tube(g, k.black(), [[-0.1, 0.76, 0], [0, 0.82, 0], [0.12, 0.76, 0]], 0.012);
  };

  THEMED.pp_rak_tinggi = (k, g) => {
    const wd = k.wood(WDC, 0.4), w = 1.2, h = 2.4, d = 0.35;
    k.rb(g, wd, w, 0.08, d - 0.02, 0, 0.04, 0.01, 0.015);
    for (const s of [-1, 1]) k.rb(g, wd, 0.04, h - 0.1, d, s * (w / 2 - 0.02), h / 2 + 0.02, 0, 0.012);
    k.rb(g, wd, w - 0.04, h - 0.1, 0.03, 0, h / 2 + 0.02, -d / 2 + 0.015, 0.006);
    for (let j = 0; j <= 5; j++) k.rb(g, wd, w - 0.04, 0.035, d - 0.03, 0, 0.13 + j * ((h - 0.3) / 5), 0.01, 0.008);
    k.rb(g, wd, w + 0.06, 0.08, d + 0.06, 0, h - 0.04, 0.01, 0.02); k.rb(g, wd, w + 0.02, 0.05, d + 0.02, 0, h - 0.1, 0.01, 0.012);
    for (const s of [-1, 1]) k.rb(g, wd, 0.06, 0.06, 0.02, s * 0.3, h - 0.16, d / 2 + 0.005, 0.01);
  };
  THEMED.pp_meja_baca = (k, g) => {
    const wd = k.wood(WDC, 0.34), lt = k.wood(LTHC, 0.32), br = k.brass();
    k.rb(g, wd, 1.7, 0.06, 0.85, 0, 0.78, 0, 0.02); k.rb(g, lt, 1.74, 0.02, 0.89, 0, 0.75, 0, 0.008);
    for (const s of [-1, 1]) { k.rb(g, lt, 0.08, 0.72, 0.75, s * 0.75, 0.37, 0, 0.02); k.rb(g, wd, 0.1, 0.06, 0.8, s * 0.75, 0.04, 0, 0.02); k.rb(g, wd, 0.02, 0.5, 0.5, s * 0.705, 0.37, 0, 0.01); }
    k.rb(g, lt, 1.5, 0.3, 0.02, 0, 0.58, 0.38, 0.01); k.rb(g, wd, 1.4, 0.2, 0.006, 0, 0.58, 0.392, 0.004);
    for (const x of [-0.4, 0.4]) k.handle(g, br, x, 0.58, 0.396, 0.12);
    k.rb(g, k.M(0x0f5132, 0.75), 0.4, 0.012, 0.3, 0, 0.816, 0.05, 0.004); k.rb(g, br, 0.42, 0.006, 0.02, 0, 0.82, -0.1, 0.002);
    k.lathe(g, br, [[0, 0], [0.04, 0], [0.04, 0.02], [0.012, 0.04], [0.012, 0.16], [0.03, 0.2], [0, 0.2]], -0.6, 0.81, -0.2, 20);
    k.lathe(g, k.M(0x14532d, 0.3, 0.1, { side: k.T.DoubleSide }), [[0.08, 0.18], [0.03, 0.26]], -0.6, 0.81, -0.2, 20);
    spine(k, g, BCOL.slice(0, 4), 0.14, 0.816, 0.5, 0.04, 0.2);
  };
  THEMED.pp_kursi_baca = (k, g) => {
    const lt = leather(k, LTHC), l2 = leather(k, 0x8a4a2c), wd = k.wood(0x3b2314, 0.4);
    k.soft(g, lt, 0.8, 0.3, 0.8, 0, 0.3, 0, 0.08, 0.03); k.soft(g, l2, 0.7, 0.11, 0.6, 0, 0.5, 0.08, 0.06, 0.03);
    k.soft(g, lt, 0.8, 0.8, 0.18, 0, 0.7, -0.32, 0.08, 0.035); studs(k, g, k.brass(), 3, 3, -0.2, 0.5, -0.226, 0.2, 0.17, 0.012);
    for (const s of [-1, 1]) { k.soft(g, lt, 0.14, 0.38, 0.6, s * 0.4, 0.55, 0.05, 0.06, 0.02); k.cyl(g, lt, 0.065, 0.065, 0.62, s * 0.4, 0.75, 0.05, 20).rotation.x = Math.PI / 2; }
    for (const z of [-0.31, 0.37]) for (const s of [-1, 1]) k.sph(g, k.brass(), 0.012, s * 0.4, 0.46, z, 8, 6);
    four(0.33, 0.33, (x, z) => k.leg(g, wd, x, z, 0.16, 0.03));
  };
  THEMED.pp_tangga = (k, g) => {
    const wd = k.wood(WDC, 0.4), lt = k.wood(LTHC, 0.34), br = k.brass();
    for (const s of [-1, 1]) { const r = k.rb(g, wd, 0.05, 2.1, 0.05, s * 0.25, 1.05, 0, 0.012); r.rotation.x = 0.18; k.cyl(g, k.black(), 0.04, 0.04, 0.04, s * 0.25, 0.05, 0.2, 16).rotation.z = Math.PI / 2; }
    for (const y of [0.3, 0.7, 1.1, 1.5, 1.9]) { k.rb(g, lt, 0.5, 0.03, 0.14, 0, y, -0.18 + y * 0.18, 0.01); k.cyl(g, wd, 0.012, 0.012, 0.5, 0, y - 0.04, -0.18 + y * 0.18, 10).rotation.z = Math.PI / 2; }
    for (const s of [-1, 1]) k.rb(g, br, 0.04, 0.02, 0.08, s * 0.25, 2.09, 0.37, 0.006);
    k.cyl(g, br, 0.008, 0.008, 0.5, 0, 2.0, 0.34, 10).rotation.z = Math.PI / 2;
  };
  THEMED.pp_globe = (k, g) => {
    const wd = k.wood(WDC, 0.34), br = k.brass(), sea = k.M(0x2f6f8f, 0.35, 0.05), land = k.M(0x6f8f4a, 0.5);
    k.lathe(g, wd, [[0, 0], [0.2, 0], [0.2, 0.02], [0.16, 0.035], [0.06, 0.05], [0, 0.05]], 0, 0, 0, 32);
    for (let i = 0; i < 3; i++) { const a = i * 2.09; k.tube(g, br, [[0, 0.05, 0], [Math.sin(a) * 0.1, 0.18, Math.cos(a) * 0.1], [Math.sin(a) * 0.04, 0.5, Math.cos(a) * 0.04]], 0.012); }
    k.sph(g, br, 0.03, 0, 0.52, 0, 12, 8); k.sph(g, sea, 0.3, 0, 0.88, 0, 36, 24);
    [[0.15, 0.07, 0.24, 0.13], [-0.2, 0.02, 0.2, 0.11], [0.05, -0.18, 0.26, 0.09], [-0.26, -0.06, -0.1, 0.1], [0.25, -0.1, -0.12, 0.09]].forEach(([x, y, z, r]) => { const v = new k.T.Vector3(x, y, z).setLength(0.295), l = k.sph(g, land, r, v.x, 0.88 + v.y, v.z, 12, 8); l.scale.set(1, 0.25, 1); l.lookAt(v.x * 2, 0.88 + v.y * 2, v.z * 2); });
    const eq = k.torus(g, br, 0.31, 0.006, 0, 0.88, 0, true);
    const mer = k.torus(g, br, 0.35, 0.014, 0, 0.88, 0, false, Math.PI * 1.15); mer.rotation.y = Math.PI / 2; mer.rotation.z = 0.5;
    k.rb(g, br, 0.04, 0.04, 0.04, -0.33, 0.55, 0, 0.01);
  };
  THEMED.pp_lampu_baca = (k, g) => {
    const br = k.brass(), gr = k.M(0x14532d, 0.2, 0.15, { side: k.T.DoubleSide });
    k.lathe(g, br, [[0, 0], [0.17, 0], [0.17, 0.015], [0.09, 0.04], [0.025, 0.07], [0, 0.07]], 0, 0, 0, 32);
    k.cyl(g, br, 0.014, 0.014, 1.4, 0, 0.72, 0, 12); k.sph(g, br, 0.03, 0, 1.0, 0, 12, 8);
    k.lathe(g, gr, [[0.12, 0], [0.085, 0.1], [0.04, 0.2], [0.02, 0.22]], 0, 1.44, 0, 28); k.torus(g, br, 0.12, 0.006, 0, 1.44, 0, true);
    k.sph(g, k.M(0xffe9b0, 0.3, 0, { emissive: 0xffe9b0, emissiveIntensity: 1.4 }), 0.045, 0, 1.5, 0, 12, 8);
    k.tube(g, br, [[0.02, 1.58, 0], [0.09, 1.52, 0], [0.09, 1.42, 0]], 0.003);
  };
  THEMED.pp_katalog = (k, g) => {
    const wd = k.wood(WDC, 0.36), lt = k.wood(LTHC, 0.3), br = k.brass();
    k.rb(g, wd, 1.1, 0.06, 0.5, 0, 0.03, 0, 0.012); k.rb(g, wd, 1.1, 0.94, 0.5, 0, 0.53, 0, 0.015); k.rb(g, lt, 1.16, 0.05, 0.54, 0, 1.0, 0, 0.015);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      const x = -0.41 + i * 0.27, y = 0.12 + j * 0.18;
      k.rb(g, lt, 0.25, 0.165, 0.02, x, y + 0.04, 0.255, 0.006); k.rb(g, wd, 0.2, 0.12, 0.004, x, y + 0.04, 0.267, 0.002);
      k.rb(g, br, 0.1, 0.035, 0.004, x, y + 0.075, 0.27, 0.002); k.rb(g, k.M(0xf5efdc, 0.8), 0.08, 0.022, 0.003, x, y + 0.075, 0.273, 0.001);
      k.torus(g, br, 0.014, 0.003, x, y + 0.03, 0.272, false);
    }
  };
  THEMED.pp_chesterfield = (k, g) => {
    const lt = leather(k, 0x5e1f1f), l2 = leather(k, 0x7a2a2a), wd = k.wood(0x2a1810, 0.4), br = k.brass();
    k.soft(g, lt, 1.9, 0.38, 0.9, 0, 0.27, 0, 0.09, 0.03); k.soft(g, l2, 1.5, 0.14, 0.62, 0, 0.53, 0.06, 0.06, 0.035);
    k.soft(g, lt, 1.9, 0.6, 0.2, 0, 0.7, -0.35, 0.09, 0.04);
    for (const s of [-1, 1]) { k.soft(g, lt, 0.2, 0.3, 0.9, s * 0.85, 0.5, 0, 0.08, 0.02); k.cyl(g, lt, 0.1, 0.1, 0.9, s * 0.85, 0.66, 0, 24).rotation.x = Math.PI / 2; k.cyl(g, l2, 0.1, 0.1, 0.01, s * 0.85, 0.66, 0.455, 24).rotation.x = Math.PI / 2; }
    studs(k, g, br, 8, 3, -0.7, 0.6, -0.245, 0.2, 0.15, 0.013);
    four(0.85, 0.35, (x, z) => bunFoot(k, g, wd, x, z, 0.1, 0.04));
  };
  THEMED.pp_rak_majalah = (k, g) => {
    const wd = k.wood(WDC, 0.4);
    for (const y of [0.05, 0.5]) k.rb(g, wd, 0.6, 0.04, 0.3, 0, y, 0, 0.01);
    for (const s of [-1, 1]) k.rb(g, wd, 0.04, 1.02, 0.3, s * 0.3, 0.5, 0, 0.01);
    k.rb(g, wd, 0.56, 0.95, 0.02, 0, 0.53, -0.14, 0.006);
    [0.15, 0.55, 0.92].forEach((y, i) => { const m = k.rb(g, k.M(BCOL[i], 0.6), 0.5, 0.02, 0.22, 0, y, 0.02, 0.004); m.rotation.x = -0.4; k.rb(g, k.M(0xf5efdc, 0.8), 0.2, 0.004, 0.08, 0, y + 0.012, 0.04, 0.001).rotation.x = -0.4; k.rb(g, wd, 0.5, 0.03, 0.02, 0, y - 0.05, 0.1, 0.006); });
  };
  THEMED.pp_troli = (k, g) => {
    const wd = k.wood(WDC, 0.4), bk = k.black(), ch = k.chrome();
    for (const y of [0.85, 0.4]) { k.rb(g, wd, 0.8, 0.04, 0.4, 0, y, 0, 0.01); for (const s of [-1, 1]) k.rb(g, wd, 0.8, 0.05, 0.02, 0, y + 0.04, s * 0.19, 0.006); }
    for (const s of [-1, 1]) { k.rb(g, wd, 0.04, 0.85, 0.4, s * 0.38, 0.42, 0, 0.01); for (let i = 0; i < 5; i++) k.rb(g, wd, 0.02, 0.025, 0.3, s * 0.4, 0.18 + i * 0.13, 0, 0.005); }
    spine(k, g, [...BCOL, ...BCOL].slice(0, 12), 0.7, 0.42, 0, 0.22, 0.2);
    k.tube(g, ch, [[-0.36, 0.88, -0.2], [-0.36, 1.05, -0.2], [0.36, 1.05, -0.2], [0.36, 0.88, -0.2]], 0.012);
    four(0.33, 0.15, (x, z) => { k.cyl(g, bk, 0.04, 0.04, 0.03, x, 0.04, z, 16).rotation.z = Math.PI / 2; k.rb(g, ch, 0.03, 0.04, 0.05, x, 0.08, z, 0.008); });
  };
  THEMED.pp_podium = (k, g) => {
    const wd = k.wood(WDC, 0.36), lt = k.wood(LTHC, 0.3), br = k.brass();
    k.rb(g, wd, 0.5, 0.08, 0.4, 0, 0.04, 0, 0.012); k.rb(g, wd, 0.44, 0.82, 0.34, 0, 0.5, 0, 0.012); k.rb(g, lt, 0.36, 0.6, 0.01, 0, 0.5, 0.172, 0.006);
    k.rb(g, lt, 0.6, 0.05, 0.5, 0, 0.975, 0, 0.015); k.rb(g, wd, 0.52, 0.04, 0.42, 0, 0.93, 0, 0.01);
    const sl = k.rb(g, lt, 0.44, 0.03, 0.32, 0, 1.05, 0, 0.008); sl.rotation.x = -0.2; k.rb(g, br, 0.44, 0.03, 0.03, 0, 1.0, 0.135, 0.006);
    for (const s of [-1, 1]) { const p = k.soft(g, k.M(0xf5efdc, 0.85), 0.2, 0.025, 0.28, s * 0.1, 1.075, 0, 0.008, 0.01); p.rotation.x = -0.2; p.rotation.z = -s * 0.04; }
    k.rb(g, k.M(0x7a2a2a, 0.6), 0.42, 0.02, 0.3, 0, 1.055, 0, 0.006).rotation.x = -0.2;
  };
  THEMED.pp_jam = (k, g) => {
    const lt = k.wood(LTHC, 0.3), wd = k.wood(WDC, 0.35), br = k.brass(), face = k.M(0xf5efdc, 0.6), ink = k.M(0x14171f, 0.4, 0.3);
    k.rb(g, wd, 0.5, 0.16, 0.3, 0, 0.08, 0, 0.02); k.rb(g, lt, 0.4, 1.4, 0.24, 0, 0.85, 0, 0.015); k.rb(g, wd, 0.5, 0.08, 0.3, 0, 1.55, 0, 0.012);
    k.rb(g, lt, 0.44, 0.44, 0.26, 0, 1.78, 0, 0.02); k.rb(g, wd, 0.58, 0.08, 0.38, 0, 2.0, 0, 0.02);
    const arch = k.add(new k.T.CylinderGeometry(0.22, 0.22, 0.26, 32, 1, false, -Math.PI / 2, Math.PI), lt, 0, 1.98, 0, g); arch.rotation.x = -Math.PI / 2; arch.scale.z = 0.4;
    k.rb(g, k.M(0x1b2b3a, 0.06, 0.2, { transparent: true, opacity: 0.35 }), 0.28, 0.9, 0.01, 0, 0.9, 0.125, 0.004);
    k.cyl(g, br, 0.008, 0.008, 0.6, 0, 1.0, 0.1, 10); k.cyl(g, br, 0.09, 0.09, 0.02, 0, 0.55, 0.1, 28).rotation.x = Math.PI / 2;
    k.cyl(g, face, 0.17, 0.17, 0.02, 0, 1.78, 0.135, 36).rotation.x = Math.PI / 2; k.torus(g, br, 0.18, 0.012, 0, 1.78, 0.14);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.rb(g, ink, 0.01, 0.028, 0.004, Math.sin(a) * 0.14, 1.78 + Math.cos(a) * 0.14, 0.148, 0.002).rotation.z = -a; }
    k.rb(g, ink, 0.012, 0.11, 0.004, 0, 1.83, 0.152, 0.002); k.rb(g, ink, 0.01, 0.14, 0.004, 0.05, 1.8, 0.154, 0.002).rotation.z = -1.0;
    k.sph(g, br, 0.02, 0, 1.78, 0.155, 10, 8); k.sph(g, br, 0.03, 0, 2.1, 0, 10, 8);
  };
  THEMED.pp_karpet = (k, g, a) => {
    const red = fabricM(k, 0x8b1e2d, 1), blu = fabricM(k, 0x1e3a5f, 1), gd = fabricM(k, GDC, 1), cr = fabricM(k, 0xe9dcc0, 1);
    k.rb(g, red, 2.2, 0.03, 1.5, 0, 0.015, 0, 0.01); k.rb(g, gd, 2.0, 0.034, 1.3, 0, 0.018, 0, 0.006); k.rb(g, blu, 1.9, 0.038, 1.2, 0, 0.02, 0, 0.006);
    for (let i = 0; i < 6; i++) { k.rb(g, cr, 0.18, 0.04, 0.02, -0.8 + i * 0.32, 0.022, 0.55, 0.004); k.rb(g, cr, 0.18, 0.04, 0.02, -0.8 + i * 0.32, 0.022, -0.55, 0.004); }
    const m = k.cyl(g, gd, 0.55, 0.55, 0.042, 0, 0.022, 0, 32); m.scale.x = 1.5; const m2 = k.cyl(g, red, 0.42, 0.42, 0.046, 0, 0.024, 0, 32); m2.scale.x = 1.5;
    const m3 = k.cyl(g, blu, 0.22, 0.22, 0.05, 0, 0.026, 0, 24); m3.scale.x = 1.5;
    for (let i = 0; i < 30; i++) for (const s of [-1, 1]) k.cyl(g, cr, 0.006, 0.006, 0.1, s * 1.13, 0.005, -0.7 + i * 0.05, 5).rotation.z = Math.PI / 2;
  };
  THEMED.pp_patung = (k, g) => {
    const st = k.M(0xd8d4c8, 0.6), mb = k.M(0xeeeae0, 0.35, 0.05);
    k.rb(g, st, 0.4, 0.06, 0.4, 0, 0.03, 0, 0.012); k.rb(g, st, 0.3, 0.8, 0.3, 0, 0.46, 0, 0.012); k.rb(g, st, 0.4, 0.06, 0.4, 0.0, 0.89, 0, 0.012); k.rb(g, st, 0.36, 0.03, 0.36, 0, 0.935, 0, 0.008);
    for (let i = -1; i <= 1; i++) k.rb(g, k.M(0xc9c4b6, 0.7), 0.02, 0.7, 0.01, i * 0.08, 0.46, 0.155, 0.004);
    k.lathe(g, mb, [[0, 0.95], [0.15, 0.95], [0.16, 1.0], [0.13, 1.1], [0.07, 1.16], [0.06, 1.2], [0, 1.2]], 0, 0, 0, 28).scale.z = 0.62;
    k.cyl(g, mb, 0.052, 0.058, 0.1, 0, 1.22, 0, 16); k.sph(g, mb, 0.105, 0, 1.36, 0, 24, 18).scale.set(0.95, 1.15, 1);
    k.sph(g, mb, 0.02, 0, 1.33, 0.1, 8, 6).scale.set(0.8, 1.5, 1.2);
    for (const s of [-1, 1]) k.sph(g, k.M(0xbdb8aa, 0.5), 0.012, s * 0.04, 1.38, 0.096, 8, 6);
  };
  // badan drum: cangkang, kulit, cincin krom, dan baut; sumbu silinder = sumbu y lokal
  const drumShell = (k, g, x, y, z, r, h, shell, rx = 0, rz = 0) => {
    const d = new k.T.Group(); d.position.set(x, y, z); d.rotation.set(rx, 0, rz); g.add(d);
    const ch = k.chrome(), head = k.M(0xf4efe4, 0.55);
    k.cyl(d, shell, r, r, h, 0, 0, 0, 40);
    for (const s of [-1, 1]) { k.cyl(d, head, r * 0.985, r * 0.985, 0.01, 0, s * h / 2, 0, 40); k.torus(d, ch, r, 0.009, 0, s * h / 2, 0, true); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.cyl(d, ch, 0.011, 0.011, h * 0.5, Math.cos(a) * (r + 0.013), 0, Math.sin(a) * (r + 0.013), 8); }
    return d;
  };
  const cymbalAt = (k, g, x, y, z, r, tilt = 0.12) => {
    const m = k.M(0xd8b850, 0.22, 0.9, { side: k.T.DoubleSide });
    const c = k.lathe(g, m, [[0.012, 0.03], [0.03, 0.036], [r * 0.3, 0.02], [r * 0.6, 0.006], [r, 0]], x, y, z, 36); c.rotation.z = tilt;
    k.sph(g, m, 0.028, x, y + 0.02, z, 12, 8).scale.y = 0.7; return c;
  };
  const tripod = (k, g, x, z, y1, r = 0.3) => {
    const ch = k.chrome(); k.cyl(g, ch, 0.011, 0.014, y1, x, y1 / 2, z, 12);
    for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; k.tube(g, ch, [[x, y1 * 0.35, z], [x + Math.sin(a) * r * 0.6, y1 * 0.12, z + Math.cos(a) * r * 0.6], [x + Math.sin(a) * r, 0.015, z + Math.cos(a) * r]], 0.009); k.sph(g, k.black(), 0.014, x + Math.sin(a) * r, 0.014, z + Math.cos(a) * r, 8, 6); }
  };
  const knobRow = (k, g, xs, y, z, r = 0.02, col = 0x17181e) => xs.forEach((x) => { k.cyl(g, k.chrome(), r * 1.1, r * 1.1, 0.008, x, y, z, 16); k.cyl(g, k.M(col, 0.4, 0.2), r, r * 0.9, 0.022, x, y + 0.014, z, 16); k.rb(g, k.M(0xffffff, 0.4), 0.003, 0.002, r * 0.8, x, y + 0.026, z - r * 0.4, 0.001); });
  const speakerCone = (k, g, x, y, z, r, rot = true) => {
    const dark = k.M(0x2a2c33, 0.6), o = new k.T.Group(); o.position.set(x, y, z); g.add(o);
    k.torus(o, k.M(0x111216, 0.8), r, r * 0.16, 0, 0, 0); k.lathe(o, dark, [[0, -r * 0.35], [r * 0.4, -r * 0.3], [r * 0.95, 0]], 0, 0, 0, 28).rotation.x = Math.PI / 2;
    k.sph(o, k.M(0x555862, 0.5, 0.3), r * 0.3, 0, 0, -r * 0.2, 16, 10).scale.z = 0.6; return o;
  };

  THEMED.sm_drum = (k, g, a) => {
    const shell = k.M(a, 0.22, 0.25), ch = k.chrome();
    const kick = drumShell(k, g, 0, 0.27, 0.02, 0.25, 0.36, shell, Math.PI / 2, 0);
    for (const s of [-1, 1]) k.tube(g, ch, [[s * 0.22, 0.42, 0.18], [s * 0.28, 0.3, 0.3], [s * 0.3, 0.02, 0.34]], 0.01);
    drumShell(k, g, -0.3, 0.8, -0.1, 0.14, 0.2, shell, 0.35, 0); drumShell(k, g, 0.3, 0.8, -0.1, 0.14, 0.2, shell, 0.35, 0);
    k.cyl(g, ch, 0.012, 0.012, 0.3, 0, 0.6, -0.06, 10);
    const fl = drumShell(k, g, 0.55, 0.5, 0.2, 0.2, 0.28, shell);
    for (const a2 of [0.5, 2.6, 4.6]) k.cyl(g, ch, 0.012, 0.012, 0.5, 0.55 + Math.cos(a2) * 0.2, 0.25, 0.2 + Math.sin(a2) * 0.2, 8);
    drumShell(k, g, -0.35, 0.55, 0.3, 0.17, 0.11, k.M(0xd9dee4, 0.2, 0.85), 0.1, 0);
    tripod(k, g, -0.35, 0.3, 0.5, 0.18);
    tripod(k, g, -0.65, -0.1, 0.85, 0.26); cymbalAt(k, g, -0.65, 0.85, -0.1, 0.2, 0.08); cymbalAt(k, g, -0.65, 0.89, -0.1, 0.2, 0.08);
    tripod(k, g, 0.7, -0.15, 0.95, 0.26); cymbalAt(k, g, 0.7, 0.95, -0.15, 0.18, -0.15);
    k.rb(g, k.M(0x3a3f4a, 0.4, 0.3), 0.5, 0.03, 0.1, -0.15, 0.04, 0.42, 0.01); k.rb(g, ch, 0.05, 0.08, 0.06, -0.15, 0.09, 0.42, 0.012);
  };
  THEMED.sm_kursi_drum = (k, g) => {
    const ch = k.chrome();
    k.lathe(g, k.M(BKC, 0.4, 0.1), [[0, 0.46], [0.2, 0.46], [0.215, 0.48], [0.2, 0.52], [0.13, 0.545], [0, 0.55]], 0, 0, 0, 32);
    k.cyl(g, ch, 0.03, 0.03, 0.05, 0, 0.44, 0, 16); k.cyl(g, ch, 0.015, 0.015, 0.36, 0, 0.27, 0, 12);
    for (let i = 0; i < 3; i++) { const an = i * 2.09; k.tube(g, ch, [[0, 0.22, 0], [Math.sin(an) * 0.1, 0.1, Math.cos(an) * 0.1], [Math.sin(an) * 0.2, 0.015, Math.cos(an) * 0.2]], 0.012); k.sph(g, k.black(), 0.02, Math.sin(an) * 0.2, 0.02, Math.cos(an) * 0.2, 8, 6); }
  };
  THEMED.sm_keyboard = (k, g) => {
    const bk = k.M(BKC, 0.35, 0.2), iv = k.M(0xf7f3e8, 0.22), ch = k.chrome();
    k.rb(g, bk, 1.1, 0.07, 0.3, 0, 0.85, 0, 0.02); k.rb(g, bk, 1.08, 0.025, 0.1, 0, 0.9, -0.09, 0.01);
    for (let i = 0; i < 17; i++) k.rb(g, iv, 0.058, 0.02, 0.15, -0.47 + i * 0.0587, 0.895, 0.055, 0.004);
    for (let i = 0; i < 16; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) k.rb(g, bk, 0.032, 0.022, 0.09, -0.44 + i * 0.0587, 0.912, 0.025, 0.005);
    k.rb(g, k.M(0x05131a, 0.1, 0.3, { emissive: 0x38bdf8, emissiveIntensity: 0.7 }), 0.2, 0.012, 0.05, -0.3, 0.915, -0.09, 0.003);
    knobRow(k, g, [-0.05, 0.05, 0.15, 0.25, 0.35, 0.44], 0.912, -0.09, 0.014);
    for (const s of [-1, 1]) for (const z of [-0.1, 0.1]) k.tube(g, ch, [[s * 0.4, 0.82, z], [s * 0.44 - s * 0.02, 0.4, z * 1.4], [s * 0.4, 0.04, z * 1.4]], 0.012);
    k.tube(g, ch, [[-0.4, 0.03, 0.14], [0.4, 0.83, 0.1]], 0.009); k.tube(g, ch, [[0.4, 0.03, 0.14], [-0.4, 0.83, 0.1]], 0.009);
    k.rb(g, ch, 0.9, 0.03, 0.04, 0, 0.03, 0.14, 0.008); k.rb(g, ch, 0.9, 0.03, 0.04, 0, 0.03, -0.14, 0.008);
    k.rb(g, bk, 0.7, 0.12, 0.015, 0, 1.0, -0.13, 0.006).rotation.x = -0.2;
  };
  THEMED.sm_gitar = (k, g, a) => {
    const body = k.M(a, 0.22, 0.15), neck = k.wood(0x3b2314, 0.35), ch = k.chrome(), bk = k.black();
    for (const s of [-1, 1]) k.tube(g, bk, [[s * 0.2, 0.025, -0.1], [s * 0.12, 0.2, -0.1], [0, 0.42, -0.05]], 0.012);
    k.rb(g, bk, 0.5, 0.03, 0.04, 0, 0.015, -0.1, 0.01); k.tube(g, bk, [[0, 0.02, 0.15], [0, 0.2, 0.05], [0, 0.42, -0.04]], 0.012);
    k.rb(g, bk, 0.3, 0.03, 0.05, 0, 0.42, -0.04, 0.01);
    const lo = k.sph(g, body, 0.16, 0, 0.62, 0.02, 32, 20); lo.scale.set(1, 1.15, 0.34);
    const up = k.sph(g, body, 0.115, 0, 0.9, 0.02, 32, 20); up.scale.set(1, 1.1, 0.34);
    k.sph(g, body, 0.09, 0, 0.78, 0.02, 20, 14).scale.set(1, 0.9, 0.34);
    k.cyl(g, k.M(0x050505, 0.6), 0.04, 0.04, 0.012, 0, 0.72, 0.056, 24).rotation.x = Math.PI / 2; k.torus(g, k.M(0xf5efdc, 0.5), 0.045, 0.006, 0, 0.72, 0.058);
    k.rb(g, k.M(0x2a1a10, 0.4), 0.1, 0.018, 0.02, 0, 0.56, 0.06, 0.006);
    k.rb(g, neck, 0.05, 0.75, 0.03, 0, 1.24, 0.02, 0.008);
    for (let i = 0; i < 9; i++) k.rb(g, ch, 0.052, 0.004, 0.004, 0, 1.0 + i * 0.075, 0.04, 0.001);
    k.rb(g, bk, 0.075, 0.17, 0.03, 0, 1.68, 0.02, 0.01);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.cyl(g, ch, 0.008, 0.008, 0.025, s * 0.05, 1.63 + i * 0.05, 0.02, 8).rotation.z = Math.PI / 2;
    for (let i = 0; i < 4; i++) k.rb(g, ch, 0.0025, 1.08, 0.002, -0.015 + i * 0.01, 1.08, 0.048, 0.001);
  };
  THEMED.sm_amp = (k, g) => {
    const tol = k.M(0x1c1d24, 0.85, 0.05), gr = k.M(0x4a463d, 0.95), ch = k.chrome(), br = k.brass();
    k.rb(g, tol, 0.7, 0.6, 0.35, 0, 0.32, 0, 0.025); four(0.3, 0.14, (x, z) => k.cyl(g, k.black(), 0.025, 0.03, 0.04, x, 0.02, z, 10));
    k.rb(g, gr, 0.62, 0.38, 0.02, 0, 0.28, 0.182, 0.01);
    for (let i = -7; i <= 7; i++) k.rb(g, k.M(0x3a372f, 0.95), 0.004, 0.36, 0.004, i * 0.04, 0.28, 0.194, 0.001);
    for (const s of [-1, 1]) speakerCone(k, g, s * 0.16, 0.28, 0.168, 0.12);
    k.rb(g, ch, 0.66, 0.09, 0.02, 0, 0.53, 0.17, 0.008); knobRow(k, g, [-0.24, -0.09, 0.06, 0.21], 0.53, 0.19, 0.022);
    k.rb(g, br, 0.12, 0.022, 0.004, 0, 0.6, 0.178, 0.003); k.sph(g, k.M(0xef4444, 0.3, 0, { emissive: 0xef4444, emissiveIntensity: 1.2 }), 0.008, 0.29, 0.53, 0.182, 8, 6);
    k.tube(g, tol, [[-0.12, 0.62, 0], [-0.1, 0.68, 0], [0.1, 0.68, 0], [0.12, 0.62, 0]], 0.013);
    for (const sx of [-1, 1]) for (const y of [0.05, 0.6]) k.rb(g, ch, 0.04, 0.04, 0.04, sx * 0.34, y, 0.17, 0.01);
  };
  THEMED.sm_mixing = (k, g) => {
    const wd = k.wood(WDC, 0.3), bk = k.M(BKC, 0.35, 0.3), mt = k.M(0x9aa3ae, 0.3, 0.7), sl = k.M(0x2b2f3a, 0.4, 0.3);
    k.rb(g, wd, 1.6, 0.06, 0.7, 0, 0.78, 0, 0.02);
    for (const s of [-1, 1]) { k.rb(g, bk, 0.06, 0.74, 0.6, s * 0.72, 0.38, 0, 0.015); k.rb(g, bk, 0.1, 0.04, 0.66, s * 0.72, 0.02, 0, 0.012); }
    k.rb(g, bk, 1.38, 0.3, 0.02, 0, 0.6, -0.3, 0.008); k.rb(g, bk, 1.38, 0.04, 0.5, 0, 0.44, -0.05, 0.01);
    const con = k.rb(g, bk, 0.8, 0.05, 0.4, 0, 0.84, 0, 0.012); const top = k.rb(g, sl, 0.76, 0.012, 0.34, 0, 0.873, 0.01, 0.004);
    for (let i = 0; i < 10; i++) { const x = -0.34 + i * 0.075; k.rb(g, k.M(0x0c0d12, 0.5), 0.012, 0.004, 0.14, x, 0.88, 0.07, 0.001); k.rb(g, i % 3 ? mt : k.M(0xef4444, 0.4), 0.024, 0.02, 0.032, x, 0.89, 0.07 - (i % 4) * 0.025, 0.004); knobRow(k, g, [x], 0.88, -0.1, 0.014, [0x3b82f6, 0xfacc15, 0xef4444][i % 3]); }
    for (let i = 0; i < 6; i++) k.sph(g, k.M(i % 2 ? 0x22c55e : 0xef4444, 0.3, 0, { emissive: i % 2 ? 0x22c55e : 0xef4444, emissiveIntensity: 1 }), 0.007, -0.3 + i * 0.12, 0.88, -0.17, 6, 5);
    k.rb(g, k.M(0x0c1117, 0.1, 0.4, { emissive: 0x1d4ed8, emissiveIntensity: 0.5 }), 0.22, 0.01, 0.07, 0.25, 0.88, -0.14, 0.003);
  };
  THEMED.sm_speaker = (k, g) => {
    const cab = k.M(0x1a1b20, 0.55, 0.1), ch = k.chrome();
    k.lathe(g, k.black(), [[0, 0], [0.2, 0], [0.2, 0.015], [0.1, 0.03], [0.03, 0.05], [0, 0.05]], 0, 0, 0, 32);
    k.cyl(g, ch, 0.02, 0.02, 1.1, 0, 0.56, 0, 14); k.rb(g, ch, 0.14, 0.02, 0.14, 0, 1.11, 0, 0.005);
    k.rb(g, cab, 0.34, 0.5, 0.3, 0, 1.36, 0, 0.03); k.rb(g, k.M(0x24262d, 0.5), 0.3, 0.46, 0.012, 0, 1.36, 0.156, 0.02);
    speakerCone(k, g, 0, 1.22, 0.165, 0.105); const tw = speakerCone(k, g, 0, 1.49, 0.165, 0.042);
    k.sph(g, k.M(0xd9d9d9, 0.3, 0.6), 0.02, 0, 1.49, 0.17, 12, 8).scale.z = 0.6;
    k.cyl(g, k.black(), 0.016, 0.016, 0.03, 0.11, 1.12, 0.165, 14).rotation.x = Math.PI / 2;
    k.sph(g, k.M(0x22c55e, 0.3, 0, { emissive: 0x22c55e, emissiveIntensity: 1 }), 0.007, 0.13, 1.6, 0.16, 6, 5);
  };
  THEMED.sm_mic = (k, g) => {
    const bk = k.black(), ch = k.chrome();
    k.lathe(g, bk, [[0, 0], [0.2, 0], [0.2, 0.015], [0.1, 0.03], [0.03, 0.05], [0, 0.05]], 0, 0, 0, 32);
    k.cyl(g, bk, 0.015, 0.015, 1.5, 0, 0.78, 0, 12); k.rb(g, bk, 0.05, 0.05, 0.05, 0, 1.52, 0, 0.01);
    k.tube(g, bk, [[0, 1.52, 0], [0, 1.56, 0.06], [0, 1.58, 0.1]], 0.01);
    k.torus(g, ch, 0.06, 0.006, 0, 1.56, 0.1, false); k.cyl(g, ch, 0.04, 0.04, 0.12, 0, 1.56, 0.1, 20).rotation.x = Math.PI / 2;
    k.sph(g, k.M(0xc9ccd3, 0.3, 0.8), 0.045, 0, 1.56, 0.17, 20, 14);
    k.tube(g, bk, [[0, 1.3, 0], [0.05, 1.4, 0.12], [0, 1.53, 0.2]], 0.006);
    k.torus(g, ch, 0.14, 0.008, 0, 1.55, 0.22, false); k.cyl(g, k.M(0x1a1a1a, 0.9, 0, { transparent: true, opacity: 0.35 }), 0.135, 0.135, 0.004, 0, 1.55, 0.22, 28).rotation.x = Math.PI / 2;
  };
  THEMED.sm_panel = (k, g, a) => {
    const wd = k.wood(WDC, 0.4), fb = fabricM(k, a, 0.98), foam = fabricM(k, 0x3a3f4a, 0.98), bk = k.M(BKC, 0.4);
    k.rb(g, wd, 1.2, 1.5, 0.06, 0, 1.0, 0, 0.02); k.rb(g, fb, 1.12, 1.42, 0.03, 0, 1.0, 0.03, 0.015);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const p = k.cyl(g, foam, 0.0, 0.13, 0.06, -0.45 + i * 0.3, 0.55 + j * 0.45, 0.07, 4); p.rotation.set(Math.PI / 2, Math.PI / 4, 0); p.rotation.order = 'XYZ'; }
    for (const s of [-1, 1]) { k.rb(g, bk, 0.08, 0.3, 0.3, s * 0.5, 0.15, 0, 0.02); k.rb(g, bk, 0.06, 0.08, 0.06, s * 0.5, 0.3, -0.02, 0.012); }
  };
  THEMED.sm_rak_piringan = (k, g) => {
    const wd = k.wood(WDC, 0.4), w = 1.0, h = 1.3, d = 0.38;
    for (const s of [-1, 1]) k.rb(g, wd, 0.04, h, d, s * (w / 2 - 0.02), h / 2, 0, 0.012);
    k.rb(g, wd, w, h, 0.02, 0, h / 2, -d / 2 + 0.01, 0.006);
    for (let j = 0; j <= 3; j++) k.rb(g, wd, w, 0.035, d, 0, 0.02 + j * 0.42, 0, 0.01);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) {
      const col = [0xef4444, 0x111111, 0x3b82f6, 0xfacc15][i % 4];
      k.rb(g, k.M(col, 0.55), 0.028, 0.3, 0.32, -0.45 + i * 0.08, 0.2 + r * 0.42, 0, 0.004);
      k.rb(g, k.M(0xf5efdc, 0.7), 0.002, 0.1, 0.1, -0.45 + i * 0.08 + 0.015, 0.22 + r * 0.42, 0.04, 0.0005);
    }
  };
  THEMED.sm_sofa = (k, g, a) => {
    const fb = fabricM(k, a, 0.9), bk = k.M(BKC, 0.4, 0.3), ch = k.chrome();
    k.soft(g, fb, 1.8, 0.24, 0.85, 0, 0.26, 0, 0.08, 0.03);
    for (const x of [-0.45, 0.45]) { k.soft(g, fb, 0.88, 0.14, 0.7, x, 0.45, 0.06, 0.06, 0.035); k.soft(g, fb, 0.86, 0.5, 0.16, x, 0.7, -0.3, 0.07, 0.035); }
    for (const s of [-1, 1]) k.soft(g, fb, 0.18, 0.4, 0.85, s * 0.81, 0.5, 0, 0.07, 0.025);
    four(0.8, 0.35, (x, z) => { k.cyl(g, ch, 0.02, 0.014, 0.1, x, 0.07, z, 12); });
    k.soft(g, fabricM(k, 0xe9e4da, 0.95), 0.36, 0.34, 0.1, -0.7, 0.66, 0.05, 0.04, 0.03).rotation.set(-0.3, 0.2, 0.1);
  };
  THEMED.sm_bilik = (k, g, a) => {
    const fr = k.M(0x3a3f4a, 0.4, 0.3), fb = fabricM(k, a, 0.98), gl = k.M(0x9ad4ff, 0.06, 0.1, { transparent: true, opacity: 0.3 }), ch = k.chrome();
    k.rb(g, fr, 1.1, 0.06, 1.0, 0, 0.03, 0, 0.01); k.rb(g, fr, 1.1, 0.06, 1.0, 0, 2.17, 0, 0.01);
    for (const s of [-1, 1]) { k.rb(g, fr, 0.08, 2.1, 1.0, s * 0.51, 1.1, 0, 0.012); k.rb(g, fb, 0.03, 1.9, 0.86, s * 0.465, 1.1, 0, 0.012); for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) k.rb(g, fabricM(k, 0x2a2f3a), 0.02, 0.4, 0.3, s * 0.445, 0.5 + j * 0.55, -0.22 + i * 0.44, 0.01); }
    k.rb(g, fr, 1.1, 2.1, 0.08, 0, 1.1, -0.46, 0.012); k.rb(g, fb, 0.96, 1.9, 0.03, 0, 1.1, -0.415, 0.012);
    k.rb(g, gl, 0.94, 1.6, 0.02, 0, 1.2, 0.48, 0.004); k.rb(g, ch, 0.96, 0.03, 0.04, 0, 0.38, 0.48, 0.008); k.rb(g, ch, 0.96, 0.03, 0.04, 0, 2.02, 0.48, 0.008);
    k.rb(g, ch, 0.03, 0.04, 0.06, 0.44, 1.1, 0.5, 0.008); k.sph(g, k.M(0xef4444, 0.3, 0, { emissive: 0xef4444, emissiveIntensity: 1.2 }), 0.02, -0.4, 2.0, 0.5, 8, 6);
  };
  THEMED.sm_karpet = (k, g, a) => {
    const f = fabricM(k, a, 1), bk = fabricM(k, BKC, 1);
    k.rb(g, f, 2.0, 0.03, 1.4, 0, 0.015, 0, 0.01); k.rb(g, bk, 1.8, 0.035, 0.2, 0, 0.02, 0.4, 0.006); k.rb(g, bk, 1.8, 0.035, 0.2, 0, 0.02, -0.4, 0.006);
    for (let i = 0; i < 9; i++) k.rb(g, fabricM(k, 0xf5efdc, 1), 0.08, 0.038, 0.012, -0.8 + i * 0.2, 0.021, 0.4, 0.003);
  };
  THEMED.gm_treadmill = (k, g, a) => {
    const gr = k.M(0x3a3f4a, 0.45, 0.25), bk = k.M(0x101114, 0.9), ch = k.chrome();
    k.rb(g, gr, 0.8, 0.14, 1.7, 0, 0.21, 0.1, 0.03); k.rb(g, bk, 0.6, 0.02, 1.5, 0, 0.29, 0.1, 0.008);
    for (let i = 0; i < 14; i++) k.rb(g, k.M(0x1c1d24, 0.95), 0.58, 0.004, 0.012, 0, 0.3, -0.6 + i * 0.105, 0.001);
    for (const s of [-1, 1]) { k.rb(g, k.M(a, 0.4), 0.05, 0.05, 1.6, s * 0.36, 0.3, 0.1, 0.01); k.tube(g, ch, [[s * 0.36, 0.25, -0.55], [s * 0.36, 0.95, -0.65], [s * 0.36, 1.28, -0.66]], 0.022); k.tube(g, bk, [[s * 0.35, 0.95, -0.65], [s * 0.3, 1.02, -0.5], [s * 0.15, 1.02, -0.45]], 0.015); }
    k.rb(g, bk, 0.8, 0.3, 0.12, 0, 1.3, -0.7, 0.03); k.rb(g, k.M(0x0f766e, 0.1, 0.2, { emissive: 0x0f766e, emissiveIntensity: 0.7 }), 0.35, 0.12, 0.02, 0, 1.33, -0.635, 0.006);
    for (let i = 0; i < 4; i++) k.cyl(g, ch, 0.02, 0.02, 0.012, -0.28 + i * 0.16, 1.2, -0.635, 14).rotation.x = Math.PI / 2;
    k.tube(g, bk, [[-0.2, 1.42, -0.7], [0, 1.47, -0.7], [0.2, 1.42, -0.7]], 0.01);
    for (const s of [-1, 1]) k.cyl(g, bk, 0.04, 0.04, 0.05, s * 0.33, 0.27, -0.7, 16).rotation.z = Math.PI / 2;
  };
  THEMED.gm_sepeda = (k, g, a) => {
    const bk = k.M(0x17181e, 0.4, 0.3), fr = k.M(a, 0.3, 0.25), ch = k.chrome();
    k.rb(g, bk, 0.5, 0.06, 1.0, 0, 0.03, 0, 0.015); k.cyl(g, k.M(0x2a2c33, 0.5), 0.05, 0.05, 0.5, 0, 0.32, -0.1, 16);
    k.tube(g, fr, [[0, 0.08, -0.15], [0, 0.5, -0.05], [0, 0.75, -0.3], [0, 0.95, -0.42]], 0.032);
    k.tube(g, fr, [[0, 0.08, 0.25], [0, 0.45, 0.05], [0, 0.95, -0.2]], 0.028);
    const fw = k.cyl(g, k.M(0x2a2c33, 0.35, 0.3), 0.2, 0.2, 0.06, 0, 0.3, 0.32, 36); fw.rotation.z = Math.PI / 2; k.torus(g, ch, 0.2, 0.012, 0, 0.3, 0.32).rotation.y = Math.PI / 2;
    k.lathe(g, bk, [[0, 0], [0.13, 0], [0.15, 0.03], [0.13, 0.06], [0, 0.07]], 0, 0.9, -0.25, 20).scale.z = 1.5; k.tube(g, bk, [[0, 0.7, -0.15], [0, 0.88, -0.2]], 0.02);
    k.tube(g, ch, [[0, 1.0, -0.42], [0, 1.18, -0.4]], 0.02); k.rb(g, ch, 0.5, 0.05, 0.05, 0, 1.17, -0.4, 0.015);
    for (const s of [-1, 1]) k.cyl(g, bk, 0.025, 0.025, 0.14, s * 0.22, 1.17, -0.4, 12).rotation.z = Math.PI / 2;
    k.rb(g, k.M(0x0f766e, 0.1, 0.2, { emissive: 0x0f766e, emissiveIntensity: 0.7 }), 0.22, 0.1, 0.02, 0, 1.24, -0.4, 0.006);
    for (const s of [-1, 1]) { k.rb(g, ch, 0.02, 0.18, 0.04, s * 0.12, 0.3, 0.32, 0.01); }
    k.cyl(g, ch, 0.08, 0.08, 0.02, 0.0, 0.3, 0.32, 24).rotation.z = Math.PI / 2;
  };
  THEMED.gm_bangku = (k, g) => {
    const bk = k.M(BKC, 0.45, 0.1), mt = k.M(0x9aa3ae, 0.3, 0.7), fr = k.M(0x3a3f4a, 0.4, 0.4);
    k.soft(g, bk, 0.32, 0.1, 1.2, 0, 0.45, 0.1, 0.04, 0.02); k.soft(g, bk, 0.32, 0.1, 0.4, 0, 0.6, -0.55, 0.04, 0.02).rotation.x = -0.5;
    k.rb(g, fr, 0.08, 0.05, 1.3, 0, 0.38, 0.1, 0.012); k.rb(g, fr, 0.08, 0.05, 0.4, 0, 0.5, -0.55, 0.01).rotation.x = -0.5;
    for (const s of [-1, 1]) { k.rb(g, mt, 0.05, 0.4, 0.05, s * 0.12, 0.2, 0.55, 0.01); k.rb(g, k.black(), 0.08, 0.02, 0.08, s * 0.12, 0.01, 0.55, 0.008); k.rb(g, mt, 0.05, 0.4, 0.05, s * 0.12, 0.2, -0.3, 0.01); }
    k.rb(g, mt, 0.5, 0.05, 0.05, 0, 0.05, 0.55, 0.012);
  };
  THEMED.gm_rak_dumbbell = (k, g) => {
    const bk = k.M(BKC, 0.4, 0.3), ch = k.chrome(), rub = k.M(0x17181e, 0.8);
    for (const y of [0.5, 0.9]) k.rb(g, bk, 1.4, 0.06, 0.45, 0, y, 0, 0.015);
    for (const s of [-1, 1]) { k.rb(g, bk, 0.06, 0.9, 0.45, s * 0.67, 0.45, 0, 0.015); k.rb(g, bk, 0.06, 0.04, 0.5, s * 0.67, 0.02, 0, 0.01); }
    k.rb(g, bk, 1.4, 0.4, 0.02, 0, 0.7, -0.22, 0.008);
    [0.56, 0.96].forEach((y, r) => { for (let i = 0; i < 5; i++) { const rr = 0.05 + (i % 3) * 0.01, x = -0.5 + i * 0.25;
      k.cyl(g, ch, 0.014, 0.014, 0.22, x, y + 0.06, 0, 12).rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) k.cyl(g, rub, rr, rr, 0.07, x + s * 0.13, y + 0.06, 0, 6).rotation.z = Math.PI / 2;
      k.rb(g, ch, 0.04, 0.02, 0.003, x, y + 0.01, 0.235, 0.001); } });
  };
  THEMED.gm_squat = (k, g, a) => {
    const fr = k.M(a, 0.35, 0.3), ch = k.chrome(), rub = k.M(0x17181e, 0.8);
    four(0.6, 0.4, (x, z) => k.rb(g, fr, 0.08, 2.1, 0.08, x, 1.05, z, 0.015));
    for (const z of [-0.4, 0.4]) { k.rb(g, fr, 1.26, 0.08, 0.08, 0, 2.05, z, 0.015); k.rb(g, fr, 1.26, 0.08, 0.08, 0, 0.05, z, 0.015); }
    for (const x of [-0.6, 0.6]) { k.rb(g, fr, 0.08, 0.08, 0.8, x, 2.05, 0, 0.015); k.rb(g, fr, 0.08, 0.08, 0.8, x, 0.05, 0, 0.015); k.rb(g, fr, 0.08, 0.08, 0.8, x, 1.0, 0, 0.015); }
    for (const x of [-0.6, 0.6]) for (const z of [-0.4, 0.4]) for (let i = 0; i < 8; i++) k.cyl(g, k.black(), 0.012, 0.012, 0.03, x + (x > 0 ? -0.06 : 0.06), 0.2 + i * 0.2, z, 8).rotation.z = Math.PI / 2;
    for (const x of [-0.5, 0.5]) k.rb(g, ch, 0.1, 0.04, 0.08, x, 1.3 - 0.04, -0.4, 0.008);
    k.cyl(g, ch, 0.016, 0.016, 1.95, 0, 1.3, -0.4, 14).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { k.cyl(g, rub, 0.22 - i * 0.05, 0.22 - i * 0.05, 0.05, s * (0.75 + i * 0.06), 1.3, -0.4, 28).rotation.z = Math.PI / 2; k.cyl(g, ch, 0.04, 0.04, 0.08, s * 0.93, 1.3, -0.4, 14).rotation.z = Math.PI / 2; }
  };
  THEMED.gm_matras = (k, g, a) => {
    const m = k.M(a, 0.95), w = k.M(0xe9e4da, 0.95);
    k.soft(g, m, 0.65, 0.025, 1.8, 0, 0.0125, 0, 0.01, 0.004); k.rb(g, w, 0.5, 0.032, 1.6, 0, 0.016, 0, 0.012);
    for (let i = 0; i < 7; i++) k.rb(g, m, 0.5, 0.034, 0.008, 0, 0.017, -0.7 + i * 0.23, 0.002);
  };
  THEMED.gm_plyo = (k, g, a) => {
    const wd = k.wood(0xb98a5a, 0.5), top = k.M(a, 0.6), bk = k.black();
    k.rb(g, wd, 0.75, 0.5, 0.6, 0, 0.25, 0, 0.025); k.rb(g, top, 0.75, 0.045, 0.6, 0, 0.5, 0, 0.02);
    for (const s of [-1, 1]) k.rb(g, bk, 0.05, 0.5, 0.6, s * 0.35, 0.25, 0, 0.01);
    k.rb(g, bk, 0.4, 0.06, 0.02, 0, 0.27, 0.305, 0.012);
    for (const s of [-1, 1]) { k.cyl(g, bk, 0.03, 0.03, 0.02, s * 0.3, 0.4, 0.305, 14).rotation.x = Math.PI / 2; }
  };
  THEMED.gm_kettlebell = (k, g, a) => {
    const gr = k.M(0x3a3f4a, 0.5, 0.3);
    k.rb(g, gr, 1.0, 0.04, 0.35, 0, 0.02, 0, 0.012);
    for (let i = 0; i < 3; i++) {
      const x = -0.3 + i * 0.3, r = 0.1 + i * 0.02, m = i === 1 ? k.M(a, 0.4, 0.2) : k.M(BKC, 0.4, 0.3);
      k.sph(g, m, r, x, 0.06 + r, 0, 24, 18); k.torus(g, m, 0.058, 0.014, x, 0.06 + r * 2 - 0.02 + 0.07, 0, false);
      k.cyl(g, k.M(0xd9d9d9, 0.4, 0.4), r * 0.35, r * 0.35, 0.004, x, 0.06 + r * 0.5, r * 0.95, 16).rotation.x = Math.PI / 2;
    }
  };
  THEMED.gm_karung = (k, g, a) => {
    const bk = k.black(), ch = k.chrome(), m = k.M(a, 0.6, 0.1), st = k.M(0x2a2c33, 0.7);
    k.lathe(g, bk, [[0, 0], [0.25, 0], [0.25, 0.04], [0.04, 0.065], [0, 0.065]], 0, 0, 0, 28);
    k.cyl(g, ch, 0.02, 0.02, 2.1, 0, 1.05, -0.2, 14); k.rb(g, ch, 0.05, 0.05, 0.4, 0, 2.08, -0.05, 0.012);
    k.lathe(g, m, [[0, 0], [0.19, 0], [0.205, 0.04], [0.2, 0.96], [0.19, 1.0], [0, 1.0]], 0, 0.7, 0.15, 32);
    for (const y of [0.85, 1.35]) k.torus(g, st, 0.205, 0.008, 0, y, 0.15, true);
    for (const a2 of [0.6, 2.7, 4.8]) k.tube(g, ch, [[Math.sin(a2) * 0.18, 1.69, 0.15 + Math.cos(a2) * 0.18], [0, 1.95, 0.15]], 0.006);
    k.rb(g, ch, 0.06, 0.04, 0.06, 0, 1.96, 0.15, 0.01);
  };
  THEMED.gm_handuk = (k, g, a) => {
    const ch = k.chrome();
    for (const s of [-1, 1]) { k.cyl(g, ch, 0.02, 0.02, 1.3, s * 0.4, 0.65, 0, 12); k.cyl(g, ch, 0.06, 0.06, 0.03, s * 0.4, 0.015, 0, 20); k.sph(g, ch, 0.03, s * 0.4, 1.3, 0, 10, 8); }
    for (const y of [0.6, 0.9, 1.2]) k.cyl(g, ch, 0.013, 0.013, 0.85, 0, y, 0, 10).rotation.z = Math.PI / 2;
    [[0.92, WHC], [1.22, a], [0.62, 0x93c5fd]].forEach(([y, c]) => { const t = k.soft(g, fabricM(k, c, 0.97), 0.6, 0.012, 0.2, 0, y + 0.014, 0, 0.005, 0.006); k.rb(g, fabricM(k, c, 0.97), 0.6, 0.18, 0.008, 0, y - 0.09, 0.105, 0.004); });
  };
  THEMED.gm_cermin = (k, g) => {
    const fr = k.M(0x3a3f4a, 0.4, 0.4), gl = k.M(0xcfe4f0, 0.04, 0.9);
    k.rb(g, fr, 1.6, 0.05, 0.05, 0, 1.97, 0, 0.012); k.rb(g, fr, 1.6, 0.05, 0.05, 0, 0.05, 0, 0.012);
    for (const s of [-1, 1]) k.rb(g, fr, 0.05, 1.95, 0.05, s * 0.775, 1.0, 0, 0.012);
    k.rb(g, gl, 1.5, 1.8, 0.015, 0, 1.0, 0.02, 0.003);
    for (const s of [-1, 1]) k.rb(g, fr, 0.12, 0.05, 0.4, s * 0.6, 0.025, 0.1, 0.015);
  };
  THEMED.gm_dispenser = (k, g) => {
    const wh = k.M(WHC, 0.35, 0.1), ch = k.chrome();
    k.rb(g, wh, 0.34, 0.95, 0.34, 0, 0.48, 0, 0.03); k.rb(g, ch, 0.36, 0.04, 0.36, 0, 0.97, 0, 0.012);
    k.rb(g, k.M(0x2a2c33, 0.3, 0.4), 0.28, 0.14, 0.02, 0, 0.62, 0.17, 0.006);
    k.lathe(g, k.M(0x93c5fd, 0.08, 0.1, { transparent: true, opacity: 0.55 }), [[0.0, 0], [0.13, 0], [0.14, 0.05], [0.15, 0.3], [0.1, 0.38], [0.05, 0.42], [0.04, 0.44], [0, 0.44]], 0, 0.99, 0, 32);
    k.cyl(g, k.M(0x1e3a8a, 0.4), 0.045, 0.045, 0.04, 0, 1.44, 0, 16);
    for (const [x, c] of [[-0.055, 0x3b82f6], [0.055, 0xef4444]]) { k.rb(g, k.M(c, 0.4), 0.07, 0.04, 0.06, x, 0.75, 0.19, 0.012); k.rb(g, ch, 0.02, 0.03, 0.04, x, 0.72, 0.2, 0.006); }
    k.rb(g, ch, 0.24, 0.02, 0.12, 0, 0.52, 0.19, 0.006); k.rb(g, k.M(0x2a2c33, 0.4), 0.24, 0.012, 0.1, 0, 0.53, 0.19, 0.003);
  };
  THEMED.gm_loker = (k, g) => {
    const b = k.M(0x475569, 0.4, 0.45), d = k.M(0x64748b, 0.35, 0.5), ch = k.chrome();
    k.rb(g, b, 0.9, 1.8, 0.45, 0, 0.9, 0, 0.02); k.rb(g, b, 0.94, 0.05, 0.47, 0, 1.82, 0, 0.012); k.rb(g, k.black(), 0.92, 0.06, 0.47, 0, 0.03, 0, 0.01);
    for (let i = 0; i < 3; i++) {
      const x = -0.3 + i * 0.3; k.rb(g, d, 0.27, 1.62, 0.02, x, 0.92, 0.235, 0.008);
      for (let j = 0; j < 5; j++) k.rb(g, k.M(0x111827, 0.6), 0.2, 0.012, 0.004, x, 1.5 + j * 0.03 - 0.02, 0.247, 0.001);
      k.rb(g, ch, 0.03, 0.15, 0.02, x + 0.09, 1.0, 0.255, 0.008); k.rb(g, k.M(0xf5efdc, 0.8), 0.09, 0.05, 0.004, x, 1.2, 0.247, 0.001);
      k.cyl(g, ch, 0.014, 0.014, 0.01, x + 0.09, 0.88, 0.25, 12).rotation.x = Math.PI / 2;
    }
  };
  THEMED.gm_dayung = (k, g, a) => {
    const mt = k.M(0x9aa3ae, 0.3, 0.7), bk = k.black(), ch = k.chrome();
    k.rb(g, mt, 0.3, 0.05, 1.9, 0, 0.3, 0, 0.012);
    for (const z of [-0.7, 0.7]) { k.rb(g, bk, 0.08, 0.3, 0.08, 0, 0.15, z, 0.015); k.rb(g, bk, 0.5, 0.03, 0.08, 0, 0.015, z, 0.01); }
    k.soft(g, bk, 0.3, 0.07, 0.3, 0, 0.37, 0.25, 0.03, 0.015); k.rb(g, ch, 0.2, 0.03, 0.2, 0, 0.33, 0.25, 0.008);
    const fw = k.cyl(g, k.M(a, 0.3, 0.3), 0.25, 0.25, 0.14, 0, 0.55, -0.85, 36); fw.rotation.z = Math.PI / 2;
    k.rb(g, bk, 0.5, 0.35, 0.08, 0, 0.5, -0.92, 0.02); k.rb(g, k.M(0x0f766e, 0.1, 0.2, { emissive: 0x0f766e, emissiveIntensity: 0.7 }), 0.14, 0.08, 0.01, 0, 0.78, -0.95, 0.004);
    k.tube(g, ch, [[0, 0.52, -0.85], [0.05, 0.45, -0.3], [0.02, 0.45, 0.1]], 0.008); k.rb(g, bk, 0.3, 0.025, 0.025, 0.02, 0.45, 0.1, 0.01);
    for (const s of [-1, 1]) k.rb(g, bk, 0.07, 0.03, 0.2, s * 0.12, 0.34, 0.4, 0.012);
  };
  THEMED.gm_bola = (k, g, a) => {
    const m = k.M(a, 0.42, 0.05);
    k.sph(g, m, 0.35, 0, 0.35, 0, 40, 28).scale.y = 1;
    k.cyl(g, k.M(0xffffff, 0.4), 0.015, 0.015, 0.012, 0, 0.7, 0, 10);
    for (const a2 of [0, 1.05, 2.1]) k.torus(g, k.M(0xffffff, 0.5, 0, { transparent: true, opacity: 0.18 }), 0.345, 0.003, 0, 0.35, 0, false).rotation.y = a2;
  };

  /* ---------- 190 varian (furnvar.js): satu model HD parametrik per kategori, gaya sama dengan model bawaan.
     Ukuran, tinggi dudukan, dan permukaan meja mengikuti parameter varian supaya sama dengan versi kartun. ---------- */
  const furnVar = () => (typeof window !== 'undefined' && window.DDFurnVar) || (typeof require === 'function' ? require('./furnvar.js') : null);
  const NATURAL = new Set([0xb98a5a, 0x5b3a26, 0xd8b98a, 0x8a3b2e, 0x9a6b3f, 0xcfc4ad]);
  const shade = (T, c, f) => new T.Color(c).multiplyScalar(f).getHex();
  // kayu alami berserat, warna lain dicat semi-kilap
  const finish = (k, c, rough = 0.4) => (NATURAL.has(c) ? k.wood(c, rough) : k.M(c, 0.34, 0.08));
  // muka laci/pintu: papan, bingkai tipis, dan bidang tengah
  const panel = (k, g, c, w, h, x, y, z) => {
    const m = finish(k, c), edge = k.M(shade(k.T, c, 0.72), 0.5);
    k.rb(g, m, w, h, 0.02, x, y, z, 0.008);
    for (const q of [-1, 1]) { k.rb(g, edge, w - 0.07, 0.01, 0.006, x, y + q * Math.max(0.012, h / 2 - 0.028), z + 0.011, 0.003); k.rb(g, edge, 0.01, Math.max(0.02, h - 0.056), 0.006, x + q * (w / 2 - 0.035), y, z + 0.011, 0.003); }
  };
  // buku pajangan dengan pita emas di punggungnya
  const miniBooks = (k, g, x, y, z, d, n, h = 0.2) => {
    let cx = x;
    for (let i = 0; i < n; i++) {
      const t = 0.03 + (i % 3) * 0.007, bh = h - (i % 3) * 0.02;
      k.rb(g, k.M(BCOL[(i * 5 + Math.round(y * 7)) % BCOL.length], 0.7), t, bh, d, cx + t / 2, y + bh / 2, z, 0.005);
      k.rb(g, k.brass(), t * 0.8, 0.012, 0.004, cx + t / 2, y + bh * 0.72, z + d / 2, 0.001);
      cx += t + 0.004;
    }
  };
  // gerumbul daun: inti gelap lalu daun menyebar ke segala arah
  const foliage3 = (k, g, mats, x, y, z, R, n) => {
    const T = k.T, up = new T.Vector3(0, 1, 0);
    k.sph(g, k.M(0x1c5c34, 0.9), R * 0.62, x, y, z, 24, 18);
    for (let i = 0; i < n; i++) {
      const v = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - v * v), a = i * 2.39996;
      const dir = new T.Vector3(Math.cos(a) * q, v, Math.sin(a) * q), s = R * 0.58;
      const o = k.leaf(g, mats[i % mats.length], R * 0.46, R * 0.28, x + dir.x * s, y + dir.y * s, z + dir.z * s, 0, 0);
      o.quaternion.setFromUnitVectors(up, dir); o.rotateY(a * 3);
    }
  };

  const VARIANT = {
    meja(k, g, p) {
      const { w, d, h: H } = p, t = 0.06, lh = H - t, x0 = w / 2 - 0.08, z0 = d / 2 - 0.08, br = k.brass(), ch = k.chrome();
      const lg = p.metal ? k.M(p.leg, 0.3, 0.75) : finish(k, p.leg, 0.45), dark = k.M(shade(k.T, p.leg, 0.65), 0.45, p.metal ? 0.6 : 0.05);
      if (p.glass) {
        const gl = k.M(p.top, 0.04, 0.25, { transparent: true, opacity: 0.45 });
        k.rb(g, gl, w, 0.024, d, 0, H - 0.012, 0, 0.01);
        for (const s of [-1, 1]) { k.rb(g, ch, w - 0.1, 0.03, 0.03, 0, H - 0.042, s * z0, 0.01); k.rb(g, ch, 0.03, 0.03, d - 0.1, s * x0, H - 0.042, 0, 0.01); for (const b of [-1, 1]) k.cyl(g, ch, 0.025, 0.025, 0.006, s * x0, H - 0.026, b * z0, 16); }
      } else if (p.shape === 'round') {
        const r = w / 2, top = finish(k, p.top, 0.34);
        k.lathe(g, top, [[0, 0], [r - 0.03, 0], [r - 0.008, 0.012], [r, 0.032], [r - 0.006, 0.052], [r - 0.018, t], [0, t]], 0, H - t, 0, 56);
        k.torus(g, br, r - 0.004, 0.004, 0, H - t / 2, 0, true);
      } else {
        const top = finish(k, p.top, 0.34), under = finish(k, shade(k.T, p.top, 0.75));
        k.rb(g, top, w, t, d, 0, H - t / 2, 0, 0.022);
        for (const s of [-1, 1]) { k.rb(g, under, w - 0.18, 0.05, 0.025, 0, lh - 0.025, s * (z0 - 0.01)); k.rb(g, under, 0.025, 0.05, d - 0.18, s * (x0 - 0.01), lh - 0.025, 0); }
        k.cyl(g, k.black(), 0.035, 0.035, 0.008, w / 2 - 0.16, H + 0.001, -d / 2 + 0.1, 20); k.torus(g, ch, 0.035, 0.004, w / 2 - 0.16, H + 0.005, -d / 2 + 0.1, true);
      }
      const post = (x, z) => {
        if (p.metal || !NATURAL.has(p.leg)) { k.cyl(g, lg, 0.032, 0.024, lh - 0.02, x, lh / 2 + 0.01, z, 20); k.cyl(g, ch, 0.03, 0.034, 0.02, x, 0.01, z, 20); k.cyl(g, dark, 0.042, 0.042, 0.012, x, lh - 0.006, z, 20); }
        else k.leg(g, lg, x, z, lh, 0.045);
      };
      if (p.base === 'leg') for (const a of [-1, 1]) for (const b of [-1, 1]) post(a * x0, b * z0);
      else if (p.base === 'panel') {
        for (const a of [-1, 1]) {
          const x = a * (w / 2 - 0.06);
          k.rb(g, lg, 0.05, lh - 0.015, d - 0.1, x, lh / 2 + 0.0075, 0, 0.012);
          k.rb(g, dark, 0.008, lh * 0.66, d - 0.24, x + a * 0.027, lh / 2, 0, 0.003);
          for (const b of [-1, 1]) k.cyl(g, k.black(), 0.018, 0.022, 0.015, x, 0.0075, b * (d / 2 - 0.1), 12);
        }
        const mh = Math.min(0.3, lh * 0.5);
        k.rb(g, lg, w - 0.2, mh, 0.025, 0, lh - mh / 2, -d / 2 + 0.08, 0.008); k.rb(g, dark, w - 0.34, 0.012, 0.006, 0, lh - mh / 2, -d / 2 + 0.096, 0.002);
      } else if (p.base === 'ped') {
        const pw = w * 0.3, px = w / 2 - w * 0.15 - 0.04;
        k.rb(g, lg, pw, lh - 0.05, d - 0.12, px, (lh - 0.05) / 2 + 0.05, -0.01, 0.014); k.rb(g, dark, pw - 0.04, 0.05, d - 0.18, px, 0.025, -0.02, 0.008);
        const dh = (lh - 0.1) / 3;
        for (let i = 0; i < 3; i++) { const y = 0.075 + dh * (i + 0.5); panel(k, g, p.leg, pw - 0.04, dh - 0.02, px, y, d / 2 - 0.062); k.handle(g, br, px, y, d / 2 - 0.05, Math.min(0.14, pw * 0.5)); }
        for (const b of [-1, 1]) post(-x0, b * z0);
        k.rb(g, dark, w - pw - 0.2, 0.18, 0.02, px - pw / 2 - (w - pw - 0.2) / 2, lh - 0.14, -d / 2 + 0.07, 0.006);
      } else if (p.base === 'col') {
        const br2 = Math.min(w, d) * 0.3;
        k.lathe(g, lg, [[0, 0], [br2, 0], [br2, 0.018], [br2 * 0.6, 0.035], [0.08, 0.06], [0.045, 0.12], [0.04, lh * 0.5], [0.055, lh * 0.56], [0.04, lh * 0.62], [0.042, lh - 0.08], [0.11, lh], [0, lh]], 0, 0, 0, 40);
        k.torus(g, br, br2 - 0.012, 0.004, 0, 0.019, 0, true);
      } else if (p.base === 'x') {
        for (const a of [-1, 1]) {
          const x = a * (w / 2 - 0.15);
          for (const b of [-1, 1]) { k.tube(g, lg, [[x + b * 0.014, 0.03, -b * d * 0.38], [x + b * 0.014, lh / 2, 0], [x + b * 0.014, lh - 0.02, b * d * 0.38]], 0.028); k.rb(g, k.black(), 0.07, 0.03, 0.08, x + b * 0.014, 0.015, -b * d * 0.38, 0.008); }
          k.rb(g, dark, 0.07, 0.03, d * 0.82, x, lh - 0.015, 0, 0.008); k.cyl(g, br, 0.018, 0.018, 0.07, x, lh / 2, 0, 16).rotation.z = Math.PI / 2;
        }
        k.cyl(g, lg, 0.022, 0.022, w - 0.3, 0, 0.25, 0, 16).rotation.z = Math.PI / 2;
      } else if (p.base === 'u') {
        for (const a of [-1, 1]) {
          const x = a * (w / 2 - 0.1), z = d / 2 - 0.08;
          k.rb(g, lg, 0.055, 0.045, d - 0.06, x, 0.028, 0, 0.018);
          for (const b of [-1, 1]) k.rb(g, lg, 0.05, lh - 0.04, 0.05, x, lh / 2 + 0.005, b * z, 0.016);
          k.rb(g, dark, 0.06, 0.04, d - 0.1, x, lh - 0.02, 0, 0.012);
        }
        k.rb(g, dark, w - 0.25, 0.08, 0.025, 0, lh - 0.2, -d / 2 + 0.08, 0.008);
      }
      if (p.mon) {
        const dk = k.M(0x1d2027, 0.4, 0.35), x = -w * 0.2, z = -d * 0.2;
        k.rb(g, dk, 0.55, 0.34, 0.03, x, H + 0.3, z, 0.012);
        k.rb(g, k.M(0x0f2a43, 0.12, 0.2, { emissive: 0x1d4ed8, emissiveIntensity: 0.35 }), 0.52, 0.3, 0.004, x, H + 0.307, z + 0.017, 0.001);
        for (let i = 0; i < 6; i++) k.rb(g, k.M([0x7dd3fc, 0xfacc15, 0x86efac][i % 3], 0.6, 0, { emissive: [0x7dd3fc, 0xfacc15, 0x86efac][i % 3], emissiveIntensity: 0.8 }), 0.09 + (i % 3) * 0.06, 0.008, 0.002, x - 0.21 + (0.09 + (i % 3) * 0.06) / 2 + (i % 2) * 0.03, H + 0.41 - i * 0.035, z + 0.021, 0.001);
        k.rb(g, dk, 0.05, 0.15, 0.025, x, H + 0.09, z - 0.015, 0.008); k.rb(g, dk, 0.18, 0.012, 0.13, x, H + 0.006, z, 0.005);
        const kz = d * 0.12;
        k.rb(g, dk, 0.42, 0.018, 0.14, x, H + 0.009, kz, 0.006);
        for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) k.rb(g, k.M(0xd1d5db, 0.5), 0.026, 0.006, 0.024, x - 0.176 + i * 0.032, H + 0.02, kz - 0.046 + j * 0.031, 0.002);
        k.sph(g, dk, 0.032, x + 0.31, H + 0.014, kz).scale.set(0.8, 0.45, 1.2);
      }
    },
    kopi(k, g, p) {
      VARIANT.meja(k, g, p);
      const { w, d, h: H } = p;
      if (p.base === 'leg' && H >= 0.4) {
        const m = finish(k, p.glass ? 0xb98a5a : p.top);
        k.rb(g, m, w - 0.2, 0.025, d - 0.18, 0, 0.14, 0, 0.01);
        miniBooks(k, g, -w * 0.3, 0.153, 0, d * 0.4, 3, 0.07);
      }
    },
    kursi(k, g, p, c) {
      const s = p.s, e = s / 2, sh = p.stool || 0.46, lh = sh - 0.035, col = c || p.top;
      const wooden = NATURAL.has(col), leatherLook = col === 0x1c1c22;
      const body = wooden ? k.wood(col, 0.42) : leatherLook ? k.M(col, 0.36, 0.1) : k.M(col, 0.92, 0);
      const pip = k.M(shade(k.T, col, 0.6), 0.8), metal = p.leg === 0x23262f || p.leg === 0x8a8f99;
      const lg = metal ? k.M(p.leg, 0.3, 0.75) : finish(k, p.leg, 0.45), ch = k.chrome();
      const cushion = wooden ? k.M(0xd8c3a5, 0.95) : body;
      if (p.round) {
        k.lathe(g, lg, [[0, 0], [e * 0.88, 0], [e * 0.9, 0.025], [0, 0.025]], 0, sh - 0.035, 0, 40);
        k.lathe(g, cushion, [[0, 0], [e - 0.015, 0], [e, 0.018], [e - 0.01, 0.038], [e * 0.6, 0.048], [0, 0.046]], 0, sh - 0.013, 0, 40);
        k.torus(g, pip, e - 0.006, 0.005, 0, sh + 0.012, 0, true);
      } else {
        k.rb(g, wooden ? body : lg, s, 0.035, s, 0, sh - 0.018, 0, 0.012);
        k.soft(g, cushion, s - 0.04, 0.034, s - 0.04, 0, sh + 0.014, 0, 0.016, 0.006);
        k.tube(g, pip, [[-e + 0.05, sh + 0.026, e - 0.022], [0, sh + 0.03, e - 0.018], [e - 0.05, sh + 0.026, e - 0.022]], 0.004);
      }
      const q = e - 0.04;
      if (p.legs === 'four') {
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          if (metal) { k.cyl(g, lg, 0.024, 0.017, lh, a * q, lh / 2, b * q, 16); k.cyl(g, ch, 0.019, 0.021, 0.014, a * q, 0.007, b * q, 16); }
          else k.leg(g, lg, a * q, b * q, lh, 0.032);
        }
        const y = p.stool ? 0.26 : 0.16;
        for (const a of [-1, 1]) k.cyl(g, lg, 0.011, 0.011, q * 2, a * q, y, 0, 10).rotation.x = Math.PI / 2;
        k.cyl(g, p.stool ? ch : lg, 0.012, 0.012, q * 2, 0, y, q, 10).rotation.z = Math.PI / 2;
      } else if (p.legs === 'cyl') {
        for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78, sn = Math.sin(a), cs = Math.cos(a); k.tube(g, lg, [[sn * e * 0.76, 0.02, cs * e * 0.76], [sn * e * 0.68, lh * 0.5, cs * e * 0.68], [sn * e * 0.6, lh, cs * e * 0.6]], 0.022); k.sph(g, k.black(), 0.022, sn * e * 0.76, 0.022, cs * e * 0.76, 12, 8); }
        k.torus(g, k.brass(), e * 0.65, 0.01, 0, 0.16, 0, true);
      } else if (p.legs === 'sled') {
        for (const a of [-1, 1]) {
          const x = a * q;
          k.tube(g, lg, [[x, 0.02, e], [x, 0.02, -e]], 0.019);
          for (const b of [-1, 1]) k.tube(g, lg, [[x, 0.02, b * (q + 0.02)], [x, lh * 0.5, b * q], [x, lh, b * q]], 0.019);
        }
        k.cyl(g, lg, 0.012, 0.012, q * 2, 0, lh * 0.35, -q, 10).rotation.z = Math.PI / 2;
      } else {
        k.lathe(g, ch, [[0, 0], [0.22, 0], [0.22, 0.012], [0.14, 0.028], [0.05, 0.05], [0.036, 0.1], [0.036, lh - 0.06], [0.1, lh], [0, lh]], 0, 0, 0, 40);
        k.cyl(g, lg, 0.05, 0.055, lh * 0.35, 0, lh * 0.3, 0, 24);
      }
      const bz = -(e - 0.03);
      if (p.back === 'high' || p.back === 'low') {
        const top = p.back === 'high' ? sh + 0.55 : sh + 0.24;
        const frame = wooden ? body : lg;
        for (const a of [-1, 1]) k.tube(g, frame, [[a * (e - 0.035), sh, bz + 0.01], [a * (e - 0.032), (sh + top) / 2, bz], [a * (e - 0.03), top - 0.03, bz - 0.008]], 0.019);
        if (wooden) {
          k.tube(g, body, [[-e + 0.02, top - 0.04, bz - 0.005], [0, top - 0.025, bz + 0.006], [e - 0.02, top - 0.04, bz - 0.005]], 0.028);
          if (p.back === 'high') { for (const x of [-0.1, 0, 0.1]) k.rb(g, body, 0.05, top - sh - 0.16, 0.018, x * (s / 0.46), (sh + top) / 2 + 0.01, bz, 0.007); k.rb(g, body, s - 0.06, 0.035, 0.022, 0, sh + 0.13, bz, 0.008); }
          else k.rb(g, body, s - 0.06, 0.1, 0.022, 0, sh + 0.13, bz, 0.01);
        } else {
          const h = p.back === 'high' ? 0.4 : 0.18;
          k.soft(g, body, s - 0.02, h, 0.045, 0, top - h / 2, bz + 0.004, 0.022, 0.008);
          k.tube(g, pip, [[-e + 0.04, top - 0.012, bz + 0.028], [0, top - 0.004, bz + 0.032], [e - 0.04, top - 0.012, bz + 0.028]], 0.004);
        }
      } else if (p.back === 'wing') {
        k.soft(g, body, s - 0.02, 0.58, 0.075, 0, sh + 0.33, bz, 0.035, 0.012);
        for (const a of [-1, 1]) k.soft(g, body, 0.065, 0.36, 0.09, a * (e - 0.032), sh + 0.22, bz + 0.05, 0.03, 0.006);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.sph(g, pip, 0.011, (i - 1) * s * 0.23, sh + 0.24 + j * 0.13, bz + 0.046, 10, 8);
      }
      if (p.arm) for (const a of [-1, 1]) {
        const x = a * (e + 0.02), am = wooden ? body : lg;
        k.rb(g, body, 0.058, 0.045, s * 0.8, x, sh + 0.2, 0, 0.02);
        k.tube(g, am, [[a * (e - 0.02), sh - 0.02, s * 0.3], [x, sh + 0.08, s * 0.31], [x, sh + 0.19, s * 0.3]], 0.018);
        k.tube(g, am, [[x, sh + 0.19, -s * 0.36], [a * (e - 0.03), sh + 0.19, bz]], 0.016);
      }
    },
    sofa(k, g, p, c) {
      const { w, d } = p, col = c || p.col, leatherLook = col === 0x6b3f25 || col === 0x1c1c22;
      const f = leatherLook ? k.M(col, 0.38, 0.08) : k.M(col, 0.96, 0), pip = k.M(shade(k.T, col, 0.62), 0.85);
      const wd = k.wood(0x8a6040, 0.45), ch = k.chrome();
      const base = p.low ? 0.1 : 0.16, sh = p.low ? 0.2 : 0.3, aw = p.arm === 'none' ? 0 : 0.2, inner = w - aw * 2;
      k.rb(g, f, inner, sh * 0.62, d - 0.1, 0, base + sh * 0.31, 0.02, 0.035);
      const n = Math.max(1, Math.round(inner / 0.68)), cw = inner / n;
      for (let i = 0; i < n; i++) {
        const x = -inner / 2 + cw * (i + 0.5);
        k.soft(g, f, cw - 0.008, sh * 0.45, d - 0.26, x, base + sh * 0.79, 0.08, 0.04, 0.018);
        k.tube(g, pip, [[x - cw / 2 + 0.05, base + sh - 0.015, d / 2 - 0.05], [x, base + sh - 0.004, d / 2 - 0.035], [x + cw / 2 - 0.05, base + sh - 0.015, d / 2 - 0.05]], 0.006);
      }
      const by = base + sh - 0.02, bw = (w - 0.06) / n;
      k.rb(g, f, w, p.back, 0.12, 0, by + p.back / 2, -d / 2 + 0.1, 0.05);
      for (let i = 0; i < n; i++) {
        const x = -(w - 0.06) / 2 + bw * (i + 0.5);
        k.soft(g, f, Math.min(bw, cw + 0.08) - 0.015, p.back - 0.07, 0.11, x, by + (p.back - 0.07) / 2 + 0.02, -d / 2 + 0.2, 0.05, 0.022);
        k.sph(g, pip, 0.016, x, by + p.back * 0.55, -d / 2 + 0.272, 12, 8);
      }
      if (p.arm === 'wood') for (const s of [-1, 1]) {
        const x = s * (w / 2 - aw / 2);
        k.rb(g, wd, aw, 0.04, d - 0.05, x, base + 0.28, 0, 0.018);
        for (const z of [-d / 2 + 0.06, d / 2 - 0.08]) k.rb(g, wd, 0.06, 0.28, 0.06, x, base + 0.13, z, 0.018);
        for (let i = 1; i < 4; i++) k.rb(g, wd, 0.025, 0.24, 0.04, x, base + 0.14, -d / 2 + 0.06 + ((d - 0.14) * i) / 4, 0.008);
        k.rb(g, wd, 0.05, 0.05, d - 0.1, x, base + 0.03, 0, 0.014);
      } else if (p.arm !== 'none') for (const s of [-1, 1]) {
        const x = s * (w / 2 - aw / 2), round = p.arm === 'round';
        k.rb(g, f, aw, round ? 0.5 : 0.5, d - 0.05, x, base + 0.25 + (round ? 0.02 : 0), 0, round ? 0.05 : 0.065);
        if (round) {
          k.cyl(g, f, aw / 2, aw / 2, d - 0.05, x, base + 0.52, 0, 32).rotation.x = Math.PI / 2;
          k.torus(g, pip, aw / 2 - 0.006, 0.007, x, base + 0.52, (d - 0.05) / 2 - 0.002); k.sph(g, pip, 0.02, x, base + 0.52, (d - 0.05) / 2, 12, 8);
        } else k.tube(g, pip, [[x, base + 0.48, -d / 2 + 0.06], [x, base + 0.503, 0], [x, base + 0.48, d / 2 - 0.06]], 0.006);
      }
      if (p.low) k.rb(g, k.M(shade(k.T, col, 0.4), 0.8), w - 0.08, 0.05, d - 0.12, 0, base - 0.025, 0, 0.012);
      else for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = sx * (w / 2 - 0.1), z = sz * (d / 2 - 0.1);
        if (p.legs === 'steel') { k.cyl(g, ch, 0.022, 0.018, base, x, base / 2, z, 16); k.cyl(g, ch, 0.032, 0.032, 0.012, x, 0.006, z, 16); }
        else k.leg(g, wd, x, z, base, 0.038);
      }
      if (p.cushions) for (const s of [-1, 1]) {
        const o = k.soft(g, k.M(s < 0 ? 0xfacc15 : 0xe9e4da, 0.97), 0.38, 0.36, 0.11, s * Math.max(0.2, w / 2 - aw - 0.3), base + sh + 0.21, -d / 2 + 0.33, 0.052, 0.035);
        o.rotation.set(-0.26, -s * 0.14, s * 0.06);
      }
    },
    kasur(k, g, p, c) {
      const { w, d } = p, col = c || p.col, fh = p.floor ? 0.1 : p.platform ? 0.22 : 0.3, lift = p.bunk ? 0.9 : 0;
      const fr = finish(k, p.frame), frD = finish(k, shade(k.T, p.frame, 0.75)), br = k.brass();
      const linen = k.M(0xf2efe8, 0.95), quilt = k.M(col, 0.94), fold = k.M(0xffffff, 0.95);
      if (p.floor) { k.rb(g, fr, w, fh, d, 0, fh / 2, 0, 0.025); for (let i = 1; i < 8; i++) k.rb(g, frD, w - 0.02, 0.006, 0.012, 0, fh, -d / 2 + (d * i) / 8, 0.002); }
      else if (p.platform) { k.rb(g, frD, w - 0.18, 0.09, d - 0.18, 0, 0.045, 0, 0.012); k.rb(g, fr, w, fh - 0.08, d, 0, 0.08 + (fh - 0.08) / 2, 0, 0.022); }
      else {
        k.rb(g, fr, w, fh - 0.1, d, 0, 0.1 + (fh - 0.1) / 2, 0, 0.028);
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.leg(g, frD, a * (w / 2 - 0.07), b * (d / 2 - 0.07), 0.11, 0.045);
        k.rb(g, frD, w - 0.14, 0.012, 0.008, 0, fh - 0.08, d / 2 + 0.001, 0.003);
      }
      const dressed = (base) => {
        const my = base + 0.11;
        k.soft(g, linen, w - 0.1, 0.21, d - 0.1, 0, my, 0.02, 0.07, 0.008);
        k.soft(g, quilt, w - 0.08, 0.09, d * 0.58, 0, my + 0.115, d * 0.2, 0.04, 0.022);
        k.soft(g, fold, w - 0.07, 0.055, 0.14, 0, my + 0.15, d * 0.2 - d * 0.29 + 0.05, 0.025, 0.01);
        for (let i = 1; i < 3; i++) k.rb(g, k.M(shade(k.T, col, 0.72), 0.9), w - 0.12, 0.004, 0.018, 0, my + 0.182, d * 0.2 - d * 0.1 + i * d * 0.12, 0.001);
        const n = w > 1.3 ? 2 : 1;
        for (let i = 0; i < n; i++) k.soft(g, fold, Math.min(0.6, (w - 0.2) / n), 0.11, 0.34, (i - (n - 1) / 2) * (w / (n + 0.2)), my + 0.17, -d / 2 + 0.3, 0.052, 0.035).rotation.x = -0.08;
      };
      dressed(fh + lift);
      if (p.bunk) {
        dressed(fh);
        for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a * (w / 2 - 0.04), z = b * (d / 2 - 0.04); k.rb(g, fr, 0.07, 1.58, 0.07, x, 0.79, z, 0.018); k.sph(g, frD, 0.04, x, 1.57, z, 16, 10); }
        k.rb(g, fr, w, 0.08, d, 0, 0.95, 0, 0.02);
        for (const y of [1.2, 1.38]) for (const a of [-1, 1]) k.rb(g, fr, 0.035, 0.05, d - 0.1, a * (w / 2 - 0.04), y, 0, 0.012);
        for (const y of [1.14, 1.22]) k.rb(g, fr, w * 0.6, 0.04, 0.035, -w * 0.18, y, d / 2 - 0.02, 0.012);
        for (const x of [w / 2 - 0.34, w / 2 - 0.08]) k.cyl(g, frD, 0.018, 0.018, 1.2, x, 0.62, d / 2 - 0.02, 14);
        for (let i = 0; i < 4; i++) k.cyl(g, fr, 0.014, 0.014, 0.26, w / 2 - 0.21, 0.24 + i * 0.25, d / 2 - 0.02, 12).rotation.z = Math.PI / 2;
      }
      if (p.head !== 'none') {
        const high = p.head === 'high', hh = (high ? 0.9 : 0.5) + lift * 0.4, hy = (high ? 0.55 : 0.35) + lift * 0.2, z = -d / 2;
        k.rb(g, fr, w, hh, 0.065, 0, hy, z, 0.025);
        k.rb(g, frD, w + 0.02, 0.06, 0.09, 0, hy + hh / 2 - 0.03, z, 0.028);
        const ph = high ? hh * 0.42 : hh * 0.34;
        k.soft(g, k.M(shade(k.T, col, high ? 0.85 : 1), 0.95), w - 0.18, ph, 0.04, 0, hy + hh / 2 - 0.09 - ph / 2, z + 0.04, 0.018, 0.008);
        if (high) for (let i = 0; i < Math.round(w * 4); i++) k.sph(g, br, 0.012, -w / 2 + 0.18 + ((w - 0.36) * i) / Math.max(1, Math.round(w * 4) - 1), hy + hh / 2 - 0.09 - ph / 2, z + 0.068, 10, 8);
      }
    },
    lemari(k, g, p) {
      const { w, h: H, d } = p, col = p.col, m = finish(k, col, 0.45), dk = finish(k, shade(k.T, col, 0.62)), br = k.brass(), ch = k.chrome();
      const pull = p.hand === 'knob' ? br : ch;
      const crown = () => { k.rb(g, dk, w, 0.035, d, 0, H - 0.052, 0, 0.012); k.rb(g, m, w, 0.035, d, 0, H - 0.0175, 0, 0.014); };
      const feet = () => { k.rb(g, dk, w - 0.04, 0.035, d - 0.06, 0, 0.068, -0.01, 0.01); for (const a of [-1, 1]) for (const b of [-1, 1]) bunFoot(k, g, dk, a * (w / 2 - 0.07), b * (d / 2 - 0.08), 0.055, 0.04); };
      // lemari berongga: dinding samping, belakang, alas, papan, dan isinya
      const hollow = (n) => {
        for (const a of [-1, 1]) k.rb(g, m, 0.045, H - 0.12, d, a * (w / 2 - 0.0225), H / 2, 0, 0.012);
        k.rb(g, finish(k, shade(k.T, col, 0.5)), w - 0.07, H - 0.12, 0.018, 0, H / 2, -d / 2 + 0.012, 0.004);
        const y0 = 0.085, step = (H - 0.155) / n;
        for (let i = 0; i < n; i++) {
          const y = y0 + step * i;
          if (i) k.rb(g, m, w - 0.08, 0.028, d - 0.05, 0, y, -0.005, 0.008);
          const top = y + 0.016, room = Math.min(0.24, step - 0.07);
          if (i % 2 === 0) { for (let j = 0; j < 3; j++) k.soft(g, fabricM(k, PAL[(i + j) % PAL.length]), Math.min(0.32, w * 0.4), 0.04, d * 0.6, -w * 0.18, top + 0.022 + j * 0.043, 0, 0.018, 0.004); miniBooks(k, g, w * 0.08, top, -0.03, d * 0.55, 4, room); }
          else {
            miniBooks(k, g, -w * 0.36, top, -0.03, d * 0.55, 5, room);
            k.lathe(g, k.M(0x2f6f8f, 0.22, 0.1), [[0, 0], [0.04, 0], [0.065, room * 0.35], [0.028, room * 0.65], [0.042, room * 0.85], [0, room * 0.85]], w * 0.24, top, 0, 24);
          }
        }
      };
      if (p.shelves) { hollow(p.shelves); crown(); feet(); return; }
      if (p.glass) hollow(4); else k.rb(g, m, w, H - 0.14, d, 0, (H - 0.14) / 2 + 0.075, 0, 0.012);
      crown(); feet();
      if (p.drawers) {
        const dh = (H - 0.17) / p.drawers;
        for (let i = 0; i < p.drawers; i++) {
          const y = 0.09 + dh * (i + 0.5);
          panel(k, g, col, w - 0.06, dh - 0.018, 0, y, d / 2 + 0.006);
          for (const x of w > 1 ? [-w * 0.22, w * 0.22] : [0]) k.handle(g, br, x, y, d / 2 + 0.014, 0.16);
          k.cyl(g, br, 0.011, 0.011, 0.006, 0, y + dh * 0.18, d / 2 + 0.018, 14).rotation.x = Math.PI / 2;
        }
        return;
      }
      const n = p.doors, dw = w / n, dh = H - 0.18, slide = p.hand === 'slide';
      if (slide) for (const y of [0.095, H - 0.085]) k.rb(g, ch, w - 0.03, 0.018, 0.035, 0, y, d / 2 + 0.008, 0.005);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + dw * (i + 0.5), z = d / 2 + (slide && i % 2 ? 0.003 : 0.014), dir = i % 2 ? -1 : 1, hx = x + dir * (dw / 2 - 0.09);
        if (p.glass) {
          const gl = k.M(0x9ad4ff, 0.05, 0.2, { transparent: true, opacity: 0.28 });
          k.rb(g, gl, dw - 0.08, dh - 0.1, 0.006, x, H / 2, z, 0.002);
          for (const q of [-1, 1]) { k.rb(g, m, 0.045, dh, 0.024, x + q * (dw / 2 - 0.032), H / 2, z, 0.008); k.rb(g, m, dw - 0.02, 0.045, 0.024, x, H / 2 + q * (dh / 2 - 0.022), z, 0.008); }
          k.rb(g, br, dw - 0.08, 0.008, 0.01, x, H / 2, z + 0.006, 0.002);
        } else {
          k.rb(g, m, dw - 0.018, dh, 0.022, x, H / 2, z, 0.008);
          const rows = H > 1.5 && !slide ? [[H / 2 + dh * 0.21, dh * 0.5], [H / 2 - dh * 0.28, dh * 0.34]] : [[H / 2, dh - 0.12]];
          if (dw > 0.24) for (const [y, ph] of rows) {
            for (const q of [-1, 1]) { k.rb(g, dk, dw - 0.13, 0.018, 0.01, x, y + q * ph / 2, z + 0.014, 0.004); k.rb(g, dk, 0.018, ph, 0.01, x + q * (dw / 2 - 0.074), y, z + 0.014, 0.004); }
          }
        }
        if (p.hand === 'bar') { k.cyl(g, pull, 0.011, 0.011, 0.24, hx, H / 2, z + 0.034, 14); for (const q of [-1, 1]) k.cyl(g, pull, 0.007, 0.007, 0.026, hx, H / 2 + q * 0.09, z + 0.021, 10).rotation.x = Math.PI / 2; }
        else if (p.hand === 'knob') { k.knob(g, br, hx, H / 2, z + 0.012, 0.019); k.cyl(g, br, 0.008, 0.008, 0.006, hx, H / 2 - 0.08, z + 0.016, 12).rotation.x = Math.PI / 2; }
        else { k.rb(g, ch, 0.035, 0.22, 0.008, hx, H / 2, z + 0.013, 0.003); k.rb(g, k.black(), 0.018, 0.19, 0.004, hx, H / 2, z + 0.018, 0.001); }
        if (i) k.rb(g, k.black(), 0.006, dh, 0.004, -w / 2 + dw * i, H / 2, d / 2 + 0.027, 0.001);
      }
    },
    rak(k, g, p) {
      const { w, h: H, d } = p, metal = !!p.metal, fr = metal ? k.M(p.col, 0.35, 0.7) : finish(k, p.col, 0.5), sh = finish(k, p.wood || p.col, 0.45);
      const dk = metal ? k.black() : finish(k, shade(k.T, p.col, 0.65)), br = k.brass();
      if (p.ladder) {
        for (const a of [-1, 1]) { const x = a * (w / 2 - 0.03), z = a > 0 ? -d / 2 + 0.05 : d / 2 - 0.05, o = k.rb(g, fr, 0.05, H, 0.05, x, H / 2, z, 0.018); o.rotation.x = a * 0.12; }
        for (let i = 0; i < p.shelves; i++) {
          const y = 0.1 + ((H - 0.2) * i) / (p.shelves - 1), dp = d * (1 - i * 0.12), z = d * i * 0.04;
          k.rb(g, sh, w - 0.04, 0.032, dp, 0, y, z, 0.012);
          for (const a of [-1, 1]) k.rb(g, dk, 0.02, 0.03, dp - 0.03, a * (w / 2 - 0.07), y - 0.028, z, 0.006);
          if (i < p.shelves - 1) {
            if (i % 2) miniBooks(k, g, -w * 0.3, y + 0.017, z, dp * 0.55, 4, 0.17);
            else { k.lathe(g, k.M(0xe9e6df, 0.25), [[0, 0], [0.045, 0], [0.06, 0.1], [0, 0.1]], w * 0.18, y + 0.016, z, 24); foliage3(k, g, [k.M(0x2fa35a, 0.6, 0, { side: k.T.DoubleSide })], w * 0.18, y + 0.165, z, 0.07, 18); }
          }
        }
        return;
      }
      if (metal) {
        for (const a of [-1, 1]) {
          const x = a * (w / 2 - 0.02);
          for (const b of [-1, 1]) { k.rb(g, fr, 0.035, H - 0.012, 0.035, x, H / 2 + 0.006, b * (d / 2 - 0.018), 0.008); k.cyl(g, br, 0.022, 0.022, 0.012, x, 0.006, b * (d / 2 - 0.018), 14); }
          for (let i = 0; i < p.shelves; i++) k.rb(g, fr, 0.025, 0.025, d - 0.05, x, (H * (i + 0.6)) / p.shelves, 0, 0.007);
        }
        for (const s of [-1, 1]) k.tube(g, fr, [[-w / 2 + 0.04, 0.12, -d / 2 + 0.015 * (s + 2)], [0, H / 2, -d / 2 + 0.015 * (s + 2)], [w / 2 - 0.04, H - 0.12, -d / 2 + 0.015 * (s + 2)]].map(([x, y, z]) => [x * s, y, z]), 0.008);
      } else {
        for (const a of [-1, 1]) { const x = a * (w / 2 - 0.02); k.rb(g, fr, 0.04, H - 0.02, d, x, H / 2 - 0.01, 0, 0.012); k.rb(g, dk, 0.012, H - 0.1, 0.012, x, H / 2, d / 2 - 0.004, 0.004); }
        const n = Math.max(3, Math.round(w / 0.16)), pw = (w - 0.08) / n;
        for (let i = 0; i < n; i++) k.rb(g, dk, pw - 0.004, H - 0.06, 0.014, -w / 2 + 0.04 + pw * (i + 0.5), H / 2, -d / 2 + 0.009, 0.004);
      }
      for (let i = 0; i <= p.shelves; i++) {
        const y = 0.02 + ((H - 0.04) * i) / p.shelves;
        k.rb(g, sh, w - (metal ? 0.02 : 0.04), 0.036, d - 0.004, 0, y, 0, 0.01);
      }
      if (!metal) k.rb(g, fr, w, 0.022, d, 0, H - 0.011, 0, 0.009);
      if (p.cube) for (let i = 1; i < p.cube; i++) k.rb(g, fr, 0.026, H - 0.04, d - 0.012, -w / 2 + (w * i) / p.cube, H / 2, 0, 0.008);
      for (let i = 0; i < Math.min(p.shelves, 4); i++) {
        const y = 0.038 + ((H - 0.04) * i) / p.shelves, room = (H - 0.04) / p.shelves - 0.07;
        miniBooks(k, g, -w / 2 + 0.12, y, 0, d * 0.6, 4, Math.min(0.2, room));
      }
    },
    karpet(k, g, p, c) {
      const T = k.T, { w, d } = p, col = new T.Color(c || 0x7c3aed);
      const dark = col.clone().multiplyScalar(0.55).getHex(), light = col.clone().lerp(new T.Color(0xffffff), 0.5).getHex();
      const weave = tex(T, 'pile', 128, 128, (x, tw, th) => {
        x.fillStyle = '#fff'; x.fillRect(0, 0, tw, th);
        for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(0,0,0,${0.05 + (i % 4) * 0.03})`; x.fillRect((i * 53) % tw, (i * 97 + (i >> 5)) % th, 2, 3); }
      });
      const M = (cl) => k.M(cl, 1, 0, weave ? { map: weave } : undefined);
      const flat = (o) => { o.castShadow = false; o.receiveShadow = true; return o; };
      const rect = (cl, a, b, top, x = 0, z = 0) => flat(k.rb(g, M(cl), a, 0.006, b, x, top - 0.003, z, 0.003));
      const disc = (cl, a, b, top, x = 0, z = 0) => { const o = flat(k.cyl(g, M(cl), 1, 1, 0.006, x, top - 0.003, z, 72)); o.scale.set(a / 2, 1, b / 2); return o; };
      const layer = p.round ? disc : rect;
      const ring = (cl, a, b, y) => { const o = flat(k.torus(g, M(cl), 1, 0.012 / (Math.min(a, b) / 2), 0, y, 0, true)); o.scale.set(a / 2, b / 2, Math.min(a, b) / 2); };
      const edge = (cl, a, b, y, t = 0.018) => { for (const s of [-1, 1]) { rect(cl, a, t, y, 0, s * (b - t) / 2); rect(cl, t, b - t * 2, y, s * (a - t) / 2, 0); } };
      const inset = Math.min(0.3, Math.min(w, d) * 0.15), fr = p.round ? 0 : 0.07;
      layer(col.getHex(), w - fr * 2, d, 0.012);
      if (p.round) ring(dark, w - 0.026, d - 0.026, 0.009);
      else {
        edge(dark, w - fr * 2, d, 0.0145);
        const n = Math.round(d / 0.035), fringe = M(0xeadfc8);
        for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const o = flat(k.cyl(g, fringe, 0.004, 0.006, fr, s * (w / 2 - fr / 2), 0.006, -d / 2 + (d * (i + 0.5)) / n, 6)); o.rotation.z = Math.PI / 2; o.rotation.y = ((i % 3) - 1) * 0.09; }
      }
      const iw = w - fr * 2;
      if (p.k === 'border' || p.k === 'double') {
        layer(dark, iw - inset * 2, d - inset * 2, 0.016);
        if (p.round) ring(light, w - inset * 2.4, d - inset * 2.4, 0.015);
        else {
          edge(light, iw - inset * 1.3, d - inset * 1.3, 0.0158, 0.022);
          for (const a of [-1, 1]) for (const b of [-1, 1]) flat(k.rb(g, M(0xf2c14e), 0.07, 0.004, 0.07, a * (iw / 2 - inset * 0.65), 0.017, b * (d / 2 - inset * 0.65), 0.001)).rotation.y = Math.PI / 4;
        }
      }
      if (p.k === 'double') { layer(light, iw - inset * 4, d - inset * 4, 0.02); if (!p.round) edge(dark, iw - inset * 4.6, d - inset * 4.6, 0.022, 0.025); }
      if (p.k === 'border') {
        const s = Math.min(w, d) * 0.22;
        flat(k.rb(g, M(light), s, 0.004, s, 0, 0.018, 0, 0.001)).rotation.y = Math.PI / 4;
        flat(k.rb(g, M(col.getHex()), s * 0.55, 0.004, s * 0.55, 0, 0.02, 0, 0.001)).rotation.y = Math.PI / 4;
      }
      if (p.k === 'plain') edge(light, iw - inset, d - inset, 0.0155, 0.014);
      if (p.k === 'stripes') {
        const n = p.wide ? 3 : 5;
        for (let i = 0; i < n; i++) { const z = -d / 2 + (d / n) * (i + 0.5); rect(i % 2 ? light : dark, iw - 0.04, d / (n * 2), 0.016, 0, z); for (const s of [-1, 1]) rect(0xf2efe8, iw - 0.04, 0.012, 0.018, 0, z + s * (d / (n * 4) + 0.018)); }
      }
      if (p.k === 'check') for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const x = -iw / 2 + (iw / 4) * (i + 0.5), z = -d / 2 + (d / 4) * (j + 0.5);
        if ((i + j) % 2) rect(dark, iw / 4 - 0.006, d / 4 - 0.006, 0.016, x, z);
        else flat(k.rb(g, M(light), 0.05, 0.004, 0.05, x, 0.015, z, 0.001)).rotation.y = Math.PI / 4;
      }
      if (p.k === 'dots') for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const r = Math.min(w, d) * 0.08, x = (i - 1) * w * 0.27, z = (j - 1) * d * 0.27;
        disc(dark, r * 2.5, r * 2.5, 0.015, x, z); disc(light, r * 2, r * 2, 0.018, x, z); disc(0xf2c14e, r * 0.6, r * 0.6, 0.02, x, z);
      }
    },
    tanaman(k, g, p) {
      const T = k.T, { r, kind } = p, sc = p.big ? 1.3 : 1, ph = 0.28 * sc, br = k.brass();
      const side = { side: T.DoubleSide }, greens = [0x1f8a4c, 0x2fa35a, 0x176b3f].map((c) => k.M(c, 0.55, 0.05, side));
      const pot = k.M(p.pot, 0.28, 0.06), soil = k.M(0x3b2a1c, 1), bark = k.M(0x6b4a30, 0.9), stem = k.M(0x4d6b2f, 0.8);
      k.lathe(g, pot, [[0, 0], [r * 0.66, 0], [r * 0.72, 0.018], [r * 0.76, 0.05], [r * 0.9, ph - 0.05], [r * 0.96, ph - 0.036], [r * 0.96, ph], [r * 0.87, ph], [r * 0.84, ph - 0.03], [0, ph - 0.03]], 0, 0, 0, 48);
      k.torus(g, br, r * 0.87, Math.min(0.008, r * 0.04), 0, ph * 0.72, 0, true);
      k.cyl(g, soil, r * 0.85, r * 0.85, 0.016, 0, ph - 0.022, 0, 36);
      for (let i = 0; i < 14; i++) k.sph(g, soil, r * 0.06 * (1 + (i % 3) * 0.3), Math.cos(i * 2.4) * r * (0.2 + (i % 5) * 0.14), ph - 0.014, Math.sin(i * 2.4) * r * (0.2 + (i % 5) * 0.14), 10, 8);
      // bilah meruncing dari pangkal; lean = kemiringan dari tegak
      const blade = (m, len, wid, x, y, z, yaw, lean) => k.leaf(g, m, len, wid, x, y, z, yaw, lean);
      const ring = (n, fn) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; fn(a, Math.sin(a), Math.cos(a), i); } };
      if (kind === 'bush') {
        foliage3(k, g, greens, 0, ph + r * 0.82, 0, r * 1.02, 90);
        foliage3(k, g, [greens[1]], 0.1, ph + r * 1.32, 0.05, r * 0.66, 44);
      } else if (kind === 'palm') {
        k.lathe(g, bark, [[0, 0], [0.055, 0], [0.042, 0.5], [0.036, 1.49], [0, 1.51]], 0, ph - 0.02, 0, 20);
        for (let i = 1; i < 14; i++) k.torus(g, k.M(0x8a6040, 0.9), 0.052 - i * 0.0012, 0.006, 0, ph + i * 0.1, 0, true);
        ring(8, (a, sn, cs, i) => {
          const up = (i % 2) * 0.08;
          const at = (t) => [sn * 0.62 * t, ph + 1.47 + Math.sin(t * Math.PI) * (0.24 + up) - t * t * 0.1, cs * 0.62 * t];
          k.tube(g, stem, [at(0), at(0.33), at(0.66), at(1)], 0.008);
          for (let j = 1; j < 9; j++) for (const s of [-1, 1]) { const [x, y, z] = at(j / 9.5); blade(greens[(i + j) % 3], 0.17 - Math.abs(j - 4) * 0.012, 0.045, x, y, z, a + s * 1.05, 1.72); }
        });
        for (let i = 0; i < 3; i++) k.sph(g, k.M(0x8a6a2f, 0.7), 0.04, Math.cos(i * 2.1) * 0.05, ph + 1.44, Math.sin(i * 2.1) * 0.05, 14, 10);
      } else if (kind === 'cactus') {
        const H = 0.7 * (p.tall ? 1.4 : 1), skin = k.M(0x2f8f4a, 0.72), rib = k.M(0x24703a, 0.75), spine2 = k.M(0xf2efe8, 0.6);
        const column = (x, y, rad, h) => {
          k.cyl(g, skin, rad * 0.94, rad, h, x, y + h / 2, 0, 28); k.sph(g, skin, rad * 0.94, x, y + h, 0, 28, 18);
          ring(10, (a, sn, cs) => { k.cyl(g, rib, rad * 0.09, rad * 0.09, h, x + sn * rad * 0.92, y + h / 2, cs * rad * 0.92, 8); for (let j = 1; j < h / 0.09; j++) k.sph(g, spine2, 0.006, x + sn * (rad + 0.008), y + j * 0.09, cs * (rad + 0.008), 6, 4); });
        };
        column(0, ph - 0.02, 0.11, H);
        for (const s of [-1, 1]) {
          const y = ph + H * (s > 0 ? 0.55 : 0.46);
          k.tube(g, skin, [[s * 0.08, y - 0.1, 0], [s * 0.15, y - 0.09, 0], [s * 0.165, y, 0]], 0.048);
          column(s * 0.165, y - 0.02, 0.045, 0.14);
        }
        ring(7, (a) => blade(k.M(0xf472b6, 0.6, 0, side), 0.06, 0.035, 0, ph + H + 0.09, 0, a, 1.15));
        k.sph(g, k.M(0xfacc15, 0.6), 0.018, 0, ph + H + 0.108, 0, 12, 8);
      } else if (kind === 'flower') {
        const H = 0.5 * (p.tall ? 1.4 : 1), pr = 0.1 * (p.tall ? 1.4 : 1), petal = k.M(p.petal, 0.55, 0, side), petal2 = k.M(shade(T, p.petal, 0.78), 0.55, 0, side);
        const head = (x, y, z, rr) => {
          const o = new T.Group(); o.position.set(x, y, z); o.rotation.x = 0.3; g.add(o);
          ring(12, (a, sn, cs, i) => k.leaf(o, i % 2 ? petal : petal2, rr, rr * 0.5, 0, (i % 2) * 0.005, 0, a, 1.35));
          k.sph(o, k.M(0x8a5a1e, 0.9), rr * 0.34, 0, rr * 0.08, 0, 20, 12).scale.y = 0.55;
          ring(9, (a, sn, cs) => k.sph(o, k.M(0xf59e0b, 0.7), rr * 0.06, sn * rr * 0.2, rr * 0.22, cs * rr * 0.2, 8, 6));
        };
        k.tube(g, stem, [[0, ph - 0.02, 0], [0.012, ph + H * 0.5, 0], [0, ph + H, 0]], 0.012);
        head(0, ph + H + 0.015, 0, pr);
        for (const s of [-1, 1]) { k.tube(g, stem, [[0, ph - 0.02, 0], [s * 0.05, ph + H * 0.28, 0.02], [s * 0.1, ph + H * (0.5 + s * 0.08), 0.02]], 0.007); head(s * 0.1, ph + H * (0.5 + s * 0.08), 0.02, pr * 0.6); }
        ring(8, (a, sn, cs, i) => blade(greens[i % 3], 0.2, 0.09, sn * 0.05, ph - 0.01, cs * 0.05, a, 0.75 + (i % 2) * 0.3));
      } else if (kind === 'bamboo') {
        const cane = k.M(0x7cb342, 0.45), node = k.M(0x5a8a2a, 0.6);
        [-0.1, 0, 0.1].forEach((x, i) => {
          const H = 1.0 + i * 0.25, z = (i - 1) * 0.08;
          k.cyl(g, cane, 0.022, 0.026, H, x, ph + H / 2 - 0.02, z, 18);
          for (let j = 1; j < H / 0.2; j++) k.torus(g, node, 0.026, 0.005, x, ph + j * 0.2, z, true);
          for (let j = 0; j < 9; j++) { const a = j * 2.4 + i; blade(greens[j % 3], 0.13, 0.035, x, ph + H - (j % 4) * 0.12, z, a, 0.55 + (j % 3) * 0.3); }
        });
      } else if (kind === 'bonsai') {
        k.tube(g, bark, [[0, ph - 0.03, 0], [-0.06, ph + 0.1, 0.02], [0.03, ph + 0.22, -0.01], [0, ph + 0.34, 0]], 0.038);
        k.tube(g, bark, [[0.01, ph + 0.18, 0], [0.1, ph + 0.27, 0.01], [0.17, ph + 0.33, 0.02]], 0.022);
        k.tube(g, bark, [[-0.03, ph + 0.12, 0.02], [-0.11, ph + 0.22, 0.03], [-0.13, ph + 0.28, 0.02]], 0.016);
        for (const [x, y, z, rr] of [[0, 0.43, 0, 0.17], [0.18, 0.36, 0.02, 0.12], [-0.12, 0.31, 0.02, 0.085]]) foliage3(k, g, greens, x, ph + y, z, rr, 55);
        for (let i = 0; i < 8; i++) k.sph(g, k.M(0x4d7a3a, 1), 0.025, Math.cos(i * 2.4) * r * 0.5, ph - 0.015, Math.sin(i * 2.4) * r * 0.5, 10, 8).scale.y = 0.5;
      } else if (kind === 'fern') {
        ring(11, (a, sn, cs, i) => {
          const len = 0.4 + (i % 3) * 0.04, at = (t) => [sn * len * t * 0.86, ph - 0.02 + Math.sin(t * 2.2) * (0.46 + (i % 2) * 0.12), cs * len * t * 0.86];
          k.tube(g, stem, [at(0), at(0.33), at(0.66), at(1)], 0.006);
          for (let j = 1; j < 8; j++) for (const s of [-1, 1]) { const [x, y, z] = at(j / 8); blade(greens[(i + j) % 3], 0.1 * (1 - j / 11), 0.036, x, y, z, a + s * 1.15, 1.35); }
        });
      } else if (kind === 'succulent') {
        const jade = [0x4f9f7a, 0x6bbf8f, 0x8fd0a8].map((c) => k.M(c, 0.5, 0.05, side));
        [[9, 0.1, 1.15], [7, 0.1, 0.72], [5, 0.11, 0.35]].forEach(([n, len, lean], j) => ring(n, (a, sn, cs) => {
          const o = blade(jade[j], len, 0.055, sn * 0.012, ph - 0.012 + j * 0.01, cs * 0.012, a + j * 0.4, lean); o.scale.z = 1.6;
        }));
        k.sph(g, k.M(0xe8a0b8, 0.6), 0.012, 0, ph + 0.11, 0, 10, 8);
      } else if (kind === 'pine') {
        k.cyl(g, bark, 0.035, 0.045, 0.3, 0, ph + 0.1, 0, 16);
        [[r * 1.1, 0.5, 0, greens[2]], [r * 0.85, 0.45, 0.35, greens[0]], [r * 0.6, 0.4, 0.7, greens[2]]].forEach(([rb2, ht, y, m], j) => {
          const geo = new T.ConeGeometry(rb2, ht, 44, 5), q = geo.attributes.position;
          for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)), jag = 1 + 0.09 * Math.sin(a * 13 + j) * (0.5 - q.getY(i) / ht); q.setXYZ(i, q.getX(i) * jag, q.getY(i) + 0.022 * Math.sin(a * 13) * (q.getY(i) < 0 ? 1 : 0), q.getZ(i) * jag); }
          geo.computeVertexNormals(); k.add(geo, m, 0, ph + y + ht / 2, 0, g);
          ring(14, (a, sn, cs) => blade(greens[1], 0.09, 0.04, sn * rb2 * 0.78, ph + y + 0.07, cs * rb2 * 0.78, a, 1.9));
        });
        k.sph(g, br, 0.022, 0, ph + 1.1, 0, 14, 10);
      } else if (kind === 'monstera') {
        const leafGeo = () => {
          const geo = new T.CircleGeometry(0.2, 48), q = geo.attributes.position;
          for (let i = 1; i < q.count; i++) {
            const x = q.getX(i), y = q.getY(i), a = Math.atan2(y, x), slit = Math.max(0, Math.sin(a * 9)) ** 6 * (y < 0.13 ? 0.42 : 0), tip = 1 + 0.14 * Math.max(0, Math.sin(a)) ** 8;
            q.setXYZ(i, x * (1 - slit) * 0.92, y * (1 - slit) * tip, -(x * x) * 0.7);
          }
          geo.computeVertexNormals(); return geo;
        };
        ring(7, (a, sn, cs, i) => {
          const y = ph + 0.4 + (i % 3) * 0.15, m = greens[i % 3];
          const o = k.add(leafGeo(), m, sn * 0.23, y, cs * 0.23, g); o.rotation.order = 'YXZ'; o.rotation.set(-0.45, a, 0);
          k.tube(g, stem, [[sn * 0.02, ph - 0.02, cs * 0.02], [sn * 0.08, (ph + y) / 2 + 0.06, cs * 0.08], [sn * 0.22, y - 0.03, cs * 0.22]], 0.012);
          const rib = k.cyl(g, stem, 0.002, 0.007, 0.3, sn * 0.232, y, cs * 0.232, 8); rib.rotation.order = 'YXZ'; rib.rotation.set(-0.45, a, 0);
        });
      } else if (kind === 'snake') {
        const edgeM = k.M(0xc9c04a, 0.6, 0, side);
        ring(9, (a, sn, cs, i) => {
          const len = 0.8 + (i % 3) * 0.14, rr = 0.03 + (i % 3) * 0.03, lean = (i % 3) * 0.03;
          blade(edgeM, len, 0.105, sn * rr, ph - 0.03, cs * rr, a, lean).scale.z = 0.15;
          blade(greens[i % 3], len * 0.965, 0.078, sn * (rr + 0.005), ph - 0.028, cs * (rr + 0.005), a, lean).scale.z = 0.15;
        });
      } else if (kind === 'tree') {
        k.lathe(g, bark, [[0, 0], [0.09, 0], [0.062, 0.08], [0.05, 0.5], [0.044, 0.9], [0, 0.92]], 0, ph - 0.02, 0, 20);
        for (const [x, y, z] of [[0.14, 1.2, 0.06], [-0.18, 0.98, -0.1]]) k.tube(g, bark, [[0, ph + 0.6, 0], [x * 0.5, ph + y - 0.22, z * 0.5], [x, ph + y, z]], 0.024);
        foliage3(k, g, greens, 0, ph + 1.07, 0, r * 1.05, 100);
        foliage3(k, g, greens, 0.1, ph + 1.35, 0.05, r * 0.72, 55);
        foliage3(k, g, greens, -0.2, ph + 0.96, -0.1, r * 0.58, 40);
      } else {
        const tan = k.M(0xc9b45a, 0.7, 0, side);
        for (let i = 0; i < 54; i++) { const a = i * 2.39996, rr = (i % 7) * 0.014, lean = 0.04 + (i % 7) * 0.035; blade(i % 5 ? greens[i % 3] : tan, 0.44 + (i % 4) * 0.045, 0.02, Math.cos(a) * rr, ph - 0.025, Math.sin(a) * rr, Math.PI / 2 - a, lean).scale.z = 0.4; }
        for (let i = 0; i < 7; i++) { const a = i * 0.9, x = Math.cos(a) * 0.09, z = Math.sin(a) * 0.09; k.tube(g, tan, [[0, ph, 0], [x * 0.5, ph + 0.28, z * 0.5], [x, ph + 0.5, z]], 0.003); k.sph(g, tan, 0.016, x, ph + 0.52, z, 8, 6).scale.y = 2.2; }
      }
    },
    nakas(k, g, p) {
      const { w, d, h: H, col } = p, m = finish(k, col, 0.42), dk = finish(k, shade(k.T, col, 0.65)), br = k.brass(), y0 = p.legs ? 0.18 : 0.045;
      if (p.round) {
        const r = w / 2;
        k.lathe(g, dk, [[0, 0], [r * 0.9, 0], [r * 0.9, 0.04], [0, 0.04]], 0, 0, 0, 48);
        k.lathe(g, m, [[0, 0], [r - 0.015, 0], [r - 0.012, H - 0.08], [0, H - 0.08]], 0, 0.04, 0, 48);
        k.lathe(g, finish(k, col, 0.3), [[0, 0], [r - 0.012, 0], [r + 0.008, 0.012], [r + 0.01, 0.028], [r - 0.004, 0.04], [0, 0.04]], 0, H - 0.028, 0, 48);
        for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; k.cyl(g, i % 2 ? m : dk, 0.009, 0.009, H - 0.12, Math.sin(a) * (r - 0.012), H / 2, Math.cos(a) * (r - 0.012), 10); }
        k.torus(g, br, r - 0.008, 0.006, 0, 0.055, 0, true); k.torus(g, br, r - 0.008, 0.006, 0, H - 0.045, 0, true);
        return;
      }
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const x = a * (w / 2 - 0.05), z = b * (d / 2 - 0.05);
        if (p.legs) { k.cyl(g, dk, 0.02, 0.012, y0, x, y0 / 2, z, 16); k.cyl(g, br, 0.014, 0.015, 0.03, x, 0.015, z, 16); }
        else bunFoot(k, g, dk, x, z, y0 + 0.005, 0.028);
      }
      const bh = H - y0, open = p.shelf || (!p.drawers && !p.lamp);
      k.rb(g, finish(k, col, 0.3), w, 0.028, d, 0, H - 0.014, 0, 0.012);
      if (open) {
        for (const a of [-1, 1]) k.rb(g, m, 0.028, bh - 0.02, d - 0.02, a * (w / 2 - 0.024), y0 + bh / 2 - 0.01, -0.006, 0.008);
        k.rb(g, dk, w - 0.06, bh - 0.03, 0.014, 0, y0 + bh / 2, -d / 2 + 0.018, 0.004);
        k.rb(g, m, w - 0.04, 0.028, d - 0.02, 0, y0 + 0.014, -0.006, 0.008);
        k.rb(g, m, w - 0.06, 0.022, d - 0.05, 0, H * 0.48, -0.006, 0.006);
        miniBooks(k, g, -w * 0.32, y0 + 0.028, 0, d * 0.55, 5, Math.min(0.15, H * 0.48 - y0 - 0.05));
        k.soft(g, fabricM(k, 0xe9d8c4), w * 0.45, 0.04, d * 0.55, 0, H * 0.48 + 0.032, 0, 0.018, 0.005);
      } else {
        k.rb(g, m, w - 0.012, bh - 0.028, d - 0.012, 0, y0 + (bh - 0.028) / 2, -0.004, 0.014);
        const n = p.drawers || 1, dh = (bh - 0.07) / n;
        for (let i = 0; i < n; i++) {
          const y = y0 + 0.02 + dh * (i + 0.5);
          panel(k, g, col, w - 0.055, dh - 0.016, 0, y, d / 2 - 0.002);
          k.knob(g, br, 0, y, d / 2 + 0.008, 0.017);
        }
      }
      if (p.lamp) {
        k.lathe(g, br, [[0, 0], [0.07, 0], [0.072, 0.012], [0.022, 0.03], [0.04, 0.09], [0.018, 0.15], [0.01, 0.24], [0, 0.24]], 0, H, 0, 32);
        k.lathe(g, k.M(0xffe9b0, 0.8, 0, { emissive: 0xffd27a, emissiveIntensity: 0.55, side: k.T.DoubleSide }), [[0.13, 0], [0.126, 0.012], [0.092, 0.128], [0.09, 0.14]], 0, H + 0.225, 0, 48);
        for (const [rr, y] of [[0.129, 0.228], [0.091, 0.365]]) k.torus(g, br, rr, 0.004, 0, H + y, 0, true);
      }
    },
  };

  const HD_THEMED = (type) => THEMED[type] || null;
  /* ---------- perabot bertema & varian: bentuk kartun (kotak/silinder polos) ditingkatkan jadi HD ---------- */
  const isWood = (T, m) => {
    if (!m || !m.color || m.map || m.emissiveIntensity > 0.05 || m.metalness > 0.3) return false;
    const hsl = m.color.getHSL({});
    return hsl.h > 0.03 && hsl.h < 0.12 && hsl.s > 0.25 && hsl.l > 0.1 && hsl.l < 0.72;
  };
  // silinder dengan tepi atas/bawah membulat (lathe), pusat di tengah seperti CylinderGeometry
  function bevelCyl(T, rt, rb, h, rr) {
    const pts = [[0, -h / 2]], arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 3; i++) { const a = a0 + (a1 - a0) * i / 3; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } };
    const rB = Math.max(rb, rr * 1.01), rT = Math.max(rt, rr * 1.01);
    pts.push([Math.max(0.0001, rB - rr), -h / 2]); arc(rB - rr, -h / 2 + rr, -Math.PI / 2, 0);
    arc(rT - rr, h / 2 - rr, 0, Math.PI / 2); pts.push([0, h / 2]);
    return new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), 32);
  }
  // kain bertekstur anyaman: bump halus, tanpa mengubah warna
  const fabricMats = new Map();
  function fabric(T, m) {
    const key = m.color.getHex();
    if (!fabricMats.has(key)) {
      const c = m.clone(), bump = tex(T, 'weave', 128, 128, (g, w, h) => {
        g.fillStyle = '#888'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < w; i += 4) { g.fillStyle = i % 8 ? '#a0a0a0' : '#707070'; g.fillRect(i, 0, 2, h); g.fillStyle = i % 8 ? '#707070' : '#a0a0a0'; g.fillRect(0, i, w, 2); }
      });
      c.roughness = 0.92; c.metalness = 0;
      if (bump) { bump.wrapS = bump.wrapT = T.RepeatWrapping; bump.repeat.set(6, 6); c.bumpMap = bump; c.bumpScale = 0.8; }
      fabricMats.set(key, c);
    }
    return fabricMats.get(key);
  }
  function enrich(k, g) {
    const T = k.T, jobs = [], cyls = [];
    g.traverse((o) => {
      if (!o.isMesh || o.name || o.userData.hd) return;
      const q = o.geometry.parameters;
      if (!q) return;
      if (o.geometry.type === 'CylinderGeometry') cyls.push([o, q]);
      else if (o.geometry.type === 'BoxGeometry') jobs.push([o, q]);
    });
    for (const [o, q] of cyls) {
      const { radiusTop: rt, radiusBottom: rb2, height: h } = q, r = Math.max(rt, rb2), m = o.material, wood = isWood(T, m);
      if (q.openEnded || r < 0.004) continue;
      const old = o.geometry;
      if (wood && r >= 0.02 && r <= 0.06 && h >= 0.3 && h <= 1.3 && Math.abs(rt - rb2) < 1e-6) o.geometry = k.legGeo(h, r * 1.45).translate(0, -h / 2, 0);
      else o.geometry = bevelCyl(T, rt, rb2, h, Math.min(0.02, r * 0.22, h * 0.3));
      old.dispose();
      if (wood) o.material = k.wood(m.color.getHex(), 0.42);
      else if (m.color && m.metalness >= 0.5 && !m.emissiveIntensity) o.material = m.color.getHex() === 0xc9a24a || m.color.getHSL({}).s > 0.4 ? k.brass() : k.chrome();
    }
    for (const [o, q] of jobs) {
      const { width: w, height: h, depth: d } = q, small = Math.min(w, h, d), m = o.material;
      const wood = isWood(T, m);
      // bantalan kain: kotak besar non-kayu, non-logam, dekat lantai (dudukan, sandaran, kasur) jadi empuk
      const cushion = !wood && m.metalness <= 0.3 && m.roughness >= 0.6 && !m.emissiveIntensity && h >= 0.1 && w >= 0.3 && d >= 0.3 && o.position.y < 1.1 && small >= 0.1;
      const r = Math.max(0.004, Math.min(cushion ? 0.07 : 0.018, small * (cushion ? 0.3 : 0.3)));
      const old = o.geometry;
      o.geometry = cushion ? k.softGeo(w, h, d, r, Math.min(0.03, small * 0.2)) : k.boxGeo(w, h, d, r);
      old.dispose();
      if (wood) o.material = k.wood(m.color.getHex(), 0.42);
      else if (cushion) o.material = fabric(T, m);
    }
    refine(k, g);
  }

  /* ---------- pintu masuk ---------- */
  function apply(T, type, g, c) {
    const k = kit(T);
    seed = 5 + type.length * 31;
    const Fv = furnVar(), variant = Fv && Fv.SPEC[type];
    if (variant && g && g.isGroup) { clear(g); VARIANT[variant.cat](k, g, variant.p, c); return g; }
    if (type === 'tvbesar') { BUILD.tv(k, g, c); return g; }
    if (BUILD[type]) { if (type !== 'tv') clear(g); BUILD[type](k, g, c); }
    else if (HD_THEMED(type) && g && g.isGroup) { clear(g); HD_THEMED(type)(k, g, typeof c === 'number' ? c : THEME_ACC[type.slice(0, 2)]); }
    else if (DECOR[type]) DECOR[type](k, g, c);
    else if (g && g.isGroup && g.children.length) enrich(k, g);
    return g;
  }
  const api = {
    apply, yard,
    opening(T, g, w, h, door) { opening(kit(T), g, w, h, door); return g; },
    refine(T, g) { refine(kit(T), g); return g; },
    TYPES: { variant: Object.keys(VARIANT), themed: Object.keys(THEMED), build: Object.keys(BUILD), decor: Object.keys(DECOR) },
  };
  if (typeof window !== 'undefined') window.DDHdModels = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

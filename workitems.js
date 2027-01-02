/* Objek fitur ruang kerja (meja utama, kursi, server, rak, brankas, dan lain-lain), versi Kartun & HD.
   Ukuran dan posisi kedua versi sama. Hemat render: bagian diam digabung menjadi sedikit mesh, jumlah segmen
   ditentukan sendiri (tidak digandakan hdgeo), dan detail kecil tidak mencetak bayangan.
   Tiap builder mengembalikan { g, ...bagian yang dianimasikan }; posisi grup diatur pemanggil. */
(() => {
  // benda dengan radius di bawah ini terlalu kecil untuk terlihat bayangannya
  const SHADOW_MIN = 0.09;
  const KINDS = { m: [0.75, 0.05], s: [0.4, 0.15], t: [0.3, 0.8] };
  const grain = (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const y = (i * 97) % h;
      g.strokeStyle = `rgba(90,52,24,${0.07 + (i % 5) * 0.025})`; g.lineWidth = 1 + (i % 3);
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + ((i % 7) - 3) * 2, w * 0.65, y - ((i % 5) - 2) * 3, w, y); g.stroke();
    }
  };

  // gabungkan mesh bermaterial sama (posisi, normal, uv) menjadi satu di bawah `parent`
  function mergeSame(T, parent, meshes) {
    parent.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(parent.matrixWorld).invert(), pos = [], nor = [], uv = [];
    for (const o of meshes) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      for (const v of g.attributes.position.array) pos.push(v);
      for (const v of g.attributes.normal.array) nor.push(v);
      for (const v of g.attributes.uv.array) uv.push(v);
      g.dispose(); o.geometry.dispose(); o.parent.remove(o);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const out = new T.Mesh(geo, meshes[0].material);
    out.castShadow = meshes[0].castShadow; out.receiveShadow = true; parent.add(out);
    return out;
  }

  function create(T, { hd = false, geo, perf, canvasTex }) {
    let grainTex = null;
    const basic = (map) => new T.MeshBasicMaterial({ map, toneMapped: false });

    // alat satu benda: material tidak dibagi antar benda supaya sorotan hover tidak ikut menular
    function kit() {
      const mats = new Map(), g = new T.Group();
      const cached = (key, make) => { if (!mats.has(key)) mats.set(key, make()); return mats.get(key); };
      const std = (o) => new T.MeshStandardMaterial(o);
      const M = (color, kind = 'm', side = T.FrontSide) => cached(color + kind + side,
        () => std({ color, roughness: KINDS[kind][0], metalness: KINDS[kind][1], side }));
      const glow = (color, k = 1, base = 0x000000) => cached('g' + color + ',' + k + ',' + base,
        () => std({ color: base, emissive: color, emissiveIntensity: k, roughness: 0.4 }));
      const wood = (color) => (hd ? cached('w' + color, () => {
        grainTex = grainTex || canvasTex(256, 256, grain);
        return std({ color, map: grainTex, roughness: 0.42, metalness: 0.04 });
      }) : M(color));
      const add = (par, geometry, m, x = 0, y = 0, z = 0) => {
        const o = new T.Mesh(geometry, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; par.add(o); return o;
      };
      // r = radius tepi (hanya HD); benda sangat kecil tetap kotak biasa
      const boxGeo = (w, h, d, r = 0.02, k = 1) => {
        const n = 2 * k + 1;
        if (!hd || !r || Math.max(w, h, d) < 0.07) return new T.BoxGeometry(w, h, d);
        return geo.roundBox(new T.BoxGeometry(w, h, d, n, n, n), [w, h, d], Math.max(0.001, Math.min(r, w * 0.45, h * 0.45, d * 0.45)), k);
      };
      const box = (par, m, w, h, d, x, y, z, r) => add(par, boxGeo(w, h, d, r), m, x, y, z);
      const segs = (r) => (r < 0.02 ? 8 : r < 0.06 ? 12 : r < 0.2 ? (hd ? 24 : 16) : (hd ? 32 : 24));
      const cyl = (par, m, rt, rb, h, x, y, z, s) => add(par, new T.CylinderGeometry(rt, rb, h, s || segs(Math.max(rt, rb))), m, x, y, z);
      const sph = (par, m, r, x, y, z) => add(par, new T.SphereGeometry(r, r < 0.025 ? 8 : r < 0.1 ? 12 : 28, r < 0.025 ? 6 : r < 0.1 ? 8 : 18), m, x, y, z);
      const torus = (par, m, R, t, x, y, z, flat = false, arc = Math.PI * 2) => {
        const o = add(par, new T.TorusGeometry(R, t, t < 0.015 ? 6 : 8, R < 0.08 ? 16 : R < 0.3 ? 28 : 40, arc), m, x, y, z);
        if (flat) o.rotation.x = Math.PI / 2;
        return o;
      };
      const lathe = (par, m, pts, x, y, z, s = 24) => add(par, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), s), m, x, y, z);
      const tube = (par, m, pts, r) => add(par, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), pts.length * 5, r, 6), m);
      const screws = (par, list, r = 0.012) => list.forEach(([x, y, z]) => sph(par, M(0xd5dae2, 't'), r, x, y, z));
      // kaki: kotak di kartun, bubutan di HD; (x, z) pusat, berdiri dari lantai setinggi h
      const leg = (par, m, x, z, w, h) => (hd
        ? lathe(par, m, [[0, 0], [0.62, 0], [0.72, 0.03], [0.46, 0.12], [0.92, 0.24], [0.55, 0.36], [0.88, 0.8], [1, 0.84], [0.8, 0.88], [1, 0.91], [1, 1], [0, 1]].map(([a, b]) => [a * w * 0.62, b * h]), x, 0, z, 12)
        : box(par, m, w, h, w, x, h / 2, z));
      const group = (par, x = 0, y = 0, z = 0) => { const o = new T.Group(); o.position.set(x, y, z); par.add(o); return o; };
      const plane = (par, w, h, m, x, y, z) => { const o = add(par, new T.PlaneGeometry(w, h), m, x, y, z); o.castShadow = o.receiveShadow = false; o.userData.dyn = true; return o; };
      const live = (o, cast = false) => { o.userData.dyn = true; o.castShadow = cast; return o; };
      const CH = M(0xd5dae2, 't'), BR = M(0xd4af37, 't'), BK = M(0x17181e, 's'), LEG = M(0x23262f, 't'), METAL = M(0x2c303c, 't');
      return { g, M, glow, wood, add, boxGeo, box, cyl, sph, torus, lathe, tube, screws, leg, group, plane, live, CH, BR, BK, LEG, METAL };
    }

    // `keep` = subgrup yang digerakkan tiap frame: dipadatkan sendiri, tidak dilebur ke induknya
    function pack(root, keep = []) {
      const parents = keep.map((o) => { const p = o.parent; p.remove(o); return p; });
      root.updateMatrixWorld(true);
      const textured = new Map();
      root.traverse((o) => {
        if (!o.isMesh) return;
        if (o.castShadow) {
          o.geometry.computeBoundingSphere();
          const s = o.getWorldScale(new T.Vector3());
          if (o.geometry.boundingSphere.radius * Math.max(s.x, s.y, s.z) < SHADOW_MIN) o.castShadow = false;
        }
        if (!o.material.map || Object.keys(o.userData).length) return;
        const key = o.material.uuid + o.castShadow;
        if (!textured.has(key)) textured.set(key, []);
        textured.get(key).push(o);
      });
      for (const list of textured.values()) if (list.length > 1) mergeSame(T, root, list);
      perf.bake(T, root, { deep: true });
      keep.forEach((o, i) => { pack(o); parents[i].add(o); });
    }

    function leafGeo(len, wid) {
      const g = new T.PlaneGeometry(wid, len, 2, 6), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = p.getY(i) / len + 0.5, px = p.getX(i) * Math.sin(Math.PI * Math.min(0.96, t * 0.9 + 0.06));
        p.setXYZ(i, px, t * len, t * t * len * 0.35 + Math.abs(px) * 0.5);
      }
      g.computeVertexNormals();
      return g;
    }

    function pedestal(k) {
      k.cyl(k.g, k.M(0x2d3140, 's'), 0.45, 0.5, 0.9, 0, 0.45, 0);
      if (!hd) return;
      const stone = k.M(0x3a3f52, 's');
      k.lathe(k.g, stone, [[0, 0], [0.56, 0], [0.56, 0.05], [0.5, 0.12], [0, 0.12]], 0, 0, 0, 32);
      k.lathe(k.g, stone, [[0, 0], [0.46, 0], [0.52, 0.07], [0, 0.07]], 0, 0.86, 0, 32);
      k.torus(k.g, k.BR, 0.5, 0.014, 0, 0.13, 0, true); k.torus(k.g, k.BR, 0.465, 0.012, 0, 0.84, 0, true);
    }

    const BUILD = {
      desk(k) {
        const { g } = k, w = k.wood(0x8a6040), lm = hd ? k.wood(0x6e4526) : k.LEG;
        k.box(g, w, 5.6, 0.12, 2.2, 0, 0.94, 0, 0.035);
        for (const x of [-2.6, 2.6]) for (const z of [-0.9, 0.9]) k.leg(g, lm, x, z, 0.1, 0.88);
        k.box(g, k.M(0x2f343f), 1.1, 0.5, 1.9, 2.0, 0.62, 0, 0.02);
        k.box(g, k.M(0x242836, 's'), 1.1, 0.04, 0.38, 0, 1.02, 0.75, 0.012);
        const keys = [0xf87171, 0xfbbf24, 0x34d399, 0x38bdf8, 0xa78bfa];
        if (hd) for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) k.box(g, k.M(keys[(r + c) % 5]), 0.058, 0.02, 0.05, -0.483 + c * 0.069, 1.049, 0.628 + r * 0.061);
        else {
          const map = canvasTex(256, 90, (x, cw, ch) => { x.fillStyle = '#1b1e29'; x.fillRect(0, 0, cw, ch); x.globalAlpha = 0.35; for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) { x.fillStyle = '#' + keys[(c + r) % 5].toString(16).padStart(6, '0'); x.fillRect(8 + c * 16, 8 + r * 15, 13, 11); } });
          k.plane(g, 1.04, 0.32, basic(map), 0, 1.043, 0.75).rotation.x = -Math.PI / 2;
        }
        k.sph(g, k.M(0x3a3f55, 's'), 0.07, 0.85, 1.05, 0.8).scale.set(1, 0.6, 1.5);
        const mug = k.M(0xe05555, 's');
        k.cyl(g, mug, 0.1, 0.09, 0.2, -1.1, 1.1, 0.8); k.torus(g, mug, 0.06, 0.018, -1.0, 1.1, 0.8).rotation.y = Math.PI / 2;
        const lamp = k.group(g, -2.3, 1, -0.7);
        k.cyl(lamp, k.LEG, 0.16, 0.18, 0.05, 0, 0.025, 0);
        k.cyl(lamp, k.LEG, 0.02, 0.02, 0.7, 0.1, 0.38, 0).rotation.z = -0.3;
        k.cyl(lamp, k.LEG, 0.02, 0.02, 0.6, 0.1, 0.78, 0).rotation.z = 0.9;
        k.add(lamp, new T.ConeGeometry(0.15, 0.22, 20, 1, true), k.M(0x2f3a55, 's', T.DoubleSide), 0.42, 1.0, 0).rotation.z = Math.PI + 0.3;
        k.sph(lamp, k.glow(0xffe2a8, 2), 0.05, 0.4, 0.95, 0);
        if (!hd) return;
        for (let i = 0; i < 3; i++) {
          const y = 0.47 + i * 0.15;
          k.box(g, w, 0.98, 0.135, 0.025, 2.0, y, 0.955, 0.01);
          k.tube(g, k.CH, [[1.89, y, 0.965], [1.91, y, 0.997], [2.0, y, 1.005], [2.09, y, 0.997], [2.11, y, 0.965]], 0.008);
        }
        for (const s of [-1, 1]) { k.box(g, w, 5.4, 0.07, 0.025, 0, 0.845, s * 1.02, 0.008); k.box(g, w, 0.025, 0.07, 2.04, s * 2.72, 0.845, 0, 0.008); }
        for (const x of [-2.55, 2.55]) k.box(g, k.CH, 0.06, 0.012, 2.1, x, 1.006, 0, 0.005);
        for (const [x, y] of [[-2.3, 1.06], [-2.09, 1.72], [-1.9, 1.98]]) k.sph(g, k.CH, 0.035, x, y, -0.7);
        k.cyl(g, k.M(0x3b2314, 's'), 0.085, 0.085, 0.004, -1.1, 1.196, 0.8);
        k.torus(g, mug, 0.097, 0.008, -1.1, 1.2, 0.8, true);
      },

      chair(k) {
        const { g } = k, cloth = k.M(hd ? 0x2a2e3a : 0x22252f);
        if (!hd) {
          k.cyl(g, cloth, 0.34, 0.34, 0.1, 0, 0.58, 0); k.box(g, cloth, 0.62, 0.7, 0.09, 0, 1.0, 0.3); k.cyl(g, k.LEG, 0.04, 0.04, 0.45, 0, 0.32, 0);
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a);
            k.box(g, k.LEG, 0.4, 0.04, 0.06, sn * 0.2, 0.08, cs * 0.2).rotation.y = a - Math.PI / 2;
            k.sph(g, cloth, 0.045, sn * 0.4, 0.045, cs * 0.4);
          }
          return;
        }
        const plastic = k.M(0x17181f, 's');
        k.box(g, cloth, 0.6, 0.085, 0.58, 0, 0.59, 0, 0.04);
        k.box(g, plastic, 0.46, 0.035, 0.44, 0, 0.53, 0, 0.012);
        // sandaran melengkung
        const geometry = k.boxGeo(0.54, 0.66, 0.06, 0.028, 3), p = geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) - (x / 0.27) ** 2 * 0.06 + Math.cos((y / 0.33) * 2.4) * 0.02); p.setX(i, x * (1 - Math.max(0, y / 0.33) * 0.14)); }
        geometry.computeVertexNormals();
        k.add(g, geometry, cloth, 0, 1.06, 0.3);
        k.box(g, plastic, 0.34, 0.1, 0.04, 0, 0.93, 0.27, 0.018);
        k.tube(g, plastic, [[0, 0.53, 0.14], [0, 0.56, 0.32], [0, 0.72, 0.36], [0, 1.02, 0.345]], 0.022);
        for (const s of [-1, 1]) {
          k.tube(g, plastic, [[s * 0.23, 0.54, 0.08], [s * 0.34, 0.56, 0.08], [s * 0.35, 0.74, 0.05]], 0.018);
          k.box(g, plastic, 0.075, 0.035, 0.3, s * 0.35, 0.755, 0.02, 0.016);
        }
        k.cyl(g, k.CH, 0.03, 0.03, 0.3, 0, 0.37, 0); k.cyl(g, plastic, 0.048, 0.055, 0.2, 0, 0.2, 0);
        k.cyl(g, plastic, 0.075, 0.085, 0.07, 0, 0.11, 0);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a);
          k.tube(g, plastic, [[sn * 0.04, 0.125, cs * 0.04], [sn * 0.22, 0.12, cs * 0.22], [sn * 0.4, 0.09, cs * 0.4]], 0.026);
          k.cyl(g, k.CH, 0.012, 0.012, 0.04, sn * 0.4, 0.075, cs * 0.4);
          for (const s of [-1, 1]) { const wl = k.cyl(g, plastic, 0.042, 0.042, 0.022, sn * 0.4 + cs * s * 0.018, 0.042, cs * 0.4 - sn * s * 0.018, 12); wl.rotation.order = 'YXZ'; wl.rotation.set(0, a, Math.PI / 2); }
        }
      },

      plant(k) {
        const { g } = k;
        if (!hd) {
          k.cyl(g, k.M(0xe5e7eb), 0.28, 0.22, 0.5, 0, 0.25, 0);
          for (let i = 0; i < 9; i++) k.add(g, new T.ConeGeometry(0.1, 0.8, 8), k.M(i % 2 ? 0x10b981 : 0x059669), Math.sin(i) * 0.14, 0.85, Math.cos(i) * 0.14).rotation.set(Math.cos(i * 2) * 0.5, 0, Math.sin(i * 2) * 0.5);
          return;
        }
        const soil = k.M(0x3b2a1c), stem = k.M(0x4d6b2f), greens = [0x1f8a4c, 0x2fa35a, 0x176b3f].map((c) => k.M(c, 's', T.DoubleSide));
        k.lathe(g, k.M(0xe9e6df, 's'), [[0, 0], [0.18, 0], [0.22, 0.06], [0.27, 0.3], [0.29, 0.44], [0.305, 0.47], [0.305, 0.5], [0.27, 0.5], [0.255, 0.45], [0, 0.45]], 0, 0, 0, 32);
        k.torus(g, k.BR, 0.283, 0.008, 0, 0.4, 0, true);
        k.cyl(g, soil, 0.255, 0.255, 0.02, 0, 0.455, 0);
        for (let i = 0; i < 30; i++) {
          const a = i * 2.39996, lift = i / 30, h = 0.52 + lift * 0.55, r = 0.16 * (1 - lift * 0.5), x = Math.cos(a) * r, z = Math.sin(a) * r;
          k.tube(g, stem, [[x * 0.25, 0.46, z * 0.25], [x * 0.7, (0.46 + h) / 2, z * 0.7], [x, h, z]], 0.007);
          const leaf = k.add(g, leafGeo(0.3 - lift * 0.08, 0.13 - lift * 0.03), greens[i % 3], x, h, z);
          leaf.rotation.order = 'YXZ'; leaf.rotation.set(0.95 - lift * 0.75, Math.PI / 2 - a, 0);
        }
      },

      watcher(k) {
        const { g } = k;
        k.cyl(g, k.LEG, 0.3, 0.36, 0.1, 0, 0.05, 0); k.cyl(g, k.METAL, 0.05, 0.07, 0.55, 0, 0.38, 0);
        const dish = k.group(g, 0, 0.7, 0); dish.rotation.x = Math.PI - 0.6;
        k.add(dish, new T.SphereGeometry(0.46, hd ? 32 : 24, hd ? 10 : 8, 0, Math.PI * 2, 0, Math.PI / 2), k.M(0xcfd6e6, 's', T.DoubleSide));
        k.cyl(dish, k.METAL, 0.012, 0.012, 0.4, 0, -0.2, 0); k.sph(dish, k.glow(0x38bdf8, 2.5), 0.05, 0, -0.4, 0);
        k.torus(g, k.glow(0x38bdf8, 1.2), 0.5, 0.012, 0, 0.12, 0, true);
        if (!hd) return;
        k.torus(g, k.CH, 0.33, 0.01, 0, 0.1, 0, true);
        k.screws(g, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * 1.047) * 0.27, 0.105, Math.sin(i * 1.047) * 0.27]));
        k.tube(g, k.BK, [[0.05, 0.66, 0], [0.16, 0.45, 0.04], [0.18, 0.18, 0.12], [0.28, 0.06, 0.16]], 0.009);
        for (const y of [0.25, 0.4, 0.55]) k.torus(g, k.CH, 0.062, 0.007, 0, y, 0, true);
      },

      diff(k) {
        const { g } = k;
        k.cyl(g, k.LEG, 0.28, 0.32, 0.06, 0, 0.03, 0); k.cyl(g, k.METAL, 0.03, 0.03, 1.0, 0, 0.55, 0);
        const beam = k.group(g, 0, 1.05, 0); beam.rotation.z = 0.1;
        k.box(beam, k.METAL, 1.4, 0.04, 0.05, 0, 0, 0, 0.012);
        for (const [x, c] of [[-0.65, 0xfbbf24], [0.65, 0x38bdf8]]) {
          k.cyl(beam, k.METAL, 0.006, 0.006, 0.5, x, -0.25, 0);
          k.cyl(beam, k.glow(c, 0.5, c), 0.22, 0.17, 0.035, x, -0.5, 0);
          if (hd) k.torus(beam, k.BR, 0.22, 0.008, x, -0.482, 0, true);
        }
        if (!hd) return;
        k.lathe(g, k.BR, [[0, 0], [0.06, 0], [0.04, 0.03], [0.055, 0.07], [0.02, 0.1], [0, 0.15]], 0, 1.06, 0);
        k.torus(g, k.BR, 0.28, 0.012, 0, 0.065, 0, true);
        for (const y of [0.12, 0.55, 0.98]) k.torus(g, k.BR, 0.042, 0.01, 0, y, 0, true);
      },

      perf(k) {
        const { g } = k;
        k.cyl(g, k.LEG, 0.3, 0.34, 0.06, 0, 0.03, 0); k.cyl(g, k.METAL, 0.04, 0.04, 0.5, 0, 0.3, 0);
        const dial = k.group(g, 0, 0.85, 0);
        k.cyl(dial, k.M(0x14161f, 's'), 0.4, 0.4, 0.1, 0, 0, 0).rotation.x = Math.PI / 2;
        k.torus(dial, k.METAL, 0.4, 0.03, 0, 0, 0.05);
        const map = canvasTex(256, 256, (x, w, h) => {
          x.fillStyle = '#0b1220'; x.fillRect(0, 0, w, h); x.lineWidth = 22; x.lineCap = 'butt';
          [['#34d399', 0.75, 1.3], ['#fbbf24', 1.3, 1.75], ['#f87171', 1.75, 2.25]].forEach(([c, a, b]) => { x.strokeStyle = c; x.beginPath(); x.arc(w / 2, h / 2 + 10, 88, a * Math.PI, b * Math.PI); x.stroke(); });
          x.strokeStyle = '#8f9ab8'; x.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = (0.75 + i * 0.15) * Math.PI; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * 100, h / 2 + 10 + Math.sin(a) * 100); x.lineTo(w / 2 + Math.cos(a) * 112, h / 2 + 10 + Math.sin(a) * 112); x.stroke(); }
          x.fillStyle = '#e6e8ee'; x.font = '600 20px Segoe UI, sans-serif'; x.textAlign = 'center'; x.fillText('ms', w / 2, h - 46);
        });
        k.add(dial, new T.CircleGeometry(0.37, 32), basic(map), 0, 0, 0.052).userData.dyn = true;
        const needle = k.group(dial, 0, -0.04, 0.07); needle.rotation.z = -0.6;
        k.box(needle, k.glow(0xfb7185, 1.5), 0.025, 0.3, 0.01, 0, 0.15, 0, 0); k.sph(needle, k.METAL, 0.04, 0, 0, 0.005);
        if (!hd) return;
        k.screws(g, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * 0.785) * 0.4, 0.85 + Math.sin(i * 0.785) * 0.4, 0.085]));
        k.torus(g, k.BR, 0.45, 0.012, 0, 0.85, 0);
        k.lathe(g, k.CH, [[0, 0], [0.2, 0], [0.16, 0.03], [0.06, 0.06], [0, 0.06]], 0, 0.06, 0);
      },

      observatory(k) {
        const { g } = k;
        k.cyl(g, k.LEG, 0.16, 0.2, 0.05, 0, 0.025, 0);
        k.torus(g, k.LEG, 0.46, 0.02, 0, 0.5, 0, false, Math.PI);
        let seed = 31; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const map = canvasTex(512, 256, (x, w, h) => {
          x.fillStyle = '#1e4f9e'; x.fillRect(0, 0, w, h); x.fillStyle = '#34a56f';
          for (let i = 0; i < 26; i++) { x.beginPath(); x.ellipse(rnd() * w, 40 + rnd() * (h - 80), 18 + rnd() * 40, 10 + rnd() * 22, rnd() * 3, 0, 7); x.fill(); }
          x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 1; for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i < h; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
        });
        const globe = k.live(k.sph(g, new T.MeshStandardMaterial({ roughness: 0.4, map }), 0.38, 0, 0.5, 0), true);
        globe.rotation.z = 0.4;
        if (hd) {
          k.torus(g, k.BR, 0.43, 0.009, 0, 0.5, 0).rotation.y = 0.7;
          for (const y of [0.05, 0.96]) k.sph(g, k.BR, 0.035, 0, y, 0);
          k.cyl(g, k.BR, 0.018, 0.018, 0.09, 0, 0.08, 0);
          k.torus(g, k.BR, 0.18, 0.008, 0, 0.045, 0, true);
        }
        return { globe };
      },

      replay(k, { screen }) {
        const { g } = k, alu = k.M(0x9aa0b5, 't');
        k.box(g, alu, 0.95, 0.04, 0.65, 0, 0.02, 0, 0.012);
        const lid = k.group(g, 0, 0.04, -0.32); lid.rotation.x = -0.3;
        k.box(lid, alu, 0.95, 0.62, 0.03, 0, 0.31, 0, 0.012);
        k.plane(lid, 0.86, 0.54, screen, 0, 0.31, 0.017);
        if (!hd) return;
        for (let r = 0; r < 5; r++) for (let c = 0; c < 13; c++) k.box(g, k.M(0x2a2d38), 0.056, 0.012, 0.052, -0.39 + c * 0.065, 0.045, -0.2 + r * 0.06);
        k.box(g, k.M(0x8b90a3, 's'), 0.26, 0.004, 0.15, 0, 0.042, 0.2);
        for (const x of [-0.32, 0.32]) k.cyl(g, k.CH, 0.018, 0.018, 0.14, x, 0.045, -0.32).rotation.z = Math.PI / 2;
      },

      explorer(k) {
        const { g } = k, body = k.M(0x4b5563, 's'), front = k.M(0x6b7280, 's');
        k.box(g, body, 0.9, 1.5, 0.8, 0, 0.75, 0, 0.025);
        [0.3, 0.75, 1.2].forEach((y, i) => {
          k.box(g, front, 0.8, 0.4, 0.03, 0, y, 0.41, 0.012);
          k.box(g, k.CH, 0.3, 0.04, 0.05, 0, y + 0.08, 0.45, 0.015);
          k.box(g, k.glow([0x38bdf8, 0xfbbf24, 0x34d399][i], 0.6), 0.2, 0.06, 0.02, 0, y - 0.1, 0.43, 0);
          if (!hd) return;
          k.box(g, k.M(0xf1f5f9), 0.2, 0.055, 0.006, -0.22, y + 0.08, 0.43);
          k.screws(g, [[-0.37, y + 0.17, 0.43], [0.37, y + 0.17, 0.43]]);
        });
        if (!hd) return;
        const metal = k.M(0x374151, 't');
        k.box(g, metal, 0.96, 0.05, 0.86, 0, 1.52, 0, 0.018);
        for (const x of [-0.39, 0.39]) for (const z of [-0.34, 0.34]) k.cyl(g, metal, 0.04, 0.055, 0.05, x, 0.025, z);
        [0x2563eb, 0xf59e0b, 0x16a34a].forEach((c, i) => k.box(g, k.M(c), 0.06, 0.24, 0.3, -0.3 + i * 0.07, 1.665, 0, 0.008));
        k.torus(g, k.CH, 0.035, 0.007, 0.3, 1.44, 0.43);
      },

      state(k) {
        const { g } = k, unit = k.M(0x262a38, 's');
        k.box(g, k.M(0x161821, 's'), 1.0, 2.4, 0.9, 0, 1.2, 0, 0.025);
        // lampu berkedip: 4 kelompok fase, masing-masing satu mesh
        const phases = [0, 1, 2, 3].map(() => ({ mat: new T.MeshStandardMaterial({ color: 0x000000, emissive: 0x34d399, emissiveIntensity: 1.5 }), list: [] }));
        for (let i = 0; i < 9; i++) {
          k.box(g, unit, 0.9, 0.2, 0.03, 0, 0.3 + i * 0.23, 0.46, 0.008);
          for (let c = 0; c < 3; c++) { const ph = phases[(i * 7 + c * 5) % 4]; ph.list.push(k.box(g, ph.mat, 0.04, 0.04, 0.03, -0.3 + c * 0.08, 0.3 + i * 0.23, 0.48, 0)); }
        }
        const leds = phases.map((ph, i) => {
          const m = k.live(mergeSame(T, g, ph.list));
          return { m: m.material, ph: i * 1.7, sp: 1.5 + i * 1.1 };
        });
        if (hd) {
          for (const s of [-1, 1]) {
            k.box(g, k.CH, 0.035, 2.3, 0.025, s * 0.47, 1.2, 0.47, 0.008);
            for (let i = 0; i < 12; i++) k.box(g, k.BK, 0.006, 0.05, 0.55, s * 0.503, 0.35 + i * 0.16, 0, 0);
            k.screws(g, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [s * 0.42, 0.3 + i * 0.23, 0.485]), 0.009);
          }
          [0x2563eb, 0xfacc15, 0xef4444, 0x22c55e].forEach((c, i) => k.tube(g, k.M(c), [[0.1 + i * 0.07, 2.4, -0.2], [0.14 + i * 0.07, 2.52, -0.1], [0.4, 2.48, -0.36 + i * 0.05], [0.52, 1.6, -0.4 + i * 0.05], [0.52, 0.05, -0.38 + i * 0.06]], 0.012));
        }
        return { leds };
      },

      stack(k) {
        const { g } = k, w = k.wood(hd ? 0x6b4a30 : 0x5b4030);
        k.box(g, w, 3, 2.6, 0.06, 0, 1.3, -0.22, 0.012);
        for (const x of [-1.47, 1.47]) k.box(g, w, 0.06, 2.6, 0.5, x, 1.3, 0, 0.012);
        for (let r = 0; r < 5; r++) k.box(g, w, 3, 0.05, 0.5, 0, 0.05 + r * 0.6, 0, 0.012);
        if (!hd) return;
        k.box(g, w, 3.1, 0.09, 0.58, 0, 2.645, 0.02, 0.03); k.box(g, w, 3.04, 0.05, 0.54, 0, 2.57, 0.01, 0.018);
        k.box(g, w, 3.06, 0.06, 0.56, 0, 0.0, 0.01, 0.018);
        for (const x of [-1.47, 1.47]) { k.box(g, w, 0.1, 2.56, 0.04, x, 1.3, 0.25, 0.015); k.sph(g, k.BR, 0.03, x, 2.57, 0.28).scale.z = 0.5; }
        for (let r = 0; r < 5; r++) k.box(g, k.BR, 2.8, 0.01, 0.006, 0, 0.05 + r * 0.6, 0.253, 0);
      },

      security(k) {
        const { g } = k, knob = k.M(0xd1d5db, 't');
        k.box(g, k.M(0x39404d, 't'), 1.1, 1.1, 0.9, 0, 0.55, 0, 0.035);
        k.box(g, k.M(0x2a303b, 't'), 0.92, 0.92, 0.04, 0, 0.55, 0.46, 0.015);
        k.cyl(g, knob, 0.17, 0.17, 0.06, -0.1, 0.55, 0.5).rotation.x = Math.PI / 2;
        k.box(g, knob, 0.22, 0.04, 0.05, 0.28, 0.55, 0.5, 0.015);
        k.sph(g, k.glow(0x34d399, 2), 0.035, 0.3, 0.9, 0.49);
        if (!hd) return;
        for (const y of [0.22, 0.88]) k.cyl(g, k.CH, 0.028, 0.028, 0.16, 0.5, y, 0.47);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3, x = -0.1 + Math.cos(a) * 0.24, y = 0.55 + Math.sin(a) * 0.24;
          k.tube(g, k.CH, [[-0.1, 0.55, 0.54], [x, y, 0.54]], 0.01); k.sph(g, k.CH, 0.022, x, y, 0.54);
        }
        for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.screws(g, [[-0.5 + i * 0.25, 0.55 + s * 0.51, 0.455], [s * 0.51, 0.06 + i * 0.245, 0.455]], 0.018);
        for (const x of [-0.46, 0.46]) for (const z of [-0.36, 0.36]) k.cyl(g, k.M(0x525a68, 't'), 0.07, 0.08, 0.05, x, 0.025, z);
      },

      dom(k) {
        pedestal(k);
        const slabs = [0x7c8cff, 0x38bdf8, 0xc084fc].map((c, i) => {
          const m = new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, transparent: true, opacity: 0.7, roughness: 0.2 });
          const s = k.live(k.box(k.g, m, 0.8 - i * 0.1, 0.06, 0.6 - i * 0.05, 0, 1.2 + i * 0.22, 0, 0.02));
          s.rotation.y = i * 0.5;
          return s;
        });
        return { slabs };
      },

      errors(k) {
        const { g } = k;
        k.box(g, k.M(0x2d3140, 's'), 0.9, 0.06, 0.9, 0, 0.8, 0, 0.02);
        for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) k.leg(g, k.LEG, x, z, 0.06, 0.78);
        k.cyl(g, k.M(0x22252f, 's'), 0.24, 0.26, 0.12, 0, 0.89, 0);
        const red = new T.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff1111, emissiveIntensity: 1, transparent: true, opacity: 0.85 });
        const dome = k.live(k.add(g, new T.SphereGeometry(0.22, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 0.95, 0), true);
        const beam = k.live(k.box(g, k.glow(0xffe0e0, 2), 0.04, 0.12, 0.3, 0, 1.08, 0, 0));
        if (hd) {
          for (let i = 0; i < 4; i++) k.torus(g, k.CH, 0.24, 0.006, 0, 0.95, 0, false, Math.PI).rotation.y = (i * Math.PI) / 4;
          k.torus(g, k.CH, 0.245, 0.014, 0, 0.955, 0, true);
          k.screws(g, [0, 1, 2, 3].map((i) => [Math.cos(i * 1.571 + 0.785) * 0.35, 0.835, Math.sin(i * 1.571 + 0.785) * 0.35]), 0.02);
          for (const s of [-1, 1]) { k.box(g, k.LEG, 0.74, 0.07, 0.025, 0, 0.735, s * 0.38, 0.008); k.box(g, k.LEG, 0.025, 0.07, 0.74, s * 0.38, 0.735, 0, 0.008); }
        }
        return { dome, beam };
      },

      nav(k) {
        const { g } = k;
        k.box(g, k.M(0x1a1d2b), 2.4, 1.7, 0.05, 0, 0, 0, 0.012);
        const map = canvasTex(440, 300, (x, w, h) => {
          x.fillStyle = '#e8dcc0'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(120,100,60,.35)'; for (let i = 0; i < w; i += 40) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i < h; i += 40) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
          const pts = [[60, 220], [150, 120], [260, 170], [350, 70], [390, 210]]; x.setLineDash([10, 8]); x.strokeStyle = '#c2410c'; x.lineWidth = 4; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.setLineDash([]);
          pts.forEach(([a, b], i) => { x.fillStyle = i === 4 ? '#16a34a' : '#dc2626'; x.beginPath(); x.arc(a, b, 11, 0, 7); x.fill(); });
          x.fillStyle = '#3b2f1e'; x.font = 'bold 28px Georgia, serif'; x.fillText('N', 395, 50);
        });
        k.plane(g, 2.2, 1.5, basic(map), 0, 0, 0.03);
        if (!hd) return;
        const w = k.wood(0x8a5a36);
        for (const s of [-1, 1]) { k.box(g, w, 2.46, 0.11, 0.07, 0, s * 0.815, 0.02, 0.025); k.box(g, w, 0.11, 1.52, 0.07, s * 1.175, 0, 0.02, 0.025); }
        k.screws(g, [[-1.175, 0.815, 0.06], [1.175, 0.815, 0.06], [-1.175, -0.815, 0.06], [1.175, -0.815, 0.06]], 0.024);
      },

      recorder(k) {
        const { g } = k, w = k.wood(0x8a6040);
        k.box(g, w, 1.15, 0.08, 0.7, 0, 0.86, 0, 0.025);
        for (const x of [-0.5, 0.5]) for (const z of [-0.28, 0.28]) k.leg(g, k.LEG, x, z, 0.07, 0.82);
        k.box(g, k.LEG, 0.34, 0.03, 0.22, 0, 0.915, -0.12, 0.012); k.box(g, k.LEG, 0.08, 0.2, 0.05, 0, 1.02, -0.16, 0.015);
        k.box(g, k.M(0x14161f, 's'), 1.0, 0.64, 0.06, 0, 1.4, -0.14, 0.018);
        const map = canvasTex(512, 314, (x, cw, ch) => {
          x.fillStyle = '#0d1220'; x.fillRect(0, 0, cw, ch);
          x.fillStyle = '#1b2440'; x.fillRect(0, 0, cw, 44);
          x.fillStyle = '#ef4444'; x.beginPath(); x.arc(28, 22, 10, 0, 7); x.fill();
          x.fillStyle = '#fff'; x.font = '700 22px Segoe UI, sans-serif'; x.fillText('REC', 46, 30);
          ['1  klik "Masuk"', '2  ketik email', '3  klik "Kirim"', '4  screenshot'].forEach((t, i) => {
            const y = 66 + i * 58; x.fillStyle = '#141b2e'; x.fillRect(18, y, 226, 46); x.fillStyle = '#38bdf8'; x.fillRect(18, y, 6, 46);
            x.fillStyle = '#cbd5e1'; x.font = '20px Consolas, monospace'; x.fillText(t, 34, y + 30);
          });
          x.fillStyle = '#e6e8ee'; x.fillRect(266, 66, 228, 220); x.fillStyle = '#2563eb'; x.fillRect(310, 206, 140, 40); x.fillStyle = '#c3c9d8'; x.fillRect(292, 104, 176, 26); x.fillRect(292, 146, 176, 26);
          x.strokeStyle = '#fb7185'; x.lineWidth = 5; [16, 32].forEach((r) => { x.beginPath(); x.arc(398, 224, r, 0, 7); x.stroke(); });
          x.fillStyle = '#fff'; x.strokeStyle = '#0b1220'; x.lineWidth = 3; x.beginPath();
          [[398, 224], [398, 278], [412, 265], [422, 288], [434, 282], [424, 260], [443, 258]].forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
          x.closePath(); x.fill(); x.stroke();
        });
        k.plane(g, 0.93, 0.57, basic(map), 0, 1.4, -0.107);
        k.box(g, k.M(0x242836, 's'), 0.55, 0.035, 0.2, -0.1, 0.918, 0.18, 0.012);
        k.sph(g, k.M(0x3a3f55, 's'), 0.06, 0.34, 0.935, 0.18).scale.set(1, 0.6, 1.4);
        const led = k.live(k.sph(g, new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xff2222, emissiveIntensity: 2 }), 0.035, 0.42, 1.76, -0.14));
        if (hd) {
          const china = k.M(0xf8fafc, 's');
          k.cyl(g, k.BK, 0.06, 0.07, 0.02, -0.42, 0.91, 0.04); k.tube(g, k.CH, [[-0.42, 0.92, 0.04], [-0.43, 1.05, 0.02], [-0.38, 1.13, 0.08]], 0.008);
          k.sph(g, k.M(0x374151, 't'), 0.04, -0.37, 1.14, 0.09).scale.set(1, 1.4, 1);
          k.lathe(g, china, [[0, 0], [0.04, 0], [0.048, 0.1], [0.042, 0.102], [0.036, 0.012], [0, 0.012]], 0.45, 0.9, -0.02);
          k.torus(g, china, 0.026, 0.007, 0.5, 0.95, -0.02);
          for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) k.box(g, k.M(0x3a3f55), 0.05, 0.012, 0.048, -0.34 + c * 0.06, 0.94, 0.125 + r * 0.056);
        }
        return { led };
      },

      chaos(k, { rnd }) {
        pedestal(k);
        const { g } = k;
        const knot = k.live(k.add(g, new T.TorusKnotGeometry(0.26, 0.075, 64, 10), new T.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xff5a00, emissiveIntensity: 0.9, roughness: 0.3 }), 0, 1.45, 0));
        const spark = new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xfde047, emissiveIntensity: 2 }), tetra = new T.TetrahedronGeometry(0.07);
        const sparks = [0, 1, 2, 3, 4, 5].map((i) => ({ m: k.live(k.add(g, tetra, spark, 0, 1.45, 0)), a: i, r: 0.5 + rnd() * 0.2 }));
        return { knot, sparks };
      },

      pc1(k) {
        const { g } = k, dark = k.M(0x14161f, 's');
        k.cyl(g, k.LEG, 0.04, 0.06, 0.32, 0, 0.16, -0.2);
        k.box(g, k.M(0x181a22, 's'), 0.5, 0.025, 0.3, 0, 0.0125, -0.2, 0.01);
        const monitor = k.group(g, 0, 0.667, -0.2);
        k.box(monitor, dark, 1.15, 0.7, 0.05, 0, 0, 0, 0.018);
        if (hd) {
          k.box(g, k.BK, 0.52, 0.018, 0.17, 0, 0.014, 0.09, 0.008);
          for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) k.box(g, k.M(0x2d3140), 0.033, 0.012, 0.032, -0.23 + c * 0.0385, 0.028, 0.032 + r * 0.038);
          k.sph(g, k.M(0x242836, 's'), 0.035, 0.34, 0.02, 0.09).scale.set(1, 0.55, 1.5);
          k.sph(g, k.CH, 0.012, 0, 1.032, -0.17);
          k.sph(g, k.glow(0x22d3ee, 1.5), 0.007, 0.52, 0.335, -0.172);
        }
        return { monitor };
      },

      spotify(k) {
        const { g } = k, w = k.wood(0x5c3a20), speaker = k.M(0x14151b, 's'), cone = k.M(0x2d313f, 's');
        k.box(g, k.M(0x1b1d26, 's'), 1.3, 0.07, 0.75, 0, 0.78, 0, 0.02);
        for (const x of [-0.6, 0.6]) for (const z of [-0.33, 0.33]) k.leg(g, k.LEG, x, z, 0.05, 0.76);
        k.box(g, k.M(0x2a2d3a, 's'), 1.1, 0.12, 0.6, 0, 0.88, 0, 0.025);
        k.cyl(g, k.M(0x0c0c0e, 's'), 0.26, 0.26, 0.02, -0.15, 0.95, 0);
        const vinyl = k.group(g, -0.15, 0.97, 0);
        k.cyl(vinyl, k.M(0x050506, 't'), 0.24, 0.24, 0.015, 0, 0, 0);
        k.cyl(vinyl, k.glow(0x0a6a2a, 0.6, 0x1ed760), 0.09, 0.09, 0.02, 0, 0.01, 0);
        k.box(vinyl, k.M(0xffffff), 0.02, 0.02, 0.1, 0.15, 0.015, 0, 0);
        const arm = k.group(g, 0.38, 0.97, -0.2); arm.rotation.y = 0.6;
        k.cyl(arm, k.M(0xc7cbd6, 't'), 0.015, 0.015, 0.4, 0, 0.03, 0.2).rotation.x = Math.PI / 2;
        for (const x of [-0.78, 0.78]) {
          k.box(g, speaker, 0.3, 0.75, 0.3, x, 0.93, 0, 0.025);
          k.cyl(g, cone, 0.1, 0.1, 0.02, x, 1.12, 0.16).rotation.x = Math.PI / 2;
          k.cyl(g, cone, 0.07, 0.07, 0.02, x, 0.82, 0.16).rotation.x = Math.PI / 2;
        }
        if (hd) {
          k.box(g, w, 1.34, 0.03, 0.78, 0, 0.815, 0, 0.012);
          k.torus(g, k.CH, 0.265, 0.008, -0.15, 0.962, 0, true);
          for (let i = 0; i < 3; i++) k.cyl(g, k.CH, 0.022, 0.026, 0.02, 0.26 + i * 0.08, 0.95, 0.2);
          k.cyl(g, k.CH, 0.035, 0.045, 0.06, 0.38, 0.965, -0.2);
          for (const x of [-0.78, 0.78]) {
            k.torus(g, k.CH, 0.105, 0.012, x, 1.12, 0.17); k.torus(g, k.CH, 0.075, 0.01, x, 0.82, 0.17);
            k.sph(g, k.BK, 0.04, x, 1.12, 0.17).scale.z = 0.45; k.sph(g, k.BK, 0.028, x, 0.82, 0.17).scale.z = 0.45;
            k.box(g, w, 0.33, 0.035, 0.33, x, 1.32, 0, 0.014); k.box(g, w, 0.33, 0.035, 0.33, x, 0.54, 0, 0.014);
            k.tube(g, k.BK, [[x, 0.54, -0.15], [x, 0.2, -0.24], [x * 0.5, 0.03, -0.3]], 0.008);
          }
        }
        return { vinyl, arm, keep: [vinyl, arm] };
      },

      lyricWall(k) {
        k.box(k.g, k.M(0x111319), 5.0, 2.6, 0.08, 0, 0, 0.04, 0.015);
      },

      decor(k) {
        const { g } = k, pink = k.M(0xf472b6, 's');
        k.cyl(g, pink, 0.28, 0.22, 0.45, 0, 0.22, 0);
        k.cyl(g, k.M(0x9ca3af, 't'), 0.03, 0.03, 0.9, 0.2, 0.7, 0).rotation.z = -0.5;
        k.cyl(g, k.M(0xf9a8d4), 0.07, 0.07, 0.26, 0.42, 1.1, 0).rotation.x = Math.PI / 2;
        k.box(g, pink, 0.5, 0.5, 0.01, 0, 0.8, -0.3, 0);
        if (!hd) return;
        for (const [r, y] of [[0.285, 0.44], [0.26, 0.28], [0.232, 0.06]]) k.torus(g, k.CH, r, 0.01, 0, y, 0, true);
        k.cyl(g, pink, 0.255, 0.255, 0.012, 0, 0.452, 0);
        k.tube(g, k.CH, [[-0.29, 0.38, 0], [-0.25, 0.6, 0.06], [0, 0.68, 0.1], [0.25, 0.6, 0.06], [0.29, 0.38, 0]], 0.008);
        k.tube(g, pink, [[0.18, 0.445, 0.18], [0.23, 0.38, 0.22], [0.235, 0.27, 0.225]], 0.018); k.sph(g, pink, 0.028, 0.235, 0.26, 0.226);
        for (const x of [0.29, 0.55]) k.torus(g, k.CH, 0.072, 0.008, x, 1.1, 0).rotation.y = Math.PI / 2;
        [0x38bdf8, 0xfacc15, 0x34d399].forEach((c, i) => k.box(g, k.M(c, 's'), 0.12, 0.12, 0.008, -0.14 + i * 0.14, 0.8, -0.29, 0));
        for (const s of [-1, 1]) { k.box(g, k.BR, 0.54, 0.02, 0.02, 0, 0.8 + s * 0.26, -0.295, 0.008); k.box(g, k.BR, 0.02, 0.54, 0.02, s * 0.26, 0.8, -0.295, 0.008); }
      },
    };

    function build(id, opts = {}) {
      // segmen & bevel diatur di sini, jadi penggandaan otomatis hdgeo dimatikan sementara
      if (geo) geo.setBevel(false);
      try {
        const k = kit(), { keep, ...parts } = BUILD[id](k, opts) || {};
        pack(k.g, keep);
        return { g: k.g, ...parts };
      } finally { if (geo) geo.setBevel(true); }
    }
    return { build, TYPES: Object.keys(BUILD) };
  }

  const api = { create };
  if (typeof window !== 'undefined') window.DDWork = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

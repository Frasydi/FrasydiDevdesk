/* Permukaan halaman: petak tanah (tanpa rumput), genangan saat hujan, dan jejak kaki di tanah.
   Semua tekstur dibuat dari rumus (DataTexture), jadi bentuk yang terlihat sama dengan yang dihitung. */
(() => {
  // [x, z, jari-jari x, jari-jari z]
  const PATCHES = [
    [-7.4, 14, 2.4, 2], [-1, 16.5, 2.8, 2.2], [12.5, 2, 3, 4], [-4, -11, 4.5, 2.6],
    [15, 17, 3.6, 3], [-20.5, 11, 3, 3.6], [11, -16, 4, 3], [-20, -14, 2.6, 3.2],
  ];
  // [x, z, jari-jari x, jari-jari z, tinggi] — sebagian di tanah, sebagian di jalan setapak dan rumput
  const PUDDLES = [
    [-7.9, 14.3, 1.1, 0.8, -0.02], [-1.4, 16, 1.3, 0.9, -0.02], [-0.2, 17.6, 0.6, 0.5, -0.02], [12, 0.8, 1.2, 1.5, -0.02],
    [13.4, 4.2, 0.8, 0.7, -0.02], [-5.4, -11.2, 1.6, 0.9, -0.02], [15.4, 16.5, 1.5, 1.2, -0.02], [-20.5, 11, 1.2, 1.4, -0.02],
    [11.4, -16.2, 1.4, 1, -0.02], [-4.1, 12.6, 0.55, 0.9, 0.02], [-3.8, 20.5, 0.6, 0.8, 0.02], [4, 19, 1.2, 0.8, -0.02],
  ];
  const PRINTS = 60, LIFE = 45, FADE = 12, SIDE = 0.13;

  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // 1 di dalam petak, 0 di luar, dengan tepi bergerigi
  function cover([cx, cz, rx, rz], x, z) {
    const d = Math.hypot((x - cx) / rx, (z - cz) / rz) + (noise(x * 1.7, z * 1.7) - 0.5) * 0.35;
    return 1 - smooth(0.82, 1.05, d);
  }
  const isDirt = (x, z) => PATCHES.some((q) => cover(q, x, z) > 0.5);
  const puddleAt = (x, z) => PUDDLES.find((q) => cover(q, x, z) > 0.5) || null;
  // tingkat genangan 0..1: terisi selama hujan, mengering pelan sesudahnya
  const wetness = (prev, rain, dt) => Math.min(1, Math.max(0, prev + dt * (rain > 0.02 ? 0.03 + rain * 0.07 : -1 / 90)));

  // tinggi tapak sepatu (negatif = melesak); u lebar 0..1, v panjang 0..1 (ujung kaki di v = 1)
  function soleHeight(u, v) {
    const oval = (cv, ru, rv) => Math.hypot((u - 0.5) / ru, (v - cv) / rv);
    const d = Math.min(oval(0.22, 0.27, 0.17), oval(0.66, 0.34, 0.27), v > 0.22 && v < 0.66 ? Math.abs(u - 0.5) / 0.23 : 9);
    const inside = 1 - smooth(0.75, 1.1, d), tread = smooth(0.2, 0.6, Math.sin(v * 46)) * (1 - smooth(0.5, 0.85, d));
    const rim = smooth(0.95, 1.12, d) * (1 - smooth(1.12, 1.4, d)); // tanah terdorong ke tepi
    return -inside + tread * 0.35 + rim * 0.3;
  }
  function pixels(w, h, fn) {
    const out = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.set(fn((i + 0.5) / w, (j + 0.5) / h), (j * w + i) * 4);
    return out;
  }
  // normal map dari fungsi tinggi (turunan tengah)
  function normalPixels(w, h, height, strength) {
    return pixels(w, h, (u, v) => {
      const du = (height(u + 1 / w, v) - height(u - 1 / w, v)) * strength, dv = (height(u, v + 1 / h) - height(u, v - 1 / h)) * strength;
      const l = Math.hypot(du, dv, 1);
      return [Math.round((-du / l) * 127.5 + 127.5), Math.round((-dv / l) * 127.5 + 127.5), Math.round((1 / l) * 127.5 + 127.5), 255];
    });
  }

  function create(T, opts) {
    const group = new T.Group(); group.name = 'terrain'; opts.scene.add(group);
    const tex = (data, w, h, color) => {
      const t = new T.DataTexture(data, w, h);
      t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true;
      if (color) t.colorSpace = T.SRGBColorSpace;
      t.needsUpdate = true; return t;
    };
    const flat = (geo, mat, x, y, z, order) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.renderOrder = order; m.receiveShadow = true; group.add(m); return m;
    };
    const plane = (w, d) => new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const over = (p) => ({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -p, polygonOffsetUnits: -p });

    // butiran tanah & kerikil; dipakai berulang di semua petak
    const grain = (u, v) => noise(u * 24, v * 24) * 0.6 + noise(u * 63, v * 63) * 0.4;
    const grainMap = tex(normalPixels(128, 128, grain, 5), 128, 128);
    grainMap.wrapS = grainMap.wrapT = T.RepeatWrapping; grainMap.repeat.set(3, 3);
    // baris 0 DataTexture ada di v = 0, yaitu sisi +z setelah bidang direbahkan
    const toWorld = ([cx, cz, rx, rz], u, v) => [cx + (u - 0.5) * rx * 2.4, cz - (v - 0.5) * rz * 2.4];
    PATCHES.forEach((q) => {
      const data = pixels(128, 128, (u, v) => {
        const [x, z] = toWorld(q, u, v), k = 0.75 + noise(x * 2.3, z * 2.3) * 0.35 + (noise(x * 11, z * 11) - 0.5) * 0.3;
        return [Math.min(255, 118 * k), Math.min(255, 84 * k), Math.min(255, 54 * k), 255 * cover(q, x, z)];
      });
      // renderOrder negatif: permukaan tanah digambar sebelum benda tembus pandang di atasnya (mis. blueprint arena)
      flat(plane(q[2] * 2.4, q[3] * 2.4), new T.MeshStandardMaterial({ map: tex(data, 128, 128, true), normalMap: grainMap, roughness: 0.95, ...over(1) }), q[0], -0.03, q[1], -4);
    });

    /* jejak kaki: kolam mesh berputar, yang tertua dipakai lagi */
    const soleN = tex(normalPixels(64, 128, soleHeight, 7), 64, 128);
    const soleA = tex(pixels(64, 128, (u, v) => { const a = 255 * Math.min(1, Math.abs(soleHeight(u, v)) * 1.4); return [a, a, a, 255]; }), 64, 128);
    const soleG = plane(0.19, 0.4);
    const prints = Array.from({ length: PRINTS }, () => {
      const mat = new T.MeshStandardMaterial({ color: 0x4a3322, normalMap: soleN, normalScale: new T.Vector2(1.5, 1.5), alphaMap: soleA, roughness: 0.8, ...over(2) });
      mat.userData.hdSkip = true;
      const mesh = flat(soleG, mat, 0, -0.024, 0, -3); mesh.visible = false;
      return { mesh, age: 0 };
    });

    /* genangan */
    const puddles = PUDDLES.map((q) => {
      const data = pixels(64, 64, (u, v) => { const [x, z] = toWorld(q, u, v), a = 255 * cover(q, x, z); return [a, a, a, 255]; });
      const mat = new T.MeshStandardMaterial({ color: 0x2b3a44, roughness: 0.04, metalness: 0.65, envMapIntensity: 1.8, alphaMap: tex(data, 64, 64), opacity: 0, ...over(3) });
      mat.userData.hdSkip = true;
      const mesh = flat(plane(q[2] * 2.4, q[3] * 2.4), mat, q[0], q[4], q[1], -2); mesh.visible = false;
      return { q, mesh };
    });
    const ringG = new T.RingGeometry(0.86, 1, 20).rotateX(-Math.PI / 2);
    const rings = Array.from({ length: 28 }, () => {
      const mesh = flat(ringG, new T.MeshBasicMaterial({ color: 0xcfe0f2, opacity: 0, ...over(4) }), 0, 0, 0, -1); mesh.visible = false;
      return { mesh, t: 1, size: 0 };
    });

    let level = 0, shown = -1, next = 0, ring = 0, foot = 1, drip = 0;
    const ripple = (x, y, z, size) => {
      const r = rings[ring++ % rings.length];
      r.t = 0; r.size = size; r.mesh.position.set(x, y + 0.002, z); r.mesh.visible = true;
    };
    const paint = () => puddles.forEach(({ mesh }) => {
      const s = 0.45 + 0.55 * level; mesh.visible = level > 0.01; mesh.scale.set(s, 1, s); mesh.material.opacity = 0.85 * Math.min(1, level * 2);
    });

    return {
      group, isDirt,
      get level() { return level; },
      // dipanggil tiap langkah pemain di halaman; yaw = arah hadap
      step(x, z, yaw) {
        foot = -foot;
        const fx = x + Math.cos(yaw) * SIDE * foot, fz = z - Math.sin(yaw) * SIDE * foot;
        const wet = level > 0.15 && puddleAt(fx, fz);
        if (wet) { ripple(fx, wet[4], fz, 0.5); return 'splash'; }
        if (!isDirt(fx, fz)) return null;
        const p = prints[next++ % PRINTS];
        p.age = 0; p.mesh.visible = true; p.mesh.material.opacity = 0.92; p.mesh.position.set(fx, -0.024, fz); p.mesh.rotation.y = yaw;
        return 'print';
      },
      // true bila ada yang berubah di layar
      update(dt, rain) {
        level = wetness(level, rain, dt);
        let busy = false;
        if (Math.abs(level - shown) > 0.004 || (!level && shown)) { shown = level; paint(); busy = true; }
        if (rain > 0.02 && level > 0.1) {
          drip += dt * rain * 30;
          for (; drip >= 1; drip--) {
            const { q } = puddles[Math.floor(Math.random() * puddles.length)], s = 0.45 + 0.55 * level;
            const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * 0.65 * s;
            ripple(q[0] + Math.cos(a) * q[2] * d, q[4], q[1] + Math.sin(a) * q[3] * d, 0.14);
          }
        }
        rings.forEach((r) => {
          if (r.t >= 1) return;
          r.t += dt / 0.7; busy = true;
          const s = r.size * (0.15 + 0.85 * Math.min(1, r.t));
          r.mesh.scale.set(s, 1, s); r.mesh.material.opacity = 0.5 * Math.max(0, 1 - r.t); r.mesh.visible = r.t < 1;
        });
        prints.forEach((p) => {
          if (!p.mesh.visible) return;
          p.age += dt;
          if (p.age < LIFE - FADE) return;
          p.mesh.material.opacity = 0.92 * Math.max(0, (LIFE - p.age) / FADE); p.mesh.visible = p.age < LIFE; busy = true;
        });
        return busy;
      },
    };
  }

  const api = { PATCHES, PUDDLES, LIFE, cover, isDirt, puddleAt, wetness, soleHeight, normalPixels, create };
  if (typeof window !== 'undefined') window.DDGround = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

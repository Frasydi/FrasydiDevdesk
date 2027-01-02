/* Bentuk & dekorasi ruang meeting per mode. Koordinat relatif pusat ruangan; depan (layar) di -z.
   Posisi kursi tidak diatur di sini (harus sama dengan server). */
(() => {
  const PI = Math.PI;
  const arcBack = Array.from({ length: 11 }, (_, i) => { const t = (i + 1) * PI / 12; return [7.5 * Math.cos(t), 1.5 + 4 * Math.sin(t)]; });

  const ROOMS = {
    rapat: { h: 4.2, poly: [[-3.8, -5], [3.8, -5], [6, -2.8], [6, 2.8], [3.8, 5], [-3.8, 5], [-6, 2.8], [-6, -2.8]], plants: [[-4.9, -3], [4.9, -3], [-4, 4], [4, 4]] },
    kelas: { h: 4.5, poly: [[-7, -5], [7, -5], [7, 5], [-7, 5]], plants: [[6.2, -4.2], [-6.2, 4.2], [6.2, 4.2]] },
    kuliah: { h: 5.2, poly: [[-5, -5], [5, -5], [7.5, 1.5], ...arcBack, [-7.5, 1.5]], plants: [[-4.6, -4.4], [4.6, -4.4], [-6, 2.8], [6, 2.8]] },
  };
  // bioskop: bentuk & undakan sama dengan kuliah (kursinya sama di server)
  ROOMS.aula = { h: 10, poly: [[-23, -23], [23, -23], [23, 23], [-23, 23]], plants: [] };
  ROOMS.bioskop = { ...ROOMS.kuliah, plants: [[-6, 2.8], [6, 2.8]] };
  const tiered = (mode) => mode === 'kuliah' || mode === 'bioskop';

  // di dalam poligon dan berjarak minimal `margin` dari setiap dinding
  function inside(mode, x, z, margin = 0.45) {
    const poly = (ROOMS[mode] || ROOMS.rapat).poly;
    let odd = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, az] = poly[j], [bx, bz] = poly[i];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < margin) return false;
    }
    return odd;
  }

  // undakan ruang kuliah: [jari-jari awal dari (0,-4.2), tinggi lantai]; satu baris kursi per tingkat
  const TIERS = [[3.55, 0.4], [4.75, 0.8], [5.95, 1.2]];
  function floorY(mode, x, z) {
    if (!tiered(mode)) return 0;
    const r = Math.hypot(x, z + 4.2);
    return TIERS.reduce((y, [from, h]) => (r >= from ? h : y), 0);
  }

  // kursi siswa (kelas) / kursi auditorium (kuliah); sandaran di +z seperti kursi kantor
  function chair({ T, mesh, mat }, mode) {
    const g = new T.Group(), kuliah = tiered(mode);
    const box = (w, h, d, m, p) => mesh(new T.BoxGeometry(w, h, d), m, p, g);
    const main = mat(kuliah ? 0x9f1d2f : 0xc08a52, { roughness: 0.75 }), metal = mat(0x2b2f3a, { metalness: 0.5, roughness: 0.4 });
    box(0.52, kuliah ? 0.1 : 0.06, 0.48, main, [0, 0.58, 0]);
    box(0.52, kuliah ? 0.62 : 0.3, 0.07, main, [0, kuliah ? 0.98 : 1.04, 0.26]);
    if (kuliah) {
      [-0.3, 0.3].forEach((x) => { box(0.07, 0.56, 0.46, metal, [x, 0.3, 0.02]); box(0.09, 0.04, 0.42, mat(0x6b4632), [x, 0.74, 0]); });
    } else {
      [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]].forEach(([x, z]) => box(0.04, 0.56, 0.04, metal, [x, 0.28, z]));
      [-0.22, 0.22].forEach((x) => box(0.04, 0.36, 0.04, metal, [x, 0.76, 0.25]));
    }
    return g;
  }

  const FLOOR = {
    rapat: (g) => { g.fillStyle = '#7a5a3c'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#5c422b'; g.lineWidth = 3; for (let i = 0; i < 8; i++) g.strokeRect(0, i * 32, 256, 32); },
    kelas: (g) => { for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#d8d2c2' : '#c4bda9'; g.fillRect(x * 64, y * 64, 64, 64); } },
    kuliah: (g) => { g.fillStyle = '#33202c'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#3f2835'; for (let i = 0; i < 260; i++) g.fillRect((i * 97) % 256, (i * 53) % 256, 3, 3); },
  };
  FLOOR.bioskop = FLOOR.kuliah;
  const WALL = { rapat: 0x3b3358, kelas: 0xd9cfb4, kuliah: 0x4a2f24, bioskop: 0x1f1424 };
  const CEIL = { rapat: 0x2a2540, kelas: 0xe8e4da, kuliah: 0x1c1620, bioskop: 0x0d0a12 };

  function build({ T, mesh, mat, canvasTex }, mode) {
    const room = ROOMS[mode] || ROOMS.rapat, { h, poly } = room, g = new T.Group();
    const box = (w, hh, d, m, p) => mesh(new T.BoxGeometry(w, hh, d), m, p, g);
    const plane = (w, hh, m, p, ry = 0) => { const o = mesh(new T.PlaneGeometry(w, hh), m, p, g); o.rotation.y = ry; return o; };
    const flat = (geo, m, y) => { const o = mesh(geo, m, [0, y, 0], g); o.rotation.x = -PI / 2; return o; };
    const glow = (c) => new T.MeshBasicMaterial({ color: c, toneMapped: false });

    // bidang datar: y pada Shape menjadi -z setelah diputar
    const outline = () => { const s = new T.Shape(); poly.forEach(([x, z], i) => s[i ? 'lineTo' : 'moveTo'](x, -z)); return new T.ShapeGeometry(s); };
    const tex = canvasTex(256, 256, FLOOR[mode] || FLOOR.rapat);
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(0.36, 0.36);
    flat(outline(), new T.MeshStandardMaterial({ roughness: 0.7, map: tex }), 0);
    const ceil = mat(CEIL[mode], { roughness: 1 }); ceil.side = T.DoubleSide;
    flat(outline(), ceil, h);

    const wall = mat(WALL[mode], { roughness: 0.95 }), skirting = mat(mode === 'kelas' ? 0x3f6b5c : 0x221a2c, { roughness: 0.8 });
    wall.side = skirting.side = T.DoubleSide;
    poly.forEach(([ax, az], i) => {
      const [bx, bz] = poly[(i + 1) % poly.length], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx);
      plane(len, h, wall, [(ax + bx) / 2, h / 2, (az + bz) / 2], ry);
      const nx = -dz / len, nz = dx / len, base = mode === 'kelas' ? 1 : 0.18;
      plane(len, base, skirting, [(ax + bx) / 2 + nx * 0.01, base / 2, (az + bz) / 2 + nz * 0.01], ry);
      if (mode === 'kuliah' && i) for (let k = 0.3; k < len; k += 0.6) box(0.09, h - 1, 0.04, mat(0x6b4632, { roughness: 0.6 }), [ax + (dx * k) / len + nx * 0.03, h / 2, az + (dz * k) / len + nz * 0.03]).rotation.y = ry;
    });

    const windowAt = (x, z, ry, sky) => {
      const s = Math.sign(x);
      box(0.06, 1.9, 1.7, mat(0xf1f5f9), [x - s * 0.02, 2.2, z]);
      plane(1.55, 1.75, glow(sky), [x - s * 0.06, 2.2, z], ry);
      box(0.03, 1.75, 0.05, mat(0xf1f5f9), [x - s * 0.07, 2.2, z]); box(0.03, 0.05, 1.55, mat(0xf1f5f9), [x - s * 0.07, 2.2, z]);
    };

    if (mode === 'kelas') {
      [-2.8, 0, 2.8].forEach((z) => windowAt(-7, z, PI / 2, 0x8ecdf5));
      box(6, 3.2, 0.03, mat(0x8a6040), [0, 2.15, -4.985]); box(5.7, 3.05, 0.02, mat(0x1f4d3a, { roughness: 1 }), [0, 2.15, -4.97]);
      box(5.7, 0.06, 0.14, mat(0x8a6040), [0, 0.6, -4.92]);
      [-0.5, 0, 0.5].forEach((x, i) => box(0.16, 0.035, 0.035, mat([0xffffff, 0xfde047, 0xf9a8d4][i]), [x, 0.65, -4.88]));
      [-3, 3].forEach((x) => {
        box(2.2, 1.6, 0.35, mat(0xa9774b), [x, 0.8, 4.8]);
        [0.45, 0.95, 1.4].forEach((y) => { for (let i = 0; i < 9; i++) box(0.14, 0.3 + (i % 3) * 0.04, 0.06, mat([0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0x8b5cf6][(i + Math.round(y * 4)) % 5]), [x - 0.88 + i * 0.22, y, 4.6]); });
      });
      mesh(new T.CylinderGeometry(0.42, 0.42, 0.05, 32), mat(0xf8fafc), [6.96, 3.1, 0], g).rotation.z = PI / 2;
      box(0.02, 0.3, 0.035, mat(0x111318), [6.92, 3.22, 0]); box(0.02, 0.035, 0.22, mat(0x111318), [6.92, 3.1, -0.09]);
      [-3, 3].forEach((x) => box(2.4, 0.06, 0.3, glow(0xfff7e0), [x, h - 0.04, 0]));
    } else if (tiered(mode)) {
      if (mode === 'kuliah') flat(new T.CircleGeometry(4.6, 40, PI, PI), mat(0x8a6040, { roughness: 0.5 }), 0.012).position.z = -5;
      // undakan melengkung (makin ke belakang makin tinggi) dengan lampu di tepi tiap anak tangga
      const a0 = -PI / 2 - 1.9, a1 = -PI / 2 + 1.9;
      const step = [mat(0x3f2835, { roughness: 0.9 }), mat(0x6b4632, { roughness: 0.6 })];
      TIERS.forEach(([from, y], i) => {
        const s = new T.Shape(); s.absarc(0, 0, TIERS[i + 1] ? TIERS[i + 1][0] : 12, a0, a1, false); s.absarc(0, 0, from, a1, a0, true);
        flat(new T.ExtrudeGeometry(s, { depth: y, bevelEnabled: false, curveSegments: 40 }), step, 0).position.z = -4.2;
        flat(new T.RingGeometry(from, from + 0.07, 64, 1, a0, a1 - a0), glow(0xfbbf77), y + 0.006).position.z = -4.2;
      });
      const curtain = mode === 'bioskop' ? 4.3 : 4.2;
      [-curtain, curtain].forEach((x) => { for (let i = 0; i < 4; i++) mesh(new T.CylinderGeometry(0.14, 0.17, mode === 'bioskop' ? 4.9 : 3.9, 12), mat(i % 2 ? 0x8f1d2c : 0xb02a3a, { roughness: 0.9 }), [x - 0.36 + i * 0.24, mode === 'bioskop' ? 2.45 : 1.95, -4.82], g); });
      if (mode === 'kuliah') [-1.8, 1.8].forEach((x) => mesh(new T.SphereGeometry(0.14, 16, 10), glow(0xfff1c7), [x, h - 0.2, -2.5], g));
      else {
        box(9.6, 0.28, 0.2, mat(0x8f1d2c, { roughness: 0.9 }), [0, h - 0.06, -4.84]);
        box(0.36, 0.28, 0.5, mat(0x111318), [0, h - 0.3, 3.2]); mesh(new T.CircleGeometry(0.07, 16), glow(0xdbeafe), [0, h - 0.3, 2.94], g).rotation.y = PI;
        [-4.75, 4.75].forEach((x) => plane(0.5, 0.18, glow(0x22c55e), [x, 0.5, -4.98]));
        // gerobak popcorn di depan kanan
        box(0.8, 0.8, 0.5, mat(0xb91c1c), [4.3, 0.4, -3.2]); box(0.74, 0.5, 0.44, mat(0xfde68a, { roughness: 0.9 }), [4.3, 1.05, -3.2]);
        box(0.86, 0.14, 0.56, mat(0xb91c1c), [4.3, 1.37, -3.2]); box(0.6, 0.1, 0.02, glow(0xfff1c7), [4.3, 1.37, -2.91]);
      }
    } else {
      [-1.4, 1.4].forEach((z) => { windowAt(-6, z, PI / 2, 0x1e3a8a); windowAt(6, z, -PI / 2, 0x1e3a8a); });
      flat(new T.CircleGeometry(3, 48), mat(0x2c2050, { roughness: 1 }), 0.01);
      mesh(new T.TorusGeometry(1.5, 0.05, 10, 56), glow(0xffe2ad), [0, 3.45, 0], g).rotation.x = PI / 2;
      [0, 1, 2].forEach((i) => box(0.015, h - 3.45, 0.015, mat(0x111318), [1.5 * Math.cos(i * 2.094), (h + 3.45) / 2, 1.5 * Math.sin(i * 2.094)]));
      box(3.2, 0.7, 0.45, mat(0x5b3b28), [0, 0.35, 4.72]);
    }

    room.plants.forEach(([x, z]) => {
      const y = floorY(mode, x, z);
      mesh(new T.CylinderGeometry(0.28, 0.22, 0.5, 20), mat(0xe5e7eb), [x, y + 0.25, z], g);
      for (let i = 0; i < 9; i++) mesh(new T.ConeGeometry(0.1, 0.8, 8), mat(i % 2 ? 0x10b981 : 0x059669), [x + Math.sin(i) * 0.14, y + 0.85, z + Math.cos(i) * 0.14], g).rotation.set(Math.cos(i * 2) * 0.5, 0, Math.sin(i * 2) * 0.5);
    });
    return g;
  }

  window.DDMeetRoom = { ROOMS, inside, floorY, chair, build };
})();

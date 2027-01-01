/* Bentuk HD: saat gaya grafis HD dipilih, semua primitif three.js dibuat ber-polygon tinggi dengan tepi
   membulat (kotak & silinder dibevel, bola/torus/lingkaran lebih halus). Ukuran luar dan `parameters`
   tidak berubah sehingga tata letak, tumbukan, dan kode yang membaca ukuran tetap sama.
   Harus dimuat tepat setelah three.js, sebelum ada geometri yang dibuat. Ganti gaya = muat ulang. */
(() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // kotak lebih besar dari ini (dinding, lantai, cangkang gedung) dibiarkan tajam agar sambungannya tidak bercelah
  const MAX_BOX = 3.6, MIN_BOX = 0.012;
  let bevelOn = true;
  // latar jauh (kompleks & kota) dibangun tanpa bevel dan tanpa tambahan segmen: tidak terlihat tetapi mahal
  const setBevel = (on) => { bevelOn = on; };

  /* bulatkan tepi BoxGeometry yang dibuat dengan n = 2k+1 segmen per sumbu: k segmen di tiap sisi lengkung, 1 di tengah */
  function roundBox(geo, size, r, k) {
    const n = 2 * k + 1, pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    const at = (i, s) => (i <= k ? -s / 2 + r * (i / k) : s / 2 - r * ((n - i) / k));
    // sumbu u dan v tiap sisi, urutan sisi BoxGeometry: +x -x +y -y +z -z
    const UAXIS = [2, 2, 0, 0, 0, 0], VAXIS = [1, 1, 2, 2, 1, 1], perFace = (n + 1) * (n + 1);
    const p = [0, 0, 0], q = [0, 0, 0];
    for (let i = 0; i < pos.count; i++) {
      p[0] = pos.getX(i); p[1] = pos.getY(i); p[2] = pos.getZ(i);
      for (let a = 0; a < 3; a++) {
        p[a] = at(Math.round((p[a] / size[a] + 0.5) * n), size[a]);
        const h = size[a] / 2 - r; q[a] = clamp(p[a], -h, h);
      }
      const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], l = Math.hypot(dx, dy, dz);
      if (l > 1e-9) {
        nor.setXYZ(i, dx / l, dy / l, dz / l);
        pos.setXYZ(i, q[0] + (dx / l) * r, q[1] + (dy / l) * r, q[2] + (dz / l) * r);
      }
      const f = Math.floor(i / perFace), us = size[UAXIS[f]], vs = size[VAXIS[f]];
      uv.setXY(i, at(Math.round(uv.getX(i) * n), us) / us + 0.5, at(Math.round(uv.getY(i) * n), vs) / vs + 0.5);
    }
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    return geo;
  }

  /* bevel tepi atas & bawah silinder: baris badan dirapatkan ke ujung dan tutupnya sedikit dikecilkan */
  function roundCylinder(geo, rt, rb, h, r, k, segs) {
    const pos = geo.attributes.position, nor = geo.attributes.normal, rows = 2 * k + 1, per = segs + 1, torso = per * (rows + 1);
    const slope = Math.atan2(rb - rt, h);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const rad = Math.hypot(x, z);
      if (i < torso) {
        const row = Math.floor(i / per), top = row <= k, t = top ? 1 - row / k : 1 - (rows - row) / k;
        const phi = (Math.PI / 2) * t, inset = r * (1 - Math.cos(phi));
        y = (top ? 1 : -1) * (h / 2 - r * (1 - Math.sin(phi)));
        const R = rb + (rt - rb) * (y / h + 0.5) - inset;
        const cx = x / rad, cz = z / rad, a = slope + ((top ? 1 : -1) * Math.PI / 2 - slope) * t;
        pos.setXYZ(i, cx * R, y, cz * R);
        nor.setXYZ(i, cx * Math.cos(a), Math.sin(a), cz * Math.cos(a));
      } else if (rad > 1e-9) {
        const R = y > 0 ? rt : rb, s = (R - r) / R;
        pos.setXYZ(i, x * s, y, z * s);
      }
    }
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    return geo;
  }

  const refine = (s, cap) => (!bevelOn || s < 8 ? s : Math.max(s, Math.min(s * 2, cap)));
  const smoothSegs = (s, radius) => refine(s, radius < 0.03 ? 16 : radius < 0.15 ? 24 : 48);

  function install(T) {
    const names = ['BoxGeometry', 'CylinderGeometry', 'SphereGeometry', 'ConeGeometry', 'TorusGeometry', 'CircleGeometry', 'CapsuleGeometry', 'IcosahedronGeometry', 'DodecahedronGeometry'];
    const O = {};
    names.forEach((n) => { O[n] = T[n]; });

    T.BoxGeometry = class extends O.BoxGeometry {
      constructor(w = 1, h = 1, d = 1, ws = 1, hs = 1, ds = 1) {
        const min = Math.min(w, h, d), max = Math.max(w, h, d);
        const round = bevelOn && ws === 1 && hs === 1 && ds === 1 && max <= MAX_BOX && min >= MIN_BOX;
        super(w, h, d, round ? 3 : ws, round ? 3 : hs, round ? 3 : ds);
        if (!round) return;
        this.parameters = { width: w, height: h, depth: d, widthSegments: ws, heightSegments: hs, depthSegments: ds };
        roundBox(this, [w, h, d], Math.min(min * 0.3, 0.035), 1);
      }
    };
    T.CylinderGeometry = class extends O.CylinderGeometry {
      constructor(rt = 1, rb = 1, h = 1, rs = 32, hs = 1, open = false, ts = 0, tl = Math.PI * 2) {
        const segs = smoothSegs(rs, Math.max(rt, rb)), thin = Math.min(rt, rb);
        const bevel = bevelOn && rs >= 8 && !open && hs === 1 && tl >= Math.PI * 2 && h >= 0.02 && thin >= 0.02 && Math.max(rt, rb) <= 1.5;
        super(rt, rb, h, segs, bevel ? 5 : hs, open, ts, tl);
        this.parameters = { radiusTop: rt, radiusBottom: rb, height: h, radialSegments: rs, heightSegments: hs, openEnded: open, thetaStart: ts, thetaLength: tl };
        if (bevel) roundCylinder(this, rt, rb, h, Math.min(h * 0.25, thin * 0.2, 0.025), 2, segs);
      }
    };
    T.ConeGeometry = class extends O.ConeGeometry {
      constructor(r = 1, h = 1, rs = 32, hs = 1, open = false, ts = 0, tl = Math.PI * 2) {
        super(r, h, smoothSegs(rs, r), hs, open, ts, tl);
      }
    };
    T.SphereGeometry = class extends O.SphereGeometry {
      constructor(r = 1, ws = 32, hs = 16, ps, pl, ts, tl) {
        const small = r < 0.06;
        const big = r >= 0.2;
        super(r, refine(ws, small ? 16 : big ? 48 : 28), refine(hs, small ? 12 : big ? 32 : 20), ps, pl, ts, tl);
      }
    };
    T.TorusGeometry = class extends O.TorusGeometry {
      constructor(r = 1, tube = 0.4, rs = 12, ts = 48, arc) {
        super(r, tube, refine(rs, tube < 0.02 ? 10 : 16), refine(ts, r < 0.15 ? 40 : 72), arc);
      }
    };
    T.CircleGeometry = class extends O.CircleGeometry {
      constructor(r = 1, segs = 32, ts, tl) {
        super(r, refine(segs, 64), ts, tl);
      }
    };
    T.CapsuleGeometry = class extends O.CapsuleGeometry {
      constructor(r = 1, len = 1, cap = 4, rad = 8) { super(r, len, bevelOn ? cap * 2 : cap, bevelOn ? rad * 2 : rad); }
    };
    T.IcosahedronGeometry = class extends O.IcosahedronGeometry {
      constructor(r = 1, detail = 0) { super(r, detail + (bevelOn ? 2 : 0)); }
    };
    T.DodecahedronGeometry = class extends O.DodecahedronGeometry {
      constructor(r = 1, detail = 0) { super(r, detail + (bevelOn ? 1 : 0)); }
    };
    return () => names.forEach((n) => { T[n] = O[n]; });
  }

  const wanted = (storage) => {
    try { return JSON.parse(storage.getItem('ddGfx')).style === 'hd'; } catch (e) { return false; }
  };

  const api = { install, wanted, setBevel, roundBox, roundCylinder, MAX_BOX, active: false };
  if (typeof window !== 'undefined') {
    window.DDGeo = api;
    if (window.THREE && wanted(window.localStorage)) { install(window.THREE); api.active = true; }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

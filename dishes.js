/* Piring & cangkir hasil masakan: dibawa, ditaruh di meja, dimakan sambil duduk, lalu dicuci. */
(function () {
  const KINDS = {
    masak: { name: 'Nasi goreng', ware: 'Piring' }, sup: { name: 'Sup tomat', ware: 'Mangkuk' },
    jus: { name: 'Jus wortel', ware: 'Gelas', drink: true }, bakar: { name: 'Ikan bakar', ware: 'Piring' },
    pesta: { name: 'Hidangan pesta', ware: 'Piring' }, kopi: { name: 'Kopi', ware: 'Cangkir', drink: true },
  };
  const MAX = 10, GAP = 0.22, PORTIONS = 7;
  // detik: satu suap / teguk; take = saat porsi berkurang
  const BITE = { sec: 2.4, take: 0.72, eat: 1.65 }, SIP = { sec: 2.4, take: 1.4, grab: 0.5, put: 2.1 };
  const BITE_COLOR = { masak: 0xd97706, sup: 0xdc2626, bakar: 0xb45309, pesta: 0xfbbf24 };
  const portions = (d) => Math.max(0, Math.min(PORTIONS, Math.ceil(d.left * PORTIONS - 1e-6)));
  const kf = (t, ks) => {
    let i = 1; while (i < ks.length - 1 && t > ks[i][0]) i++;
    const [t0, a] = ks[i - 1], [t1, b] = ks[i], k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))), s = k * k * (3 - 2 * k);
    return a.map((v, j) => v + (b[j] - v) * s);
  };
  // posisi dalam ruang kamera; s = titik piring/cangkir di meja
  const REST = [0.16, -0.2, -0.46], MOUTH = [0.01, -0.12, -0.27], GRIP = [0.075, 0.05, 0.03];
  function bitePose(t, s) {
    const at = (x, y, z) => [s[0] + x, s[1] + y, s[2] + z];
    return {
      bowl: kf(t, [[0, REST], [0.35, at(0.07, 0.07, 0.01)], [0.55, at(0.045, -0.005, 0)], [BITE.take, at(-0.02, 0, 0)], [1, at(0, 0.09, 0.02)], [1.55, MOUTH], [1.8, MOUTH], [BITE.sec, REST]]),
      tilt: kf(t, [[0, [0]], [0.35, [-0.1]], [0.55, [-0.55]], [BITE.take, [-0.1]], [1, [0.1]], [BITE.sec, [0]]])[0],
      lift: kf(t, [[BITE.take, [0]], [1.5, [1]], [1.8, [1]], [BITE.sec, [0]]])[0],
      food: t >= BITE.take && t < BITE.eat,
    };
  }
  function sipPose(t, s) {
    const cup = kf(t, [[SIP.grab, s], [1.15, [0.01, -0.2, -0.28]], [1.65, [0.01, -0.19, -0.26]], [SIP.put, s]]);
    const grip = (v) => v.map((x, i) => x + GRIP[i]);
    return {
      cup, held: t >= SIP.grab && t < SIP.put,
      tilt: kf(t, [[0.9, [0]], [SIP.take, [0.8]], [1.8, [0]]])[0],
      hand: t < SIP.grab ? kf(t, [[0, REST], [SIP.grab, grip(s)]]) : t < SIP.put ? grip(cup) : kf(t, [[SIP.put, grip(s)], [SIP.sec, REST]]),
    };
  }

  // at = null berarti di tangan; { x, y, z, g } berarti di atas meja (g: di rumah orang)
  function create() {
    let list = [], n = 0;
    const find = (id) => list.find((d) => d.id === id);
    const hand = () => list.filter((d) => !d.at);
    return {
      get list() { return list; },
      get held() { return hand()[0] || null; },
      get count() { return hand().length; },
      find,
      load(saved) {
        const ok = (d) => d && Object.hasOwn(KINDS, d.kind) && d.fx && typeof d.fx === 'object' && (!d.at || [d.at.x, d.at.y, d.at.z].every(Number.isFinite));
        const old = (Array.isArray(saved) ? saved : []).filter(ok).map((d) => ({ id: ++n, kind: d.kind, fx: { ...d.fx }, left: d.left > 0 && d.left <= 1 ? portions(d) / PORTIONS : d.dirty ? 0 : 1, dirty: !!d.dirty, at: d.at || null }));
        list = old.concat(list).slice(-MAX);
      },
      save: () => list.filter((d) => !(d.at && d.at.g)).map(({ id, ...d }) => d),
      serve(kind, fx) {
        if (!Object.hasOwn(KINDS, kind)) return null;
        if (list.length >= MAX) list.splice(Math.max(0, list.findIndex((d) => d.dirty)), 1);
        const d = { id: ++n, kind, fx: { ...fx }, left: 1, dirty: false, at: null };
        list.push(d); return d;
      },
      place(x, y, z, g) {
        const d = hand()[0]; if (!d) return false;
        if (list.some((o) => o.at && !!o.at.g === !!g && Math.hypot(o.at.x - x, o.at.z - z) < GAP)) return false;
        d.at = { x, y, z, g: !!g }; return true;
      },
      take(id) {
        const d = find(id); if (!d || !d.at) return false;
        d.at = null; list = [d, ...list.filter((o) => o !== d)]; return true;
      },
      // yang bertambah dari satu suap / teguk
      gain: (d) => Object.fromEntries(Object.entries(d.fx).map(([k, v]) => [k, v / PORTIONS])),
      eat(id) {
        const d = find(id); if (!d || d.dirty) return false;
        const n = portions(d) - 1;
        d.left = n / PORTIONS; d.dirty = n <= 0;
        return true;
      },
      wash() {
        const before = list.length;
        list = list.filter((d) => d.at || !d.dirty);
        return before - list.length;
      },
      // meja dipindah atau dihapus: piringnya kembali ke tangan
      unsupported(ok) {
        let moved = 0;
        list.forEach((d) => { if (d.at && !d.at.g && !ok(d.at)) { d.at = null; moved++; } });
        return moved;
      },
      dropGuest() { list = list.filter((d) => !(d.at && d.at.g)); },
    };
  }

  // ikan tidak mengecil: dagingnya habis seiris tiap suap (dari ekor) sampai tinggal kepala, tulang, dan ekor
  function grilledFish(T, add, ball, cyl, left) {
    const mid = -0.01, half = 0.08, neck = -0.045, step = (mid + half - neck) / PORTIONS;
    const girth = (x) => Math.sqrt(Math.max(0, 1 - ((x - mid) / half) ** 2));
    const slice = (x0, x1, color) => {
      const pts = [new T.Vector2(0, x0)];
      for (let i = 0; i <= 5; i++) { const x = x0 + ((x1 - x0) * i) / 5; pts.push(new T.Vector2(0.05 * girth(x), x)); }
      pts.push(new T.Vector2(0, x1));
      const geo = new T.LatheGeometry(pts, 24); geo.rotateZ(-Math.PI / 2); geo.scale(1, 0.4, 0.7);
      return add(geo, color, 0, 0.027, 0, { side: T.DoubleSide });
    };
    const bone = (w, x, z, len) => { const m = add(new T.BoxGeometry(w, 0.003, len), 0xf1ead8, x, 0.012, z); m.name = 'bone'; return m; };
    slice(mid - half, neck, 0xb45309);
    add(ball(0.007), 0x111827, -0.065, 0.042, 0.015);
    const tail = add(new T.ConeGeometry(0.032, 0.04, 3), 0x92400e, 0.088, 0.016, 0); tail.rotation.z = Math.PI / 2; tail.scale.z = 0.25;
    bone(0.125, 0.012, 0, 0.005);
    for (let x = neck + 0.012; x < 0.065; x += 0.016) bone(0.004, x, 0, 0.065 * girth(x));
    for (let i = 0; i < left; i++) {
      const x0 = neck + i * step, x = x0 + step / 2;
      slice(x0, x0 + step, 0xb45309).name = 'flesh';
      if (i % 2) add(new T.BoxGeometry(0.006, 0.003, 0.05 * girth(x)), 0x451a03, x, 0.027 + 0.02 * girth(x), 0).name = 'mark';
    }
    add(cyl(0.022, 0.022, 0.008), 0xfacc15, 0.03, 0.016, 0.07);
  }

  function build(T, d) {
    const g = new T.Group();
    const add = (geo, color, x, y, z, o) => {
      const m = new T.Mesh(geo, new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.55 }, o)));
      m.position.set(x, y, z); m.castShadow = true; g.add(m); return m;
    };
    const lathe = (pts) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 40);
    const cyl = (r, r2, h) => new T.CylinderGeometry(r, r2, h, 32);
    const ball = (r) => new T.SphereGeometry(r, 20, 14);
    const both = { side: T.DoubleSide, roughness: 0.25 };
    if (d.kind === 'kopi') {
      add(lathe([[0, 0], [0.034, 0], [0.045, 0.095], [0.039, 0.095], [0.03, 0.01], [0, 0.01]]), 0xf8fafc, 0, 0, 0, both);
      add(new T.TorusGeometry(0.026, 0.007, 10, 20), 0xf8fafc, 0.05, 0.05, 0, { roughness: 0.25 });
      add(cyl(d.dirty ? 0.032 : 0.04, d.dirty ? 0.032 : 0.039, 0.004), d.dirty ? 0x8b5a2b : 0x3b2011, 0, d.dirty ? 0.013 : 0.02 + 0.062 * d.left, 0);
    } else if (d.kind === 'jus') {
      add(lathe([[0, 0], [0.034, 0], [0.042, 0.13], [0.039, 0.13], [0.031, 0.008], [0, 0.008]]), 0xdbeafe, 0, 0, 0, { side: T.DoubleSide, transparent: true, opacity: 0.4, roughness: 0.08 });
      const h = d.dirty ? 0.006 : 0.105 * d.left;
      add(cyl(0.032 + 0.006 * d.left, 0.031, h), 0xf97316, 0, 0.009 + h / 2, 0);
      add(cyl(0.004, 0.004, 0.17), 0xef4444, 0.012, 0.09, 0).rotation.z = -0.22;
    } else {
      const bowl = d.kind === 'sup';
      add(lathe(bowl ? [[0, 0], [0.05, 0], [0.095, 0.062], [0.085, 0.062], [0.045, 0.012], [0, 0.012]] : [[0, 0], [0.085, 0], [0.135, 0.022], [0.128, 0.025], [0.083, 0.009], [0, 0.009]]), bowl ? 0x93c5fd : 0xf8fafc, 0, 0, 0, both);
      if (d.kind === 'bakar') grilledFish(T, add, ball, cyl, d.dirty ? 0 : portions(d));
      else if (d.dirty) {
        const y = bowl ? 0.014 : 0.011;
        [[-0.03, 0.02], [0.025, -0.015], [0.005, 0.035], [-0.01, -0.035]].forEach(([x, z], i) => add(cyl(0.012 - i * 0.002, 0.012 - i * 0.002, 0.002), i % 2 ? 0x92400e : 0xca8a04, x, y, z));
      } else {
        const food = new T.Group(); g.add(food);
        const bit = (...a) => { const m = add(...a); food.add(m); return m; };
        if (bowl) {
          bit(cyl(0.078, 0.068, 0.006), 0xdc2626, 0, 0.045, 0, { roughness: 0.2 });
          [[0.025, 0.01], [-0.02, -0.025], [-0.03, 0.025]].forEach(([x, z]) => bit(ball(0.009), 0x22c55e, x, 0.049, z));
        } else {
          bit(ball(0.07), d.kind === 'pesta' ? 0xfbbf24 : 0xd97706, 0, 0.012, 0).scale.y = 0.55;
          for (let i = 0; i < 22; i++) {
            const a = i * 2.4, r = 0.012 + 0.052 * ((i * 0.37) % 1);
            bit(ball(0.008), [0x22c55e, 0xea580c, 0xfde68a][i % 3], Math.cos(a) * r, 0.052 - r * 0.45, Math.sin(a) * r);
          }
          if (d.kind === 'pesta') {
            bit(ball(0.03), 0xb45309, -0.07, 0.03, 0.05).scale.set(1.4, 0.5, 0.7);
            [[0.075, 0.04], [0.06, -0.065], [-0.07, -0.055]].forEach(([x, z]) => bit(ball(0.018), 0xdc2626, x, 0.025, z));
          } else {
            bit(cyl(0.034, 0.038, 0.008), 0xfffbeb, 0.012, 0.052, -0.006);
            bit(ball(0.015), 0xf59e0b, 0.012, 0.056, -0.006, { roughness: 0.25 }).scale.y = 0.6;
          }
        }
        // porsi berkurang saat dimakan
        const s = 0.35 + 0.65 * d.left; food.scale.set(s, bowl ? 1 : s, s);
      }
    }
    return g;
  }

  const api = { KINDS, PORTIONS, BITE, SIP, BITE_COLOR, portions, bitePose, sipPose, create, build };
  if (typeof window !== 'undefined') window.DDDishes = api;
  if (typeof module !== 'undefined') module.exports = api;
})();

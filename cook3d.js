/* Masak bareng dalam 3D: talenan, pisau, panci, wajan, blender, api, uap, dan piring saji di atas kompor.
   Hanya menggambar keadaan masak dari party.js; tidak ada aturan permainan di sini. */
(() => {
  const TOP = 0.945, POT = [-0.23, 1.043, -0.14], PAN = [0.23, 0.97, -0.14], BOARD = [0.02, 0.968, 0.13], PLATE = [-0.35, TOP, 0.14];
  const HOLD = 20; // detik hidangan tetap tersaji setelah panel ditutup
  const RAW = { fish: 0x9fb6c9, done: 0xb45309, burnt: 0x1c1410 };

  // tahap yang digambar untuk satu langkah resep
  function stageOf(step) {
    if (!step) return 'idle';
    if (step.sec) return step.name === 'Rebus' ? 'boil' : 'grill';
    const known = { Potong: 'cut', Kupas: 'peel', Blender: 'blend', Bumbui: 'season', Aduk: 'stir', 'Balik ikan': 'flip', Sajikan: 'plate', 'Hias dengan biji bunga': 'decorate' };
    return known[step.name] || 'cut';
  }

  function build(T) {
    const root = new T.Group(); root.name = 'cook3d';
    const mat = (color, extra) => new T.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
    const add = (par, geo, color, x = 0, y = 0, z = 0, extra) => { const m = new T.Mesh(geo, mat(color, extra)); m.position.set(x, y, z); par.add(m); return m; };
    const group = (par, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); par.add(g); return g; };
    const cyl = (rt, rb, h, seg = 20) => new T.CylinderGeometry(rt, rb, h, seg);
    const ball = (r) => new T.SphereGeometry(r, 12, 8);
    const box = (w, h, d) => new T.BoxGeometry(w, h, d);

    const fish = (par, x, y, z, s = 1) => {
      const g = group(par, x, y, z); g.scale.setScalar(s);
      const body = add(g, ball(0.05), RAW.fish); body.scale.set(1.6, 0.35, 0.8);
      const tail = add(g, new T.ConeGeometry(0.035, 0.055, 4), RAW.fish, -0.095, 0, 0); tail.rotation.z = -Math.PI / 2; tail.scale.z = 0.35;
      add(g, ball(0.008), 0x111111, 0.048, 0.016, 0.012);
      g.userData.skin = [body.material, tail.material];
      return g;
    };
    const tomato = (par, x, z) => { const g = group(par, x, 0, z); add(g, ball(0.036), 0xdc2626, 0, 0.034, 0); add(g, cyl(0.004, 0.012, 0.012, 6), 0x15803d, 0, 0.07, 0); return g; };
    const carrot = (par, x, z) => {
      const g = group(par, x, 0.022, z);
      const c = add(g, new T.ConeGeometry(0.024, 0.17, 12), 0xf97316); c.rotation.z = Math.PI / 2;
      add(g, new T.ConeGeometry(0.018, 0.045, 6), 0x16a34a, 0.1, 0, 0).rotation.z = -Math.PI / 2;
      return g;
    };
    const flower = (par, x, y, z) => {
      const g = group(par, x, y, z);
      add(g, ball(0.011), 0xfacc15, 0, 0.006, 0);
      for (let i = 0; i < 6; i++) add(g, ball(0.01), 0xf472b6, Math.cos(i) * 0.018, 0, Math.sin(i) * 0.018).scale.y = 0.4;
      return g;
    };
    const slices = (par, color, n, r, x0, step) => Array.from({ length: n }, (_, i) => add(par, cyl(r, r, 0.008, 14), color, x0 + i * step, 0.006, (i % 2) * 0.025 - 0.012));

    /* talenan, bahan, pisau, garam */
    const board = group(root, ...BOARD);
    add(board, box(0.42, 0.024, 0.24), 0xc08a52, 0, -0.012, 0);
    const raw = { tomat: tomato(board, -0.11, -0.04), wortel: carrot(board, 0.06, 0.05), ikan: fish(board, 0.07, 0.022, -0.045), bunga: flower(board, -0.14, 0.008, 0.065) };
    const cut = { tomat: slices(board, 0xef4444, 5, 0.026, -0.12, 0.03), wortel: slices(board, 0xfb923c, 6, 0.018, -0.02, 0.028) };
    const peel = Array.from({ length: 5 }, (_, i) => { const m = add(board, box(0.04, 0.003, 0.009), 0xfdba74, -0.05 + i * 0.035, 0.003, 0.095); m.rotation.y = i * 1.7; return m; });
    const seeds = Array.from({ length: 18 }, (_, i) => add(board, ball(0.004), i % 3 ? 0xffffff : 0x16a34a, 0.01 + ((i * 7) % 12) * 0.011, 0.045, -0.07 + ((i * 5) % 6) * 0.01));
    const knife = group(root, 0, TOP, BOARD[2]);
    add(knife, box(0.006, 0.035, 0.14), 0xdbe2ea, 0, 0, -0.01, { metalness: 0.8, roughness: 0.25 });
    add(knife, box(0.018, 0.022, 0.08), 0x3f2a1d, 0, 0.004, 0.095);
    const shaker = group(root, 0.1, 1.13, 0.08);
    add(shaker, cyl(0.022, 0.026, 0.07), 0xf1f5f9); add(shaker, cyl(0.023, 0.023, 0.018), 0x64748b, 0, 0.043, 0);

    /* panci (pot bawaan kompor) dan wajan */
    const soup = group(root, ...POT);
    add(soup, cyl(0.117, 0.117, 0.004, 28), 0xc2410c);
    const floats = Array.from({ length: 7 }, (_, i) => add(soup, i % 3 ? ball(0.018) : box(0.026, 0.01, 0.026), i % 2 ? 0xef4444 : 0xfb7185, 0, 0.006, 0));
    const bubbles = Array.from({ length: 6 }, () => add(soup, ball(0.009), 0xfed7aa));
    const pan = group(root, ...PAN);
    add(pan, cyl(0.12, 0.1, 0.022, 28), 0x23262e, 0, -0.012, 0, { metalness: 0.6 });
    const rim = add(pan, new T.TorusGeometry(0.12, 0.008, 8, 28), 0x23262e, 0, 0, 0, { metalness: 0.6 }); rim.rotation.x = Math.PI / 2;
    add(pan, box(0.14, 0.016, 0.028), 0x111216, 0.18, -0.004, 0.02);
    const fried = fish(pan, -0.005, 0.018, 0);
    const feast = group(pan, 0, 0.012, 0);
    [[-0.05, -0.05, 0xef4444], [0.05, 0.05, 0xfb923c], [-0.055, 0.045, 0xfb923c], [0.055, -0.045, 0xef4444]].forEach(([x, z, c]) => add(feast, cyl(0.022, 0.022, 0.01), c, x, 0, z));
    const spoon = group(root);
    add(spoon, cyl(0.007, 0.007, 0.2, 8), 0xa16207, 0, 0.1, 0); add(spoon, ball(0.022), 0xa16207).scale.y = 0.4;

    const flame = (at, r) => {
      const g = group(root, at[0], TOP, at[2]);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        add(g, new T.ConeGeometry(0.013, 0.05, 6), i % 2 ? 0x38bdf8 : 0xfb923c, Math.cos(a) * r, 0.022, Math.sin(a) * r, { emissive: i % 2 ? 0x2563eb : 0xea580c, emissiveIntensity: 1 });
      }
      return g;
    };
    const firePot = flame(POT, 0.142), firePan = flame(PAN, 0.128);

    /* blender */
    const blender = group(root, 0.3, TOP, 0.07);
    add(blender, cyl(0.065, 0.075, 0.07), 0x334155, 0, 0.035, 0);
    add(blender, cyl(0.062, 0.05, 0.18), 0xdbeafe, 0, 0.16, 0, { transparent: true, opacity: 0.3, depthWrite: false });
    const juice = add(blender, cyl(0.05, 0.044, 0.15), 0xf97316, 0, 0.145, 0);
    const blade = group(blender, 0, 0.085, 0); add(blade, box(0.07, 0.005, 0.012), 0xe2e8f0); add(blade, box(0.012, 0.005, 0.07), 0xe2e8f0);
    const chunks = Array.from({ length: 5 }, () => add(blender, box(0.018, 0.018, 0.018), 0xea580c));
    const lid = add(blender, cyl(0.065, 0.065, 0.02), 0x334155, 0, 0.26, 0);

    /* piring saji dan hidangan */
    const plate = group(root, ...PLATE);
    add(plate, cyl(0.13, 0.09, 0.018, 32), 0xf8fafc, 0, 0.009, 0);
    const dish = {};
    dish.sup = group(plate, 0, 0.018, 0);
    add(dish.sup, cyl(0.085, 0.055, 0.05, 24), 0x60a5fa, 0, 0.025, 0); add(dish.sup, cyl(0.075, 0.075, 0.004, 24), 0xc2410c, 0, 0.052, 0);
    for (let i = 0; i < 4; i++) add(dish.sup, ball(0.014), 0xef4444, Math.cos(i * 1.7) * 0.035, 0.058, Math.sin(i * 1.7) * 0.035);
    dish.jus = group(plate, 0, 0.018, 0);
    add(dish.jus, cyl(0.042, 0.034, 0.11), 0xf97316, 0, 0.057, 0); add(dish.jus, cyl(0.048, 0.039, 0.13), 0xdbeafe, 0, 0.065, 0, { transparent: true, opacity: 0.28, depthWrite: false });
    add(dish.jus, cyl(0.005, 0.005, 0.13, 6), 0xef4444, 0.015, 0.14, 0).rotation.z = -0.3;
    dish.bakar = group(plate, 0, 0.018, 0);
    const served = fish(dish.bakar, 0.012, 0.018, 0, 1.15);
    served.userData.skin.forEach((m) => m.color.setHex(RAW.done));
    add(dish.bakar, cyl(0.022, 0.022, 0.007), 0xfde047, -0.03, 0.006, 0.075);
    dish.pesta = group(plate, 0, 0.018, 0);
    fish(dish.pesta, 0.01, 0.018, -0.01).userData.skin.forEach((m) => m.color.setHex(RAW.done));
    [[-0.06, 0.06, 0xef4444], [0.02, 0.075, 0xef4444], [0.075, 0.045, 0xfb923c], [-0.065, -0.055, 0xfb923c]].forEach(([x, z, c]) => add(dish.pesta, cyl(0.022, 0.022, 0.008), c, x, 0.005, z));
    const toppings = [[0.06, -0.06], [-0.085, 0.005], [0.085, -0.01], [0.005, -0.08]].map(([x, z]) => flower(dish.pesta, x, 0.012, z));
    dish.gosong = group(plate, 0, 0.018, 0);
    [[0, 0.02, 0, 0.045], [0.045, 0.012, 0.02, 0.028], [-0.04, 0.012, -0.02, 0.032]].forEach(([x, y, z, r]) => add(dish.gosong, new T.DodecahedronGeometry(r, 0), RAW.burnt, x, y, z, { roughness: 1 }));

    const steam = Array.from({ length: 10 }, () => add(root, ball(0.028), 0xffffff, 0, 0, 0, { transparent: true, opacity: 0.3, depthWrite: false }));

    root.traverse((o) => { o.userData.dyn = true; if (o.isMesh) o.castShadow = false; });
    Object.assign(root.userData, { dyn: true, time: 0, pulse: 0, key: '', hold: 0, result: '', served: -1,
      parts: { board, raw, cut, peel, seeds, knife, shaker, soup, floats, bubbles, pan, fried, feast, spoon, firePot, firePan, blender, juice, blade, chunks, lid, plate, dish, toppings, steam } });
    return root;
  }

  function dispose(station) {
    station.parent.remove(station);
    station.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }

  /* s: keadaan masak · o: { steps, open, live, stock() → bahan, dt }. true bila adegan perlu digambar ulang */
  function draw(T, e, s, o) {
    let station = e.g.getObjectByName('cook3d');
    const u0 = station && station.userData;
    const fresh = !!u0 && !!s.result && (u0.served !== s.served || u0.result !== s.result);
    if (fresh) { u0.hold = HOLD; u0.served = s.served; u0.result = s.result; }
    if (!o.open && !s.recipe && !(u0 && u0.hold > 0)) {
      if (!station) return false;
      dispose(station); return true;
    }
    let changed = false;
    if (!station) {
      station = build(T); e.g.add(station); changed = true;
      Object.assign(station.userData, { served: s.served, result: s.result });
    }
    const u = station.userData, P = u.parts, dt = o.dt;
    if (!o.open && !s.recipe) u.hold -= dt;
    const key = [s.recipe, s.i, s.count, s.served, s.result, o.open].join(':');
    if (key !== u.key) { u.key = key; u.pulse = 1; changed = true; }
    // dapur yang ditinggalkan dibekukan supaya tidak menggambar ulang terus
    if (!changed && !o.open && !o.live) return false;
    u.time += dt; u.pulse = Math.max(0, u.pulse - dt * 3.5);
    const t = u.time, step = s.recipe ? o.steps[s.i] : null, stage = stageOf(step), hit = Math.sin(u.pulse * Math.PI);
    const done = step && step.n ? s.count / step.n : 0;
    const idle = stage === 'idle', stock = idle && !s.result ? o.stock() : null;
    const has = (k) => (stock ? stock[k] > 0 : false);
    const uses = (k) => s.recipe === 'pesta' || { tomat: 'sup', wortel: 'jus', ikan: 'bakar' }[k] === s.recipe;

    const chopping = stage === 'cut' || stage === 'peel';
    P.raw.tomat.visible = idle ? has('tomat') : chopping && uses('tomat') && done < 0.5;
    P.raw.wortel.visible = idle ? has('wortel') : chopping && uses('wortel') && done < 0.75;
    P.raw.ikan.visible = idle ? has('ikan') : uses('ikan') && (stage === 'season' || stage === 'cut');
    P.raw.bunga.visible = idle ? has('bunga') : s.recipe === 'pesta' && (stage === 'cut' || stage === 'decorate');
    P.cut.tomat.forEach((m, i) => { m.visible = stage === 'cut' && uses('tomat') && i < Math.round(done * 5); });
    P.cut.wortel.forEach((m, i) => { m.visible = (stage === 'cut' && s.recipe === 'pesta' || stage === 'peel' && done >= 0.75) && i < Math.round(done * 6); });
    P.peel.forEach((m, i) => { m.visible = stage === 'peel' && i < Math.round(done * 5); });
    P.seeds.forEach((m, i) => { m.visible = stage === 'season' && i < done * 18; });
    P.knife.visible = chopping;
    P.knife.position.set(-0.09 + done * 0.17, 1.045 - hit * 0.05, BOARD[2] - (stage === 'peel' ? hit * 0.05 : 0));
    P.shaker.visible = stage === 'season';
    P.shaker.rotation.z = 2.3 + Math.sin(t * 25) * 0.25 * u.pulse;

    const inPot = s.recipe === 'sup' && (stage === 'boil' || stage === 'stir');
    const inPan = stage === 'grill' || stage === 'flip' || (s.recipe === 'pesta' && stage === 'stir');
    P.soup.visible = inPot;
    const spin = stage === 'stir' ? (s.count - u.pulse) * 2.2 : t * 0.3;
    P.floats.forEach((m, i) => { const a = spin + i * 0.9, r = 0.025 + (i % 3) * 0.032; m.position.set(Math.cos(a) * r, 0.006 + Math.sin(t * 5 + i) * 0.003, Math.sin(a) * r); });
    P.bubbles.forEach((m, i) => { const k = (t * 1.6 + i * 0.37) % 1, a = i * 2.4 + Math.floor(t * 1.6 + i * 0.37); m.position.set(Math.cos(a) * 0.07, 0.004, Math.sin(a) * 0.07); m.scale.setScalar(k); m.visible = stage === 'boil'; });
    P.spoon.visible = stage === 'stir';
    const at = inPot ? POT : PAN;
    P.spoon.position.set(at[0] + Math.cos(spin) * 0.06, at[1] + 0.012, at[2] + Math.sin(spin) * 0.06);
    P.spoon.rotation.set(-0.35 + Math.sin(spin) * 0.2, 0, -0.35 - Math.cos(spin) * 0.2);

    P.pan.visible = s.recipe === 'bakar' || s.recipe === 'pesta';
    P.fried.visible = inPan;
    const second = s.recipe === 'bakar' && (stage === 'flip' || (stage === 'grill' && s.i > 1));
    const cooked = step && step.sec ? Math.min(1, s.t / step.sec) : second || stage === 'stir' ? 1 : 0;
    const burn = step && step.sec && s.t > step.sec ? Math.min(1, (s.t - step.sec) / 5) : 0;
    const skin = new T.Color(second && stage === 'grill' ? RAW.done : RAW.fish);
    if (!(second && stage === 'grill')) skin.lerp(new T.Color(RAW.done), cooked);
    skin.lerp(new T.Color(RAW.burnt), burn);
    P.fried.userData.skin.forEach((m) => m.color.copy(skin));
    const flip = stage === 'grill' && second ? u.pulse : 0;
    P.fried.position.y = 0.018 + Math.sin(flip * Math.PI) * 0.16;
    P.fried.rotation.x = flip * Math.PI * 2;
    P.feast.visible = s.recipe === 'pesta' && inPan;
    P.feast.rotation.y = s.recipe === 'pesta' && stage === 'stir' ? spin : 0;

    const flicker = (g, on) => { g.visible = on; g.children.forEach((m, i) => { m.scale.y = 0.8 + Math.sin(t * 22 + i * 1.9) * 0.35; }); };
    flicker(P.firePot, inPot);
    flicker(P.firePan, inPan);

    P.blender.visible = s.recipe === 'jus';
    const blending = stage === 'blend';
    P.juice.visible = blending && done > 0;
    P.juice.scale.y = Math.max(0.05, done); P.juice.position.y = 0.07 + 0.075 * Math.max(0.05, done);
    P.blade.rotation.y += blending ? dt * (4 + u.pulse * 40) : 0;
    P.chunks.forEach((m, i) => {
      const a = i * 1.26 + (blending ? (s.count - u.pulse) * 4 : 0);
      m.visible = blending && done < 0.85;
      m.position.set(Math.cos(a) * 0.026, 0.1 + (i % 3) * 0.028 + hit * 0.03, Math.sin(a) * 0.026);
      m.rotation.set(a, a * 0.7, 0);
    });
    P.lid.position.x = blending ? Math.sin(t * 60) * 0.004 * u.pulse : 0;

    const shown = stage === 'plate' ? 'bakar' : stage === 'decorate' ? 'pesta' : idle ? s.result : '';
    Object.entries(P.dish).forEach(([name, g]) => { g.visible = name === shown; });
    P.toppings.forEach((g, i) => { g.visible = stage !== 'decorate' || i < s.count; });
    P.plate.position.y = TOP + (idle && s.result ? hit * 0.08 : 0);

    const smoke = burn > 0.3 || shown === 'gosong';
    const vapor = inPot || inPan || (idle && (s.result === 'sup' || s.result === 'bakar' || s.result === 'pesta' || s.result === 'gosong'));
    const from = inPot ? POT : inPan ? PAN : [PLATE[0], PLATE[1] + 0.07, PLATE[2]];
    P.steam.forEach((m, i) => {
      const k = (t * 0.55 + i / 10) % 1;
      m.visible = vapor;
      m.position.set(from[0] + Math.sin(i * 2.7 + t) * 0.04 * k, from[1] + 0.03 + k * 0.32, from[2] + Math.cos(i * 1.9 + t) * 0.035 * k);
      m.scale.setScalar(0.35 + k * 0.9);
      m.material.color.setHex(smoke ? 0x374151 : 0xffffff);
      m.material.opacity = (smoke ? 0.6 : 0.28) * (1 - k);
    });
    return true;
  }

  const api = { draw, stageOf };
  if (typeof window !== 'undefined') window.DDCook3d = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

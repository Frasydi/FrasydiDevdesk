/* Tampilan game fighting di panggung 3D. Petarung memakai karakter NPC (DDAvatar.crowd) yang digerakkan lewat tulangnya. */
(() => {
  const { sin, abs, max, PI } = Math;
  const FLOOR = -215, SIZE = { bagas: 122, nimas: 104 }, sizeOf = (id) => SIZE[id] || 112;
  const FACE_RIGHT = -PI / 2 - 0.4, FACE_LEFT = PI / 2 + 0.4;
  // tombol (e.code) -> [pemain, aksi]
  const KEYS = {
    KeyA: [0, 'left'], KeyD: [0, 'right'], KeyW: [0, 'up'], KeyS: [0, 'down'], KeyJ: [0, 'attack'], KeyK: [0, 'skill'], KeyL: [0, 'ult'],
    ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'], ArrowUp: [1, 'up'], ArrowDown: [1, 'down'],
    Comma: [1, 'attack'], Period: [1, 'skill'], Slash: [1, 'ult'], Numpad1: [1, 'attack'], Numpad2: [1, 'skill'], Numpad3: [1, 'ult'],
  };
  const EDGE = { left: 'tapLeft', right: 'tapRight', up: 'jump', attack: 'attack', skill: 'skill', ult: 'ult' };

  /* ---------- pose: sudut tulang dari keadaan petarung ---------- */
  function pose(f, move, t) {
    const p = { tilt: 0, roll: 0, spin: 0, lift: 0, legX: [0, 0], legOut: [0, 0], armX: [0, 0], armOut: [0, 0] };
    const walking = f.state === 'idle' && abs(f.vx) > 10 && f.y <= (move === 'mantul' ? 30 : 0);
    const swing = (speed, amp) => { const s = sin(t * speed) * amp; p.legX[0] = s; p.legX[1] = -s; p.armX[0] = -s * 0.8; p.armX[1] = s * 0.8; };
    if (f.state === 'ko') { p.tilt = PI / 2 * Math.min(1, f.t * 3); p.lift = 14; p.armOut[0] = p.armOut[1] = 1.4; return p; }
    if (f.state === 'hurt') { p.tilt = 0.35; p.armX[0] = p.armX[1] = -0.6; p.armOut[0] = p.armOut[1] = 0.6; p.legX[0] = 0.3; return p; }
    if (f.state === 'block') { p.armX[0] = p.armX[1] = 1.7; p.armOut[0] = p.armOut[1] = -0.35; p.tilt = -0.08; p.legOut[0] = p.legOut[1] = 0.18; return p; }
    if (f.state === 'attack') {
      const k = sin(Math.min(1, f.t / 0.3) * PI);
      p.armX[0] = 1.75 * k; p.armX[1] = -0.4 * k; p.tilt = -0.22 * k; p.legX[1] = 0.4 * k;
      return p;
    }
    if (f.state === 'skill') {
      const k = Math.min(1, f.t / 0.2);
      if (f.id === 'sari') { p.spin = f.t * 22; p.armOut[0] = p.armOut[1] = 1.7 * k; }
      else if (f.id === 'ayu') { p.tilt = 0.5; p.legX[0] = 1.6; p.legX[1] = -0.3; p.armOut[0] = p.armOut[1] = 0.9; }
      else if (f.id === 'bagas') { const up = f.t < 0.35; p.armX[0] = p.armX[1] = up ? 2.9 * k : 0.8; p.tilt = up ? 0.15 : -0.5; }
      else if (f.id === 'ujang' || f.id === 'nimas') { p.armX[0] = f.t < 0.15 ? -1.5 : 2; p.tilt = -0.15; }
      else { p.armX[0] = p.armX[1] = 1.55 * k; p.tilt = -0.2 * k; p.legX[0] = 0.4; p.legX[1] = -0.4; }
      return p;
    }
    if (f.state === 'ult') {
      if (f.id === 'raka') { p.armX[0] = 1.6 + sin(f.t * 50) * 0.5; p.armX[1] = 1.6 - sin(f.t * 50) * 0.5; p.tilt = -0.25; p.legX[0] = 0.5; p.legX[1] = -0.5; }
      else if (f.id === 'sari') { p.spin = f.t * 28; p.armOut[0] = p.armOut[1] = 2; p.lift = abs(sin(f.t * 8)) * 30; }
      else if (f.id === 'bagas') { p.armX[0] = p.armX[1] = f.t < 0.75 ? 3 : 0.7; p.tilt = f.t < 0.75 ? 0.2 : -0.6; }
      else if (f.id === 'joko') { p.armX[0] = p.armX[1] = 2.9; p.lift = 30 + sin(f.t * 10) * 10; }
      else if (f.id === 'ujang') { const boom = f.t > 0.8; p.armOut[0] = p.armOut[1] = boom ? 2.5 : 0.3; p.armX[0] = p.armX[1] = boom ? 0 : 1.2 + sin(f.t * 40) * 0.3; }
      else if (f.id === 'ayu') { p.tilt = -0.6; swing(40, 1.2); }
      else { p.tilt = -0.4; p.armX[0] = 2.2; p.armX[1] = -1.2; }
      return p;
    }
    if (f.y > 0 && !walking) {
      p.legX[0] = 0.8; p.legX[1] = -0.3; p.armOut[0] = p.armOut[1] = 1;
      if (f.float) { p.armOut[0] = p.armOut[1] = 1.6 + sin(t * 8) * 0.2; p.legX[0] = 0.25; p.legX[1] = 0.1; }
      if (f.dash > 0) { p.tilt = -0.9; p.armX[0] = p.armX[1] = -1.4; }
      if (move === 'dobel' && f.jumps === 2 && f.vy > 0) p.spin = t * 20;
      return p;
    }
    if (!walking) {
      p.lift = abs(sin(t * 2.4)) * 3;
      p.armX[0] = move === 'dobel' ? 1.1 : 0.15; p.armX[1] = move === 'dobel' ? 0.6 : -0.1;
      if (move === 'teleport') p.tilt = -0.15;
      if (move === 'udara') p.armOut[0] = p.armOut[1] = 0.35 + sin(t * 2.4) * 0.25;
      return p;
    }
    // cara berjalan tiap petarung
    if (move === 'berat') { swing(7, 0.5); p.roll = sin(t * 7) * 0.09; p.armOut[0] = p.armOut[1] = 0.45; }
    else if (move === 'teleport') { swing(17, 1); p.tilt = -0.45; p.armX[0] = p.armX[1] = -1.5; }
    else if (move === 'sprint') { swing(12 + f.run * 10, 0.8 + f.run * 0.4); p.tilt = -0.12 - f.run * 0.3; }
    else if (move === 'udara') { swing(10, 0.45); p.armOut[0] = 1.4 + sin(t * 10) * 0.5; p.armOut[1] = 1.4 - sin(t * 10) * 0.5; p.roll = sin(t * 10) * 0.06; }
    else if (move === 'melayang') { p.lift = 16 + sin(t * 5) * 6; p.tilt = -0.18; p.legX[0] = -0.2; p.legX[1] = -0.35; p.armOut[0] = p.armOut[1] = 0.7; }
    else if (move === 'mantul') { p.legOut[0] = p.legOut[1] = 0.22; p.armOut[0] = p.armOut[1] = 0.5 + sin(t * 14) * 0.3; p.armX[0] = p.armX[1] = 0.7; }
    else swing(11, 0.7);
    return p;
  }

  /* ---------- benda 3D ---------- */
  function makeFighter(id) {
    return (k) => {
      const { T } = k, ava = window.DDAvatar.crowd(T, window.DDFighter.CHARS[id].look);
      const mesh = ava.mesh; mesh.material = mesh.material.clone(); mesh.castShadow = true; mesh.frustumCulled = false;
      mesh.scale.setScalar(sizeOf(id));
      // raycast dan bayangan memakai tulang, jadi badan dipivot di kaki
      const tilt = k.group(mesh), root = k.group(tilt);
      root.userData.rig = { tilt, mesh, legs: ava.legs, arms: ava.arms, armZ: ava.arms.map((a) => a.rotation.z) };
      return root;
    };
  }
  function apply(body, p, flash, glow) {
    const r = body && body.userData.rig; if (!r) return;
    r.tilt.rotation.set(p.tilt, 0, p.roll); r.tilt.position.y = p.lift; r.mesh.rotation.y = p.spin;
    r.legs.forEach((l, i) => { l.rotation.x = p.legX[i]; l.rotation.z = Math.sign(l.position.x) * p.legOut[i]; });
    r.arms.forEach((a, i) => { a.rotation.x = p.armX[i]; a.rotation.z = r.armZ[i] + Math.sign(a.position.x) * p.armOut[i]; });
    r.mesh.material.emissive.set(flash ? 0x991b1b : glow || 0x000000);
  }

  const glowMat = (k, color, opacity = 1) => k.mat(color, { emissive: color, emissiveIntensity: 0.6, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  function makeShot(q) {
    return (k) => {
      const { T } = k, r = q.r, m = (geo, color, op) => new T.Mesh(geo, glowMat(k, color, op));
      if (q.kind === 'wind') { const g = k.group(); [1, 0.68, 0.38].forEach((s, i) => { const o = m(new T.TorusGeometry(r * s, 4, 8, 24, PI * 1.3), q.color, 0.9 - i * 0.2); o.position.x = -i * 14; g.add(o); }); return g; }
      if (q.kind === 'star') return k.group(m(new T.BoxGeometry(r * 2.4, 7, 5), q.color), m(new T.BoxGeometry(7, r * 2.4, 5), q.color));
      if (q.kind === 'rock') return k.group(m(new T.DodecahedronGeometry(r), q.color));
      if (q.kind === 'pan') {
        const pan = m(new T.CylinderGeometry(r, r * 0.8, 10, 20), q.color); pan.rotation.x = PI / 2;
        const handle = m(new T.BoxGeometry(r * 1.4, 7, 7), '#78350f'); handle.position.x = r * 1.5;
        return k.group(pan, handle);
      }
      const core = m(new T.SphereGeometry(r * 0.65, 16, 12), '#fde047'), shell = m(new T.SphereGeometry(r, 16, 12), q.color, 0.6);
      return k.group(core, shell);
    };
  }
  function makeFx(e) {
    return (k) => {
      const { T } = k, mat = glowMat(k, e.color, 0.7);
      const geo = e.kind === 'ring' ? new T.TorusGeometry(e.r, 7, 8, 32) : e.kind === 'slash' ? new T.BoxGeometry(e.r * 2.4, 8, 6) : e.kind === 'spark' ? new T.OctahedronGeometry(e.r) : new T.SphereGeometry(e.r, 16, 12);
      const o = new T.Mesh(geo, mat);
      if (e.kind === 'slash') o.rotation.z = (e.n % 5) * 0.7;
      return k.group(o);
    };
  }

  function backdrop(k, ult) {
    return k.plate(1010, 590, 10, ult ? '#1e0b3a' : '#141b33', (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, ult ? '#0b0220' : '#101a3d'); sky.addColorStop(1, ult ? '#6d28d9' : '#f97316');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fef3c7'; g.beginPath(); g.arc(w * 0.78, h * 0.26, 38, 0, PI * 2); g.fill();
      // siluet rumah adat dan pepohonan
      g.fillStyle = 'rgba(12,10,30,0.75)';
      for (let i = 0; i < 6; i++) {
        const x = i * 190 - 30, y = h - 90 - (i % 3) * 22;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 80, y - 20, x + 80, y - 75); g.quadraticCurveTo(x + 80, y - 20, x + 160, y); g.fill();
        g.fillRect(x + 25, y, 110, h - y);
        g.beginPath(); g.arc(x + 180, h - 100, 36, 0, PI * 2); g.fill();
      }
      g.fillRect(0, h - 55, w, 55);
    }, { r: 12 });
  }

  function paintHud(g, w, state, names) {
    const F = window.DDFighter, D = window.DDScreen;
    const text = (s, x, y, opt) => D.write(g, s, x, y, opt);
    state.p.forEach((f, i) => {
      const c = F.CHARS[f.id], right = i === 1, bw = 390, x = right ? w - bw - 10 : 10;
      const bar = (y, h, ratio, color) => {
        g.fillStyle = '#111827'; g.fillRect(x, y, bw, h);
        g.fillStyle = color; g.fillRect(right ? x : x + bw * (1 - ratio), y, bw * ratio, h);
      };
      bar(30, 22, max(0, f.hp / c.hp), f.hp / c.hp > 0.3 ? '#22c55e' : '#ef4444');
      bar(57, 12, f.energy / 100, f.energy >= 100 ? '#fde047' : '#38bdf8');
      text(names[i] + ' · ' + c.name, right ? w - 10 : 10, 14, { size: 20, weight: 700, align: right ? 'right' : 'left' });
      const status = (f.energy >= 100 ? 'ULTI SIAP!' : 'Energi ' + Math.floor(f.energy) + '%') + ' · ' + (f.cd > 0 ? 'Jurus ' + Math.ceil(f.cd) + 's' : 'Jurus siap');
      text(status, right ? w - 10 : 10, 84, { size: 15, color: f.energy >= 100 ? '#fde047' : '#cbd5e1', align: right ? 'right' : 'left' });
      for (let n = 0; n < F.WINS; n++) { g.fillStyle = n < state.wins[i] ? '#fbbf24' : '#374151'; g.beginPath(); g.arc(w / 2 + (right ? 1 : -1) * (56 + n * 24), 62, 8, 0, PI * 2); g.fill(); }
    });
    text(String(Math.ceil(state.time)), w / 2, 36, { size: 36, weight: 800 });
  }

  /* ---------- halaman ---------- */
  // o: { muted(), beep(freq, sec) }
  function page(ctl, o) {
    const F = window.DDFighter, ids = Object.keys(F.CHARS);
    let picks = ['raka', 'sari'], slot = 0, versus = false, state = null, brain = null, last = 0, acc = 0, serial = 0;
    let held = [{}, {}], pressed = [{}, {}];
    const release = () => { held = [{}, {}]; pressed = [{}, {}]; };
    const names = () => (versus ? ['P1', 'P2'] : ['Kamu', 'CPU']);

    function fight() {
      state = F.create(picks[0], picks[1]); brain = versus ? null : F.cpu(); last = 0; acc = 0; release();
    }
    function pick(id) { picks[slot] = id; slot = 1 - slot; o.beep(520, 0.08); }

    const SOUNDS = { hit: [180, 0.09], block: [420, 0.05], shot: [700, 0.08], boom: [80, 0.4], jump: [360, 0.07], blink: [900, 0.08], ult: [1200, 0.5], ko: [100, 0.8] };
    function advance() {
      const now = performance.now();
      // tertunda lama (jendela disembunyikan) tidak dikejar
      acc += last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      while (acc >= 1 / 60) {
        acc -= 1 / 60;
        const inputs = [0, 1].map((i) => ({ ...held[i], ...pressed[i] }));
        if (brain) inputs[1] = brain(state, 1, 1 / 60);
        F.step(state, inputs, 1 / 60);
        pressed = [{}, {}];
      }
      new Set(state.events).forEach((e) => { if (SOUNDS[e]) o.beep(...SOUNDS[e]); });
      state.events.length = 0;
    }

    function drawSelect(ui) {
      const c = F.CHARS[picks[1 - slot]], t = performance.now() / 1000;
      ui.label('fg-title', 'Pilih petarung untuk ' + names()[slot], { y: 285, w: 520, h: 46, size: 26 });
      ui.label('fg-info', c.name + ' — ' + c.title + ' · HP ' + c.hp, { y: 232, w: 720, h: 38, size: 22, color: c.color });
      ui.label('fg-info-move', 'Gerak: ' + c.moveText, { y: 190, w: 720, h: 32, size: 17 });
      ui.label('fg-info-skill', 'Jurus: ' + c.skill[0] + ' (' + c.skill[1] + ')', { y: 153, w: 720, h: 32, size: 17, color: '#bae6fd' });
      ui.label('fg-info-ult', 'Ulti: ' + c.ult[0] + ' (' + c.ult[1] + ')', { y: 116, w: 720, h: 32, size: 17, color: '#fde047' });
      ids.forEach((id, i) => {
        const x = (i - (ids.length - 1) / 2) * 138, chosen = picks.indexOf(id);
        const it = ui.add('fg-pick-' + id, { pos: [x, -160, 0], rot: [0, PI, 0], sig: id, make: makeFighter(id), click: () => pick(id), hover: [0, 14, 0] });
        if (it) apply(it.body, pose({ id, state: 'idle', vx: 0, y: 0, t: 0 }, F.CHARS[id].move, t + i), false, chosen >= 0 ? 0x1f2937 : 0);
        const tag = picks[0] === id && picks[1] === id ? ' ●●' : chosen >= 0 ? ' · ' + names()[chosen] : '';
        ui.button('fg-name-' + id, { x, y: -192, w: 132, h: 40, size: 16, label: F.CHARS[id].name + tag, on: picks[slot] === id, onClick: () => pick(id) });
      });
      [[false, 'Lawan komputer'], [true, '2 pemain']].forEach(([v, label], i) => ui.button('fg-mode-' + i, { x: -330 + i * 210, y: -250, w: 200, h: 46, label, on: versus === v, onClick: () => { versus = v; } }));
      ui.button('fg-go', { x: 260, y: -250, w: 300, h: 54, color: '#15803d', label: F.CHARS[picks[0]].name + ' vs ' + F.CHARS[picks[1]].name + ' ▶', onClick: fight });
      ui.label('fg-keys', 'P1: A/D jalan · W lompat · S tangkis · J pukul · K jurus · L ulti   |   P2: panah · , pukul · . jurus · / ulti', { y: -300, w: 900, h: 30, size: 15, color: '#aab1cc' });
    }

    function drawFight(ui) {
      advance();
      const s = state, shake = sin(s.clock * 70) * s.shake * 18, ulting = s.p.some((f) => f.state === 'ult');
      ui.add('fg-sky', { pos: [0, -5, -110], from: [0, -5, -110], sig: ulting, make: (k) => backdrop(k, ulting) });
      ui.add('fg-floor', { pos: [shake * 0.4, FLOOR - 22, -20], from: [0, FLOOR - 22, -20], snap: true, sig: 'floor', make: (k) => k.plate(1010, 40, 170, '#7c5a3a', (g, w) => { g.fillStyle = '#5b3f28'; for (let x = 0; x < w; x += 92) g.fillRect(x, 0, 4, 40); }, { r: 8 }) });
      const hudSig = [Math.ceil(s.time), s.wins, s.p.map((f) => [f.id, Math.round(f.hp), Math.floor(f.energy), Math.ceil(f.cd)])].join('|');
      ui.add('fg-hud', { pos: [0, 262, 10], sig: hudSig + versus, make: (k) => k.plate(990, 100, 8, '#1d2233', (g, w) => paintHud(g, w, s, names())) });

      s.p.forEach((f, i) => {
        const c = F.CHARS[f.id], pos = [f.x + shake, FLOOR + f.y, i * 8];
        const it = ui.add('fg-man' + i, { pos, from: pos, snap: true, rot: [0, f.face > 0 ? FACE_RIGHT : FACE_LEFT, 0], sig: f.id, make: makeFighter(f.id) });
        // bayangan teleport: berkedip saat kebal karena menghindar
        if (it) {
          it.body.visible = !(f.invuln > 0 && f.state !== 'ult' && Math.floor(s.clock * 30) % 2);
          apply(it.body, pose(f, c.move, s.clock + i), f.flash > 0, f.state === 'ult' ? c.color : f.energy >= 100 && Math.sin(s.clock * 9) > 0 ? 0x4a3b00 : 0);
        }
        const tag = [pos[0], pos[1] + sizeOf(f.id) * 2.15, 20];
        ui.add('fg-tag' + i, { pos: tag, from: tag, snap: true, sig: names()[i], make: (k) => k.plate(56, 24, 6, i ? '#9f1239' : '#1d4ed8', (g) => window.DDScreen.write(g, names()[i], 28, 13, { size: 15, weight: 800 })) });
      });
      s.shots.forEach((q) => {
        q.n ||= ++serial;
        const pos = [q.x + shake, FLOOR + q.y, 10];
        const it = ui.add('fg-shot' + q.n, { pos, from: pos, snap: true, sig: q.kind, make: makeShot(q) });
        if (!it) return;
        if (q.kind === 'star' || q.kind === 'pan' || q.kind === 'rock') it.body.rotation.z = s.clock * (q.vx > 0 ? -14 : 14);
        else if (q.kind === 'wind') it.body.rotation.y = q.vx > 0 ? 0 : PI;
      });
      s.fx.forEach((e) => {
        e.n ||= ++serial;
        const pos = [e.x + shake, FLOOR + e.y, 24], age = 1 - e.life / e.max;
        const it = ui.add('fg-fx' + e.n, { pos, from: pos, snap: true, sig: e.kind, make: makeFx(e) });
        if (!it) return;
        it.body.scale.setScalar(e.kind === 'slash' ? 1 : 0.5 + age * 0.8);
        it.body.children[0].material.opacity = 0.75 * (1 - age);
      });
      if (s.msg) ui.label('fg-msg', s.msg, { y: 120, z: 60, w: 460, h: 76, size: 38, weight: 800, bg: '#312e81' });
      if (s.phase === 'end') {
        ui.button('fg-again', { x: -130, y: 30, z: 60, w: 240, h: 62, color: '#15803d', label: 'Tanding ulang', onClick: fight });
        ui.button('fg-back', { x: 130, y: 30, z: 60, w: 240, h: 62, label: 'Ganti petarung', onClick: () => { state = null; } });
      } else ui.button('fg-back', { x: -440, y: -292, w: 110, h: 34, size: 15, label: 'Berhenti', onClick: () => { state = null; } });
      const c = F.CHARS[s.ids[0]];
      ui.label('fg-help', 'J pukul · K ' + c.skill[0] + ' · L ' + c.ult[0] + ' · ' + c.moveText, { x: 40, y: -292, w: 760, h: 30, size: 15, color: '#aab1cc' });
    }

    return {
      draw(ui) { if (state) drawFight(ui); else drawSelect(ui); },
      onKey(e) {
        if (e.code === 'Enter') { if (!e.repeat && (!state || state.phase === 'end')) fight(); return true; }
        const key = KEYS[e.code];
        if (!key || !state) return !!key;
        const [p, action] = key, who = versus ? p : 0;
        held[who][action] = true;
        if (!e.repeat && EDGE[action]) pressed[who][EDGE[action]] = true;
        return true;
      },
      onKeyUp(e) {
        const key = KEYS[e.code];
        if (key) delete held[versus ? key[0] : 0][key[1]];
      },
      onBlur: release,
      leave() { state = null; release(); },
    };
  }

  const api = { pose, page, KEYS };
  if (typeof window !== 'undefined') window.DDFighterUI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

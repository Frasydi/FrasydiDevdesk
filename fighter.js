/* Game fighting arcade: 7 petarung, logika murni (tanpa three.js). Tampilannya di fighterui.js.
   Satuan = satuan panggung 3D; x kanan, y ke atas dari lantai. */
(() => {
  const { abs, max, min, sign, sin, cos, PI } = Math;
  const ARENA = 440, GRAV = 1900, WINS = 2, ROUND = 60;
  const clamp = (v, a, b) => max(a, min(b, v));

  // look: karakter dibuat dengan sistem yang sama seperti warga/NPC (DDAvatar)
  const CHARS = {
    raka: {
      name: 'Raka', title: 'Pendekar Silat', hp: 110, speed: 250, jump: 740, move: 'dobel', color: '#f59e0b', cd: 3,
      moveText: 'Lompat dua kali', skill: ['Pukulan Angin', 'gelombang angin lurus'], ult: ['Seribu Tinju', 'maju lalu memukul beruntun'],
      look: { gender: 'pria', hair: 'jambul', hairC: '#1a1110', skin: '#c98e66', outfit: 'koko', top: '#111318', pants: 'sarung', bottom: '#7c2d12', shoes: 'nyeker', acc: 'none', hatS: 'bandana', hatC: '#dc2626', eyes: 'marah' },
    },
    sari: {
      name: 'Sari', title: 'Penari', hp: 100, speed: 285, jump: 780, move: 'udara', color: '#ec4899', cd: 3.5,
      moveText: 'Lompat di udara = meluncur', skill: ['Selendang Putar', 'putaran yang kena dua sisi'], ult: ['Tarian Badai', 'angin puyuh mengejar lawan'],
      look: { gender: 'wanita', hair: 'sanggul', hairC: '#111318', skin: '#e0b08c', outfit: 'gaun', top: '#db2777', pants: 'rokpanjang', bottom: '#831843', shoes: 'flat', shoeC: '#f59e0b', acc: 'anting', accC: '#facc15', back: 'jubahpendek', backC: '#fbbf24', eyes: 'lentik' },
    },
    bagas: {
      name: 'Bagas', title: 'Si Kuat', hp: 130, speed: 175, jump: 640, move: 'berat', color: '#b45309', cd: 4,
      moveText: 'Tahan pukulan biasa, mendarat mengguncang', skill: ['Hantam Bumi', 'gelombang di lantai, lompati!'], ult: ['Gempa Bumi', 'mengguncang seluruh lantai'],
      look: { gender: 'pria', head: 'kotak', hair: 'botak', skin: '#a86b45', face: 'brewok', outfit: 'singlet', top: '#f8fafc', pants: 'cargo', bottom: '#3f3f46', shoes: 'boots', shoeC: '#3a2a1c', acc: 'sarungtangan', accC: '#78350f', mouth: 'datar' },
    },
    nimas: {
      name: 'Nimas', title: 'Ninja', hp: 90, speed: 300, jump: 800, move: 'teleport', color: '#8b5cf6', cd: 3,
      moveText: 'Ketuk arah 2x = teleport', skill: ['Shuriken', 'tiga bintang lempar'], ult: ['Bayangan Seribu', 'menebas dari segala sisi'],
      look: { gender: 'wanita', hair: 'ekorkuda', hairC: '#1a1110', skin: '#ffe0c4', face: 'maskerhitam', outfit: 'turtleneck', top: '#312e81', pants: 'jogger', bottom: '#111318', shoes: 'boots', shoeC: '#111318', back: 'katana', backC: '#7c3aed', eyes: 'sipit' },
    },
    joko: {
      name: 'Joko', title: 'Pesulap', hp: 95, speed: 210, jump: 720, move: 'melayang', color: '#3b82f6', cd: 3.5,
      moveText: 'Tahan lompat = melayang', skill: ['Bola Api', 'bola lambat yang mengikuti'], ult: ['Hujan Meteor', 'meteor jatuh di sekitar lawan'],
      look: { gender: 'pria', hair: 'gelombang', hairC: '#e5e7eb', skin: '#f5cba7', face: 'jenggotpanjang', outfit: 'jubah', top: '#1e3a8a', pants: 'panjang', bottom: '#111318', shoes: 'pantofel', hatS: 'penyihir', hatC: '#1e40af', acc: 'liontin', accC: '#22d3ee' },
    },
    ayu: {
      name: 'Ayu', title: 'Pelari', hp: 100, speed: 230, jump: 760, move: 'sprint', color: '#22c55e', cd: 3,
      moveText: 'Tahan arah = lari makin kencang', skill: ['Tendangan Terbang', 'melompat menerjang'], ult: ['Lari Kilat', 'bolak-balik secepat kilat'],
      look: { gender: 'wanita', hair: 'kuncir', hairC: '#6b4a2b', skin: '#e0b08c', outfit: 'jersey', top: '#16a34a', pants: 'hotpants', bottom: '#14532d', shoes: 'lari', shoeC: '#f8fafc', hatS: 'none', acc: 'gelang', accC: '#facc15', mouth: 'gigi' },
    },
    ujang: {
      name: 'Pak Ujang', title: 'Koki', hp: 115, speed: 220, jump: 700, move: 'mantul', color: '#ef4444', cd: 3.5,
      moveText: 'Jalan memantul; lompat saat mendarat = tinggi', skill: ['Lempar Wajan', 'melengkung lalu memantul'], ult: ['Kompor Meleduk', 'ledakan besar di sekitarnya'],
      look: { gender: 'pria', hair: 'pendek', hairC: '#3a2a1c', skin: '#c98e66', face: 'kumistebal', outfit: 'celemek', top: '#f8fafc', pants: 'panjang', bottom: '#b91c1c', shoes: 'jepit', hatS: 'koki', hatC: '#f8fafc', mouth: 'lebar' },
    },
  };

  function newFighter(id, side) {
    const c = CHARS[id];
    return {
      id, hp: c.hp, x: side ? 220 : -220, y: 0, vx: 0, vy: 0, face: side ? -1 : 1, energy: 0, cd: 0, state: 'idle', t: 0, prev: 0,
      stun: 0, invuln: 0, jumps: 0, run: 0, tap: { dir: 0, at: -9 }, blink: 0, float: false, air: false, landed: -9, flash: 0, dash: 0, held: false,
    };
  }

  function create(a = 'raka', b = 'sari', rand = Math.random) {
    return { ids: [a, b], wins: [0, 0], round: 1, phase: 'intro', wait: 1.6, time: ROUND, clock: 0, msg: 'Ronde 1', winner: -1, shots: [], fx: [], events: [], shake: 0, rand, p: [newFighter(a, 0), newFighter(b, 1)] };
  }

  const foe = (s, i) => s.p[1 - i];
  const fx = (s, kind, x, y, r, color, life = 0.3) => { s.fx.push({ kind, x, y, r, color, life, max: life }); };

  function damage(s, i, dmg, dir, { kb = 160, lift = 0, stun = 0.22, heavy = false, ult = false } = {}) {
    const t = s.p[i], a = foe(s, i);
    if (s.phase !== 'fight' || t.invuln > 0 || t.state === 'ko') return false;
    const guard = t.state === 'block' && t.face === -dir;
    const armor = !guard && CHARS[t.id].move === 'berat' && !heavy;
    const dealt = guard ? dmg * 0.2 : armor ? dmg * 0.8 : dmg;
    t.hp = max(0, t.hp - dealt);
    t.flash = 0.15;
    // ulti tidak mengisi energi penyerang, supaya tidak beruntun
    if (!ult) a.energy = min(100, a.energy + dealt * 1.7);
    t.energy = min(100, t.energy + dealt * 1.1);
    if (guard) { t.vx = dir * kb * 0.4; s.events.push('block'); }
    else if (armor) { t.vx = dir * kb * 0.25; s.events.push('hit'); }
    else {
      t.state = 'hurt'; t.t = 0; t.stun = stun; t.dash = 0; t.vx = dir * kb; if (lift) t.vy = lift;
      s.events.push('hit');
    }
    fx(s, 'spark', t.x, t.y + 110, guard ? 26 : 42, guard ? '#93c5fd' : '#fde047', 0.18);
    return true;
  }

  // pukulan jarak dekat: range ke depan, height beda tinggi yang masih kena; both = dua sisi
  function strike(s, i, { range = 95, height = 130, dmg, both = false, ...rest }) {
    const f = s.p[i], o = foe(s, i), dx = (o.x - f.x) * f.face;
    if (abs(o.y - f.y) > height) return false;
    if (both ? abs(dx) > range : dx < -30 || dx > range) return false;
    return damage(s, 1 - i, dmg, sign(o.x - f.x) || f.face, rest);
  }

  const shot = (s, i, props) => {
    const f = s.p[i];
    s.shots.push({ owner: i, x: f.x + f.face * 55, y: f.y + 105, vx: 0, vy: 0, g: 0, r: 26, dmg: 10, kb: 180, lift: 0, life: 2, bounce: 0, home: 0, kind: 'orb', color: '#fff', ...props });
  };
  // benar sekali saat waktu melewati `when`
  const at = (prev, t, when) => prev < when && t >= when;
  // benar tiap kelipatan `step` di antara from..to
  const every = (prev, t, from, to, step) => t >= from && t < to && Math.floor((t - from) / step) !== Math.floor((prev - from) / step);

  const ATTACK = { dur: 0.3, run(s, i, prev, t) { if (at(prev, t, 0.1)) strike(s, i, { dmg: 6 }); } };

  const SKILLS = {
    raka: { dur: 0.45, run(s, i, prev, t) { const f = s.p[i]; if (at(prev, t, 0.18)) { shot(s, i, { vx: f.face * 640, dmg: 12, kind: 'wind', color: '#bae6fd', r: 34 }); s.events.push('shot'); } } },
    sari: {
      dur: 0.6, run(s, i, prev, t) {
        if (every(prev, t, 0.05, 0.5, 0.15)) strike(s, i, { range: 125, both: true, dmg: 5, kb: 120, stun: 0.2 });
        if (at(prev, t, 0.05)) fx(s, 'ring', s.p[i].x, s.p[i].y + 100, 130, '#f9a8d4', 0.5);
      },
    },
    bagas: { dur: 0.7, run(s, i, prev, t) { const f = s.p[i]; if (at(prev, t, 0.35)) { shot(s, i, { x: f.x + f.face * 60, y: 24, vx: f.face * 430, dmg: 16, kb: 220, lift: 420, kind: 'rock', color: '#a16207', r: 30 }); s.shake = 0.25; s.events.push('boom'); } } },
    nimas: { dur: 0.35, run(s, i, prev, t) { const f = s.p[i]; if (at(prev, t, 0.1)) { [-150, 0, 150].forEach((vy) => shot(s, i, { vx: f.face * 720, vy, dmg: 5, kb: 90, kind: 'star', color: '#cbd5e1', r: 16, life: 1.1 })); s.events.push('shot'); } } },
    joko: { dur: 0.55, run(s, i, prev, t) { const f = s.p[i]; if (at(prev, t, 0.25)) { shot(s, i, { vx: f.face * 270, home: 260, dmg: 15, kb: 240, kind: 'fire', color: '#fb923c', r: 32, life: 2.6 }); s.events.push('shot'); } } },
    ayu: {
      dur: 0.6, start(s, i) { const f = s.p[i]; f.vy = 430; f.held = 0; },
      run(s, i, prev, t) { const f = s.p[i]; f.vx = f.face * 560; if (t > 0.08 && !f.held && strike(s, i, { range: 90, dmg: 14, kb: 300, lift: 300 })) f.held = 1; },
    },
    ujang: { dur: 0.45, run(s, i, prev, t) { const f = s.p[i]; if (at(prev, t, 0.18)) { shot(s, i, { vx: f.face * 430, vy: 380, g: 1300, bounce: 1, dmg: 14, kb: 240, kind: 'pan', color: '#475569', r: 28, life: 2.4 }); s.events.push('shot'); } } },
  };

  const ULTS = {
    raka: {
      dur: 1.5, run(s, i, prev, t) {
        const f = s.p[i], o = foe(s, i);
        if (t < 0.35) f.vx = abs(o.x - f.x) > 70 ? f.face * 900 : 0;
        if (every(prev, t, 0.3, 1.1, 0.1)) strike(s, i, { range: 120, dmg: 3.4, kb: 70, heavy: true, ult: true });
        if (at(prev, t, 1.25)) strike(s, i, { range: 130, dmg: 12, kb: 420, lift: 560, heavy: true, ult: true });
      },
    },
    sari: {
      dur: 1.7, run(s, i, prev, t) {
        const f = s.p[i], o = foe(s, i);
        f.vx = clamp(o.x - f.x, -1, 1) * 250;
        if (every(prev, t, 0.1, 1.6, 0.15)) {
          fx(s, 'ring', f.x, 60 + s.rand() * 140, 140, '#f9a8d4', 0.35);
          strike(s, i, { range: 140, height: 220, both: true, dmg: 3.6, kb: -60, stun: 0.2, heavy: true, ult: true });
        }
      },
    },
    bagas: {
      dur: 1.4, start(s, i) { s.p[i].vy = 520; },
      run(s, i, prev, t) {
        if (at(prev, t, 0.75)) {
          const o = foe(s, i), f = s.p[i];
          s.shake = 0.7; s.events.push('boom');
          for (let k = -4; k <= 4; k++) fx(s, 'burst', k * 100, 10, 55, '#ca8a04', 0.55);
          if (o.y < 40) damage(s, 1 - i, 34, sign(o.x - f.x) || 1, { kb: 260, lift: 640, stun: 0.6, heavy: true, ult: true });
        }
      },
    },
    nimas: {
      dur: 1.5, run(s, i, prev, t) {
        const f = s.p[i], o = foe(s, i);
        if (every(prev, t, 0.2, 1.4, 0.2)) {
          const side = Math.floor((t - 0.2) / 0.2) % 2 ? 1 : -1;
          fx(s, 'smoke', f.x, f.y + 100, 50, '#6d28d9');
          f.x = clamp(o.x + side * 60, -ARENA, ARENA); f.y = o.y; f.face = sign(o.x - f.x) || -side; f.vx = f.vy = 0;
          fx(s, 'slash', o.x, o.y + 110, 80, '#e9d5ff', 0.2);
          strike(s, i, { range: 160, height: 220, both: true, dmg: 5.4, kb: 20, heavy: true, ult: true });
        }
      },
    },
    joko: {
      dur: 1.2, run(s, i, prev, t) {
        if (every(prev, t, 0.2, 1.15, 0.105)) {
          const o = foe(s, i), x = clamp(o.x + (s.rand() - 0.5) * 260, -ARENA, ARENA);
          shot(s, i, { x, y: 470, vy: -620, dmg: 6.5, kb: 60, kind: 'meteor', color: '#f97316', r: 34, life: 1.2, ult: true });
          s.events.push('shot');
        }
      },
    },
    ayu: {
      dur: 1.6, run(s, i, prev, t) {
        const f = s.p[i], lap = Math.floor(t / 0.4);
        if (lap !== Math.floor(prev / 0.4) || prev === 0) f.held = 0;
        f.face = lap % 2 ? -1 : 1;
        f.x = clamp((lap % 2 ? 1 : -1) * (ARENA - ((t % 0.4) / 0.4) * ARENA * 2), -ARENA, ARENA);
        f.y = 0; f.vx = f.vy = 0;
        if (every(prev, t, 0, 1.6, 0.05)) fx(s, 'smoke', f.x - f.face * 40, 80, 34, '#86efac', 0.25);
        if (!f.held && abs(foe(s, i).x - f.x) < 90 && strike(s, i, { range: 100, height: 150, both: true, dmg: 9, kb: 60, lift: 260, heavy: true, ult: true })) f.held = 1;
      },
    },
    ujang: {
      dur: 1.3, run(s, i, prev, t) {
        const f = s.p[i];
        if (every(prev, t, 0.1, 0.75, 0.12)) fx(s, 'smoke', f.x + (s.rand() - 0.5) * 120, 40 + s.rand() * 120, 30, '#94a3b8');
        if (at(prev, t, 0.8)) {
          s.shake = 0.7; s.events.push('boom');
          fx(s, 'burst', f.x, f.y + 90, 270, '#f97316', 0.6); fx(s, 'burst', f.x, f.y + 110, 180, '#fde047', 0.45);
          strike(s, i, { range: 280, height: 260, both: true, dmg: 34, kb: 520, lift: 520, stun: 0.6, heavy: true, ult: true });
        }
      },
    },
  };

  const MOVES = { attack: () => ATTACK, skill: (id) => SKILLS[id], ult: (id) => ULTS[id] };

  function act(s, i, name) {
    const f = s.p[i];
    f.state = name; f.t = 0; f.run = 0;
    const m = MOVES[name](f.id);
    if (name === 'skill') f.cd = CHARS[f.id].cd;
    if (name === 'ult') { f.energy = 0; f.invuln = m.dur; s.events.push('ult'); s.msg = CHARS[f.id].ult[0] + '!'; s.msgT = 1.1; }
    if (m.start) m.start(s, i);
  }

  /* input: { left, right, up, down (ditahan), jump, attack, skill, ult (sekali tekan), tapLeft, tapRight } */
  function control(s, i, input, dt) {
    const f = s.p[i], o = foe(s, i), c = CHARS[f.id], ground = f.y <= 0;
    if (f.state === 'hurt') { if (f.t >= f.stun) { f.state = 'idle'; f.t = 0; } return; }
    if (MOVES[f.state]) {
      const m = MOVES[f.state](f.id);
      m.run(s, i, f.prev, f.t);
      if (f.t >= m.dur) { f.state = 'idle'; f.t = 0; f.vx = 0; }
      else if (f.state === 'attack' && ground) f.vx *= 0.8;
      return;
    }
    if (input.ult && f.energy >= 100) return act(s, i, 'ult');
    if (input.skill && f.cd <= 0) return act(s, i, 'skill');
    if (input.attack) return act(s, i, 'attack');
    if (input.down && ground) { f.state = 'block'; f.vx *= 0.8; f.run = 0; if (o.x !== f.x) f.face = sign(o.x - f.x); return; }
    f.state = 'idle';
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    // teleport: ketuk arah dua kali
    const tap = input.tapRight ? 1 : input.tapLeft ? -1 : 0;
    if (tap) {
      if (c.move === 'teleport' && f.tap.dir === tap && s.clock - f.tap.at < 0.3 && f.blink <= 0) {
        fx(s, 'smoke', f.x, f.y + 100, 60, '#6d28d9');
        f.x = clamp(f.x + tap * 210, -ARENA, ARENA); f.blink = 0.8; f.invuln = max(f.invuln, 0.2);
        fx(s, 'smoke', f.x, f.y + 100, 60, '#a78bfa');
        s.events.push('blink');
      }
      f.tap = { dir: tap, at: s.clock };
    }
    let speed = c.speed;
    if (c.move === 'sprint') { f.run = dir && dir === sign(f.vx || dir) ? min(1, f.run + dt / 0.9) : 0; speed *= 1 + f.run; }
    if (c.move === 'udara' && f.dash > 0) { f.dash -= dt; f.vy = 0; f.vx = f.face * 620; return; }
    f.vx = dir * speed;
    if (o.x !== f.x) f.face = sign(o.x - f.x);
    if (c.move === 'mantul' && dir && ground) f.vy = 210;
    if (input.jump) {
      // memantul: tombol lompat saat baru mendarat (atau sedang berjalan memantul rendah) melompat lebih tinggi
      const bounce = c.move === 'mantul' && s.clock - f.landed < 0.25;
      if (ground || (c.move === 'mantul' && f.y < 30 && f.jumps === 0)) { f.vy = c.jump * (bounce ? 1.28 : 1); f.jumps = 1; s.events.push('jump'); }
      else if (c.move === 'dobel' && f.jumps < 2) { f.vy = c.jump * 0.85; f.jumps = 2; fx(s, 'ring', f.x, f.y + 20, 50, '#fde68a'); s.events.push('jump'); }
      else if (c.move === 'udara' && f.jumps < 2) { f.jumps = 2; f.dash = 0.22; if (dir) f.face = dir; fx(s, 'smoke', f.x, f.y + 90, 45, '#f9a8d4'); s.events.push('blink'); }
    }
    f.float = c.move === 'melayang' && !!input.up && f.y > 0 && f.vy < 0;
    return null;
  }

  function physics(s, i, dt) {
    const f = s.p[i], c = CHARS[f.id], airborne = f.y > 0;
    f.vy -= GRAV * dt;
    if (f.float) f.vy = max(f.vy, -110);
    f.x = clamp(f.x + f.vx * dt, -ARENA, ARENA);
    f.y += f.vy * dt;
    if (f.y > 80) f.air = true;
    if (f.y <= 0) {
      f.y = 0; f.vy = 0; f.jumps = 0; f.float = false;
      if (airborne) f.landed = s.clock;
      if (f.air && c.move === 'berat' && f.state !== 'hurt' && f.state !== 'ult') {
        fx(s, 'ring', f.x, 15, 130, '#d6a55c', 0.35); s.shake = max(s.shake, 0.18); s.events.push('boom');
        strike(s, i, { range: 120, height: 60, both: true, dmg: 5, kb: 220, lift: 260 });
      }
      f.air = false;
      if (f.state === 'hurt' || f.state === 'ko') f.vx *= max(0, 1 - dt * 7);
    }
  }

  function shots(s, dt) {
    for (const q of [...s.shots]) {
      const o = foe(s, q.owner);
      q.life -= dt;
      if (q.home) { q.vy += clamp(o.y + 105 - q.y, -1, 1) * q.home * dt; q.vx += clamp(o.x - q.x, -1, 1) * q.home * dt; }
      q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.bounce && q.y < q.r && q.vy < 0) { q.bounce--; q.y = q.r; q.vy = -q.vy * 0.75; }
      // badan dianggap kapsul: lebar ±35, tinggi 0..200
      const hit = abs(q.x - o.x) < q.r + 35 && q.y > o.y - q.r && q.y < o.y + 200 + q.r;
      const landed = hit && damage(s, 1 - q.owner, q.dmg, sign(q.vx) || sign(o.x - q.x) || 1, { kb: q.kb, lift: q.lift, ult: q.ult, heavy: q.ult });
      const ground = q.kind === 'meteor' && q.y <= 10;
      if (ground) fx(s, 'burst', q.x, 14, 55, '#fb923c', 0.3);
      if (landed || ground || q.life <= 0 || abs(q.x) > ARENA + 60 || q.y < -40) s.shots.splice(s.shots.indexOf(q), 1);
    }
  }

  function nextRound(s) {
    s.round++;
    s.p = s.ids.map(newFighter);
    Object.assign(s, { phase: 'intro', wait: 1.4, time: ROUND, msg: 'Ronde ' + s.round, shots: [], fx: [] });
  }

  function endRound(s) {
    const ratio = s.p.map((f) => f.hp / CHARS[f.id].hp);
    const win = ratio[0] === ratio[1] ? -1 : ratio[0] > ratio[1] ? 0 : 1;
    if (win >= 0) s.wins[win]++;
    s.p.forEach((f) => { if (f.hp <= 0) { f.state = 'ko'; f.t = 0; f.vy = 300; } else { f.state = 'idle'; f.vx = 0; } });
    s.shots = [];
    s.msg = win < 0 ? 'Seri!' : s.p.some((f) => f.hp <= 0) ? 'K.O.!' : 'Waktu habis';
    s.events.push('ko');
    if (win >= 0 && s.wins[win] >= WINS) { s.phase = 'end'; s.winner = win; s.msg = CHARS[s.ids[win]].name + ' menang!'; } else { s.phase = 'ko'; s.wait = 2.2; }
  }

  function step(s, inputs, dt) {
    s.clock += dt;
    s.shake = max(0, s.shake - dt);
    s.fx.forEach((e) => { e.life -= dt; });
    s.fx = s.fx.filter((e) => e.life > 0).slice(-40);
    if (s.msgT > 0 && (s.msgT -= dt) <= 0 && s.phase === 'fight') s.msg = '';
    if (s.phase === 'intro') {
      if ((s.wait -= dt) <= 0) { s.phase = 'fight'; s.msg = 'Mulai!'; s.msgT = 0.7; }
      return s;
    }
    s.p.forEach((f, i) => {
      f.prev = f.t; f.t += dt; f.flash = max(0, f.flash - dt); f.cd = max(0, f.cd - dt); f.invuln = max(0, f.invuln - dt); f.blink = max(0, f.blink - dt);
      if (s.phase === 'fight') control(s, i, inputs[i] || {}, dt);
      physics(s, i, dt);
    });
    // badan tidak saling menembus
    const [a, b] = s.p, gap = b.x - a.x;
    if (abs(gap) < 60 && abs(b.y - a.y) < 140 && a.state !== 'ult' && b.state !== 'ult') {
      const push = (60 - abs(gap)) / 2, dir = sign(gap) || 1;
      a.x = clamp(a.x - dir * push, -ARENA, ARENA); b.x = clamp(b.x + dir * push, -ARENA, ARENA);
    }
    if (s.phase === 'fight') {
      shots(s, dt);
      s.time = max(0, s.time - dt);
      if (a.hp <= 0 || b.hp <= 0 || s.time <= 0) endRound(s);
    } else if (s.phase === 'ko' && (s.wait -= dt) <= 0) nextRound(s);
    return s;
  }

  /* ---------- komputer ---------- */
  function cpu(rand = Math.random) {
    let wait = 0, plan = {};
    return (s, i, dt) => {
      // tombol sekali tekan hanya berlaku satu frame
      const held = { left: plan.left, right: plan.right, up: plan.up, down: plan.down };
      if ((wait -= dt) > 0) return held;
      wait = 0.16 + rand() * 0.18;
      const f = s.p[i], o = foe(s, i), dx = o.x - f.x, far = abs(dx), toward = dx > 0 ? 'right' : 'left', away = dx > 0 ? 'left' : 'right';
      const incoming = s.shots.some((q) => q.owner !== i && abs(q.x - f.x) < 190);
      plan = {};
      if (f.energy >= 100 && (f.id !== 'ujang' || far < 240) && (f.id !== 'raka' || far < 320)) plan.ult = true;
      else if (incoming && rand() < 0.55) { if (rand() < 0.5) { plan.jump = true; plan.up = true; } else plan.down = true; }
      else if (o.state === 'attack' && far < 110 && rand() < 0.4) plan.down = true;
      else if (f.cd <= 0 && rand() < 0.35 && (f.id === 'sari' ? far < 130 : f.id === 'ayu' ? far < 300 : far > 120)) plan.skill = true;
      else if (far < 100) { if (rand() < 0.7) plan.attack = true; else plan[away] = true; }
      else {
        plan[toward] = true;
        if (rand() < 0.15) { plan.jump = true; plan.up = true; }
        if (f.id === 'nimas' && far > 240 && rand() < 0.25) { f.tap = { dir: sign(dx), at: s.clock }; plan[dx > 0 ? 'tapRight' : 'tapLeft'] = true; }
      }
      return plan;
    };
  }

  const api = { CHARS, ARENA, WINS, create, step, damage, cpu };
  if (typeof window !== 'undefined') window.DDFighter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

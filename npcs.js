/* Kegiatan warga di luar rumah. Logika murni (tanpa three.js): outdoor.js hanya menerapkan n.pose ke avatar.
   Warga berjalan di jalur persegi; sutradara mengumpulkan beberapa yang berdekatan untuk satu kegiatan acak. */
(() => {
  const { sin, cos, abs, max, min, PI, floor, atan2, hypot } = Math;
  const face = (dx, dz) => atan2(-dx, -dz);
  const around = (a, b, p) => ((a - b) % p + p * 1.5) % p - p / 2;
  const line = (gap, lat = 0) => (i, n) => ({ ds: (i - (n - 1) / 2) * gap, lat });
  const turn = (list, t, every) => list[floor(t / every) % list.length];
  const swing = (p, phase, amp) => { const s = sin(phase) * amp; p.legX[0] = s; p.legX[1] = -s; p.armX[0] = -s * 0.8; p.armX[1] = s * 0.8; };

  const CHAT = ['Eh, tahu gak?', 'Masa sih?', 'Hahaha!', 'Serius?', 'Iya lho', 'Nanti sore ya', 'Wah, mantap'];
  const ANGRY = ['Kamu duluan!', 'Enak aja!', '💢', 'Kok gitu?!', 'Bukan aku!'];

  /* n: [min, maks] orang · dur: lama (detik) · wet: tetap dilakukan saat hujan · move: kecepatan bila bergerak
     slot(i, n): posisi di jalur · pose(p, i, t, act): gaya orang ke-i pada detik t */
  const ACTS = {
    ngobrol: { n: [2, 3], dur: [12, 22], wet: true, slot: line(0.95), pose(p, i, t, a) {
      const talker = floor(t / 2.2) % a.members.length;
      if (i === talker) { p.armX[0] = 0.7 + sin(t * 5) * 0.35; p.armOut[0] = 0.25; p.say = turn(CHAT, t + a.seed * 7, 2.2); } else p.y = abs(sin(t * 2 + i)) * 0.015;
    } },
    tos: { n: [2, 2], dur: [6, 9], wet: false, slot: line(0.85), pose(p, i, t) {
      const c = t % 2.4;
      if (c < 1.2) { const up = sin((c / 1.2) * PI); p.armX[0] = 2.5 * up; p.y = up * 0.18; if (up > 0.9) p.say = 'Tos!'; } else { p.armOut[1] = 2.6; p.armX[1] = sin(t * 9) * 0.4; p.say = i ? null : 'Halo!'; }
    } },
    kejar: { n: [2, 3], dur: [10, 18], wet: true, run: true, move: 3.6, slot: (i) => ({ ds: -i * 2, lat: 0 }), pose(p, i, t) {
      swing(p, t * 13 + i * 2, 1);
      p.y = abs(sin(t * 13 + i * 2)) * 0.08;
      if (i) { p.armX[0] = 1.5; p.armX[1] = 1.4; p.ds = sin(t * 0.9 + i) * 0.7; p.say = i === 1 && t % 4 < 1.6 ? 'Tunggu!!' : null; } else { p.lat = sin(t * 2.3) * 0.5; p.say = t % 5 > 3.6 ? 'Wlee 😝' : null; }
    } },
    jogging: { n: [1, 2], dur: [14, 24], wet: false, run: true, move: 2.4, slot: line(0.1, 0), pose(p, i, t, a) {
      swing(p, t * 9 + i, 0.75);
      p.armX[0] += 0.6; p.armX[1] += 0.6; p.lat = (i - (a.members.length - 1) / 2) * 0.8; p.y = abs(sin(t * 9 + i)) * 0.07;
      p.say = t % 7 < 1.4 && !i ? 'Hosh… hosh…' : null;
    } },
    baris: { n: [3, 4], dur: [14, 22], wet: true, move: 0.9, slot: (i) => ({ ds: -i * 0.9, lat: 0 }), pose(p, i, t) {
      const s = sin(t * 5);
      p.legX[0] = max(0, s) * 1.3; p.legX[1] = max(0, -s) * 1.3; p.armX[0] = -s * 1.2; p.armX[1] = s * 1.2;
      if (!i && t % 3 < 1.2) p.say = turn(['Kiri!', 'Kanan!'], t, 3);
    } },
    joget: { n: [1, 3], dur: [10, 18], wet: false, slot: line(1.1), pose(p, i, t, a) {
      const b = t * 6 + a.seed * 9;
      p.armOut[0] = 1.7 + sin(b) * 0.9; p.armOut[1] = 1.7 - sin(b) * 0.9; p.y = abs(sin(b)) * 0.13; p.legOut[0] = max(0, sin(b)) * 0.35; p.legOut[1] = max(0, -sin(b)) * 0.35;
      p.yaw += t % 6 > 4.5 ? ((t % 6) - 4.5) / 1.5 * PI * 2 : sin(b / 2) * 0.4;
      if (i === 0) p.say = turn(['🎶', '🕺', '🎵'], t, 1.5);
    } },
    ngamen: { n: [2, 4], dur: [16, 26], wet: false, slot: (i, n) => (i ? { ds: (i - n / 2) * 0.9, lat: -0.45 } : { ds: 0, lat: 0.55 }), pose(p, i, t) {
      if (!i) { p.armX[0] = 0.8; p.armX[1] = 0.8 + sin(t * 10) * 0.25; p.armOut[1] = -0.25; p.y = abs(sin(t * 3)) * 0.04; p.say = turn(['🎸 La la la~', '🎵 Nana nanaa', '🎤 Ooo~'], t, 2.4); } else { const clap = abs(sin(t * 6 + i)); p.armX[0] = p.armX[1] = 1.35; p.armOut[0] = p.armOut[1] = clap * 0.35 - 0.3; if (i === 1 && t % 8 > 6.5) p.say = 'Lagi! 👏'; }
    } },
    foto: { n: [2, 4], dur: [9, 14], wet: true, slot: (i, n) => (i ? { ds: (i - n / 2) * 0.8, lat: -0.35 } : { ds: 0, lat: 0.9 }), pose(p, i, t) {
      if (!i) { p.armX[0] = p.armX[1] = 1.75; p.armOut[0] = p.armOut[1] = -0.3; p.say = t % 4 < 1 ? 'Cheese!' : t % 4 < 1.5 ? '📸' : null; } else { p.armOut[i % 2] = 2.4; if (i % 2) p.legOut[0] = 0.25; if (i === 1 && t % 4 > 2.5) p.say = '✌️'; }
    } },
    lempar: { n: [2, 2], dur: [12, 20], wet: false, ball: true, slot: line(3.6), pose(p, i, t) {
      const k = (t % 2.4) / 1.2, throwing = (i === 0 ? k : k - 1), catching = (i === 0 ? 2 - k : 1 - k);
      if (throwing >= 0 && throwing < 0.3) p.armX[0] = 2.6 - throwing * 5;
      else if (catching >= 0 && catching < 0.35) { p.armX[0] = p.armX[1] = 1.4; }
    } },
    bertengkar: { n: [2, 2], dur: [8, 13], wet: true, slot: line(0.8), pose(p, i, t, a) {
      const mine = floor(t / 1.6) % 2 === i;
      if (mine) { p.armX[0] = 1.5 + sin(t * 14) * 0.25; p.y = abs(sin(t * 9)) * 0.09; p.say = turn(ANGRY, t + a.seed * 5, 1.6); } else { p.armOut[0] = p.armOut[1] = 0.55; p.roll = sin(t * 10) * 0.04; }
    } },
    senam: { n: [1, 4], dur: [14, 24], wet: false, slot: line(1.4), pose(p, i, t) {
      const k = (1 - cos(t * 5)) / 2;
      p.armOut[0] = p.armOut[1] = k * 2.8; p.legOut[0] = p.legOut[1] = k * 0.4; p.y = abs(sin(t * 5)) * 0.15;
      if (!i) p.say = `${floor(t * 5 / PI / 2) % 8 + 1}!`;
    } },
    pushup: { n: [1, 2], dur: [12, 20], wet: false, slot: line(1.9), along: true, pose(p, i, t, a) {
      const k = (1 - cos(t * 2.8 + i)) / 2;
      p.tilt = -1.16 - k * 0.24; p.y = 0.04; p.armX[0] = p.armX[1] = -p.tilt;
      if (!i) p.say = `💪 ${floor(t * 2.8 / PI / 2) + 1 + floor(a.seed * 20)}`;
    } },
    duduk: { n: [1, 3], dur: [14, 28], wet: false, slot: line(0.85, -0.4), pose(p, i, t) {
      p.y = -0.74; p.legX[0] = 1.5; p.legX[1] = 1.45; p.armX[0] = p.armX[1] = -0.35;
      if (!i) { p.armX[1] = 1.1 + max(0, sin(t * 1.3)) * 0.9; p.say = t % 9 < 2 ? turn(['☕ Ahh…', '🍢 Enak', 'Capek juga'], t, 9) : null; }
    } },
    rebahan: { n: [1, 1], dur: [14, 26], wet: false, slot: line(1), along: true, pose(p, i, t) {
      p.tilt = PI / 2; p.y = 0.16 + sin(t * 1.6) * 0.012; p.armX[0] = p.armX[1] = 2.9; p.legX[1] = 0.25;
      p.say = turn(['💤', 'z z z'], t, 2);
    } },
    tersandung: { n: [1, 2], dur: [7, 7], wet: false, slot: line(1.1), along: true, pose(p, i, t) {
      if (i) { if (t > 1.2 && t < 5) { p.armX[0] = 1.3; p.say = 'Kamu gak apa-apa?'; } return; }
      const fall = t < 0.5 ? t * 2 : t < 3.5 ? 1 : max(0, 1 - (t - 3.5));
      p.tilt = -fall * 1.45; p.y = fall * 0.15; p.armX[0] = p.armX[1] = fall * 2.6;
      p.say = t < 1.6 ? 'Aduh! 💫' : t > 5 ? 'Hehe…' : null;
    } },
  };

  /* people: [{ path, s, dir, v }] · point(path, s) → { x, z, dx, dz } · length(path) */
  function create(people, { point, length, rand = Math.random }) {
    const acts = [];
    let wait = 0;
    people.forEach((n) => Object.assign(n, { act: null, lat: 0, rest: 0, step: rand() * 6, yaw: null, pose: null }));

    const spot = (path, s, lat) => { const q = point(path, s); return { x: q.x - q.dz * lat, z: q.z + q.dx * lat, q }; };
    const release = (a) => { a.members.forEach((n) => { n.act = null; n.rest = 6 + rand() * 10; }); acts.splice(acts.indexOf(a), 1); };

    function start(key, active = people.length) {
      const def = ACTS[key];
      const free = people.slice(0, active).filter((n) => !n.act && n.rest <= 0);
      for (let tries = 0; tries < 8 && free.length; tries++) {
        const lead = free[floor(rand() * free.length)], L = length(lead.path);
        if (acts.some((a) => a.path === lead.path && abs(around(a.s, lead.s, L)) < 7)) continue;
        const near = free.filter((n) => n.path === lead.path && abs(around(n.s, lead.s, L)) < 16)
          .sort((a, b) => abs(around(a.s, lead.s, L)) - abs(around(b.s, lead.s, L)));
        if (near.length < def.n[0]) continue;
        const count = min(near.length, def.n[0] + floor(rand() * (def.n[1] - def.n[0] + 1)));
        const a = { key, def, path: lead.path, s: lead.s, dir: lead.dir, members: near.slice(0, count), go: false, t: 0, wait: 0, dur: def.dur[0] + rand() * (def.dur[1] - def.dur[0]), seed: rand(), ball: null };
        a.members.forEach((n) => { n.act = a; });
        acts.push(a);
        return a;
      }
      return null;
    }

    function direct(active, wet) {
      const ok = Object.keys(ACTS).filter((k) => !wet || ACTS[k].wet);
      const fresh = ok.filter((k) => !acts.some((a) => a.key === k));
      const list = fresh.length ? fresh : ok;
      start(list[floor(rand() * list.length)], active);
    }

    const blank = () => ({ x: 0, z: 0, yaw: 0, y: 0, tilt: 0, roll: 0, ds: 0, lat: 0, legX: [0, 0], legOut: [0, 0], armX: [0, 0], armOut: [0, 0], say: null, umbrella: true });

    // berjalan menyusuri jalur menuju target; true bila sudah sampai
    function approach(n, target, lat, dt, speed) {
      const d = around(target, n.s, length(n.path)), move = min(abs(d), speed * dt);
      n.s += Math.sign(d) * move;
      n.lat += max(-dt, min(dt, lat - n.lat));
      return abs(d) - move < 0.05 && abs(lat - n.lat) < 0.05;
    }

    function walker(n, dt, p) {
      const L = length(n.path);
      const blocked = acts.some((a) => a.go && !a.def.move && a.path === n.path && abs(around(a.s, n.s, L)) < a.members.length * 1.2 + 1);
      n.s += n.dir * n.v * dt;
      n.lat += max(-dt * 1.5, min(dt * 1.5, (blocked ? 1.25 : 0) - n.lat));
      n.step += dt * n.v * 4.6;
      swing(p, n.step, 0.55);
    }

    function update(dt, { active = people.length, wet = false } = {}) {
      for (const a of [...acts]) if ((wet && !a.def.wet) || a.members.some((n) => people.indexOf(n) >= active)) release(a);
      if ((wait -= dt) <= 0) {
        wait = 0.6 + rand();
        if (acts.length < Math.ceil(active / 4)) direct(active, wet);
      }
      const heading = new Map();
      for (const a of [...acts]) {
        const { def } = a, count = a.members.length, sign = def.move ? a.dir : 1;
        const slots = a.members.map((_, i) => def.slot(i, count));
        if (a.go) {
          a.t += dt;
          if (def.move) a.s += a.dir * def.move * dt;
          if (a.t >= a.dur) { release(a); continue; }
        } else {
          let ready = true;
          a.members.forEach((n, i) => {
            const before = n.s;
            if (!approach(n, a.s + slots[i].ds * sign, slots[i].lat, dt, def.run ? 3 : 1.8)) ready = false;
            const moved = around(n.s, before, length(n.path));
            n.step += abs(moved) * 4.6;
            heading.set(n, { moved });
          });
          a.wait += dt;
          if (ready) a.go = true; else if (a.wait > 15) release(a);
        }
      }
      people.forEach((n, i) => {
        const p = blank(), a = n.act;
        n.rest = max(0, n.rest - dt);
        if (i >= active) { n.pose = null; return; }
        let along = n.dir, look = null, snap = false;
        if (!a) walker(n, dt, p);
        else if (!a.go) {
          const m = heading.get(n)?.moved || 0;
          if (abs(m) > 1e-4) { swing(p, n.step, 0.55); along = Math.sign(m); } else look = a;
        } else {
          const k = a.members.indexOf(n), slot = a.def.slot(k, a.members.length), sign = a.def.move ? a.dir : 1;
          along = a.def.move ? a.dir : k % 2 ? -1 : 1;
          n.s = a.s + slot.ds * sign;
          n.lat = slot.lat;
          if (!a.def.move && !a.def.along) look = a;
          const q = point(n.path, n.s);
          p.yaw = look && a.members.length > 1 ? null : face(q.dx * along, q.dz * along);
          snap = a.key === 'joget';
        }
        const here = spot(n.path, n.s, n.lat);
        if (look) {
          const mid = spot(look.path, look.s, 0);
          let dx = mid.x - here.x, dz = mid.z - here.z;
          // penonton menghadap pemusik/juru foto, sendirian atau di titik tengah: menghadap halaman
          if (look.key === 'ngamen' || look.key === 'foto') {
            const star = spot(look.path, look.s + look.def.slot(0, look.members.length).ds, look.def.slot(0, look.members.length).lat);
            const first = look.members[0] === n;
            const to = first ? spot(look.path, look.s, -0.4) : star;
            dx = to.x - here.x; dz = to.z - here.z;
          }
          if (hypot(dx, dz) < 0.2) { dx = -here.x; dz = -here.z; }
          p.yaw = face(dx, dz);
        } else if (!a || !a.go) p.yaw = face(here.q.dx * along, here.q.dz * along);
        if (a && a.go) {
          a.def.pose(p, a.members.indexOf(n), a.t, a);
          if (a.def.run) p.umbrella = false;
        }
        const end = p.ds || p.lat ? spot(n.path, n.s + p.ds * (a ? a.dir : 1), n.lat + p.lat) : here;
        p.x = end.x; p.z = end.z;
        if (p.tilt || p.y < -0.2) p.umbrella = false;
        if (n.yaw === null || snap) n.yaw = p.yaw;
        else n.yaw += around(p.yaw, n.yaw, PI * 2) * min(1, dt * 9);
        p.yaw = n.yaw;
        n.pose = p;
      });
      for (const a of acts) {
        if (!a.def.ball || !a.go) continue;
        const [m, o] = a.members.map((n) => n.pose);
        const k = (a.t % 2.4) / 1.2, f = k < 1 ? k : 2 - k;
        a.ball = { x: m.x + (o.x - m.x) * f, z: m.z + (o.z - m.z) * f, y: 1.25 + sin(f * PI) * 1.4 };
      }
    }

    return { update, start, acts };
  }

  const api = { create, ACTS };
  if (typeof window !== 'undefined') window.DDNpcs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

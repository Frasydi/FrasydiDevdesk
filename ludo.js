/* Meja ludo: 4 warna, 4 bidak. Keluar markas butuh angka 6; angka 6, menangkap lawan, atau sampai di rumah
   memberi giliran lagi. Kursi & jaringannya menumpang kerangka party.js (kursi kosong dimainkan komputer). */
(() => {
  const P = typeof window === 'undefined' ? require('./party.js') : window.DDParty;

  // petak 15x15 [kolom, baris]; lintasan 52 kotak searah jarum jam, mulai dari kotak keluar merah
  const run = (c, r, dc, dr, n) => Array.from({ length: n }, (_, i) => [c + dc * i, r + dr * i]);
  const TRACK = [...run(1, 6, 1, 0, 5), ...run(6, 5, 0, -1, 6), [7, 0], ...run(8, 0, 0, 1, 6), ...run(9, 6, 1, 0, 6), [14, 7],
    ...run(14, 8, -1, 0, 6), ...run(8, 9, 0, 1, 6), [7, 14], ...run(6, 14, 0, -1, 6), ...run(5, 8, -1, 0, 6), [0, 7], [0, 6]];
  const HOME = [run(1, 7, 1, 0, 6), run(7, 1, 0, 1, 6), run(13, 7, -1, 0, 6), run(7, 13, 0, -1, 6)];
  const YARD = [[2.5, 2.5], [11.5, 2.5], [11.5, 11.5], [2.5, 11.5]];
  const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
  const END = 56; // 0..50 lintasan bersama, 51..55 lorong rumah, 56 sampai
  const NAMES = ['Merah', 'Hijau', 'Kuning', 'Biru'];
  const COLORS = ['#dc2626', '#16a34a', '#eab308', '#2563eb'];
  const TIME = { roll: 0.8, step: 0.15 };

  const square = (seat, p) => (p >= 0 && p <= 50 ? (seat * 13 + p) % 52 : -1);
  const create = () => ({ tok: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]), turn: 0, die: 0, rolls: 0, sixes: 0, choose: [], moves: 0, winner: null, wait: 0, msg: '' });
  const movable = (s, seat, die) => [0, 1, 2, 3].filter((i) => {
    const p = s.tok[seat][i];
    return p < 0 ? die === 6 : p + die <= END;
  });
  const victims = (s, seat, to) => {
    const at = square(seat, to), out = [];
    if (at < 0 || SAFE.includes(at)) return out;
    s.tok.forEach((list, other) => { if (other !== seat) list.forEach((p, i) => { if (square(other, p) === at) out.push([other, i]); }); });
    return out;
  };
  const pass = (s) => { s.turn = (s.turn + 1) % 4; s.sixes = 0; };

  function apply(s, seat, i) {
    const from = s.tok[seat][i], to = from < 0 ? 0 : from + s.die, hit = victims(s, seat, to);
    s.tok[seat][i] = to; s.choose = []; s.moves++;
    hit.forEach(([other, k]) => { s.tok[other][k] = -1; });
    s.msg = hit.length ? NAMES[seat] + ' menangkap ' + NAMES[hit[0][0]] + '!' : to === END ? 'Satu bidak ' + NAMES[seat] + ' sampai!' : '';
    if (s.tok[seat].every((p) => p === END)) s.winner = seat;
    else if (s.die !== 6 && !hit.length && to !== END) pass(s);
  }

  function roll(s, seat, rnd = Math.random) {
    if (s.winner !== null || seat !== s.turn || s.wait > 0 || s.choose.length) return false;
    s.die = 1 + Math.floor(rnd() * 6); s.rolls++; s.msg = '';
    s.sixes = s.die === 6 ? s.sixes + 1 : 0;
    s.wait = TIME.roll + 0.3;
    if (s.sixes === 3) { s.msg = 'Tiga kali angka 6: giliran hangus'; pass(s); return true; }
    const list = movable(s, seat, s.die);
    if (!list.length) { s.msg = NAMES[seat] + ' tidak bisa jalan'; if (s.die !== 6) pass(s); return true; }
    // pilihan yang hasilnya sama langsung dijalankan
    if (list.every((i) => s.tok[seat][i] === s.tok[seat][list[0]])) { s.wait += TIME.step * s.die; apply(s, seat, list[0]); } else s.choose = list;
    return true;
  }
  function move(s, seat, i) {
    if (s.winner !== null || seat !== s.turn || s.wait > 0 || !s.choose.includes(i)) return false;
    s.wait = TIME.step * s.die + 0.4;
    apply(s, seat, i);
    return true;
  }

  // ada lawan 1..6 kotak di belakang kotak ini
  function danger(s, seat, p) {
    const at = square(seat, p);
    if (at < 0 || SAFE.includes(at)) return false;
    return s.tok.some((list, other) => other !== seat && list.some((q) => {
      const from = square(other, q);
      if (from < 0) return false;
      const gap = (at - from + 52) % 52;
      return gap >= 1 && gap <= 6 && q + gap <= 50;
    }));
  }
  function cpuPick(s) {
    const seat = s.turn;
    const score = (i) => {
      const p = s.tok[seat][i], to = p < 0 ? 0 : p + s.die;
      return (victims(s, seat, to).length ? 100 : 0) + (to === END ? 80 : 0) + (p < 0 ? 60 : 0) + (p <= 50 && to > 50 ? 40 : 0)
        + (SAFE.includes(square(seat, to)) ? 20 : 0) + (p >= 0 && danger(s, seat, p) ? 30 : 0) - (danger(s, seat, to) ? 35 : 0) + to * 0.2;
    };
    return s.choose.slice().sort((a, b) => score(b) - score(a))[0];
  }

  function simulate(id, t, dt, env) {
    const s = t.s;
    s.wait = Math.max(0, s.wait - dt);
    if (env.guest || !env.humans || s.winner !== null || t.seats[s.turn] !== null || s.wait > 0) { t.think = 0; return; }
    t.think = (t.think || 0) + dt;
    if (t.think < 0.8) return;
    t.think = 0;
    if (s.choose.length) move(s, s.turn, cpuPick(s)); else roll(s, s.turn);
    env.broadcast();
  }

  /* ---------- model ---------- */
  const CELL = 0.056, TOP = 0.527, DIE = 0.07, DIE_REST = [0.49, TOP + DIE / 2, 0];
  const xz = (c, r) => [(c - 7) * CELL, (r - 7) * CELL];
  // arah duduk tiap warna: markasnya ada di kiri depan pemain itu
  const FACING = [-Math.PI / 2, Math.PI, Math.PI / 2, 0];

  function drawBoard(c) {
    const k = 640 / 15, cell = (x, y, fill) => { c.fillStyle = fill; c.fillRect(x * k, y * k, k, k); c.strokeRect(x * k, y * k, k, k); };
    c.fillStyle = '#d9d3c3'; c.fillRect(0, 0, 640, 640);
    c.strokeStyle = '#475569'; c.lineWidth = 2;
    TRACK.forEach(([x, y], i) => {
      cell(x, y, i % 13 === 0 ? COLORS[i / 13] : '#d9d3c3');
      if (SAFE.includes(i)) { c.fillStyle = '#1e293b'; c.font = '600 28px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', (x + 0.5) * k, (y + 0.5) * k + 2); }
    });
    HOME.forEach((list, seat) => list.slice(0, 5).forEach(([x, y]) => cell(x, y, COLORS[seat])));
    [[0, 0], [9, 0], [9, 9], [0, 9]].forEach(([x, y], seat) => {
      c.fillStyle = COLORS[seat]; c.fillRect(x * k, y * k, 6 * k, 6 * k);
      c.fillStyle = '#d9d3c3'; c.fillRect((x + 1) * k, (y + 1) * k, 4 * k, 4 * k);
    });
    [[6, 6, 6, 9], [6, 6, 9, 6], [9, 6, 9, 9], [6, 9, 9, 9]].forEach(([x1, y1, x2, y2], seat) => {
      c.fillStyle = COLORS[seat]; c.beginPath(); c.moveTo(x1 * k, y1 * k); c.lineTo(x2 * k, y2 * k); c.lineTo(7.5 * k, 7.5 * k); c.fill();
    });
  }

  function build(T) {
    const { box, dyn, canvasMap, face, pips } = window.DDPartyApp;
    const g = new T.Group(), wood = 0x7c4a2a;
    box(T, g, 1.06, 0.05, 0.9, wood, 0, TOP - 0.03, 0);
    [-1, 1].forEach((x) => [-1, 1].forEach((z) => box(T, g, 0.06, 0.48, 0.06, wood, x * 0.44, 0.24, z * 0.38)));
    const board = face(T, g, CELL * 15, CELL * 15, canvasMap(T, 640, 640, drawBoard), TOP);
    // diredam agar tidak silau saat bloom menyala
    board.material.color.setHex(0xb4b4b4); board.material.roughness = 1;
    COLORS.forEach((color, seat) => {
      for (let i = 0; i < 4; i++) {
        const side = new T.MeshStandardMaterial({ color, roughness: 0.4 });
        const top = new T.MeshStandardMaterial({ roughness: 0.6, map: canvasMap(T, 64, 64, (c) => {
          c.fillStyle = color; c.fillRect(0, 0, 64, 64);
          c.fillStyle = '#f8fafc'; c.beginPath(); c.arc(32, 32, 22, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#0f172a'; c.font = '800 32px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), 32, 34);
        }) });
        const m = new T.Mesh(new T.CylinderGeometry(0.018, 0.023, 0.04, 16), [side, top, side]);
        const [x, z] = xz(...yardCell(seat, i));
        m.position.set(x, TOP + 0.02, z);
        m.name = 't' + seat + i; m.userData.ownMap = true; g.add(dyn(m));
      }
    });
    const die = new T.Mesh(new T.BoxGeometry(DIE, DIE, DIE), P.DIE_FACES.map((n) => new T.MeshStandardMaterial({ roughness: 0.9, color: 0xb4b4b4, map: pips(T, n) })));
    die.position.set(...DIE_REST); die.name = 'die'; die.userData.ownMap = true; g.add(dyn(die));
    return g;
  }
  const yardCell = (seat, i) => [YARD[seat][0] + (i % 2 ? 0.9 : -0.9), YARD[seat][1] + (i < 2 ? -0.9 : 0.9)];

  // posisi bidak di papan untuk progres p
  function spot(seat, i, p) {
    if (p < 0) return xz(...yardCell(seat, i));
    const [c, r] = p <= 50 ? TRACK[square(seat, p)] : HOME[seat][p - 51];
    const [x, z] = xz(c, r);
    return [x + ((seat % 2) - 0.5) * 0.014 + (i % 2) * 0.008, z + (Math.floor(seat / 2) - 0.5) * 0.014 + Math.floor(i / 2) * 0.008];
  }

  const sound = (name, k) => { const S = typeof window !== 'undefined' && window.SFX; if (S && S.play) S.play(name, k); };

  function draw(e, t, dt, seat) {
    const s = t.s, g = e.g, T = window.THREE, die = g.getObjectByName('die');
    let changed = false;
    if (!die) return false;
    if (!e.shown) {
      e.shown = s.tok.map((l) => l.slice()); e.at = s.tok.map((l) => l.slice()); e.tw = s.tok.map(() => []); e.squash = s.tok.map(() => []);
      e.rolls = s.rolls; e.roll = TIME.roll; e.spun = 0;
      s.tok.forEach((list, owner) => list.forEach((p, i) => {
        const m = g.getObjectByName('t' + owner + i), [x, z] = spot(owner, i, p);
        if (m) { m.position.set(x, TOP + 0.02, z); changed = true; }
      }));
    }
    if (e.rolls !== s.rolls) { e.rolls = s.rolls; e.roll = s.rolls ? 0 : TIME.roll; if (s.rolls) sound('dice'); e.spun = -1; }
    if (e.roll < TIME.roll || e.spun !== s.die) {
      e.roll = Math.min(TIME.roll, e.roll + dt);
      const left = 1 - e.roll / TIME.roll, [rx, rz] = P.dieUp(s.die || 1);
      die.position.set(DIE_REST[0] * (1 - left), DIE_REST[1] + Math.abs(Math.sin(left * Math.PI * 2.5)) * 0.25 * left, DIE_REST[2] + left * left * 0.25);
      die.quaternion.setFromEuler(new T.Euler(left * 11, left * 7, left * 9)).multiply(new T.Quaternion().setFromEuler(new T.Euler(rx, 0, rz)));
      if (!left) { e.spun = s.die; sound('dicehit', 0.3); }
      changed = true;
    }
    const facing = Math.PI / 2 + FACING[seat >= 0 ? seat : 3], landed = e.roll >= TIME.roll;
    e.clock = (e.clock || 0) + dt;
    const tick = e.clock >= TIME.step;
    if (tick) e.clock = 0;
    // bidak yang tertangkap baru terbang pulang setelah penangkapnya tiba
    const walking = s.tok.some((l, o) => l.some((p, i) => p > e.shown[o][i] || (p >= 0 && e.tw[o][i])));
    e.bob = (e.bob || 0) + dt;
    s.tok.forEach((list, owner) => list.forEach((p, i) => {
      const m = g.getObjectByName('t' + owner + i);
      if (!m) return;
      // bidak berjalan kotak demi kotak setelah dadu mendarat
      let at = e.shown[owner][i];
      if (landed && at !== p) {
        if (p < at) { if (!walking) at = p; } else if (at < 0) at = 0; else if (tick) at++;
        e.shown[owner][i] = at;
      }
      const [x, z] = spot(owner, i, at), base = TOP + 0.02;
      let tw = e.tw[owner][i];
      if (e.at[owner][i] !== at) {
        // lompatan: [lama, tinggi, putaran]; pulang ke markas paling tinggi
        const [dur, high, spin] = at < 0 ? [0.6, 0.22, 2] : e.at[owner][i] < 0 ? [0.4, 0.11, 1] : at === END ? [0.5, 0.14, 2] : [TIME.step, 0.04, 0];
        tw = e.tw[owner][i] = { from: m.position.clone(), t: 0, dur, high, spin };
        e.at[owner][i] = at;
        sound(at < 0 ? 'alert' : 'hop');
      }
      if (tw) {
        tw.t = Math.min(1, tw.t + dt / tw.dur);
        const k = tw.t;
        m.position.set(tw.from.x + (x - tw.from.x) * k, tw.from.y + (base - tw.from.y) * k + Math.sin(k * Math.PI) * tw.high, tw.from.z + (z - tw.from.z) * k);
        m.rotation.y = facing + k * tw.spin * Math.PI * 2;
        if (k >= 1) { e.tw[owner][i] = null; e.squash[owner][i] = 0.14; m.rotation.y = facing; }
        changed = true;
        return;
      }
      // memantul gepeng sesaat setelah mendarat
      let flat = e.squash[owner][i] || 0;
      if (flat > 0) { flat = e.squash[owner][i] = Math.max(0, flat - dt); m.scale.y = 1 - Math.sin((flat / 0.14) * Math.PI) * 0.35; changed = true; }
      const pickable = landed && s.choose.includes(i) && owner === s.turn && s.wait <= 0 && t.seats[owner] !== null && owner === seat;
      const y = base + (pickable ? 0.012 + Math.abs(Math.sin(e.bob * 4)) * 0.018 : 0);
      if (Math.abs(m.position.y - y) > 0.0005 || Math.abs(m.rotation.y - facing) > 0.001) { m.position.y = y; m.rotation.y = facing; changed = true; }
    }));
    return changed;
  }

  function camera(ent, t, seat) {
    const a = FACING[seat >= 0 ? seat : 3], g = ent.g;
    g.updateMatrixWorld(true);
    const at = (y, r) => g.localToWorld(new window.THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)).toArray();
    return { pos: at(1.55, 0.6), look: at(0.5, 0.05) };
  }

  function pointer(type, ray, ent, t, seat, act) {
    if (type !== 'down' || seat !== t.s.turn) return;
    const tokens = [0, 1, 2, 3].map((i) => ent.g.getObjectByName('t' + seat + i)).filter(Boolean);
    ent.g.updateMatrixWorld(true);
    const hit = ray.intersectObjects(tokens, false)[0];
    if (hit) act({ a: 'move', i: Number(hit.object.name.slice(-1)) });
  }

  function hud(t, s, seat, { el, seatName, act }) {
    const over = s.winner !== null, mine = !over && seat === s.turn;
    const rows = t.seats.map((x, i) => {
      const row = el('div', 'ch-player' + (s.turn === i && !over ? ' turn' : ''));
      const name = el('span', '', '● ' + NAMES[i] + ' · ' + seatName(t, i)); name.style.color = COLORS[i];
      row.append(name, el('b', '', s.tok[i].filter((p) => p === END).length + '/4 sampai')); return row;
    });
    const msg = over ? seatName(t, s.winner) + (s.winner === seat ? ' menang! 🎉' : ' menang!')
      : mine ? (s.choose.length ? 'Pilih bidak (klik di papan atau tombol)' : 'Giliranmu: lempar dadu (Spasi)') : 'Giliran ' + seatName(t, s.turn);
    const out = [...rows, el('div', 'ch-msg', (s.die ? '🎲 ' + s.die + ' · ' : '') + (s.msg ? s.msg + ' · ' : '') + msg)];
    if (mine && s.wait <= 0) {
      if (!s.choose.length) out.push(el('button', '', 'Lempar dadu', () => act({ a: 'roll' })));
      else s.choose.forEach((i) => {
        const p = s.tok[seat][i];
        out.push(el('button', '', 'Bidak ' + (i + 1) + (p < 0 ? ': keluar markas' : ': ' + (END - p) + ' langkah lagi'), () => act({ a: 'move', i })));
      });
    }
    if (seat >= 0) out.push(el('button', '', over ? 'Main lagi' : 'Ulang permainan', () => act({ a: 'reset' })));
    return out;
  }

  const valid = (s) => Array.isArray(s.tok) && s.tok.length === 4 && s.tok.every((l) => Array.isArray(l) && l.length === 4 && l.every((p) => Number.isInteger(p) && p >= -1 && p <= END))
    && Array.isArray(s.choose) && Number.isInteger(s.turn) && s.turn >= 0 && s.turn < 4;

  P.register('ludo', {
    seats: 4, title: 'Ludo', create,
    op: (t, seat, op) => (op.a === 'roll' ? roll(t.s, seat) : op.a === 'move' && move(t.s, seat, op.i)),
    view: (s) => s, valid, simulate, draw, camera, pointer, hud,
    signature: (s) => [s.moves, s.rolls, s.turn, s.choose, s.winner, s.wait > 0, s.msg],
  });

  const api = { TRACK, HOME, SAFE, END, TIME, create, movable, roll, move, cpuPick, build, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.DDLudo = api;
})();

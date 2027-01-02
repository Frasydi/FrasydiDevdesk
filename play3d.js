/* Halaman panggung 3D untuk furnitur ruang tamu & studio: piano, drum, gitar, arcade Snake, jam fokus, stasiun cuaca.
   Tiap fungsi mengembalikan spesifikasi s3d (screen3d.js) tanpa posisi. */
(() => {
  /* ---------- piano ---------- */
  // tombol keyboard -> jarak setengah nada dari C
  const KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16 };
  const BLACK = [1, 3, 6, 8, 10];
  const isBlack = (n) => BLACK.includes(n % 12);
  const noteFreq = (n, octave) => 440 * Math.pow(2, (n - 9) / 12 + (octave - 4));
  // [nama, gelombang, lama bunyi (detik), harmonik kedua]
  const VOICES = { piano: ['Piano', 'triangle', 1.4, 2], organ: ['Organ', 'sawtooth', 0.7, 1.5], kotak: ['Kotak musik', 'sine', 2, 4] };

  /* ---------- suara: satu konteks, keluar ke speaker dan ke rekaman HP ---------- */
  let ac = null, out = null, tap = null;
  function wake() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!ac) {
      ac = new AC(); out = ac.createGain(); out.connect(ac.destination);
      if (ac.createMediaStreamDestination) { tap = ac.createMediaStreamDestination(); out.connect(tap); }
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return true;
  }
  let hiss = null;
  // desis tersaring highpass: snare dan simbal
  function noise({ f = 4000, sec = 0.1, vol = 0.2 } = {}) {
    if (!wake()) return;
    if (!hiss) {
      hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(), hp = ac.createBiquadFilter();
    s.buffer = hiss; s.loop = true; hp.type = 'highpass'; hp.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    s.connect(hp); hp.connect(g); g.connect(out); s.start(t); s.stop(t + sec + 0.05);
  }
  function tone(freq, { type = 'triangle', sec = 0.3, vol = 0.22, over = 0, at = 0, to = 0 } = {}) {
    if (!wake()) return;
    const t = ac.currentTime + at;
    [[freq, vol], over && [freq * over, vol * 0.2]].filter(Boolean).forEach(([f, v]) => {
      const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
      o.type = type; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 3200;
      if (to) { o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + sec); }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
      o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + sec + 0.05);
    });
  }
  const audio = () => (tap ? { stream: tap.stream, gain: 1 } : null);

  // o: { muted() }
  function piano(ctl, o) {
    let voice = 'piano', octave = 4;
    const lit = {}, held = {};
    function play(n) {
      lit[n] = performance.now();
      const [, type, sec, over] = VOICES[voice];
      if (!o.muted()) tone(noteFreq(n, octave), { type, sec, over });
      ctl.redraw();
    }
    function draw(ui) {
      ui.label('title', 'Piano · oktaf ' + octave, { y: 245, w: 360, h: 54, size: 28 });
      Object.entries(VOICES).forEach(([k, [name]], i) => ui.button('voice-' + k, { x: -330 + i * 190, y: 170, w: 180, label: name, on: voice === k, onClick: () => { voice = k; } }));
      ui.button('oct-down', { x: 270, y: 170, w: 110, label: 'Oktaf −', disabled: octave <= 2, onClick: () => { octave--; } });
      ui.button('oct-up', { x: 390, y: 170, w: 110, label: 'Oktaf +', disabled: octave >= 6, onClick: () => { octave++; } });
      let white = 0;
      Object.entries(KEYMAP).forEach(([key, n]) => {
        const black = isBlack(n), down = performance.now() - (lit[n] || -1e9) < 180;
        const x = black ? -450 + white * 92 : -404 + white++ * 92;
        const w = black ? 56 : 86, h = black ? 190 : 310, color = down ? '#818cf8' : black ? '#171821' : '#f5f1e6';
        ui.add('key-' + n, {
          pos: [x, black ? -20 : -80, (black ? 34 : 0) - (down ? 16 : 0)], sig: color,
          drag: () => { if (!held[n]) { held[n] = true; play(n); } }, end: () => { held[n] = false; },
          make: (k) => k.plate(w, h, 30, color, (g) => k.write(g, key.toUpperCase(), w / 2, h - 28, { size: 24, weight: 700, color: black ? '#cbd0e6' : '#4b5066' })),
        });
      });
      ui.label('hint', 'Klik tuts atau ketik hurufnya', { y: -275, w: 420, h: 38, size: 18, color: '#aab1cc' });
    }
    return {
      id: 'piano', size: [1000, 600], tilt: 0.45, refresh: 0.05, draw,
      onKey(e) { const n = KEYMAP[e.key.toLowerCase()]; if (n === undefined) return false; if (!e.repeat) play(n); return true; },
    };
  }

  /* ---------- drum & gitar ---------- */
  // tombol -> [nama, warna, nada {freq, to, sec, vol}, desis {f, sec, vol}]
  const DRUMS = {
    a: ['Kick', '#7c3aed', { freq: 150, to: 45, sec: 0.35, vol: 0.5 }, null],
    s: ['Snare', '#db2777', { freq: 210, to: 140, sec: 0.12, vol: 0.2 }, { f: 1800, sec: 0.18, vol: 0.22 }],
    d: ['Hi-hat', '#ca8a04', null, { f: 7500, sec: 0.06, vol: 0.14 }],
    f: ['Hi-hat buka', '#a16207', null, { f: 7000, sec: 0.4, vol: 0.12 }],
    g: ['Tom', '#2563eb', { freq: 220, to: 130, sec: 0.25, vol: 0.34 }, null],
    h: ['Floor tom', '#0e7490', { freq: 130, to: 70, sec: 0.4, vol: 0.38 }, null],
    j: ['Crash', '#b45309', null, { f: 4200, sec: 1.4, vol: 0.18 }],
    k: ['Ride', '#4d7c0f', { freq: 880, sec: 0.5, vol: 0.05 }, { f: 6000, sec: 0.5, vol: 0.07 }],
  };
  // tombol -> [akor, frekuensi senar dari rendah ke tinggi]
  const CHORDS = {
    a: ['C', [130.8, 164.8, 196, 261.6, 329.6]],
    s: ['G', [98, 123.5, 146.8, 196, 246.9, 392]],
    d: ['D', [146.8, 220, 293.7, 370]],
    f: ['Am', [110, 164.8, 220, 261.6, 329.6]],
    g: ['Em', [82.4, 123.5, 164.8, 196, 246.9, 329.6]],
    h: ['F', [87.3, 130.8, 174.6, 220, 261.6, 349.2]],
  };
  // pad yang bisa diklik/diseret; dipakai drum dan akor gitar
  function padPage(ctl, { id, title, keys, play, hint }) {
    const lit = {}, held = {};
    function hit(k) { lit[k] = performance.now(); play(k); ctl.redraw(); }
    function draw(ui) {
      ui.label('title', title, { y: 245, w: 360, h: 54, size: 28 });
      const list = Object.entries(keys), cols = Math.ceil(list.length / 2);
      list.forEach(([k, [name, color = '#6d28d9']], i) => {
        const down = performance.now() - (lit[k] || -1e9) < 150, fill = down ? '#a5b4fc' : color;
        ui.add('pad-' + k, {
          pos: [((i % cols) - (cols - 1) / 2) * 232, 85 - Math.floor(i / cols) * 210, down ? -14 : 0], sig: fill,
          drag: () => { if (!held[k]) { held[k] = true; hit(k); } }, end: () => { held[k] = false; },
          make: (m) => m.plate(210, 188, 34, fill, (g) => { m.write(g, name, 105, 82, { size: 32, weight: 700, color: '#ffffff' }); m.write(g, k.toUpperCase(), 105, 146, { size: 22, color: '#e2e8f0' }); }),
        });
      });
      ui.label('hint', hint, { y: -265, w: 520, h: 38, size: 18, color: '#aab1cc' });
    }
    return {
      id, size: [1000, 600], tilt: 0.4, refresh: 0.05, draw,
      onKey(e) { const k = e.key.toLowerCase(); if (!Object.hasOwn(keys, k)) return false; if (!e.repeat) hit(k); return true; },
    };
  }
  // o: { muted() }
  const drum = (ctl, o) => padPage(ctl, {
    id: 'drum', title: 'Drum set', keys: DRUMS, hint: 'Klik pad atau ketik hurufnya',
    play(k) { if (o.muted()) return; const [, , note, hh] = DRUMS[k]; if (note) tone(note.freq, { ...note, type: 'sine' }); if (hh) noise(hh); },
  });
  const guitar = (ctl, o) => padPage(ctl, {
    id: 'gitar', title: 'Gitar akustik', keys: CHORDS, hint: 'Klik akor atau ketik hurufnya untuk memetik',
    play(k) { if (!o.muted()) CHORDS[k][1].forEach((f, i) => tone(f, { sec: 1.6, vol: 0.09, over: 2, at: i * 0.028 })); },
  });

  /* ---------- arcade: Snake ---------- */
  const COLS = 16, ROWS = 12, CELL = 40;
  function freeCell(body, rnd) {
    const free = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!body.some(([a, b]) => a === x && b === y)) free.push([x, y]);
    return free.length ? free[Math.floor(rnd() * free.length)] : null;
  }
  function newSnake(rnd = Math.random) {
    const body = [[5, 6], [4, 6], [3, 6]];
    return { body, dir: [1, 0], next: [1, 0], food: freeCell(body, rnd), score: 0, over: false };
  }
  // tidak boleh berbalik arah ke badan sendiri
  const turnSnake = (s, [x, y]) => (x === -s.dir[0] && y === -s.dir[1] ? s : { ...s, next: [x, y] });
  function stepSnake(s, rnd = Math.random) {
    if (s.over) return s;
    const dir = s.next, head = [s.body[0][0] + dir[0], s.body[0][1] + dir[1]];
    const eat = !!s.food && head[0] === s.food[0] && head[1] === s.food[1];
    const rest = eat ? s.body : s.body.slice(0, -1);
    const dead = head[0] < 0 || head[1] < 0 || head[0] >= COLS || head[1] >= ROWS || rest.some(([x, y]) => x === head[0] && y === head[1]);
    if (dead) return { ...s, dir, over: true };
    const body = [head, ...rest], food = eat ? freeCell(body, rnd) : s.food;
    return { ...s, dir, body, food, score: s.score + (eat ? 1 : 0), over: !food };
  }

  const DIRS = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  // o: { muted(), store }
  function arcade(ctl, o) {
    let game = newSnake(), running = false, at = 0, best = 0;
    if (o.store) o.store.get('arcade').then((r) => { best = Math.max(best, +r.arcade || 0); ctl.redraw(); }).catch(() => {});
    const beep = (f, sec) => { if (!o.muted()) tone(f, { type: 'square', sec, vol: 0.06 }); };
    function start() {
      if (running) return;
      if (game.over) game = newSnake();
      running = true; at = performance.now(); beep(660, 0.12); ctl.redraw();
    }
    const steer = (d) => { game = turnSnake(game, d); start(); };
    function advance() {
      const now = performance.now();
      if (!running || now - at < Math.max(80, 170 - game.score * 4)) return;
      at = now;
      const was = game.score;
      game = stepSnake(game);
      if (game.score > was) beep(990, 0.1);
      if (game.over) {
        running = false; beep(130, 0.5);
        if (game.score > best) { best = game.score; if (o.store) Promise.resolve(o.store.set({ arcade: best })).catch(() => {}); }
      }
    }
    const cell = ([x, y], z) => [-160 + (x - (COLS - 1) / 2) * CELL, ((ROWS - 1) / 2 - y) * CELL, z];
    function draw(ui) {
      advance();
      ui.add('board', { pos: [-160, 0, -20], sig: 'board', make: (k) => k.slab(COLS * CELL + 24, ROWS * CELL + 24, 16, '#0d1a14', { r: 12 }) });
      game.body.forEach((c, i) => {
        const color = game.over ? '#b91c1c' : i ? '#22c55e' : '#a3e635';
        ui.add('seg' + i, { pos: cell(c, 0), from: cell(c, 0), sig: color, make: (k) => k.slab(CELL - 4, CELL - 4, 26, color, { r: 8 }) });
      });
      if (game.food) ui.add('food', { pos: cell(game.food, 4), sig: 'food', spin: 2, make: (k) => k.group(k.ball(CELL * 0.4, '#ef4444', { emissive: 0x7f1d1d })) });
      ui.label('score', 'Skor ' + game.score, { x: 330, y: 200, w: 240, h: 60, size: 30 });
      ui.label('best', 'Terbaik ' + Math.max(best, game.score), { x: 330, y: 130, w: 240, h: 40, size: 20, color: '#fbbf24' });
      ui.button('start', { x: 330, y: 50, w: 240, h: 66, color: '#15803d', label: running ? 'Bermain…' : game.over ? 'Main lagi' : 'Mulai', disabled: running, onClick: start });
      [['up', '▲', 330, -60, [0, -1]], ['left', '◀', 250, -140, [-1, 0]], ['down', '▼', 330, -140, [0, 1]], ['right', '▶', 410, -140, [1, 0]]]
        .forEach(([id, label, x, y, d]) => ui.button(id, { x, y, w: 72, h: 68, label, onClick: () => steer(d) }));
      ui.label('hint', game.over ? 'Permainan selesai' : 'Panah atau WASD', { x: 330, y: -220, w: 240, h: 38, size: 18, color: '#aab1cc' });
    }
    return {
      id: 'arcade', size: [1000, 580], tilt: 0.3, refresh: 0.03, draw,
      onKey(e) {
        const k = e.key.toLowerCase();
        if (DIRS[k]) { steer(DIRS[k]); return true; }
        if (k === ' ') { start(); return true; }
        return false;
      },
    };
  }

  /* ---------- jam fokus ---------- */
  const SOUNDS = [['senyap', 'Senyap'], ['hujan', 'Hujan'], ['lofi', 'Lo-fi'], ['coklat', 'Derau lembut']];
  // o: { focus: DDFocus.create() }
  function fokus(ctl, o) {
    function draw(ui) {
      const f = o.focus, s = f.state, running = s.phase !== 'idle';
      const row = (name, y, list, current, pick, disabled) => list.forEach(([v, label], i) => ui.button(name + '-' + v, {
        x: -(list.length - 1) * 90 + i * 180 + 80, y, w: 168, label, on: v === current, disabled, onClick: () => pick(v),
      }));
      ui.label('title', 'Mode Fokus · selesai hari ini: ' + s.done, { y: 290, w: 520, h: 48, size: 24 });
      const left = running ? window.DDFocus.remaining(s, Date.now()) : s.focus * 60000;
      ui.label('time', window.DDFocus.clock(left), { y: 190, w: 420, h: 124, d: 40, size: 92, weight: 800, bg: s.phase === 'break' ? '#14532d' : '#1d2233' });
      ui.label('phase', !running ? 'Siap' : s.left ? 'Dijeda' : s.phase === 'focus' ? 'Sedang fokus' : 'Sedang istirahat', { y: 96, w: 300, h: 40, size: 20, color: '#aab1cc' });
      ui.label('l-focus', 'Fokus', { x: -390, y: 30, w: 150 });
      row('focus', 30, [15, 25, 50, 90].map((v) => [v, v + ' mnt']), s.focus, (v) => f.choose({ focus: v }), running);
      ui.label('l-brk', 'Istirahat', { x: -390, y: -45, w: 150 });
      row('brk', -45, [5, 10, 15].map((v) => [v, v + ' mnt']), s.brk, (v) => f.choose({ brk: v }), running);
      ui.label('l-sound', 'Suara', { x: -390, y: -120, w: 150 });
      row('sound', -120, SOUNDS, s.sound, (v) => f.choose({ sound: v }));
      ui.label('l-vol', 'Volume', { x: -390, y: -195, w: 150 });
      ui.slider('vol', { x: 80, y: -195, w: 500, value: s.vol, onChange: (v) => f.choose({ vol: Math.round(v * 20) / 20 }) });
      if (running) {
        ui.button('pause', { x: -120, y: -280, w: 220, h: 66, label: s.left ? 'Lanjutkan' : 'Jeda', color: '#15803d', onClick: () => f.toggle() });
        ui.button('stop', { x: 120, y: -280, w: 220, h: 66, label: 'Hentikan', color: '#9f1239', onClick: () => f.halt() });
      } else ui.button('start', { y: -280, w: 300, h: 66, label: 'Mulai fokus', color: '#15803d', onClick: () => f.begin() });
    }
    return { id: 'jamfokus', size: [1000, 660], tilt: 0.18, turn: 0.2, refresh: 0.25, draw };
  }

  /* ---------- stasiun cuaca ---------- */
  // o: { weather: DDWeather.create(), sky: { get(), set(patch), presets } | undefined, looks }
  function cuaca(ctl, o) {
    let status = '', busy = false;
    async function run(job) {
      if (busy) return;
      busy = true; status = 'Memproses…'; ctl.redraw();
      try { await job(); status = ''; } catch (e) { status = e.message || String(e); }
      busy = false; ctl.redraw();
    }
    const hhmm = (h) => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0');
    function draw(ui) {
      ui.label('title', 'Stasiun Cuaca', { y: 300, w: 360, h: 50, size: 28 });
      if (!o.sky) { ui.label('none', 'Halaman luar belum tersedia', { y: 0, w: 600, h: 60 }); return; }
      const s = o.sky.get(), row = (i, n, w) => -((n - 1) * w) / 2 + i * w;
      [[true, 'Ikut waktu sekarang'], [false, 'Atur sendiri']].forEach(([v, label], i) => ui.button('auto-' + v, { x: row(i, 2, 300), y: 220, w: 286, label, on: s.auto === v, onClick: () => o.sky.set({ auto: v }) }));
      if (s.auto) {
        const now = o.weather.current;
        ui.label('now', now ? now.city + ': ' + now.name + ', ' + now.temp + '°C' : 'Isi kota supaya cuaca ikut keadaan asli', { y: 100, w: 760, h: 90, d: 30, size: 32 });
        const city = () => run(() => o.weather.setCity(ui.get('city')));
        ui.field('city', { x: -100, y: -20, w: 460, placeholder: 'Nama kota, mis. Makassar', onEnter: city });
        ui.button('set', { x: 260, y: -20, w: 220, label: 'Pakai kota ini', color: '#15803d', disabled: busy, onClick: city });
        if (now) ui.button('off', { y: -110, w: 300, label: 'Matikan cuaca asli', disabled: busy, onClick: () => run(() => o.weather.disable()) });
        if (status) ui.label('status', status, { y: -200, w: 760, h: 40, size: 18, color: '#fca5a5' });
        ui.label('source', 'Data cuaca: Open-Meteo.com', { y: -280, w: 360, h: 34, size: 16, color: '#8b93b0' });
        return;
      }
      ui.label('hour', hhmm(s.hour), { y: 135, w: 220, h: 66, size: 42 });
      ui.slider('time', { y: 65, w: 700, value: s.hour / 23.5, onChange: (v) => o.sky.set({ hour: Math.round(v * 47) / 2 }) });
      o.sky.presets.forEach(([name, hour], i) => ui.button('preset-' + i, { x: row(i, o.sky.presets.length, 150), y: -15, w: 140, label: name, on: s.hour === hour, onClick: () => o.sky.set({ hour }) }));
      Object.entries(o.looks).forEach(([k, v], i) => ui.button('kind-' + k, { x: row(i % 4, 4, 230), y: -125 - Math.floor(i / 4) * 80, w: 216, label: v.name, on: s.kind === k, onClick: () => o.sky.set({ kind: k }) }));
    }
    return { id: 'cuaca', size: [1000, 680], tilt: 0.18, turn: -0.2, refresh: 0.5, draw };
  }

  const api = { KEYMAP, isBlack, noteFreq, newSnake, turnSnake, stepSnake, tone, audio, piano, drum, guitar, DRUMS, CHORDS, arcade, fokus, cuaca, COLS, ROWS };
  if (typeof window !== 'undefined') window.DDPlay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

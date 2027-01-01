/* Mode Fokus: timer Pomodoro, suara suasana sintetis (WebAudio), dan notifikasi. */
(() => {
  const KEY = 'fokus';
  const SOUNDS = [['senyap', 'Senyap'], ['hujan', 'Hujan'], ['lofi', 'Lo-fi'], ['coklat', 'Derau lembut']];
  const FOCUS = [15, 25, 50, 90], BREAK = [5, 10, 15];
  const today = (now) => new Date(now).toDateString();
  const DEF = { phase: 'idle', end: 0, left: 0, focus: 25, brk: 5, sound: 'hujan', vol: 0.5, day: '', done: 0 };

  function normalize(s, now) {
    const o = { ...DEF, ...(s && typeof s === 'object' ? s : {}) };
    if (!['idle', 'focus', 'break'].includes(o.phase)) o.phase = 'idle';
    if (!FOCUS.includes(o.focus)) o.focus = DEF.focus;
    if (!BREAK.includes(o.brk)) o.brk = DEF.brk;
    if (o.day !== today(now)) { o.day = today(now); o.done = 0; }
    return o;
  }
  const remaining = (s, now) => (s.phase === 'idle' ? 0 : s.left || Math.max(0, s.end - now));
  const start = (s, now) => ({ ...normalize(s, now), phase: 'focus', end: now + s.focus * 60000, left: 0 });
  const pause = (s, now) => (s.phase === 'idle' || s.left ? s : { ...s, left: Math.max(1, s.end - now) });
  const resume = (s, now) => (s.left ? { ...s, end: now + s.left, left: 0 } : s);
  const stop = (s) => ({ ...s, phase: 'idle', end: 0, left: 0 });
  // fokus habis → istirahat otomatis; istirahat habis → selesai
  function advance(s, now) {
    if (s.phase === 'idle' || s.left || now < s.end) return { state: s, event: null };
    if (s.phase === 'break') return { state: stop(s), event: 'breakDone' };
    const n = normalize(s, now), end = s.end + s.brk * 60000;
    const state = { ...n, done: n.done + 1, phase: 'break', end };
    return { state: now >= end ? stop(state) : state, event: 'focusDone' };
  }
  const clock = (ms) => { const t = Math.ceil(ms / 1000); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };

  /* ---------- suara: konteks sendiri supaya tetap berbunyi saat aplikasi di latar ---------- */
  function audio() {
    let ctx = null, master = null, playing = '', nodes = [], timer = 0;
    function init() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (ctx || !AC) return ctx;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
      return ctx;
    }
    function noise(brown) {
      const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = brown ? last * 3.5 : w; }
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); nodes.push(s);
      return s;
    }
    function through(src, type, freq, vol) {
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = type; f.frequency.value = freq; g.gain.value = vol; src.connect(f); f.connect(g); g.connect(master);
    }
    function note(freq, at, dur, vol) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(f); f.connect(g); g.connect(master); o.start(at); o.stop(at + dur + 0.05);
    }
    function lofi() {
      const chords = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2]];
      let i = 0;
      const bar = () => {
        if (ctx.state !== 'running') return;
        const c = chords[i++ % chords.length], t = ctx.currentTime + 0.05;
        c.forEach((f, j) => note(f, t + j * 0.07, 3.8, 0.07));
        note(c[0] / 2, t, 1.6, 0.14); note(c[0] / 2, t + 2, 1.6, 0.1);
      };
      bar(); timer = setInterval(bar, 4000);
      through(noise(false), 'highpass', 6000, 0.012);
    }
    function silence() {
      clearInterval(timer);
      nodes.forEach((n) => { try { n.stop(); n.disconnect(); } catch (e) { /* sudah berhenti */ } });
      nodes = []; playing = '';
    }
    return {
      unlock() { if (init() && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
      // kind '' = diam
      set(kind, vol) {
        if (!kind || kind === 'senyap') { if (playing) silence(); if (master) master.gain.value = vol; return; }
        if (!init()) return;
        master.gain.value = vol;
        if (kind === playing) return;
        silence(); playing = kind;
        if (kind === 'hujan') { through(noise(false), 'lowpass', 2600, 0.1); through(noise(false), 'highpass', 5000, 0.035); through(noise(true), 'lowpass', 500, 0.3); }
        else if (kind === 'coklat') through(noise(true), 'lowpass', 900, 0.45);
        else lofi();
      },
      chime() {
        if (!init()) return;
        const g = ctx.createGain(); g.gain.value = 0.25; g.connect(ctx.destination);
        [784, 988, 1319].forEach((f, i) => {
          const o = ctx.createOscillator(), e = ctx.createGain(), t = ctx.currentTime + i * 0.18;
          o.frequency.value = f; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.8, t + 0.02); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
          o.connect(e); e.connect(g); o.start(t); o.stop(t + 1);
        });
      },
    };
  }

  // o: { store, wall, muted(), sitting(), changed() }
  function create(o) {
    const { el, button } = window.DDWall, sound = audio();
    let s = normalize(null, Date.now()), card = null, chip = null, chipText = null;
    const ready = o.store ? o.store.get(KEY).then((r) => { s = normalize(r[KEY], Date.now()); }).catch(() => {}) : Promise.resolve();
    const save = () => o.store && Promise.resolve(o.store.set({ [KEY]: s })).catch(() => {});
    const shown = () => !!card && o.wall.isOpen && card.isConnected !== false;
    const set = (next) => { s = next; save(); refresh(); if (shown()) render(); };

    function notify(title, body) {
      if (!o.muted()) sound.chime();
      try { if (window.Notification && Notification.permission === 'granted') new Notification(title, { body }); } catch (e) { /* notifikasi tidak tersedia */ }
    }
    function refresh() {
      const now = Date.now(), running = s.phase !== 'idle';
      sound.set(s.phase === 'focus' && !s.left ? s.sound : '', o.muted() ? 0 : s.vol);
      if (!chip) return;
      chip.classList.toggle('on', running || o.sitting());
      chip.dataset.phase = s.phase;
      const text = running ? (s.phase === 'focus' ? 'Fokus ' : 'Istirahat ') + clock(remaining(s, now)) + (s.left ? ' · jeda' : '') : 'Y · Mode Fokus';
      if (chipText !== text) { chipText = text; chip.textContent = text; }
      const timer = card && card.querySelector && card.querySelector('.wu-time');
      if (timer && shown()) timer.textContent = clock(running ? remaining(s, now) : s.focus * 60000);
    }
    function tick() {
      const { state, event } = advance(s, Date.now());
      if (event) {
        set(state);
        if (event === 'focusDone') notify('Sesi fokus selesai', state.phase === 'break' ? 'Istirahat ' + state.brk + ' menit dulu.' : 'Waktunya istirahat.');
        else notify('Istirahat selesai', 'Siap fokus lagi?');
        o.changed();
      } else refresh();
    }
    function begin() {
      sound.unlock();
      try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { /* abaikan */ }
      set(start(s, Date.now())); o.changed(); o.wall.close();
    }

    function render() {
      const running = s.phase !== 'idle', now = Date.now();
      const choice = (values, current, label, pick) => el('div', { className: 'wu-row wrap' }, ...values.map((v) => button(label(v), () => { pick(v); }, v === current ? 'on' : '')));
      const vol = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.vol });
      vol.addEventListener('input', () => { s = { ...s, vol: Number(vol.value) }; save(); refresh(); });
      card = el('div', { className: 'wu-card wu-focus', tabIndex: -1 },
        el('div', { className: 'wu-row between' }, el('b', { textContent: 'Mode Fokus' }), button('✕', o.wall.close)),
        el('div', { className: 'wu-time', textContent: clock(running ? remaining(s, now) : s.focus * 60000) }),
        el('p', { className: 'wu-hint', textContent: (running ? (s.phase === 'focus' ? 'Sedang fokus' : 'Sedang istirahat') : 'Siap') + ' · sesi selesai hari ini: ' + s.done }),
        !running && el('b', { textContent: 'Lama fokus' }),
        !running && choice(FOCUS, s.focus, (v) => v + ' mnt', (v) => set({ ...s, focus: v })),
        !running && el('b', { textContent: 'Istirahat' }),
        !running && choice(BREAK, s.brk, (v) => v + ' mnt', (v) => set({ ...s, brk: v })),
        el('b', { textContent: 'Suara saat fokus' }),
        choice(SOUNDS.map((x) => x[0]), s.sound, (v) => SOUNDS.find((x) => x[0] === v)[1], (v) => { sound.unlock(); set({ ...s, sound: v }); }),
        el('label', {}, el('span', { textContent: 'Volume' }), vol),
        el('div', { className: 'wu-row end' },
          running && button('Hentikan', () => { set(stop(s)); o.changed(); }),
          running && button(s.left ? 'Lanjutkan' : 'Jeda', () => { sound.unlock(); set(s.left ? resume(s, Date.now()) : pause(s, Date.now())); o.changed(); }, 'ok'),
          !running && button('Mulai fokus', begin, 'ok')));
      o.wall.show(card);
    }
    function open() { render(); ready.then(() => { if (shown()) render(); }); }

    if (typeof document !== 'undefined' && document.body) {
      chip = el('button', { type: 'button', id: 'focuschip', onclick: () => { chip.blur(); open(); } });
      document.body.append(chip);
      // sesi yang dilanjutkan setelah aplikasi dibuka lagi butuh satu gestur untuk bersuara
      ['pointerdown', 'keydown'].forEach((t) => addEventListener(t, () => { if (s.phase !== 'idle') sound.unlock(); }, { capture: true }));
      setInterval(tick, 500);
    }

    return {
      ready, open, tick, begin,
      // dipakai jam fokus di panggung 3D (play3d.js)
      choose(patch) { sound.unlock(); set({ ...s, ...patch }); },
      toggle() { sound.unlock(); set(s.left ? resume(s, Date.now()) : pause(s, Date.now())); o.changed(); },
      halt() { set(stop(s)); o.changed(); },
      get state() { return s; },
      get dimmed() { return s.phase === 'focus' && !s.left; },
    };
  }

  window.DDFocus = { create, normalize, start, pause, resume, stop, advance, remaining, clock };
})();

/* Sound effect untuk ruangan 3D: sintetis (WebAudio), kecuali hujan dan petir yang memakai rekaman di sounds/. */
const SFX = (() => {
  const KEY = 'ddsnd', MUSIC_KEY = 'ddmusik';
  const store = typeof chrome !== 'undefined' && chrome.storage ? chrome.storage.local : null;
  let ctx = null, master = null, noiseBuf = null, hum = null, muted = false, music = true, wantAmbient = false, bg = false;
  let drops = null, rainLevel = 0, rainInside = false, rainStorm = false, rainBuf = null, thunderTimer = 0;

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }
  function tone(f, dur, { type = 'sine', vol = 0.15, to = 0, at = 0 } = {}) {
    if (!ctx || muted || bg) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, { type = 'lowpass', f = 400, to = 0, q = 0.7, vol = 0.2, at = 0 } = {}) {
    if (!ctx || muted || bg) return;
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  // suara kucing: gergaji (pita suara) lewat dua filter formant yang bergeser m-e-a-o-w
  // tiap jenis: [durasi, nada (awal, puncak, akhir), volume]
  const MEOWS = {
    meow: [0.65, [520, 760, 470], 1],
    short: [0.3, [600, 820, 640], 0.8],
    hungry: [0.95, [480, 700, 390], 1.15],
    chirp: [0.18, [500, 700, 920], 0.7],
  };
  function voice(kind, pitch, vol, at = 0) {
    if (!ctx || muted || bg || vol <= 0) return;
    const [dur, [a, b, c], loud] = MEOWS[kind] || MEOWS.meow;
    const t = ctx.currentTime + at, end = t + dur, k = pitch * (0.95 + Math.random() * 0.1);
    const o = ctx.createOscillator(), out = ctx.createGain(), vib = ctx.createOscillator(), depth = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(a * k, t); o.frequency.exponentialRampToValueAtTime(b * k, t + dur * 0.35); o.frequency.exponentialRampToValueAtTime(c * k, end);
    vib.frequency.value = 7; depth.gain.value = 12 * k; vib.connect(depth); depth.connect(o.frequency);
    [[[500, 1100, 600], 5, 1], [[2200, 1700, 1000], 7, 0.6]].forEach(([[f0, f1, f2], q, level]) => {
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.Q.value = q; g.gain.value = level;
      f.frequency.setValueAtTime(f0 * pitch, t); f.frequency.exponentialRampToValueAtTime(f1 * pitch, t + dur * 0.4); f.frequency.exponentialRampToValueAtTime(f2 * pitch, end);
      o.connect(f); f.connect(g); g.connect(out);
    });
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.3 * loud * vol, t + dur * 0.2);
    out.gain.setValueAtTime(0.3 * loud * vol, t + dur * 0.55); out.gain.exponentialRampToValueAtTime(0.0001, end);
    out.connect(master);
    o.start(t); vib.start(t); o.stop(end + 0.02); vib.stop(end + 0.02);
  }
  // dengkuran: desis rendah yang volumenya berdenyut ~25x per detik, naik-turun mengikuti napas
  function rumble(dur, pitch, vol) {
    if (!ctx || muted || bg || vol <= 0) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), pulse = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), env = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 380 * pitch;
    pulse.gain.value = 0.5; lfo.type = 'triangle'; lfo.frequency.value = 25 * pitch; depth.gain.value = 0.5; lfo.connect(depth); depth.connect(pulse.gain);
    env.gain.setValueAtTime(0.0001, t);
    [[0.2, 1], [0.45, 0.35], [0.6, 0.8], [0.85, 0.6]].forEach(([at, v]) => env.gain.linearRampToValueAtTime(0.3 * v * vol, t + dur * at));
    env.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(pulse); pulse.connect(env); env.connect(master);
    s.start(t, Math.random() * 0.5); lfo.start(t); s.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
  }
  // suara orang bicara: pita suara (gergaji) lewat dua filter formant + desis konsonan; jadwalnya dari bicara.js
  function say(plan, vowels, vol = 1, pan = 0) {
    if (!ctx || muted || bg || vol <= 0 || !plan.segs.length) return null;
    const t = ctx.currentTime + 0.03, peak = 0.85 * plan.loud * Math.min(1, vol);
    const o = ctx.createOscillator(), env = ctx.createGain(), s = ctx.createBufferSource(), sf = ctx.createBiquadFilter(), sg = ctx.createGain();
    let out = master;
    if (ctx.createStereoPanner) { out = ctx.createStereoPanner(); out.pan.value = Math.max(-1, Math.min(1, pan)); out.connect(master); }
    o.type = 'sawtooth'; s.buffer = noiseBuf; s.loop = true; sf.type = 'bandpass'; sf.Q.value = 1.2;
    const formants = [[5, 1], [9, 0.7]].map(([q, level]) => {
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.Q.value = q; g.gain.value = level;
      o.connect(f); f.connect(g); g.connect(env);
      return f;
    });
    env.gain.setValueAtTime(0.0001, t); sg.gain.setValueAtTime(0.0001, t);
    for (const q of plan.segs) {
      const at = t + q.at, end = at + q.dur, v = vowels[q.v];
      o.frequency.setValueAtTime(q.f0, at); o.frequency.linearRampToValueAtTime(q.f1, end);
      formants[0].frequency.setValueAtTime(v.f1, at); formants[1].frequency.setValueAtTime(v.f2, at);
      env.gain.setValueAtTime(0.0001, at); env.gain.linearRampToValueAtTime(peak, at + Math.min(0.03, q.dur / 3));
      env.gain.linearRampToValueAtTime(peak * 0.7, end - 0.03); env.gain.linearRampToValueAtTime(0.0001, end);
      if (q.c === 'desis' || q.c === 'letup') {
        const len = q.c === 'desis' ? 0.05 : 0.02;
        sf.frequency.setValueAtTime(q.c === 'desis' ? 5200 : 1800, at);
        sg.gain.setValueAtTime(0.0001, at); sg.gain.linearRampToValueAtTime(peak * (q.c === 'desis' ? 0.12 : 0.2), at + 0.006); sg.gain.linearRampToValueAtTime(0.0001, at + len);
      }
    }
    env.connect(out); s.connect(sf); sf.connect(sg); sg.connect(out);
    const end = t + plan.dur + 0.05;
    o.start(t); s.start(t, Math.random() * 0.5); o.stop(end); s.stop(end);
    return {
      stop() {
        const now = ctx.currentTime;
        [env.gain, sg.gain].forEach((g) => { g.cancelScheduledValues(now); g.setValueAtTime(0.0001, now); });
        o.stop(now + 0.02); s.stop(now + 0.02);
      },
    };
  }
  // rekaman hujan dan petir asli (sounds/, CC0); dimuat saat pertama kali dibutuhkan
  const loading = {};
  function sample(name) {
    return loading[name] || (loading[name] = fetch('sounds/' + name + '.ogg')
      .then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b))
      .catch((e) => { delete loading[name]; console.warn('Suara ' + name + ' gagal dimuat', e); return null; }));
  }
  // suara hujan; di dalam rumah teredam (nada tinggi hilang) dan lebih pelan
  function syncRain() {
    if (!ctx) return;
    const on = wantAmbient && !muted && rainLevel > 0;
    syncThunder(on && rainStorm);
    if (!drops && !on) return;
    if (!rainBuf) { sample('rain').then((b) => { if (b) { rainBuf = b; syncRain(); } }); return; }
    if (!drops) {
      const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = rainBuf; s.loop = true; lp.type = 'lowpass'; g.gain.value = 0;
      s.connect(lp); lp.connect(g); g.connect(master); s.start();
      drops = { s, lp, g };
    }
    const d = drops, t = ctx.currentTime;
    const glide = (p, v) => { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + 0.6); };
    glide(d.g.gain, on ? (0.25 + 0.65 * rainLevel) * (rainInside ? 0.45 : 1) : 0);
    glide(d.lp.frequency, rainInside ? 900 : 18000);
    if (!on) { drops = null; d.s.stop(t + 0.65); }
  }
  // petir: petir pertama segera, berikutnya tiap 14..35 detik selama badai
  function syncThunder(on) {
    if (!on) { clearTimeout(thunderTimer); thunderTimer = 0; return; }
    if (thunderTimer) return;
    sample('thunder');
    const next = (ms) => { thunderTimer = setTimeout(() => { thunder(); next(14000 + Math.random() * 21000); }, ms); };
    next(1500 + Math.random() * 2500);
  }
  function thunder() {
    sample('thunder').then((buf) => {
      if (!buf || !rainStorm || !wantAmbient || muted || bg) return;
      // satu rekaman dibuat beragam: jarak acak mengubah keras, kecerahan, dan kecepatannya
      const near = Math.random(), s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = buf; s.playbackRate.value = 0.82 + near * 0.3;
      lp.type = 'lowpass'; lp.frequency.value = rainInside ? 500 : 1200 + near * near * 14000;
      g.gain.value = (0.55 + 0.45 * near) * (rainInside ? 0.6 : 1);
      s.connect(lp); lp.connect(g); g.connect(master); s.start();
    });
  }
  function syncAmbient() {
    if (!ctx) return;
    syncRain();
    const on = wantAmbient && music && !muted;
    if (on && !hum) {
      const g = ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 1.5); g.connect(master);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(g);
      const os = [55, 82.5, 110.4].map((f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); return o; });
      hum = { g, os };
    } else if (!on && hum) {
      const h = hum; hum = null;
      h.g.gain.cancelScheduledValues(ctx.currentTime); h.g.gain.setValueAtTime(h.g.gain.value, ctx.currentTime); h.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
      setTimeout(() => h.os.forEach((o) => o.stop()), 500);
    }
  }

  // efek permainan: dirakit dari tone/noise, k = kekuatan 0..1
  const notes = (list, gap, o = {}) => list.forEach((f, i) => tone(f, o.dur || gap * 1.6, { type: 'triangle', vol: 0.09, ...o, at: (o.at || 0) + i * gap }));
  const knock = (f, vol, at = 0) => { tone(f, 0.06, { type: 'triangle', vol, to: f * 0.6, at }); noise(0.03, { type: 'highpass', f: 2000, vol: vol * 0.6, at }); };
  const GAME = {
    win: () => notes([523, 659, 784, 1047, 784, 1047], 0.11),
    lose: () => notes([392, 330, 262, 196], 0.16, { type: 'sawtooth', vol: 0.05 }),
    alert: () => notes([880, 880], 0.13, { type: 'square', vol: 0.05, dur: 0.09 }),
    // biliar, karambol, tenis meja, catur, bola
    cue: (k) => { knock(700, 0.1 + 0.12 * k); noise(0.05, { f: 900, vol: 0.1 }); },
    clack: (k) => { tone(2300 + Math.random() * 300, 0.035, { vol: 0.04 + 0.08 * k, to: 1500 }); noise(0.015, { type: 'highpass', f: 3000, vol: 0.05 }); },
    pocket: () => { knock(220, 0.16); noise(0.25, { f: 500, to: 120, vol: 0.12, at: 0.05 }); },
    flick: () => { knock(1200, 0.08); noise(0.2, { type: 'bandpass', f: 1800, to: 600, vol: 0.06, at: 0.02 }); },
    paddle: () => knock(950, 0.14),
    table: () => knock(1700, 0.08),
    piece: () => knock(420, 0.16),
    capture: () => { knock(420, 0.16); knock(300, 0.14, 0.09); },
    kick: (k) => { tone(150, 0.12, { vol: 0.1 + 0.15 * k, to: 55 }); noise(0.06, { f: 700, vol: 0.1 }); },
    goal: () => { noise(1.6, { type: 'bandpass', f: 900, to: 1500, q: 0.5, vol: 0.16 }); notes([659, 784, 1047], 0.14); },
    // ular tangga
    dice: () => { for (let i = 0; i < 6; i++) knock(1400 + Math.random() * 900, 0.05, i * 0.055 + Math.random() * 0.02); },
    dicehit: (k) => { knock(600 + Math.random() * 200, 0.06 + 0.1 * k); },
    hop: () => tone(420, 0.09, { type: 'triangle', vol: 0.09, to: 680 }),
    ladder: () => notes([392, 440, 523, 587, 659, 784, 880], 0.08),
    snake: () => { tone(700, 0.9, { type: 'sawtooth', vol: 0.05, to: 110 }); noise(0.9, { type: 'highpass', f: 4000, vol: 0.06 }); },
    // kartu
    card: () => { noise(0.09, { type: 'bandpass', f: 2600, to: 900, q: 1, vol: 0.14 }); knock(260, 0.05, 0.08); },
    deal: () => noise(0.13, { type: 'bandpass', f: 900, to: 3400, q: 1.5, vol: 0.12 }),
    // masak
    chop: () => { knock(260, 0.16); noise(0.04, { type: 'highpass', f: 2500, vol: 0.09 }); },
    peel: () => noise(0.16, { type: 'bandpass', f: 3500, to: 1800, q: 2, vol: 0.09 }),
    shake: () => { noise(0.05, { type: 'highpass', f: 5000, vol: 0.08 }); noise(0.05, { type: 'highpass', f: 5500, vol: 0.07, at: 0.08 }); },
    stir: () => { noise(0.28, { type: 'bandpass', f: 700, to: 1300, q: 2, vol: 0.08 }); tone(1900, 0.04, { vol: 0.03 }); },
    blend: () => { tone(110, 0.3, { type: 'sawtooth', vol: 0.07, to: 190 }); noise(0.3, { type: 'bandpass', f: 1500, q: 0.8, vol: 0.1 }); },
    sizzle: () => noise(0.9, { type: 'highpass', f: 3800, vol: 0.06 }),
    bubble: () => { for (let i = 0; i < 5; i++) tone(180 + Math.random() * 160, 0.07, { vol: 0.05, to: 420, at: i * 0.16 }); },
    ding: () => { tone(1568, 0.8, { vol: 0.11 }); tone(2093, 0.9, { vol: 0.07, at: 0.12 }); },
    burnt: () => { noise(0.8, { f: 900, to: 150, vol: 0.14 }); notes([233, 175], 0.25, { type: 'sawtooth', vol: 0.05 }); },
    // balapan RC
    beep: () => tone(660, 0.18, { type: 'square', vol: 0.06 }),
    go: () => tone(1320, 0.5, { type: 'square', vol: 0.07 }),
    motor: (k) => tone(90 + 260 * k, 0.11, { type: 'sawtooth', vol: 0.018 + 0.017 * k, to: 100 + 270 * k }),
    boost: () => { noise(0.6, { type: 'bandpass', f: 500, to: 4000, q: 2, vol: 0.14 }); tone(200, 0.5, { type: 'sawtooth', vol: 0.04, to: 900 }); },
    crash: () => { noise(0.18, { f: 400, to: 120, vol: 0.2 }); knock(130, 0.12); },
    lap: () => notes([784, 1047, 1319], 0.09),
    // mancing, kebun, kucing & robot
    cast: () => { noise(0.35, { type: 'bandpass', f: 600, to: 2800, q: 2, vol: 0.1 }); tone(500, 0.1, { vol: 0.08, to: 180, at: 0.4 }); noise(0.15, { f: 900, to: 200, vol: 0.12, at: 0.4 }); },
    splash: () => { noise(0.3, { type: 'bandpass', f: 1400, to: 300, q: 0.8, vol: 0.2 }); notes([1175, 1568], 0.1, { at: 0.08 }); },
    catch: () => { noise(0.35, { f: 2500, to: 300, vol: 0.14 }); notes([587, 740, 880, 1175], 0.09, { at: 0.15 }); },
    miss: () => notes([300, 220], 0.14),
    dig: () => { noise(0.14, { f: 700, to: 200, vol: 0.18 }); noise(0.12, { f: 600, to: 180, vol: 0.14, at: 0.18 }); },
    harvest: () => { noise(0.08, { type: 'highpass', f: 2000, vol: 0.1 }); notes([659, 880, 1109], 0.08, { at: 0.06 }); },
    robot: () => { [880, 1320, 660, 1760, 990].forEach((f, i) => tone(f, 0.07, { type: 'square', vol: 0.04, at: i * 0.08 })); },
  };

  const api = {
    get muted() { return muted; },
    play(name, k = 1) { if (Object.hasOwn(GAME, name)) GAME[name](Math.max(0, Math.min(1, k))); },
    get games() { return Object.keys(GAME); },
    say,
    unlock() { if (!init()) return; if (ctx.state === 'suspended' && !bg) ctx.resume(); syncAmbient(); },
    // aplikasi di latar belakang: semua SFX (termasuk dengung ruangan) diam, preferensi mute user tidak diubah
    background(on) { bg = on; if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },
    ambient(on) { wantAmbient = on; syncAmbient(); },
    // level 0..1 (0 = tidak hujan); dipanggil tiap frame, jadi hanya bereaksi saat berubah
    rain(level, inside = false, storm = false) {
      if (level === rainLevel && inside === rainInside && storm === rainStorm) return;
      rainLevel = level; rainInside = inside; rainStorm = storm; syncRain();
    },
    setMuted(m) {
      muted = m; if (master) master.gain.value = m ? 0 : 0.7; syncAmbient();
      if (store) store.set({ [KEY]: m });
      if (!m) { api.unlock(); api.toggle(); }
    },
    // musik latar (dengung ruangan) bisa dimatikan sendiri tanpa membisukan efek suara
    get music() { return music; },
    setMusic(on) {
      music = on; if (store) store.set({ [MUSIC_KEY]: on });
      if (on) api.unlock(); else syncAmbient();
    },
    load() {
      if (!store) return Promise.resolve(false);
      return store.get([KEY, MUSIC_KEY]).then((r) => {
        muted = r[KEY] === true; music = r[MUSIC_KEY] !== false;
        if (master) master.gain.value = muted ? 0 : 0.7;
        syncAmbient();
        return muted;
      });
    },
    // surface: 'print' (tanah) atau 'splash' (genangan), selain itu lantai/rumput biasa
    step(run, surface) {
      const k = run ? 1.25 : 1;
      if (surface === 'splash') {
        noise(0.22, { type: 'bandpass', f: 2600, to: 700, q: 0.8, vol: 0.24 * k });
        noise(0.12, { type: 'highpass', f: 3800, vol: 0.07 * k, at: 0.03 });
        tone(320, 0.09, { vol: 0.07 * k, to: 760, at: 0.05 });
      } else if (surface === 'print') {
        noise(0.12, { f: 950, to: 240, q: 0.6, vol: 0.24 * k });
        for (let i = 0; i < 3; i++) noise(0.025, { type: 'bandpass', f: 1500 + Math.random() * 900, q: 3, vol: 0.09 * k, at: 0.015 + i * 0.028 });
        tone(70, 0.08, { vol: 0.09 * k, to: 40 });
      } else { noise(0.07, { f: run ? 520 : 380, q: 0.9, vol: run ? 0.22 : 0.15 }); tone(run ? 95 : 80, 0.06, { vol: 0.08, to: 45 }); }
    },
    hover() { tone(1250, 0.07, { type: 'triangle', vol: 0.05 }); },
    open() { noise(0.45, { type: 'bandpass', f: 300, to: 3200, q: 1.2, vol: 0.18 }); tone(523, 0.35, { vol: 0.1, at: 0.28 }); tone(784, 0.45, { vol: 0.09, at: 0.38 }); tone(1047, 0.5, { vol: 0.06, at: 0.48 }); },
    close() { noise(0.3, { type: 'bandpass', f: 2600, to: 260, q: 1.2, vol: 0.14 }); tone(784, 0.2, { vol: 0.08 }); tone(523, 0.3, { vol: 0.08, at: 0.1 }); },
    click() { tone(1800, 0.04, { type: 'square', vol: 0.035 }); tone(900, 0.05, { type: 'triangle', vol: 0.05, at: 0.01 }); },
    toggle() { tone(660, 0.1, { type: 'triangle', vol: 0.09 }); tone(990, 0.14, { type: 'triangle', vol: 0.09, at: 0.08 }); },
    lock() { tone(440, 0.08, { type: 'triangle', vol: 0.05 }); },
    bump() { noise(0.09, { f: 160, vol: 0.12 }); },
    meow(kind = 'meow', pitch = 1, vol = 1) { voice(kind, pitch, vol); },
    eat() { noise(0.05, { f: 2200, q: 2, vol: 0.08 }); noise(0.05, { f: 1800, q: 2, vol: 0.07, at: 0.09 }); },
    drink() { tone(500, 0.05, { vol: 0.05, to: 800 }); tone(420, 0.05, { vol: 0.05, to: 700, at: 0.12 }); },
    pour() { for (let i = 0; i < 8; i++) noise(0.05, { f: 2500, q: 1.5, vol: 0.07, at: i * 0.04 }); },
    // makan pemain: gigitan renyah lalu tiga kunyahan (eat/drink di atas untuk kucing)
    munch() {
      noise(0.09, { type: 'highpass', f: 1500, vol: 0.22 });
      [0.18, 0.4, 0.62].forEach((at) => {
        noise(0.11, { type: 'bandpass', f: 750 + Math.random() * 250, q: 1.4, vol: 0.28, at });
        noise(0.03, { type: 'highpass', f: 2800, vol: 0.08, at: at + 0.04 });
        tone(150, 0.09, { vol: 0.08, to: 85, at });
      });
    },
    // minum pemain: seruput lalu tiga tegukan
    gulp() {
      noise(0.26, { type: 'bandpass', f: 900, to: 2600, q: 3, vol: 0.16 });
      [0.3, 0.54, 0.78].forEach((at) => { tone(190, 0.12, { vol: 0.2, to: 460, at }); noise(0.07, { f: 520, vol: 0.14, at }); });
    },
    // sendok atau gelas menyentuh piring/meja
    clink() { tone(2600, 0.12, { vol: 0.06 }); tone(3900, 0.09, { vol: 0.03, at: 0.01 }); },
    brew() {
      noise(3.5, { type: 'bandpass', f: 3200, to: 1400, q: 0.8, vol: 0.06 });
      for (let i = 0; i < 16; i++) tone(140 + Math.random() * 90, 0.07, { vol: 0.05, to: 260, at: 0.3 + i * 0.2 });
    },
    purr(pitch = 1, vol = 1) { rumble(2.2, pitch, vol); },
    // gym: napas, pukulan ke karung, besi beradu, putaran roda
    engah() { noise(0.35, { type: 'bandpass', f: 1100, to: 600, q: 1.5, vol: 0.09 }); noise(0.3, { type: 'bandpass', f: 700, to: 1200, q: 1.5, vol: 0.07, at: 0.45 }); },
    pukul() { noise(0.1, { f: 700, to: 120, vol: 0.3 }); tone(110, 0.12, { vol: 0.14, to: 55 }); },
    besi() { tone(1450, 0.22, { type: 'triangle', vol: 0.07 }); tone(2170, 0.16, { vol: 0.045, at: 0.012 }); noise(0.05, { f: 900, vol: 0.12 }); },
    kayuh() { noise(0.6, { type: 'bandpass', f: 500, to: 1400, q: 2, vol: 0.1 }); },
    // studio musik: riff amplifier, nada uji speaker, senandung, tepuk bergema
    riff() { [82, 110, 123, 165, 147].forEach((f, i) => { tone(f, 0.35, { type: 'sawtooth', vol: 0.07, at: i * 0.22 }); tone(f * 1.5, 0.35, { type: 'square', vol: 0.025, at: i * 0.22 }); }); },
    nada() { [262, 330, 392, 523].forEach((f, i) => tone(f, 0.3, { vol: 0.09, at: i * 0.2 })); },
    nyanyi() { [[392, 0], [440, 0.4], [523, 0.8], [440, 1.3], [392, 1.7]].forEach(([f, at]) => tone(f, 0.45, { type: 'triangle', vol: 0.1, to: f * 1.02, at })); },
    gema() { [0, 0.16, 0.32, 0.48].forEach((at, i) => noise(0.05, { type: 'bandpass', f: 1500, q: 1.2, vol: 0.22 / (i + 1), at })); },
  };
  // desktop: status dari proses utama (document.hidden tidak berubah karena backgroundThrottling mati); ekstensi: visibilitas tab
  if (window.dd && window.dd.onBackground) window.dd.onBackground(api.background);
  else document.addEventListener('visibilitychange', () => api.background(document.hidden));
  return api;
})();
// `const` di level atas tidak menjadi properti window, padahal modul permainan memanggil window.SFX
window.SFX = SFX;

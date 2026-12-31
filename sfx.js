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

  const api = {
    get muted() { return muted; },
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
    step(run) { noise(0.07, { f: run ? 520 : 380, q: 0.9, vol: run ? 0.22 : 0.15 }); tone(run ? 95 : 80, 0.06, { vol: 0.08, to: 45 }); },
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
    brew() {
      noise(3.5, { type: 'bandpass', f: 3200, to: 1400, q: 0.8, vol: 0.06 });
      for (let i = 0; i < 16; i++) tone(140 + Math.random() * 90, 0.07, { vol: 0.05, to: 260, at: 0.3 + i * 0.2 });
    },
    purr(pitch = 1, vol = 1) { rumble(2.2, pitch, vol); },
  };
  // desktop: status dari proses utama (document.hidden tidak berubah karena backgroundThrottling mati); ekstensi: visibilitas tab
  if (window.dd && window.dd.onBackground) window.dd.onBackground(api.background);
  else document.addEventListener('visibilitychange', () => api.background(document.hidden));
  return api;
})();

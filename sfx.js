/* Sound effect sintetis (WebAudio) untuk ruangan 3D; tanpa file audio. */
const SFX = (() => {
  const KEY = 'ddsnd';
  const store = typeof chrome !== 'undefined' && chrome.storage ? chrome.storage.local : null;
  let ctx = null, master = null, noiseBuf = null, hum = null, muted = false, wantAmbient = false, bg = false;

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
  function syncAmbient() {
    if (!ctx) return;
    const on = wantAmbient && !muted;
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
    setMuted(m) {
      muted = m; if (master) master.gain.value = m ? 0 : 0.7; syncAmbient();
      if (store) store.set({ [KEY]: m });
      if (!m) { api.unlock(); api.toggle(); }
    },
    load() { return store ? store.get(KEY).then((r) => { muted = r[KEY] === true; return muted; }) : Promise.resolve(false); },
    step(run) { noise(0.07, { f: run ? 520 : 380, q: 0.9, vol: run ? 0.22 : 0.15 }); tone(run ? 95 : 80, 0.06, { vol: 0.08, to: 45 }); },
    hover() { tone(1250, 0.07, { type: 'triangle', vol: 0.05 }); },
    open() { noise(0.45, { type: 'bandpass', f: 300, to: 3200, q: 1.2, vol: 0.18 }); tone(523, 0.35, { vol: 0.1, at: 0.28 }); tone(784, 0.45, { vol: 0.09, at: 0.38 }); tone(1047, 0.5, { vol: 0.06, at: 0.48 }); },
    close() { noise(0.3, { type: 'bandpass', f: 2600, to: 260, q: 1.2, vol: 0.14 }); tone(784, 0.2, { vol: 0.08 }); tone(523, 0.3, { vol: 0.08, at: 0.1 }); },
    click() { tone(1800, 0.04, { type: 'square', vol: 0.035 }); tone(900, 0.05, { type: 'triangle', vol: 0.05, at: 0.01 }); },
    toggle() { tone(660, 0.1, { type: 'triangle', vol: 0.09 }); tone(990, 0.14, { type: 'triangle', vol: 0.09, at: 0.08 }); },
    lock() { tone(440, 0.08, { type: 'triangle', vol: 0.05 }); },
    bump() { noise(0.09, { f: 160, vol: 0.12 }); },
    meow() { tone(650, 0.14, { type: 'triangle', vol: 0.07, to: 1000 }); tone(1000, 0.3, { type: 'triangle', vol: 0.07, to: 520, at: 0.12 }); },
    eat() { noise(0.05, { f: 2200, q: 2, vol: 0.08 }); noise(0.05, { f: 1800, q: 2, vol: 0.07, at: 0.09 }); },
    drink() { tone(500, 0.05, { vol: 0.05, to: 800 }); tone(420, 0.05, { vol: 0.05, to: 700, at: 0.12 }); },
    pour() { for (let i = 0; i < 8; i++) noise(0.05, { f: 2500, q: 1.5, vol: 0.07, at: i * 0.04 }); },
    purr() { for (let i = 0; i < 12; i++) noise(0.07, { f: 150, q: 1.2, vol: 0.1, at: i * 0.1 }); },
  };
  // desktop: status dari proses utama (document.hidden tidak berubah karena backgroundThrottling mati); ekstensi: visibilitas tab
  if (window.dd && window.dd.onBackground) window.dd.onBackground(api.background);
  else document.addEventListener('visibilitychange', () => api.background(document.hidden));
  return api;
})();

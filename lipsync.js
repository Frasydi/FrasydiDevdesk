/* Gerak mulut dari suara: volume -> bukaan, formant (frekuensi vokal) -> bentuk a/i/u/e/o, desis -> gigi.
   Bentuk: { on, open 0..1, wide 0..1 (i/e), round 0..1 (o/u), teeth } */
(() => {
  const GATE = 0.06, HOLD = 300;
  const clamp = (v) => Math.max(0, Math.min(1, v));

  // db = hasil getFloatFrequencyData (panjang fftSize / 2)
  function analyze(db, sampleRate) {
    const hz = sampleRate / 2 / db.length;
    let front = 0, voiced = 0, sib = 0, raw = 0, peak = -Infinity, f1 = 500;
    for (let i = Math.ceil(200 / hz); i < db.length && i * hz <= 8000; i++) {
      const f = i * hz, p = Math.pow(10, db[i] / 10);
      raw += p;
      if (f > 4200) sib += p;
      if (f <= 1000 && db[i] > peak) { peak = db[i]; f1 = f; }
      if (f <= 3200) {
        const e = p * (f / 500) * (f / 500); // pre-emphasis: imbangi frekuensi tinggi yang secara alami lemah
        voiced += e; if (f >= 1700) front += e;
      }
    }
    if (raw > 0 && sib / raw > 0.5) return { open: 0.25, wide: 0.8, round: 0, teeth: true };
    const wide = voiced > 0 ? clamp((front / voiced - 0.3) / 0.4) : 0;
    return { open: 0.45 + 0.55 * clamp((f1 - 300) / 420), wide, round: (1 - wide) * clamp((700 - f1) / 300), teeth: wide > 0.6 };
  }

  // penghalus per pembicara; level = rms * 4 (sama dengan VAD)
  function createLip() {
    let peak = 0.25, last = -1e9, prev = 0;
    const s = { on: false, open: 0, wide: 0, round: 0, teeth: false };
    return (level, db, sampleRate, now) => {
      const dt = Math.min(0.1, Math.max(0.001, (now - prev) / 1000)); prev = now;
      peak = Math.max(0.25, level, peak * Math.exp(-dt / 6)); // penyesuaian otomatis untuk mic pelan/keras
      let v = null;
      if (level > GATE) { v = analyze(db, sampleRate); last = now; }
      const target = v ? v.open * Math.sqrt(clamp((level - GATE) / (peak - GATE))) : 0;
      s.open += (target - s.open) * (1 - Math.exp(-dt / (target > s.open ? 0.025 : 0.06)));
      const k = 1 - Math.exp(-dt / 0.045);
      if (v) { s.wide += (v.wide - s.wide) * k; s.round += (v.round - s.round) * k; }
      s.teeth = !!v && v.teeth;
      s.on = now - last < HOLD;
      return s;
    };
  }

  // cadangan bila suaranya tidak sampai ke kita (mis. bicara khusus ke pemain lain): gerak suku kata tiruan
  function procedural(now, seed = 0) {
    const x = now / 1000 * 5 + seed, n = Math.floor(x), h = Math.abs(Math.sin(n * 12.9898 + seed) * 43758.5453) % 1;
    return { on: true, open: Math.sin(Math.PI * (x - n)) * (0.35 + 0.65 * h), wide: h > 0.65 ? 0.8 : 0, round: h < 0.3 ? 0.8 : 0, teeth: h > 0.8 };
  }

  const api = { analyze, createLip, procedural };
  if (typeof window !== 'undefined') window.DDLip = api;
  if (typeof module !== 'undefined') module.exports = api;
})();

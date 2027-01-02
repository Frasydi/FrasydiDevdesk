/* Suara bicara tokoh: teks -> suku kata -> jadwal nada, vokal, dan bentuk mulut. Dibunyikan SFX.say (sintetis, tanpa rekaman).
   Dipakai warga di luar rumah (outdoor.js) dan pemandu Studio (kelas3d.js). */
(() => {
  const VOWEL = {
    a: { f1: 800, f2: 1300, open: 1, wide: 0.3, round: 0 },
    i: { f1: 300, f2: 2300, open: 0.4, wide: 1, round: 0 },
    u: { f1: 350, f2: 800, open: 0.35, wide: 0, round: 1 },
    e: { f1: 500, f2: 1900, open: 0.65, wide: 0.7, round: 0 },
    o: { f1: 500, f2: 900, open: 0.75, wide: 0, round: 0.8 },
  };
  // rate: detik per suku kata · vary: naik-turun nada acak · loud: kerasnya
  const MOOD = {
    talk: { rate: 0.15, pitch: 1, vary: 0.14, loud: 0.6 },
    angry: { rate: 0.115, pitch: 1.35, vary: 0.35, loud: 1 },
    sing: { rate: 0.3, pitch: 1.3, vary: 0, loud: 0.7 },
  };
  const TUNE = [1, 1.125, 1.25, 1.5, 1.333, 1.125];
  const MAX = 80; // suku kata per ucapan
  const NUM = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  const number = (n) => (n < 12 ? NUM[n] : n < 20 ? NUM[n - 10] + ' belas' : n < 100 ? NUM[Math.floor(n / 10)] + ' puluh' + (n % 10 ? ' ' + NUM[n % 10] : '') : String(n).split('').map((d) => NUM[d]).join(' '));

  const clean = (text) => String(text == null ? '' : text).toLowerCase().replace(/💢/g, ' hih! ').replace(/\d+/g, (d) => ' ' + number(Number(d.slice(0, 6))) + ' ');
  const consonant = (c) => (/[scjzxfh]/.test(c) ? 'desis' : /[tkpdgbq]/.test(c) ? 'letup' : /[mn]/.test(c) ? 'sengau' : '');

  function plan(text, { female = false, seed = 0, mood = 'talk' } = {}) {
    const m = MOOD[mood] || MOOD.talk;
    let words = clean(text);
    // orang bertengkar nyerocos: kalimat pendek diulang
    if (mood === 'angry' && (words.match(/[aiueo]/g) || []).length < 6) words += ' ' + words;
    const base = (female ? 225 : 118) * (0.9 + (Math.abs(seed * 37) % 11) / 40) * m.pitch;
    let r = (Math.abs(seed * 131 + words.length * 17) % 233) + 1;
    const rand = () => (r = (r * 57) % 233) / 233;
    const segs = [];
    let t = 0;
    for (const token of words.match(/[a-zà-ÿ]+|[.,!?;:…]+/g) || []) {
      const last = segs[segs.length - 1];
      if (/^[.,!?;:…]/.test(token)) {
        if (last) { if (token.includes('?')) last.f1 = last.f0 * 1.35; else if (/[.!]/.test(token)) last.f1 = last.f0 * 0.82; }
        t += mood === 'angry' ? 0.07 : 0.2;
        continue;
      }
      for (const [, onset, v] of token.matchAll(/([^aiueo]*)([aiueo])/g)) {
        if (segs.length >= MAX) break;
        const f0 = base * (mood === 'sing' ? TUNE[segs.length % TUNE.length] : 1 + (rand() - 0.5) * 2 * m.vary);
        const dur = m.rate * (0.8 + rand() * 0.4);
        segs.push({ at: t, dur, v, c: consonant(onset.slice(-1)), f0, f1: f0 * (mood === 'sing' ? 1 : 0.93 + rand() * 0.14) });
        t += dur;
      }
      t += m.rate * 0.35;
    }
    const end = segs.length ? segs[segs.length - 1].at + segs[segs.length - 1].dur : 0;
    return { segs, dur: end, loud: m.loud, mood };
  }

  // bentuk mulut (format DDLip) pada detik t sejak mulai; null = sudah tidak bicara
  function mouth(p, t) {
    if (!(t >= 0 && t < p.dur)) return null;
    const s = p.segs.find((q) => t >= q.at && t < q.at + q.dur);
    if (!s) return { on: true, open: 0.05, wide: 0, round: 0, teeth: false };
    const k = (t - s.at) / s.dur, v = VOWEL[s.v];
    return { on: true, open: v.open * (0.35 + 0.65 * Math.sin(Math.PI * k)) * (p.mood === 'angry' ? 1 : 0.8), wide: v.wide, round: v.round, teeth: s.c === 'desis' && k < 0.3 };
  }

  // now = detik (jam pemanggil); suara boleh tidak ada (dibisukan), mulut tetap bergerak
  function say(text, opts, now, vol = 1, pan = 0) {
    const p = plan(text, opts);
    if (!p.segs.length) return null;
    const S = typeof window !== 'undefined' && window.SFX;
    return { plan: p, at: now, handle: S && S.say && vol > 0 ? S.say(p, VOWEL, vol, pan) : null };
  }
  const view = (u, now) => (u ? mouth(u.plan, now - u.at) : null);
  const stop = (u) => { if (u && u.handle) u.handle.stop(); };

  const api = { VOWEL, MOOD, number, plan, mouth, say, view, stop };
  if (typeof window !== 'undefined') window.DDBicara = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

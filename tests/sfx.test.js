const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// AudioContext tiruan yang menolak nilai tidak sah, seperti WebAudio asli
function load() {
  const made = [], peaks = [];
  const param = () => {
    const ok = (v, t) => { assert.ok(Number.isFinite(v) && Number.isFinite(t) && t >= 0); peaks.push(v); };
    return { value: 0, cancelScheduledValues() {}, setValueAtTime: ok, linearRampToValueAtTime: ok, exponentialRampToValueAtTime: (v, t) => { assert.ok(v > 0); ok(v, t); } };
  };
  const node = () => { const n = { gain: param(), frequency: param(), Q: param(), playbackRate: param(), connect() {}, start() { n.on = true; }, stop() { n.off = true; } }; made.push(n); return n; };
  function AC() { return { currentTime: 1, sampleRate: 100, destination: {}, createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createBuffer: () => ({ getChannelData: () => new Float32Array(100) }), decodeAudioData: async (name) => ({ name }) }; }
  const window = { AudioContext: AC };
  const src = fs.readFileSync(path.join(__dirname, '..', 'sfx.js'), 'utf8');
  const fetch = async (url) => ({ arrayBuffer: async () => url });
  const SFX = new Function('window', 'document', 'fetch', src + '\nreturn SFX;')(window, { addEventListener() {} }, fetch);
  // modul permainan mengaksesnya lewat window
  assert.strictEqual(window.SFX, SFX);
  SFX.unlock();
  return { SFX, made, peaks };
}

// tunggu rekaman "selesai dimuat"
const flush = () => new Promise((r) => setImmediate(r));
const playing = (nodes, file) => nodes.filter((n) => n.on && n.buffer && n.buffer.name === 'sounds/' + file + '.ogg');

test('setiap efek permainan berbunyi lalu berhenti, dan diam saat dimatikan', () => {
  const { SFX, made } = load();
  for (const name of SFX.games) {
    for (const force of [0, 1]) {
      const from = made.length;
      SFX.play(name, force);
      const sources = made.slice(from).filter((n) => n.on);
      assert.ok(sources.length && sources.every((n) => n.off), name);
    }
  }
  SFX.setMuted(true);
  const from = made.length;
  SFX.games.forEach((name) => SFX.play(name));
  assert.strictEqual(made.length, from);
});

test('semua nama efek yang dipanggil permainan memang ada', () => {
  const { SFX } = load();
  const used = ['sports.js', 'partyui.js', 'rc.js', 'games.js', 'nature.js', 'scene.js'].flatMap((file) => {
    const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    return [...src.matchAll(/(?:\bsound|\bsfx|SFX\.play)\(.*$/gm)]
      // teks pembanding (mis. event === 'hit') bukan nama efek
      .flatMap((m) => [...m[0].replace(/[!=]== '[^']*'/g, '').matchAll(/'([a-z]+)'/g)].map((x) => x[1]));
  });
  const map = /TAP_SOUND = \{([^}]*)\}/.exec(fs.readFileSync(path.join(__dirname, '..', 'partyui.js'), 'utf8'))[1];
  used.push(...[...map.matchAll(/'([a-z]+)'/g)].map((m) => m[1]));
  assert.ok(used.length > 20);
  assert.deepStrictEqual(used.filter((name) => !SFX.games.includes(name)), []);
});

test('langkah di tanah dan genangan punya bunyi sendiri', () => {
  const { SFX, made } = load();
  const sources = (surface) => { const from = made.length; SFX.step(false, surface); const s = made.slice(from).filter((n) => n.on); assert.ok(s.length && s.every((n) => n.off)); return s.length; };
  assert.ok(sources('print') > sources(null));
  assert.ok(sources('splash') > sources(null));
});

test('semua bunyi di jadwal aksi perabot ada, termasuk makan dan minum', () => {
  const { SFX, made } = load();
  const src = fs.readFileSync(path.join(__dirname, '..', 'scene.js'), 'utf8');
  const uses = src.slice(src.indexOf('const USES = {'), src.indexOf('const AP = {'));
  const names = [...uses.matchAll(/\[[\d.]+, '(\w+)'\]/g)].map((m) => m[1]);
  assert.ok(['munch', 'gulp', 'clink'].every((n) => names.includes(n)));
  for (const name of new Set(names)) {
    const from = made.length;
    SFX[name]();
    const sources = made.slice(from).filter((n) => n.on);
    assert.ok(sources.length && sources.every((n) => n.off), name);
  }
});

test('suara meong dan dengkuran membuat sumber bunyi yang dimulai lalu dihentikan', () => {
  const { SFX, made } = load();
  for (const play of [...['meow', 'short', 'hungry', 'chirp'].map((k) => () => SFX.meow(k, 1.3, 0.5)), () => SFX.purr(0.8, 1)]) {
    const from = made.length;
    play();
    const sources = made.slice(from).filter((n) => n.on);
    assert.ok(sources.length >= 2 && sources.every((n) => n.off));
  }
});

test('musik latar bisa dimatikan sendiri, efek suara tetap berbunyi', () => {
  const { SFX, made } = load();
  SFX.ambient(true);
  const hum = made.filter((n) => n.on);
  assert.strictEqual(hum.length, 3);
  SFX.setMusic(false);
  assert.strictEqual(SFX.muted, false);
  const from = made.length;
  SFX.meow();
  assert.ok(made.length > from, 'efek suara tetap ada');
  const before = made.length;
  SFX.ambient(true); SFX.unlock();
  assert.strictEqual(made.length, before, 'dengung tidak menyala lagi');
  SFX.setMusic(true);
  assert.strictEqual(made.slice(before).filter((n) => n.on).length, 3);
});

test('suara hujan hanya saat hujan, ikut mute, dan tidak dibuat ulang tiap frame', async () => {
  const { SFX, made } = load();
  SFX.rain(0.6);
  await flush();
  assert.strictEqual(playing(made, 'rain').length, 0, 'belum masuk ruangan 3D');
  SFX.ambient(true);
  await flush();
  const [source] = playing(made, 'rain');
  assert.ok(source && source.loop && !source.off);
  const count = made.length;
  SFX.rain(0.6); SFX.rain(0.6, true); SFX.rain(1, true);
  assert.strictEqual(made.length, count);
  SFX.setMuted(true);
  assert.ok(source.off);
  SFX.setMuted(false);
  const again = playing(made, 'rain').find((n) => !n.off);
  assert.ok(again, 'menyala lagi setelah mute dibuka');
  SFX.rain(0);
  assert.ok(again.off);
});

test('petir hanya berbunyi saat badai dan berhenti saat badai usai', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { SFX, made } = load();
  SFX.ambient(true);
  SFX.rain(0.75);
  t.mock.timers.tick(60000);
  await flush();
  assert.strictEqual(playing(made, 'thunder').length, 0, 'hujan biasa tanpa petir');
  SFX.rain(1, false, true);
  t.mock.timers.tick(4100);
  await flush();
  assert.strictEqual(playing(made, 'thunder').length, 1);
  SFX.rain(1, false, false);
  t.mock.timers.tick(60000);
  await flush();
  assert.strictEqual(playing(made, 'thunder').length, 1);
});

test('suara bicara bisa dihentikan, dan diam saat dibisukan', () => {
  const B = require('../bicara.js'), { SFX, made } = load();
  const from = made.length, handle = SFX.say(B.plan('Selamat datang, sampai jumpa!'), B.VOWEL, 1);
  const sources = made.slice(from).filter((n) => n.on);
  assert.ok(sources.length === 2 && sources.every((n) => n.off));
  handle.stop();
  SFX.setMuted(true);
  assert.strictEqual(SFX.say(B.plan('halo'), B.VOWEL, 1), null);
});

test('kucing yang jauh (volume 0) atau SFX dimatikan tidak bersuara', () => {
  const { SFX, made } = load();
  const from = made.length;
  SFX.meow('meow', 1, 0); SFX.purr(1, 0);
  assert.strictEqual(made.length, from);
  SFX.setMuted(true);
  SFX.meow(); SFX.purr();
  assert.strictEqual(made.length, from);
});

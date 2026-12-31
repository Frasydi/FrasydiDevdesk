const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function host(stored) {
  let now = 1000;
  const store = new Map(stored ? [['dd.vcam', stored]] : []);
  const mainFlag = [];
  const ctx = {
    window: { dd: { vcam: (v) => mainFlag.push(v) } },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    performance: { now: () => now },
    setInterval: () => 1, clearInterval: () => {},
  };
  vm.runInNewContext(read('vcam.js'), ctx);
  const sent = [];
  const wv = { isConnected: true, send: (_c, m) => sent.push(m), addEventListener() {} };
  return { V: ctx.window.DDVcam, wv, sent, mainFlag, tick: (ms) => { now += ms; } };
}

test('host: hanya tab yang meminta kamera yang mendapat frame, dibatasi 24 fps', () => {
  const h = host();
  h.V.handle(h.wv, { t: 'req', id: 1, start: false });
  assert.strictEqual(h.V.live, false);
  h.V.handle(h.wv, { t: 'req', id: 2, start: true });
  assert.strictEqual(h.V.live, true);
  assert.strictEqual(h.V.due(2000), true);
  assert.strictEqual(h.V.due(2010), false);
  assert.strictEqual(h.V.due(2050), true);
  h.V.handle(h.wv, { t: 'live', level: 3 });
  assert.strictEqual(h.V.level, 1);
  h.V.handle(h.wv, { t: 'stop' });
  assert.strictEqual(h.V.live, false);
  // langganan yang sempat kedaluwarsa pulih lewat denyut berikutnya
  h.V.handle(h.wv, { t: 'live', level: 0 });
  assert.strictEqual(h.V.live, true);
});

test('host: kamera sistem hanya merender pelan sampai ada yang membacanya, dan mati bila driver gagal', async () => {
  const calls = [];
  let wanted = false, fail = false, now = 1000;
  const ctx = {
    window: { dd: { cam: { on: async (v) => calls.push(v), frame: async () => { if (fail) throw new Error('Error: Driver belum terpasang'); return wanted; } } } },
    localStorage: { getItem: () => null, setItem() {} },
    performance: { now: () => now },
    setInterval: () => 1, clearInterval() {},
  };
  vm.runInNewContext(read('vcam.js'), ctx);
  const V = ctx.window.DDVcam;
  const canvas = { getContext: () => ({ getImageData: () => ({ data: [] }) }) };
  const settle = () => new Promise((r) => setImmediate(r));

  await V.setSys(true);
  assert.strictEqual(V.live, true);
  assert.strictEqual(V.due(2000), true);
  assert.strictEqual(V.due(2100), false); // belum dibaca: ±5 fps
  wanted = true; V.publish(canvas); await settle();
  assert.strictEqual(V.sys.wanted, true);
  assert.strictEqual(V.due(2100), true);

  fail = true; V.publish(canvas); await settle();
  assert.strictEqual(V.sys.on, false);
  assert.strictEqual(V.sys.error, 'Driver belum terpasang');
  assert.strictEqual(calls.join(), 'true,false');
});

test('host: mode webcam asli diteruskan ke proses utama dan tidak berlangganan', () => {
  const h = host('0');
  h.V.handle(h.wv, { t: 'req', id: 1, start: true });
  assert.strictEqual(h.sent[0].on, false);
  assert.strictEqual(h.V.live, false);
  h.V.setOn(true);
  assert.deepStrictEqual(h.mainFlag, [false, true]);
});

// halaman meeting tiruan; "host" menjawab permintaan lewat postMessage
function page(answer) {
  const asked = [], listeners = [];
  const track = (kind) => ({
    kind, readyState: 'live', enabled: true, label: kind,
    getSettings: () => ({}), stop() { this.readyState = 'ended'; }, clone() { return track(kind); },
  });
  class MediaStream {
    constructor(tracks) { this.t = tracks; }
    getTracks() { return this.t; }
    getAudioTracks() { return this.t.filter((x) => x.kind === 'audio'); }
    getVideoTracks() { return this.t.filter((x) => x.kind === 'video'); }
  }
  class MediaDevices {
    getUserMedia(c) { asked.push(c); return Promise.resolve(new MediaStream([c.audio && track('audio'), c.video && track('video')].filter(Boolean))); }
    enumerateDevices() { return Promise.resolve([{ kind: 'videoinput', deviceId: 'real' }, { kind: 'audioinput', deviceId: 'mic' }]); }
  }
  const md = new MediaDevices(), sent = [];
  const emit = (m) => listeners.forEach((f) => f({ source: window, data: { ddvcam: 'down', m } }));
  const window = {
    MediaDevices,
    addEventListener: (_t, f) => listeners.push(f),
    postMessage: ({ m }) => {
      sent.push(m);
      if (m.t === 'req') queueMicrotask(() => { emit({ t: 'ans', id: m.id, on: answer }); if (m.start && answer) setImmediate(() => emit({ t: 'frame', buf: new ArrayBuffer(1) })); });
    },
  };
  const canvas = { getContext: () => ({ fillRect() {}, drawImage() {} }), captureStream: () => new MediaStream([track('video')]) };
  vm.runInNewContext(read('desktop/vcam-page.js'), {
    window, navigator: { mediaDevices: md }, document: { createElement: () => canvas }, MediaStream, Blob,
    createImageBitmap: async () => ({ close() {} }),
    AudioContext: class { resume() {} createAnalyser() { return { getFloatTimeDomainData() {} }; } createMediaStreamSource() { return { connect() {} }; } },
    DOMException, setTimeout: (f, ms) => setTimeout(f, ms).unref(), clearTimeout, setInterval: () => 1, clearInterval: () => {},
  });
  return { MediaDevices, md: Object.create(MediaDevices.prototype), asked, sent };
}

test('halaman: kamera game tidak pernah meminta video ke webcam asli', async () => {
  const p = page(true);
  const s = await p.md.getUserMedia({ audio: true, video: true });
  assert.strictEqual(p.asked.length, 1);
  assert.strictEqual(p.asked[0].video, undefined);
  assert.strictEqual(s.getAudioTracks().length, 1);
  assert.strictEqual(s.getVideoTracks()[0].label, 'Kamera Game');
  const cams = (await p.md.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  assert.strictEqual(cams.map((c) => c.label).join(), 'Kamera Game');
  s.getVideoTracks()[0].stop();
  assert.strictEqual(p.sent.at(-1).t, 'stop');
});

test('halaman: mode webcam asli meneruskan apa adanya', async () => {
  const p = page(false);
  await p.md.getUserMedia({ video: true });
  assert.strictEqual(p.asked[0].video, true);
});

const test = require('node:test');
const assert = require('node:assert');
const C = require('../phonecam.js');

const who = { x: 2, z: 3, y: 0, eye: 1.6, yaw: 0, pitch: 0 };

test('kamera depan menghadap wajah karakter dan tidak menembus dinding', () => {
  const open = C.cameraPose(true, who, null);
  assert.deepStrictEqual([open.pos[0], open.pos[2]], [2, 1.5]); // yaw 0 = menghadap -z
  assert.deepStrictEqual([open.target[0], open.target[2]], [2, 3]);
  const walled = C.cameraPose(true, who, { x0: 0, x1: 8, z0: 2.5, z1: 8 });
  assert.strictEqual(walled.pos[2], 2.65);
});

test('kamera belakang melihat ke arah pandang karakter', () => {
  const up = C.cameraPose(false, { ...who, yaw: Math.PI / 2, pitch: 0.5 }, null);
  assert.ok(up.target[0] < up.pos[0] && up.target[1] > up.pos[1]);
});

test('HP tampil di tangan sesuai pemakaian, pindah ke lengan baru, dan disembunyikan saat ditutup', () => {
  const T = require('../lib/three.min.js');
  const parts = () => ({ head: new T.Group(), arms: [new T.Group(), new T.Group()] });
  assert.deepStrictEqual([C.holdMode(false, false, true), C.holdMode(true, false, true), C.holdMode(true, true, true), C.holdMode(false, true, false)], ['', 'chat', 'selfie', 'rear']);

  const store = {}, a = parts();
  C.holdPhone(T, store, a, 'chat');
  assert.ok(store.phone.visible && store.phone.parent === a.arms[1]);
  assert.ok(a.arms[1].rotation.x > 0 && a.head.rotation.x < 0);
  const b = parts();
  C.holdPhone(T, store, b, 'rear');
  assert.ok(store.phone.parent === b.arms[1] && b.arms[0].rotation.x > 0);
  C.holdPhone(T, store, b, '');
  assert.strictEqual(store.phone.visible, false);
});

test('remote balap dipegang dua tangan di tengah badan dan disimpan lagi sesudahnya', () => {
  const T = require('../lib/three.min.js');
  const body = new T.Group(), arms = [-1, 1].map((s) => { const a = new T.Group(); a.position.set(s * 0.2, 1.4, 0); body.add(a); return a; });
  const store = {}, parts = { head: new T.Group(), arms };
  C.holdPhone(T, store, parts, 'rc');
  assert.ok(store.rc.visible && store.rc.parent === body);
  assert.ok(arms.every((a) => a.rotation.x > 0));
  assert.strictEqual(store.rc.position.x, 0);
  assert.ok(store.rc.position.z < 0 && store.rc.position.y < 1.4, 'di depan badan, di bawah bahu');
  C.holdPhone(T, store, parts, '');
  assert.strictEqual(store.rc.visible, false);
});

test('suara TV tersambung ke rekaman, mengikuti volume, dan diputus saat TV mati', () => {
  const links = [];
  const node = () => ({ connect(to) { links.push([this, to]); }, disconnect() { this.off = true; } });
  let gain;
  const ctx = { createGain: () => (gain = { ...node(), gain: { value: 1 } }), createMediaStreamSource: (s) => ({ ...node(), s }) };
  const mix = C.tvMixer(ctx, {});
  const stream = (n) => ({ getAudioTracks: () => Array(n).fill({}) });

  mix({ stream: stream(0), gain: 1 }); // trek audio belum datang
  assert.strictEqual(links.length, 1);
  const s = stream(1);
  mix({ stream: s, gain: 0.5 }); mix({ stream: s, gain: 2 });
  assert.strictEqual(links.length, 2);
  assert.strictEqual(links[1][0].s, s);
  assert.strictEqual(gain.gain.value, 1);
  mix(null);
  assert.ok(links[1][0].off);
  assert.strictEqual(gain.gain.value, 0);
});

test('format video memakai yang pertama didukung', () => {
  assert.strictEqual(C.pickType((t) => t.startsWith('video/webm')), C.TYPES[1]);
  assert.strictEqual(C.pickType(() => false), '');
  assert.strictEqual(C.fmtTime(75400), '01:15');
});

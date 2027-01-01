const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const { newer, modeFor, createUpdater } = require('../desktop/update');

const release = (tag, ok = true) => async () => ({ ok, json: async () => ({ tag_name: tag, html_url: 'https://github.com/Frasydi/FrasydiDevdesk/releases/tag/' + tag }) });
const make = (over) => {
  const opened = [];
  const u = createUpdater({ mode: 'notify', current: '4.1.0', fetch: release('v4.2.0'), open: (x) => opened.push(x), autoUpdater: null, onState: () => {}, ...over });
  return { u, opened };
};

test('membandingkan versi secara angka', () => {
  assert.ok(newer('v4.10.0', '4.9.9'));
  assert.ok(!newer('4.1.0', '4.1.0'));
  assert.ok(!newer('4.0.0', '4.1.0'));
});

test('auto hanya untuk installer Windows dan AppImage', () => {
  const m = (platform, env = {}, isPackaged = true) => modeFor({ platform, env, isPackaged });
  assert.strictEqual(m('win32'), 'auto');
  assert.strictEqual(m('win32', { PORTABLE_EXECUTABLE_DIR: 'C:' }), 'notify');
  assert.strictEqual(m('linux', { APPIMAGE: '/a' }), 'auto');
  assert.strictEqual(m('linux'), 'notify');
  assert.strictEqual(m('darwin'), 'notify');
  assert.strictEqual(m('win32', {}, false), 'notify');
});

test('notify: versi baru diberi tahu dan tombol membuka halaman rilis', async () => {
  const { u, opened } = make();
  u.install();
  await u.check();
  assert.strictEqual(u.state.status, 'available');
  u.install();
  assert.deepStrictEqual(opened, ['https://github.com/Frasydi/FrasydiDevdesk/releases/tag/v4.2.0']);
});

test('notify: diam kalau versi sama, belum ada rilis, atau offline', async () => {
  for (const fetch of [release('v4.1.0'), release('v9.0.0', false), async () => { throw new Error('offline'); }]) {
    const { u } = make({ fetch });
    await u.check();
    assert.strictEqual(u.state.status, 'idle');
  }
});

test('auto: unduh lalu pasang; cek ulang tidak mengganggu yang sudah siap', async () => {
  let checks = 0, installed = 0;
  const au = Object.assign(new EventEmitter(), { checkForUpdates: async () => { checks++; au.emit('update-available', { version: '4.2.0' }); }, quitAndInstall: () => { installed++; } });
  const { u } = make({ mode: 'auto', autoUpdater: au });
  await u.check();
  assert.strictEqual(u.state.status, 'downloading');
  au.emit('download-progress', { percent: 41.6 });
  assert.strictEqual(u.state.percent, 42);
  au.emit('update-downloaded', { version: '4.2.0' });
  await u.check();
  au.emit('error', new Error('x'));
  u.install();
  assert.deepStrictEqual([u.state.status, checks, installed], ['ready', 1, 1]);
});

test('auto: gagal (mis. latest.yml tidak ada) jatuh ke notifikasi unduh manual', async () => {
  const au = Object.assign(new EventEmitter(), { checkForUpdates: async () => { au.emit('error', new Error('404')); throw new Error('404'); } });
  const { u } = make({ mode: 'auto', autoUpdater: au });
  await u.check();
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual([u.state.status, u.state.mode], ['available', 'notify']);
});

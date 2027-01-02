const { app, BrowserWindow, ipcMain, protocol, net, session, dialog, shell, webContents, Tray, Menu, nativeImage, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const WEB = path.join(__dirname, 'web');
const ROOT = app.isPackaged && fs.existsSync(WEB) ? WEB : path.join(__dirname, '..');
const MODS = path.join(__dirname, 'node_modules');
const PART = 'persist:browse', TVPART = 'persist:tv';

protocol.registerSchemesAsPrivileged([{ scheme: 'fdesk', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

let dashWin = null, bgWin = null;
const guests = new Map(); // id -> webContents (tab browser)
let activeTab = null;

/* ---------- storage ---------- */
let localStore = {};
const sessionStore = {};
let storeFile, saveTimer = null;
const MEM_ONLY = (k) => k.startsWith('last:');
function loadStore() { try { localStore = JSON.parse(fs.readFileSync(storeFile, 'utf8')); } catch { localStore = {}; } }
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const out = {};
    for (const [k, v] of Object.entries(localStore)) if (!MEM_ONLY(k)) out[k] = v;
    fs.writeFile(storeFile, JSON.stringify(out), () => {});
  }, 400);
}
const areaOf = (n) => (n === 'session' ? sessionStore : localStore);
const stGet = (n, keys) => {
  const s = areaOf(n);
  if (keys === null) return { ...s };
  const o = {};
  for (const k of keys) if (k in s) o[k] = s[k];
  return o;
};
const stSet = (n, obj) => { Object.assign(areaOf(n), obj); if (n === 'local') saveSoon(); };
const stRemove = (n, keys) => { const s = areaOf(n); keys.forEach((k) => delete s[k]); if (n === 'local') saveSoon(); };
ipcMain.handle('st:get', (_e, n, keys) => stGet(n, keys));
ipcMain.handle('st:set', (_e, n, obj) => stSet(n, obj));
ipcMain.handle('st:remove', (_e, n, keys) => stRemove(n, keys));

/* ---------- pesan runtime / tab ---------- */
const pending = new Map();
let ridSeq = 1;
function ask(wc, msg, sender, ms) {
  return new Promise((resolve) => {
    if (!wc || wc.isDestroyed()) return resolve(undefined);
    const rid = ridSeq++;
    const t = setTimeout(() => { pending.delete(rid); resolve(undefined); }, ms);
    pending.set(rid, (v) => { clearTimeout(t); resolve(v); });
    wc.send('rt:msg', { rid, msg, sender });
  });
}
ipcMain.on('rt:reply', (_e, rid, v) => { const f = pending.get(rid); if (f) { pending.delete(rid); f(v === null ? undefined : v); } });

async function routeMsg(fromId, sender, msg) {
  const targets = [bgWin, dashWin].filter((w) => w && !w.isDestroyed() && w.webContents.id !== fromId).map((w) => w.webContents);
  const replies = await Promise.all(targets.map((wc) => ask(wc, msg, sender, 15000)));
  return replies.find((r) => r !== undefined);
}
ipcMain.handle('rt:send', (e, msg) => {
  const from = e.sender;
  return routeMsg(from.id, guests.has(from.id) ? { tab: tabInfo(from) } : {}, msg);
});

function tabInfo(wc) {
  return { id: wc.id, windowId: 1, url: wc.getURL(), title: wc.getTitle(), active: wc.id === activeTab, status: wc.isLoading() ? 'loading' : 'complete' };
}
const wcOf = (id) => { const wc = guests.get(id); if (!wc || wc.isDestroyed()) throw new Error('No tab with id: ' + id); return wc; };

ipcMain.handle('tabs:query', (_e, q) => {
  let list = [...guests.values()].filter((w) => !w.isDestroyed()).map(tabInfo);
  if (q.active !== undefined) list = list.filter((t) => t.active === q.active);
  if (q.url && q.url !== '<all_urls>') list = list.filter((t) => t.url.includes(String(q.url).replace(/\*/g, '')));
  return list;
});
ipcMain.handle('tabs:get', (_e, id) => tabInfo(wcOf(id)));
ipcMain.handle('tabs:update', async (_e, id, props) => {
  const wc = wcOf(id);
  if (props.url) await wc.loadURL(props.url).catch(() => {});
  if (props.active) { activeTab = id; dashWin?.webContents.send('br:activate', id); }
  return tabInfo(wc);
});
ipcMain.handle('tabs:reload', (_e, id) => { wcOf(id).reload(); });
ipcMain.handle('tabs:create', (_e, props) => { dashWin?.webContents.send('br:newtab', props.url || 'about:blank'); return {}; });
ipcMain.handle('tabs:send', (_e, id, msg) => ask(wcOf(id), msg, { id: 'frasydi-desk' }, 8000));
ipcMain.handle('tabs:capture', async (_e, opts) => {
  const wc = wcOf(activeTab);
  const img = await wc.capturePage();
  return 'data:image/jpeg;base64,' + img.toJPEG(opts.quality || 85).toString('base64');
});
ipcMain.handle('win:capture', async (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w || w.isDestroyed()) return null;
  const img = await w.webContents.capturePage();
  return 'data:image/jpeg;base64,' + img.resize({ width: 768, quality: 'good' }).toJPEG(70).toString('base64');
});
ipcMain.on('br:active', (_e, id) => { activeTab = id; });
// kamera game nyala: webcam asli tidak boleh dibuka tab browser, termasuk dari iframe
let vcamOn = true;
ipcMain.on('vcam:on', (_e, on) => { vcamOn = !!on; });
// kamera virtual sistem (dipakai Chrome/Zoom di luar game); hanya dashboard yang boleh mengaturnya
const camsys = require('./camsys').create();
let camOn = false;
const onlyDash = (e) => { if (!dashWin || e.sender !== dashWin.webContents) throw new Error('Ditolak'); };
function setCam(on) {
  camOn = !!on;
  if (!camOn) camsys.stop();
  if (!camOn && !voiceRoom && dashWin && !dashWin.isDestroyed() && !dashWin.isVisible()) { quitting = true; app.quit(); }
}
ipcMain.handle('cam:status', (e) => { onlyDash(e); return camsys.status(); });
ipcMain.handle('cam:install', (e) => { onlyDash(e); return camsys.install(); });
ipcMain.handle('cam:uninstall', (e) => { onlyDash(e); return camsys.uninstall(); });
ipcMain.handle('cam:on', (e, on) => { onlyDash(e); setCam(on); });
ipcMain.handle('cam:frame', (e, buf) => { onlyDash(e); return camOn && camsys.send(Buffer.from(buf)); });
// streaming TV ke tamu: hanya webview TV milik jendela peminta yang boleh ditangkap
ipcMain.handle('tv:sourceId', (e, id) => {
  const wc = webContents.fromId(id);
  if (!wc || wc.hostWebContents !== e.sender || wc.session !== session.fromPartition(TVPART)) return null;
  return wc.getMediaSourceId(e.sender);
});

// presentasi kelas/kuliah: daftar layar & jendela untuk dipilih host
ipcMain.handle('screen:sources', async (e) => {
  if (!dashWin || e.sender !== dashWin.webContents) return [];
  const list = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } });
  return list.map((s) => ({ id: s.id, name: s.name }));
});
// bioskop butuh suara PC: pilihan host disimpan, lalu diberikan saat dashboard memanggil getDisplayMedia.
// Mengembalikan true bila yang dipilih jendela aplikasi ini sendiri.
let pickedScreen = null;
ipcMain.handle('screen:pick', (e, id) => {
  if (!dashWin || e.sender !== dashWin.webContents) return false;
  pickedScreen = String(id);
  return pickedScreen.split(':')[1] === dashWin.getMediaSourceId().split(':')[1] && pickedScreen.startsWith('window:');
});
const giveScreen = async (req, cb) => {
  const id = pickedScreen; pickedScreen = null;
  try {
    const src = id && (await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } })).find((s) => s.id === id);
    if (!src) return cb(null);
    // suara sistem (loopback) hanya didukung Electron di Windows
    cb(process.platform === 'win32' && req.audioRequested ? { video: src, audio: 'loopback' } : { video: src });
  } catch { cb(null); }
};

// log diagnosa multiplayer (userData/dd-mp.log, dikosongkan tiap aplikasi dibuka)
let mpLog = null;
const writeLog = (line) => {
  try {
    if (!mpLog) { mpLog = path.join(app.getPath('userData'), 'dd-mp.log'); fs.writeFileSync(mpLog, ''); }
    fs.appendFileSync(mpLog, String(line).slice(0, 600) + '\n');
  } catch { /* log bukan hal penting */ }
};
ipcMain.on('dd:log', (e, line) => { if (dashWin && e.sender === dashWin.webContents) writeLog(line); });

/* ---------- debugger (CDP) ---------- */
const dbgAttached = new Set();
ipcMain.handle('dbg:targets', () => [...guests.values()].filter((w) => !w.isDestroyed()).map((w) => ({ type: 'page', tabId: w.id, attached: dbgAttached.has(w.id), url: w.getURL(), title: w.getTitle() })));
ipcMain.handle('dbg:attach', (_e, id, ver) => {
  const wc = wcOf(id);
  if (dbgAttached.has(id) && wc.debugger.isAttached()) return;
  if (wc.debugger.isAttached()) { dbgAttached.add(id); return; }
  wc.debugger.attach(ver || '1.3');
  dbgAttached.add(id);
  if (!wc.__ddDbg) {
    wc.__ddDbg = true;
    wc.debugger.on('message', (_ev, method, params) => bgWin?.webContents.send('dbg:event', { tabId: id }, method, params));
    wc.debugger.on('detach', () => { dbgAttached.delete(id); bgWin?.webContents.send('dbg:detach', { tabId: id }); });
  }
});
ipcMain.handle('dbg:detach', (_e, id) => { const wc = guests.get(id); dbgAttached.delete(id); if (wc && !wc.isDestroyed() && wc.debugger.isAttached()) wc.debugger.detach(); });
ipcMain.handle('dbg:send', (_e, id, method, params) => wcOf(id).debugger.sendCommand(method, params));

/* ---------- cookies ---------- */
ipcMain.handle('ck:getAll', async (_e, d) => {
  const cs = await session.fromPartition(PART).cookies.get(d.url ? { url: d.url } : {});
  return cs.map((c) => ({ ...c, sameSite: c.sameSite === 'no_restriction' ? 'no_restriction' : c.sameSite }));
});

/* ---------- declarativeNetRequest (subset: modifyHeaders pada request dashboard) ---------- */
const dnrRules = new Map();
ipcMain.handle('dnr:update', (_e, o) => {
  (o.removeRuleIds || []).forEach((id) => dnrRules.delete(id));
  (o.addRules || []).forEach((r) => dnrRules.set(r.id, r));
});
function setupDashSession() {
  const ses = session.defaultSession;
  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    if (dashWin && d.webContentsId === dashWin.webContents.id && /^https?:/.test(d.url)) {
      const h = { ...d.requestHeaders };
      // YouTube menolak embed tanpa Referer http(s) (origin fdesk:// tidak diterima)
      if (d.resourceType === 'subFrame' && /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(d.url)) h.Referer = 'https://frasydi-desk.local/';
      for (const r of dnrRules.values()) {
        if (!d.url.startsWith(r.condition.urlFilter)) continue;
        for (const x of r.action.requestHeaders || []) h[x.header] = x.value;
      }
      return cb({ requestHeaders: h });
    }
    cb({});
  });
  ses.webRequest.onHeadersReceived((d, cb) => {
    if (dashWin && d.webContentsId === dashWin.webContents.id && /^https?:/.test(d.url)) {
      const h = { ...d.responseHeaders };
      for (const k of Object.keys(h)) if (/^access-control-/i.test(k)) delete h[k];
      h['Access-Control-Allow-Origin'] = ['*'];
      h['Access-Control-Allow-Headers'] = ['*'];
      h['Access-Control-Allow-Methods'] = ['*'];
      h['Access-Control-Expose-Headers'] = ['*'];
      return cb({ responseHeaders: h });
    }
    cb({});
  });
}

/* ---------- berkas ---------- */
const TEXT_MAX = 2 * 1024 * 1024;
const SKIP = new Set(['node_modules', '.git']);
ipcMain.handle('fs:openFolder', async () => {
  const r = await dialog.showOpenDialog(dashWin, { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('fs:readDir', async (_e, dir) => {
  const ents = await fs.promises.readdir(dir, { withFileTypes: true });
  return ents.filter((e) => !SKIP.has(e.name)).map((e) => ({ name: e.name, path: path.join(dir, e.name), dir: e.isDirectory() }))
    .sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
});
ipcMain.handle('fs:readFile', async (_e, p) => {
  const st = await fs.promises.stat(p);
  if (st.size > TEXT_MAX) return { error: 'File terlalu besar (>2MB)' };
  const buf = await fs.promises.readFile(p);
  if (buf.subarray(0, 8000).includes(0)) return { error: 'File biner tidak bisa dibuka' };
  return { text: buf.toString('utf8') };
});
ipcMain.handle('fs:writeFile', (_e, p, text) => fs.promises.writeFile(p, text, 'utf8'));
ipcMain.handle('fs:create', async (_e, p, isDir) => { if (isDir) await fs.promises.mkdir(p, { recursive: true }); else await fs.promises.writeFile(p, '', { flag: 'wx' }); });
ipcMain.handle('fs:rename', (_e, a, b) => fs.promises.rename(a, b));
ipcMain.handle('fs:remove', (_e, p) => shell.trashItem(p));

/* ---------- terminal ---------- */
let pty = null;
const terms = new Map();
let termSeq = 1;
ipcMain.handle('term:create', (e, cwd, cols, rows) => {
  pty = pty || require('@lydell/node-pty');
  const sh = process.platform === 'win32' ? 'powershell.exe' : process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash');
  const args = process.platform === 'darwin' ? ['-l'] : [];
  const p = pty.spawn(sh, args, { name: 'xterm-256color', cols: cols || 80, rows: rows || 24, cwd: cwd || app.getPath('home'), env: { ...process.env, COLORTERM: 'truecolor' } });
  const id = termSeq++;
  terms.set(id, p);
  p.onData((d) => { if (!e.sender.isDestroyed()) e.sender.send('term:data', id, d); });
  p.onExit(() => { terms.delete(id); if (!e.sender.isDestroyed()) e.sender.send('term:exit', id); });
  return id;
});
ipcMain.on('term:write', (_e, id, d) => terms.get(id)?.write(d));
ipcMain.on('term:resize', (_e, id, c, r) => { try { terms.get(id)?.resize(c, r); } catch {} });
ipcMain.on('term:kill', (_e, id) => { try { terms.get(id)?.kill(); } catch {} terms.delete(id); });

/* ---------- musik (Spotify desktop lewat kontrol media OS) ---------- */
const google = require('./google');
const fromDash = (e) => { if (!dashWin || e.sender !== dashWin.webContents) throw new Error('Tidak diizinkan'); };
ipcMain.handle('google:auth', (e, url) => { fromDash(e); return google.authorize(url, (u) => shell.openExternal(u)); });
ipcMain.handle('google:http', (e, url, opts) => { fromDash(e); return google.request(net.fetch, url, opts); });
const gh = require('./gh');
ipcMain.handle('gh:api', (e, p) => { fromDash(e); return gh.api(p); });
const copilot = require('./copilot');
ipcMain.handle('ai:copilot', (e, prompt, model) => { fromDash(e); return copilot.ask(prompt, model, path.join(app.getPath('userData'), 'copilot-robot')); });
const media = require('./media');
ipcMain.handle('media:state', () => media.state());
ipcMain.handle('media:cmd', (_e, c) => media.command(c));
ipcMain.handle('media:lyrics', (_e, q) => media.lyrics(net, q));
app.on('will-quit', () => {
  media.stop();
  for (const t of terms.values()) { try { t.kill(); } catch {} }
  terms.clear();
  setTimeout(() => app.exit(0), 1500).unref();
});

/* ---------- aplikasi native (desktop custom) ---------- */
const nativeApps = require('./apps');
const iconOf = async (p) => { try { const im = await app.getFileIcon(p, { size: 'large' }); return im.isEmpty() ? '' : im.resize({ width: 48, height: 48 }).toDataURL(); } catch { return ''; } };
ipcMain.handle('apps:list', () => nativeApps.list());
ipcMain.handle('apps:icon', (_e, p) => (typeof p === 'string' && path.isAbsolute(p) ? iconOf(p) : ''));
ipcMain.handle('apps:launch', (_e, p) => nativeApps.launch(shell, p));
ipcMain.handle('apps:pick', async () => {
  const win = process.platform === 'win32';
  const r = await dialog.showOpenDialog(dashWin, {
    title: 'Pilih aplikasi atau file', properties: process.platform === 'darwin' ? ['openFile', 'openDirectory'] : ['openFile'],
    defaultPath: win ? (process.env.ProgramFiles || undefined) : process.platform === 'darwin' ? '/Applications' : '/usr/share/applications',
    filters: win ? [{ name: 'Aplikasi & pintasan', extensions: ['exe', 'lnk', 'bat', 'cmd'] }, { name: 'Semua file', extensions: ['*'] }] : process.platform === 'darwin' ? [{ name: 'Aplikasi', extensions: ['app'] }, { name: 'Semua file', extensions: ['*'] }] : undefined,
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  return { name: path.basename(p, path.extname(p)), path: p, icon: await iconOf(p) };
});

ipcMain.on('app:paths', (e) => {
  e.returnValue = { monaco: 'fdesk://mod/monaco-editor/min/vs', xterm: 'fdesk://mod/@xterm/xterm', fit: 'fdesk://mod/@xterm/addon-fit', webPreload: path.join(__dirname, 'preload-page.js') };
});

/* ---------- jendela ---------- */
app.on('web-contents-created', (_e, wc) => {
  if (wc.getType() !== 'webview') return;
  if (wc.session === session.fromPartition(TVPART)) {
    const ok = (u) => { try { return /(^|\.)youtube\.com$|^accounts\.google\.com$|^consent\.google\.com$/.test(new URL(u).hostname); } catch { return false; } };
    wc.setUserAgent(wc.getUserAgent().replace(/ Electron\/\S+/, ''));
    wc.setWindowOpenHandler(({ url }) => { if (ok(url)) setImmediate(() => wc.loadURL(url)); return { action: 'deny' }; });
    wc.on('will-navigate', (ev, url) => { if (!ok(url)) ev.preventDefault(); });
    wc.on('will-redirect', (ev, url) => { if (!ok(url)) ev.preventDefault(); });
    return;
  }
  guests.set(wc.id, wc);
  // Google Meet/login menolak UA yang menyebut Electron
  wc.setUserAgent(wc.getUserAgent().replace(/ (Electron|frasydi[\w-]*)\/\S+/gi, ''));
  wc.setWindowOpenHandler(({ url }) => { dashWin?.webContents.send('br:newtab', url); return { action: 'deny' }; });
  wc.on('before-input-event', (ev, input) => {
    if (input.type !== 'keyDown') return;
    const ctrl = input.control || input.meta;
    if (input.key === 'F12' || (ctrl && input.shift && input.code === 'KeyI')) { ev.preventDefault(); wc.toggleDevTools(); return; }
    if (ctrl && input.shift && input.code === 'KeyR') { ev.preventDefault(); wc.reloadIgnoringCache(); return; }
    if (input.alt && input.shift && input.code === 'KeyS') {
      ev.preventDefault();
      wc.send('rt:msg', { rid: 0, msg: { t: 'sticky:add' }, sender: {} });
    }
  });
  wc.once('destroyed', () => {
    guests.delete(wc.id); dbgAttached.delete(wc.id);
    if (activeTab === wc.id) activeTab = null;
    for (const w of [bgWin, dashWin]) if (w && !w.isDestroyed()) w.webContents.send('tabs:removed', wc.id);
  });
});

/* Mode latar: saat masih di room, menutup jendela hanya menyembunyikannya. Voice tetap jalan, 3D tidak dirender (document.hidden). */
let voiceRoom = false, quitting = false, tray = null;
function showDash() { if (!dashWin || dashWin.isDestroyed()) return; dashWin.show(); dashWin.focus(); if (tray) { tray.destroy(); tray = null; } }
function makeTray() {
  if (tray) return;
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: 16, height: 16 }));
  tray.setToolTip('Frasydi Desk: aktif di latar belakang (voice room / kamera game)');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Buka Frasydi Desk', click: showDash }, { type: 'separator' }, { label: 'Tutup aplikasi', click: () => { instances.quitOthers({ app, fs, base: baseData, slot }); quitNow(); } }]));
  tray.on('click', showDash);
}
ipcMain.on('voice:room', (_e, on) => {
  voiceRoom = !!on;
  if (!voiceRoom && !camOn && dashWin && !dashWin.isDestroyed() && !dashWin.isVisible()) { quitting = true; app.quit(); }
});
app.on('before-quit', () => { quitting = true; });
// paksa keluar kalau ada jendela/proses yang macet, supaya tidak tertinggal di background
function quitNow() { quitting = true; setTimeout(() => app.exit(0), 5000); app.quit(); }
app.on('second-instance', (_e, _argv, _cwd, data) => { if (data && data.quitAll) quitNow(); });

function createWindows() {
  bgWin = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'preload-bg.js'), contextIsolation: false, sandbox: false, backgroundThrottling: false } });
  bgWin.loadURL('fdesk://app/desktop/bg.html');

  dashWin = new BrowserWindow({
    width: 1400, height: 880, fullscreen: true, backgroundColor: '#0b0d14', title: 'Frasydi Desk', autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload-app.js'), contextIsolation: false, sandbox: false, webviewTag: true, backgroundThrottling: false },
  });
  dashWin.setMenuBarVisibility(false);
  // layar penuh saat dibuka; F11 untuk keluar/masuk lagi
  dashWin.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11' && !i.control && !i.alt && !i.meta) { e.preventDefault(); dashWin.setFullScreen(!dashWin.isFullScreen()); } });
  if (slot > 1) dashWin.on('page-title-updated', (e, t) => { e.preventDefault(); dashWin.setTitle(`${t} (${slot})`); });
  const sendBg = () => { if (dashWin && !dashWin.isDestroyed()) dashWin.webContents.send('win:background', !dashWin.isFocused() || !dashWin.isVisible() || dashWin.isMinimized()); };
  for (const ev of ['blur', 'focus', 'show', 'hide', 'minimize', 'restore']) dashWin.on(ev, sendBg);
  dashWin.webContents.on('will-attach-webview', (_e, wp, params) => {
    delete wp.preloadURL;
    wp.nodeIntegration = false; wp.contextIsolation = true; wp.webSecurity = true; wp.backgroundThrottling = false;
    if (params.partition === TVPART) { delete wp.preload; wp.sandbox = true; return; }
    wp.preload = path.join(__dirname, 'preload-page.js'); wp.sandbox = false;
    params.partition = PART;
  });
  dashWin.webContents.on('console-message', (e, level, message) => {
    const lvl = e.level ?? level;
    if (lvl === 'error' || lvl === 'warning' || lvl >= 2) writeLog(`${new Date().toISOString()} console ${e.message ?? message}`);
  });
  dashWin.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  dashWin.loadURL('fdesk://app/dashboard.html');
  dashWin.on('close', (e) => { if (quitting || !(voiceRoom || camOn)) return; e.preventDefault(); dashWin.hide(); makeTray(); });
  // halaman dimuat ulang / mati: state kamera di renderer hilang, lepas juga di sini
  dashWin.webContents.on('did-start-navigation', (e, _url, inPlace, isMain) => { if ((e.isMainFrame ?? isMain) && !(e.isSameDocument ?? inPlace)) setCam(false); });
  dashWin.webContents.on('render-process-gone', () => setCam(false));
  dashWin.on('closed', () => { if (bgWin && !bgWin.isDestroyed()) bgWin.destroy(); app.quit(); });
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// laptop dua GPU sering menjalankan Electron di GPU terintegrasi; minta GPU diskrit (GTX/RTX)
app.commandLine.appendSwitch('force_high_performance_gpu');
// tiap instance memakai profil sendiri: tidak berebut cache, dan di multiplayer terhitung sebagai pemain berbeda
const instances = require('./instances');
const baseData = app.getPath('userData');
let slot = 1;
while (!app.requestSingleInstanceLock()) {
  if (++slot > instances.MAX) { app.exit(0); break; }
  const dir = instances.profile(baseData, slot);
  fs.mkdirSync(dir, { recursive: true });
  app.setPath('userData', dir);
}
app.whenReady().then(() => {
  // hanya instance pertama yang memasang update, supaya tidak saling menimpa
  if (slot === 1) require('./update').setup({ app, ipcMain, net, shell, getWindow: () => dashWin });
  // Electron 45: tangkapan layar/tab meminta 'display-capture' (bukan lagi 'media'); hanya untuk dashboard
  const okPerm = (wc, p) => p === 'media' || p === 'audioCapture' || p === 'pointerLock' || (p === 'display-capture' && !!dashWin && wc === dashWin.webContents);
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(okPerm(wc, p)));
  session.defaultSession.setPermissionCheckHandler((wc, p) => okPerm(wc, p));
  session.defaultSession.setDisplayMediaRequestHandler(giveScreen);
  const browse = session.fromPartition(PART);
  browse.setPermissionRequestHandler((_wc, p, cb, details) => cb(!(vcamOn && p === 'media' && (details.mediaTypes || []).includes('video'))));
  browse.setPermissionCheckHandler((_wc, p, _origin, details) => !(vcamOn && p === 'media' && details && details.mediaType === 'video'));
  if (process.platform === 'darwin') require('electron').systemPreferences.askForMediaAccess('microphone').catch(() => {});
  storeFile = path.join(app.getPath('userData'), 'storage.json');
  loadStore();
  const serve = (base) => async (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
    const full = path.normalize(path.join(base, rel));
    if (!full.startsWith(base + path.sep)) return new Response('forbidden', { status: 403 });
    const r = await net.fetch(pathToFileURL(full).toString());
    const headers = new Headers(r.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(r.body, { status: r.status, headers });
  };
  const appHandler = serve(ROOT), modHandler = serve(MODS), shellHandler = serve(path.join(__dirname, '..'));
  protocol.handle('fdesk', (req) => {
    const u = new URL(req.url);
    if (u.host === 'mod') return modHandler(req);
    // halaman milik shell desktop (bg.html) tidak ikut tersalin ke desktop/web
    return u.pathname.startsWith('/desktop/') ? shellHandler(req) : appHandler(req);
  });
  setupDashSession();
  createWindows();
});
app.on('window-all-closed', () => app.quit());
app.on('activate', () => { if (dashWin && !dashWin.isDestroyed()) showDash(); else if (!BrowserWindow.getAllWindows().length) createWindows(); });

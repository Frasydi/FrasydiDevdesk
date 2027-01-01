// Cek versi baru di GitHub Releases. Windows (installer) & AppImage: unduh + pasang sendiri
// lewat electron-updater; portable, macOS, deb: cukup beri tahu dan buka halaman unduhan.
const REPO = 'Frasydi/FrasydiDevdesk';
const PAGE = `https://github.com/${REPO}/releases`;
const EVERY = 6 * 3600 * 1000;

function newer(a, b) {
  const parts = (v) => String(v).replace(/^v/i, '').split(/[-+]/)[0].split('.').map((n) => parseInt(n, 10) || 0);
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

function modeFor({ isPackaged, platform, env }) {
  if (!isPackaged) return 'notify';
  if (platform === 'win32') return env.PORTABLE_EXECUTABLE_DIR ? 'notify' : 'auto';
  return platform === 'linux' && env.APPIMAGE ? 'auto' : 'notify';
}

function createUpdater({ mode, current, fetch, open, autoUpdater, onState }) {
  let state = { status: 'idle', mode, current, version: '', percent: 0 }, url = PAGE;
  const set = (patch) => { state = { ...state, ...patch }; onState(state); };

  async function checkNotify() {
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) return;
      const rel = await r.json(), version = String(rel.tag_name || '').replace(/^v/i, '');
      if (!newer(version, current)) return;
      url = String(rel.html_url || '').startsWith(PAGE + '/') ? rel.html_url : PAGE;
      set({ status: 'available', mode: 'notify', version });
    } catch { /* sedang offline: coba lagi nanti */ }
  }

  if (mode === 'auto') {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (i) => set({ status: 'downloading', mode: 'auto', version: i.version, percent: 0 }));
    autoUpdater.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', (i) => set({ status: 'ready', mode: 'auto', version: i.version, percent: 100 }));
    // mis. latest.yml belum diupload atau unduhan putus: tetap beri tahu, unduh manual
    autoUpdater.on('error', () => { if (state.status !== 'ready') { set({ status: 'idle' }); checkNotify(); } });
  }

  return {
    get state() { return state; },
    async check() {
      if (state.status === 'ready' || state.status === 'downloading') return;
      if (mode !== 'auto') return checkNotify();
      try { await autoUpdater.checkForUpdates(); } catch { /* sudah ditangani event 'error' */ }
    },
    install() {
      if (state.status === 'ready') autoUpdater.quitAndInstall();
      else if (state.status === 'available') open(url);
    },
  };
}

// dipasang di proses utama; hanya jendela dashboard yang boleh memanggil
function setup({ app, ipcMain, net, shell, getWindow }) {
  const mode = modeFor({ isPackaged: app.isPackaged, platform: process.platform, env: process.env });
  const updater = createUpdater({
    mode,
    current: app.getVersion(),
    fetch: (...a) => net.fetch(...a),
    open: (u) => shell.openExternal(u),
    autoUpdater: mode === 'auto' ? require('electron-updater').autoUpdater : null,
    onState: (s) => { const w = getWindow(); if (w && !w.isDestroyed()) w.webContents.send('upd:state', s); },
  });
  const fromDash = (e) => { const w = getWindow(); if (!w || e.sender !== w.webContents) throw new Error('Tidak diizinkan'); };
  ipcMain.handle('upd:get', (e) => { fromDash(e); return updater.state; });
  ipcMain.handle('upd:install', (e) => { fromDash(e); updater.install(); });
  setTimeout(() => updater.check(), 8000);
  setInterval(() => updater.check(), EVERY);
  return updater;
}

module.exports = { newer, modeFor, createUpdater, setup };

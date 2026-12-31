/* Deteksi aplikasi terpasang + peluncur aplikasi native (Windows / macOS / Linux). */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const SKIP = /(uninstall|uninst|hapus|readme|read me|help|bantuan|license|release notes|documentation|website|manual)/i;
let cache = null;

function walk(dir, depth, test, out) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (test(e, p)) out.push(p);
    else if (e.isDirectory() && depth > 0 && !e.name.endsWith('.app')) walk(p, depth - 1, test, out);
  }
}

function desktopName(file) {
  let txt; try { txt = fs.readFileSync(file, 'utf8'); } catch { return null; }
  const sec = txt.split(/\r?\n\[/)[0];
  if (/^NoDisplay=true/mi.test(sec) || /^Hidden=true/mi.test(sec) || !/^Type=Application/mi.test(sec)) return null;
  const m = sec.match(/^Name=(.+)$/m);
  return m ? m[1].trim() : null;
}

function scan() {
  const out = [];
  if (process.platform === 'win32') {
    const dirs = [path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'), path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
    dirs.forEach((d) => walk(d, 3, (e, p) => e.isFile() && /\.lnk$/i.test(e.name), out));
    return out.map((p) => ({ name: path.basename(p, path.extname(p)), path: p }));
  }
  if (process.platform === 'darwin') {
    ['/Applications', '/Applications/Utilities', '/System/Applications', '/System/Applications/Utilities', path.join(os.homedir(), 'Applications')]
      .forEach((d) => walk(d, 1, (e) => e.name.endsWith('.app'), out));
    return out.map((p) => ({ name: path.basename(p, '.app'), path: p }));
  }
  const dirs = ['/usr/share/applications', path.join(os.homedir(), '.local/share/applications'), '/var/lib/flatpak/exports/share/applications', path.join(os.homedir(), '.local/share/flatpak/exports/share/applications'), '/var/lib/snapd/desktop/applications'];
  dirs.forEach((d) => walk(d, 1, (e) => e.name.endsWith('.desktop'), out));
  return out.map((p) => ({ name: desktopName(p), path: p })).filter((x) => x.name);
}

function list() {
  if (cache) return cache;
  const seen = new Set();
  cache = scan().filter((a) => a.name && !SKIP.test(a.name) && !seen.has(a.name.toLowerCase()) && seen.add(a.name.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return cache;
}

function detach(cmd, args) {
  return new Promise((res) => {
    const c = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    c.once('error', (e) => res(e.code || 'error')); c.once('spawn', () => { c.unref(); res(''); });
  });
}

async function launch(shell, p) {
  if (typeof p !== 'string' || !path.isAbsolute(p) || !fs.existsSync(p)) return 'File tidak ditemukan';
  if (process.platform === 'linux') {
    if (p.endsWith('.desktop')) {
      if (!(await detach('gio', ['launch', p]))) return '';
      return (await detach('gtk-launch', [path.basename(p)])) ? 'Gagal membuka aplikasi' : '';
    }
    try { fs.accessSync(p, fs.constants.X_OK); return (await detach(p, [])) ? 'Gagal menjalankan file' : ''; } catch { /* bukan executable */ }
  }
  return (await shell.openPath(p)) || '';
}

module.exports = { list, launch };

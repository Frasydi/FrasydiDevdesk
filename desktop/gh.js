// Papan GitHub lewat login GitHub CLI: hanya permintaan GET yang dipakai papan.
const { execFile } = require('child_process');

const ALLOWED = [/^user$/, /^search\/issues\?per_page=\d+&q=[\w%.!~*'()-]+$/, /^repos\/[\w.-]+\/[\w.-]+\/actions\/runs\?per_page=\d+$/];
const allowed = (p) => typeof p === 'string' && !p.includes('..') && ALLOWED.some((r) => r.test(p));

function api(path, run = execFile) {
  if (!allowed(path)) return Promise.reject(new Error('Permintaan tidak diizinkan'));
  return new Promise((resolve, reject) => {
    run('gh', ['api', '--method', 'GET', path], { timeout: 20000, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      let data = null;
      try { data = JSON.parse(stdout); } catch { /* bukan JSON */ }
      if (!err) return resolve({ status: 200, data });
      if (err.code === 'ENOENT') return reject(new Error('GitHub CLI (gh) tidak ditemukan'));
      const status = Number((/HTTP (\d{3})/.exec(stderr) || [])[1]) || 500;
      resolve({ status, data: data || { message: String(stderr || err.message).trim().slice(0, 200) } });
    });
  });
}

module.exports = { api, allowed };

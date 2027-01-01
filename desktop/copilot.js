// Robot asisten lewat GitHub Copilot CLI: hanya bertanya-jawab, tanpa alat untuk membaca, menulis, atau menjalankan apa pun.
const { execFile } = require('child_process');
const fs = require('fs');

function args(prompt, model) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 16000) throw new Error('Pertanyaan tidak valid');
  const out = ['-p', prompt, '-s', '--available-tools=ask_user', '--disable-builtin-mcps', '--no-custom-instructions'];
  if (model) {
    if (typeof model !== 'string' || !/^[a-z0-9][\w.-]{0,79}$/i.test(model)) throw new Error('Nama model tidak valid');
    out.push('--model', model);
  }
  return out;
}

// cwd: folder kosong supaya tidak ada berkas proyek yang ikut terbaca
async function ask(prompt, model, cwd, run = execFile) {
  const list = args(prompt, model);
  fs.mkdirSync(cwd, { recursive: true });
  return new Promise((resolve, reject) => {
    const child = run('copilot', list, { cwd, timeout: 120000, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      const text = String(stdout || '').trim();
      if (!err && text) return resolve(text);
      if (err && err.code === 'ENOENT') return reject(new Error('Copilot CLI tidak ditemukan. Pasang (winget install GitHub.Copilot) lalu login.'));
      if (err && err.killed) return reject(new Error('Copilot terlalu lama menjawab'));
      reject(new Error(String(stderr || (err && err.message) || 'Jawaban kosong').trim().slice(0, 300)));
    });
    if (child && child.stdin) child.stdin.end();
  });
}

module.exports = { ask, args };

// Membaca .env (dan variabel lingkungan) lalu menulis config.js yang dimuat klien sebelum skrip lain.
// Dijalankan otomatis oleh `npm run stage|dist` di desktop/; untuk ekstensi Chrome jalankan: node build-config.js
const fs = require('fs');
const path = require('path');

const root = __dirname;
const env = {};
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (m && !line.trim().startsWith('#')) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
let server = (process.env.DD_SERVER_URL || env.DD_SERVER_URL || '').trim().replace(/^http(s?):\/\//i, 'ws$1://');
if (server && !/^wss?:\/\/[^\s]+$/i.test(server)) {
  console.error('DD_SERVER_URL harus diawali http(s):// atau ws(s):// ->', server);
  process.exit(1);
}

const body = '// dibuat otomatis oleh build-config.js dari .env — jangan diedit\nwindow.DD_CONFIG = ' + JSON.stringify({ server }) + ';\n';
const targets = [path.join(root, 'config.js')];
const staged = path.join(root, 'desktop', 'web');
if (fs.existsSync(staged)) targets.push(path.join(staged, 'config.js'));
for (const t of targets) fs.writeFileSync(t, body);
console.log('config.js -> server =', server || '(kosong: multiplayer nonaktif)');

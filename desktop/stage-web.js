// Menyalin berkas ekstensi (root proyek) ke desktop/web agar ikut terkemas oleh electron-builder.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(__dirname, 'web');
const skip = new Set(['desktop', 'server', 'node_modules', '.git', '.github', 'tests', '.env', '.env.example', '.gitignore', 'build-config.js', 'README.md', 'package.json', 'package-lock.json']);

require('child_process').execFileSync(process.execPath, [path.join(root, 'build-config.js')], { stdio: 'inherit' });
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const name of fs.readdirSync(root)) {
  if (skip.has(name)) continue;
  fs.cpSync(path.join(root, name), path.join(out, name), { recursive: true });
}
console.log('web staged ->', out);

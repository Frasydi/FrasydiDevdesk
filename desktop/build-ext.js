// Build ekstensi Chrome: stage -> minify -> zip (deflate level 9).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const esbuild = require('esbuild');

require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'stage-web.js')], { stdio: 'inherit' });

const out = path.join(__dirname, 'dist', 'ext');
const zipFile = path.join(__dirname, 'dist', 'frasydi-desk-ext.zip');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, 'web'), out, { recursive: true });

const files = fs.readdirSync(out, { recursive: true })
  .filter((f) => fs.statSync(path.join(out, f)).isFile())
  .map((f) => f.split(path.sep).join('/'))
  .sort();

let before = 0, after = 0;
const entries = files.map((name) => {
  const file = path.join(out, name);
  let data = fs.readFileSync(file);
  before += data.length;
  const loader = /\.min\.js$/.test(name) ? null : { '.js': 'js', '.css': 'css', '.json': 'json' }[path.extname(name)];
  if (loader === 'json') data = Buffer.from(JSON.stringify(JSON.parse(data)));
  else if (loader) data = Buffer.from(esbuild.transformSync(data.toString(), { loader, minify: true, charset: 'utf8', legalComments: 'none' }).code);
  if (loader) fs.writeFileSync(file, data);
  after += data.length;
  return { name: Buffer.from(name), data };
});

const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const locals = [], central = [];
let offset = 0;
for (const { name, data } of entries) {
  const packed = zlib.deflateRawSync(data, { level: 9, memLevel: 9 });
  const method = packed.length < data.length ? 8 : 0, body = method ? packed : data;
  // versi 2.0, flag nama UTF-8, tanggal 1980-01-01 supaya hasil build selalu sama
  const head = Buffer.concat([u16(20), u16(0x800), u16(method), u16(0), u16(0x21), u32(zlib.crc32(data)), u32(body.length), u32(data.length), u16(name.length), u16(0)]);
  locals.push(u32(0x04034b50), head, name, body);
  central.push(u32(0x02014b50), u16(20), head, u16(0), u16(0), u16(0), u32(0), u32(offset), name);
  offset += 4 + head.length + name.length + body.length;
}
const dir = Buffer.concat(central);
fs.writeFileSync(zipFile, Buffer.concat([...locals, dir, u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(dir.length), u32(offset), u16(0)]));

const kb = (n) => (n / 1024).toFixed(0) + ' KB';
console.log('ekstensi ->', out);
console.log('mentah', kb(before), '| minify', kb(after), '| zip', kb(fs.statSync(zipFile).size), '->', zipFile);

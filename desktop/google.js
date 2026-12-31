/* Bagian proses utama untuk login Google: server loopback penerima kode OAuth + proxy HTTP terbatas. */
const http = require('http');

const HOSTS = new Set(['oauth2.googleapis.com', 'www.googleapis.com']);

function allowed(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && HOSTS.has(u.hostname); } catch { return false; }
}

let cancel = null;
// buka halaman login di browser sistem, tunggu Google mengalihkan kembali ke 127.0.0.1
function authorize(authUrl, open, timeout = 180000) {
  const u = new URL(authUrl);
  if (u.protocol !== 'https:' || u.hostname !== 'accounts.google.com') return Promise.reject(new Error('URL login tidak diizinkan'));
  if (cancel) cancel(new Error('Login diulang'));
  return new Promise((resolve, reject) => {
    let redirectUri = '';
    const server = http.createServer((req, res) => {
      const params = Object.fromEntries(new URL(req.url, redirectUri).searchParams);
      if (!(params.code || params.error) || params.state !== u.searchParams.get('state')) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
      res.end('<!doctype html><title>Frasydi Desk</title><body style="font:16px system-ui;padding:40px">Selesai. Kembali ke Frasydi Desk, tab ini boleh ditutup.</body>');
      done(null, { params, redirectUri });
    });
    const timer = setTimeout(() => done(new Error('Waktu login habis')), timeout);
    function done(err, value) {
      clearTimeout(timer); cancel = null; server.close();
      if (err) reject(err); else resolve(value);
    }
    cancel = done;
    server.on('error', done);
    server.listen(0, '127.0.0.1', () => {
      redirectUri = 'http://127.0.0.1:' + server.address().port;
      u.searchParams.set('redirect_uri', redirectUri);
      Promise.resolve(open(u.toString())).catch(done);
    });
  });
}

async function request(fetchFn, url, { method = 'GET', headers, body } = {}) {
  if (!allowed(url)) throw new Error('Alamat tidak diizinkan');
  const r = await fetchFn(url, { method, headers, body });
  return { status: r.status, data: await r.json().catch(() => null) };
}

module.exports = { allowed, authorize, request };

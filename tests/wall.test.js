const test = require('node:test');
const assert = require('node:assert');

globalThis.window = globalThis;
require('../gcal.js');
require('../wall.js');
const desktop = require('../desktop/google.js');
const { DDGcal, DDWall } = globalThis;

function fakeGoogle() {
  const calls = [], g = { calls, saved: {}, time: 1000, refreshError: null, expired: 0, events: [] };
  g.store = { get: async () => ({ ...g.saved }), set: async (o) => Object.assign(g.saved, structuredClone(o)) };
  g.authorize = async (url) => { g.auth = new URL(url); return { params: { code: 'kode', state: g.auth.searchParams.get('state') }, redirectUri: 'http://127.0.0.1:5000' }; };
  g.http = async (url, opts) => {
    calls.push({ url, opts });
    if (url.includes('/token')) {
      const form = Object.fromEntries(new URLSearchParams(opts.body));
      g.form = form;
      if (form.grant_type === 'authorization_code') return { status: 200, data: { access_token: 'a1', refresh_token: 'r1', expires_in: 3600 } };
      return g.refreshError ? { status: 400, data: { error: g.refreshError } } : { status: 200, data: { access_token: 'a2', expires_in: 3600 } };
    }
    if (g.expired) { g.expired--; return { status: 401, data: null }; }
    return { status: 200, data: { items: g.events } };
  };
  g.client = DDGcal.create({ http: g.http, authorize: g.authorize, store: g.store, now: () => g.time });
  return g;
}

test('isian tanggal dan jam yang diketik bebas', () => {
  assert.strictEqual(DDWall.parseDate('31/7/2025'), '2025-07-31');
  assert.strictEqual(DDWall.parseDate('2025-7-1'), '2025-07-01');
  assert.strictEqual(DDWall.parseDate('31/2/2025'), null);
  assert.strictEqual(DDWall.parseTime(' '), '');
  assert.strictEqual(DDWall.parseTime('930'), '09:30');
  assert.strictEqual(DDWall.parseTime('9'), '09:00');
  assert.strictEqual(DDWall.parseTime('24:00'), null);
});

test('login memakai PKCE dan token tersimpan', async () => {
  const g = fakeGoogle();
  await g.client.connect(' id ', ' rahasia ');
  const challenge = require('node:crypto').createHash('sha256').update(g.form.code_verifier).digest('base64url');
  assert.strictEqual(g.auth.searchParams.get('code_challenge'), challenge);
  assert.strictEqual(g.form.redirect_uri, 'http://127.0.0.1:5000');
  assert.strictEqual(g.saved.gcal.refresh, 'r1');
  assert.ok(g.client.connected());
});

test('balasan login dengan state lain ditolak', async () => {
  const g = fakeGoogle();
  const client = DDGcal.create({ http: g.http, store: g.store, authorize: async () => ({ params: { code: 'x', state: 'palsu' }, redirectUri: 'r' }) });
  await assert.rejects(client.connect('id', 's'), /tidak valid/);
  assert.strictEqual(g.calls.length, 0);
});

test('token diperbarui saat 401 dan dilupakan saat invalid_grant', async () => {
  const g = fakeGoogle();
  await g.client.connect('id', 's');
  g.expired = 1;
  await g.client.load(2025, 0);
  assert.strictEqual(g.calls.at(-1).opts.headers.Authorization, 'Bearer a2');
  g.time += 2 * 3600 * 1000; g.refreshError = 'invalid_grant';
  await assert.rejects(g.client.load(2025, 0, true), /hubungkan lagi/);
  assert.ok(!g.client.connected());
  assert.strictEqual(g.client.client.clientId, 'id');
  assert.deepStrictEqual(g.client.cached(2025, 0), []);
});

test('acara seharian dan lintas hari', () => {
  const [a, b] = DDGcal.normEvents([
    { summary: 'Rapat', start: { dateTime: '2025-03-05T23:00:00' }, end: { dateTime: '2025-03-06T01:00:00' } },
    { summary: 'Libur', start: { date: '2025-03-01' }, end: { date: '2025-03-03' } },
    { status: 'cancelled', start: { date: '2025-03-01' } },
  ]);
  assert.deepStrictEqual(a.days, ['2025-03-01', '2025-03-02']);
  assert.deepStrictEqual(b.days, ['2025-03-05', '2025-03-06']);
  assert.strictEqual(b.time, '23:00');
});

test('isi acara baru', () => {
  assert.deepStrictEqual(DDGcal.eventBody({ title: ' Cuti ', date: '2025-12-31', time: '' }), { summary: 'Cuti', start: { date: '2025-12-31' }, end: { date: '2026-01-01' } });
  const timed = DDGcal.eventBody({ title: 'x', date: '2025-01-01', time: '23:30', minutes: 60 }, 'Asia/Jakarta');
  assert.strictEqual(timed.end.dateTime, '2025-01-02T00:30:00');
  assert.throws(() => DDGcal.eventBody({ title: ' ', date: '2025-01-01' }), /Judul/);
});

test('edit acara: ganti judul tidak menggeser jadwal, ganti jadwal mempertahankan lamanya', async () => {
  const g = fakeGoogle();
  await g.client.connect('id', 's');
  g.events = [{ id: 'a/1', summary: 'Libur', start: { date: '2025-03-01' }, end: { date: '2025-03-04' }, extendedProperties: { private: { devdesk: '1' } } }];
  const [old] = await g.client.load(2025, 2);
  const sent = async (ev) => { await g.client.update(old, ev); return g.calls.at(-1); };

  const renamed = await sent({ title: 'Cuti', date: old.date, time: '', minutes: '60' });
  assert.strictEqual(renamed.opts.method, 'PATCH');
  assert.ok(renamed.url.endsWith('/events/a%2F1'));
  assert.deepStrictEqual(JSON.parse(renamed.opts.body), { summary: 'Cuti' });

  const moved = JSON.parse((await sent({ title: 'Libur', date: '2025-03-10', time: '' })).opts.body);
  assert.strictEqual(moved.end.date, '2025-03-13');

  const timed = JSON.parse((await sent({ title: 'Libur', date: old.date, time: '09:00', minutes: '30' })).opts.body);
  assert.strictEqual(timed.start.date, null);
  assert.strictEqual(timed.end.dateTime, '2025-03-01T09:30:00');
});

test('hanya acara buatan DevDesk yang bisa diubah atau dihapus', async () => {
  const g = fakeGoogle();
  await g.client.connect('id', 's');
  await g.client.add({ title: 'Baru', date: '2025-03-01', time: '' });
  const made = JSON.parse(g.calls.at(-1).opts.body);
  const google = { id: 'g1', summary: 'Ulang tahun', start: { date: '2025-03-02' }, end: { date: '2025-03-03' } };
  g.events = [{ ...made, id: 'd1' }, google];
  const [own, other] = await g.client.load(2025, 2);

  const sent = g.calls.length;
  await assert.rejects(g.client.update(other, { title: 'x', date: other.date, time: '' }), /Google Calendar/);
  await assert.rejects(g.client.remove(other), /Google Calendar/);
  assert.strictEqual(g.calls.length, sent);

  await g.client.remove(own);
  assert.strictEqual(g.calls.at(-1).opts.method, 'DELETE');
  assert.ok(g.calls.at(-1).url.endsWith('/events/d1'));
});

test('tanpa Google, acara disimpan lokal dan bisa diubah serta dihapus', async () => {
  const g = fakeGoogle();
  await g.client.add({ title: 'Rapat', date: '2025-03-05', time: '09:00', minutes: '30' });
  let [ev] = await g.client.load(2025, 2);
  assert.deepStrictEqual([ev.title, ev.time, ev.minutes, ev.own], ['Rapat', '09:00', 30, true]);
  assert.strictEqual(g.saved.acara.length, 1);

  await g.client.update(ev, { title: 'Demo', date: '2025-04-01', time: '' });
  assert.deepStrictEqual(g.client.cached(2025, 2), []);
  [ev] = g.client.cached(2025, 3);
  assert.deepStrictEqual([ev.title, ev.allDay], ['Demo', true]);

  await g.client.remove(ev);
  assert.deepStrictEqual(g.saved.acara, []);
  assert.strictEqual(g.calls.length, 0);
});

test('desktop hanya meneruskan alamat Google', () => {
  assert.ok(desktop.allowed('https://oauth2.googleapis.com/token'));
  assert.ok(!desktop.allowed('http://oauth2.googleapis.com/token'));
  assert.ok(!desktop.allowed('https://oauth2.googleapis.com.jahat.com/token'));
  assert.ok(!desktop.allowed('file:///C:/rahasia'));
});

test('login desktop menerima balasan lewat loopback', async () => {
  const res = await desktop.authorize('https://accounts.google.com/o/oauth2/v2/auth?state=s', async (url) => {
    const back = new URL(url).searchParams.get('redirect_uri');
    await fetch(back + '/favicon.ico');
    await fetch(back + '/?code=abc&state=s');
  }, 5000);
  assert.deepStrictEqual(res.params, { code: 'abc', state: 's' });
  assert.match(res.redirectUri, /^http:\/\/127\.0\.0\.1:\d+$/);
});

test('isi sticky note dari rumah lain dirapikan', () => {
  assert.deepStrictEqual(DDWall.noteData(undefined), { t: '', k: 0 });
  assert.deepStrictEqual(DDWall.noteData({ t: 'a'.repeat(999), k: 99 }), { t: 'a'.repeat(DDWall.NOTE_MAX), k: 0 });
});

test('grid bulan mulai Senin dan teks catatan dibungkus', () => {
  const cells = DDWall.monthCells(2025, 5); // 1 Juni 2025 = Minggu
  assert.strictEqual(cells.indexOf(1), 6);
  assert.strictEqual(cells.length % 7, 0);
  const fits = (s) => s.length <= 5;
  assert.deepStrictEqual(DDWall.wrap('abc de fghijklm', fits, 9), ['abc', 'de', 'fghij', 'klm']);
  assert.deepStrictEqual(DDWall.wrap('satu dua tiga', fits, 2), ['satu', 'dua…']);
});

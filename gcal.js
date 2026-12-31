/* Acara kalender: disimpan lokal; Google Calendar opsional (OAuth authorization code + PKCE). */
(() => {
  const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth', TOKEN = 'https://oauth2.googleapis.com/token';
  const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
  const SCOPE = 'https://www.googleapis.com/auth/calendar.events', KEY = 'gcal', LOCAL = 'acara';
  // penanda acara buatan DevDesk; hanya acara bertanda ini yang boleh diubah atau dihapus
  const MARK = { private: { devdesk: '1' } };
  const isOwn = (e) => !!(e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.devdesk === '1');
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

  // acara Google -> { title, allDay, time, days: hari yang dilewati }
  function normEvents(items) {
    return (items || []).filter((e) => e && e.status !== 'cancelled' && e.start).map((e) => {
      const allDay = !!e.start.date;
      const start = allDay ? fromKey(e.start.date) : new Date(e.start.dateTime);
      let end = e.end ? (allDay ? fromKey(e.end.date) : new Date(e.end.dateTime)) : start;
      end = new Date(Math.max(start.getTime(), end.getTime() - 1)); // akhir dari Google bersifat eksklusif
      const days = [];
      for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d <= end && days.length < 62; d.setDate(d.getDate() + 1)) days.push(dayKey(d));
      // lama asli (menit, atau jumlah hari untuk acara seharian) supaya tidak berubah saat diedit
      const length = e.end ? (allDay ? fromKey(e.end.date) : new Date(e.end.dateTime)) - start : 0;
      return {
        id: e.id, own: isOwn(e), repeats: !!e.recurringEventId, title: e.summary || '(tanpa judul)', allDay, date: days[0] || dayKey(start),
        time: allDay ? '' : pad(start.getHours()) + ':' + pad(start.getMinutes()),
        minutes: allDay ? 0 : Math.round(length / 60000), span: allDay ? Math.max(1, Math.round(length / 86400000)) : 1,
        start: start.getTime(), days,
      };
    }).sort((a, b) => a.start - b.start);
  }

  function eventBody({ title, date, time, minutes, days }, timeZone) {
    const summary = String(title || '').trim().slice(0, 200);
    if (!summary) throw new Error('Judul acara wajib diisi');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('Tanggal tidak valid');
    const from = fromKey(date);
    if (!time) { const next = new Date(from); next.setDate(next.getDate() + (days || 1)); return { summary, start: { date }, end: { date: dayKey(next) } }; }
    const [h, m] = time.split(':').map(Number); from.setHours(h, m);
    const to = new Date(from.getTime() + (Math.max(5, Number(minutes) || 60)) * 60000);
    const local = (d) => ({ dateTime: dayKey(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00', timeZone });
    return { summary, start: local(from), end: local(to) };
  }

  // isi PATCH: waktu hanya dikirim kalau diubah, jadi ganti judul saja tidak menyentuh jadwal
  function eventPatch(old, ev, timeZone) {
    const body = eventBody({ ...ev, days: old.span }, timeZone);
    if (ev.date === old.date && ev.time === old.time && (!ev.time || Number(ev.minutes) === old.minutes)) return { summary: body.summary };
    // null menghapus sisa format lama saat acara berubah dari/ke seharian
    const blank = { date: null, dateTime: null, timeZone: null };
    return { summary: body.summary, start: { ...blank, ...body.start }, end: { ...blank, ...body.end } };
  }

  const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const randomText = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challengeOf = async (v) => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));

  // o: { http(url, {method, headers, body}) -> {status, data}, authorize(urlTanpaRedirect) -> {params, redirectUri}, store, now() }
  function create(o) {
    const now = o.now || Date.now, months = new Map();
    let cfg = null, version = 0;
    const save = () => { version++; return o.store && Promise.resolve(o.store.set({ [KEY]: cfg })).catch(() => {}); };
    // acara lokal disimpan dalam bentuk yang sama dengan acara Google
    let local = [];
    const setLocal = (raw) => { local = normEvents(raw).map((e) => ({ ...e, local: true })); version++; };
    const readLocal = async () => (o.store && (await o.store.get(LOCAL))[LOCAL]) || [];
    const ready = o.store ? Promise.all([
      o.store.get(KEY).then((r) => { cfg = r[KEY] || null; version++; }),
      readLocal().then(setLocal),
    ]).catch(() => {}) : Promise.resolve();
    let localRaw = [];
    // baca ulang sebelum menulis supaya perubahan dari tab lain tidak tertimpa
    async function writeLocal(change) {
      await ready;
      localRaw = change(o.store ? await readLocal() : localRaw);
      if (o.store) await o.store.set({ [LOCAL]: localRaw });
      setLocal(localRaw);
    }
    const localEvent = (id, ev) => ({ id, ...eventBody(ev), extendedProperties: MARK });
    function cached(y, m) {
      const prefix = y + '-' + pad(m + 1), mine = local.filter((e) => e.days.some((d) => d.startsWith(prefix)));
      const google = (months.get(y + '-' + m) || {}).list || [];
      return mine.length ? [...google, ...mine].sort((a, b) => a.start - b.start) : google;
    }

    async function token(params) {
      const res = await o.http(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString() });
      const d = res.data || {};
      if (res.status !== 200 || !d.access_token) throw Object.assign(new Error(d.error_description || d.error || 'Login Google gagal (' + res.status + ')'), { code: d.error });
      return d;
    }
    async function refresh() {
      try {
        const d = await token({ grant_type: 'refresh_token', refresh_token: cfg.refresh, client_id: cfg.clientId, client_secret: cfg.clientSecret });
        Object.assign(cfg, { access: d.access_token, exp: now() + (d.expires_in || 3600) * 1000 });
        await save();
      } catch (e) {
        if (e.code === 'invalid_grant') { cfg = { clientId: cfg.clientId, clientSecret: cfg.clientSecret }; months.clear(); await save(); throw new Error('Sesi Google berakhir, hubungkan lagi'); }
        throw e;
      }
    }
    const connected = () => !!(cfg && cfg.refresh);
    const mustOwn = (ev) => { if (!ev.own) throw new Error('Acara dari Google Calendar hanya bisa diubah di Google Calendar'); };
    const eventUrl = (ev) => API + '/' + encodeURIComponent(ev.id);
    async function api(url, opts = {}) {
      if (!connected()) throw new Error('Google Calendar belum terhubung');
      if (!cfg.access || now() > cfg.exp - 60000) await refresh();
      const call = () => o.http(url, { ...opts, headers: { ...opts.headers, Authorization: 'Bearer ' + cfg.access } });
      let res = await call();
      if (res.status === 401) { await refresh(); res = await call(); }
      if (res.status < 200 || res.status >= 300) throw new Error((res.data && res.data.error && res.data.error.message) || 'Google Calendar error ' + res.status);
      return res.data;
    }

    return {
      ready,
      connected,
      get version() { return version; },
      get client() { return { clientId: (cfg && cfg.clientId) || '', clientSecret: (cfg && cfg.clientSecret) || '' }; },
      async connect(clientId, clientSecret) {
        clientId = String(clientId || '').trim(); clientSecret = String(clientSecret || '').trim();
        if (!clientId || !clientSecret) throw new Error('Client ID dan Client Secret wajib diisi');
        const verifier = randomText(), state = randomText();
        const url = AUTH + '?' + new URLSearchParams({ client_id: clientId, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent', state, code_challenge: await challengeOf(verifier), code_challenge_method: 'S256' });
        const { params, redirectUri } = await o.authorize(url);
        if (params.error) throw new Error('Login dibatalkan: ' + params.error);
        if (params.state !== state || !params.code) throw new Error('Balasan login tidak valid');
        const d = await token({ grant_type: 'authorization_code', code: params.code, code_verifier: verifier, redirect_uri: redirectUri, client_id: clientId, client_secret: clientSecret });
        if (!d.refresh_token) throw new Error('Google tidak memberi refresh token, coba hubungkan lagi');
        cfg = { clientId, clientSecret, refresh: d.refresh_token, access: d.access_token, exp: now() + (d.expires_in || 3600) * 1000 };
        months.clear(); await save();
      },
      async disconnect() { cfg = cfg && { clientId: cfg.clientId, clientSecret: cfg.clientSecret }; months.clear(); await save(); },
      // acara bulan m (0-11) yang sudah ada di memori
      cached,
      async load(y, m, force) {
        await ready;
        const key = y + '-' + m, hit = months.get(key);
        if (!connected() || (hit && !force && now() - hit.at < 5 * 60000)) return cached(y, m);
        const q = new URLSearchParams({ timeMin: new Date(y, m, 1).toISOString(), timeMax: new Date(y, m + 1, 1).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
        const list = normEvents((await api(API + '?' + q)).items);
        months.set(key, { at: now(), list }); version++;
        return cached(y, m);
      },
      // acara baru masuk ke Google kalau terhubung, selain itu disimpan lokal
      async add(ev) {
        await ready;
        if (!connected()) {
          const made = localEvent('l' + now().toString(36) + Math.random().toString(36).slice(2, 7), ev);
          return writeLocal((list) => [...list, made]);
        }
        const body = { ...eventBody(ev, Intl.DateTimeFormat().resolvedOptions().timeZone), extendedProperties: MARK };
        await api(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        months.clear(); version++;
      },
      async update(old, ev) {
        mustOwn(old);
        if (old.local) {
          const next = localEvent(old.id, { ...ev, days: old.span });
          return writeLocal((list) => list.map((e) => (e.id === old.id ? next : e)));
        }
        const body = eventPatch(old, ev, Intl.DateTimeFormat().resolvedOptions().timeZone);
        await api(eventUrl(old), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        months.clear(); version++;
      },
      async remove(old) {
        mustOwn(old);
        if (old.local) return writeLocal((list) => list.filter((e) => e.id !== old.id));
        await api(eventUrl(old), { method: 'DELETE' });
        months.clear(); version++;
      },
    };
  }

  // penghubung ke platform: desktop lewat proses utama, ekstensi lewat chrome.identity
  function platform() {
    const d = window.dd && window.dd.google;
    if (d) return { http: d.http, authorize: d.auth, redirectHint: '' };
    const id = typeof chrome !== 'undefined' && chrome.identity;
    const http = async (url, opts) => { const r = await fetch(url, opts); return { status: r.status, data: await r.json().catch(() => null) }; };
    const authorize = async (url) => {
      if (!id) throw new Error('Login Google hanya tersedia di aplikasi desktop atau ekstensi');
      const redirectUri = id.getRedirectURL();
      const back = await id.launchWebAuthFlow({ url: url + '&redirect_uri=' + encodeURIComponent(redirectUri), interactive: true });
      return { params: Object.fromEntries(new URL(back).searchParams), redirectUri };
    };
    return { http, authorize, redirectHint: id ? id.getRedirectURL() : '' };
  }

  window.DDGcal = { create, platform, normEvents, eventBody, dayKey };
})();

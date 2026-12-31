/* Kredensial: token, cookie, dan rahasia yang dipakai halaman (dari request yang tertangkap + storage + cookie tab) */
(() => {
  const { h } = DD;
  const $ = App;
  const SENS_H = /^(authorization|proxy-authorization|cookie|x-api-key|x-auth-token|x-access-token|x-csrf-token|x-xsrf-token|api-key|apikey|x-token)$/i;
  const SENS_K = /(pass(word|wd)?|secret|token|api[-_]?key|auth|session|jwt|bearer|credential|csrf|xsrf|sid)/i;
  const mask = (v) => { v = String(v); return v.length <= 8 ? '•'.repeat(v.length) : v.slice(0, 4) + '••••••••' + v.slice(-3); };
  const jwt = (v) => {
    const m = /^(?:Bearer\s+)?([\w-]+\.[\w-]+\.[\w-]*)$/i.exec(String(v).trim());
    if (!m) return null;
    try { return JSON.parse(decodeURIComponent(escape(atob(m[1].split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch { return null; }
  };
  const copy = async (t, b) => { try { await navigator.clipboard.writeText(t); const o = b.textContent; b.textContent = 'Tersalin ✓'; setTimeout(() => (b.textContent = o), 1200); } catch { b.textContent = 'Gagal'; } };

  const secret = (v) => {
    let shown = false;
    const val = h('code', { class: 'mono', style: { wordBreak: 'break-all' } }, mask(v));
    const eye = h('button', { class: 'sm', onclick: () => { shown = !shown; val.textContent = shown ? String(v) : mask(v); eye.textContent = shown ? 'Sembunyikan' : 'Lihat'; } }, 'Lihat');
    const cp = h('button', { class: 'sm', onclick: () => copy(String(v), cp) }, 'Salin');
    const out = h('span', { style: { display: 'inline-flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } }, val, eye, cp);
    const c = jwt(v);
    if (c) {
      const exp = c.exp ? new Date(c.exp * 1000) : null;
      out.append(h('span', { class: 'badge ' + (exp && exp < Date.now() ? 'bad' : 'ok'), title: JSON.stringify(c, null, 1) }, 'JWT' + (exp ? (exp < Date.now() ? ' · kedaluwarsa ' : ' · exp ') + exp.toLocaleString() : '')));
    }
    return out;
  };

  const section = (title, rows, note) => h('div', { class: 'card' }, h('b', {}, title + ' (' + rows.length + ')'), note ? h('div', { class: 'muted' }, note) : '',
    rows.length ? h('table', {}, h('thead', {}, h('tr', {}, ['Nama', 'Nilai', 'Sumber'].map((x) => h('th', {}, x)))), h('tbody', {}, rows.map((r) => h('tr', {}, h('td', { class: 'mono' }, r.name), h('td', {}, r.secret === false ? h('code', { class: 'mono' }, r.value) : secret(r.value)), h('td', { class: 'muted' }, r.src))))) : $.empty('Tidak ada.'));

  $.view('creds', 'Kredensial & Token', 'Page', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Kredensial yang dipakai halaman: header Authorization/Cookie/API key pada request, token di URL & body, cookie (termasuk HttpOnly), serta localStorage/sessionStorage. Nilai disamarkan; klik Lihat untuk menampilkan.'));
    if ($.tabId == null) { el.append($.empty('Pilih tab target dulu.')); return; }
    const body = h('div');
    const bar = h('div', { class: 'bar' }, h('button', { class: 'primary', onclick: () => draw() }, 'Muat ulang'));
    el.append(bar, body);

    const draw = async () => {
      body.textContent = '';
      const reqs = await $.reqs(false);
      const full = await $.msg({ t: 'reqs', tabId: $.tabId, bodies: true }).catch(() => []);
      const byId = new Map((Array.isArray(full) ? full : []).map((r) => [r.id, r]));

      /* header & query & body dari request */
      const hdr = new Map(), qs = new Map(), bd = new Map();
      for (const r of reqs) {
        let host = ''; try { host = new URL(r.url).host; } catch { /* abaikan */ }
        for (const [k, v] of Object.entries(r.reqHeaders || {})) if (SENS_H.test(k) || SENS_K.test(k)) { const key = host + '|' + k + '|' + v; if (!hdr.has(key)) hdr.set(key, { name: k, value: v, src: host + ' · ' + r.method }); }
        try { for (const [k, v] of new URL(r.url).searchParams) if (SENS_K.test(k) && v) { const key = host + '|' + k + '|' + v; if (!qs.has(key)) qs.set(key, { name: k, value: v, src: host + ' · query ' + r.method }); } } catch { /* abaikan */ }
        const pd = (byId.get(r.id) || r).postData;
        if (pd) {
          let o = null; try { o = JSON.parse(pd); } catch { try { o = Object.fromEntries(new URLSearchParams(pd)); } catch { /* bukan form */ } }
          const walk = (x, p) => { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k); else if (p && SENS_K.test(p) && x) { const key = host + '|' + p + '|' + x; if (!bd.has(key)) bd.set(key, { name: p, value: String(x), src: host + ' · body ' + r.method }); } };
          if (o) walk(o, '');
        }
      }
      const sc = [];
      for (const r of reqs) for (const [k, v] of Object.entries(r.respHeaders || {})) if (/^set-cookie$/i.test(k)) { let host = ''; try { host = new URL(r.url).host; } catch { /* abaikan */ } sc.push({ name: String(v).split('=')[0], value: String(v).split(';')[0].split('=').slice(1).join('='), src: host + ' · Set-Cookie' }); }

      body.append(section('Header request sensitif', [...hdr.values()], 'Authorization, Cookie, X-API-Key, dll. yang benar-benar terkirim.'),
        section('Token di URL (query)', [...qs.values()]), section('Kredensial di body request', [...bd.values()]), section('Set-Cookie dari server', sc));

      /* cookie & storage lewat CDP (butuh debugger attached) */
      const note = h('div', { class: 'warn-box' }, 'Cookie & storage membutuhkan debugger attached (tombol Attach).');
      try {
        const ck = await $.msg({ t: 'cdp', tabId: $.tabId, method: 'Network.getCookies', params: {} });
        if (ck && ck.error) throw new Error(ck.error);
        const rows = (ck.cookies || []).map((c) => ({ name: c.name, value: c.value, src: c.domain + (c.httpOnly ? ' · HttpOnly' : '') + (c.secure ? ' · Secure' : '') + (c.sameSite ? ' · ' + c.sameSite : '') }));
        body.append(section('Cookie tab', rows));
        const ev = await $.msg({ t: 'cdp', tabId: $.tabId, method: 'Runtime.evaluate', params: { returnByValue: true, expression: 'JSON.stringify(["localStorage","sessionStorage"].map(function(n){var s=window[n],o=[];try{for(var i=0;i<s.length;i++){var k=s.key(i);o.push([k,s.getItem(k)])}}catch(e){}return o}))' } });
        const st = JSON.parse((ev && ev.result && ev.result.value) || '[[],[]]');
        const pick = (arr, label) => arr.filter(([k, v]) => SENS_K.test(k) || jwt(v)).map(([k, v]) => ({ name: k, value: v, src: label }));
        body.append(section('localStorage sensitif', pick(st[0], 'localStorage'), 'Hanya kunci bernama token/auth/session/… atau bernilai JWT.'), section('sessionStorage sensitif', pick(st[1], 'sessionStorage')));
      } catch (e) { body.append(note, h('div', { class: 'muted' }, e.message)); }
    };
    await draw();
  });
})();

/* Network group: API Watcher, Observatory, Endpoint Explorer, Response Diff, Replay Lab, Profiler */
(() => {
  const { h } = DD;
  const $ = App;

  /* ---------- shared helpers ---------- */
  const SKIP_H = /^(:|cookie$|host$|content-length$|user-agent$|sec-|accept-encoding$|connection$|referer$|origin$|priority$|accept-language$|upgrade-insecure)/i;
  const filterHeaders = (hd) => Object.entries(hd || {}).filter(([k]) => !SKIP_H.test(k));
  const shellQ = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
  $.curl = (r) => {
    let c = `curl -X ${r.method} ${shellQ(r.url)}`;
    for (const [k, v] of filterHeaders(r.reqHeaders)) c += ` \\\n  -H ${shellQ(k + ': ' + v)}`;
    if (r.postData) c += ` \\\n  --data-raw ${shellQ(r.postData)}`;
    return c;
  };
  $.saveSnapshot = async (r, label) => {
    const body = await $.getBody(r);
    if (body == null) return $.toast('Body tidak tersedia untuk request ini');
    const snaps = await $.store.get('snaps', []);
    snaps.push({ id: DD.uid(), key: DD.endpointKey(r.method, r.url), url: r.url, method: r.method, status: r.status, ts: Date.now(), label: label || '', body });
    await $.store.set('snaps', snaps.slice(-300));
    $.toast('Snapshot disimpan');
  };
  const short = (u) => { try { const x = new URL(u); return x.pathname + x.search; } catch { return u; } };
  const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };
  const percentile = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const thead = (...c) => h('thead', {}, h('tr', {}, c.map((x) => h('th', {}, x))));
  const jsonOrText = (t) => { const j = DD.tryJSON(t); return j !== undefined ? j : t; };

  $.waterfall = (rows, { slowMs = 1000, onClick } = {}) => {
    if (!rows.length) return $.empty('Belum ada request.');
    const t0 = Math.min(...rows.map((r) => r.ts));
    const span = Math.max(...rows.map((r) => r.ts - t0 + (r.dur || 0))) || 1;
    const tbl = h('table', {}, thead('Request', 'Status', 'Waktu', 'Waterfall'));
    const tb = h('tbody');
    for (const r of rows) {
      const left = ((r.ts - t0) / span) * 100;
      const bar = h('div', { class: 'wf' });
      const ph = r.phases;
      if (ph && r.dur) {
        let x = left;
        for (const k of ['dns', 'connect', 'ssl', 'send', 'wait', 'receive']) {
          const w = (ph[k] / span) * 100;
          if (w > 0) { bar.append(h('i', { class: 'ph-' + k, title: k + ' ' + DD.fmtMs(ph[k]), style: { left: x + '%', width: Math.max(w, 0.15) + '%' } })); x += w; }
        }
      } else bar.append(h('i', { class: 'ph-all', style: { left: left + '%', width: Math.max(((r.dur || 0) / span) * 100, 0.3) + '%' } }));
      tb.append(h('tr', { class: onClick ? 'click' : '', onclick: () => onClick && onClick(r) },
        h('td', {}, $.methodBadge(r.method), ' ', h('span', { class: 'ellip mono', style: { maxWidth: '300px' }, title: r.url }, short(r.url))),
        h('td', { class: $.statusClass(r.status) }, r.failed ? 'ERR' : r.status || '…'),
        h('td', { class: r.dur > slowMs ? 'slow' : '' }, DD.fmtMs(r.dur)), h('td', { style: { width: '45%' } }, bar)));
    }
    tbl.append(tb);
    return h('div', {}, tbl, h('div', { class: 'muted small' }, 'Legenda: ', ['dns', 'connect', 'ssl', 'send', 'wait', 'receive'].map((k) => h('span', { class: 'chip', style: { margin: '0 3px' } }, h('span', { class: 'ph-' + k, style: { display: 'inline-block', width: '9px', height: '9px', marginRight: '4px' } }), k))));
  };

  $.compareReqs = async (a, b, opts = {}) => {
    const [ba, bb] = [await $.getBody(a), await $.getBody(b)];
    const out = h('div');
    out.append(h('div', { class: 'chips' },
      h('span', { class: 'chip' }, `status ${a.status} → ${b.status}`), h('span', { class: 'chip' }, `waktu ${DD.fmtMs(a.dur)} → ${DD.fmtMs(b.dur)}`),
      h('span', { class: 'chip' }, `ukuran ${DD.fmtBytes(a.size)} → ${DD.fmtBytes(b.size)}`)));
    const ja = DD.tryJSON(ba), jb = DD.tryJSON(bb);
    if (ja !== undefined && jb !== undefined) {
      const d = DD.diff(ja, jb, { ignore: opts.ignore ?? DD.DEFAULT_IGNORE, ignoreTimestamps: true });
      out.append(h('h3', {}, `Perbedaan body JSON (${d.length})`), DD.renderDiff(d));
    } else out.append(ba === bb ? h('div', { class: 'ok-box' }, 'Body identik.') : h('div', { class: 'warn-box' }, 'Body non-JSON berbeda.'));
    const hd = DD.diff(Object.fromEntries(Object.entries(a.respHeaders || {}).map(([k, v]) => [k.toLowerCase(), v])), Object.fromEntries(Object.entries(b.respHeaders || {}).map(([k, v]) => [k.toLowerCase(), v])), { ignore: 'date|age|etag|x-request-id|cf-ray|server-timing|expires|last-modified|set-cookie' });
    out.append(h('h3', {}, `Perbedaan response header (${hd.length})`), DD.renderDiff(hd));
    return out;
  };

  /* ---------- API Watcher ---------- */
  $.view('watcher', 'API Watcher', 'Network', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Feed live panggilan API (XHR/Fetch/JSON). Response ditampilkan dengan JSON viewer (JSON Everywhere).'));
    let paused = false, filter = '', sel = null, list = [];
    const q = h('input', { placeholder: 'filter URL…', oninput: () => { filter = q.value.toLowerCase(); draw(); } });
    const pause = h('button', { onclick: () => { paused = !paused; pause.textContent = paused ? 'Lanjut' : 'Jeda'; } }, 'Jeda');
    el.append(h('div', { class: 'bar' }, q, pause, h('button', { onclick: async () => { await $.msg({ t: 'clearReqs', tabId: $.tabId }); load(); } }, 'Bersihkan')));
    const left = h('div'), right = h('div', {});
    el.append(h('div', { class: 'split' }, left, right));
    const draw = () => {
      left.textContent = '';
      const rows = list.filter((r) => !filter || r.url.toLowerCase().includes(filter)).slice(-200).reverse();
      const tb = h('table', {}, thead('', 'URL', 'St', 'Waktu'));
      for (const r of rows) tb.append(h('tr', { class: 'click' + (sel && sel.id === r.id ? ' sel' : ''), onclick: () => { sel = r; draw(); detail(r); } },
        h('td', {}, $.methodBadge(r.method)), h('td', {}, h('span', { class: 'ellip mono', style: { maxWidth: '260px' }, title: r.url }, hostOf(r.url) + short(r.url))),
        h('td', { class: $.statusClass(r.status) }, r.failed ? 'ERR' : r.status || '…'), h('td', {}, DD.fmtMs(r.dur))));
      left.append(rows.length ? tb : $.empty('Belum ada API call. Klik Attach, lalu gunakan halaman / reload tab.'));
    };
    const detail = async (r) => {
      right.textContent = '';
      const body = await $.getBody(r);
      const rbox = h('div');
      right.append(h('div', { class: 'bar' }, $.methodBadge(r.method), h('code', { class: 'ellip', style: { maxWidth: '600px' } }, r.url)),
        h('div', { class: 'bar' },
          h('button', { onclick: () => $.go('replay', { reqId: r.id }) }, 'Kirim ke Replay Lab'),
          h('button', { onclick: () => $.saveSnapshot(r) }, 'Snapshot'),
          h('button', { onclick: () => DD.copy($.curl(r)) }, 'Copy cURL')),
        $.tabs([['res', 'Response'], ['req', 'Request'], ['hdr', 'Headers']], (t) => {
          rbox.textContent = '';
          if (t === 'res') rbox.append(h('div', { class: 'muted small' }, `${r.status} · ${DD.fmtMs(r.dur)} · ${DD.fmtBytes(r.size)} · ${r.mime || ''}`), $.bodyView(body, r.mime));
          else if (t === 'req') rbox.append(r.postData ? $.bodyView(r.postData) : $.empty('Tanpa body request.'), h('h3', {}, 'Query'), $.kv(Object.fromEntries($.qs(r.url))));
          else rbox.append(h('h3', {}, 'Request headers'), $.kv(r.reqHeaders), h('h3', {}, 'Response headers'), $.kv(r.respHeaders));
        }), rbox);
    };
    const load = async () => { if (paused) return; list = ($.isApi ? (await $.reqs()).filter($.isApi) : []); draw(); };
    await load();
    $.poll(load, 1500);
  });

  /* ---------- Network Observatory ---------- */
  $.view('observatory', 'Network Observatory', 'Network', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Semua HTTP request via Chrome Debugger Protocol: grup per endpoint, request lambat, timeline, session, dan perbandingan.'));
    let slowMs = +(await $.store.get('slowMs', 1000));
    let filter = '', typeF = 'all', all = [], selected = [];
    const q = h('input', { placeholder: 'filter URL…', oninput: () => { filter = q.value.toLowerCase(); render(); } });
    const ty = h('select', { onchange: () => { typeF = ty.value; render(); } }, [['all', 'Semua tipe'], ['api', 'API (XHR/Fetch/JSON)'], ['Document', 'Document'], ['Script', 'Script'], ['Stylesheet', 'CSS'], ['Image', 'Image']].map(([v, t]) => h('option', { value: v }, t)));
    const slow = h('input', { type: 'number', value: slowMs, style: { width: '70px' }, onchange: () => { slowMs = +slow.value || 1000; $.store.set('slowMs', slowMs); render(); } });
    el.append(h('div', { class: 'bar' }, q, ty, 'Lambat > ', slow, 'ms',
      h('button', { onclick: async () => { await $.msg({ t: 'clearReqs', tabId: $.tabId }); load(); } }, 'Bersihkan'),
      h('button', { class: 'primary', onclick: async () => {
        const name = prompt('Nama session debugging:', 'Session ' + new Date().toLocaleString());
        if (!name) return;
        const reqs = await $.reqs(true);
        const sessions = await $.store.get('sessions', []);
        sessions.push({ id: DD.uid(), name, ts: Date.now(), reqs });
        await $.store.set('sessions', sessions);
        $.toast(`Session "${name}" disimpan (${reqs.length} request)`);
        if (mode === 'sessions') render();
      } }, 'Simpan session')));
    all = await $.reqs();
    let mode = 'groups';
    const content = h('div');
    el.append($.tabs([['groups', 'Grup endpoint'], ['timeline', 'Timeline'], ['sessions', 'Session & bandingkan']], (m) => { mode = m; render(); }), content);
    const filtered = () => all.filter((r) => (typeF === 'all' || (typeF === 'api' ? $.isApi(r) : r.type === typeF)) && (!filter || r.url.toLowerCase().includes(filter)));

    async function render() {
      content.textContent = '';
      const rows = filtered();
      if (mode === 'timeline') content.append($.waterfall(rows.slice(-300), { slowMs, onClick: (r) => $.go('watcher') }));
      else if (mode === 'groups') {
        const g = new Map();
        for (const r of rows) { const k = DD.endpointKey(r.method, r.url); if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
        const tb = h('table', {}, thead('Endpoint', 'Jumlah', 'Rata-rata', 'Maks', 'Ukuran', 'Error', 'Lambat'));
        const cmp = h('div');
        for (const [k, rs] of [...g].sort((a, b) => b[1].length - a[1].length)) {
          const durs = rs.map((r) => r.dur || 0);
          const errs = rs.filter((r) => r.failed || r.status >= 400).length, slows = rs.filter((r) => r.dur > slowMs).length;
          const det = h('tr', { style: { display: 'none' } }, h('td', { colspan: 7 }));
          tb.append(h('tr', { class: 'click', onclick: () => {
            det.style.display = det.style.display === 'none' ? '' : 'none';
            if (det.dataset.b) return; det.dataset.b = 1;
            const sub = h('table', {}, thead('', '#', 'Status', 'Waktu', 'Ukuran', 'Jam', 'Pilih untuk bandingkan'));
            rs.slice(-50).reverse().forEach((r, i) => sub.append(h('tr', {}, h('td', {}), h('td', {}, i + 1),
              h('td', { class: $.statusClass(r.status) }, r.failed ? 'ERR ' + (r.error || '') : r.status), h('td', { class: r.dur > slowMs ? 'slow' : '' }, DD.fmtMs(r.dur)),
              h('td', {}, DD.fmtBytes(r.size)), h('td', {}, DD.fmtTime(r.ts)),
              h('td', {}, h('input', { type: 'checkbox', onchange: async (e) => {
                selected = e.target.checked ? [...selected, r].slice(-2) : selected.filter((x) => x !== r);
                if (selected.length === 2) { cmp.textContent = ''; cmp.append(h('h3', {}, 'Perbandingan 2 response'), await $.compareReqs(selected[0], selected[1])); }
              } })))));
            det.firstChild.append(sub);
          } }, h('td', {}, k.split(' ')[0] && $.methodBadge(k.split(' ')[0]), ' ', h('span', { class: 'mono' }, k.split(' ').slice(1).join(' '))),
            h('td', {}, rs.length), h('td', { class: avg(durs) > slowMs ? 'slow' : '' }, DD.fmtMs(avg(durs))), h('td', { class: Math.max(...durs) > slowMs ? 'slow' : '' }, DD.fmtMs(Math.max(...durs))),
            h('td', {}, DD.fmtBytes(rs.reduce((s, r) => s + (r.size || 0), 0))), h('td', {}, errs ? h('span', { class: 'badge bad' }, errs) : '0'),
            h('td', {}, slows ? h('span', { class: 'badge warn' }, '' + slows) : '')), det);
        }
        content.append(g.size ? tb : $.empty('Belum ada request. Attach debugger lalu reload tab.'), cmp);
      } else sessionsView();
    }

    async function sessionsView() {
      const sessions = await $.store.get('sessions', []);
      content.append(h('h3', {}, 'Session tersimpan'));
      const tb = h('table', {}, thead('Nama', 'Waktu', 'Request', ''));
      for (const s of sessions) tb.append(h('tr', {}, h('td', {}, s.name), h('td', {}, DD.fmtDate(s.ts)), h('td', {}, s.reqs.length),
        h('td', {}, h('button', { class: 'sm', onclick: () => DD.download(s.name + '.json', JSON.stringify(s)) }, 'Export'), ' ',
          h('button', { class: 'sm danger', onclick: async () => { await $.store.set('sessions', sessions.filter((x) => x.id !== s.id)); render(); } }, 'Hapus'))));
      content.append(sessions.length ? tb : $.empty('Belum ada session.'));
      const opt = (sel) => [h('option', { value: 'live' }, 'Live (tab saat ini)'), ...sessions.map((s) => h('option', { value: s.id }, s.name))];
      const A = h('select', {}, opt()), B = h('select', {}, opt());
      if (sessions.length) A.value = sessions[sessions.length - 1].id;
      const ign = h('input', { value: DD.DEFAULT_IGNORE, style: { width: '320px' }, title: 'regex field yang diabaikan' });
      const out = h('div');
      content.append(h('h3', {}, 'Bandingkan dua session (deteksi perubahan response otomatis)'),
        h('div', { class: 'bar' }, 'A:', A, 'B:', B, 'abaikan:', ign, h('button', { class: 'primary', onclick: async () => {
          const get = async (v) => (v === 'live' ? await $.reqs(true) : sessions.find((s) => s.id === v).reqs);
          out.textContent = '';
          out.append(await compareSessions(await get(A.value), await get(B.value), ign.value));
        } }, 'Bandingkan')), out);
    }

    async function compareSessions(ra, rb, ignore) {
      const last = (rs) => { const m = new Map(); for (const r of rs.filter((r) => $.isApi(r) && r.status)) m.set(DD.endpointKey(r.method, r.url), r); return m; };
      const ma = last(ra), mb = last(rb);
      const res = h('div');
      const added = [...mb.keys()].filter((k) => !ma.has(k)), removed = [...ma.keys()].filter((k) => !mb.has(k));
      const changed = [];
      for (const [k, a] of ma) {
        const b = mb.get(k);
        if (!b) continue;
        const [ba, bb] = [a.body, b.body];
        const ja = DD.tryJSON(ba), jb = DD.tryJSON(bb);
        let diffs = [];
        if (ja !== undefined && jb !== undefined) diffs = DD.diff(ja, jb, { ignore, ignoreTimestamps: true });
        else if (ba !== bb) diffs = [{ path: '(body)', kind: 'changed', before: (ba || '').slice(0, 80), after: (bb || '').slice(0, 80) }];
        const statusChanged = a.status !== b.status;
        if (diffs.length || statusChanged) changed.push({ k, a, b, diffs, statusChanged });
      }
      res.append(h('div', { class: 'chips' }, h('span', { class: 'badge warn' }, changed.length + ' endpoint berubah'), h('span', { class: 'badge ok' }, added.length + ' endpoint baru'), h('span', { class: 'badge bad' }, removed.length + ' endpoint hilang'), h('span', { class: 'badge' }, (ma.size - removed.length - changed.length) + ' identik')));
      for (const c of changed) res.append(h('div', { class: 'card' }, h('b', { class: 'mono' }, c.k), c.statusChanged ? h('span', { class: 'badge bad', style: { marginLeft: '8px' } }, `status ${c.a.status} → ${c.b.status}`) : '',
        h('span', { class: 'muted', style: { marginLeft: '8px' } }, `${DD.fmtMs(c.a.dur)} → ${DD.fmtMs(c.b.dur)}`), DD.renderDiff(c.diffs)));
      if (added.length) res.append(h('h3', {}, 'Endpoint baru'), h('div', { class: 'mono' }, added.map((k) => h('div', {}, '+ ' + k))));
      if (removed.length) res.append(h('h3', {}, 'Endpoint hilang'), h('div', { class: 'mono' }, removed.map((k) => h('div', {}, '− ' + k))));
      if (!changed.length && !added.length && !removed.length) res.append(h('div', { class: 'ok-box' }, 'Tidak ada perubahan terdeteksi.'));
      return res;
    }

    async function load() { all = await $.reqs(); render(); }
    $.poll(async () => { if (document.activeElement && document.activeElement.type === 'checkbox') return; all = await $.reqs(); if (mode === 'timeline') render(); }, 3000);
  });

  /* ---------- Endpoint Explorer ---------- */
  $.catalog = (reqs) => {
    const map = new Map();
    const pending = {};
    for (const r of reqs) {
      if ($.isStatic(r) || !/^https?:/.test(r.url) || r.method === 'OPTIONS' || !$.isApi(r)) continue;
      const key = DD.endpointKey(r.method, r.url);
      let e = map.get(key);
      if (!e) {
        const p = DD.endpointPath(r.url);
        e = { key, method: r.method, host: p.host, path: p.path, origin: p.origin, calls: 0, statuses: {}, durs: [], sizes: [], query: {}, headers: new Set(), reqSchema: null, respSchema: null, form: {}, samples: [], ident: new Map() };
        map.set(key, e);
      }
      e.calls++;
      e.statuses[r.status] = (e.statuses[r.status] || 0) + 1;
      if (r.dur != null) e.durs.push(r.dur);
      if (r.size != null) e.sizes.push(r.size);
      for (const [k, v] of $.qs(r.url)) (e.query[k] = e.query[k] || new Set()).add(v);
      for (const [k] of filterHeaders(r.reqHeaders)) if (/^(authorization|content-type|x-|accept$)/i.test(k)) e.headers.add(k.toLowerCase());
      if (r.postData) {
        const j = DD.tryJSON(r.postData);
        if (j !== undefined && typeof j === 'object') e.reqSchema = DD.mergeSchema(e.reqSchema, DD.infer(j));
        else for (const [k, v] of new URLSearchParams(r.postData)) (e.form[k] = e.form[k] || new Set()).add(v);
      }
      if (r.body && r.status >= 200 && r.status < 300) { const j = DD.tryJSON(r.body); if (j !== undefined && typeof j === 'object') e.respSchema = DD.mergeSchema(e.respSchema, DD.infer(j)); }
      if (e.samples.length < 5) e.samples.push(r);
      const sig = r.method + ' ' + r.url + ' ' + (r.postData || '');
      if (!e.ident.has(sig)) e.ident.set(sig, []);
      e.ident.get(sig).push(r);
    }
    return [...map.values()];
  };
  const postman = (eps, name) => {
    const byHost = new Map();
    for (const e of eps) {
      const r = e.samples[0];
      let u; try { u = new URL(r.url); } catch { continue; }
      const ct = Object.entries(r.reqHeaders || {}).find(([k]) => k.toLowerCase() === 'content-type');
      const req = {
        method: r.method, header: filterHeaders(r.reqHeaders).map(([key, value]) => ({ key, value })),
        url: { raw: r.url, protocol: u.protocol.replace(':', ''), host: u.hostname.split('.'), port: u.port || undefined, path: u.pathname.split('/').filter(Boolean), query: [...u.searchParams].map(([key, value]) => ({ key, value })) },
      };
      if (r.postData) req.body = { mode: 'raw', raw: r.postData, options: { raw: { language: DD.tryJSON(r.postData) !== undefined ? 'json' : 'text' } } };
      const item = { name: `${e.method} ${e.path}`, request: req, response: r.body ? [{ name: 'Contoh response ' + r.status, originalRequest: req, status: r.statusText || String(r.status), code: r.status, header: filterHeaders(r.respHeaders).map(([key, value]) => ({ key, value })), body: r.body }] : [] };
      if (!byHost.has(e.host)) byHost.set(e.host, []);
      byHost.get(e.host).push(item);
    }
    return { info: { name, schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json', _postman_id: DD.uid() }, item: [...byHost].map(([name, item]) => ({ name, item })) };
  };

  $.view('explorer', 'Endpoint Explorer', 'Network', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Browsing otomatis jadi katalog API: endpoint, parameter, schema, export Postman, dan deteksi duplikat.'));
    const reqs = await $.reqs(true);
    const eps = $.catalog(reqs);
    el.append(h('div', { class: 'bar' },
      h('button', { class: 'primary', onclick: () => DD.download('devdesk-collection.postman_collection.json', JSON.stringify(postman(eps, 'Frasydi Desk – ' + new Date().toLocaleString()), null, 2)) }, 'Export Postman v2.1'),
      h('button', { onclick: () => DD.download('devdesk-catalog.json', JSON.stringify(eps.map((e) => ({ endpoint: e.key, calls: e.calls, statuses: e.statuses, query: Object.fromEntries(Object.entries(e.query).map(([k, v]) => [k, [...v].slice(0, 3)])), requestSchema: e.reqSchema && DD.toJsonSchema(e.reqSchema), responseSchema: e.respSchema && DD.toJsonSchema(e.respSchema) })), null, 2)) }, 'Export katalog + schema (JSON)'),
      h('span', { class: 'muted' }, `${eps.length} endpoint · ${reqs.filter($.isApi).length} call`)));
    if (!eps.length) { el.append($.empty('Belum ada API terdeteksi.')); return; }
    const detail = h('div');
    const listEl = h('div');
    const dupEl = h('div');
    el.append($.tabs([['cat', 'Katalog'], ['dup', 'Duplikat']], (t) => { listEl.style.display = t === 'cat' ? '' : 'none'; dupEl.style.display = t === 'dup' ? '' : 'none'; }), h('div', { class: 'split' }, h('div', {}, listEl, dupEl), detail));
    const order = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
    for (const host of [...new Set(eps.map((e) => e.host))]) {
      listEl.append(h('h3', {}, host));
      for (const m of [...order, 'other']) {
        const grp = eps.filter((e) => e.host === host && (m === 'other' ? !order.includes(e.method) : e.method === m));
        if (!grp.length) continue;
        const tb = h('table', {});
        for (const e of grp) tb.append(h('tr', { class: 'click', onclick: () => show(e) }, h('td', {}, $.methodBadge(e.method)), h('td', { class: 'mono' }, e.path), h('td', {}, '×' + e.calls)));
        listEl.append(tb);
      }
    }
    const dupTb = h('table', {}, thead('Request identik berulang', 'Kali', 'Jarak'));
    let nd = 0;
    for (const e of eps) for (const [sig, rs] of e.ident) if (rs.length > 1) {
      nd++;
      const gaps = rs.slice(1).map((r, i) => r.ts - rs[i].ts);
      dupTb.append(h('tr', {}, h('td', { class: 'mono' }, sig.split(' ').slice(0, 2).join(' ').slice(0, 120)), h('td', {}, h('span', { class: 'badge warn' }, rs.length + '×')), h('td', {}, DD.fmtMs(Math.min(...gaps)) + ' min')));
    }
    dupEl.append(nd ? dupTb : h('div', { class: 'ok-box' }, 'Tidak ada request identik berulang.'));
    const variants = new Map();
    for (const e of eps) { const n = e.method + ' ' + e.host + e.path.toLowerCase().replace(/\/+$/, ''); (variants.get(n) || variants.set(n, []).get(n)).push(e); }
    const dv = [...variants.values()].filter((v) => v.length > 1);
    if (dv.length) dupEl.append(h('h3', {}, 'Endpoint duplikat (beda trailing slash / huruf besar-kecil)'), ...dv.map((v) => h('div', { class: 'warn-box mono' }, v.map((e) => e.key).join('  ≈  '))));

    function show(e) {
      detail.textContent = '';
      detail.append(h('div', { class: 'card' }, $.methodBadge(e.method), ' ', h('b', { class: 'mono' }, e.host + e.path)),
        h('div', { class: 'chips' }, Object.entries(e.statuses).map(([s, n]) => h('span', { class: 'badge ' + (s >= 400 || s == 0 ? 'bad' : 'ok') }, s + ' ×' + n)),
          h('span', { class: 'chip' }, 'avg ' + DD.fmtMs(avg(e.durs))), h('span', { class: 'chip' }, 'size ' + DD.fmtBytes(avg(e.sizes)))));
      const qk = Object.keys(e.query);
      if (qk.length) detail.append(h('h3', {}, 'Query parameter'), h('table', {}, thead('Nama', 'Contoh'), qk.map((k) => h('tr', {}, h('td', { class: 'mono' }, k), h('td', { class: 'mono' }, [...e.query[k]].slice(0, 4).join(', '))))));
      if (e.headers.size) detail.append(h('h3', {}, 'Header relevan'), h('div', { class: 'chips' }, [...e.headers].map((x) => h('span', { class: 'chip' }, x))));
      if (e.reqSchema) detail.append(h('h3', {}, 'Request body schema'), schemaTable(e.reqSchema));
      const fk = Object.keys(e.form);
      if (fk.length) detail.append(h('h3', {}, 'Form body'), h('div', { class: 'chips' }, fk.map((k) => h('span', { class: 'chip' }, k))));
      if (e.respSchema) detail.append(h('h3', {}, 'Response schema'), schemaTable(e.respSchema), h('details', {}, h('summary', {}, 'JSON Schema'), h('pre', { class: 'box' }, DD.pretty(DD.toJsonSchema(e.respSchema)))));
      const s = e.samples.find((x) => x.body);
      if (s) detail.append(h('h3', {}, 'Contoh response'), $.bodyView(s.body));
      detail.append(h('div', { class: 'bar' }, h('button', { onclick: () => $.saveSnapshot(e.samples.find((x) => x.body) || e.samples[0]) }, 'Snapshot response'), h('button', { onclick: () => $.go('replay', { reqId: e.samples[0].id }) }, 'Replay')));
    }
    function schemaTable(s) {
      const rows = DD.schemaRows(s.items && !s.props ? { props: {}, ...{ props: s.items.props || {} } } : s);
      if (s.items && s.items.props && !s.props) rows.unshift({ path: '(array of)', types: 'object', required: true });
      return rows.length ? h('table', {}, thead('Field', 'Tipe', 'Wajib'), rows.slice(0, 200).map((r) => h('tr', {}, h('td', { class: 'mono' }, r.path), h('td', { class: 'mono' }, r.types), h('td', {}, r.required ? '' : 'opsional')))) : h('div', { class: 'mono' }, s.types.join(' | '));
    }
  });

  /* ---------- Response Diff ---------- */
  $.view('diff', 'Response Diff', 'Network', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Bandingkan dua response: deep diff, abaikan field dinamis, mode struktur, dan monitor kontrak API dari snapshot.'));
    const snaps = await $.store.get('snaps', []);
    const live = (await $.reqs(true)).filter((r) => r.body && DD.tryJSON(r.body) !== undefined).slice(-100).reverse();
    const mk = (title) => {
      const sel = h('select', { style: { maxWidth: '100%' } }, h('option', { value: '' }, '— pilih sumber —'),
        snaps.slice().reverse().map((s) => h('option', { value: 's:' + s.id }, `[snapshot] ${s.method} ${short(s.url).slice(0, 60)} · ${DD.fmtDate(s.ts)}${s.label ? ' · ' + s.label : ''}`)),
        live.map((r) => h('option', { value: 'l:' + r.id }, `[live] ${r.method} ${short(r.url).slice(0, 60)} · ${DD.fmtTime(r.ts)}`)));
      const ta = h('textarea', { rows: 12, placeholder: 'atau tempel JSON di sini' });
      sel.onchange = () => {
        const [k, id] = [sel.value[0], sel.value.slice(2)];
        const body = k === 's' ? (snaps.find((s) => s.id === id) || {}).body : (live.find((r) => r.id === id) || {}).body;
        const j = DD.tryJSON(body);
        ta.value = j !== undefined ? DD.pretty(j) : body || '';
      };
      return { box: h('div', {}, h('b', {}, title), h('div', {}, sel), ta), ta };
    };
    const A = mk('A (sebelum)'), B = mk('B (sesudah)');
    el.append(h('div', { class: 'grid2' }, A.box, B.box));
    const ign = h('input', { value: DD.DEFAULT_IGNORE, style: { width: '380px' } });
    const ts = h('input', { type: 'checkbox', checked: true }), st = h('input', { type: 'checkbox' });
    const out = h('div');
    el.append(h('div', { class: 'bar' }, 'Abaikan field (regex):', ign, h('label', {}, ts, ' abaikan timestamp'), h('label', {}, st, ' struktur saja'),
      h('button', { class: 'primary', onclick: () => {
        out.textContent = '';
        const a = DD.tryJSON(A.ta.value), b = DD.tryJSON(B.ta.value);
        if (a === undefined || b === undefined) return out.append(h('div', { class: 'bad-box' }, 'JSON A atau B tidak valid.'));
        const d = DD.diff(a, b, { ignore: ign.value, ignoreTimestamps: ts.checked, structureOnly: st.checked });
        const c = (k) => d.filter((x) => x.kind === k).length;
        out.append(h('div', { class: 'chips' }, h('span', { class: 'badge warn' }, c('changed') + ' value berubah'), h('span', { class: 'badge ok' }, c('added') + ' ditambah'), h('span', { class: 'badge bad' }, c('removed') + ' dihapus'), h('span', { class: 'badge' }, c('type') + ' tipe berubah')),
          (c('removed') || c('type')) ? h('div', { class: 'warn-box', style: { margin: '6px 0' } }, 'Potensi breaking change pada kontrak API (field dihapus / tipe berubah).') : '', DD.renderDiff(d));
      } }, 'Bandingkan'),
      h('button', { onclick: async () => {
        const reqs = (await $.reqs(true)).filter((r) => $.isApi(r) && r.body && r.status < 400);
        const m = new Map(); reqs.forEach((r) => m.set(DD.endpointKey(r.method, r.url), r));
        const all = await $.store.get('snaps', []);
        for (const [k, r] of m) all.push({ id: DD.uid(), key: k, url: r.url, method: r.method, status: r.status, ts: Date.now(), label: 'bulk', body: r.body });
        await $.store.set('snaps', all.slice(-300));
        $.toast(`${m.size} endpoint di-snapshot`); $.open('diff');
      } }, 'Snapshot semua API sekarang')), out);

    // contract monitor
    el.append(h('h3', {}, 'Monitor kontrak API (struktur, snapshot terakhir vs sebelumnya)'));
    const by = new Map();
    snaps.forEach((s) => (by.get(s.key) || by.set(s.key, []).get(s.key)).push(s));
    let any = false;
    for (const [k, list] of by) {
      if (list.length < 2) continue;
      any = true;
      const [p, c] = [list[list.length - 2], list[list.length - 1]];
      const ja = DD.tryJSON(p.body), jb = DD.tryJSON(c.body);
      if (ja === undefined || jb === undefined) continue;
      const d = DD.diff(ja, jb, { structureOnly: true });
      el.append(h('div', { class: 'card' }, h('b', { class: 'mono' }, k), h('span', { class: 'muted', style: { marginLeft: '8px' } }, `${DD.fmtDate(p.ts)} → ${DD.fmtDate(c.ts)}`), d.length ? h('span', { class: 'badge bad', style: { marginLeft: '8px' } }, d.length + ' perubahan kontrak') : h('span', { class: 'badge ok', style: { marginLeft: '8px' } }, 'stabil'), d.length ? DD.renderDiff(d) : ''));
    }
    if (!any) el.append($.empty('Butuh minimal 2 snapshot pada endpoint yang sama. Gunakan tombol snapshot di API Watcher / Explorer.'));
    if (snaps.length) el.append(h('button', { class: 'danger sm', onclick: async () => { await $.store.set('snaps', []); $.open('diff'); } }, 'Hapus semua snapshot'));
  });

  /* ---------- Request Replay Lab ---------- */
  $.view('replay', 'Request Replay Lab', 'Network', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Mini Postman dari request nyata: edit header/payload/query, replay, lalu bandingkan dengan response asli. Header Origin dan Referer otomatis disamakan dengan request asli, jadi response CORS sama dengan yang dilihat halaman. Cookie dikirim otomatis bila "sertakan cookie" aktif.'));
    const reqs = (await $.reqs(true)).filter((r) => !$.isStatic(r) && /^https?:/.test(r.url));
    const list = h('div', { style: { maxHeight: '75vh', overflow: 'auto' } });
    const ed = h('div');
    el.append(h('div', { class: 'split' }, list, ed));
    const tb = h('table', {});
    let cur = null;
    for (const r of reqs.slice().reverse().slice(0, 300)) tb.append(h('tr', { class: 'click', 'data-id': r.id, onclick: () => open(r) }, h('td', {}, $.methodBadge(r.method)), h('td', {}, h('span', { class: 'ellip mono', style: { maxWidth: '230px' }, title: r.url }, hostOf(r.url) + short(r.url))), h('td', { class: $.statusClass(r.status) }, r.status)));
    list.append(reqs.length ? tb : $.empty('Belum ada request.'));

    function open(r) {
      cur = r;
      tb.querySelectorAll('tr').forEach((t) => t.classList.toggle('sel', t.dataset.id === r.id));
      ed.textContent = '';
      let base = r.url, params = [];
      try { const u = new URL(r.url); params = [...u.searchParams]; u.search = ''; base = u.href; } catch {}
      const method = h('select', {}, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map((m) => h('option', { value: m, selected: m === r.method }, m)));
      const url = h('input', { value: base, style: { flex: 1, minWidth: '300px' } });
      const ptb = h('div');
      const addP = (k = '', v = '') => {
        const row = h('div', { class: 'bar', style: { margin: '2px 0' } }, h('input', { value: k, placeholder: 'key', class: 'pk' }), h('input', { value: v, placeholder: 'value', class: 'pv', style: { flex: 1 } }), h('button', { class: 'sm', onclick: () => row.remove() }, '\u00D7'));
        ptb.append(row);
      };
      params.forEach(([k, v]) => addP(k, v));
      const hdr = h('textarea', { rows: 6 });
      hdr.value = filterHeaders(r.reqHeaders).map(([k, v]) => `${k}: ${v}`).join('\n');
      const body = h('textarea', { rows: 8 });
      const bj = DD.tryJSON(r.postData);
      body.value = bj !== undefined ? DD.pretty(bj) : r.postData || '';
      const cred = h('input', { type: 'checkbox', checked: true });
      const res = h('div');
      const build = () => {
        const u = new URL(url.value);
        u.search = '';
        ptb.querySelectorAll('.bar').forEach((row) => { const k = row.querySelector('.pk').value; if (k) u.searchParams.append(k, row.querySelector('.pv').value); });
        const headers = {};
        hdr.value.split('\n').forEach((l) => { const i = l.indexOf(':'); if (i > 0) headers[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
        return { url: u.href, headers };
      };
      ed.append(h('div', { class: 'bar' }, method, url), h('h3', {}, 'Query parameter'), ptb, h('button', { class: 'sm', onclick: () => addP() }, '+ parameter'),
        h('h3', {}, 'Header (satu per baris)'), hdr, h('h3', {}, 'Body'), body,
        h('div', { class: 'bar' }, h('label', {}, cred, ' sertakan cookie'), h('button', { class: 'primary', onclick: async () => {
          res.textContent = 'Mengirim…';
          let b;
          try { b = build(); } catch (e) { res.textContent = 'URL tidak valid'; return; }
          const t0 = performance.now();
          let ruleId = 0;
          try {
            const init = { method: method.value, headers: b.headers, credentials: cred.checked ? 'include' : 'omit', cache: 'no-store' };
            if (!/^(GET|HEAD)$/.test(method.value) && body.value) init.body = body.value;
            const hv = (n) => { const e = Object.entries(r.reqHeaders || {}).find(([k]) => k.toLowerCase() === n); return e && e[1]; };
            let pageUrl = hv('referer');
            if (!pageUrl) { try { pageUrl = (await chrome.tabs.get($.tabId)).url; } catch {} }
            let origin = hv('origin');
            if (!origin) { try { origin = new URL(pageUrl).origin; } catch {} }
            if (origin) {
              ruleId = 9000 + Math.floor(Math.random() * 900);
              const hdrs = [{ header: 'Origin', operation: 'set', value: origin }];
              if (pageUrl) hdrs.push({ header: 'Referer', operation: 'set', value: pageUrl });
              await chrome.declarativeNetRequest.updateSessionRules({ addRules: [{ id: ruleId, priority: 1, action: { type: 'modifyHeaders', requestHeaders: hdrs }, condition: { urlFilter: b.url.split('#')[0], resourceTypes: ['xmlhttprequest'], initiatorDomains: [chrome.runtime.id] } }] });
            }
            const resp = await fetch(b.url, init);
            const text = await resp.text();
            const dur = performance.now() - t0;
            const rh = {}; resp.headers.forEach((v, k) => (rh[k] = v));
            const nr = { id: 'replay', method: method.value, url: b.url, status: resp.status, dur, size: new Blob([text]).size, respHeaders: rh, body: text };
            res.textContent = '';
            const view = h('div');
            res.append(h('div', { class: 'chips', style: { margin: '8px 0' } }, h('span', { class: 'badge ' + (resp.ok ? 'ok' : 'bad') }, resp.status + ' ' + resp.statusText), h('span', { class: 'chip' }, DD.fmtMs(dur)), h('span', { class: 'chip' }, DD.fmtBytes(nr.size))),
              $.tabs([['body', 'Response'], ['hdr', 'Header'], ['cmp', 'Bandingkan dengan asli']], async (t) => {
                view.textContent = '';
                if (t === 'body') view.append($.bodyView(text));
                else if (t === 'hdr') view.append($.kv(rh));
                else view.append(await $.compareReqs(cur, nr));
              }), view);
          } catch (e) { res.textContent = ''; res.append(h('div', { class: 'bad-box' }, 'Gagal: ' + e.message)); }
          finally { if (ruleId) chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [ruleId] }).catch(() => {}); }
        } }, 'Kirim'), h('button', { onclick: () => open(cur) }, 'Reset'),
          h('button', { onclick: () => { const b = build(); DD.copy($.curl({ method: method.value, url: b.url, reqHeaders: b.headers, postData: body.value })); $.toast('cURL disalin'); } }, 'Copy cURL')), res);
    }
    const want = $.params.reqId && reqs.find((r) => r.id === $.params.reqId);
    if (want) open(want);
  });

  /* ---------- API Performance Profiler ---------- */
  $.view('perf', 'API Performance Profiler', 'Network', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Response time, ukuran payload, waterfall, endpoint paling mahal, dan statistik per halaman.'));
    const all = (await $.reqs()).filter((r) => !r.pending);
    let onlyApi = true;
    const cb = h('input', { type: 'checkbox', checked: true, onchange: () => { onlyApi = cb.checked; draw(); } });
    el.append(h('div', { class: 'bar' }, h('label', {}, cb, ' hanya API (XHR/Fetch/JSON)')));
    const out = h('div');
    el.append(out);
    function draw() {
      out.textContent = '';
      const rs = all.filter((r) => !onlyApi || $.isApi(r));
      if (!rs.length) return out.append($.empty('Belum ada data.'));
      const g = new Map();
      rs.forEach((r) => { const k = DD.endpointKey(r.method, r.url); (g.get(k) || g.set(k, []).get(k)).push(r); });
      const stats = [...g].map(([k, a]) => { const d = a.map((r) => r.dur || 0); return { k, n: a.length, avg: avg(d), p50: percentile(d, 50), p95: percentile(d, 95), max: Math.max(...d), total: d.reduce((x, y) => x + y, 0), size: avg(a.map((r) => r.size || 0)), totalSize: a.reduce((s, r) => s + (r.size || 0), 0), ttfb: avg(a.map((r) => r.ttfb || 0)) }; });
      stats.sort((a, b) => b.total - a.total);
      const top = stats[0];
      out.append(h('div', { class: 'card' }, 'Endpoint paling mahal (total waktu): ', h('b', { class: 'mono' }, top.k), ` — ${top.n}× · total ${DD.fmtMs(top.total)} · rata-rata ${DD.fmtMs(top.avg)} · ${DD.fmtBytes(top.totalSize)}`));
      const maxT = top.total || 1;
      out.append(h('h3', {}, 'Per endpoint'), h('table', {}, thead('Endpoint', 'N', 'Avg', 'p50', 'p95', 'Maks', 'TTFB', 'Payload rata²', 'Total waktu'),
        stats.slice(0, 60).map((s) => h('tr', {}, h('td', { class: 'mono' }, s.k), h('td', {}, s.n), h('td', {}, DD.fmtMs(s.avg)), h('td', {}, DD.fmtMs(s.p50)), h('td', {}, DD.fmtMs(s.p95)), h('td', { class: s.max > 1000 ? 'slow' : '' }, DD.fmtMs(s.max)), h('td', {}, DD.fmtMs(s.ttfb)), h('td', {}, DD.fmtBytes(s.size)),
          h('td', { style: { minWidth: '140px' } }, h('div', { class: 'wf' }, h('i', { class: 'ph-wait', style: { left: 0, width: (s.total / maxT) * 100 + '%' } })), DD.fmtMs(s.total))))));
      // per page
      const pg = new Map();
      rs.forEach((r) => { const p = $.pageOf(r) || '(tak diketahui)'; (pg.get(p) || pg.set(p, []).get(p)).push(r); });
      out.append(h('h3', {}, 'Statistik per halaman'));
      const ptb = h('table', {}, thead('Halaman', 'Request', 'Total payload', 'Total waktu', 'Biang lambat', ''));
      const wfBox = h('div');
      for (const [p, a] of [...pg].sort((x, y) => y[1].length - x[1].length)) {
        const worst = a.reduce((m, r) => ((r.dur || 0) > (m.dur || 0) ? r : m), a[0]);
        ptb.append(h('tr', { class: 'click', onclick: () => { wfBox.textContent = ''; wfBox.append(h('h3', {}, 'Waterfall: ' + p), $.waterfall(a.slice().sort((x, y) => x.ts - y.ts).slice(0, 200), { slowMs: 1000 })); } },
          h('td', { class: 'mono' }, p.slice(0, 80)), h('td', {}, a.length), h('td', {}, DD.fmtBytes(a.reduce((s, r) => s + (r.size || 0), 0))), h('td', {}, DD.fmtMs(a.reduce((s, r) => s + (r.dur || 0), 0))),
          h('td', { class: 'mono slow' }, short(worst.url).slice(0, 60) + ' (' + DD.fmtMs(worst.dur) + ')'), h('td', {}, '')));
      }
      out.append(ptb, wfBox);
      if (!wfBox.firstChild) { wfBox.append(h('h3', {}, 'Waterfall (semua)'), $.waterfall(rs.slice(-150), { slowMs: 1000 })); }
    }
    draw();
  });
})();

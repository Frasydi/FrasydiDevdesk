/* DevDesk service worker: CDP capture, chaos, persistence, recorder, event stores */
const MAX_REQ = 1500;
const MAX_BODY = 150000;
const CAP = { errors: 3000, nav: 3000, state: 1000 };

/* ---------- persistent stores ---------- */
const db = { errors: [], nav: [], state: [] };
const dbReady = chrome.storage.local.get(['errors', 'nav', 'state']).then((r) => {
  db.errors = r.errors || []; db.nav = r.nav || []; db.state = r.state || [];
});
const dirty = new Set();
let saveTimer;
function markDirty(k) {
  dirty.add(k);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 1000);
}
function flush() {
  const o = {};
  for (const k of dirty) o[k] = db[k];
  dirty.clear();
  chrome.storage.local.set(o);
}
function pushCapped(k, item) {
  db[k].push(item);
  if (db[k].length > CAP[k]) db[k].splice(0, db[k].length - CAP[k]);
  markDirty(k);
}

/* ---------- per-tab network state ---------- */
const tabs = new Map(); // tabId -> {list, map, pageUrl, loaded}
const loading = new Map();
let chaos = { enabled: false, net: { offline: false, latency: 0, down: -1, up: -1 }, rules: [] };
const chaosReady = chrome.storage.local.get('chaos').then((r) => { if (r.chaos) chaos = r.chaos; });
const ruleHits = {};

function ensureTab(tabId) {
  if (tabs.has(tabId)) return Promise.resolve(tabs.get(tabId));
  if (!loading.has(tabId)) {
    loading.set(tabId, chrome.storage.local.get('reqs:' + tabId).then((r) => {
      const t = { list: r['reqs:' + tabId] || [], map: new Map(), dirty: false, timer: null };
      for (const x of t.list) t.map.set(x.id, x);
      tabs.set(tabId, t);
      loading.delete(tabId);
      return t;
    }));
  }
  return loading.get(tabId);
}
function persistTab(tabId) {
  const t = tabs.get(tabId);
  if (!t || t.timer) return;
  t.timer = setTimeout(() => {
    t.timer = null;
    chrome.storage.local.set({ ['reqs:' + tabId]: t.list });
  }, 2500);
}
const cmd = (tabId, method, params) => chrome.debugger.sendCommand({ tabId }, method, params || {});
const isAttached = async (tabId) => (await chrome.debugger.getTargets()).some((t) => t.tabId === tabId && t.attached);

async function attach(tabId) {
  await chaosReady;
  if (!(await isAttached(tabId))) await chrome.debugger.attach({ tabId }, '1.3');
  await ensureTab(tabId);
  await cmd(tabId, 'Network.enable', { maxPostDataSize: 65536 });
  await cmd(tabId, 'Network.setCacheDisabled', { cacheDisabled: false }).catch(() => {});
  await cmd(tabId, 'Log.enable').catch(() => {});
  await applyChaos(tabId);
  chrome.storage.session.set({ ['att:' + tabId]: 1 });
}
async function detach(tabId) {
  try { await chrome.debugger.detach({ tabId }); } catch {}
  chrome.storage.session.remove('att:' + tabId);
}

/* ---------- chaos ---------- */
function ruleMatches(r, url, method) {
  if (r.method && r.method !== 'ANY' && r.method !== method) return false;
  const p = r.pattern || '';
  if (!p) return true;
  try {
    if (p.length > 2 && p.startsWith('/') && p.endsWith('/')) return new RegExp(p.slice(1, -1), 'i').test(url);
    if (p.includes('*')) return new RegExp(p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*'), 'i').test(url);
  } catch { return false; }
  return url.toLowerCase().includes(p.toLowerCase());
}
async function applyChaos(tabId) {
  await chaosReady;
  const n = chaos.enabled ? chaos.net : { offline: false, latency: 0, down: -1, up: -1 };
  await cmd(tabId, 'Network.emulateNetworkConditions', {
    offline: !!n.offline, latency: +n.latency || 0,
    downloadThroughput: n.down > 0 ? (n.down * 1024) / 8 : -1,
    uploadThroughput: n.up > 0 ? (n.up * 1024) / 8 : -1,
  }).catch(() => {});
  const active = chaos.enabled && chaos.rules.some((r) => r.enabled);
  if (active) await cmd(tabId, 'Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] }).catch(() => {});
  else await cmd(tabId, 'Fetch.disable').catch(() => {});
}
async function applyChaosAll() {
  for (const t of await chrome.debugger.getTargets()) if (t.attached && t.tabId) await applyChaos(t.tabId);
}
const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
async function handlePaused(tabId, p) {
  const { requestId, request } = p;
  const pass = () => cmd(tabId, 'Fetch.continueRequest', { requestId }).catch(() => {});
  const rule = chaos.enabled && chaos.rules.find((r) => r.enabled && ruleMatches(r, request.url, request.method));
  if (!rule) return pass();
  if (rule.prob > 0 && rule.prob < 100 && Math.random() * 100 >= rule.prob) return pass();
  ruleHits[rule.id] = (ruleHits[rule.id] || 0) + 1;
  if (rule.failFirst > 0 && ruleHits[rule.id] > rule.failFirst) return pass();
  const t = tabs.get(tabId);
  const rec = t && p.networkId && t.map.get(p.networkId);
  if (rec) rec.chaos = rule.name || rule.action;
  const wait = +rule.delay || 0;
  const run = async () => {
    try {
      if (rule.action === 'delay') return await cmd(tabId, 'Fetch.continueRequest', { requestId });
      if (rule.action === 'fail') return await cmd(tabId, 'Fetch.failRequest', { requestId, errorReason: rule.errorReason || 'Failed' });
      if (rule.action === 'status') {
        const origin = request.headers && (request.headers.Origin || request.headers.origin);
        const headers = [
          { name: 'Content-Type', value: rule.contentType || 'application/json' },
          { name: 'Access-Control-Allow-Origin', value: origin || '*' },
          { name: 'Access-Control-Allow-Headers', value: '*' },
          { name: 'Access-Control-Allow-Methods', value: '*' },
        ];
        if (origin) headers.push({ name: 'Access-Control-Allow-Credentials', value: 'true' });
        const preflight = request.method === 'OPTIONS';
        return await cmd(tabId, 'Fetch.fulfillRequest', {
          requestId, responseCode: preflight ? 204 : +rule.status || 500, responseHeaders: headers,
          body: preflight ? '' : b64(rule.body || '{"error":"Frasydi Desk chaos"}'),
        });
      }
      return await pass();
    } catch {}
  };
  if (wait > 0) setTimeout(run, wait); else run();
}

/* ---------- CDP events ---------- */
const TEXT_TYPES = new Set(['XHR', 'Fetch', 'Document', 'Other', 'Ping']);
const wantBody = (r) => {
  const m = (r.mime || '').toLowerCase();
  if (/json|xml|x-www-form|graphql|text\/(plain|html|csv)/.test(m)) return true;
  return TEXT_TYPES.has(r.type) && !/image|font|video|audio|octet/.test(m);
};

chrome.debugger.onEvent.addListener(async (src, method, p) => {
  const tabId = src.tabId;
  if (!tabId) return;
  if (method === 'Fetch.requestPaused') { handlePaused(tabId, p); return; }
  const t = await ensureTab(tabId);
  switch (method) {
    case 'Network.requestWillBeSent': {
      if (/^(data|chrome-extension|blob):/.test(p.request.url)) return;
      let id = p.requestId;
      if (p.redirectResponse && t.map.has(id)) {
        const old = t.map.get(id);
        fillResponse(old, p.redirectResponse, p.timestamp);
        old.redirectTo = p.request.url;
        old.pending = false;
        t.map.delete(id);
        id = id + '#' + Date.now();
      }
      const rec = {
        id, rid: p.requestId, tabId, url: p.request.url, method: p.request.method, type: p.type || 'Other',
        reqHeaders: p.request.headers || {}, postData: p.request.postData || null, hasPost: !!p.request.hasPostData,
        ts: Math.round(p.wallTime * 1000), mono: p.timestamp, pageUrl: p.documentURL || '',
        initiator: p.initiator ? (p.initiator.url || p.initiator.type) : '', status: 0, pending: true,
      };
      t.map.set(p.requestId, rec); // key by CDP id for later events
      rec.id = id;
      t.list.push(rec);
      if (t.list.length > MAX_REQ) { const rm = t.list.splice(0, t.list.length - MAX_REQ); rm.forEach((x) => t.map.get(x.rid) === x && t.map.delete(x.rid)); }
      persistTab(tabId);
      if (rec.hasPost && !rec.postData) cmd(tabId, 'Network.getRequestPostData', { requestId: p.requestId }).then((r) => { rec.postData = r.postData; persistTab(tabId); }).catch(() => {});
      break;
    }
    case 'Network.requestWillBeSentExtraInfo': {
      const r = t.map.get(p.requestId);
      if (r && p.headers) r.reqHeaders = { ...r.reqHeaders, ...p.headers };
      break;
    }
    case 'Network.responseReceived': {
      const r = t.map.get(p.requestId);
      if (!r) return;
      if (p.type) r.type = p.type;
      fillResponse(r, p.response, p.timestamp);
      break;
    }
    case 'Network.responseReceivedExtraInfo': {
      const r = t.map.get(p.requestId);
      if (r && p.headers) { r.respHeaders = { ...(r.respHeaders || {}), ...p.headers }; if (!r.status && p.statusCode) r.status = p.statusCode; }
      break;
    }
    case 'Network.loadingFinished': {
      const r = t.map.get(p.requestId);
      if (!r) return;
      r.pending = false;
      r.size = p.encodedDataLength;
      r.dur = Math.max(0, (p.timestamp - r.mono) * 1000);
      if (r.phases && r.phases.base != null) r.phases.receive = Math.max(0, (p.timestamp - r.phases.base) * 1000 - r.phases.end);
      if (wantBody(r) && (p.encodedDataLength || 0) < 3e6 && r.method !== 'OPTIONS' && !(r.status >= 300 && r.status < 400)) {
        try {
          const b = await cmd(tabId, 'Network.getResponseBody', { requestId: p.requestId });
          if (b.base64Encoded) r.binary = true;
          else { r.body = b.body.length > MAX_BODY ? b.body.slice(0, MAX_BODY) : b.body; r.truncated = b.body.length > MAX_BODY; r.bodyLen = b.body.length; }
        } catch {}
      }
      persistTab(tabId);
      break;
    }
    case 'Network.loadingFailed': {
      const r = t.map.get(p.requestId);
      if (!r) return;
      r.pending = false; r.failed = true; r.error = p.canceled ? 'canceled' : p.errorText || 'failed';
      r.dur = Math.max(0, (p.timestamp - r.mono) * 1000);
      persistTab(tabId);
      break;
    }
    case 'Log.entryAdded': {
      const e = p.entry;
      if (!e || (e.level !== 'error' && e.level !== 'warning')) break;
      addError({ level: e.level === 'warning' ? 'warn' : 'error', msg: e.text + (e.url ? ' (' + e.url + ')' : ''), stack: e.stackTrace ? stackStr(e.stackTrace) : '', kind: 'browser:' + e.source, url: e.url || '' }, tabId, tabUrlCache.get(tabId));
      break;
    }
  }
});
const stackStr = (st) => (st.callFrames || []).map((f) => `    at ${f.functionName || '(anonymous)'} (${f.url}:${f.lineNumber + 1}:${f.columnNumber + 1})`).join('\n');

function fillResponse(r, resp, ts) {
  r.status = resp.status; r.statusText = resp.statusText; r.respHeaders = { ...(r.respHeaders || {}), ...(resp.headers || {}) };
  r.mime = resp.mimeType; r.protocol = resp.protocol; r.remoteIP = resp.remoteIPAddress;
  r.cache = !!(resp.fromDiskCache || resp.fromServiceWorker || resp.fromPrefetchCache);
  const tm = resp.timing;
  if (tm) {
    const d = (a, b) => (a >= 0 && b >= 0 ? Math.max(0, b - a) : 0);
    r.phases = {
      dns: d(tm.dnsStart, tm.dnsEnd), connect: d(tm.connectStart, tm.connectEnd) - d(tm.sslStart, tm.sslEnd),
      ssl: d(tm.sslStart, tm.sslEnd), send: d(tm.sendStart, tm.sendEnd), wait: d(tm.sendEnd, tm.receiveHeadersEnd),
      receive: 0, base: tm.requestTime, end: tm.receiveHeadersEnd, offset: Math.max(0, (tm.requestTime - r.mono) * 1000),
    };
    r.ttfb = d(tm.sendEnd, tm.receiveHeadersEnd);
  }
  if (r.dur == null) r.dur = Math.max(0, (ts - r.mono) * 1000);
}

chrome.debugger.onDetach.addListener((src) => {
  if (src.tabId) chrome.storage.session.remove('att:' + src.tabId);
});
chrome.tabs.onRemoved.addListener((tabId) => {
  tabs.delete(tabId);
  chrome.storage.local.remove('reqs:' + tabId);
  chrome.storage.session.remove(['att:' + tabId, 'last:' + tabId]);
});

/* ---------- errors / nav / state ---------- */
const tabUrlCache = new Map();
const errKey = (e) => {
  const first = ((e.stack || '').split('\n').find((l) => /\bat\b|@|:\d+/.test(l)) || '').trim().replace(/\d+/g, 'N');
  return (e.level + '|' + e.msg.replace(/0x[0-9a-f]+|\d+/gi, 'N').slice(0, 200) + '|' + first.slice(0, 160));
};
function addError(e, tabId, pageUrl) {
  const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), tabId, level: e.level, msg: String(e.msg || '').slice(0, 2000), stack: String(e.stack || '').slice(0, 6000), kind: e.kind || 'console', page: e.pageUrl || pageUrl || e.url || '' };
  rec.key = errKey(rec);
  dbReady.then(() => pushCapped('errors', rec));
}

async function handleEvt(msg, sender) {
  await dbReady;
  const tabId = sender.tab && sender.tab.id;
  const d = msg.data || {};
  if (msg.kind === 'error') addError(d, tabId, d.url);
  else if (msg.kind === 'nav') {
    const k = 'last:' + tabId;
    const last = (await chrome.storage.session.get(k))[k];
    tabUrlCache.set(tabId, d.url);
    if (last === d.url && d.type !== 'load') return;
    await chrome.storage.session.set({ [k]: d.url });
    pushCapped('nav', { ts: Date.now(), tabId, type: d.type, from: last || d.referrer || '', to: d.url, title: d.title || '' });
  } else if (msg.kind === 'state') {
    pushCapped('state', { ts: Date.now(), tabId, ...d });
  }
}

/* ---------- recorder ---------- */
let shotChain = Promise.resolve();
let lastShot = 0;
async function recGet() { return (await chrome.storage.session.get('rec')).rec || null; }
async function recStep(step, sender) {
  const rec = await recGet();
  if (!rec || !rec.on || rec.tabId !== sender.tab.id) return;
  step.n = rec.steps.length + 1;
  rec.steps.push(step);
  await chrome.storage.session.set({ rec });
  const winId = sender.tab.windowId;
  shotChain = shotChain.then(async () => {
    await new Promise((r) => setTimeout(r, Math.max(300, 650 - (Date.now() - lastShot))));
    lastShot = Date.now();
    try {
      const img = await chrome.tabs.captureVisibleTab(winId, { format: 'jpeg', quality: 45 });
      const cur = await recGet();
      const s = cur && cur.steps.find((x) => x.n === step.n);
      if (s) { s.shot = img; await chrome.storage.session.set({ rec: cur }); }
    } catch {}
  });
}

/* ---------- messaging ---------- */
const slim = (r) => { const { body, ...o } = r; o.hasBody = body != null; return o; };

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  (async () => {
    switch (msg.t) {
      case 'attach': await attach(msg.tabId); return { ok: true };
      case 'detach': await detach(msg.tabId); return { ok: true };
      case 'status': {
        const a = await isAttached(msg.tabId);
        const t = a ? await ensureTab(msg.tabId) : (await ensureTab(msg.tabId));
        return { attached: a, count: t.list.length };
      }
      case 'reqs': {
        const t = await ensureTab(msg.tabId);
        return msg.bodies ? t.list.map((r) => ({ ...r })) : t.list.map(slim);
      }
      case 'reqBody': {
        const t = await ensureTab(msg.tabId);
        const r = t.list.find((x) => x.id === msg.id);
        return r ? { body: r.body, truncated: r.truncated, binary: r.binary } : null;
      }
      case 'clearReqs': {
        const t = await ensureTab(msg.tabId);
        t.list.length = 0; t.map.clear();
        await chrome.storage.local.set({ ['reqs:' + msg.tabId]: [] });
        return { ok: true };
      }
      case 'cdp': return await cmd(msg.tabId, msg.method, msg.params);
      case 'evt': await handleEvt(msg, sender); return { ok: true };
      case 'get': await dbReady; return db[msg.k] || [];
      case 'clear': await dbReady; db[msg.k] = []; markDirty(msg.k); return { ok: true };
      case 'chaos:get': await chaosReady; return { chaos, hits: ruleHits };
      case 'chaos:set':
        chaos = msg.chaos;
        for (const k of Object.keys(ruleHits)) delete ruleHits[k];
        await chrome.storage.local.set({ chaos });
        await applyChaosAll();
        return { ok: true };
      case 'rec:start': {
        const rec = { on: true, tabId: msg.tabId, startedAt: Date.now(), steps: [], url: msg.url || '' };
        await chrome.storage.session.set({ rec });
        chrome.tabs.sendMessage(msg.tabId, { t: 'rec:on' }).catch(() => {});
        return { ok: true };
      }
      case 'rec:stop': {
        const rec = await recGet();
        await shotChain;
        const final = await recGet();
        if (final) { final.on = false; await chrome.storage.session.set({ rec: final }); chrome.tabs.sendMessage(final.tabId, { t: 'rec:off' }).catch(() => {}); }
        return final || rec;
      }
      case 'rec:get': return await recGet();
      case 'rec:clear': await chrome.storage.session.remove('rec'); return { ok: true };
      case 'rec:status': { const r = await recGet(); return { on: !!(r && r.on && sender.tab && r.tabId === sender.tab.id) }; }
      case 'rec:step': await recStep(msg.step, sender); return { ok: true };
      case 'shot': {
        const tab = await chrome.tabs.get(msg.tabId);
        await shotChain;
        return { img: await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 45 }).catch(() => null) };
      }
    }
    return null;
  })().then(send).catch((e) => send({ error: String(e && e.message || e) }));
  return true;
});

chrome.commands.onCommand.addListener(async (c) => {
  if (c !== 'add-sticky') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) chrome.tabs.sendMessage(tab.id, { t: 'sticky:add' }).catch(() => {});
});

/* ---------- voice latar belakang (offscreen) ---------- */
// Dashboard mengirim status room lewat port. Saat tab ditutup (port terputus) dan masih di room, buka offscreen.html
// yang melanjutkan room + voice tanpa 3D. Dashboard yang dibuka lagi (voice-fg) menutupnya dan melanjutkan room.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'dd-voice') return;
  port.onMessage.addListener((m) => { chrome.storage.session.set({ ddvoice: m.state || null }); });
  port.onDisconnect.addListener(async () => {
    const r = await chrome.storage.session.get('ddvoice');
    if (!r.ddvoice) return;
    const open = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (open.length) return;
    try { await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['USER_MEDIA', 'WEB_RTC'], justification: 'Menjaga voice chat room tetap aktif setelah tab ditutup' }); } catch {}
  });
});
chrome.runtime.onMessage.addListener((msg, _s, send) => {
  if (msg.t !== 'voice-fg') return;
  (async () => {
    const open = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (!open.length) return send({ resume: null });
    const r = await chrome.storage.session.get('ddvoice');
    try { await chrome.offscreen.closeDocument(); } catch {}
    await chrome.storage.session.remove('ddvoice');
    send({ resume: r.ddvoice || null });
  })();
  return true;
});
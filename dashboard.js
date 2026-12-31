/* DevDesk dashboard core */
const ICONS = {"watcher": "<path d=\"M4 12a8 8 0 0 1 16 0\"/><path d=\"M7.5 12a4.5 4.5 0 0 1 9 0\"/><circle cx=\"12\" cy=\"12\" r=\"1.3\"/><path d=\"M12 14v6\"/>", "observatory": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18\"/>", "explorer": "<path d=\"M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>", "diff": "<circle cx=\"6\" cy=\"6\" r=\"2.5\"/><circle cx=\"6\" cy=\"18\" r=\"2.5\"/><circle cx=\"18\" cy=\"12\" r=\"2.5\"/><path d=\"M6 8.5v7M8.5 6H12a3 3 0 0 1 3 3v.5\"/>", "replay": "<path d=\"M4 4v6h6\"/><path d=\"M4.6 14a8 8 0 1 0 1.8-8.4L4 10\"/>", "perf": "<path d=\"M13 3 5 14h6l-1 7 8-11h-6z\"/>", "dom": "<rect x=\"3\" y=\"3\" width=\"6\" height=\"5\" rx=\"1\"/><rect x=\"15\" y=\"10\" width=\"6\" height=\"5\" rx=\"1\"/><rect x=\"15\" y=\"17\" width=\"6\" height=\"4\" rx=\"1\"/><path d=\"M6 8v10a1 1 0 0 0 1 1h8M6 12.5h9\"/>", "errors": "<path d=\"M12 3 2 20h20z\"/><path d=\"M12 10v4M12 17v.5\"/>", "state": "<ellipse cx=\"12\" cy=\"6\" rx=\"8\" ry=\"3\"/><path d=\"M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6\"/>", "nav": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m15.5 8.5-2 5-5 2 2-5z\"/>", "security": "<path d=\"M12 3 4 6v6c0 4.5 3.2 7.7 8 9 4.8-1.3 8-4.5 8-9V6z\"/><path d=\"m9 12 2 2 4-4\"/>", "stack": "<path d=\"m12 3 9 5-9 5-9-5z\"/><path d=\"m3 13 9 5 9-5M3 17.5l9 5 9-5\" opacity=\".6\"/>", "recorder": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"3.5\" fill=\"currentColor\"/>", "creds": "<circle cx=\"8\" cy=\"15\" r=\"4\"/><path d=\"m11 12 9-9M16 7l3 3M14 9l2 2\"/>", "chaos": "<path d=\"M3 9h12a3 3 0 1 0-3-3M3 14h16a3 3 0 1 1-3 3M3 19h8\"/>"};
const icon = (id) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ico"); s.innerHTML = ICONS[id] || '<circle cx="12" cy="12" r="2"/>'; return s; };
const App = {
  tabId: null, views: [], cur: null, cleanup: [], params: {}, h: DD.h,
  msg: (m) => chrome.runtime.sendMessage(m),
  tabMsg: async (m, tabId = App.tabId) => {
    try { return await chrome.tabs.sendMessage(tabId, m); } catch (e) { return { __err: 'Content script tidak tersedia di tab ini (reload tab).' }; }
  },
  store: {
    get: async (k, d) => { const r = await chrome.storage.local.get(k); return r[k] ?? d; },
    set: (k, v) => chrome.storage.local.set({ [k]: v }),
  },
  toast(t) { const m = document.getElementById('msg'); m.textContent = t; clearTimeout(App._t); App._t = setTimeout(() => (m.textContent = ''), 4000); },
  view(id, title, group, fn) { App.views.push({ id, title, group, fn }); },
  poll(fn, ms) { const i = setInterval(fn, ms); App.cleanup.push(() => clearInterval(i)); },
  async reqs(bodies) {
    if (App.tabId == null) return [];
    const r = await App.msg({ t: 'reqs', tabId: App.tabId, bodies: !!bodies });
    return Array.isArray(r) ? r : [];
  },
  isApi: (r) => r.type === 'XHR' || r.type === 'Fetch' || /json|graphql/i.test(r.mime || ''),
  isStatic: (r) => /^(Image|Stylesheet|Font|Script|Media|Manifest|TextTrack)$/.test(r.type),
  statusClass: (s) => 's' + String(s || 0)[0],
  methodBadge: (m) => DD.h('span', { class: 'm ' + m }, m),
  pageOf: (r) => { try { const u = new URL(r.pageUrl || r.url); return u.origin + u.pathname; } catch { return r.pageUrl || ''; } },
  go(id, params) { App.params = params || {}; location.hash = id; },
  async open(id) {
    App.cleanup.forEach((f) => f()); App.cleanup = [];
    const v = App.views.find((x) => x.id === id) || App.views[0];
    App.cur = v;
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.id === v.id));
    const el = document.getElementById('view');
    el.textContent = '';
    el.append(DD.h('h2', {}, v.title));
    const body = DD.h('div');
    el.append(body);
    try { await v.fn(body, App); } catch (e) { body.append(DD.h('div', { class: 'bad-box' }, 'Error: ' + e.message)); console.error(e); }
  },
  empty: (t) => DD.h('div', { class: 'muted', style: { padding: '14px' } }, t),
  tabs(items, onSel, initial) {
    const wrap = DD.h('div', { class: 'tabs' });
    const render = (id) => { wrap.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.id === id)); onSel(id); };
    items.forEach(([id, t]) => wrap.append(DD.h('a', { 'data-id': id, onclick: () => render(id) }, t)));
    setTimeout(() => render(initial || items[0][0]));
    return wrap;
  },
  async refreshStatus() {
    if (App.tabId == null) return;
    const s = await App.msg({ t: 'status', tabId: App.tabId });
    if (!s || s.error) return;
    App.attached = s.attached;
    const st = document.getElementById('status');
    st.textContent = s.attached ? 'debugger on' : 'debugger off';
    st.className = 'pill' + (s.attached ? ' on' : '');
    document.getElementById('count').textContent = s.count + ' request';
    document.getElementById('attach').textContent = s.attached ? 'Detach' : 'Attach';
  },
  async start() {
    const q = new URLSearchParams(location.search).get('tab');
    const sel = document.getElementById('target');
    const loadTabs = async () => {
      const all = (await chrome.tabs.query({})).filter((t) => /^https?:|^file:/.test(t.url || ''));
      const keep = window.ddActive ?? App.tabId;
      sel.textContent = '';
      all.forEach((t) => sel.append(DD.h('option', { value: t.id }, '#' + t.id + ' ' + (t.title || t.url).slice(0, 60))));
      if (keep != null && all.some((t) => t.id === keep)) sel.value = keep;
      else if (q && all.some((t) => t.id === +q)) { sel.value = q; }
      App.tabId = sel.value ? +sel.value : null;
    };
    await loadTabs();
    sel.onchange = () => { App.tabId = window.ddActive = +sel.value; App.refreshStatus(); if (App.cur) App.open(App.cur.id); };
    sel.onfocus = loadTabs;
    addEventListener('dd:tabs', async (e) => { window.ddActive = e.detail.active; await loadTabs(); App.refreshStatus(); });
    document.getElementById('attach').onclick = async () => {
      if (App.tabId == null) return;
      const r = await App.msg({ t: App.attached ? 'detach' : 'attach', tabId: App.tabId });
      if (r && r.error) App.toast(r.error);
      App.refreshStatus();
    };
    document.getElementById('reload').onclick = () => { if (App.tabId != null) chrome.tabs.reload(App.tabId); };
    const nav = document.getElementById('nav');
    let g = '';
    for (const v of App.views) {
      if (v.group !== g) { g = v.group; nav.append(DD.h('h4', {}, g)); }
      nav.append(DD.h('a', { 'data-id': v.id, onclick: () => { App.params = {}; location.hash = v.id; } }, DD.h('span', { class: 'ic' }, icon(v.id)), v.title));
    }
    addEventListener('hashchange', () => App.open(location.hash.slice(1)));
    setInterval(App.refreshStatus, 2000);
    App.refreshStatus();
    DD.injectCss(DD.jsonCss);
    App.open(location.hash.slice(1) || App.views[0].id);
  },
  /* shared UI: JSON viewer box with toolbar */
  jsonBox(value, opts = {}) {
    const box = DD.h('div', { class: 'box' });
    const draw = (open) => DD.jsonTree(box, value, { open });
    draw(opts.open ?? 2);
    return DD.h('div', {}, DD.h('div', { class: 'bar' },
      DD.h('button', { class: 'sm', onclick: () => draw(99) }, 'Expand'), DD.h('button', { class: 'sm', onclick: () => draw(0) }, 'Collapse'),
      DD.h('button', { class: 'sm', onclick: () => DD.copy(DD.pretty(value)) }, 'Copy')), box);
  },
  bodyView(text, mime) {
    if (text == null) return DD.h('div', { class: 'muted' }, '(tidak ada body tersimpan)');
    const j = DD.tryJSON(text);
    if (j !== undefined && typeof j === 'object') return App.jsonBox(j);
    return DD.h('div', { class: 'box' }, DD.h('pre', {}, text.length > 50000 ? text.slice(0, 50000) + '\n…' : text));
  },
  kv(obj) {
    const d = DD.h('div', { class: 'kv' });
    for (const [k, v] of Object.entries(obj || {})) d.append(DD.h('div', {}, k), DD.h('div', { class: 'mono' }, String(v)));
    return d;
  },
  async getBody(r) {
    if (r.body != null) return r.body;
    const b = await App.msg({ t: 'reqBody', tabId: App.tabId, id: r.id });
    return b ? b.body : null;
  },
  qs(url) { try { return [...new URL(url).searchParams.entries()]; } catch { return []; } },
};

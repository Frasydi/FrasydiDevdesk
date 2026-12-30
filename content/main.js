/* DevDesk page-world hooks: errors, SPA routes, state watcher, tech detection */
(() => {
  if (window.__ddMain) return;
  Object.defineProperty(window, '__ddMain', { value: true, enumerable: false });
  const post = (t, d, id) => window.postMessage({ __dd: 1, from: 'main', t, d, id }, '*');
  const safe = (v) => {
    try {
      if (typeof v === 'string') return v;
      if (v instanceof Error) return v.stack || v.message;
      return JSON.stringify(v, (k, x) => (typeof x === 'function' ? '[fn]' : x)) || String(v);
    } catch { return String(v); }
  };

  /* ---- errors ---- */
  window.addEventListener('error', (ev) => {
    if (ev.target && ev.target !== window && (ev.target.src || ev.target.href)) {
      post('error', { level: 'error', kind: 'resource', msg: 'Resource failed: <' + ev.target.tagName.toLowerCase() + '> ' + (ev.target.src || ev.target.href), stack: '' });
      return;
    }
    post('error', { level: 'error', kind: 'exception', msg: ev.message, stack: (ev.error && ev.error.stack) || `    at ${ev.filename}:${ev.lineno}:${ev.colno}` });
  }, true);
  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev.reason;
    post('error', { level: 'error', kind: 'promise', msg: 'Unhandled rejection: ' + (r && r.message ? r.message : safe(r)), stack: (r && r.stack) || '' });
  });
  for (const lvl of ['error', 'warn']) {
    const orig = console[lvl];
    console[lvl] = function (...args) {
      try { post('error', { level: lvl, kind: 'console', msg: args.map(safe).join(' ').slice(0, 2000), stack: (new Error().stack || '').split('\n').slice(2).join('\n') }); } catch {}
      return orig.apply(this, args);
    };
  }

  /* ---- routes ---- */
  for (const fn of ['pushState', 'replaceState']) {
    const orig = history[fn];
    history[fn] = function (...a) {
      const r = orig.apply(this, a);
      post('nav', { type: 'spa', url: location.href, title: document.title });
      return r;
    };
  }
  window.addEventListener('popstate', () => post('nav', { type: 'pop', url: location.href, title: document.title }));
  window.addEventListener('hashchange', () => post('nav', { type: 'hash', url: location.href, title: document.title }));

  /* ---- state watcher (only explicitly allowed paths) ---- */
  let watch = [], last = {}, trigger = null, timer = null;
  const MAXN = 250;
  const clone = (v, d = 0, seen = new WeakSet()) => {
    const t = typeof v;
    if (v === null || t === 'string' || t === 'number' || t === 'boolean' || t === 'undefined') return v;
    if (t === 'function') return '[fn]';
    if (t === 'symbol' || t === 'bigint') return String(v);
    if (typeof Node !== 'undefined' && v instanceof Node) return '[Node ' + v.nodeName + ']';
    if (seen.has(v)) return '[circular]';
    if (d > 6) return '[depth]';
    seen.add(v);
    try {
      if (v instanceof Date) return v.toISOString();
      if (v instanceof Map) return clone(Object.fromEntries([...v].slice(0, MAXN).map(([k, x]) => [String(k), x])), d + 1, seen);
      if (v instanceof Set) return clone([...v].slice(0, MAXN), d + 1, seen);
      if (Array.isArray(v)) return v.slice(0, MAXN).map((x) => clone(x, d + 1, seen));
      const o = {};
      for (const k of Object.keys(v).slice(0, MAXN)) { try { o[k] = clone(v[k], d + 1, seen); } catch { o[k] = '[err]'; } }
      return o;
    } catch { return '[unreadable]'; }
  };
  const resolve = (path) => {
    if (path === 'localStorage' || path === 'sessionStorage') {
      try { return Object.fromEntries(Object.entries(window[path])); } catch { return undefined; }
    }
    let o = window;
    for (const p of path.split('.')) { if (o == null) return undefined; try { o = o[p]; } catch { return undefined; } }
    return o;
  };
  const diff = (a, b, p, out) => {
    if (out.length > 150) return;
    const ta = a === null ? 'null' : Array.isArray(a) ? 'array' : typeof a, tb = b === null ? 'null' : Array.isArray(b) ? 'array' : typeof b;
    if (ta !== tb) { out.push({ path: p, kind: 'type', before: a, after: b }); return; }
    if (ta === 'object') {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const q = p ? p + '.' + k : k;
        if (!(k in a)) out.push({ path: q, kind: 'added', after: b[k] });
        else if (!(k in b)) out.push({ path: q, kind: 'removed', before: a[k] });
        else diff(a[k], b[k], q, out);
      }
    } else if (ta === 'array') {
      const n = Math.max(a.length, b.length);
      for (let i = 0; i < n; i++) {
        const q = p + '[' + i + ']';
        if (i >= a.length) out.push({ path: q, kind: 'added', after: b[i] });
        else if (i >= b.length) out.push({ path: q, kind: 'removed', before: a[i] });
        else diff(a[i], b[i], q, out);
      }
    } else if (a !== b) out.push({ path: p, kind: 'changed', before: a, after: b });
  };
  const check = (initial) => {
    for (const path of watch) {
      const cur = clone(resolve(path));
      if (!(path in last)) { last[path] = cur; continue; }
      const out = [];
      diff(last[path], cur, path, out);
      last[path] = cur;
      if (out.length) post('state', { kind: 'change', path, diffs: out.slice(0, 100), trigger: trigger && Date.now() - trigger.at < 1500 ? trigger.desc : null, url: location.href });
    }
  };
  const describe = (el) => {
    if (!el || !el.tagName) return '';
    const txt = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `<${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}> ${txt}`;
  };
  const onInteract = (ev) => {
    if (!watch.length) return;
    const el = ev.target && ev.target.closest ? (ev.target.closest('button,a,input,select,[role=button]') || ev.target) : ev.target;
    trigger = { at: Date.now(), desc: ev.type + ' ' + describe(el) };
    setTimeout(check, 80); setTimeout(check, 500); setTimeout(check, 1500);
  };
  ['click', 'change', 'submit', 'keydown'].forEach((e) => window.addEventListener(e, onInteract, true));
  const setWatch = (paths) => {
    watch = (paths || []).filter((p) => typeof p === 'string' && /^[\w$.\-]+$/.test(p));
    last = {};
    clearInterval(timer);
    if (watch.length) { check(true); timer = setInterval(check, 700); }
  };

  const listGlobals = () => {
    const f = document.createElement('iframe');
    f.style.display = 'none';
    document.documentElement.appendChild(f);
    const base = new Set(Object.getOwnPropertyNames(f.contentWindow));
    f.remove();
    const out = [];
    for (const k of Object.getOwnPropertyNames(window)) {
      if (base.has(k) || k.startsWith('__dd') || /^(webkit|on[a-z]+$)/.test(k) || /^\d+$/.test(k)) continue;
      let t = '?';
      try { const v = window[k]; t = v === null ? 'null' : Array.isArray(v) ? 'array[' + v.length + ']' : typeof v; } catch {}
      out.push({ name: k, type: t });
    }
    return out;
  };

  const detect = () => {
    const f = [], w = window, add = (n, v) => f.push({ name: n, version: v || '' });
    const q = (s) => { try { return document.querySelector(s); } catch { return null; } };
    try {
      if (w.React || w.__REACT_DEVTOOLS_GLOBAL_HOOK__?.renderers?.size || q('[data-reactroot]') || [...document.querySelectorAll('div,main,#root,#app')].slice(0, 80).some((e) => Object.keys(e).some((k) => k.startsWith('__reactContainer') || k.startsWith('__reactFiber')))) add('React', w.React?.version);
      if (w.Vue || w.__VUE__ || q('[data-v-app]') || [...document.querySelectorAll('div,#app')].slice(0, 80).some((e) => e.__vue_app__ || e.__vue__)) add('Vue', w.Vue?.version);
      if (q('[ng-version]') || w.ng || w.getAllAngularRootElements) add('Angular', q('[ng-version]')?.getAttribute('ng-version'));
      if (w.angular) add('AngularJS', w.angular.version?.full);
      if (w.__NEXT_DATA__) add('Next.js', w.next?.version);
      if (w.__NUXT__ || w.$nuxt) add('Nuxt');
      if (w.__remixContext) add('Remix');
      if (q('[class*="svelte-"]')) add('Svelte');
      if (w.Alpine) add('Alpine.js', w.Alpine.version);
      if (w.htmx) add('htmx', w.htmx.version);
      if (w.jQuery) add('jQuery', w.jQuery.fn?.jquery);
      if (w._ && w._.VERSION) add('Lodash/Underscore', w._.VERSION);
      if (w.moment) add('Moment.js', w.moment.version);
      if (w.axios) add('axios');
      if (w.Redux || w.__REDUX_DEVTOOLS_EXTENSION__) add('Redux (devtools hook)');
      if (w.bootstrap) add('Bootstrap JS', w.bootstrap.Tooltip?.VERSION);
      if (w.gtag || w.ga || w.dataLayer) add('Google Analytics / GTM');
      if (w.Sentry || w.__SENTRY__) add('Sentry');
      if (w.Stripe) add('Stripe.js');
      if (w.Shopify) add('Shopify');
      if (w.firebase) add('Firebase');
      if (w.mixpanel) add('Mixpanel');
      if (w.hj) add('Hotjar');
      if (w.fbq) add('Meta Pixel');
      if (w.Intercom) add('Intercom');
      if (w.webpackChunk || Object.keys(w).some((k) => k.startsWith('webpackJsonp') || k.startsWith('webpackChunk'))) add('Webpack bundle');
      if (w.wp || q('meta[name=generator][content*=WordPress]') || q('link[href*="wp-content"]')) add('WordPress');
      const gen = q('meta[name=generator]');
      if (gen && !f.some((x) => gen.content.includes(x.name))) add('Generator: ' + gen.content);
      if ([...document.querySelectorAll('[class]')].slice(0, 300).some((e) => /\b(flex|grid|px-\d|py-\d|text-(xs|sm|lg)|bg-\w+-\d{3})\b/.test(e.className?.toString?.() || ''))) add('Tailwind-like utility CSS');
    } catch {}
    return f;
  };

  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (ev.source !== window || !d || d.__dd !== 1 || d.from !== 'content') return;
    if (d.t === 'watch') setWatch(d.d);
    else if (d.t === 'globals') post('reply', listGlobals(), d.id);
    else if (d.t === 'detect') post('reply', detect(), d.id);
    else if (d.t === 'readState') {
      const snap = {};
      for (const p of watch) snap[p] = clone(resolve(p));
      post('reply', snap, d.id);
    } else if (d.t === 'peek') post('reply', clone(resolve(d.d)), d.id);
  });
})();

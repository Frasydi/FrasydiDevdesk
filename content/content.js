/* DevDesk content script (isolated world) */
(() => {
  if (window.__ddContent) return;
  window.__ddContent = true;
  const h = DD.h;
  const send = (m) => { try { return chrome.runtime.sendMessage(m).catch(() => null); } catch { return Promise.resolve(null); } };

  /* ---------- bridge to page world ---------- */
  const pending = new Map();
  let rid = 0;
  const askMain = (t, d, timeout = 1500) => new Promise((res) => {
    const id = ++rid;
    pending.set(id, res);
    window.postMessage({ __dd: 1, from: 'content', t, d, id }, '*');
    setTimeout(() => { if (pending.delete(id)) res(null); }, timeout);
  });
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (ev.source !== window || !d || d.__dd !== 1 || d.from !== 'main') return;
    if (d.t === 'reply') { const p = pending.get(d.id); if (p) { pending.delete(d.id); p(d.d); } return; }
    if (d.t === 'error' || d.t === 'nav' || d.t === 'state') {
      send({ t: 'evt', kind: d.t, data: { ...d.d, url: (d.d && d.d.url) || location.href, title: document.title } });
      if (d.t === 'nav') loadNotes();
    }
  });
  const pushWatch = async () => {
    const k = 'watch:' + location.origin;
    const r = await chrome.storage.local.get(k).catch(() => ({}));
    if (r[k] && r[k].length) window.postMessage({ __dd: 1, from: 'content', t: 'watch', d: r[k] }, '*');
  };

  /* ---------- load event ---------- */
  const onReady = () => {
    send({ t: 'evt', kind: 'nav', data: { type: 'load', url: location.href, title: document.title, referrer: document.referrer } });
    jsonEverywhere();
    loadNotes();
    pushWatch();
    send({ t: 'rec:status' }).then((r) => r && r.on && startRec());
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady, { once: true });
  else setTimeout(onReady, 0);

  /* ---------- JSON Everywhere ---------- */
  function jsonEverywhere() {
    const ct = document.contentType || '';
    if (!/json/i.test(ct) && ct !== 'text/plain') return;
    const b = document.body;
    if (!b || b.children.length !== 1 || b.firstElementChild.tagName !== 'PRE') return;
    const txt = b.firstElementChild.textContent.trim();
    if (!/json/i.test(ct) && !/^[[{]/.test(txt)) return;
    let data;
    try { data = JSON.parse(txt); } catch { return; }
    DD.injectCss(DD.jsonCss + `body{background:#1e1e1e;margin:0;font-family:system-ui}.ddj-bar{position:sticky;top:0;background:#252526;padding:6px 10px;display:flex;gap:6px;align-items:center;border-bottom:1px solid #333;z-index:5}
.ddj-bar button,.ddj-bar input{background:#3a3d41;color:#ddd;border:1px solid #555;border-radius:4px;padding:3px 8px;font:12px system-ui}.ddj-bar b{color:#4fc3f7;margin-right:8px}
.ddj-body{padding:10px 14px}.ddj-raw{color:#d4d4d4;font:12px ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-all}`);
    const tree = h('div', { class: 'ddj-body' });
    const raw = h('pre', { class: 'ddj-raw ddj-body', style: { display: 'none' } }, JSON.stringify(data, null, 2));
    const draw = (open) => DD.jsonTree(tree, data, { open });
    draw(2);
    const q = h('input', { placeholder: 'cari key/value…', oninput: () => {
      const s = q.value.toLowerCase();
      draw(s ? 99 : 2);
      if (s) tree.querySelectorAll('.jt-row').forEach((r) => { if (!r.querySelector('.jt-head') && !r.textContent.toLowerCase().includes(s)) r.style.display = 'none'; });
    } });
    const bar = h('div', { class: 'ddj-bar' }, h('b', {}, 'Frasydi Desk JSON'),
      h('button', { onclick: () => draw(99) }, 'Expand'), h('button', { onclick: () => draw(0) }, 'Collapse'),
      h('button', { onclick: () => { const r = raw.style.display === 'none'; raw.style.display = r ? '' : 'none'; tree.style.display = r ? 'none' : ''; } }, 'Raw/Tree'),
      h('button', { onclick: () => DD.copy(JSON.stringify(data, null, 2)) }, 'Copy'), q);
    b.textContent = '';
    b.append(bar, tree, raw);
  }

  /* ---------- Sticky web ---------- */
  let host = null, shadow = null, notes = [], notesKey = '';
  const pageKey = () => 'sticky:' + location.origin + location.pathname;
  const COLORS = ['#fff59d', '#ffcc80', '#a5d6a7', '#90caf9', '#f48fb1'];
  async function loadNotes() {
    const k = pageKey();
    if (k === notesKey && host) return;
    notesKey = k;
    const r = await chrome.storage.local.get(k).catch(() => ({}));
    notes = r[k] || [];
    renderNotes();
  }
  let saveT;
  const saveNotes = () => {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { notes.length ? chrome.storage.local.set({ [pageKey()]: notes }) : chrome.storage.local.remove(pageKey()); } catch {}
    }, 300);
  };
  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.id = 'devdesk-sticky-host';
    host.style.cssText = 'all:initial;position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647';
    shadow = host.attachShadow({ mode: 'closed' });
    shadow.append(h('style', {}, `.n{position:absolute;min-width:160px;box-shadow:0 4px 14px #0005;border-radius:4px;font:13px system-ui;color:#222;display:flex;flex-direction:column}
.hd{cursor:move;display:flex;justify-content:space-between;padding:3px 6px;background:#0002;user-select:none;font-size:11px}
.hd span{cursor:pointer;padding:0 3px}textarea{flex:1;border:0;background:transparent;resize:both;min-height:70px;min-width:160px;padding:6px;font:13px system-ui;outline:none;color:#222}`));
    document.documentElement.append(host);
  }
  function renderNotes() {
    if (!notes.length && !host) return;
    ensureHost();
    shadow.querySelectorAll('.n').forEach((n) => n.remove());
    for (const n of notes) {
      const ta = h('textarea', { placeholder: 'Catatan…', oninput: () => { n.text = ta.value; saveNotes(); }, onmouseup: () => { n.w = ta.offsetWidth; n.hgt = ta.offsetHeight; saveNotes(); } });
      ta.value = n.text || '';
      if (n.w) { ta.style.width = n.w + 'px'; ta.style.height = n.hgt + 'px'; }
      const el = h('div', { class: 'n', style: { left: n.x + 'px', top: n.y + 'px', background: n.color } },
        h('div', { class: 'hd', onpointerdown: (e) => {
          if (e.target.tagName === 'SPAN') return;
          const ox = e.pageX - n.x, oy = e.pageY - n.y;
          const mv = (m) => { n.x = Math.max(0, m.pageX - ox); n.y = Math.max(0, m.pageY - oy); el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; };
          const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); saveNotes(); };
          addEventListener('pointermove', mv); addEventListener('pointerup', up);
        } }, h('span', { title: 'ganti warna', onclick: () => { n.color = COLORS[(COLORS.indexOf(n.color) + 1) % COLORS.length]; el.style.background = n.color; saveNotes(); } }, '● Frasydi Desk'),
          h('span', { title: 'hapus', onclick: () => { notes = notes.filter((x) => x !== n); el.remove(); saveNotes(); } }, '\u00D7')), ta);
      shadow.append(el);
    }
  }
  function addNote() {
    notesKey = pageKey();
    notes.push({ id: DD.uid(), text: '', color: COLORS[notes.length % COLORS.length], x: scrollX + 80 + notes.length * 20, y: scrollY + 80 + notes.length * 20, ts: Date.now(), title: document.title });
    renderNotes();
    saveNotes();
    const tas = shadow.querySelectorAll('textarea');
    tas[tas.length - 1].focus();
  }

  /* ---------- DOM snapshots + mutation tracker ---------- */
  const SKIP = new Set(['script', 'style', 'noscript', 'link', 'meta', 'template']);
  function ser(n, budget) {
    if (budget.n <= 0) return null;
    if (n.nodeType === 3) { const t = n.textContent.trim().replace(/\s+/g, ' '); return t ? { x: t.slice(0, 200) } : null; }
    if (n.nodeType !== 1 || n.id === 'devdesk-sticky-host') return null;
    const tag = n.tagName.toLowerCase();
    if (SKIP.has(tag)) return null;
    budget.n--;
    const a = {};
    for (const at of n.attributes) a[at.name] = at.value.length > 200 ? at.value.slice(0, 200) + '…' : at.value;
    if ('value' in n && /^(input|select|textarea)$/.test(tag) && n.type !== 'password') a['(value)'] = String(n.value).slice(0, 100);
    if (n.checked) a['(checked)'] = 'true';
    const c = [];
    for (const ch of n.childNodes) { const s = ser(ch, budget); if (s) c.push(s); }
    return { t: tag, a, c };
  }
  const cssPath = (el) => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && parts.length < 5; e = e.parentElement) {
      if (e.id) { parts.unshift(e.tagName.toLowerCase() + '#' + e.id); break; }
      let s = e.tagName.toLowerCase();
      const cl = (e.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).slice(0, 2);
      if (cl.length) s += '.' + cl.join('.');
      parts.unshift(s);
    }
    return parts.join(' > ');
  };
  const desc = (n) => (n.nodeType === 1 ? '<' + n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + '>' : '#text');

  let mo = null, mlog = [];
  const addLog = (e) => { mlog.push({ ts: Date.now(), ...e }); if (mlog.length > 4000) mlog.splice(0, 500); };
  const interactionLog = (ev) => { if (mo) addLog({ type: 'interaction', sel: ev.type + ' ' + cssPath(ev.target && ev.target.nodeType === 1 ? ev.target : null) }); };
  function trackStart() {
    if (mo) return;
    mlog = [];
    mo = new MutationObserver((recs) => {
      for (const r of recs) {
        if (host && (r.target === host || host.contains(r.target))) continue;
        const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        if (!el) continue;
        if (r.type === 'attributes') {
          const nv = el.getAttribute(r.attributeName);
          if (r.attributeName === 'class') {
            const o = new Set((r.oldValue || '').split(/\s+/).filter(Boolean)), n = new Set((nv || '').split(/\s+/).filter(Boolean));
            const add = [...n].filter((c) => !o.has(c)), rem = [...o].filter((c) => !n.has(c));
            if (add.length || rem.length) addLog({ type: 'class', sel: cssPath(el), add, rem });
          } else addLog({ type: 'attr', sel: cssPath(el), name: r.attributeName, old: r.oldValue, new: nv });
        } else if (r.type === 'characterData') {
          addLog({ type: 'text', sel: cssPath(el), old: (r.oldValue || '').slice(0, 120), new: (r.target.textContent || '').slice(0, 120) });
        } else {
          if (r.addedNodes.length) addLog({ type: 'added', sel: cssPath(el), nodes: [...r.addedNodes].slice(0, 5).map(desc), count: r.addedNodes.length });
          if (r.removedNodes.length) addLog({ type: 'removed', sel: cssPath(el), nodes: [...r.removedNodes].slice(0, 5).map(desc), count: r.removedNodes.length });
        }
      }
    });
    mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true, characterDataOldValue: true });
    ['click', 'change', 'submit'].forEach((e) => addEventListener(e, interactionLog, true));
  }
  function trackStop() {
    if (mo) mo.disconnect();
    mo = null;
    ['click', 'change', 'submit'].forEach((e) => removeEventListener(e, interactionLog, true));
  }

  /* ---------- recorder ---------- */
  let recOn = false;
  const uniq = (s) => { try { return document.querySelectorAll(s).length === 1; } catch { return false; } };
  const esc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : s);
  function selectorOf(el) {
    for (const a of ['data-testid', 'data-test', 'data-cy', 'data-qa']) {
      const v = el.getAttribute(a);
      if (v && uniq(`[${a}="${v}"]`)) return `[${a}="${v}"]`;
    }
    if (el.id && !/\d{4,}|^[0-9a-f-]{20,}$/i.test(el.id) && uniq('#' + esc(el.id))) return '#' + esc(el.id);
    const name = el.getAttribute('name');
    const tag = el.tagName.toLowerCase();
    if (name && uniq(`${tag}[name="${name}"]`)) return `${tag}[name="${name}"]`;
    const al = el.getAttribute('aria-label');
    if (al && uniq(`${tag}[aria-label="${al}"]`)) return `${tag}[aria-label="${al}"]`;
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
      let s = e.tagName.toLowerCase();
      if (e.id && uniq('#' + esc(e.id))) { parts.unshift('#' + esc(e.id)); break; }
      const sib = e.parentElement ? [...e.parentElement.children].filter((c) => c.tagName === e.tagName) : [];
      if (sib.length > 1) s += `:nth-of-type(${sib.indexOf(e) + 1})`;
      parts.unshift(s);
      if (uniq(parts.join(' > '))) break;
    }
    return parts.join(' > ');
  }
  const inHost = (ev) => host && ev.composedPath && ev.composedPath().includes(host);
  const labelOf = (el) => (el.innerText || el.value || el.placeholder || el.getAttribute('aria-label') || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 50);
  const step = (type, el, extra = {}) => send({ t: 'rec:step', step: { type, selector: selectorOf(el), tag: el.tagName.toLowerCase(), text: labelOf(el), url: location.href, ts: Date.now(), ...extra } });
  const TEXTY = /^(text|search|email|url|tel|password|number|)$/;
  const rClick = (ev) => {
    if (!recOn || inHost(ev) || !ev.isTrusted) return;
    const el = ev.target.closest && ev.target.closest('a,button,input,select,textarea,label,summary,[role=button],[role=link],[role=tab],[onclick]') || ev.target;
    if (el.nodeType !== 1 || (el.tagName === 'SELECT') || (el.tagName === 'TEXTAREA') || (el.tagName === 'INPUT' && TEXTY.test(el.type))) return;
    if (el.tagName === 'INPUT' && /checkbox|radio/.test(el.type)) return; // handled by change
    step('click', el);
  };
  const timers = new WeakMap();
  const rInput = (ev) => {
    if (!recOn || inHost(ev) || !ev.isTrusted) return;
    const el = ev.target;
    if (!/^(INPUT|TEXTAREA)$/.test(el.tagName) || /checkbox|radio|file/.test(el.type)) return;
    clearTimeout(timers.get(el));
    timers.set(el, setTimeout(() => step('input', el, { value: el.type === 'password' ? '[REDACTED]' : el.value }), 500));
  };
  const rChange = (ev) => {
    if (!recOn || inHost(ev) || !ev.isTrusted) return;
    const el = ev.target;
    if (el.tagName === 'SELECT') step('change', el, { value: el.value });
    else if (el.tagName === 'INPUT' && /checkbox|radio/.test(el.type)) step('change', el, { value: el.value, checked: el.checked });
  };
  const rKey = (ev) => {
    if (!recOn || inHost(ev) || !ev.isTrusted || ev.key !== 'Enter') return;
    const el = ev.target;
    clearTimeout(timers.get(el));
    if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && !/checkbox|radio|file/.test(el.type)) step('input', el, { value: el.type === 'password' ? '[REDACTED]' : el.value });
    step('key', el, { value: 'Enter' });
  };
  function startRec() {
    if (recOn) return;
    recOn = true;
    addEventListener('click', rClick, true); addEventListener('input', rInput, true);
    addEventListener('change', rChange, true); addEventListener('keydown', rKey, true);
  }
  function stopRec() {
    recOn = false;
    removeEventListener('click', rClick, true); removeEventListener('input', rInput, true);
    removeEventListener('change', rChange, true); removeEventListener('keydown', rKey, true);
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, ms) => { const t = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t > ms) return null; await sleep(100); } };
  function setVal(el, v) {
    const proto = Object.getPrototypeOf(el);
    const d = Object.getOwnPropertyDescriptor(proto, 'value');
    if (d && d.set) d.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  async function replayStep(s) {
    let el = null;
    try { el = await waitFor(() => document.querySelector(s.selector), 6000); } catch { return { ok: false, error: 'selector tidak valid: ' + s.selector }; }
    if (!el) return { ok: false, error: 'elemen tidak ditemukan: ' + s.selector };
    el.scrollIntoView({ block: 'center' });
    const old = el.style.outline;
    el.style.outline = '3px solid #e53935';
    await sleep(250);
    try {
      if (s.type === 'click') el.click();
      else if (s.type === 'input') { el.focus(); if (s.value !== '[REDACTED]') setVal(el, s.value); }
      else if (s.type === 'change') {
        if (/checkbox|radio/.test(el.type)) { if (el.checked !== !!s.checked) el.click(); } else setVal(el, s.value);
      } else if (s.type === 'key') {
        for (const t of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(t, { key: s.value || 'Enter', code: s.value || 'Enter', bubbles: true }));
        if (el.form && el.tagName === 'INPUT' && (s.value || 'Enter') === 'Enter') { try { el.form.requestSubmit(); } catch {} }
      }
    } catch (e) { return { ok: false, error: String(e) }; }
    await sleep(150);
    el.style.outline = old;
    return { ok: true };
  }

  /* ---------- security scan ---------- */
  function scan() {
    const abs = (u) => { try { return new URL(u, location.href).href; } catch { return u; } };
    const q = (s) => [...document.querySelectorAll(s)];
    const metaCsp = q('meta[http-equiv]').filter((m) => /content-security-policy/i.test(m.httpEquiv)).map((m) => m.content);
    return {
      url: location.href, https: location.protocol === 'https:',
      scripts: q('script').map((s) => ({ src: s.src ? abs(s.getAttribute('src')) : '', inline: !s.src, integrity: s.integrity || '', crossorigin: s.crossOrigin || '', type: s.type || '', len: s.src ? 0 : s.textContent.length })),
      styles: q('link[rel~=stylesheet]').map((l) => ({ href: abs(l.getAttribute('href')), integrity: l.integrity || '' })),
      images: q('img[src]').map((e) => abs(e.getAttribute('src'))).filter((u) => /^http:/.test(u)),
      media: q('video[src],audio[src],source[src],embed[src],object[data]').map((e) => abs(e.getAttribute('src') || e.getAttribute('data'))),
      iframes: q('iframe').map((f) => ({ src: abs(f.getAttribute('src') || ''), sandbox: f.hasAttribute('sandbox') })),
      forms: q('form').map((f) => ({ action: abs(f.getAttribute('action') || location.href), method: (f.method || 'get').toLowerCase(), password: !!f.querySelector('input[type=password]') })),
      blankNoRel: q('a[target=_blank]').filter((a) => !/noopener|noreferrer/.test(a.rel)).length,
      inlineHandlers: q('[onclick],[onload],[onerror],[onmouseover],[onsubmit]').length,
      metaCsp, jsCookies: document.cookie ? document.cookie.split(';').map((c) => c.split('=')[0].trim()) : [],
    };
  }

  /* ---------- commands from dashboard / popup ---------- */
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    (async () => {
      switch (m.t) {
        case 'ping': return { ok: true, url: location.href, title: document.title };
        case 'stack': return await askMain('detect');
        case 'globals': return await askMain('globals');
        case 'readState': return await askMain('readState');
        case 'peek': return await askMain('peek', m.path);
        case 'watch': {
          await chrome.storage.local.set({ ['watch:' + location.origin]: m.paths });
          window.postMessage({ __dd: 1, from: 'content', t: 'watch', d: m.paths }, '*');
          return { ok: true };
        }
        case 'domSnap': return { url: location.href, title: document.title, tree: ser(document.documentElement, { n: 15000 }) };
        case 'track:start': trackStart(); return { ok: true };
        case 'track:stop': trackStop(); return { ok: true };
        case 'track:get': return { on: !!mo, log: mlog };
        case 'track:clear': mlog = []; return { ok: true };
        case 'track:mark': addLog({ type: 'interaction', sel: 'mark: ' + (m.label || 'manual') }); return { ok: true };
        case 'rec:on': startRec(); return { ok: true };
        case 'rec:off': stopRec(); return { ok: true };
        case 'replayStep': return await replayStep(m.step);
        case 'scan': return scan();
        case 'sticky:add': addNote(); return { ok: true };
        case 'sticky:refresh': notesKey = ''; await loadNotes(); return { ok: true };
        case 'sticky:count': return { n: notes.length };
      }
      return null;
    })().then(reply);
    return true;
  });
})();

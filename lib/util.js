/* DevDesk shared helpers (isolated world + extension pages) */
(function (g) {
  const DD = {};

  DD.h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) {
      if (c == null || c === false) continue;
      e.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return e;
  };
  const h = DD.h;

  DD.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  DD.fmtBytes = (n) => {
    if (n == null || isNaN(n)) return '-';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  };
  DD.fmtMs = (n) => (n == null || isNaN(n) ? '-' : n < 1000 ? Math.round(n) + ' ms' : (n / 1000).toFixed(2) + ' s');
  DD.fmtTime = (ts) => new Date(ts).toLocaleTimeString();
  DD.fmtDate = (ts) => new Date(ts).toLocaleString();
  DD.tryJSON = (t) => {
    if (t == null) return undefined;
    try { return JSON.parse(t); } catch { return undefined; }
  };
  DD.typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
  DD.pretty = (v) => { try { return JSON.stringify(v, null, 2); } catch { return String(v); } };
  DD.download = (name, text, type = 'application/json') => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  DD.copy = (text) => navigator.clipboard.writeText(text).catch(() => {});

  /* ---------- endpoint normalisation ---------- */
  DD.endpointPath = (u) => {
    try {
      const x = new URL(u);
      const segs = x.pathname.split('/').map((s) => {
        if (!s) return s;
        if (/^\d+$/.test(s)) return '{id}';
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return '{uuid}';
        if (/^[0-9a-f]{16,}$/i.test(s)) return '{hash}';
        if (s.length >= 20 && /\d/.test(s) && /[a-z]/i.test(s)) return '{token}';
        return s;
      });
      return { origin: x.origin, host: x.host, path: segs.join('/') || '/' };
    } catch { return { origin: '', host: '', path: u }; }
  };
  DD.endpointKey = (method, url) => {
    const p = DD.endpointPath(url);
    return method + ' ' + p.host + p.path;
  };

  /* ---------- schema inference ---------- */
  DD.infer = (v, depth = 0) => {
    const t = DD.typeOf(v);
    if (t === 'object') {
      const props = {};
      if (depth < 8) for (const k of Object.keys(v)) props[k] = { ...DD.infer(v[k], depth + 1), req: 1 };
      return { types: ['object'], props, n: 1 };
    }
    if (t === 'array') {
      let items = null;
      for (const x of v.slice(0, 20)) {
        const s = DD.infer(x, depth + 1);
        items = items ? DD.mergeSchema(items, s) : s;
      }
      return { types: ['array'], items, n: 1 };
    }
    return { types: [t], n: 1 };
  };
  DD.mergeSchema = (a, b) => {
    if (!a) return b;
    if (!b) return a;
    const r = { types: [...new Set([...a.types, ...b.types])], n: a.n + b.n };
    if (a.props || b.props) {
      r.props = {};
      const keys = new Set([...Object.keys(a.props || {}), ...Object.keys(b.props || {})]);
      for (const k of keys) {
        const pa = a.props && a.props[k], pb = b.props && b.props[k];
        const m = DD.mergeSchema(pa, pb);
        m.req = pa && pb && pa.req && pb.req ? 1 : 0;
        r.props[k] = m;
      }
    }
    if (a.items || b.items) r.items = DD.mergeSchema(a.items, b.items);
    return r;
  };
  DD.toJsonSchema = (s) => {
    if (!s) return {};
    const out = { type: s.types.length === 1 ? s.types[0] : s.types };
    if (s.props) {
      out.properties = {};
      const req = [];
      for (const [k, v] of Object.entries(s.props)) {
        out.properties[k] = DD.toJsonSchema(v);
        if (v.req) req.push(k);
      }
      if (req.length) out.required = req;
    }
    if (s.items) out.items = DD.toJsonSchema(s.items);
    return out;
  };
  // flatten schema to rows: path, types, required
  DD.schemaRows = (s, prefix = '', rows = []) => {
    if (!s) return rows;
    if (s.props) for (const [k, v] of Object.entries(s.props)) {
      const p = prefix ? prefix + '.' + k : k;
      rows.push({ path: p, types: v.types.join(' | '), required: !!v.req });
      DD.schemaRows(v, p, rows);
    }
    if (s.items) {
      const p = prefix + '[]';
      if (s.items.props) DD.schemaRows(s.items, p, rows);
    }
    return rows;
  };

  /* ---------- deep JSON diff ---------- */
  const ISO = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
  const isTs = (v) => (typeof v === 'string' && ISO.test(v)) || (typeof v === 'number' && ((v > 1e9 && v < 1e10) || (v > 1e12 && v < 1e13)));
  DD.DEFAULT_IGNORE = 'timestamp|time$|^ts$|_at$|At$|^date|requestId|request_id|nonce|^etag$|traceId|trace_id|elapsed|duration|uptime';
  DD.diff = (a, b, o = {}) => {
    const out = [];
    const ign = (o.ignore || '').split(/[,\n]+|\|/).map((s) => s.trim()).filter(Boolean);
    let re = null;
    try { re = ign.length ? new RegExp(ign.join('|'), 'i') : null; } catch { re = null; }
    const skip = (k) => re && re.test(k);
    const walk = (x, y, p) => {
      const tx = DD.typeOf(x), ty = DD.typeOf(y);
      if (tx !== ty) { out.push({ path: p || '$', kind: 'type', before: x, after: y }); return; }
      if (tx === 'object') {
        const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
        for (const k of keys) {
          if (skip(k)) continue;
          const q = p ? p + '.' + k : k;
          if (!(k in x)) out.push({ path: q, kind: 'added', after: y[k] });
          else if (!(k in y)) out.push({ path: q, kind: 'removed', before: x[k] });
          else walk(x[k], y[k], q);
        }
        return;
      }
      if (tx === 'array') {
        if (o.structureOnly) {
          if (x.length && y.length) walk(x[0], y[0], p + '[]');
          else if (x.length !== y.length) out.push({ path: p + '[]', kind: x.length ? 'removed' : 'added' });
          return;
        }
        const n = Math.max(x.length, y.length);
        for (let i = 0; i < n; i++) {
          const q = `${p}[${i}]`;
          if (i >= x.length) out.push({ path: q, kind: 'added', after: y[i] });
          else if (i >= y.length) out.push({ path: q, kind: 'removed', before: x[i] });
          else walk(x[i], y[i], q);
        }
        return;
      }
      if (!o.structureOnly && x !== y) {
        if (o.ignoreTimestamps && isTs(x) && isTs(y)) return;
        out.push({ path: p || '$', kind: 'changed', before: x, after: y });
      }
    };
    walk(a, b, '');
    return out;
  };
  DD.fmtVal = (v) => {
    if (v === undefined) return '';
    const s = typeof v === 'string' ? JSON.stringify(v) : DD.pretty(v);
    return s && s.length > 160 ? s.slice(0, 160) + '…' : s;
  };
  DD.renderDiff = (list) => {
    if (!list.length) return h('div', { class: 'ok-box' }, 'Tidak ada perbedaan.');
    return h('div', { class: 'difflist' }, list.map((d) => h('div', { class: 'diff ' + d.kind },
      h('span', { class: 'tag' }, { added: '+ ditambah', removed: '− dihapus', changed: '~ berubah', type: 'tipe berubah' }[d.kind]),
      h('code', { class: 'path' }, d.path),
      d.kind === 'added' ? h('span', { class: 'val after' }, DD.fmtVal(d.after)) :
        d.kind === 'removed' ? h('span', { class: 'val before' }, DD.fmtVal(d.before)) :
          [h('span', { class: 'val before' }, DD.fmtVal(d.before)), h('span', { class: 'arrow' }, '→'), h('span', { class: 'val after' }, DD.fmtVal(d.after))])));
  };

  /* ---------- DOM tree diff ---------- */
  const elKey = (n, counts) => {
    const id = n.a && n.a.id;
    if (id) return '#' + id;
    counts[n.t] = (counts[n.t] || 0) + 1;
    return n.t + '[' + counts[n.t] + ']';
  };
  const textOf = (n) => (n.c || []).filter((c) => c.x != null).map((c) => c.x).join(' ');
  const count = (n) => (n.x != null ? 0 : 1 + (n.c || []).reduce((s, c) => s + count(c), 0));
  const label = (n) => n.t + (n.a && n.a.id ? '#' + n.a.id : '') + (n.a && n.a.class ? '.' + n.a.class.trim().split(/\s+/).slice(0, 2).join('.') : '');
  DD.domDiff = (a, b) => {
    const out = [];
    const walk = (x, y, path) => {
      const ax = x.a || {}, ay = y.a || {};
      for (const k of new Set([...Object.keys(ax), ...Object.keys(ay)])) {
        if (ax[k] === ay[k]) continue;
        if (k === 'class') {
          const cx = new Set((ax.class || '').split(/\s+/).filter(Boolean)), cy = new Set((ay.class || '').split(/\s+/).filter(Boolean));
          const add = [...cy].filter((c) => !cx.has(c)), rem = [...cx].filter((c) => !cy.has(c));
          if (add.length || rem.length) out.push({ kind: 'class', path, add, rem });
        } else out.push({ kind: 'attr', path, name: k, before: ax[k], after: ay[k] });
      }
      const tx = textOf(x), ty = textOf(y);
      if (tx !== ty) out.push({ kind: 'text', path, before: tx, after: ty });
      const mk = (n) => { const m = new Map(), c = {}; for (const ch of (n.c || [])) if (ch.x == null) m.set(elKey(ch, c), ch); return m; };
      const mx = mk(x), my = mk(y);
      for (const [k, ch] of mx) {
        if (!my.has(k)) out.push({ kind: 'removed', path: path + ' > ' + label(ch), nodes: count(ch), html: label(ch) });
        else walk(ch, my.get(k), path + ' > ' + label(ch));
      }
      for (const [k, ch] of my) if (!mx.has(k)) out.push({ kind: 'added', path: path + ' > ' + label(ch), nodes: count(ch), html: label(ch) });
    };
    walk(a, b, label(a));
    return out;
  };

  /* ---------- JSON tree viewer ---------- */
  DD.jsonCss = `
.jt{font:12px/1.55 ui-monospace,Consolas,monospace;color:#d4d4d4}
.jt-row{margin-left:14px}.jt>.jt-row{margin-left:0}
.jt-head{cursor:pointer;white-space:nowrap}.jt-head:hover{background:rgba(255,255,255,.07)}
.jt-tog{display:inline-block;width:12px;color:#888}.jt-key{color:#9cdcfe}.jt-sum{color:#888}
.jt-str{color:#ce9178;word-break:break-all;white-space:pre-wrap}.jt-str a{color:#6cb6ff}
.jt-num{color:#b5cea8}.jt-bool{color:#569cd6}.jt-null{color:#c586c0}
.jt-leaf{padding-left:12px}.jt-more{color:#888;font-style:italic;padding-left:12px}`;
  DD.injectCss = (css, doc = document) => {
    const s = doc.createElement('style');
    s.textContent = css;
    (doc.head || doc.documentElement).append(s);
    return s;
  };
  DD.jsonTree = (root, value, opts = {}) => {
    root.textContent = '';
    root.classList.add('jt');
    const openDepth = opts.open ?? 2;
    const build = (v, key, depth) => {
      const t = DD.typeOf(v);
      const row = h('div', { class: 'jt-row' });
      if (t === 'object' || t === 'array') {
        const keys = t === 'array' ? v.map((_, i) => i) : Object.keys(v);
        const open = depth < openDepth;
        const tog = h('span', { class: 'jt-tog' }, open ? '▾' : '▸');
        const head = h('div', { class: 'jt-head' }, tog,
          key != null ? h('span', { class: 'jt-key' }, key + ': ') : '',
          h('span', { class: 'jt-sum' }, t === 'array' ? `Array(${keys.length})` : `{${keys.length}}`));
        const body = h('div', { class: 'jt-body' });
        let built = false;
        const fill = () => {
          if (built) return;
          built = true;
          keys.slice(0, 500).forEach((k) => body.append(build(v[k], k, depth + 1)));
          if (keys.length > 500) body.append(h('div', { class: 'jt-more' }, `… ${keys.length - 500} item lagi`));
        };
        if (open) fill();
        body.style.display = open ? '' : 'none';
        head.onclick = () => {
          const show = body.style.display === 'none';
          if (show) fill();
          body.style.display = show ? '' : 'none';
          tog.textContent = show ? '▾' : '▸';
        };
        row.append(head, body);
      } else {
        const cls = t === 'string' ? 'jt-str' : t === 'number' ? 'jt-num' : t === 'boolean' ? 'jt-bool' : 'jt-null';
        let val;
        if (t === 'string') {
          val = h('span', { class: cls }, '"');
          if (/^https?:\/\/\S+$/.test(v)) val.append(h('a', { href: v, target: '_blank', rel: 'noopener noreferrer' }, v));
          else val.append(v);
          val.append('"');
        } else val = h('span', { class: cls }, String(v));
        row.append(h('div', { class: 'jt-leaf' }, key != null ? h('span', { class: 'jt-key' }, key + ': ') : '', val));
      }
      return row;
    };
    root.append(build(value, null, 0));
    return root;
  };

  g.DD = DD;
})(typeof globalThis !== 'undefined' ? globalThis : self);

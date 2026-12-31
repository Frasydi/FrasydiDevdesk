/* Page group: DOM History, Error History, State Monitor, Navigation Map, Security Audit, Stack Peek & Sticky */
(() => {
  const { h } = DD;
  const $ = App;
  const thead = (...c) => h('thead', {}, h('tr', {}, c.map((x) => h('th', {}, x))));
  const svgEl = (tag, attrs = {}, ...kids) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    kids.forEach((k) => e.append(k.nodeType ? k : document.createTextNode(k)));
    return e;
  };
  const noContent = (r) => r && r.__err && h('div', { class: 'warn-box' }, r.__err);
  const originOf = async () => { try { return new URL((await chrome.tabs.get($.tabId)).url).origin; } catch { return ''; } };

  /* ---------- DOM Version Control ---------- */
  const renderDomDiff = (list) => {
    if (!list.length) return h('div', { class: 'ok-box' }, 'Tidak ada perubahan DOM.');
    const cnt = (k) => list.filter((x) => x.kind === k).length;
    const out = h('div');
    let f = 'all';
    const body = h('div', { class: 'difflist' });
    const draw = () => {
      body.textContent = '';
      for (const d of list.filter((x) => f === 'all' || x.kind === f).slice(0, 600)) {
        const cls = { added: 'added', removed: 'removed', attr: 'changed', class: 'changed', text: 'type' }[d.kind];
        body.append(h('div', { class: 'diff ' + cls }, h('span', { class: 'tag' }, { added: '+ node ditambah', removed: '− node dihapus', attr: '~ atribut', class: '~ class', text: 'Aa teks' }[d.kind]), h('code', { class: 'path' }, d.path),
          d.kind === 'added' || d.kind === 'removed' ? h('span', { class: 'val' }, d.nodes + ' node') : '',
          d.kind === 'attr' ? [h('b', {}, d.name), h('span', { class: 'val before' }, d.before ?? '∅'), '→', h('span', { class: 'val after' }, d.after ?? '∅')] : '',
          d.kind === 'class' ? [d.add.map((c) => h('span', { class: 'badge ok' }, '+' + c)), d.rem.map((c) => h('span', { class: 'badge bad' }, '−' + c))] : '',
          d.kind === 'text' ? [h('span', { class: 'val before' }, (d.before || '').slice(0, 80)), '→', h('span', { class: 'val after' }, (d.after || '').slice(0, 80))] : ''));
      }
    };
    out.append(h('div', { class: 'chips', style: { margin: '6px 0' } }, [['all', 'Semua ' + list.length], ['added', cnt('added') + ' ditambah'], ['removed', cnt('removed') + ' dihapus'], ['attr', cnt('attr') + ' atribut'], ['class', cnt('class') + ' class'], ['text', cnt('text') + ' teks']].map(([k, t]) => h('button', { class: 'sm', onclick: () => { f = k; draw(); } }, t))), body);
    draw();
    return out;
  };

  $.view('dom', 'DOM Version Control', 'Page', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Snapshot DOM, bandingkan perubahan, track node yang berubah, deteksi elemen terhapus, dan lihat perubahan atribut/class setelah interaksi.'));
    const ping = await $.tabMsg({ t: 'ping' });
    if (noContent(ping)) { el.append(noContent(ping)); return; }
    let snaps = await $.store.get('domsnaps', []);
    const nameI = h('input', { placeholder: 'nama snapshot (mis. sebelum klik Login)' });
    const A = h('select'), B = h('select');
    const fill = () => {
      const opts = (live) => [...(live ? [h('option', { value: 'live' }, 'DOM saat ini')] : []), ...snaps.slice().reverse().map((s) => h('option', { value: s.id }, `${s.name} · ${DD.fmtTime(s.ts)}`))];
      A.textContent = ''; B.textContent = ''; A.append(...opts(false)); B.append(...opts(true));
    };
    fill();
    const out = h('div');
    el.append(h('div', { class: 'bar' }, nameI, h('button', { class: 'primary', onclick: async () => {
      const r = await $.tabMsg({ t: 'domSnap' });
      if (!r || !r.tree) return $.toast('Gagal snapshot');
      snaps.push({ id: DD.uid(), name: nameI.value || 'Snapshot ' + (snaps.length + 1), ts: Date.now(), url: r.url, tree: r.tree });
      await $.store.set('domsnaps', snaps.slice(-30));
      snaps = snaps.slice(-30); nameI.value = ''; fill(); $.toast('Snapshot DOM tersimpan');
    } }, 'Snapshot DOM'), h('button', { class: 'danger sm', onclick: async () => { snaps = []; await $.store.set('domsnaps', []); fill(); } }, 'Hapus semua')),
      h('div', { class: 'bar' }, 'Bandingkan A:', A, 'dengan B:', B, h('button', { onclick: async () => {
        const get = async (v) => (v === 'live' ? (await $.tabMsg({ t: 'domSnap' })).tree : (snaps.find((s) => s.id === v) || {}).tree);
        const [a, b] = [await get(A.value), await get(B.value)];
        out.textContent = '';
        if (!a || !b) return out.append(h('div', { class: 'warn-box' }, 'Pilih dua snapshot.'));
        out.append(renderDomDiff(DD.domDiff(a, b)));
      } }, 'Bandingkan')), out);

    el.append(h('h3', {}, 'Pelacak mutasi (setelah interaksi)'));
    const trk = h('div');
    const logEl = h('div');
    const draw = async () => {
      const r = await $.tabMsg({ t: 'track:get' });
      if (r.__err) return;
      trk.textContent = '';
      trk.append(h('div', { class: 'bar' }, h('span', { class: 'pill' + (r.on ? ' on' : '') }, r.on ? 'merekam mutasi' : 'berhenti'),
        h('button', { onclick: async () => { await $.tabMsg({ t: r.on ? 'track:stop' : 'track:start' }); draw(); } }, r.on ? 'Stop' : 'Mulai track'),
        h('button', { onclick: async () => { await $.tabMsg({ t: 'track:mark', label: prompt('Label penanda:', 'langkah') || 'mark' }); draw(); } }, 'Penanda'),
        h('button', { onclick: async () => { await $.tabMsg({ t: 'track:clear' }); draw(); } }, 'Bersihkan'), h('span', { class: 'muted' }, r.log.length + ' event')));
      logEl.textContent = '';
      const removed = r.log.filter((x) => x.type === 'removed');
      if (removed.length) logEl.append(h('div', { class: 'warn-box' }, `${removed.length} penghapusan node terdeteksi. Contoh: `, removed.slice(-3).map((x) => x.nodes.join(', ') + ' dari ' + x.sel).join(' | ')));
      let group = null;
      for (const e of r.log.slice(-400)) {
        if (e.type === 'interaction' || !group) { group = h('div', { class: 'card' }, h('b', {}, e.type === 'interaction' ? '' + e.sel : '(sebelum interaksi)'), h('span', { class: 'muted', style: { marginLeft: '8px' } }, DD.fmtTime(e.ts))); logEl.append(group); if (e.type === 'interaction') continue; }
        const row = h('div', { class: 'diff ' + ({ added: 'added', removed: 'removed' }[e.type] || 'changed') }, h('span', { class: 'tag' }, e.type), h('code', { class: 'path' }, e.sel),
          e.type === 'attr' ? [h('b', {}, e.name), h('span', { class: 'val before' }, e.old ?? '∅'), '→', h('span', { class: 'val after' }, e.new ?? '∅')] : '',
          e.type === 'class' ? [e.add.map((c) => h('span', { class: 'badge ok' }, '+' + c)), e.rem.map((c) => h('span', { class: 'badge bad' }, '−' + c))] : '',
          e.type === 'text' ? [h('span', { class: 'val before' }, e.old), '→', h('span', { class: 'val after' }, e.new)] : '',
          e.nodes ? h('span', { class: 'val' }, e.nodes.join(' ') + (e.count > e.nodes.length ? ' …+' + (e.count - e.nodes.length) : '')) : '');
        group.append(row);
      }
    };
    el.append(trk, logEl);
    await draw();
    $.poll(draw, 2500);
  });

  /* ---------- Error history ---------- */
  $.view('errors', 'Riwayat Error & Warning', 'Page', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Console error/warning, exception, unhandled rejection, resource gagal & log browser disimpan lintas navigasi (tanpa perlu debugger).'));
    let data = [], fUrl = '', fLvl = 'all', fTxt = '', onlyTab = false;
    const open = new Set();
    const u = h('input', { placeholder: 'filter URL halaman…', oninput: () => { fUrl = u.value.toLowerCase(); draw(); } });
    const t = h('input', { placeholder: 'cari pesan…', oninput: () => { fTxt = t.value.toLowerCase(); draw(); } });
    const l = h('select', { onchange: () => { fLvl = l.value; draw(); } }, ['all', 'error', 'warn'].map((x) => h('option', { value: x }, x)));
    const ot = h('input', { type: 'checkbox', onchange: () => { onlyTab = ot.checked; draw(); } });
    el.append(h('div', { class: 'bar' }, u, t, l, h('label', {}, ot, ' hanya tab target'), h('button', { class: 'danger', onclick: async () => { await $.msg({ t: 'clear', k: 'errors' }); load(); } }, 'Bersihkan'),
      h('button', { onclick: () => DD.download('devdesk-errors.json', JSON.stringify(data, null, 2)) }, 'Export')));
    const tl = h('div'), list = h('div');
    el.append(tl, list);
    const draw = () => {
      const rows = data.filter((e) => (fLvl === 'all' || e.level === fLvl) && (!onlyTab || e.tabId === $.tabId) && (!fUrl || (e.page || '').toLowerCase().includes(fUrl)) && (!fTxt || e.msg.toLowerCase().includes(fTxt)));
      tl.textContent = list.textContent = '';
      if (!rows.length) return list.append($.empty('Belum ada error. '));
      const t0 = rows[0].ts, t1 = rows[rows.length - 1].ts, N = 48, span = Math.max(1, t1 - t0);
      const b = Array.from({ length: N }, () => ({ e: 0, w: 0 }));
      rows.forEach((e) => { const i = Math.min(N - 1, Math.floor(((e.ts - t0) / span) * N)); b[i][e.level === 'warn' ? 'w' : 'e']++; });
      const mx = Math.max(...b.map((x) => x.e + x.w));
      tl.append(h('h3', {}, 'Timeline error'), h('div', { class: 'bars', title: `${DD.fmtDate(t0)} → ${DD.fmtDate(t1)}` }, b.map((x) => h('i', { class: x.e ? '' : 'w', style: { height: Math.max(x.e + x.w ? 4 : 0, ((x.e + x.w) / mx) * 62) + 'px' }, title: `${x.e} error, ${x.w} warning` }))), h('div', { class: 'muted small' }, `${DD.fmtDate(t0)} → ${DD.fmtDate(t1)}`));
      const g = new Map();
      rows.forEach((e) => (g.get(e.key) || g.set(e.key, []).get(e.key)).push(e));
      list.append(h('h3', {}, `${g.size} grup · ${rows.length} kejadian`));
      for (const [k, es] of [...g].sort((a, c) => c[1].length - a[1].length)) {
        const f = es[0], pages = [...new Set(es.map((e) => e.page))];
        const d = h('details', { open: open.has(k), ontoggle: () => (d.open ? open.add(k) : open.delete(k)), class: 'card' },
          h('summary', {}, h('span', { class: 'badge ' + (f.level === 'warn' ? 'warn' : 'bad') }, f.level), ' ', h('b', {}, '×' + es.length), ' ', h('span', { class: 'mono' }, f.msg.slice(0, 200)),
            h('span', { class: 'muted small', style: { marginLeft: '8px' } }, `${DD.fmtDate(f.ts)} → ${DD.fmtDate(es[es.length - 1].ts)} · ${pages.length} halaman`)),
          f.stack ? h('pre', { class: 'box' }, f.stack) : '', h('div', { class: 'muted small' }, 'Kind: ' + f.kind),
          h('table', {}, thead('Waktu', 'Halaman'), es.slice(-30).reverse().map((e) => h('tr', {}, h('td', {}, DD.fmtDate(e.ts)), h('td', { class: 'mono' }, e.page)))));
        list.append(d);
      }
    };
    const load = async () => { const d = await $.msg({ t: 'get', k: 'errors' }); if (Array.isArray(d) && (d.length !== data.length)) { data = d; draw(); } };
    data = (await $.msg({ t: 'get', k: 'errors' })) || [];
    draw();
    $.poll(load, 3000);
  });

  /* ---------- State monitor ---------- */
  $.view('state', 'State Monitor', 'Page', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Pantau variabel global yang Anda izinkan. Perubahan dideteksi (polling + setelah interaksi), dengan deep diff dan pemicu terakhir.'));
    const ping = await $.tabMsg({ t: 'ping' });
    if (noContent(ping)) { el.append(noContent(ping)); return; }
    const origin = await originOf();
    const saved = await $.store.get('watch:' + origin, []);
    const ta = h('textarea', { rows: 5, placeholder: 'satu path per baris, mis.\nstore.state\n__INITIAL_STATE__\nlocalStorage\nsessionStorage' });
    ta.value = saved.join('\n');
    const gl = h('div', { class: 'chips' });
    el.append(h('div', { class: 'card' }, h('b', {}, 'Variabel yang dipantau (allowlist) – ' + origin), ta,
      h('div', { class: 'bar' }, h('button', { class: 'primary', onclick: async () => {
        const paths = ta.value.split('\n').map((s) => s.trim()).filter(Boolean);
        await $.tabMsg({ t: 'watch', paths }); $.toast(paths.length + ' path dipantau');
      } }, 'Terapkan'), h('button', { onclick: async () => {
        const g = await $.tabMsg({ t: 'globals' });
        gl.textContent = '';
        (g || []).filter((x) => x.type !== 'function').forEach((x) => gl.append(h('span', { class: 'chip', style: { cursor: 'pointer' }, title: 'klik untuk tambah', onclick: () => { ta.value += (ta.value && !ta.value.endsWith('\n') ? '\n' : '') + x.name; } }, x.name + ' : ' + x.type)));
      } }, 'Temukan global variable'), h('button', { onclick: async () => {
        const s = await $.tabMsg({ t: 'readState' });
        if (!s || s.__err) return $.toast('Terapkan path dulu');
        const all = await $.store.get('statesnaps', []);
        all.push({ id: DD.uid(), ts: Date.now(), name: prompt('Nama snapshot state:', 'state ' + (all.length + 1)) || 'state', snap: s });
        await $.store.set('statesnaps', all.slice(-30)); $.open('state');
      } }, 'Snapshot state')), gl));
    const snaps = await $.store.get('statesnaps', []);
    if (snaps.length >= 1) {
      const A = h('select', {}, snaps.map((s, i) => h('option', { value: i }, s.name + ' · ' + DD.fmtTime(s.ts)))), B = h('select', {}, [h('option', { value: 'live' }, 'sekarang'), ...snaps.map((s, i) => h('option', { value: i }, s.name + ' · ' + DD.fmtTime(s.ts)))]);
      const o = h('div');
      el.append(h('div', { class: 'bar' }, 'Snapshot A:', A, 'vs B:', B, h('button', { onclick: async () => {
        const b = B.value === 'live' ? await $.tabMsg({ t: 'readState' }) : snaps[+B.value].snap;
        o.textContent = ''; o.append(DD.renderDiff(DD.diff(snaps[+A.value].snap, b)));
      } }, 'Deep diff'), h('button', { class: 'sm danger', onclick: async () => { await $.store.set('statesnaps', []); $.open('state'); } }, 'Hapus snapshot')), o);
    }
    el.append(h('h3', {}, 'Riwayat perubahan'));
    const hist = h('div');
    el.append(hist);
    let n = -1;
    const load = async () => {
      const d = ((await $.msg({ t: 'get', k: 'state' })) || []).filter((x) => (x.url || '').startsWith(origin));
      if (d.length === n) return;
      n = d.length; hist.textContent = '';
      if (!d.length) return hist.append($.empty('Belum ada perubahan. Terapkan path lalu berinteraksi dengan halaman.'));
      for (const e of d.slice().reverse().slice(0, 100)) hist.append(h('div', { class: 'card' }, h('b', { class: 'mono' }, e.path), h('span', { class: 'muted', style: { marginLeft: '8px' } }, DD.fmtTime(e.ts)),
        e.trigger ? h('span', { class: 'badge warn', style: { marginLeft: '8px' } }, 'setelah ' + e.trigger) : h('span', { class: 'badge', style: { marginLeft: '8px' } }, 'tanpa interaksi'), DD.renderDiff(e.diffs || [])));
    };
    await load();
    $.poll(load, 2000);
    el.append(h('button', { class: 'danger sm', onclick: async () => { await $.msg({ t: 'clear', k: 'state' }); n = -1; load(); } }, 'Bersihkan riwayat'));
  });

  /* ---------- Navigation map ---------- */
  $.view('nav', 'Peta Navigasi', 'Page', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Graph navigasi dari penggunaan nyata: URL, SPA route, query parameter, dan halaman yang sulit dijangkau (≥3 klik dari titik masuk atau hanya sekali dilalui).'));
    const all = ((await $.msg({ t: 'get', k: 'nav' })) || []);
    const origins = [...new Set(all.map((e) => { try { return new URL(e.to).origin; } catch { return ''; } }).filter(Boolean))];
    if (!origins.length) { el.append($.empty('Belum ada navigasi tercatat. Jelajahi website (reload tab agar content script aktif).')); return; }
    const cur = await originOf();
    const sel = h('select', { onchange: () => draw() }, origins.map((o) => h('option', { value: o, selected: o === cur }, o)));
    el.append(h('div', { class: 'bar' }, 'Origin:', sel, h('button', { class: 'danger sm', onclick: async () => { await $.msg({ t: 'clear', k: 'nav' }); $.open('nav'); } }, 'Bersihkan')));
    const out = h('div');
    el.append(out);
    const nodeId = (u) => { try { const x = new URL(u); const p = DD.endpointPath(u).path; const hs = /^#[/!]/.test(x.hash) ? x.hash : ''; return p + hs; } catch { return u; } };
    function draw() {
      out.textContent = '';
      const origin = sel.value;
      const ev = all.filter((e) => e.to.startsWith(origin));
      const nodes = new Map(), edges = new Map();
      const node = (id) => nodes.get(id) || nodes.set(id, { id, visits: 0, types: new Set(), queries: new Map(), titles: new Set(), in: new Set(), out: new Set() }).get(id);
      for (const e of ev) {
        const n = node(nodeId(e.to));
        n.visits++; n.types.add(e.type); if (e.title) n.titles.add(e.title);
        try { for (const [k, v] of new URL(e.to).searchParams) (n.queries.get(k) || n.queries.set(k, new Set()).get(k)).add(v); } catch {}
        if (e.from && e.from.startsWith(origin)) {
          const f = nodeId(e.from);
          if (f !== n.id) { const k = f + '→' + n.id; edges.set(k, { from: f, to: n.id, n: (edges.get(k)?.n || 0) + 1 }); node(f).out.add(n.id); n.in.add(f); }
        }
      }
      const arr = [...nodes.values()];
      const roots = arr.filter((n) => !n.in.size);
      const depth = new Map();
      let q = (roots.length ? roots : [arr[0]]).map((r) => (depth.set(r.id, 0), r));
      while (q.length) { const nx = []; for (const n of q) for (const o of n.out) if (!depth.has(o)) { depth.set(o, depth.get(n.id) + 1); nx.push(nodes.get(o)); } q = nx; }
      arr.forEach((n) => { if (!depth.has(n.id)) depth.set(n.id, 0); });
      const cols = new Map();
      arr.forEach((n) => { const d = depth.get(n.id); (cols.get(d) || cols.set(d, []).get(d)).push(n); });
      const pos = new Map();
      let W = 0, H = 0;
      for (const [d, ns] of cols) ns.forEach((n, i) => { pos.set(n.id, { x: 20 + d * 250, y: 20 + i * 52 }); W = Math.max(W, 20 + d * 250 + 220); H = Math.max(H, 20 + i * 52 + 50); });
      const hard = (n) => depth.get(n.id) >= 3 || (n.visits <= 1 && depth.get(n.id) >= 2);
      const svg = svgEl('svg', { width: W, height: H, style: 'background:#16171a;border-radius:6px;display:block' });
      svg.append(svgEl('defs', {}, svgEl('marker', { id: 'ar', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#667' }))));
      for (const e of edges.values()) {
        const a = pos.get(e.from), b = pos.get(e.to);
        const x1 = a.x + 200, y1 = a.y + 17, x2 = b.x, y2 = b.y + 17;
        const back = x2 <= a.x + 200;
        svg.append(svgEl('path', { d: back ? `M${a.x + 100},${a.y + 34} C${a.x + 100},${a.y + 80} ${b.x + 100},${b.y + 80} ${b.x + 100},${b.y + 34}` : `M${x1},${y1} C${x1 + 40},${y1} ${x2 - 40},${y2} ${x2},${y2}`, stroke: '#667', 'stroke-width': Math.min(4, 1 + e.n * 0.5), fill: 'none', 'marker-end': 'url(#ar)' }));
      }
      const info = h('div');
      for (const n of arr) {
        const p = pos.get(n.id);
        const spaOnly = [...n.types].every((t) => t !== 'load');
        const g = svgEl('g', { class: 'node', transform: `translate(${p.x},${p.y})` },
          svgEl('rect', { width: 200, height: 34, rx: 6, fill: spaOnly ? '#17394a' : '#2a2d33', stroke: hard(n) ? '#ef5350' : '#4a4f57', 'stroke-width': hard(n) ? 2 : 1 }),
          svgEl('text', { x: 8, y: 15 }, n.id.length > 28 ? n.id.slice(0, 27) + '…' : n.id), svgEl('text', { x: 8, y: 28, style: 'fill:#8f949c' }, `${n.visits}× · ${[...n.types].join('/')}${n.queries.size ? ' · ?' + n.queries.size : ''}`));
        g.onclick = () => {
          info.textContent = '';
          info.append(h('div', { class: 'card' }, h('b', { class: 'mono' }, n.id), hard(n) ? h('span', { class: 'badge bad', style: { marginLeft: '8px' } }, 'sulit dijangkau') : '',
            $.kv({ Kunjungan: n.visits, Tipe: [...n.types].join(', '), Judul: [...n.titles].slice(0, 3).join(' | '), Kedalaman: depth.get(n.id) + ' langkah', Masuk_dari: [...n.in].join(', ') || '(titik masuk)', Keluar_ke: [...n.out].join(', ') || '-' }),
            n.queries.size ? [h('h3', {}, 'Query parameter'), h('table', {}, thead('Nama', 'Nilai'), [...n.queries].map(([k, v]) => h('tr', {}, h('td', { class: 'mono' }, k), h('td', { class: 'mono' }, [...v].slice(0, 6).join(', '))))) ] : ''));
        };
        svg.append(g);
      }
      out.append(h('div', { class: 'muted small' }, `${arr.length} halaman · ${edges.size} transisi · biru = SPA route · merah = sulit dijangkau`), h('div', { style: { overflow: 'auto', maxHeight: '60vh', margin: '8px 0' } }, svg), info);
      const hd = arr.filter(hard);
      out.append(h('h3', {}, 'Halaman sulit dijangkau'), hd.length ? h('table', {}, thead('Halaman', 'Kedalaman', 'Kunjungan'), hd.map((n) => h('tr', {}, h('td', { class: 'mono' }, n.id), h('td', {}, depth.get(n.id)), h('td', {}, n.visits)))) : h('div', { class: 'ok-box' }, 'Tidak ada.'));
      const spa = arr.filter((n) => n.types.has('spa') || n.types.has('pop') || n.types.has('hash'));
      out.append(h('h3', {}, 'SPA route terdeteksi'), spa.length ? h('div', { class: 'chips' }, spa.map((n) => h('span', { class: 'chip mono' }, n.id))) : $.empty('Tidak ada perubahan route via History API.'));
    }
    draw();
  });

  /* ---------- Security audit ---------- */
  const TLD_BAD = new Set(['tk', 'ml', 'ga', 'cf', 'gq', 'zip', 'mov', 'xyz', 'top', 'click', 'work', 'country', 'kim', 'loan', 'download']);
  const SHORT = /(^|\.)(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|cutt\.ly|rebrand\.ly)$/;
  const RAWHOST = /(^|\.)(pastebin\.com|raw\.githubusercontent\.com|gist\.githubusercontent\.com|transfer\.sh|ngrok\.io|ngrok-free\.app|duckdns\.org|no-ip\.(com|org)|ddns\.net|workers\.dev|glitch\.me|herokuapp\.com)$/;
  const TRACKER = /(google-analytics|googletagmanager|doubleclick|googlesyndication|facebook\.(net|com)|hotjar|segment\.(io|com)|mixpanel|clarity\.ms|adsrvr|criteo|taboola|outbrain|linkedin\.com\/px|snap\.licdn|tiktok|amplitude|fullstory|heap)/;
  const regDomain = (host) => { const p = host.split('.'); if (p.length <= 2) return host; const two = p.slice(-2).join('.'); return /^(co|com|org|net|ac|gov|edu|or)\.[a-z]{2}$/.test(two) ? p.slice(-3).join('.') : two; };
  const ipHost = (h2) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h2) || /^\[[0-9a-f:]+\]$/i.test(h2);

  $.view('security', 'Audit Keamanan Frontend', 'Page', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Laporan keamanan satu halaman untuk tab target. Ini alat audit awal (heuristik), bukan pengganti penetration testing.'));
    const tab = await chrome.tabs.get($.tabId);
    const pageUrl = new URL(tab.url);
    const reqs = await $.reqs(true);
    const docs = reqs.filter((r) => r.type === 'Document' && r.respHeaders);
    const main = docs.filter((r) => r.url.split('#')[0] === tab.url.split('#')[0]).pop() || docs[docs.length - 1];
    let headers = null, source = '';
    if (main) { headers = main.respHeaders; source = 'ditangkap debugger'; }
    else {
      try { const r = await fetch(tab.url, { credentials: 'include', cache: 'no-store' }); headers = {}; r.headers.forEach((v, k) => (headers[k] = v)); source = 'fetch ulang (perkiraan; attach debugger & reload untuk data akurat)'; } catch {}
    }
    const H = Object.fromEntries(Object.entries(headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const scan = await $.tabMsg({ t: 'scan' });
    const cookies = await chrome.cookies.getAll({ url: tab.url }).catch(() => []);
    const F = [];
    const add = (sev, cat, title, detail) => F.push({ sev, cat, title, detail: detail || '' });
    const https = pageUrl.protocol === 'https:';
    if (!https) add('high', 'Transport', 'Halaman tidak memakai HTTPS', pageUrl.href);

    // security headers
    if (!headers) add('info', 'Header', 'Header tidak dapat diambil');
    else {
      const csp = H['content-security-policy'];
      const cspDir = {};
      const parseCsp = (s) => s.split(';').map((x) => x.trim()).filter(Boolean).forEach((d) => { const [n, ...v] = d.split(/\s+/); cspDir[n.toLowerCase()] = v; });
      if (csp) parseCsp(csp); else if (scan && scan.metaCsp && scan.metaCsp.length) scan.metaCsp.forEach(parseCsp);
      if (!csp && !(scan && scan.metaCsp.length)) add('med', 'CSP', 'Content-Security-Policy tidak ada', 'Tanpa CSP, XSS lebih mudah dieksploitasi.');
      else {
        const sp = cspDir['script-src'] || cspDir['default-src'] || [];
        if (!cspDir['script-src'] && !cspDir['default-src']) add('med', 'CSP', 'CSP tanpa script-src/default-src');
        if (sp.includes("'unsafe-inline'") && !sp.some((x) => /^'(nonce|sha)/.test(x))) add('med', 'CSP', "script-src mengizinkan 'unsafe-inline'");
        if (sp.includes("'unsafe-eval'")) add('med', 'CSP', "script-src mengizinkan 'unsafe-eval'");
        if (sp.some((x) => x === '*' || x === 'http:' || x === 'https:' || x === 'data:')) add('med', 'CSP', 'script-src terlalu longgar', sp.join(' '));
        if (!cspDir['object-src'] && !cspDir['default-src']) add('low', 'CSP', 'object-src tidak dibatasi');
        if (!cspDir['base-uri']) add('low', 'CSP', 'base-uri tidak diatur');
        if (!cspDir['frame-ancestors'] && !H['x-frame-options']) add('med', 'Clickjacking', 'Tidak ada frame-ancestors / X-Frame-Options');
        if (H['content-security-policy-report-only'] && !csp) add('info', 'CSP', 'Hanya CSP Report-Only (tidak memblokir)');
      }
      if (https) {
        const hs = H['strict-transport-security'];
        if (!hs) add('med', 'Header', 'Strict-Transport-Security (HSTS) tidak ada');
        else { const m = /max-age=(\d+)/i.exec(hs); if (!m || +m[1] < 15552000) add('low', 'Header', 'HSTS max-age pendek (<180 hari)', hs); }
      }
      if (!/nosniff/i.test(H['x-content-type-options'] || '')) add('low', 'Header', 'X-Content-Type-Options: nosniff tidak ada');
      if (!H['x-frame-options'] && !H['content-security-policy']) add('low', 'Clickjacking', 'X-Frame-Options tidak ada');
      if (!H['referrer-policy']) add('low', 'Header', 'Referrer-Policy tidak ada');
      if (!H['permissions-policy']) add('info', 'Header', 'Permissions-Policy tidak ada');
      if (!H['cross-origin-opener-policy']) add('info', 'Header', 'Cross-Origin-Opener-Policy tidak ada');
      for (const k of ['server', 'x-powered-by', 'x-aspnet-version']) if (H[k] && /\d/.test(H[k])) add('low', 'Disclosure', `Header ${k} membocorkan versi`, H[k]);
      const cors = reqs.filter((r) => r.respHeaders && $.isApi(r)).filter((r) => Object.entries(r.respHeaders).some(([k, v]) => k.toLowerCase() === 'access-control-allow-origin' && v === '*') && Object.entries(r.respHeaders).some(([k, v]) => k.toLowerCase() === 'access-control-allow-credentials' && /true/i.test(v)));
      if (cors.length) add('high', 'CORS', 'ACAO: * bersama Allow-Credentials: true', cors[0].url);
    }

    // mixed content
    if (scan && !scan.__err) {
      if (https) {
        const activeMixed = [...scan.scripts.filter((s) => /^http:/.test(s.src)).map((s) => s.src), ...scan.styles.filter((s) => /^http:/.test(s.href)).map((s) => s.href), ...scan.iframes.filter((s) => /^http:/.test(s.src)).map((s) => s.src)];
        const passive = [...scan.images, ...scan.media.filter((u) => /^http:/.test(u))];
        const fromReqs = reqs.filter((r) => /^http:/.test(r.url) && r.pageUrl.startsWith('https:')).map((r) => r.url);
        if (activeMixed.length) add('high', 'Mixed content', `${activeMixed.length} resource aktif via HTTP`, activeMixed.slice(0, 5).join('\n'));
        if (passive.length) add('med', 'Mixed content', `${passive.length} resource pasif via HTTP`, passive.slice(0, 5).join('\n'));
        const extra = fromReqs.filter((u) => ![...activeMixed, ...passive].includes(u));
        if (extra.length) add('med', 'Mixed content', `${extra.length} request HTTP terdeteksi saat runtime`, extra.slice(0, 5).join('\n'));
      }
      for (const f of scan.forms) {
        if (f.password && !/^https:/.test(f.action)) add('high', 'Form', 'Form password dikirim tanpa HTTPS', f.action);
        else if (!/^https?:/.test(f.action) === false && new URL(f.action).origin !== pageUrl.origin) add('info', 'Form', 'Form mengirim ke origin lain', f.action);
      }
      const inl = scan.scripts.filter((s) => s.inline && s.len).length;
      if (inl && !(H['content-security-policy'] || '').includes('nonce')) add('info', 'Script', `${inl} inline script (menyulitkan CSP ketat)`);
      if (scan.inlineHandlers) add('info', 'Script', `${scan.inlineHandlers} inline event handler (onclick, dll.)`);
      const fr = scan.iframes.filter((f) => f.src && !f.sandbox && new URL(f.src, pageUrl).origin !== pageUrl.origin);
      if (fr.length) add('low', 'Iframe', `${fr.length} iframe pihak ketiga tanpa sandbox`, fr.slice(0, 4).map((f) => f.src).join('\n'));
      if (scan.blankNoRel) add('info', 'Link', `${scan.blankNoRel} link target=_blank tanpa rel=noopener`);
    } else add('info', 'Halaman', 'Scan DOM tidak tersedia (reload tab)');

    // cookies
    for (const c of cookies) {
      const sess = /sess|token|auth|jwt|sid|login|csrf|xsrf/i.test(c.name);
      if (https && !c.secure) add(sess ? 'high' : 'med', 'Cookie', `Cookie "${c.name}" tanpa flag Secure`);
      if (!c.httpOnly && sess) add('med', 'Cookie', `Cookie "${c.name}" terlihat sensitif tapi tanpa HttpOnly`);
      if (c.sameSite === 'no_restriction' && !c.secure) add('high', 'Cookie', `Cookie "${c.name}" SameSite=None tanpa Secure`);
      else if (c.sameSite === 'unspecified') add('low', 'Cookie', `Cookie "${c.name}" tanpa atribut SameSite`);
    }

    // third-party inventory
    const site = regDomain(pageUrl.hostname);
    const ext = new Map();
    const note = (u, kind, sri) => {
      let x; try { x = new URL(u); } catch { return; }
      if (!/^https?:$/.test(x.protocol)) return;
      const e = ext.get(x.host) || ext.set(x.host, { host: x.host, kinds: new Set(), n: 0, noSri: 0, third: regDomain(x.hostname) !== site, urls: [] }).get(x.host);
      e.kinds.add(kind); e.n++; if (kind === 'script' && !sri) e.noSri++; if (e.urls.length < 3) e.urls.push(u);
    };
    if (scan && !scan.__err) { scan.scripts.filter((s) => s.src).forEach((s) => note(s.src, 'script', s.integrity)); scan.styles.forEach((s) => note(s.href, 'css', s.integrity)); scan.iframes.filter((f) => f.src).forEach((f) => note(f.src, 'iframe', true)); }
    reqs.filter((r) => r.type === 'Script' || r.type === 'Stylesheet' || r.type === 'XHR' || r.type === 'Fetch' || r.type === 'Image').forEach((r) => note(r.url, r.type.toLowerCase(), true));
    const sus = [];
    for (const e of ext.values()) {
      const hn = e.host.replace(/:\d+$/, ''), why = [];
      const tld = hn.split('.').pop();
      if (ipHost(hn)) why.push('host berupa alamat IP');
      if (hn.includes('xn--')) why.push('domain punycode (homograph?)');
      if (e.third && TLD_BAD.has(tld)) why.push('TLD berisiko tinggi .' + tld);
      if (SHORT.test(hn)) why.push('URL shortener');
      if (e.third && RAWHOST.test(hn)) why.push('hosting konten mentah / tunnel / dynamic DNS');
      if (e.third && hn.split('.').some((l) => l.length >= 22 && /\d/.test(l))) why.push('nama host acak panjang');
      if (e.third && e.urls.some((u) => /^http:/.test(u))) why.push('dimuat via HTTP');
      if (e.third && e.kinds.has('script') && e.noSri) why.push('script pihak ketiga tanpa SRI');
      if (why.length) { sus.push({ host: hn, why }); add(why.some((w) => !/SRI/.test(w)) ? 'med' : 'low', 'Pihak ketiga', `Resource mencurigakan: ${hn}`, why.join('; ')); }
    }

    const w = { high: 15, med: 7, low: 2, info: 0 };
    const score = Math.max(0, 100 - F.reduce((s, f) => s + w[f.sev], 0));
    const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 65 ? 'C' : score >= 50 ? 'D' : 'F';
    const sevN = (s) => F.filter((f) => f.sev === s).length;
    el.append(h('div', { class: 'card' }, h('div', { class: 'bar' }, h('div', { style: { fontSize: '42px', fontWeight: 700, color: grade < 'C' ? 'var(--ok)' : grade === 'C' ? 'var(--warn)' : 'var(--bad)' } }, grade),
      h('div', {}, h('div', {}, h('b', {}, 'Skor ' + score + '/100'), h('span', { class: 'muted' }, ' · ' + pageUrl.href.slice(0, 90))), h('div', { class: 'chips' }, h('span', { class: 'badge bad' }, sevN('high') + ' tinggi'), h('span', { class: 'badge warn' }, sevN('med') + ' sedang'), h('span', { class: 'badge' }, sevN('low') + ' rendah'), h('span', { class: 'badge' }, sevN('info') + ' info')),
        h('div', { class: 'muted small' }, 'Sumber header: ' + (source || '-')))),
      h('button', { onclick: () => DD.download('devdesk-security-report.md', ['# Frasydi Desk Security Report', pageUrl.href, `Skor ${score}/100 (${grade})`, '', ...F.map((f) => `- **[${f.sev.toUpperCase()}] ${f.cat}** — ${f.title}${f.detail ? ' (' + f.detail.replace(/\n/g, ', ') + ')' : ''}`), '', '> Alat audit awal, bukan pengganti penetration testing.'].join('\n'), 'text/markdown') }, 'Export laporan (Markdown)')));
    el.append(h('div', { class: 'muted small' }, 'Catatan: heuristik otomatis — bukan pengganti penetration testing.'));
    for (const sev of ['high', 'med', 'low', 'info']) {
      const items = F.filter((f) => f.sev === sev);
      if (!items.length) continue;
      el.append(h('h3', {}, { high: 'Tinggi', med: 'Sedang', low: 'Rendah', info: 'Info' }[sev]), ...items.map((f) => h('div', { class: 'card' }, h('span', { class: 'badge' }, f.cat), ' ', h('b', {}, f.title), f.detail ? h('pre', { class: 'muted', style: { marginTop: '4px' } }, f.detail) : '')));
    }
    if (!F.length) el.append(h('div', { class: 'ok-box' }, 'Tidak ada temuan.'));

    el.append(h('h3', {}, 'Security headers'), h('table', {}, thead('Header', 'Nilai'), ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy', 'cross-origin-opener-policy', 'cross-origin-embedder-policy', 'cross-origin-resource-policy'].map((k) => h('tr', {}, h('td', { class: 'mono' }, k), h('td', { class: 'mono' }, H[k] ? H[k].slice(0, 300) : h('span', { class: 'badge bad' }, 'tidak ada'))))));
    el.append(h('h3', {}, 'Cookie (' + cookies.length + ')'), cookies.length ? h('table', {}, thead('Nama', 'Domain', 'Secure', 'HttpOnly', 'SameSite'), cookies.map((c) => h('tr', {}, h('td', { class: 'mono' }, c.name), h('td', {}, c.domain), h('td', {}, c.secure ? '' : h('span', { class: 'badge warn' }, 'tidak')), h('td', {}, c.httpOnly ? '' : h('span', { class: 'badge warn' }, 'tidak')), h('td', {}, c.sameSite)))) : $.empty('Tidak ada cookie.'));
    el.append(h('h3', {}, 'Inventaris resource eksternal'), ext.size ? h('table', {}, thead('Host', 'Jenis', 'Jumlah', 'Pihak ke-3', 'SRI', 'Catatan'), [...ext.values()].sort((a, b) => b.third - a.third || b.n - a.n).map((e) => h('tr', {}, h('td', { class: 'mono' }, e.host), h('td', {}, [...e.kinds].join(', ')), h('td', {}, e.n), h('td', {}, e.third ? 'ya' : 'tidak'), h('td', {}, e.kinds.has('script') ? (e.noSri ? h('span', { class: 'badge warn' }, 'tanpa SRI') : h('span', { class: 'badge ok' }, 'ada')) : ''),
      h('td', {}, sus.find((s) => s.host === e.host.replace(/:\d+$/, '')) ? h('span', { class: 'badge bad' }, 'mencurigakan') : TRACKER.test(e.host) ? h('span', { class: 'badge' }, 'tracker/analytics') : '')))) : $.empty('Tidak ada resource eksternal (attach debugger + reload untuk data lengkap).'));
  });

  /* ---------- Stack Peek + Sticky ---------- */
  $.view('stack', 'Stack Peek & Sticky Web', 'Page', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Intip teknologi di balik website dan kelola sticky note per-halaman.'));
    const f = await $.tabMsg({ t: 'stack' });
    el.append(h('h3', {}, 'Stack terdeteksi'));
    if (noContent(f)) el.append(noContent(f));
    else el.append(f && f.length ? h('div', { class: 'chips' }, f.map((x) => h('span', { class: 'chip', style: { fontSize: '13px', padding: '3px 10px' } }, x.name + (x.version ? ' ' + x.version : '')))) : $.empty('Tidak ada framework/library populer terdeteksi.'));
    const reqs = await $.reqs();
    const doc = reqs.filter((r) => r.type === 'Document' && r.respHeaders).pop();
    if (doc) {
      const H = Object.fromEntries(Object.entries(doc.respHeaders).map(([k, v]) => [k.toLowerCase(), v]));
      const infra = [];
      const rules = [['server', 'Server'], ['x-powered-by', 'Powered by'], ['via', 'Via'], ['x-generator', 'Generator'], ['x-aspnet-version', 'ASP.NET']];
      rules.forEach(([k, n]) => H[k] && infra.push([n, H[k]]));
      if (H['cf-ray']) infra.push(['CDN', 'Cloudflare']); if (H['x-vercel-id']) infra.push(['Hosting', 'Vercel']); if (H['x-amz-cf-id']) infra.push(['CDN', 'AWS CloudFront']);
      if (H['x-nf-request-id']) infra.push(['Hosting', 'Netlify']); if (H['x-github-request-id']) infra.push(['Hosting', 'GitHub Pages']); if (H['x-served-by'] && /cache/.test(H['x-served-by'])) infra.push(['CDN', 'Fastly']);
      if (doc.protocol) infra.push(['Protokol', doc.protocol]); if (doc.remoteIP) infra.push(['IP server', doc.remoteIP]);
      el.append(h('h3', {}, 'Infrastruktur (dari header)'), infra.length ? $.kv(Object.fromEntries(infra)) : $.empty('Tidak ada petunjuk di header.'));
    } else el.append(h('div', { class: 'muted small' }, 'Attach debugger + reload untuk menampilkan infrastruktur dari header response.'));

    el.append(h('h3', {}, 'Sticky notes'), h('div', { class: 'bar' }, h('button', { class: 'primary', onclick: async () => { const r = await $.tabMsg({ t: 'sticky:add' }); $.toast(r && r.__err ? r.__err : 'Note ditambahkan di tab target'); } }, 'Tambah note di tab target'), h('span', { class: 'muted' }, 'atau Alt+Shift+S')));
    const all = await chrome.storage.local.get(null);
    const rows = Object.entries(all).filter(([k]) => k.startsWith('sticky:'));
    const tb = h('table', {}, thead('Halaman', 'Isi', ''));
    for (const [k, notes] of rows) for (const n of notes) tb.append(h('tr', {}, h('td', { class: 'mono' }, h('a', { href: k.slice(7), target: '_blank', style: { color: 'var(--acc)' } }, k.slice(7))), h('td', {}, n.text || h('i', { class: 'muted' }, '(kosong)')),
      h('td', {}, h('button', { class: 'sm danger', onclick: async () => { const rest = notes.filter((x) => x.id !== n.id); rest.length ? await chrome.storage.local.set({ [k]: rest }) : await chrome.storage.local.remove(k); $.open('stack'); } }, 'Hapus'))));
    el.append(rows.length ? tb : $.empty('Belum ada sticky note.'));
  });
})();

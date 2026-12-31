/* Studio Kode (hanya aplikasi desktop): pohon file, editor Monaco, terminal. */
(() => {
  if (!window.dd) return;
  const h = DD.h, dd = window.dd, P = dd.paths;
  const store = chrome.storage.local;
  const el = h('div', { class: 'cust st' });

  let root = null, monaco = null, editor = null, term = null, fit = null, termId = null, termReady = false;
  const models = new Map(); // path -> {model, saved, dirty}
  let active = null;

  const treeEl = h('div', { class: 'st-tree' });
  const tabsEl = h('div', { class: 'st-tabs' });
  const edHost = h('div', { class: 'st-ed' });
  const empty = h('div', { class: 'st-empty' }, h('div', {}, DDIcon('code')), h('p', {}, 'Buka folder proyek, lalu pilih file untuk diedit.'));
  const termHost = h('div', { class: 'st-term' });
  const side = h('div', { class: 'st-side' });
  const nameOf = (p) => p.split(/[\\/]/).pop();
  const sep = (d) => (d.includes('\\') ? '\\' : '/');

  /* ---------- pohon file ---------- */
  const open = new Set();
  async function renderDir(dir, host, depth) {
    let ents;
    try { ents = await dd.fs.readDir(dir); } catch (e) { host.append(h('div', { class: 'st-err' }, 'Gagal membaca folder')); return; }
    for (const en of ents) {
      const row = h('div', { class: 'st-row' + (en.path === active ? ' on' : ''), style: { paddingLeft: 8 + depth * 14 + 'px' }, title: en.path },
        h('span', { class: 'st-ic' }, en.dir ? DDIcon(open.has(en.path) ? 'chevron-down' : 'chevron-right') : '·'), h('span', { class: 'st-nm' }, en.name),
        h('button', { class: 'st-x', title: 'Hapus (ke Recycle Bin)', onclick: async (ev) => { ev.stopPropagation(); if (!confirm('Hapus ' + en.name + '?')) return; await dd.fs.remove(en.path); closeFile(en.path, true); refresh(); } }, DDIcon('x')));
      host.append(row);
      if (en.dir) {
        const kids = h('div', {}); host.append(kids);
        row.onclick = async () => { SFX.click && SFX.click(); if (open.has(en.path)) open.delete(en.path); else open.add(en.path); refresh(); };
        if (open.has(en.path)) await renderDir(en.path, kids, depth + 1);
      } else row.onclick = () => openFile(en.path);
    }
  }
  let rtok = 0;
  async function refresh() {
    const tok = ++rtok, box = h('div', {});
    if (root) await renderDir(root, box, 0);
    if (tok !== rtok) return;
    treeEl.textContent = ''; treeEl.append(box);
  }

  function inlineNew(isDir) {
    if (!root) return;
    const inp = h('input', { class: 'st-new', placeholder: isDir ? 'nama-folder' : 'nama-file.js' });
    inp.onkeydown = async (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') inp.remove();
      if (e.key === 'Enter' && inp.value.trim()) {
        const p = root + sep(root) + inp.value.trim();
        try { await dd.fs.create(p, isDir); } catch (err) { App.toast('Gagal: ' + err.message); }
        inp.remove(); await refresh(); if (!isDir) openFile(p);
      }
    };
    treeEl.prepend(inp); inp.focus();
  }

  async function setRoot(dir) {
    root = dir; open.clear(); folderLbl.textContent = dir ? nameOf(dir) : 'Belum ada folder';
    store.set({ studioDir: dir });
    await refresh();
    if (termId) dd.term.kill(termId), (termId = null), newTerm();
  }

  /* ---------- editor ---------- */
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('gagal memuat ' + src)); document.head.append(s); }); }
  function loadCss(href) { document.head.append(h('link', { rel: 'stylesheet', href })); }
  let monacoP = null;
  function ensureMonaco() {
    if (monacoP) return monacoP;
    monacoP = (async () => {
      await ensureXterm(); // xterm (UMD) harus dimuat sebelum loader AMD Monaco
      loadCss(P.monaco + '/editor/editor.main.css');
      await loadScript(P.monaco + '/loader.js');
      window.require.config({ paths: { vs: P.monaco } });
      await new Promise((res, rej) => window.require(['vs/editor/editor.main'], res, rej));
      monaco = window.monaco;
      monaco.editor.defineTheme('fd', { base: 'vs-dark', inherit: true, rules: [], colors: { 'editor.background': '#0a0f1a', 'editorGutter.background': '#0a0f1a', 'editor.lineHighlightBackground': '#121a2b' } });
      editor = monaco.editor.create(edHost, { theme: 'fd', automaticLayout: true, fontSize: 13, fontFamily: 'Cascadia Code, Consolas, monospace', minimap: { enabled: false }, model: null, scrollBeyondLastLine: false });
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, save);
      return monaco;
    })();
    monacoP.catch((e) => { monacoP = null; App.toast('Editor gagal dimuat: ' + e.message); });
    return monacoP;
  }

  function drawTabs() {
    tabsEl.textContent = '';
    for (const [p, m] of models) {
      tabsEl.append(h('div', { class: 'st-tab' + (p === active ? ' on' : ''), title: p, onclick: () => show(p) },
        h('span', {}, m.dirty ? DDIcon('dot') : null, nameOf(p)),
        h('button', { onclick: (ev) => { ev.stopPropagation(); closeFile(p); } }, DDIcon('x'))));
    }
    empty.style.display = models.size ? 'none' : 'flex';
    edHost.style.visibility = models.size ? 'visible' : 'hidden';
  }
  function show(p) {
    active = p; const m = models.get(p);
    if (editor && m) { editor.setModel(m.model); editor.focus(); }
    drawTabs(); refresh();
  }
  async function openFile(p) {
    if (models.has(p)) return show(p);
    const r = await dd.fs.readFile(p);
    if (r.error) return App.toast(r.error);
    await ensureMonaco(); if (!monaco) return;
    const model = monaco.editor.createModel(r.text, undefined, monaco.Uri.file(p));
    const m = { model, saved: r.text, dirty: false };
    model.onDidChangeContent(() => { const d = model.getValue() !== m.saved; if (d !== m.dirty) { m.dirty = d; drawTabs(); } });
    models.set(p, m); show(p);
  }
  function closeFile(p, force) {
    const m = models.get(p); if (!m) return;
    if (m.dirty && !force && !confirm('Perubahan ' + nameOf(p) + ' belum disimpan. Tutup saja?')) return;
    models.delete(p); m.model.dispose();
    if (active === p) { active = [...models.keys()].pop() || null; if (active) show(active); else { editor && editor.setModel(null); drawTabs(); } } else drawTabs();
  }
  async function save() {
    const m = active && models.get(active); if (!m) return;
    const text = m.model.getValue();
    try { await dd.fs.writeFile(active, text); m.saved = text; m.dirty = false; drawTabs(); SFX.ok && SFX.ok(); App.toast('Tersimpan: ' + nameOf(active)); } catch (e) { App.toast('Gagal menyimpan: ' + e.message); }
  }

  /* ---------- terminal ---------- */
  let termP = null;
  function ensureXterm() {
    if (termP) return termP;
    termP = (async () => {
      loadCss(P.xterm + '/css/xterm.css');
      await loadScript(P.xterm + '/lib/xterm.js');
      await loadScript(P.fit + '/lib/addon-fit.js');
      term = new window.Terminal({ fontSize: 13, fontFamily: 'Cascadia Code, Consolas, monospace', cursorBlink: true, theme: { background: '#05080f', foreground: '#d6e2ff', cursor: '#34d399' } });
      fit = new window.FitAddon.FitAddon(); term.loadAddon(fit); term.open(termHost);
      term.onData((d) => termId && dd.term.write(termId, d));
      term.onResize(({ cols, rows }) => termId && dd.term.resize(termId, cols, rows));
      dd.term.onData((id, d) => { if (id === termId) term.write(d); });
      dd.term.onExit((id) => { if (id === termId) { termId = null; term.write('\r\n\x1b[90m[proses selesai — klik "Terminal baru"]\x1b[0m\r\n'); } });
      new ResizeObserver(() => { if (el.classList.contains('on')) try { fit.fit(); } catch {} }).observe(termHost);
    })();
    termP.catch((e) => { termP = null; App.toast('Terminal gagal dimuat: ' + e.message); });
    return termP;
  }
  async function newTerm() {
    await ensureXterm(); fit.fit();
    if (termId) dd.term.kill(termId);
    term.reset();
    try { termId = await dd.term.create(root || undefined, term.cols, term.rows); } catch (e) { term.write('Gagal membuat terminal: ' + e.message + '\r\n'); }
  }

  /* ---------- layout ---------- */
  const folderLbl = h('span', { class: 'st-folder' }, 'Belum ada folder');
  side.append(
    h('div', { class: 'st-bar' }, h('button', { onclick: async () => { const d = await dd.fs.openFolder(); if (d) setRoot(d); } }, ...DDIcon.label('folder-open', 'Buka folder')), folderLbl),
    h('div', { class: 'st-bar' }, h('button', { onclick: () => inlineNew(false) }, '+ File'), h('button', { onclick: () => inlineNew(true) }, '+ Folder'), h('button', { title: 'Muat ulang', onclick: refresh }, DDIcon('refresh'))),
    treeEl);
  const main = h('div', { class: 'st-main' },
    tabsEl,
    h('div', { class: 'st-edwrap' }, edHost, empty),
    h('div', { class: 'st-tbar' }, h('span', {}, ...DDIcon.label('terminal', 'Terminal')), h('button', { onclick: newTerm }, 'Terminal baru')),
    termHost);
  el.append(side, main);
  el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  document.getElementById('panel').append(el);
  drawTabs();

  window.DDPanels = window.DDPanels || {};
  window.DDPanels.studio = {
    el,
    async show() {
      el.classList.add('on');
      if (root === null) { const r = await store.get('studioDir'); if (r.studioDir) { root = r.studioDir; folderLbl.textContent = nameOf(root); refresh(); } }
      ensureMonaco();
      await ensureXterm(); try { fit.fit(); } catch {}
      if (!termId) newTerm();
    },
    hide() { el.classList.remove('on'); },
  };
})();

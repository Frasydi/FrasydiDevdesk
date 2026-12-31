/* Desktop custom per komputer (aplikasi desktop): klik monitor -> layar desktop berisi ikon aplikasi yang dipilih user. */
(() => {
  if (!window.dd) return;
  const h = DD.h, store = typeof chrome !== 'undefined' && chrome.storage ? chrome.storage.local : null, KEY = 'pcs';
  const BUILTIN = { browser: { name: 'Browser', icon: 'globe' }, studio: { name: 'Studio Kode', icon: 'code' }, ssh: { name: 'Termius', icon: 'terminal' }, utils: { name: 'Meja Utilitas', icon: 'bolt' }, camera: { name: 'Kamera Game', icon: 'camera' } };
  const PCS = {
    pc1: { title: 'Komputer', bg: 'linear-gradient(135deg,#0a1f1a,#0f3a34 55%,#14213d)' },
  };
  const defaults = () => ({ apps: Object.keys(BUILTIN).map((a) => ({ id: a, type: 'builtin', app: a })) });
  let data = {}, curPc = null, saveT = 0;
  const get = (id) => data[id] || (data[id] = defaults());
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => store && Promise.resolve(store.set({ [KEY]: data })).catch(() => {}), 300); };
  const panels = () => window.DDPanels || {};

  const back = h('button', { id: 'pcBack', title: 'Kembali ke desktop', style: { display: 'none' }, onclick: () => curPc && curPc.home() }, ...DDIcon.label('house', 'Desktop'));
  document.getElementById('ptitle').insertBefore(back, document.getElementById('closeP'));

  function makePc(id) {
    const cfg = PCS[id], el = h('div', { class: 'cust pc' }), grid = h('div', { class: 'pc-grid' }), bar = h('div', { class: 'pc-bar' });
    el.style.background = cfg.bg;
    let running = null, dlg = null;
    const clock = h('span', {});
    const tick = () => { clock.textContent = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); };
    bar.append(h('span', { class: 'pc-start' }, ...DDIcon.label('diamond', cfg.title)), h('span', { class: 'grow' }), clock);
    el.append(grid, bar);
    document.getElementById('panel').append(el);

    const appOf = (a) => (a.type === 'builtin' ? { name: BUILTIN[a.app].name, icon: BUILTIN[a.app].icon } : { name: a.name, icon: a.icon, fallback: a.type === 'native' ? 'package' : 'link' });
    // ikon bisa data:image (aplikasi native) atau nama ikon; simpanan lama yang lain memakai ikon bawaan
    const iconEl = (v) => (/^data:image\//.test(v.icon) ? h('img', { src: v.icon, class: 'pc-img', alt: '' }) : DDIcon(DDIcon.has(v.icon) ? v.icon : v.fallback));
    const runNative = (a) => dd.apps.launch(a.path).then((err) => { if (err) App.toast(err); }).catch((e) => App.toast('Gagal membuka: ' + e.message));

    function run(appId, url) {
      running = appId; el.classList.add('off'); back.style.display = '';
      const p = panels()[appId];
      if (p) p.show();
      if (url && p && p.open) p.open(url);
    }
    function home() {
      if (running && panels()[running]) panels()[running].hide();
      running = null; back.style.display = 'none'; el.classList.remove('off'); draw();
    }

    function draw() {
      grid.textContent = '';
      get(id).apps.forEach((a) => {
        const v = appOf(a);
        grid.append(h('div', { class: 'pc-app', title: a.type === 'web' ? a.url : a.type === 'native' ? a.path : v.name },
          h('button', { class: 'pc-ic', onclick: () => (a.type === 'builtin' ? run(a.app) : a.type === 'native' ? runNative(a) : run('browser', a.url)) }, iconEl(v)),
          h('span', {}, v.name),
          h('b', { class: 'pc-x', title: 'Hapus dari desktop', onclick: () => { const d = get(id); d.apps = d.apps.filter((x) => x !== a); save(); draw(); } }, DDIcon('x'))));
      });
      grid.append(h('div', { class: 'pc-app' }, h('button', { class: 'pc-ic pc-add', title: 'Tambah aplikasi', onclick: openDlg }, DDIcon('plus')), h('span', {}, 'Tambah aplikasi')));
    }

    function closeDlg() { if (dlg) { dlg.remove(); dlg = null; } }
    function openDlg() {
      closeDlg();
      const have = new Set(get(id).apps.filter((a) => a.type === 'builtin').map((a) => a.app));
      const missing = Object.keys(BUILTIN).filter((a) => !have.has(a));
      const name = h('input', { placeholder: 'Nama (mis. GitHub)', maxlength: 20 }), url = h('input', { placeholder: 'Alamat (mis. github.com)', spellcheck: 'false' });
      const add = () => {
        let u = url.value.trim(); if (!u) { url.focus(); return; }
        if (!/^(https?|file):\/\//i.test(u)) u = (/^(localhost|127\.|\d+\.\d+\.\d+\.\d+)/i.test(u) ? 'http://' : 'https://') + u;
        let nm = name.value.trim(); if (!nm) { try { nm = new URL(u).hostname.replace(/^www\./, ''); } catch { nm = 'Web'; } }
        get(id).apps.push({ id: 'w' + Date.now().toString(36), type: 'web', name: nm.slice(0, 20), icon: 'link', url: u });
        save(); closeDlg(); draw();
      };
      const addNative = (a) => { get(id).apps.push({ id: 'n' + Date.now().toString(36), type: 'native', name: String(a.name).slice(0, 24), path: a.path, icon: a.icon || '' }); save(); closeDlg(); draw(); };
      const pick = () => dd.apps.pick().then((r) => { if (r) addNative(r); }).catch((e) => App.toast('Gagal memilih file: ' + e.message));
      const list = h('div', { class: 'pc-list' }, h('span', { class: 'muted' }, 'Memuat aplikasi terpasang…')), q = h('input', { placeholder: 'Cari aplikasi terpasang…', spellcheck: 'false' });
      let all = [];
      const io = new IntersectionObserver((es) => es.forEach((en) => {
        if (!en.isIntersecting) return; io.unobserve(en.target); const it = en.target, a = it._a;
        dd.apps.icon(a.path).then((d) => { a.icon = d; if (d && it.isConnected) it.firstChild.replaceWith(h('img', { src: d, alt: '' })); }).catch(() => {});
      }), { root: list });
      const fill = () => {
        const f = q.value.trim().toLowerCase(); list.textContent = '';
        const shown = all.filter((a) => !f || a.name.toLowerCase().includes(f)).slice(0, 200);
        shown.forEach((a) => {
          const it = h('button', { class: 'pc-item', title: a.path, onclick: () => addNative(a) }, a.icon ? h('img', { src: a.icon, alt: '' }) : h('i', {}, DDIcon('package')), h('span', {}, a.name));
          it._a = a; list.append(it); if (!a.icon) io.observe(it);
        });
        if (!shown.length) list.append(h('span', { class: 'muted' }, all.length ? 'Tidak ada yang cocok' : 'Tidak ada aplikasi terdeteksi'));
      };
      q.addEventListener('input', fill);
      dd.apps.list().then((r) => { all = r || []; fill(); }).catch(() => { list.textContent = 'Gagal mendeteksi aplikasi'; });
      dlg = h('div', { class: 'pc-dlg' }, h('div', { class: 'pc-card' },
        h('h4', {}, 'Tambah aplikasi'),
        h('div', { class: 'muted' }, 'Aplikasi di komputer'),
        h('div', { class: 'pc-row' }, h('button', { class: 'on', onclick: pick }, ...DDIcon.label('folder-open', 'Pilih file / aplikasi…'))),
        h('div', { class: 'pc-row' }, q), list,
        h('div', { class: 'muted' }, 'Aplikasi bawaan'),
        h('div', { class: 'pc-row' }, ...(missing.length ? missing.map((a) => h('button', { onclick: () => { get(id).apps.push({ id: a, type: 'builtin', app: a }); save(); closeDlg(); draw(); } }, ...DDIcon.label(BUILTIN[a].icon, BUILTIN[a].name))) : [h('span', { class: 'muted' }, 'Semua sudah ada di desktop ini')])),
        h('div', { class: 'muted' }, 'Pintasan web (dibuka di Browser)'),
        h('div', { class: 'pc-row' }, name), h('div', { class: 'pc-row' }, url),
        h('div', { class: 'pc-row' }, h('button', { class: 'on', onclick: add }, 'Tambah'), h('button', { onclick: closeDlg }, 'Batal'))));
      el.append(dlg); setTimeout(() => q.focus(), 0);
      dlg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target !== q) add(); });
    }
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dlg) { e.stopPropagation(); closeDlg(); } else if (e.key !== 'Escape') e.stopPropagation(); });

    let clockT = 0;
    window.DDPanels = window.DDPanels || {};
    window.DDPanels[id] = {
      el,
      show() {
        curPc = { home }; el.classList.remove('off'); el.classList.add('on'); tick(); clearInterval(clockT); clockT = setInterval(tick, 20000); draw();
        if (running) { const r = running; run(r); }
      },
      hide() {
        clearInterval(clockT); closeDlg();
        if (running && panels()[running]) panels()[running].hide();
        back.style.display = 'none'; el.classList.remove('on', 'off');
      },
    };
  }
  Object.keys(PCS).forEach(makePc);

  // aplikasi bawaan yang baru ditambahkan sekali ke desktop yang sudah tersimpan
  function addOnce(app) {
    if (data['_' + app]) return;
    data['_' + app] = 1;
    for (const k of Object.keys(PCS)) { const d = data[k]; if (d && Array.isArray(d.apps) && !d.apps.some((x) => x.app === app)) d.apps.push({ id: app, type: 'builtin', app }); }
    save();
  }
  if (store) store.get(KEY).then((r) => { if (r[KEY] && typeof r[KEY] === 'object') { data = r[KEY]; if (data.pc2) { const m = data.pc1 || (data.pc1 = defaults()), ids = new Set(m.apps.map((x) => x.id)); (data.pc2.apps || []).forEach((x) => { if (!ids.has(x.id)) m.apps.push(x); }); delete data.pc2; save(); } addOnce('ssh'); addOnce('utils'); addOnce('camera'); } }).catch(() => {});
})();

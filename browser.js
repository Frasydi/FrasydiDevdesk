/* Panel Browser (desktop): tab web tertanam; tiap tab otomatis di-attach agar Watcher, Replay, dll langsung bekerja. */
(() => {
  if (!window.dd) return;
  const h = DD.h;
  const HK = 'dd.browser.history', SK = 'dd.browser.searches';
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const pushH = (k, v, title, max) => { if (!v) return; const l = load(k).filter((x) => x.v !== v); l.unshift({ v, title: title || '', t: Date.now() }); localStorage.setItem(k, JSON.stringify(l.slice(0, max))); refreshList(); };
  const list = h('datalist', { id: 'br-sugg' });
  const refreshList = () => { list.textContent = ''; [...load(SK).map((x) => x.v), ...load(HK).map((x) => x.v)].slice(0, 40).forEach((v) => list.append(h('option', { value: v }))); };
  const el = h('div', { class: 'cust br' });
  const strip = h('div', { class: 'br-tabs' });
  const addr = h('input', { class: 'br-addr', placeholder: 'Ketik URL atau cari…', spellcheck: 'false' });
  const stage = h('div', { class: 'br-stage' });
  const empty = h('div', { class: 'br-empty' }, h('div', { class: 'big' }, DDIcon('globe')), h('div', {}, 'Ketik alamat web di atas lalu Enter'), h('div', { class: 'muted' }, 'Setiap tab otomatis terpantau oleh semua alat di ruangan · F12 membuka DevTools'));
  const btn = (t, title, fn) => h('button', { class: 'br-b', title, onclick: fn }, t);
  const back = btn(DDIcon('chevron-left'), 'Kembali', () => cur()?.wv.canGoBack() && cur().wv.goBack());
  const fwd = btn(DDIcon('chevron-right'), 'Maju', () => cur()?.wv.canGoForward() && cur().wv.goForward());
  const rel = btn(DDIcon('rotate-cw'), 'Muat ulang', () => cur()?.wv.reload());
  const hard = btn(DDIcon('refresh'), 'Muat ulang tanpa cache (Ctrl+Shift+R)', () => cur()?.wv.reloadIgnoringCache());
  const devtools = btn(DDIcon('wrench'), 'DevTools (F12)', () => { const c = cur(); if (!c) return; if (c.wv.isDevToolsOpened()) c.wv.closeDevTools(); else c.wv.openDevTools(); });
  const zoomB = btn('100%', 'Zoom (klik untuk reset)', () => setZoom(0));
  const zoomOut = btn('−', 'Perkecil', () => setZoom((cur()?.zoom || 0) - 0.5));
  const zoomIn = btn('+', 'Perbesar', () => setZoom((cur()?.zoom || 0) + 0.5));
  const setZoom = (z) => { const c = cur(); if (!c) return; c.zoom = Math.max(-3, Math.min(5, z)); c.wv.setZoomLevel(c.zoom); zoomB.textContent = Math.round(Math.pow(1.2, c.zoom) * 100) + '%'; };
  // alat ekstensi (API Watcher, Network, Replay, dll) dirender di dalam panel Browser dengan tab aktif sebagai targetnya
  const toolsGrid = h('div', { class: 'br-tools' });
  const viewHead = h('div', { class: 'br-vh' }), viewBody = h('div', { class: 'br-vb' });
  const viewWrap = h('div', { class: 'br-view' }, viewHead, viewBody);
  let curTool = null, statT = 0;
  const closeToolView = () => { curTool = null; clearInterval(statT); if (typeof App !== 'undefined') { App.cleanup.forEach((f) => f()); App.cleanup = []; } stage.classList.remove('tv'); viewBody.textContent = ''; };
  async function openTool(id, params) {
    const v = typeof App !== 'undefined' && App.views.find((x) => x.id === id), t = cur();
    if (!v) return;
    if (!t) { App.toast('Buka sebuah tab dulu agar alat punya target'); return; }
    App.cleanup.forEach((f) => f()); App.cleanup = [];
    curTool = id; App.cur = v; App.params = params || {}; App.tabId = window.ddActive = t.id;
    stage.classList.add('tv'); stage.classList.remove('tools'); toolsB.classList.remove('on');
    const stat = h('span', { class: 'br-st' });
    let err = '';
    const att = h('button', { class: 'br-b', onclick: async () => {
      att.disabled = true; err = '';
      try { const r = await App.msg({ t: App.attached ? 'detach' : 'attach', tabId: t.id }); if (r && r.error) err = r.error; } catch (e) { err = e.message || String(e); }
      await refresh(); att.disabled = false;
      if (err) { DDIcon.set(stat, 'warning', err); stat.classList.remove('on'); }
    } }, 'Attach');
    const refresh = async () => { if (err && att.disabled === false) { /* biarkan pesan galat terbaca sampai polling berikutnya */ } const s = await App.msg({ t: 'status', tabId: t.id }); if (!s || s.error) { if (s && s.error) DDIcon.set(stat, 'warning', s.error); return; } App.attached = s.attached; DDIcon.set(stat, s.attached ? 'dot' : 'ring', (s.attached ? 'debugger on · ' : 'debugger off · ') + s.count + ' request'); stat.classList.toggle('on', !!s.attached); att.textContent = s.attached ? 'Detach' : 'Attach'; };
    viewHead.replaceChildren(btn(DDIcon.label('arrow-left', 'Alat'), 'Kembali ke daftar alat', () => { closeToolView(); toolsB.click(); }), h('b', { class: 'br-vt' }, v.title), h('span', { class: 'br-vu' }, t.title || t.url || ''), att,
      btn('Reload tab', 'Reload tab target agar request awal ikut tertangkap', () => t.wv.reload()), stat);
    clearInterval(statT); statT = setInterval(refresh, 2000); refresh();
    viewBody.textContent = '';
    const body = h('div');
    viewBody.append(h('h2', {}, v.title), body);
    try { await v.fn(body, App); } catch (e) { body.append(h('div', { class: 'bad-box' }, 'Error: ' + e.message)); console.error(e); }
  }
  const toolsB = btn(DDIcon.label('toolbox', 'Alat'), 'Alat ekstensi (API Watcher, Network, Replay, dll) untuk tab ini', () => {
    if (stage.classList.contains('tv')) { closeToolView(); return; }
    const on = !stage.classList.contains('tools');
    if (on) {
      stage.classList.remove('hist'); histB.classList.remove('on');
      toolsGrid.textContent = '';
      const t = cur(), colors = Object.fromEntries((window.DDRoom ? DDRoom.tools : []).map((x) => [x.id, x.color]));
      toolsGrid.append(h('div', { class: 'br-th' }, t ? 'Alat untuk: ' + (t.title || t.url || 'tab aktif') : 'Buka sebuah tab dulu agar alat punya target'));
      (typeof App !== 'undefined' ? App.views : []).forEach((x) => toolsGrid.append(h('button', { class: 'br-tool', style: { '--c': colors[x.id] || '#38bdf8' }, onclick: () => openTool(x.id) }, h('i', { class: 'br-ti' }, typeof icon === 'function' ? icon(x.id) : ''), h('b', {}, x.title), h('span', {}, x.group))));
    }
    stage.classList.toggle('tools', on); toolsB.classList.toggle('on', on);
  });
  const histView = h('div', { class: 'br-hist' });
  const fmt = (t) => new Date(t).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const go = (u) => { stage.classList.remove('hist'); histB.classList.remove('on'); const c = cur(); if (c) c.wv.loadURL(u).catch(() => {}); else newTab(u, true); };
  const histB = btn(DDIcon('history'), 'Riwayat pencarian & URL', () => {
    const on = !stage.classList.contains('hist');
    if (on) {
      if (stage.classList.contains('tv')) closeToolView();
      stage.classList.remove('tools'); toolsB.classList.remove('on');
      histView.textContent = '';
      const sec = (title, key, onPick, label) => {
        const items = load(key), box = h('div', { class: 'br-hs' });
        box.append(h('div', { class: 'br-hh' }, h('b', {}, title), h('button', { class: 'br-b', onclick: () => { localStorage.removeItem(key); refreshList(); box.querySelectorAll('.br-hi').forEach((n) => n.remove()); } }, 'Hapus semua')));
        if (!items.length) box.append(h('div', { class: 'muted' }, 'Belum ada.'));
        items.forEach((x) => box.append(h('div', { class: 'br-hi', onclick: () => onPick(x.v) }, h('span', { class: 'br-hv' }, label(x)), h('span', { class: 'br-ht' }, fmt(x.t)),
          h('b', { title: 'Hapus', onclick: (e) => { e.stopPropagation(); localStorage.setItem(key, JSON.stringify(load(key).filter((y) => y.v !== x.v))); refreshList(); box.remove(); } }, DDIcon('x')))));
        return box;
      };
      histView.append(sec('Pencarian', SK, (v) => go('https://www.google.com/search?q=' + encodeURIComponent(v)), (x) => [DDIcon('search'), ' ' + x.v]), sec('URL', HK, go, (x) => (x.title ? x.title + ' — ' : '') + x.v));
    }
    stage.classList.toggle('hist', on); histB.classList.toggle('on', on);
  });
  // kamera game: tombol nyala/mati, plus emot karakter saat kamera sedang dipakai
  const vcam = window.DDVcam;
  const camB = btn('', '', () => vcam.setOn(!vcam.on));
  const camEmo = h('span', { class: 'br-emo' }, ...[['wave', 'hand'], ['thumbsup', 'thumb'], ['laugh', 'laugh'], ['nod', 'nod']].map(([id, ic]) => btn(DDIcon(ic), 'Emot ' + id, () => window.DDRoom && window.DDRoom.emote(id))));
  const camSync = () => {
    camB.replaceChildren(...DDIcon.label('camera', vcam.on ? (vcam.live ? 'Kamera game: dipakai' : 'Kamera game') : 'Webcam asli'));
    camB.title = vcam.on ? 'Meeting melihat karakter game, webcam asli tidak dibuka. Klik untuk memakai webcam asli (nyalakan ulang kamera di meeting).' : 'Meeting memakai webcam asli. Klik untuk memakai kamera game (nyalakan ulang kamera di meeting).';
    camB.classList.toggle('on', vcam.on);
    camEmo.style.display = vcam.live ? '' : 'none';
  };
  if (vcam) { vcam.onChange(camSync); camSync(); }
  el.append(strip, h('div', { class: 'br-bar' }, back, fwd, rel, hard, addr, list, zoomOut, zoomB, zoomIn, devtools, histB, toolsB, vcam && camEmo, vcam && camB, btn(DDIcon('plus'), 'Tab baru', () => newTab('about:blank', true))), stage, empty);
  addr.setAttribute('list', 'br-sugg');
  stage.append(toolsGrid, viewWrap, histView);
  // pindah antar alat dari dalam alat (App.go) tetap di panel Browser, bukan berpindah ke objek 3D
  if (typeof App !== 'undefined') { const go = App.go; App.go = (id, params) => { if (curTool) openTool(id, params); else go.call(App, id, params); }; }  document.body.append(el);

  const tabs = [];
  let active = null, shown = false;
  const cur = () => tabs.find((t) => t.id === active);
  const norm = (s) => {
    s = s.trim();
    if (!s) return '';
    if (/^(https?|file):\/\//i.test(s) || s === 'about:blank') return s;
    if (/^(localhost|127\.0\.0\.1|\[::1\]|\d+\.\d+\.\d+\.\d+)(:\d+)?(\/|$)/i.test(s)) return 'http://' + s;
    if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$)/.test(s)) return 'https://' + s;
    return 'https://www.google.com/search?q=' + encodeURIComponent(s);
  };
  const notify = () => dispatchEvent(new CustomEvent('dd:tabs', { detail: { active } }));

  function draw() {
    strip.textContent = '';
    for (const t of tabs) {
      strip.append(h('div', { class: 'br-tab' + (t.id === active ? ' on' : ''), onclick: () => activate(t.id), title: t.url },
        h('span', { class: 'tt' }, (t.title || t.url || 'Tab baru')), h('b', { onclick: (e) => { e.stopPropagation(); close(t.id); } }, DDIcon('x'))));
    }
    empty.style.display = tabs.length ? 'none' : '';
    const c = cur();
    addr.value = c ? (c.url === 'about:blank' ? '' : c.url) : '';
    if (c) { zoomB.textContent = Math.round(Math.pow(1.2, c.zoom || 0) * 100) + '%'; try { back.disabled = !c.wv.canGoBack(); fwd.disabled = !c.wv.canGoForward(); } catch { /* belum siap */ } }
  }

  function activate(id) {
    active = id;
    tabs.forEach((t) => t.wv.classList.toggle('on', t.id === id));
    dd.browser.setActive(id);
    draw(); notify();
    if (curTool) openTool(curTool, App.params);
  }

  function close(id) {
    const i = tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    tabs[i].wv.remove(); if (window.DDVcam) window.DDVcam.drop(tabs[i].wv); tabs.splice(i, 1);
    if (active === id) { const n = tabs[Math.min(i, tabs.length - 1)]; active = n ? n.id : null; if (n) activate(n.id); else { draw(); notify(); } } else { draw(); notify(); }
  }

  function newTab(url, focus) {
    const wv = document.createElement('webview');
    wv.setAttribute('allowpopups', '');
    wv.setAttribute('partition', 'persist:browse');
    wv.src = 'about:blank';
    const t = { id: null, wv, url: '', title: '', pending: url };
    stage.append(wv);
    if (window.DDVcam) window.DDVcam.attach(wv);
    wv.addEventListener('dom-ready', async () => {
      t.id = wv.getWebContentsId();
      tabs.push(t);
      if (focus || !active) activate(t.id); else draw();
      try { await App.msg({ t: 'attach', tabId: t.id }); } catch { /* attach gagal: tab tetap jalan */ }
      if (t.pending && t.pending !== 'about:blank') wv.loadURL(t.pending).catch(() => {});
      else if (focus) addr.focus();
      notify();
    }, { once: true });
    const upd = () => { t.url = wv.getURL(); t.title = wv.getTitle(); if (/^https?:/i.test(t.url)) pushH(HK, t.url, t.title, 200); draw(); notify(); };
    wv.addEventListener('page-title-updated', (e) => { t.title = e.title; draw(); notify(); });
    wv.addEventListener('did-navigate', upd);
    wv.addEventListener('did-navigate-in-page', upd);
    wv.addEventListener('did-stop-loading', upd);
    return t;
  }

  addr.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const u = norm(addr.value);
    if (!u) return;
    if (u.startsWith('https://www.google.com/search?q=') && !/^https?:/i.test(addr.value.trim())) pushH(SK, addr.value.trim(), '', 100);
    stage.classList.remove('hist'); histB.classList.remove('on');
    const c = cur();
    if (c) c.wv.loadURL(u).catch(() => {}); else newTab(u, true);
  });
  addr.addEventListener('focus', () => addr.select());

  dd.browser.onNewTab((url) => { newTab(url, true); });
  dd.browser.onActivate((id) => { if (tabs.some((t) => t.id === id)) activate(id); });

  let placeT = 0;
  function place() {
    const p = document.getElementById('panel').getBoundingClientRect();
    const top = p.top + 46;
    Object.assign(el.style, { left: p.left + 'px', top: top + 'px', width: p.width + 'px', height: p.bottom - top + 'px' });
  }
  addEventListener('resize', () => { if (shown) place(); });

  window.DDPanels = window.DDPanels || {};
  window.DDPanels.browser = {
    el,
    show() {
      shown = true; clearTimeout(placeT);
      el.classList.remove('on');
      placeT = setTimeout(() => { if (!shown) return; place(); el.classList.add('on'); if (!tabs.length) addr.focus(); }, 520);
    },
    open(url) { const u = norm(url); if (!u) return; const t = tabs.find((x) => x.url === u); setTimeout(() => { if (t) activate(t.id); else newTab(u, true); }, 560); },
    hide() { shown = false; clearTimeout(placeT); closeToolView(); stage.classList.remove('tools', 'hist'); toolsB.classList.remove('on'); histB.classList.remove('on'); el.classList.remove('on'); Object.assign(el.style, { left: '0px', top: '0px' }); },
  };
})();

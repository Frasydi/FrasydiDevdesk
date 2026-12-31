/* Termius: klien SSH. Daftar host tersimpan, tiap koneksi jadi tab terminal (pty lokal menjalankan `ssh`). Password tidak pernah disimpan: ssh menanyakannya langsung di terminal. */
(() => {
  if (!window.dd) return;
  const h = DD.h, dd = window.dd, P = dd.paths, store = typeof chrome !== 'undefined' && chrome.storage ? chrome.storage.local : null, KEY = 'sshHosts';
  const el = h('div', { class: 'cust ssh' }), list = h('div', { class: 'ss-list' }), tabs = h('div', { class: 'ss-tabs' }), stage = h('div', { class: 'ss-stage' });
  const empty = h('div', { class: 'ss-empty' }, h('div', { class: 'big' }, DDIcon('terminal')), h('div', {}, 'Pilih host di kiri untuk terhubung via SSH'), h('div', { class: 'muted' }, 'Password diminta langsung oleh ssh di terminal dan tidak disimpan'));
  let hosts = [], sessions = [], active = null, libs = null, seq = 0, dlg = null, filter = '', saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => store && Promise.resolve(store.set({ [KEY]: hosts })).catch(() => {}), 300); };

  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('gagal memuat ' + src)); document.head.append(s); });
  function ensureLibs() {
    return libs || (libs = (async () => {
      document.head.append(h('link', { rel: 'stylesheet', href: P.xterm + '/css/xterm.css' }));
      if (!window.Terminal) await loadScript(P.xterm + '/lib/xterm.js');
      if (!window.FitAddon) await loadScript(P.fit + '/lib/addon-fit.js');
    })());
  }

  function sshCmd(x, sftp) {
    const port = parseInt(x.port || 22, 10), user = (x.user || '').trim(), host = (x.host || '').trim(), key = (x.key || '').trim();
    if (!/^[\w.\-]+$/.test(host) && !/^[0-9a-fA-F:]+$/.test(host)) return null;
    if (user && !/^[\w.\-@]+$/.test(user)) return null;
    if (!(port > 0 && port < 65536) || /["`$;&|<>\r\n]/.test(key)) return null;
    return (sftp ? 'sftp -o ServerAliveInterval=30 -P ' : 'ssh -o ServerAliveInterval=30 -p ') + port + (key ? ' -i "' + key + '"' : '') + ' ' + (user ? user + '@' : '') + host;
  }

  /* ---------- sesi terminal ---------- */
  const cur = () => sessions.find((s) => s.id === active);
  const fitNow = () => { const s = cur(); if (s && el.classList.contains('on')) try { s.fit.fit(); } catch { /* belum terlihat */ } };
  function drawTabs() {
    tabs.textContent = '';
    sessions.forEach((s) => tabs.append(h('div', { class: 'ss-tab' + (s.id === active ? ' on' : '') + (s.dead ? ' dead' : ''), onclick: () => activate(s.id), title: s.name },
      h('span', {}, s.sftp ? DDIcon('folder') : null, s.name), h('b', { onclick: (e) => { e.stopPropagation(); closeSession(s); } }, DDIcon('x')))));
    tabs.append(h('button', { class: 'ss-newtab', title: 'Terminal lokal baru', onclick: () => connect(null) }, DDIcon('plus')));
    empty.style.display = sessions.length ? 'none' : '';
  }
  function activate(id) {
    active = id; sessions.forEach((s) => s.box.classList.toggle('on', s.id === id)); drawTabs();
    requestAnimationFrame(() => { fitNow(); const s = cur(); if (s) s.term.focus(); });
  }
  function closeSession(s) {
    if (s.termId) dd.term.kill(s.termId);
    s.term.dispose(); s.box.remove();
    const i = sessions.indexOf(s); sessions.splice(i, 1);
    if (active === s.id) { const n = sessions[Math.min(i, sessions.length - 1)]; active = n ? n.id : null; if (n) { activate(n.id); return; } }
    drawTabs();
  }
  async function connect(hst, sftp) {
    try { await ensureLibs(); } catch (e) { App.toast('Gagal memuat terminal: ' + e.message); return; }
    const cmd = hst ? sshCmd(hst, sftp) : '';
    if (hst && !cmd) { App.toast('Konfigurasi host tidak valid'); return; }
    const box = h('div', { class: 'ss-term' }); stage.append(box);
    const term = new window.Terminal({ fontSize: 13, fontFamily: 'Cascadia Code, Consolas, monospace', cursorBlink: true, theme: { background: '#05080f', foreground: '#d6e2ff', cursor: '#38bdf8' } });
    const fit = new window.FitAddon.FitAddon(); term.loadAddon(fit);
    const s = { id: 's' + ++seq, sftp: !!(hst && sftp), name: hst ? hst.name || hst.host : 'Lokal', term, fit, box, termId: null, dead: false };
    sessions.push(s); activate(s.id); term.open(box); try { fit.fit(); } catch { /* ok */ }
    term.onData((d) => s.termId && !s.dead && dd.term.write(s.termId, d));
    term.onResize(({ cols, rows }) => s.termId && dd.term.resize(s.termId, cols, rows));
    try { s.termId = await dd.term.create(undefined, term.cols, term.rows); } catch (e) { term.write('Gagal membuat terminal: ' + e.message + '\r\n'); return; }
    if (cmd) setTimeout(() => s.termId && dd.term.write(s.termId, cmd + '\r'), 400);
  }
  dd.term.onData((id, d) => { const s = sessions.find((x) => x.termId === id); if (s) s.term.write(d); });
  dd.term.onExit((id) => { const s = sessions.find((x) => x.termId === id); if (s) { s.dead = true; s.termId = null; s.term.write('\r\n\x1b[90m[sesi selesai — tutup tab atau buka host lagi]\x1b[0m\r\n'); drawTabs(); } });
  new ResizeObserver(fitNow).observe(stage);

  /* ---------- daftar host ---------- */
  function drawList() {
    list.textContent = '';
    const q = filter.toLowerCase(), shown = hosts.filter((x) => !q || (x.name + ' ' + x.host + ' ' + (x.user || '')).toLowerCase().includes(q));
    shown.forEach((x) => list.append(h('div', { class: 'ss-host', onclick: () => connect(x), title: 'Klik untuk terhubung' },
      h('div', { class: 'ss-hi' }, h('b', {}, x.name || x.host), h('span', {}, (x.user ? x.user + '@' : '') + x.host + (x.port && +x.port !== 22 ? ':' + x.port : ''))),
      h('button', { title: 'Buka SFTP (transfer file)', onclick: (e) => { e.stopPropagation(); connect(x, true); } }, DDIcon('folder')),
      h('button', { title: 'Ubah', onclick: (e) => { e.stopPropagation(); openDlg(x); } }, DDIcon('pencil')),
      h('button', { title: 'Hapus', onclick: (e) => { e.stopPropagation(); if (confirm('Hapus host ' + (x.name || x.host) + '?')) { hosts = hosts.filter((y) => y !== x); save(); drawList(); } } }, DDIcon('trash')))));
    if (!shown.length) list.append(h('div', { class: 'muted ss-none' }, hosts.length ? 'Tidak ada yang cocok' : 'Belum ada host. Klik "+ Host baru".'));
  }
  function closeDlg() { if (dlg) { dlg.remove(); dlg = null; } }
  function openDlg(x) {
    closeDlg();
    const f = (ph, v, extra) => h('input', Object.assign({ placeholder: ph, value: v || '', spellcheck: 'false' }, extra));
    const name = f('Nama (mis. Server Produksi)', x && x.name), host = f('Host / IP', x && x.host), port = f('Port', x ? x.port : 22, { type: 'number' }), user = f('Username', x && x.user), key = f('Path private key (opsional)', x && x.key);
    const ok = () => {
      const v = { name: name.value.trim(), host: host.value.trim(), port: parseInt(port.value || 22, 10), user: user.value.trim(), key: key.value.trim() };
      if (!sshCmd(v)) { App.toast('Host/username/port/key tidak valid'); return; }
      if (!v.name) v.name = v.host;
      if (x) Object.assign(x, v); else hosts.push(v);
      save(); closeDlg(); drawList();
    };
    dlg = h('div', { class: 'ss-dlg' }, h('div', { class: 'ss-card' }, h('h4', {}, x ? 'Ubah host' : 'Host baru'),
      name, h('div', { class: 'ss-r2' }, host, port), user, key,
      h('div', { class: 'muted' }, 'Password tidak disimpan; ssh akan menanyakannya saat terhubung.'),
      h('div', { class: 'ss-r2' }, h('button', { class: 'on', onclick: ok }, 'Simpan'), h('button', { onclick: closeDlg }, 'Batal'))));
    dlg.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    el.append(dlg); setTimeout(() => host.focus(), 0);
  }

  const search = h('input', { class: 'ss-search', placeholder: 'Cari host…', oninput: () => { filter = search.value; drawList(); } });
  const side = h('div', { class: 'ss-side' }, h('div', { class: 'ss-bar' }, h('button', { class: 'on', onclick: () => openDlg(null) }, '+ Host baru'), h('button', { onclick: () => connect(null), title: 'Terminal lokal' }, ...DDIcon.label('terminal', 'Lokal'))), search, list);
  el.append(side, h('div', { class: 'ss-main' }, tabs, h('div', { class: 'ss-wrap' }, stage, empty)));
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dlg) { e.stopPropagation(); closeDlg(); } else if (e.key !== 'Escape') e.stopPropagation(); });
  document.getElementById('panel').append(el);
  drawTabs(); drawList();
  if (store) store.get(KEY).then((r) => { if (Array.isArray(r[KEY])) { hosts = r[KEY]; drawList(); } }).catch(() => {});

  window.DDPanels = window.DDPanels || {};
  window.DDPanels.ssh = {
    el,
    show() { el.classList.add('on'); ensureLibs().catch(() => {}); requestAnimationFrame(fitNow); },
    hide() { el.classList.remove('on'); closeDlg(); },
  };
})();

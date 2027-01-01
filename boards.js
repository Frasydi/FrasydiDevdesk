/* Papan dinding pribadi: Kanban (disimpan lokal) dan GitHub (token atau login gh). Tamu tidak melihat isinya. */
(() => {
  const COLS = ['To do', 'Doing', 'Done'];
  const MAX = 100, TEXT = 200;

  /* ---------- kanban ---------- */
  const clean = (list) => (Array.isArray(list) ? list : [])
    .filter((c) => c && typeof c.id === 'string' && typeof c.t === 'string' && COLS[c.col])
    .slice(0, MAX).map((c) => ({ id: c.id, t: c.t.slice(0, TEXT), col: c.col }));
  function addCard(cards, text, col = 0) {
    const t = String(text || '').trim().slice(0, TEXT);
    if (!t || !COLS[col] || cards.length >= MAX) return cards;
    return [...cards, { id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), t, col }];
  }
  // kartu yang dipindah ditaruh di bawah kolom tujuan
  function moveCard(cards, id, col) {
    const card = cards.find((c) => c.id === id);
    if (!card || !COLS[col] || card.col === col) return cards;
    return [...cards.filter((c) => c !== card), { ...card, col }];
  }
  const removeCard = (cards, id) => cards.filter((c) => c.id !== id);

  /* ---------- github ---------- */
  const REPO = /^[\w.-]+\/[\w.-]+$/;
  const repoList = (text) => [...new Set(String(text || '').split(/[\s,]+/).map((r) => r.replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '')).filter((r) => REPO.test(r)))].slice(0, 5);
  const safeUrl = (u) => (typeof u === 'string' && u.startsWith('https://github.com/') ? u : '');
  const search = (q) => 'search/issues?per_page=10&q=' + encodeURIComponent('is:open archived:false ' + q);
  const item = (i) => ({ title: String(i.title || ''), repo: String(i.repository_url || '').split('/').slice(-2).join('/'), number: i.number, url: safeUrl(i.html_url) });

  async function loadGitHub(get, repos) {
    const [review, mine, issues] = await Promise.all(['is:pr review-requested:@me', 'is:pr author:@me', 'is:issue assignee:@me'].map(async (q) => {
      const d = await get(search(q));
      return { total: d.total_count || 0, items: (d.items || []).map(item) };
    }));
    // tanpa daftar repo, CI diambil dari repo tempat PR saya terbuka
    const watch = repos.length ? repos : [...new Set(mine.items.map((i) => i.repo).filter((r) => REPO.test(r)))].slice(0, 3);
    const ci = await Promise.all(watch.map(async (repo) => {
      try {
        const run = ((await get('repos/' + repo + '/actions/runs?per_page=1')).workflow_runs || [])[0];
        return run ? { repo, title: String(run.display_title || run.name || ''), status: String(run.conclusion || run.status || ''), url: safeUrl(run.html_url) } : { repo, title: 'Belum ada workflow', status: 'none', url: '' };
      } catch (e) { return { repo, title: e.message, status: 'error', url: '' }; }
    }));
    return { review, mine, issues, ci };
  }
  const ciColor = (s) => (s === 'success' ? '#22c55e' : ['failure', 'timed_out', 'startup_failure', 'error'].includes(s) ? '#ef4444' : ['in_progress', 'queued', 'waiting', 'pending'].includes(s) ? '#f59e0b' : '#94a3b8');

  // o: { store, http(url, opts), gh(path) | null }
  function github(o) {
    const KEY = 'github';
    let cfg = null, data = null, error = '', at = 0, version = 0, loading = null, generation = 0;
    const ready = o.store ? o.store.get(KEY).then((r) => { cfg = r[KEY] || null; version++; }).catch(() => {}) : Promise.resolve();
    const save = () => { version++; return o.store && Promise.resolve(o.store.set({ [KEY]: cfg })).catch(() => {}); };
    const connected = () => !!(cfg && (cfg.token || (cfg.cli && o.gh)));
    async function request(using, path) {
      let res;
      if (using.cli) res = await o.gh(path);
      else {
        const r = await o.http('https://api.github.com/' + path, { headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + using.token } });
        res = { status: r.status, data: await r.json().catch(() => null) };
      }
      if (res.status < 200 || res.status >= 300) throw new Error((res.data && res.data.message) || 'GitHub error ' + res.status);
      return res.data || {};
    }
    function load(force) {
      if (!connected()) return Promise.resolve();
      if (loading) return loading;
      if (!force && Date.now() - at < 5 * 60000) return Promise.resolve();
      const using = cfg, mine = generation;
      at = Date.now();
      loading = loadGitHub((p) => request(using, p), using.repos || [])
        .then((d) => { if (mine === generation) { data = d; error = ''; } })
        .catch((e) => { if (mine === generation) error = e.message || String(e); })
        .then(() => { if (mine === generation) { loading = null; version++; } });
      return loading;
    }
    const reset = () => { generation++; loading = null; data = null; error = ''; at = 0; };
    return {
      ready, load, connected,
      canCli: !!o.gh,
      get version() { return version; },
      get data() { return data; },
      get error() { return error; },
      get user() { return (cfg && cfg.user) || ''; },
      get repos() { return (cfg && cfg.repos) || []; },
      // token kosong = pakai login gh
      async connect(token, repos) {
        token = String(token || '').trim();
        if (!token && !o.gh) throw new Error('Token wajib diisi');
        const next = token ? { token, repos: repoList(repos) } : { cli: true, repos: repoList(repos) };
        next.user = (await request(next, 'user')).login || '';
        reset(); cfg = next; await save();
      },
      async setRepos(text) { if (!cfg) return; reset(); cfg = { ...cfg, repos: repoList(text) }; await save(); },
      async disconnect() { reset(); cfg = null; await save(); },
    };
  }

  /* ---------- model papan ---------- */
  const W = 768, H = 480;
  function models(T) {
    const { wrap } = window.DDWall;
    function board(draw) {
      const g = new T.Group();
      const frame = new T.Mesh(new T.BoxGeometry(1.66, 1.06, 0.03), new T.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.7 }));
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
      const face = new T.Mesh(new T.PlaneGeometry(1.6, 1.0), new T.MeshBasicMaterial({ map: tex, color: 0xdddddd }));
      face.position.z = 0.017; face.userData.ownMap = true; g.add(frame, face);
      let sig = null;
      const ctx2d = c.getContext('2d');
      const fit = (text, width) => wrap(String(text).replace(/\n/g, ' '), (s) => ctx2d.measureText(s).width <= width, 1)[0];
      g.userData.board = (view) => {
        const next = view.guest ? 'tamu' : view.version;
        if (next === sig) return false;
        sig = next; draw(ctx2d, view, fit); tex.needsUpdate = true;
        return true;
      };
      return g;
    }
    const message = (c, title, text) => {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#111827'; c.font = 'bold 40px Segoe UI, sans-serif'; c.fillText(title, W / 2, H / 2 - 30);
      c.fillStyle = '#6b7280'; c.font = '26px Segoe UI, sans-serif'; c.fillText(text, W / 2, H / 2 + 24);
    };
    const base = (c) => { c.fillStyle = '#f8fafc'; c.fillRect(0, 0, W, H); c.textAlign = 'left'; c.textBaseline = 'middle'; };

    const kanban = () => {
      const g = board((c, view, fit) => {
        base(c);
        if (view.guest) return message(c, 'Papan Kanban', 'Pribadi');
        const cw = W / 3;
        COLS.forEach((name, col) => {
          const x = col * cw, list = view.cards.filter((k) => k.col === col);
          c.fillStyle = ['#2563eb', '#d97706', '#16a34a'][col]; c.fillRect(x + 6, 8, cw - 12, 50);
          c.fillStyle = '#fff'; c.font = 'bold 28px Segoe UI, sans-serif'; c.fillText(name + ' (' + list.length + ')', x + 20, 34);
          c.font = '22px Segoe UI, sans-serif';
          list.slice(0, list.length > 6 ? 5 : 6).forEach((k, i) => {
            const y = 70 + i * 66;
            c.fillStyle = '#fde68a'; c.fillRect(x + 10, y, cw - 20, 56);
            c.fillStyle = '#1f2937'; wrap(k.t, (s) => c.measureText(s).width <= cw - 40, 2).forEach((line, j) => c.fillText(line, x + 20, y + 16 + j * 25));
          });
          if (list.length > 6) { c.fillStyle = '#6b7280'; c.fillText(fit('+' + (list.length - 5) + ' lagi', cw - 30), x + 20, 424); }
        });
      });
      g.userData.board({ version: -1, cards: [] });
      return g;
    };
    const gh = () => {
      const g = board((c, view, fit) => {
        base(c);
        if (view.guest) return message(c, 'GitHub', 'Pribadi');
        if (!view.connected) return message(c, 'GitHub', 'Hubungkan di HP (F) → Pengaturan');
        const d = view.data;
        if (!d) return message(c, 'GitHub', view.error ? fit(view.error, W - 40) : 'Memuat…');
        c.fillStyle = '#111827'; c.fillRect(0, 0, W, 58);
        c.fillStyle = '#fff'; c.font = 'bold 28px Segoe UI, sans-serif'; c.fillText('GitHub' + (view.error ? ' · gagal memperbarui' : ''), 18, 30);
        let y = 82;
        const section = (title, lines) => {
          c.fillStyle = '#2563eb'; c.font = 'bold 23px Segoe UI, sans-serif'; c.fillText(title, 18, y); y += 30;
          c.fillStyle = '#111827'; c.font = '21px Segoe UI, sans-serif';
          lines.forEach(([text, color]) => {
            if (color) { c.fillStyle = color; c.beginPath(); c.arc(28, y, 7, 0, Math.PI * 2); c.fill(); c.fillStyle = '#111827'; }
            c.fillText(fit(text, W - 70), color ? 44 : 18, y); y += 27;
          });
          y += 8;
        };
        const rows = (s, n) => (s.items.length ? s.items.slice(0, n).map((i) => [i.repo + ' #' + i.number + '  ' + i.title]) : [['Tidak ada']]);
        section('Perlu review (' + d.review.total + ')', rows(d.review, 3));
        section('PR saya (' + d.mine.total + ')', rows(d.mine, 2));
        section('Issue saya (' + d.issues.total + ')', rows(d.issues, 2));
        if (d.ci.length) section('CI', d.ci.slice(0, 2).map((r) => [r.repo + '  ' + r.title, ciColor(r.status)]));
      });
      g.userData.board({ version: -1, connected: false });
      return g;
    };
    return { kanban, github: gh };
  }

  /* ---------- panel ---------- */
  // o: { store, wall, gh, http, guest(), changed() }
  function create(o) {
    const { el, button } = window.DDWall, KEY = 'kanban';
    const hub = github({ store: o.store, http: o.http, gh: o.gh });
    let cards = [], version = 0, card = null, draft = '', editing = '', deleting = '', lastSec = 0;
    let setHost = null, setStatus = '', setBusy = false;
    const setDraft = {};
    const read = async () => clean(o.store ? (await o.store.get(KEY))[KEY] : cards);
    const ready = Promise.all([read().then((c) => { cards = c; version++; }), hub.ready]).catch(() => {});
    const shown = (cls) => !!card && o.wall.isOpen && card.isConnected !== false && card.className.includes(cls);

    let queue = ready;
    // dibaca ulang sebelum ditulis (tab lain), dan diantrekan supaya klik beruntun tidak saling menimpa
    function change(fn) {
      queue = queue.then(async () => {
        cards = fn(await read()); version++; lastSec = 0;
        if (o.store) await o.store.set({ [KEY]: cards });
        o.changed(); if (shown('wu-kanban')) renderKanban();
      }).catch(() => {});
      return queue;
    }

    function cardRow(c) {
      if (editing === c.id) {
        const input = el('input', { value: c.t, maxLength: TEXT, name: 'edit' });
        const form = el('form', { onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); editing = ''; change((list) => (t ? list.map((k) => (k.id === c.id ? { ...k, t: t.slice(0, TEXT) } : k)) : list)); } }, input);
        return el('li', {}, form);
      }
      const move = (col) => () => { deleting = ''; change((list) => moveCard(list, c.id, col)); };
      const li = el('li', { draggable: true },
        el('span', { textContent: c.t }),
        el('div', { className: 'wu-row end' },
          c.col > 0 && button('←', move(c.col - 1), 'wu-edit'),
          c.col < 2 && button('→', move(c.col + 1), 'wu-edit'),
          button('Edit', () => { editing = c.id; deleting = ''; renderKanban(); }, 'wu-edit'),
          button(deleting === c.id ? 'Yakin?' : 'Hapus', () => {
            if (deleting !== c.id) { deleting = c.id; renderKanban(); return; }
            deleting = ''; change((list) => removeCard(list, c.id));
          }, 'wu-edit wu-del')));
      li.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', c.id));
      return li;
    }
    function renderKanban() {
      const input = el('input', { placeholder: 'Tugas baru…', maxLength: TEXT, name: 'new', value: draft, autocomplete: 'off' });
      input.addEventListener('input', () => { draft = input.value; });
      const submit = (e) => { e.preventDefault(); const t = draft; draft = ''; input.value = ''; change((list) => addCard(list, t)); };
      const columns = COLS.map((name, col) => {
        const list = cards.filter((c) => c.col === col);
        const box = el('div', { className: 'wu-col' }, el('b', { textContent: name + ' (' + list.length + ')' }), el('ul', {}, ...list.map(cardRow)));
        box.addEventListener('dragover', (e) => e.preventDefault());
        box.addEventListener('drop', (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); change((l) => moveCard(l, id, col)); });
        return box;
      });
      card = el('div', { className: 'wu-card wu-kanban', tabIndex: -1 },
        el('div', { className: 'wu-row between' }, el('b', { textContent: 'Papan Kanban' }), button('✕', o.wall.close)),
        el('form', { className: 'wu-inline', onsubmit: submit }, input, el('button', { type: 'submit', className: 'ok', textContent: 'Tambah' })),
        el('div', { className: 'wu-cols' }, ...columns));
      o.wall.show(card);
    }
    function openKanban() {
      editing = ''; deleting = '';
      renderKanban();
      ready.then(read).then((c) => { cards = c; version++; if (shown('wu-kanban')) renderKanban(); }).catch(() => {});
    }

    function renderGitHub() {
      const d = hub.data;
      const link = (text, url, color) => {
        const b = button(text, () => { if (url) window.open(url, '_blank', 'noopener'); }, 'wu-link');
        if (color) b.style.borderLeft = '4px solid ' + color;
        return el('li', {}, b);
      };
      const section = (title, rows) => [el('b', { textContent: title }), el('ul', {}, ...(rows.length ? rows : [el('li', { textContent: 'Tidak ada' })]))];
      const items = (s) => s.items.map((i) => link(i.repo + ' #' + i.number + ' — ' + i.title, i.url));
      card = el('div', { className: 'wu-card wu-github', tabIndex: -1 },
        el('div', { className: 'wu-row between' }, el('b', { textContent: 'GitHub' + (hub.user ? ' · ' + hub.user : '') }), button('✕', o.wall.close)),
        !hub.connected() && el('p', { className: 'wu-status', textContent: 'GitHub belum terhubung. Hubungkan di HP (F) → Pengaturan.' }),
        hub.error && el('p', { className: 'wu-status', textContent: hub.error }),
        hub.connected() && !d && !hub.error && el('p', { className: 'wu-status', textContent: 'Memuat…' }),
        ...(d ? [
          ...section('Perlu review (' + d.review.total + ')', items(d.review)),
          ...section('PR saya (' + d.mine.total + ')', items(d.mine)),
          ...section('Issue saya (' + d.issues.total + ')', items(d.issues)),
          ...section('CI terakhir', d.ci.map((r) => link(r.repo + ' — ' + r.title + ' (' + r.status + ')', r.url, ciColor(r.status)))),
        ] : []),
        hub.connected() && el('div', { className: 'wu-row end' }, button('Muat ulang', () => refresh(true))));
      o.wall.show(card);
    }
    async function refresh(force) {
      const before = hub.version;
      await hub.load(force);
      // tanpa perubahan jangan paksa render ulang (dipanggil tiap detik)
      if (hub.version === before) return;
      lastSec = 0; o.changed(); if (shown('wu-github')) renderGitHub();
    }
    function openGitHub() {
      renderGitHub();
      hub.ready.then(() => { if (shown('wu-github')) renderGitHub(); return refresh(false); });
    }

    /* ---------- GitHub di tab Pengaturan ---------- */
    async function setRun(job) {
      setBusy = true; setStatus = 'Memproses…'; renderSettings();
      try { await job(); setStatus = ''; } catch (e) { setStatus = e.message || String(e); }
      setBusy = false; o.changed(); renderSettings();
    }
    const keep = (name, input) => {
      if (setDraft[name] !== undefined) input.value = setDraft[name];
      input.name = name; input.addEventListener('input', () => { setDraft[name] = input.value; });
      return input;
    };
    function renderSettings() {
      if (!setHost) return;
      const on = hub.connected(), typing = setHost.contains(document.activeElement) && document.activeElement.name;
      const repos = keep('repos', el('textarea', { value: hub.repos.join('\n'), rows: 2, placeholder: 'pemilik/repo (opsional, satu per baris, maks 5)' }));
      const token = !on && keep('token', el('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off' }));
      const act = (text, job, cls) => el('button', { type: 'button', textContent: text, disabled: setBusy, className: cls || '', onclick: () => setRun(job) });
      const connect = async (t) => { await hub.connect(t, repos.value); delete setDraft.token; delete setDraft.repos; refresh(true); };
      setHost.replaceChildren(...[
        el('b', { textContent: 'GitHub (opsional)' + (on ? ' · terhubung' + (hub.user ? ' sebagai ' + hub.user : '') : ' · belum terhubung') }),
        !on && el('p', { textContent: 'Papan GitHub memakai personal access token (cukup izin baca: Pull requests, Issues, Actions). Token disimpan di komputer ini.' }),
        token && el('label', {}, el('span', { textContent: 'Token' }), token),
        el('label', {}, el('span', { textContent: 'Repo yang dipantau CI-nya' }), repos),
        !on && act('Hubungkan token', () => { if (!token.value.trim()) throw new Error('Token wajib diisi'); return connect(token.value); }),
        !on && hub.canCli && act('Pakai login GitHub CLI (gh)', () => connect('')),
        on && act('Simpan daftar repo', async () => { await hub.setRepos(repos.value); delete setDraft.repos; refresh(true); }),
        on && act('Putuskan GitHub', () => hub.disconnect()),
        setStatus && el('p', { textContent: setStatus }),
      ].filter(Boolean));
      if (typing) { const again = setHost.querySelector('[name="' + typing + '"]'); if (again) again.focus(); }
    }
    function settings(host) { setHost = host; if (!setBusy) setStatus = ''; renderSettings(); hub.ready.then(renderSettings); }

    // dipanggil tiap frame; papan hanya digambar ulang bila isinya berubah
    function tick(ents) {
      const sec = Math.floor(Date.now() / 1000);
      if (sec === lastSec) return false;
      lastSec = sec;
      const list = ents.filter((e) => e.g.userData.board);
      if (!list.length) return false;
      const guest = o.guest();
      if (!guest && list.some((e) => e.type === 'github')) refresh(false);
      let drawn = false;
      list.forEach((e) => {
        const view = e.type === 'kanban' ? { guest, version, cards } : { guest, version: hub.version, connected: hub.connected(), data: hub.data, error: hub.error };
        drawn = e.g.userData.board(view) || drawn;
      });
      return drawn;
    }

    return { openKanban, openGitHub, settings, tick, ready, change, get cards() { return cards; } };
  }

  window.DDBoards = { models, create, github, clean, addCard, moveCard, removeCard, repoList, loadGitHub, ciColor, COLS };
})();

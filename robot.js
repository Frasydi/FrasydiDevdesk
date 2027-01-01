/* Robot asisten: tanya jawab dengan Gemini, Claude, GPT (pakai API key sendiri) atau GitHub Copilot CLI (khusus desktop). */
(() => {
  const PROVIDERS = {
    gemini: { name: 'Gemini', model: 'gemini-3.8-flash', keyHint: 'API key dari aistudio.google.com' },
    claude: { name: 'Claude', model: 'claude-haiku-5-5', keyHint: 'API key dari console.anthropic.com' },
    openai: { name: 'GPT', model: 'gpt-6-luna', keyHint: 'API key dari platform.openai.com' },
    copilot: { name: 'Copilot', model: '', keyHint: '' },
  };
  const SYSTEM = 'Kamu robot asisten di rumah virtual Frasydi Desk. Jawab dalam bahasa pengguna, singkat dan jelas, tanpa format markdown yang rumit.';
  const HISTORY = 12; // pesan terakhir yang ikut dikirim

  // riwayat yang dikirim selalu diawali pesan pengguna
  function recent(history, n = HISTORY) {
    const h = history.filter((m) => !m.error).slice(-n);
    while (h.length && h[0].role !== 'user') h.shift();
    return h;
  }

  function buildRequest(provider, { key, model, history }) {
    const msgs = recent(history), m = model || PROVIDERS[provider].model;
    const plain = msgs.map((x) => ({ role: x.role, content: x.text }));
    if (provider === 'gemini') {
      return {
        url: 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: msgs.map((x) => ({ role: x.role === 'user' ? 'user' : 'model', parts: [{ text: x.text }] })) },
      };
    }
    if (provider === 'claude') {
      return {
        url: 'https://api.anthropic.com/v1/messages',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: { model: m, max_tokens: 2048, system: SYSTEM, messages: plain },
      };
    }
    return {
      url: 'https://api.openai.com/v1/chat/completions',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: { model: m, messages: [{ role: 'system', content: SYSTEM }, ...plain] },
    };
  }

  function parseReply(provider, status, json) {
    if (status >= 400) throw new Error((json && json.error && json.error.message) || 'Permintaan ditolak (HTTP ' + status + ')');
    let text = '';
    if (provider === 'gemini') text = (((((json || {}).candidates || [])[0] || {}).content || {}).parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
    else if (provider === 'claude') text = ((json || {}).content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    else text = ((((json || {}).choices || [])[0] || {}).message || {}).content || '';
    if (!text.trim()) throw new Error('Jawaban kosong. Coba tanyakan dengan cara lain.');
    return text.trim();
  }

  // Copilot CLI hanya menerima satu prompt, jadi riwayat dirangkai di dalamnya (dibatasi supaya muat di baris perintah)
  function copilotPrompt(history) {
    const msgs = recent(history);
    const text = msgs.map((m) => (m.role === 'user' ? 'Pengguna: ' : 'Robot: ') + m.text).join('\n\n').slice(-12000);
    return SYSTEM + ' Kamu tidak punya alat apa pun: jangan mencoba membaca, menulis, atau menjalankan apa pun. Balas pesan terakhir pengguna saja.\n\n' + text;
  }

  function wrap(text, fits) {
    const lines = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (fits(next)) { line = next; continue; }
        if (line) lines.push(line);
        line = word;
        while (line.length > 1 && !fits(line)) {
          let n = line.length - 1;
          while (n > 1 && !fits(line.slice(0, n))) n--;
          lines.push(line.slice(0, n)); line = line.slice(n);
        }
      }
      lines.push(line);
    }
    return lines;
  }

  async function ask(provider, cfg, history, env) {
    if (provider === 'copilot') {
      if (!env.copilot) throw new Error('Copilot hanya bisa dipakai di aplikasi desktop.');
      return env.copilot(copilotPrompt(history), cfg.model);
    }
    const req = buildRequest(provider, { key: cfg.key, model: cfg.model, history });
    const res = await env.fetch(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body), signal: AbortSignal.timeout(90000) });
    return parseReply(provider, res.status, await res.json().catch(() => null));
  }

  /* ---------- mondar-mandir ---------- */
  const SPEED = 0.6, NEAR = 1.6;
  const turn = (yaw, want, k) => yaw + Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * k;

  // pos { x, z, yaw } diubah di tempat; env: { player {x,z}, pick() -> [x,z], blocked(x,z), rnd() }
  function wander(st, pos, dt, env) {
    const rnd = env.rnd || Math.random, dx = env.player.x - pos.x, dz = env.player.z - pos.z;
    if (Math.hypot(dx, dz) < NEAR) { // didekati: berhenti dan menoleh
      st.mode = 'idle'; st.t = 2;
      pos.yaw = turn(pos.yaw, Math.atan2(dx, dz), Math.min(1, dt * 5));
      return false;
    }
    st.t = (st.t || 0) - dt;
    if (st.mode === 'walk') {
      const tx = st.tx - pos.x, tz = st.tz - pos.z, dist = Math.hypot(tx, tz);
      if (dist > 0.1 && st.t > 0) {
        pos.yaw = turn(pos.yaw, Math.atan2(tx, tz), Math.min(1, dt * 6));
        const step = Math.min(dist, SPEED * dt), x = pos.x + (tx / dist) * step, z = pos.z + (tz / dist) * step;
        if (!env.blocked(x, z)) { pos.x = x; pos.z = z; return true; }
      }
      st.mode = 'idle'; st.t = 0.5 + rnd() * 2;
      return false;
    }
    if (st.mode === 'spin') pos.yaw += dt * 5;
    if (st.t > 0) return false;
    const target = rnd() < 0.75 ? env.pick() : null;
    if (target) { st.mode = 'walk'; [st.tx, st.tz] = target; st.t = 12; } else { st.mode = 'spin'; st.t = 0.6 + rnd(); }
    return false;
  }

  // tamu: geser pos menuju posisi robot di host; true selama masih berjalan
  function follow(pos, to, dt) {
    const dx = to.x - pos.x, dz = to.z - pos.z, dist = Math.hypot(dx, dz), k = Math.min(1, dt * 8);
    pos.yaw = turn(pos.yaw, to.yaw, k);
    if (dist > 2 || dist < 0.01) { pos.x = to.x; pos.z = to.z; return false; }
    pos.x += dx * k; pos.z += dz * k;
    return dist > 0.03;
  }

  /* ---------- model 3D ---------- */
  function model(T) {
    const g = new T.Group();
    const std = (color, extra) => new T.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.4, ...extra });
    const shell = std(0xe5e7eb), dark = std(0x1f2937), glow = std(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 1.4 });
    const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    add(new T.CylinderGeometry(0.24, 0.28, 0.1, 24), dark, 0, 0.05, 0);
    add(new T.CylinderGeometry(0.17, 0.22, 0.5, 24), shell, 0, 0.35, 0);
    add(new T.BoxGeometry(0.18, 0.12, 0.02), glow, 0, 0.42, 0.2);
    add(new T.CylinderGeometry(0.05, 0.05, 0.08, 12), dark, 0, 0.64, 0);
    add(new T.BoxGeometry(0.42, 0.3, 0.32), shell, 0, 0.83, 0);
    add(new T.BoxGeometry(0.34, 0.18, 0.02), dark, 0, 0.83, 0.165);
    [-0.08, 0.08].forEach((x) => add(new T.SphereGeometry(0.032, 14, 10), glow, x, 0.85, 0.17));
    add(new T.BoxGeometry(0.12, 0.018, 0.01), glow, 0, 0.78, 0.178);
    add(new T.CylinderGeometry(0.008, 0.008, 0.14, 8), dark, 0, 1.05, 0);
    add(new T.SphereGeometry(0.035, 14, 10), glow, 0, 1.14, 0);
    [-1, 1].forEach((s) => {
      add(new T.SphereGeometry(0.05, 14, 10), dark, s * 0.23, 0.52, 0);
      add(new T.CylinderGeometry(0.035, 0.035, 0.3, 12), shell, s * 0.26, 0.37, 0).rotation.z = s * 0.18;
      add(new T.CylinderGeometry(0.06, 0.06, 0.05, 16), dark, s * 0.235, 0.85, 0).rotation.z = Math.PI / 2;
    });
    return g;
  }

  /* ---------- layar obrolan 3D ---------- */
  const W = 1000, H = 680, LOG_W = 940, LOG_H = 400, LINE = 30, VISIBLE = Math.floor((LOG_H - 20) / LINE), FONT = '22px Segoe UI, system-ui, sans-serif';
  const KEY = 'dd-robot';

  // o: { s3d, store, fetch, copilot(prompt, model) }
  function create(o) {
    const s3d = o.s3d;
    let saved = { provider: o.copilot ? 'copilot' : 'gemini', keys: {}, models: {} };
    const history = [];
    let busy = false, version = 0, scroll = 0, setup = false, measure = null, lines = [];
    const ready = o.store ? o.store.get(KEY).then((r) => { if (r[KEY]) saved = { ...saved, ...r[KEY] }; changed(); }).catch(() => {}) : Promise.resolve();
    const persist = () => { if (o.store) Promise.resolve(o.store.set({ [KEY]: saved })).catch(() => {}); };
    const cfg = () => ({ key: saved.keys[saved.provider] || '', model: saved.models[saved.provider] || '' });
    const needsKey = () => saved.provider !== 'copilot' && !cfg().key;

    function changed() {
      version++;
      measure = measure || document.createElement('canvas').getContext('2d');
      measure.font = FONT;
      const fits = (s) => measure.measureText(s).width <= LOG_W - 40;
      lines = [];
      history.forEach((m) => {
        const color = m.error ? '#fca5a5' : m.role === 'user' ? '#93c5fd' : '#e6e8ee';
        wrap((m.role === 'user' ? 'Kamu: ' : 'Robot: ') + m.text, fits).forEach((text) => lines.push({ text, color }));
        lines.push({ text: '', color });
      });
      if (busy) lines.push({ text: 'Robot sedang berpikir…', color: '#fde68a' });
      s3d.redraw();
    }
    const maxScroll = () => Math.max(0, lines.length - VISIBLE);

    async function send(text) {
      const q = String(text || '').trim();
      if (!q || busy) return;
      if (needsKey()) { setup = true; changed(); return; }
      const provider = saved.provider;
      history.push({ role: 'user', text: q }); busy = true; scroll = 0; s3d.set('robot-q', ''); changed();
      try { history.push({ role: 'assistant', text: await ask(provider, cfg(), history, o) }); }
      catch (e) {
        // pertanyaan yang gagal tidak ikut dikirim lagi
        history[history.length - 1].error = true;
        history.push({ role: 'assistant', error: true, text: (e && e.message) || 'Gagal bertanya' });
      }
      busy = false; changed();
      // tampilkan jawaban dari baris pertamanya
      const last = history[history.length - 1];
      scroll = Math.max(0, Math.min(maxScroll(), wrap('Robot: ' + last.text, (s) => measure.measureText(s).width <= LOG_W - 40).length + 1 - VISIBLE));
      changed();
    }

    function drawSetup(ui) {
      const p = saved.provider, info = PROVIDERS[p];
      if (p === 'copilot') {
        ui.label('info', o.copilot ? 'Memakai GitHub Copilot CLI yang sudah login di komputer ini.' : 'Copilot hanya bisa dipakai di aplikasi desktop.', { x: 0, y: 110, w: 760, h: 52, size: 22 });
        ui.label('info2', 'Tidak perlu API key. Model boleh dikosongkan.', { x: 0, y: 48, w: 760, h: 44, size: 20, color: '#94a3b8' });
      } else {
        ui.label('info', info.keyHint, { x: 0, y: 140, w: 760, h: 44, size: 21 });
        ui.field('robot-key', { x: 0, y: 70, w: 760, placeholder: cfg().key ? 'Key tersimpan · isi untuk mengganti' : 'Tempel API key di sini', mask: true, max: 300 });
      }
      ui.field('robot-model', { x: 0, y: -20, w: 760, value: cfg().model, placeholder: info.model ? 'Model (bawaan: ' + info.model + ')' : 'Model (opsional)', max: 80 });
      const save = () => {
        const key = p === 'copilot' ? '' : ui.get('robot-key').trim(), m = ui.get('robot-model').trim();
        if (key) saved.keys[p] = key;
        saved.models[p] = m;
        persist(); setup = needsKey(); ui.set('robot-key', ''); changed();
      };
      ui.button('save', { x: -130, y: -110, w: 220, label: 'Simpan', color: '#15803d', onClick: save });
      if (saved.keys[p]) ui.button('forget', { x: 130, y: -110, w: 220, label: 'Hapus key', color: '#7f1d1d', onClick: () => { delete saved.keys[p]; persist(); changed(); } });
      if (p !== 'copilot') ui.label('warn', 'Key disimpan di perangkat ini dan pertanyaanmu dikirim ke penyedia AI.', { x: 0, y: -190, w: 760, h: 40, size: 18, color: '#fbbf24' });
    }

    function drawChat(ui) {
      scroll = Math.max(0, Math.min(maxScroll(), scroll));
      const end = lines.length - scroll, shown = lines.slice(Math.max(0, end - VISIBLE), end);
      ui.add('log', {
        pos: [0, 20, 0], sig: version + '|' + scroll,
        make: (k) => k.plate(LOG_W, LOG_H, 14, '#151a28', (g) => {
          if (!history.length && !busy) k.write(g, 'Halo! Mau tanya apa?', LOG_W / 2, LOG_H / 2, { size: 30, color: '#94a3b8' });
          shown.forEach((l, i) => k.write(g, l.text, 20, 24 + i * LINE, { size: 22, color: l.color, align: 'left' }));
        }),
      });
      ui.field('robot-q', { x: -90, y: -225, w: 740, placeholder: 'Tulis pertanyaan lalu tekan Enter', max: 2000, onEnter: send });
      ui.button('send', { x: 390, y: -225, w: 160, label: busy ? '…' : 'Kirim', color: '#15803d', disabled: busy, onClick: () => send(ui.get('robot-q')) });
      ui.button('up', { x: -440, y: -295, w: 60, h: 48, label: '▲', onClick: () => { scroll += 5; } });
      ui.button('down', { x: -370, y: -295, w: 60, h: 48, label: '▼', onClick: () => { scroll -= 5; } });
      const answer = [...history].reverse().find((m) => m.role === 'assistant' && !m.error);
      ui.button('copy', { x: -220, y: -295, w: 200, h: 48, label: 'Salin jawaban', size: 20, disabled: !answer, onClick: () => navigator.clipboard.writeText(answer.text).catch(() => {}) });
      ui.button('clear', { x: 10, y: -295, w: 200, h: 48, label: 'Hapus obrolan', size: 20, disabled: busy || !history.length, onClick: () => { history.length = 0; scroll = 0; changed(); } });
    }

    function draw(ui) {
      Object.entries(PROVIDERS).forEach(([id, p], i) => {
        ui.button('p-' + id, { x: -390 + i * 150, y: 280, w: 140, h: 52, label: p.name, on: saved.provider === id, disabled: busy, onClick: () => { saved.provider = id; setup = needsKey(); ui.set('robot-key', ''); ui.set('robot-model', cfg().model); persist(); changed(); } });
      });
      ui.button('setup', { x: 260, y: 280, w: 150, h: 52, label: setup ? 'Obrolan' : 'Atur', onClick: () => { setup = !setup; changed(); } });
      ui.button('close', { x: 415, y: 280, w: 120, h: 52, label: '✕ Tutup', color: '#7f1d1d', onClick: ui.close });
      if (setup) drawSetup(ui); else drawChat(ui);
    }

    function page() {
      ready.then(() => { setup = needsKey(); changed(); });
      return { id: 'robot', size: [W, H], draw, onWheel: (d) => { scroll -= d * 3; } };
    }

    return { page, send };
  }

  const api = { PROVIDERS, buildRequest, parseReply, copilotPrompt, recent, wrap, ask, model, create, wander, follow };
  if (typeof window !== 'undefined') window.DDRobot = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

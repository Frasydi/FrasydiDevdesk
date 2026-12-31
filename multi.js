/* Klien multiplayer: koneksi ke server (DD_CONFIG.server), status & alert, log (L), dan HP chat (F). Protokol: server/AGENTS.md */
(() => {
  const URL0 = (window.DD_CONFIG && window.DD_CONFIG.server) || '';
  const EMOTES = { wave: '👋', nod: '🙆', shake: '🙅', clap: '👏', laugh: '😂', thumbsup: '👍', think: '🤔', dance: '💃', heart: '❤️', smile: '🙂', sad: '😢', angry: '😠', surprise: '😮', question: '❓' };
  const EMOTE_NAME = { wave: 'Lambai', nod: 'Angguk', shake: 'Geleng', clap: 'Tepuk', laugh: 'Tawa', thumbsup: 'Jempol', think: 'Mikir', dance: 'Joget', heart: 'Cinta', smile: 'Senyum', sad: 'Sedih', angry: 'Marah', surprise: 'Kaget', question: 'Tanya' };

  const el = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'style') Object.assign(e.style, v);
      else if (k.startsWith('on') || k === 'value' || k === 'disabled') e[k] = v;
      else e.setAttribute(k, v);
    }
    kids.flat().forEach((c) => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
    return e;
  };
  const hhmm = (ts) => new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const hhmmss = (ts) => new Date(ts).toLocaleTimeString('id-ID', { hour12: false });

  const css = `
.mp-ico{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;vertical-align:-.12em;margin-left:.45em;flex:none}.mp-fl b .mp-ico{width:24px;height:24px;margin:0;stroke:#34d399}#mp-chip u{display:inline-flex;align-items:center;text-decoration:none;padding:1px 7px;border-radius:99px;background:rgba(124,92,255,.25);border:1px solid #7c5cff;letter-spacing:1px}#mp-chip u:hover{background:rgba(124,92,255,.5)}#mp-chip{position:fixed;left:12px;top:12px;z-index:60;display:flex;align-items:center;gap:7px;padding:5px 12px;border-radius:99px;background:rgba(15,17,23,.82);backdrop-filter:blur(6px);border:1px solid #2c3550;color:#e6e8ee;font:12px ui-monospace,Consolas,monospace;cursor:pointer}
#mp-chip i{width:9px;height:9px;border-radius:50%;background:#6b7280}
#mp-chip.online i{background:#34d399;box-shadow:0 0 8px #34d399}#mp-chip.connecting i{background:#fbbf24;animation:mpb 1s infinite}#mp-chip.error i{background:#f87171;box-shadow:0 0 8px #f87171}
@keyframes mpb{50%{opacity:.3}}
#mp-alert{position:fixed;left:50%;top:54px;transform:translateX(-50%);z-index:75;display:none;align-items:center;gap:10px;padding:9px 16px;border-radius:12px;background:rgba(60,15,20,.95);border:1px solid #f87171;color:#fff;font:13px system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.45)}
#mp-alert.on{display:flex}#mp-alert kbd{background:#fff;color:#000;border-radius:4px;padding:1px 6px;font:700 12px ui-monospace,monospace}
#mp-alert button{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:6px;padding:3px 9px;cursor:pointer}
#mp-logs{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;background:rgba(3,5,10,.6);backdrop-filter:blur(3px)}
#mp-logs.on{display:flex}
.mp-lw{width:min(760px,94vw);height:min(520px,84vh);display:flex;flex-direction:column;background:#0b0e18;border:1px solid #2c3550;border-radius:14px;overflow:hidden;color:#e6e8ee}
.mp-lh{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid #1d2438;font:600 13px ui-monospace,Consolas,monospace}.mp-lh .sp{flex:1}
.mp-lh button,.mp-ph button.mini{background:rgba(255,255,255,.06);border:1px solid #2c3550;color:#e6e8ee;border-radius:6px;padding:3px 10px;cursor:pointer;font:12px system-ui}
.mp-ls{padding:8px 14px;font:12px ui-monospace,Consolas,monospace;color:#8f9ab8;border-bottom:1px solid #1d2438;word-break:break-all}
.mp-lb{flex:1;overflow:auto;padding:8px 14px;font:12px/1.6 ui-monospace,Consolas,monospace}
.mp-lb div{white-space:pre-wrap;word-break:break-all}.mp-lb .t{color:#6b7280;margin-right:8px}.mp-lb .ok{color:#34d399}.mp-lb .err{color:#f87171}.mp-lb .warn{color:#fbbf24}.mp-lb .info{color:#cbd5e1}.mp-lb .tx{color:#7dd3fc}.mp-lb .rx{color:#c4b5fd}
#mp-phone{position:fixed;right:22px;bottom:22px;z-index:80;width:310px;height:560px;max-height:calc(100vh - 44px);display:none;flex-direction:column;background:#0d1220;border:3px solid #1f2a44;border-radius:34px;box-shadow:0 18px 60px rgba(0,0,0,.6);overflow:hidden;color:#e6e8ee;font:13px system-ui,sans-serif}
#mp-phone.on{display:flex}
.mp-notch{height:22px;flex:none;display:flex;justify-content:center;align-items:center}.mp-notch b{width:70px;height:6px;border-radius:9px;background:#1f2a44}
.mp-ph{display:flex;align-items:center;gap:8px;padding:6px 14px 8px;flex:none}.mp-ph strong{flex:1;font-size:14px}
.mp-dot{width:9px;height:9px;border-radius:50%;background:#6b7280}.mp-dot.online{background:#34d399}.mp-dot.error{background:#f87171}.mp-dot.connecting{background:#fbbf24}
.mp-chips{display:flex;gap:6px;overflow-x:auto;padding:0 12px 8px;flex:none}
.mp-chips button{flex:none;border:1px solid #2c3550;background:rgba(255,255,255,.05);color:#cbd5e1;border-radius:99px;padding:3px 11px;cursor:pointer;font-size:12px;position:relative}
.mp-chips button.on{background:#2563eb;border-color:#3b82f6;color:#fff}.mp-chips .un{background:#ef4444;color:#fff;border-radius:99px;font-size:10px;padding:0 5px;margin-left:5px}
.mp-body{flex:1;min-height:0;overflow:auto;padding:4px 12px 10px;display:flex;flex-direction:column;gap:6px}
.mp-msg{max-width:82%;padding:6px 10px;border-radius:14px;background:#1b2440;align-self:flex-start;word-break:break-word}
.mp-msg.me{align-self:flex-end;background:#2563eb}.mp-msg small{display:block;opacity:.6;font-size:10px;margin-bottom:1px}
.mp-sys{align-self:center;color:#8f9ab8;font-size:11px;text-align:center}
.mp-typing{height:16px;padding:0 14px;color:#8f9ab8;font-size:11px;flex:none}
.mp-comp{display:flex;gap:6px;padding:8px 10px;flex:none;border-top:1px solid #1d2438}
.mp-comp input,.mp-f input,.mp-f select{flex:1;min-width:0;background:#070a12;border:1px solid #2c3550;border-radius:99px;color:#fff;padding:7px 12px;outline:0;font:13px system-ui}
.mp-f select{border-radius:8px;padding:6px}.mp-comp button,.mp-btn{background:#2563eb;border:0;color:#fff;border-radius:99px;padding:6px 14px;cursor:pointer}
.mp-btn.alt{background:#1b2440;border:1px solid #2c3550}.mp-btn.red{background:#b91c1c}.mp-btn:disabled,.mp-comp button:disabled{opacity:.4}
.mp-f{display:flex;gap:6px;align-items:center}.mp-card{background:#111a30;border:1px solid #1d2438;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px}
.mp-pl{display:flex;align-items:center;gap:8px;padding:5px 2px}.mp-pl span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#mp-gaze{position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:65;display:none;padding:6px 16px;border-radius:99px;background:rgba(217,119,6,.92);color:#fff;font:600 13px system-ui;pointer-events:none;box-shadow:0 4px 18px rgba(217,119,6,.45)}#mp-gaze.on{display:block}#mp-emo{position:fixed;left:50%;bottom:28px;transform:translateX(-50%) translateY(20px);z-index:75;display:none;flex-direction:column;gap:8px;padding:12px 14px;border-radius:18px;background:rgba(15,17,23,.9);backdrop-filter:blur(10px);border:1px solid #3a4258;box-shadow:0 12px 40px rgba(0,0,0,.5);opacity:0;transition:.15s}#mp-emo.on{display:flex;opacity:1;transform:translateX(-50%)}.mp-eh{display:flex;justify-content:space-between;align-items:center;color:#cbd5e1;font:600 12px system-ui}.mp-eh kbd{font:700 10px ui-monospace,Consolas,monospace;padding:1px 6px;border-radius:4px;border:1px solid #4a5688;background:#222844;color:#cfd6ff}.mp-eg{display:grid;grid-template-columns:repeat(7,1fr);gap:8px}@media(max-width:720px){.mp-eg{grid-template-columns:repeat(4,1fr)}}.mp-em{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.mp-em button,.mp-eg button{background:#111a30;border:1px solid #1d2438;border-radius:12px;padding:8px 2px;cursor:pointer;color:#cbd5e1;font-size:10px;display:flex;flex-direction:column;align-items:center;gap:2px}.mp-em button b,.mp-eg button b{font-size:26px;font-weight:400}.mp-em button:hover,.mp-eg button:hover{border-color:#3b82f6;background:#18264a}
.mp-nav{display:flex;flex:none;border-top:1px solid #1d2438;background:#0a0e1a}.mp-nav button{flex:1;background:none;border:0;color:#8f9ab8;padding:9px 0 12px;cursor:pointer;font-size:11px}.mp-nav button.on{color:#60a5fa}.mp-nav b{display:block;font-size:17px;font-weight:400}
#mp-float{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:70;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.mp-fl{display:flex;align-items:center;gap:8px;padding:6px 14px;border-radius:99px;background:rgba(10,12,20,.88);border:1px solid #3a4258;color:#fff;font:13px system-ui;animation:mpf 2.6s forwards}.mp-fl b{font-size:26px;font-weight:400}
@keyframes mpf{0%{opacity:0;transform:translateY(14px)}12%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0;transform:translateY(-22px)}}
`;
  (document.head || document.documentElement).append(el('style', {}, css));

  /* ---------- state ---------- */
  const S = { status: URL0 ? 'connecting' : 'off', ws: null, tries: 0, timer: 0, pingT: 0, lastPong: 0, logs: [], me: null, room: null, players: new Map(), chats: { room: [] }, unread: {}, typing: {}, target: 'room', screen: 'chat', phone: false, lastErr: '', closeInfo: '', since: 0 };
  const myName = () => (localStorage.getItem('dd.mp.name') || '').trim() || 'Tamu';
  const myAvatar = () => { try { return window.DDRoom ? DDRoom.playerCfg : {}; } catch { return {}; } };
  const nameOf = (id) => (S.players.get(id) || {}).name || 'Pemain';

  /* ---------- log ---------- */
  const logsBody = el('div', { class: 'mp-lb' }), logsStat = el('div', { class: 'mp-ls' });
  const log = (lvl, msg) => {
    S.logs.push({ ts: Date.now(), lvl, msg });
    if (S.logs.length > 400) S.logs.shift();
    if (logsOpen()) drawLogs(true);
  };
  const logsEl = el('div', { id: 'mp-logs' });
  const logsOpen = () => logsEl.classList.contains('on');
  function drawLogs(keep) {
    const stick = !keep || logsBody.scrollTop + logsBody.clientHeight >= logsBody.scrollHeight - 30;
    logsStat.textContent = `Status: ${LABEL[S.status]} · server: ${URL0 || '(belum diatur)'}${S.closeInfo ? ' · ' + S.closeInfo : ''}`;
    logsBody.textContent = '';
    if (!S.logs.length) logsBody.append(el('div', { class: 'info' }, URL0 ? 'Belum ada log.' : 'Multiplayer belum diatur. Isi DD_SERVER_URL di file .env (mis. ws://IP-SERVER:8787/ws) lalu build ulang (node build-config.js).'));
    for (const l of S.logs) logsBody.append(el('div', { class: l.lvl }, el('span', { class: 't' }, hhmmss(l.ts)), l.msg));
    if (stick) logsBody.scrollTop = logsBody.scrollHeight;
  }
  logsEl.append(el('div', { class: 'mp-lw' },
    el('div', { class: 'mp-lh' }, '📜 Log Multiplayer', el('span', { class: 'sp' }), el('button', { onclick: () => connect(true) }, 'Coba lagi'),
      el('button', { onclick: () => { navigator.clipboard.writeText(S.logs.map((l) => hhmmss(l.ts) + ' ' + l.msg).join('\n')).catch(() => {}); } }, 'Salin'),
      el('button', { onclick: () => { S.logs.length = 0; drawLogs(); } }, 'Bersihkan'), el('button', { onclick: () => toggleLogs(false) }, 'Tutup (Esc)')), logsStat, logsBody));
  logsEl.addEventListener('mousedown', (e) => { if (e.target === logsEl) toggleLogs(false); });
  const voice = (fn, ...a) => { const V = window.DDVoice; if (V && V[fn]) try { V[fn](...a); } catch (e) { log('err', 'Suara: ' + e.message); } };
  const lounge = (fn, ...a) => { const L = window.DDRoom && window.DDRoom.lounge; if (L && L[fn]) L[fn](...a); };
  /* ---------- bar emot (tombol G) ---------- */
  const gazeEl = el('div', { id: 'mp-gaze' });
  const emoEl = el('div', { id: 'mp-emo' }, el('div', { class: 'mp-eh' }, 'Emot & gerakan', el('kbd', {}, 'G / Esc')),
    el('div', { class: 'mp-eg' }, Object.entries(EMOTES).map(([k, ic]) => el('button', { onclick: () => playEmote(k) }, el('b', {}, ic), EMOTE_NAME[k]))));
  const emoOpen = () => emoEl.classList.contains('on');
  function playEmote(k) {
    if (window.DDRoom && DDRoom.emote) DDRoom.emote(k);
    showEmote(null, k);
    if (S.room && S.status === 'online') send({ t: 'emote', name: k });
    toggleEmo(false);
  }
  function toggleEmo(on) {
    const v = on ?? !emoOpen(); emoEl.classList.toggle('on', v);
    if (v) { releaseMouse(); if (S.phone) togglePhone(false); }
  }
  const SVGP = { copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', check: '<path d="m5 12.5 4.5 4.5L19 7"/>' };
  const svg = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'mp-ico'); s.innerHTML = SVGP[id]; return s; };
  function copyCode() {
    const c = S.room && S.room.code; if (!c) return;
    const done = () => { const f = el('div', { class: 'mp-fl' }, el('b', {}, svg('check')), 'Kode ' + c + ' tersalin'); floatEl.append(f); setTimeout(() => f.remove(), 2700); };
    const fallback = () => { const ta = el('textarea', { style: { position: 'fixed', opacity: 0 } }); ta.value = c; document.body.append(ta); ta.select(); try { document.execCommand('copy'); done(); } catch { log('warn', 'Gagal menyalin kode'); } ta.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c).then(done, fallback); else fallback();
  }
  function releaseMouse() { if (document.pointerLockElement) document.exitPointerLock(); }
  function toggleLogs(on) { logsEl.classList.toggle('on', on ?? !logsOpen()); if (logsOpen()) { releaseMouse(); drawLogs(); } }

  /* ---------- status chip & alert ---------- */
  const LABEL = { off: 'belum diatur', connecting: 'menyambung…', online: 'terkonek', error: 'tidak terkonek' };
  const chip = el('div', { id: 'mp-chip', title: 'Klik atau tekan L untuk melihat log', onclick: () => toggleLogs() });
  const alertEl = el('div', { id: 'mp-alert' });
  function setStatus(s) {
    S.status = s;
    chip.className = s; chip.textContent = '';
    chip.append(el('i'), 'Multiplayer: ' + LABEL[s] + (s === 'online' && S.room ? ' · ' : ''));
    if (s === 'online' && S.room) chip.append(el('u', { title: 'Klik untuk menyalin kode room', onclick: (e) => { e.stopPropagation(); copyCode(); } }, S.room.code, svg('copy')));
    alertEl.className = s === 'error' ? 'on' : '';
    alertEl.textContent = '';
    if (s === 'error') alertEl.append('⚠ Server multiplayer tidak terkonek. Tekan ', el('kbd', {}, 'L'), ' untuk lihat log', el('button', { onclick: () => connect(true) }, 'Coba lagi'));
    if (logsOpen()) drawLogs(true);
    renderPhone();
  }

  /* ---------- koneksi ---------- */
  const send = (o) => {
    if (!S.ws || S.ws.readyState !== 1) return false;
    S.ws.send(JSON.stringify(o));
    log('tx', '→ ' + o.t + (o.t === 'rtc' ? ' ' + o.kind : ''));
    return true;
  };
  function schedule() {
    clearTimeout(S.timer);
    const d = Math.min(30000, 2000 * 2 ** Math.min(S.tries, 4));
    S.tries++;
    log('warn', `Mencoba lagi dalam ${Math.round(d / 1000)} dtk (percobaan ke-${S.tries})`);
    S.timer = setTimeout(() => connect(), d);
  }
  function connect(manual) {
    if (!URL0) return;
    clearTimeout(S.timer);
    if (S.ws && S.ws.readyState < 2) { if (!manual) return; try { S.ws.close(); } catch { /* sudah tertutup */ } }
    if (manual) S.tries = 0;
    setStatus(S.status === 'error' ? 'error' : 'connecting');
    const url = URL0 + (URL0.includes('?') ? '&' : '?') + 'v=1';
    log('info', 'Menyambung ke ' + url + ' · origin klien: ' + location.origin);
    let ws, opened = false;
    try { ws = new WebSocket(url); } catch (e) { log('err', 'URL tidak valid: ' + e.message); S.closeInfo = 'URL tidak valid'; setStatus('error'); return; }
    S.ws = ws;
    ws.onopen = () => {
      opened = true; S.tries = 0; S.closeInfo = ''; S.lastPong = Date.now();
      log('ok', 'Terhubung');
      clearInterval(S.pingT); S.pingT = setInterval(() => { if (Date.now() - S.lastPong > 50000) { log('err', 'Tidak ada balasan dari server >50 dtk, memutus'); try { ws.close(); } catch { /* abaikan */ } return; } send({ t: 'ping' }); }, 20000);
      setStatus('online');
      if (S.room) { log('info', 'Masuk ulang ke room ' + S.room.code); send({ t: 'join', code: S.room.code, name: myName(), avatar: myAvatar() }); }
    };
    ws.onerror = () => log('err', 'Error WebSocket. Penyebab umum: server mati, alamat/port salah, firewall menutup port, atau server menolak handshake (HTTP 403 di log server = origin "' + location.origin + '" belum ada di ALLOWED_ORIGINS server).');
    ws.onclose = (e) => {
      clearInterval(S.pingT);
      if (S.ws !== ws) return;
      S.closeInfo = `kode ${e.code}${e.reason ? ' (' + e.reason + ')' : ''}`;
      log(opened ? 'warn' : 'err', (opened ? 'Koneksi terputus: ' : 'Gagal tersambung: ') + S.closeInfo + (e.code === 1008 ? ' — versi protokol/origin ditolak server' : ''));
      S.players.clear(); voice('reset');
      setStatus('error');
      schedule();
    };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { log('warn', '← frame bukan JSON'); return; }
      S.lastPong = Date.now();
      if (m.t !== 'state' && m.t !== 'pong') log('rx', '← ' + m.t + (m.t === 'error' ? ` ${m.code}: ${m.msg || ''}` : ''));
      onMsg(m);
    };
  }

  /* ---------- pesan server ---------- */
  const sys = (text) => { (S.chats.room = S.chats.room || []).push({ sys: true, text, ts: Date.now() }); renderPhone(); };
  const keyOf = (m) => (m.to == null ? 'room' : m.from === S.me ? m.to : m.from);
  function onMsg(m) {
    switch (m.t) {
      case 'joined':
        S.me = m.id; S.room = { code: m.code, host: m.host, table: m.table }; lounge('enter', m.table, m.code); lounge('sync', m.players, m.id); S.autoTry = 0; lounge('autoSit'); voice('joined', m.ice, m.players, m.id);
        S.players = new Map((m.players || []).map((p) => [p.id, p]));
        S.chats = { room: (m.history || []).slice() }; S.unread = {}; S.target = 'room';
        sys('Masuk room ' + m.code); setStatus(S.status); break;
      case 'player_join': S.players.set(m.player.id, m.player); lounge('add', m.player); voice('join'); sys(m.player.name + ' masuk'); break;
      case 'rtc': voice('rtc', m); break;
      case 'talk': voice('talk', m.id, m.to); break;
      case 'speaking': lounge('speaking', m.id, !!m.on); break;
      case 'player_leave': { lounge('drop', m.id); voice('leave', m.id); const n = nameOf(m.id); S.players.delete(m.id); delete S.typing[m.id]; if (S.target === m.id) S.target = 'room'; sys(n + ' keluar'); break; }
      case 'host': if (S.room) S.room.host = m.id; renderPhone(); break;
      case 'table': if (S.room) S.room.table = { shape: m.shape, seats: m.seats }; if (S.room) lounge('table', S.room.table); renderPhone(); break;
      case 'chat': {
        const k = keyOf(m.msg); (S.chats[k] = S.chats[k] || []).push(m.msg);
        if (m.msg.from !== S.me && !(S.phone && S.screen === 'chat' && S.target === k)) S.unread[k] = (S.unread[k] || 0) + 1;
        if (S.typing[m.msg.from]) delete S.typing[m.msg.from];
        renderPhone(); break;
      }
      case 'typing': {
        if (m.id === S.me) break;
        clearTimeout((S.typing[m.id] || {}).t);
        if (m.on) S.typing[m.id] = { to: m.to || null, t: setTimeout(() => { delete S.typing[m.id]; renderPhone(); }, 4000) }; else delete S.typing[m.id];
        renderPhone(); break;
      }
      case 'emote': if (m.id === S.me) break; showEmote(m.id, m.name); lounge('emote', m.id, m.name); break;
      case 'state': lounge('state', m.players, S.me); break;
      case 'seat': if (m.id === S.me) lounge('seatMe', m.seat); else lounge('seatOf', m.id, m.seat); break;
      case 'error': if (m.code === 'seat_taken' && S.autoTry != null && ++S.autoTry <= 3) { lounge('autoSit'); break; } S.lastErr = m.code + (m.msg ? ': ' + m.msg : ''); log('err', 'Server: ' + S.lastErr); renderPhone(); break;
      default: break;
    }
  }
  const floatEl = el('div', { id: 'mp-float' });
  function showEmote(id, name) {
    const f = el('div', { class: 'mp-fl' }, el('b', {}, EMOTES[name] || '❔'), (id === S.me || id === null ? 'Kamu' : nameOf(id)) + ' · ' + (EMOTE_NAME[name] || name));
    floatEl.append(f); setTimeout(() => f.remove(), 2700);
  }

  /* ---------- HP ---------- */
  const phone = el('div', { id: 'mp-phone' });
  const input = el('input', { placeholder: 'Ketik pesan…', maxlength: 300, autocomplete: 'off' });
  const sendBtn = el('button', {}, 'Kirim');
  let typingSent = 0, typingOff = 0;
  const sendTyping = (on) => { if (S.room) send({ t: 'typing', ...(S.target !== 'room' ? { to: S.target } : {}), on }); };
  input.addEventListener('input', () => {
    if (Date.now() - typingSent > 2000) { typingSent = Date.now(); sendTyping(true); }
    clearTimeout(typingOff); typingOff = setTimeout(() => { typingSent = 0; sendTyping(false); }, 2500);
  });
  const doSend = () => {
    const text = input.value.trim();
    if (!text) return;
    if (!S.room) { S.lastErr = 'Masuk room dulu (tab Room)'; renderPhone(); return; }
    if (send({ t: 'chat', text, ...(S.target !== 'room' ? { to: S.target } : {}) })) { input.value = ''; sendTyping(false); typingSent = 0; } else { S.lastErr = 'Server tidak terkonek'; renderPhone(); }
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSend(); } });
  sendBtn.onclick = doSend;
  const nameIn = el('input', { placeholder: 'Nama kamu', maxlength: 20 }), codeIn = el('input', { placeholder: 'KODE', maxlength: 6, style: { textTransform: 'uppercase', letterSpacing: '2px', textAlign: 'center' } });
  const shapeSel = el('select', {}, el('option', { value: 'bulat' }, 'Meja bulat'), el('option', { value: 'kotak' }, 'Meja kotak'));
  const seatSel = el('select', {}, [2, 3, 4, 5, 6, 8, 10, 12].map((n) => el('option', { value: n }, n + ' kursi')));
  seatSel.value = '6';
  nameIn.value = localStorage.getItem('dd.mp.name') || '';
  nameIn.addEventListener('input', () => localStorage.setItem('dd.mp.name', nameIn.value.trim()));

  const body = el('div', { class: 'mp-body' }), chips = el('div', { class: 'mp-chips' }), typingEl = el('div', { class: 'mp-typing' }), comp = el('div', { class: 'mp-comp' }, input, sendBtn);
  const head = el('div', { class: 'mp-ph' }), nav = el('div', { class: 'mp-nav' });
  phone.append(el('div', { class: 'mp-notch' }, el('b')), head, chips, body, typingEl, comp, nav);

  function renderPhone() {
    if (!S.phone) return;
    head.textContent = '';
    head.append(el('i', { class: 'mp-dot ' + S.status }), el('strong', S.room ? { style: { cursor: 'pointer' }, title: 'Klik untuk menyalin kode', onclick: copyCode } : {}, S.room ? ['Room ' + S.room.code, svg('copy')] : 'HP'), el('button', { class: 'mini', onclick: () => toggleLogs(true) }, 'Log'), el('button', { class: 'mini', onclick: () => togglePhone(false) }, '✕'));
    const chat = S.screen === 'chat';
    chips.style.display = chat ? '' : 'none'; comp.style.display = chat ? '' : 'none'; typingEl.style.display = chat ? '' : 'none';
    nav.textContent = '';
    [['chat', '💬', 'Chat'], ['room', '👥', 'Room']].forEach(([k, ic, t]) => {
      const n = k === 'chat' ? Object.values(S.unread).reduce((a, b) => a + b, 0) : 0;
      nav.append(el('button', { class: S.screen === k ? 'on' : '', onclick: () => { S.screen = k; if (k === 'chat') S.unread[S.target] = 0; renderPhone(); } }, el('b', {}, ic), t + (n ? ' (' + n + ')' : '')));
    });
    if (S.screen === 'chat') drawChat(); else if (S.screen === 'room') drawRoom();;
  }
  function drawChat() {
    chips.textContent = '';
    const tabs = [['room', '# Room'], ...[...S.players.values()].filter((p) => p.id !== S.me).map((p) => [p.id, '@ ' + p.name])];
    for (const [k, t] of tabs) chips.append(el('button', { class: S.target === k ? 'on' : '', onclick: () => { S.target = k; S.unread[k] = 0; renderPhone(); input.focus(); } }, t, S.unread[k] ? el('span', { class: 'un' }, S.unread[k]) : null));
    S.unread[S.target] = 0;
    body.textContent = '';
    const list = S.chats[S.target] || [];
    if (!S.room) body.append(el('div', { class: 'mp-sys' }, S.status === 'online' ? 'Belum di room. Buka tab Room untuk masuk atau membuat room.' : 'Server ' + LABEL[S.status] + '. Tekan L untuk log.'));
    else if (!list.length) body.append(el('div', { class: 'mp-sys' }, S.target === 'room' ? 'Belum ada pesan di room.' : 'Pesan pribadi ke ' + nameOf(S.target) + ' (hanya kalian berdua).'));
    for (const m of list) {
      if (m.sys) { if (S.target === 'room') body.append(el('div', { class: 'mp-sys' }, m.text)); continue; }
      body.append(el('div', { class: 'mp-msg' + (m.from === S.me ? ' me' : '') }, el('small', {}, (m.from === S.me ? 'Kamu' : nameOf(m.from)) + ' · ' + hhmm(m.ts)), m.text));
    }
    body.scrollTop = body.scrollHeight;
    const who = Object.entries(S.typing).filter(([, v]) => (S.target === 'room' ? !v.to : S.typing && v.to === S.me)).map(([id]) => nameOf(id));
    typingEl.textContent = S.lastErr ? '⚠ ' + S.lastErr : who.length ? who.join(', ') + ' sedang mengetik…' : '';
    sendBtn.disabled = !S.room || S.status !== 'online';
  }
  function drawRoom() {
    body.textContent = '';
    const on = S.status === 'online';
    if (!on) body.append(el('div', { class: 'mp-card' }, el('div', {}, 'Server ' + LABEL[S.status] + (URL0 ? '' : ' — isi DD_SERVER_URL di .env')), el('button', { class: 'mp-btn alt', onclick: () => toggleLogs(true) }, 'Lihat log (L)'), URL0 ? el('button', { class: 'mp-btn', onclick: () => connect(true) }, 'Coba lagi') : null));
    if (!S.room) {
      codeIn.value = codeIn.value.toUpperCase();
      body.append(el('div', { class: 'mp-card' }, el('b', {}, 'Profil'), nameIn,
        el('b', {}, 'Gabung room'), el('div', { class: 'mp-f' }, codeIn, el('button', { class: 'mp-btn', disabled: !on, onclick: () => { S.lastErr = ''; send({ t: 'join', code: codeIn.value.trim().toUpperCase(), name: myName(), avatar: myAvatar() }); } }, 'Gabung')),
        el('b', {}, 'Buat room baru'), el('div', { class: 'mp-f' }, shapeSel, seatSel),
        el('button', { class: 'mp-btn', disabled: !on, onclick: () => { S.lastErr = ''; send({ t: 'create', name: myName(), avatar: myAvatar(), table: { shape: shapeSel.value, seats: +seatSel.value } }); } }, 'Buat room'),
        S.lastErr ? el('div', { style: { color: '#f87171' } }, '⚠ ' + S.lastErr) : null));
      return;
    }
    const host = S.room.host === S.me;
    body.append(el('div', { class: 'mp-card' }, el('b', {}, 'Kode room'),
      el('div', { style: { font: '700 26px ui-monospace,monospace', letterSpacing: '4px', textAlign: 'center', cursor: 'pointer' }, title: 'Klik untuk menyalin', onclick: copyCode }, S.room.code, svg('copy')),
      el('div', { style: { color: '#8f9ab8', fontSize: '11px' } }, 'Meja ' + S.room.table.shape + ' · ' + S.room.table.seats + ' kursi' + (host ? ' · kamu host' : '')),
      host ? el('div', { class: 'mp-f' }, shapeSel, seatSel, el('button', { class: 'mp-btn alt', onclick: () => send({ t: 'table', shape: shapeSel.value, seats: +seatSel.value }) }, 'Ubah')) : null,
      el('button', { class: 'mp-btn red', onclick: () => { send({ t: 'leave' }); lounge('exit'); voice('reset'); S.room = null; S.me = null; S.players.clear(); S.chats = { room: [] }; setStatus(S.status); } }, 'Keluar room')));
    body.append(el('div', { class: 'mp-card' }, el('b', {}, 'Pemain (' + S.players.size + ')'), [...S.players.values()].map((p) => el('div', { class: 'mp-pl' }, el('span', {}, p.name + (p.id === S.me ? ' (kamu)' : '') + (p.id === S.room.host ? ' 👑' : '')),
      p.id !== S.me ? el('button', { class: 'mini mp-btn alt', onclick: () => { S.target = p.id; S.screen = 'chat'; renderPhone(); input.focus(); } }, 'DM') : null))));
  }
  function togglePhone(on) {
    S.phone = on ?? !S.phone;
    phone.classList.toggle('on', S.phone);
    if (S.phone) releaseMouse();
    if (S.phone) { S.lastErr = ''; renderPhone(); if (S.screen === 'chat') setTimeout(() => input.focus(), 30); } else if (document.activeElement && phone.contains(document.activeElement)) document.activeElement.blur();
  }

  /* ---------- tombol ---------- */
  addEventListener('keydown', (e) => {
    const a = document.activeElement, typing = a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
    if (e.key === 'Escape') {
      if (emoOpen()) { e.stopImmediatePropagation(); e.preventDefault(); toggleEmo(false); } else if (logsOpen()) { e.stopImmediatePropagation(); e.preventDefault(); toggleLogs(false); } else if (S.phone) { e.stopImmediatePropagation(); e.preventDefault(); togglePhone(false); }
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k !== 'f' && k !== 'l' && k !== 'g') return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (k === 'f') { toggleEmo(false); togglePhone(); } else if (k === 'g') toggleEmo(); else toggleLogs();
  }, true);

  const mount = () => { document.body.append(chip, alertEl, logsEl, phone, floatEl, emoEl, gazeEl); setStatus(S.status); if (!URL0) log('warn', 'DD_SERVER_URL kosong: multiplayer dinonaktifkan'); else connect(); };
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
  /* ---------- sinkron posisi di Ruang Bersama (10 Hz, hanya saat berubah) ---------- */
  const L0 = window.DDRoom && window.DDRoom.lounge;
  if (L0) L0.hooks.gaze = (names) => { gazeEl.textContent = names.length ? '👀 ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '') + ' menatapmu' : ''; gazeEl.classList.toggle('on', names.length > 0); };
  if (L0) L0.hooks.sit = (i) => { if (S.room && S.status === 'online') send({ t: 'sit', seat: i }); };
  let lastSent = '';
  setInterval(() => {
    const L = window.DDRoom && window.DDRoom.lounge;
    if (!L || !L.active || !S.room || S.status !== 'online') { lastSent = ''; return; }
    const m = L.self;
    const r = (v) => Math.round(v * 100) / 100, key = [r(m.x), r(m.z), r(m.yaw), r(m.pitch), m.anim].join();
    if (key === lastSent) return;
    lastSent = key; send({ t: 'move', x: r(m.x), z: r(m.z), yaw: r(m.yaw), pitch: r(m.pitch), anim: m.anim });
  }, 100);

  window.DDMulti = { log, get status() { return S.status; }, get room() { return S.room; }, get players() { return [...S.players.values()]; }, send, connect: () => connect(true), openLogs: () => toggleLogs(true), openPhone: () => togglePhone(true) };
})();

/* Klien multiplayer: koneksi ke server (DD_CONFIG.server), status & alert, log (L), dan HP chat (F). Protokol: server/AGENTS.md */
(() => {
  const URL0 = (window.DD_CONFIG && window.DD_CONFIG.server) || '';
  const EMOTES = { wave: 'hand', nod: 'nod', shake: 'shake', clap: 'clap', laugh: 'laugh', thumbsup: 'thumb', think: 'think', dance: 'music', heart: 'heart', smile: 'smile', sad: 'frown', angry: 'angry', surprise: 'surprise', question: 'question' };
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
.mp-ico{margin-left:.45em}.mp-fl b .mp-ico{width:24px;height:24px;margin:0;stroke:#34d399}#mp-chip u{display:inline-flex;align-items:center;text-decoration:none;padding:1px 7px;border-radius:99px;background:rgba(124,92,255,.25);border:1px solid #7c5cff;letter-spacing:1px}#mp-chip u:hover{background:rgba(124,92,255,.5)}#mp-chip{position:fixed;left:12px;top:12px;z-index:60;display:flex;align-items:center;gap:7px;padding:5px 12px;border-radius:99px;background:rgba(15,17,23,.82);backdrop-filter:blur(6px);border:1px solid #2c3550;color:#e6e8ee;font:12px ui-monospace,Consolas,monospace;cursor:pointer}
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
.mp-fr .mp-on{color:#34d399}
#mp-gaze{position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:65;display:none;padding:6px 16px;border-radius:99px;background:rgba(217,119,6,.92);color:#fff;font:600 13px system-ui;pointer-events:none;box-shadow:0 4px 18px rgba(217,119,6,.45)}#mp-gaze.on{display:block}#mp-emo{position:fixed;left:50%;bottom:28px;transform:translateX(-50%) translateY(20px);z-index:75;display:none;flex-direction:column;gap:8px;padding:12px 14px;border-radius:18px;background:rgba(15,17,23,.9);backdrop-filter:blur(10px);border:1px solid #3a4258;box-shadow:0 12px 40px rgba(0,0,0,.5);opacity:0;transition:.15s}#mp-emo.on{display:flex;opacity:1;transform:translateX(-50%)}.mp-eh{display:flex;justify-content:space-between;align-items:center;color:#cbd5e1;font:600 12px system-ui}.mp-eh kbd{font:700 10px ui-monospace,Consolas,monospace;padding:1px 6px;border-radius:4px;border:1px solid #4a5688;background:#222844;color:#cfd6ff}.mp-eg{display:grid;grid-template-columns:repeat(7,1fr);gap:8px}@media(max-width:720px){.mp-eg{grid-template-columns:repeat(4,1fr)}}.mp-em{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.mp-em button,.mp-eg button{background:#111a30;border:1px solid #1d2438;border-radius:12px;padding:8px 2px;cursor:pointer;color:#cbd5e1;font-size:10px;display:flex;flex-direction:column;align-items:center;gap:2px}.mp-em button b,.mp-eg button b{font-size:26px;font-weight:400}.mp-em button:hover,.mp-eg button:hover{border-color:#3b82f6;background:#18264a}
.mp-nav{display:flex;flex:none;border-top:1px solid #1d2438;background:#0a0e1a}.mp-nav button{flex:1;background:none;border:0;color:#8f9ab8;padding:9px 0 12px;cursor:pointer;font-size:11px}.mp-nav button.on{color:#60a5fa}.mp-nav b{display:block;font-size:17px;font-weight:400}
#mp-float{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:70;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.mp-fl{display:flex;align-items:center;gap:8px;padding:6px 14px;border-radius:99px;background:rgba(10,12,20,.88);border:1px solid #3a4258;color:#fff;font:13px system-ui;animation:mpf 2.6s forwards}.mp-fl b{font-size:26px;font-weight:400}
@keyframes mpf{0%{opacity:0;transform:translateY(14px)}12%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0;transform:translateY(-22px)}}
#mp-gate{position:fixed;inset:0;z-index:92;display:none;align-items:center;justify-content:center;background:rgba(3,5,10,.6);backdrop-filter:blur(3px)}#mp-gate.on{display:flex}
.mp-gw{width:min(460px,94vw);max-height:88vh;display:flex;flex-direction:column;background:#0d1220;border:1px solid #2c3550;border-radius:16px;color:#e6e8ee;font:13px system-ui,sans-serif;overflow:hidden}
.mp-gh{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid #1d2438}.mp-gh strong{flex:1;font-size:15px}.mp-gh button{background:rgba(255,255,255,.06);border:1px solid #2c3550;color:#e6e8ee;border-radius:6px;padding:3px 10px;cursor:pointer}
.mp-gb{overflow:auto;padding:12px 16px;display:flex;flex-direction:column;gap:10px}
.mp-gb h4{margin:0;font-size:12px;color:#8f9ab8;text-transform:uppercase;letter-spacing:1px}
.mp-gb .mp-f input,.mp-gb .mp-f select{border-radius:8px}.mp-gb label.chk{display:flex;gap:8px;align-items:center;cursor:pointer}
.mp-fr{display:flex;align-items:center;gap:8px;padding:4px 2px}.mp-fr span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mp-fr small{color:#8f9ab8}
.mp-btn.sm{padding:3px 10px;font-size:12px}
.mp-tabs{display:flex;gap:4px;border-bottom:1px solid #1d2438}.mp-tab{flex:1;background:none;border:0;border-bottom:2px solid transparent;color:#8f9ab8;padding:8px 4px;cursor:pointer;font:600 13px system-ui}.mp-tab:hover{color:#e6e8ee}.mp-tab.on{color:#fff;border-bottom-color:#2563eb}
.mp-tabbody{display:flex;flex-direction:column;gap:10px}
.mp-err{color:#f87171}
`;
  (document.head || document.documentElement).append(el('style', {}, css));

  /* ---------- state ---------- */
  const rid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  const ident = (k) => { let v = localStorage.getItem(k); if (!v) { v = rid(); localStorage.setItem(k, v); } return v; };
  let lastAct = ''; // aksi perabot terakhir yang sudah dikirim
  let lastPhone = ''; // pose HP terakhir yang sudah dikirim
  const S = { status: URL0 ? 'connecting' : 'off', ws: null, tries: 0, timer: 0, pingT: 0, lastPong: 0, logs: [], me: null, room: null, players: new Map(), chats: { room: [] }, unread: {}, typing: {}, target: 'room', screen: 'chat', phone: false, lastErr: '', closeInfo: '', since: 0,
    uid: ident('dd.mp.uid'), token: ident('dd.mp.token'), fr: { code: '', friends: [], requests: [], allowVisit: true, ready: false }, gate: false, gateErr: '' };
  const myName = () => (localStorage.getItem('dd.mp.name') || '').trim() || 'Tamu';
  const myAvatar = () => { try { return window.DDRoom ? DDRoom.playerCfg : {}; } catch { return {}; } };
  const nameOf = (id) => (S.players.get(id) || {}).name || 'Pemain';

  /* ---------- log ---------- */
  const logsBody = el('div', { class: 'mp-lb' }), logsStat = el('div', { class: 'mp-ls' });
  const log = (lvl, msg) => {
    S.logs.push({ ts: Date.now(), lvl, msg });
    if (S.logs.length > 400) S.logs.shift();
    // salinan ke berkas (desktop) untuk diagnosa
    if (window.dd && window.dd.log) window.dd.log(`${new Date().toISOString()} ${lvl} ${msg}`);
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
    el('div', { class: 'mp-lh' }, DDIcon('log'), 'Log Multiplayer', el('span', { class: 'sp' }), el('button', { onclick: () => connect(true) }, 'Coba lagi'),
      el('button', { onclick: () => { navigator.clipboard.writeText(S.logs.map((l) => hhmmss(l.ts) + ' ' + l.msg).join('\n')).catch(() => {}); } }, 'Salin'),
      el('button', { onclick: () => { S.logs.length = 0; drawLogs(); } }, 'Bersihkan'), el('button', { onclick: () => toggleLogs(false) }, 'Tutup (Esc)')), logsStat, logsBody));
  logsEl.addEventListener('mousedown', (e) => { if (e.target === logsEl) toggleLogs(false); });
  const voice = (fn, ...a) => { const V = window.DDVoice; if (V && V[fn]) try { V[fn](...a); } catch (e) { log('err', 'Suara: ' + e.message); } };
  const lounge = (fn, ...a) => { const L = window.DDRoom && window.DDRoom.lounge; if (L && L[fn]) L[fn](...a); };
  const share = (fn, ...a) => { const s = window.DDTvShare; if (s) try { s[fn](...a); } catch (e) { log('err', 'TV: ' + e.message); } };
  const cls = (fn, ...a) => { const c = window.DDClass; if (c) try { return c[fn](...a); } catch (e) { log('err', 'Kelas: ' + e.message); } };
  const wb = (fn, ...a) => { const w = window.DDWhiteboard; if (w) try { w[fn](...a); } catch (e) { log('err', 'Whiteboard: ' + e.message); } };
  /* ---------- bar emot (tombol G) ---------- */
  const gazeEl = el('div', { id: 'mp-gaze' });
  const emoEl = el('div', { id: 'mp-emo' }, el('div', { class: 'mp-eh' }, 'Emot & gerakan', el('kbd', {}, 'G / Esc')),
    el('div', { class: 'mp-eg' }, Object.entries(EMOTES).map(([k, ic]) => el('button', { onclick: () => playEmote(k) }, el('b', {}, DDIcon(ic)), EMOTE_NAME[k]))));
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
  function copyCode() {
    const c = S.room && S.room.code; if (!c) return;
    const done = () => { const f = el('div', { class: 'mp-fl' }, el('b', {}, DDIcon('check', 'mp-ico')), 'Kode ' + c + ' tersalin'); floatEl.append(f); setTimeout(() => f.remove(), 2700); };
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
    chip.append(el('i'), 'Multiplayer: ' + LABEL[s] + (s === 'online' && S.room && S.room.code ? ' · ' : ''));
    if (s === 'online' && S.room && S.room.code) chip.append(el('u', { title: 'Klik untuk menyalin kode room', onclick: (e) => { e.stopPropagation(); copyCode(); } }, S.room.code, DDIcon('copy', 'mp-ico')));
    alertEl.className = s === 'error' ? 'on' : '';
    alertEl.textContent = '';
    if (s === 'error') alertEl.append(DDIcon('warning'), 'Server multiplayer tidak terkonek. Tekan ', el('kbd', {}, 'L'), ' untuk lihat log', el('button', { onclick: () => connect(true) }, 'Coba lagi'));
    if (logsOpen()) drawLogs(true);
    renderPhone();
  }

  /* ---------- koneksi ---------- */
  // server lama menolak frame >8 KB lalu memutus koneksi: berhenti mengirim yang besar setelah ditolak
  let noBig = false, bigAt = 0;
  const send = (o) => {
    if (!S.ws || S.ws.readyState !== 1) return false;
    const raw = JSON.stringify(o);
    if (raw.length > 8000) {
      if (noBig) return false;
      bigAt = Date.now();
    }
    S.ws.send(raw);
    if (o.t !== 'screen' && !(o.data && (o.data.arena || o.data.act !== undefined || o.data.cat || o.data.catlook || o.data.book || o.data.phone !== undefined || o.data.arc || o.data.home || o.data.lib || o.data.look || o.data.wb))) log('tx', '→ ' + o.t + (o.t === 'rtc' ? ' ' + o.kind : ''));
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
      S.helloName = myName();
      send({ t: 'hello', uid: S.uid, token: S.token, name: S.helloName });
      if (S.room && S.room.kind === 'house') { log('info', 'Masuk ulang ke rumah'); send({ t: 'visit', uid: S.room.owner.uid }); }
      else if (S.room && S.room.kind === 'class') { log('info', 'Masuk ulang ke studio'); send({ t: 'class_enter', id: S.room.cls.id, name: myName(), avatar: myAvatar() }); }
      else if (S.room) { log('info', 'Masuk ulang ke room ' + S.room.code); send({ t: 'join', code: S.room.code, name: myName(), avatar: myAvatar() }); }
    };
    ws.onerror = () => log('err', 'Error WebSocket. Penyebab umum: server mati, alamat/port salah, firewall menutup port, atau server menolak handshake (HTTP 403 di log server = origin "' + location.origin + '" belum ada di ALLOWED_ORIGINS server).');
    ws.onclose = (e) => {
      clearInterval(S.pingT);
      if (S.ws !== ws) return;
      S.closeInfo = `kode ${e.code}${e.reason ? ' (' + e.reason + ')' : ''}`;
      log(opened ? 'warn' : 'err', (opened ? 'Koneksi terputus: ' : 'Gagal tersambung: ') + S.closeInfo + (e.code === 1008 ? ' — versi protokol/origin ditolak server' : ''));
      S.players.clear(); voice('reset'); share('reset'); cls('reset'); wb('reset');
      // pertandingan arena tidak bisa dilanjutkan: sambung ulang ke rumah, bukan ke room arena
      if (window.DDArena && window.DDArena.drop()) S.room = null;
      setStatus('error');
      schedule();
    };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { log('warn', '← frame bukan JSON'); return; }
      S.lastPong = Date.now();
      if (m.t !== 'state' && m.t !== 'pong' && !(m.data && (m.data.arc || m.data.arena || m.data.home || m.data.lib || m.data.look || m.data.game || m.data.wb))) log('rx', '← ' + m.t + (m.t === 'error' ? ` ${m.code}: ${m.msg || ''}` : ''));
      onMsg(m);
    };
  }

  /* ---------- pesan server ---------- */
  const sys = (text) => { (S.chats.room = S.chats.room || []).push({ sys: true, text, ts: Date.now() }); renderPhone(); };
  const keyOf = (m) => (m.to == null ? 'room' : m.from === S.me ? m.to : m.from);
  function onMsg(m) {
    switch (m.t) {
      case 'hello_ok': {
        S.fr = { ...S.fr, code: m.code || '', friends: m.friends || [], requests: m.requests || [], allowVisit: m.allowVisit !== false, ready: true };
        if (!S.room) enterHome(); else renderGate();
        send({ t: 'class_list' });
        break;
      }
      case 'class_list': case 'class_script': case 'class_deleted': case 'class_members': if (window.DDKelas) window.DDKelas.onMsg(m); break;
      case 'friends': S.fr.friends = m.friends || []; S.fr.requests = m.requests || []; if (m.allowVisit !== undefined) S.fr.allowVisit = m.allowVisit !== false; renderGate(); break;
      case 'tv': if (S.room && S.room.kind === 'house' && !S.room.own && m.by !== S.me) { tvRemote(m); } break;
      case 'screen': if (inHouse() && !S.room.own) screenRemote(m.img); break;
      case 'kick': if (inClass()) { sys(ERR_ID[m.reason] || 'Kamu dikeluarkan dari studio'); S.gateErr = ERR_ID[m.reason] || ''; enterHome(); } else if (inHouse() && !S.room.own) { sys(ERR_ID[m.reason] || 'Kamu dikeluarkan dari rumah'); S.gateErr = ERR_ID[m.reason] || ''; enterHome(); } break;
      case 'joined':
        // posisiku menurut server (bawaannya titik spawn), dan kirim ulang posisi walau aku diam
        S.srv = (m.players || []).find((p) => p.id === m.id) || (m.kind === 'house' ? { x: -4, z: 25.5 } : m.kind === 'class' ? { x: 0, z: 18 } : { x: 0, z: 4 });
        S.me = m.id; S.mySeat = null; lastSent = lastAct = lastPhone = ''; lastCat = false; lookSent.clear(); bookSent.clear(); lounge('resetLooks'); S.autoTry = 0; share('joined', m.ice, m.id); if (window.DDHomeSync) window.DDHomeSync.joined(m.id); if (window.DDBookShare) window.DDBookShare.joined(m.ice, m.id); if (window.DDGames) window.DDGames.joined(m.id);
        if (m.kind !== 'class' && window.DDKelas) window.DDKelas.left();
        if (m.kind === 'class') {
          S.room = { kind: 'class', code: '', host: null, table: null, cls: m.cls || { id: m.id }, own: !!(m.cls && m.cls.own) };
          lounge('enterHall'); lounge('sync', m.players, m.id); voice('joined', m.ice, m.players, m.id);
          S.gate = false; gateEl.classList.remove('on');
        } else if (m.kind === 'house') {
          const own = m.owner && m.owner.uid === S.uid;
          S.room = { kind: 'house', code: '', host: null, table: null, owner: m.owner || { uid: S.uid, name: myName() }, own };
          lounge('enterHouse', { own, layout: m.house && m.house.layout, house: m.house && m.house.house });
          lounge('sync', m.players, m.id); voice('joined', m.ice, m.players, m.id);
          S.gate = false; gateEl.classList.remove('on');
          if (own) scheduleUpload(1500);
          // host yang TV-nya sedang menyala tetap jadi acuan: kirim ulang, jangan ditimpa
          const T = window.DDRoom && window.DDRoom.tv;
          if (!(own && T && T.resync())) tvRemote(m.tv || null, true);
          screenRemote(own ? null : m.screen || null);
        } else {
          lounge('exitHouse');
          S.room = { kind: 'lounge', code: m.code, host: m.host, table: m.table };
          lounge('enter', m.table, m.code); lounge('sync', m.players, m.id); voice('joined', m.ice, m.players, m.id);
          S.gate = false; gateEl.classList.remove('on');
        }
        S.players = new Map((m.players || []).map((p) => [p.id, p]));
        if (m.kind === 'house' || m.kind === 'class') { cls('reset'); wb('reset'); } else { wb('joined', m.id, m.host); if (!cls('joined', m)) lounge('autoSit'); }
        S.chats = { room: (m.history || []).slice() }; S.unread = {}; S.target = 'room';
        sys(m.kind === 'class' ? 'Masuk studio ' + ((m.cls && m.cls.name) || '') : m.kind === 'house' ? (S.room.own ? 'Kamu di rumahmu' : 'Berkunjung ke rumah ' + ((m.owner && m.owner.name) || 'teman')) : 'Masuk room ' + m.code); setStatus(S.status);
        if (m.kind === 'class' && window.DDKelas) window.DDKelas.joined(m);
        if (window.DDArena) window.DDArena.joined(m);
        break;
      case 'player_join':
        S.players.set(m.player.id, m.player); lounge('add', m.player); voice('join'); sys(m.player.name + ' masuk');
        lastAct = lastPhone = ''; lastCat = false; // kirim ulang aksiku ke yang baru masuk
        lookSent.delete(m.player.id);
        catSent.delete(m.player.id);
        bookSent.delete(m.player.id);
        if (window.DDHomeSync) window.DDHomeSync.add(m.player.id);
        if (window.DDGames) window.DDGames.add(m.player.id);
        cls('add', m.player.id);
        if (inClass() && window.DDKelas) window.DDKelas.peerJoin(m.player.id);
        // host: kirim ulang posisi TV untuk tamu yang baru masuk
        if (inHouse() && S.room.own && window.DDRoom && window.DDRoom.tv) window.DDRoom.tv.resync();
        break;
      // aksi perabot menumpang relay rtc (data dibiarkan utuh oleh server), jadi server tak perlu diubah
      case 'rtc': if (m.data && m.data.studioRoom !== undefined) { if (window.DDKelas) window.DDKelas.peerRoom(m.from, m.data.studioRoom); } else if (m.data && m.data.arc) { if (window.DDArcade) window.DDArcade.receive(m); } else if (m.data && m.data.arena) { if (window.DDArena) window.DDArena.rtc(m); } else if (m.data && m.data.act !== undefined) lounge('act', m.from, m.data.act); else if (m.data && m.data.cat) lounge('catHeld', m.from, m.data.cat); else if (m.data && m.data.book) lounge('bookHeld', m.from, m.data.book); else if (m.data && m.data.phone !== undefined) lounge('phoneHeld', m.from, m.data.phone); else if (m.data && m.data.look) lounge('dress', m.from, m.data.look); else if (m.data && m.data.catlook) { if (inHouse() && !S.room.own) window.DDRoom.cat.visit(m.data.catlook); } else if (m.data && m.data.home) { if (window.DDHomeSync) window.DDHomeSync.rtc(m); } else if (m.data && m.data.lib) { if (window.DDBookShare) window.DDBookShare.rtc(m); } else if (m.data && m.data.game) { if (window.DDGames) window.DDGames.rtc(m); } else if (m.data && m.data.tv) share('rtc', m); else if (m.data && m.data.cls) cls('rtc', m); else if (m.data && m.data.wb) wb('rtc', m); else voice('rtc', m); break;
      case 'talk': voice('talk', m.id, m.to); break;
      case 'speaking': lounge('speaking', m.id, !!m.on); break;
      case 'player_leave': { lounge('drop', m.id); voice('leave', m.id); share('leave', m.id); const n = nameOf(m.id); S.players.delete(m.id); delete S.typing[m.id]; if (window.DDGames) window.DDGames.leave(m.id); if (S.target === m.id) S.target = 'room'; cls('leave', m.id); wb('leave', m.id); sys(n + ' keluar'); if (window.DDArena) window.DDArena.leave(m.id); break; }
      case 'host': if (S.room) S.room.host = m.id; cls('host'); wb('refresh'); renderPhone(); if (window.DDArena) window.DDArena.hostChanged(m.id); break;
      case 'table':
        if (S.room && S.room.table) { S.room.table = { shape: m.shape, seats: m.seats, mode: m.mode || S.room.table.mode }; lounge('table', S.room.table); cls('table'); }
        renderPhone(); break;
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
      case 'seat': if (m.id === S.me) { S.mySeat = m.seat; lounge('seatMe', m.seat); } else lounge('seatOf', m.id, m.seat); break;
      case 'error': if (m.code === 'bad_msg' && !noBig && Date.now() - bigAt < 2000) { noBig = true; log('warn', 'Server menolak pesan >8 KB: layar komputer / data rumah tidak dikirim sampai server diperbarui'); break; } if (m.code === 'seat_taken' && S.autoTry != null && ++S.autoTry <= 3) { lounge('autoSit'); break; } if (window.DDArena) window.DDArena.error(); S.lastErr = m.code + (m.msg ? ': ' + m.msg : ''); S.gateErr = ERR_ID[m.code] || S.lastErr; log('err', 'Server: ' + S.lastErr); renderPhone(); renderGate(); break;
      default: break;
    }
  }
  const floatEl = el('div', { id: 'mp-float' });
  function showEmote(id, name) {
    const f = el('div', { class: 'mp-fl' }, el('b', {}, DDIcon(EMOTES[name] || 'question')), (id === S.me || id === null ? 'Kamu' : nameOf(id)) + ' · ' + (EMOTE_NAME[name] || name));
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
  /* pilihan mode + meja + kursi (HP & Gerbang) */
  function tableForm() {
    const seatOpts = { rapat: [2, 3, 4, 5, 6, 8, 10, 12], ...(window.DDClass ? window.DDClass.SEATS : {}) }, first = { rapat: 6, kelas: 24, kuliah: 32, bioskop: 32 };
    const mode = el('select', {}, [['rapat', 'Rapat'], ['kelas', 'Kelas'], ['kuliah', 'Kuliah'], ['bioskop', 'Bioskop']].map(([v, t]) => el('option', { value: v }, t)));
    const shape = el('select', {}, el('option', { value: 'bulat' }, 'Meja bulat'), el('option', { value: 'kotak' }, 'Meja kotak'));
    const seats = el('select', {});
    const fill = () => {
      seats.textContent = ''; seats.append(...seatOpts[mode.value].map((n) => el('option', { value: n }, n + ' kursi')));
      seats.value = String(first[mode.value]); shape.style.display = mode.value === 'rapat' ? '' : 'none';
    };
    mode.onchange = fill; fill();
    return { els: [mode, shape, seats], get value() { return [shape.value, +seats.value, mode.value]; } };
  }
  const createRoom = (form) => { const table = cls('create', ...form.value) || { shape: form.value[0], seats: form.value[1] }; send({ t: 'create', name: myName(), avatar: myAvatar(), table }); };
  const newForm = tableForm(), editForm = tableForm();
  nameIn.value = localStorage.getItem('dd.mp.name') || '';
  nameIn.addEventListener('input', () => localStorage.setItem('dd.mp.name', nameIn.value.trim()));

  const body = el('div', { class: 'mp-body' }), chips = el('div', { class: 'mp-chips' }), typingEl = el('div', { class: 'mp-typing' }), comp = el('div', { class: 'mp-comp' }, input, sendBtn);
  const head = el('div', { class: 'mp-ph' }), nav = el('div', { class: 'mp-nav' });
  // tab Pengaturan: wadah terpisah dari body agar isinya (dipakai dashboard.js lewat id) tidak pernah lepas dari dokumen
  const setPane = el('div', { class: 'mp-set' });
  let setShown = false;
  const settingsApi = () => window.DDRoom && window.DDRoom.settings;
  phone.append(el('div', { class: 'mp-notch' }, el('b')), head, chips, body, setPane, typingEl, comp, nav);
  addEventListener('dd:flat', () => { if (S.phone) togglePhone(false); });

  function renderPhone() {
    if (!S.phone) return;
    head.textContent = '';
    head.append(el('i', { class: 'mp-dot ' + S.status }), el('strong', S.room && S.room.code ? { style: { cursor: 'pointer' }, title: 'Klik untuk menyalin kode', onclick: copyCode } : {}, S.room ? (S.room.code ? ['Room ' + S.room.code, DDIcon('copy', 'mp-ico')] : S.room.kind === 'class' ? 'Studio' : (S.room.own ? 'Rumahku' : 'Rumah ' + ((S.room.owner && S.room.owner.name) || ''))) : 'HP'), el('button', { class: 'mini', onclick: () => toggleLogs(true) }, 'Log'), el('button', { class: 'mini', title: 'Tutup', onclick: () => togglePhone(false) }, DDIcon('x')));
    const chat = S.screen === 'chat';
    chips.style.display = chat ? '' : 'none'; comp.style.display = chat ? '' : 'none'; typingEl.style.display = chat ? '' : 'none';
    nav.textContent = '';
    const canSet = !!(settingsApi() && settingsApi().available);
    if (S.screen === 'set' && !canSet) S.screen = 'chat';
    const set = S.screen === 'set';
    body.style.display = set ? 'none' : ''; setPane.style.display = set ? 'block' : '';
    // hanya saat tab baru dibuka: menggambar ulang akan menghapus isian yang sedang diketik
    if (set && !setShown) settingsApi().open(setPane);
    setShown = set;
    [['chat', 'chat', 'Chat'], ['room', 'users', 'Room'], ['cam', 'camera', 'Kamera'], ...(canSet ? [['set', 'wrench', 'Pengaturan']] : [])].forEach(([k, ic, t]) => {
      const n = k === 'chat' ? Object.values(S.unread).reduce((a, b) => a + b, 0) : 0;
      nav.append(el('button', { class: S.screen === k ? 'on' : '', onclick: () => { S.screen = k; if (k === 'chat') S.unread[S.target] = 0; renderPhone(); } }, el('b', {}, DDIcon(ic)), t + (n ? ' (' + n + ')' : '')));
    });
    if (S.screen === 'chat') drawChat(); else if (S.screen === 'room') drawRoom(); else if (S.screen === 'cam') drawCam(); else body.textContent = '';
  }
  function drawCam() {
    const cam = window.DDPhone;
    // elemen yang sama dipakai ulang agar pratinjau tidak berkedip saat HP digambar ulang
    if (cam && body.firstChild === cam.el) return;
    body.textContent = '';
    body.append(cam ? cam.el : el('div', { class: 'mp-sys' }, 'Kamera hanya tersedia di ruangan 3D.'));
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
    typingEl.textContent = S.lastErr || (who.length ? who.join(', ') + ' sedang mengetik…' : '');
    if (S.lastErr) typingEl.prepend(DDIcon('warning'), ' ');
    sendBtn.disabled = !S.room || S.status !== 'online';
  }
  function drawRoom() {
    // gambar ulang (mis. ada pemain masuk) tidak boleh memutus ketikan nama
    const typingName = document.activeElement === nameIn;
    if (!typingName) nameIn.value = localStorage.getItem('dd.mp.name') || '';
    body.textContent = '';
    body.append(profileCard());
    if (typingName) nameIn.focus();
    const on = S.status === 'online';
    if (!on) body.append(el('div', { class: 'mp-card' }, el('div', {}, 'Server ' + LABEL[S.status] + (URL0 ? '' : ' — isi DD_SERVER_URL di .env')), el('button', { class: 'mp-btn alt', onclick: () => toggleLogs(true) }, 'Lihat log (L)'), URL0 ? el('button', { class: 'mp-btn', onclick: () => connect(true) }, 'Coba lagi') : null));
    if (!S.room) {
      codeIn.value = codeIn.value.toUpperCase();
      body.append(el('div', { class: 'mp-card' },
        el('b', {}, 'Gabung room'), el('div', { class: 'mp-f' }, codeIn, el('button', { class: 'mp-btn', disabled: !on, onclick: () => { S.lastErr = ''; send({ t: 'join', code: codeIn.value.trim().toUpperCase(), name: myName(), avatar: myAvatar() }); } }, 'Gabung')),
        el('b', {}, 'Buat room baru'), el('div', { class: 'mp-f' }, newForm.els),
        el('button', { class: 'mp-btn', disabled: !on, onclick: () => { S.lastErr = ''; createRoom(newForm); } }, 'Buat room'),
        S.lastErr ? el('div', { style: { color: '#f87171' } }, DDIcon('warning'), ' ', S.lastErr) : null));
      return;
    }
    if (S.room.kind === 'class') {
      body.append(el('div', { class: 'mp-card' }, el('b', {}, 'Studio ' + ((S.room.cls && S.room.cls.name) || '')),
        el('button', { class: 'mp-btn red', onclick: () => { if (window.DDKelas) window.DDKelas.leave(); } }, 'Keluar studio')));
      body.append(el('div', { class: 'mp-card' }, el('b', {}, 'Pemain (' + S.players.size + ')'), [...S.players.values()].map((p) => el('div', { class: 'mp-pl' }, el('span', {}, p.name + (p.id === S.me ? ' (kamu)' : '')),
        p.id !== S.me ? el('button', { class: 'mini mp-btn alt', onclick: () => { S.target = p.id; S.screen = 'chat'; renderPhone(); input.focus(); } }, 'DM') : null))));
      return;
    }
    if (S.room.kind === 'house') {
      body.append(el('div', { class: 'mp-card' }, el('b', {}, S.room.own ? 'Rumahmu' : 'Rumah ' + ((S.room.owner && S.room.owner.name) || '')),
        !S.room.own ? el('button', { class: 'mp-btn', disabled: !on, onclick: enterHome }, DDIcon.label('house', 'Pulang ke rumahku')) : el('div', { style: { color: '#8f9ab8', fontSize: '11px' } }, 'Buka gerbang di depan rumah untuk meeting & mengunjungi teman.')));
      body.append(el('div', { class: 'mp-card' }, el('b', {}, 'Pemain (' + S.players.size + ')'), [...S.players.values()].map((p) => el('div', { class: 'mp-pl' }, el('span', {}, p.name + (p.id === S.me ? ' (kamu)' : '')),
        p.id !== S.me ? el('button', { class: 'mini mp-btn alt', onclick: () => { S.target = p.id; S.screen = 'chat'; renderPhone(); input.focus(); } }, 'DM') : null))));
      return;
    }
    const host = S.room.host === S.me;
    body.append(el('div', { class: 'mp-card' }, el('b', {}, 'Kode room'),
      el('div', { style: { font: '700 26px ui-monospace,monospace', letterSpacing: '4px', textAlign: 'center', cursor: 'pointer' }, title: 'Klik untuk menyalin', onclick: copyCode }, S.room.code, DDIcon('copy', 'mp-ico')),
      el('div', { style: { color: '#8f9ab8', fontSize: '11px' } }, (S.room.table.mode && S.room.table.mode !== 'rapat' ? 'Mode ' + S.room.table.mode : 'Meja ' + S.room.table.shape) + ' · ' + S.room.table.seats + ' kursi' + (host ? ' · kamu host' : '')),
      host ? el('div', { class: 'mp-f' }, editForm.els) : null,
      host ? el('button', { class: 'mp-btn alt', onclick: () => { cls('setTable', ...editForm.value); renderPhone(); } }, 'Ubah ruangan') : null,
      el('button', { class: 'mp-btn red', onclick: () => { send({ t: 'leave' }); cls('reset'); wb('reset'); lounge('exit'); voice('reset'); share('reset'); S.room = null; S.me = null; S.players.clear(); S.chats = { room: [] }; setStatus(S.status); enterHome(); } }, 'Keluar room')));
    body.append(el('div', { class: 'mp-card' }, el('b', {}, 'Pemain (' + S.players.size + ')'), [...S.players.values()].map((p) => el('div', { class: 'mp-pl' }, el('span', {}, p.name + (p.id === S.me ? ' (kamu)' : ''), p.id === S.room.host ? [' ', DDIcon('crown')] : null),
      p.id !== S.me ? el('button', { class: 'mini mp-btn alt', onclick: () => { S.target = p.id; S.screen = 'chat'; renderPhone(); input.focus(); } }, 'DM') : null))));
  }
  function togglePhone(on) {
    S.phone = on ?? !S.phone;
    phone.classList.toggle('on', S.phone);
    if (S.phone) releaseMouse();
    if (!S.phone) setShown = false;
    if (S.phone) { S.lastErr = ''; S.nameMsg = ''; renderPhone(); if (S.screen === 'chat') setTimeout(() => input.focus(), 30); } else if (document.activeElement && phone.contains(document.activeElement)) document.activeElement.blur();
  }

  /* ---------- rumah, teman & gerbang ---------- */
  const ERR_ID = { not_friend: 'Kalian belum berteman.', visit_denied: 'Pemilik tidak mengizinkan kunjungan.', owner_away: 'Pemilik sedang tidak di rumah.', no_house: 'Rumah belum tersedia.', no_user: 'Kode teman tidak ditemukan.', already_friend: 'Sudah berteman.', bad_code: 'Kode tidak valid.', no_class: 'Studio tidak ditemukan.', not_member: 'Kamu belum bergabung di studio ini.', not_owner: 'Hanya pemilik studio yang boleh.', class_limit: 'Batas jumlah studio tercapai.', class_full: 'Studio penuh.', too_big: 'Skrip terlalu besar.', class_deleted: 'Studio dihapus oleh pemilik.' };
  // server hanya menerima nama lewat hello, jadi nama baru baru berlaku setelah sambung ulang
  const reconnect = () => { S.players.clear(); voice('reset'); share('reset'); cls('reset'); wb('reset'); connect(true); };
  const enterHome = () => {
    if (S.status === 'online' && S.helloName !== myName()) { S.room = null; reconnect(); } else send({ t: 'visit', uid: S.uid });
  };
  function saveName() {
    const name = nameIn.value.trim();
    localStorage.setItem('dd.mp.name', name); gName.value = name;
    const r = S.room, alone = !r || (r.kind === 'house' && (!r.own || S.players.size <= 1));
    if (S.status !== 'online') S.nameMsg = 'Tersimpan, dipakai saat tersambung.';
    else if (S.helloName === myName()) S.nameMsg = 'Tersimpan.';
    else if (alone) { S.nameMsg = 'Nama diganti.'; reconnect(); }
    else S.nameMsg = r.kind === 'house' ? 'Tersimpan. Tekan Simpan lagi setelah tamu pulang.' : 'Tersimpan, berlaku setelah keluar room.';
    renderPhone();
  }
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveName(); });
  function profileCard() {
    return el('div', { class: 'mp-card' }, el('b', {}, 'Nama karakter'), el('div', { class: 'mp-f' }, nameIn, el('button', { class: 'mp-btn', onclick: saveName }, 'Simpan')),
      S.nameMsg ? el('div', { style: { color: '#8f9ab8', fontSize: '11px' } }, S.nameMsg) : null);
  }
  const inHouse = () => !!(S.room && S.room.kind === 'house');
  const inClass = () => !!(S.room && S.room.kind === 'class');
  function tvRemote(m, init) {
    const T = window.DDRoom && window.DDRoom.tv; if (!T) return;
    try {
      const src = m && m.src;
      if (inHouse() && !S.room.own) log('info', 'TV tamu: status ' + (src ? (/[?&]dd_s=1/.test(src) ? 'mode stream' : 'mode YouTube biasa') : 'mati'));
      T.apply(src ? { src, title: m.title, at: m.at } : null);
    } catch (e) { log('warn', 'TV: ' + e.message); }
  }
  let upT = 0;
  function screenRemote(img) { const R = window.DDRoom && window.DDRoom.screen; if (R) try { R.apply(img || null); } catch { /* abaikan */ } }
  function scheduleUpload(ms) {
    clearTimeout(upT);
    upT = setTimeout(() => {
      if (!inHouse() || !S.room.own || S.status !== 'online') return;
      const V = window.DDRoom && window.DDRoom.visit, d = V && V.data();
      if (d) send({ t: 'house_save', layout: d.layout, house: d.house });
    }, ms);
  }
  addEventListener('dd:house-changed', () => scheduleUpload(2000));
  const gateEl = el('div', { id: 'mp-gate' }), gBody = el('div', { class: 'mp-gb' });
  const gName = el('input', { placeholder: 'Nama kamu', maxlength: 20 }), gCode = el('input', { placeholder: 'KODE ROOM', maxlength: 6, style: { textTransform: 'uppercase', textAlign: 'center' } }), gFr = el('input', { placeholder: 'Kode teman', maxlength: 12, style: { textTransform: 'uppercase', textAlign: 'center' } });
  const gForm = tableForm();
  gName.value = localStorage.getItem('dd.mp.name') || '';
  gName.addEventListener('input', () => localStorage.setItem('dd.mp.name', gName.value.trim()));
  gateEl.append(el('div', { class: 'mp-gw' }, el('div', { class: 'mp-gh' }, el('strong', {}, DDIcon.label('house', 'Gerbang')), el('button', { onclick: () => toggleGate(false) }, 'Tutup (Esc)')), gBody));
  gateEl.addEventListener('mousedown', (e) => { if (e.target === gateEl) toggleGate(false); });
  const gateOpen = () => gateEl.classList.contains('on');
  function toggleGate(on) {
    S.gate = on ?? !gateOpen(); gateEl.classList.toggle('on', S.gate);
    if (S.gate) { releaseMouse(); S.gateErr = ''; if (S.phone) togglePhone(false); renderGate(); }
  }
  function renderGate() {
    if (!gateOpen()) return;
    const on = S.status === 'online';
    gBody.textContent = '';
    if (!on) gBody.append(el('div', { class: 'mp-err' }, 'Server ' + LABEL[S.status] + (URL0 ? '' : ' — isi DD_SERVER_URL di .env')));
    if (S.gateErr) gBody.append(el('div', { class: 'mp-err' }, DDIcon('warning'), ' ', S.gateErr));
    if (inHouse() && !S.room.own) gBody.append(el('button', { class: 'mp-btn', disabled: !on, onclick: () => { S.gateErr = ''; enterHome(); } }, DDIcon.label('house', 'Pulang ke rumahku')));
    const TABS = [['meet', 'Meeting'], ['arena', 'Arena'], ['kelas', 'Studio'], ['teman', 'Teman']];
    if (!TABS.some((x) => x[0] === S.gateTab)) S.gateTab = 'meet';
    gBody.append(el('div', { class: 'mp-tabs' }, ...TABS.map(([id, lb]) => el('button', { class: 'mp-tab' + (S.gateTab === id ? ' on' : ''), onclick: () => { S.gateTab = id; renderGate(); } }, lb))));
    const box = el('div', { class: 'mp-tabbody' }); gBody.append(box);
    if (S.gateTab === 'arena' && window.DDArena) window.DDArena.gateSection(box, on);
    if (S.gateTab === 'kelas' && window.DDKelas) window.DDKelas.gateSection(box, on);
    if (S.gateTab === 'meet') box.append(el('h4', {}, 'Ruang meeting'), gName,
      el('div', { class: 'mp-f' }, gCode, el('button', { class: 'mp-btn', disabled: !on, onclick: () => { S.gateErr = ''; send({ t: 'join', code: gCode.value.trim().toUpperCase(), name: myName(), avatar: myAvatar() }); } }, 'Gabung')),
      el('div', { class: 'mp-f' }, gForm.els, el('button', { class: 'mp-btn', disabled: !on, onclick: () => { S.gateErr = ''; createRoom(gForm); } }, 'Buat')));
    if (S.gateTab !== 'teman') return;
    box.append(el('h4', {}, 'Rumah teman'));
    if (!S.fr.friends.length) box.append(el('small', { style: { color: '#8f9ab8' } }, 'Belum ada teman.'));
    for (const f of S.fr.friends) box.append(el('div', { class: 'mp-fr' }, el('span', {}, DDIcon(f.home ? 'house' : f.online ? 'dot' : 'ring', f.online ? 'mp-on' : ''), ' ', f.name, !f.canVisit ? el('small', {}, ' · rumah dikunci') : !f.home ? el('small', {}, f.online ? ' · sedang tidak di rumah' : ' · offline') : null),
      el('button', { class: 'mp-btn sm', disabled: !on || !f.canVisit || !f.home, onclick: () => { S.gateErr = ''; send({ t: 'visit', uid: f.uid }); } }, 'Kunjungi'),
      el('button', { class: 'mp-btn sm alt', title: 'Hapus teman', disabled: !on, onclick: () => send({ t: 'friend_remove', uid: f.uid }) }, DDIcon('x'))));
    for (const r of S.fr.requests) box.append(el('div', { class: 'mp-fr' }, el('span', {}, r.name + ' ingin berteman'),
      el('button', { class: 'mp-btn sm', disabled: !on, onclick: () => send({ t: 'friend_accept', uid: r.uid }) }, 'Terima'),
      el('button', { class: 'mp-btn sm alt', disabled: !on, onclick: () => send({ t: 'friend_remove', uid: r.uid }) }, 'Tolak')));
    box.append(el('div', { class: 'mp-f' }, gFr, el('button', { class: 'mp-btn', disabled: !on, onclick: () => { S.gateErr = ''; send({ t: 'friend_add', code: gFr.value.trim().toUpperCase() }); gFr.value = ''; } }, 'Tambah teman')),
      el('small', { style: { color: '#8f9ab8' } }, 'Kode temanmu: ', el('b', { style: { letterSpacing: '2px', color: '#e6e8ee' } }, S.fr.code || '…')));
    const chk = el('input', { type: 'checkbox' }); chk.checked = S.fr.allowVisit;
    chk.onchange = () => { S.fr.allowVisit = chk.checked; send({ t: 'settings', allowVisit: chk.checked }); };
    box.append(el('label', { class: 'chk' }, chk, 'Izinkan teman berkunjung ke rumahku'));
  }

  /* ---------- tombol ---------- */
  addEventListener('keydown', (e) => {
    const a = document.activeElement, typing = a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
    if (e.key === 'Escape') {
      if (gateOpen()) { e.stopImmediatePropagation(); e.preventDefault(); toggleGate(false); } else if (emoOpen()) { e.stopImmediatePropagation(); e.preventDefault(); toggleEmo(false); } else if (logsOpen()) { e.stopImmediatePropagation(); e.preventDefault(); toggleLogs(false); } else if (S.phone) { e.stopImmediatePropagation(); e.preventDefault(); togglePhone(false); }
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k !== 'f' && k !== 'l' && k !== 'g') return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (k === 'f') { toggleEmo(false); togglePhone(); } else if (k === 'g') toggleEmo(); else toggleLogs();
  }, true);

  const mount = () => { document.body.append(chip, alertEl, logsEl, phone, floatEl, emoEl, gazeEl, gateEl); setStatus(S.status); if (!URL0) log('warn', 'DD_SERVER_URL kosong: multiplayer dinonaktifkan'); else connect(); };
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
  /* ---------- sinkron posisi di Ruang Bersama (10 Hz, hanya saat berubah) ---------- */
  const L0 = window.DDRoom && window.DDRoom.lounge;
  if (L0) L0.hooks.gaze = (names) => {
    gazeEl.textContent = '';
    if (names.length) gazeEl.append(DDIcon('eye'), ' ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '') + ' menatapmu');
    gazeEl.classList.toggle('on', names.length > 0);
  };
  if (L0) L0.hooks.sit = (i) => {
    if (!S.room || S.status !== 'online') return;
    // saat berdiri server yang menaruh pemain; server lama salah menebaknya di kelas/kuliah
    if (i == null) S.srv = window.DDClass && window.DDClass.oldServer ? L0.rapatStandPos(S.mySeat) : null;
    send({ t: 'sit', seat: i });
  };
  const TV0 = window.DDRoom && window.DDRoom.tv;
  if (TV0) TV0.hooks.set = (src, title) => { if (inHouse() && S.room.own && S.status === 'online') send({ t: 'tv', src: src || null, title: title || '' }); };
  const SC0 = window.DDRoom && window.DDRoom.screen;
  if (SC0) SC0.hooks.send = (img) => { if (inHouse() && S.room.own && S.status === 'online' && img) send({ t: 'screen', img }); };
  // tampilan karakter: server hanya menerima avatar saat create/join (tidak saat visit, dan
  // field barunya dibuang), jadi dikirim antar pemain lewat relay rtc setiap kali berubah
  const lookSent = new Map();
  setInterval(() => {
    if (!S.room || S.status !== 'online') { lookSent.clear(); return; }
    const look = myAvatar(), key = JSON.stringify(look);
    let n = 0;
    for (const id of S.players.keys()) {
      if (n >= 4) break;
      if (id === S.me || lookSent.get(id) === key) continue;
      if (send({ t: 'rtc', to: id, kind: 'ice', data: { look } })) { lookSent.set(id, key); n++; }
    }
  }, 250);
  // buku yang sedang dibawa: hanya judul & warna sampul, isi PDF tidak pernah dikirim
  const bookSent = new Map();
  setInterval(() => {
    const L = window.DDRoom && window.DDRoom.lounge;
    if (!L || !L.active || !S.room || S.status !== 'online') { bookSent.clear(); return; }
    const book = L.myBook || { off: true }, key = JSON.stringify(book);
    let n = 0;
    for (const id of S.players.keys()) {
      if (n >= 4) break;
      if (id === S.me || bookSent.get(id) === key || (book.off && !bookSent.has(id))) continue;
      if (send({ t: 'rtc', to: id, kind: 'ice', data: { book } })) { bookSent.set(id, key); n++; }
    }
  }, 300);
  // tampilan & nama kucing tuan rumah, supaya tamu melihat kucing yang sama
  const catSent = new Map();
  setInterval(() => {
    const C = window.DDRoom && window.DDRoom.cat;
    if (!C || !inHouse() || !S.room.own || S.status !== 'online') { catSent.clear(); return; }
    const data = C.share(), key = JSON.stringify(data);
    let n = 0;
    for (const id of S.players.keys()) {
      if (n >= 4) break;
      if (id === S.me || catSent.get(id) === key) continue;
      if (send({ t: 'rtc', to: id, kind: 'ice', data: { catlook: data } })) { catSent.set(id, key); n++; }
    }
  }, 500);
  let lastSent = '', lastCat = false;
  setInterval(() => { // posisi + aksiku
    const L = window.DDRoom && window.DDRoom.lounge;
    if (!L || !L.active || !S.room || S.status !== 'online') { lastSent = lastAct = lastPhone = ''; lastCat = false; return; }
    const phonePose = L.myPhone;
    if (phonePose !== lastPhone) {
      lastPhone = phonePose;
      for (const id of S.players.keys()) if (id !== S.me) send({ t: 'rtc', to: id, kind: 'ice', data: { phone: phonePose } });
    }
    const myCat = L.myCat, holding = !!(myCat && myCat.c);
    if (holding !== lastCat) {
      lastCat = holding;
      for (const id of S.players.keys()) if (id !== S.me) send({ t: 'rtc', to: id, kind: 'ice', data: { cat: myCat || { c: false } } });
    }
    const act = L.myAct, actKey = act ? [act.k, act.x, act.z, act.ey].join() : '';
    if (actKey !== lastAct) {
      lastAct = actKey;
      for (const id of S.players.keys()) if (id !== S.me) send({ t: 'rtc', to: id, kind: 'ice', data: { act } });
    }
    let m = L.self;
    // server mengabaikan lompatan >3 dari posisi terakhir yang diterimanya (titik spawn saat masuk,
    // pindah tempat mendadak): selama selisihnya jauh, posisi disusulkan bertahap
    if (!m.sit) {
      const from = S.srv || m, dx = m.x - from.x, dz = m.z - from.z, d = Math.hypot(dx, dz);
      if (d > 2.5) m = { ...m, x: from.x + (dx / d) * 2.5, z: from.z + (dz / d) * 2.5 };
      S.srv = { x: m.x, z: m.z };
    }
    const r = (v) => Math.round(v * 100) / 100, key = [r(m.x), r(m.z), r(m.yaw), r(m.pitch), m.anim].join();
    if (key === lastSent) return;
    lastSent = key; send({ t: 'move', x: r(m.x), z: r(m.z), yaw: r(m.yaw), pitch: r(m.pitch), anim: m.anim });
  }, 100);

  window.DDMulti = { refreshGate: () => renderGate(), enterClass: (id) => send({ t: 'class_enter', id, name: myName(), avatar: myAvatar() }), log, get phoneOpen() { return !!S.phone; }, get status() { return S.status; }, get room() { return S.room; }, get me() { return S.me; }, get players() { return [...S.players.values()]; }, send, connect: () => connect(true), openLogs: () => toggleLogs(true), openPhone: () => togglePhone(true), openGate: (tab) => { if (tab) S.gateTab = tab; toggleGate(true); }, closeGate: () => toggleGate(false), goHome: enterHome, get name() { return myName(); },
    hostRoom: () => { S.gateErr = ''; send({ t: 'create', name: myName(), avatar: myAvatar(), table: { shape: 'bulat', seats: 8 } }); },
    joinRoom: (code) => { S.gateErr = ''; send({ t: 'join', code, name: myName(), avatar: myAvatar() }); } };
})();

/* Arena di luar rumah (dibuka lewat gerbang): lobi room, tampilan 3D bowling & paintball, bot, dan main bareng.
   Tanpa server/offline bisa main lawan bot. Online: room biasa dengan kode; pesannya menumpang relay rtc dan
   pembuat room jadi pemegang aturan. Aturan & simulasi ada di arena.js. */
(() => {
  'use strict';
  const C = window.DDArenaCore;
  const GAMES = { bowling: { name: 'Bowling', max: 4, bots: 1 }, paintball: { name: 'Paintball', max: 8, bots: 5 } };
  const LEVEL_NAME = { mudah: 'Mudah', sedang: 'Sedang', sulit: 'Sulit' };
  const TEAM = ['#ef4444', '#3b82f6'], COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f8fafc'];
  const HUMANS = 4;

  const css = `
#arena{position:fixed;inset:0;z-index:88;display:none;background:#070a14;color:#e6e8ee;font:13px system-ui,sans-serif;user-select:none}#arena.on{display:block}
#arena canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
#arena button,#arena select{font:inherit;color:#e6e8ee;background:#1a2238;border:1px solid #38456b;border-radius:8px;padding:6px 12px;cursor:pointer}
#arena button:hover{border-color:#60a5fa}#arena button.main{background:#2563eb;border-color:#3b82f6;font-weight:600}#arena button:disabled{opacity:.45;cursor:default}
.ar-card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,94vw);max-height:90vh;overflow:auto;background:rgba(13,18,32,.95);border:1px solid #2c3550;border-radius:16px;padding:18px 20px;display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 60px rgba(0,0,0,.6)}
.ar-card h2{margin:0;font-size:20px}.ar-card small{color:#8f9ab8}.ar-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ar-row>span{flex:1}
.ar-code{font:700 24px ui-monospace,Consolas,monospace;letter-spacing:6px;color:#fcd9a0}
.ar-hud{position:absolute;inset:0;pointer-events:none}.ar-hud>*{position:absolute}.ar-hud button{pointer-events:auto}
.ar-top{left:12px;top:12px;display:flex;gap:8px;align-items:center}
.ar-score{left:50%;top:10px;transform:translateX(-50%);background:rgba(10,12,22,.82);border:1px solid #2c3550;border-radius:10px;padding:6px 10px;white-space:nowrap;max-width:96vw;overflow:auto}
.ar-score table{border-collapse:collapse;font-size:12px}.ar-score td,.ar-score th{border:1px solid #2c3550;padding:2px 5px;text-align:center;min-width:34px}.ar-score td:first-child{text-align:left;min-width:96px}.ar-score tr.turn td:first-child{color:#fcd9a0;font-weight:700}.ar-score small{display:block;color:#8f9ab8;min-height:15px}
.ar-msg{left:50%;top:30%;transform:translate(-50%,-50%);font:800 44px system-ui;text-shadow:0 3px 18px #000;white-space:nowrap}
.ar-foot{left:50%;bottom:16px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;text-shadow:0 1px 6px #000;text-align:center;width:max-content;max-width:96vw}
.ar-bar{width:240px;height:12px;border:1px solid #fff8;border-radius:99px;overflow:hidden;background:#0008}.ar-bar i{display:block;height:100%;background:linear-gradient(90deg,#22c55e,#f59e0b,#ef4444)}
.ar-cross{left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 4px #000}.ar-cross::after{content:'';position:absolute;left:6px;top:6px;width:2px;height:2px;background:#fff}.ar-cross.hit{border-color:#facc15;transform:scale(1.4)}
.ar-hp,.ar-ammo{bottom:18px;font:800 28px system-ui;text-shadow:0 2px 8px #000;padding:8px 18px;border-radius:14px;background:linear-gradient(180deg,rgba(30,38,62,.86),rgba(10,13,24,.86));border:1px solid #ffffff2e;box-shadow:0 8px 24px #0007}.ar-hp{left:18px;color:#fb7185}.ar-ammo{right:18px;color:#fde68a}
.ar-feed{right:12px;top:58px;display:flex;flex-direction:column;align-items:flex-end;gap:4px}.ar-feed div{background:rgba(10,12,22,.8);border-radius:6px;padding:3px 8px;border-left:3px solid #fcd34d}
.ar-hurt{inset:0;box-shadow:inset 0 0 140px 40px #dc2626;opacity:0;transition:opacity .3s}
`;

  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'onclick' || k === 'onchange') n[k] = v; else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter((x) => x != null && x !== false));
    return n;
  };
  const sfx = (name, k) => { const S = window.SFX; if (S && S.play) S.play(name, k); };
  const M = () => window.DDMulti;
  const seedOf = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) || 1; };
  const seeded = (seed) => { let s = seed % 2147483647 || 1; return () => (s = (s * 48271) % 2147483647) / 2147483647; };
  const str = (v) => String(v ?? '').slice(0, 24);

  let root, canvas, hud, card, renderer = null;
  let ses = null, pending = null, myNet = null, raf = 0, last = 0, backup = 0;
  const held = new Set();

  const myId = () => (ses && ses.net ? myNet : 'me');
  const isRef = () => !!ses && ses.role !== 'guest';
  const others = () => (M() ? M().players.map((p) => p.id).filter((id) => id !== myNet) : []);
  const send = (to, data) => { if (ses && ses.net && M()) M().send({ t: 'rtc', to, kind: 'ice', data: { arena: 1, ...data } }); };
  const broadcast = (data) => { if (ses && ses.role === 'host') others().forEach((id) => send(id, data)); };

  function mount() {
    if (root) return;
    document.head.append(el('style', {}, css));
    canvas = el('canvas'); hud = el('div', { class: 'ar-hud' }); card = el('div', { class: 'ar-card' });
    root = el('div', { id: 'arena' }, canvas, hud, card);
    document.body.append(root);
    canvas.addEventListener('mousedown', onDown);
    addEventListener('mouseup', onUp);
    addEventListener('mousemove', onMouse);
    addEventListener('resize', resize);
    document.addEventListener('pointerlockchange', onLock);
  }

  /* ---------- masuk & keluar ---------- */
  function open(next) {
    mount();
    ses = { screen: 'wait', lobby: null, view: null, hostId: null, ...next };
    root.classList.add('on'); held.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    if (M() && M().closeGate) M().closeGate();
    last = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    // host tetap menjalankan simulasi bagi tamu walau jendelanya tidak digambar
    clearInterval(backup); backup = setInterval(() => { const now = performance.now(); if (ses && ses.role === 'host' && now - last > 200) { update(Math.min(0.1, (now - last) / 1000)); last = now; } }, 100);
  }

  function end(goHome = true) {
    clearTimeout(pending && pending.timer); pending = null;
    if (!ses) return;
    const net = ses.net;
    disposeView();
    ses = null; held.clear();
    cancelAnimationFrame(raf); clearInterval(backup);
    if (document.pointerLockElement) document.exitPointerLock();
    root.classList.remove('on');
    if (net && goHome && M() && M().goHome) M().goHome();
  }

  function startLobby(game, net, hostId) {
    const lobby = { game, level: 'sedang', frames: 10, mode: 'tim', playing: false, players: [{ id: net ? myNet : 'me', name: net ? str(M().name) : 'Kamu', bot: false }] };
    open({ role: net ? 'host' : 'solo', net, hostId, lobby, screen: 'lobby' });
    for (let i = 0; i < GAMES[game].bots; i++) addBot();
    drawCard();
  }

  function create(game) {
    if (!GAMES[game]) return;
    if (M() && M().status === 'online') {
      clearTimeout(pending && pending.timer);
      pending = { role: 'host', game, timer: setTimeout(() => { pending = null; }, 8000) };
      M().hostRoom();
    } else startLobby(game, false, 'me');
  }

  function join(code) {
    if (!code || !M() || M().status !== 'online') return;
    clearTimeout(pending && pending.timer);
    pending = { role: 'guest', timer: setTimeout(() => { pending = null; }, 8000) };
    M().joinRoom(code);
  }

  // dipanggil multi.js setelah pesan "joined"
  function joined(m) {
    myNet = m.id;
    const want = pending;
    clearTimeout(want && want.timer); pending = null;
    if (m.kind !== 'lounge' || !want) { end(false); return; }
    if (want.role === 'host') { startLobby(want.game, true, m.id); return; }
    open({ role: 'guest', net: true, hostId: m.host });
    drawCard();
    others().forEach((id) => send(id, { hi: 1 }));
    const s = ses;
    setTimeout(() => { if (ses === s && !s.lobby) { s.missing = true; drawCard(); } }, 5000);
  }

  function leave(id) {
    if (!ses || !ses.net) return;
    if (ses.role === 'guest') { if (id === ses.hostId) end(); return; }
    const l = ses.lobby, i = l.players.findIndex((p) => p.id === id);
    if (i < 0) return;
    // pemain yang keluar di tengah pertandingan diteruskan bot supaya giliran & tim tetap utuh
    const takeOver = (p) => { if (p && p.id === id) { p.bot = true; p.name = str(p.name) + ' (bot)'; } };
    if (l.playing && ses.view) (ses.view.match || ses.view.state).players.forEach(takeOver);
    l.players.splice(i, 1);
    shareLobby(); drawCard();
  }
  function hostChanged(id) { if (ses && ses.role === 'guest' && id !== ses.hostId) end(); }
  function drop() {
    const was = !!(ses && ses.net);
    if (was) end(false);
    return was;
  }
  function error() { clearTimeout(pending && pending.timer); pending = null; }

  /* ---------- lobi ---------- */
  const BOT_NAMES = ['Boni', 'Cici', 'Dodo', 'Ela', 'Fajar', 'Gita', 'Hadi', 'Intan', 'Joko', 'Kiki'];
  function addBot() {
    const l = ses.lobby;
    if (l.players.length >= GAMES[l.game].max) return;
    const name = BOT_NAMES.find((n) => !l.players.some((p) => p.name === 'Bot ' + n));
    l.players.push({ id: 'bot-' + name, name: 'Bot ' + name, bot: true });
  }
  const shareLobby = () => broadcast({ lobby: ses.lobby });
  const edit = (fn) => { fn(ses.lobby); shareLobby(); drawCard(); };

  function toLobby() {
    disposeView();
    ses.screen = 'lobby'; ses.lobby.playing = false;
    if (document.pointerLockElement) document.exitPointerLock();
    shareLobby(); drawCard();
  }

  function copyCode() {
    const c = M() && M().room && M().room.code;
    if (c && navigator.clipboard) navigator.clipboard.writeText(c).catch(() => {});
  }

  function drawCard() {
    if (!ses) return;
    card.textContent = '';
    card.style.display = ses.screen === 'wait' || ses.screen === 'lobby' || ses.screen === 'result' || ses.screen === 'pause' ? '' : 'none';
    if (card.style.display) return;
    const host = isRef(), l = ses.lobby, exit = el('button', { onclick: () => end() }, 'Keluar ke rumah');
    if (ses.screen === 'pause') {
      card.append(el('h2', {}, 'Paintball'), el('small', {}, 'WASD gerak · Shift lari · mouse bidik · klik tembak · R isi peluru · Tab papan skor · Esc jeda'),
        el('div', { class: 'ar-row' }, el('button', { class: 'main', onclick: resume }, ses.view.started ? 'Lanjut' : 'Mulai main'), ses.role === 'host' && el('button', { onclick: toLobby }, 'Kembali ke lobi'), exit));
      return;
    }
    if (ses.screen === 'result') {
      card.append(el('h2', {}, ses.result.title), ...ses.result.rows.map((r) => el('div', { class: 'ar-row' }, el('span', {}, r[0]), el('b', {}, r[1]))),
        el('div', { class: 'ar-row' }, host ? el('button', { class: 'main', onclick: toLobby }, 'Main lagi') : el('small', {}, 'Menunggu host…'), exit));
      return;
    }
    if (ses.screen === 'wait' || !l) {
      card.append(el('h2', {}, 'Arena'), el('small', {}, ses.missing ? 'Room ini tidak punya arena. Pastikan kodenya dari "Buat arena" di gerbang.' : 'Menunggu host…'), exit);
      return;
    }
    const code = ses.net && M() && M().room && M().room.code;
    card.append(el('h2', {}, 'Room ' + GAMES[l.game].name));
    if (code) card.append(el('div', { class: 'ar-row' }, el('span', { class: 'ar-code' }, code), el('button', { onclick: copyCode }, 'Salin kode')),
      el('small', {}, 'Teman masuk lewat gerbang rumahnya → Arena → ketik kode ini (maks ' + HUMANS + ' orang).'));
    else card.append(el('small', {}, 'Server offline: main sendiri melawan bot.'));
    for (const p of l.players) {
      card.append(el('div', { class: 'ar-row' }, el('span', {}, p.name + (p.id === myId() ? ' (kamu)' : '')), el('small', {}, p.bot ? 'bot' : 'pemain'),
        host && p.bot && el('button', { title: 'Hapus bot', onclick: () => edit(() => { l.players = l.players.filter((o) => o !== p); }) }, '×')));
    }
    const pick = (label, key, opts) => {
      const s = el('select', { disabled: !host, onchange: () => edit(() => { l[key] = key === 'frames' ? +s.value : s.value; }) }, opts.map(([v, t]) => el('option', { value: v }, t)));
      s.value = String(l[key]);
      return el('div', { class: 'ar-row' }, el('span', {}, label), s);
    };
    card.append(pick('Kemampuan bot', 'level', Object.entries(LEVEL_NAME)),
      l.game === 'bowling' ? pick('Panjang permainan', 'frames', [['10', '10 frame'], ['5', '5 frame (cepat)']]) : pick('Mode', 'mode', [['tim', 'Tim Merah vs Biru'], ['bebas', 'Semua lawan semua']]));
    if (l.playing) card.append(el('small', {}, 'Pertandingan sedang berjalan; kamu ikut di ronde berikutnya.'));
    card.append(el('div', { class: 'ar-row' },
      host && el('button', { disabled: l.players.length >= GAMES[l.game].max, onclick: () => edit(addBot) }, '+ Bot'),
      host && el('button', { class: 'main', disabled: l.game === 'paintball' && l.players.length < 2, onclick: start }, 'Mulai'),
      !host && el('small', {}, 'Menunggu host memulai…'), exit));
  }

  function start() {
    const l = ses.lobby;
    l.playing = true;
    shareLobby();
    if (l.game === 'bowling') {
      const state = C.newBowling(l.players, l.frames);
      broadcast({ bowl: { state } });
      openBowling(state);
    } else {
      const setup = { mode: l.mode, level: l.level, players: l.players };
      broadcast({ start: setup });
      openPaintball(setup);
      resume();
    }
  }

  /* ---------- pesan antar pemain ---------- */
  const validShot = (s) => s && typeof s === 'object' && ['x', 'angle', 'power', 'spin'].every((k) => Number.isFinite(s[k]));
  const validBowl = (s) => s && Array.isArray(s.players) && s.players.length > 0 && s.players.length <= 4 && Array.isArray(s.standing) && s.standing.length === 10 &&
    (s.frames === 5 || s.frames === 10) && s.players.every((p) => p && Array.isArray(p.rolls)) && s.turn >= 0 && s.turn < s.players.length;
  const validLobby = (l) => l && Object.hasOwn(GAMES, l.game) && Array.isArray(l.players) && l.players.length <= 8 && l.players.every((p) => p && typeof p.id === 'string');

  function rtc(msg) {
    const d = msg.data, room = M() && M().room;
    if (!room || room.kind !== 'lounge') return;
    // tamu yang bergabung lewat kode di menu ruang meeting tetap dibawa ke arena host
    if (!ses) {
      if (msg.from !== room.host || !validLobby(d.lobby) || myNet === room.host) return;
      open({ role: 'guest', net: true, hostId: room.host });
    }
    if (ses.role === 'host') hostMsg(msg.from, d);
    else if (ses.role === 'guest' && msg.from === ses.hostId) guestMsg(d);
  }

  function hostMsg(from, d) {
    const l = ses.lobby;
    let p = l.players.find((o) => o.id === from);
    if (d.hi) {
      if (!p && l.players.filter((o) => !o.bot).length < HUMANS) {
        if (l.players.length >= GAMES[l.game].max) { const i = l.players.findIndex((o) => o.bot); if (i >= 0) l.players.splice(i, 1); }
        p = { id: from, name: str((M().players.find((o) => o.id === from) || {}).name || 'Tamu'), bot: false };
        l.players.push(p);
      }
      shareLobby(); drawCard();
      return;
    }
    const op = d.op, v = ses.view;
    if (!op || !p || !v) return;
    if (v.kind === 'bowling') {
      if (op.a === 'roll' && validShot(op.shot) && !v.anim && v.state.players[v.state.turn].id === from) hostRoll(op.shot);
      return;
    }
    const m = v.match, i = m.players.findIndex((o) => o.id === from), me = m.players[i];
    if (!me || me.bot || op.life !== me.life || me.dead > 0) return;
    if ([op.x, op.z, op.yaw, op.pitch].every(Number.isFinite) && !C.blocked(op.x, op.z, 0.3)) Object.assign(me, { x: op.x, z: op.z, yaw: op.yaw, pitch: op.pitch });
    if (op.a === 'reload') C.reload(me);
    if (op.a === 'fire') {
      // peluru tamu dihitung di sisi tamu; host hanya membatasi laju tembak (toleran terhadap jitter jaringan)
      if (me.cool > 0.12) return;
      me.cool = 0; me.reload = 0; me.ammo = Math.max(1, me.ammo);
      C.fire(m, i, me.yaw, me.pitch);
    }
  }

  function guestMsg(d) {
    if (validLobby(d.lobby)) {
      ses.lobby = d.lobby;
      if (!d.lobby.playing || !ses.view) {
        if (ses.view) { disposeView(); if (document.pointerLockElement) document.exitPointerLock(); }
        ses.screen = 'lobby'; drawCard();
      }
      return;
    }
    const v = ses.view;
    if (d.bowl && validBowl(d.bowl.state)) {
      if (!d.bowl.shot) openBowling(d.bowl.state);
      else if (v && v.kind === 'bowling' && validShot(d.bowl.shot) && Array.isArray(d.bowl.before)) playRoll(d.bowl.shot, d.bowl.before, d.bowl.state, d.bowl.res || {});
    } else if (d.start && Array.isArray(d.start.players) && d.start.players.length <= 8 && d.start.players.some((p) => p.id === myNet)) {
      openPaintball(d.start);
    } else if (d.snap && v && v.kind === 'paintball') {
      const m = v.match, mi = m.players.findIndex((p) => p.id === myNet);
      C.unpack(m, d.snap, myNet);
      for (const e of Array.isArray(d.ev) ? d.ev : []) {
        if (e.k === 'shot') { if (e.by !== mi && m.players[e.by]) { C.addShot(m, e.by, e.p, e.d); shotSound(e.p); } } else fx(e);
      }
    }
  }

  /* ---------- 3D bersama ---------- */
  function ensureRenderer() {
    if (renderer) return renderer;
    renderer = new window.THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    return renderer;
  }
  function resize() {
    if (!ses || !ses.view || !renderer) return;
    renderer.setSize(innerWidth, innerHeight, false);
    ses.view.camera.aspect = innerWidth / innerHeight; ses.view.camera.updateProjectionMatrix();
  }

  function baseView(kind, sky, fov) {
    disposeView();
    const T = window.THREE, scene = new T.Scene(), camera = new T.PerspectiveCamera(fov, innerWidth / innerHeight, 0.05, 120);
    scene.background = new T.Color(sky); scene.fog = new T.Fog(sky, 30, 70);
    scene.add(new T.HemisphereLight(0xdfe8ff, 0x49506a, 1.5));
    const sun = new T.DirectionalLight(0xfff1da, 1.4); sun.position.set(6, 14, 8); scene.add(sun);
    ensureRenderer();
    const v = { kind, scene, camera };
    ses.view = v; ses.screen = kind;
    hud.textContent = '';
    resize(); drawCard();
    return v;
  }

  function disposeView() {
    const v = ses && ses.view;
    if (hud) hud.textContent = '';
    if (!v) return;
    v.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) { if (m.map) m.map.dispose(); m.dispose(); }
    });
    if (v.splatGeo) v.splatGeo.dispose();
    ses.view = null;
    if (renderer) renderer.clear();
  }

  const lambert = (color, extra) => new window.THREE.MeshLambertMaterial({ color, ...extra });
  function box(parent, w, h, d, material, x, y, z) {
    const o = new window.THREE.Mesh(new window.THREE.BoxGeometry(w, h, d), material);
    o.position.set(x, y, z); parent.add(o);
    return o;
  }
  function texture(w, h, paint, repeat) {
    const T = window.THREE, cv = el('canvas', { width: w, height: h });
    paint(cv.getContext('2d'));
    const t = new T.CanvasTexture(cv);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }

  function character(p) {
    const A = window.DDAvatar;
    let cfg = null;
    if (p.id === myId() && window.DDRoom) cfg = window.DDRoom.playerCfg;
    else if (!p.bot && M()) cfg = (M().players.find((o) => o.id === p.id) || {}).avatar;
    if (!cfg || !Object.keys(cfg).length) cfg = A.random(seeded(seedOf(p.id)));
    const c = A.crowd(window.THREE, cfg);
    c.mesh.frustumCulled = false;
    c.mesh.rotation.order = 'YXZ';
    return c;
  }

  /* ---------- bowling ---------- */
  function openBowling(state) {
    const T = window.THREE, v = baseView('bowling', 0x0b1026, 42), s = v.scene, { hw, end: len, ballR } = C.LANE;
    const wood = texture(128, 512, (g) => {
      for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#d9a85f' : '#cf9b50'; g.fillRect(i * 8, 0, 8, 512); }
      g.fillStyle = '#7a4d1f';
      for (let i = -3; i <= 3; i++) { const x = 64 + i * 15, y = 340 + Math.abs(i) * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 4, y + 22); g.lineTo(x + 4, y + 22); g.fill(); }
    });
    const dark = lambert(0x171b2b), floor = lambert(0x2a2140);
    for (const off of [-1.75, 0, 1.75]) {
      const lane = new T.Mesh(new T.PlaneGeometry(hw * 2, len), new T.MeshStandardMaterial({ map: wood, roughness: 0.35 }));
      lane.rotation.x = -Math.PI / 2; lane.position.set(off, 0, -len / 2); s.add(lane);
      for (const side of [-1, 1]) {
        box(s, 0.2, 0.02, len, dark, off + side * (hw + 0.1), -0.07, -len / 2);
        box(s, 0.06, 0.12, len, lambert(0x3b4a80), off + side * (hw + 0.23), 0, -len / 2);
      }
      box(s, hw * 2 + 0.5, 0.9, 0.1, lambert(0x05060c), off, 0.4, -len - 0.25);
      box(s, hw * 2 + 0.5, 0.5, 0.12, lambert(0x8b1e3f), off, 1.05, -C.LANE.head);
    }
    box(s, 7, 0.1, 5, floor, 0, -0.06, 2.5);
    box(s, 5.4, 0.02, 0.05, lambert(0xfcd9a0), 0, 0.005, 0.02);
    const sign = new T.Mesh(new T.PlaneGeometry(3.6, 0.7), new T.MeshBasicMaterial({ map: texture(512, 100, (g) => {
      g.fillStyle = '#120a24'; g.fillRect(0, 0, 512, 100); g.fillStyle = '#f9a8d4'; g.font = '800 64px Segoe UI, sans-serif'; g.textAlign = 'center'; g.shadowColor = '#ec4899'; g.shadowBlur = 18; g.fillText('DEVDESK BOWL', 256, 72);
    }) }));
    sign.position.set(0, 1.75, -C.LANE.head); s.add(sign);
    // pin lain hanya hiasan di lintasan samping
    const profile = [[0, 0], [0.032, 0], [0.056, 0.07], [0.06, 0.12], [0.034, 0.21], [0.024, 0.25], [0.035, 0.31], [0.03, 0.35], [0, 0.365]].map(([x, y]) => new T.Vector2(x, y));
    const pinGeo = new T.LatheGeometry(profile, 16), pinMat = new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }), red = lambert(0xdc2626);
    const makePin = () => {
      const g = new T.Group(); g.add(new T.Mesh(pinGeo, pinMat));
      const ring = new T.Mesh(new T.CylinderGeometry(0.0275, 0.0275, 0.018, 16, 1, true), red); ring.position.y = 0.245; g.add(ring);
      s.add(g); return g;
    };
    for (const off of [-1.75, 1.75]) C.PINS.forEach((p) => makePin().position.set(off + p.x, 0, -p.z));
    v.pins = C.PINS.map(makePin);
    const ball = new T.Group(), skin = new T.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.18, metalness: 0.3 });
    ball.add(new T.Mesh(new T.SphereGeometry(ballR, 28, 20), skin));
    for (const [x, y] of [[-0.028, 0.02], [0.028, 0.02], [0, -0.03]]) { const hole = new T.Mesh(new T.SphereGeometry(0.016, 10, 8), lambert(0x020617)); hole.position.set(x, y, Math.sqrt(ballR * ballR - x * x - y * y) - 0.006); ball.add(hole); }
    s.add(ball); v.ball = ball; v.ballMat = skin;
    v.guide = new T.Group(); s.add(v.guide);
    for (let i = 1; i <= 12; i++) box(v.guide, 0.018, 0.004, 0.16, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 - i * 0.045 }), 0, 0.006, -i * 0.34);
    v.state = state; v.anim = null; v.aim = { x: 0, angle: 0, spin: 0, charge: -1, power: 0 }; v.botT = 0;
    v.avatars = new Map();
    hud.append(el('div', { class: 'ar-top' }, el('button', { onclick: () => end() }, 'Keluar'), ses.role !== 'guest' && el('button', { onclick: toLobby }, 'Lobi')));
    v.scoreEl = el('div', { class: 'ar-score' }); v.msg = el('div', { class: 'ar-msg' });
    v.fill = el('i'); v.help = el('div'); v.bar = el('div', { class: 'ar-bar' }, v.fill);
    hud.append(v.scoreEl, v.msg, el('div', { class: 'ar-foot' }, v.help, v.bar));
    // kamera di bawah papan skor
    v.camera.position.set(0, 1.45, 2.1); v.camera.lookAt(0, 0.35, -7);
    drawBowling();
  }

  const myTurn = (v) => !v.anim && !v.state.done && v.state.players[v.state.turn].id === myId() && !v.state.players[v.state.turn].bot && !v.sent;

  function rollMarks(frame, last) {
    let stood = 10;
    return frame.map((n, i) => {
      let mark = n === 0 ? '-' : String(n);
      if (n === stood) mark = stood === 10 && (i === 0 || last) ? 'X' : '/';
      stood = n === stood ? 10 : stood - n;
      return mark;
    }).join(' ');
  }

  function drawBowling() {
    const v = ses.view, st = v.anim ? v.anim.prev : v.state, n = st.frames;
    const head = el('tr', {}, el('th', {}, 'Pemain'), Array.from({ length: n }, (_, i) => el('th', {}, i + 1)), el('th', {}, 'Total'));
    v.scoreEl.textContent = '';
    v.scoreEl.append(el('table', {}, head, st.players.map((p, i) => {
      const frames = C.splitFrames(p.rolls, n), sums = C.scoreFrames(p.rolls, n);
      return el('tr', { class: !st.done && i === st.turn ? 'turn' : '' }, el('td', {}, str(p.name)),
        Array.from({ length: n }, (_, f) => el('td', {}, el('small', {}, frames[f] ? rollMarks(frames[f], f === n - 1) : ''), sums[f] ?? '')),
        el('td', {}, el('b', {}, C.totalScore(p.rolls, n))));
    })));
    const cur = v.state.players[v.state.turn];
    v.help.textContent = myTurn(v) ? 'Giliranmu · A/D geser · mouse arahkan · Q/E putaran (' + (v.aim.spin > 0 ? 'kanan ' : v.aim.spin < 0 ? 'kiri ' : '') + Math.abs(Math.round(v.aim.spin * 100)) + '%) · tahan Spasi/klik lalu lepas'
      : v.anim ? '' : v.state.done ? 'Selesai' : 'Giliran ' + str(cur.name) + '…';
    v.bar.style.visibility = myTurn(v) ? 'visible' : 'hidden';
  }

  function hostRoll(shot) {
    const v = ses.view, before = v.state.standing.slice(), clean = C.cleanShot(shot);
    const next = JSON.parse(JSON.stringify(v.state));
    const res = C.applyRoll(next, C.standingAfter(C.rollOut(before, clean)));
    broadcast({ bowl: { shot: clean, before, state: next, res } });
    playRoll(clean, before, next, res);
  }

  function playRoll(shot, before, next, res) {
    const v = ses.view, prev = v.anim ? v.anim.next : v.state;
    v.anim = { sim: C.createRoll(before, shot), prev, next, res, wait: 1.6, shot, heard: 0, fall: C.PINS.map(() => 0) };
    v.state = next; v.sent = false; v.botT = 0; v.msg.textContent = '';
    sfx('flick');
    drawBowling();
  }

  function finishRoll(v) {
    v.anim = null; v.msg.textContent = '';
    v.aim.charge = -1; v.aim.power = 0;
    drawBowling();
    if (!v.state.done) return;
    const rows = v.state.players.map((p) => [str(p.name), C.totalScore(p.rolls, v.state.frames)]).sort((a, b) => b[1] - a[1]);
    const mine = v.state.players.find((p) => p.id === myId()), won = mine && C.totalScore(mine.rolls, v.state.frames) === rows[0][1];
    sfx(won ? 'win' : 'lose');
    ses.result = { title: won ? 'Kamu menang!' : rows[0][0] + ' menang', rows };
    ses.screen = 'result'; ses.lobby && (ses.lobby.playing = false);
    drawCard();
  }

  function throwBall() {
    const v = ses.view, a = v.aim;
    if (a.charge < 0) return;
    a.charge = -1;
    if (!myTurn(v)) return;
    const shot = { x: a.x, angle: a.angle, power: a.power, spin: a.spin };
    if (isRef()) hostRoll(shot);
    else { v.sent = true; send(ses.hostId, { op: { a: 'roll', shot } }); drawBowling(); setTimeout(() => { if (ses && ses.view === v && v.sent) { v.sent = false; drawBowling(); } }, 4000); }
  }

  function showPin(g, x, z, fall, dx, dz) {
    const T = window.THREE;
    g.position.set(x, fall * 0.06, -z);
    g.quaternion.setFromAxisAngle(new T.Vector3(-dz, 0, -dx).normalize(), fall * Math.PI / 2);
  }

  function updateBowling(v, dt) {
    const a = v.anim, aim = v.aim, st = v.state;
    if (a) {
      const done = C.stepRoll(a.sim, dt), b = a.sim.ball;
      if (a.sim.hits > a.heard + 0.6) { a.heard = a.sim.hits; sfx('clack', Math.min(1, a.sim.hits / 6)); }
      v.ball.position.set(b.x, a.sim.gutter ? C.LANE.ballR - 0.06 : C.LANE.ballR, -b.z);
      v.ball.rotation.x -= (b.vz * dt) / C.LANE.ballR; v.ball.rotation.z -= (b.vx * dt) / C.LANE.ballR;
      v.ball.visible = b.z < C.LANE.end;
      a.sim.pins.forEach((p, i) => {
        v.pins[i].visible = !!p;
        if (!p) return;
        if (p.down) a.fall[i] = Math.min(1, a.fall[i] + dt * 5);
        showPin(v.pins[i], p.x, p.z, a.fall[i], p.dx, p.dz);
      });
      if (done) {
        if (!a.said) {
          a.said = true;
          v.msg.textContent = a.res.strike ? 'STRIKE!' : a.res.spare ? 'SPARE!' : a.sim.gutter ? 'Selokan…' : (a.res.down || 0) + ' pin';
          sfx(a.res.strike || a.res.spare ? 'win' : a.sim.gutter ? 'miss' : 'ding');
        }
        if ((a.wait -= dt) <= 0) finishRoll(v);
      }
      const camZ = -Math.max(-2.1, Math.min(8.2, b.z - 2.8)), k = Math.min(1, dt * 5);
      v.camera.position.z += (camZ - v.camera.position.z) * k;
      v.camera.position.x += (b.x * 0.4 - v.camera.position.x) * k;
    } else {
      if (myTurn(v)) {
        const side = (held.has('d') || held.has('arrowright') ? 1 : 0) - (held.has('a') || held.has('arrowleft') ? 1 : 0);
        aim.x = Math.max(-0.42, Math.min(0.42, aim.x + side * dt * 0.4));
        if (aim.charge >= 0) { aim.charge += dt; const t = (aim.charge / 0.9) % 2; aim.power = t > 1 ? 2 - t : t; }
      }
      v.fill.style.width = Math.round(aim.power * 100) + '%';
      C.PINS.forEach((p, i) => { v.pins[i].visible = st.standing[i] && !st.done; showPin(v.pins[i], p.x, p.z, 0, 0, 1); });
      v.ball.visible = !st.done;
      v.ball.position.set(myTurn(v) ? aim.x : 0, C.LANE.ballR, -0.15); v.ball.rotation.set(0, Math.PI, 0);
      const k = Math.min(1, dt * 4);
      v.camera.position.z += (2.1 - v.camera.position.z) * k;
      v.camera.position.x += ((myTurn(v) ? aim.x * 0.6 : 0) - v.camera.position.x) * k;
      // bot dan pemain yang digantikan bot dilempar oleh pemegang aturan
      const cur = st.players[st.turn];
      if (isRef() && !st.done && cur.bot && (v.botT += dt) > 1.2) hostRoll(C.botShot(st.standing, ses.lobby.level));
    }
    v.guide.visible = !v.anim && myTurn(v);
    v.guide.position.set(aim.x, 0, -0.15); v.guide.rotation.y = -aim.angle;
    const turn = (v.anim ? v.anim.prev : st).players[(v.anim ? v.anim.prev : st).turn];
    if (turn) standBowler(v, turn);
  }

  // karakter yang sedang melempar berdiri di samping garis lempar
  function standBowler(v, p) {
    if (v.bowler === p.id) return;
    let c = v.avatars.get(p.id);
    if (!c) { c = character(p); c.mesh.scale.setScalar(0.62); c.mesh.position.set(-0.92, 0, -1.4); v.avatars.set(p.id, c); v.scene.add(c.mesh); }
    v.avatars.forEach((o, id) => { o.mesh.visible = id === p.id; });
    v.bowler = p.id;
  }

  /* ---------- paintball ---------- */
  function openPaintball(setup) {
    const T = window.THREE, v = baseView('paintball', 0x9fd0f5, 75), s = v.scene;
    const players = setup.players.map((p) => ({ id: str(p.id), name: str(p.name), bot: !!p.bot }));
    const m = C.newMatch(players, { mode: setup.mode, level: setup.level });
    // tamu mengambil posisi spawn dari snapshot host
    if (!isRef()) m.players.forEach((p) => { p.life = 0; });
    v.match = m;
    v.decor = window.DDPaintballScene.build(T, s, { MAP: C.MAP, BOXES: C.BOXES, rand: seeded(7) });
    const color = (i) => (m.mode === 'tim' ? TEAM[m.players[i].team] : COLORS[i % COLORS.length]);
    v.color = color;
    v.me = m.players.findIndex((p) => p.id === myId());
    const shade = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
    const steel = lambert(0x20242e), black = lambert(0x0d1016);
    const round = (parent, r, len, material, x, y, z) => {
      const o = new T.Mesh(new T.CylinderGeometry(r, r, len, 12), material);
      o.position.set(x, y, z); o.rotation.x = Math.PI / 2; parent.add(o);
      return o;
    };
    v.bodies = m.players.map((p, i) => {
      if (i === v.me) return null;
      const c = character(p), g = new T.Group();
      g.add(c.mesh);
      const shadow = new T.Mesh(new T.CircleGeometry(0.42, 20), shade); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.015; g.add(shadow);
      const gem = new T.Mesh(new T.OctahedronGeometry(0.13), new T.MeshBasicMaterial({ color: color(i) })); gem.position.y = 2.15; g.add(gem);
      // rompi, tangki di punggung, dan marker dalam satu grup supaya ikut hilang saat kena
      const vest = new T.Group(); g.add(vest);
      box(vest, 0.52, 0.34, 0.34, lambert(color(i)), 0, 1.2, 0);
      box(vest, 0.54, 0.07, 0.36, black, 0, 1.06, 0);
      round(vest, 0.09, 0.34, lambert(0xcbd5e1), 0, 1.22, 0.24).rotation.x = 0;
      const gun = new T.Group(); gun.position.set(0.24, 1.18, -0.3); g.add(gun);
      box(gun, 0.1, 0.12, 0.42, steel, 0, 0, 0);
      round(gun, 0.028, 0.3, black, 0, 0.02, -0.34);
      const pod = new T.Mesh(new T.SphereGeometry(0.08, 12, 8), lambert(color(i))); pod.position.y = 0.11; gun.add(pod);
      g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw; s.add(g);
      return { g, c, vest, gun, gem };
    });
    v.camera.rotation.order = 'YXZ'; s.add(v.camera);
    const gun = new T.Group(), mine = lambert(v.me >= 0 ? color(v.me) : '#888888'), glove = lambert(0x1c1f26);
    box(gun, 0.09, 0.11, 0.42, lambert(0x333a48), 0, 0, 0);
    box(gun, 0.095, 0.025, 0.3, mine, 0, 0.02, -0.02);
    round(gun, 0.027, 0.34, black, 0, 0.025, -0.36);
    round(gun, 0.038, 0.07, steel, 0, 0.025, -0.53);
    box(gun, 0.018, 0.04, 0.018, black, 0, 0.075, -0.18);
    box(gun, 0.065, 0.17, 0.08, black, 0, -0.12, 0.1);
    box(gun, 0.055, 0.13, 0.06, black, 0, -0.1, -0.12);
    round(gun, 0.048, 0.24, lambert(0xcbd5e1), 0, -0.04, 0.3);
    const hopper = new T.Mesh(new T.SphereGeometry(0.085, 16, 12), mine); hopper.position.set(0, 0.125, 0.02); gun.add(hopper);
    box(gun, 0.04, 0.05, 0.05, steel, 0, 0.065, 0.02);
    box(gun, 0.1, 0.1, 0.11, glove, 0.01, -0.14, 0.1);
    box(gun, 0.1, 0.09, 0.1, glove, -0.01, -0.1, -0.12);
    box(gun, 0.09, 0.09, 0.34, mine, 0.08, -0.2, 0.3).rotation.set(0.35, 0.28, 0);
    box(gun, 0.08, 0.08, 0.36, mine, -0.13, -0.2, 0.1).rotation.set(0.25, -0.65, 0);
    gun.position.set(0.22, -0.2, -0.45); v.camera.add(gun); v.gun = gun;
    v.ballGeo = new T.SphereGeometry(0.065, 10, 8);
    v.splatGeo = new T.PlaneGeometry(0.46, 0.46);
    // bentuk cipratan: gumpalan tak beraturan dengan percikan di sekelilingnya
    v.splatTex = texture(128, 128, (g) => {
      const r = seeded(11);
      g.fillStyle = '#fff';
      const dot = (x, y, size) => { g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.fill(); };
      dot(64, 64, 26);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, d = 18 + r() * 14; dot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 7 + r() * 9); }
      for (let i = 0; i < 16; i++) { const a = r() * Math.PI * 2, d = 40 + r() * 18; dot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + r() * 4); }
    });
    v.balls = new Map(); v.splats = []; v.started = false; v.shooting = false; v.recoil = 0; v.sendT = 0; v.tab = false; v.feed = [];
    v.hp = el('div', { class: 'ar-hp' }); v.ammo = el('div', { class: 'ar-ammo' }); v.cross = el('div', { class: 'ar-cross' });
    v.scoreEl = el('div', { class: 'ar-score' }); v.msg = el('div', { class: 'ar-msg' }); v.feedEl = el('div', { class: 'ar-feed' }); v.hurt = el('div', { class: 'ar-hurt' });
    hud.append(v.hurt, v.cross, v.hp, v.ammo, v.scoreEl, v.msg, v.feedEl);
    ses.screen = 'pause';
    drawCard();
  }

  function lock() { try { const r = canvas.requestPointerLock && canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* butuh gestur */ } }
  function resume() {
    const v = ses.view;
    if (!v.started) sfx('go');
    v.started = true; ses.screen = 'paintball';
    drawCard(); lock();
  }
  function pause() {
    const v = ses && ses.view;
    if (!v || v.kind !== 'paintball' || ses.screen !== 'paintball') return;
    v.shooting = false; held.clear();
    ses.screen = 'pause'; drawCard();
  }
  function onLock() { if (ses && !document.pointerLockElement) pause(); }

  const shotSound = (p) => {
    const v = ses.view, me = v.match.players[v.me];
    if (!me) return;
    const d = Math.hypot(p[0] - me.x, p[2] - me.z);
    if (d < 16) sfx('piece', 1 - d / 16);
  };

  // kejadian kena/tag (dari simulasi sendiri atau dari host)
  function fx(e) {
    const v = ses.view, m = v.match;
    if (!m.players[e.by] || !m.players[e.to]) return;
    if (e.k === 'hit') {
      if (e.by === v.me) { v.hitT = 0.15; sfx('paddle'); }
      if (e.to === v.me) { v.hurtT = 0.6; sfx('crash'); }
    } else if (e.k === 'tag') {
      v.feed.push({ t: 4, by: e.by, to: e.to });
      if (e.by === v.me) sfx('ding');
    }
  }

  function addSplat(e) {
    const v = ses.view, T = window.THREE;
    const o = new T.Mesh(v.splatGeo, new T.MeshBasicMaterial({ color: v.color(e.by), map: v.splatTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: T.DoubleSide }));
    o.position.set(e.p[0] + e.n[0] * 0.012, e.p[1] + e.n[1] * 0.012, e.p[2] + e.n[2] * 0.012);
    o.lookAt(o.position.x + e.n[0], o.position.y + e.n[1], o.position.z + e.n[2]);
    o.rotateZ(Math.random() * 6); o.scale.set(0.7 + Math.random() * 0.8, 0.7 + Math.random() * 0.8, 1);
    v.scene.add(o); v.splats.push(o);
    if (v.splats.length > 220) { const old = v.splats.shift(); v.scene.remove(old); old.material.dispose(); }
  }

  function updatePaintball(v, dt) {
    const m = v.match, me = m.players[v.me], paused = ses.screen === 'pause';
    // main sendiri: jeda menghentikan pertandingan; main bareng tetap berjalan
    const frozen = ses.role === 'solo' && (!v.started || paused);
    const alive = me && me.dead <= 0 && !m.over;
    if (alive && !paused && v.started) {
      if (held.has('arrowleft')) me.yaw += dt * 2.4; if (held.has('arrowright')) me.yaw -= dt * 2.4;
      const f = (held.has('w') || held.has('arrowup') ? 1 : 0) - (held.has('s') || held.has('arrowdown') ? 1 : 0), r = (held.has('d') ? 1 : 0) - (held.has('a') ? 1 : 0);
      if (f || r) {
        const sp = (C.SPEED * (held.has('shift') ? 1.35 : 1) * dt) / Math.hypot(f, r);
        C.move(me, (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * r) * sp, (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * r) * sp);
        me.walk += dt * 9;
      }
      if ((v.shooting || held.has(' ')) && C.fire(m, v.me, me.yaw, me.pitch)) {
        v.recoil = 1; sfx('piece', 1);
        if (!isRef()) send(ses.hostId, { op: { a: 'fire', x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch, life: me.life } });
      }
    }
    const before = m.players.map((p) => [p.x, p.z]);
    if (!frozen) C.stepMatch(m, dt, isRef());
    const out = [];
    for (const e of m.events) {
      if (e.k === 'splat') { addSplat(e); continue; }
      if (e.k === 'shot') { if (e.by !== v.me && isRef()) shotSound(e.p); } else fx(e);
      out.push(e);
    }
    m.events.length = 0;
    if (ses.role === 'host') (v.queue = v.queue || []).push(...out);
    if (ses.net && (v.sendT += dt) >= 0.1) {
      v.sendT = 0;
      if (ses.role === 'host') { broadcast({ snap: C.pack(m), ev: (v.queue || []).slice(0, 24) }); v.queue = []; }
      else if (me && me.dead <= 0 && v.started) send(ses.hostId, { op: { a: 'pos', x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch, life: me.life } });
    }

    v.decor.update(performance.now() / 1000);
    const k = Math.min(1, dt * 15);
    v.bodies.forEach((b, i) => {
      if (!b) return;
      const p = m.players[i], down = p.dead > 0, moved = Math.hypot(p.x - before[i][0], p.z - before[i][1]) + Math.hypot(p.x - b.g.position.x, p.z - b.g.position.z);
      b.g.visible = !p.gone && !(p.shield > 0 && Math.floor(performance.now() / 120) % 2);
      if (Math.hypot(p.x - b.g.position.x, p.z - b.g.position.z) > 3) b.g.position.set(p.x, 0, p.z);
      else { b.g.position.x += (p.x - b.g.position.x) * k; b.g.position.z += (p.z - b.g.position.z) * k; }
      b.g.rotation.y += Math.atan2(Math.sin(p.yaw - b.g.rotation.y), Math.cos(p.yaw - b.g.rotation.y)) * k;
      b.c.mesh.rotation.x = down ? -Math.PI / 2 : 0;
      b.c.mesh.position.y = down ? 0.2 : 0;
      b.vest.visible = b.gun.visible = b.gem.visible = !down;
      if (moved > 0.01) p.walk += dt * 9;
      const swing = moved > 0.01 && !down ? Math.sin(p.walk) * 0.6 : 0;
      b.c.legs[0].rotation.x = swing; b.c.legs[1].rotation.x = -swing;
      b.c.arms[1].rotation.x = down ? 0 : 1.2;
    });
    const live = new Set(m.shots);
    v.balls.forEach((o, shot) => { if (!live.has(shot)) { v.scene.remove(o); o.material.dispose(); v.balls.delete(shot); } });
    for (const shot of m.shots) {
      let o = v.balls.get(shot);
      if (!o) { o = new window.THREE.Mesh(v.ballGeo, new window.THREE.MeshBasicMaterial({ color: v.color(shot.by) })); v.balls.set(shot, o); v.scene.add(o); }
      o.position.fromArray(shot.p);
    }

    if (me) {
      v.camera.position.set(me.x, me.dead > 0 ? 0.6 : C.EYE, me.z);
      v.camera.rotation.set(me.pitch, me.yaw, me.dead > 0 ? 0.5 : 0);
      v.recoil = Math.max(0, v.recoil - dt * 8);
      v.gun.visible = me.dead <= 0;
      v.gun.position.set(0.22, -0.2 - (me.reload > 0 ? 0.14 : 0), -0.45 + v.recoil * 0.07);
      v.hp.textContent = '♥'.repeat(Math.max(0, me.hp)) + '♡'.repeat(Math.max(0, C.HP - me.hp));
      v.ammo.textContent = me.reload > 0 ? 'isi ulang…' : me.ammo + ' / ' + C.AMMO;
      v.msg.textContent = me.dead > 0 && !m.over ? 'Kena! muncul lagi ' + Math.ceil(me.dead) : '';
    }
    v.hitT = Math.max(0, (v.hitT || 0) - dt); v.hurtT = Math.max(0, (v.hurtT || 0) - dt);
    v.cross.classList.toggle('hit', v.hitT > 0);
    v.hurt.style.opacity = v.hurtT > 0 ? '1' : '0';
    drawMatchHud(v, dt);
    // tamu yang belum menekan "Mulai main" tetap harus melihat hasilnya
    if (m.over && v.started !== 'done') finishMatch(v);
  }

  function drawMatchHud(v, dt) {
    const m = v.match, clock = Math.floor(m.time / 60) + ':' + String(Math.floor(m.time % 60)).padStart(2, '0');
    v.feed = v.feed.filter((f) => (f.t -= dt) > 0).slice(-4);
    const key = [clock, v.tab, m.players.map((p) => p.score + '/' + p.deaths).join(), v.feed.map((f) => f.by + '>' + f.to).join()].join('|');
    if (key === v.hudKey) return;
    v.hudKey = key;
    const me = m.players[v.me];
    v.scoreEl.textContent = '';
    v.scoreEl.append(m.mode === 'tim'
      ? el('b', {}, el('span', { style: 'color:' + TEAM[0] }, 'Merah ' + C.teamScore(m, 0)), '  ·  ' + clock + '  ·  ', el('span', { style: 'color:' + TEAM[1] }, C.teamScore(m, 1) + ' Biru'), '  / ' + m.target)
      : el('b', {}, (me ? me.score : 0) + ' tag  ·  ' + clock + '  ·  target ' + m.target));
    if (v.tab) v.scoreEl.append(el('table', {}, el('tr', {}, el('th', {}, 'Pemain'), el('th', {}, 'Tag'), el('th', {}, 'Kena')),
      m.players.map((p, i) => [p, i]).sort((a, b) => b[0].score - a[0].score).map(([p, i]) => el('tr', {}, el('td', { style: 'color:' + v.color(i) }, p.name), el('td', {}, p.score), el('td', {}, p.deaths)))));
    v.feedEl.textContent = '';
    v.feedEl.append(...v.feed.map((f) => el('div', {}, el('b', { style: 'color:' + v.color(f.by) }, m.players[f.by].name), ' ➜ ', el('b', { style: 'color:' + v.color(f.to) }, m.players[f.to].name))));
  }

  function finishMatch(v) {
    const m = v.match, won = C.winners(m), iWon = won.some((p) => p.id === myId());
    v.started = 'done'; v.shooting = false;
    if (ses.role === 'host') { broadcast({ snap: C.pack(m), ev: [] }); ses.lobby.playing = false; }
    const title = won.length === m.players.length ? 'Seri!' : m.mode === 'tim' ? 'Tim ' + (won[0].team ? 'Biru' : 'Merah') + ' menang' : won.map((p) => p.name).join(' & ') + ' menang';
    ses.result = { title: iWon && title !== 'Seri!' ? title + ' 🎉' : title, rows: [...m.players].sort((a, b) => b.score - a.score).map((p) => [p.name, p.score + ' tag · ' + p.deaths + '× kena']) };
    ses.screen = 'result';
    if (document.pointerLockElement) document.exitPointerLock();
    sfx(iWon ? 'win' : 'lose');
    drawCard();
  }

  /* ---------- masukan ---------- */
  function onDown(e) {
    const v = ses && ses.view;
    if (!v || e.button !== 0) return;
    if (v.kind === 'bowling' && ses.screen === 'bowling' && myTurn(v)) v.aim.charge = 0;
    else if (v.kind === 'paintball' && ses.screen === 'paintball') { if (document.pointerLockElement === canvas) v.shooting = true; else lock(); }
  }
  function onUp(e) {
    const v = ses && ses.view;
    if (!v || e.button !== 0) return;
    if (v.kind === 'bowling') throwBall(); else v.shooting = false;
  }
  function onMouse(e) {
    const v = ses && ses.view;
    if (!v) return;
    if (v.kind === 'bowling') { if (myTurn(v)) v.aim.angle = Math.max(-0.09, Math.min(0.09, (e.clientX / innerWidth - 0.5) * 0.22)); return; }
    const me = v.match.players[v.me];
    if (!me || ses.screen !== 'paintball' || document.pointerLockElement !== canvas || me.dead > 0) return;
    me.yaw -= e.movementX * 0.0022; me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch - e.movementY * 0.0022));
  }

  function onKey(e) {
    if (!ses || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase(), v = ses.view;
    // V = mic suara tetap milik voice.js; huruf yang sedang diketik di kolom lain dibiarkan
    if (k === 'v' || e.target.closest?.('input, textarea')) return;
    e.stopImmediatePropagation();
    if ([' ', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'escape'].includes(k)) e.preventDefault();
    held.add(k);
    if (!v) return;
    if (v.kind === 'bowling') {
      if (!myTurn(v) || e.repeat) return;
      if (k === ' ') v.aim.charge = 0;
      if (k === 'q' || k === 'e') { v.aim.spin = Math.max(-1, Math.min(1, Math.round((v.aim.spin + (k === 'e' ? 0.25 : -0.25)) * 4) / 4)); drawBowling(); }
      return;
    }
    if (k === 'tab') v.tab = true;
    if (k === 'escape' && !e.repeat) { if (ses.screen === 'paintball') { if (document.pointerLockElement) document.exitPointerLock(); pause(); } else if (ses.screen === 'pause' && v.started) resume(); }
    const me = v.match.players[v.me];
    if (k === 'r' && me && ses.screen === 'paintball') { C.reload(me); if (!isRef()) send(ses.hostId, { op: { a: 'reload', life: me.life } }); }
  }
  function onKeyUp(e) {
    if (!ses) return;
    const k = e.key.toLowerCase(), v = ses.view;
    held.delete(k);
    if (v && v.kind === 'bowling' && k === ' ') throwBall();
    if (v && v.kind === 'paintball' && k === 'tab') v.tab = false;
  }

  function update(dt) {
    const v = ses && ses.view;
    if (!v) return;
    if (v.kind === 'bowling') updateBowling(v, dt); else updatePaintball(v, dt);
  }
  function loop(now) {
    if (!ses) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    update(dt);
    const v = ses && ses.view;
    if (v) renderer.render(v.scene, v.camera);
  }

  /* ---------- bagian di menu gerbang ---------- */
  let codeIn = null;
  function gateSection(parent, online) {
    codeIn = codeIn || el('input', { placeholder: 'KODE ARENA', maxlength: 6, style: 'text-transform:uppercase;text-align:center' });
    parent.append(el('h4', {}, 'Arena di luar rumah'),
      el('div', { class: 'mp-f' }, ...Object.entries(GAMES).map(([id, g]) => el('button', { class: 'mp-btn', onclick: () => create(id) }, 'Room ' + g.name))),
      el('div', { class: 'mp-f' }, codeIn, el('button', { class: 'mp-btn', disabled: !online, onclick: () => join(codeIn.value.trim().toUpperCase()) }, 'Gabung arena')),
      el('small', { style: 'color:#8f9ab8' }, online ? 'Bisa lawan bot, atau ajak teman lewat kode room.' : 'Server offline: tetap bisa lawan bot.'));
  }

  addEventListener('keydown', onKey, true);
  addEventListener('keyup', onKeyUp, true);
  addEventListener('blur', () => held.clear());

  window.DDArena = { gateSection, create, join, joined, leave, hostChanged, drop, error, rtc, get isOpen() { return !!ses; } };
})();

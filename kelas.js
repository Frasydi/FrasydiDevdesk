/* Kelas: aula 3D yang dibagikan lewat kode. Pemilik menata ruangan lewat skrip (kelasdsl.js); stasiun dan event berjalan sendiri di tiap pemain.
   Jaringan lewat multi.js (pesan class_*), tampilan dunia lewat kelas3d.js + scene.js (DDRoom.lounge.hall). */
(() => {
  const DSL = window.DDKelasDSL, K3 = window.DDKelas3D, OB = window.DDKelasObj;
  if (!DSL || !K3 || !OB) return;
  const st = { list: [], cur: null, desc: null, script: '', at: -1, world: null, seq: 0, err: '', applied: null, panel: false, msg: '', room: 0, peers: new Map() };
  const DRAFT = (id) => 'dd.kelas.draft.' + id;
  const hall = () => window.DDRoom && window.DDRoom.lounge && window.DDRoom.lounge.hall;
  const send = (o) => window.DDMulti && window.DDMulti.send(o);
  const nowS = () => performance.now() / 1000;
  const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '');

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'style') Object.assign(e.style, v);
      else if (k in e && k !== 'list') e[k] = v;
      else e.setAttribute(k, v);
    });
    kids.flat().forEach((c) => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  }

  const ICONS = {
    select: '<path d="M5 3l14 7-6 2-2 6z"/>',
    move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
    rot: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>',
    scale: '<path d="M4 20L20 4M14 4h6v6M10 20H4v-6"/>',
    sculpt: '<path d="M4 20c3 0 5-1 5-4l7-7-3-3-7 7c-3 0-2 4-2 7z"/><path d="M14 6l3-3 4 4-3 3"/>',
    paint: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.5-1.3.2-2.3 1.5-2.3H18a3 3 0 0 0 3-3C21 7.8 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="7.8" r="1"/>',
    magnet: '<path d="M5 3v8a7 7 0 0 0 14 0V3h-4v8a3 3 0 0 1-6 0V3z"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    focus: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    spark: '<path d="M12 3l2.2 6.3L21 12l-6.8 2.7L12 21l-2.2-6.3L3 12l6.8-2.7z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>',
    prev: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    pin: '<path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
    box: '<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
    sphere: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><ellipse cx="12" cy="12" rx="4" ry="9"/>',
    cyl: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/>',
    cone: '<path d="M12 3L4 19c0 1.1 3.6 2 8 2s8-.9 8-2z"/>',
    torus: '<ellipse cx="12" cy="12" rx="9" ry="6"/><ellipse cx="12" cy="12" rx="3" ry="1.6"/>',
    plane: '<path d="M3 17l4-10h14l-4 10z"/>',
    text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    guide: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21c0-4.5 3-7 7-7s7 2.5 7 7z"/>',
    clay: '<path d="M5 15c-2-4 1-10 7-10s10 4 7 9c-1 3-3 5-7 5s-6-1-7-4z"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  };
  // ikon SVG garis (bukan emoji); warna mengikuti teks
  function ic(name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  const css = document.createElement('style');
  css.textContent = `
.ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
#kl-ed button:has(.ico),#kl-hud button:has(.ico){display:inline-flex;align-items:center;justify-content:center;gap:6px}
#kl-ed .eo-list .ic .ico{width:13px;height:13px}
#kl-ed .brand{display:inline-flex;align-items:center;gap:7px}
#kl-ban{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:40;max-width:min(560px,90vw);padding:9px 16px;border-radius:12px;background:rgba(15,23,42,.82);border:1px solid #38bdf8;color:#e2e8f0;font:600 14px Segoe UI,sans-serif;text-align:center;pointer-events:none;display:none}
#kl-ban small{display:block;font-weight:400;color:#94a3b8;margin-top:3px;white-space:pre-wrap}
#kl-hud{position:fixed;right:14px;bottom:14px;z-index:41;width:300px;max-height:70vh;overflow:auto;padding:12px;border-radius:14px;background:rgba(15,17,23,.94);border:1px solid #334155;color:#e2e8f0;font:13px Segoe UI,sans-serif;display:none}
#kl-hud h5{margin:0 0 6px;font-size:14px}#kl-hud .r{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
#kl-hud button,#kl-ed button{background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:8px;padding:5px 9px;cursor:pointer;font:inherit}
#kl-hud button:hover,#kl-ed button:hover{background:#334155}#kl-hud button.on{border-color:#fde047;color:#fde047}
#kl-hud .st{display:block;width:100%;text-align:left}#kl-hud .hint{color:#94a3b8;font-size:11px}
#kl-ed{position:fixed;inset:4vh 4vw;z-index:60;display:none;flex-direction:column;gap:10px;padding:14px;border-radius:20px;background:radial-gradient(1200px 600px at 0% 0%,#1e1b4b 0,transparent 55%),radial-gradient(900px 500px at 100% 100%,#083344 0,transparent 55%),#0b1020;border:1px solid #334a7a;box-shadow:0 30px 90px rgba(0,0,0,.65),0 0 0 1px rgba(125,211,252,.08) inset;color:#e2e8f0;font:13px Segoe UI,sans-serif}
#kl-ed *{scrollbar-width:thin;scrollbar-color:#3b4a6b transparent}
#kl-ed textarea{flex:1;min-height:120px;resize:none;background:#070b16;color:#dbeafe;border:1px solid #2b3a5c;border-radius:12px;padding:12px;font:13px/1.6 Consolas,monospace;tab-size:2}
#kl-ed textarea:focus,#kl-ed input:focus,#kl-ed select:focus{outline:0;border-color:#38bdf8;box-shadow:0 0 0 3px rgba(56,189,248,.18)}
#kl-ed .r{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#kl-ed pre{margin:0;max-height:32vh;overflow:auto;background:#070b16;border:1px solid #2b3a5c;border-radius:12px;padding:12px;font:12px/1.5 Consolas,monospace;white-space:pre-wrap;display:none}
#kl-ed .msg{color:#94a3b8;font-size:12px;white-space:pre-wrap}#kl-ed .msg.bad{color:#fca5a5}#kl-ed .msg.ok{color:#86efac}
#kl-ed button{background:linear-gradient(#222d49,#1a2440);color:#e2e8f0;border:1px solid #34456e;border-radius:10px;padding:6px 11px;cursor:pointer;font:600 12px Segoe UI,sans-serif;transition:transform .08s,border-color .15s,background .15s,box-shadow .15s}
#kl-ed button:hover{border-color:#60a5fa;background:linear-gradient(#2a3859,#202c4d);transform:translateY(-1px)}#kl-ed button:active{transform:none}
#kl-ed button:disabled{opacity:.45;cursor:default;transform:none}
#kl-ed button.pri{background:linear-gradient(135deg,#6366f1,#06b6d4);border-color:transparent;color:#fff;box-shadow:0 6px 18px rgba(99,102,241,.4)}
#kl-ed button.pri:hover{filter:brightness(1.12)}
#kl-ed button.danger:hover{border-color:#f87171;color:#fecaca}
#kl-ed .eo-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
#kl-ed .brand{font:800 15px Segoe UI,sans-serif;letter-spacing:.3px;background:linear-gradient(90deg,#a5b4fc,#67e8f9);-webkit-background-clip:text;background-clip:text;color:transparent;margin-right:6px}
#kl-ed .seg{display:inline-flex;padding:3px;gap:2px;border-radius:12px;background:#0a1226;border:1px solid #26365a}
#kl-ed .seg button{border:0;background:none;border-radius:9px;padding:5px 12px;box-shadow:none;color:#94a3b8}
#kl-ed .seg button:hover{background:#1b2746;color:#e2e8f0;transform:none}
#kl-ed .seg button.on{background:linear-gradient(135deg,#4f46e5,#0891b2);color:#fff;box-shadow:0 3px 10px rgba(79,70,229,.45)}
#kl-av{position:fixed;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;background:rgba(3,6,15,.72)}
#kl-av .av-card{width:min(720px,100%);max-height:100%;min-height:0;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:16px;background:#0b1020;border:1px solid #334a7a;box-shadow:0 20px 60px rgba(0,0,0,.6)}
#kl-av .av-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
#kl-av .av-body{overflow:auto;min-height:0;flex:1;border:1px solid #1c2a49;border-radius:12px;padding:8px;background:#070b16}
#kl-av .dc-avatar{display:flex;flex-direction:column;gap:8px}
#kl-av .dc-avatar .av-row{display:flex;flex-wrap:wrap;gap:4px}
#kl-av .dc-avatar .av-tabs{position:sticky;top:-8px;z-index:1;background:#070b16;padding:4px 0}
#kl-av .dc-avatar button.av-opt{display:inline-flex;flex-direction:column;align-items:center;gap:2px;width:78px;padding:4px;font-size:10.5px;line-height:1.15;text-align:center}
#kl-av .dc-avatar .av-pv{width:60px;height:60px;object-fit:contain;pointer-events:none}
#kl-av .dc-avatar .av-t{font-size:11px;color:#7dd3fc;text-align:left}
#kl-av .dc-avatar button.av-sw{width:22px;height:22px;padding:0;border-radius:6px}
#kl-av .dc-avatar button.av-sw.sel{outline:2px solid #f472b6;outline-offset:1px}
#kl-av .dc-avatar .av-row input[type=color]{width:30px;height:22px;padding:0;border:0;background:none}
#kl-av .dc-avatar button.on{background:linear-gradient(135deg,#4f46e5,#0891b2);color:#fff}
#kl-ed .seg.clay button.on{background:linear-gradient(135deg,#d97706,#ea580c);box-shadow:0 3px 10px rgba(217,119,6,.45)}
#kl-ed .grow{flex:1}
#kl-ed .eo{flex:1;min-height:0;display:none;gap:10px}
#kl-ed .card{background:rgba(12,19,40,.72);border:1px solid #26365a;border-radius:16px;backdrop-filter:blur(6px)}
#kl-ed .eo-l{width:212px;display:flex;flex-direction:column;gap:8px;min-height:0;padding:10px}
#kl-ed .eo-list{flex:1;overflow:auto;border-radius:12px;background:#070b16;border:1px solid #1c2a49;padding:4px}
#kl-ed .eo-list button{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:0;border-radius:8px;background:none;padding:6px 8px;box-shadow:none;font-weight:500;transform:none}
#kl-ed .eo-list button:hover{background:#15203b}
#kl-ed .eo-list button.on{background:linear-gradient(90deg,rgba(79,70,229,.55),rgba(8,145,178,.35));box-shadow:0 0 0 1px #6366f1 inset}
#kl-ed .eo-list .ic{width:22px;height:22px;border-radius:7px;display:grid;place-items:center;font-size:12px;flex:none;box-shadow:0 0 0 1px rgba(255,255,255,.18) inset}
#kl-ed .eo-list .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#kl-ed .eo-list .off{opacity:.5}
#kl-ed .eo-h{padding:8px 8px 4px;font:700 10px Segoe UI,sans-serif;letter-spacing:1.2px;text-transform:uppercase;color:#7dd3fc}
#kl-ed .eo-c{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
#kl-ed .eo-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#kl-ed .eo-sbar{display:none;gap:10px;flex-wrap:wrap;align-items:center;padding:7px 10px;border-radius:14px;background:linear-gradient(90deg,rgba(217,119,6,.18),rgba(234,88,12,.06));border:1px solid rgba(251,146,60,.4)}
#kl-ed .eo-sbar label{display:flex;align-items:center;gap:6px;font-size:11px;color:#fdba74}
#kl-ed .eo-sbar input[type=range]{width:96px;accent-color:#f97316;padding:0}
#kl-ed .eo-sbar.paint{background:linear-gradient(90deg,rgba(8,145,178,.2),rgba(79,70,229,.08));border-color:rgba(56,189,248,.4)}
#kl-ed .eo-sbar.paint label{color:#7dd3fc}#kl-ed .eo-sbar.paint input[type=color]{width:34px;height:24px;padding:0;border:0;background:none;cursor:pointer}
#kl-ed .eo-sbar .sw{width:22px;height:22px;padding:0;border-radius:6px}#kl-ed .eo-sbar .sw:hover{transform:none;border-color:#fff}
#kl-ed .eo-sbar .sw.on{outline:2px solid #f8fafc;outline-offset:1px}
#kl-ed .eo-vp{flex:1;min-height:200px;border:1px solid #2b3a5c;border-radius:16px;overflow:hidden;position:relative;background:radial-gradient(ellipse at 50% 30%,#26314f,#121829);box-shadow:0 0 0 1px rgba(255,255,255,.04) inset,0 10px 30px rgba(0,0,0,.4)}
#kl-ed .eo-keys{display:flex;flex-wrap:wrap;gap:5px 12px;font-size:11px;color:#8390ad;padding:0 4px}
#kl-ed .eo-keys kbd{background:#141e38;border:1px solid #33446d;border-bottom-width:2px;border-radius:5px;padding:0 6px;color:#c7d2fe;font:11px Consolas,monospace}
#kl-ed .eo-f{flex:none;width:300px;overflow:auto;display:grid;grid-template-columns:1fr 1fr;gap:9px;align-content:start;padding:12px}
#kl-ed .eo-f label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:#94a3b8}
#kl-ed .eo-f label.chk{flex-direction:row;align-items:center;gap:7px;font-size:12px;color:#e2e8f0}
#kl-ed .eo-f h6{grid-column:1/-1;margin:8px 0 0;padding:4px 8px;font:700 10px Segoe UI,sans-serif;letter-spacing:1.1px;text-transform:uppercase;color:#a5b4fc;background:linear-gradient(90deg,rgba(99,102,241,.22),transparent);border-left:3px solid #6366f1;border-radius:3px}
#kl-ed .eo-f h6:first-child{margin-top:0}#kl-ed .eo-f .wide{grid-column:1/-1}
#kl-ed .eo-f textarea.eo-code{flex:none;height:260px;resize:vertical;white-space:pre;font:11px/1.55 Consolas,monospace}
#kl-ed .eo input:not([type=checkbox]):not([type=range]),#kl-ed .eo select,#kl-ed .eo textarea,#kl-ed input:not([type=checkbox]):not([type=range]){background:#070b16;color:#e2e8f0;border:1px solid #2b3a5c;border-radius:8px;padding:5px 8px;font:13px Segoe UI,sans-serif;min-width:0;width:100%;box-sizing:border-box}
#kl-ed .eo input[type=checkbox]{accent-color:#6366f1}
#kl-ed .eo input[type=color]{padding:2px;height:30px;cursor:pointer}#kl-ed .eo textarea{resize:vertical;min-height:48px}
#kl-ed .eo-say{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:end;padding:8px;border-radius:10px;background:#0a1226;border:1px dashed #33446d}
#kl-ed .eo-say>:first-child{grid-column:1/-1}
#kl-ed .eo-clay{grid-column:1/-1;padding:9px 10px;border-radius:12px;background:linear-gradient(135deg,rgba(217,119,6,.18),rgba(234,88,12,.06));border:1px solid rgba(251,146,60,.4);color:#fdba74;font-size:12px;line-height:1.5}
.kl-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:4px 0}.kl-row b{flex:1;min-width:80px}.kl-row small{color:#8f9ab8}`;
  document.head.append(css);

  /* ---------- dunia ---------- */
  function clearWorld() {
    if (st.world) { st.world.dispose(); st.world = null; }
    const H = hall(); if (H) H.solids(null);
  }
  function showWorld(desc) {
    const H = hall(); if (!H || !st.cur) return;
    // skrip diperbarui: tetap di ruangan bernama sama
    const was = st.desc && st.desc.rooms && st.desc.rooms[st.room];
    clearWorld();
    st.desc = desc;
    hallEnts.clear();
    st.world = K3.build(window.THREE, desc);
    H.root.add(st.world.group); H.setEnv(desc.env);
    if (st.at >= desc.stations.length) st.at = -1;
    if (st.at >= 0) st.world.setActive(st.at, nowS());
    else if (was) st.world.setRoom(Math.max(0, st.world.rooms.findIndex((r) => r.n === was.n)));
    syncRoom(true);
    const pos = H.pos, r = st.world.rooms[st.world.room];
    if (pos && (Math.abs(pos.x) > r.w / 2 - 0.4 || Math.abs(pos.z) > r.d / 2 - 0.4)) toEntry();
    renderAll();
  }
  function toEntry() {
    const H = hall(); if (!H || !st.world) return;
    const e = K3.roomEntry(st.world.rooms[st.world.room]);
    H.teleport(e.x, e.z, e.yaw, e.pitch);
  }
  /* ruangan hanya berlaku di pemain ini; pemain lain diberi tahu lewat relay rtc supaya yang beda ruangan tidak terlihat */
  const others = () => { const M = window.DDMulti; return M && M.players ? M.players.filter((p) => p.id !== M.me) : []; };
  const tellRoom = (to) => send({ t: 'rtc', to, data: { studioRoom: st.room } });
  const showPeer = (id) => { const H = hall(); if (H && H.hidePeer) H.hidePeer(id, (st.peers.get(id) || 0) !== st.room); };
  function syncRoom(force) {
    const H = hall(); if (!H || !st.world) return;
    const i = st.world.room, changed = i !== st.room;
    if (!changed && !force) return;
    st.room = i;
    if (H.setRoom) H.setRoom(st.world.rooms[i]);
    H.solids(st.world.solids); H.dirty();
    others().forEach((p) => { showPeer(p.id); if (changed) tellRoom(p.id); });
  }
  function peerJoin(id) { st.peers.delete(id); showPeer(id); if (st.cur && st.room) tellRoom(id); }
  function peerRoom(id, i) { if (!st.cur || !Number.isInteger(i)) return; st.peers.set(id, i); showPeer(id); }
  function enterRoom(i) {
    if (!st.world) return;
    st.world.setRoom(i); st.at = st.world.active;
    syncRoom(); toEntry(); renderAll();
  }
  async function apply(script) {
    const tok = ++st.seq; st.script = script || '';
    try {
      const d = await DSL.compile(st.script);
      if (tok !== st.seq || !st.cur) return null;
      st.err = ''; st.applied = st.script; showWorld(d); return d;
    } catch (e) {
      if (tok === st.seq) { st.err = e.message; renderAll(); }
      return null;
    }
  }
  function goTo(i) {
    const H = hall(), s = st.desc && st.desc.stations[i], pose = K3.stationPose(s);
    if (H && pose) H.teleport(pose.x, pose.z, pose.yaw, pose.pitch);
  }
  // pindah stasiun hanya berlaku untuk pemain ini; i = -1 mengulang dari awal
  function visit(i, sync) {
    if (!st.world) return;
    st.world.setActive(i, nowS(), sync);
    st.at = st.world.active;
    syncRoom();
    if (st.at >= 0) goTo(st.at); else toEntry();
    renderAll();
  }
  // klik objek di aula (pemandu dll): lanjut ucapan atau lompat ke stasiun
  const hallEnts = new Map();
  function hallPick(ray) {
    if (!st.world) return null;
    const r = st.world.pick(ray, 14); if (!r) return null;
    let e = hallEnts.get(r.oi); if (!e) hallEnts.set(r.oi, e = { name: 'Objek interaktif', hall: true, oi: r.oi, reach: 14 });
    e.hint = r.hint; return { d: r.d, ent: e };
  }
  function hallClick(oi) {
    if (!st.world) return;
    const go = st.world.click(oi);
    if (go && typeof go === 'object') enterRoom(go.room);
    else if (go >= 0) visit(go);
  }
  const tick = () => {
    if (!st.world) return;
    const H = hall(); st.world.tick(nowS(), H && H.pos);
    if (st.world.active !== st.at) { st.at = st.world.active; renderAll(); }
  };

  /* ---------- jaringan ---------- */
  function onMsg(m) {
    if (m.t === 'class_list') { st.list = Array.isArray(m.classes) ? m.classes : []; if (window.DDMulti) window.DDMulti.refreshGate(); return; }
    if (!st.cur) return;
    if (m.t === 'class_script') {
      if (m.name) st.cur.name = m.name;
      if (typeof m.script === 'string' && m.script !== st.applied) apply(m.script);
      renderAll();
    }
  }
  function joined(m) {
    left(true);
    const c = m.cls || { id: m.id };
    st.cur = { id: c.id, name: c.name || '', own: !!c.own, code: c.code || '' };
    st.at = -1; st.applied = null; st.err = ''; st.room = 0; st.peers.clear();
    const H = hall(); if (H) { H.hooks.frame = tick; H.hooks.pick = hallPick; H.hooks.click = hallClick; }
    const mine = st.cur.own && localStorage.getItem(DRAFT(st.cur.id));
    apply(c.script || '');
    if (ed) ed.setSource(mine != null ? mine : c.script || '');
    renderAll();
  }
  function left(quiet) {
    st.seq++; clearWorld();
    const H = hall(); if (H && H.hooks.frame === tick) { H.hooks.frame = null; H.hooks.pick = H.hooks.click = null; }
    hallEnts.clear();
    st.cur = null; st.desc = null; st.panel = false;
    closeEditor();
    if (!quiet) renderAll();
    else hud.style.display = ban.style.display = 'none';
  }
  const leave = () => { if (window.DDMulti) window.DDMulti.goHome(); };

  /* ---------- HUD ---------- */
  const ban = h('div', { id: 'kl-ban' }), hud = h('div', { id: 'kl-hud' });
  document.body.append(ban, hud);
  function renderAll() {
    const c = st.cur;
    if (!c) { hud.style.display = ban.style.display = 'none'; return; }
    const sts = st.desc ? st.desc.stations : [], a = st.at;
    if (a >= 0 && sts[a]) { ban.style.display = 'block'; ban.textContent = ''; ban.append((a + 1) + '. ' + sts[a].t); if (sts[a].d) ban.append(h('small', {}, sts[a].d)); } else ban.style.display = 'none';
    hud.style.display = st.panel ? 'block' : 'none';
    if (!st.panel) return;
    hud.textContent = '';
    hud.append(h('h5', {}, 'Studio ' + c.name)); if (st.err) hud.append(h('div', { style: { color: '#f87171' } }, st.err));
    if (sts.length) hud.append(h('div', { class: 'r' },
      h('button', { onclick: () => visit(Math.max(0, a - 1), true), title: 'Sebelumnya ( , )' }, ic('prev')),
      h('button', { onclick: () => visit(Math.min(sts.length - 1, a + 1), true), title: 'Berikutnya ( . )' }, ic('next')),
      h('button', { onclick: () => visit(-1) }, 'Ulang dari awal')));
    if (c.own) {
      hud.append(h('div', { class: 'r' }, h('button', { onclick: openEditor }, 'Editor skrip'), c.code ? h('button', { onclick: () => navigator.clipboard && navigator.clipboard.writeText(c.code) }, 'Salin kode ' + c.code) : null));
    }
    const rooms = (st.desc && st.desc.rooms) || [];
    if (rooms.length > 1) hud.append(h('div', { class: 'hint' }, 'Ruangan'), h('div', { class: 'r' }, rooms.map((r, i) => h('button', { class: i === st.room ? 'on' : '', onclick: () => enterRoom(i) }, r.n))));
    if (sts.length) sts.forEach((s, i) => hud.append(h('button', { class: 'st' + (i === a ? ' on' : ''), onclick: () => visit(i, true) }, (i + 1) + '. ' + s.t)));
    else hud.append(h('div', { class: 'hint' }, c.own ? 'Belum ada stasiun. Buka editor dan tambahkan stasiun("Judul", {x, z}).' : 'Pemilik belum membuat stasiun.'));
    hud.append(h('div', { class: 'r' }, h('button', { onclick: leave }, 'Keluar studio')), h('div', { class: 'hint' }, '`: panel · , / . : stasiun sebelum/berikut'));
  }
  function togglePanel(on) {
    st.panel = on ?? !st.panel;
    if (st.panel && document.exitPointerLock) document.exitPointerLock();
    renderAll();
  }

  /* ---------- editor objek (viewport 3D ala Blender + daftar + properti) ---------- */
  // ta = skrip Utama (pegangan {value}); models = { names(), get(nama), set(nama, kode) } berkas model
  function objPane(ta, say, draft, models, fullScript) {
    const VW = window.DDKelasView, modelNames = models.names;
    const eo = { data: OB.normalize(null), sel: null, view: null, undo: [], ui: 0, raf: 0, rfRaf: 0, room: 0, models: null, tok: 0 };
    const kindSel = h('select', {}, Object.entries(OB.KINDS).map(([k, v]) => h('option', { value: k }, v.label)));
    const list = h('div', { class: 'eo-list' }), form = h('div', { class: 'eo-f card' }), host = h('div', { class: 'eo-vp' });
    const tools = {};
    const cur = () => { const s = eo.sel; return s ? (s.t === 'o' ? eo.data.objs : s.t === 's' ? eo.data.stations : eo.data.rooms)[s.i] : null; };
    const fa = (...kids) => kids.flat().forEach((k) => { if (k != null && k !== false) form.append(k); });
    // nilai rm objek/stasiun: '' = ruangan pertama
    const rmOf = (i) => (i ? eo.data.rooms[i].n : '');
    const vsel = () => { if (eo.view) eo.view.select(eo.sel && eo.sel.t !== 'r' ? eo.sel : null, true); };
    const gotoRoom = (i) => { eo.room = Math.min(Math.max(0, i), eo.data.rooms.length - 1); if (eo.view) eo.view.showRoom(); };

    const snapshot = () => JSON.stringify(eo.data);
    const pushUndo = () => {
      const s = snapshot();
      if (eo.undo.length && eo.undo[eo.ui] === s) return;
      eo.undo.length = eo.ui + 1; eo.undo.push(s); if (eo.undo.length > 60) eo.undo.shift(); eo.ui = eo.undo.length - 1;
    };
    const persist = () => { ta.value = OB.merge(ta.value, eo.data); draft(); };
    const rebuildSoon = () => { if (eo.rfRaf) return; eo.rfRaf = requestAnimationFrame(() => { eo.rfRaf = 0; if (eo.view) eo.view.rebuild(); }); };
    // perubahan struktur atau properti: simpan, rebuild pratinjau, catat undo
    const commit = () => { persist(); pushUndo(); rebuildSoon(); };
    const refreshSoon = () => { if (eo.raf) return; eo.raf = requestAnimationFrame(() => { eo.raf = 0; renderForm(); }); };

    const num = (label, get, set, step, min, max) => h('label', {}, label, h('input', { type: 'number', step: step || 0.1, min, max, value: Math.round(get() * 1000) / 1000, oninput: (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) { set(v); commit(); } } }));
    const txt = (label, get, set, cls, after) => h('label', { class: cls || '' }, label, h('input', { type: 'text', value: get(), maxLength: 600, oninput: (e) => { set(e.target.value); commit(); if (after) after(); } }));
    const pick = (label, opts, get, set, none) => h('label', {}, label, h('select', { onchange: (e) => { set(e.target.value); commit(); } }, opts.map((v) => h('option', { value: v, selected: v === get() }, v || none || ''))));
    const chk = (label, get, set) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!get(), onchange: (e) => { set(e.target.checked); commit(); } }), label);

    const select = (sel, fromView) => {
      eo.sel = sel; if (sel && sel.t === 'r') gotoRoom(sel.i);
      renderList(); renderForm();
      if (!fromView) vsel();
    };
    function renderList() {
      list.textContent = '';
      const o = eo.data.objs, s = eo.data.stations, rooms = eo.data.rooms, here = rmOf(eo.room);
      const ICON = { tanah: 'clay', kotak: 'box', bola: 'sphere', silinder: 'cyl', kerucut: 'cone', donat: 'torus', bidang: 'plane', teks: 'text', pemandu: 'guide', model: 'box' };
      const row = (t, i, label, icon, bg, off) => h('button', { class: (eo.sel && eo.sel.t === t && eo.sel.i === i) || (t === 'r' && eo.room === i) ? 'on' : '', onclick: () => select({ t, i }) }, h('span', { class: 'ic', style: { background: bg } }, ic(icon)), h('span', { class: 'nm' + (off ? ' off' : '') }, label));
      list.append(h('div', { class: 'eo-h' }, 'Ruangan (' + rooms.length + ')'));
      rooms.forEach((r, i) => list.append(row('r', i, r.n, 'focus', '#38bdf855')));
      const os = o.map((it, i) => [it, i]).filter(([it]) => it.rm === here), ss = s.map((it, i) => [it, i]).filter(([it]) => it.rm === here);
      list.append(h('div', { class: 'eo-h' }, 'Objek di ruangan ini (' + os.length + ')'));
      if (!os.length) list.append(h('div', { class: 'msg', style: { padding: '4px 10px' } }, 'Kosong. Pilih bentuk lalu Tambah.'));
      os.forEach(([it, i]) => list.append(row('o', i, (it.tampil ? '' : '(sembunyi) ') + it.nama, ICON[it.k] || 'box', it.warna + '55', !it.tampil)));
      list.append(h('div', { class: 'eo-h' }, 'Stasiun di ruangan ini (' + ss.length + ')'));
      ss.forEach(([it, i]) => list.append(row('s', i, (i + 1) + '. ' + it.t, 'pin', '#facc1555')));
    }
    // pindahkan objek/stasiun ke ruangan lain lalu ikut ke sana
    const roomSelect = (it) => (eo.data.rooms.length < 2 ? null : h('label', { class: 'wide' }, 'Ruangan', h('select', { onchange: (e) => { it.rm = rmOf(+e.target.value); gotoRoom(+e.target.value); commit(); renderList(); vsel(); } },
      eo.data.rooms.map((r, i) => h('option', { value: i, selected: rmOf(i) === it.rm }, r.n)))));
    function renameRoom(i, name) {
      const r = eo.data.rooms[i], old = r.n, n = name.trim().slice(0, 36);
      if (!n || eo.data.rooms.some((x) => x !== r && x.n === n)) { say('Nama ruangan harus diisi dan tidak boleh kembar.', 'bad'); renderForm(); return; }
      const ref = (v) => (v === '#' + old ? '#' + n : v);
      eo.data.objs.forEach((o) => { if (i && o.rm === old) o.rm = n; o.klik = ref(o.klik); o.alur.forEach((a) => { a.pindah = ref(a.pindah); a.lompat = ref(a.lompat); }); });
      if (i) eo.data.stations.forEach((s) => { if (s.rm === old) s.rm = n; });
      r.n = n; commit(); renderList(); renderForm();
    }
    function roomForm(r) {
      const i = eo.sel.i;
      const size = (label, k, lo, hi) => h('label', {}, label, h('input', { type: 'number', min: lo, max: hi, step: 1, value: r[k], onchange: (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) r[k] = Math.min(hi, Math.max(lo, v)); e.target.value = r[k]; commit(); if (eo.view) eo.view.showRoom(); } }));
      const color = (label, k, def) => h('label', {}, label, h('input', { type: 'color', value: r[k] || def, oninput: (e) => { r[k] = e.target.value; commit(); if (eo.view) eo.view.showRoom(); } }));
      fa(h('label', { class: 'wide' }, 'Nama ruangan', h('input', { type: 'text', value: r.n, maxLength: 36, onchange: (e) => renameRoom(i, e.target.value) })),
        h('h6', {}, 'Ukuran (meter)'), size('Lebar', 'w', 8, 56), size('Panjang', 'd', 8, 56), size('Tinggi', 'h', 3, 20),
        h('h6', {}, 'Warna'), color('Lantai', 'floor', '#64748b'), color('Dinding', 'wall', '#dfe6f0'), color('Atap', 'ceil', '#f1f5f9'),
        h('div', { class: 'wide r' }, h('button', { onclick: () => { r.floor = r.wall = r.ceil = ''; commit(); renderForm(); if (eo.view) eo.view.showRoom(); } }, 'Warna bawaan')),
        h('div', { class: 'msg wide' }, i ? 'Pemain pindah ke ruangan ini lewat stasiun yang ada di sini, atau lewat klik objek / langkah alur "ke ruangan".' : 'Ruangan pertama: tempat pemain muncul.'),
        i ? h('div', { class: 'wide r' }, h('button', { class: 'danger', onclick: () => {
          if (!confirm('Hapus ruangan "' + r.n + '"? Objek dan stasiunnya dipindah ke ruangan pertama.')) return;
          [...eo.data.objs, ...eo.data.stations].forEach((it) => { if (it.rm === r.n) it.rm = ''; });
          eo.data.objs.forEach((o) => { if (o.klik === '#' + r.n) o.klik = ''; o.alur.forEach((a) => { if (a.pindah === '#' + r.n) a.pindah = ''; if (a.lompat === '#' + r.n) a.lompat = ''; }); });
          eo.data.rooms.splice(i, 1); eo.sel = null; gotoRoom(0); commit(); renderList(); renderForm();
        } }, 'Hapus ruangan')) : null);
    }
    // skrip model dari objek terpilih; diketik di sini, pratinjau dikompilasi ulang setelah jeda
    let recompileTimer = 0;
    const recompile = () => {
      clearTimeout(recompileTimer);
      recompileTimer = setTimeout(async () => {
        try {
          const d = await DSL.compile(fullScript());
          eo.models = d.models; say('');
          if (eo.view) { eo.view.rebuild(); vsel(); }
        } catch (e) { say(e.message, 'bad'); }
      }, 500);
    };
    function scriptBox(name) {
      const code = models.get(name);
      if (code == null) return null;
      const area = h('textarea', { spellcheck: false, value: code, class: 'eo-code' });
      area.addEventListener('input', () => { models.set(name, area.value); recompile(); });
      area.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Tab') { e.preventDefault(); area.setRangeText('  ', area.selectionStart, area.selectionEnd, 'end'); area.dispatchEvent(new Event('input')); }
        else if (e.key === 'Escape') area.blur();
      });
      area.addEventListener('keyup', (e) => e.stopPropagation());
      return h('label', { class: 'wide' }, 'Skrip model "' + name + '" (berlaku untuk semua objek yang memakainya)', area);
    }
    // pemandu memakai editor avatar yang sama dengan Edit pemain; look kosong = tampilan bawaan
    function openAvatar(o) {
      const A = window.DDAvatar, UI = window.DDAvatarUI;
      if (!A || !UI) { alert('Editor karakter belum siap.'); return; }
      const box = h('div', { id: 'kl-av' }), close = () => { box.remove(); renderForm(); };
      box.append(h('div', { class: 'av-card' },
        h('div', { class: 'av-top' }, h('b', {}, 'Kustomisasi pemandu: ' + o.nama), h('button', { onclick: close }, ic('close'), ' Selesai')),
        h('div', { class: 'av-body' }, UI({ get: () => A.norm(o.look), set: (c) => { o.look = c; commit(); } }))));
      box.addEventListener('mousedown', (e) => { if (e.target === box) close(); });
      (document.getElementById('kl-ed') || document.body).append(box);
    }
    function objForm(o) {
      const K = OB.KINDS[o.k], P = o.k === 'pemandu', M = o.k === 'model', NL = P || M;
      fa(
        txt('Nama', () => o.nama, (v) => { o.nama = v; }, 'wide', renderList),
        roomSelect(o),
        M ? h('label', { class: 'wide' }, 'Berkas model', h('select', { onchange: (e) => { o.model = e.target.value; commit(); renderForm(); } },
          [...new Set([o.model, ...modelNames()])].map((n) => h('option', { value: n, selected: n === o.model }, n || '(pilih)')))) : null,
        M ? scriptBox(o.model) : null,
        h('h6', {}, K.label), K.dims.map((d, i) => num(d[0], () => o.a[i], (v) => { o.a[i] = Math.max(0.001, v); }, 0.1, 0.001)),
        o.k === 'tanah' ? h('div', { class: 'eo-clay' }, 'Bola tanah liat: pilih mode ', h('b', {}, 'Pahat (B)'), ' di toolbar lalu seret di permukaannya untuk menarik, menekan, atau menghaluskan. ',
          h('button', { style: { marginTop: '6px' }, onclick: () => { o.bentuk = ''; commit(); renderForm(); } }, 'Kembalikan jadi bola')) : null,
        o.k === 'teks' ? txt('Isi teks', () => o.teks, (v) => { o.teks = v; }, 'wide') : null,
        o.k === 'teks' ? num('Ukuran huruf', () => o.ukuran, (v) => { o.ukuran = v; }, 0.1, 0.05) : null,
        P ? num('Tinggi gelembung', () => o.tinggi, (v) => { o.tinggi = v; }, 0.1, 0) : null,
        P ? chk('Menghadap pemain', () => o.hadap, (v) => { o.hadap = v; }) : null,
        P ? h('h6', {}, 'Tampilan tokoh (editor sama seperti Edit pemain)') : null,
        P ? h('div', { class: 'wide r' }, h('button', { class: 'on', onclick: () => openAvatar(o) }, ic('guide'), ' Kustomisasi karakter pemandu')) : null,
        NL ? null : h('label', {}, 'Warna', h('input', { type: 'color', value: o.warna, oninput: (e) => { o.warna = e.target.value; commit(); } })),
        NL ? null : num('Terang (glow)', () => o.terang, (v) => { o.terang = Math.max(0, v); }, 0.1, 0),
        NL ? null : num('Tembus 0-1', () => o.tembus, (v) => { o.tembus = Math.min(1, Math.max(0, v)); }, 0.1, 0, 1),
        NL ? null : num('Logam 0-1', () => o.logam, (v) => { o.logam = Math.min(1, Math.max(0, v)); }, 0.1, 0, 1),
        h('h6', {}, 'Posisi, putaran, ukuran'),
        num('X', () => o.x, (v) => { o.x = v; }), num('Y', () => o.y, (v) => { o.y = v; }), num('Z', () => o.z, (v) => { o.z = v; }),
        P ? null : num('Putar X°', () => o.rx, (v) => { o.rx = v; }, 15), num('Putar Y°', () => o.ry, (v) => { o.ry = v; }, 15), P ? null : num('Putar Z°', () => o.rz, (v) => { o.rz = v; }, 15),
        num('Skala X', () => o.sx, (v) => { o.sx = v; }), num('Skala Y', () => o.sy, (v) => { o.sy = v; }), num('Skala Z', () => o.sz, (v) => { o.sz = v; }),
        h('div', { class: 'wide r' }, h('button', { onclick: () => { o.sx = o.sy = o.sz = 1; o.rx = o.ry = o.rz = 0; commit(); renderForm(); } }, 'Reset putaran & skala')),
        chk('Menghalangi jalan (padat)', () => o.padat, (v) => { o.padat = v; }), chk('Terlihat oleh anggota', () => o.tampil, (v) => { o.tampil = v; renderList(); }),
        h('h6', {}, 'Animasi (klik "Animasi" di toolbar untuk melihatnya)'),
        num('Putar °/detik', () => o.putar, (v) => { o.putar = v; }, 5), num('Melayang (tinggi)', () => o.melayang, (v) => { o.melayang = v; }), num('…periode detik', () => o.melayangDt, (v) => { o.melayangDt = Math.max(0.1, v); }, 0.5, 0.1),
        num('Denyut (jumlah)', () => o.denyut, (v) => { o.denyut = v; }, 0.05), num('…periode detik', () => o.denyutDt, (v) => { o.denyutDt = Math.max(0.1, v); }, 0.5, 0.1),
        h('h6', {}, 'Ucapan (gelembung bicara)'));
      const titles = eo.data.stations.map((s) => s.t);
      o.say.forEach((q, i) => fa(h('div', { class: 'eo-say' },
        txt('Teks (pisahkan halaman dengan |)', () => q.t, (v) => { q.t = v; }),
        h('label', {}, 'Tampil saat stasiun', h('select', { onchange: (e) => { q.saat = e.target.value; commit(); } }, h('option', { value: '' }, '(selalu)'), titles.map((t) => h('option', { value: t, selected: t === q.saat }, t)))),
        num('Tunda', () => q.tunda, (v) => { q.tunda = Math.max(0, v); }, 0.5, 0), num('Lama', () => q.lama, (v) => { q.lama = Math.max(0, v); }, 0.5, 0),
        h('button', { onclick: () => { o.say.splice(i, 1); commit(); renderForm(); } }, ic('close')))));
      fa(h('label', { class: 'wide' }, 'Saat objek diklik (setelah ucapan habis)', h('select', { onchange: (e) => { o.klik = e.target.value; commit(); } },
        h('option', { value: '' }, '(tidak ada)'), h('option', { value: '*', selected: o.klik === '*' }, 'Lompat ke stasiun berikutnya'), titles.map((t, i) => h('option', { value: t, selected: t === o.klik }, 'Lompat ke ' + (i + 1) + '. ' + t)),
        roomOpts().map(([v, t]) => h('option', { value: v, selected: v === o.klik }, t)))));
      fa(h('div', { class: 'wide r' }, h('button', { disabled: o.say.length >= OB.MAX.says, onclick: () => { o.say.push({ t: 'Halo!', saat: '', tunda: 0, lama: 0 }); commit(); renderForm(); } }, '+ Ucapan')));
      flowForm(o, titles);
    }
    const roomOpts = () => (eo.data.rooms.length < 2 ? [] : eo.data.rooms.map((r) => ['#' + r.n, 'Ke ruangan: ' + r.n]));
    // alur event berurutan; progres & posisinya berlaku per pemain saat di aula
    function flowForm(o, titles) {
      const redo = () => { commit(); renderForm(); };
      const sel = (label, value, opts, set) => h('label', {}, label, h('select', { onchange: (e) => { set(e.target.value); redo(); } }, opts.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
      fa(h('h6', {}, 'Alur interaksi (per pemain, berurutan)'),
        h('div', { class: 'msg wide' }, titles.length ? 'Tiap langkah menunggu klik pada objek ini atau pemain masuk sebuah stasiun. Posisi & progres tidak memengaruhi pemain lain. Setelah langkah pertama jalan, alur ini menggantikan Ucapan & "Saat objek diklik" di atas.' : 'Buat stasiun dulu agar objek bisa pindah atau menunggu pemain di stasiun.'));
      o.alur.forEach((s, i) => fa(h('div', { class: 'eo-say' },
        h('b', {}, 'Langkah ' + (i + 1)),
        sel('Jalan saat', s.tunggu, [['', 'Objek diklik'], ...titles.map((t) => [t, 'Pemain masuk: ' + t])], (v) => { s.tunggu = v; }),
        sel('Objek pindah ke', s.pindah, [['', '(tetap di tempat)'], ...titles.map((t) => [t, 'Stasiun: ' + t]), ...roomOpts(), ['@', 'Titik X / Z']], (v) => { s.pindah = v; if (v === '@') { s.x = o.x; s.z = o.z; } }),
        s.pindah === '@' ? [num('X', () => s.x, (v) => { s.x = v; }), num('Z', () => s.z, (v) => { s.z = v; })] : null,
        txt(s.tunggu ? 'Pesan (hanya terlihat di stasiun itu; halaman dipisah |)' : 'Pesan (halaman dipisah |)', () => s.bicara, (v) => { s.bicara = v; }),
        s.tunggu ? null : sel('Pemain dilompatkan ke', s.lompat, [['', '(tidak)'], ...titles.map((t) => [t, t]), ...roomOpts()], (v) => { s.lompat = v; }),
        h('button', { disabled: !i, onclick: () => { o.alur.splice(i - 1, 0, ...o.alur.splice(i, 1)); redo(); } }, 'Naikkan'),
        h('button', { title: 'Hapus langkah', onclick: () => { o.alur.splice(i, 1); redo(); } }, ic('close')))));
      const tour = () => {
        o.alur = titles.flatMap((t) => [{ ...OB.defaultStep(), pindah: t }, { ...OB.defaultStep(), tunggu: t, bicara: 'Selamat datang di ' + t }]).slice(0, OB.MAX.steps);
        o.ulang = false; redo();
      };
      fa(chk('Ulangi dari langkah pertama', () => o.ulang, (v) => { o.ulang = v; }),
        h('div', { class: 'wide r' },
          h('button', { disabled: o.alur.length >= OB.MAX.steps, onclick: () => { o.alur.push(OB.defaultStep()); redo(); } }, '+ Langkah'),
          !o.alur.length && titles.length ? h('button', { onclick: tour }, 'Buat tur otomatis') : null));
    }
    function stationForm(s) {
      const rename = (v) => { const old = s.t; eo.data.objs.forEach((o) => { if (o.klik === old) o.klik = v; o.say.forEach((q) => { if (q.saat === old) q.saat = v; }); o.alur.forEach((a) => ['tunggu', 'pindah', 'lompat'].forEach((k) => { if (a[k] === old) a[k] = v; })); }); s.t = v; };
      fa(
        txt('Judul', () => s.t, rename, 'wide', renderList),
        roomSelect(s),
        num('X', () => s.x, (v) => { s.x = v; }), num('Z', () => s.z, (v) => { s.z = v; }),
        chk('Menghadap titik tertentu', () => s.lihat, (v) => { s.lihat = v; }),
        num('Lihat X', () => s.lx, (v) => { s.lx = v; }), num('Lihat Y', () => s.ly, (v) => { s.ly = v; }), num('Lihat Z', () => s.lz, (v) => { s.lz = v; }),
        h('label', { class: 'wide' }, 'Penjelasan (muncul di banner)', h('textarea', { value: s.d, maxLength: 600, oninput: (e) => { s.d = e.target.value; commit(); } })));
    }
    function renderForm() {
      form.textContent = '';
      const it = cur();
      if (!it) { fa(h('div', { class: 'msg wide' }, 'Klik objek di viewport atau daftar. Putar kamera: klik kanan + geser. Geser kamera: Shift + klik kanan. Zoom: roda. G/R/S = pindah/putar/skala (lalu X/Y/Z untuk mengunci sumbu). F = fokus. Ctrl+Z = urungkan.')); return; }
      if (eo.sel.t === 'o') objForm(it); else if (eo.sel.t === 's') stationForm(it); else roomForm(it);
    }

    const place = () => {
      const p = eo.view ? eo.view.groundPoint() : { x: 0, z: 0 }, r = eo.data.rooms[eo.room];
      return { x: Math.max(1 - r.w / 2, Math.min(r.w / 2 - 1, p.x)), z: Math.max(1 - r.d / 2, Math.min(r.d / 2 - 1, p.z)) };
    };
    const add = (station) => {
      const m = place();
      if (station) {
        if (eo.data.stations.length >= OB.MAX.stations) return;
        const s = OB.defaultStation(eo.data.stations.length + 1); s.x = m.x; s.z = m.z; s.rm = rmOf(eo.room); eo.data.stations.push(s); eo.sel = { t: 's', i: eo.data.stations.length - 1 };
      } else {
        if (eo.data.objs.length >= OB.MAX.objs) return;
        const o = OB.defaults(kindSel.value, eo.data.objs.length + 1); o.x = m.x; o.z = m.z; o.rm = rmOf(eo.room);
        if (o.k === 'model') {
          o.model = modelNames()[0] || '';
          if (!o.model) { say('Buat berkas model dulu: tab Skrip, isi nama lalu "+ Model".', 'bad'); return; }
        }
        eo.data.objs.push(o); eo.sel = { t: 'o', i: eo.data.objs.length - 1 };
      }
      commit(); renderList(); renderForm(); vsel();
    };
    const addRoom = () => {
      if (eo.data.rooms.length >= OB.MAX.rooms) { say('Maksimal ' + OB.MAX.rooms + ' ruangan.', 'bad'); return; }
      let n = eo.data.rooms.length + 1; const r = OB.defaultRoom(n);
      while (eo.data.rooms.some((x) => x.n === r.n)) r.n = 'Ruangan ' + ++n;
      eo.data.rooms.push(r); commit(); select({ t: 'r', i: eo.data.rooms.length - 1 });
    };
    const dup = () => {
      const it = cur(); if (!it || eo.sel.t === 'r') return;
      const isO = eo.sel.t === 'o', arr = isO ? eo.data.objs : eo.data.stations;
      if (arr.length >= (isO ? OB.MAX.objs : OB.MAX.stations)) return;
      const c = JSON.parse(JSON.stringify(it)); c.x += 1; if (isO) c.nama += ' salinan'; else c.t += ' 2';
      arr.push(c); eo.sel = { t: eo.sel.t, i: arr.length - 1 }; commit(); renderList(); renderForm(); vsel();
    };
    const del = () => {
      if (!cur() || eo.sel.t === 'r') return;
      const isO = eo.sel.t === 'o', arr = isO ? eo.data.objs : eo.data.stations;
      arr.splice(eo.sel.i, 1); eo.sel = null;
      commit(); renderList(); renderForm(); vsel();
    };
    const jump = (d) => {
      const i = eo.ui + d; if (i < 0 || i >= eo.undo.length) return;
      eo.ui = i; eo.data = OB.normalize(JSON.parse(eo.undo[i]));
      eo.room = Math.min(eo.room, eo.data.rooms.length - 1);
      if (eo.sel && !cur()) eo.sel = null;
      persist(); renderList(); renderForm(); if (eo.view) { eo.view.rebuild(); vsel(); }
    };
    const command = (c) => { if (c === 'undo') jump(-1); else if (c === 'redo') jump(1); else if (c === 'delete') del(); else if (c === 'dup') dup(); };

    function ensureView() {
      if (eo.view || !VW) return;
      try {
        eo.view = VW.create({
          T: window.THREE, K3, OB, host, data: () => eo.data, room: () => eo.room, models: () => eo.models,
          onLive: () => { persist(); refreshSoon(); },
          onCommit: () => { persist(); pushUndo(); renderForm(); },
          onSelect: (s) => { eo.sel = s; renderList(); renderForm(); },
          onCommand: command,
          onMode: (m) => setMode(m),
          onBrush: (b) => syncBrush(b),
          onPen: (p) => syncPen(p),
          onNotice: (t) => say(t, 'bad'),
        });
      } catch (e) { host.append(h('div', { class: 'msg bad', style: { padding: '12px' } }, 'Viewport 3D gagal dibuat: ' + e.message)); }
    }
    const mkBtn = (label, title, fn, cls) => h('button', { title, class: cls || '', onclick: fn }, label);
    const modeBtns = {};
    const setMode = (m) => {
      if (eo.view) eo.view.setMode(m);
      Object.entries(modeBtns).forEach(([k, b]) => b.classList.toggle('on', k === m));
      sbar.style.display = m === 'sculpt' ? 'flex' : 'none';
      if (m === 'sculpt' && eo.view) syncBrush(eo.view.brush);
      pbar.style.display = m === 'paint' ? 'flex' : 'none';
      if (m === 'paint' && eo.view) syncPen(eo.view.pen);
    };
    [['select', 'select', 'Pilih'], ['move', 'move', 'Pindah (G)'], ['rot', 'rot', 'Putar (R)'], ['scale', 'scale', 'Skala (S)'], ['sculpt', 'sculpt', 'Pahat (B)'], ['paint', 'paint', 'Lukis (P)']].forEach(([k, i, l]) => { modeBtns[k] = mkBtn([ic(i), l], l, () => setMode(k)); });
    modeBtns.move.classList.add('on');
    tools.snap = mkBtn([ic('magnet'), 'Magnet'], 'Tempel ke kisi 0,5 m / 15° / 0,1 (tahan Ctrl untuk sementara)', () => { if (eo.view) { eo.view.snap = !eo.view.snap; tools.snap.classList.toggle('on', eo.view.snap); } });
    tools.anim = mkBtn([ic('play'), 'Animasi'], 'Putar ulang animasi objek', () => { if (eo.view) { const on = !tools.anim.classList.contains('on'); tools.anim.classList.toggle('on', on); eo.view.setAnim(on); } });

    /* kuas tanah liat */
    const brushBtns = {}, BR = { tarik: 'Tarik', tekan: 'Tekan', haluskan: 'Haluskan', ratakan: 'Ratakan' };
    Object.entries(BR).forEach(([k, l], i) => { brushBtns[k] = mkBtn(l + ' (' + (i + 1) + ')', l, () => eo.view && eo.view.setBrush({ k })); });
    const sizeIn = h('input', { type: 'range', min: 8, max: 120, step: 1, oninput: (e) => eo.view && eo.view.setBrush({ size: e.target.value / 100 }) });
    const strIn = h('input', { type: 'range', min: 5, max: 100, step: 1, oninput: (e) => eo.view && eo.view.setBrush({ str: e.target.value / 100 }) });
    const mirIn = h('input', { type: 'checkbox', onchange: (e) => eo.view && eo.view.setBrush({ mirror: e.target.checked }) });
    function syncBrush(b) {
      Object.entries(brushBtns).forEach(([k, x]) => x.classList.toggle('on', k === b.k));
      sizeIn.value = Math.round(b.size * 100); strIn.value = Math.round(b.str * 100); mirIn.checked = !!b.mirror;
    }
    const sbar = h('div', { class: 'eo-sbar' },
      h('div', { class: 'seg clay' }, Object.values(brushBtns)),
      h('label', {}, 'Ukuran [ ]', sizeIn), h('label', {}, 'Kekuatan', strIn), h('label', {}, mirIn, 'Cermin kiri-kanan (M)'),
      h('span', { class: 'msg' }, 'Pilih objek Tanah liat, lalu seret di permukaannya.'));
    /* lukis permukaan */
    const penBtns = {}, PEN = { k: 'Kuas', i: 'Isi bidang', h: 'Penghapus' };
    Object.entries(PEN).forEach(([k, l], i) => { penBtns[k] = mkBtn(l + ' (' + (i + 1) + ')', l, () => eo.view && eo.view.setPen({ k })); });
    const penColor = h('input', { type: 'color', oninput: (e) => eo.view && eo.view.setPen({ c: e.target.value }) });
    const swatches = ['#22c55e', '#16a34a', '#1d4ed8', '#7dd3fc', '#d9a441', '#92400e', '#ef4444', '#f97316', '#facc15', '#a855f7', '#ec4899', '#f8fafc', '#94a3b8', '#111827']
      .map((c) => { const b = h('button', { class: 'sw', title: c, onclick: () => eo.view && eo.view.setPen({ c }) }); b.style.background = c; b.dataset.c = c; return b; });
    const penIn = h('input', { type: 'range', min: 1, max: 40, step: 1, oninput: (e) => eo.view && eo.view.setPen({ s: +e.target.value }) });
    function syncPen(p) {
      Object.entries(penBtns).forEach(([k, x]) => x.classList.toggle('on', k === p.k));
      swatches.forEach((x) => x.classList.toggle('on', x.dataset.c === p.c));
      penColor.value = p.c; penIn.value = p.s;
    }
    // ubah objek terpilih lalu tampilkan lagi di viewport
    const repaintObj = (fn) => {
      const o = eo.sel && eo.sel.t === 'o' ? cur() : null;
      if (!o || o.k === 'teks' || o.k === 'pemandu' || o.k === 'model') { say('Pilih dulu objek yang mau dicat.', 'bad'); return; }
      fn(o); commit(); renderList(); renderForm();
    };
    const addEarth = () => {
      if (eo.data.objs.length >= OB.MAX.objs) return;
      const m = place(), o = OB.defaults('bola', eo.data.objs.length + 1);
      Object.assign(o, { nama: 'Bumi', rm: rmOf(eo.room), x: m.x, z: m.z, y: 1.5, a: [1.5], warna: window.DDKelasPaint.OCEAN, lukis: 'bumi' });
      eo.data.objs.push(o); eo.sel = { t: 'o', i: eo.data.objs.length - 1 };
      commit(); renderList(); renderForm(); vsel();
    };
    const pbar = h('div', { class: 'eo-sbar paint' },
      h('div', { class: 'seg' }, Object.values(penBtns)), h('label', {}, 'Warna', penColor), h('div', { class: 'r' }, swatches), h('label', {}, 'Ukuran [ ]', penIn),
      mkBtn('Cat dasar', 'Jadikan warna kuas sebagai warna dasar seluruh objek (goresan tetap ada)', () => eo.view && repaintObj((o) => { o.warna = eo.view.pen.c; })),
      mkBtn('Bersihkan', 'Hapus semua goresan objek ini', () => repaintObj((o) => { o.lukis = ''; }), 'danger'),
      mkBtn([ic('sphere'), 'Contoh: Bumi'], 'Tambahkan bola yang sudah dilukis peta bumi', addEarth),
      h('span', { class: 'msg' }, 'Pilih objek, lalu seret di permukaannya. "Isi bidang": gambar keliling areanya.'));
    const bar = h('div', { class: 'eo-bar' },
      h('div', { class: 'seg' }, Object.values(modeBtns)), h('div', { class: 'seg' }, tools.snap, tools.anim),
      h('div', { class: 'seg' }, mkBtn([ic('focus'), 'Fokus'], 'Fokus ke pilihan (F)', () => eo.view && eo.view.focus()), mkBtn(ic('undo'), 'Urungkan (Ctrl+Z)', () => jump(-1)), mkBtn(ic('redo'), 'Ulangi (Ctrl+Y)', () => jump(1))));
    const KEYS = [['G', 'pindah'], ['R', 'putar'], ['S', 'skala'], ['X/Y/Z', 'kunci sumbu'], ['Klik/Enter', 'terima'], ['Esc', 'batal'], ['B', 'pahat'], ['1-4', 'kuas'], ['[ ]', 'ukuran kuas'], ['M', 'cermin'], ['P', 'lukis'], ['1-3', 'alat lukis'], ['Shift+D', 'duplikat'], ['Del', 'hapus'], ['F', 'fokus'], ['Ctrl+Z/Y', 'urungkan'], ['Klik kanan+geser', 'putar kamera'], ['Shift+klik kanan', 'geser kamera'], ['Roda', 'zoom'], ['Ctrl', 'magnet sementara']];
    const root = h('div', { class: 'eo' },
      h('div', { class: 'eo-l card' }, list, kindSel,
        h('div', { class: 'r' }, mkBtn('+ Objek', 'Tambah objek di titik fokus kamera', () => add(false), 'pri'), mkBtn('+ Stasiun', 'Tambah stasiun', () => add(true)), mkBtn('+ Ruangan', 'Tambah ruangan baru', addRoom)),
        h('div', { class: 'r' }, mkBtn('Duplikat', 'Shift+D', dup), mkBtn('Hapus', 'Delete', del, 'danger'))),
      h('div', { class: 'eo-c' }, bar, sbar, pbar, host, h('div', { class: 'eo-keys' }, KEYS.map(([k, v]) => h('span', {}, h('kbd', {}, k), ' ' + v)))), form);
    return {
      root,
      // nama berkas model milik objek yang sedang dipilih (untuk dibuka di tab Skrip)
      selectedModel: () => { const o = eo.sel && eo.sel.t === 'o' ? cur() : null; return o && o.k === 'model' ? o.model : ''; },
      async load() {
        const ex = OB.extract(ta.value), tok = ++eo.tok; eo.data = ex.data; eo.sel = null; eo.undo = []; eo.ui = 0; eo.room = Math.min(eo.room, eo.data.rooms.length - 1); pushUndo();
        renderList(); renderForm(); ensureView();
        if (!eo.view) return;
        eo.view.resize(); eo.view.rebuild(); eo.view.select(null, true);
        let back = null;
        try {
          const d = await DSL.compile(fullScript());
          eo.models = d.models;
          back = handOnly(d, ex.data.objs.filter((o) => o.k !== 'model' || o.model).length, ex.data.stations.length);
        } catch (e) { say(e.message, 'bad'); }
        if (tok !== eo.tok || !eo.view) return;
        eo.view.rebuild(); vsel(); eo.view.setBackdrop(back);
      },
      dispose() { if (eo.view) { eo.view.dispose(); eo.view = null; } },
    };
  }
  // latar viewport = hasil skrip tanpa benda & stasiun tab Objek (blok itu selalu dijalankan lebih dulu)
  function handOnly(d, nObj, nSt) {
    return {
      ...d,
      objs: d.objs.map((o, i) => (i < nObj ? { ...o, vis: 0, fl: undefined } : { ...o, fl: undefined, ck: -1 })),
      stations: d.stations.slice(nSt),
      says: d.says.filter((q) => q.o >= nObj && q.a < 0),
      tracks: d.tracks.filter((t) => t.o >= nObj && t.a < 0),
    };
  }

  /* ---------- editor ---------- */
  let ed = null;
  const editing = () => !!ed && ed.root.style.display === 'flex';
  function buildEditor() {
    const ta = h('textarea', { spellcheck: false });
    const msg = h('div', { class: 'msg' }), help = h('pre', {}, DSL.HELP);
    const say = (t, k) => { msg.className = 'msg ' + (k || ''); msg.textContent = t; };
    // berkas: Utama (event seluruh peta) + satu berkas per model; disimpan/dikirim sebagai satu teks
    let doc = DSL.split(''), active = -1;
    const full = () => DSL.join(doc);
    const draft = () => { if (st.cur) localStorage.setItem(DRAFT(st.cur.id), full()); };
    const files = h('div', { class: 'r' });
    const showFile = (i) => {
      active = i; ta.value = i < 0 ? doc.main : doc.models[i].code;
      ta.placeholder = i < 0 ? 'Skrip Utama: ruangan, objek, stasiun, dan event seluruh peta...' : 'Skrip satu model. Contoh: bola(0.5, { y: 1, warna: \'biru\' });';
      renderFiles();
    };
    const setSource = (text) => { doc = DSL.split(text); showFile(-1); };
    const mainFile = { get value() { return doc.main; }, set value(v) { doc.main = v; if (active < 0) ta.value = v; } };
    const badName = (n) => (!n ? 'Isi nama model dulu.' : doc.models.some((m) => m.name === n) ? 'Nama model sudah dipakai.' : '');
    // samakan benda tab Objek yang memakai model ini (nama baru, atau null = model dihapus)
    const retarget = (old, next) => {
      const data = OB.extract(doc.main).data;
      if (!data.objs.some((o) => o.k === 'model' && o.model === old)) return;
      if (next == null) data.objs = data.objs.filter((o) => o.k !== 'model' || o.model !== old);
      else data.objs.forEach((o) => { if (o.k === 'model' && o.model === old) o.model = next; });
      doc.main = OB.merge(doc.main, data);
    };
    const newName = h('input', { type: 'text', placeholder: 'Nama model baru', maxLength: 40, style: { width: '160px' } });
    const addModel = () => {
      const n = newName.value.trim(), bad = badName(n) || (doc.models.length >= DSL.LIM.models ? 'Terlalu banyak model.' : '');
      if (bad) { say(bad, 'bad'); return; }
      doc.models.push({ name: n, code: 'bola(0.5, { y: 0.5, warna: \'biru\' });' }); newName.value = '';
      showFile(doc.models.length - 1); draft(); ta.focus();
      say('Model "' + n + '" dibuat. Pasang lewat tab Objek (jenis Model skrip) atau taruh("' + n + '") di Utama.', 'ok');
    };
    function renderFiles() {
      files.textContent = '';
      const tab = (i, label) => h('button', { class: active === i ? 'pri' : '', onclick: () => showFile(i) }, label);
      const parts = [tab(-1, 'Utama'), ...doc.models.map((m, i) => tab(i, m.name)), h('span', { class: 'grow' }), newName, h('button', { onclick: addModel }, '+ Model')];
      if (active >= 0) {
        const m = doc.models[active];
        parts.push(h('input', { type: 'text', value: m.name, maxLength: 40, title: 'Ganti nama model ini', style: { width: '160px' }, onchange: (e) => {
          const n = e.target.value.trim(), bad = n === m.name ? '' : badName(n);
          if (bad) { say(bad, 'bad'); e.target.value = m.name; return; }
          retarget(m.name, n); m.name = n; draft(); renderFiles();
        } }), h('button', { class: 'danger', onclick: () => {
          if (!confirm('Hapus model "' + m.name + '"? Benda tab Objek yang memakainya ikut dihapus.')) return;
          retarget(m.name, null); doc.models.splice(active, 1); showFile(-1); draft();
        } }, 'Hapus model'));
      }
      files.append(...parts);
    }
    ta.addEventListener('input', () => { if (active < 0) doc.main = ta.value; else doc.models[active].code = ta.value; draft(); });
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
      else if (e.key === 'Escape') { ta.blur(); closeEditor(); }
    });
    ta.addEventListener('keyup', (e) => e.stopPropagation());
    const test = async () => {
      say('Menjalankan…');
      try { const d = await DSL.compile(full()); st.seq++; st.err = ''; showWorld(d); say('Berhasil: ' + d.objs.length + ' objek, ' + d.tracks.length + ' animasi, ' + d.stations.length + ' stasiun. Belum tersimpan, hanya terlihat olehmu.' + (d.log.length ? '\n' + d.log.join('\n') : ''), 'ok'); } catch (e) { say(e.message, 'bad'); }
    };
    const save = async () => {
      if (!st.cur) return;
      say('Memeriksa…');
      const script = full();
      try { await DSL.compile(script); } catch (e) { say(e.message, 'bad'); return; }
      if (!send({ t: 'class_save', id: st.cur.id, script })) { say('Gagal mengirim (offline, atau server belum mendukung pesan besar)', 'bad'); return; }
      say('Tersimpan, dikirim ke semua anggota.', 'ok');
    };
    const modelFile = (n) => doc.models.find((m) => m.name === n);
    const pane = objPane(mainFile, say, draft, {
      names: () => doc.models.map((m) => m.name),
      get: (n) => (modelFile(n) ? modelFile(n).code : null),
      set: (n, code) => { const m = modelFile(n); if (m) { m.code = code; draft(); } },
    }, full);
    const tabS = h('button', { class: 'tab on', onclick: () => showTab('s') }, 'Skrip'), tabO = h('button', { class: 'tab', onclick: () => showTab('o') }, 'Objek');
    const showTab = (t) => {
      ta.style.display = files.style.display = t === 's' ? '' : 'none'; pane.root.style.display = t === 'o' ? 'flex' : 'none';
      if (t === 's') {
        // objek model yang sedang dipilih: langsung buka berkasnya
        const picked = doc.models.findIndex((m) => m.name === pane.selectedModel());
        showFile(picked >= 0 ? picked : active < doc.models.length ? active : -1);
      }
      tabS.classList.toggle('on', t === 's'); tabO.classList.toggle('on', t === 'o');
      if (t === 'o') pane.load();
    };
    const root = h('div', { id: 'kl-ed' },
      h('div', { class: 'eo-top' }, h('span', { class: 'brand' }, ic('spark'), 'Editor Studio'), h('div', { class: 'seg' }, tabS, tabO), h('span', { class: 'grow' }),
        h('button', { onclick: test }, ic('play'), 'Uji'), h('button', { class: 'pri', onclick: save }, 'Simpan & bagikan'),
        h('button', { onclick: () => { const ex = DSL.split(DSL.EXAMPLE); setSource(DSL.join({ main: OB.merge(ex.main, OB.demo()), models: ex.models })); draft(); pane.load(); } }, 'Contoh'),
        h('button', { onclick: () => { help.style.display = help.style.display === 'block' ? 'none' : 'block'; } }, ic('help'), 'Bantuan'),
        h('button', { class: 'danger', onclick: () => closeEditor() }, ic('close'), 'Tutup')),
      help, files, ta, pane.root, msg);
    showFile(-1);
    document.body.append(root);
    root.addEventListener('keydown', (e) => { if (e.target === ta) return; e.stopPropagation(); if (e.key === 'Escape') { e.target.blur && e.target.blur(); closeEditor(); } });
    root.addEventListener('keyup', (e) => e.stopPropagation());
    root.tabIndex = -1; root.style.outline = '0';
    // fokus di luar editor (mis. body) tidak boleh membocorkan tombol ke dunia 3D selama editor terbuka
    window.addEventListener('keydown', (e) => {
      if (!editing() || root.contains(e.target)) return;
      e.stopPropagation(); if (e.key === 'Escape') closeEditor();
    }, true);
    window.addEventListener('keyup', (e) => { if (editing() && !root.contains(e.target)) e.stopPropagation(); }, true);
    root.addEventListener('pointerdown', (e) => { if (!/^(INPUT|SELECT|TEXTAREA|CANVAS)$/.test(e.target.tagName)) root.focus({ preventScroll: true }); });
    return { root, ta, say, pane, showTab, setSource };
  }
  function openEditor() {
    if (!st.cur || !st.cur.own) return;
    if (!ed) { ed = buildEditor(); ed.setSource(localStorage.getItem(DRAFT(st.cur.id)) || st.script || ''); }
    if (document.exitPointerLock) document.exitPointerLock();
    ed.root.style.display = 'flex'; ed.ta.focus();
    document.body.classList.add('kl-editing');
  }
  function closeEditor() { if (ed) ed.root.style.display = 'none'; document.body.classList.remove('kl-editing'); }

  /* ---------- gerbang: daftar kelas ---------- */
  const nameIn = h('input', { placeholder: 'Nama studio baru', maxLength: 40 }), codeIn = h('input', { placeholder: 'Kode studio', maxLength: 12, style: { textTransform: 'uppercase' } });
  function gateSection(body, on) {
    body.append(h('h4', {}, 'Studio'));
    if (!st.list.length) body.append(h('small', { style: { color: '#8f9ab8' } }, 'Belum ada studio. Buat sendiri atau gabung dengan kode.'));
    st.list.forEach((c) => {
      body.append(h('div', { class: 'kl-row' },
        h('b', {}, c.name, c.own ? ic('star') : null),
        h('small', {}, (c.own ? 'milikmu' : c.ownerName || '') + ' · ' + (c.online || 0) + ' online'),
        h('button', { class: 'mp-btn', disabled: !on, onclick: () => window.DDMulti.enterClass(c.id) }, 'Masuk'),
        c.own && c.code ? h('button', { class: 'mp-btn alt', title: 'Salin kode untuk dibagikan', onclick: () => navigator.clipboard && navigator.clipboard.writeText(c.code) }, 'Kode ' + c.code) : null,
        c.own ? h('button', { class: 'mp-btn red', disabled: !on, onclick: () => { if (confirm('Hapus studio "' + c.name + '" untuk semua anggota?')) send({ t: 'class_delete', id: c.id }); } }, 'Hapus') : h('button', { class: 'mp-btn red', disabled: !on, onclick: () => send({ t: 'class_quit', id: c.id }) }, 'Keluar')));
    });
    body.append(
      h('div', { class: 'mp-f' }, nameIn, h('button', { class: 'mp-btn', disabled: !on, onclick: () => { const n = nameIn.value.trim(); if (n) { send({ t: 'class_create', name: n }); nameIn.value = ''; } } }, 'Buat studio')),
      h('div', { class: 'mp-f' }, codeIn, h('button', { class: 'mp-btn', disabled: !on, onclick: () => { const c = codeIn.value.trim().toUpperCase(); if (c) { send({ t: 'class_join', code: c }); codeIn.value = ''; } } }, 'Gabung studio')));
  }

  /* ---------- tombol ---------- */
  window.addEventListener('keydown', (e) => {
    if (!st.cur || typing() || editing() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const k = e.key.toLowerCase();
    if (e.code === 'Backquote') { e.preventDefault(); togglePanel(); } else if (st.desc && (k === ',' || k === '.')) {
      const n = st.desc.stations.length; if (!n) return;
      visit(k === '.' ? Math.min(n - 1, st.at + 1) : Math.max(0, st.at - 1), true);
    }
  }, true);

  window.DDKelas = { onMsg, joined, left, leave, gateSection, state: st, apply, goTo, peerJoin, peerRoom };
})();

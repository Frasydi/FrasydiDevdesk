/* Mode Ruang Bersama: rapat / kelas / kuliah / bioskop. Di kelas/kuliah host = guru/dosen: peserta di-mute sampai diizinkan
   (angkat tangan). Host bisa membagikan layar ke layar depan; di bioskop juga memutar file film bersuara dan semua bebas bicara.
   Sinkron lewat pesan `rtc` ditandai data.cls (server lama tetap jalan).
   Bioskop hanya dikenal klien: di server ia 'kuliah' (kursinya sama) ditambah tanda `cinema` dari host. */
(() => {
  const LABEL = { rapat: 'Rapat', kelas: 'Kelas', kuliah: 'Kuliah', bioskop: 'Bioskop' };
  const SEATS = { rapat: [2, 3, 4, 5, 6, 8, 10, 12], kelas: [6, 8, 12, 16, 20, 24], kuliah: [12, 16, 20, 24, 28, 32], bioskop: [12, 16, 20, 24, 28, 32] };
  const M = () => window.DDMulti;
  const L = () => window.DDRoom && window.DDRoom.lounge;
  const log = (k, m) => { const x = M(); if (x && x.log) x.log(k, m); };
  const room = () => { const r = M() && M().room; return r && r.kind === 'lounge' ? r : null; };

  let me = null, ice = [], mode = 'rapat', serverModes = false, pending = null, note = '', cinema = false, volume = 0.8;
  const wire = (m) => (m === 'bioskop' ? 'kuliah' : m);
  const local = (m) => (cinema && wire(m) === 'kuliah' ? 'bioskop' : wire(m));
  const quiet = () => mode === 'kelas' || mode === 'kuliah'; // mode dengan angkat tangan
  const speakers = new Set(), hands = new Set();
  // tampilan depan kelas/kuliah: 'layar' (bagikan layar) atau 'papan' (whiteboard); editors = peserta yang diizinkan guru mengubahnya
  let view = 'layar';
  const editors = new Set();
  const front = () => (quiet() ? view : 'layar');
  const canDraw = (id = me) => { const r = room(); return !r || !quiet() || id === r.host || editors.has(id); };
  const isHost = () => { const r = room(); return !!r && r.host === me; };
  const others = () => ((M() && M().players) || []).filter((p) => p.id !== me);
  const nameOf = (id) => (others().find((p) => p.id === id) || {}).name || 'Peserta';

  /* ---------- sinkron ---------- */
  const state = () => ({ cls: 1, k: 'state', mode: wire(mode), cinema: mode === 'bioskop', speakers: [...speakers], hands: [...hands], share: !!stream, view, editors: [...editors] });
  const sendData = (to, data) => M().send({ t: 'rtc', to, kind: 'ice', data });
  const broadcast = (to) => { if (isHost()) (to ? [to] : others().map((p) => p.id)).forEach((id) => sendData(id, state())); };
  function applyFloor() {
    const r = room(), V = window.DDVoice;
    if (V && V.floor) V.floor(!r || !quiet() ? null : [r.host, ...speakers]);
  }
  function apply() {
    const r = room(), lounge = L(); if (!r || !lounge) return;
    if (r.table.mode !== mode) { r.table.mode = mode; lounge.table(r.table); }
    lounge.hands(quiet() ? [...hands] : []);
    lounge.front(front());
    if (front() === 'papan') setFull(false);
    const W = window.DDWhiteboard; if (W) W.refresh();
    applyFloor(); render();
  }
  function setMode(m) {
    if (!LABEL[m]) m = 'rapat';
    if (m === mode) return;
    mode = m; speakers.clear(); hands.clear(); editors.clear(); view = 'layar'; note = '';
    if (mode === 'rapat') { stop(); closeIn(); } else if (mode !== 'bioskop' && player) stop();
  }

  /* host mengubah mode / meja / kursi */
  function setTable(shape, seats, m) {
    if (!isHost()) return;
    cinema = m === 'bioskop';
    setMode(m);
    if (!serverModes && seats > 12) { seats = 12; note = 'Server belum diperbarui: maksimal 12 kursi'; log('warn', note); }
    M().send({ t: 'table', shape, seats, ...(serverModes ? { mode: wire(mode) } : {}) });
    if (quiet() && L()) L().stand();
    apply(); broadcast();
  }

  /* ---------- angkat tangan ---------- */
  function raise(on) {
    const r = room(); if (!r || isHost() || !quiet()) return;
    if (on) hands.add(me); else { hands.delete(me); speakers.delete(me); }
    sendData(r.host, { cls: 1, k: 'hand', on });
    applyFloor(); render();
  }
  function permit(id, ok) {
    hands.delete(id); if (ok) speakers.add(id); else speakers.delete(id);
    apply(); broadcast();
  }

  /* ---------- layar / papan tulis ---------- */
  function setView(v) {
    const r = room(); if (!r || !quiet() || !canDraw() || (v !== 'layar' && v !== 'papan')) return;
    if (!isHost()) { sendData(r.host, { cls: 1, k: 'view', view: v }); return; }
    view = v; apply(); broadcast();
  }
  const toggleView = () => setView(view === 'papan' ? 'layar' : 'papan');
  function grant(id, ok) {
    if (!isHost() || !quiet()) return;
    if (ok) editors.add(id); else editors.delete(id);
    apply(); broadcast();
  }

  /* ---------- layar presentasi ---------- */
  let stream = null, picker = null, inPeer = null, link = null;
  const out = new Map();
  let player = null; // pemutar file film milik host; sumber stream bioskop
  const video = document.createElement('video');
  video.autoplay = true; video.playsInline = true; video.muted = true;
  const show = () => { const l = L(); if (l && video.srcObject) l.present(video); };
  // X: layar presentasi dibesarkan menutupi tampilan (untuk yang duduk jauh)
  // video terpisah: mencabut `video` dari halaman akan mem-pause tekstur layar 3D
  const full = document.createElement('div'); full.id = 'cls-full';
  const big = document.createElement('video'); big.autoplay = true; big.playsInline = true; big.muted = true;
  full.append(big, Object.assign(document.createElement('small'), { textContent: 'X / Esc untuk kembali' }));
  const setFull = (on) => {
    if (on && video.srcObject) { big.srcObject = video.srcObject; document.body.append(full); big.play().catch(() => {}); }
    else { full.remove(); big.srcObject = null; }
  };
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), open = full.isConnected;
    if (!(k === 'x' || (open && k === 'escape')) || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !room() || mode === 'rapat') return;
    const a = document.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    if (!open && (!video.srcObject || front() === 'papan')) return;
    e.stopImmediatePropagation(); e.preventDefault(); setFull(!open);
  }, true);
  video.addEventListener('resize', show);
  // `hear`: suara ikut diputar (penonton); host sudah mendengar dari pemutar/tab aslinya
  const watch = (s, hear) => {
    video.muted = !hear; video.volume = volume;
    if (video.srcObject !== s) video.srcObject = s;
    video.play().catch(() => { video.muted = true; video.play().catch(() => {}); }); show();
  };
  const unwatch = () => { setFull(false); video.srcObject = null; video.muted = true; const l = L(); if (l) l.present(null); };

  const chunks = () => link || (link = window.DDTvShare.link('cls'));
  const closePc = (P) => { try { P.pc.onicecandidate = P.pc.ontrack = P.pc.onconnectionstatechange = null; P.pc.close(); } catch { /* sudah tertutup */ } };
  function mkPeer(id, sid) {
    const pc = new RTCPeerConnection({ iceServers: ice });
    pc.onicecandidate = (e) => { if (e.candidate) chunks().send(id, 'ice', { sid, c: e.candidate.toJSON() }); };
    return { id, sid, pc, q: [] };
  }
  async function addIce(P, c) {
    if (!P.pc.remoteDescription) { P.q.push(c); return; }
    try { await P.pc.addIceCandidate(c); } catch { /* kandidat basi */ }
  }
  const flush = (P) => P.q.splice(0).forEach((c) => addIce(P, c));
  function drop(id) { const P = out.get(id); if (!P) return; out.delete(id); closePc(P); }
  function stop(silent) {
    picker = null;
    if (!stream) return;
    stream.getTracks().forEach((t) => t.stop()); stream = null;
    if (player) { player.onended = player.onplay = player.onpause = null; player.pause(); URL.revokeObjectURL(player.src); player = null; }
    [...out.keys()].forEach(drop); unwatch();
    if (!silent) { broadcast(); render(); }
  }
  async function playFile(f) {
    if (!f || !isHost() || mode !== 'bioskop') return;
    const v = document.createElement('video'); v.src = URL.createObjectURL(f); v.volume = volume;
    try {
      await v.play();
      const s = v.captureStream();
      if (!s.getVideoTracks().length) throw new Error('tidak ada gambar');
      if (!isHost() || mode !== 'bioskop') { v.pause(); URL.revokeObjectURL(v.src); return; }
      // Chromium tidak bisa decode AC3/EAC3/DTS: gambar tetap jalan tanpa track audio
      stop(true); player = v; stream = s; note = s.getAudioTracks().length ? '' : 'Film ini tanpa suara: audionya (mis. AC3/DTS) tidak didukung. Ubah ke AAC: ffmpeg -i film.mkv -c:v copy -c:a aac film.mp4';
      s.getVideoTracks().forEach((t) => { t.contentHint = 'motion'; });
      v.onended = () => stop(); v.onplay = v.onpause = () => render();
      watch(s); broadcast();
    } catch (e) { v.pause(); URL.revokeObjectURL(v.src); note = 'File ini tidak bisa diputar (coba MP4/WebM)'; log('err', 'Film: ' + e.message); }
    render();
  }
  const seek = (d) => { if (player) player.currentTime = Math.max(0, player.currentTime + d); };
  function closeIn() { if (!inPeer) return; closePc(inPeer); inPeer = null; unwatch(); }

  // resolusi yang diterima penonton (dipilih host): lebar, tinggi, bitrate maksimal per penonton
  const RES = { 360: [640, 360, 600000], 480: [854, 480, 1000000], 720: [1280, 720, 1800000], 1080: [1920, 1080, 3500000] };
  let res = 480;
  // diperkecil di pengirim supaya bisa diganti saat sedang berbagi; total upload ±8 Mbps
  function tune(P) {
    const [w, h, rate] = RES[res];
    for (const s of P.pc.getSenders()) {
      if (!s.track || s.track.kind !== 'video') continue;
      const q = s.getParameters(), size = s.track.getSettings();
      if (!size || !q.encodings || !q.encodings.length) continue;
      q.encodings[0].scaleResolutionDownBy = Math.max(1, (size.width || w) / w, (size.height || h) / h);
      q.encodings[0].maxBitrate = Math.min(rate, Math.round(8000000 / Math.max(1, others().length)));
      q.degradationPreference = player ? 'balanced' : 'maintain-resolution'; s.setParameters(q).catch(() => {});
    }
  }
  function setRes(v) { if (!RES[v]) return; res = +v; out.forEach(tune); render(); }

  async function capture(sourceId) {
    picker = null;
    try {
      const movie = mode === 'bioskop';
      let audio = movie;
      // desktop bioskop: lewat getDisplayMedia supaya suara PC ikut; suara game sendiri (voice chat) disaring agar tidak bergema
      if (sourceId && movie) audio = { restrictOwnAudio: !(await window.dd.pickScreen(sourceId)) };
      const s = sourceId && !movie
        ? await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId, maxWidth: 1920, maxHeight: 1080, maxFrameRate: 15 } } })
        : await navigator.mediaDevices.getDisplayMedia({ audio, video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { max: movie ? 30 : 15 } } });
      if (!isHost() || mode === 'rapat') { s.getTracks().forEach((t) => t.stop()); return; }
      stop(true); stream = s; note = movie && !s.getAudioTracks().length ? 'Berbagi tanpa suara: perangkat/sumber ini tidak memberi audio.' : '';
      s.getVideoTracks().forEach((t) => { t.contentHint = 'detail'; t.addEventListener('ended', () => { if (stream === s) stop(); }); });
      watch(s); broadcast();
    } catch (e) { note = 'Gagal membagikan layar'; log('err', 'Layar: ' + e.message); }
    render();
  }
  async function share() {
    if (!(window.dd && window.dd.screenSources)) { capture(); return; }
    try { picker = await window.dd.screenSources(); } catch (e) { note = 'Gagal membaca daftar layar'; log('err', 'Layar: ' + e.message); }
    render();
  }
  async function offer(id) {
    const P = mkPeer(id, Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    out.set(id, P);
    try {
      stream.getTracks().forEach((t) => P.pc.addTrack(t, stream));
      P.pc.onconnectionstatechange = () => { if (P.pc.connectionState === 'failed') setTimeout(() => { if (out.get(id) === P) drop(id); }, 3000); };
      const o = await P.pc.createOffer(); await P.pc.setLocalDescription(o);
      chunks().send(id, 'offer', { sid: P.sid, type: o.type, sdp: o.sdp });
    } catch (e) { log('err', 'Layar: offer gagal — ' + e.message); if (out.get(id) === P) drop(id); }
  }
  // satu penonton per tick agar tidak melewati rate limit rtc server
  setInterval(() => {
    if (!stream) return;
    if (!isHost()) { stop(); return; }
    const next = others().find((p) => !out.has(p.id));
    if (next) offer(next.id);
  }, 500);

  async function signal(from, kind, m) {
    if (kind === 'offer') {
      const r = room(); if (!r || from !== r.host) return;
      closeIn();
      const P = mkPeer(from, m.sid); inPeer = P;
      P.pc.ontrack = (e) => watch(e.streams[0], e.streams[0].getAudioTracks().length > 0);
      await P.pc.setRemoteDescription({ type: m.type, sdp: m.sdp });
      const a = await P.pc.createAnswer(); await P.pc.setLocalDescription(a);
      if (inPeer !== P) return;
      chunks().send(from, 'answer', { sid: m.sid, type: a.type, sdp: a.sdp });
      flush(P);
    } else if (kind === 'answer') {
      const P = out.get(from); if (!P || P.sid !== m.sid) return;
      await P.pc.setRemoteDescription({ type: m.type, sdp: m.sdp }); flush(P);
      tune(P);
    } else {
      const P = inPeer && inPeer.id === from && inPeer.sid === m.sid ? inPeer : out.get(from);
      if (P && P.sid === m.sid) await addIce(P, m.c);
    }
  }
  async function rtc(msg) {
    const { from, kind, data } = msg, r = room(); if (!from || !r) return;
    try {
      if (data.k === 'state') {
        if (from !== r.host) return;
        cinema = !!data.cinema; setMode(local(data.mode));
        speakers.clear(); (data.speakers || []).forEach((id) => speakers.add(id));
        hands.clear(); (data.hands || []).forEach((id) => hands.add(id));
        view = data.view === 'papan' ? 'papan' : 'layar';
        editors.clear(); (data.editors || []).forEach((id) => editors.add(id));
        if (!data.share) closeIn();
        apply();
      } else if (data.k === 'view') {
        if (isHost() && editors.has(from)) setView(data.view);
      } else if (data.k === 'hand') {
        if (!isHost() || !quiet()) return;
        if (data.on) { if (!speakers.has(from)) hands.add(from); } else { hands.delete(from); speakers.delete(from); }
        apply(); broadcast();
      } else {
        const m = chunks().assemble(from, data);
        if (m) await signal(from, kind, m);
      }
    } catch (e) { log('err', 'Kelas: ' + e.message); }
  }

  /* ---------- panel ---------- */
  const el = (tag, a, ...kids) => { const n = document.createElement(tag); Object.entries(a || {}).forEach(([k, v]) => (k === 'class' ? (n.className = v) : k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v))); n.append(...kids.flat().filter((x) => x != null)); return n; };
  const css = `#cls-p{position:fixed;right:12px;top:54px;z-index:60;display:none;flex-direction:column;gap:6px;width:240px;max-height:55vh;overflow:auto;padding:10px;border-radius:14px;background:rgba(15,17,23,.88);backdrop-filter:blur(8px);border:1px solid #2c3550;color:#e6e8ee;font:12px system-ui}#cls-p.on{display:flex}
#cls-p button{background:#1b2440;border:1px solid #2c3550;color:#e6e8ee;border-radius:8px;padding:5px 8px;cursor:pointer;font:12px system-ui;text-align:left}#cls-p button:hover{border-color:#3b82f6}#cls-p button.go{background:#2563eb;border-color:#3b82f6}
#cls-p .r{display:flex;align-items:center;gap:6px}#cls-full{position:fixed;inset:5% 4%;z-index:55;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px;border-radius:12px;background:rgba(5,7,12,.94);pointer-events:none}#cls-full video{flex:1;min-height:0;width:100%;object-fit:contain}#cls-full small{color:#8f9ab8;font:12px system-ui}#cls-p select{background:#1b2440;border:1px solid #2c3550;color:#e6e8ee;border-radius:8px;padding:4px 6px;font:12px system-ui}#cls-p .r span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#cls-p small{color:#8f9ab8}`;
  const panel = el('div', { id: 'cls-p' });
  const mount = () => { document.head.append(el('style', {}, css)); document.body.append(panel); };
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);

  function render() {
    const r = room(), on = !!r && mode !== 'rapat';
    panel.classList.toggle('on', on); panel.textContent = '';
    if (!on) return;
    const host = isHost(), movie = mode === 'bioskop', boss = movie ? 'operator' : mode === 'kuliah' ? 'dosen' : 'guru';
    panel.append(el('b', {}, 'Mode ' + LABEL[mode] + (host ? ' · kamu ' + boss : '')));
    if (quiet()) {
      const tab = (v, icon, label) => el('button', { class: view === v ? 'go' : '', onclick: () => setView(v) }, ...DDIcon.label(icon, label));
      if (canDraw()) panel.append(el('div', { class: 'r' }, tab('layar', 'screen-share', 'Layar'), tab('papan', 'pencil', 'Papan tulis')), el('small', {}, 'B ganti tampilan' + (view === 'papan' ? ' · E di papan untuk menulis' : '')));
      else panel.append(el('small', {}, view === 'papan' ? 'Papan tulis (E di papan untuk melihat dekat).' : 'Layar presentasi.'));
    }
    const slider = () => {
      const i = el('input', { type: 'range', min: '0', max: '1', step: '0.05', oninput: (e) => { volume = +e.target.value; video.volume = volume; if (player) player.volume = volume; } });
      i.value = String(volume); return el('div', { class: 'r' }, el('span', {}, 'Volume film'), i);
    };
    if (movie && !host) {
      panel.append(el('small', {}, 'Semua bebas bicara. X untuk layar penuh, Z untuk zoom.'), slider());
      // suara diblokir autoplay: satu klik menyalakannya
      if (video.muted && video.srcObject && video.srcObject.getAudioTracks().length) panel.append(el('button', { class: 'go', onclick: () => { watch(video.srcObject, true); render(); } }, ...DDIcon.label('sound-on', 'Nyalakan suara')));
      return;
    }
    if (!host) {
      const talk = speakers.has(me), up = hands.has(me);
      panel.append(el('small', {}, DDIcon(talk ? 'mic' : up ? 'hand' : 'mic-off'), ' ', talk ? 'Kamu boleh bicara (tekan V untuk mic)' : up ? 'Menunggu izin ' + boss + '…' : 'Mic-mu tidak terdengar. Angkat tangan untuk bicara.'),
        el('button', { class: talk || up ? '' : 'go', onclick: () => raise(!(talk || up)) }, ...(talk ? ['Selesai bicara (H)'] : up ? ['Turunkan tangan (H)'] : DDIcon.label('hand', 'Angkat tangan (H)'))));
      return;
    }
    if (movie) {
      const file = el('input', { type: 'file', accept: 'video/*', onchange: (e) => playFile(e.target.files[0]) }); file.style.display = 'none';
      panel.append(file, el('button', { class: stream ? '' : 'go', onclick: () => file.click() }, ...DDIcon.label('play', player ? 'Ganti film…' : 'Putar file film…')));
      if (player) {
        panel.append(el('div', { class: 'r' }, el('button', { title: 'Mundur 30 detik', onclick: () => seek(-30) }, DDIcon('skip-back')),
          el('button', { onclick: () => (player.paused ? player.play().catch(() => {}) : player.pause()) }, ...DDIcon.label(player.paused ? 'play' : 'pause', player.paused ? 'Lanjut' : 'Jeda')),
          el('button', { title: 'Maju 30 detik', onclick: () => seek(30) }, DDIcon('skip-forward'))), slider());
      }
    }
    panel.append(el('button', { class: stream || movie ? '' : 'go', onclick: () => (stream ? stop() : share()) }, ...DDIcon.label(stream ? 'stop' : 'screen-share', player ? 'Hentikan film' : stream ? 'Berhenti berbagi layar' : 'Bagikan layar')));
    const pick = el('select', { onchange: (e) => setRes(e.target.value) }, Object.keys(RES).map((k) => el('option', { value: k }, k + 'p')));
    pick.value = String(res);
    panel.append(el('div', { class: 'r' }, el('span', {}, 'Resolusi layar'), pick));
    if (picker) panel.append(el('small', {}, 'Pilih layar / jendela:'), ...picker.map((s) => el('button', { onclick: () => capture(s.id) }, s.name)), el('button', { onclick: () => { picker = null; render(); } }, 'Batal'));
    if (movie) { if (note) panel.append(el('small', {}, note)); return; }
    const row = (id, icon, ...buttons) => el('div', { class: 'r' }, DDIcon(icon), el('span', {}, nameOf(id)), buttons);
    hands.forEach((id) => panel.append(row(id, 'hand', el('button', { class: 'go', onclick: () => permit(id, true) }, 'Izinkan'), el('button', { title: 'Tolak', onclick: () => permit(id, false) }, DDIcon('x')))));
    speakers.forEach((id) => panel.append(row(id, 'mic', el('button', { onclick: () => permit(id, false) }, 'Cabut'))));
    if (!hands.size && !speakers.size) panel.append(el('small', {}, 'Belum ada yang angkat tangan. Tekan H untuk melepas kursor.'));
    if (others().length) {
      panel.append(el('b', {}, 'Izin layar & papan tulis'));
      others().forEach(({ id }) => { const ok = editors.has(id); panel.append(row(id, ok ? 'pencil' : 'user', el('button', { onclick: () => grant(id, !ok) }, ok ? 'Cabut' : 'Izinkan'))); });
    }
    if (note) panel.append(el('small', {}, note));
  }

  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'b' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !room() || !quiet() || !canDraw()) return;
    const a = document.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    e.stopImmediatePropagation(); e.preventDefault(); toggleView();
  }, true);

  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'h' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !room() || mode === 'rapat') return;
    const a = document.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (isHost() || mode === 'bioskop') { if (document.pointerLockElement) document.exitPointerLock(); } else raise(!(hands.has(me) || speakers.has(me)));
  }, true);

  function reset() {
    stop(true); closeIn(); if (link) link.clear();
    mode = 'rapat'; speakers.clear(); hands.clear(); editors.clear(); view = 'layar'; note = ''; serverModes = false; cinema = false;
    const l = L(); if (l && l.front) l.front('layar');
    applyFloor(); render();
  }

  window.DDClass = {
    LABEL, SEATS, rtc, reset, setTable, setView, grant, canDraw,
    get mode() { return mode; },
    get view() { return front(); },
    // server lama menghitung posisi kursi seperti meja rapat
    get oldServer() { return !serverModes && mode !== 'rapat'; },
    // meja untuk pesan `create`; mode diterapkan setelah `joined` karena server lama tidak mengenalnya
    create(shape, seats, m) { pending = { shape, seats, mode: m }; return { shape, seats: Math.min(seats, 12) }; },
    // kembalikan true bila aku guru/dosen (tidak perlu duduk otomatis)
    joined(m) {
      const want = pending; pending = null;
      reset();
      me = m.id; ice = m.ice || [];
      serverModes = !!(m.table && m.table.mode);
      if (serverModes) mode = LABEL[m.table.mode] ? m.table.mode : 'rapat';
      if (want && isHost() && want.mode !== 'rapat') setTable(want.shape, want.seats, want.mode);
      else { if (serverModes) { const r = room(); if (r) r.table.mode = mode; } applyFloor(); render(); }
      return isHost() && quiet();
    },
    table() {
      const r = room(); if (!r) return;
      if (serverModes) setMode(local(r.table.mode));
      apply(); broadcast();
    },
    add(id) { broadcast(id); render(); },
    leave(id) {
      drop(id); if (inPeer && inPeer.id === id) closeIn();
      speakers.delete(id); hands.delete(id); editors.delete(id);
      if (room()) { apply(); broadcast(); }
    },
    host() { closeIn(); speakers.clear(); hands.clear(); editors.clear(); if (room()) { apply(); broadcast(); } },
  };
})();

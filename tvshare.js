/* TV rumah gaya "bagikan layar": host (desktop) menangkap webview TV 480p dan mengirimnya P2P ke tiap tamu.
   Signaling lewat pesan `rtc` server, ditandai data.tv dan dipecah karena server membatasi data ≤4KB. */
(() => {
  const CHUNK = 2500, VBITS = 800000, VFPS = 24;
  const M = () => window.DDMulti;
  const TV = () => window.DDRoom && window.DDRoom.tv;
  const log = (k, m) => { const x = M(); if (x && x.log) x.log(k, m); };
  let ice = [], me = null;

  /* ---------- signaling ---------- */
  // dipakai juga oleh classroom.js dengan tag lain
  function link(tag) {
    let seq = 0;
    const parts = new Map();
    return {
      clear: () => parts.clear(),
      send(to, kind, msg) {
        const x = M(); if (!x) return;
        const s = JSON.stringify(msg), n = Math.ceil(s.length / CHUNK), id = ++seq;
        for (let i = 0; i < n; i++) x.send({ t: 'rtc', to, kind, data: { [tag]: 1, id, i, n, s: s.slice(i * CHUNK, (i + 1) * CHUNK) } });
      },
      assemble(from, d) {
        const key = from + ':' + d.id;
        if (!(d.n >= 1 && d.n <= 16)) return null;
        const a = parts.get(key) || [];
        a[d.i] = String(d.s); parts.set(key, a);
        if (a.filter((x) => x !== undefined).length < d.n) return null;
        parts.delete(key);
        try { return JSON.parse(a.join('')); } catch { return null; }
      },
    };
  }
  const tvLink = link('tv'), { send, assemble } = tvLink;

  function mkPeer(id, sid) {
    const pc = new RTCPeerConnection({ iceServers: ice });
    const P = { id, sid, pc, q: [] };
    pc.onicecandidate = (e) => { if (e.candidate) send(id, 'ice', { sid, c: e.candidate.toJSON() }); };
    return P;
  }
  function closePc(P) { try { P.pc.onicecandidate = P.pc.ontrack = P.pc.onconnectionstatechange = null; P.pc.close(); } catch { /* sudah tertutup */ } }
  async function addIce(P, c) {
    if (!P.pc.remoteDescription) { P.q.push(c); return; }
    try { await P.pc.addIceCandidate(c); } catch { /* kandidat basi */ }
  }
  const flush = (P) => P.q.splice(0).forEach((c) => addIce(P, c));

  /* ---------- host ---------- */
  let stream = null, srcId = 0, starting = false, retryAt = 0;
  const out = new Map();
  const local = new Audio();
  const setLocalVol = (v) => { local.volume = Math.min(1, Math.max(0, v)); };
  // host juga memakai tangkapan yang sama dengan tamu: gambar TV ditempel sebagai tekstur di layar 3D (jadi terhalang objek secara alami, tanpa overlay DOM), suaranya dimainkan ulang lokal
  let recording = false, shown = false;
  const preview = document.createElement('video');
  preview.muted = true; preview.playsInline = true;
  function showPreview() {
    const on = !!stream, T = TV();
    if (on === shown || !T) return;
    shown = on; T.remote(on ? preview : null);
  }

  function drop(id, bye) {
    const P = out.get(id); if (!P) return; out.delete(id);
    if (bye) send(id, 'ice', { sid: P.sid, bye: true });
    closePc(P);
  }
  function stop() {
    [...out.keys()].forEach((id) => drop(id, true));
    if (!stream) return;
    stream.getTracks().forEach((t) => t.stop()); stream = null; srcId = 0; local.srcObject = preview.srcObject = null;
    showPreview();
    const T = TV(); if (T) T.shareAudio(null);
  }
  async function start(id) {
    starting = true;
    try {
      const sourceId = await window.dd.tvSource(id);
      if (!sourceId) throw new Error('webview TV tidak ditemukan');
      const tab = { chromeMediaSource: 'tab', chromeMediaSourceId: sourceId };
      const s = await navigator.mediaDevices.getUserMedia({ audio: { mandatory: tab }, video: { mandatory: { ...tab, maxWidth: 854, maxHeight: 480, maxFrameRate: VFPS } } });
      if (wanted() !== id) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; srcId = id;
      s.getVideoTracks().forEach((t) => { t.contentHint = 'motion'; t.addEventListener('ended', () => { if (stream === s) stop(); }); });
      // tangkapan tab membisukan suara asli, jadi host memutarnya ulang dengan volume sesuai jarak
      local.srcObject = new MediaStream(s.getAudioTracks()); local.play().catch(() => {});
      TV().shareAudio(setLocalVol);
      preview.srcObject = new MediaStream(s.getVideoTracks()); preview.play().catch(() => {});
      showPreview();
      log('ok', streaming() ? 'TV: mulai streaming ke tamu' : 'TV: ditangkap untuk kamera HP');
    } catch (e) { retryAt = Date.now() + 5000; log('err', 'TV: gagal menangkap layar — ' + e.message); } finally { starting = false; }
  }
  async function offer(id) {
    const P = mkPeer(id, Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    out.set(id, P);
    try {
      stream.getTracks().forEach((t) => P.pc.addTrack(t, stream));
      const vt = P.pc.getTransceivers().find((t) => t.sender.track && t.sender.track.kind === 'video');
      const caps = window.RTCRtpSender && RTCRtpSender.getCapabilities && RTCRtpSender.getCapabilities('video');
      // H264 lebih dulu (bisa pakai encoder hardware), VP8 sebagai cadangan
      const pick = (re) => caps.codecs.filter((c) => re.test(c.mimeType));
      if (vt && vt.setCodecPreferences && caps) vt.setCodecPreferences([...pick(/\/h264$/i), ...pick(/\/vp8$/i), ...pick(/\/rtx$/i)]);
      P.pc.onconnectionstatechange = () => {
        log(P.pc.connectionState === 'connected' ? 'ok' : 'info', 'TV → tamu: ' + P.pc.connectionState);
        if (P.pc.connectionState === 'failed') setTimeout(() => { if (out.get(id) === P) drop(id, true); }, 3000);
      };
      const o = await P.pc.createOffer(); await P.pc.setLocalDescription(o);
      send(id, 'offer', { sid: P.sid, type: o.type, sdp: o.sdp });
    } catch (e) { log('err', 'TV: offer gagal — ' + e.message); if (out.get(id) === P) drop(id); }
  }
  async function onAnswer(from, m) {
    const P = out.get(from); if (!P || P.sid !== m.sid) return;
    await P.pc.setRemoteDescription({ type: m.type, sdp: m.sdp }); flush(P);
    for (const s of P.pc.getSenders()) {
      if (!s.track || s.track.kind !== 'video') continue;
      const p = s.getParameters();
      if (p.encodings && p.encodings.length) {
        p.encodings[0].maxBitrate = VBITS; p.encodings[0].maxFramerate = VFPS; p.degradationPreference = 'maintain-framerate';
        s.setParameters(p).catch(() => {});
      }
    }
  }

  const guests = () => { const x = M(); return ((x && x.players) || []).filter((p) => p.id !== me).map((p) => p.id); };
  const streaming = () => { const x = M(), R = x && x.room; return !!(R && R.kind === 'house' && R.own && x.status === 'online' && guests().length); };
  function wanted() {
    const T = TV();
    if (!T || !window.dd || !window.dd.tvSource) return 0;
    return T.source();
  }
  // catat alasan host belum mengirim stream (hanya saat berubah)
  let why = '';
  function diag() {
    const x = M(), R = x && x.room;
    let s = '';
    if (R && R.kind === 'house' && R.own && guests().length) {
      if (!window.dd || !window.dd.tvSource) s = 'preload tanpa tvSource (tutup lalu buka aplikasinya)';
      else if (x.status !== 'online') s = 'belum online';
      else s = TV() && TV().source() ? 'sumber siap' : 'tak ada sumber: ' + (TV() ? TV().why() : 'API TV belum ada');
    }
    if (s !== why) { why = s; if (s) log('info', 'TV host: ' + s); }
  }
  function tick() {
    diag();
    const R = M() && M().room;
    if (inPeer && (!R || R.kind !== 'house' || R.own)) closeIn();
    const id = wanted();
    if (srcId && id !== srcId) stop();
    showPreview();
    if (!id || starting) return;
    if (!stream) { if (Date.now() >= retryAt) start(id); return; }
    const ids = streaming() ? guests() : [];
    [...out.keys()].forEach((k) => { if (!ids.includes(k)) drop(k); });
    const next = ids.find((k) => !out.has(k)); // satu per tick agar tidak melewati rate limit rtc server
    if (next !== undefined) offer(next);
    TV().shareAudio(setLocalVol);
  }

  /* ---------- tamu ---------- */
  let inPeer = null;
  const video = document.createElement('video');
  video.autoplay = true; video.playsInline = true; video.volume = 0;
  video.addEventListener('resize', () => { if (video.videoWidth) log('ok', `TV: gambar dari host diterima ${video.videoWidth}x${video.videoHeight}`); });
  const play = () => video.play().catch(() => addEventListener('pointerdown', () => video.play().catch(() => {}), { once: true }));

  function closeIn() {
    if (!inPeer) return;
    closePc(inPeer); inPeer = null; video.srcObject = null;
    const T = TV(); if (T) T.remote(null);
  }
  async function onOffer(from, m) {
    const R = M() && M().room; if (!R || R.kind !== 'house' || R.own) return;
    closeIn();
    const P = mkPeer(from, m.sid); inPeer = P;
    P.pc.ontrack = (e) => {
      if (video.srcObject !== e.streams[0]) { video.srcObject = e.streams[0]; const T = TV(); if (T) T.remote(video); }
      play();
    };
    P.pc.onconnectionstatechange = () => log(P.pc.connectionState === 'connected' ? 'ok' : 'info', 'TV dari host: ' + P.pc.connectionState);
    await P.pc.setRemoteDescription({ type: m.type, sdp: m.sdp });
    const a = await P.pc.createAnswer();
    const sdp = a.sdp.replace('useinbandfec=1', 'useinbandfec=1;stereo=1;maxaveragebitrate=96000');
    await P.pc.setLocalDescription({ type: a.type, sdp });
    if (inPeer !== P) return;
    send(from, 'answer', { sid: m.sid, type: a.type, sdp });
    flush(P);
  }

  async function rtc(msg) {
    const { from, kind, data } = msg;
    const m = from && assemble(from, data); if (!m) return;
    try {
      if (kind === 'offer') await onOffer(from, m);
      else if (kind === 'answer') await onAnswer(from, m);
      else {
        const P = inPeer && inPeer.id === from && inPeer.sid === m.sid ? inPeer : out.get(from);
        if (!P || P.sid !== m.sid) return;
        if (m.bye) { if (P === inPeer) closeIn(); } else await addIce(P, m.c);
      }
    } catch (e) { log('err', 'TV (' + kind + ') gagal: ' + e.message); }
  }

  setInterval(tick, 500);
  window.DDTvShare = {
    rtc, stop, link,
    record(on) { recording = !!on; },
    audio: () => stream,
    joined(iceServers, myId) { stop(); closeIn(); tvLink.clear(); ice = iceServers || []; me = myId; },
    leave(id) { drop(id); if (inPeer && inPeer.id === id) closeIn(); },
    reset() { stop(); closeIn(); tvLink.clear(); },
  };
})();

/* Suara multiplayer: WebRTC P2P + audio 3D (PannerNode HRTF). Signaling lewat WebSocket multi.js (pesan `rtc`). */
(() => {
  const M = () => window.DDMulti;
  const log = (k, m) => { const x = M(); if (x && x.log) x.log(k, m); };
  const sendWs = (o) => { const x = M(); return x ? x.send(o) : false; };
  const lounge = () => (window.DDRoom && window.DDRoom.lounge) || null;
  const el = (tag, a, ...kids) => { const n = document.createElement(tag); Object.entries(a || {}).forEach(([k, v]) => (k === 'class' ? (n.className = v) : k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v))); n.append(...kids.filter((x) => x != null)); return n; };

  const css = `
#mp-mic{position:fixed;left:12px;top:46px;z-index:60;display:none;align-items:center;gap:7px;padding:5px 12px;border-radius:99px;background:rgba(15,17,23,.82);backdrop-filter:blur(6px);border:1px solid #2c3550;color:#e6e8ee;font:12px ui-monospace,Consolas,monospace;cursor:pointer;user-select:none}
#mp-mic.on{display:flex}
#mp-tgt{position:fixed;left:12px;top:80px;z-index:60;display:none;align-items:center;gap:7px;padding:5px 12px;border-radius:99px;background:rgba(15,17,23,.82);backdrop-filter:blur(6px);border:1px solid #2c3550;color:#e6e8ee;font:12px ui-monospace,Consolas,monospace;cursor:pointer;user-select:none;max-width:260px}#mp-tgt.on{display:flex}#mp-tgt.sel{border-color:#f59e0b;color:#fde68a}#mp-tgt b{font-weight:400}#mp-tgt span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#mp-tp{position:fixed;left:12px;top:116px;z-index:70;display:none;flex-direction:column;gap:6px;width:270px;max-height:60vh;overflow:auto;padding:12px;border-radius:16px;background:rgba(15,17,23,.94);backdrop-filter:blur(10px);border:1px solid #3a4258;box-shadow:0 12px 40px rgba(0,0,0,.5);color:#e6e8ee;font:13px system-ui}#mp-tp.on{display:flex}
#mp-tp .tp-h{display:flex;justify-content:space-between;align-items:center;font-weight:600;font-size:12px;color:#cbd5e1}#mp-tp kbd{font:700 10px ui-monospace,Consolas,monospace;padding:1px 6px;border-radius:4px;border:1px solid #4a5688;background:#222844;color:#cfd6ff}
#mp-tp .tp-row{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:#111a30;border:1px solid #1d2438;color:#e6e8ee;cursor:pointer;font:13px system-ui;text-align:left}#mp-tp .tp-row:hover{border-color:#3b82f6}#mp-tp .tp-row.on{border-color:#34d399;background:#12301f}#mp-tp .tp-row i{margin-left:auto;font-style:normal;color:#34d399}#mp-tp .tp-e{font-size:11px;color:#8f9ab8;line-height:1.4}
#mp-mic b{font-weight:400;font-size:14px}
#mp-mic.live{border-color:#34d399}
#mp-mic.talk{box-shadow:0 0 0 2px rgba(52,211,153,.55),0 0 14px rgba(52,211,153,.6)}
#mp-mic.err{border-color:#f87171;color:#fecaca}
#mp-mic kbd{font:700 10px ui-monospace,Consolas,monospace;padding:1px 5px;border-radius:4px;border:1px solid #4a5688;background:#222844;color:#cfd6ff}
`;
  (document.head || document.documentElement).append(el('style', {}, css));

  let ctx = null, ice = [], me = null, micTrack = null, micStream = null, speaking = false, holdUntil = 0, busy = false;
  let analyser = null, anSrc = null, buf = null, myLip = null;
  const peers = new Map(), heard = new Map();
  let targets = null;
  const allowed = (id) => targets === null || targets.includes(id);
  // mode kelas/kuliah: hanya id di `floor` yang boleh bicara (null = bebas)
  let floor = null;
  const canSpeak = (id) => floor === null || floor.includes(id);
  const audible = (id) => heard.get(id) !== false && canSpeak(id);
  const feed = (P) => { if (P.tr) P.tr.sender.replaceTrack(micTrack && allowed(P.id) && canSpeak(me) ? micTrack : null).catch(() => {}); };
  function hear(P) {
    if (P.gain) P.gain.gain.setTargetAtTime(audible(P.id) ? 1 : 0, ctx.currentTime, 0.03);
    else if (P.el && !P.src) P.el.muted = !audible(P.id);
  }

  const getCtx = () => {
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };
  ['pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, () => { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }, true));

  /* ---------- tombol mic ---------- */
  const label = el('span', {}, 'Mic mati');
  const icon = el('b', {}, DDIcon('mic-off'));
  const btn = el('div', { id: 'mp-mic', title: 'Klik atau tekan V untuk menyalakan/mematikan mic', onclick: () => toggleMic() }, icon, label, el('kbd', {}, 'V'));
  const setBtn = (state, text) => {
    btn.classList.toggle('live', state === 'live'); btn.classList.toggle('err', state === 'err');
    DDIcon.set(icon, state === 'live' ? 'mic' : 'mic-off'); label.textContent = text;
  };
  const mount = () => document.body.append(btn);
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);

  /* ---------- mic & VAD ---------- */
  async function enableMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setBtn('err', 'Mic tak didukung'); log('err', 'Mic: navigator.mediaDevices tidak tersedia (butuh konteks aman: fdesk://, https:// atau ekstensi)'); return; }
    const c = getCtx();
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    } catch (e) {
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError'), none = e && e.name === 'NotFoundError';
      setBtn('err', denied ? 'Mic ditolak' : none ? 'Mic tak ada' : 'Mic gagal');
      log('err', 'Mic: ' + (e && e.name) + (denied ? ' — izinkan mikrofon di pengaturan sistem/browser' : none ? ' — tidak ada perangkat mikrofon' : ': ' + (e && e.message)));
      return;
    }
    micTrack = micStream.getAudioTracks()[0];
    micTrack.addEventListener('ended', () => disableMic(true));
    peers.forEach(feed);
    if (c) { anSrc = c.createMediaStreamSource(micStream); analyser = c.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.3; buf = new Uint8Array(analyser.fftSize); anSrc.connect(analyser); }
    setBtn('live', 'Mic aktif'); sendWs({ t: 'mute', on: false }); log('ok', 'Mic menyala');
  }
  function disableMic(lost) {
    if (micStream) micStream.getTracks().forEach((t) => t.stop());
    micStream = null; micTrack = null;
    peers.forEach(feed);
    if (anSrc) { try { anSrc.disconnect(); } catch { /* abaikan */ } }
    anSrc = analyser = buf = myLip = null;
    if (speaking) { speaking = false; sendWs({ t: 'speaking', on: false, level: 0 }); }
    btn.classList.remove('talk'); setBtn('off', lost ? 'Mic terputus' : 'Mic mati'); sendWs({ t: 'mute', on: true }); log('info', lost ? 'Mic terputus' : 'Mic dimatikan');
  }
  async function toggleMic() {
    if (busy) return; busy = true;
    try { if (micTrack) disableMic(); else await enableMic(); } finally { busy = false; }
  }
  setInterval(() => {
    if (!analyser) return;
    analyser.getByteTimeDomainData(buf);
    let s = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
    const level = Math.min(1, Math.sqrt(s / buf.length) * 4), now = performance.now();
    if (level > 0.08) holdUntil = now + 350;
    const on = now < holdUntil && canSpeak(me);
    if (on !== speaking) { speaking = on; btn.classList.toggle('talk', on); sendWs({ t: 'speaking', on, level: Math.round(level * 100) / 100 }); }
  }, 100);

  /* ---------- peer ---------- */
  function mkPeer(id, offerer) {
    const pc = new RTCPeerConnection({ iceServers: ice });
    const P = { id, pc, q: [], tr: null, el: null, src: null, panner: null };
    if (offerer) { P.tr = pc.addTransceiver('audio', { direction: 'sendrecv' }); feed(P); }
    pc.onicecandidate = (e) => { if (e.candidate) sendWs({ t: 'rtc', to: id, kind: 'ice', data: e.candidate.toJSON() }); };
    pc.ontrack = (e) => attach(P, e.streams[0] || new MediaStream([e.track]));
    pc.onconnectionstatechange = () => { log(pc.connectionState === 'connected' ? 'ok' : 'info', 'Suara ↔ ' + nm(id) + ': ' + pc.connectionState); };
    peers.set(id, P); return P;
  }
  const nm = (id) => { const x = M(); const p = x && x.players ? x.players.find((q) => q.id === id) : null; return p ? p.name : id; };
  function attach(P, stream) {
    const direct = /offscreen\.html$/.test(location.pathname);
    if (direct) { P.el = new Audio(); P.el.srcObject = stream; P.el.muted = !audible(P.id); P.el.play().catch(() => {}); return; }
    const c = getCtx(); if (!c) return;
    // Chromium baru menjalankan audio WebRTC jika stream juga terpasang ke elemen media
    P.el = new Audio(); P.el.muted = true; P.el.srcObject = stream; P.el.play().catch(() => {});
    P.src = c.createMediaStreamSource(stream);
    P.panner = new PannerNode(c, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, rolloffFactor: 1.2, maxDistance: 12 });
    P.gain = c.createGain(); P.gain.gain.value = audible(P.id) ? 1 : 0;
    P.src.connect(P.gain); P.gain.connect(P.panner); P.panner.connect(c.destination);
    place();
  }
  function closePeer(id) {
    const P = peers.get(id); if (!P) return; peers.delete(id);
    try { P.pc.ontrack = P.pc.onicecandidate = P.pc.onconnectionstatechange = null; P.pc.close(); } catch { /* abaikan */ }
    try { if (P.src) P.src.disconnect(); if (P.gain) P.gain.disconnect(); if (P.panner) P.panner.disconnect(); } catch { /* abaikan */ }
    if (P.el) { P.el.srcObject = null; P.el = null; }
  }
  const closeAll = () => [...peers.keys()].forEach(closePeer);

  async function offerTo(id) {
    const P = mkPeer(id, true);
    try {
      const o = await P.pc.createOffer(); await P.pc.setLocalDescription(o);
      sendWs({ t: 'rtc', to: id, kind: 'offer', data: { type: o.type, sdp: o.sdp } });
    } catch (e) { log('err', 'Offer ke ' + nm(id) + ' gagal: ' + e.message); closePeer(id); }
  }
  const flush = async (P) => { const q = P.q.splice(0); for (const c of q) { try { await P.pc.addIceCandidate(c); } catch { /* kandidat basi */ } } };
  async function onRtc(m) {
    const { from, kind, data } = m; if (!from || !data) return;
    try {
      if (kind === 'offer') {
        closePeer(from);
        const P = mkPeer(from, false);
        await P.pc.setRemoteDescription(data);
        P.tr = P.pc.getTransceivers()[0];
        if (P.tr) { P.tr.direction = 'sendrecv'; feed(P); }
        const a = await P.pc.createAnswer(); await P.pc.setLocalDescription(a);
        sendWs({ t: 'rtc', to: from, kind: 'answer', data: { type: a.type, sdp: a.sdp } });
        await flush(P);
      } else if (kind === 'answer') {
        const P = peers.get(from); if (!P) return;
        await P.pc.setRemoteDescription(data); await flush(P);
      } else if (kind === 'ice') {
        const P = peers.get(from); if (!P) return;
        if (P.pc.remoteDescription) { try { await P.pc.addIceCandidate(data); } catch { /* abaikan */ } } else P.q.push(data);
      }
    } catch (e) { log('err', 'Suara (' + kind + ' dari ' + nm(from) + ') gagal: ' + e.message); }
  }

  /* ---------- posisi 3D ---------- */
  function place() {
    if (!ctx) return;
    const L = lounge(); if (!L || !L.active) return;
    const s = L.self, ls = ctx.listener, t = ctx.currentTime;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    if (ls.positionX) {
      ls.positionX.setTargetAtTime(s.x, t, 0.05); ls.positionY.setTargetAtTime(1.6, t, 0.05); ls.positionZ.setTargetAtTime(s.z, t, 0.05);
      ls.forwardX.setTargetAtTime(fx, t, 0.05); ls.forwardY.setValueAtTime(0, t); ls.forwardZ.setTargetAtTime(fz, t, 0.05);
      ls.upX.setValueAtTime(0, t); ls.upY.setValueAtTime(1, t); ls.upZ.setValueAtTime(0, t);
    } else { ls.setPosition(s.x, 1.6, s.z); ls.setOrientation(fx, 0, fz, 0, 1, 0); }
    peers.forEach((P) => {
      if (!P.panner) return;
      const r = L.pos(P.id); if (!r) return;
      const pn = P.panner;
      if (pn.positionX) { pn.positionX.setTargetAtTime(r.x, t, 0.05); pn.positionY.setTargetAtTime(1.6, t, 0.05); pn.positionZ.setTargetAtTime(r.z, t, 0.05); } else pn.setPosition(r.x, 1.6, r.z);
    });
  }
  setInterval(place, 100);

  /* ---------- gerak mulut ---------- */
  let wave = null, spec = null;
  function listen(an, lip, now) {
    if (!wave || wave.length !== an.fftSize) { wave = new Float32Array(an.fftSize); spec = new Float32Array(an.frequencyBinCount); }
    an.getFloatTimeDomainData(wave); an.getFloatFrequencyData(spec);
    let s = 0; for (let i = 0; i < wave.length; i++) s += wave[i] * wave[i];
    return lip(Math.min(1, Math.sqrt(s / wave.length) * 4), spec, ctx.sampleRate, now);
  }
  // id null = diriku; talking = status `speaking` pemain lain
  function viseme(id, talking) {
    const L = window.DDLip; if (!L) return null;
    const now = performance.now();
    if (id == null) return analyser && canSpeak(me) ? listen(analyser, myLip || (myLip = L.createLip()), now) : null;
    const P = peers.get(id);
    let v = null;
    if (P && P.src) {
      if (!P.an) { P.an = ctx.createAnalyser(); P.an.fftSize = 1024; P.an.smoothingTimeConstant = 0.3; P.src.connect(P.an); P.lip = L.createLip(); }
      v = listen(P.an, P.lip, now);
      if (v.on) P.heardAt = now;
    }
    if (!talking) { if (P) P.talkAt = 0; return v; }
    if (P && !P.talkAt) P.talkAt = now;
    const silent = !P || (now - P.talkAt > 400 && now - (P.heardAt || 0) > 800);
    return silent ? L.procedural(now, String(id).length) : v;
  }

  /* ---------- tombol V ---------- */
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'v' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const a = document.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    if (!btn.classList.contains('on')) return;
    e.stopImmediatePropagation(); e.preventDefault(); toggleMic();
  }, true);

  /* ---------- target suara ---------- */
  const tgtBtn = el('div', { id: 'mp-tgt', title: 'Atur siapa yang mendengar micmu (T)', onclick: () => togglePanel() }, el('b', {}, DDIcon('target')), el('span', {}, 'Untuk: Semua'));
  const panel = el('div', { id: 'mp-tp' });
  const roster = () => { const x = M(); return ((x && x.players) || []).filter((p) => p.id !== me); };
  const sendTalk = () => sendWs({ t: 'talk', to: targets });
  function setTargets(v) {
    targets = v && v.length ? [...new Set(v)] : null;
    peers.forEach(feed); sendTalk(); renderPanel();
  }
  function renderPanel() {
    const list = roster(), alive = new Set(list.map((p) => p.id));
    if (targets) { const k = targets.filter((i) => alive.has(i)); if (k.length !== targets.length) { targets = k.length ? k : null; peers.forEach(feed); sendTalk(); } }
    tgtBtn.lastChild.textContent = 'Untuk: ' + (targets ? targets.map(nm).join(', ').slice(0, 22) : 'Semua');
    tgtBtn.classList.toggle('sel', !!targets);
    if (!panel.classList.contains('on')) return;
    panel.textContent = '';
    panel.append(el('div', { class: 'tp-h' }, 'Micmu didengar oleh', el('kbd', {}, 'T / Esc')),
      el('button', { class: 'tp-row' + (targets ? '' : ' on'), onclick: () => setTargets(null) }, el('b', {}, DDIcon('globe')), 'Semua orang', el('i', {}, targets ? '' : DDIcon('check'))));
    if (!list.length) panel.append(el('div', { class: 'tp-e' }, 'Belum ada pemain lain di room'));
    list.forEach((p) => {
      const on = !!targets && targets.includes(p.id);
      panel.append(el('button', { class: 'tp-row' + (on ? ' on' : ''), onclick: () => setTargets(on ? targets.filter((i) => i !== p.id) : [...(targets || []), p.id]) }, el('b', {}, DDIcon('user')), p.name || p.id, el('i', {}, on ? DDIcon('check') : '')));
    });
    panel.append(el('div', { class: 'tp-e' }, 'Pilih satu atau lebih pemain untuk berbicara hanya dengan mereka (mis. A dan B). Tak ada yang dipilih = semua orang.'));
  }
  function togglePanel(v) {
    const on = v ?? !panel.classList.contains('on');
    panel.classList.toggle('on', on);
    if (on) { if (document.pointerLockElement) document.exitPointerLock(); renderPanel(); }
  }
  const mount2 = () => document.body.append(tgtBtn, panel);
  if (document.body) mount2(); else addEventListener('DOMContentLoaded', mount2);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel.classList.contains('on')) { e.stopImmediatePropagation(); e.preventDefault(); togglePanel(false); return; }
    if (e.key.toLowerCase() !== 't' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !tgtBtn.classList.contains('on')) return;
    const a = document.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    e.stopImmediatePropagation(); e.preventDefault(); togglePanel();
  }, true);

  /* ---------- API untuk multi.js ---------- */
  window.DDVoice = {
    joined(iceServers, players, myId) {
      closeAll(); heard.clear(); targets = null; floor = null; ice = iceServers || []; me = myId;
      btn.classList.add('on'); tgtBtn.classList.add('on'); renderPanel();
      if (typeof RTCPeerConnection === 'undefined') { setBtn('err', 'WebRTC tak didukung'); return; }
      getCtx();
      (players || []).forEach((p) => { if (p.id !== me) offerTo(p.id); });
    },
    rtc: onRtc,
    viseme,
    leave(id) { closePeer(id); heard.delete(id); setTimeout(renderPanel, 0); },
    join() { if (targets) sendTalk(); renderPanel(); },
    talk(id, to) {
      const ok = to == null || !me || to.includes(me); heard.set(id, ok);
      const P = peers.get(id); if (P) hear(P);
    },
    floor(list) {
      floor = list;
      peers.forEach((P) => { feed(P); hear(P); });
      if (!canSpeak(me) && speaking) { speaking = false; btn.classList.remove('talk'); sendWs({ t: 'speaking', on: false, level: 0 }); }
      btn.style.opacity = canSpeak(me) ? '' : '0.55';
      btn.title = canSpeak(me) ? 'Klik atau tekan V untuk menyalakan/mematikan mic' : 'Di-mute: angkat tangan (H) dan tunggu izin host';
    },
    reset() { closeAll(); heard.clear(); targets = null; floor = null; btn.style.opacity = ''; btn.classList.remove('on'); tgtBtn.classList.remove('on'); panel.classList.remove('on'); if (micTrack) disableMic(); },
    get mic() { return !!micTrack; },
    get targets() { return targets; },
    setTargets,
    toggle: toggleMic,
  };
})();

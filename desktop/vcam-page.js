/* Disuntikkan ke MAIN world tab browser: "kamera" yang diterima halaman adalah frame dari ruangan 3D.
   Bicara dengan game lewat window.postMessage -> preload -> webview host. */
(() => {
  const MD = window.MediaDevices, md = navigator.mediaDevices;
  if (!MD || !md) return;
  const ID = 'dd-game-camera', LABEL = 'Kamera Game';
  const realGUM = MD.prototype.getUserMedia, realEnum = MD.prototype.enumerateDevices;
  const pending = new Map(), tracks = new Set(), mics = new Set();
  let seq = 0, canvas = null, ctx2d = null, firstFrame = null, gotFrame = null, timer = 0, audio = null, busy = false;

  const post = (m) => window.postMessage({ ddvcam: 'up', m }, '*');
  const ask = (start) => new Promise((res, rej) => {
    const id = ++seq;
    const t = setTimeout(() => { pending.delete(id); rej(new DOMException('Kamera game tidak menjawab', 'NotReadableError')); }, 3000);
    pending.set(id, (on) => { clearTimeout(t); pending.delete(id); res(on); });
    post({ t: 'req', id, start });
  });

  async function onFrame(buf) {
    if (busy || !ctx2d) return;
    busy = true;
    try {
      const bmp = await createImageBitmap(new Blob([buf], { type: 'image/jpeg' }));
      ctx2d.drawImage(bmp, 0, 0, canvas.width, canvas.height); bmp.close();
      if (gotFrame) { gotFrame(); gotFrame = null; }
    } finally { busy = false; }
  }
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.ddvcam !== 'down') return;
    const m = e.data.m;
    if (m.t === 'ans') { const f = pending.get(m.id); if (f) f(m.on); }
    else if (m.t === 'frame') onFrame(m.buf);
  });

  function watchMic(stream) {
    for (const track of stream.getAudioTracks()) {
      try {
        audio = audio || new AudioContext();
        audio.resume();
        const an = audio.createAnalyser(); an.fftSize = 512;
        audio.createMediaStreamSource(new MediaStream([track])).connect(an);
        mics.add({ track, an, data: new Float32Array(an.fftSize) });
      } catch { /* mulut diam saja */ }
    }
  }
  function micLevel() {
    let v = 0;
    mics.forEach((m) => {
      if (m.track.readyState === 'ended') { mics.delete(m); return; }
      if (!m.track.enabled) return;
      m.an.getFloatTimeDomainData(m.data);
      let s = 0; for (const x of m.data) s += x * x;
      v = Math.max(v, Math.min(1, Math.sqrt(s / m.data.length) * 6));
    });
    return v;
  }

  function beat() {
    tracks.forEach((t) => { if (t.readyState === 'ended') tracks.delete(t); });
    if (tracks.size) { post({ t: 'live', level: micLevel() }); return; }
    clearInterval(timer); timer = 0; post({ t: 'stop' });
  }

  function adopt(track) {
    const settings = track.getSettings.bind(track), clone = track.clone.bind(track), stop = track.stop.bind(track);
    Object.defineProperty(track, 'label', { get: () => LABEL, configurable: true });
    track.getSettings = () => ({ ...settings(), width: canvas.width, height: canvas.height, frameRate: 24, deviceId: ID, groupId: ID });
    track.clone = () => adopt(clone());
    track.stop = () => { stop(); if (timer) beat(); };
    tracks.add(track);
    return track;
  }

  async function videoTrack() {
    if (!canvas) {
      canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 360;
      ctx2d = canvas.getContext('2d');
    }
    if (!tracks.size) {
      ctx2d.fillStyle = '#111424'; ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      firstFrame = new Promise((res) => { gotFrame = res; setTimeout(res, 2000); });
    }
    const track = adopt(canvas.captureStream(30).getVideoTracks()[0]);
    if (!timer) timer = setInterval(beat, 100);
    await firstFrame;
    return track;
  }

  async function getUserMedia(constraints) {
    if (!constraints || !constraints.video) {
      const s = await realGUM.call(md, constraints);
      watchMic(s);
      return s;
    }
    if (!(await ask(true))) return realGUM.call(md, constraints);
    let mic = null;
    try {
      if (constraints.audio) { mic = await realGUM.call(md, { audio: constraints.audio }); watchMic(mic); }
      const video = await videoTrack();
      return new MediaStream([...(mic ? mic.getAudioTracks() : []), video]);
    } catch (e) {
      if (mic) mic.getTracks().forEach((t) => t.stop());
      if (!tracks.size) post({ t: 'stop' });
      throw e;
    }
  }

  async function enumerateDevices() {
    const list = await realEnum.call(md);
    let on = true;
    try { on = await ask(false); } catch { /* anggap nyala: jangan tawarkan webcam asli */ }
    if (!on) return list;
    const cam = { deviceId: ID, groupId: ID, kind: 'videoinput', label: LABEL };
    cam.toJSON = () => ({ deviceId: ID, groupId: ID, kind: 'videoinput', label: LABEL });
    return [...list.filter((d) => d.kind !== 'videoinput'), cam];
  }

  // dipasang di prototype supaya pemanggilan lewat MediaDevices.prototype pun tetap diganti
  MD.prototype.getUserMedia = getUserMedia;
  MD.prototype.enumerateDevices = enumerateDevices;
  const legacy = (c, ok, fail) => { getUserMedia(c).then(ok, fail); };
  if (navigator.getUserMedia) navigator.getUserMedia = legacy;
  if (navigator.webkitGetUserMedia) navigator.webkitGetUserMedia = legacy;
})();

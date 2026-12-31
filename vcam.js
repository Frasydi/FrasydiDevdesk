/* Kamera game (desktop): tab browser yang meminta kamera diberi frame dari ruangan 3D, bukan webcam asli. */
(() => {
  const W = 640, H = 360, FPS = 24, TTL = 3000, KEY = 'dd.vcam';
  const subs = new Map(); // webview -> { seen, level }
  const listeners = [];
  let on = true, lastShot = 0, lastFrame = 0, encoding = false, idle = null, timer = 0;
  // kamera sistem (desktop/camsys.js): wanted = ada aplikasi luar yang sedang membacanya
  const sys = { on: false, wanted: false, busy: false, error: '', preview: null, mic: null, micLevel: 0 };
  try { on = localStorage.getItem(KEY) !== '0'; } catch { /* default nyala */ }

  const notify = () => listeners.forEach((f) => f());
  const send = (wv, msg) => { try { const r = wv.send('vcam', msg); if (r && r.catch) r.catch(() => drop(wv)); } catch { drop(wv); } };
  function drop(wv) {
    if (!subs.delete(wv)) return;
    sleep();
    notify();
  }
  const wake = () => { if (!timer) timer = setInterval(watch, 500); };
  const sleep = () => { if (!subs.size && !sys.on) { clearInterval(timer); timer = 0; } };

  function sendSys(canvas) {
    if (!sys.on || sys.busy) return;
    sys.busy = true;
    const data = canvas.getContext('2d').getImageData(0, 0, W, H).data;
    window.dd.cam.frame(data).then((wanted) => {
      if (!sys.on) return;
      if (sys.wanted !== !!wanted) { sys.wanted = !!wanted; setMic(sys.wanted); notify(); }
    }).catch((e) => { sys.error = String(e && e.message || e).replace(/^.*Error: /, ''); setSys(false); })
      .finally(() => { sys.busy = false; });
  }

  // mic hanya dibuka selagi kamera dibaca aplikasi lain, untuk gerak mulut (tidak direkam/dikirim)
  async function setMic(want) {
    if (!want) {
      const m = sys.mic; sys.mic = null; sys.micLevel = 0;
      if (m) { clearInterval(m.timer); m.stream.getTracks().forEach((t) => t.stop()); m.ac.close(); }
      return;
    }
    if (sys.mic || !window.AudioContext || !navigator.mediaDevices) return;
    const m = (sys.mic = { stream: null, ac: null, timer: 0 });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (sys.mic !== m) { stream.getTracks().forEach((t) => t.stop()); return; }
      m.stream = stream; m.ac = new AudioContext();
      const an = m.ac.createAnalyser(), buf = new Float32Array(512);
      an.fftSize = 512; m.ac.createMediaStreamSource(stream).connect(an);
      m.timer = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        const rms = Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length);
        sys.micLevel = Math.max(0, Math.min(1, (rms - 0.01) * 9));
      }, 60);
    } catch { if (sys.mic === m) sys.mic = null; }
  }

  async function setSys(v) {
    v = !!v;
    if (v === sys.on) return;
    if (v) sys.error = '';
    sys.on = v; sys.wanted = false;
    if (v) wake(); else { setMic(false); sleep(); }
    notify();
    await window.dd.cam.on(v);
  }
  function prune(now) { subs.forEach((s, wv) => { if (now - s.seen > TTL || !wv.isConnected) drop(wv); }); }

  function publish(canvas) {
    lastFrame = performance.now();
    if (sys.preview) sys.preview(canvas);
    sendSys(canvas);
    if (encoding || !subs.size) return;
    encoding = true;
    canvas.toBlob(async (blob) => {
      try {
        if (!blob) return;
        const buf = await blob.arrayBuffer();
        subs.forEach((_s, wv) => send(wv, { t: 'frame', buf }));
      } finally { encoding = false; }
    }, 'image/jpeg', 0.82);
  }

  // ruangan sedang tidak digambar (tampilan biasa / membaca buku): kirim kartu jeda, jangan biarkan beku
  function watch() {
    const now = performance.now();
    prune(now);
    if (!(subs.size || sys.on) || now - lastFrame < 1500) return;
    if (!idle) {
      idle = document.createElement('canvas'); idle.width = W; idle.height = H;
      const g = idle.getContext('2d');
      g.fillStyle = '#111424'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#e6e8ee'; g.font = '600 26px Segoe UI, sans-serif'; g.textAlign = 'center';
      g.fillText('Kamera game dijeda', W / 2, H / 2);
    }
    const keep = lastFrame;
    publish(idle);
    lastFrame = keep;
  }

  function subscribe(wv) {
    let s = subs.get(wv);
    if (s) { s.seen = performance.now(); return s; }
    subs.set(wv, (s = { seen: performance.now(), level: 0 }));
    wake();
    notify();
    return s;
  }

  function handle(wv, m) {
    if (!m) return;
    if (m.t === 'req') {
      if (on && m.start) subscribe(wv);
      send(wv, { t: 'ans', id: m.id, on });
    } else if (m.t === 'live') {
      // denyut hanya dikirim selama halaman memegang track kamera game
      subscribe(wv).level = Math.max(0, Math.min(1, +m.level || 0));
    } else if (m.t === 'stop') drop(wv);
  }

  function attach(wv) {
    wv.addEventListener('ipc-message', (e) => { if (e.channel === 'vcam') handle(wv, e.args[0]); });
    wv.addEventListener('did-start-navigation', (e) => { if (e.isMainFrame && !e.isInPlace) drop(wv); });
    wv.addEventListener('destroyed', () => drop(wv));
  }

  const setOn = (v) => {
    on = !!v;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* abaikan */ }
    if (window.dd && window.dd.vcam) window.dd.vcam(on);
    notify();
  };
  if (window.dd && window.dd.vcam) window.dd.vcam(on);

  window.DDVcam = {
    W, H, attach, handle, publish, setOn, drop, setSys,
    get on() { return on; },
    get live() { return subs.size > 0 || sys.on; },
    get sys() { return { on: sys.on, wanted: sys.wanted, error: sys.error }; },
    // pratinjau di aplikasi Kamera Game
    setPreview(f) { sys.preview = f; },
    // volume mic (dari halaman meeting atau mic sendiri), untuk gerak mulut
    get level() { let v = sys.micLevel; subs.forEach((s) => { v = Math.max(v, s.level); }); return v; },
    // true bila sudah waktunya merender frame berikutnya
    due(now) {
      if (!subs.size && !sys.on && !sys.preview) return false;
      // kamera sistem belum dibaca siapa pun: cukup denyut pelan supaya hemat GPU
      const fps = subs.size || sys.wanted || sys.preview ? FPS : 5;
      if (now - lastShot < 1000 / fps - 2) return false;
      lastShot = now; return true;
    },
    onChange(f) { listeners.push(f); },
  };
})();

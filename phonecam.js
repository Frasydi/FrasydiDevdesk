/* Kamera HP: merekam karakter (kamera depan) atau pandangan karakter (kamera belakang) jadi video bersuara mic. */
(() => {
  const W = 1080, H = 1920;
  const TYPES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const pickType = (supported) => TYPES.find(supported) || '';
  const fmtTime = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // who: {x,z,y,eye,yaw,pitch}; room: batas ruangan agar kamera tidak menembus dinding, atau null di luar
  function cameraPose(front, who, room) {
    const fx = -Math.sin(who.yaw), fz = -Math.cos(who.yaw), head = who.y + who.eye;
    if (!front) {
      const x = who.x + fx * 0.25, z = who.z + fz * 0.25, c = Math.cos(who.pitch);
      return { fov: 72, pos: [x, head, z], target: [x + fx * c, head + Math.sin(who.pitch), z + fz * c] };
    }
    let x = who.x + fx * 1.5, z = who.z + fz * 1.5;
    if (room) { x = clamp(x, room.x0 + 0.15, room.x1 - 0.15); z = clamp(z, room.z0 + 0.15, room.z1 - 0.15); }
    return { fov: 60, pos: [x, head + 0.05, z], target: [who.x, head - 0.35, who.z] };
  }

  // pose badan saat memegang HP: live = kamera tampil/merekam, open = HP terbuka
  const holdMode = (open, live, front) => (live ? (front ? 'selfie' : 'rear') : open ? 'chat' : '');
  // arms = [x, z] tiap lengan (null = biarkan); tilt = rebah layar ke belakang
  const HOLD = {
    chat: { arms: [null, [1.0, -0.3]], tilt: 0.6 },
    selfie: { arms: [null, [1.7, 0.25]], tilt: 0 },
    rear: { arms: [[1.7, 0.5], [1.7, -0.5]], tilt: 0 },
  };
  function phoneProp(T) {
    const g = new T.Group();
    const add = (geo, m, z) => { const o = new T.Mesh(geo, m); o.position.z = z; g.add(o); return o; };
    add(new T.BoxGeometry(0.09, 0.17, 0.016), new T.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.6 }), 0);
    add(new T.PlaneGeometry(0.078, 0.152), new T.MeshBasicMaterial({ color: 0x7dd3fc }), 0.009);
    add(new T.SphereGeometry(0.012, 8, 6), new T.MeshStandardMaterial({ color: 0x05070d, roughness: 0.2 }), -0.009).position.set(0.025, 0.06, -0.009);
    return g;
  }
  // remote mobil RC: gagang dua tangan, dua tuas, dan antena
  function remoteProp(T) {
    const g = new T.Group();
    const add = (geo, color, x, y, z) => { const o = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.4 })); o.position.set(x, y, z); g.add(o); return o; };
    add(new T.BoxGeometry(0.22, 0.05, 0.11), 0x1f2937, 0, 0, 0);
    for (const x of [-0.055, 0.055]) {
      add(new T.CylinderGeometry(0.007, 0.007, 0.04, 8), 0x9ca3af, x, 0.045, 0);
      add(new T.SphereGeometry(0.016, 10, 8), 0xef4444, x, 0.067, 0);
    }
    add(new T.CylinderGeometry(0.004, 0.004, 0.2, 6), 0xcbd5e1, 0.08, 0.11, -0.04);
    add(new T.SphereGeometry(0.009, 8, 6), 0x38bdf8, 0.08, 0.215, -0.04);
    return g;
  }
  function holdRemote(T, store, parts) {
    const [left, right] = parts.arms, body = right.parent, prop = store.rc || (store.rc = remoteProp(T));
    if (prop.parent !== body) body.add(prop);
    [left, right].forEach((a, i) => { a.rotation.x = 1.0; a.rotation.z = (i ? -1 : 1) * 0.28; });
    prop.visible = true;
    // di tengah badan, setinggi kedua genggaman
    prop.position.set(0, -0.39, 0).applyEuler(right.rotation).add(right.position).setX(0);
    parts.head.rotation.x = Math.min(parts.head.rotation.x, -0.12);
  }
  // dipanggil sesudah pose dasar; store = body.userData tempat HP disimpan
  function holdPhone(T, store, parts, mode) {
    if (mode === 'rc') { if (store.phone) store.phone.visible = false; holdRemote(T, store, parts); return; }
    if (store.rc) store.rc.visible = false;
    const pose = HOLD[mode];
    if (!pose) { if (store.phone) store.phone.visible = false; return; }
    const hand = parts.arms[1], ph = store.phone || (store.phone = phoneProp(T));
    if (ph.parent !== hand) hand.add(ph); // avatar yang dibangun ulang punya lengan baru
    pose.arms.forEach((a, i) => { if (a) { parts.arms[i].rotation.x = a[0]; parts.arms[i].rotation.z = a[1]; } });
    const th = pose.arms[1][0];
    ph.visible = true;
    // HP tegak di atas genggaman, apa pun sudut lengannya
    ph.position.set(0, -0.39 + 0.09 * Math.cos(th), -0.09 * Math.sin(th));
    ph.rotation.x = -th - pose.tilt;
    if (mode === 'chat') parts.head.rotation.x = Math.min(parts.head.rotation.x, -0.3);
  }

  // mencampur suara TV ke rekaman; dipanggil berulang dengan { stream, gain } atau null
  function tvMixer(ctx, dest) {
    const gain = ctx.createGain(); gain.connect(dest);
    let input = null, node = null;
    return (tv) => {
      const s = tv && tv.stream.getAudioTracks().length ? tv.stream : null;
      if (s !== input) {
        if (node) node.disconnect();
        input = s; node = s && ctx.createMediaStreamSource(s);
        if (node) node.connect(gain);
      }
      gain.gain.value = s ? clamp(tv.gain, 0, 1) : 0;
    };
  }

  // o: { canSwitch() -> boolean, note(text), onRecord() saat mulai/stop, tvAudio()/playAudio() -> { stream, gain } | null }
  function create(o) {
    const el = document.createElement('div'); el.id = 'phonecam';
    const view = document.createElement('canvas'); view.width = W; view.height = H;
    const g = view.getContext('2d');
    const chip = document.createElement('div'); chip.id = 'recchip';
    const label = document.createElement('span');
    const button = (parent, fn) => { const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => { b.blur(); fn(); }); parent.append(b); return b; };
    const row = document.createElement('div'); row.className = 'pc-row';
    let front = true, rec = null, mic = null, audio = null, analyser = null, samples = null, mix = null, mixPlay = null, started = 0, last = 0, busy = false, timer = 0;
    const mixTv = () => { if (mix) { mix((o.tvAudio && o.tvAudio()) || null); mixPlay((o.playAudio && o.playAudio()) || null); } };

    const flipBtn = button(row, flip), recBtn = button(row, toggle);
    const hint = document.createElement('small'); hint.textContent = 'Tutup HP (F) untuk bergerak sambil merekam · R: ganti kamera';
    el.append(view, row, hint);
    chip.append(label); const chipFlip = button(chip, flip), chipStop = button(chip, stop);
    chipFlip.textContent = 'Ganti (R)'; chipStop.textContent = 'Stop';
    document.body.append(chip);

    function sync() {
      flipBtn.textContent = front ? 'Kamera depan' : 'Kamera belakang';
      recBtn.textContent = rec ? 'Stop ' + fmtTime(performance.now() - started) : 'Rekam';
      recBtn.classList.toggle('on', !!rec);
      label.textContent = '● REC ' + fmtTime(performance.now() - started) + ' · ' + (front ? 'depan' : 'belakang');
      chip.classList.toggle('on', !!rec);
    }
    function flip() { front = !front; last = 0; sync(); }

    function release() {
      if (mic) mic.getTracks().forEach((t) => t.stop());
      if (audio) audio.close().catch(() => {});
      mic = audio = analyser = mix = null;
    }
    async function save(chunks, type) {
      if (!chunks.length) return;
      const mp4 = type.startsWith('video/mp4'), name = 'devdesk-' + new Date().toISOString().slice(0, 19).replace(/\D/g, '') + (mp4 ? '.mp4' : '.webm');
      let blob = new Blob(chunks, { type });
      if (mp4) {
        try { blob = new Blob([window.DDMp4.defragment(new Uint8Array(await blob.arrayBuffer()))], { type }); }
        catch (e) { console.warn('Video disimpan tanpa perbaikan durasi:', e); }
      }
      const a = document.createElement('a'), url = URL.createObjectURL(blob);
      a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    async function start() {
      if (rec || busy) return;
      busy = true;
      try {
        // MediaRecorder hanya menerima satu trek audio: mic dan TV dicampur di sini
        audio = new AudioContext();
        const dest = audio.createMediaStreamDestination();
        mix = tvMixer(audio, dest);
        mixPlay = tvMixer(audio, dest);
        try {
          mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
          const src = audio.createMediaStreamSource(mic);
          analyser = audio.createAnalyser(); analyser.fftSize = 256; samples = new Uint8Array(analyser.fftSize);
          src.connect(analyser); src.connect(dest);
        } catch (e) { o.note('Mikrofon tidak bisa dipakai: merekam tanpa suara mic'); }
        audio.resume().catch(() => {});
        mixTv();
        const stream = view.captureStream(30);
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        const type = pickType((t) => MediaRecorder.isTypeSupported(t)), chunks = [];
        const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 12e6 });
        r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        r.onstop = () => { stream.getVideoTracks().forEach((t) => t.stop()); save(chunks, r.mimeType || type || 'video/webm'); };
        r.start(1000); rec = r; started = performance.now(); timer = setInterval(sync, 500);
        if (o.onRecord) o.onRecord();
      } catch (e) { release(); o.note('Gagal merekam: ' + e.message); }
      busy = false; sync();
    }
    function stop() {
      if (!rec) return;
      const r = rec; rec = null; clearInterval(timer);
      if (r.state !== 'inactive') r.stop();
      release(); sync();
      if (o.onRecord) o.onRecord();
    }
    function toggle() { if (rec) stop(); else start(); }

    addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() !== 'r' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
      if ((rec || el.offsetParent) && o.canSwitch()) flip();
    });
    sync();

    return {
      el, stop,
      get front() { return front; },
      get recording() { return !!rec; },
      // perlu frame baru? hanya saat merekam atau layar kamera di HP terlihat, ±30 fps
      get live() { return !!rec || !!el.offsetParent; },
      due(now) { if (!this.live || now - last < 32) return false; last = now; return true; },
      // volume mic 0..1 untuk gerak mulut karakter
      level() {
        if (!analyser) return 0;
        analyser.getByteTimeDomainData(samples);
        let sum = 0; for (const v of samples) sum += ((v - 128) / 128) ** 2;
        return Math.min(1, Math.sqrt(sum / samples.length) * 6);
      },
      frame(source, sx, sy, sw, sh) { g.drawImage(source, sx, sy, sw, sh, 0, 0, W, H); mixTv(); },
    };
  }

  const api = { W, H, TYPES, pickType, fmtTime, cameraPose, holdMode, holdPhone, tvMixer, create };
  if (typeof window !== 'undefined') window.DDPhoneCam = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

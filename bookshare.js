/* Rak buku tuan rumah bisa dibaca tamu. Daftar & isi PDF dikirim langsung antar komputer
   (WebRTC data channel); relay `rtc` server hanya dipakai untuk signaling. */
(() => {
  const PART = 16000, MAXB = 300 * 1048576;

  // satu kiriman = kepala JSON berisi ukuran, lalu potongan biner
  function receiver(done, progress) {
    let cur = null;
    return (data) => {
      if (typeof data === 'string') {
        let head; try { head = JSON.parse(data); } catch { return; }
        cur = null;
        if (!(head.size <= MAXB)) return;
        if (head.size > 0) cur = { head, parts: [], got: 0 }; else done(head, []);
        return;
      }
      if (!cur) return;
      cur.parts.push(data); cur.got += data.byteLength;
      const { head, parts, got } = cur;
      if (progress) progress(head, got / head.size);
      if (got >= head.size) { cur = null; done(head, parts); }
    };
  }

  const drained = (dc) => new Promise((res) => {
    if (dc.bufferedAmount < 1 << 20) return res();
    dc.bufferedAmountLowThreshold = 1 << 18;
    dc.onbufferedamountlow = () => res();
    dc.addEventListener('close', () => res(), { once: true });
  });
  // kiriman diantrekan supaya potongan dua berkas tidak tercampur
  function post(p, head, buf) {
    p.q = p.q.then(async () => {
      p.dc.send(JSON.stringify({ ...head, size: buf ? buf.byteLength : -1 }));
      for (let i = 0; buf && i < buf.byteLength; i += PART) { await drained(p.dc); p.dc.send(buf.slice(i, i + PART)); }
    }).catch(() => {});
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { receiver };
  if (typeof window === 'undefined') return;

  const M = () => window.DDMulti;
  const role = () => { const x = M(), R = x && x.room; return R && R.kind === 'house' && x.status === 'online' ? (R.own ? 'host' : 'guest') : ''; };
  const peers = new Map(); // host: id tamu -> peer; tamu: id tuan rumah -> peer
  let ice = [], me = null, mode = '';

  const signal = (to, data) => M().send({ t: 'rtc', to, kind: 'ice', data: { lib: 1, ...data } });
  function drop(id) {
    const p = peers.get(id); if (!p) return;
    peers.delete(id); p.pc.close(); fail(p);
  }
  const dropAll = () => [...peers.keys()].forEach(drop);
  function peer(id) {
    const pc = new RTCPeerConnection({ iceServers: ice }), p = { pc, dc: null, q: Promise.resolve(), sent: '', wait: [] };
    pc.onicecandidate = (e) => { if (e.candidate) signal(id, { c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && peers.get(id) === p) { M().log('warn', 'Rak buku: koneksi langsung gagal'); drop(id); } };
    peers.set(id, p);
    return p;
  }

  /* ---------- tuan rumah ---------- */
  const thumbs = new Map();
  async function thumb(meta) {
    const key = meta.id + ':' + (meta.cover ? meta.cover.size : 0);
    if (!thumbs.has(key)) {
      const bmp = await createImageBitmap(meta.cover), c = document.createElement('canvas');
      c.height = 384; c.width = Math.max(1, Math.round(384 * meta.aspect));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
      thumbs.set(key, c.toDataURL('image/jpeg', 0.8));
    }
    return thumbs.get(key);
  }
  async function publish() {
    const open = [...peers.values()].filter((p) => p.dc && p.dc.readyState === 'open');
    if (!open.length) return;
    const metas = await window.DDBooks.local.list();
    const key = JSON.stringify(metas.map((m) => [m.id, m.title, m.color, m.shelf, m.pages, m.cover && m.cover.size, m.at]));
    const stale = open.filter((p) => p.sent !== key);
    if (!stale.length) return;
    const books = [];
    for (const m of metas) books.push({ ...m, cover: await thumb(m).catch(() => '') });
    const buf = new TextEncoder().encode(JSON.stringify(books)).buffer;
    stale.forEach((p) => { p.sent = key; post(p, { k: 'list' }, buf); });
  }
  async function serve(p, data) {
    let m; try { m = JSON.parse(data); } catch { return; }
    if (mode !== 'host' || typeof m.get !== 'string') return;
    const blob = await window.DDBooks.local.file(m.get).catch(() => null);
    post(p, { k: 'file', id: m.get }, blob ? await blob.arrayBuffer() : null);
  }
  async function offer(id) {
    const p = peer(id);
    p.dc = p.pc.createDataChannel('books');
    p.dc.onopen = () => publish().catch(() => {});
    p.dc.onmessage = (e) => serve(p, e.data).catch(() => {});
    await p.pc.setLocalDescription(await p.pc.createOffer());
    signal(id, { sdp: p.pc.localDescription });
  }

  /* ---------- tamu ---------- */
  let books = [], status = '';
  const cache = new Map(), pending = new Map();
  const changed = (detail) => dispatchEvent(new CustomEvent('dd:books', { detail }));
  function fail() {
    if (mode !== 'guest') return;
    pending.forEach((w) => w.reject(new Error('Koneksi ke tuan rumah terputus')));
    pending.clear();
  }
  async function received(head, parts) {
    if (head.k === 'list') {
      const list = JSON.parse(await new Blob(parts).text());
      books = await Promise.all(list.map(async (m) => ({ ...m, cover: m.cover ? await (await fetch(m.cover)).blob() : null })));
      status = ''; changed();
      return;
    }
    const w = pending.get(head.id); if (!w) return;
    pending.delete(head.id);
    if (head.size < 0) { w.reject(new Error('Buku sudah tidak ada di rak tuan rumah')); return; }
    const blob = new Blob(parts, { type: 'application/pdf' });
    cache.set(head.id, blob); w.resolve(blob);
  }
  // sumber buku pengganti IndexedDB selama bertamu: hanya bisa dibaca
  const source = {
    remote: true,
    get status() { return status; },
    list: async () => books.slice(),
    put: async () => {},
    file(id, progress) {
      if (cache.has(id)) return Promise.resolve(cache.get(id));
      let w = pending.get(id);
      if (w) { w.progress = progress; return w.promise; }
      const p = [...peers.values()].find((x) => x.dc && x.dc.readyState === 'open');
      if (!p) return Promise.reject(new Error('Belum tersambung ke tuan rumah'));
      w = { progress };
      w.promise = new Promise((resolve, reject) => { w.resolve = resolve; w.reject = reject; });
      pending.set(id, w); p.dc.send(JSON.stringify({ get: id }));
      return w.promise;
    },
  };
  function forget() { books = []; cache.clear(); status = 'Menunggu buku dari tuan rumah…'; }

  /* ---------- signaling & peran ---------- */
  async function signalled(from, d) {
    if (d.sdp && d.sdp.type === 'offer') {
      if (role() !== 'guest') return;
      dropAll();
      const p = peer(from), take = receiver(
        (head, parts) => received(head, parts).catch((e) => M().log('warn', 'Rak buku: ' + e.message)),
        (head, part) => { const w = head.k === 'file' && pending.get(head.id); if (w && w.progress) w.progress(part); },
      );
      p.pc.ondatachannel = (e) => { p.dc = e.channel; p.dc.binaryType = 'arraybuffer'; p.dc.onmessage = (ev) => take(ev.data); p.dc.onclose = () => { if (peers.get(from) === p) drop(from); }; };
      await p.pc.setRemoteDescription(d.sdp);
      p.wait.splice(0).forEach((c) => p.pc.addIceCandidate(c).catch(() => {}));
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      signal(from, { sdp: p.pc.localDescription });
      return;
    }
    const p = peers.get(from); if (!p) return;
    if (d.sdp) {
      await p.pc.setRemoteDescription(d.sdp);
      p.wait.splice(0).forEach((c) => p.pc.addIceCandidate(c).catch(() => {}));
    } else if (d.c) {
      if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.c); else p.wait.push(d.c);
    }
  }

  function tick() {
    const now = role();
    if (now !== mode) {
      dropAll(); mode = now;
      if (window.DDBooks) { forget(); window.DDBooks.setRemote(now === 'guest' ? source : null); }
    }
    if (mode !== 'host' || typeof RTCPeerConnection === 'undefined') return;
    const ids = M().players.map((p) => p.id).filter((id) => id !== me);
    [...peers.keys()].forEach((id) => { if (!ids.includes(id)) drop(id); });
    ids.forEach((id) => { if (!peers.has(id)) offer(id).catch(() => drop(id)); });
    publish().catch(() => {});
  }
  setInterval(tick, 1500);

  // kiriman signaling diproses berurutan: kandidat tidak boleh mendahului offer
  let chain = Promise.resolve();
  window.DDBookShare = {
    rtc(msg) { chain = chain.then(() => signalled(msg.from, msg.data)).catch(() => {}); },
    joined(iceServers, myId) {
      dropAll(); ice = iceServers || []; me = myId;
      if (mode === 'guest') { forget(); changed('source'); }
    },
  };
})();

/* MediaRecorder menulis MP4 terfragmentasi dengan durasi 0, sehingga panjang video terbaca salah.
   Di sini disusun ulang jadi MP4 biasa (tanpa encode ulang). */
(() => {
  const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

  function boxes(d, start = 0, end = d.byteLength) {
    const out = [];
    for (let at = start; at + 8 <= end;) {
      let size = d.getUint32(at), head = 8;
      if (size === 1) { size = Number(d.getBigUint64(at + 8)); head = 16; }
      if (size < head || at + size > end) break; // ekor terpotong diabaikan
      let type = '';
      for (let i = 4; i < 8; i++) type += String.fromCharCode(d.getUint8(at + i));
      out.push({ type, at, body: at + head, end: at + size });
      at += size;
    }
    return out;
  }
  const child = (d, box, type) => box && boxes(d, box.body, box.end).find((b) => b.type === type);
  const dig = (d, box, ...path) => path.reduce((b, type) => child(d, b, type), box);

  function concat(parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
  function box(type, ...parts) {
    const out = concat([new Uint8Array(8), ...parts]);
    new DataView(out.buffer).setUint32(0, out.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    return out;
  }
  // full box berisi deretan angka 32-bit
  function table(type, values, version = 0) {
    const body = new Uint8Array(4 + values.length * 4), v = new DataView(body.buffer);
    body[0] = version;
    values.forEach((n, i) => v.setUint32(4 + i * 4, n >>> 0));
    return box(type, body);
  }
  function runs(list) {
    const out = [];
    for (const n of list) { if (out.length && out[out.length - 1][1] === n) out[out.length - 1][0]++; else out.push([1, n]); }
    return [out.length, ...out.flat()];
  }

  // daftar sampel tiap trek, dikumpulkan dari semua fragmen
  function readTracks(d, top, moov) {
    const tracks = new Map(), chunks = [];
    const mvex = child(d, moov, 'mvex');
    for (const t of boxes(d, moov.body, moov.end).filter((b) => b.type === 'trak')) {
      const tkhd = child(d, t, 'tkhd'), id = d.getUint32(tkhd.body + (d.getUint8(tkhd.body) ? 20 : 12));
      const trex = boxes(d, mvex.body, mvex.end).find((b) => b.type === 'trex' && d.getUint32(b.body + 4) === id);
      tracks.set(id, { id, samples: [], chunks: [], time: 0, defaults: trex ? [12, 16, 20].map((o) => d.getUint32(trex.body + o)) : [0, 0, 0] });
    }
    for (const moof of top.filter((b) => b.type === 'moof')) {
      let next = moof.at;
      for (const traf of boxes(d, moof.body, moof.end).filter((b) => b.type === 'traf')) {
        const tfhd = child(d, traf, 'tfhd'), flags = d.getUint32(tfhd.body) & 0xffffff;
        const track = tracks.get(d.getUint32(tfhd.body + 4));
        let at = tfhd.body + 8, base = flags & 0x20000 ? moof.at : next;
        let [duration, size, sampleFlags] = track.defaults;
        const read = () => { const n = d.getUint32(at); at += 4; return n; };
        if (flags & 0x1) { base = Number(d.getBigUint64(at)); at += 8; }
        if (flags & 0x2) at += 4;
        if (flags & 0x8) duration = read();
        if (flags & 0x10) size = read();
        if (flags & 0x20) sampleFlags = read();

        const tfdt = child(d, traf, 'tfdt');
        if (tfdt) {
          const when = d.getUint8(tfdt.body) ? Number(d.getBigUint64(tfdt.body + 4)) : d.getUint32(tfdt.body + 4);
          const last = track.samples[track.samples.length - 1];
          // celah antar fragmen diserap sampel sebelumnya supaya suara dan gambar tetap sinkron
          if (last && when > track.time - last.duration) { last.duration += when - track.time; track.time = when; }
        }

        next = base;
        for (const trun of boxes(d, traf.body, traf.end).filter((b) => b.type === 'trun')) {
          const f = d.getUint32(trun.body) & 0xffffff, count = d.getUint32(trun.body + 4);
          at = trun.body + 8;
          let offset = f & 0x1 ? base + (read() | 0) : next;
          const first = f & 0x4 ? read() : null;
          const chunk = { at: offset, bytes: 0, count };
          for (let i = 0; i < count; i++) {
            const s = { duration: f & 0x100 ? read() : duration, size: f & 0x200 ? read() : size };
            const fl = f & 0x400 ? read() : i === 0 && first !== null ? first : sampleFlags;
            s.sync = !(fl & 0x10000);
            s.shift = f & 0x800 ? read() | 0 : 0;
            track.samples.push(s); track.time += s.duration;
            chunk.bytes += s.size; offset += s.size;
          }
          next = offset;
          if (chunk.at + chunk.bytes > d.byteLength) throw new Error('fragmen terpotong');
          track.chunks.push(chunk); chunks.push(chunk);
        }
      }
    }
    return { tracks, chunks: chunks.sort((a, b) => a.at - b.at) };
  }

  function sampleTables(stsd, track) {
    const s = track.samples, sync = [];
    s.forEach((x, i) => { if (x.sync) sync.push(i + 1); });
    const out = [stsd, table('stts', runs(s.map((x) => x.duration)))];
    if (s.some((x) => x.shift)) out.push(table('ctts', runs(s.map((x) => x.shift)), 1));
    if (sync.length < s.length) out.push(table('stss', [sync.length, ...sync]));
    out.push(
      table('stsc', [track.chunks.length, ...track.chunks.flatMap((c, i) => [i + 1, c.count, 1])]),
      table('stsz', [0, s.length, ...s.map((x) => x.size)]),
      table('stco', [track.chunks.length, ...track.chunks.map((c) => c.to)]),
    );
    return box('stbl', ...out);
  }

  // salin mvhd/tkhd/mdhd dengan durasi yang benar
  function withDuration(bytes, b, offsets, duration) {
    const out = bytes.slice(b.at, b.end), v = new DataView(out.buffer), body = b.body - b.at;
    const long = out[body] === 1, at = body + offsets[long ? 1 : 0];
    if (long) v.setBigUint64(at, BigInt(duration)); else v.setUint32(at, duration);
    return out;
  }

  // mengembalikan input apa adanya kalau bukan MP4 terfragmentasi
  function defragment(bytes) {
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const top = boxes(d), moov = top.find((b) => b.type === 'moov'), ftyp = top.find((b) => b.type === 'ftyp');
    if (!ftyp || !child(d, moov, 'mvex') || !top.some((b) => b.type === 'moof')) return bytes;
    const { tracks, chunks } = readTracks(d, top, moov);

    const mvhd = child(d, moov, 'mvhd'), scale = d.getUint32(mvhd.body + (d.getUint8(mvhd.body) ? 20 : 12));
    const timeScale = (trak) => { const m = dig(d, trak, 'mdia', 'mdhd'); return d.getUint32(m.body + (d.getUint8(m.body) ? 20 : 12)); };
    const trackOf = (trak) => { const h = child(d, trak, 'tkhd'); return tracks.get(d.getUint32(h.body + (d.getUint8(h.body) ? 20 : 12))); };
    const inMovie = (trak) => Math.round((trackOf(trak).time / timeScale(trak)) * scale);
    const total = Math.max(0, ...boxes(d, moov.body, moov.end).filter((b) => b.type === 'trak').map(inMovie));

    function rebuild(b, trak) {
      if (b.type === 'trak') trak = b;
      if (b.type === 'mvhd') return withDuration(bytes, b, [16, 24], total);
      if (b.type === 'tkhd') return withDuration(bytes, b, [20, 28], inMovie(trak));
      if (b.type === 'mdhd') return withDuration(bytes, b, [16, 24], trackOf(trak).time);
      if (b.type === 'stbl') { const stsd = child(d, b, 'stsd'); return sampleTables(bytes.subarray(stsd.at, stsd.end), trackOf(trak)); }
      if (!CONTAINERS.has(b.type)) return bytes.subarray(b.at, b.end);
      return box(b.type, ...boxes(d, b.body, b.end).filter((c) => c.type !== 'mvex').map((c) => rebuild(c, trak)));
    }

    const head = bytes.subarray(ftyp.at, ftyp.end);
    chunks.forEach((c) => { c.to = 0; });
    // ukuran moov tidak bergantung pada nilai offset: hitung dulu, lalu isi offset yang benar
    let to = head.length + rebuild(moov).length + 8;
    for (const c of chunks) { c.to = to; to += c.bytes; }
    const mdat = new Uint8Array(8);
    new DataView(mdat.buffer).setUint32(0, 8 + chunks.reduce((n, c) => n + c.bytes, 0));
    mdat.set([109, 100, 97, 116], 4);
    return concat([head, rebuild(moov), mdat, ...chunks.map((c) => bytes.subarray(c.at, c.at + c.bytes))]);
  }

  const api = { boxes, defragment };
  if (typeof window !== 'undefined') window.DDMp4 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

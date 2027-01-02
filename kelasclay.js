/* Tanah liat untuk Kelas: bola yang bisa dipahat. Bentuknya hanya sebuah faktor radius per titik (bola UV berjaring tetap), disimpan
   sebagai satu string pendek (1 huruf per titik) supaya muat di dalam skrip. Modul ini murni (tanpa DOM) sehingga bisa diuji di node. */
(() => {
  const W = 32, H = 20;
  const N = 2 + W * (H - 1);
  const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const ZERO = 20, STEP = 0.04, MIN = 0.2, MAX = 2.7;

  // arah satuan tiap titik: 0 = kutub atas, lalu cincin demi cincin, N-1 = kutub bawah
  const dirs = new Float32Array(N * 3);
  (() => {
    dirs.set([0, 1, 0], 0);
    for (let r = 1; r < H; r++) {
      const th = (Math.PI * r) / H, y = Math.cos(th), s = Math.sin(th);
      for (let c = 0; c < W; c++) { const ph = (2 * Math.PI * c) / W, i = 1 + (r - 1) * W + c; dirs.set([Math.cos(ph) * s, y, Math.sin(ph) * s], i * 3); }
    }
    dirs.set([0, -1, 0], (N - 1) * 3);
  })();
  const index = [];
  (() => {
    const ring = (r, c) => 1 + (r - 1) * W + (c % W);
    for (let c = 0; c < W; c++) index.push(0, ring(1, c + 1), ring(1, c));
    for (let r = 1; r < H - 1; r++) for (let c = 0; c < W; c++) { const a = ring(r, c), b = ring(r, c + 1), d = ring(r + 1, c), e = ring(r + 1, c + 1); index.push(a, b, d, b, e, d); }
    for (let c = 0; c < W; c++) index.push(N - 1, ring(H - 1, c), ring(H - 1, c + 1));
  })();
  const nbr = Array.from({ length: N }, () => new Set());
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { const a = index[t + k], b = index[t + ((k + 1) % 3)]; nbr[a].add(b); nbr[b].add(a); }
  const neighbors = nbr.map((s) => [...s]);

  const flat = () => new Float32Array(N).fill(1);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const valid = (s) => typeof s === 'string' && s.length <= N && /^[A-Za-z0-9_-]*$/.test(s);
  function decode(s) {
    const f = flat();
    if (!valid(s)) return f;
    for (let i = 0; i < s.length; i++) { const k = ALPHA.indexOf(s[i]); f[i] = clamp(1 + (k - ZERO) * STEP, MIN, MAX); }
    return f;
  }
  function encode(f) {
    let s = '';
    for (let i = 0; i < N; i++) s += ALPHA[clamp(Math.round((f[i] - 1) / STEP) + ZERO, 0, ALPHA.length - 1)];
    return s.replace(new RegExp(ALPHA[ZERO] + '+$'), '');
  }
  // isi posisi geometri dari faktor radius
  function fill(geo, radius, f) {
    // geometri yang dilukis adalah salinan ber-UV: pahat mesh dasarnya lalu salin
    if (geo.userData && geo.userData.base) { fill(geo.userData.base, radius, f); window.DDKelasPaint.sync(geo); return; }
    const pos = geo.attributes.position.array;
    for (let i = 0; i < N; i++) { const k = radius * f[i]; pos[i * 3] = dirs[i * 3] * k; pos[i * 3 + 1] = dirs[i * 3 + 1] * k; pos[i * 3 + 2] = dirs[i * 3 + 2] * k; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
  }
  function geometry(T, radius, f) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setIndex(index.slice());
    fill(geo, radius, f || flat());
    return geo;
  }

  const brushes = ['tarik', 'tekan', 'haluskan', 'ratakan'];
  /* Satu cap kuas. dir = arah satuan titik sentuh (ruang lokal), size = jari-jari kuas pada bola satuan, strength 0..1, dt = skala waktu.
     tarik/tekan: geser radial mengikuti kurva lembut; haluskan: dekatkan ke rata-rata tetangga; ratakan: dekatkan ke rata-rata area kuas. */
  function stroke(f, dir, brush, size, strength, mirror) {
    const hits = mirror ? [dir, [-dir[0], dir[1], dir[2]]] : [dir];
    hits.forEach((h) => {
      const w = new Float32Array(N); let sum = 0, cnt = 0;
      for (let i = 0; i < N; i++) {
        const dx = dirs[i * 3] - h[0], dy = dirs[i * 3 + 1] - h[1], dz = dirs[i * 3 + 2] - h[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < size) { const t = 1 - d / size; w[i] = t * t * (3 - 2 * t); sum += f[i] * w[i]; cnt += w[i]; }
      }
      if (!cnt) return;
      const avg = sum / cnt, g = new Float32Array(f);
      for (let i = 0; i < N; i++) {
        if (!w[i]) continue;
        if (brush === 'tarik') g[i] = f[i] + 0.09 * strength * w[i];
        else if (brush === 'tekan') g[i] = f[i] - 0.09 * strength * w[i];
        else if (brush === 'ratakan') g[i] = f[i] + (avg - f[i]) * Math.min(1, 0.5 * strength * w[i]);
        else { let m = 0; const nb = neighbors[i]; for (let k = 0; k < nb.length; k++) m += f[nb[k]]; g[i] = f[i] + (m / nb.length - f[i]) * Math.min(1, 0.8 * strength * w[i]); }
        g[i] = clamp(g[i], MIN, MAX);
      }
      f.set(g);
    });
  }

  const api = { N, W, H, dirs, index, neighbors, ALPHA, brushes, valid, decode, encode, fill, geometry, stroke };
  if (typeof window !== 'undefined') window.DDKelasClay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

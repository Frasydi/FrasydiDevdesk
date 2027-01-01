/* Waktu sholat (dihitung sendiri, tanpa internet), azan otomatis, papan jadwal di dinding, dan pengaturannya di HP. */
(() => {
  const NAMES = { subuh: 'Subuh', terbit: 'Terbit', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib', isya: 'Isya' };
  const PRAYERS = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
  // sudut matahari di bawah ufuk untuk Subuh dan Isya; isyaMin = menit setelah Maghrib
  const METHODS = {
    kemenag: { name: 'Kemenag RI', fajr: 20, isha: 18 },
    jakim: { name: 'JAKIM / Singapura', fajr: 20, isha: 18 },
    mwl: { name: 'Muslim World League', fajr: 18, isha: 17 },
    isna: { name: 'ISNA', fajr: 15, isha: 15 },
    makkah: { name: 'Umm al-Qura', fajr: 18.5, isyaMin: 90 },
  };
  const CITIES = [
    ['Banda Aceh', 5.5483, 95.3238], ['Medan', 3.5952, 98.6722], ['Padang', -0.9471, 100.4172], ['Pekanbaru', 0.5071, 101.4478], ['Batam', 1.1301, 104.0529],
    ['Palembang', -2.9761, 104.7754], ['Jakarta', -6.2088, 106.8456], ['Bandung', -6.9175, 107.6191], ['Semarang', -6.9667, 110.4167], ['Yogyakarta', -7.7956, 110.3695],
    ['Surabaya', -7.2575, 112.7521], ['Pontianak', -0.0263, 109.3425], ['Banjarmasin', -3.3186, 114.5944], ['Balikpapan', -1.2379, 116.8529], ['Samarinda', -0.4948, 117.1436],
    ['Denpasar', -8.6705, 115.2126], ['Mataram', -8.5833, 116.1167], ['Kupang', -10.1772, 123.607], ['Makassar', -5.1477, 119.4327], ['Palu', -0.8917, 119.8707],
    ['Kendari', -3.9985, 122.5129], ['Manado', 1.4748, 124.8421], ['Ambon', -3.6954, 128.1814], ['Jayapura', -2.5916, 140.669],
    ['Kuala Lumpur', 3.139, 101.6869], ['Singapura', 1.3521, 103.8198], ['Makkah', 21.4225, 39.8262],
  ];

  const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
  const fix = (v, m) => ((v % m) + m) % m;
  const sin = (d) => Math.sin(rad(d)), cos = (d) => Math.cos(rad(d)), tan = (d) => Math.tan(rad(d));

  // deklinasi matahari dan persamaan waktu
  function sun(jd) {
    const d = jd - 2451545, g = fix(357.529 + 0.98560028 * d, 360), q = fix(280.459 + 0.98564736 * d, 360);
    const l = fix(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360), e = 23.439 - 0.00000036 * d;
    const ra = fix(deg(Math.atan2(cos(e) * sin(l), cos(l))) / 15, 24);
    return { decl: deg(Math.asin(sin(e) * sin(l))), eqt: q / 15 - ra };
  }

  // date: hari yang dihitung (tanggal lokal perangkat). Hasil: Date untuk tiap waktu.
  function times(date, lat, lon, method = 'kemenag', ihtiyat = 2) {
    const m = METHODS[method] || METHODS.kemenag;
    const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const jd = day / 864e5 + 2440587.5 - lon / 360;
    const noon = (t) => fix(12 - sun(jd + t / 24).eqt, 24);
    const atAngle = (angle, t, before) => {
      const { decl } = sun(jd + t / 24);
      const x = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
      const h = deg(Math.acos(Math.max(-1, Math.min(1, x)))) / 15;
      return noon(t) + (before ? -h : h);
    };
    const asrAngle = -deg(Math.atan(1 / (1 + tan(Math.abs(lat - sun(jd + 13 / 24).decl)))));
    const maghrib = atAngle(0.833, 18, false);
    const hours = {
      subuh: atAngle(m.fajr, 5, true), terbit: atAngle(0.833, 6, true), dzuhur: noon(12), ashar: atAngle(asrAngle, 13, false),
      maghrib, isya: m.isyaMin ? maghrib + m.isyaMin / 60 : atAngle(m.isha, 18, false),
    };
    const out = {};
    Object.entries(hours).forEach(([k, h]) => {
      const add = k === 'terbit' ? -ihtiyat : ihtiyat;
      out[k] = new Date(Math.round((day + (h - lon / 15) * 36e5 + add * 6e4) / 6e4) * 6e4);
    });
    return out;
  }

  const dayKey = (d) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  // waktu sholat yang baru saja masuk (maks. 2 menit lalu) dan belum dikumandangkan
  function due(list, now, done) {
    return PRAYERS.find((k) => { const late = now - list[k]; return late >= 0 && late < 12e4 && done !== dayKey(list[k]) + ':' + k; }) || null;
  }
  function next(cfg, now = new Date()) {
    for (let add = 0; add < 2; add++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
      const list = times(d, cfg.lat, cfg.lon, cfg.method, cfg.ihtiyat);
      const k = PRAYERS.find((n) => list[n] > now);
      if (k) return { id: k, at: list[k] };
    }
    return null;
  }
  const hhmm = (d) => String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0');

  // kota bawaan menurut zona waktu perangkat (WIB, WITA, WIT)
  function defaultCity(offsetMin) {
    const name = offsetMin === -480 ? 'Makassar' : offsetMin === -540 ? 'Jayapura' : 'Jakarta';
    return CITIES.find((c) => c[0] === name);
  }
  function resolve(saved, offsetMin) {
    const s = saved || {}, c = defaultCity(offsetMin);
    const num = (v, lo, hi, d) => (typeof v === 'number' && v >= lo && v <= hi ? v : d);
    return {
      city: typeof s.city === 'string' ? s.city : c[0], lat: num(s.lat, -65, 65, c[1]), lon: num(s.lon, -180, 180, c[2]),
      method: METHODS[s.method] ? s.method : 'kemenag', ihtiyat: num(s.ihtiyat, 0, 10, 2), volume: num(s.volume, 0, 1, 0.8),
      azan: s.azan !== false, off: Array.isArray(s.off) ? s.off.filter((k) => PRAYERS.includes(k)) : [],
    };
  }

  const api = { NAMES, PRAYERS, METHODS, CITIES, times, due, next, resolve, dayKey, hhmm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;

  /* ---------- keadaan & suara ---------- */
  const KEY = 'dd-sholat', DONE = 'dd-sholat-done';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
  let cfg = resolve(read(), new Date().getTimezoneOffset()), version = 0;
  const subs = new Set();
  function set(patch) {
    cfg = resolve({ ...cfg, ...patch }, new Date().getTimezoneOffset()); version++;
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* abaikan */ }
    if (audio) audio.volume = cfg.volume;
    subs.forEach((f) => f());
  }
  const setCity = (name) => { const c = CITIES.find((x) => x[0] === name); if (c) set({ city: c[0], lat: c[1], lon: c[2] }); };

  // rekaman azan pilihan pengguna disimpan di IndexedDB
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('devdesk-azan', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  async function file(mode, fn) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction('files', mode), r = fn(tx.objectStore('files'));
      tx.oncomplete = () => { db.close(); res(r.result); }; tx.onerror = () => { db.close(); rej(tx.error); };
    });
  }

  let audio = null, url = '', banner = null, playN = 0;
  function stop() {
    playN++;
    if (audio) { audio.pause(); audio = null; }
    if (url) { URL.revokeObjectURL(url); url = ''; }
    if (banner) { banner.remove(); banner = null; }
    version++; subs.forEach((f) => f());
  }
  function showBanner(title, retry) {
    if (banner) banner.remove();
    banner = document.createElement('div'); banner.className = 'azan-banner'; banner.setAttribute('role', 'alert');
    const b = document.createElement('b'); b.textContent = title;
    const s = document.createElement('span'); s.textContent = cfg.city + ' · ' + hhmm(new Date());
    const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Matikan'; btn.onclick = stop;
    banner.append(b, s, btn);
    if (retry) { const p = document.createElement('button'); p.type = 'button'; p.textContent = 'Putar azan'; p.onclick = () => { p.remove(); audio && audio.play(); }; banner.append(p); }
    document.body.append(banner);
  }
  async function play(id) {
    stop();
    const me = ++playN;
    let blob = null;
    try { blob = (id === 'subuh' && await file('readonly', (s) => s.get('subuh'))) || await file('readonly', (s) => s.get('azan')); } catch (e) { /* pakai rekaman bawaan */ }
    if (me !== playN) return;
    if (blob) url = URL.createObjectURL(blob);
    audio = new Audio(url || 'sounds/azan.mp3'); audio.volume = cfg.volume;
    const title = id ? 'Waktunya sholat ' + NAMES[id] : 'Tes azan';
    audio.onended = stop;
    showBanner(title);
    version++; subs.forEach((f) => f());
    audio.play().catch(() => { if (me === playN) showBanner(title, true); });
  }

  function check() {
    const now = new Date();
    let done = ''; try { done = localStorage.getItem(DONE) || ''; } catch (e) { /* abaikan */ }
    const list = times(now, cfg.lat, cfg.lon, cfg.method, cfg.ihtiyat), id = due(list, now, done);
    if (!id) return;
    try { localStorage.setItem(DONE, dayKey(list[id]) + ':' + id); } catch (e) { /* abaikan */ }
    if (cfg.azan && !cfg.off.includes(id)) play(id);
  }
  setInterval(check, 5000);

  /* ---------- papan jadwal di dinding ---------- */
  function drawBoard(g, w, h, now) {
    const list = times(now, cfg.lat, cfg.lon, cfg.method, cfg.ihtiyat), up = next(cfg, now);
    g.fillStyle = '#06281f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d4af37'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = '#f5d77a'; g.font = '700 38px Segoe UI, sans-serif'; g.fillText('JADWAL SHOLAT', w / 2, 58);
    g.fillStyle = '#b7e4cf'; g.font = '26px Segoe UI, sans-serif'; g.fillText(cfg.city + ' · ' + now.getDate() + '/' + (now.getMonth() + 1), w / 2, 102);
    PRAYERS.forEach((k, i) => {
      const y = 170 + i * 66, on = up && up.id === k;
      if (on) { g.fillStyle = '#0f6b4f'; g.fillRect(28, y - 30, w - 56, 60); }
      g.fillStyle = on ? '#fff' : '#dcefe6'; g.font = '600 34px Segoe UI, sans-serif';
      g.textAlign = 'left'; g.fillText(NAMES[k], 50, y);
      g.textAlign = 'right'; g.fillText(hhmm(list[k]), w - 50, y);
    });
  }
  function board(T) {
    const g = new T.Group();
    const add = (geo, m, z) => { const o = new T.Mesh(geo, m); o.position.z = z; g.add(o); return o; };
    add(new T.BoxGeometry(0.78, 0.98, 0.04), new T.MeshStandardMaterial({ color: 0x5b3a24, roughness: 0.6 }), 0);
    const c = document.createElement('canvas'); c.width = 384; c.height = 512;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    add(new T.PlaneGeometry(0.72, 0.92), new T.MeshBasicMaterial({ map: tex, color: 0xdddddd }), 0.022).userData.ownMap = true;
    let sig = '';
    g.userData.sholatTick = () => {
      const now = new Date(), up = next(cfg, now), key = version + '|' + dayKey(now) + '|' + (up && up.id);
      if (key === sig) return false;
      sig = key; drawBoard(c.getContext('2d'), c.width, c.height, now); tex.needsUpdate = true; return true;
    };
    g.userData.sholatTick();
    return g;
  }
  const tickBoards = (ents) => ents.reduce((any, e) => (e.use === 'sholat' && e.g.userData.sholatTick() ? true : any), false);

  /* ---------- layar 3D (klik papan) ---------- */
  function page(s3d) {
    const draw = (ui) => {
      const now = new Date(), list = times(now, cfg.lat, cfg.lon, cfg.method, cfg.ihtiyat), up = next(cfg, now);
      const left = up ? Math.max(0, Math.round((up.at - now) / 6e4)) : 0;
      const at = CITIES.findIndex((c) => c[0] === cfg.city);
      const step = (d) => setCity(CITIES[((at < 0 ? 0 : at + d) + CITIES.length) % CITIES.length][0]);
      ui.label('title', 'Jadwal Sholat', { x: 0, y: 300, w: 380, h: 56, size: 32, bg: '#0f6b4f' });
      ui.button('prev', { x: -260, y: 234, w: 64, h: 48, label: '‹', onClick: () => step(-1) });
      ui.label('city', cfg.city + ' · ' + METHODS[cfg.method].name, { x: 0, y: 234, w: 420, h: 48, size: 22 });
      ui.button('nextc', { x: 260, y: 234, w: 64, h: 48, label: '›', onClick: () => step(1) });
      Object.keys(NAMES).forEach((k, i) => {
        const y = 165 - i * 58, on = up && up.id === k;
        ui.label('n-' + k, NAMES[k], { x: -150, y, w: 220, h: 50, size: 26, bg: on ? '#0f6b4f' : '#1d2233', align: 'left' });
        ui.label('t-' + k, hhmm(list[k]), { x: 40, y, w: 140, h: 50, size: 26, bg: on ? '#0f6b4f' : '#1d2233' });
        if (k === 'terbit') return;
        const off = cfg.off.includes(k);
        ui.button('a-' + k, { x: 210, y, w: 170, h: 46, size: 20, label: off ? 'Azan: mati' : 'Azan: nyala', on: !off, onClick: () => set({ off: off ? cfg.off.filter((x) => x !== k) : [...cfg.off, k] }) });
      });
      ui.label('left', up ? NAMES[up.id] + ' dalam ' + (left >= 60 ? Math.floor(left / 60) + ' jam ' : '') + (left % 60) + ' menit' : '', { x: 0, y: -195, w: 560, h: 44, size: 22, color: '#86efac' });
      ui.button('all', { x: -200, y: -260, w: 240, h: 54, label: cfg.azan ? 'Azan otomatis: ya' : 'Azan otomatis: tidak', size: 20, on: cfg.azan, onClick: () => set({ azan: !cfg.azan }) });
      ui.button('test', { x: 60, y: -260, w: 220, h: 54, label: audio ? 'Matikan azan' : 'Tes azan', color: '#15803d', onClick: () => (audio ? stop() : play('')) });
      ui.button('close', { x: 260, y: -260, w: 140, h: 54, label: '✕ Tutup', color: '#7f1d1d', onClick: ui.close });
    };
    const sub = () => s3d.redraw();
    subs.add(sub);
    return { id: 'sholat', size: [700, 680], refresh: 15, draw, onClose: () => { subs.delete(sub); } };
  }

  /* ---------- pengaturan di HP ---------- */
  function settings(host) {
    if (!host) return;
    const el = (tag, text, props) => { const e = document.createElement(tag); if (text) e.textContent = text; return Object.assign(e, props); };
    const field = (title, node) => { const l = el('label', title); l.append(node); return l; };
    const select = (title, opts, value, pick) => {
      const s = el('select');
      opts.forEach(([v, text]) => s.append(el('option', text, { value: v, selected: v === value })));
      s.onchange = () => pick(s.value);
      return field(title, s);
    };
    const num = (title, key, step) => { const i = el('input', '', { type: 'number', step, value: cfg[key] }); i.onchange = () => { set({ [key]: Number(i.value), ...(key === 'ihtiyat' ? {} : { city: 'Kustom' }) }); render(); }; return field(title, i); };
    const check = (title, value, pick) => { const i = el('input', '', { type: 'checkbox', checked: value }); i.onchange = () => pick(i.checked); const l = el('label', '', { className: 'row' }); l.append(i, ' ' + title); return l; };
    const picker = (title, slot) => {
      const i = el('input', '', { type: 'file', accept: 'audio/*' });
      i.onchange = async () => { const f = i.files[0]; if (!f) return; try { await file('readwrite', (s) => s.put(f, slot)); note.textContent = f.name + ' dipakai.'; } catch (e) { note.textContent = 'Gagal menyimpan: ' + e.message; } };
      return field(title, i);
    };
    const note = el('p');
    function render() {
      const vol = el('input', '', { type: 'range', min: 0, max: 1, step: 0.05, value: cfg.volume });
      vol.onchange = () => set({ volume: Number(vol.value) });
      const test = el('button', 'Tes azan', { type: 'button', onclick: () => play('') });
      const reset = el('button', 'Pakai azan bawaan', { type: 'button', onclick: async () => { await file('readwrite', (s) => s.clear()); note.textContent = 'Kembali ke azan bawaan.'; } });
      const cities = [...CITIES.map((c) => [c[0], c[0]]), ...(CITIES.some((c) => c[0] === cfg.city) ? [] : [['Kustom', 'Kustom (koordinat)']])];
      host.replaceChildren(
        el('b', 'Waktu sholat'),
        check('Putar azan otomatis', cfg.azan, (v) => set({ azan: v })),
        select('Kota', cities, cfg.city, (v) => { setCity(v); render(); }),
        num('Lintang (latitude)', 'lat', 0.0001), num('Bujur (longitude)', 'lon', 0.0001),
        select('Metode hitung', Object.entries(METHODS).map(([k, m]) => [k, m.name]), cfg.method, (v) => set({ method: v })),
        num('Ihtiyat (menit)', 'ihtiyat', 1),
        field('Volume azan', vol),
        picker('Rekaman azan sendiri (opsional)', 'azan'), picker('Azan khusus Subuh (opsional)', 'subuh'),
        test, reset, note,
      );
    }
    render();
  }

  window.DDSholat = { ...api, get cfg() { return cfg; }, set, setCity, play, stop, board, tickBoards, page, settings };
})();

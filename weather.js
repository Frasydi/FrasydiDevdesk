/* Cuaca asli kota pilihan pemain, dari Open-Meteo (tanpa API key). Mati sampai kota diisi. */
(() => {
  const KEY = 'cuaca', EVERY = 15 * 60000, STALE = 3 * 3600000;
  const GEO = 'https://geocoding-api.open-meteo.com/v1/search?count=1&language=id&name=';
  const API = 'https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code,cloud_cover';

  // cloud: seberapa kelabu langit, fog: tebal kabut, rain/snow: kepadatan tetesan (0..1)
  const LOOKS = {
    cerah: { name: 'Cerah' },
    berawan: { name: 'Berawan', cloud: 0.4 },
    mendung: { name: 'Mendung', cloud: 0.8 },
    kabut: { name: 'Berkabut', cloud: 0.65, fog: 1 },
    gerimis: { name: 'Gerimis', cloud: 0.7, fog: 0.15, rain: 0.3 },
    hujan: { name: 'Hujan', cloud: 0.85, fog: 0.3, rain: 0.75 },
    badai: { name: 'Hujan petir', cloud: 1, fog: 0.35, rain: 1, storm: true },
    salju: { name: 'Salju', cloud: 0.7, fog: 0.35, snow: 0.7 },
  };

  // kode cuaca WMO
  function kind(code) {
    if (code === 2) return 'berawan';
    if (code === 3) return 'mendung';
    if (code === 45 || code === 48) return 'kabut';
    if (code >= 51 && code <= 57) return 'gerimis';
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'hujan';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'salju';
    if (code >= 95 && code <= 99) return 'badai';
    return 'cerah';
  }
  const look = (k) => ({ cloud: 0, fog: 0, rain: 0, snow: 0, storm: false, ...(LOOKS[k] || LOOKS.cerah) });
  function parse(json) {
    const c = json && json.current;
    if (!c || typeof c.weather_code !== 'number' || typeof c.temperature_2m !== 'number') throw new Error('Data cuaca tidak lengkap');
    return { kind: kind(c.weather_code), temp: Math.round(c.temperature_2m) };
  }

  // o: { store, http(url), changed(cuaca | null), wall, sky: { get(), set(patch), presets } }
  function create(o) {
    let cfg = null, error = '', loading = null, generation = 0, host = null, draft = '', busy = false, tried = 0;
    const fresh = () => !!(cfg && cfg.now && Date.now() - cfg.at < STALE);
    const current = () => (fresh() ? { ...cfg.now, ...look(cfg.now.kind), city: cfg.city } : null);
    const emit = () => { o.changed(current()); render(); };
    const save = () => o.store && Promise.resolve(o.store.set({ [KEY]: cfg })).catch(() => {});
    async function get(url) {
      const res = await o.http(url);
      if (!res.ok) throw new Error('Layanan cuaca menolak (' + res.status + ')');
      return res.json();
    }
    const forecast = async (place) => parse(await get(API + '&latitude=' + place.lat + '&longitude=' + place.lon));

    function refresh(force) {
      if (!cfg) return Promise.resolve();
      if (loading) return loading;
      if (!force && Date.now() - tried < EVERY) return Promise.resolve();
      const mine = generation;
      tried = Date.now();
      loading = forecast(cfg)
        .then((now) => { if (mine === generation) { cfg = { ...cfg, now, at: Date.now() }; error = ''; save(); } })
        .catch((e) => { if (mine === generation) error = e.message || String(e); })
        .then(() => { if (mine === generation) { loading = null; emit(); } });
      return loading;
    }
    async function setCity(name) {
      name = String(name || '').trim();
      if (!name) throw new Error('Isi nama kota dulu');
      const place = (((await get(GEO + encodeURIComponent(name))) || {}).results || [])[0];
      if (!place) throw new Error('Kota "' + name + '" tidak ditemukan');
      const next = { city: place.name, lat: Math.round(place.latitude * 100) / 100, lon: Math.round(place.longitude * 100) / 100 };
      const now = await forecast(next);
      generation++; loading = null; error = ''; tried = Date.now();
      cfg = { ...next, now, at: Date.now() };
      await save(); emit();
    }
    async function disable() {
      generation++; loading = null; error = ''; cfg = null;
      await save(); emit();
    }

    async function run(job) {
      busy = true; error = ''; render();
      try { await job(); draft = ''; } catch (e) { error = e.message || String(e); }
      busy = false; render();
    }
    function render() {
      if (!host) return;
      const { el } = window.DDWall, now = current();
      const input = el('input', { value: draft, placeholder: cfg ? cfg.city : 'mis. Makassar', name: 'city', autocomplete: 'off' });
      input.addEventListener('input', () => { draft = input.value; });
      const form = el('form', { onsubmit: (e) => { e.preventDefault(); run(() => setCity(input.value)); } },
        el('label', {}, el('span', { textContent: 'Kota' }), input),
        el('button', { type: 'submit', textContent: busy ? 'Memproses…' : 'Pakai cuaca kota ini', disabled: busy }));
      const typing = host.contains(document.activeElement) && document.activeElement.name === 'city';
      host.replaceChildren(...[
        el('b', { textContent: 'Cuaca asli (opsional)' + (cfg ? ' · ' + cfg.city : ' · mati') }),
        cfg && el('span', { textContent: now ? 'Sekarang: ' + now.name + ', ' + now.temp + '°C' : 'Belum ada data cuaca' }),
        form,
        cfg && el('button', { type: 'button', textContent: 'Matikan cuaca asli', disabled: busy, onclick: () => run(disable) }),
        error && el('p', { textContent: error }),
        el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener', textContent: 'Data cuaca: Open-Meteo.com' }),
      ].filter(Boolean));
      if (typing) input.focus();
    }
    function settings(el) { host = el; if (!busy) error = ''; render(); ready.then(render); }

    /* menu "Waktu & Cuaca": ikut waktu sekarang, atau atur jam dan cuaca sendiri */
    function menu() {
      const sky = o.sky;
      if (!sky) return;
      const { el, button } = window.DDWall, s = sky.get();
      const set = (patch) => { sky.set(patch); menu(); };
      const hhmm = (h) => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0');
      const choice = (list, on, pick) => el('div', { className: 'wu-row wrap' }, ...list.map(([v, label]) => button(label, () => pick(v), v === on ? 'on' : '')));
      let body, city = null;
      if (s.auto) {
        city = el('div', { id: 'cuset' });
        body = [el('p', { className: 'wu-hint', textContent: 'Jam mengikuti komputer ini. Isi kota supaya cuaca juga mengikuti keadaan sekarang.' }), city];
      } else {
        const time = el('div', { className: 'wu-time', textContent: hhmm(s.hour) });
        const slider = el('input', { type: 'range', min: 0, max: 23.5, step: 0.5, value: s.hour, name: 'hour' });
        slider.addEventListener('input', () => { sky.set({ hour: Number(slider.value) }); time.textContent = hhmm(Number(slider.value)); });
        // susun ulang setelah geseran selesai supaya tombol preset ikut menyala
        slider.addEventListener('change', () => menu());
        body = [time, slider, choice(sky.presets.map(([name, hour]) => [hour, name]), s.hour, (hour) => set({ hour })),
          el('b', { textContent: 'Cuaca' }), choice(Object.entries(LOOKS).map(([k, v]) => [k, v.name]), s.kind, (kind) => set({ kind }))];
      }
      o.wall.show(el('div', { className: 'wu-card wu-focus', tabIndex: -1 },
        el('div', { className: 'wu-row between' }, el('b', { textContent: 'Waktu & Cuaca' }), button('✕', o.wall.close)),
        choice([[true, 'Ikut waktu sekarang'], [false, 'Atur sendiri']], s.auto, (auto) => set({ auto })),
        ...body));
      if (city) settings(city);
    }

    const ready = (o.store ? o.store.get(KEY) : Promise.resolve({})).then((r) => {
      const saved = r[KEY];
      if (saved && typeof saved.lat === 'number' && typeof saved.lon === 'number') cfg = saved;
      if (cfg) { emit(); refresh(true); }
    }).catch(() => {});
    if (typeof setInterval === 'function') setInterval(() => { const had = fresh(); refresh(false); if (had && !fresh()) emit(); }, 60000);

    return { ready, setCity, disable, refresh, settings, menu, get current() { return current(); }, get error() { return error; } };
  }

  const api = { create, kind, look, parse, LOOKS };
  if (typeof window !== 'undefined') window.DDWeather = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

/* Meja Utilitas: aplikasi di komputer dalam game (Base64, URL, JSON, waktu, UUID, hash, regex, JWT). Semua diproses lokal. */
(() => {
  const bytes = (s) => new TextEncoder().encode(s);
  const text = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);

  function b64encode(s) {
    let bin = '';
    for (const c of bytes(s)) bin += String.fromCharCode(c);
    return btoa(bin);
  }
  function b64decode(s) {
    let t = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    t += '='.repeat((4 - (t.length % 4)) % 4);
    return text(Uint8Array.from(atob(t), (c) => c.charCodeAt(0)));
  }
  // angka < 1e11 dianggap detik, selebihnya milidetik; teks lain di-parse sebagai tanggal
  function parseTime(input, now = Date.now()) {
    const s = String(input).trim();
    const n = /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
    const ms = !s ? now : n != null ? (Math.abs(n) < 1e11 ? n * 1000 : n) : Date.parse(s);
    const d = new Date(ms);
    if (isNaN(d.getTime())) throw new Error('Waktu tidak dikenali');
    return d;
  }
  function jwtDecode(token) {
    const parts = token.trim().split('.');
    if (parts.length < 2) throw new Error('Bukan JWT (butuh header.payload.signature)');
    return { header: JSON.parse(b64decode(parts[0])), payload: JSON.parse(b64decode(parts[1])) };
  }
  async function hash(algo, s) {
    const buf = await crypto.subtle.digest(algo, bytes(s));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  function regexRun(pattern, flags, input, max = 200) {
    const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
    const out = [];
    let m;
    while (out.length < max && (m = re.exec(input))) {
      out.push({ index: m.index, match: m[0], groups: m.slice(1) });
      if (!flags.includes('g')) break;
      // cocok kosong tidak memajukan lastIndex; di mode unicode harus melompati satu karakter utuh
      if (m[0] === '') re.lastIndex += /[uv]/.test(flags) && input.codePointAt(re.lastIndex) > 0xffff ? 2 : 1;
    }
    return out;
  }

  const api = { b64encode, b64decode, parseTime, jwtDecode, hash, regexRun };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (!window.dd) return;

  const h = DD.h;
  const el = h('div', { class: 'cust utl' });
  const tabs = h('div', { class: 'ut-tabs' }), body = h('div', { class: 'ut-body' });
  el.append(tabs, body);

  const area = (placeholder, rows = 5, extra = {}) => h('textarea', { placeholder, rows, spellcheck: 'false', ...extra });
  const field = (placeholder, extra = {}) => h('input', { placeholder, spellcheck: 'false', ...extra });
  const btn = (label, fn) => h('button', { onclick: fn }, label);
  const output = () => {
    const pre = h('pre', { class: 'ut-out' });
    const set = (v, err) => { pre.textContent = v; pre.classList.toggle('err', !!err); };
    const run = async (fn) => { try { set(await fn()); } catch (e) { set(e.message || String(e), true); } };
    const copy = btn('Salin hasil', () => { if (pre.textContent) { DD.copy(pre.textContent); App.toast('Disalin'); } });
    return { pre, set, run, copy };
  };
  const row = (...kids) => h('div', { class: 'ut-row' }, ...kids);

  const TOOLS = {
    Base64() {
      const inp = area('Teks atau Base64…'), o = output();
      return [inp, row(btn('Encode', () => o.run(() => b64encode(inp.value))), btn('Decode', () => o.run(() => b64decode(inp.value))), o.copy), o.pre];
    },
    URL() {
      const inp = area('URL atau teks…'), o = output();
      return [inp, row(btn('Encode', () => o.run(() => encodeURIComponent(inp.value))), btn('Decode', () => o.run(() => decodeURIComponent(inp.value))), o.copy), o.pre];
    },
    JSON() {
      const inp = area('{"a":1}', 8), o = output();
      return [inp, row(btn('Rapikan', () => o.run(() => JSON.stringify(JSON.parse(inp.value), null, 2))), btn('Minify', () => o.run(() => JSON.stringify(JSON.parse(inp.value)))), o.copy), o.pre];
    },
    Waktu() {
      const inp = field('Unix (detik/milidetik) atau tanggal; kosong = sekarang'), o = output();
      const go = () => o.run(() => {
        const d = parseTime(inp.value);
        return 'Detik      : ' + Math.floor(d.getTime() / 1000) + '\nMilidetik  : ' + d.getTime() + '\nISO (UTC)  : ' + d.toISOString() + '\nLokal      : ' + d.toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'long' });
      });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      return [inp, row(btn('Konversi', go), btn('Sekarang', () => { inp.value = ''; go(); }), o.copy), o.pre];
    },
    UUID() {
      const count = field('Jumlah', { type: 'number', min: 1, max: 100, value: 5 }), o = output();
      const go = () => o.run(() => Array.from({ length: Math.min(100, Math.max(1, +count.value || 1)) }, () => crypto.randomUUID()).join('\n'));
      go();
      return [row(count, btn('Buat', go), o.copy), o.pre];
    },
    Hash() {
      const inp = area('Teks yang di-hash…'), o = output();
      const go = () => o.run(async () => (await Promise.all(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map(async (a) => a.padEnd(8) + (await hash(a, inp.value))))).join('\n'));
      return [inp, row(btn('Hitung', go), o.copy), o.pre];
    },
    Regex() {
      const pat = field('Pola, mis. (\\d+)-(\\w+)'), flags = field('flag', { value: 'g', maxlength: 8, class: 'ut-flags' }), inp = area('Teks uji…', 6, { maxlength: 20000 }), o = output();
      const go = () => {
        if (!pat.value) { o.set(''); return; }
        o.run(() => {
          const r = regexRun(pat.value, flags.value, inp.value);
          if (!r.length) return 'Tidak ada yang cocok';
          return r.length + ' cocok\n' + r.map((m, i) => '#' + (i + 1) + ' @' + m.index + '  ' + JSON.stringify(m.match) + (m.groups.length ? '  grup: ' + JSON.stringify(m.groups) : '')).join('\n');
        });
      };
      [pat, flags, inp].forEach((x) => x.addEventListener('input', go));
      return [row(pat, flags), inp, row(o.copy), o.pre];
    },
    JWT() {
      const inp = area('eyJhbGciOi…'), o = output();
      return [inp, row(btn('Baca', () => o.run(() => JSON.stringify(jwtDecode(inp.value), null, 2))), o.copy), h('div', { class: 'muted' }, 'Hanya membaca isi token; tanda tangannya tidak diverifikasi.'), o.pre];
    },
  };

  const views = {};
  function pick(name) {
    if (!views[name]) views[name] = h('div', { class: 'ut-tool' }, ...TOOLS[name]());
    body.replaceChildren(views[name]);
    for (const b of tabs.children) b.classList.toggle('on', b.textContent === name);
  }
  Object.keys(TOOLS).forEach((name) => tabs.append(btn(name, () => pick(name))));
  pick('Base64');

  el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  document.getElementById('panel').append(el);
  window.DDPanels = window.DDPanels || {};
  window.DDPanels.utils = {
    el,
    show() { el.classList.add('on'); },
    hide() { el.classList.remove('on'); },
  };
})();

/* Benda dinding: kalender, jam analog, dan sticky note. */
(() => {
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const COLORS = [0xfde68a, 0xfbcfe8, 0xbbf7d0, 0xbfdbfe, 0xfed7aa, 0xddd6fe];
  const NOTE_MAX = 200;
  const css = (n) => '#' + n.toString(16).padStart(6, '0');

  // isi catatan bisa datang dari rumah orang lain: selalu dirapikan dulu
  const noteData = (c) => ({
    t: String((c && c.t) || '').slice(0, NOTE_MAX),
    k: c && Number.isInteger(c.k) && c.k >= 0 && c.k < COLORS.length ? c.k : 0,
  });

  // minggu dimulai Senin; null = kotak kosong
  function monthCells(y, m) {
    const lead = (new Date(y, m, 1).getDay() + 6) % 7, total = new Date(y, m + 1, 0).getDate();
    const cells = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= total; d++) cells.push(d);
    while (cells.length % 7) cells.push(null);
    return cells;
  }

  function wrap(text, fits, maxLines) {
    const lines = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (fits(next)) { line = next; continue; }
        if (line) lines.push(line);
        line = word;
        // kata yang lebih panjang dari satu baris dipotong
        while (line.length > 1 && !fits(line)) {
          let n = line.length - 1;
          while (n > 1 && !fits(line.slice(0, n))) n--;
          lines.push(line.slice(0, n)); line = line.slice(n);
        }
      }
      lines.push(line);
    }
    if (lines.length > maxLines) {
      lines.length = maxLines;
      const last = lines[maxLines - 1];
      lines[maxLines - 1] = fits(last + '…') ? last + '…' : last.slice(0, -1) + '…';
    }
    return lines;
  }

  const handAngles = (d) => {
    const s = d.getSeconds(), m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    return [h, m * 0.2, s * 0.2].map((v) => -v * Math.PI / 6);
  };

  /* ---------- model ---------- */
  function models(T) {
    const std = (color, extra) => new T.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
    const add = (g, geo, m, p) => { const o = new T.Mesh(geo, m); o.position.set(...p); g.add(o); return o; };
    function sheet(g, w, h, pw, ph, z) {
      const c = document.createElement('canvas'); c.width = pw; c.height = ph;
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
      const o = add(g, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, color: 0xdddddd }), [0, 0, z]);
      o.userData.ownMap = true;
      return (draw) => { draw(c.getContext('2d'), pw, ph); tex.needsUpdate = true; };
    }

    function calendar() {
      const g = new T.Group();
      add(g, new T.BoxGeometry(0.74, 0.96, 0.02), std(0x2b2f3a), [0, 0, 0]);
      const paint = sheet(g, 0.7, 0.92, 512, 672, 0.012);
      [-0.2, 0, 0.2].forEach((x) => add(g, new T.TorusGeometry(0.022, 0.006, 6, 14), std(0x9ca3af, { metalness: 0.7, roughness: 0.3 }), [x, 0.475, 0.012]));
      let sig = '';
      // ctx: { now, key: hari ini, events: acara bulan ini, version }
      g.userData.tick = (ctx) => {
        const next = ctx.key + '|' + ctx.version;
        if (next === sig) return false;
        sig = next;
        paint((c, w, h) => drawCalendar(c, w, h, ctx));
        return true;
      };
      const now = new Date();
      g.userData.tick({ now, key: window.DDGcal.dayKey(now), events: [], version: -1 });
      return g;
    }

    function clock() {
      const g = new T.Group();
      add(g, new T.CylinderGeometry(0.34, 0.34, 0.03, 32), std(0x2b2f3a), [0, 0, 0]).rotation.x = Math.PI / 2;
      sheet(g, 0.62, 0.62, 256, 256, 0.017)((c) => {
        c.fillStyle = '#2b2f3a'; c.fillRect(0, 0, 256, 256);
        c.fillStyle = '#f8fafc'; c.beginPath(); c.arc(128, 128, 126, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#111827'; c.font = 'bold 24px Segoe UI, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let i = 1; i <= 60; i++) {
          const a = i * Math.PI / 30, x = Math.sin(a), y = -Math.cos(a);
          if (i % 5 === 0) c.fillText(String(i / 5), 128 + x * 98, 128 + y * 98);
          c.fillRect(127 + x * 118, 127 + y * 118, i % 5 ? 2 : 4, i % 5 ? 2 : 4);
        }
      });
      const hands = [[0.15, 0.022, 0x111827], [0.23, 0.014, 0x111827], [0.25, 0.006, 0xdc2626]].map(([len, w, color], i) => {
        const pivot = new T.Group(); g.add(pivot);
        add(pivot, new T.BoxGeometry(w, len, 0.004), std(color), [0, len / 2 - 0.02, 0.022 + i * 0.005]).userData.dyn = true;
        return pivot;
      });
      add(g, new T.SphereGeometry(0.018, 10, 8), std(0xdc2626), [0, 0, 0.038]);
      g.userData.tick = (ctx) => { handAngles(ctx.now).forEach((a, i) => { hands[i].rotation.z = a; }); return true; };
      g.userData.tick({ now: new Date() });
      return g;
    }

    function note(data) {
      const g = new T.Group();
      const paint = sheet(g, 0.44, 0.44, 256, 256, 0);
      add(g, new T.PlaneGeometry(0.14, 0.05), std(0xe5e7eb, { transparent: true, opacity: 0.75 }), [0, 0.22, 0.004]);
      g.userData.paint = (d) => {
        const { t, k } = noteData(d);
        paint((c, w, h) => {
          c.fillStyle = css(COLORS[k]); c.fillRect(0, 0, w, h);
          c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(0, h - 10, w, 10);
          c.fillStyle = t ? '#1f2937' : '#6b7280'; c.font = '600 25px Segoe UI, sans-serif'; c.textBaseline = 'top';
          wrap(t || 'Catatan kosong', (s) => c.measureText(s).width <= w - 32, 7).forEach((line, i) => c.fillText(line, 16, 28 + i * 31));
        });
      };
      g.userData.paint(data);
      return g;
    }
    return { calendar, clock, note };
  }

  function drawCalendar(c, w, h, { now, key, events }) {
    const y = now.getFullYear(), m = now.getMonth(), busy = new Set(events.flatMap((e) => e.days));
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#dc2626'; c.fillRect(0, 0, w, 92);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff'; c.font = 'bold 40px Segoe UI, sans-serif'; c.fillText(MONTHS[m] + ' ' + y, w / 2, 46);
    const cw = (w - 24) / 7;
    c.font = 'bold 22px Segoe UI, sans-serif'; c.fillStyle = '#6b7280';
    DAYS.forEach((d, i) => c.fillText(d, 12 + cw * (i + 0.5), 122));
    monthCells(y, m).forEach((d, i) => {
      if (!d) return;
      const x = 12 + cw * ((i % 7) + 0.5), cy = 170 + Math.floor(i / 7) * 54;
      const k = window.DDGcal.dayKey(new Date(y, m, d));
      if (k === key) { c.fillStyle = '#dc2626'; c.beginPath(); c.arc(x, cy, 25, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = k === key ? '#fff' : i % 7 === 6 ? '#dc2626' : '#111827';
      c.font = '26px Segoe UI, sans-serif'; c.fillText(String(d), x, cy);
      if (busy.has(k)) { c.fillStyle = k === key ? '#fff' : '#2563eb'; c.beginPath(); c.arc(x, cy + 18, 4, 0, Math.PI * 2); c.fill(); }
    });
    c.textAlign = 'left'; c.font = '600 23px Segoe UI, sans-serif';
    events.filter((e) => e.days[e.days.length - 1] >= key).slice(0, 3).forEach((e, i) => {
      const text = Number(e.days[0].slice(8)) + '/' + (m + 1) + (e.time ? ' ' + e.time : '') + '  ' + e.title;
      c.fillStyle = '#2563eb'; c.fillRect(20, 520 + i * 44, 6, 28);
      c.fillStyle = '#111827'; c.fillText(wrap(text, (s) => c.measureText(s).width <= w - 60, 1)[0], 36, 535 + i * 44);
    });
  }

  // isian tanggal & jam diketik bebas di layar 3D; null = tidak dikenali
  function parseDate(s) {
    const t = String(s).trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), y, mo, d;
    if (m) [, y, mo, d] = m.map(Number);
    else if ((m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) [, d, mo, y] = m.map(Number);
    else return null;
    const x = new Date(y, mo - 1, d);
    return x.getMonth() === mo - 1 && x.getDate() === d ? y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0') : null;
  }
  function parseTime(s) {
    const t = String(s).trim();
    if (!t) return '';
    const m = t.match(/^(\d{1,2})(?:[:.]?(\d{2}))?$/);
    if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return null;
    return m[1].padStart(2, '0') + ':' + (m[2] || '00');
  }
  const duration = (v) => [v >= 60 && Math.floor(v / 60) + ' jam', (v % 60 || !v) && (v % 60) + ' mnt'].filter(Boolean).join(' ');

  /* ---------- panel & pembaruan ---------- */
  const el = (tag, props, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids.filter(Boolean));
    return n;
  };
  const button = (text, onclick, cls) => el('button', { type: 'button', textContent: text, onclick, className: cls || '' });

  // o: { gcal, redirectHint, guest(), onOpen(), onSave(ent), changed(), redraw() }
  function create(o) {
    const gcal = o.gcal, key = window.DDGcal.dayKey;
    let root = null, lastSec = 0, lastTry = 0, shownNote = null;
    let view = null, picked = '', status = '', busy = false, minutes = 60, scroll = 0, screen = null, editing = null, deleting = '';
    let setHost = null, setStatus = '', setBusy = false;
    const setDraft = {};

    // isian form disimpan supaya tidak hilang saat panel digambar ulang
    const keep = (name, input, store) => {
      if (store[name] !== undefined) input.value = store[name];
      input.name = name;
      input.addEventListener('input', () => { store[name] = input.value; });
      return input;
    };
    const field = (label, input) => el('label', {}, el('span', { textContent: label }), input);

    function open(card) {
      if (!root) {
        root = el('div', { id: 'wallui' });
        root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); });
        document.body.append(root);
      }
      const fresh = !root.classList.contains('on');
      const typing = root.contains(document.activeElement) && document.activeElement.name;
      root.replaceChildren(card); root.classList.add('on');
      if (typing) { const again = card.querySelector('[name="' + typing + '"]'); if (again) again.focus(); }
      if (fresh) o.onOpen();
    }
    const isOpen = () => !!root && root.classList.contains('on');
    function close() {
      if (!isOpen()) return;
      root.classList.remove('on'); root.replaceChildren(); shownNote = null;
    }
    addEventListener('keydown', (e) => {
      if (!isOpen()) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      e.stopImmediatePropagation();
    }, true);

    function openNote(ent) {
      const data = noteData(ent.c), readonly = o.guest();
      shownNote = ent;
      const text = el('textarea', { value: data.t, maxLength: NOTE_MAX, rows: 6, placeholder: 'Tulis catatan…', readOnly: readonly });
      text.style.background = css(COLORS[data.k]);
      const swatches = COLORS.map((color, i) => {
        const b = button('', () => { data.k = i; text.style.background = css(color); swatches.forEach((s, j) => s.classList.toggle('on', j === i)); }, 'wu-color' + (i === data.k ? ' on' : ''));
        b.style.background = css(color); b.setAttribute('aria-label', 'Warna ' + (i + 1));
        return b;
      });
      const save = () => { ent.c = { t: text.value.trim(), k: data.k }; ent.g.userData.paint(ent.c); o.onSave(ent); o.changed(); close(); };
      open(el('div', { className: 'wu-card wu-note' },
        el('b', { textContent: 'Sticky note' }), text,
        !readonly && el('div', { className: 'wu-row' }, ...swatches),
        el('div', { className: 'wu-row end' }, button(readonly ? 'Tutup' : 'Batal', close), !readonly && button('Simpan', save, 'ok'))));
      if (!readonly) text.focus();
    }

    /* ---------- kalender di layar 3D ---------- */
    async function run(job) {
      busy = true; status = 'Memproses…'; o.redraw();
      try { await job(); status = ''; } catch (e) { status = e.message || String(e); }
      busy = false; o.changed(); o.redraw();
    }
    const fetchMonth = (force) => view && gcal.connected() && run(() => gcal.load(view.y, view.m, force));
    const clearForm = () => { if (screen) { screen.set('title', ''); screen.set('time', ''); screen.set('date', picked); } minutes = 60; };
    function stopEdit() { deleting = ''; if (editing) { editing = null; clearForm(); } }
    function pick(k) { stopEdit(); picked = k; scroll = 0; if (screen) screen.set('date', k); }
    function shift(d) {
      const t = new Date(view.y, view.m + d, 1);
      view = { y: t.getFullYear(), m: t.getMonth() }; pick(key(t)); fetchMonth();
    }
    function startEdit(ui, ev) {
      editing = ev; status = ''; deleting = ''; minutes = ev.allDay ? 60 : ev.minutes;
      ui.set('title', ev.title); ui.set('date', ev.date); ui.set('time', ev.time); ui.focus('title');
    }
    // klik pertama hanya meminta konfirmasi, klik kedua baru menghapus
    function removeEvent(ev) {
      if (busy) return;
      if (deleting !== ev.id) { deleting = ev.id; return; }
      stopEdit();
      run(async () => { await gcal.remove(ev); await gcal.load(view.y, view.m, true); });
    }
    function submit() {
      if (busy || !view) return;
      const title = screen.get('title').trim(), date = parseDate(screen.get('date')), time = parseTime(screen.get('time'));
      if (!title) { status = 'Judul acara belum diisi'; screen.focus('title'); return; }
      if (!date) { status = 'Tanggal tidak dikenali (contoh: 2025-07-31)'; screen.focus('date'); return; }
      if (time === null) { status = 'Jam tidak dikenali (contoh: 09:30, kosong = seharian)'; screen.focus('time'); return; }
      const old = editing, ev = { title, date, time, minutes: String(minutes) };
      run(async () => {
        await (old ? gcal.update(old, ev) : gcal.add(ev));
        editing = null; picked = date; clearForm();
        const [y, m] = date.split('-').map(Number);
        if (view) view = { y, m: m - 1 };
        await gcal.load(y, m - 1, true);
      });
    }

    function drawPage(ui) {
      if (!view) return;
      const { y, m } = view, events = gcal.cached(y, m), today = key(new Date()), month = y + '-' + m;
      const plank = (id, x, py, z, w, h, d, color) => ui.add(id, { pos: [x, py, z], sig: [w, h, d, color].join(), make: (k) => k.slab(w, h, d, color, { r: 14, roughness: 0.85 }) });
      plank('board', -200, -5, -30, 590, 640, 30, '#7a5436');
      plank('paper', -200, -20, -10, 565, 585, 14, '#efe8d8');
      plank('head', -200, 255, 4, 565, 64, 22, '#b91c1c');
      [-400, -200, 0].forEach((x, i) => ui.add('ring' + i, {
        pos: [x, 300, 18], rot: [0, Math.PI / 2, 0], sig: 'ring',
        make: (k) => k.group(k.mesh(new k.T.TorusGeometry(18, 5, 10, 28), k.mat('#d1d5db', { metalness: 0.8, roughness: 0.25 }))),
      }));
      ui.button('prev', { x: -440, y: 255, z: 30, w: 56, h: 46, label: '‹', color: '#7f1d1d', onClick: () => shift(-1) });
      ui.label('month', MONTHS[m] + ' ' + y, { x: -200, y: 255, z: 30, w: 330, h: 46, d: 20, size: 28, bg: '#fdf6e3', color: '#7f1d1d', weight: 700 });
      ui.button('next', { x: 40, y: 255, z: 30, w: 56, h: 46, label: '›', color: '#7f1d1d', onClick: () => shift(1) });
      DAYS.forEach((d, i) => ui.label('dn' + i, d, { x: -440 + i * 80, y: 198, z: 6, w: 70, h: 30, size: 17, bg: '#d6cdb6', color: i === 6 ? '#b91c1c' : '#4b5563' }));
      monthCells(y, m).forEach((d, i) => {
        if (!d) return;
        const k = key(new Date(y, m, d)), x = -440 + (i % 7) * 80, cy = 140 - Math.floor(i / 7) * 76;
        const count = Math.min(3, events.filter((e) => e.days.includes(k)).length), on = k === picked;
        const depth = 22 + count * 16, color = k === today ? '#dc2626' : on ? '#5b6ee1' : '#ffffff';
        const ink = k === today || on ? '#ffffff' : i % 7 === 6 ? '#b91c1c' : '#1f2937';
        ui.add('day' + month + '-' + d, {
          pos: [x, cy, depth / 2 + (on ? 34 : 0)], fromRot: [Math.PI, 0, 0], from: [x, cy, 90 + i * 3], hover: [0, 0, 20],
          sig: [color, ink, count].join(),
          make: (kit) => {
            const body = kit.plate(72, 68, depth, color, (g) => kit.write(g, String(d), 36, count ? 28 : 35, { size: 26, weight: 700, color: ink }));
            for (let n = 0; n < count; n++) {
              const pin = kit.ball(7, ['#2563eb', '#f59e0b', '#16a34a'][n], { roughness: 0.3 });
              pin.position.set((n - (count - 1) / 2) * 18, -20, depth / 2 + 4); body.add(pin);
            }
            return body;
          },
          click: () => pick(k),
        });
      });
      ui.label('sync', gcal.connected() ? 'Tersinkron dengan Google Calendar' : 'Belum terhubung Google (atur di HP → Pengaturan)', { x: -200, y: -333, z: 0, w: 480, h: 28, size: 15, color: '#cbd5e1' });
      if (gcal.connected()) ui.button('reload', { x: 290, y: 312, w: 180, h: 40, label: 'Muat ulang', size: 19, disabled: busy, onClick: () => fetchMonth(true) });
      ui.button('close', { x: 445, y: 312, w: 100, h: 40, label: '✕ Tutup', size: 19, color: '#7f1d1d', onClick: () => ui.close() });

      const list = events.filter((e) => e.days.includes(picked)), px = 305;
      scroll = Math.max(0, Math.min(scroll, list.length - 4));
      ui.label('picked', 'Acara ' + Number(picked.slice(8)) + ' ' + MONTHS[Number(picked.slice(5, 7)) - 1] + (list.length > 4 ? ' · scroll (' + list.length + ')' : ''), { x: px, y: 262, w: 380, h: 36, size: 21 });
      if (!list.length) ui.label('none', 'Tidak ada acara', { x: px, y: 205, w: 380, h: 44, size: 19, color: '#94a3b8' });
      list.slice(scroll, scroll + 4).forEach((e, i) => {
        const cy = 213 - i * 56;
        ui.add('event' + e.id, {
          pos: [px, cy, 10 + i * 2], from: [px + 200, cy, 10], sig: [e.time, e.title, e.own].join('|'),
          make: (kit) => kit.plate(380, 50, 18, '#fdf6e3', (g) => {
            g.fillStyle = e.own ? '#2563eb' : '#16a34a'; g.fillRect(8, 8, 6, 34);
            kit.write(g, (e.time || 'Seharian') + (e.own ? '' : ' · dari Google'), 24, 14, { size: 14, color: '#2563eb', align: 'left' });
            kit.write(g, e.title, 24, 34, { size: 20, weight: 600, color: '#1f2937', align: 'left', max: e.own ? 210 : 340 });
          }),
        });
        if (!e.own) return;
        ui.button('edit' + e.id, { x: px + 70, y: cy, z: 30 + i * 2, w: 58, h: 36, d: 16, label: 'Edit', size: 16, onClick: () => startEdit(ui, e) });
        ui.button('del' + e.id, { x: px + 146, y: cy, z: 30 + i * 2, w: 80, h: 36, d: 16, label: deleting === e.id ? 'Yakin?' : 'Hapus', size: 16, color: '#7f1d1d', onClick: () => removeEvent(e) });
      });

      const tag = (id, text, x, ty, w) => ui.label(id, text, { x, y: ty, w, h: 24, d: 6, size: 14, color: '#cbd5e1' });
      ui.label('form', editing ? 'Edit acara' + (editing.repeats ? ' (hanya tanggal ini)' : '') : 'Acara baru', { x: px, y: -18, w: 380, h: 36, size: 21, bg: '#4c5fd5' });
      const enter = { onEnter: submit };
      ui.field('title', { ...enter, x: px, y: -68, w: 380, h: 48, placeholder: 'Judul acara (klik lalu ketik)', max: 200 });
      tag('l-date', 'Tanggal', 205, -108, 180);
      ui.field('date', { ...enter, x: 205, y: -144, w: 180, h: 44, value: picked, max: 10 });
      tag('l-time', 'Jam (kosong = seharian)', 400, -108, 190);
      ui.field('time', { ...enter, x: 400, y: -144, w: 190, h: 44, placeholder: '09:30', max: 5 });
      ui.button('less', { x: 140, y: -198, w: 52, h: 42, label: '−', onClick: () => { minutes = Math.max(30, minutes - 30); } });
      ui.label('minutes', 'Lama: ' + duration(minutes), { x: px, y: -198, w: 250, h: 38, size: 19 });
      ui.button('more', { x: 470, y: -198, w: 52, h: 42, label: '+', onClick: () => { minutes = Math.min(720, minutes + 30); } });
      ui.button('save', { x: editing ? 370 : px, y: -258, w: editing ? 250 : 380, h: 56, d: 36, label: editing ? 'Simpan perubahan' : 'Tambah acara', color: '#15803d', disabled: busy, size: 22, onClick: submit });
      if (editing) ui.button('cancel', { x: 175, y: -258, w: 120, h: 56, d: 36, label: 'Batal', onClick: stopEdit });
      if (status) ui.label('status', status, { x: px, y: -312, w: 380, h: 30, size: 15, color: '#fca5a5' });
    }

    // ctl = panggung 3D (screen3d.js); hasilnya spesifikasi tanpa posisi
    function calendarPage(ctl) {
      const now = new Date();
      screen = ctl; view = { y: now.getFullYear(), m: now.getMonth() }; picked = key(now); status = ''; editing = null; deleting = ''; minutes = 60; scroll = 0;
      gcal.ready.then(() => { if (view) { o.redraw(); fetchMonth(); } });
      return {
        id: 'kalender', size: [1000, 680], tilt: 0.18, turn: 0.28, draw: drawPage,
        onWheel: (d) => { scroll += d; },
        onClose: () => { view = null; screen = null; },
      };
    }

    /* ---------- Google Calendar di tab Pengaturan ---------- */
    async function setRun(job) {
      setBusy = true; setStatus = 'Memproses…'; renderSettings();
      try { await job(); setStatus = ''; } catch (e) { setStatus = e.message || String(e); }
      setBusy = false; o.changed(); renderSettings();
    }
    function renderSettings() {
      if (!setHost) return;
      const on = gcal.connected(), typing = setHost.contains(document.activeElement) && document.activeElement.name;
      setHost.replaceChildren(...[
        el('b', { textContent: 'Google Calendar (opsional)' + (on ? ' · terhubung' : ' · belum terhubung') }),
        on ? el('button', { type: 'button', textContent: 'Putuskan Google', disabled: setBusy, onclick: () => setRun(() => gcal.disconnect()) }) : setup(),
        setStatus && el('p', { textContent: setStatus }),
      ].filter(Boolean));
      if (typing) { const again = setHost.querySelector('[name="' + typing + '"]'); if (again) again.focus(); }
    }
    function settings(host) { setHost = host; if (!setBusy) setStatus = ''; renderSettings(); gcal.ready.then(renderSettings); }

    function setup() {
      const saved = gcal.client;
      const id = keep('clientId', el('input', { value: saved.clientId, placeholder: '….apps.googleusercontent.com', autocomplete: 'off', spellcheck: false }), setDraft);
      const secret = keep('clientSecret', el('input', { value: saved.clientSecret, type: 'password', autocomplete: 'off' }), setDraft);
      const steps = [
        'Buka console.cloud.google.com, buat project, lalu aktifkan "Google Calendar API".',
        'Atur layar persetujuan OAuth (External) dan tambahkan email Anda sebagai Test user.',
        o.redirectHint
          ? 'Buat OAuth Client ID jenis "Web application" dengan redirect URI: ' + o.redirectHint
          : 'Buat OAuth Client ID jenis "Desktop app".',
        'Salin Client ID dan Client Secret ke sini.',
      ];
      const submit = (e) => {
        e.preventDefault();
        if (setBusy) return;
        setRun(async () => {
          await gcal.connect(id.value, secret.value);
          delete setDraft.clientId; delete setDraft.clientSecret;
          const now = new Date();
          await gcal.load(now.getFullYear(), now.getMonth(), true);
        });
      };
      return el('form', { onsubmit: submit },
        el('ol', {}, ...steps.map((s) => el('li', { textContent: s }))),
        field('Client ID', id), field('Client Secret', secret),
        el('button', { type: 'submit', textContent: 'Login dengan Google', disabled: setBusy }));
    }

    // dipanggil tiap frame; hanya bekerja sekali per detik
    function tick(ents) {
      const sec = Math.floor(Date.now() / 1000);
      if (shownNote && !ents.includes(shownNote)) close();
      if (sec === lastSec) return false;
      lastSec = sec;
      const list = ents.filter((e) => e.g.userData.tick);
      if (!list.length) return false;
      const now = new Date(), y = now.getFullYear(), m = now.getMonth();
      // acara bulan ini diambil di latar; kalau gagal baru dicoba lagi semenit kemudian
      const guest = o.guest();
      if (!guest && gcal.connected() && sec - lastTry >= 60 && list.some((e) => e.type === 'kalender')) { lastTry = sec; gcal.load(y, m).catch(() => {}); }
      // saat bertamu, kalender di dinding tidak menampilkan acara pribadi
      const ctx = { now, key: key(now), version: guest ? 'tamu' : gcal.version, events: guest ? [] : gcal.cached(y, m) };
      let drawn = false;
      list.forEach((e) => { drawn = e.g.userData.tick(ctx) || drawn; });
      return drawn;
    }

    // panel milik modul lain (Mode Fokus, papan Kanban/GitHub)
    const show = (card) => { shownNote = null; open(card); };

    return { calendarPage, openNote, settings, show, close, tick, get isOpen() { return isOpen(); } };
  }

  window.DDWall = { models, create, el, button, noteData, monthCells, wrap, handAngles, parseDate, parseTime, COLORS, NOTE_MAX };
})();

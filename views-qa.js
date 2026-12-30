/* QA group: Interaction Recorder, Chaos Lab */
(() => {
  const { h } = DD;
  const $ = App;
  const thead = (...c) => h('thead', {}, h('tr', {}, c.map((x) => h('th', {}, x))));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = (s) => JSON.stringify(s);

  const playwright = (rec) => {
    const L = [`import { test, expect } from '@playwright/test';`, '', `test(${q(rec.name)}, async ({ page }) => {`, `  await page.goto(${q(rec.url)});`];
    for (const s of rec.steps) {
      const l = `page.locator(${q(s.selector)})`;
      if (s.type === 'click') L.push(`  await ${l}.click();`);
      else if (s.type === 'input') L.push(s.value === '[REDACTED]' ? `  // password disembunyikan: isi manual\n  await ${l}.fill(process.env.PASSWORD ?? '');` : `  await ${l}.fill(${q(s.value)});`);
      else if (s.type === 'change') L.push(s.tag === 'select' ? `  await ${l}.selectOption(${q(s.value)});` : `  await ${l}.setChecked(${!!s.checked});`);
      else if (s.type === 'key') L.push(`  await ${l}.press(${q(s.value || 'Enter')});`);
    }
    L.push('});');
    return L.join('\n');
  };
  const cypress = (rec) => {
    const L = [`describe(${q(rec.name)}, () => {`, `  it('berjalan sesuai rekaman', () => {`, `    cy.visit(${q(rec.url)});`];
    for (const s of rec.steps) {
      const g = `cy.get(${q(s.selector)})`;
      if (s.type === 'click') L.push(`    ${g}.click();`);
      else if (s.type === 'input') L.push(s.value === '[REDACTED]' ? `    ${g}.clear().type(Cypress.env('PASSWORD') || '');` : `    ${g}.clear().type(${q(s.value)}, { parseSpecialCharSequences: false });`);
      else if (s.type === 'change') L.push(s.tag === 'select' ? `    ${g}.select(${q(s.value)});` : `    ${g}.${s.checked ? 'check' : 'uncheck'}();`);
      else if (s.type === 'key') L.push(`    ${g}.type('{enter}');`);
    }
    L.push('  });', '});');
    return L.join('\n');
  };
  const stepLabel = (s) => ({ click: 'klik', input: 'isi', change: 'ubah', key: '↵ tombol' }[s.type] || s.type) + ' ' + (s.text ? `"${s.text}"` : '') + (s.value && s.type !== 'key' ? ' = ' + s.value : '');

  async function waitComplete(tabId, min = 300) {
    await sleep(min);
    for (let i = 0; i < 60; i++) { const t = await chrome.tabs.get(tabId); if (t.status === 'complete') return; await sleep(250); }
  }

  $.view('recorder', 'Interaction Recorder', 'QA', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Rekam klik & input, screenshot tiap langkah, replay berulang, dan export skenario (Playwright / Cypress / JSON). Nilai password otomatis disamarkan. Screenshot hanya bisa diambil saat tab target aktif.'));
    const ctl = h('div'), live = h('div'), saved = h('div');
    el.append(ctl, live, h('h3', {}, 'Rekaman tersimpan'), saved);
    let recs = await $.store.get('recs', []);

    const stepsTable = (steps, results) => {
      const tb = h('table', {}, thead('#', 'Langkah', 'Selector', 'Screenshot', results ? 'Replay' : ''));
      steps.forEach((s, i) => {
        const r = results && results[i];
        tb.append(h('tr', {}, h('td', {}, i + 1), h('td', {}, stepLabel(s)), h('td', { class: 'mono' }, s.selector), h('td', {}, s.shot ? h('img', { class: 'shot', src: s.shot, onclick: () => window.open(s.shot) }) : ''),
          h('td', {}, r ? [h('span', { class: 'badge ' + (r.ok ? 'ok' : 'bad') }, r.ok ? 'OK' : 'GAGAL'), r.error ? h('div', { class: 'small muted' }, r.error) : '', r.shot ? h('div', {}, h('img', { class: 'shot', src: r.shot, onclick: () => window.open(r.shot) })) : ''] : '')));
      });
      return tb;
    };

    async function drawCtl() {
      const rec = await $.msg({ t: 'rec:get' });
      ctl.textContent = ''; live.textContent = '';
      const on = rec && rec.on;
      ctl.append(h('div', { class: 'bar' },
        on ? h('button', { class: 'danger', onclick: async () => { await $.msg({ t: 'rec:stop' }); drawCtl(); } }, 'Stop rekaman') :
          h('button', { class: 'primary', onclick: async () => {
            const tab = await chrome.tabs.get($.tabId);
            await $.msg({ t: 'rec:start', tabId: $.tabId, url: tab.url });
            await chrome.tabs.update($.tabId, { active: true }).catch(() => {});
            drawCtl();
          } }, 'Mulai rekam tab target'),
        h('span', { class: 'pill' + (on ? ' on' : '') }, on ? 'MEREKAM' : 'siap'), rec ? h('span', { class: 'muted' }, rec.steps.length + ' langkah') : ''));
      if (rec && rec.steps.length) {
        const name = h('input', { placeholder: 'nama skenario', value: 'Skenario ' + (recs.length + 1) });
        live.append(stepsTable(rec.steps), h('div', { class: 'bar' }, name, h('button', { class: 'primary', disabled: on, onclick: async () => {
          recs.push({ id: DD.uid(), name: name.value, url: rec.url, ts: Date.now(), steps: rec.steps });
          await $.store.set('recs', recs); await $.msg({ t: 'rec:clear' }); drawCtl(); drawSaved();
        } }, 'Simpan skenario'), h('button', { onclick: async () => { await $.msg({ t: 'rec:clear' }); drawCtl(); } }, 'Buang')));
      }
    }

    async function replay(rec, out) {
      const tab = await chrome.tabs.get($.tabId);
      const me = await chrome.tabs.getCurrent();
      await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
      await chrome.tabs.update($.tabId, { url: rec.url, active: true });
      await waitComplete($.tabId, 600);
      const results = [];
      for (let i = 0; i < rec.steps.length; i++) {
        const s = rec.steps[i];
        out.textContent = `Replay langkah ${i + 1}/${rec.steps.length}…`;
        await waitComplete($.tabId, 200);
        let r = null;
        for (let k = 0; k < 12; k++) { r = await $.tabMsg({ t: 'replayStep', step: s }); if (r && !r.__err) break; await sleep(500); }
        if (!r || r.__err) r = { ok: false, error: (r && r.__err) || 'tidak ada respons' };
        await sleep(900);
        const sh = await $.msg({ t: 'shot', tabId: $.tabId });
        results.push({ ...r, shot: sh && sh.img });
        if (!r.ok) break;
      }
      if (me) chrome.tabs.update(me.id, { active: true }).catch(() => {});
      return results;
    }

    function drawSaved() {
      saved.textContent = '';
      if (!recs.length) return saved.append($.empty('Belum ada skenario tersimpan.'));
      for (const rec of recs.slice().reverse()) {
        const out = h('div'), det = h('div');
        saved.append(h('div', { class: 'card' }, h('b', {}, rec.name), h('span', { class: 'muted', style: { marginLeft: '8px' } }, `${rec.steps.length} langkah · ${DD.fmtDate(rec.ts)} · ${rec.url.slice(0, 70)}`),
          h('div', { class: 'bar' },
            h('button', { class: 'primary', onclick: async () => { const r = await replay(rec, out); out.textContent = ''; const all = r.length === rec.steps.length && r.every((x) => x.ok); out.append(h('div', { class: all ? 'ok-box' : 'bad-box' }, all ? 'Semua langkah berhasil' : 'Replay berhenti karena ada langkah gagal'), stepsTable(rec.steps, r)); } }, 'Replay'),
            h('button', { onclick: () => { det.textContent = ''; det.append(stepsTable(rec.steps)); } }, 'Lihat langkah'),
            h('button', { onclick: () => DD.download(rec.name + '.spec.ts', playwright(rec), 'text/plain') }, 'Playwright'),
            h('button', { onclick: () => DD.download(rec.name + '.cy.js', cypress(rec), 'text/plain') }, 'Cypress'),
            h('button', { onclick: () => DD.download(rec.name + '.json', JSON.stringify({ ...rec, steps: rec.steps.map(({ shot, ...s }) => s) }, null, 2)) }, 'JSON'),
            h('button', { class: 'danger sm', onclick: async () => { recs = recs.filter((x) => x.id !== rec.id); await $.store.set('recs', recs); drawSaved(); } }, 'Hapus')), out, det));
      }
    }
    await drawCtl(); drawSaved();
    $.poll(async () => { const r = await $.msg({ t: 'rec:get' }); if (r && r.on) drawCtl(); }, 2000);
  });

  /* ---------- Chaos Lab ---------- */
  $.view('chaos', 'Chaos Lab', 'QA', async (el) => {
    el.append(h('p', { class: 'sub' }, 'Simulasi kondisi buruk via Chrome Debugger Protocol: koneksi lambat/offline, delay, gagal, atau response error tertentu — lalu cek loading & retry aplikasi. Hanya berlaku untuk tab yang di-attach.'));
    const r0 = await $.msg({ t: 'chaos:get' });
    const chaos = r0.chaos;
    chaos.rules = chaos.rules || [];
    const PROFILES = { none: [0, -1, -1, false], offline: [0, -1, -1, true], slow3g: [400, 400, 400, false], fast3g: [150, 1600, 750, false], edge: [840, 240, 200, false], custom: null };
    const prof = h('select', { onchange: () => { const p = PROFILES[prof.value]; if (p) { lat.value = p[0]; dn.value = p[1]; up.value = p[2]; off.checked = p[3]; } } },
      [['none', 'Normal'], ['offline', 'Offline'], ['slow3g', 'Slow 3G'], ['fast3g', 'Fast 3G'], ['edge', 'EDGE'], ['custom', 'Kustom']].map(([v, t]) => h('option', { value: v }, t)));
    const n = chaos.net || {};
    const lat = h('input', { type: 'number', value: n.latency || 0, style: { width: '70px' } }), dn = h('input', { type: 'number', value: n.down ?? -1, style: { width: '80px' } }), up = h('input', { type: 'number', value: n.up ?? -1, style: { width: '80px' } });
    const off = h('input', { type: 'checkbox', checked: !!n.offline });
    const enabled = h('input', { type: 'checkbox', checked: !!chaos.enabled });
    el.append(h('div', { class: 'card' }, h('div', { class: 'bar' }, h('label', {}, enabled, h('b', {}, ' Aktifkan Chaos')), h('span', { class: 'muted' }, '(berlaku pada tab yang di-attach)')),
      h('div', { class: 'bar' }, 'Profil jaringan:', prof, h('label', {}, off, ' offline'), 'latensi (ms)', lat, 'download (kbps)', dn, 'upload (kbps)', up, h('span', { class: 'muted small' }, '-1 = tanpa batas'))));
    const rulesEl = h('div');
    el.append(h('h3', {}, 'Aturan request'), h('div', { class: 'bar' }, 'Preset:',
      ...[['Backend 500', { action: 'status', status: 500, body: '{"error":"Internal Server Error"}' }], ['Timeout', { action: 'fail', errorReason: 'TimedOut' }], ['Lambat 3 dtk', { action: 'delay', delay: 3000 }], ['Flaky 30% (503)', { action: 'status', status: 503, prob: 30, body: '{"error":"Service Unavailable"}' }], ['Gagal 2× lalu sukses (uji retry)', { action: 'fail', errorReason: 'ConnectionReset', failFirst: 2 }], ['404', { action: 'status', status: 404, body: '{"error":"Not Found"}' }], ['Response kosong 200', { action: 'status', status: 200, body: '[]' }]]
        .map(([t, p]) => h('button', { class: 'sm', onclick: () => { chaos.rules.push(newRule(t, p)); drawRules(); } }, t)), h('button', { class: 'sm', onclick: () => { chaos.rules.push(newRule('aturan baru', { action: 'delay', delay: 1000 })); drawRules(); } }, 'Kosong')), rulesEl);
    const newRule = (name, p) => ({ id: DD.uid(), enabled: true, name, method: 'ANY', pattern: '/api/', action: 'delay', delay: 0, status: 500, body: '', errorReason: 'Failed', prob: 100, failFirst: 0, ...p });
    const hits = {};
    function drawRules() {
      rulesEl.textContent = '';
      if (!chaos.rules.length) return rulesEl.append($.empty('Belum ada aturan. Pilih preset di atas. Pattern: substring, wildcard (*), atau /regex/.'));
      for (const r of chaos.rules) {
        const f = (k, type = 'text', w = 100) => h('input', { type, value: r[k], style: { width: w + 'px' }, onchange: (e) => (r[k] = type === 'number' ? +e.target.value : e.target.value) });
        const act = h('select', { onchange: () => { r.action = act.value; drawRules(); } }, [['delay', 'delay lalu lanjut'], ['fail', 'gagalkan request'], ['status', 'balas status kustom']].map(([v, t]) => h('option', { value: v, selected: r.action === v }, t)));
        const meth = h('select', { onchange: () => (r.method = meth.value) }, ['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => h('option', { value: m, selected: r.method === m }, m)));
        const reason = h('select', { onchange: () => (r.errorReason = reason.value) }, ['Failed', 'ConnectionRefused', 'ConnectionReset', 'TimedOut', 'InternetDisconnected', 'NameNotResolved', 'AccessDenied', 'BlockedByClient'].map((m) => h('option', { value: m, selected: r.errorReason === m }, m)));
        const hit = h('span', { class: 'badge', 'data-hit': r.id }, (hits[r.id] || 0) + ' hit');
        rulesEl.append(h('div', { class: 'card' }, h('div', { class: 'bar' }, h('input', { type: 'checkbox', checked: r.enabled, onchange: (e) => (r.enabled = e.target.checked) }), f('name', 'text', 130), meth, 'URL:', f('pattern', 'text', 220), act, hit, h('button', { class: 'sm danger', onclick: () => { chaos.rules = chaos.rules.filter((x) => x !== r); drawRules(); } }, '')),
          h('div', { class: 'bar' }, 'delay (ms):', f('delay', 'number', 80), r.action === 'fail' ? ['alasan:', reason] : '', r.action === 'status' ? ['status:', f('status', 'number', 70), 'body:', f('body', 'text', 300)] : '', 'peluang %:', f('prob', 'number', 60), 'gagalkan N pertama:', f('failFirst', 'number', 60))));
      }
    }
    drawRules();
    const msg = h('span', { class: 'muted' });
    el.append(h('div', { class: 'bar' }, h('button', { class: 'primary', onclick: async () => {
      chaos.enabled = enabled.checked;
      chaos.net = { offline: off.checked, latency: +lat.value || 0, down: +dn.value, up: +up.value };
      if (!$.attached) { const a = await $.msg({ t: 'attach', tabId: $.tabId }); if (a && a.error) return (msg.textContent = a.error); }
      await $.msg({ t: 'chaos:set', chaos });
      await $.refreshStatus();
      msg.textContent = chaos.enabled ? 'Chaos aktif — reload tab target untuk menguji ulang' : 'Chaos dimatikan';
    } }, 'Terapkan'), h('button', { onclick: () => chrome.tabs.reload($.tabId) }, 'Reload tab target'), msg),
      h('div', { class: 'card muted small' }, 'Tips uji: (1) "Gagal 2× lalu sukses" untuk memastikan retry/backoff berjalan; (2) "Timeout" / Offline untuk cek pesan error & skeleton loading; (3) "Lambat 3 dtk" untuk cek spinner & race condition; (4) response 200 `[]` untuk cek empty state. Catatan: Fetch interception tidak menyentuh WebSocket / request dari service worker.'));
    $.poll(async () => { const r = await $.msg({ t: 'chaos:get' }); if (!r) return; Object.assign(hits, r.hits); rulesEl.querySelectorAll('[data-hit]').forEach((b) => (b.textContent = (hits[b.dataset.hit] || 0) + ' hit')); }, 1500);
  });
})();

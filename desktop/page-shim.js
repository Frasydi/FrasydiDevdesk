/* Disuntik ke dunia terisolasi 'dd' di tab Chrome/Edge: menggantikan chrome.runtime & chrome.storage lewat binding CDP. */
const pend = new Map(), listeners = [];
let seq = 0;
const call = (o) => new Promise((res) => { const id = ++seq; pend.set(id, res); window.__ddsend(JSON.stringify({ id, ...o })); });
Object.defineProperty(window, '__ddReply', { value: (id, v) => { const r = pend.get(id); if (r) { pend.delete(id); r(v); } } });
Object.defineProperty(window, '__ddDeliver', {
  value: (msg) => new Promise((res) => {
    let done = false, wait = false;
    const reply = (v) => { if (!done) { done = true; res(v === undefined ? null : v); } };
    for (const f of listeners) { try { if (f(msg, {}, reply) === true) wait = true; } catch (e) { console.error(e); } }
    if (!wait && !done) reply(undefined);
  }),
});
const listOf = (k) => (k === undefined || k === null ? null : typeof k === 'string' ? [k] : Array.isArray(k) ? k : Object.keys(k));
const area = (name) => ({
  async get(keys) {
    const out = await call({ k: 'st', op: 'get', area: name, a: listOf(keys) }) || {};
    if (keys && typeof keys === 'object' && !Array.isArray(keys)) for (const k of Object.keys(keys)) if (!(k in out)) out[k] = keys[k];
    return out;
  },
  set: (o) => call({ k: 'st', op: 'set', area: name, a: o }).then(() => {}),
  remove: (k) => call({ k: 'st', op: 'remove', area: name, a: listOf(k) }).then(() => {}),
});
Object.defineProperty(window, 'chrome', {
  configurable: true, writable: true,
  value: {
    runtime: { id: 'frasydi-desk', sendMessage: (m) => call({ k: 'msg', m }), onMessage: { addListener: (f) => { listeners.push(f); } } },
    storage: { local: area('local'), session: area('session') },
  },
});

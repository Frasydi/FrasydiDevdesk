/* Pengganti chrome.* untuk Frasydi Desk desktop: semua panggilan diteruskan ke proses utama lewat IPC. */
const { ipcRenderer } = require('electron');

const localReqs = new Map(); // key 'reqs:*' hanya hidup di memori renderer ini (besar & id tab tidak stabil)
const isLocal = (k) => k.startsWith('reqs:');

function makeChrome() {
  const msgListeners = [], dbgEvent = [], dbgDetach = [], tabRemoved = [];

  ipcRenderer.on('rt:msg', (_e, { rid, msg, sender }) => {
    let responded = false, wait = false;
    const reply = (v) => { if (responded) return; responded = true; ipcRenderer.send('rt:reply', rid, v === undefined ? null : v); };
    for (const fn of msgListeners) {
      try { if (fn(msg, sender || {}, reply) === true) wait = true; } catch (e) { console.error(e); }
    }
    if (!wait && !responded) reply(undefined);
  });
  ipcRenderer.on('dbg:event', (_e, src, method, params) => dbgEvent.forEach((f) => { try { f(src, method, params); } catch (e) { console.error(e); } }));
  ipcRenderer.on('dbg:detach', (_e, src) => dbgDetach.forEach((f) => { try { f(src, 'target_closed'); } catch (e) { console.error(e); } }));
  ipcRenderer.on('tabs:removed', (_e, id) => tabRemoved.forEach((f) => { try { f(id); } catch (e) { console.error(e); } }));

  const area = (name) => ({
    async get(keys) {
      if (keys === undefined) keys = null;
      const list = keys === null ? null : typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
      const out = {};
      const remote = list === null ? null : list.filter((k) => !isLocal(k));
      if (list) for (const k of list) if (isLocal(k) && localReqs.has(k)) out[k] = localReqs.get(k);
      Object.assign(out, await ipcRenderer.invoke('st:get', name, remote));
      if (keys && typeof keys === 'object' && !Array.isArray(keys)) for (const k of Object.keys(keys)) if (!(k in out)) out[k] = keys[k];
      return out;
    },
    async set(obj) {
      const rest = {};
      for (const [k, v] of Object.entries(obj)) { if (isLocal(k)) localReqs.set(k, v); else rest[k] = v; }
      if (Object.keys(rest).length) await ipcRenderer.invoke('st:set', name, rest);
    },
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      list.filter(isLocal).forEach((k) => localReqs.delete(k));
      const rest = list.filter((k) => !isLocal(k));
      if (rest.length) await ipcRenderer.invoke('st:remove', name, rest);
    },
  });

  return {
    runtime: {
      id: 'frasydi-desk',
      getURL: (p) => 'fdesk://app/' + String(p).replace(/^\//, ''),
      sendMessage: (msg) => ipcRenderer.invoke('rt:send', msg),
      onMessage: { addListener: (f) => { msgListeners.push(f); } },
    },
    storage: { local: area('local'), session: area('session') },
    tabs: {
      query: (q) => ipcRenderer.invoke('tabs:query', q || {}),
      get: (id) => ipcRenderer.invoke('tabs:get', id),
      getCurrent: async () => ({ id: -1, windowId: 1 }),
      update: (id, props) => ipcRenderer.invoke('tabs:update', id, props || {}),
      reload: (id) => ipcRenderer.invoke('tabs:reload', id),
      create: (props) => ipcRenderer.invoke('tabs:create', props || {}),
      sendMessage: (id, msg) => ipcRenderer.invoke('tabs:send', id, msg),
      captureVisibleTab: (_w, opts) => ipcRenderer.invoke('tabs:capture', opts || {}),
      onRemoved: { addListener: (f) => { tabRemoved.push(f); } },
    },
    windows: { update: async () => ({}) },
    commands: { onCommand: { addListener: () => {} } },
    cookies: { getAll: (d) => ipcRenderer.invoke('ck:getAll', d || {}) },
    declarativeNetRequest: { updateSessionRules: (o) => ipcRenderer.invoke('dnr:update', o || {}) },
    debugger: {
      getTargets: () => ipcRenderer.invoke('dbg:targets'),
      attach: (t, v) => ipcRenderer.invoke('dbg:attach', t.tabId, v),
      detach: (t) => ipcRenderer.invoke('dbg:detach', t.tabId),
      sendCommand: (t, method, params) => ipcRenderer.invoke('dbg:send', t.tabId, method, params || {}),
      onEvent: { addListener: (f) => { dbgEvent.push(f); } },
      onDetach: { addListener: (f) => { dbgDetach.push(f); } },
    },
  };
}

module.exports = { makeChrome };

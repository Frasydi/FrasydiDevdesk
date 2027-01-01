const { ipcRenderer } = require('electron');
const { makeChrome } = require('./shim');

// Dashboard adalah halaman lokal tepercaya (contextIsolation mati) jadi shim dipasang langsung.
Object.defineProperty(window, 'chrome', { value: makeChrome(), configurable: true, writable: true });

const inv = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
const sub = (ch) => (cb) => { ipcRenderer.on(ch, (_e, ...a) => cb(...a)); };

window.dd = {
  desktop: true,
  paths: ipcRenderer.sendSync('app:paths'),
  fs: {
    openFolder: inv('fs:openFolder'), readDir: inv('fs:readDir'), readFile: inv('fs:readFile'), writeFile: inv('fs:writeFile'),
    create: inv('fs:create'), rename: inv('fs:rename'), remove: inv('fs:remove'),
  },
  term: {
    create: inv('term:create'), write: (id, d) => ipcRenderer.send('term:write', id, d),
    resize: (id, c, r) => ipcRenderer.send('term:resize', id, c, r), kill: (id) => ipcRenderer.send('term:kill', id),
    onData: sub('term:data'), onExit: sub('term:exit'),
  },
  apps: { list: inv('apps:list'), icon: inv('apps:icon'), launch: inv('apps:launch'), pick: inv('apps:pick') },
  media: { state: inv('media:state'), cmd: inv('media:cmd'), lyrics: inv('media:lyrics') },
  capture: inv('win:capture'),
  google: { auth: inv('google:auth'), http: inv('google:http') },
  gh: inv('gh:api'),
  copilot: inv('ai:copilot'),
  tvSource: inv('tv:sourceId'),
  screenSources: inv('screen:sources'),
  pickScreen: inv('screen:pick'),
  log: (line) => ipcRenderer.send('dd:log', line),
  update: { get: inv('upd:get'), install: inv('upd:install'), onState: sub('upd:state') },
  onBackground: sub('win:background'),
  voice: { room: (on) => ipcRenderer.send('voice:room', !!on) },
  vcam: (on) => ipcRenderer.send('vcam:on', !!on),
  cam: { status: inv('cam:status'), install: inv('cam:install'), uninstall: inv('cam:uninstall'), on: inv('cam:on'), frame: inv('cam:frame') },
  browser: {
    setActive: (id) => ipcRenderer.send('br:active', id),
    onNewTab: sub('br:newtab'), onActivate: sub('br:activate'),
  },
};

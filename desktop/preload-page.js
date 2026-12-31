/* Preload untuk tab browser tertanam: menjalankan content script ekstensi (main.js di MAIN world, util.js + content.js di dunia terisolasi). */
const { webFrame, ipcRenderer } = require('electron');
const fs = require('fs');
const path = require('path');
const { makeChrome } = require('./shim');

const WEB = path.join(__dirname, 'web');
const ROOT = fs.existsSync(WEB) ? WEB : path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

Object.defineProperty(globalThis, 'chrome', { value: makeChrome(), configurable: true, writable: true });

try { webFrame.executeJavaScript(read('content/main.js')); } catch (e) { console.error('main.js', e); }

// kamera game: jembatan antara halaman (MAIN world) dan ruangan 3D di webview host
window.addEventListener('message', (e) => { if (e.data && e.data.ddvcam === 'up') ipcRenderer.sendToHost('vcam', e.data.m); });
ipcRenderer.on('vcam', (_e, m) => window.postMessage({ ddvcam: 'down', m }, '*'));
try { webFrame.executeJavaScript(fs.readFileSync(path.join(__dirname, 'vcam-page.js'), 'utf8')); } catch (e) { console.error('vcam-page.js', e); }

const runContent = () => {
  try { (0, eval)(read('lib/util.js') + '\n' + read('content/content.js')); } catch (e) { console.error('content.js', e); }
};
if (document.documentElement) runContent();
else {
  const mo = new MutationObserver(() => { if (document.documentElement) { mo.disconnect(); runContent(); } });
  mo.observe(document, { childList: true });
}

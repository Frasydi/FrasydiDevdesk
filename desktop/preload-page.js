/* Preload untuk tab browser tertanam: menjalankan content script ekstensi (main.js di MAIN world, util.js + content.js di dunia terisolasi). */
const { webFrame } = require('electron');
const fs = require('fs');
const path = require('path');
const { makeChrome } = require('./shim');

const WEB = path.join(__dirname, 'web');
const ROOT = fs.existsSync(WEB) ? WEB : path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

Object.defineProperty(globalThis, 'chrome', { value: makeChrome(), configurable: true, writable: true });

try { webFrame.executeJavaScript(read('content/main.js')); } catch (e) { console.error('main.js', e); }

const runContent = () => {
  try { (0, eval)(read('lib/util.js') + '\n' + read('content/content.js')); } catch (e) { console.error('content.js', e); }
};
if (document.documentElement) runContent();
else {
  const mo = new MutationObserver(() => { if (document.documentElement) { mo.disconnect(); runContent(); } });
  mo.observe(document, { childList: true });
}

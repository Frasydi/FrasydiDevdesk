const { makeChrome } = require('./shim');
window.chrome = makeChrome();

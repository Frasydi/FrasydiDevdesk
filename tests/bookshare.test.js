const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'bookshare.js'), 'utf8');

// dua aplikasi (tuan rumah & tamu) dengan data channel tiruan yang saling terhubung
function pair(shelf, files) {
  const apps = {}, channels = [];
  class Channel {
    readyState = 'connecting'; bufferedAmount = 0;
    send(data) { const o = this.other; queueMicrotask(() => o.onmessage({ data })); }
    addEventListener() {}
  }
  class PC {
    createDataChannel() { const c = new Channel(); channels.push(c); return c; }
    async createOffer() { return { type: 'offer' }; }
    async createAnswer() { return { type: 'answer' }; }
    async setLocalDescription(d) { this.localDescription = d; }
    async setRemoteDescription(d) {
      this.remoteDescription = d;
      if (d.type !== 'answer') { this.pending = true; apps.guestPc = this; return; }
      const a = channels.at(-1), b = new Channel();
      a.other = b; b.other = a; a.readyState = b.readyState = 'open';
      apps.guestPc.ondatachannel({ channel: b }); a.onopen();
    }
    close() {}
  }
  for (const [id, own] of [['h', true], ['g', false]]) {
    const ticks = [], app = apps[id] = { events: [] };
    const window = {
      DDMulti: {
        status: 'online', room: { kind: 'house', own }, players: [{ id: 'h' }, { id: 'g' }], log() {},
        send: (m) => apps[m.to].window.DDBookShare.rtc({ from: id, data: m.data }),
      },
      DDBooks: {
        setRemote: (s) => { app.source = s; },
        local: { list: async () => shelf, file: async (f) => files[f] },
      },
    };
    app.window = window;
    vm.runInNewContext(SRC, {
      window, RTCPeerConnection: PC, Blob, TextEncoder, CustomEvent: class { constructor(t, o) { this.detail = o.detail; } },
      dispatchEvent: (e) => app.events.push(e.detail), setInterval: (fn) => ticks.push(fn),
      createImageBitmap: async () => { throw new Error('tanpa kanvas'); }, fetch,
    });
    window.DDBookShare.joined([], id);
    app.tick = ticks[0];
  }
  return apps;
}
const until = async (ok) => { for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(ok()); };

test('tamu melihat rak tuan rumah dan mengunduh isi bukunya', async () => {
  const pdf = new Uint8Array(40000).map((_, i) => i % 251);
  const shelf = [{ id: 'b1', title: 'Buku host', pages: 3, aspect: 0.7, color: '#123456' }];
  const apps = pair(shelf, { b1: new Blob([pdf]) });
  apps.g.tick(); apps.h.tick();
  assert.strictEqual((await apps.g.source.list()).length, 0);
  await until(() => apps.g.events.length);
  const [book] = await apps.g.source.list();
  assert.strictEqual(book.title, 'Buku host');

  let part = 0;
  const blob = await apps.g.source.file('b1', (p) => { part = p; });
  assert.deepStrictEqual(new Uint8Array(await blob.arrayBuffer()), pdf);
  assert.strictEqual(part, 1);
  await assert.rejects(apps.g.source.file('hilang'), /sudah tidak ada/);
});

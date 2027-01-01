const test = require('node:test');
const assert = require('node:assert');
const { boxes, defragment } = require('../mp4fix.js');

const u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type), body]); };

// satu trek, dua fragmen; fragmen kedua mulai 50 tik lebih lambat dari akhir fragmen pertama
function fragmented() {
  const ftyp = box('ftyp', Buffer.from('isom'));
  const moov = box('moov',
    box('mvhd', u32(0, 0, 0, 1000, 0)),
    box('trak', box('tkhd', u32(0, 0, 0, 1, 0, 0)), box('mdia', box('mdhd', u32(0, 0, 0, 100, 0)), box('minf', box('stbl', box('stsd', u32(0, 0)))))),
    box('mvex', box('trex', u32(0, 1, 1, 0, 0, 0))));
  const fragment = (time, data) => {
    const make = (offset) => box('moof', box('traf', box('tfhd', u32(0x20000, 1)), box('tfdt', u32(0, time)),
      box('trun', u32(0x701, data.length, offset, ...data.flatMap((s, i) => [100, s.length, i ? 0x10000 : 0])))));
    return Buffer.concat([make(make(0).length + 8), box('mdat', ...data.map((s) => Buffer.from(s)))]);
  };
  return Buffer.concat([ftyp, moov, fragment(0, ['aaa', 'bb']), fragment(250, ['cccc'])]);
}

test('MP4 terfragmentasi disusun ulang dengan durasi, tabel sampel, dan data yang benar', () => {
  const out = Buffer.from(defragment(new Uint8Array(fragmented())));
  const d = new DataView(out.buffer, out.byteOffset, out.length);
  const find = (type, start, end) => {
    for (const b of boxes(d, start, end)) {
      if (b.type === type) return b;
      const inner = ['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(b.type) && find(type, b.body, b.end);
      if (inner) return inner;
    }
  };
  const words = (type, from = 4) => { const b = find(type), list = []; for (let at = b.body + from; at < b.end; at += 4) list.push(d.getUint32(at)); return list; };
  assert.deepStrictEqual(boxes(d).map((b) => b.type), ['ftyp', 'moov', 'mdat']);
  assert.strictEqual(find('mvex'), undefined);
  assert.strictEqual(words('mvhd', 16)[0], 3500);
  assert.strictEqual(words('tkhd', 20)[0], 3500);
  assert.strictEqual(words('mdhd', 16)[0], 350);
  assert.deepStrictEqual(words('stts'), [2, 1, 100, 1, 150, 1, 100].map((n, i) => (i ? n : 3)));
  assert.deepStrictEqual(words('stsz'), [0, 3, 3, 2, 4]);
  assert.deepStrictEqual(words('stss'), [2, 1, 3]);
  const [count, first, second] = words('stco');
  assert.strictEqual(count, 2);
  assert.strictEqual(out.toString('latin1', first, first + 5), 'aaabb');
  assert.strictEqual(out.toString('latin1', second, second + 4), 'cccc');
});

test('file yang bukan MP4 terfragmentasi dibiarkan', () => {
  const plain = new Uint8Array(box('ftyp', Buffer.from('isom')));
  assert.strictEqual(defragment(plain), plain);
});

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');
const B = require('../books.js');

test('buku tanpa rak atau raknya sudah dihapus masuk rak utama', () => {
  const ids = ['rak-a', 'rak-b'];
  assert.strictEqual(B.shelfOf({ shelf: 'rak-b' }, ids), 'rak-b');
  assert.strictEqual(B.shelfOf({ shelf: 'rak-hilang' }, ids), 'stack');
  assert.strictEqual(B.shelfOf({}, ids), 'stack');
  // rak utama dihapus: buku dititipkan ke rak lain
  assert.strictEqual(B.shelfOf({ shelf: 'stack' }, ids, 'rak-a'), 'rak-a');
  assert.strictEqual(B.shelfOf({ shelf: 'rak-b' }, ids, 'rak-a'), 'rak-b');
});

test('setiap halaman PDF muncul tepat sekali di bentangannya', () => {
  for (const n of [1, 2, 3, 10, 11]) {
    const seen = [];
    for (let s = 0; s < B.spreadCount(n); s++) {
      const [l, r] = B.spreadPages(s, n);
      assert.ok(l === 0 || l % 2 === 0, 'halaman genap di kiri');
      assert.ok(r === 0 || r % 2 === 1, 'halaman ganjil di kanan');
      assert.ok(l || r, 'tak ada bentangan kosong');
      [l, r].filter(Boolean).forEach((p) => { seen.push(p); assert.strictEqual(B.spreadOfPage(p, n), s); });
    }
    assert.deepStrictEqual(seen, Array.from({ length: n }, (_, i) => i + 1));
  }
  assert.deepStrictEqual(B.spreadPages(-1, 5), [0, 0]);
});

test('halaman dimuat tanpa mengubah rasio', () => {
  const r = B.contain(200, 100, 100, 100);
  assert.deepStrictEqual(r, { x: 0, y: 25, w: 100, h: 50 });
});

test('lembar rata di awal dan akhir balikan, tak pernah menembus buku', () => {
  for (const dir of [1, -1]) {
    for (const [theta, sign] of [[0, 1], [Math.PI, -1]]) {
      const tip = B.leafShape(theta, 0.9, dir, 24).at(-1);
      assert.ok(Math.abs(tip[0] - sign) < 1e-9 && Math.abs(tip[1]) < 1e-9);
    }
    for (let t = 0; t <= Math.PI; t += 0.1) assert.ok(B.leafShape(t, 0.9, dir, 24).every(([, z]) => z >= -1e-9));
  }
});

test('buku yang dibawa muat di layar dan tidak menutupi bidik', () => {
  const tan = Math.tan((13 * Math.PI) / 180);
  for (const aspect of [0.6, 1, 16 / 9, 3]) for (const W of [0.8, 1.41, 4.4]) for (const big of [false, true]) for (const closed of [false, true]) {
    const v = B.heldView(W, aspect, big, closed), halfH = v.d * tan, halfW = halfH * aspect;
    const top = (1 - v.y) / halfH, bottom = (-1 - v.y) / halfH;
    assert.ok(top < 1 && bottom > -1, 'tinggi muat');
    assert.ok((closed ? W / 2 : W) < halfW, 'lebar muat');
    if (!big) assert.ok(top < 0, 'di bawah tengah layar');
  }
});

test('info buku pemain lain divalidasi', () => {
  assert.deepStrictEqual(B.bookInfo({ title: 'a'.repeat(99), color: '#112233', x: 1 }), { title: 'a'.repeat(60), color: '#112233' });
  for (const bad of [null, { off: true }, { title: 'a', color: 'red' }, { title: 5, color: '#112233' }]) assert.strictEqual(B.bookInfo(bad), null);
});

test('punggung buku: rak terisi sesuai jumlah buku, pindah baris, berhenti saat penuh', () => {
  const rows = [[1, 0, 0.1], [0.5, 0, 0.1]], books = [1, 2, 3, 4, 5, 6].map((id) => ({ id: String(id), pages: 0 }));
  assert.deepStrictEqual(B.shelfSlots([], rows), []);
  const slots = B.shelfSlots(books, rows);
  assert.deepStrictEqual(slots.map((s) => [s.book.id, s.y]), [['1', 1], ['2', 1], ['3', 0.5], ['4', 0.5]]);
  assert.ok(slots.every((s) => s.x - s.t / 2 >= 0 && s.x + s.t / 2 <= 0.1));
});

test('pdf.js bawaan membaca jumlah & ukuran halaman', async () => {
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 300]>>'];
  let pdf = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const n = pdf.length; pdf += `${i + 1} 0 obj${o}endobj\n`; return n; });
  const xref = pdf.length;
  pdf += `xref\n0 5\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 5/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  const lib = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'pdfjs', 'pdf.min.mjs')).href);
  lib.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(__dirname, '..', 'lib', 'pdfjs', 'pdf.worker.min.mjs')).href;
  const task = lib.getDocument({ data: new Uint8Array(Buffer.from(pdf)), useWasm: false });
  const doc = await task.promise;
  assert.strictEqual(doc.numPages, 2);
  const v = (await doc.getPage(2)).getViewport({ scale: 1 });
  assert.deepStrictEqual([v.width, v.height], [400, 300]);
  await task.destroy();
});
test('mode satu halaman memusatkan satu sisi dan zoom mendekatkan kamera', () => {
  const tan = Math.tan((13 * Math.PI) / 180);
  for (const aspect of [0.6, 1, 16 / 9]) for (const W of [0.8, 1.41]) {
    const l = B.heldView(W, aspect, false, false, 26, { focus: true, side: -1 }), r = B.heldView(W, aspect, false, false, 26, { focus: true, side: 1 });
    assert.equal(l.x, -W / 2); assert.equal(r.x, W / 2);
    assert.ok(W / 2 < l.d * tan * aspect, 'satu halaman muat');
    assert.ok(l.d < B.heldView(W, aspect, false, false).d * 1.01 || aspect < 1);
    const z = B.heldView(W, aspect, false, false, 26, { zoom: 2 }), n = B.heldView(W, aspect, false, false);
    assert.ok(Math.abs(z.d - n.d / 2) < 1e-9);
  }
});

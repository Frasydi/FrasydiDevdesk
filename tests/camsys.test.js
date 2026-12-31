const test = require('node:test');
const assert = require('node:assert');
const { flipRows, rgbaToYuyv, winScript, winSender, W, H } = require('../desktop/camsys.js');

test('flipRows membalik urutan baris', () => {
  const src = Buffer.from([1, 1, 1, 1, 2, 2, 2, 2]);
  assert.deepStrictEqual([...flipRows(src, 1, 2)], [2, 2, 2, 2, 1, 1, 1, 1]);
});

test('rgbaToYuyv: hitam, putih, merah', () => {
  const px = (...c) => Buffer.from([...c, 255, ...c, 255]);
  assert.deepStrictEqual([...rgbaToYuyv(px(0, 0, 0), 2, 1)], [16, 128, 16, 128]);
  assert.deepStrictEqual([...rgbaToYuyv(px(255, 255, 255), 2, 1)], [235, 128, 235, 128]);
  assert.deepStrictEqual([...rgbaToYuyv(px(255, 0, 0), 2, 1)], [82, 90, 82, 240]);
});

test('skrip pasang menyalin kedua DLL dan memberi nama kamera', () => {
  const s = winScript("C:\\it's\\vendor", true);
  assert.match(s, /it''s/);
  assert.match(s, /UnityCaptureFilter32\.dll/);
  assert.match(s, /UnityCaptureFilter64\.dll/);
  assert.match(s, /UnityCaptureName=Kamera Game/);
  assert.match(winScript('x', false), /'\/u'/);
});

let koffi = null;
try { koffi = require('../desktop/node_modules/koffi'); } catch { /* dependensi desktop belum dipasang */ }

// penerima tiruan dengan urutan pembuatan objek yang sama seperti filter UnityCapture
test('winSender mengirim frame lewat shared memory', { skip: process.platform !== 'win32' || !koffi }, () => {
  const k = koffi.load('kernel32.dll'), f = (name, ret, args) => k.func('__stdcall', name, ret, args);
  const CreateMutex = f('CreateMutexA', 'uintptr_t', ['void *', 'int', 'str']);
  const CreateEvent = f('CreateEventA', 'uintptr_t', ['void *', 'int', 'int', 'str']);
  const OpenEvent = f('OpenEventA', 'uintptr_t', ['uint32', 'int', 'str']);
  const CreateMapping = f('CreateFileMappingA', 'uintptr_t', ['intptr_t', 'void *', 'uint32', 'uint32', 'uint32', 'str']);
  const MapView = f('MapViewOfFile', 'uintptr_t', ['uintptr_t', 'uint32', 'uint32', 'uint32', 'size_t']);
  const Unmap = f('UnmapViewOfFile', 'int', ['uintptr_t']);
  const Close = f('CloseHandle', 'int', ['uintptr_t']);
  const Wait = f('WaitForSingleObject', 'uint32', ['uintptr_t', 'uint32']);
  const SetEvent = f('SetEvent', 'int', ['uintptr_t']);
  const Read = f('RtlMoveMemory', 'void', [koffi.out('void *'), 'uintptr_t', 'size_t']);
  const Write = f('RtlMoveMemory', 'void', ['uintptr_t', 'void *', 'size_t']);

  const names = `DDTest${process.pid}_`, size = 32 + W * H * 4;
  const rgba = Buffer.alloc(W * H * 4);
  rgba.set([10, 20, 30, 255], 0); // piksel kiri atas
  const sender = winSender(koffi, names);
  const handles = [];
  let view = 0;
  try {
    assert.strictEqual(sender.send(rgba), false); // belum ada penerima
    handles.push(CreateMutex(null, 0, names + 'Mutx'));
    assert.ok(!OpenEvent(2, 0, names + 'Want'));
    assert.strictEqual(sender.send(rgba), false); // pengirim baru menyiapkan Want
    const want = OpenEvent(2, 0, names + 'Want');
    assert.ok(want);
    const sent = CreateEvent(null, 0, 0, names + 'Sent');
    const map = CreateMapping(-1, null, 4, 0, size, names + 'Data');
    handles.push(want, sent, map);
    view = MapView(map, 2, 0, 0, 0);
    const max = Buffer.alloc(4); max.writeUInt32LE(W * H * 4);
    Write(view, max, 4);

    SetEvent(want);
    assert.strictEqual(sender.send(rgba), true);
    assert.strictEqual(Wait(sent, 0), 0);
    const got = Buffer.alloc(size);
    Read(got, view, size);
    assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7].map((i) => got.readInt32LE(i * 4)), [W, H, W, 0, 1, 0, 1000]);
    assert.deepStrictEqual([...got.subarray(32 + (H - 1) * W * 4, 32 + (H - 1) * W * 4 + 4)], [10, 20, 30, 255]);
  } finally {
    sender.close();
    if (view) Unmap(view);
    handles.forEach((h) => Close(h));
  }
});

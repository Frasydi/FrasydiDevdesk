/* Kamera virtual sistem "Kamera Game": terlihat di Chrome/Zoom/Discord mana pun.
   Windows: filter DirectShow UnityCapture + shared memory. Linux: v4l2loopback. */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const NAME = 'Kamera Game';
const W = 640, H = 360;

/* ---------- konversi piksel ---------- */
// filter DirectShow membaca gambar dari baris paling bawah
function flipRows(src, w, h, out) {
  const row = w * 4, dst = out || Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) dst.set(src.subarray(y * row, (y + 1) * row), (h - 1 - y) * row);
  return dst;
}

// BT.601 rentang terbatas, dua piksel berbagi U/V
function rgbaToYuyv(src, w, h, out) {
  const dst = out || Buffer.alloc(w * h * 2);
  for (let i = 0, o = 0; i < w * h * 4; i += 8, o += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2], r2 = src[i + 4], g2 = src[i + 5], b2 = src[i + 6];
    const ar = (r + r2) >> 1, ag = (g + g2) >> 1, ab = (b + b2) >> 1;
    dst[o] = ((66 * r + 129 * g + 25 * b + 128) >> 8) + 16;
    dst[o + 1] = ((-38 * ar - 74 * ag + 112 * ab + 128) >> 8) + 128;
    dst[o + 2] = ((66 * r2 + 129 * g2 + 25 * b2 + 128) >> 8) + 16;
    dst[o + 3] = ((112 * ar - 94 * ag - 18 * ab + 128) >> 8) + 128;
  }
  return dst;
}

const run = (file, args) => new Promise((resolve, reject) => {
  execFile(file, args, { windowsHide: true, timeout: 600000 }, (err, stdout, stderr) => (err ? reject(Object.assign(err, { stderr })) : resolve(stdout)));
});

/* ---------- Windows ---------- */
const CLSID = '{5C2CD55C-92AD-4999-8666-912BD3E70010}';
const psq = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const encodePs = (s) => Buffer.from(s, 'utf16le').toString('base64');

// skrip yang dijalankan dengan hak admin; DLL disalin ke Program Files supaya path-nya tetap dan tak bisa ditimpa user biasa
function winScript(vendorDir, install) {
  const lines = [
    "$ErrorActionPreference = 'Stop'",
    "$dst = Join-Path $env:ProgramFiles 'Frasydi Desk Camera'",
  ];
  if (install) lines.push('New-Item -ItemType Directory -Force $dst | Out-Null');
  for (const [n, sys] of [[32, 'SysWOW64'], [64, 'System32']]) {
    const dll = `UnityCaptureFilter${n}.dll`;
    if (install) lines.push(`Copy-Item ${psq(path.join(vendorDir, dll))} $dst -Force`);
    lines.push(`$d = Join-Path $dst '${dll}'`);
    const args = install ? `'/s', ('"' + $d + '"'), '"/i:UnityCaptureName=${NAME}"'` : `'/s', '/u', ('"' + $d + '"')`;
    lines.push(`if (Test-Path $d) { $p = Start-Process "$env:SystemRoot\\${sys}\\regsvr32.exe" -ArgumentList ${args} -Wait -PassThru; if ($p.ExitCode) { exit $p.ExitCode } }`);
  }
  if (!install) lines.push('Remove-Item $dst -Recurse -Force -ErrorAction SilentlyContinue');
  return lines.join('\n');
}

async function winElevate(script) {
  const outer = `$ErrorActionPreference = 'Stop'\n$p = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${encodePs(script)}'\nexit $p.ExitCode`;
  try {
    await run('powershell.exe', ['-NoProfile', '-EncodedCommand', encodePs(outer)]);
  } catch (e) {
    throw new Error('Pemasangan dibatalkan atau gagal. Setujui permintaan izin admin, dan tutup aplikasi yang sedang memakai kamera.');
  }
}

async function winInstalled() {
  try {
    const out = await run('reg.exe', ['query', `HKCR\\CLSID\\${CLSID}\\InprocServer32`, '/ve']);
    const m = /REG_SZ\s+(.+)/.exec(out);
    return !!m && fs.existsSync(m[1].trim());
  } catch { return false; }
}

// pengirim frame sesuai protokol shared.inl milik UnityCapture
function winSender(koffi, names = 'UnityCapture_') {
  const k = koffi.load('kernel32.dll');
  const f = (sig) => k.func('__stdcall', ...sig);
  const OpenMutex = f(['OpenMutexA', 'uintptr_t', ['uint32', 'int', 'str']]);
  const CreateEvent = f(['CreateEventA', 'uintptr_t', ['void *', 'int', 'int', 'str']]);
  const OpenEvent = f(['OpenEventA', 'uintptr_t', ['uint32', 'int', 'str']]);
  const OpenMapping = f(['OpenFileMappingA', 'uintptr_t', ['uint32', 'int', 'str']]);
  const MapView = f(['MapViewOfFile', 'uintptr_t', ['uintptr_t', 'uint32', 'uint32', 'uint32', 'size_t']]);
  const Unmap = f(['UnmapViewOfFile', 'int', ['uintptr_t']]);
  const Close = f(['CloseHandle', 'int', ['uintptr_t']]);
  const Wait = f(['WaitForSingleObject', 'uint32', ['uintptr_t', 'uint32']]);
  const Release = f(['ReleaseMutex', 'int', ['uintptr_t']]);
  const SetEvent = f(['SetEvent', 'int', ['uintptr_t']]);
  const Write = f(['RtlMoveMemory', 'void', ['uintptr_t', 'void *', 'size_t']]);
  const ReadU32 = k.func('__stdcall', 'RtlMoveMemory', 'void', [koffi.out('void *'), 'uintptr_t', 'size_t']);
  const h = { mutex: 0, want: 0, sent: 0, map: 0, view: 0 };
  const head = Buffer.alloc(28), max = Buffer.alloc(4), flipped = Buffer.alloc(W * H * 4);
  let wantedAt = 0;

  // urutannya penting: penerima baru membuat event Sent & mapping setelah event Want milik pengirim ada
  function open() {
    if (h.view) return true;
    h.mutex = h.mutex || OpenMutex(0x00100000, 0, names + 'Mutx');
    if (!h.mutex) return false;
    h.want = h.want || CreateEvent(null, 0, 0, names + 'Want');
    h.sent = h.sent || OpenEvent(0x0002, 0, names + 'Sent');
    h.map = h.map || OpenMapping(0x0002, 0, names + 'Data');
    if (h.want && h.sent && h.map) h.view = MapView(h.map, 0x0002, 0, 0, 0);
    return !!h.view;
  }

  return {
    // mengembalikan true bila ada aplikasi yang sedang membaca kamera
    send(rgba) {
      if (!open()) return false;
      const lock = Wait(h.mutex, 30);
      if (lock !== 0 && lock !== 0x80) return Date.now() - wantedAt < 1500;
      try {
        ReadU32(max, h.view, 4);
        if (max.readUInt32LE(0) < flipped.length) return false;
        flipRows(rgba, W, H, flipped);
        // width, height, stride (piksel), format RGBA8, resize linear, tanpa mirror, timeout ms
        [W, H, W, 0, 1, 0, 1000].forEach((v, i) => head.writeInt32LE(v, i * 4));
        Write(h.view + (typeof h.view === 'bigint' ? 4n : 4), head, head.length);
        Write(h.view + (typeof h.view === 'bigint' ? 32n : 32), flipped, flipped.length);
      } finally { Release(h.mutex); }
      SetEvent(h.sent);
      if (Wait(h.want, 0) === 0) wantedAt = Date.now();
      return Date.now() - wantedAt < 1500;
    },
    close() {
      if (h.view) Unmap(h.view);
      for (const key of ['map', 'sent', 'want', 'mutex']) if (h[key]) Close(h[key]);
      h.mutex = h.want = h.sent = h.map = h.view = 0;
      wantedAt = 0;
    },
  };
}

/* ---------- Linux ---------- */
function linuxDevice(sys = '/sys/class/video4linux') {
  try {
    for (const d of fs.readdirSync(sys)) {
      if (fs.readFileSync(path.join(sys, d, 'name'), 'utf8').trim() === NAME) return '/dev/' + d;
    }
  } catch { /* modul belum dimuat */ }
  return null;
}

const LINUX_INSTALL = `set -e
if ! modinfo v4l2loopback >/dev/null 2>&1; then
  if command -v apt-get >/dev/null; then apt-get update && apt-get install -y "linux-headers-$(uname -r)" v4l2loopback-dkms
  elif command -v pacman >/dev/null; then pacman -S --noconfirm --needed v4l2loopback-dkms linux-headers
  elif command -v dnf >/dev/null; then dnf install -y akmod-v4l2loopback && akmods --force
  elif command -v zypper >/dev/null; then zypper --non-interactive install v4l2loopback-kmp-default
  else echo "Distro tidak dikenali: pasang paket v4l2loopback lalu coba lagi" >&2; exit 3; fi
fi
echo 'options v4l2loopback video_nr=42 card_label="${NAME}" exclusive_caps=1' > /etc/modprobe.d/frasydi-cam.conf
echo v4l2loopback > /etc/modules-load.d/frasydi-cam.conf
if [ -d /sys/module/v4l2loopback ]; then modprobe -r v4l2loopback || { echo "v4l2loopback sedang dipakai aplikasi lain (mis. OBS). Tutup dulu atau restart." >&2; exit 4; }; fi
modprobe v4l2loopback || { echo "Modul tidak bisa dimuat. Jika Secure Boot aktif, daftarkan kunci MOK lalu restart." >&2; exit 5; }
`;
const LINUX_UNINSTALL = `rm -f /etc/modprobe.d/frasydi-cam.conf /etc/modules-load.d/frasydi-cam.conf
modprobe -r v4l2loopback || true
`;

async function linuxElevate(script) {
  try { await run('pkexec', ['/bin/sh', '-c', script]); } catch (e) {
    const last = String(e.stderr || '').trim().split('\n').pop();
    throw new Error(e.code === 126 || e.code === 127 ? 'Izin admin dibatalkan (atau pkexec tidak tersedia).' : last || 'Pemasangan gagal');
  }
}

function linuxSender(koffi, dev) {
  const ioctl = koffi.load('libc.so.6').func('int ioctl(int fd, unsigned long request, ...)');
  const out = Buffer.alloc(W * H * 2);
  let fd = null;
  function open() {
    if (fd !== null) return;
    const file = fs.openSync(dev, 'r+');
    // struct v4l2_format (64-bit, 208 byte): type OUTPUT, lalu v4l2_pix_format mulai offset 8
    const fmt = Buffer.alloc(208);
    fmt.writeUInt32LE(2, 0);
    [W, H, 0x56595559 /* YUYV */, 1, W * 2, W * H * 2, 8 /* sRGB */].forEach((v, i) => fmt.writeUInt32LE(v, 8 + i * 4));
    if (ioctl(file, 0xC0D05605 /* VIDIOC_S_FMT */, 'void *', fmt) < 0) { fs.closeSync(file); throw new Error('Perangkat kamera menolak format video'); }
    fd = file;
  }
  return {
    send(rgba) { open(); fs.writeSync(fd, rgbaToYuyv(rgba, W, H, out)); return true; },
    close() { if (fd !== null) fs.closeSync(fd); fd = null; },
  };
}

/* ---------- antarmuka ---------- */
function create({ platform = process.platform, vendorDir = path.join(__dirname, 'vendor', 'unitycapture') } = {}) {
  let sender = null;
  const stop = () => { if (sender) sender.close(); sender = null; };

  async function status() {
    if (platform === 'win32') return { platform, supported: true, installed: await winInstalled() };
    if (platform === 'linux') return { platform, supported: true, installed: !!linuxDevice() };
    return {
      platform, supported: false, installed: false,
      reason: platform === 'darwin'
        ? 'macOS hanya menerima kamera virtual berupa system extension bertanda tangan Apple Developer (berbayar), jadi belum bisa disediakan. Pakai kamera game di Browser dalam game.'
        : 'Sistem operasi ini belum didukung.',
    };
  }

  async function setup(install) {
    stop();
    if (platform === 'win32') await winElevate(winScript(vendorDir, install));
    else if (platform === 'linux') await linuxElevate(install ? LINUX_INSTALL : LINUX_UNINSTALL);
    else throw new Error((await status()).reason);
    return status();
  }

  function send(rgba) {
    if (!rgba || rgba.length !== W * H * 4) throw new Error('Ukuran frame salah');
    if (!sender) {
      const koffi = require('koffi');
      if (platform === 'win32') sender = winSender(koffi);
      else if (platform === 'linux') {
        const dev = linuxDevice();
        if (!dev) throw new Error('Driver kamera belum terpasang');
        sender = linuxSender(koffi, dev);
      } else throw new Error('Kamera sistem belum didukung di OS ini');
    }
    return sender.send(rgba);
  }

  return { status, install: () => setup(true), uninstall: () => setup(false), send, stop };
}

module.exports = { create, flipRows, rgbaToYuyv, winScript, winSender, linuxDevice, W, H, NAME };

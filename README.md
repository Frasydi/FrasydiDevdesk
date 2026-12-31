# Frasydi Desk

Ekstensi Chrome (Manifest V3) untuk developer. Tanpa build step.

## Pasang
1. Buka `chrome://extensions`, aktifkan **Developer mode**.
2. **Load unpacked** → pilih folder ini (`E:\penting\Projek\DevDesk`).
3. Buka website, klik ikon Frasydi Desk → **Attach debugger** → reload halaman → **Buka Dashboard**.

> Chrome menampilkan banner "Frasydi Desk started debugging this browser" selama debugger ter-attach (wajib untuk Network/Chaos).

## Dashboard 3D
Dashboard berupa ruangan kantor developer 3D (Three.js lokal di `lib/three.min.js`). Tiap fitur adalah satu objek di ruangan; Kamu berjalan sebagai manusia (first-person); arahkan crosshair ke objek lalu klik/`E` → panel fitur holografik terbuka.
- Klik layar: kunci mouse · Mouse: menoleh · WASD/panah: jalan · Shift: lari · E/klik: buka objek · F: HP chat multiplayer · G: bar emot/gerakan (terlihat di cermin dan oleh pemain lain) · L: log koneksi server · T: target mic (semua / per orang), V: mic (suara 3D antar pemain di Ruang Bersama, WebRTC) · M: bisukan suara ruangan · Esc: tutup panel/HP/log/lepas mouse.
- Suara sintetis (WebAudio, tanpa file audio): langkah kaki, tabrakan, hover, buka/tutup panel, klik tombol, dan dengung ruangan. Tombol 🔊 di pojok kanan atas atau tombol `M` untuk mute (tersimpan).
- Tidak ada navbar. Objek **Pengaturan** (kiosk di ruangan) berisi target tab, Attach, Reload, dan tombol **Tampilan biasa** untuk pindah ke layout sidebar klasik (pilihan tersimpan; di sana ada tombol kembali ke ruangan 3D).

## Fitur (sidebar dashboard)
| Menu | Isi |
|---|---|
| API Watcher | Feed live XHR/Fetch + JSON viewer (JSON Everywhere juga merender halaman JSON mentah di tab browser) |
| Network Observatory | Capture semua HTTP, grup per endpoint, tandai lambat, timeline/waterfall, simpan session, bandingkan 2 session otomatis |
| Endpoint Explorer | Katalog API, parameter, schema response, export Postman v2.1, deteksi duplikat |
| Response Diff | Deep JSON diff, abaikan field dinamis, mode struktur, monitor kontrak API dari snapshot |
| Request Replay Lab | Edit header/payload/query, replay, bandingkan dengan response asli |
| API Performance Profiler | p50/p95, payload, waterfall, endpoint termahal, statistik per halaman |
| DOM Version Control | Snapshot & diff DOM, pelacak mutasi per interaksi, elemen terhapus, atribut/class |
| Riwayat Error | Console error/warn, exception, rejection lintas navigasi, grup + stack + timeline |
| State Monitor | Pantau global variable (allowlist), deep diff, pemicu interaksi |
| Peta Navigasi | Graph navigasi, SPA route, query param, halaman sulit dijangkau |
| Audit Keamanan | Header, mixed content, cookie flags, CSP, inventaris script eksternal, resource mencurigakan (audit awal, bukan pentest) |
| Stack Peek & Sticky | Deteksi teknologi + sticky note per halaman (Alt+Shift+S) |
| Interaction Recorder | Rekam klik/input + screenshot, replay, export Playwright/Cypress/JSON |
| Chaos Lab | Slow/offline, delay, fail, status kustom, "gagal N kali lalu sukses" untuk uji retry |

## Aplikasi desktop (Electron)
```
cd desktop
npm install
npm start
```
Semua alat berjalan di browser tertanam (sesi `persist:browse`), tanpa perlu ekstensi Chrome. Objek tambahan di ruangan:
- **Browser** (aplikasi di komputer tengah meja utama): browser bertab; tab aktif jadi target alat lain. Mode dev ala Chrome: **DevTools** (tombol 🛠 atau F12 / Ctrl+Shift+I), **muat ulang tanpa cache** (⟳! atau Ctrl+Shift+R), dan **zoom** (− / + / klik persentase untuk reset).
- **Studio Kode** (aplikasi di komputer tengah meja utama): pohon file, editor Monaco (Ctrl+S simpan), terminal PowerShell (node-pty).
- **Spotify & Lirik** (turntable di dinding kiri belakang): tombol sebelumnya/berikutnya untuk Spotify desktop, plus bar progres yang bisa diklik/diseret untuk mengatur posisi lagu (seek) dan lirik tersinkron (LRCLIB) yang tampil di layar besar di dinding kiri (hanya tampilan, tidak bisa diklik). Memakai kontrol media OS: SMTC di Windows, AppleScript di macOS, `playerctl` di Linux (perlu terpasang).
- **Mochi, kucing peliharaan** (ada di ruangan, tidak ada di panel): berjalan acak, duduk, merawat diri, dan tidur. Dekati lalu klik (atau tekan E) untuk mengelus: muncul hati dan suara mendengkur; sesekali mengeong.
- **Komputer (desktop custom)**: satu komputer di tengah meja utama punya layar desktop sendiri. Klik monitor, pilih ikon aplikasi (Browser, Studio Kode, Termius), dan tombol **⌂ Desktop** di header mengembalikanmu ke layar desktop. Tombol **＋ Tambah aplikasi** bisa: memilih file/aplikasi lewat dialog bawaan OS (**📂 Pilih file / aplikasi…**), memilih dari daftar aplikasi yang terdeteksi terpasang (Windows: pintasan Start Menu, macOS: folder Applications, Linux: file .desktop) dengan ikon aslinya, menambah aplikasi bawaan yang sudah dihapus, atau pintasan web (nama, emoji, alamat) yang dibuka di Browser. Aplikasi native dibuka di luar Frasydi Desk. Hover ikon lalu klik ✕ untuk menghapus. Tersimpan otomatis.
- **Termius (klien SSH)**: simpan daftar host (nama, host, port, user, path key), klik host untuk membuka tab terminal yang menjalankan ssh bawaan sistem (perlu OpenSSH terpasang; ada di Windows 10+, macOS, Linux). Banyak tab sekaligus. Password tidak disimpan; ssh menanyakannya di terminal. Tombol 📁 di tiap host membuka sesi **SFTP** (sftp bawaan sistem: ls, get, put, dll.).
- **Tinggi ruangan** diatur lewat slider di panel Dekorasi (4–10 m, bawaan 5; tersimpan). Wallpaper dan foto menyesuaikan.
- **Karakter** bisa dikustomisasi di panel Dekorasi (jenis kelamin, bentuk kepala, gaya & warna rambut, warna kulit/atasan/bawahan, kacamata, topi, rok); terlihat sebagai pantulan di cermin dan tersimpan otomatis.
- **Duduk di kursi & sofa**: arahkan ke kursi/sofa (termasuk yang kamu tambah lewat mode Edit), klik atau tekan E. Kamera turun ke tinggi mata duduk dan masih bisa menoleh serta membuka fitur. Berdiri dengan W/A/S/D, Spasi, E, atau Esc.
- **Teks neon di dinding** bisa diganti dari panel Dekorasi (bawaan: My Dev Desk). Cermin di dinding kanan memantulkan ruangan secara nyata (dirender hanya saat terlihat). Teks neon, layar lirik, dan cermin bisa dipindah di mode Edit ruangan (menempel di dinding belakang/kiri/kanan).
- **Edit tata letak** (tombol di panel Dekorasi): pindahkan objek mana pun di lantai atau meja dengan drag, putar (R/Q), tambah meja, meja kopi, kursi, sofa, rak buku, tanaman, dan karpet (maks 40), hapus furnitur tambahan, atau reset. Barang di meja ikut berpindah saat mejanya dipindah. Poster/jendela/layar lirik di dinding tidak ikut. Tersimpan otomatis.
- **Meja utama** juga memegang radar (API Watcher) dan gauge (API Profiler) di kiri-kanan komputer. Timbangan (Response Diff) berdiri di lantai di sebelah kanan meja.
- **Dekorasi Ruangan** (ember cat): wallpaper dinding belakang/kiri/kanan dan lantai — preset, upload gambar, atau warna; tersimpan otomatis. Tersedia juga di ekstensi.
  - **Foto di dinding**: klik "Impor foto" (bisa banyak sekaligus, maks. 24), lalu klik dinding untuk memasang. Klik bingkai untuk memilih, seret untuk memindah, atur ukuran/bingkai (hitam, kayu, putih, emas, tanpa), atau hapus. Gambar diperkecil (maks. 1024px) dan disimpan di penyimpanan lokal.

Catatan desktop: tampilan biasa dinonaktifkan; lantai sebagian tertutup karpet.

Membuat installer (dari folder `desktop/`, perlu `npm install` dulu; electron-builder membangun untuk OS yang sedang dipakai):
- `npm run dist:win` → `dist/` berisi installer NSIS (`Frasydi Desk Setup x.y.z.exe`) dan versi portable.
- `npm run dist:mac` → `.dmg` (harus dijalankan di macOS).
- `npm run dist:linux` → `.AppImage` dan `.deb` (harus dijalankan di Linux).
- `npm run dist` → target sesuai OS saat ini. Skrip menyalin berkas ekstensi ke `desktop/web` lebih dulu (`npm run stage`).
- **Voice di latar belakang:** saat masih di room lalu jendela/tab ditutup, voice tetap jalan tanpa merender 3D. Desktop: jendela disembunyikan ke tray (menu tray: *Buka* atau *Keluar dari room & tutup*). Ekstensi Chrome: `offscreen.html` (butuh Chrome 116+) melanjutkan room, mic, dan target suara; membuka dashboard lagi menutupnya dan melanjutkan room. Izin mic harus sudah pernah diberikan lewat dashboard. Di mode latar karakter tidak ikut bergerak/duduk dan suara tidak spasial.
- **Server multiplayer:** salin `.env.example` menjadi `.env` lalu isi `DD_SERVER_URL` (mis. `ws://IP-SERVER:8787/ws`). `build-config.js` menulis `config.js` (`window.DD_CONFIG.server`) yang dimuat klien; ia jalan otomatis di `npm start`, `npm run stage`, dan `npm run dist*`. Untuk ekstensi Chrome jalankan `node build-config.js` lalu muat ulang ekstensi. `.env` tidak ikut dikemas; variabel lingkungan `DD_SERVER_URL` juga diterima (berguna di CI).
- Ikon aplikasi ada di `desktop/build/icon.png` (512×512); ganti file itu untuk mengubahnya.
- Installer belum ditandatangani, jadi Windows SmartScreen / macOS Gatekeeper akan memberi peringatan.

Lintas platform (Windows, macOS, Linux): terminal memakai PowerShell di Windows dan `$SHELL` (zsh/bash) di macOS/Linux; paket node-pty prebuilt dipasang otomatis sesuai OS saat `npm install`. Di Linux, jika Electron gagal start karena `chrome-sandbox`, pakai `npm run start:nosandbox`. Di macOS, shortcut editor adalah Cmd+S.

## Batasan
- Network/Chaos memakai Chrome Debugger Protocol: hanya tab yang di-attach; tidak semua request bisa di-intercept (mis. WebSocket, service worker).
- Header terlarang (Cookie, Origin, Referer) tidak bisa diubah di Replay Lab.
- Body response disimpan terpotong 150 KB; biner tidak disimpan.
- Screenshot recorder memakai `captureVisibleTab` → tab harus aktif.

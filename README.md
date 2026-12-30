# DevDesk

Ekstensi Chrome (Manifest V3) untuk developer. Tanpa build step.

## Pasang
1. Buka `chrome://extensions`, aktifkan **Developer mode**.
2. **Load unpacked** → pilih folder ini (`E:\penting\Projek\DevDesk`).
3. Buka website, klik ikon DevDesk → **Attach debugger** → reload halaman → **Buka Dashboard**.

> Chrome menampilkan banner "DevDesk started debugging this browser" selama debugger ter-attach (wajib untuk Network/Chaos).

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

## Batasan
- Network/Chaos memakai Chrome Debugger Protocol: hanya tab yang di-attach; tidak semua request bisa di-intercept (mis. WebSocket, service worker).
- Header terlarang (Cookie, Origin, Referer) tidak bisa diubah di Replay Lab.
- Body response disimpan terpotong 150 KB; biner tidak disimpan.
- Screenshot recorder memakai `captureVisibleTab` → tab harus aktif.

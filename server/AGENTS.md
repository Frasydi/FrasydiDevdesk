# AGENTS.md — Frasydi Desk Multiplayer Server

Instruksi untuk agent yang membangun **server multiplayer** (repo/folder terpisah dari klien). Dokumen ini adalah kontrak: stack, desain API, dan perilaku server, agar klien three.js (Frasydi Desk) bisa langsung memakainya.

## Aturan
- **Jangan testing pakai Playwright / headless browser / rendering.** Uji server dengan skrip Node (klien WebSocket tiruan) saja.
- Tidak ada secret di source. Semua konfigurasi lewat env.
- Komunikasi dengan user: bahasa Indonesia, singkat.

> **Tambahan wajib:** fitur Rumah (pagar/gerbang, teman, kunjungan, TV bersama) — lihat `PROMPT-RUMAH.md`. Fitur itu mengubah aturan "tanpa database" di bawah (identitas, teman, dan rumah harus persisten).

## Konsep: multiplayer = ngobrol saja
Bukan game. Tidak ada aksi/gameplay antar pemain. Yang ada hanya:
1. **Suara** (voice chat) dengan **efek 3D/spasial**: volume & arah suara mengikuti posisi pemain di Ruang Pertemuan, plus indikator visual saat seseorang bicara.
2. **Emot / gerakan** avatar (melambai, tepuk tangan, tertawa, dll).
3. **Bicara ke pemain tertentu** (berbisik / target suara).
4. **Chat teks lewat HP** — klien menekan **F** untuk membuka HP khusus chat; chat bisa publik (satu room) atau pribadi ke satu pemain.
5. **Ruang Bersama:** begitu `joined` diterima, klien memindahkan pemain ke ruangan 3D terpisah (bukan ruang kerja masing-masing) berisi meja `kotak`/`bulat` dan kursi 2–12 yang bisa diedit host; keluar room (`leave`) mengembalikan pemain ke ruang kerjanya. Masuk lewat **room code** (HP → tab Room). Detail di bagian "Ruang Bersama".

## Stack (wajib)
| Bagian | Pilihan |
|---|---|
| Runtime | Node.js 20 LTS |
| Bahasa | TypeScript (strict), build `tsc`, dev `tsx` |
| HTTP | Fastify 4 |
| WebSocket | `@fastify/websocket` (library `ws`) — untuk state, emot, chat, **signaling** WebRTC |
| Suara | **WebRTC mesh P2P** (audio only, Opus). Server **tidak** memproses audio, hanya relay signaling + memberi daftar ICE |
| Validasi | `zod` (semua pesan masuk) |
| ID/kode | `crypto.randomInt` / `crypto.randomUUID` |
| Test | `vitest` + klien `ws` (tanpa browser) |
| Deploy | Docker (node:20-alpine), satu proses, 1 instance |
- Mesh dipilih karena maks 12 pemain & audio saja (≤11 koneksi per klien). Jika nanti perlu lebih besar, ganti ke SFU (mis. LiveKit) tanpa mengubah pesan di bawah; catat sebagai catatan, jangan dibuat sekarang.
- Tanpa database. State room **in-memory**; hilang saat restart. Klien wajib bisa reconnect & `join` ulang.
- Env: `PORT` (8787), `HOST` (0.0.0.0), `ALLOWED_ORIGINS` (dipisah koma; izinkan `fdesk://app` untuk aplikasi desktop Electron, `chrome-extension://<id>` / `chrome-extension://*` untuk ekstensi, serta `file://` dan `null` untuk dev; origin yang tak diizinkan → HTTP 403 saat handshake `/ws`), `MAX_ROOMS` (200), `MAX_CONN_PER_IP` (5), `STUN_URLS` (default `stun:stun.l.google.com:19302`), `TURN_URL`/`TURN_SECRET` (opsional, coturn `use-auth-secret`, TTL 1 jam).

```
src/
  index.ts       # bootstrap Fastify, CORS, ws route
  config.ts      # baca env
  rooms.ts       # Room, RoomManager
  protocol.ts    # skema zod + tipe pesan + konstanta (EMOTES dll)
  seats.ts       # posisi kursi (identik dengan klien)
  ice.ts         # daftar STUN/TURN + kredensial sementara
  sanitize.ts    # nama, avatar, teks chat
  ratelimit.ts
test/
  smoke.test.ts
Dockerfile
```

## Konfigurasi klien
Alamat server diatur di klien lewat `.env` (`DD_SERVER_URL`, mis. `ws://IP-SERVER:8787/ws`). `build-config.js` di root klien menulis `config.js` → `window.DD_CONFIG.server`, dimuat sebelum skrip lain di `dashboard.html`, dan dijalankan otomatis saat `npm start/stage/dist` di `desktop/`. Kosong = multiplayer nonaktif. Karena itu server **harus** melayani WebSocket di path `/ws` dan mengizinkan origin klien (`ALLOWED_ORIGINS`); tulis alamat `ws://` yang dipakai di README server.

## ICE / TURN (suara WebRTC)
- Tanpa Cloudflare/tunnel/reverse proxy: server melayani `ws://` biasa langsung di `HOST=0.0.0.0 PORT=8787` (buka port TCP 8787 di firewall/router). Server mengirim ping WS tiap 20 dtk agar koneksi tak diputus idle.
- `joined.ice` berisi STUN dari `STUN_URLS` (default `stun:stun.l.google.com:19302`); cukup untuk sebagian besar jaringan rumah.
- TURN **opsional**, hanya bila suara gagal di jaringan ketat: set `TURN_URL` + `TURN_SECRET` (coturn `use-auth-secret`, kredensial sementara TTL 1 jam dibuat di `ice.ts`). Tanpa itu `ice` hanya STUN. Dokumentasikan keterbatasan ini di README server; jangan jadikan TURN wajib.
- Secret tidak boleh dikirim ke klien; hanya kredensial sementara.

## REST
Semua JSON, CORS sesuai `ALLOWED_ORIGINS`.

| Method | Path | Respons |
|---|---|---|
| GET | `/health` | `{ ok:true, version:"1", rooms:n }` |
| POST | `/rooms` | body `{ shape?, seats? }` → `201 { code }` |
| GET | `/rooms/:code` | `200 { code, players:n, max:12, shape, seats }` atau `404 { error:"no_room" }` |

## WebSocket
- URL: `ws(s)://HOST:PORT/ws?v=1`. Versi tak dikenal → tutup `1008`.
- Satu objek JSON per frame teks: `{ "t": "<tipe>", ... }`. Frame >8 KB (kecuali `screen` ≤160 KB dan `house_save` ≤ `MAX_HOUSE_BYTES` + 1 KB) / JSON tak valid → `error bad_msg` (3 kali berturut-turut → tutup).
- Koneksi baru belum di room; kirim `create` atau `join` dulu. Selain itu → `error no_room`.
- Heartbeat: ping WS tiap 20 dtk; putus jika tak ada pong 45 dtk. Klien boleh `{t:"ping"}` → `{t:"pong"}`.

### Tipe data
```ts
type Shape = "kotak" | "bulat";
interface Table { shape: Shape; seats: number }           // seats 2..12
interface Avatar {                                         // = AV_DEF klien
  gender: "pria" | "wanita"; head: "bulat" | "kotak";
  hair: "pendek" | "cepak" | "jambul" | "ikal" | "panjang" | "bob" | "kuncir" | "sanggul";   // pria: pendek/cepak/jambul/ikal, wanita: panjang/bob/kuncir/sanggul
  skin: string; hairC: string; top: string; bottom: string;   // "#rrggbb"
  skirt: boolean; glasses: boolean; hat: boolean;
}
interface Player {
  id: string; name: string; avatar: Avatar;
  x: number; z: number; yaw: number; pitch: number;
  anim: "idle" | "walk"; seat: number | null;
  speaking: boolean; muted: boolean;
}
type Emote =
  | "wave" | "nod" | "shake" | "clap" | "laugh" | "thumbsup" | "think" | "dance"   // gerakan tubuh
  | "heart" | "smile" | "sad" | "angry" | "surprise" | "question";                // emoji melayang
interface ChatMsg { id: string; from: string; to: string | null; text: string; ts: number }
```

### Klien → server
| t | Field | Aturan |
|---|---|---|
| `create` | `name, avatar, table?` | buat room, pengirim jadi host → `joined` |
| `join` | `code, name, avatar` | `code` di-trim + uppercase |
| `leave` | – | keluar room |
| `move` | `x, z, yaw, pitch, anim` | ≤15/dtk. Saat duduk `x,z,anim` diabaikan tetapi `yaw,pitch` (arah pandang kepala) **tetap diterima** dan disiarkan lewat `state` |
| `sit` | `seat: number \| null` | kursi harus ada & kosong |
| `table` | `shape, seats` | **host saja**; ≤2/dtk |
| `rtc` | `to, kind: "offer"\|"answer"\|"ice", data` | relay signaling WebRTC ke satu pemain di room yang sama; `data` ≤4 KB; ≤60/dtk |
| `speaking` | `on: boolean, level?: 0..1` | dari VAD klien; ≤10/dtk. Dipakai untuk efek visual (ring/gelombang di atas kepala) |
| `mute` | `on: boolean` | status mic |
| `talk` | `to: string[] \| null` | target suara. `null` = semua (default). Array 1–11 id = hanya mereka yang boleh dengar (berbisik) |
| `emote` | `name: Emote` | ≤1 per 0.5 dtk |
| `chat` | `text, to?: string` | teks ≤300 karakter; tanpa `to` = publik room; dengan `to` = pribadi. ≤1/dtk (burst 3) |
| `typing` | `to?: string, on: boolean` | indikator mengetik di HP |
| `ping` | – | → `pong` |

### Server → klien
| t | Field | Kapan |
|---|---|---|
| `joined` | `id, code, host, table, players: Player[], ice: IceServer[], history: ChatMsg[]` | setelah create/join. `ice` = `RTCConfiguration.iceServers`; `history` = ≤50 chat **publik** terakhir |
| `player_join` | `player` | ada yang masuk. **Pemain baru yang memulai offer** ke semua pemain lama (aturan di bawah) |
| `player_leave` | `id` | keluar (klien tutup `RTCPeerConnection`-nya) |
| `state` | `players: [{id,x,z,yaw,pitch,anim,seat}]` | snapshot 10 Hz, hanya yang berubah. Klien memakai posisi ini untuk `PannerNode` |
| `seat` | `id, seat` | duduk/berdiri |
| `table` | `shape, seats` | meja berubah; pemain di kursi ≥ `seats` berdiri otomatis (kirim `seat` untuk masing-masing) |
| `host` | `id` | host pindah ke pemain tertua |
| `rtc` | `from, kind, data` | signaling dari pemain lain |
| `speaking` | `id, on, level?` | broadcast status bicara |
| `mute` | `id, on` | broadcast |
| `talk` | `id, to: string[] \| null` | siapa target suara `id`. Klien yang **bukan** target harus mem-mute audio dari `id`; klien pengirim sebaiknya berhenti mengirim track ke non-target |
| `emote` | `id, name` | broadcast ke semua (kecuali tak perlu pengirim; kirim ke semua agar sinkron) |
| `chat` | `msg: ChatMsg` | publik → semua; pribadi → hanya pengirim & penerima |
| `typing` | `id, to?, on` | publik → semua; pribadi → hanya penerima |
| `pong` | – | |
| `error` | `code, msg` | lihat bawah |

Kode error: `bad_msg`, `no_room`, `room_full`, `rooms_limit`, `not_host`, `seat_invalid`, `seat_taken`, `no_player`, `emote_invalid`, `rate`, `forbidden_origin`.

## Suara 3D (pembagian tugas)
- **Server:** hanya relay `rtc`, terbitkan `ice`, siarkan `speaking`/`mute`/`talk`/`state`. Tidak menyentuh audio.
- **Klien:** satu `RTCPeerConnection` per pemain lain; tiap audio masuk → `MediaStreamAudioSourceNode` → `PannerNode` (HRTF, `distanceModel:"inverse"`, `refDistance:1`, `rolloffFactor:1.2`, `maxDistance:12`) yang posisinya diperbarui dari `state`/`player.x,z` (tinggi telinga ±1.6) dan `AudioListener` mengikuti kamera. Efek visual: ring/gelombang di atas avatar saat `speaking`.
- **Inisiasi offer:** pemain yang baru masuk mengirim `rtc offer` ke setiap pemain lama (ia tahu daftar dari `joined.players`). Pemain lama hanya menjawab. Hindari glare.
- **Target suara (`talk`):** server menyimpan `to` per pemain dan memvalidasi id ada di room (id tak valid dibuang; hasil kosong = `null`). Ini penegakan **cooperative** — audio P2P tak bisa dicegat server. Dokumentasikan ke klien. Server bisa menolak `rtc` kepada non-target? **Tidak** (koneksi tetap hidup supaya pergantian target instan); klien yang memutus/mem-mute.
- **UI klien:** tombol 🎯 / tombol **T** membuka daftar: *Semua orang* atau pilih satu/lebih pemain (mis. A dan B). Klien mengirim `talk {to}`; penerima yang bukan target mem-mute audio dari pengirim, dan pengirim berhenti mengirim track ke non-target. Saat ada pemain baru masuk, klien yang punya target mengirim ulang `talk` agar pemain baru ikut menerimanya, jadi server harus selalu menyiarkan `talk {id,to}` ke semua (termasuk pemain yang baru masuk) dan tidak boleh men-cache nilai lama.
- Saat `talk` berubah atau pemain keluar, hapus id yang sudah tak ada dari semua `to`.

## Emot / gerakan
- Whitelist di `protocol.ts` (`EMOTES`) harus persis 14 nama: gerakan `wave, nod, shake, clap, laugh, thumbsup, think, dance` dan emoji `heart, smile, sad, angry, surprise, question`; nama lain → `error emote_invalid`.
- `emote {id, name}` **wajib** disiarkan ke semua pemain termasuk pengirim (klien lain menggerakkan badan avatar `id` ≈2.5 dtk; pengirim melihat notifikasi). Jangan mengubah `anim`/`seat` karena emot. Pemain yang sedang duduk tetap boleh emot.`r`n- Server tidak menyimpan state emot; hanya broadcast. Klien memainkan animasi ~2–3 detik (gerakan) atau emoji melayang (≈2 detik) di atas kepala avatar.

## Chat HP (klik F)
- Klien: tekan **F** membuka UI HP khusus chat (tab "Room" & daftar DM). UI sepenuhnya di klien; server hanya menyediakan pesan `chat`/`typing`/`history`.
- Server: sanitasi teks (trim, buang karakter kontrol, ≤300), tolak kosong. `to` harus pemain ada di room → jika tidak `no_player`. DM **tidak** disimpan di history dan tidak dikirim ke orang ketiga. Publik disimpan ring buffer 50.
- `ts` diisi server (ms epoch). Log server tidak boleh memuat isi chat.

## Ruang Bersama (yang dilakukan klien — server harus mendukungnya)
- **Koordinat:** semua `x,z` relatif ke pusat meja (0,0); `yaw`/`pitch` radian; `yaw=0` menghadap -z. Klien menambah offset sendiri untuk menggambar. Ruangan klien berbeda per mode (`meetroom.js`: segi delapan, persegi panjang, kipas) dengan |x| ≤ 7.5 dan |z| ≤ 5.5, jadi `|x|,|z| ≤ 8` di server sudah cukup.
- **Spawn:** pemain baru **harus** diberi `x=0, z=4, yaw=0, pitch=0, anim:"idle", seat:null` di `joined.players` dan `player_join.player` (klien juga muncul di titik itu). Field `x,z,yaw,pitch,anim,seat` **wajib ada** di tiap `Player` karena klien langsung menggambar avatar dari situ.
- **Pengiriman posisi:** klien mengirim `move` ≈10 Hz **hanya saat berubah**, juga saat duduk (hanya `yaw`/`pitch` yang berlaku). Klien memakai `yaw,pitch` untuk memutar kepala avatar yang duduk dan mendeteksi siapa yang sedang menatap siapa (lencana 👀 di name tag dan notifikasi 'X menatapmu'). `anim` = `"walk"` bila bergerak, selain itu `"idle"`.
- **`state`:** siarkan ke semua *kecuali pengirim* (klien mengabaikan id miliknya), isi hanya pemain yang berubah. Klien menghaluskan gerakan (interpolasi), lompatan >6 satuan dianggap teleport.
- **Duduk:** klien mengirim `sit {seat}` lalu **menunggu** `seat {id, seat}` untuk dirinya sendiri sebelum duduk (otoritatif). Kursi yang sudah terisi → `error seat_taken`; indeks di luar `0..seats-1` → `seat_invalid`. Berdiri = `sit {seat:null}`; server menyiarkan `seat {id, seat:null}` dan menaruh pemain 0.8 di belakang kursi (klien menaruh sendiri dulu, lalu `move` berikutnya yang berlaku).
- **Duduk otomatis saat masuk:** setelah `joined`, klien memilih kursi kosong terdekat dari titik spawn dan mengirim `sit {seat}`. Server tetap otoritatif; bila `seat_taken` klien mencoba kursi lain (maks 3x). Server tidak perlu menaruh pemain di kursi sendiri, tetapi boleh.
- **Posisi kursi:** `seatPose(shape, n, i)` di server **harus identik** dengan klien: kursi `i` pada `θ = 2π·i/n` dari +z ke +x; bulat `R = 1.2 + 0.2·n/6`, `(x,z) = (R·sinθ, R·cosθ)`; kotak: titik berjarak sama sepanjang keliling persegi sisi `2R` mulai dari (0,R) menuju +x (urutan sudut: (R,R) → (R,−R) → (−R,−R) → (−R,R)); `yaw = atan2(x, z)` (menghadap pusat). Meja bulat berjari-jari `R−0.55`, meja kotak setengah sisi `R−0.55`.
- **Ubah meja:** setelah `table`, siarkan `seat {id, seat:null}` untuk tiap pemain di kursi `≥ seats`. Pemain di kursi yang masih valid **tidak** diberi event; klien memindahkan avatarnya ke pose baru sendiri.
- **Emot:** klien menggerakkan badan untuk `wave, nod, shake, clap, laugh, thumbsup, think, dance` (≈2.5 dtk) dan gelembung emoji untuk sisanya; server cukup siarkan `emote` ke semua.
- **Join ulang otomatis:** setelah koneksi putus klien mengirim `join` dengan `code` lama; jika room masih ada, balas `joined` seperti biasa (pemain mendapat `id` baru). Jika room sudah hilang → `no_room` (klien menampilkannya di log).

## Mode ruangan (rapat / kelas / kuliah)
Aturan di bagian ini mengalahkan batas 12 kursi/pemain di atas.
- `Table = { shape, seats, mode: "rapat"|"kelas"|"kuliah" }`. `create.table.mode` opsional (default `rapat`); `table.mode` opsional (kosong = tetap). `joined.table` dan broadcast `table` **selalu** memuat `mode` (klien memakainya untuk mendeteksi dukungan).
- Kursi: 2..12 (`rapat`), 2..24 (`kelas`), 2..32 (`kuliah`). Kapasitas room lounge: 12 saat `rapat`, 32 saat `kelas`/`kuliah`. Kembali ke `rapat` tidak mengeluarkan siapa pun, hanya menolak yang baru masuk.
- `talk.to` 1–31 id. Batas `rtc` harus menampung ≥300 pesan/dtk (ICE ke 31 peer sekaligus). `MAX_CONN_PER_IP` default 40 (satu jaringan sekolah).
- `seatPose` untuk `kelas`: `x = [-1.4,1.4,-2.8,2.8,-4.2,4.2][i % 6]`, `z = [-1.2,0.2,1.6,3.0][floor(i/6)]`, `yaw = 0`.
- `seatPose` untuk `kuliah`: daftar tetap dari baris `[r, sudut]`: `[3.2,[0.17,0.51,0.85]]`, `[4.4,[0.12,0.36,0.6,0.84]]`, `[5.6,[0.1,0.31,0.52,0.73]]`, `[6.8,[0.09,0.27,0.45,0.63,0.81]]`. Per baris, per sudut `a`: `th = -a` lalu `th = +a`; `x = r·sin th`, `z = -4.2 + r·cos th`, `yaw = th`. Kursi `i` = elemen ke-`i`.
- Berdiri tetap 0.8 di belakang kursi: `(x + 0.8·sin yaw, z + 0.8·cos yaw)`.
- Angkat tangan, izin bicara, dan layar presentasi berjalan di klien lewat `rtc` (`data.cls`); server cukup relay.
- Mode **Bioskop** hanya ada di klien: ke server dikirim `mode: "kuliah"`, ditandai `data.cinema` pada `rtc` dari host. Server tidak perlu diubah.
- Tampilan karakter lengkap dikirim antar klien lewat `rtc` (`data.look`) setiap berubah; `avatar` di server hanya fallback dan field barunya boleh tetap dibuang.

## Perilaku umum server
- **Room code:** 6 karakter dari `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, unik. Room kosong dihapus 30 dtk setelah pemain terakhir keluar. Penuh (12) → `room_full`.
- **Otoritatif:** host, meja, kursi. `move` di-clamp ke |x|,|z| ≤ 8; lompatan >3 satuan antar paket diabaikan.
- **Duduk:** posisi & yaw dikunci ke kursi (dihitung server), `move` diabaikan sampai `sit:null`; saat berdiri ditaruh 0.8 di belakang kursi.
- **Posisi kursi** (`seats.ts`, identik di klien): pusat meja (0,0); kursi `i` pada `θ = 2π·i/n` mulai dari +z; bulat: `R = 1.2 + 0.2·n/6`; kotak: titik berjarak sama pada keliling persegi sisi `2R`. Yaw menghadap pusat. Ekspor `seatPose(shape, n, i) → {x,z,yaw}` dengan contoh nilai di README.
- **Sanitasi:** `name` ≤20 karakter (kosong → `Tamu`); `avatar` di-whitelist **per field** (nilai tak valid → default hanya untuk field itu, bukan seluruh avatar), warna `#rrggbb`. Daftar `hair` harus persis seperti tipe `Avatar` di atas. Server harus menyertakan `avatar` penuh di `joined.players` dan `player_join`; di `state` boleh dihilangkan (klien mempertahankan avatar terakhir).
- **Batas:** koneksi/IP, jumlah room, token bucket per jenis pesan. Pelanggaran → `error rate`; berulang → tutup.
- Tutup koneksi = otomatis `leave` + `player_leave` + bersihkan `talk`.

## Verifikasi (tanpa browser)
`test/smoke.test.ts` dengan 2–3 klien `ws`:
1. create → join → `joined.ice` ada, `history` kosong.
2. `rtc` offer dari B ke A diterima A dengan `from` = B; `rtc` ke id asing → `no_player`.
3. `speaking`/`mute`/`emote` ter-broadcast; emote di luar whitelist → `emote_invalid`.
4. `talk` ke [A] oleh B: C menerima `talk` dengan `to=[A]`; id tak valid dibuang.
5. `chat` publik diterima semua & masuk `history` untuk pemain baru; `chat` pribadi B→A **tidak** diterima C.
6. `move`, `sit` (kursi sama ditolak), `table` oleh non-host (`not_host`), host mengubah seats lalu pemain berdiri, host keluar → `host` pindah, room kosong terhapus.
7. Pemain baru: `joined.players[i]` dan `player_join.player` punya `x=0,z=4,seat:null`; `move` A diterima B lewat `state` tetapi **tidak** kembali ke A; `sit` seat 2 oleh A → semua dapat `seat {id:A, seat:2}`, B `sit` 2 → `seat_taken`; `sit` saat meja dikecilkan ke 2 kursi → pemain di kursi ≥2 menerima `seat:null`; `seatPose` bulat n=6, i=0 = `(0, 1.4)`, i=3 = `(≈0, −1.4)`, kotak n=8 menghasilkan 8 titik berjarak sama.
- `npm run build` bersih; `npm test` lolos. Perubahan protokol harus memperbarui tabel di file ini.

## Contoh sesi
```json
→ {"t":"join","code":"K7PQ2M","name":"Budi","avatar":{...}}
← {"t":"joined","id":"b2","code":"K7PQ2M","host":"a1","table":{"shape":"bulat","seats":6},"players":[...],"ice":[{"urls":"stun:stun.l.google.com:19302"}],"history":[]}
→ {"t":"rtc","to":"a1","kind":"offer","data":{"sdp":"..."}}
→ {"t":"speaking","on":true,"level":0.6}
→ {"t":"talk","to":["a1"]}
→ {"t":"emote","name":"wave"}
→ {"t":"chat","text":"halo","to":"a1"}
← {"t":"chat","msg":{"id":"m9","from":"b2","to":"a1","text":"halo","ts":1767154000000}}
```

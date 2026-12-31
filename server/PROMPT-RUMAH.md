# PROMPT-RUMAH — perubahan server: Rumah, Teman, TV bersama

Tempel dokumen ini ke agent server. Ini **menambah** kontrak di `AGENTS.md` (tidak menghapus pesan lama). Aturan tetap: tanpa Playwright/browser, uji dengan klien Node `ws` + `vitest`, tanpa secret di source, jawab user singkat dalam bahasa Indonesia.

## Fitur
Pemain punya **rumah** sendiri. Di depan rumah ada pagar + gerbang; klik gerbang membuka menu: buat/gabung room meeting (sudah ada), atau **kunjungi rumah teman**. Kunjungan butuh **pertemanan** dan pemilik harus mengaktifkan toggle `allowVisit`. Di dalam rumah, pengunjung & pemilik saling terlihat/chat/suara/emot (sama seperti Ruang Bersama) dan **menonton TV yang sama**. Spotify TIDAK disinkronkan (lokal per klien). Kucing lokal per klien (tidak disinkronkan).

## Perubahan stack (melanggar aturan lama "tanpa database")
Server sekarang wajib menyimpan data persisten: identitas, teman, pengaturan, dan blob rumah. Pakai SQLite (`better-sqlite3`) atau file JSON atomik di volume Docker (`DATA_DIR`, default `./data`). Env baru: `DATA_DIR`, `MAX_HOUSE_BYTES` (65536), `MAX_FRIENDS` (100).

## Identitas
Klien kirim `hello` segera setelah WS terbuka (dan setiap reconnect):
`{t:'hello', uid:string(uuid), token:string(uuid), name:string}`
- Pertama kali `uid` dilihat: simpan `sha256(token)`, buat **friend code** acak 8 karakter (A-Z2-9 tanpa yang membingungkan), unik.
- Selanjutnya: `token` harus cocok dengan hash tersimpan, kalau tidak → `error {code:'auth'}` dan tutup koneksi. Update `name` terakhir (sanitize).
- Balas `hello_ok {t:'hello_ok', code, friends:[{uid,name,online,home,canVisit}], requests:[{uid,name}], allowVisit:boolean}`.
  - `home` = teman itu online **dan** sedang berada di rumahnya sendiri (`house:<uidnya>`). Kirim ulang `friends` ke semua teman online setiap kali status `home`/`online` seseorang berubah.
  - `canVisit` = teman itu mengizinkan (`allowVisit` miliknya true).
  - `requests` = permintaan masuk yang belum dibalas.
- Pesan lain sebelum `hello` → `error {code:'no_hello'}`. `create`/`join` lama tetap boleh tanpa identitas? **Tidak**: wajib `hello` dulu.

## Pesan klien → server (zod)
| Pesan | Perilaku |
|---|---|
| `friend_add {code}` | cari uid dari friend code. Tak ada → `error no_user`; diri sendiri → `bad_code`; sudah berteman → `already_friend`. Kalau pihak lain sudah mengirim request ke kita → langsung jadi teman. Selain itu simpan request. Kirim `friends` ke kedua pihak (jika online). |
| `friend_accept {uid}` | terima request masuk dari `uid` → pertemanan dua arah. Kirim `friends` ke kedua pihak. |
| `friend_remove {uid}` | hapus teman / tolak request / batalkan request. Kirim `friends` ke kedua pihak. Jika `uid` sedang di rumah kita dan bukan teman lagi → keluarkan (lihat Rumah). |
| `settings {allowVisit}` | simpan toggle. Kirim `friends` (berisi `allowVisit` milik sendiri) ke diri sendiri dan `friends` ke semua teman online (agar `canVisit` mereka ter-update). Jika dimatikan → keluarkan semua pengunjung non-pemilik dari rumahnya. |
| `visit {uid}` | pindah ke rumah milik `uid`. `uid === uid sendiri` = pulang ke rumah sendiri (selalu boleh). Selain itu: belum teman → `error not_friend`; `allowVisit` pemilik false → `error visit_denied`; **pemilik tidak online atau sedang tidak berada di rumahnya sendiri** (tidak ada koneksinya di `house:<uid pemilik>`; mis. sedang di lounge/rumah orang lain) → `error owner_away`. Pemilik belum pernah `house_save` → tetap boleh (kirim `house` dihilangkan); klien memakai rumah default. Keluar dulu dari room/rumah sekarang, lalu gabung. |
| `house_save {layout, house}` | hanya untuk rumah sendiri (pengirim harus ada di `house:<uid sendiri>`, kalau tidak abaikan). Batas `MAX_HOUSE_BYTES` setelah `JSON.stringify` → `error too_big`. `layout` & `house` adalah JSON buram: **jangan interpretasi**, hanya validasi bentuk objek/array & ukuran. Simpan, rate limit 1 per 2 dtk. |
| `screen {img}` | layar komputer pemilik, hanya dari **pemilik** rumah yang sedang di `house:<uid sendiri>`. `img` = data URL `data:image/jpeg;base64,...` (wajib prefiks itu, maks 150KB, selain itu abaikan/`too_big`). Rate limit ±1 per 1 dtk (buang yang lebih cepat). Simpan frame terakhir **di memori saja** (tidak dipersist) pada room, lalu broadcast `{t:'screen', img, by}` ke semua pemain lain di rumah (bukan ke pengirim). Frame dibuang saat room kosong. |
| `tv {src, title}` | hanya valid bila pengirim adalah **pemilik** rumah dan sedang di `house:<uid sendiri>` (dari tamu: abaikan). `src` string URL (maks 500 char, harus `https://`, sanitize) atau `null` = matikan. `title` maks 120 char. Simpan `tv = {src,title,by:id,startedAt:Date.now()}` di room (last write wins; `null` menghapus). Broadcast `{t:'tv', src, title, by, at:0}` ke semua di rumah. `at` = detik berlalu sejak `startedAt` (0 saat baru diset). |

`create` / `join` (lounge) yang sudah ada: bila pemain sedang di rumah, keluarkan dari rumah dulu. `leave` dari lounge: klien kemudian mengirim `visit` ke uid sendiri, server tidak perlu mengurus.

## Room rumah
- Id room `house:<ownerUid>`, dibuat lazy saat ada orang masuk, dibuang saat kosong (tanpa pemilik pun tetap hidup selama ada pengunjung). Maks 12 pemain; penuh → `error room_full`.
- Pakai mekanisme lounge yang sama untuk: `player_join/player_leave`, `state` (posisi, 10 Hz), `chat`, `typing`, `emote`, `rtc`, `talk`, `speaking`, `mute`, `ice`. Tak ada meja/kursi/host: `sit`, `table` diabaikan di rumah.
- **Streaming TV:** host mengirim layar TV P2P (WebRTC) dan memakai `rtc` yang sama. `data` harus diteruskan **apa adanya** (opaque, ≤4 KB, jangan divalidasi bentuknya); klien mengirim `{tv:1,id,i,n,s}` (potongan SDP/ICE). `src` pada `tv` bisa membawa `dd_s=1`, query string jangan dibuang.
- **Koordinat rumah absolut**, clamp `x,z` ke ±45 (bukan ±8 seperti lounge). Spawn awal/default: `x=-4, z=25.5, yaw=0`. Klien yang mengatur posisi awalnya sendiri; server hanya memakai nilai itu sebagai state awal pemain.
- Balasan masuk:
```
{t:'joined', kind:'house', id, code:'', owner:{uid,name}, players:[...], ice, history:[...],
 tv:{src,title,by,at}|null,
 screen:string|null,    // frame layar komputer pemilik terakhir (data URL), null bila belum ada / untuk pemilik sendiri
 house:{layout,house}   // dihilangkan jika pemilik = penerima atau belum pernah menyimpan
}
```
  `joined` lounge yang lama dilengkapi `kind:'lounge'` (klien lama tanpa field itu dianggap lounge).
- Di rumah, `state`/`player_join` memakai format pemain yang sama dengan lounge (`id,name,avatar,x,z,yaw,pitch,anim,seat:null`).
- Pengunjung hanya boleh masuk bila **pemilik online dan sedang di rumahnya** (`owner_away` jika tidak). Bila pemilik pergi (masuk lounge, mengunjungi rumah lain, atau terputus), kirim `{t:'kick', reason:'owner_away'}` ke semua pengunjung; klien lalu mengirim `visit` ke rumahnya sendiri. Beri jeda 10 dtk saat pemilik terputus agar reconnect singkat tidak menendang pengunjung. Pemilik boleh punya banyak koneksi → anggap tab terakhir yang aktif; satu koneksi hanya di satu room pada satu waktu.

## Error baru
`auth, no_hello, no_user, bad_code, already_friend, not_friend, visit_denied, owner_away, no_house, too_big, room_full`. Format tetap `{t:'error', code, msg}`.

## Pesan server → klien baru
- `hello_ok` (di atas).
- `friends {friends, requests, allowVisit}` — kirim ulang daftar lengkap tiap perubahan (teman online/offline berubah juga dikirim ke teman online).
- `tv {src,title,by,at}`.
- `joined` dengan `kind:'house'`.

## Tes (vitest + klien ws)
1. hello baru → `hello_ok` dengan code 8 karakter; token salah pada uid yang sama → `auth`.
2. A `friend_add` code B → B menerima `friends` dengan request; B `friend_accept` → keduanya saling teman.
3. A `visit` B sebelum teman → `not_friend`; setelah teman tapi `allowVisit:false` → `visit_denied`; setelah `true` → `joined kind:'house'` dengan `house` bila B pernah `house_save`.
4. B `house_save`, A kunjungi → A menerima layout yang sama; muat >64KB → `too_big`.
5. B (pemilik) kirim `tv` → B dan A menerima `tv`; `tv` dari tamu A diabaikan; pemain ketiga yang masuk kemudian menerima `joined.tv` dengan `at>0`.
6. B mematikan `allowVisit` saat A di dalam → A dikeluarkan (klien menerima `player_leave` dan nanti `visit` ke rumah sendiri).
7. Persistensi: restart server (buat instance baru dengan `DATA_DIR` sama) → teman, setting, dan rumah masih ada.
8. `visit` diri sendiri selalu berhasil dan menghasilkan `joined` tanpa field `house`.

## Update dokumen
Perbarui `AGENTS.md` (hapus "Tanpa database", tambah tabel pesan di atas, env baru) dan README server (alamat `ws://`, volume `DATA_DIR`).

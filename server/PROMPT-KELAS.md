# PROMPT-KELAS — perubahan server: Kelas 3D (aula + skrip buatan pemilik)

Tempel dokumen ini ke agent server. Ini **menambah** kontrak `AGENTS.md` dan `PROMPT-RUMAH.md` (tidak menghapus pesan lama). Aturan tetap: tanpa Playwright/browser, uji dengan klien Node `ws` + `vitest`, tanpa secret di source, jawab user singkat dalam bahasa Indonesia.

## Fitur
**Kelas** = aula 3D besar yang **persisten** di database server. Pemilik membuat kelas, membagikan **kode**, dan siapa pun yang memasukkan kode menjadi **anggota selamanya** (sampai keluar sendiri / kelas dihapus). Pemilik menulis **skrip** (DSL buatan klien) yang membangun model & animasi 3D di aula. Stasiun dan event di dalamnya berjalan di sisi masing-masing klien (server tidak ikut; `class_cue` lama boleh dihapus). Ini BUKAN room meeting lounge (`create`/`join`): kelas punya id tetap, daftar anggota, dan skrip tersimpan.

**Server tidak menjalankan/menginterpretasi skrip.** `script` adalah teks buram (string) yang hanya disimpan dan diteruskan. Klien menjalankannya di sandbox Web Worker.

## Penyimpanan (SQLite, sama seperti rumah)
Tabel baru:
- `classes(id TEXT PK /*uuid*/, owner_uid TEXT, name TEXT, code TEXT UNIQUE, script TEXT, rev INTEGER, created_at INTEGER, updated_at INTEGER)`
- `class_members(class_id TEXT, uid TEXT, joined_at INTEGER, PRIMARY KEY(class_id, uid))` — pemilik juga dicatat sebagai anggota.
Env baru: `MAX_CLASS_SCRIPT` (65536 karakter), `MAX_CLASSES_OWNED` (20), `MAX_CLASS_PLAYERS` (32), `CLASS_MAX_PAYLOAD` (≥ 131072 byte).
- **Naikkan `maxPayload` WebSocket** (mis. 131072+) dan pengecualian batas "frame >8 KB → bad_msg": `class_save` boleh sampai `MAX_CLASS_SCRIPT` + 1 KB, `joined` (kind `class`) memuat skrip penuh.
- Kode kelas: 8 karakter dari `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, unik (pakai `crypto.randomInt`), **tidak kedaluwarsa**. Bedakan dari kode room lounge (6 karakter) dan friend code.

## Pesan klien → server (zod; semua butuh `hello` dulu)
| Pesan | Perilaku |
|---|---|
| `class_list` | balas `class_list` (lihat bawah) untuk uid ini. Dikirim klien tiap `hello_ok`. |
| `class_create {name}` | `name` 1–40 char (sanitize). Sudah punya `MAX_CLASSES_OWNED` → `error class_limit`. Buat kelas (script `''`, rev 0), pemilik jadi anggota. Balas `class_list`. |
| `class_join {code}` | `code` trim+uppercase. Tak ada → `error bad_code`. Tambah sebagai anggota (idempoten), **permanen**. Balas `class_list` ke pengirim, dan `class_list` ke pemilik bila online. |
| `class_quit {id}` | anggota non-pemilik keluar dari daftar. Bila sedang di room kelas itu → keluarkan (`player_leave`). Pemilik tak bisa quit (`not_owner`, gunakan `class_delete`). Balas `class_list`. |
| `class_delete {id}` | hanya pemilik. Hapus kelas + anggota. Anggota yang sedang di dalam → kirim `{t:'kick', reason:'class_deleted'}` lalu keluarkan dari room. Kirim `class_list` baru ke semua anggota yang online. |
| `class_regen_code {id}` | hanya pemilik; buat kode baru (kode lama mati, anggota lama tetap). Balas `class_list`. |
| `class_save {id, script, name?}` | hanya pemilik (`not_owner`). `script` string ≤ `MAX_CLASS_SCRIPT` (lebih → `error too_big`). Rate limit 1 per dtk (`rate`). Simpan, `rev += 1`, `updated_at`. Siarkan `class_script {rev, script, name}` ke **semua pemain di room kelas** (termasuk pengirim). `name` opsional (ganti nama). |
| `class_enter {id, name?, avatar?}` | pemilik/anggota saja (bukan → `error not_member`; id tak ada → `no_class`). Keluar dari room/rumah/kelas sekarang dulu, gabung room `class:<id>`. Penuh → `room_full`. Balas `joined` (lihat bawah). Dipakai juga untuk masuk ulang setelah reconnect. |

Pesan lounge biasa (`join`/`create`) dan `visit` harus **meninggalkan room kelas** bila pemain ada di sana (`visit` ke uid sendiri = cara klien keluar dari kelas).

## Pesan server → klien
- `class_list {classes:[{id, name, code?, ownerUid, ownerName, own, members, online}]}` — kelas yang dimiliki atau diikuti uid ini. `code` **hanya** dikirim bila `own`. `online` = jumlah pemain di room kelas saat ini.
- `class_script {rev, script, name}` — lihat `class_save`.
- `joined {kind:'class', id, cls:{id, name, own, code?, script, rev}, players, ice, history}` — `players` berisi semua pemain (Player lengkap seperti lounge). Tidak ada `code/host/table`.
- `kick {reason:'class_deleted'}` — lihat `class_delete`.
- Kode error baru: `no_class`, `not_member`, `not_owner`, `class_limit`, `too_big` (sudah ada), `bad_code` (sudah ada), `room_full`.

## Room kelas
- Id room `class:<classId>`, dibuat lazy, dibuang saat kosong (skrip tetap aman di DB). Maks `MAX_CLASS_PLAYERS` (32).
- Mekanisme sama dengan rumah/lounge: `player_join/player_leave`, `state` 10 Hz, `chat` (+history publik 50), `typing`, `emote`, `rtc` (≥300 pesan/dtk, `data` opaque ≤4 KB), `talk` (1–31 id), `speaking`, `mute`, `ice`. Tak ada meja/kursi/host: `sit`, `table` diabaikan.
- **Koordinat absolut** relatif pusat aula, clamp `x,z` ke ±30 (aula klien ±23). Spawn: `x=0, z=18, yaw=0, pitch=0, anim:'idle', seat:null`. Klien mengatur posisi sendiri; server hanya memakai nilainya sebagai state awal.
- Koneksi tertutup = otomatis keluar dari room (`player_leave`), membersihkan `talk`.
- Di UI klien fitur ini bernama **Studio** (protokol tetap `class_*`). Satu studio bisa punya beberapa ruangan dan berkas model; semuanya ada di dalam string `script`. Klien saling memberi tahu ruangannya lewat `rtc` (`data: {studioRoom}`), yang cukup diteruskan apa adanya. Tak perlu perubahan server.

## Verifikasi (Node `ws` + vitest, tanpa browser)
`test/kelas.test.ts` dengan 3 klien (pemilik A, anggota B, orang luar C), basis SQLite in-memory:
1. A `class_create` → `class_list` berisi kelas, `own:true`, `code` 8 karakter. B `class_list` tidak memuatnya; C `class_enter` → `not_member`.
2. B `class_join {code}` → kelas muncul di daftar B **tanpa** `code`; reconnect B (uid sama) → masih anggota. Kode salah → `bad_code`.
3. A `class_enter` lalu B `class_enter`: `joined.kind==='class'`, `cls.own` benar, A menerima `player_join` B.
4. A `class_save` skrip 100 karakter → A dan B menerima `class_script` rev 1; B `class_save` → `not_owner`; skrip > `MAX_CLASS_SCRIPT` → `too_big`; dua save <1 dtk → `rate`. Server restart → `joined.cls.script` tetap.
5. (dihapus: stasiun dan event sepenuhnya di sisi klien, tidak ada pesan server.)
6. `class_regen_code`: kode lama → `bad_code`, B tetap anggota. `class_quit` B → keluar dari daftar & room. `class_delete` → semua yang di dalam menerima `kick` (`class_deleted`), `class_enter` berikutnya → `no_class`.
7. `move` di kelas di-clamp ±30; spawn `x=0,z=18`.
- `npm run build` bersih; `npm test` lolos. Perbarui tabel protokol di `AGENTS.md` dan README server, tulis bahwa WebSocket butuh `maxPayload` besar.

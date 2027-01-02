---
name: keybind-tanpa-tabrakan
description: Aturan Frasydi Desk - setiap menambah atau mengubah tombol keyboard (keybind) wajib dicek dulu agar tidak bertabrakan dengan tombol yang sudah ada. Gunakan setiap kali menulis atau mengubah handler keydown, hint tombol, atau label kbd.
---

# Keybind: jangan bertabrakan

Satu tombol tidak boleh memicu dua aksi sekaligus. Contoh kasus nyata: tombol **F** untuk "1 halaman" di buku yang dibawa bentrok dengan **F = HP** di `multi.js`.

## Sebelum memakai tombol
1. Cari semua handler tombol: `grep -n "keydown\|e.key\|k === '" *.js` (terutama `scene.js`, `multi.js`, `photo.js`, `kelas.js`, `classroom.js`, `books.js`, `build.js`, `whiteboard.js`, `rc.js`, game/olahraga).
2. Perhatikan handler fase **capture** (`addEventListener('keydown', fn, true)`) dan `stopImmediatePropagation`; handler ini jalan duluan dan menelan tombol.
3. Perhatikan mode yang punya tombolnya sendiri (photo mode, mode edit/pindah, kelas, build, game). Tombol boleh sama hanya jika mode tersebut saling eksklusif dan handler lain jelas berhenti saat mode aktif.
4. Lihat legenda `#hint` di `dashboard.html` dan README.
5. Jika tabrakan, pilih tombol lain yang benar-benar bebas (angka, simbol), bukan menimpa yang lama.

## Sesudah memilih
- Ubah semua tempat yang sama: handler, label `kbd`/hint di UI, legenda di `dashboard.html`, README, dan tes.
- Tombol yang sudah dipakai (contoh): W A S D E Z X I Y P B C N U M J O V T G L F H K Q R PgUp PgDn `/` `[` `]` `,` `.` Enter; buku yang dibawa memakai `1` `2` `+` `-` Q R Enter.
- Jangan pakai tombol modifier (Ctrl/Alt/Meta) untuk aksi biasa, dan abaikan tombol saat pengguna sedang mengetik di input.

---
name: ikon-tanpa-emoji
description: Aturan UI Frasydi Desk - dilarang memakai emoji atau karakter simbol Unicode (bintang, panah, centang, silang, dsb.) sebagai ikon. Pakai ikon SVG. Gunakan setiap kali menulis atau mengubah tombol, daftar, label, HUD, atau teks UI apa pun.
---

# Ikon: jangan pakai emoji

Pemilik proyek sudah berkali-kali menegaskan: **jangan pakai emoji sebagai ikon**. Ini berlaku untuk semua UI baru maupun perubahan UI lama.

## Dilarang
- Emoji (misalnya 🧊 📍 🧲 🖐 🟤).
- Karakter simbol Unicode yang dipakai sebagai ikon: `✕ ✦ ★ ▶ ◀ ▷ ◎ ⬚ ✥ ⟳ ⤢ ↶ ↷ ✓ ✔ ⚙ ☰`, dan sejenisnya.
- Menaruh ikon seperti itu di teks tombol, label, judul, tooltip, daftar, gelembung ucapan, atau teks canvas/texture.

## Yang dipakai
- **Ikon SVG garis** (viewBox 24, `stroke: currentColor`, `fill: none`, lebar garis 2, ujung bulat) supaya warnanya mengikuti teks.
- Di `kelas.js` sudah ada pembantu `ic(nama)` dan tabel `ICONS` (select, move, rot, scale, sculpt, magnet, play, focus, undo, redo, close, spark, help, prev, next, pin, box, sphere, cyl, cone, torus, plane, text, guide, clay, star). Tambahkan ikon baru ke `ICONS`, jangan menyisipkan karakter simbol.
- Tombol berikon: `h('button', {}, ic('play'), 'Uji')`. Tombol hanya ikon: beri `title` sebagai tooltip.
- Untuk canvas/texture (misalnya gelembung ucapan di `kelas3d.js`): gambar bentuknya dengan path (`moveTo`/`lineTo`), bukan glyph teks.

## Yang masih boleh
- Tanda baca biasa dan teks biasa: `+ - / | . , :` dan tanda kurung.
- Karakter di dalam log teknis yang sudah ada (mis. `→` pada log jaringan di `multi.js`) jangan diubah tanpa alasan.
- Huruf/angka di hint tombol keyboard (`<kbd>`).

## Sebelum selesai
Cari sisa simbol di file yang diubah, contoh di PowerShell:

```powershell
Select-String -Path kelas*.js,multi.js,dashboard.html -Pattern '[\u2190-\u21FF\u2300-\u23FF\u25A0-\u27BF\u2B00-\u2BFF]|[\uD83C-\uD83E][\uDC00-\uDFFF]'
```

Hasil yang muncul hanya boleh berupa log teknis yang memang sudah ada.

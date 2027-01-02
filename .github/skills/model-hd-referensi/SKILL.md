---
name: model-hd-referensi
description: Aturan Frasydi Desk - sebelum membuat atau mengubah model HD wajib melihat dulu model HD yang sudah ada di hdmodels.js sebagai referensi, jangan mengunduh gambar dari internet. Gunakan setiap kali menulis atau mengubah model 3D perabot, benda, atau varian.
---

# Model HD: referensinya model HD yang sudah ada

Yang dimaksud "lihat referensi dulu" adalah **furnitur HD yang sudah ada di proyek**, bukan foto dari internet. Jangan mengunduh gambar referensi.

## Sebelum menulis model
1. Buka `hdmodels.js` dan baca model yang sejenis: `BUILD.*` (meja, kursi, sofa, kasur, lemari, rak, kopi, karpet, tanaman, nakas), `THEMED.*` (perabot bertema), dan `VARIANT.*` (190 varian dari `furnvar.js`).
2. Pakai pembantu yang sudah ada: `kit(T)` (`rb`, `soft`, `cyl`, `lathe`, `tube`, `torus`, `leg`, `handle`, `knob`, `leaf`, `wood`, `brass`, `chrome`) serta `bunFoot`, `fabricM`, dan sejenisnya.
3. Samakan gaya dan tingkat detailnya: tepi membulat, serat kayu, bantalan dengan jahitan, gagang dan kaki berbentuk.

## Aturan ukuran
- Ukuran HD harus sama dengan versi kartun (`tests/hdmodels.test.js`: selisih kotak batas di bawah 0.08).
- Tinggi dudukan, permukaan meja, posisi monitor, dan tapak jangan bergeser, karena benda lain ditaruh berdasarkan itu.
- Helper `leaf` melengkung ke depan; untuk bilah panjang yang tegak, kecilkan `scale.z` supaya tidak melebar.

## Sesudah selesai
- Jalankan `node --test tests\*.test.js`.
- Jangan uji lewat Playwright atau browser tanpa bertanya dulu; kalau belum dilihat secara visual, bilang terus terang.

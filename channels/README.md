# Dua channel YouTube

Satu ide bisa menghasilkan dua episode. Tulis ulang lelucon, konteks dan dialog agar mudah dipahami penonton tiap channel. Sasaran penonton berusia di bawah 15 tahun. Jaga humor fisik tetap ringan dan perlihatkan akibatnya dengan jelas.

| Elemen | Global | Indonesia |
|---|---|---|
| Folder proyek | `<slug>-global` | `<slug>-indonesia` |
| Narasi, caption dan metadata | Inggris, `STORY_LANGUAGE=en` | Indonesia, `STORY_LANGUAGE=id` |
| Preset `hero` | [global.json](global.json) | [indonesia.json](indonesia.json) |
| Siluet | Rambut runcing, jaket lengan panjang | Rambut ikal, kaus lengan pendek |
| Warna khas | Biru dan toska, sepatu terang | Kuning dan jingga, celana hijau tua |

Kedua preset adalah rancangan awal. Uji lembar karakter siang dan malam, tampak dekat serta siluet kecil. Dapatkan persetujuan pemilik sebelum menjadikannya identitas tetap. Pertahankan ID `hero` ketika menambahkan pemeran lain agar arahan shot dapat dipakai ulang.

## Mulai setelah memilih ide

Setelah membuat studio menurut [PRODUKSI.md](../PRODUKSI.md), jalankan dari root, ganti slug dengan judul terpilih.

```bash
python3 scripts/init-episode.py kunci-hilang
```

Perintah membuat dua folder, masing-masing berisi `cast.json`, naskah kosong, `story.json` vertikal, status dan folder audio. Proyek yang ada tidak ditimpa. Lengkapi shot setelah arahan disetujui. Untuk video panjang tentukan rasio sejak storyboard.

1. Gunakan satu peta peristiwa. Bedakan pembuka, contoh lokal, gestur khas dan payoff. Tulis narasi natural untuk tiap bahasa.
2. Rekam dua VO. Selaraskan masing-masing ke naskahnya. Bangun ulang indeks kata, cue, gerak bibir, caption, cut dan mix. Jangan menyalin `words.json`, `sounds.json` atau `final.json` antarproyek.
3. Gunakan ambience sesuai lokasi dan sinkronkan langkah saat kaki menapak. Tambahkan foley pada aksi yang terlihat. Jaga dialog jelas walau efek padat. Pastikan latar cocok dengan narasi pada tiap cut.
4. Uji pembukaan 6–10 detik per versi. Periksa identitas hero, bahasa teks, sinkronisasi, emosi dan tempo. Simpan master, kredit, judul, sampul dan laporan QA per channel. Bandingkan retensi setiap channel secara terpisah.

**Format cerita.** Komedi fisik di bawah satu menit memakai persiapan singkat, aksi dan reaksi. Cerita 1–3 menit membawa tokoh dari lemah menuju berdaya atau akhir bahagia. Seri memberi hasil kecil setiap bagian dan pertanyaan baru di akhir. Untuk kompilasi 5–10 menit, hapus pengulangan pembuka, susun ulang transisi dan bangun mix kontinu per bahasa.

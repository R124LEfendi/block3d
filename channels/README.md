# Dua channel YouTube

Semua episode baru mengikuti [aturan format](../PRODUKSI.md). Drama bernarasi harus lebih dari 100 detik. Slapstick tanpa narasi dan dialog berdurasi 20–30 detik inklusif. Untuk slapstick lewati VO, caption ucapan dan dub. Gunakan satu mix efek per cerita dan pertahankan metadata tiap bahasa.

Tulis satu cerita mandiri per channel yang diminta. Jika keduanya diminta, pilih dua premis berbeda. Sasaran penonton berusia di bawah 15 tahun. Jaga humor fisik tetap ringan dan perlihatkan akibatnya dengan jelas.

| Elemen | Global | Indonesia |
|---|---|---|
| Nama tokoh utama (`hero`) | Pubed | Rocky |
| Folder proyek | `<slug>-global` | `<slug>-indonesia` |
| Narasi, caption dan metadata | Inggris, `STORY_LANGUAGE=en` | Indonesia, `STORY_LANGUAGE=id` |
| Preset `hero` | [global.json](global.json) | [indonesia.json](indonesia.json) |
| Siluet | Belah tengah `curtain`, jaket lengan panjang | Poni bergelombang `wavyFringe`, kaus lengan pendek |
| Warna khas | Biru dan toska, sepatu terang | Kuning dan jingga, celana hijau tua |

Kedua preset adalah rancangan awal. Uji lembar karakter siang dan malam, tampak dekat serta siluet kecil. Dapatkan persetujuan pemilik sebelum menjadikannya identitas tetap. Pertahankan ID `hero` ketika menambahkan pemeran lain agar arahan shot dapat dipakai ulang.

## Suara narator

- Pubed memakai bahasa Inggris dengan nada menengah ke atas, ringan dan penuh rasa ingin tahu. Naik saat berkhayal, lalu turun lembut saat terkejut.
- Rocky memakai bahasa Indonesia dengan nada menengah ke bawah, santai dan jahil. Sisakan hening sebelum lelucon dan pakai lonjakan nada pendek saat keceplosan.

Rekam dua penampilan terpisah. Bila naratornya sama, uji satu kalimat netral dengan rentang nyaman berbeda. Bandingkan median frekuensi dasar bagian bersuara dan dengarkan tanpa gambar. Catat hasil di status proyek. Jika suara sulit dibedakan, arahkan ulang intonasi dan ritme sebelum mengolah rekaman.

### Catatan uji pilot

Pemilik mendengar getaran pada dua demo lokal setelah pengolahan pitch dan tempo. Untuk revisi pilot ini, pemilik mengizinkan Edge TTS pada kedua naskah yang disetujui. Gunakan persetujuan sesuai cakupan tersebut. Rekam pengaturan per naskah, simpan keluaran asli dan bandingkan dengan hasil suntingan pada volume yang sama.

- Pertahankan tempo Pubed sekitar 182 kata/menit. Untuk Rocky uji sekitar 160 kata/menit, sedikit lebih lambat dari demo awal 171 kata/menit.
- Pilih warna suara dan atur laju saat sintesis. Hindari pengubahan formant dan peregangan audio setelahnya. Bila jeda antarkalimat terlalu panjang, pangkas hanya bagian hening dan sesuaikan semua waktu kata sesudah potongan.
- Periksa awal, dialog terpendek dan kalimat terakhir. Minta penilaian dengar pemilik untuk getaran, pengucapan nama dan tempo. Hasil pengukuran clipping tidak membuktikan suara terdengar natural.

## Mulai setelah memilih ide

Setelah membuat studio menurut [PRODUKSI.md](../PRODUKSI.md), jalankan dari root, ganti slug dengan judul terpilih.

```bash
python3 scripts/init-episode.py telur-emas --channel global
python3 scripts/init-episode.py lomba-diam --channel indonesia
```

Setiap perintah membuat satu folder. Tanpa opsi `--channel`, alat tetap membuat dua folder untuk kompatibilitas. Tiap folder berisi `cast.json`, naskah kosong, `story.json` vertikal, status dan folder audio. Proyek yang ada tidak ditimpa. Lengkapi shot setelah arahan disetujui. Untuk video panjang tentukan rasio sejak storyboard.

1. Buat peta peristiwa terpisah. Bandingkan tujuan tokoh, hambatan, lokasi, aksi utama dan akhir. Bila hanya mengganti nama dan bahasa sudah cukup untuk menukar naskah, tulis ulang konflik dan penyelesaiannya. Tulis narasi natural untuk tiap bahasa.
2. Rekam dua VO. Selaraskan masing-masing ke naskahnya. Bangun ulang indeks kata, cue, gerak bibir, caption, cut dan mix. Jangan menyalin `words.json`, `sounds.json` atau `final.json` antarproyek.
3. Gunakan ambience sesuai lokasi dan sinkronkan langkah saat kaki menapak. Tambahkan foley pada aksi yang terlihat. Jaga dialog jelas walau efek padat. Pastikan latar cocok dengan narasi pada tiap cut.
4. Uji pembukaan 6–10 detik per versi. Periksa identitas hero, bahasa teks, sinkronisasi, emosi dan tempo. Simpan master, kredit, judul, sampul dan laporan QA per channel. Bandingkan retensi setiap channel secara terpisah.

**Format cerita.** Komedi fisik di bawah satu menit memakai persiapan singkat, aksi dan reaksi. Cerita 1–3 menit membawa tokoh dari lemah menuju berdaya atau akhir bahagia. Seri memberi hasil kecil setiap bagian dan pertanyaan baru di akhir. Untuk kompilasi 5–10 menit, hapus pengulangan pembuka, susun ulang transisi dan bangun mix kontinu per bahasa.

## Uji rambut dari referensi JPG

Di salinan proyek Remotion, ubah hanya `cast.hero.hair.style` saat membandingkan gaya. Pertahankan warna, kamera, cahaya, ekspresi dan waktu gerak yang sama.

| Channel | Preset aktif | Kandidat | Ciri |
|---|---|---|---|
| Global | `spikyTop` | `curtain` | Belah tengah, poni tipis dan ujung menyapu keluar |
| Indonesia | `curly` | `wavyFringe` | Belahan ke samping, poni bergelombang dengan panjang bervariasi |

Periksa dari depan, tiga perempat, samping dan belakang. Putar adegan menoleh dan mendarat pada ukuran layar ponsel. Pastikan mata tetap jelas, poni mengikuti kepala dan helai halus tidak berkedip. Kedua kandidat dibuat dari kurva dalam `engine/avatar/locks.ts`. JPG hanya dipakai sebagai acuan visual saat mendesain. Render tidak memerlukan JPG atau GLB rambut.

## Paket publikasi setiap episode

Ikuti [paket bahasa dan judul](../PRODUKSI.md#paket-bahasa-dan-judul). Pubed tetap satu master Inggris dengan audio tambahan Indonesia dan Hindi. Cerita Rocky berdiri sendiri. Setiap bahasa mendapat judul dan hashtag sendiri.

### Kandidat episode 6

[Rocky](Rocky-06.json) memakai hoodie jingga R 07 dengan headphone. [Pubed](Pubed-06.json) memakai hoodie biru dengan emblem monyet, pisang dan telinga kecil pada tudung. Keduanya memakai resleting setengah terbuka. Tunggu persetujuan sebelum mengganti preset utama.

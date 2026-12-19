# Peta upgrade Block3D

**Mulai dari akting.** Kalau pintu diketuk, penonton seharusnya sudah bisa menebak siapa yang takut dan siapa yang menunggu, bahkan ketika suara dimatikan. Tatapan, jeda dan reaksi lebih menentukan daripada jumlah model 3D di ruangan.

Gunakan halaman ini untuk memilih bahan. [Alur produksi](PRODUKSI.md) memandu agen sampai pemeriksaan akhir. Status di bawah mencatat isi repo sebelum pilot pertama.

## Yang aku butuhkan darimu

| Kapan | Bahan atau keputusan | Cukup kirim | Jika belum ada |
|---|---|---|---|
| Sebelum memilih cerita | Penonton, platform, bahasa, durasi dan rasa yang ingin ditinggalkan | Isi lima baris di bawah | Agen menawarkan pilihan judul dengan asumsi yang tertulis |
| Saat menentukan gaya | Opsional, 1–3 video rujukan atau gambar milikmu | Tautan atau file dan detik favorit. Contoh, “00:07–00:09, jeda sebelum menoleh” | Pakai profil statistik dan pelajaran skill. Catat bahwa tidak ada perbandingan gambar langsung |
| Setelah naskah disetujui | Narasi yang boleh dipakai dalam video | Suara bersih tanpa musik atau efek. Ideal WAV mono 48 kHz. MP3 bisa dikonversi. Beri dua versi untuk kalimat emosional jika bisa | Agen menyiapkan arahan baca. Tunggu rekaman untuk mengunci waktu. Jangan memakai TTS berbayar atau mengirim naskah ke layanan suara tanpa permintaan |
| Setelah properti cerita ditentukan | Opsional, GLB yang membantu aksi utama | Satu model beserta halaman sumber, kreator, lisensi dan bukti unduh | Agen membangun versi geometris atau memilih properti yang sudah didukung |
| Menjelang mix | Opsional, satu musik tanpa vokal dan bukti izin. Sertifikat unduhan jika tersedia | Beri tahu bagian yang disukai, misalnya 00:12–00:25 | Agen memakai musik sementara dari mixer, lalu mengevaluasi kecocokannya |
| Sebelum rilis | Penilaian dengar dari ponsel dan informasi izin aset yang kamu berikan | Tandai detik dialog tertutup atau emosi meleset. Sertakan bukti yang hanya ada di akunmu | Agen mengganti aset yang hak pakainya belum jelas dan mencatat pemeriksaan yang masih terbuka |

```text
Penonton dan platform = anak usia dibawah 15 tahun, youtube
Bahasa narasi = dua channel YouTube. Global memakai bahasa Inggris dan Indonesia memakai bahasa Indonesia. Masing-masing punya master video dan tampilan tokoh utama sendiri.
Durasi dan rasio = durasi bervariasi untuk short pendek alpstick lucu dibawah 1 menit, untuk short cerita 1-3menit. terkadang ada video short yangg dibuat berpart-part untuk di buat ulang menjadi longg video sekitar 5-10 menit
Emosi awal → akhir = main character lemah kuat di akhir atau happy ending. jika berpart  tambahkan hook diakhir cerita. bisa misterius atau plot twist.
Hal yang disukai atau dihindari = wajah ekpresif, gerakan tidak kaku, pace cepat, menggunakan sfx sebanyak-banyaknya ambience dan langkah kaki wajib digunakan. hindari pace lambat atau cerita yang terburu-buru sehingga adegan terasa membingungkan. background adegan tidak sesuai narasi
```

Gunakan [panduan dua channel](channels/README.md) dan [pustaka privat](assets/README.md). Uji gerak 6–10 detik dari bagian tersulit per versi setelah storyboard kasar. Untuk Shorts gunakan 9:16.

## Bahan yang tersedia sekarang

| Tersedia | Batas yang penting |
|---|---|
| [Skill Remotion](blocky-3d-story-video/SKILL.md) dengan 10 set, 8 pencahayaan, aktor jamak, kedip, tatapan, mulut per kata, lintasan, kerumunan, hujan dan asap | `look` satu arah per aktor per shot. Mulut mengikuti rentang kata, belum menyamai tiap fonem. Properti di tangan yang terdaftar hanya `spear` |
| [Studio Vite](STUDIO.md) untuk eksplorasi cepat, gerak napas, pakaian, cuaca dan kamera | `StoryShot.actor` tunggal dan subtitle per baris. Proyek ini punya format sendiri. Pemuat GLB tersedia di [Remotion](assets/README.md). Vite belum mendukungnya |
| [97 rekaman beserta kredit](extra-sounds/INDEX.md) dan 18 WAV bawaan template | Dua BGM termasuk di dalam 97. Paket 18 WAV punya keterangan asal dari pemilik template. Pastikan izin pemakaian untuk produksi ini. Belum ada penilaian dengar tiap file |
| Profil target dan [pelajaran produksi](blocky-3d-story-video/template/lab/lessons.md) | Angka historis milik contoh skill. Belum ada skor video baru, naskah terpilih, VO final atau gambar target pribadi |

## Yang akan dibuat agen

Urutkan per episode. Kerjakan kebutuhan tahap berikutnya saat materi dasarnya sudah dipilih. Kolom terakhir menjelaskan bukti yang harus bisa dibuka.

| Prioritas | Hasil kerja agen | Bukti selesai |
|---|---|---|
| P0 · identitas | Premis orisinal, petunjuk yang dibayar di akhir, lembar gaya satu halaman, satu warna identitas per tokoh, palet tiga suasana dan satu motif bunyi | `style.md` dan gambar karakter tetap mudah dibedakan kecil, dalam terang dan gelap |
| P0 · akting | Pose niat → aksi → reaksi, arah mata, aksen bahu/kepala, kontak langkah, reaksi lawan main yang sedikit terlambat | Potongan bergerak bisa dipahami tanpa audio. Mulut berhenti saat diam dan kaki tidak bergeser saat menapak |
| P0 · set | Tata depan, tengah dan belakang. Buat sendiri dengan geometri Three.js, misalnya bingkai pintu, kunci berwarna, genangan, uap atau jejak yang menunjukkan aktivitas sebelumnya | Frame awal dan akhir menjaga siluet, bayangan kontak dan arah cahaya. Latar tetap terbaca tanpa merebut fokus |
| P0 · kamera dan suara | Resep pengenalan tempat, dekat, lewat bahu dan mengikuti langkah. Sinkronkan ambience, potongan foley, aksen dan musik ke aksi | `beats.md`, `review-frames.tsv`, cuplikan gerak, mix dan draf kredit |
| P1 · pemakaian ulang | Variasi gerak menoleh, mundur ragu, berhenti lalu melirik. Buat potongan tunggal dari rekaman langkah, kain, ketukan dan benda bila dibutuhkan | Katalog gerak dan suara dengan ID, durasi, asal bahan, contoh penggunaan serta tes berulang |
| P1 · GLB | Gunakan pemuat lokal untuk model terpilih. Periksa skala, titik putar, material, bayangan dan waktu animasi | Pintu 933 serta ayam 816 dan 817 sudah dirender. Frame 78–81 identik pada concurrency 1 dan 4. Ada pengganti geometris jika gagal |
| P2 · setelah tayang | Buat dua pilihan pembuka dan gambar sampul dari frame asli, catat titik penonton keluar dan momen yang diulang bila datanya tersedia | Laporan membandingkan perubahan satu variabel dengan episode sejenis. Catat waktu dan biaya produksi juga |

P0 menyiapkan pilot. P1 dikerjakan sesuai kebutuhan cerita. P2 membantu memilih eksperimen berikutnya. Tidak perlu mengumpulkan semua bahan opsional sebelum mulai.

## Kalau ingin mencarikan GLB

**Sudah masuk 18 file, 17 model unik.** Mulai dari pintu 933/934 dan ayam 816/817 yang sudah tersedia. Merpati 3225 masih statis. Lihat [katalog](assets/models.json). Prioritas pertama adalah benda yang dapat disentuh dan bereaksi. Pilih bentuk sederhana, warna blok, material matte, tanpa logo atau karakter dari waralaba. Contoh berikut adalah alternatif sesuai adegan.

| Prioritas | Kata pencarian | Hal yang perlu diperiksa |
|---|---|---|
| 1 | `low poly wooden door separate frame CC0 glb` | Daun dan kusen terpisah agar bisa dibuka. Engsel di pinggir. Gagang terlihat dalam shot dekat |
| 2 | `stylized street market cart CC0 glb` | Roda dan kain tenda terpisah untuk gerak kecil. Bisa dipakai di depan maupun belakang kamera |
| 3 | `low poly pigeon animated glb CC0` | Ada klip diam dan terbang. Berguna sebagai reaksi lingkungan saat pintu terbanting |

Target praktis awal untuk satu properti latar adalah maksimal sekitar 10 ribu segitiga, tekstur 1K dan berkas 5 MB. Properti utama boleh lebih detail bila terlihat di kamera. Ini anggaran awal studio. Uji biaya render sebelum menolak model. Usahakan satu GLB dengan tekstur tertanam, tanpa ekstensi kompresi khusus. Kirim file asli bila tidak yakin. Agen memeriksa mesh, sumbu, skala, pivot, klip, material, dan kecocokan dengan avatar setinggi sekitar 5,2 stud.

**Lisensi.** Prioritaskan [CC0](https://creativecommons.org/publicdomain/zero/1.0/). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) juga memungkinkan penggunaan komersial dengan atribusi, tautan lisensi dan keterangan perubahan. Pertahankan pemberitahuan lain dari pembuat. Periksa tekstur, merek dan hak pihak ketiga. Untuk proyek monetisasi ini, lewatkan aset bertanda NC, editorial only atau tanpa syarat yang bisa diverifikasi. Label “free download” saja belum menjelaskan izin.

Taruh aset lokal di `assets/inbox/<id>/` bersama `source.md` dan bukti lisensi. Inbox dikecualikan dari Git. Agen memasukkan GLB unik ke submodule privat, menyiapkan salinan kerja di studio dan mengisi kredit per episode. Contoh isi `source.md` berikut.

```text
ID dan nama file =
Judul asli =
Nama akun pembuat =
URL halaman aset =
Lisensi, versi dan URL =
Tanggal unduh dan letak bukti =
Izin komersial, adaptasi, tekstur dan catatan pembuat =
Perubahan oleh agen dan shot pemakaian =
Teks kredit final =
```

## Kapan siap mencoba video

- [ ] Penonton, bahasa, format dan satu premis sudah dipilih.
- [ ] Naskah dan rekaman sudah disetujui. Penanda waktu kata penting sudah diperiksa.
- [ ] Lembar karakter dan properti utama terbaca. Setiap aset eksternal yang terpilih memiliki asal dan izin yang tercatat atau sudah diganti.
- [ ] Storyboard dan tes gerak memperlihatkan perubahan emosi, kontak fisik dan reaksi lingkungan. Periksa juga versi tanpa suara.
- [ ] Mix terdengar jelas di ponsel, pemeriksaan teknis lolos, dan pemilik menyetujui render penuh.

Keberhasilan artistik diuji lewat adegan dan respons penonton. Pendapatan dinilai dari hasil tayang dan biaya nyata. Skor gaya tidak memprediksi pendapatan.

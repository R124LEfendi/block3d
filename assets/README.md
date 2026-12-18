# Pustaka aset Block3D

Git menyimpan [pustaka privat](https://github.com/R124LEfendi/block3d-assets) sebagai submodule di `assets/library`. Repo utama tetap publik dan mengunci satu versi pustaka. Masuk dengan akun GitHub yang punya akses baca ke repo privat sebelum mengambil submodule.

## Komputer baru

```bash
git clone --recurse-submodules https://github.com/R124LEfendi/block3d.git
cd block3d
python3 scripts/check-assets.py
```

Untuk checkout lama, jalankan di root proyek.

```bash
git pull --ff-only
git submodule update --init --recursive
python3 scripts/check-assets.py
```

Pemeriksaan membutuhkan Python 3.10+ dan FFmpeg. Git biasa mengambil semua aset tanpa Git LFS. Jika akses ditolak, periksa akun GitHub dan ulangi perintah submodule. Unduhan ZIP repo publik tidak menyertakan isi repo privat.

## Isi dan pemakaian

- [Katalog audio](../extra-sounds/INDEX.md) memuat 10 WAV Freesound di repo utama serta 87 MP3 di `library/pixabay/`. Paket efek template tetap terpisah.
- [Indeks GLB](models.json) memuat nama file relatif terhadap `library/`, jumlah mesh, segitiga, klip, checksum dan tautan yang ditemukan. Dua salinan `pixellabs-glb-3347` memiliki SHA-256 identik. Hanya satu disimpan di Git.
- Simpan GLB utuh. Skrip cerita kelak memilih model, skala, posisi, arah, pivot, klip dan waktu animasi. Pemuat GLB untuk Remotion masih perlu dibuat. Untuk render, salin hanya model yang digunakan ke studio kerja, tunggu tekstur selesai dimuat lalu evaluasi animasi berdasarkan nomor frame. Jangan menerbitkan folder sumber sebagai bagian situs.
- Untuk uji pertama pilih `quaternius_cc0-chick-816` atau `quaternius_cc0-chicken-817`. Keduanya memiliki `Idle`, `Idle_Peck` dan `Run`. Pintu 933 dan 934 memisahkan kusen, daun dan gagang. Uji titik engsel sebelum memutar daun bersama gagang. Merpati 3225 dan gerobak 801 masing-masing berupa satu mesh statis. Model gerai taco 6638 dan ayam 6650 melebihi 150 ribu segitiga per objek. Uji versi ringan untuk latar.
- Halaman yang ditemukan berdasarkan ID adalah petunjuk sumber. `page: null` berarti halaman belum dicocokkan. Periksa lisensi dan bukti unduh setiap aset yang dipakai sebelum rilis. Nama akun saja tidak membuktikan lisensi. [Ketentuan Pixabay](https://pixabay.com/service/terms/) membatasi distribusi aset mentah. Jaga akses repo aset tetap privat.

## Penambahan berikutnya

Masukkan file baru ke `assets/inbox/` yang diabaikan Git. Simpan bukti lisensi pribadi secara terpisah. Periksa duplikat SHA-256, pindahkan salinan unik ke repo privat dan perbarui katalog di repo utama. Untuk mengubah submodule setelah clone, jalankan `git -C assets/library switch main` lalu `git -C assets/library pull --ff-only` sebelum menambahkan file. Setelah persetujuan pemilik, commit dan push repo privat lebih dulu. Periksa aset lalu commit penghubung `assets/library` dan katalog di repo utama. Hindari memasukkan MP3 atau GLB langsung ke repo publik.

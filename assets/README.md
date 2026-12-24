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

- [Katalog audio](../extra-sounds/INDEX.md) memuat 10 WAV Freesound di repo utama serta 96 MP3 di `library/pixabay/`. Paket efek template tetap terpisah.
- [Indeks GLB](models.json) memuat nama file relatif terhadap `library/`, jumlah mesh, segitiga, klip, checksum dan tautan yang ditemukan. Dua salinan `pixellabs-glb-3347` memiliki SHA-256 identik. Hanya satu disimpan di Git.
- Simpan GLB utuh. Skrip cerita kelak memilih model, skala, posisi, arah, pivot, klip dan waktu animasi. Pemuat GLB tersedia di template Remotion. Untuk render, salin hanya model yang digunakan ke studio kerja, tunggu tekstur selesai dimuat lalu evaluasi animasi berdasarkan nomor frame. Jangan menerbitkan folder sumber sebagai bagian situs.
- Untuk uji pertama pilih `quaternius_cc0-chick-816` atau `quaternius_cc0-chicken-817`. Keduanya memiliki `Idle`, `Idle_Peck` dan `Run`. Pintu 933 dan 934 memisahkan kusen, daun dan gagang. Uji titik engsel sebelum memutar daun bersama gagang. Merpati 3225 dan gerobak 801 masing-masing berupa satu mesh statis. Model gerai taco 6638 dan ayam 6650 melebihi 150 ribu segitiga per objek. Uji versi ringan untuk latar.
- Halaman yang ditemukan berdasarkan ID adalah petunjuk sumber. `page: null` berarti halaman belum dicocokkan. Periksa lisensi dan bukti unduh setiap aset yang dipakai sebelum rilis. Nama akun saja tidak membuktikan lisensi. [Ketentuan Pixabay](https://pixabay.com/service/terms/) membatasi distribusi aset mentah. Jaga akses repo aset tetap privat.

## Penambahan berikutnya

Masukkan file baru ke `assets/inbox/` yang diabaikan Git. Simpan bukti lisensi pribadi secara terpisah. Periksa duplikat SHA-256, pindahkan salinan unik ke repo privat dan perbarui katalog di repo utama. Untuk mengubah submodule setelah clone, jalankan `git -C assets/library switch main` lalu `git -C assets/library pull --ff-only` sebelum menambahkan file. Setelah persetujuan pemilik, commit dan push repo privat lebih dulu. Periksa aset lalu commit penghubung `assets/library` dan katalog di repo utama. Hindari memasukkan MP3 atau GLB langsung ke repo publik.

## GLB di Remotion

Tambahkan `models` ke satu shot di `story.json`. Gunakan ID dari [katalog](models.json). Contoh berikut membuka pintu dan menggerakkan anak ayam selama 33 frame pada set `coop`. Pertahankan field aktor, kamera, cue dan pencahayaan shot.

```json
{
  "set": "coop",
  "models": [
    {
      "id": "quaternius_cc0-door-933", "height": 7, "pos": [0, 0, 0],
      "hinge": {
        "nodes": ["Door", "DoorHandle"],
        "keys": [{"f": 0, "v": 0}, {"f": 5, "v": -3, "ease": "sine"}, {"f": 21, "v": 97, "ease": "backOut"}]
      }
    },
    {
      "id": "quaternius_cc0-chick-816", "height": 1.4, "pos": [0, 0, -3.8],
      "clip": "Run", "shadow": 1.75,
      "path": [{"f": 0, "pos": [0, 0, -3.8]}, {"f": 32, "pos": [0, 0, 2]}]
    }
  ]
}
```

- `pos` memakai koordinat [x, y, z] di pusat alas. `height` dalam stud, `yaw` dalam derajat dan `shadow` adalah lebar bayangan kontak. Bila ada `path`, posisi mengikuti lintasan. Gunakan frame lokal yang meningkat.
- `clip` memakai nama animasi persis dari GLB. `speed` mengalikan laju. `offset` menambahkan frame untuk meneruskan fase gerak melewati cut. Setiap instance memakai kerangka sendiri.
- `hinge` memutar node pertama dan pengikutnya terhadap sumbu Y di titik asal node pertama. `v` dalam derajat. Sesuaikan titik putar di model bila tidak berada pada engsel.
- Dari studio jalankan `python3 ../scripts/prepare-models.py projects/<slug>` sebelum build. Hanya model pilihan dengan checksum yang cocok disalin ke `public/models`. Uji tekstur, pivot, klip dan pencahayaan tiap model baru. Pemuat mengharapkan GLB mandiri tanpa kompresi Draco atau KTX2.

### Mengulang tes dua channel

Setelah memasang dependensi studio kerja, jalankan dari root. Tes ini langsung membuat props Remotion dan musik serta efek suara selama 6,3 detik. Tidak ada VO atau caption. Klip aktor `listenAtDoor`, `spotChick` dan `startledHop` dapat dipakai ulang.

```bash
python3 scripts/coop-test.py
cd blocky-studio
for channel in global indonesia; do
  npx remotion render src/index.ts Final "out/$channel.mp4" --props="out/$channel.json" --gl=angle --crf=15 --concurrency=3 --timeout=120000
done
```

## Aset masuk untuk pilot

`gerobak-bakso` berasal dari FBX lokal. Salinan GLB untuk pratinjau memuat tekstur hingga 512 piksel tanpa geometri jalan. Tiga referensi tambahan tidak ditemukan saat impor (`F006.TIF`, `asphalt_01_n.jpg`, `chipboard_01_normal_2k.jpg`). Warna logam, karet dan pegangan disesuaikan. Periksa gerobak saat kamera dekat. Pasangan `gal-b-slippers-3604` berwarna biru, jadi adegan sandal tertukar perlu dua warna. Verifikasi sumber dan izin sebelum rilis.

Dua OBJ tetap di inbox sampai materialnya tersedia atau dibuat pengganti. Nama pasangan yang dirujuk adalah `Wooden_Cart_A.mtl` dan `wooden_car_toy_retro_2.mtl`. Pertahankan berkas tekstur yang dirujuk MTL jika tersedia.

## Aset bank cerita

Pratinjau lokal di `portrait/assets/model-baru.png`. Susunan dari kiri ke kanan sesuai tabel. Semua model baru statis. Periksa sumber dan hak penggunaan sebelum publikasi.

| Baris | Kiri | Tengah | Kanan |
|---|---|---|---|
| 1 | `baby-dragon-green` | `block-explorer` | `white-wizard` |
| 2 | `color-cylinders` | `barbecue-grill` | `subway-car` |
| 3 | `toast-slices` | `febrianes86-camera-4278` | `quaternius_cc0-washing-machine-681` |

- Sumber OBJ di `library/sources/`. Empat GLB hasil konversi memakai material sementara. Jika tersedia, tambahkan `3d-model.mtl`, `BarbequeGrill.mtl`, `SubwayBar.mtl`, `toasts.mtl` bersama tekstur rujukan. Bentuk silinder pada 3d-model.obj belum teridentifikasi lebih spesifik.
- Naga 500.004 segitiga dan gerbong 426.164 segitiga perlu uji beban. Kamera punya delapan mesh. Mesin cuci hanya satu mesh.
- Delapan rekaman tambahan diberi ID terpisah. Kredit bertanda `filename_only` mengikuti nama unduhan. Lengkapi URL sumber dan cek izin sebelum menghapus tanda itu. Gunakan `foley.door_knock_alt` untuk versi baru agar ID lama tetap sama.

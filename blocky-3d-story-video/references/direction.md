# Arahan gerak untuk produksi Block3D

## Sebelum storyboard

Untuk tiap shot tulis pemicu, arah pandang, aksi utama, benda yang harus terlihat, dan apa yang sengaja diam. Tentukan satu perubahan visual yang bisa dibaca tanpa suara. Pakai waktu lokal shot pada 30 fps. Cek panjang shot hasil build jika durasi VO berubah. Mode lama tetap sah.

Contoh potongan aktor yang mendengar balasan dari kanan layar dalam shot 48 frame.

```json
{
  "character": "hero", "pos": [0, 4],
  "faces": [{"f":0,"v":"blank"},{"f":14,"v":"worried"}],
  "reaction": {"at": 6, "x": 0.85, "y": 0.25, "strength": 0.8}
}
```

- Mata bergeser dalam tiga frame. Kepala mulai menyusul dua frame setelah pemicu. Badan condong dan rambut kembali tenang di sekitar frame ke-17 setelah pemicu. Pertahankan garis pandang antarpotongan.
- x dan y dari −1 sampai 1. Positif ke kanan dan bawah pada wajah frontal. Periksa profil secara visual. strength bernilai 0 sampai 1 untuk kontribusi kepala dan badan. Gabungkan dengan clip kecil agar putaran tidak berlebihan.
- Untuk waktu berhenti pakai eyesOnly bernilai true. Hilangkan clip, path, talk dan gerak lain yang tidak diinginkan. Untuk kedipan terjadwal, gunakan faces dan matikan blink otomatis dengan alasan tercatat. Jangan menambahkan gerak pada tubuh yang seharusnya membeku.

Contoh nilai camera untuk membuka benda di samping tokoh.

```json
{
  "fov": 45,
  "keys": [{"f":0,"pos":[0,4,13],"target":[0,3.6,4]}],
  "move": {"from":4,"to":36,"arc":-9,"push":0.06}
}
```

Gerak ditambahkan ke keys dengan percepatan dan perlambatan halus. arc mengorbit target pada sumbu vertikal dalam derajat (−25 sampai 25). push mengurangi jarak sebagai fraksi (−0,3 sampai 0,3). Pakai nilai negatif untuk mundur. Jangan pakai keduanya nol. Hindari orbit untuk kamera tepat di atas target. Saat subjek berjalan ikuti dengan keys. Untuk kejutan, bawa kamera ke benda sebelum kata kunci selesai. Pertahankan jeda setelah pengungkapan. Empat shot berpola sama memicu tinjauan, termasuk pola yang sengaja diulang.

## Set dan kontak

- Susun objek dekat, subjek dan latar. Pilih kontras warna atau cahaya di tepi siluet. Uji objek gelap pada layar kecil. Pada kaca, sisakan cukup ruang agar bahu asli dan wajah pantulan terbaca bersama.
- Di builder set gunakan satu `const surface = surfaceMaps()` dari `../tex/surfaces` per stage. Beri material lingkungan `material.map = surface("plaster", 2)`, "asphalt" atau "denim" sebelum render. Hindari tekstur ramai di wajah dan area teks. Pakai seed tetap untuk mencegah kedipan.
- Untuk barang bawaan gunakan av.handAnchor atau wearer model yang sudah didukung. Untuk insert jari, pisahkan fase mendekat, menyentuh dan melepas. Saat hanya mengancam menekan, sisakan jarak. Cocokkan onset bunyi dengan titik kontak. Pastikan simbol masih terlihat.

## Lingkungan dan cahaya

Tambahkan satu entri ke vfx pada shot yang memiliki set dasar sesuai. Misalnya `{"type":"scenery","place":"street","school":true,"wet":true}` atau `{"type":"scenery","place":"laundry","freeze":true}`. Jalankan `npx tsx scripts/test-scenery.ts` setelah mengubah efek ini.

- Lantai berada pada y=0, kamera melihat dari sisi +Z. Preset street memakai rumah berjarak 6 unit dan tiang pada x=±3. Pilih school atau shop, atur schoolName atau shopName jika perlu. Gunakan traffic hanya untuk sapuan lampu malam. Opsi wet menambahkan kilau dan percikan. Hujan, pagar, aspal dan rumah dasar tetap berasal dari set. Jangan pasang pohon jalan di dalam kelas.
- Laundry mengasumsikan mesin cuci setinggi 6,5 unit dan muka mesin di z=0,5. Atur ulang letak properti bila ukuran set berubah. freeze memberi pulsa cahaya pada frame lokal 6. Kunci gerak benda yang membeku di shot terkait.
- Gunakan offset dalam frame agar fase gerak pohon dan percikan kontinu. Setel nol untuk efek satu kali. Periksa papan nama, wajah dan caption di ponsel. Pastikan bayangan jelas pada sudut kamera atas.

## Bukti wajib untuk persetujuan

1. Jalankan `npx tsx scripts/test-direction.ts` di studio setelah perubahan engine. Lanjutkan urutan prepare, build, check-story dari AGENTS.md. Jika memakai studio lama tanpa fitur ini, integrasikan hanya berkas terkait lalu uji. Jangan timpa studio.
2. Periksa 15%, 50%, 85% dan akhir sesuai review-frames.tsv. Tambahkan frame tepat sebelum kontak, ketika menyentuh, dan sesudah. Periksa wajah, arah mata, kaki, caption, benda dan tepi layar. Untuk revisi buat perbandingan sinkron kiri lama dan kanan baru dengan audio yang sama.
3. Tonton tes pendek tanpa suara lalu dengan suara. Catat apa yang benar-benar dilihat dan didengar. Untuk target 1080 × 1920 uji still ukuran asli, termasuk teks panjang. Hentikan render penuh sampai storyboard dan render lokal disetujui.
4. Saat merender sebagian, beri awalan hingga 30 frame lalu pangkas tepat pada nomor frame tujuan. Periksa sambungan, durasi, dan semua peringatan check-delivery.py. Jika frame gelap disengaja catat alasannya. Jika WebGL gagal, ulangi bagian itu. Catat skor gaya dan hasil penilaian visual secara terpisah.

## Petunjuk dalam cahaya bergerak

Masukkan satu efek berikut ke daftar `vfx` shot. Contoh ini memakai 90 frame lokal. Senter mulai di gagang, turun ke lantai lalu menahan arah selama 29 frame.

```json
{
  "type": "clueLight",
  "mode": "torch",
  "angle": 13,
  "keys": [
    {"f": 0, "from": [1.8,2.6,5.35], "to": [0.76,3.6,0.3], "power": 18},
    {"f": 60, "from": [1.8,2.6,5.35], "to": [0.71,0.12,0.9], "power": 64},
    {"f": 89, "from": [1.8,2.6,5.35], "to": [0.71,0.12,0.9], "power": 64}
  ]
}
```

- Pilih `torch` untuk warna hangat atau `platform` untuk warna dingin. Ubah `color` dengan heksadesimal enam digit bila perlu. `angle` adalah sudut separuh kerucut dalam derajat. `range` adalah jarak jangkau. Intensitas mengikuti jarak ke permukaan.
- Untuk senter yang dipegang, pasang `"grip":{"actor":0,"side":"R"}` di tingkat efek dan hapus semua `from`. Target `to` tetap dalam koordinat dunia. Pasang model senter terpisah. Jangan pakai `follow` bersama efek ini.
- Gunakan minimal dua kunci, berurutan dengan jarak minimal enam frame. Tahan sasaran dengan mengulang nilai yang sama. Hindari strobo. Aktifkan bayangan untuk memperlihatkan penghalang. Bila cahaya terpotong bahu, geser sumber atau perbaiki pose.
- Jalankan `npx tsx scripts/test-clue-light.ts`. Periksa klip 6–8 detik pada satu tab GPU, skala 1. Putar tanpa audio. Catat saat petunjuk pertama kali terbaca, saat disorot, dan ketika sorot pergi. Cek pupil, bayangan, pantulan dan caption pada ukuran ponsel. Bandingkan waktu render dan memori dengan lampu diam pada frame yang sama.

## Mulai episode 6 · arah perhatian dan kedalaman ruang

Untuk semua video baru Pubed dan Rocky, termasuk revisi lokasi, gunakan satu denah 3D tetap per lokasi. Bangun ruang yang tersambung dengan kedalaman nyata, sisi dan jalur masuk yang terlihat dari sudut lain. Pertahankan posisi pintu, furnitur dan pemeran antarshot kecuali ada perpindahan dalam cerita. Saat fokus berpindah ke subjek berdekatan dalam ruang dan waktu yang sama, utamakan satu shot kontinu. Geser posisi dan target kamera, mulai dan berhenti halus, lalu tahan agar aksi terbaca. Cut boleh untuk kejutan, ritme komedi, lompatan waktu atau pandangan terhalang. Catat alasannya di status.md. Sebelum menyetujui storyboard, periksa denah, dua sudut berbeda dan putar cuplikan perpindahan tanpa suara. Catat frame, paralaks, arah layar dan penghalang. Jika lokasi terasa datar atau tata letak berubah tanpa sebab, perbaiki sebelum render.

- Awali setiap aktor dengan `clips: []` jika belum ada aksi. Biarkan kedipan alami. Jangan menambahkan `notice` saat cut, selesai berjalan, atau saat figuran masuk. Pakai hanya jika tokoh baru menyadari sesuatu. Tandai frame pemicu, gerakkan mata lalu kepala, beri waktu untuk diam. Dialog tidak mengangguk otomatis.
- Gambar denah sederhana per lokasi. Tandai jalur jalan, pintu, belokan, tujuan, sumber cahaya, posisi kamera dan penghalang. Buat dinding samping dan atap yang tetap menyambung dari arah balik. Jika masuk ke bangunan, lanjutkan ukuran pintu, arah masuk dan posisi jendela ke interior. Gunakan `market06` untuk uji jalan pertokoan. Itu set eksterior.
- Atur jarak berdasarkan aktivitas. Pembeli di tepi kios, pemilik di balik meja, pejalan di sisi lain dan pemeran utama di jalur bebas. Periksa agar lintasan tak menembus aktor. Hindari satu baris kecuali adegan membutuhkannya.
- Mulai dengan gambar yang memperlihatkan hubungan tempat. Ikuti pandangan tokoh ke pintu, papan toko, atau tokoh lain dengan mengubah target kamera. Geser posisi kamera untuk menunjukkan paralaks. Periksa sudut balik melewati bahu. Pertahankan arah layar saat memotong. Jangan gunakan gerak kamera sebagai pengganti aksi.
- Periksa cuplikan tanpa suara di awal, tengah dan akhir gerakan. Hentikan untuk koreksi bila wajah tertutup, tubuh bersinggungan, kamera menembus bangunan, atau gerak kepala berulang tanpa alasan. Catat temuan pemeriksa `notice`, kedalaman kelompok dan sumbu kamera di status. Sumbu dunia hanyalah petunjuk, cek arah wajah secara visual.

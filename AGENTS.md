# Block3D

Untuk produksi cerita, mulai dengan [peta aset](UPGRADE.md), [alur kerja](PRODUKSI.md), [skill](blocky-3d-story-video/SKILL.md) dan `lab/lessons.md` studio aktif. Ikuti titik persetujuan skill. Lanjutkan dari `status.md` milik proyek. Tulis bukti dan hal yang belum diuji di setiap serah terima.

- Untuk dua channel YouTube, ikuti [panduan channel](channels/README.md). Pakai preset hero berbeda serta VO, caption, timing dan master terpisah. Cek [submodule aset](assets/README.md) dengan `python3 scripts/check-assets.py`.
- Gunakan salinan kerja Remotion untuk cerita multiaktor. Jangan menimpa studio aktif atau menjadikan template tempat menyimpan episode. Untuk aplikasi Vite baca [STUDIO.md](STUDIO.md).
- Pertahankan ID dari [katalog audio](extra-sounds/INDEX.md). Dari studio kerja di `blocky-studio/`, jalankan `python3 ../scripts/prepare-models.py projects/<slug>` dan `python3 ../scripts/sounds.py prepare projects/<slug>` sebelum `build-video.ts` dan `python3 ../scripts/check-story.py projects/<slug>` sesudahnya. Periksa setiap pesan TINJAU. Perbaiki GAGAL sebelum melanjutkan.
- Buka storyboard, cek frame gerak dan putar tes pendek sebelum render penuh. Catat frame dan hasil dengar yang benar-benar diperiksa. Jangan menyimpulkan mutu gerak dari satu gambar atau keterbacaan dialog dari meter audio.
- Simpan MP3 Pixabay dan GLB di submodule privat `assets/library`. Simpan bukti pribadi di luar Git. Bedakan kredit draf dari kredit master yang sungguh dipakai. Jangan mengunggah, menerbitkan atau menjalankan TTS eksternal tanpa instruksi pemilik.
- Sebelum persetujuan pemeran, jalankan `npx tsx scripts/test-hair.ts` dari studio. Buka `HairSheet` sesuai tahap 4 untuk semua pemeran termasuk figuran. Catat hasil tiap kolom. Jika ada lingkaran kulit, bagian tengah kosong atau duri terpisah, perbaiki dan ulangi pratinjau yang terdampak.
- Setiap episode mengikuti bagian “Paket bahasa dan judul” di PRODUKSI.md. Pubed mendapat satu video Inggris dan dua trek audio tambahan (Indonesia dan Hindi). Rocky mendapat video Indonesia sendiri. Isi judul dan hashtag per bahasa, lalu jalankan `scripts/check-delivery.py` sebelum serah terima. Izin Edge untuk pilot tidak berlaku otomatis untuk naskah baru.

For Windows migration and an optional Roblox Studio test, read [WINDOWS-ROBLOX.md](WINDOWS-ROBLOX.md).

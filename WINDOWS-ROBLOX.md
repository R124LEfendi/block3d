# Block3D di Windows

Gunakan Windows 11 jika tersedia. Pertahankan salinan Linux sampai hasil pemulihan terverifikasi. Pasang Git for Windows, Python 3.10 atau lebih baru, Node.js beserta npm, dan FFmpeg beserta ffprobe di PATH. Login GitHub dengan akun yang boleh membaca kedua repo. Di PowerShell, dari folder induk yang pendek seperti C:\dev, jalankan

```powershell
git clone --recurse-submodules https://github.com/R124LEfendi/block3d.git
Set-Location block3d
py -3 scripts/check-assets.py
py -3 scripts/restore-workspace.py
Set-Location blocky-studio
npm.cmd ci
npm.cmd run typecheck
Set-Location ..
```

Untuk clone yang sudah ada gunakan `git pull --ff-only` lalu `git submodule update --init --recursive`. Pemulihan menyalin berkas yang belum ada dan membuat studio dari template jika belum ada. Studio lama tidak ditimpa. Periksa perbedaan lokal sebelum memperbarui manual. Salinan di assets/library/workspace adalah cadangan saat migrasi. Perubahan berikutnya di folder kerja tidak otomatis disinkronkan.

Periksa naskah CapCut-06-Rocky-ID.txt dan CapCut-06-Pubed-EN.txt, RENCANA-EPISODE-06.md serta kedua proyek di blocky-studio/projects. Master Pubed ada di portrait/episode-05/master-kereta. Saat migrasi master Rocky terbaru tidak ada di folder asal. Proyek loker-rev06-ketujuh-indonesia dan mix tersedia. Cache, dependensi, kredensial dan lingkungan Python lokal tidak disalin. Skrip render Bash mengandalkan Linux, flock dan Chrome ANGLE. Gunakan lingkungan Linux yang sudah diuji sampai render Windows terverifikasi.

## Hubungkan Studio dengan Codex lokal

1. [Instal Roblox Studio](https://create.roblox.com/docs/studio/setup), masuk dan buka proyek Baseplate baru. Jalankan Codex dari Windows dengan akun Windows yang sama.
2. Di Assistant buka menu tiga titik, pilih **Manage MCP Servers**, aktifkan **Enable Studio as MCP server**. Gunakan Quick Connect untuk Codex CLI bila tersedia. Jika tidak, ikuti konfigurasi yang ditampilkan Studio. Contoh PowerShell untuk Codex CLI dengan lokasi bawaan

```powershell
Test-Path "$env:LOCALAPPDATA\Roblox\mcp.bat"
codex mcp add Roblox_Studio -- cmd.exe /c "%LOCALAPPDATA%\Roblox\mcp.bat"
codex mcp list
```

3. Buka kembali sesi Codex. Minta agen membaca nama place aktif dan daftar objek Workspace tanpa mengubah apa pun. Daftar konfigurasi MCP saja belum membuktikan akses. Jika berhasil, simpan proyek tes terpisah dan minta agen membuat gerakan kamera dari dua bangku ke pintu. Jangan publikasikan.
4. Coba satu adegan pendek dahulu. Catat sumber dan izin tiap aset. Periksa skrip bawaan model sebelum Play. Uji pengambilan gambar vertikal, ketepatan durasi dan sinkronisasi audio. Sambungan MCP tidak otomatis merekam video atau mengonversi aset ke Remotion.

Panduan resmi tersedia di [Roblox Studio MCP](https://create.roblox.com/docs/studio/mcp) dan [Codex MCP](https://developers.openai.com/codex/mcp/).

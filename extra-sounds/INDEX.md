# Katalog suara Block3D

**106 rekaman** terdiri dari 10 WAV Freesound berlabel CC0 dan 96 MP3 dari 47 akun Pixabay, termasuk tiga BGM. Paket [18 WAV untuk penyuntingan](../blocky-3d-story-video/template/sfx/usage.md) disimpan terpisah di template. `hit` dan `whoosh` dibuat mixer. ID lama dari kedua koleksi tetap berlaku.

- [manifest.json](manifest.json) memetakan ID ke lokasi relatif dari folder ini. Contoh, `foley.door_knock` menunjuk ke `../assets/library/pixabay/foley.door_knock.mp3`.
- [credits.json](credits.json) menyimpan judul, akun pengunggah, halaman sumber, lisensi, durasi dalam detik dan SHA-256. Entri Pixabay juga memuat ID situs dan nama asli. Username dan ID dicocokkan dengan halaman Pixabay. Label pemakaian mengikuti katalog lama atau deskripsi sumber. Dengarkan rekaman sebelum memutuskan titik potong.
- MP3 berada di [submodule privat](../assets/README.md). Di komputer baru gunakan clone rekursif. Periksa audio dengan `python3 scripts/sounds.py check` dari root. Perlu Python 3.10+ dan FFmpeg.
- [Ketentuan Pixabay](https://pixabay.com/service/terms/) membatasi distribusi rekaman lepas. Gunakan sebagai bagian dari karya kreatif. Simpan bukti unduh dan periksa hak pihak lain, khususnya untuk meme, suara orang dan sampel musik. Nama akun menunjukkan pengunggah. Untuk `horror.scream_woman`, judul juga menyebut rekaman lain sehingga asal sampel perlu diperiksa. [Ringkasan lisensi](https://pixabay.com/service/license-summary/).

- `bgm.piano_logo` · Piano Logo oleh andriih · Pixabay 652249 · 24,48 detik. Kredit berdasarkan nama file. Verifikasi sumber dan izin sebelum terbit.

## Memasang suara di Remotion

Di `story.json` masukkan potongan berikut ke **satu shot**. Field `sfx` tingkat teratas hanya untuk kapitalisasi caption. Gunakan `at` dalam frame lokal atau `word` sebagai indeks kata global. Keduanya dimulai dari 0. `gain` dalam dB, `lead` dan `dur` dalam detik.

```json
{
  "sfx": [
    {"type": "rain_light", "at": 0, "dur": "shot", "gain": -3},
    {"type": "foley.door_knock", "at": 8, "gain": -4}
  ]
}
```

Dari root, jalankan sebelum `build-video.ts` dan ulangi setelah mengganti cue.

```bash
python3 scripts/sounds.py prepare blocky-studio/projects/nama-proyek
```

Alat menyalin WAV atau mengonversi MP3 terpilih ke `<studio>/sfx/<id>.wav` mono 48 kHz, menjaga file berbeda yang sudah ada, dan membuat ulang `audio-credits.generated.md` di proyek. Tambahkan `--music bgm.calm_piano` jika dipilih, lalu berikan `--music sfx/bgm.calm_piano.wav` ke mixer. Draf kredit berasal dari daftar pilihan. Hapus cue yang tak terdengar di hasil akhir, tambahkan kredit eksternal dan simpan versi final terpisah.

**Urutan mix**. Mulai dengan narasi, isi ruang dengan satu ambience, sinkronkan kontak fisik, baru tambahkan aksen dan musik. Jangan beri whoosh otomatis pada setiap cut. Bandingkan dengan dan tanpa musik di speaker ponsel.

- Tanpa `dur`, mixer memutar rekaman dari awal sampai habis atau sampai narasi berhenti. Banyak rekaman langkah berisi satu rangkaian. Untuk satu langkah, potong satu kontak ke WAV dengan ID baru di studio dan catat asalnya di `sfx/credits.json`.
- Dengan `dur`, mixer mengulang layer mengikuti posisi waktu global. Pakai untuk latar. Cek sambungannya saat didengar. `lead` menggeser awal bunyi lebih dini, misalnya `riser` sepanjang 1,84 detik harus berakhir tepat saat kejutan.
- Angka `vol` di bawah diwarisi dari indeks lama sebagai referensi pengali amplitudo. Jangan salin ke `gain`. Mixer sudah mengatur level dasar berbeda untuk efek dan latar. Periksa ulang setelah kompresi AAC.

## Freesound · CC0 · 10

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `pop` | 0.50 | [martian](https://freesound.org/people/martian/sounds/19286) | Kemunculan benda |
| `drip` | 0.47 | [deleted_user_2104797](https://freesound.org/people/deleted_user_2104797/sounds/166325) | Tetes tunggal |
| `thunder` | 4.00 | [DaniloSFX](https://freesound.org/people/DaniloSFX/sounds/672776) | Guntur |
| `splash` | 2.00 | [wormer2](https://freesound.org/people/wormer2/sounds/415668) | Percikan air |
| `rain_light` | 30.00 | [Sassaby](https://freesound.org/people/Sassaby/sounds/400178) | Gerimis |
| `rain_heavy` | 30.00 | [dersinnsspace](https://freesound.org/people/dersinnsspace/sounds/435221) | Hujan lebat |
| `fire` | 30.00 | [florianreichelt](https://freesound.org/people/florianreichelt/sounds/563766) | Api berderak |
| `crowd_panic` | 11.73 | [DigestContent](https://freesound.org/people/DigestContent/sounds/459101) | Kerumunan panik |
| `crowd_cheer` | 5.13 | [qubodup](https://freesound.org/people/qubodup/sounds/182572) | Sorak kerumunan |
| `hiss` | 3.00 | [SukritSen](https://freesound.org/people/SukritSen/sounds/398077) | Desis uap |

## Suasana · 8

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `amb.city_tram` | 36.41 | [freesound_community](https://pixabay.com/sound-effects/city-city-tram-field-recording-with-zoom-h2n-29085/) | Suasana kota / jalanan + trem (`vol 0.15`) |
| `amb.forest_night` | 51.64 | [CapaholiczSFX](https://pixabay.com/sound-effects/nature-forest-soundscape-night-time-403609/) | Suasana hutan malam (`vol 0.15–0.20`) |
| `amb.neutral_dark` | 17.66 | [CoffeeBagAudioLab](https://pixabay.com/sound-effects/ambient-sfx-250344/) | Ambience latar netral/misterius (`vol 0.15`) |
| `amb.rain_calm` | 108.67 | [Liecio](https://pixabay.com/sound-effects/nature-calming-rain-257596/) | Hujan tenang panjang, cocok untuk narasi sedih/reflektif (`vol 0.15`) |
| `amb.rain_heavy` | 69.89 | [SoundReality](https://pixabay.com/sound-effects/film-special-effects-rain-sound-550289/) | Suara hujan deras (`vol 0.15–0.22`) |
| `amb.wind_cemetery` | 12.62 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/cemetery-wind-467488/) | Angin kuburan / malam mencekam (`vol 0.18`) |
| `amb.wind_eerie` | 12.62 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/horror-eerie-wind-478386/) | Angin seram untuk adegan sepi/twist (`vol 0.18`) |
| `amb.wind_winter` | 13.39 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/nature-freezing-winter-wind-499654/) | Angin dingin / badai salju (`vol 0.18`) |

## Musik · 2

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `bgm.blues_guitar` | 39.91 | [Ncone](https://pixabay.com/sound-effects/musical-bgm-blues-guitar-loop-192099/) | BGM gitar blues santai/nostalgia (`vol 0.10–0.14`) |
| `bgm.calm_piano` | 12.02 | [Ncone](https://pixabay.com/sound-effects/musical-calm-melody-lloop-197039/) | BGM melodi tenang (`vol 0.10–0.15`) |

## Ketegangan · 9

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `horror.braam` | 8.93 | [BryanSantosBreton](https://pixabay.com/sound-effects/film-special-effects-biodynamic-impact-braam-tonal-dark-184276/) | Braam gelap sinematik untuk momen twist (`vol 0.45`) |
| `horror.clock` | 5.62 | [khemrajdotin](https://pixabay.com/sound-effects/film-special-effects-wall-clock-sounds-sfx-176674/) | Detik jam dinding sunyi/tegang (`vol 0.28`) |
| `horror.heartbeat` | 16.03 | [SoundReality](https://pixabay.com/sound-effects/people-heart-beat-137135/) | Detak jantung stabil/tegang (`vol 0.35`) |
| `horror.heartbeat_dramatic` | 22.54 | [kauasilbershlachparodes](https://pixabay.com/sound-effects/people-dramatic-heartbeat-sound-effect-493998/) | Detak jantung dramatis untuk membangun tensi (`vol 0.35`) |
| `horror.loop` | 24.91 | [freesound_community](https://pixabay.com/sound-effects/horror-horror01-loop-29220/) | Drone/loop horor menegangkan (`vol 0.16–0.22`) |
| `horror.scream` | 30.02 | [Jusatti890](https://pixabay.com/sound-effects/horror-scream-horror-sfx-490914/) | Efek teriakan horor (`vol 0.35`) |
| `horror.scream_woman` | 8.12 | [u_1lqdtn3no3](https://pixabay.com/sound-effects/people-dragon-studio-woman-screaming-sfx-screaming-sound-effect-320169-530963/) | Teriakan wanita panik/horor (`vol 0.35`) |
| `horror.stinger` | 4.92 | [freesound_community](https://pixabay.com/sound-effects/horror-horror-sfx-02-37508/) | Stinger horor / jumpscare ringan (`vol 0.40`) |
| `horror.wrong_place` | 32.04 | [SoundReality](https://pixabay.com/sound-effects/film-special-effects-wrong-place-129242/) | Atmosfer "ada yang salah" / misteri gelap (`vol 0.16`) |

## Benturan dan ledakan · 10

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `impact.boom` | 15.91 | [SUBMORITY](https://pixabay.com/sound-effects/film-special-effects-boom-geomorphism-cinematic-trailer-sound-effects-123876/) | Boom sinematik besar / impact trailer (`vol 0.45`) |
| `impact.explosion` | 5.50 | [SoundReality](https://pixabay.com/sound-effects/film-special-effects-explosion-fx-343683/) | Ledakan singkat untuk benturan besar |
| `impact.explosion_loud` | 2.90 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/film-special-effects-loud-explosion-425457/) | Ledakan keras di klimaks |
| `impact.explosion_nuclear` | 7.58 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/film-special-effects-nuclear-explosion-386181/) | Ledakan besar dengan ekor panjang |
| `impact.gong` | 7.54 | [Alban_Gogh](https://pixabay.com/sound-effects/film-special-effects-quot-gong-quot-sound-effect-308757/) | Gong dramatis (`vol 0.40`) |
| `impact.metal` | 1.15 | [RibhavAgrawal](https://pixabay.com/sound-effects/film-special-effects-metal-beaten-sfx-230501/) | Hantaman logam (`vol 0.45`) |
| `impact.metal_boom` | 13.08 | [SUBMORITY](https://pixabay.com/sound-effects/film-special-effects-morphed-metal-discharged-cinematic-trailer-sound-effects-124763/) | Dentuman metalik dramatis (`vol 0.40`) |
| `impact.punch` | 1.57 | [soraatwod](https://pixabay.com/sound-effects/punch-416719/) | Pukulan keras (`vol 0.45`) |
| `impact.thunder` | 7.16 | [u_q2hb2391vb](https://pixabay.com/sound-effects/film-special-effects-thunder-clap-521194/) | Petir menggelegar (`vol 0.45`) |
| `impact.wood` | 1.33 | [RibhavAgrawal](https://pixabay.com/sound-effects/film-special-effects-hit-by-a-wood-230542/) | Hantaman kayu (`vol 0.45`) |

## Aksi · 5

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `combat.big_swing` | 1.70 | [Mr-SFX-Heian](https://pixabay.com/sound-effects/horror-big-anime-swing-sfx-513459/) | Ayunan senjata besar (`vol 0.45`) |
| `combat.blade_scrape` | 0.99 | [BFCMUSIC](https://pixabay.com/sound-effects/film-special-effects-blade-scrape-sfx-5-311551/) | Gesekan bilah pedang (`vol 0.40`) |
| `combat.gun` | 2.14 | [RibhavAgrawal](https://pixabay.com/sound-effects/gun-shots-230534/) | Tembakan senjata (`vol 0.45`) |
| `combat.laser` | 1.62 | [RibhavAgrawal](https://pixabay.com/sound-effects/film-special-effects-laser-shot-ingame-230500/) | Tembakan laser / game (`vol 0.40`) |
| `combat.sword_cut` | 1.18 | [RibhavAgrawal](https://pixabay.com/sound-effects/film-special-effects-sword-cut-type-1-230552/) | Tebasan pedang (`vol 0.45`) |

## Langkah, pintu dan benda · 20

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `foley.door_bang_metal` | 32.47 | [u_c2s90p6i67](https://pixabay.com/sound-effects/film-special-effects-banging-metal-door-sfx-522556/) | Gedoran pintu besi (`vol 0.38`) |
| `foley.door_close` | 0.57 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/household-close-door-382723/) | Menutup pintu (`vol 0.40`) |
| `foley.door_creak` | 1.54 | [Universfield](https://pixabay.com/sound-effects/household-creaking-door-03-487855/) | Pintu tua berderit pelan (`vol 0.45`) |
| `foley.door_knock` | 2.06 | [Universfield](https://pixabay.com/sound-effects/film-special-effects-intense-door-knocking-637240/) | Ketukan pintu keras/mendesak (`vol 0.45`) |
| `foley.door_open` | 2.52 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/open-door-stock-sfx-454246/) | Membuka pintu (`vol 0.40`) |
| `foley.door_opening` | 1.63 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/film-special-effects-opening-door-450444/) | Pintu terbuka (`vol 0.40`) |
| `foley.door_slam` | 2.23 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/film-special-effects-door-slam-478362/) | Pintu terbanting keras (`vol 0.50`) |
| `foley.key_lock` | 0.53 | [MIGHTUSER](https://pixabay.com/sound-effects/film-special-effects-key-lock-insertion-mechanism-sfx-hd-269470/) | Memasukkan kunci ke gembok/pintu (`vol 0.45`) |
| `foley.paper` | 7.15 | [LensPulse](https://pixabay.com/sound-effects/film-special-effects-foley-paper-handling-amp-page-turning-sfx-584919/) | Memegang & membalik kertas (`vol 0.35`) |
| `foley.paper_crumble` | 4.01 | [Mrstokes302](https://pixabay.com/sound-effects/film-special-effects-crumble-paper-sfx-mrstokes302-429190/) | Meremas kertas (`vol 0.35`) |
| `foley.pencil` | 17.16 | [Mrstokes302](https://pixabay.com/sound-effects/film-special-effects-pencil-writing-sfx-mrstokes302-534206/) | Suara pensil menulis (`vol 0.30`) |
| `foley.spray` | 7.16 | [Mrstokes302](https://pixabay.com/sound-effects/household-spray-bottle-sfx-mrstokes302-531201/) | Semprotan air/botol (`vol 0.30`) |
| `foley.step_grass` | 19.15 | [freesound_community](https://pixabay.com/sound-effects/nature-footsteps-grass-1-6810/) | Langkah kaki di rumput (`vol 0.35`) |
| `foley.step_gravel` | 31.32 | [freesound_community](https://pixabay.com/sound-effects/nature-going-on-a-forest-road-gravel-and-grass-6404/) | Langkah di jalan tanah/kerikil hutan (`vol 0.35`) |
| `foley.step_hard` | 13.80 | [OxidVideos](https://pixabay.com/sound-effects/film-special-effects-footsteps-on-hard-floor-356919/) | Langkah di lantai keras / batu (`vol 0.35`) |
| `foley.step_sand` | 52.61 | [freesound_community](https://pixabay.com/sound-effects/film-special-effects-footsteps-in-wet-coarse-sand-63970/) | Langkah di pasir/tanah basah (`vol 0.35`) |
| `foley.step_wood` | 23.93 | [freesound_community](https://pixabay.com/sound-effects/household-walking-on-a-wooden-floor-32056/) | Langkah di lantai kayu dalam rumah (`vol 0.35`) |
| `foley.typing` | 18.94 | [u_e4z0l99adk](https://pixabay.com/sound-effects/film-special-effects-typing-sound-359867/) | Ketikan keyboard (`vol 0.30`) |
| `foley.water_drop` | 3.27 | [Mrstokes302](https://pixabay.com/sound-effects/film-special-effects-water-droplet-sfx-mrstokes302-530199/) | Tetesan air kecil (`vol 0.35`) |
| `foley.water_drop_big` | 3.79 | [Mrstokes302](https://pixabay.com/sound-effects/film-special-effects-big-water-droplet-sfx-mrstokes302-589948/) | Tetesan air besar (`vol 0.35`) |

## Alam dan satwa · 10

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `nature.birds_forest` | 61.66 | [Dany_photo](https://pixabay.com/sound-effects/nature-forestbirds-319791/) | Burung hutan (`vol 0.08–0.12`) |
| `nature.birds_morning` | 84.64 | [meowmusic](https://pixabay.com/sound-effects/film-special-effects-morning-birdsong-sfx-586045/) | Kicau burung pagi (`vol 0.12`) |
| `nature.chick` | 1.82 | [Nikin](https://pixabay.com/sound-effects/nature-short-chick-sound-171389/) | Ciapan singkat untuk reaksi anak ayam |
| `nature.crickets_long` | 44.66 | [FayazAhmedSunny](https://pixabay.com/sound-effects/film-special-effects-sound-of-crickets-at-night-529705/) | Jangkrik malam panjang (`vol 0.10`) |
| `nature.crickets_short` | 9.61 | [felix_quinol](https://pixabay.com/sound-effects/nature-cricket-sound-113945/) | Jangkrik malam pendek (`vol 0.12`) |
| `nature.lion` | 2.17 | [RibhavAgrawal](https://pixabay.com/sound-effects/nature-lion-roaring-sfx-293295/) | Auman singa / monster (`vol 0.40`) |
| `nature.pigeon` | 7.03 | [MIGHTUSER-1](https://pixabay.com/sound-effects/nature-the-pigeon-sound-sfx-253208/) | Suara merpati (`vol 0.25`) |
| `nature.rooster` | 2.12 | [DRAGON-STUDIO](https://pixabay.com/sound-effects/nature-rooster-crowing-364473/) | Kokok ayam jantan / "KUKURUYUK" (`vol 0.45–0.55`) |
| `nature.seagulls` | 27.17 | [dammafra](https://pixabay.com/sound-effects/seagulls-435999/) | Burung camar / pantai (`vol 0.12`) |
| `nature.snake` | 3.02 | [MIGHTUSER-1](https://pixabay.com/sound-effects/nature-snake-hissing-sound-natural-sfx-253792/) | Desisan ular (`vol 0.35`) |

## Kendaraan · 4

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `transport.jet_engine` | 9.91 | [freesound_community](https://pixabay.com/sound-effects/film-special-effects-jet-engine-6753/) | Deru mesin pesawat |
| `transport.motorcycle` | 3.79 | [kontraa](https://pixabay.com/sound-effects/film-special-effects-motorcycle-sound-effects-sfx-179535/) | Suara motor (`vol 0.30`) |
| `transport.motorcycle_race` | 8.65 | [soundoftext](https://pixabay.com/sound-effects/film-special-effects-suara-motor-balap-364711/) | Motor balap melintas |
| `transport.train` | 6.82 | [kauasilbershlachparodes](https://pixabay.com/sound-effects/city-train-493986/) | Kereta melintas (`vol 0.30`) |

## Antarmuka dan hadiah · 11

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `ui.alarm` | 7.08 | [u_inx5oo5fv3](https://pixabay.com/sound-effects/film-special-effects-alarm-327234/) | Alarm peringatan (`vol 0.35`) |
| `ui.bell` | 0.70 | [OxidVideos](https://pixabay.com/sound-effects/film-special-effects-ding-small-bell-sfx-411945/) | Lonceng kecil / momen penemuan (`vol 0.35`) |
| `ui.coin` | 1.15 | [RibhavAgrawal](https://pixabay.com/sound-effects/film-special-effects-coin-recieved-230517/) | Koin didapat (`vol 0.40`) |
| `ui.counting` | 2.56 | [u_2ab2u63z6t](https://pixabay.com/sound-effects/film-special-effects-counting-518133/) | Efek hitungan angka / timer (`vol 0.35`) |
| `ui.flash` | 2.12 | [kauasilbershlachparodes](https://pixabay.com/sound-effects/technology-camera-flash-494027/) | Flash kamera (`vol 0.35`) |
| `ui.key_collect` | 0.86 | [litupsubway](https://pixabay.com/sound-effects/film-special-effects-key-collect-sfx-522219/) | Mengambil kunci / item (`vol 0.40`) |
| `ui.lose` | 2.40 | [DrumMusicLooper5000](https://pixabay.com/sound-effects/film-special-effects-lose-sfx-365579/) | Efek gagal / kalah (`vol 0.40`) |
| `ui.page` | 0.58 | [OxidVideos](https://pixabay.com/sound-effects/papernext-page-videogame-sfx-449926/) | Klik ganti halaman UI (`vol 0.35`) |
| `ui.pop` | 2.01 | [u_u2bcnd0rti](https://pixabay.com/sound-effects/film-special-effects-flick-sfx-285363/) | Flick / pop cepat (`vol 0.35`) |
| `ui.powerup` | 1.15 | [RibhavAgrawal](https://pixabay.com/sound-effects/film-special-effects-energy-drink-effect-230559/) | Power-up / buff (`vol 0.35`) |
| `ui.success` | 4.49 | [Mrstokes302](https://pixabay.com/sound-effects/success-videogame-sfx-mrstokes302-423626/) | Efek menang / level selesai (`vol 0.40`) |

## Transisi · 5

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `trans.glitch` | 3.06 | [khemrajdotin](https://pixabay.com/sound-effects/film-special-effects-glitch-transition-sfx-182152/) | Transisi glitch (`vol 0.35`) |
| `trans.glitch_med` | 2.40 | [SOUND_GARAGE](https://pixabay.com/sound-effects/film-special-effects-glitch-fx-transitions-8-311809/) | Glitch medium (`vol 0.35`) |
| `trans.glitch_short` | 1.15 | [SOUND_GARAGE](https://pixabay.com/sound-effects/film-special-effects-glitch-fx-transitions-6-311803/) | Glitch pendek (`vol 0.35`) |
| `trans.swish` | 2.14 | [RibhavAgrawal](https://pixabay.com/sound-effects/film-special-effects-quick-double-swish-sfx-230502/) | Swish ganda cepat (`vol 0.35`) |
| `trans.whoosh` | 1.15 | [RibhavAgrawal](https://pixabay.com/sound-effects/film-special-effects-woosh-230554/) | Whoosh transisi antar-shot (`vol 0.35`) |

## Komedi · 3

| ID | Detik | Akun dan sumber | Saran pemakaian |
|---|---:|---|---|
| `comedy.stomach` | 2.77 | [Superv007](https://pixabay.com/sound-effects/people-cartoon-stomach-growling-sfx-357010/) | Perut keroncongan kartun (`vol 0.35`) |
| `comedy.tabla` | 2.14 | [RibhavAgrawal](https://pixabay.com/sound-effects/musical-funny-african-tabla-230535/) | Tabla lucu (`vol 0.35`) |
| `comedy.what` | 3.11 | [50986408](https://pixabay.com/sound-effects/film-special-effects-what-meme-388653/) | Meme "WHAT" (`vol 0.40`) |

## Tambahan untuk bank cerita · 8

Nama kreator dan ID berasal dari nama file. Halaman sumber, izin dan isi suara belum dikonfirmasi.

| ID | Detik | Pengunggah · ID Pixabay | Kegunaan awal |
|---|---:|---|---|
| `foley.door_slide_wood` | 3.81 | alex_jauk · 227004 | Pintu kayu bergeser |
| `foley.toc_toc` | 2.25 | beetpro · 11847 | Ketukan berulang |
| `nature.bird_wings` | 4.92 | DRAGON-STUDIO · 463212 | Kepakan sayap burung |
| `nature.dragon_wings` | 9.50 | DRAGON-STUDIO · 478385 | Kepakan sayap naga |
| `foley.washing_machine` | 10.70 | feedthestraycats · 354187 | Putaran mesin cuci |
| `foley.soccer_kick` | 0.79 | freesound_community · 37625 | Tendangan bola |
| `foley.umbrella` | 1.61 | SoundReality · 423221 | Payung |
| `foley.door_knock_alt` | 1.56 | Universfield · 291150 | Alternatif ketukan pintu |

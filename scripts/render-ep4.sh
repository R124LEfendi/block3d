#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../blocky-studio"
d=../portrait/episode-4/master
if [[ ${1:-} == --revisi-mata ]]; then
 d=../portrait/episode-4/master-revisi-mata
 shift
 node_modules/.bin/tsx scripts/test-eyes.ts
fi
mkdir -p "$d" out
exec 9>out/episode-04.lock
flock -n 9 || { echo 'Render sedang berjalan. Pantau out/episode-04.log'; exit 1; }
exec > >(tee -a out/episode-04.log) 2>&1
trap 'echo "Gagal di baris $LINENO. Periksa blocky-studio/out/episode-04.log"' ERR
trap 'echo "Render dihentikan. File yang sudah selesai tetap tersimpan."; exit 130' INT TERM
case ${1:-both} in --check|both|rocky|pubed) ;; *) echo 'Gunakan --check, both, rocky atau pubed'; exit 2;; esac
test -x node_modules/.bin/remotion
for cmd in ffmpeg ffprobe python3; do command -v "$cmd"; done
date
df -h "$d"
for slug in hujan-terbalik-indonesia glass-tears-global; do
 p=projects/$slug
 name=Rocky-ID
 if [[ $slug == glass* ]];then name=Pubed-EN;fi
 if [[ ${1:-} == rocky && $name == Pubed* || ${1:-} == pubed && $name == Rocky* ]];then continue;fi
 python3 ../scripts/check-story.py "$p" --mix
 if [[ ${1:-} == --check ]];then python3 ../scripts/render-parts.py "$p" "out/$slug-stage.mp4" --check; continue;fi
 dest="$d/$name.mp4"
 stage="out/$slug-stage.mp4"
 if [[ ! -e $dest ]];then
  echo "Mulai $name pada $(date)"
  python3 ../scripts/render-parts.py "$p" "$stage"
  mv -n "$stage" "$dest"
 else
  echo "$dest sudah ada. Lewati render dan periksa ulang."
 fi
 if [[ $name == Pubed* && ( ! -s "$p/dubs/id/dub.wav" || ! -s "$p/dubs/hi/dub.wav" ) ]];then
  python3 ../scripts/check-delivery.py "$p" "$dest" >out/ep04-pubed-check.txt 2>&1 || {
   cat out/ep04-pubed-check.txt
   grep -Eq '^GAGAL · .*/dubs/(hi|id)/dub.wav belum ada$' out/ep04-pubed-check.txt || exit 1
   echo "MP4 diperiksa. Paket bahasa belum lengkap."
  }
 else
  python3 ../scripts/check-delivery.py "$p" "$dest"
  cp "$p/publikasi.md" "$d/$name.md"
  if [[ $name == Pubed* ]];then
   for lang in id hi; do cp "$p/dubs/$lang/dub.wav" "$d/Pubed-${lang^^}.wav"; done
  fi
 fi
 date
done
echo "Lokasi hasil $(realpath "$d")"

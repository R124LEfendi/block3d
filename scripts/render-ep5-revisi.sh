#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../blocky-studio"
d=../portrait/episode-05/master-revisi06
mkdir -p "$d" out
exec 9>out/episode-05.lock
flock -n 9 || { echo 'Render sedang berjalan. Pantau out/episode-05-revisi06.log'; exit 1; }
exec > >(tee -a out/episode-05-revisi06.log) 2>&1
trap 'echo "Gagal di baris $LINENO. Periksa blocky-studio/out/episode-05-revisi06.log"' ERR
trap 'echo "Render dihentikan. File yang sudah selesai tetap tersimpan."; exit 130' INT TERM
case ${1:-both} in --check|both|rocky|pubed) ;; *) echo 'Gunakan --check, both, rocky atau pubed'; exit 2;; esac
test -x node_modules/.bin/remotion
for cmd in ffmpeg ffprobe python3; do command -v "$cmd"; done
date
df -h "$d"
for slug in loker-rev06-ketujuh-indonesia last-rev06-train-global; do
 p=projects/$slug
 name=Rocky-ID
 if [[ $slug == last* ]];then name=Pubed-EN;fi
 if [[ ${1:-} == rocky && $name == Pubed* || ${1:-} == pubed && $name == Rocky* ]];then continue;fi
 python3 ../scripts/check-story.py "$p" --mix
 python3 - "$p" <<'PYTHON'
from pathlib import Path
import sys,json,wave
p=Path(sys.argv[1])
shots=json.loads((p/'final.json').read_text())['shots']
length=sum(x['frames'] for x in shots['shots'])/shots['fps']
meta=json.loads((p/'release.json').read_text())
for lang in (['en','id','hi'] if p.name.endswith('global') else ['id']):
 if not meta[lang]['title'] or not meta[lang]['hashtags']:sys.exit('Lengkapi judul '+lang)
 if len(meta)==1 or lang=='en':continue
 track=p/'dubs'/lang/'dub.wav'
 for source in ['sounds.json','final.json','dubs/lines.tsv']:
  if track.stat().st_mtime_ns<(p/source).stat().st_mtime_ns:sys.exit('Perbarui '+str(track))
 with wave.open(str(track)) as w:
  if w.getframerate()!=48000 or abs(w.getnframes()/48000-length)>1/shots['fps']:sys.exit('Cek durasi '+lang)
 print('OK ·',track)
PYTHON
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
 python3 ../scripts/check-delivery.py "$p" "$dest"
 cp "$p/publikasi.md" "$d/$name.md"
 if [[ $name == Pubed* ]];then
  for lang in id hi; do cp "$p/dubs/$lang/dub.wav" "$d/Pubed-${lang^^}.wav"; done
 fi
 date
done
echo "Lokasi hasil $(realpath "$d")"

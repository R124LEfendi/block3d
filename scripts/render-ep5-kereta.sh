#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../blocky-studio"
case ${1:-render} in --check|render) ;; *) echo "Gunakan --check atau tanpa argumen"; exit 2;; esac
slug=last-train-driver-global
p=projects/$slug
d=../portrait/episode-05/master-kereta
mkdir -p out "$d"
exec 9>out/episode-05.lock
flock -n 9 || { echo 'Render episode 5 masih berjalan.'; exit 1; }
exec > >(tee -a out/episode-05-kereta.log) 2>&1
trap 'echo "Gagal pada baris $LINENO. Periksa blocky-studio/out/episode-05-kereta.log"' ERR
trap 'echo "Render berhenti. Bagian lengkap tetap tersimpan."; exit 130' INT TERM
date
df -h "$d"
python3 ../scripts/check-story.py "$p" --mix
python3 - "$p" <<'PY'
from pathlib import Path
import json,sys,wave
p=Path(sys.argv[1])
meta=json.loads((p/'release.json').read_text())
spec=json.loads((p/'final.json').read_text())['shots']
duration=sum(s['frames'] for s in spec['shots'])/spec['fps']
for lang in ('en','id','hi'):
 if not meta[lang]['title'] or not meta[lang]['hashtags']:sys.exit('Lengkapi metadata '+lang)
 track=p/'dubs'/lang/'dub.wav' if lang!='en' else Path('public/audio')/(p.name+'.wav')
 if lang!='en' and any(track.stat().st_mtime_ns<(p/source).stat().st_mtime_ns for source in ('final.json','sounds.json','dubs/lines.tsv')):
  sys.exit('Perbarui '+str(track))
 with wave.open(str(track)) as w:
  if w.getframerate()!=48000 or abs(w.getnframes()/48000-duration)>1/spec['fps'] or not any(w.readframes(w.getnframes())):sys.exit('Periksa '+str(track))
 print(f'OK · {lang} · {duration:.3f} detik')
PY
stage=out/$slug-stage.mp4
dest="$d/Pubed-EN.mp4"
if [[ ${1:-} == --check ]]; then
 python3 ../scripts/render-parts.py "$p" "$stage" --check
 exit
fi
if [[ ! -e $dest ]]; then
 python3 ../scripts/render-parts.py "$p" "$stage"
 python3 ../scripts/check-delivery.py "$p" "$stage"
 mv -n "$stage" "$dest"
else
 echo "Master kereta sudah ada. Memeriksa ulang."
 python3 ../scripts/check-delivery.py "$p" "$dest"
fi
cp "$p/publikasi.md" "$d/Pubed-EN.md"
for lang in id hi;do cp "$p/dubs/$lang/dub.wav" "$d/Pubed-${lang^^}.wav";done
date
echo "Hasil di $(realpath "$d")"

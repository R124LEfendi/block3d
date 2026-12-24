"""Verify local masters, additional audio and localized metadata. Never publishes."""
from pathlib import Path
import argparse
import json
import subprocess
import wave
import re

ap = argparse.ArgumentParser()
ap.add_argument("project", type=Path)
ap.add_argument("video", type=Path)
args = ap.parse_args()
p = args.project
global_channel = p.name.endswith("-global")
if not global_channel and not p.name.endswith("-indonesia"):
    ap.error("Gunakan folder proyek -global atau -indonesia")
languages = ["en", "id", "hi"] if global_channel else ["id"]
def require(ok, message):
    if not ok:
        raise SystemExit("GAGAL · " + message)
def read(path):
    return json.loads(path.read_text(encoding="utf8"))
meta = read(p/"release.json")
shots = read(p/"final.json")["shots"]
fps = shots["fps"]
frames = sum(s["frames"] for s in shots["shots"])
seconds = frames / fps
story = read(p/"story.json")
archived = "format" not in story and p.name in ['example', 'bayangan-indonesia', 'reflection-global', 'lomba-diam-indonesia', 'telur-emas-global']
silent = story.get("format") == "slapstick"
if silent:
    require(20 <= seconds <= 30 and frames == story["durationFrames"] and not read(p/"final.json")["captions"], "slapstick 20–30 detik tanpa caption")
elif not archived:
    require(story.get("format","drama") == "drama" and seconds > 100 and read(p/"words.json")["speech_end"] > 100, "drama harus di atas 100 detik")
info = json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",args.video]))
streams = {s["codec_type"]:s for s in info["streams"]}
require("video" in streams and "audio" in streams, "master memerlukan gambar dan suara")
v = streams["video"]
require(int(v["nb_frames"])==frames and (v["width"],v["height"])==(shots["width"],shots["height"]), "frame atau resolusi berbeda")
for s in streams.values():
    if s["codec_type"] in {"audio","video"}:
        require(abs(float(s["duration"])-seconds)<=1/fps, "durasi master tidak cocok")
decode = subprocess.run(["ffmpeg","-nostats","-hide_banner","-xerror","-i",args.video,
                         "-vf","blackframe=amount=98:threshold=24","-f","null","-"],
                        stderr=subprocess.PIPE, text=True)
require(decode.returncode == 0, decode.stderr[-800:])
dark = re.findall(r"frame:(\d+) pblack:", decode.stderr)
require(len(dark) < frames, "seluruh video hampir hitam")
if dark:
    print(f"TINJAU · {len(dark)} frame hampir hitam, cek fade atau gangguan WebGL · awal {', '.join(dark[:12])}")
lines = [f"# {p.name}", ""]
for lang in languages:
    item = meta.get(lang,{})
    title = item.get("title","").strip()
    tags = item.get("hashtags",[])
    require(title and isinstance(tags,list) and tags and all(t.startswith("#") and len(t.split())==1 and len(t)>1 for t in tags), f"lengkapi judul dan hashtag {lang}")
    lines.extend([f"## {lang}", "", title,""," ".join(tags),""])
    if not silent and lang != languages[0]:
        path = p/"dubs"/lang/"dub.wav"
        require(path.exists(), f"{path} belum ada")
        for dep in [p/"final.json", p/"sounds.json", p/"dubs/lines.tsv"]:
            require(dep.stat().st_mtime_ns<=path.stat().st_mtime_ns, f"perbarui {path} setelah {dep}")
        with wave.open(str(path)) as w:
            require(w.getframerate()==48000 and abs(w.getnframes()/48000-seconds)<=1/fps, f"cek durasi {path}")
            require(any(w.readframes(w.getnframes())), f"{path} hening")
(p/"publikasi.md").write_text("\n".join(lines),encoding="utf8")
print(f"{'TINJAU' if dark else 'OK'} · {frames} frame · {seconds:.3f} s · {', '.join(languages)} · {p/'publikasi.md'}")

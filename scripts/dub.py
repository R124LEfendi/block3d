"""From blocky-studio, run with the same Python as mix_audio.py."""
import math, argparse, csv, hashlib, json, subprocess, sys, wave
from pathlib import Path
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("project", type=Path)
ap.add_argument("lang", choices=["id", "hi"])
ap.add_argument("--edge-approved", action="store_true", help="Owner approved sending this script to Edge")
ap.add_argument("--music", type=Path)
ap.add_argument("--bed-db", type=float, default=None)
ap.add_argument("--sfx-db", type=float)
ap.add_argument("--ambience-db", type=float)
ap.add_argument("--use-end-hold", action="store_true",
                help="Allow the last line to use the picture hold without extending the video")
a = ap.parse_args()
p, lang = a.project, a.lang
d = p / "dubs" / lang
d.mkdir(parents=True, exist_ok=True)
voice = {"id":"id-ID-ArdiNeural", "hi":"hi-IN-MadhurNeural"}[lang]
final = json.loads((p/"final.json").read_text())["shots"]
fps = final["fps"]
sr = 48000
starts = [round(n*sr/fps) for n in np.cumsum([0]+[s["frames"] for s in final["shots"]])]
timing = p/"words.json"
end = int(json.loads(timing.read_text())["speech_end"]*sr)
if a.use_end_hold:
    end = starts[-1]
    timing = d/"mix-timing.json"
    timing.write_text(json.dumps({"speech_end": end/sr}))
with (p/"dubs/lines.tsv").open() as f:
    rows = list(csv.DictReader(f, delimiter="\t"))
indices = [int(r["shot"])-1 for r in rows]
if not indices or indices[0]!=0 or indices!=sorted(set(indices)) or indices[-1]>=len(starts)-1:
    sys.exit("Nomor shot harus berurutan mulai dari 1")
track = np.zeros(starts[-1], dtype=np.int16)
def pcm(file, filters):
    raw = subprocess.check_output(["ffmpeg","-v","error","-i",str(file),"-af",filters,
        "-ar",str(sr),"-ac","1","-f","s16le","-"])
    return np.frombuffer(raw, dtype=np.int16)
def save(path, samples):
    with wave.open(str(path),"wb") as w:
        w.setparams((1,2,sr,0,"NONE","NONE"))
        w.writeframes(samples.tobytes())

for i, row in enumerate(rows):
    text = row[lang].strip()
    if not text: sys.exit("Terjemahan kosong")
    shot = indices[i]
    start = starts[shot]+int(.035*sr)
    stop = starts[indices[i+1]] if i+1<len(rows) else end
    slot = stop-start-int(.065*sr)
    key = hashlib.sha256((text+voice).encode()).hexdigest()[:14]
    local = d / f"shot-{shot+1}.wav"
    trim = "silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.025"
    rate = 0
    for _ in range(4):
        suffix = f"-{rate}" if rate else ""
        src = d / f"{shot+1}-{key}{suffix}.mp3"
        if local.exists():
            src = local
        elif not src.exists():
            if not a.edge_approved: sys.exit(f"Siapkan {local} atau minta izin Edge")
            tmp = src.with_suffix(".tmp.mp3")
            for attempt in range(3):
                result = subprocess.run(["edge-tts","--voice",voice,f"--rate=+{rate}%",
                    "--text",text,"--write-media",str(tmp)], timeout=45)
                if result.returncode==0 and tmp.stat().st_size: break
            else: sys.exit(f"Edge gagal pada shot {shot+1}")
            tmp.replace(src)
        audio = pcm(src, trim+",areverse,"+trim+",areverse")
        if len(audio)<.15*sr or slot<=0: sys.exit(f"Periksa shot {shot+1}")
        if len(audio)<=slot+int(.035*sr): break
        rate = math.ceil((100+rate)*len(audio)/slot)-98
        if local.exists() or rate>22:
            sys.exit(f"TINJAU · pendekkan baris shot {shot+1} lalu ulangi")
    else: sys.exit(f"TINJAU · durasi shot {shot+1} melebihi slot")
    print(lang,shot+1,round(start/sr,2),round((start+len(audio))/sr,2),f"+{rate}%",text,flush=True)
    track[start:start+len(audio)] = audio
save(d/"narration.wav",track)
selection = p / "music.txt"
if a.use_end_hold and not a.music and selection.is_file():
    selected = selection.read_text().strip()
    if selected:
        a.music = Path("sfx") / (selected + ".wav")
if a.bed_db is None:
    piano = a.music.name == "bgm.piano_logo.wav" if a.music else selection.is_file() and selection.read_text().strip() == "bgm.piano_logo"
    a.bed_db = 22 if piano else 28
args = [sys.executable,"scripts/mix_audio.py",str(d/"narration.wav"),str(timing),
        str(d/"mix.wav"),"--sounds",str(p/"sounds.json"),"--sfx-dir","sfx","--bed-db",str(a.bed_db)]
if a.sfx_db is not None: args.extend(["--sfx-db", str(a.sfx_db)])
if a.ambience_db is not None: args.extend(["--ambience-db", str(a.ambience_db)])
if a.music: args.extend(["--music",str(a.music)])
subprocess.run(args,check=True)
with wave.open(str(d/"mix.wav"),"rb") as f:
    if f.getframerate()!=sr or f.getnchannels()!=1: sys.exit("Periksa format mix")
    mix = np.frombuffer(f.readframes(f.getnframes()),dtype=np.int16)
save(d/"dub.wav",np.pad(mix,(0,len(track)-len(mix))))

"""Run from the Remotion studio. Cache video-only parts, then mux the full WAV once."""
import argparse, hashlib, json, os, re, subprocess, time
from pathlib import Path

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument("project", type=Path)
ap.add_argument("output", type=Path)
ap.add_argument("--check",action="store_true")
ap.add_argument("--test",action="store_true",help="Only the first 192 frames in two parts")
args = ap.parse_args()
chrome = Path(os.environ.get("CHROME_PATH", str(Path.home()/".cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell")))
if not os.access(chrome,os.X_OK):
    ap.error("Set CHROME_PATH ke Chrome Headless Shell yang mendukung WebGL ANGLE")
props=json.loads((args.project/"final.json").read_text())
audio=Path("public")/props.pop("audio")
props["scale"]=1
cfg=props["shots"]
fps=cfg["fps"]
total=sum(s["frames"] for s in cfg["shots"])
size=480
if args.test:
    size=96
    total=min(192,total)
payload=json.dumps(props,ensure_ascii=False).encode()
digest=hashlib.sha256(payload)
for f in sorted(Path("src").rglob("*")):
    if f.is_file():
        digest.update(str(f).encode())
        digest.update(f.read_bytes())
digest.update(str(chrome).encode())
cache=Path('out/parts')/args.project.name/digest.hexdigest()[:16]
cache.mkdir(parents=True,exist_ok=True)
config=cache/'video.json'
config.write_bytes(payload)
print(f"{total} frame · {cfg['width']}×{cfg['height']} · ANGLE 1 tab · {cache}",flush=True)
if args.check: raise SystemExit(0)

def valid(path,count):
    if not path.is_file():return False
    result=subprocess.run(["ffprobe","-v","error","-select_streams","v:0","-show_entries",
        "stream=nb_frames,width,height,duration","-of","json",path],capture_output=True)
    if result.returncode:return False
    v=json.loads(result.stdout)["streams"][0]
    return (int(v["nb_frames"])==count and v["width"]==cfg["width"] and v["height"]==cfg["height"]
            and abs(float(v["duration"])-count/fps)<1/fps)

parts=[]
started=time.monotonic()
for first in range(0,total,size):
    end=min(first+size,total)
    part=cache/f"{first:05}-{end-1:05}.mp4"
    parts.append(part)
    if valid(part,end-first):
        print("Lanjut dari cache",part,flush=True)
        continue
    tmp=part.with_suffix(".partial.mp4")
    command=["node_modules/.bin/remotion","render","src/index.ts","Final",str(tmp),
        "--props="+str(config),"--gl=angle","--browser-executable="+str(chrome),"--concurrency=1",
        "--timeout=180000","--crf=16","--overwrite","--muted",f"--frames={first}-{end-1}","--log=verbose"]
    print(f"Bagian {first}–{end-1} / {total}",flush=True)
    last=-1
    gpu=False
    with (cache/"last.log").open("w") as log, subprocess.Popen(command,stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,text=True) as render:
        for line in render.stdout:
            log.write(line)
            if "GL renderer:" in line:
                print(line.strip(),flush=True)
                gpu=True
            if "SOFTWARE RENDERER in use" in line:
                render.terminate()
                raise SystemExit("GPU tidak aktif. Periksa "+str(cache/"last.log"))
            match=re.search(r"Rendered (\d+)/",line)
            if match:
                done=int(match[1])
                if done>last and (done%30==0 or first+done==end):
                    print(f"Frame {first+done}/{total} · {time.monotonic()-started:.0f} detik",flush=True)
                    last=done
        if render.wait() or not gpu or not valid(tmp,end-first):
            raise SystemExit("Bagian gagal. Periksa "+str(cache/"last.log"))
    tmp.replace(part)
manifest=cache/"concat.txt"
manifest.write_text("".join(f"file '{x.name}'\n" for x in parts))
subprocess.run(["ffmpeg","-y","-v","error","-f","concat","-i",manifest,"-i",audio,
    "-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","192k",
    "-af",f"apad,atrim=end_sample={round(total*48000/fps)}","-movflags","+faststart",args.output],check=True)
if not valid(args.output,total):raise SystemExit("Jumlah frame atau durasi hasil tidak cocok.")

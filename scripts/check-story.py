"""Review the actual output of Remotion's build-video.ts before spending time rendering."""
import argparse
import json
import math
from pathlib import Path
import wave

LOCKED = {"hollowShock", "scream", "nervous", "grittedAngry"}
TRAVEL = {"walk", "runLeaning"}


def read(file):
    return json.loads(file.read_text(encoding="utf-8"))


def inspect_actor(actor, frames, fps, errors, notes):
    name = actor["character"]
    path = actor.get("path", [])
    if any(q["f"] <= p["f"] for p, q in zip(path, path[1:])):
        errors.append(f"{name} · urutan frame path salah")
    moving = any(p["pos"] != q["pos"] and p["f"] < frames - 1 and q["f"] > 0
                 for p, q in zip(path, path[1:]))
    stepping = any(c["clip"] in TRAVEL and c["at"] < frames for c in actor.get("clips", []))
    if stepping and not moving:
        errors.append(f"{name} · berjalan di tempat, isi to atau path")
    if moving and not stepping:
        notes.append(f"{name} · berpindah tanpa langkah, cek selip")
    faces = actor.get("faces", [])
    if not faces or faces[0]["f"] != 0:
        notes.append(f"{name} · beri wajah awal pada f=0")
    if any(a["f"] >= b["f"] for a, b in zip(faces, faces[1:])):
        errors.append(f"{name} · urutan frame faces salah")
    if any(f["f"] >= frames for f in faces):
        errors.append(f"{name} · perubahan wajah sesudah cut")
    if frames > fps and len({face["v"] for face in faces}) < 2:
        notes.append(f"{name} · ekspresi tunggal lebih dari 1 detik")
    if actor.get("blink") is False:
        notes.append(f"{name} · kedip dimatikan")
    for face, after in zip(faces, faces[1:] + [{"f": frames}]):
        if face["v"] in LOCKED and any(start < after["f"] and end > face["f"]
                                       for start, end in actor.get("talk", [])):
            notes.append(f"{name} · {face['v']} mengunci mulut saat bicara di f={face['f']}")


def check_mix(project, final, speech_end, fps):
    name = final.get("audio")
    if not name:
        raise ValueError("Isi audio di story.json lalu bangun ulang proyek.")
    public = (project.parent.parent / "public").resolve()
    audio = (public / name).resolve()
    if not audio.is_relative_to(public) or not audio.is_file():
        raise ValueError(f"Mix final tidak ditemukan di public/{name}")
    for src in (project / "sounds.json", project / "words.json", project / "audio/narration.wav"):
        if src.is_file() and src.stat().st_mtime_ns > audio.stat().st_mtime_ns:
            raise ValueError(f"{src.name} lebih baru dari mix. Jalankan mix_audio.py lagi.")
    with wave.open(str(audio), "rb") as wav:
        duration = wav.getnframes() / wav.getframerate()
    if abs(duration - speech_end) > 1 / fps:
        raise ValueError(f"Durasi mix {duration:.3f} dtk berbeda dari speech_end {speech_end:.3f} dtk")
    print(f"OK · public/{name} · {duration:.3f} dtk")


def check(project, mix):
    final = read(project / "final.json")
    shots = final["shots"]["shots"]
    fps = final["shots"]["fps"]
    sounds = read(project / "sounds.json")
    speech_end = read(project / "words.json")["speech_end"]
    built = min((project / f).stat().st_mtime_ns for f in ("final.json", "sounds.json"))
    for file in ("story.json", "cast.json", "words.json"):
        if (project / file).exists() and (project / file).stat().st_mtime_ns > built:
            raise ValueError(f"{file} lebih baru. Jalankan build-video.ts lagi.")
    if not shots or not final["captions"] or speech_end <= 0:
        raise ValueError("Shot, caption atau durasi suara kosong")
    if mix:
        check_mix(project, final, speech_end, fps)
    if any(b["f"] <= a["f"] for a, b in zip(final["captions"], final["captions"][1:])):
        raise ValueError("Caption bertumpuk atau tidak urut. Cek words.json dan soundWords.")
    for cue in sounds:
        if not 0 <= cue["t"] < speech_end or ("dur" in cue and cue["dur"] <= 0):
            raise ValueError(f"Cue audio tidak valid atau di luar narasi: {cue}")

    start = failures = warnings = 0
    seen = set()
    rows = ["shot\t15%\t50%\t85%\takhir"]
    for shot in shots:
        name, frames = shot["id"], shot["frames"]
        errors, notes = [], []
        if name in seen:
            errors.append("ID shot berulang")
        seen.add(name)
        for actor in shot["actors"]:
            inspect_actor(actor, frames, fps, errors, notes)
        for fx in shot.get("vfx", []):
            if "follow" in fx and (type(fx["follow"]) is not int or not 0 <= fx["follow"] < len(shot["actors"])):
                errors.append(f"{fx['type']} · follow harus indeks aktor yang ada, mulai dari 0")
        keys = shot["camera"]["keys"]
        if any(a["f"] >= b["f"] for a, b in zip(keys, keys[1:])):
            errors.append("frame kamera harus meningkat")
        if any(key["pos"] == key["target"] for key in keys):
            errors.append("posisi dan target kamera bertumpuk")
        d0, d1 = [math.dist(key["pos"], key["target"]) for key in (keys[0], keys[-1])]
        if min(d0, d1) <= 8.5 and d1 < 0.92 * d0:
            notes.append("push-in dekat >8%, periksa kepala pada frame terakhir")
        if frames > 1.5 * fps and all(k["pos"] == keys[0]["pos"] and k["target"] == keys[0]["target"] for k in keys):
            notes.append("kamera diam >1,5 detik, cek aksi sekunder atau jeda sengaja")
        for tag, messages in [("GAGAL", errors), ("TINJAU", notes)]:
            for message in messages:
                print(f"{tag} · {name} · {message}")
        failures += len(errors)
        warnings += len(notes)
        samples = [start + round((frames - 1) * ratio) for ratio in (0.15, 0.5, 0.85, 1)]
        rows.append("\t".join([name, *map(str, samples)]))
        start += frames
    out = project / "review-frames.tsv"
    out.write_text("\n".join(rows) + "\n", encoding="utf-8")
    # Timing and camera are identical to Final. The mix does not exist at storyboard time.
    preview = project / "review.generated.json"
    if not failures:
        final.pop("audio", None)
        preview.write_text(json.dumps(final, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(shots)} shot · {start} frame · {failures} gagal · {warnings} perlu ditinjau · {out}")
    return int(failures > 0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("--mix", action="store_true", help="Periksa juga WAV akhir dari mix_audio.py")
    try:
        args = parser.parse_args()
        raise SystemExit(check(args.project, args.mix))
    except (OSError, KeyError, ValueError, wave.Error, EOFError) as error:
        raise SystemExit(f"GAGAL · {error}")

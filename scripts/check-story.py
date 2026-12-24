"""Review the actual output of Remotion's build-video.ts before spending time rendering."""
import argparse
import json
import math
from pathlib import Path
import wave

LOCKED = {"hollowShock", "scream", "nervous", "grittedAngry"}
TRAVEL = {"walk", "runLeaning"}


def spatial_review(shots):
    # Coordinates are hints only. Generic sets can host multiple locations.
    nearby = []
    for left, right in zip(shots, shots[1:]):
        if not left.get("set") or left["set"] != right.get("set"):
            continue
        a = left["camera"]["keys"][-1]
        b = right["camera"]["keys"][0]
        gap = math.dist(a["target"], b["target"])
        if 1 <= gap <= 5 and math.dist(a["pos"], b["pos"]) >= 1:
            nearby.append(f"{left['id']}→{right['id']}")
    if nearby:
        yield (f"{len(nearby)} cut antartarget dekat pada set yang sama · " +
               ", ".join(nearby[:6]) +
               ". Jika satu lokasi dan waktu, utamakan geser kontinu atau catat alasan cut.")
    if shots and not any(
        s["camera"].get("move") or any(
            math.dist(k["pos"], s["camera"]["keys"][0]["pos"]) >= .5
            for k in s["camera"]["keys"][1:])
        for s in shots
    ):
        yield "Tidak ada perpindahan kamera dalam shot ≥0,5 unit. Cek kedalaman lokasi dari sudut lain dan uji paralaks."


def read(file):
    return json.loads(file.read_text(encoding="utf-8"))


def inspect_actor(actor, frames, fps, errors, notes):
    name = actor["character"]
    reaction = actor.get("reaction")
    if reaction:
        if reaction["at"] >= frames:
            errors.append(f"{name} · reaksi di luar shot")
        elif reaction["at"] + (3 if reaction.get("eyesOnly") else 17) >= frames:
            notes.append(f"{name} · reaksi belum selesai saat cut, cek kesinambungan")
        if reaction.get("eyesOnly") and (actor.get("clips") or actor.get("talk")):
            notes.append(f"{name} · eyesOnly tetap menjalankan clip dan dialog")
    path = actor.get("path", [])
    if any(q["f"] <= p["f"] for p, q in zip(path, path[1:])):
        errors.append(f"{name} · urutan frame path salah")
    moving = any(p["pos"] != q["pos"] and p["f"] < frames - 1 and q["f"] > 0
                 for p, q in zip(path, path[1:]))
    stepping = any(c["clip"] in TRAVEL and c["at"] < frames for c in actor.get("clips", []))
    if stepping and moving:
        travel = next(c for c in actor["clips"] if c["clip"] in TRAVEL)
        stride = {"walk":4.6, "runLeaning":6.5}[travel["clip"]]
        for first, last in zip(path, path[1:]):
            duration = last["f"] - first["f"]
            dx, dz = (b-a for a,b in zip(first["pos"], last["pos"]))
            distance = math.hypot(dx,dz)
            if duration <= 0 or distance < .001:
                continue
            if actor.get("yaw") is not None:
                angle = math.degrees(math.atan2(dx,dz))
                if abs((actor["yaw"] - angle + 180) % 360 - 180) > 35:
                    notes.append(f"{name} · arah badan berbeda dari lintasan, cek yaw atau langkah menyamping yang disengaja")
            cadence = 2 * distance * fps / (stride * duration)
            minimum = 1.4 if travel["clip"] == "walk" else 2.6
            if duration >= fps/2 and cadence < minimum:
                notes.append(f"{name} · {cadence:.2f} langkah/detik, cek gerak lambat atau pendekkan waktu perjalanan")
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
        raise ValueError(f"Durasi mix {duration:.3f} dtk berbeda dari target mix {speech_end:.3f} dtk")
    print(f"OK · public/{name} · {duration:.3f} dtk")


def check(project, mix):
    final = read(project / "final.json")
    shots = final["shots"]["shots"]
    fps = final["shots"]["fps"]
    sounds = read(project / "sounds.json")
    story = read(project / "story.json")
    archived = "format" not in story and project.name in ['example', 'bayangan-indonesia', 'reflection-global', 'lomba-diam-indonesia', 'telur-emas-global']
    silent = story.get("format") == "slapstick"
    frames = sum(s["frames"] for s in shots)
    speech_end = story["durationFrames"]/30 if silent else read(project / "words.json")["speech_end"]
    if silent:
        if final["captions"] or not sounds or frames != story["durationFrames"] or not 20*fps <= frames <= 30*fps:
            raise ValueError("Slapstick harus 20–30 detik dengan SFX dan tanpa caption")
    elif story.get("format", "drama") != "drama" or (not archived and min(frames, round(speech_end*fps)) <= 100*fps):
        raise ValueError("Drama harus di atas 100 detik sebelum dan sesudah hold")
    built = min((project / f).stat().st_mtime_ns for f in ("final.json", "sounds.json"))
    for file in ("story.json", "cast.json", "words.json"):
        if (project / file).exists() and (project / file).stat().st_mtime_ns > built:
            raise ValueError(f"{file} lebih baru. Jalankan build-video.ts lagi.")
    if not shots or (not silent and not final["captions"]) or speech_end <= 0:
        raise ValueError("Shot, caption atau durasi suara kosong")
    if mix:
        check_mix(project, final, frames / fps if story.get("mixEndHold") else speech_end, fps)
    if any(b["f"] <= a["f"] for a, b in zip(final["captions"], final["captions"][1:])):
        raise ValueError("Caption bertumpuk atau tidak urut. Cek words.json dan soundWords.")
    for cue in sounds:
        if not 0 <= cue["t"] < speech_end or ("dur" in cue and cue["dur"] <= 0):
            raise ValueError(f"Cue audio tidak valid atau di luar narasi: {cue}")

    start = failures = warnings = 0
    if not silent and not archived:
        supporting = {a["character"] for s in shots for a in s["actors"]} - {"hero"}
        if len(supporting) < 5:
            warnings += 1
            print(f"TINJAU · {len(supporting)} ID selain hero. Untuk lokasi ramai targetkan 5–7 orang. "
                  "Cek visibilitas dan catat alasan jika sengaja sepi di status.md.")
    # Evaluate staging across cuts. Inserts without actors do not count.
    for message in spatial_review(shots):
        warnings += 1
        print(f"TINJAU · {message}")
    staged = [s for s in shots if s["actors"]]
    entries = [a for s in staged for a in s["actors"]]
    defaults = sum(any(c["clip"] == "notice" and c["at"] <= 2
                       for c in a.get("clips", [])) for a in entries)
    groups = [s for s in staged if len(s["actors"]) > 1]
    flat = sum(max(z)-min(z) < .75 for z in
               ([a["pos"][1] for a in s["actors"]] for s in groups))
    def frontal(s):
        key = s["camera"]["keys"][0]
        dx, _, dz = (a-b for a,b in zip(key["pos"], key["target"]))
        return dz > 0 and abs(dx) < .364*dz
    front = sum(map(frontal, staged))
    for count, total, limit, label in [
        (defaults,len(entries),.25,"notice di awal kemunculan aktor"),
        (flat,len(groups),.65,"kelompok pada kedalaman yang sama"),
        (front,len(staged),.80,"kamera pembuka dekat sumbu +Z dunia")]:
        if count >= 3 and count > total*limit:
            warnings += 1
            print(f"TINJAU · {count}/{total} {label}. Periksa motivasi, arah tatapan dan variasi posisi.")
    seen = set()
    patterns = []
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
        move = shot["camera"].get("move", {})
        if move:
            if not 0 <= move["from"] < move["to"] < frames:
                errors.append("rentang camera.move di luar shot")
            d1 *= 1 - move.get("push", 0)
        # Flag repeated distance and angle changes across consecutive shots.
        patterns.append((round(d1 / max(d0, .001), 2), round(move.get("arc", 0)),
                         tuple(round(b-a, 1) for a,b in zip(keys[0]["target"],keys[-1]["target"]))))
        if len(patterns) >= 4 and len(set(patterns[-4:])) == 1 and (len(patterns) == 4 or patterns[-5] != patterns[-1]):
            notes.append("empat shot dengan pola jarak dan target serupa, cek variasi sudut atau alasan pengulangan")
        if min(d0, d1) <= 8.5 and d1 < 0.92 * d0:
            notes.append("push-in dekat >8%, periksa kepala pada frame terakhir")
        if not move and frames > 1.5 * fps and all(k["pos"] == keys[0]["pos"] and k["target"] == keys[0]["target"] for k in keys):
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

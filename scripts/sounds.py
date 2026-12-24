"""Validate the local library and stage only the recordings selected for a Remotion project."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

LIB = Path(__file__).resolve().parents[1] / "extra-sounds"
SYNTH = {"hit", "whoosh", "switchTick", "floorFan", "stepTap"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def source(key, manifest, credits):
    if not re.fullmatch(r"[a-z0-9_]+(?:\.[a-z0-9_]+)*", key):
        raise ValueError(f"ID tidak valid: {key}")
    path = LIB / manifest[key]
    info = credits[key]
    if not all(info.get(field) for field in ("title", "creator", "licence", "source", "seconds")):
        raise ValueError(f"{key}: kredit tidak lengkap")
    pending = info["source"] == "pixabay" and info.get("verification") == "filename_only"
    if not info.get("page") and not pending:
        raise ValueError(f"{key}: halaman sumber belum tersedia")
    if info["source"] == "pixabay":
        number = info["source_id"]
        if (not info["original_file"].endswith(f"-{number}.mp3")
                or not number.isdigit() or (not pending and not info["page"].endswith(f"-{number}/"))):
            raise ValueError(f"{key}: ID Pixabay tidak cocok")
    if not path.is_file():
        raise ValueError(f"{key}: {path} tidak ada. Sumber {info.get('page') or info.get('original_file')}")
    if digest(path) != info["sha256"]:
        raise ValueError(f"{key}: SHA-256 berbeda. Cek sumber sebelum memakai rekaman ini.")
    return path


def check(manifest, credits):
    if manifest.keys() != credits.keys() or len(set(manifest.values())) != len(manifest):
        raise ValueError("ID kredit dan manifest berbeda atau nama file ganda")
    files = {*LIB.glob("*.wav"), *(LIB.parent / "assets/library/pixabay").glob("*.mp3")}
    extra = files - {(LIB / name).resolve() for name in manifest.values()}
    if extra:
        raise ValueError(f"Audio tanpa ID: {sorted(p.name for p in extra)}")
    for key in manifest:
        path = source(key, manifest, credits)
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", path,
                        "-map", "0:a:0", "-f", "null", "-"], check=True)
    print(f"OK · {len(manifest)} rekaman, kredit, SHA-256 dan dekode FFmpeg")


def restore(folder, manifest, credits):
    """Repopulate a local checkout from the user's original files without modifying them."""
    if not folder.is_dir():
        raise ValueError(f"Folder tidak ditemukan: {folder}")
    if not (LIB.parent / "assets/library/.git").exists():
        raise ValueError("Inisialisasi submodule assets/library sebelum memulihkan file.")
    found = 0
    for key, info in credits.items():
        if info["source"] != "pixabay":
            continue
        dest = LIB / manifest[key]
        for path in (folder / info["original_file"], folder / dest.name):
            if not path.is_file() or dest.exists():
                continue
            if digest(path) != info["sha256"]:
                raise ValueError(f"{path}: SHA-256 berbeda")
            dest.parent.mkdir(exist_ok=True)
            shutil.copyfile(path, dest)
            found += 1
    print(f"{found} MP3 dipulihkan. Jalankan check untuk memeriksa koleksi lengkap.")


def prepare(project, music, manifest, credits):
    studio = project.parent.parent
    sfx = studio / "sfx"
    if project.parent.name != "projects" or studio == LIB.parent / "blocky-3d-story-video" / "template":
        raise ValueError("Pilih <studio>/projects/<nama> dalam salinan kerja studio.")
    story = read(project / "story.json")
    local = read(sfx / "credits.json")
    # Top-level sfx contains caption words, never recording IDs.
    keys = {cue["type"] for shot in story["shots"] for cue in shot.get("sfx", [])} - SYNTH
    selection = project / "music.txt"
    if music is None and selection.is_file():
        music = selection.read_text(encoding="utf-8").strip()
    if music:
        if credits.get(music, {}).get("kind") != "music":
            raise ValueError(f"ID musik tidak dikenal: {music}")
        keys.add(music)
    report = ["# Draf kredit audio", "",
              "Dibuat dari pilihan story.json dan opsi musik. Cocokkan dengan mix akhir.",
              "Cek izin paket bawaan dan tambahkan narasi, musik luar serta edit manual.", ""]
    with tempfile.TemporaryDirectory(dir=sfx) as tmp:
        for key in sorted(keys):
            if not re.fullmatch(r"[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*", key):
                raise ValueError(f"ID tidak valid: {key}")
            dest = sfx / f"{key}.wav"
            if key in manifest:
                src = source(key, manifest, credits)
                info = credits[key]
                wav = Path(tmp) / dest.name
                if src.suffix == ".wav":
                    shutil.copyfile(src, wav)
                else:
                    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", src,
                                    "-map_metadata", "-1", "-ac", "1", "-ar", "48000",
                                    "-c:a", "pcm_s16le", wav], check=True)
                if dest.exists() and digest(dest) != digest(wav):
                    raise ValueError(f"{dest} berisi versi lain. Pilih ID berbeda atau periksa sumber.")
            elif key in local and dest.is_file():
                info = local[key]
            else:
                raise ValueError(f"{key}: WAV atau kredit tidak tersedia")
            title = info["title"]
            link = f"[{title}]({info['page']})" if info.get("page") else title
            if info.get("verification") == "filename_only":
                link += f" (Pixabay {info['source_id']}, berdasarkan nama file)"
            by = info["creator"]
            if by == "supplied by the user":
                by = "paket bawaan (cek pemilik dan izin)"
            licence = info["licence"] if info.get("page") else "verifikasi izin sebelum terbit"
            report.append(f"- `{key}` · {link} — {by} · {licence}")
        for wav in Path(tmp).glob("*.wav"):
            dest = sfx / wav.name
            if not dest.exists():
                wav.rename(dest)
    output = project / "audio-credits.generated.md"
    output.write_text("\n".join(report) + "\n", encoding="utf-8")
    print(f"OK · {len(keys)} rekaman di {sfx} · {output}")
    if music:
        print(f"mix_audio.py --music sfx/{music}.wav")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("check", help="Cek semua file termasuk MP3 lokal")
    commands.add_parser("restore", help="Salin MP3 dari koleksi asli").add_argument("folder", type=Path)
    prep = commands.add_parser("prepare", help="Siapkan WAV dan draf kredit untuk story.json")
    prep.add_argument("project", type=Path)
    prep.add_argument("--music", help="ID musik dari katalog")
    args = parser.parse_args()
    manifest, credits = read(LIB / "manifest.json"), read(LIB / "credits.json")
    if args.action == "prepare":
        prepare(args.project.resolve(), args.music, manifest, credits)
    elif args.action == "restore":
        restore(args.folder, manifest, credits)
    else:
        check(manifest, credits)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        raise SystemExit(f"GAGAL · {error}")

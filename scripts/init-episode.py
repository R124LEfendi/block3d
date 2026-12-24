"""Create one or both Remotion projects with the channel-specific hero."""
import argparse
import json
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("slug")
parser.add_argument("--studio", type=Path, default=root / "blocky-studio")
parser.add_argument("--channel", choices=["global", "indonesia", "both"], default="both")
parser.add_argument("--source", type=Path, help="Naskah asli UTF-8 (.txt atau .md) untuk satu channel")
parser.add_argument("--format", choices=["drama","slapstick"], default="drama")
args = parser.parse_args()
source = args.source
if source:
    if args.channel == "both" or source.suffix.lower() not in {".txt", ".md"}:
        parser.error("Pilih satu --channel dan sumber .txt atau .md.")
    try:
        original = source.read_bytes()
        if not original.decode("utf-8-sig").strip():
            parser.error("Naskah sumber kosong.")
    except (OSError, UnicodeError) as exc:
        parser.error(str(exc))
if not re.fullmatch("[a-z0-9]+(-[a-z0-9]+)*", args.slug):
    sys.exit("Gunakan slug seperti kunci-hilang.")
studio = args.studio.resolve()
if studio == root / "blocky-3d-story-video/template" or not (studio / "projects/example").is_dir():
    sys.exit("Siapkan salinan studio kerja seperti di PRODUKSI.md.")
channels = {"global": ("en", "Pubed"), "indonesia": ("id", "Rocky")}
if args.channel != "both":
    channels = {args.channel: channels[args.channel]}
for channel in channels:
    folder = studio / "projects" / f"{args.slug}-{channel}"
    if folder.exists():
        sys.exit(f"{folder} sudah ada. Tidak ada proyek yang ditimpa.")
for channel, (language, hero) in channels.items():
    name = f"{args.slug}-{channel}"
    folder = studio / "projects" / name
    (folder / "audio").mkdir(parents=True)
    cast = (root / "channels" / f"{channel}.json").read_text(encoding="utf-8")
    (folder / "cast.json").write_text(cast, encoding="utf-8")
    (folder / "music.txt").write_text("bgm.piano_logo\n", encoding="utf-8")
    (folder / "script.txt").touch()
    (folder / "status.md").write_text(f"# {name}\n\nTokoh utama (`hero`) **{hero}**\n\nFormat `{args.format}` · bahasa `{language}` · belum diuji\n", encoding="utf-8")
    locales = ("en","id","hi") if channel == "global" else ("id",)
    metadata = {lang: {"title": "", "hashtags": []} for lang in locales}
    (folder / "release.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    if channel == "global" and args.format == "drama":
        (folder / "dubs").mkdir()
        (folder / "dubs/lines.tsv").write_text("shot\tid\thi\n", encoding="utf-8")
    with (folder / "status.md").open("a", encoding="utf-8") as status:
        if args.format == "drama":
            (folder / "audio/capcut").mkdir()
            status.write(f"\n## Suara utama · CapCut\n\nSimpan ekspor suara bersih di audio/capcut/. Pertahankan sumber. Konversi ke audio/narration.wav, lalu jalankan align.py dengan STORY_LANGUAGE={language} dan voice_check.py. Setujui tempo sebelum menata shot. Ulangi alignment bila audio atau teks berubah.\n")
        target = "5–7 orang selain hero termasuk antagonis untuk lokasi ramai" if args.format == "drama" else "1–2 saksi bila memperkuat lelucon bisu"
        status.write(f"\n## Pemeran pendukung · {target}\n\n"
                     "| Lokasi | ID | Kegiatan awal | Pemicu | Respons | Shot kembali |\n"
                     "|---|---|---|---|---|---|\n\n"
                     "- [ ] Catat jumlah orang yang terlihat dan alasan jika lebih sedikit.\n"
                     "- [ ] Periksa HairSheet semua figuran individual.\n"
                     "- [ ] Catat shot dan frame tes gerak untuk reaksi bertahap, kontinuitas dan fokus hero.\n")
        status.write("\n## Serah terima\n")
        if channel == "global" and args.format == "drama":
            status.write("- [ ] Audio tambahan Indonesia dan Hindi mengikuti durasi video Inggris.\n")
        status.write("- [ ] Judul dan hashtag di release.json untuk " + ", ".join(locales) + ".\n")
        status.write("- [ ] Jalankan scripts/check-delivery.py lalu tinjau suara dan kredit.\n")
    if source:
        saved = "original" + source.suffix.lower()
        (folder / saved).write_bytes(original)
        with (folder / "status.md").open("a", encoding="utf-8") as status:
            status.write(f"\nSumber asli `{saved}` · catat asal dan izin adaptasi. Simpan revisi di `script.txt`.\n")
    story = {"format": args.format, "audio": f"audio/{name}.wav", "width": 1080, "height": 1920, "shots": []}
    if args.format == "slapstick":
        story["durationFrames"] = 750
    (folder / "story.json").write_text(json.dumps(story, indent=2) + "\n", encoding="utf-8")
    print(f"{folder} · STORY_LANGUAGE={language}")

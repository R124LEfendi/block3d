"""Create two independent Remotion projects with the channel-specific hero."""
import argparse
import json
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("slug")
parser.add_argument("--studio", type=Path, default=root / "blocky-studio")
args = parser.parse_args()
if not re.fullmatch("[a-z0-9]+(-[a-z0-9]+)*", args.slug):
    sys.exit("Gunakan slug seperti kunci-hilang.")
studio = args.studio.resolve()
if studio == root / "blocky-3d-story-video/template" or not (studio / "projects/example").is_dir():
    sys.exit("Siapkan salinan studio kerja seperti di PRODUKSI.md.")
channels = {"global": "en", "indonesia": "id"}
for channel in channels:
    folder = studio / "projects" / f"{args.slug}-{channel}"
    if folder.exists():
        sys.exit(f"{folder} sudah ada. Tidak ada proyek yang ditimpa.")
for channel, language in channels.items():
    name = f"{args.slug}-{channel}"
    folder = studio / "projects" / name
    (folder / "audio").mkdir(parents=True)
    cast = (root / "channels" / f"{channel}.json").read_text(encoding="utf-8")
    (folder / "cast.json").write_text(cast, encoding="utf-8")
    (folder / "script.txt").touch()
    (folder / "status.md").write_text(f"# {name}\n\nBahasa narasi dan caption `{language}` · belum diuji\n", encoding="utf-8")
    story = {"audio": f"audio/{name}.wav", "width": 720, "height": 1280, "shots": []}
    (folder / "story.json").write_text(json.dumps(story, indent=2) + "\n", encoding="utf-8")
    print(f"{folder} · STORY_LANGUAGE={language}")

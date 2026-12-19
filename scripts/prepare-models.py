"""Stage only the private GLB files selected by a Remotion story."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("project", type=Path)
project = parser.parse_args().project.resolve()
studio = project.parent.parent
if project.parent.name != "projects" or studio == root / "blocky-3d-story-video/template":
    parser.error("Pilih <studio>/projects/<slug> di studio kerja.")
story = json.loads((project / "story.json").read_text(encoding="utf-8"))
ids = {m["id"] for shot in story["shots"] for m in shot.get("models", [])}
catalog = json.loads((root / "assets/models.json").read_text(encoding="utf-8"))
target = studio / "public/models"
for key in sorted(ids):
    if key not in catalog:
        parser.error(f"{key} tidak terdaftar di assets/models.json")
    entry = catalog[key]
    path = root / "assets/library" / entry["file"]
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != entry["sha256"]:
        parser.error(f"Periksa submodule dan checksum {key}")
    target.mkdir(exist_ok=True, parents=True)
    dest = target / f"{key}.glb"
    if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest() != entry["sha256"]:
        parser.error(f"{dest} berisi versi lain. Simpan versi itu sebelum menggantinya.")
    if not dest.exists():
        shutil.copyfile(path, dest)
for shot in story["shots"]:
    for spec in shot.get("models", []):
        if "clip" in spec and spec["clip"] not in catalog[spec["id"]]["animations"]:
            parser.error(f"{shot['id']} · {spec['id']} tidak punya klip {spec['clip']}")
print(f"OK · {len(ids)} GLB")

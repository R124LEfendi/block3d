"""Check a recursive checkout, including the private model and audio sources."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
library = root / "assets/library"
if not (library / "models").is_dir():
    sys.exit("Jalankan git submodule update --init --recursive dengan akses ke block3d-assets.")
catalog = json.loads((root / "assets/models.json").read_text(encoding="utf-8"))
expected = {library / item["file"] for item in catalog.values()}
actual = set((library / "models").glob("*.glb"))
if expected != actual or len(catalog) != len(expected):
    sys.exit(f"Isi katalog GLB berbeda atau ganda. Periksa {expected ^ actual}")
for item in catalog.values():
    path = library / item["file"]
    if hashlib.sha256(path.read_bytes()).hexdigest() != item["sha256"]:
        sys.exit(f"Checksum berbeda untuk {path}")
sources = {library / item["source_file"]: item["source_sha256"]
           for item in catalog.values() if "source_file" in item}
if set((library / "sources").glob("*.obj")) != set(sources):
    sys.exit("Isi folder sumber OBJ berbeda dari katalog")
for path, checksum in sources.items():
    if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
        sys.exit(f"Checksum berbeda untuk {path}")
print(f"OK · {len(expected)} GLB dan {len(sources)} sumber OBJ", flush=True)
sys.exit(subprocess.call([sys.executable, root / "scripts/sounds.py", "check"]))

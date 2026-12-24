"""Restore the private workspace on a new machine. Never replace existing files."""
from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[1]
source = root / 'assets/library/workspace'
studio = root / 'blocky-studio'
if not source.is_dir():
    raise SystemExit('Jalankan git submodule update --init --recursive dengan akses ke repo privat.')
if not studio.exists():
    shutil.copytree(root / 'blocky-3d-story-video/template', studio,
                    ignore=shutil.ignore_patterns('node_modules', 'out', '.venv', '__pycache__'))
elif not (studio / 'package.json').is_file():
    raise SystemExit('blocky-studio sudah ada tetapi package.json tidak ditemukan. Periksa folder tersebut.')
copied = skipped = 0
# Git does not preserve mtimes. Restore verified snapshot inputs before derived files.
def restore_order(file):
    if file.name == 'dub.wav' or file.parent == source / 'blocky-studio/public/audio':
        return 2, file
    return (1 if file.name in ('final.json', 'sounds.json') else 0), file


for file in sorted(source.rglob('*'), key=restore_order):
    if file.is_symlink():
        raise SystemExit(f'Tautan tidak didukung: {file}')
    if not file.is_file():
        continue
    relative = file.relative_to(source)
    dest = root / relative
    if not dest.resolve().is_relative_to(root) or '.git' in relative.parts:
        raise SystemExit(f'Lokasi tidak valid: {relative}')
    if dest.exists() or dest.is_symlink():
        skipped += 1
        continue
    dest.parent.mkdir(parents=True, exist_ok=True)
    with file.open('rb') as src, dest.open('xb') as out:
        shutil.copyfileobj(src, out)
    copied += 1
print(f'{copied} file dipulihkan, {skipped} file yang sudah ada dilewati.')

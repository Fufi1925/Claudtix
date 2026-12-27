"""Copy tracked sources into a disposable directory: no .env, databases or archives."""
from pathlib import Path
import shutil
import subprocess

ROOT=Path(__file__).resolve().parents[1]


def copy_source(destination):
    paths=set(subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0'))
    for relative in sorted(paths):
        path=ROOT/relative
        if not relative or not path.is_file() or path.is_symlink():continue
        if (path.name.startswith('.env') and path.name != '.env.example') or path.suffix in ('.db','.sqlite','.sqlite3','.zip') or 'node_modules' in path.parts:continue
        target=destination/relative;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,target)
    (destination/'dashboard/node_modules').symlink_to((ROOT/'dashboard/node_modules').resolve(),target_is_directory=True)

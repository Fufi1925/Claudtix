"""Export tracked source and current tester history, never local runtime data."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--parent',type=Path,default=Path(tempfile.gettempdir()))
    args=parser.parse_args()
    destination=Path(tempfile.mkdtemp(prefix='cloudtix-build-context-',dir=args.parent))
    files=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT,text=True).split('\0')
    hashes={}
    for name in files:
        source=ROOT/name
        if not name or not source.is_file() or source.is_symlink():continue
        if (source.name.startswith('.env') and source.name!='.env.example') or source.suffix in ('.db','.sqlite','.sqlite3','.key','.p12','.pfx'):
            raise RuntimeError('Forbidden tracked runtime/credential file; context not usable')
        target=destination/name;target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(source,target);hashes[name]=hashlib.sha256(source.read_bytes()).hexdigest()
    spec=importlib.util.spec_from_file_location('release_history',ROOT/'tools/freeze_history.py')
    history=importlib.util.module_from_spec(spec);spec.loader.exec_module(history)
    history.OUT=str(destination/'bot/deploy_history.json')
    history.main()  # Reads this repository's log, writes ONLY the context archive.
    hashes['bot/deploy_history.json']=hashlib.sha256((destination/'bot/deploy_history.json').read_bytes()).hexdigest()
    metadata={'commit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
        'working_tree_clean':not subprocess.check_output(['git','status','--porcelain'],cwd=ROOT,text=True).strip(),
        'boundary':'tracked current files only; no .git/config, untracked state or production variables',
        'sha256':hashes}
    (destination/'cloudtix-build-source.json').write_text(json.dumps(metadata,indent=2)+'\n')
    print(destination)


if __name__=='__main__':
    main()

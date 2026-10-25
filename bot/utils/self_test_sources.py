"""Explicit source fixtures only: exclude live state and credentials; allow one bounded compiler."""
from pathlib import Path
import shutil
import time
import zipfile

DIRECTORIES = ('dashboard/app','dashboard/components','dashboard/lib','dashboard/styles',
    'dashboard/tests','dashboard/scripts','dashboard/public/emojis','statusbot','louckup','tools','.github','docs','hosting')
FILES = ('Dockerfile','start.sh','README.md','LICENSE','RAILWAY_DEPLOYMENT.md','SECURITY.md','ARCHITECTURE.md','bot/ARCHITECTURE.md','docker-compose.yml','.env.example',
    'dashboard/package.json','dashboard/next.config.js','dashboard/next.config.mjs',
    'dashboard/middleware.ts','dashboard/tailwind.config.ts','dashboard/tsconfig.json',
    'dashboard/public/support-footer.gif',
    'bot/.env.example','bot/README.md','bot/LICENSE','statusbot/.env.example','louckup/.env.example')
SUFFIXES = {'.py','.ts','.tsx','.js','.cjs','.mjs','.json','.css','.md','.yml','.yaml','.html','.svg','.sh','.txt','.conf'}
MAX_BYTES = 64*1024*1024


def paths(root):
    root = Path(root)
    for relative in FILES:
        source = root/relative
        if source.is_file() and not source.is_symlink():
            yield source
    for relative in DIRECTORIES:
        for source in sorted((root/relative).rglob('*')):
            parts = source.relative_to(root).parts
            if any(part in {'node_modules','__pycache__','standalone','db','jsondb','data','backups','.next','.git','.venv'} or part.startswith('.env') for part in parts):
                continue
            if source.is_file() and not source.is_symlink() and (source.suffix in SUFFIXES or source.name == 'Dockerfile'):
                yield source


def build(root,destination):
    root = Path(root)
    size = 0
    with zipfile.ZipFile(destination,'w',zipfile.ZIP_DEFLATED) as archive:
        for source in paths(root):
            size += source.stat().st_size
            if size>MAX_BYTES:
                raise ValueError('Test source fixtures exceed bounded size budget')
            archive.write(source,source.relative_to(root).as_posix())


def copy(root,destination,expired):
    root,destination = Path(root),Path(destination)
    archive_path = root/'self-test-sources.zip'
    size = 0
    if archive_path.exists():
        with zipfile.ZipFile(archive_path) as archive:
            for entry in archive.infolist():
                relative = Path(entry.filename)
                if relative.is_absolute() or '..' in relative.parts or entry.is_dir() or entry.external_attr>>16 & 0o170000==0o120000:
                    raise ValueError('Invalid test source fixture path')
                size += entry.file_size
                if size>MAX_BYTES:
                    raise ValueError('Test source fixtures exceed bounded size budget')
                if expired():
                    raise TimeoutError('test source fixtures')
                target = destination/relative
                target.parent.mkdir(parents=True,exist_ok=True)
                with archive.open(entry) as source,target.open('wb') as output:
                    shutil.copyfileobj(source,output,length=128*1024)
    else:
        for source in paths(root):
            size += source.stat().st_size
            if size>MAX_BYTES:
                raise ValueError('Test source fixtures exceed bounded size budget')
            if expired():
                raise TimeoutError('test source fixtures')
            target = destination/source.relative_to(root)
            target.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(source,target)


def copy_typescript(root, destination):
    """Only the compiler needed to execute actual TS geometry, never npm state."""
    root, destination = Path(root), Path(destination)
    candidates = [root/'self-test-tooling/typescript.js', root/'dashboard/node_modules/typescript/lib/typescript.js']
    source = next((path for path in candidates if path.is_file() and not path.is_symlink()), None)
    if source is not None:
        if source.stat().st_size > 16*1024*1024:
            raise ValueError('Compiler fixture exceeds its size limit')
        target = destination/'dashboard/node_modules/typescript/lib/typescript.js'
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)

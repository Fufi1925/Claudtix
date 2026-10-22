"""Install the pinned, hash-verified Node runtime inside WSL."""
import hashlib
import json
from pathlib import Path
import tarfile
import tempfile
import urllib.request


def main():
    manifest = json.loads((Path(__file__).parents[1] / 'runtimes.json').read_text())
    destination = Path('/opt/cloudtix/node')
    destination.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as directory:
        archive = Path(directory) / 'node.tar.xz'
        digest = hashlib.sha256()
        with urllib.request.urlopen(manifest['node_url'], timeout=120) as source, archive.open('wb') as output:
            while block := source.read(1024 * 1024):
                digest.update(block)
                output.write(block)
        if digest.hexdigest() != manifest['node_sha256']:
            raise ValueError('Node-Prüfsumme stimmt nicht')
        with tarfile.open(archive) as source:
            for member in source.getmembers():
                # Strip exactly the release's root directory; keep relative npm links.
                member.name = '/'.join(member.name.split('/')[1:])
                if member.name:
                    source.extract(member, destination, filter='data')


if __name__ == '__main__':
    main()

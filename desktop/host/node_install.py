"""Install the pinned, hash-verified Node runtime inside WSL."""
import hashlib
import json
from pathlib import Path
import subprocess
import tarfile
import tempfile
import urllib.request


def verify_runtime(destination):
    """A working --version alone does not prove that npm install can load."""
    node = destination / 'bin/node'
    npm = destination / 'lib/node_modules/npm'
    for command in ([str(node), '--version'],
                    [str(node), str(npm / 'bin/npm-cli.js'), '--version'],
                    [str(node), '-e', 'require(process.argv[1])', str(npm / 'lib/commands/install.js')]):
        subprocess.run(command, cwd=destination, check=True, capture_output=True, text=True, timeout=30)


def install(manifest, destination=Path('/opt/cloudtix/node')):
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_symlink() or (destination.exists() and not destination.is_dir()):
        raise ValueError('Unsicherer Node-Installationspfad')
    # Never merge npm dependency trees across versions. Stage beside the target
    # so promotion uses same-filesystem renames, preserving the old tree on error.
    with tempfile.TemporaryDirectory(prefix='.cloudtix-node-', dir=destination.parent) as directory:
        staging = Path(directory)
        archive = Path(directory) / 'node.tar.xz'
        digest = hashlib.sha256()
        with urllib.request.urlopen(manifest['node_url'], timeout=120) as source, archive.open('wb') as output:
            while block := source.read(1024 * 1024):
                digest.update(block)
                output.write(block)
        if digest.hexdigest() != manifest['node_sha256']:
            raise ValueError('Node-Prüfsumme stimmt nicht')
        with tarfile.open(archive) as source:
            members = source.getmembers()
            roots = set()
            for member in members:
                parts = member.name.split('/')
                if not parts[0] or '..' in parts or '\\' in member.name:
                    raise ValueError('Unsicherer Node-Paketpfad')
                roots.add(parts[0])
            if len(roots) != 1:
                raise ValueError('Node-Paket hat keinen eindeutigen Stammordner')
            extracted = staging / 'unpacked'
            extracted.mkdir()
            source.extractall(extracted, filter='data')
            candidate = extracted / roots.pop()
        if candidate.is_symlink() or not candidate.is_dir():
            raise ValueError('Unsicherer Node-Stammordner')
        candidate.chmod(0o755)
        verify_runtime(candidate)
        previous = staging / 'previous'
        replaced = destination.exists()
        if replaced:
            destination.rename(previous)
        try:
            candidate.rename(destination)
        except BaseException:
            if replaced:
                previous.rename(destination)
            raise
    print('[Einrichtung] Node und npm vollständig geprüft; alte npm-Dateien ersetzt.')


def main():
    manifest = json.loads((Path(__file__).parents[1] / 'runtimes.json').read_text())
    install(manifest)


if __name__ == '__main__':
    main()

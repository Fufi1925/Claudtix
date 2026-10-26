"""Bind the tested Infynix starter to an immutable, checksummed native bundle."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]


def prepare(output):
    output = Path(output).resolve()
    archive = output/'native-musl-x86_64.tar.gz'
    sha = hashlib.sha256(archive.read_bytes()).hexdigest()
    commit = subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    tag = 'infynix-native-'+commit[:8]
    url = f'https://github.com/Fufi1925/Claudtix/releases/download/{tag}/native-musl-x86_64.tar.gz'
    entry = (ROOT/'hosting/infynix/start.py').read_text().replace('__NATIVE_URL__',url).replace('__NATIVE_SHA256__',sha)
    compile(entry,'start.py','exec')
    (output/'start.py').write_text(entry)
    (output/'SHA256SUMS.txt').write_text(''.join(hashlib.sha256(path.read_bytes()).hexdigest()+'  '+path.name+'\n' for path in [archive,output/'start.py']))
    metadata={'tag':tag,'commit':commit,'archive_sha256':sha,'archive_bytes':archive.stat().st_size,'url':url}
    (output/'release.json').write_text(json.dumps(metadata,indent=2)+'\n')
    (output/'Release-notes.md').write_text('Native Node-, FFmpeg- und Opus-Laufzeit fuer CloudTIX auf einem bestehenden musl-Python-Server.\n\n'
        'start.py nach /home/container/start.py hochladen. MAIN FILE bleibt start.py, Docker Image Python 3.11. '
        'Die Datei findet den bestehenden Projektordner, laedt diese SHA256-gepruefte Laufzeit einmalig ins Benutzerverzeichnis '
        'und verwendet danach den vorhandenen CloudTIX-Installer und dessen Konfigurations-/Speicherpruefungen. '
        'Kein neuer Server, keine apt/apk-Installation im Nutzercontainer, kein Root und keine Bot-Anmeldung im Build. '
        'Vorhandene Panel-/ENV-Secrets und Aiven-Speicherzuordnung bleiben erforderlich.\n\n'
        'Quellen der nativen Pakete: signierte Alpine-3.23-Repositories; Paketliste und Repository-Adressen liegen im Archiv '
        'unter cloudtix-meta. Docker-Build- und Exportanweisungen stehen in hosting/infynix dieses Commits.\n\n'
        '```diff\n- Der bisherige GNU-Node-Installer konnte im musl-Image nicht ausgefuehrt werden.\n'
        '- Bash und weitere native Programme fehlten im Basisimage.\n'
        '+ Eine gepruefte musl-Laufzeit startet im Benutzerverzeichnis ohne Imagewechsel.\n'
        '+ Der Python-Einstieg erhaelt die bestehenden Installations-, Schluessel- und Speicherpruefungen.\n```\n')
    return metadata


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--output',type=Path,required=True)
    print(json.dumps(prepare(parser.parse_args().output)))

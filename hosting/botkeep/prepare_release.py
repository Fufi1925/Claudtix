"""Build secret-free Botkeep release assets and a checksum-pinned start command."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import shlex
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[2]


def starter_source(script_sha, script_url, archive_sha, archive_url):
    source = ("import hashlib,os,pathlib,sys,urllib.request;"
              "p=pathlib.Path('.cloudtix-botkeep-restore.py');"
              "p.is_symlink() and sys.exit('Starterpfad ist verknuepft');"
              "old=p.read_bytes() if p.is_file() and p.stat().st_size<262144 else b'';"
              f"h={script_sha!r};"
              f"b=old if hashlib.sha256(old).hexdigest()==h else urllib.request.urlopen({script_url!r},timeout=60).read(262144);"
              "hashlib.sha256(b).hexdigest()==h or sys.exit('Starter-Pruefsumme falsch');"
              "b==old or p.write_bytes(b);"
              f"os.execv(sys.executable,[sys.executable,str(p),'--url',{archive_url!r},'--sha256',{archive_sha!r}])")
    compile(source, '<generated-start-command>', 'exec')
    return source


def starter_command(script_sha, script_url, archive_sha, archive_url):
    return shlex.join(['python3', '-c', starter_source(script_sha, script_url, archive_sha, archive_url)])


def short_starter_command(starter_sha, starter_url):
    if not re.fullmatch(r'[a-f0-9]{64}', starter_sha) or not re.fullmatch(
        r'https://github.com/Fufi1925/Claudtix/releases/download/[A-Za-z0-9._-]+/s[.]py', starter_url
    ):
        raise ValueError('Invalid starter URL or checksum')
    command = f'[ ! -L .ct.py ]&&curl --proto =https -m60 -fsSL {starter_url} -o .ct.py&&sha256sum .ct.py|grep -q {starter_sha}&&python3 .ct.py'
    if len(command) > 255 or any(char in command for char in "\"'`\n\r"):
        raise ValueError('Short starter must fit a 255-character field without quotes')
    return command


def prepare(output, tag=None):
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    tag = tag or 'botkeep-recovery-' + commit[:8]
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,127}', tag):
        raise ValueError('Invalid release tag')
    output = Path(output).resolve(); output.mkdir(parents=True, exist_ok=True)
    spec = importlib.util.spec_from_file_location('botkeep_package', ROOT/'hosting/wispbyte/package.py')
    builder = importlib.util.module_from_spec(spec); spec.loader.exec_module(builder)
    history = ROOT/'bot/deploy_history.json'; original = history.read_bytes()
    try:
        subprocess.run(['python3', str(ROOT/'tools/freeze_history.py')], cwd=ROOT, check=True)
        archive = output / ('CloudTIX-Botkeep-Vollinstallation-' + commit[:8] + '.zip')
        report = builder.build(archive)
    finally:
        history.write_bytes(original)
    shutil.copy2(ROOT/'hosting/botkeep/restore.py', output/'restore.py')
    shutil.copy2(ROOT/'BOTKEEP_RECOVERY.md', output/'LIESMICH.md')
    base = 'https://github.com/Fufi1925/Claudtix/releases/download/' + tag
    script_sha = hashlib.sha256((output/'restore.py').read_bytes()).hexdigest()
    small_starter = output/'s.py'
    small_starter.write_text(starter_source(script_sha, base+'/restore.py', report['sha256'], base+'/'+archive.name)+'\n')
    small_sha = hashlib.sha256(small_starter.read_bytes()).hexdigest()
    command = short_starter_command(small_sha, base+'/s.py')
    (output/'Startbefehl.txt').write_text(command+'\n')
    files = [archive, output/'restore.py', small_starter, output/'Startbefehl.txt', output/'LIESMICH.md']
    (output/'SHA256SUMS.txt').write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in files))
    notes = ('Vollständige Wiederherstellung nach gelöschten Botkeep-Dateien.\n\n'
             'Dieses Quellpaket enthält die Bündelung gleichzeitiger Sitzungs-/Sperrprüfungen '
             'und die Begrenzung wiederholter langsamer API-Erfolgslogs. Der Website-Anteil '
             'wird separat auf Vercel veröffentlicht.\n\n'
             'Den Inhalt von Startbefehl.txt als Startkommando des bestehenden Python-Servers übernehmen. '
             'Quellen und Starter werden mit SHA256 geprüft. Danach einmalig Abhängigkeiten installieren und '
             'den normalen Botstart übernehmen; vorhandene Quellen werden bei Neustarts wiederverwendet. '
             'Die vorhandenen Panel-Secrets und der ursprüngliche Aiven-Scope bleiben erforderlich. '
             'Keine produktive Discord-Anmeldung im Build.\n\n'
             'Der kurze Startbefehl enthält keine Anführungszeichen und passt in ein 255-Zeichen-Feld. '
             'Er benötigt curl, sha256sum, grep und Python. Die kleine Startdatei wird beim Start geladen; '
             'das vollständige Paket wird bei vorhandenen Quellen wiederverwendet.\n\n'
             'Validierung im Build: elf Wiederherstellungs-Verhaltenstests und Subprozess-/Shell-Tests des '
             'tatsächlich erzeugten Startbefehls einschließlich eingebetteter Shellvariablen. '
             'Kein bestätigter Botkeep-Rollout durch diesen Build.\n\n'
             '```diff\n- Nach Dateilöschung fehlten Einstieg und lokale Installation.\n'
             '- SFTP und der lokale Release-Anhangupload waren aus der Arbeitsumgebung nicht nutzbar.\n'
             '+ Geprüftes Vollpaket und Startbefehl werden durch GitHubs Build veröffentlicht.\n'
             '+ Ein HTTPS-Start stellt Quellen wieder her und installiert vor dem normalen Botstart.\n```\n')
    (output/'Release-notes.md').write_text(notes)
    metadata = {'tag':tag, 'commit':commit, 'archive_name':archive.name, 'archive_url':base+'/'+archive.name,
                'archive_sha256':report['sha256'], 'script_sha256':script_sha,
                'small_starter_sha256':small_sha, 'command_length':len(command),
                'files':report['files'], 'zip_bytes':report['zip_bytes']}
    (output/'release.json').write_text(json.dumps(metadata, indent=2)+'\n')
    return metadata


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--tag')
    args = parser.parse_args()
    print(json.dumps(prepare(args.output, args.tag)))

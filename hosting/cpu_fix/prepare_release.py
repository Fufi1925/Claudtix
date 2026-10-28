"""Create a small source-only CPU update and preserve the existing native pin."""
import hashlib
import base64
import importlib.util
import json
from pathlib import Path
import subprocess
import zipfile

ROOT=Path(__file__).resolve().parents[2]
FILES=['bot/database/runtime.py','bot/utils/schema_once.py','bot/utils/timer_store.py',
       'bot/utils/todo_store.py','bot/cpu_sample.py','hosting/cpu_fix/boot/sitecustomize.py',
       'bot/hosted_lifecycle.py','bot/database/async_workers.py','bot/utils/runtime_faults.py',
       'bot/utils/teamlist_store.py','bot/cogs/events/teamlist.py','bot/cogs/events/server_stats.py',
       'bot/cogs/commands/team_operations.py','bot/utils/support_case_service.py','bot/utils/panel_emojis.py',
       'bot/cogs/commands/general.py','bot/cogs/commands/music.py',
       'bot/university_bot.py','bot/api/routes/supportqueue.py','bot/utils/support_cases.py','bot/utils/dashboard_reads.py','bot/utils/guild_modules.py','bot/utils/teamlist_render.py','bot/api/routes/guilds.py','bot/api/routes/shift_tools.py']
BASE='4e30506dec60aaf7ac704f8e4603966426713439'
BASES=[BASE,'8f2786cf02851e540d75193d4a298440bedb1f14','37c0610fda2ff510c66e5e918efc36f1cb6ef6e9','b98f3b2fe400bbe7a1db213d2992e9d940243578','fe73f788b24646b68a15d8785e2868fff43b9ddc']
NATIVE_URL='https://github.com/Fufi1925/Claudtix/releases/download/infynix-native-4e30506d/native-musl-x86_64.tar.gz'
NATIVE_SHA='a5285ffe43328605642bb7d18a93812accb6fdb0a06165dc29913cddde9b1f1a'


def prepare(output):
    for base in BASES:subprocess.run(['git','cat-file','-e',base+'^{commit}'],cwd=ROOT,check=True)
    output=Path(output);output.mkdir(parents=True,exist_ok=True)
    commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    message=subprocess.check_output(['git','log','-1','--format=%B'],cwd=ROOT,text=True).strip()
    tag='infynix-cpu-'+commit[:8];manifest={'commit':commit,'base':BASE,'message':message,'files':{}}
    archive=output/'cpu-update.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as zipped:
        for name in FILES:
            old=subprocess.run(['git','show',BASE+':'+name],cwd=ROOT,capture_output=True)
            before=hashlib.sha256(old.stdout).hexdigest() if old.returncode==0 else None
            data=(ROOT/name).read_bytes()
            accepted=[]
            for base in BASES:
                previous=subprocess.run(['git','show',base+':'+name],cwd=ROOT,capture_output=True)
                digest=hashlib.sha256(previous.stdout).hexdigest() if previous.returncode==0 else None
                if digest not in accepted:accepted.append(digest)
            manifest['files'][name]={'before':before,'accepted_before':accepted,'after':hashlib.sha256(data).hexdigest()}
            zipped.writestr(name,data)
        zipped.writestr('manifest.json',json.dumps(manifest))
    sha=hashlib.sha256(archive.read_bytes()).hexdigest()
    updater=(ROOT/'hosting/cpu_fix/updater.py').read_text().replace('__CPU_PATCH_URL__',f'https://github.com/Fufi1925/Claudtix/releases/download/{tag}/cpu-update.zip').replace('__CPU_PATCH_SHA256__',sha)
    updater=updater.replace("CPU_PATCH_INLINE = ''",'CPU_PATCH_INLINE = '+repr(base64.b64encode(archive.read_bytes()).decode('ascii')))
    native=(ROOT/'hosting/infynix/start.py').read_text().replace('from __future__ import annotations\n','').replace('__NATIVE_URL__',NATIVE_URL).replace('__NATIVE_SHA256__',NATIVE_SHA)
    needle='    if not args.install_only:\n        os.execv('
    if native.count(needle)!=1:raise ValueError('Native starter shape changed; review CPU hook')
    native=native.replace(needle,'    if not args.install_only:\n        cpu_apply_update(project)\n        os.execv(')
    tls=(ROOT/'hosting/cpu_fix/tls_bootstrap.py').read_text()
    needle="    print(f'[CloudTIX] Projektordner: {project}', flush=True)"
    if native.count(needle)!=1:raise ValueError('Native project hook changed; review TLS activation')
    native=native.replace(needle,needle+'\n    configure_api_tls(project)')
    entry=updater+'\n\n'+tls+'\n\n'+native
    compile(entry,'start.py','exec');(output/'start.py').write_text(entry)
    (output/'SHA256SUMS.txt').write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in [archive,output/'start.py']))
    metadata={'tag':tag,'commit':commit,'base':BASE,'bases':BASES,'patch_sha256':sha,'files':FILES,'native_reused':NATIVE_URL}
    (output/'release.json').write_text(json.dumps(metadata,indent=2)+'\n')
    (output/'Release-notes.md').write_text(
        'Infynix: Dashboard-Abfragen beschleunigen und Discord-Aenderungen begrenzen.\n\n'
        'Die generische start.py direkt nach /home/container/start.py hochladen. MAIN FILE bleibt start.py; '
        'Python 3.11 und die vorhandene native Laufzeit behalten. Das eingebettete, gepruefte Quellupdate '
        'sichert bekannte Originalquellen unter .cpu-source-backups; ENV und Datenbanken bleiben erhalten. '
        'Fuer Vercel-HTTPS wird daraus ausserhalb von Git eine private Startdatei mit '
        'hosting/cpu_fix/prepare_tls_entry.py erstellt. Diese private Datei niemals veroeffentlichen. '
        'Vercel erhaelt nur API_BASE_URL und das oeffentliche BACKEND_TLS_CA_CERT. '
        'Anleitung und Testgrenzen: docs/infynix-vercel-website.md.\n\n'
        '```diff\n- Dashboard-Uebersichten prueften Datenbanken nacheinander; Teamlisten schrieben unveraenderte Seiten erneut.\n'
        '- Veraltete Serverzuordnungen konnten voruebergehend einen falschen HTTP 404 melden.\n'
        '+ Frische schreibgeschuetzte Sammelabfragen und gebuendelte Discord-Aktualisierungen reduzieren Wartezeiten.\n'
        '+ Warteraum-Abfragen pruefen die Serverzuordnung frisch und bleiben bei Ausfaellen gesperrt.\n'
        '+ Optionales HTTPS bewahrt vorhandene Zertifikate und alle Nutzerdaten.\n```\n')
    return metadata


if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True)
    print(json.dumps(prepare(p.parse_args().output)))

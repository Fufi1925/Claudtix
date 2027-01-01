"""Exercise both supported source states, private retention and real boot hook."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

ROOT=Path(__file__).resolve().parents[2]
release=Path(sys.argv[1]);metadata=json.loads((release/'release.json').read_text())
spec=importlib.util.spec_from_file_location('cpu_release',release/'start.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
bases = list(dict.fromkeys(metadata.get('bases', [metadata['base']])))
# Full source verification runs for every historic base. The 25-second
# simulated boot is representative rather than repeated ~50 times: repeating
# it for every base exceeded the GitHub Actions job's 15-minute limit.
boot_indexes = {0, len(bases) // 3, 2 * len(bases) // 3, len(bases) - 1}
for base_index, base in enumerate(bases):
    with tempfile.TemporaryDirectory() as directory:
        project=Path(directory);originals={}
        with zipfile.ZipFile(release/'cpu-update.zip') as archive:
            manifest=json.loads(archive.read('manifest.json'))
        # Neue Dateien gibt es in alten Staenden nicht. Ein Blick in den Baum
        # erspart dort einen Git-Aufruf je Datei und Stand.
        known=set(subprocess.run(['git','ls-tree','-r','-z','--name-only',base],cwd=ROOT,capture_output=True,text=True,check=True).stdout.split('\0'))
        for name,entry in manifest['files'].items():
            if name not in known:continue
            old=subprocess.run(['git','show',base+':'+name],cwd=ROOT,capture_output=True,check=True)
            data=old.stdout
            target=project/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
            if hashlib.sha256(data).hexdigest()!=entry['after']:originals[name]=data
        removed={name:subprocess.run(['git','show',base+':'+name],cwd=ROOT,capture_output=True,check=True).stdout
                 for name in manifest['removed'] if name in known}
        for name,data in removed.items():
            target=project/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
        marker='SYNTHETIC_DO_NOT_LOG_987654'
        (project/'.env').write_text(marker)
        (project/'data').mkdir();(project/'data/retained.db').write_bytes(b'retained fixture')
        (project/'.lavalink-runtime').mkdir()
        music_auth = project/'.lavalink-runtime/youtube-auth.json'
        music_auth.write_text(json.dumps({'refresh_token': marker}))
        payload=(release/'cpu-update.zip').read_bytes()
        # The repository can be private. Neither first nor repeat source
        # updates may need an anonymous download or a new host-side secret.
        from unittest.mock import patch
        def refuse_network(*args,**kwargs):raise AssertionError('Embedded update must not download')
        with patch.object(m.urllib.request,'urlopen',refuse_network):
            m.cpu_apply_update(project)
            m.cpu_apply_update(project)
        for name in metadata['files']:
            if name.endswith('.py'):compile((project/name).read_text(),name,'exec')
        for name in removed:assert not (project/name).exists()
        for name,data in {**originals,**removed}.items():
            assert (project/'.cpu-source-backups'/manifest['commit']/name).read_bytes()==data
        if base_index in boot_indexes:
            (project/'bot/university_bot.py').write_text(
                "import time,asyncio\n"
                "from hosted_lifecycle import track_sqlite_connections\n"
                "track_sqlite_connections()\n"
                "import aiosqlite\n"
                "async def query():\n"
                "    async with aiosqlite.connect(':memory:') as db:\n"
                "        async with db.execute('SELECT 29') as cursor:assert (await cursor.fetchone())[0]==29\n"
                "asyncio.run(query())\n"
                "class Client:\n"
                "    def is_ready(self):return True\n"
                "client=Client()\n"
                "time.sleep(25)\n"
            )
            env=dict(os.environ,PYTHONPATH=str(project/'hosting/cpu_fix/boot'),CLOUDTIX_CPU_REPORT_SECONDS='15')
            result=subprocess.run([sys.executable,str(project/'bot/university_bot.py')],env=env,capture_output=True,text=True,check=True,timeout=35)
            reports=list((project/'.cpu-reports').glob('*.json'));assert len(reports)==1,result.stdout+result.stderr
            report=json.loads(reports[0].read_text());assert report['samples']>=14
            assert marker not in json.dumps(report)
        assert (project/'.env').read_text()==marker
        assert (project/'data/retained.db').read_bytes()==b'retained fixture'
        assert json.loads(music_auth.read_text())=={'refresh_token':marker}
        print(json.dumps({'base':base,'source_update':True,'repeat_update':True,'embedded_update_without_network':True,'code_compiles':True,'originals_backed_up':True,'private_files_retained':True,'private_music_auth_retained':True,'boot_report_written':base_index in boot_indexes,'report_contains_no_marker':True,'actual_discord_login':False}),flush=True)

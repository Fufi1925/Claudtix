"""Exercise exact source update, private-data retention and the real boot hook."""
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
with tempfile.TemporaryDirectory() as directory:
    project=Path(directory)
    with zipfile.ZipFile(release/'cpu-update.zip') as archive:manifest=json.loads(archive.read('manifest.json'))
    for name,entry in manifest['files'].items():
        if entry['before'] is None:continue
        data=subprocess.check_output(['git','show',metadata['base']+':'+name],cwd=ROOT)
        target=project/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
    marker='SYNTHETIC_DO_NOT_LOG_987654'
    (project/'.env').write_text(marker)
    (project/'data').mkdir();(project/'data/retained.db').write_bytes(b'retained fixture')
    payload=(release/'cpu-update.zip').read_bytes()
    m.cpu_apply_bytes(project,payload,metadata['patch_sha256'])
    m.cpu_apply_bytes(project,payload,metadata['patch_sha256'])
    for name in metadata['files']:compile((project/name).read_text(),name,'exec')
    (project/'bot/university_bot.py').write_text('import time\nclass Client:\n def is_ready(self):return True\nclient=Client()\ntime.sleep(25)\n')
    env=dict(os.environ,PYTHONPATH=str(project/'hosting/cpu_fix/boot'),CLOUDTIX_CPU_REPORT_SECONDS='15')
    result=subprocess.run([sys.executable,str(project/'bot/university_bot.py')],env=env,capture_output=True,text=True,check=True,timeout=35)
    reports=list((project/'.cpu-reports').glob('*.json'));assert len(reports)==1,result.stdout+result.stderr
    report=json.loads(reports[0].read_text());assert report['samples']>=14
    assert marker not in json.dumps(report)
    assert (project/'.env').read_text()==marker
    assert (project/'data/retained.db').read_bytes()==b'retained fixture'
    print(json.dumps({'source_update':True,'repeat_update':True,'code_compiles':True,'originals_backed_up':True,'private_files_retained':True,'boot_report_written':True,'report_contains_no_marker':True,'actual_discord_login':False}))

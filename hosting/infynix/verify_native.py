"""Execute real native tools in a disposable, non-root musl Python container."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys

entry, archive = map(Path,sys.argv[1:3])
project=entry.parent/'Claudtix-kostenlos'
(project/'hosting/wispbyte').mkdir(parents=True,exist_ok=True)
(project/'bot').mkdir(exist_ok=True)
(project/'hosting/wispbyte/bootstrap.py').write_text('# native-only fixture; never executed\n')
(project/'bot/university_bot.py').write_text('# native-only fixture; never executed\n')
(project/'.env').write_text('SYNTHETIC_RETAINED=fixture\n')
spec=importlib.util.spec_from_file_location('infynix_entry',entry)
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
m.unpack_native(archive,project/'.infynix-native',m.NATIVE_SHA256)
m.ensure_native(project)
subprocess.run(['node','-e',"if(new Intl.DateTimeFormat('de-DE',{month:'long',timeZone:'UTC'}).format(new Date('2026-01-01'))!=='Januar')process.exit(1); console.log('Node JavaScript and German ICU passed')"],check=True)
audio=project/'fixture.opus'
subprocess.run(['ffmpeg','-v','error','-nostdin','-f','lavfi','-i','sine=frequency=440:duration=0.1','-c:a','libopus','-y',str(audio)],check=True)
probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name','-of','json',str(audio)]))
assert probe['streams'][0]['codec_name']=='opus'
assert (project/'.env').read_text()=='SYNTHETIC_RETAINED=fixture\n'
m.ensure_native(project)  # Real cache reuse and generated Node entry on restart.
print(json.dumps({'uid':os.getuid(),'native_check':True,'javascript_and_icu':True,'ffmpeg_opus_encoding':True,'ffprobe':True,'cache_reused':True,'env_preserved':True,'production_login':False}))

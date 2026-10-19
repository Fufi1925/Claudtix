"""Real worker recovery: no Discord login, production variables or services."""
import pathlib,tempfile,shutil,subprocess,sys,os,time,signal,json,urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[1]

def test_bot_exit_137_does_not_restart_public_website_or_frontend():
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with tempfile.TemporaryDirectory(prefix='cloudtix-supervisor-test-') as directory:
     root=pathlib.Path(directory)
     for name in ('tools','bot','dashboard/standalone','bin'):(root/name).mkdir(parents=True)
     for name in ('service_supervisor.py','frontend.nginx.conf'):shutil.copyfile(ROOT/'tools'/name,root/'tools'/name)
     (root/'tools/aiven_deploy_backup.py').write_text("from pathlib import Path\nPath('backup-verified').write_text('yes')\n")
     (root/'bot/university_bot.py').write_text("from pathlib import Path\nimport os,time\np=Path('starts');n=int(p.read_text())+1 if p.exists() else 1;p.write_text(str(n))\nif n==1:os._exit(137)\ntime.sleep(60)\n")
     import socket
     listener=socket.socket();listener.bind(('127.0.0.1',0));port=listener.getsockname()[1];listener.close()
     for name in ('node','nginx'):
      code='import os,time\nfrom pathlib import Path\nPath('+repr(str(root/(name+'.pid')))+').write_text(str(os.getpid()))\n'
      if name=='node':code+='from http.server import HTTPServer,BaseHTTPRequestHandler\nclass Handler(BaseHTTPRequestHandler):\n def do_GET(self): self.send_response(200);self.end_headers();self.wfile.write(b"online")\n def log_message(self,*args):pass\nHTTPServer(("127.0.0.1",int(os.environ["PORT"])),Handler).serve_forever()\n'
      else:code+='time.sleep(60)\n'
      path=root/'bin'/name;path.write_text('#!'+sys.executable+'\n'+code);path.chmod(0o755)
     env={**os.environ,'PATH':str(root/'bin')+os.pathsep+os.environ['PATH'],'DASHBOARD_PORT':str(port)}
     with (root/'supervisor.log').open('w') as output:
      process=subprocess.Popen([sys.executable,str(root/'tools/service_supervisor.py')],env=env,stdout=output,stderr=subprocess.STDOUT)
      try:
       for attempt in range(60):
        if (root/'nginx.pid').exists() and (root/'node.pid').exists():break
        time.sleep(.1)
       before={name:(root/(name+'.pid')).read_text() for name in ('node','nginx')}
       responses=[]
       for attempt in range(100):
        try:
         with opener.open(f'http://127.0.0.1:{port}/',timeout=.2) as response:responses.append(response.status)
        except OSError:pass
        if (root/'bot/starts').exists() and int((root/'bot/starts').read_text())>=2:break
        time.sleep(.1)
       assert int((root/'bot/starts').read_text())==2,(root/'supervisor.log').read_text()
       assert (root/'backup-verified').read_text()=='yes'
       assert responses and set(responses)=={200}
       assert before=={name:(root/(name+'.pid')).read_text() for name in ('node','nginx')}
       result={'bot_restarted_after_137':True,'verified_backup_before_restart':True,'website_worker_unchanged':True,'frontend_worker_unchanged':True,'website_http_200_throughout':True}
       assert all(result.values())
      finally:
       process.terminate()
       try:process.wait(timeout=12)
       except subprocess.TimeoutExpired:process.kill();process.wait()
       for value in before.values():
        try:os.kill(int(value),0)
        except ProcessLookupError:pass
        else:raise AssertionError('Worker left running after shutdown')

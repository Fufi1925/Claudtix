"""Smoke-check an isolated built Next application; no login or external API."""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import socket
import subprocess
import time
import psutil

ROOT=Path(__file__).resolve().parents[2]


def main():
    p=argparse.ArgumentParser();p.add_argument('--project',type=Path,required=True);args=p.parse_args()
    project=args.project.resolve()
    if not str(project).startswith('/tmp/cloudtix-optimization-'):p.error('Only a disposable verification source copy is allowed')
    guard=project.parent/'guard/network.cjs'
    with socket.socket() as probe:probe.bind(('127.0.0.1',0));port=probe.getsockname()[1]
    env={'PATH':os.environ.get('PATH',os.defpath),'LANG':'C.UTF-8','NODE_ENV':'production','NEXT_TELEMETRY_DISABLED':'1','NEXTAUTH_SECRET':'offline-fixture-signing-key-not-production','NEXTAUTH_URL':f'http://127.0.0.1:{port}','NODE_OPTIONS':'--require='+str(guard)}
    output=ROOT/'analysis/railway_optimization';output.mkdir(parents=True,exist_ok=True)
    results={};started=time.perf_counter()
    with (output/'dashboard-start.log').open('w') as log:
        proc=subprocess.Popen(['node','node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',str(port)],cwd=project/'dashboard',env=env,stdout=log,stderr=log)
        def request(path,headers=None):
            client=http.client.HTTPConnection('127.0.0.1',port,timeout=10);client.request('GET',path,headers=headers or {});response=client.getresponse();body=response.read();client.close();return response,body
        try:
            deadline=time.monotonic()+20
            while True:
                try:
                    response,body=request('/api/health')
                    if response.status==200:break
                except OSError:pass
                if time.monotonic()>deadline:raise RuntimeError('Local dashboard start failed')
                time.sleep(.05)
            results['startup_seconds']=time.perf_counter()-started
            assert json.loads(body)['status']=='ok';results['health']=200
            response,_=request('/dashboard');assert response.status in (302,303,307,308);results['unauthenticated_dashboard_redirect']=response.status
            response,_=request('/api/bot/rp-assistant/1558791919444697191');assert response.status==401;results['unauthorized_rp_api']=401
            assets=json.loads((project/'dashboard/lib/brand-asset-manifest.json').read_text())
            results['assets']={}
            for filename,asset in assets.items():
                path=f"/brand-assets/{asset['hash']}/{asset['slug']}"
                response,body=request(path);assert response.status==200,(path,response.status)
                assert hashlib.sha256(body).hexdigest()[:16]==asset['hash']
                assert 'immutable' in response.getheader('Cache-Control','')
                etag=response.getheader('ETag');again,_=request(path,{'If-None-Match':etag});assert again.status==304
                results['assets'][asset['slug']]={'status':200,'bytes':len(body),'cache_control':response.getheader('Cache-Control'),'conditional_status':304}
            results['node_rss_bytes_after_smoke']=psutil.Process(proc.pid).memory_info().rss
            results['boundary']='local full Next start, static assets, auth rejection; no Discord/OAuth login or authenticated UI E2E; RSS is one local sample, not production total'
        finally:
            proc.terminate()
            try:proc.wait(10)
            except subprocess.TimeoutExpired:proc.kill();proc.wait(5)
    (output/'dashboard-start.json').write_text(json.dumps(results,indent=2)+'\n');print(json.dumps(results))

if __name__=='__main__':main()

"""Exercise the actual nginx config against Unix-only synthetic HTTP mocks."""
import argparse
import gzip
import http.client
from http.server import BaseHTTPRequestHandler
import json
import os
from pathlib import Path
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
import time

ROOT=Path(__file__).resolve().parents[2]
DOCKER=['docker','--host=unix:///var/run/docker.sock']


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image',default='nginx:alpine')
    parser.add_argument('--output',type=Path,default=ROOT/'analysis/railway_optimization/nginx.json')
    args=parser.parse_args()
    environment=dict(os.environ)
    for key in ('DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH'):environment.pop(key,None)
    sys.path.insert(0,str(ROOT/'tools/cost_analysis'))
    from lab import fixtures
    results={};body=fixtures()['overview']
    with tempfile.TemporaryDirectory(prefix='cloudtix-nginx-fixture-') as directory:
        root=Path(directory);root.chmod(0o777)
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*args):pass
            def do_GET(self):
                payload=b'GIF89a'+b'x'*10000 if self.path=='/asset.gif' else b'{"ok":true}' if self.path=='/tiny' else body
                self.send_response(200);self.send_header('Content-Type','image/gif' if self.path=='/asset.gif' else 'application/json')
                self.send_header('Content-Length',str(len(payload)));self.send_header('Cache-Control','private, no-store');self.end_headers();self.wfile.write(payload)
        class Server(socketserver.ThreadingMixIn,socketserver.UnixStreamServer):daemon_threads=True
        server=Server(str(root/'mock.sock'),Handler);(root/'mock.sock').chmod(0o777)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        config=(ROOT/'tools/frontend.nginx.conf').read_text().replace('__PUBLIC_PORT__','18080').replace('__BOT_API_PORT__','8081').replace('__DASHBOARD_PORT__','3000')
        config=config.replace('listen 18080;','listen unix:/lab/edge.sock;').replace('proxy_pass http://127.0.0.1:8081;','proxy_pass http://unix:/lab/mock.sock:;').replace('proxy_pass http://127.0.0.1:3000;','proxy_pass http://unix:/lab/mock.sock:;')
        (root/'nginx.conf').write_text(config)
        name='cloudtix-cost-nginx-'+str(os.getpid())
        command=DOCKER+['run','-d','--name',name,'--network','none','--user',str(os.getuid())+':'+str(os.getgid()),'--memory','64m','--cpus','1','--tmpfs','/var/cache/nginx:rw,mode=1777,size=8m','--tmpfs','/var/lib/nginx:rw,mode=1777,size=8m','--mount','type=bind,src='+directory+',dst=/lab','--entrypoint','nginx',args.image,'-c','/lab/nginx.conf','-g','daemon off;']
        subprocess.run(command,env=environment,check=True,capture_output=True,timeout=20)
        try:
            deadline=time.monotonic()+10
            while not (root/'edge.sock').exists():
                if time.monotonic()>deadline:
                    log=subprocess.run(DOCKER+['logs',name],env=environment,capture_output=True,text=True,timeout=5)
                    raise RuntimeError('Local nginx did not start: '+log.stderr[-3000:])
                time.sleep(.02)
            class CountingSocket(socket.socket):
                def __init__(self):super().__init__(socket.AF_UNIX,socket.SOCK_STREAM);self.in_bytes=self.out_bytes=0
                def recv_into(self,*args,**kwargs):
                    count=super().recv_into(*args,**kwargs);self.in_bytes+=count;return count
                def sendall(self,data,*args,**kwargs):self.out_bytes+=len(data);return super().sendall(data,*args,**kwargs)
            class Connection(http.client.HTTPConnection):
                def connect(self):
                    self.transport=CountingSocket();self.transport.settimeout(5);self.transport.connect(str(root/'edge.sock'));self.sock=self.transport
            for mode in ('identity','gzip'):
                received=sent=payload_bytes=0;started=time.perf_counter()
                for _ in range(60):
                    client=Connection('localhost');client.request('GET','/api/v1/fixture',headers={'Accept-Encoding':mode,'Connection':'close'})
                    response=client.getresponse();payload=response.read();payload_bytes+=len(payload)
                    assert (gzip.decompress(payload) if mode=='gzip' else payload)==body
                    received+=client.transport.in_bytes;sent+=client.transport.out_bytes;client.close()
                results[mode]={'requests':60,'response_wire_bytes':received,'request_wire_bytes':sent,'body_bytes':payload_bytes,'wall_seconds':time.perf_counter()-started}
            for path in ('/asset.gif','/tiny'):
                client=Connection('localhost');client.request('GET',path,headers={'Accept-Encoding':'gzip'});response=client.getresponse();response.read()
                assert response.getheader('Content-Encoding') is None;client.close()
            results.update(small_json_and_gif_not_compressed=True,boundary='real nginx; Unix socket HTTP bytes including headers/chunks; isolated network-none container; no TCP/IP/TLS',uncompressed_body_bytes=len(body))
        finally:
            subprocess.run(DOCKER+['stop','-t','2',name],env=environment,capture_output=True,timeout=10)
            subprocess.run(DOCKER+['rm',name],env=environment,capture_output=True,timeout=10)
            server.shutdown();server.server_close();thread.join(2)
    output=args.output;output.parent.mkdir(parents=True,exist_ok=True);results['image']=args.image;output.write_text(json.dumps(results,indent=2)+'\n');print(json.dumps(results))

if __name__=='__main__':main()

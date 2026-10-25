"""Strictly loopback-only calibration; never starts CloudTIX or loads .env."""
import argparse
from collections import Counter
from contextlib import contextmanager,nullcontext
import ctypes.util
import gzip
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import ipaddress
import json
import os
import platform
from pathlib import Path
import random
import resource
import socket
import sqlite3
import struct
import subprocess
import sys
import threading
import time
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
BLOCKED=0

def guard(event,args):
 global BLOCKED
 if event in ('socket.connect','socket.sendto'):
  address=args[1] if event=='socket.connect' else args[-1]
  if isinstance(address,tuple):
   try:allowed=ipaddress.ip_address(address[0]).is_loopback
   except ValueError:allowed=False
   if not allowed:BLOCKED+=1;raise RuntimeError('Non-loopback networking is forbidden in this laboratory')
 elif event=='socket.getaddrinfo':
  try:allowed=ipaddress.ip_address(args[0]).is_loopback
  except ValueError:allowed=False
  if not allowed:BLOCKED+=1;raise RuntimeError('External DNS is forbidden in this laboratory')

sys.addaudithook(guard)


def resident():
 return int(Path('/proc/self/statm').read_text().split()[1])*os.sysconf('SC_PAGE_SIZE')

@contextmanager
def measured(result):
 start=time.perf_counter();cpu=time.process_time();before=resident()
 try:yield
 finally:result.update(wall_seconds=time.perf_counter()-start,cpu_seconds=time.process_time()-cpu,rss_before_bytes=before,rss_after_bytes=resident(),process_peak_rss_bytes=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss*1024)


def fixtures():
 rng=random.Random(46)
 def text(n):return ' '.join(hashlib.sha256(str(rng.random()).encode()).hexdigest()[:12] for _ in range(n))
 members=[{'user_id':f'synthetic-{i}','name':f'Fixture member {i}','reason':text(8),'roblox_name':f'Example_{i}','started_at':1700000000,'ends_at':1700003600,'state':'active'} for i in range(25)]
 return {'overview':json.dumps({'settings':{'enabled':True,'sources':[{'channel_id':f'fixture-channel-{i}','kind':'logs'} for i in range(10)]},'entries':members,'total':25,'roles':[{'id':f'fixture-role-{i}','name':text(2)} for i in range(20)]},ensure_ascii=False,separators=(',',':')).encode(),
 'small':json.dumps({'allowed':True,'status':'fixture','count':25,'changed_at':1700000000},separators=(',',':')).encode(),
 'status_report':json.dumps({'servers':130,'users':65000,'shards':1,'actions':1000,'discord_latency_ms':50.0,'cpu_threads':4,'memory_mb':135.0,'uptime_seconds':86400,'accounts':500,'panel_actions':1000,'captured_at':1700000000},separators=(',',':')).encode(),
 'large_roster':json.dumps({'users':[members[i%25]|{'user_id':f'synthetic-{i}','note':text(8)} for i in range(500)]},separators=(',',':')).encode(),
 'discord_get':json.dumps({'id':'fixture-panel','components':[{'type':17,'components':[{'type':10,'content':text(60)}]}]},separators=(',',':')).encode(),
 'discord_edit':json.dumps({'components':[{'type':17,'components':[{'type':10,'content':text(60)}]}]},separators=(',',':')).encode(),
 'ai':json.dumps({'messages':[{'role':'system','content':'Only answer from the synthetic fixtures.'},{'role':'user','content':text(1300)}]},separators=(',',':')).encode()}


class Capture:
 """Measure SQL + adapted parameter payload, not pretend TLS/PG wire bytes."""
 def __init__(self):self.out=0;self.queries=0;self.page_payload=0;self.pages=0;self.revision=0
 def pipeline(self):return nullcontext()
 def cursor(self):return nullcontext(self)
 def execute(self,sql,parameters=()):
  self.queries+=1;self.out+=len(sql.encode())
  for value in parameters:
   self.out+=len(value) if isinstance(value,(bytes,bytearray,memoryview)) else len(str(value).encode())
  if 'RETURNING revision' in sql:self.revision+=1
  return self
 def executemany(self,sql,rows):
  for row in rows:
   self.pages+=1;self.page_payload+=len(row[-1]);self.execute(sql,row)
 def fetchone(self):return (self.revision,)


def sqlite_benchmark(events,batch):
 sys.path.insert(0,str(ROOT/'bot'))
 from database import store
 db=sqlite3.connect(':memory:');rng=random.Random(71)
 db.executescript('CREATE TABLE seed(value BLOB); CREATE TABLE event(id INTEGER PRIMARY KEY,guild_id INTEGER,user_id INTEGER,at REAL,content TEXT); CREATE INDEX event_user ON event(user_id,at);')
 db.execute('INSERT INTO seed VALUES(?)',(rng.randbytes(256*1024),));db.commit()
 old=db.serialize();capture=Capture();full_images=0;metrics={'events':events,'batch':batch,'seed_bytes':len(old),'measurement':'actual SQLite serialization and production store.write_image; captured SQL/parameter payload excludes TLS and PostgreSQL framing'}
 with measured(metrics),patch.object(store,'scope',return_value='f'*64):
  for index in range(events):
   content=json.dumps({'kind':'synthetic-game-action','value':hashlib.sha256(str(index).encode()).hexdigest(),'fields':[str(index),str(index%7)]})
   db.execute('INSERT INTO event(guild_id,user_id,at,content) VALUES(?,?,?,?)',(index%10,index%100,1700000000+index,content))
   if (index+1)%batch==0 or index==events-1:
    db.commit();new=db.serialize();full_images+=len(new);store.write_image(capture,'fixture.db',new,previous=old);old=new
  count=db.execute('SELECT count(*) FROM event').fetchone()[0]
 assert count==events
 metrics.update(sql_statements=capture.queries,sql_and_parameter_bytes=capture.out,changed_pages=capture.pages,page_payload_bytes=capture.page_payload,final_image_bytes=len(old),full_image_per_commit_counterfactual_bytes=full_images,retained_events=count)
 db.close();return metrics


def routing_calibration():
 sys.path.insert(0,str(ROOT/'bot'))
 from database import store
 db=sqlite3.connect(':memory:');db.execute('CREATE TABLE custom_bots(guild_id TEXT,active_bot_id TEXT,lease_until REAL,runtime_id TEXT)')
 db.executemany('INSERT INTO custom_bots VALUES(?,?,?,?)',[(f'fixture-{i}','main',1700000000,'fixture') for i in range(100)]);db.commit();payload=db.serialize();db.close()
 class Reader(Capture):
  def connection(self):return nullcontext(self)
  def execute(self,sql,parameters=()):
   super().execute(sql,parameters);self.sql=sql;return self
  def fetchone(self):
   if 'SELECT version' in self.sql:return (1,)
   return (hashlib.sha256(payload).hexdigest(),len(payload))
  def fetchall(self):return [(i//4096,payload[i:i+4096]) for i in range(0,len(payload),4096)]
 # Pipeline cursors must remember their individual response, like psycopg.
 class Response:
  def __init__(self,sql):self.sql=sql
  def fetchone(self):return (1,) if 'SELECT version' in self.sql else (hashlib.sha256(payload).hexdigest(),len(payload))
  def fetchall(self):return [(i//4096,payload[i:i+4096]) for i in range(0,len(payload),4096)]
 reader=Reader();original=reader.execute
 def execute(sql,parameters=()):original(sql,parameters);return Response(sql)
 reader.execute=execute
 with patch.object(store,'routing_pool',return_value=reader),patch.object(store,'scope',return_value='f'*64):
  observed=store.routing_image('db/fixture-routing.db')
 assert observed==payload
 return {'sql_statements':reader.queries,'request_sql_and_parameter_bytes':reader.out,'decoded_response_payload_bytes':len(payload),'measurement':'actual store.routing_image with local recording pool; ingress image is NOT Railway egress'}


def runtime_read_calibration():
 import tempfile
 sys.path.insert(0,str(ROOT/'bot'))
 from database import store,runtime
 source=sqlite3.connect(':memory:');source.execute('CREATE TABLE fixture(id INTEGER)');source.execute('INSERT INTO fixture VALUES(1)');source.commit();payload=source.serialize();source.close()
 digest=hashlib.sha256(payload).hexdigest()
 class Response:
  def __init__(self,sql):self.sql=sql
  def fetchone(self):
   if 'SELECT version' in self.sql:return (1,)
   if 'SELECT revision' in self.sql:return (1,digest,len(payload))
   return (digest,len(payload))
  def fetchall(self):return [(i//4096,payload[i:i+4096]) for i in range(0,len(payload),4096)]
 class Reader(Capture):
  def getconn(self,**kwargs):return self
  def putconn(self,db):pass
  def __enter__(self):return self
  def __exit__(self,kind,value,traceback):
   self.rollback() if kind else self.commit()
  def execute(self,sql,parameters=()):super().execute(sql,parameters);return Response(sql)
  def commit(self):self.execute('COMMIT')
  def rollback(self):self.execute('ROLLBACK')
 reader=Reader();result={}
 with tempfile.TemporaryDirectory() as directory,patch.object(store,'pool',return_value=reader),patch.object(store,'scope',return_value='e'*64),patch.object(runtime,'materialize_database'):
  conn=runtime.Connection('fixture.db',Path(directory)/'cache.db')
  try:
   for name in ('cold','warm'):
    old_bytes,old_queries=reader.out,reader.queries
    assert conn.execute('SELECT count(*) FROM fixture').fetchone()[0]==1
    result[name]={'request_sql_and_parameter_bytes':reader.out-old_bytes,'pg_statements':reader.queries-old_queries}
  finally:conn.close()
 result['meaning']='actual runtime.Connection for one SELECT; application SQL+parameter lengths exclude PG framing/TLS; warm metadata remains authoritative'
 return result


class CountingIO:
 def __init__(self,stream,handler,direction):self.stream=stream;self.handler=handler;self.direction=direction
 def write(self,data):self.handler.sent+=len(data);return self.stream.write(data)
 def read(self,*args):data=self.stream.read(*args);self.handler.received+=len(data);return data
 def readline(self,*args):data=self.stream.readline(*args);self.handler.received+=len(data);return data
 def __getattr__(self,name):return getattr(self.stream,name)


def http_benchmark(data):
 rows=[];connections=set();lock=threading.Lock()
 class Handler(BaseHTTPRequestHandler):
  protocol_version='HTTP/1.1'
  def log_message(self,*args):pass
  def setup(self):
   super().setup();self.connection.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
   self.sent=self.received=0
   self.rfile=CountingIO(self.rfile,self,'in');self.wfile=CountingIO(self.wfile,self,'out')
  def handle_one_request(self):
   self.sent=self.received=0
   super().handle_one_request()
   if self.sent:
    with lock:rows.append({'path':self.path,'request_bytes':self.received,'response_bytes':self.sent});connections.add(self.client_address)
  def do_GET(self):self.respond()
  def do_POST(self):self.respond()
  def respond(self):
   self.rfile.read(int(self.headers.get('Content-Length','0')))
   name=self.path.split('?')[0].strip('/')
   raw=data.get(name,data['small']);code=503 if name=='transient' and float(self.headers.get('X-Virtual-Time','0'))<60 else 200
   if 'If-None-Match' in self.headers:raw=b'';code=304
   if self.headers.get('Accept-Encoding')=='gzip' and raw:raw=gzip.compress(raw,mtime=0)
   self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.send_header('ETag','"fixture"')
   if self.headers.get('Accept-Encoding')=='gzip' and raw:self.send_header('Content-Encoding','gzip')
   self.end_headers();self.wfile.write(raw);self.wfile.flush()
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);server.daemon_threads=True
 thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();port=server.server_port
 results={}
 try:
  for variant,compress,reuse,conditional in [('baseline',False,False,False),('connection_reuse',False,True,False),('gzip',True,True,False),('conditional_304',False,True,True)]:
   start=len(rows);before=len(connections);metrics={};client=None
   with measured(metrics):
    for index in range(60):
     if client is None:client=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
     headers={'Accept-Encoding':'gzip' if compress else 'identity'}
     if not reuse:headers['Connection']='close'
     if conditional and index%3:headers['If-None-Match']='"fixture"'
     client.request('GET','/overview',headers=headers);response=client.getresponse();response.read()
     if not reuse:client.close();client=None
    if client:client.close()
   for _ in range(1000):
    if len(rows)>=start+60:break
    time.sleep(.001)
   selected=rows[start:start+60];assert len(selected)==60
   metrics.update(requests=60,request_bytes=sum(r['request_bytes'] for r in selected),response_bytes=sum(r['response_bytes'] for r in selected),tcp_connections=len(connections)-before)
   results[variant]=metrics
  # Real concurrent loopback users, in addition to the virtual-day model.
  from concurrent.futures import ThreadPoolExecutor
  start=len(rows);before=len(connections);metrics={}
  def actor(_):
   client=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
   try:
    for _ in range(12):
     client.request('GET','/overview',headers={'Accept-Encoding':'identity'});client.getresponse().read()
   finally:client.close()
  with measured(metrics),ThreadPoolExecutor(max_workers=5) as executor:list(executor.map(actor,range(5)))
  for _ in range(1000):
   if len(rows)>=start+60:break
   time.sleep(.001)
  selected=rows[start:start+60];assert len(selected)==60
  metrics.update(requests=60,request_bytes=sum(r['request_bytes'] for r in selected),response_bytes=sum(r['response_bytes'] for r in selected),tcp_connections=len(connections)-before)
  results['concurrent_5']=metrics
  failures={}
  for mode in ('fixed_250ms','exponential_backoff'):
   start=len(rows);virtual=0.;attempt=0;client=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
   while True:
    client.request('GET','/transient',headers={'X-Virtual-Time':str(virtual)})
    response=client.getresponse();response.read();attempt+=1
    if response.status==200:break
    virtual+=.25 if mode=='fixed_250ms' else min(30,2**(attempt-1))
    assert attempt<1000
   client.close()
   for _ in range(1000):
    if len(rows)>=start+attempt:break
    time.sleep(.001)
   selected=rows[start:start+attempt]
   failures[mode]={'attempts':attempt,'failed_attempts':attempt-1,'virtual_recovery_second':virtual,'request_bytes':sum(r['request_bytes'] for r in selected),'response_bytes':sum(r['response_bytes'] for r in selected)}
  units={}
  for name in data:
   start=len(rows);client=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
   client.request('POST' if name=='ai' else 'GET','/'+name,body=data[name] if name=='ai' else None,headers={'Accept-Encoding':'identity','Connection':'close'})
   response=client.getresponse();response.read();client.close()
   for _ in range(1000):
    if len(rows)>start:break
    time.sleep(.001)
   units[name]=rows[start]|{'body_bytes':len(data[name]),'gzip_body_bytes':len(gzip.compress(data[name],mtime=0))}
  return {'benchmark':results,'failure_benchmark':failures,'units':units,'measurement':'actual loopback HTTP/1.1 bytes including HTTP headers; excludes IP/TCP/TLS. Connection-reuse HTTP bytes change little; TLS handshake savings are modeled separately.'}
 finally:server.shutdown();server.server_close();thread.join(2)


def frame(payload,masked=False):
 key=b'abcd' if masked else b'';length=len(payload)
 prefix=bytes([0x81, (0x80 if masked else 0)|min(length,126)])
 if length>=126:prefix=bytes([0x81,(0x80 if masked else 0)|126])+struct.pack('!H',length)
 return prefix+key+bytes(v^key[i%4] for i,v in enumerate(payload)) if masked else prefix+payload


def websocket_benchmark(events):
 """Real local WebSocket frame exchange; no Discord handshake/authentication."""
 import socketserver
 payload=json.dumps({'op':0,'t':'MESSAGE_CREATE','d':{'guild_id':'fixture','content':'Synthetic event','sequence':1}},separators=(',',':')).encode()
 heartbeat=json.dumps({'op':1,'d':1},separators=(',',':')).encode();ack=b'{"op":11}'
 def read_frame(stream):
  head=stream.read(2);assert len(head)==2;length=head[1]&127
  if length==126:length=struct.unpack('!H',stream.read(2))[0]
  key=stream.read(4) if head[1]&128 else b'';body=stream.read(length)
  return bytes(v^key[i%4] for i,v in enumerate(body)) if key else body
 class Handler(socketserver.StreamRequestHandler):
  def handle(self):
   request=self.rfile.readline()
   while self.rfile.readline()!=b'\r\n':pass
   self.wfile.write(b'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+__import__('base64').b64encode(hashlib.sha1(b'dGhlIHNhbXBsZSBub25jZQ==258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest())+b'\r\n\r\n')
   for _ in range(events):self.wfile.write(frame(payload))
   assert read_frame(self.rfile)==heartbeat
   self.wfile.write(frame(ack))
 server=socketserver.TCPServer(('127.0.0.1',0),Handler);thread=threading.Thread(target=server.handle_request);thread.start()
 metrics={}
 try:
  with measured(metrics),socket.create_connection(server.server_address,timeout=5) as client:
   stream=client.makefile('rb');request=b'GET /gateway HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n';client.sendall(request)
   header=0
   while (line:=stream.readline())!=b'\r\n':header+=len(line)
   header+=2
   for _ in range(events):assert read_frame(stream)==payload
   client.sendall(frame(heartbeat,True));assert read_frame(stream)==ack;stream.close()
  metrics.update(events=events,outgoing_bytes=len(request)+len(frame(heartbeat,True)),incoming_bytes=header+events*len(frame(payload))+len(frame(ack)),heartbeat_out_bytes=len(frame(heartbeat,True)),event_frame_in_bytes=len(frame(payload)),presence_frame_out_bytes=len(frame(b'{"op":3,"d":{"status":"online","activities":[{"name":"Synthetic fixture"}]}}',True)),measurement='actual local WebSocket frames; TLS and Discord negotiated compression absent')
  return metrics
 finally:server.server_close();thread.join(2)


def audio_benchmark():
 import discord
 import discord.opus
 discord.opus.load_opus(ctypes.util.find_library('opus'))
 seconds=30;source=ROOT/'bot/assets/audio/support-waiting.mp3'
 before=resource.getrusage(resource.RUSAGE_CHILDREN)
 pcm=subprocess.check_output(['ffmpeg','-v','error','-nostdin','-protocol_whitelist','file,pipe','-stream_loop','-1','-i',str(source),'-t',str(seconds),'-f','s16le','-ar','48000','-ac','2','pipe:1'],timeout=30)
 after=resource.getrusage(resource.RUSAGE_CHILDREN)
 result={'seconds':seconds,'pcm_bytes':len(pcm),'ffmpeg_child_cpu_seconds':after.ru_utime+after.ru_stime-before.ru_utime-before.ru_stime,'variants':{},'source':'tracked public waiting-room audio only; no user recordings'}
 for bitrate in (128,96,64):
  encoder=discord.opus.Encoder(bitrate=bitrate);metrics={};lengths=[]
  with measured(metrics):
   for offset in range(0,len(pcm)-3839,3840):lengths.append(len(encoder.encode(pcm[offset:offset+3840],960)))
  metrics.update(packets=len(lengths),encoded_opus_bytes=sum(lengths),encoded_bytes_per_second=sum(lengths)/seconds,assumed_transport_overhead_per_packet=60,projected_ip_bytes_per_second=(sum(lengths)+len(lengths)*60)/seconds)
  result['variants'][str(bitrate)]=metrics
 return result


def main():
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);args=p.parse_args()
 summary={};start_cpu=time.process_time();start=time.perf_counter()
 try:socket.create_connection(('203.0.113.1',443),timeout=.01)
 except RuntimeError:pass
 else:raise AssertionError('External-network guard failed')
 data=fixtures();summary['sqlite']=[sqlite_benchmark(n,b) for n in (10,100,1000) for b in (1,10)]
 summary['routing']=routing_calibration();summary['storage_read']=runtime_read_calibration();summary['http']=http_benchmark(data)
 summary['websocket']=[websocket_benchmark(n) for n in (10,100,1000)]
 summary['audio']=audio_benchmark()
 summary['safety']={'external_targets_blocked':BLOCKED,'live_discord_clients':0,'production_data_reads':0,'environment':'must be launched by run.py with an allowlisted subprocess environment','guard':'Python socket audit blocks non-loopback connect/sendto and external DNS; ffmpeg is restricted to file,pipe'}
 summary['resources']={'wall_seconds':time.perf_counter()-start,'cpu_seconds':time.process_time()-start_cpu,'process_peak_rss_bytes':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss*1024,'meaning':'accelerated laboratory process, NOT full production bot+Next RSS/CPU'}
 from importlib.metadata import version
 summary['versions']={'python':platform.python_version(),'system':platform.system(),'architecture':platform.machine(),'discord.py':version('discord.py'),'psycopg':version('psycopg'),'libopus':ctypes.util.find_library('opus'),'ffmpeg':subprocess.check_output(['ffmpeg','-version'],text=True).splitlines()[0]}
 args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(summary,indent=2)+'\n')
 print(json.dumps({'output':str(args.output),'resources':summary['resources'],'external_attempts_blocked':BLOCKED}))

if __name__=='__main__':main()

"""Real isolated Alpine probe; mount synthetic /fixture and set PYTHONPATH to hosting/wispbyte.

Requires the four official pinned release artifacts in /fixture/project/.lavalink-runtime.
Does not log in to Discord, contact a guild or use production secrets.
"""
from pathlib import Path
import json,os,socket,urllib.error,urllib.request
from local_lavalink import managed,health
project=Path('/fixture/project')
env={'CLOUDTIX_LOCAL_LAVALINK':'true'}
with managed(project,env):
    if env.get('CLOUDTIX_LOCAL_LAVALINK_STATUS')!='ready':
        raise AssertionError('real Alpine Lavalink did not become ready; inspect fixture console log')
    port=int(env['LAVALINK_HOST'].rsplit(':',1)[1]);password=env['LAVALINK_PASSWORD']
    info=health(port,password)
    assert 'youtube' in info['sourceManagers'],info['sourceManagers']
    assert 'soundcloud' in info['sourceManagers'],info['sourceManagers']
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:opener.open(f'http://127.0.0.1:{port}/v4/info',timeout=2)
    except urllib.error.HTTPError as e:assert e.code==401
    else:raise AssertionError('authentication must be required')
    with socket.create_connection(('127.0.0.1',port),timeout=5) as ws:
        ws.sendall((f'GET /v4/websocket HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nAuthorization: {password}\r\nUser-Id: 123456789012345678\r\nClient-Name: CloudTIX-Integration/1.0\r\n\r\n').encode())
        response=b''
        while b'\r\n\r\n' not in response:response+=ws.recv(4096)
        assert b'101' in response.split(b'\r\n',1)[0]
        if b'"ready"' not in response:response+=ws.recv(4096)
        assert b'"ready"' in response
    listening=[line.split()[1] for table in ('tcp','tcp6') for line in Path('/proc/net/'+table).read_text().splitlines()[1:] if line.split()[3]=='0A' and int(line.split()[1].split(':')[1],16)==port]
    assert len(listening)==1 and listening[0].split(':')[0] in ('0100007F','0000000000000000FFFF00000100007F'),listening
    report={'real_alpine_start':True,'version':info['version']['semver'],'plugins':[p['name'] for p in info.get('plugins',[])],'sources':info['sourceManagers'],'authentication_required':True,'real_websocket_ready':True,'loopback_only':True,'spotify_requires_separate_credentials':True}
try:health(port,password)
except OSError:report['process_stopped_with_bot']=True
else:raise AssertionError('Lavalink process survived its context')
Path('/fixture/result.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))

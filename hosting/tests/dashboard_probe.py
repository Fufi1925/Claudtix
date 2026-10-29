"""Build dashboard/ alone and exercise real Next BFF over local verified TLS.

No Vercel account, real OAuth credentials, Discord login or production API.
The mock backend accepts only the synthetic server key. DNS/network access in
the Next build/runtime is restricted to loopback and a mapped test hostname.
"""
from __future__ import annotations
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import hmac
import base64
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import time
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
OWNER = "111111111111111111"
OWNERS = [str(int(OWNER)+index) for index in range(40)]
KEY = "synthetic-backend-key-at-least-40-characters"
SECRET = "Synthetic-nextauth-G7p2V9c4J0m6Q1x8L3s5RzAa"
ACTOR = "Synthetic-actor-Y1b8R3w4D5k6V7m2P9x0ZsCd"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "analysis/free_hosting/dashboard.json")
    parser.add_argument("--keep", action="store_true")
    parser.add_argument("--use-checkout-build", action="store_true", help="Reuse an already completed local build in the isolated fixture; never deploy")
    parser.add_argument("--project", type=Path, help="Reuse only a retained cloudtix-free-dashboard-* fixture, never a real checkout")
    args = parser.parse_args(); output = args.output.resolve(); output.parent.mkdir(parents=True, exist_ok=True)
    if args.project:
        project = args.project.resolve(); work = project.parent
        if project.name != "dashboard" or not str(work).startswith(("/workspace/scratch/cloudtix-free-dashboard-", "/tmp/cloudtix-free-dashboard-")):
            parser.error("Only a retained isolated fixture can be reused")
    else:
        work = Path(tempfile.mkdtemp(prefix="cloudtix-free-dashboard-", dir="/workspace/scratch"))
        project = work / "dashboard"; project.mkdir()
    files = subprocess.check_output(["git", "ls-files", "-z", "dashboard"], cwd=ROOT, text=True).split("\0")
    for name in files:
        if not name: continue
        source = ROOT / name
        if source.is_symlink() or not source.is_file() or source.name.startswith(".env"): continue
        target = work / name; target.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(source, target)
    # Reuse installed dependency bytes in a local node_modules directory;
    # there are no imports to another source directory or Python package.
    if not (project / "node_modules").exists():
        if args.use_checkout_build:
            (project / "node_modules").symlink_to(ROOT / "dashboard/node_modules", target_is_directory=True)
        else:
            shutil.copytree(ROOT / "dashboard/node_modules", project / "node_modules", symlinks=True)
    if args.use_checkout_build:
        (project / ".next").symlink_to(ROOT / "dashboard/.next", target_is_directory=True)
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", str(work / "server.key"), "-out", str(work / "server.crt"), "-days", "2", "-subj", "/CN=backend.example.test", "-addext", "subjectAltName=DNS:backend.example.test"], check=True, capture_output=True)
    counter = {"requests":0, "request_bytes":0, "response_bytes":0, "bad_auth":0, "mode":"ok", "public_previews":0}
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_): pass
        def actor_claim(self, body=b""):
            token = self.headers.get("X-Cloudtix-Actor", "")
            payload, supplied = token.split(".")
            expected = base64.urlsafe_b64encode(hmac.new(ACTOR.encode(), b"cloudtix:actor:v1."+payload.encode(), hashlib.sha256).digest()).decode().rstrip("=")
            assert hmac.compare_digest(supplied, expected), "Missing or forged internal actor"
            value = json.loads(base64.urlsafe_b64decode(payload+"="*(-len(payload)%4)))
            assert value['method'] == self.command and value['path'] == urlsplit(self.path).path
            assert value['query'] == urlsplit(self.path).query and value['exp'] >= time.time()
            assert value['body'] == hashlib.sha256(body).hexdigest()
            return value
        def do_POST(self):
            body = self.rfile.read(int(self.headers.get('Content-Length','0')))
            claim = self.actor_claim(body)
            assert self.path == '/api/v1/firewall/check' and claim['service'] == 'oauth'
            self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers()
            self.wfile.write(b'{"allowed":true}')
        def do_GET(self):
            counter["requests"] += 1
            counter["request_bytes"] += len(self.requestline.encode()) + len(str(self.headers).encode())
            if self.path.startswith('/louckup/'):
                assert self.headers.get('Cookie') == 'session=synthetic-louckup'
                assert self.headers.get('Authorization') is None
                self.send_response(302);self.send_header('Location','/louckup/')
                self.send_header('Set-Cookie','session=synthetic-louckup; Secure; HttpOnly; Path=/louckup')
                self.end_headers();return
            if self.path == '/health':
                self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers()
                self.wfile.write(b'{"bot_ready":true}');return
            if self.headers.get("Authorization") != "Bearer " + KEY:
                counter["bad_auth"] += 1; self.send_response(401); self.end_headers(); return
            if self.path == '/api/v1/bot/premium-preview':
                counter['public_previews'] += 1
                time.sleep(.15)  # measurable backend delay, fixture only
                data = {'guilds':130,'users':6500,'command_uses':900,'application_id':OWNER,'emojis':{}}
            elif "session-valid" in self.path: data = {"valid":True, "revoked_before_ms":0}
            elif "/access/check/" in self.path: data = {"banned":False, "reason":""}
            elif "/team/me/" in self.path: data = {"is_owner":any(self.path.endswith(user) for user in OWNERS), "permissions":[], "roles":[], "accessible_guilds":[], "highest_rank":0, "can_manage_owners":False}
            elif "oauth-policy" in self.path: data = {"scopes":["identify","guilds"]}
            elif urlsplit(self.path).path == '/api/v1/guilds/': data = [{'id':'200000000000000000','name':'Synthetic guild'}]
            elif "/rp-assistant/" in self.path:
                if counter["mode"] == "offline": self.send_response(503); self.end_headers(); return
                claim = self.actor_claim()
                actor = self.headers.get("x-firewall-actor")
                assert actor in OWNERS and claim['actor'] == actor and claim['owner'] is True
                data = {"settings":{"enabled":True},"entries":[],"synthetic":"x"*5000,"actor":actor}
            else: data = {}
            body = json.dumps(data).encode()
            compress = "gzip" in self.headers.get("Accept-Encoding", "") and len(body) > 1024
            if compress: body = gzip.compress(body)
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Cache-Control", "no-store")
            if compress: self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
            counter["response_bytes"] += len(body)
    class ConcurrentBackend(ThreadingHTTPServer):
        request_queue_size = 128
    backend = ConcurrentBackend(("127.0.0.1", 0), Handler)
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); tls.load_cert_chain(work / "server.crt", work / "server.key")
    backend.socket = tls.wrap_socket(backend.socket, server_side=True)
    thread = threading.Thread(target=backend.serve_forever, daemon=True); thread.start()
    guard = work / "network.cjs"
    guard.write_text('''const dns=require('node:dns'),net=require('node:net');
const lookup=dns.lookup;
dns.lookup=function(host,...args){
 if(host==='backend.example.test')return lookup.call(this,'127.0.0.1',...args);
 if(!['localhost','127.0.0.1','::1'].includes(host)){const cb=args.at(-1);queueMicrotask(()=>cb(new Error('External DNS forbidden in fixture')));return;}
 return lookup.call(this,host,...args);
};
const connect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){const options=net._normalizeArgs(args)[0];
 if(!options.path&&!['localhost','127.0.0.1','::1','backend.example.test'].includes(options.host||'localhost'))throw new Error('External connection forbidden in fixture');
 return connect.apply(this,args);
};
''')
    with socket.socket() as probe: probe.bind(("127.0.0.1",0)); frontend_port = probe.getsockname()[1]
    env = {"PATH":os.environ.get("PATH",os.defpath), "LANG":"C.UTF-8", "NODE_ENV":"production", "NEXT_TELEMETRY_DISABLED":"1", "NODE_OPTIONS":f"--max-old-space-size=1536 --require={guard}",
           "BACKEND_TLS_CA_CERT":(work / "server.crt").read_text(), "VERCEL":"1", "VERCEL_GIT_COMMIT_REF":"kostenlos", "CLOUDTIX_VERCEL_ACTIVATED":"1", "NEXTAUTH_URL":"https://frontend.example.test", "NEXTAUTH_SECRET":SECRET, "INTERNAL_ACTOR_SECRET":ACTOR, "VERIFICATION_OAUTH_SECRET":"Synthetic-verify-F4w1G9j8X5p7R0q2D3c6LbZa",
           "API_BASE_URL":f"https://backend.example.test:{backend.server_port}/api/v1", "DASHBOARD_API_KEY":KEY, "OWNER_IDS":','.join(OWNERS), "DISCORD_CLIENT_ID":OWNER, "DISCORD_CLIENT_SECRET":"synthetic-oauth-secret"}
    process = None; result = {"boundary":"real Next build/root isolation, real signed synthetic session and HTTPS mock backend; no Vercel deployment or real OAuth/Discord", "source_root_contains_only_dashboard":True}
    try:
        if args.use_checkout_build:
            assert (project / ".next/BUILD_ID").is_file(), "Completed local build required"
            result["build_reused"] = True
        else:
            with (output.parent / "vercel-build.log").open("w") as log:
                build = subprocess.run(["node", "scripts/security-build.cjs"], cwd=project, env=env, stdout=log, stderr=log, timeout=420)
            result["build_exit"] = build.returncode
            assert build.returncode == 0, "Next build failed"
        with (output.parent / "next-runtime.log").open("w") as log:
            process = subprocess.Popen(["node","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",str(frontend_port)], cwd=project, env=env, stdout=log, stderr=log)
        def request(path, cookie="", headers=None):
            client = http.client.HTTPConnection("127.0.0.1", frontend_port, timeout=35)
            client.request("GET", path, headers={"Cookie":cookie, **(headers or {})}); response = client.getresponse(); body = response.read(); client.close()
            return response, body
        for _ in range(100):
            try:
                response,_ = request("/api/health")
                if response.status == 200: break
            except OSError: pass
            time.sleep(.1)
        assert response.status == 200, "Next liveness did not become healthy"
        connection,body=request('/api/health?backend=1')
        assert connection.status==200 and json.loads(body)['backend_authenticated'] is True
        result['verified_private_tls_backend']=True
        louckup,_=request('/louckup/login','session=synthetic-louckup')
        assert louckup.status==302 and louckup.headers.get('Location')=='/louckup/'
        assert 'HttpOnly' in louckup.headers.get('Set-Cookie','')
        result['louckup_cookie_redirect_preserved']=True
        before_previews = counter['public_previews']
        public_timings = []
        for page in ('/', '/commands'):
            started = time.monotonic()
            page_response, _ = request(page)
            assert page_response.status == 200, (page, page_response.status)
            public_timings.append(time.monotonic()-started)
        assert counter['public_previews']-before_previews <= 1, 'Public pages did not share the actual Next data cache'
        result['public_preview_cache'] = {'pages':2, 'backend_requests':counter['public_previews']-before_previews, 'seconds':public_timings, 'ttl_seconds':60,
                                          'boundary':'public link-preview counters/branding only; authenticated routes below must remain fresh and isolated'}
        route = "/api/bot/rp-assistant/200000000000000000"
        assert request(route)[0].status == 401, "Anonymous BFF request was not rejected"
        def cookie(user):
            code = "require('next-auth/jwt').encode({secret:process.env.NEXTAUTH_SECRET,token:{sub:process.argv[1],name:'Synthetic',accessToken:'synthetic-access-'+process.argv[1],sessionIssuedAtMs:Date.now(),authVersion:'discord-minimal-scopes-2026-10-v2'},maxAge:300}).then(x=>process.stdout.write(x))"
            value = subprocess.check_output(["node","-e",code,user],cwd=project,env=env,text=True)
            return "__Secure-next-auth.session-token=" + value
        owner = cookie(OWNER)
        session_response, session_body = request('/api/auth/session', owner)
        session_value = json.loads(session_body)
        assert session_response.status == 200 and session_value.get('hasDiscordToken') is True
        assert session_value['user']['id'] == OWNER
        for forbidden in ('accessToken', 'refreshToken', 'access_token', 'refresh_token', 'id_token', 'synthetic-access-', KEY, ACTOR, SECRET):
            assert forbidden.encode() not in session_body, "Public session leaked a credential"
        result['public_session_has_only_safe_flags'] = True
        guild_response,guild_body = request('/api/bot/guilds', owner)
        assert guild_response.status == 200 and json.loads(guild_body)[0]['id'] == '200000000000000000'
        result['canonical_guild_list'] = 200
        response, body = request(route, owner, {"x-firewall-actor":"999999999999999999"})
        assert response.status == 200, response.status
        assert len(json.loads(body)["synthetic"]) == 5000
        etag = response.getheader("etag"); assert etag, "Compressed backend response lost private RP ETag"
        assert request(route,owner,{"if-none-match":etag})[0].status == 304
        result["owner_read"] = 200; result["anonymous_read"] = 401; result["private_etag"] = 304
        denied = request(route,cookie("222222222222222222"),{"if-none-match":etag})[0].status
        assert denied == 403, f"Unprivileged fixture returned {denied}"; result["other_user_denied_despite_etag"] = denied
        provider_response, provider_body = request('/api/auth/providers')
        assert provider_response.status == 200 and json.loads(provider_body)['discord']['callbackUrl'] == 'https://frontend.example.test/api/auth/callback/discord'
        result['new_domain_oauth_callback'] = True
        cookies = [owner] + [cookie(user) for user in OWNERS[1:]]
        response2,_ = request(route,cookies[1],{'if-none-match':etag})
        assert response2.status == 200 and response2.getheader('etag') != etag
        result['cross_owner_etag_isolated'] = True
        import psutil
        node = psutil.Process(process.pid); before_cpu = sum(node.cpu_times()[:2])
        started = time.monotonic()
        with ThreadPoolExecutor(max_workers=40) as pool:
            responses = list(pool.map(lambda session: request(route, session), cookies))
        result['concurrent_statuses'] = [r.status for r,_ in responses]
        assert all(r.status == 200 for r,_ in responses), result['concurrent_statuses']
        assert all(json.loads(body)['actor'] == user for (_,body),user in zip(responses,OWNERS))
        result["concurrent"] = {"users":40,"distinct_signed_sessions":40,"requests":40,"seconds":time.monotonic()-started,"response_bytes":sum(len(b) for _,b in responses),"node_cpu_seconds":sum(node.cpu_times()[:2])-before_cpu,"node_rss_bytes":node.memory_info().rss}
        counter["mode"] = "offline"
        result["backend_offline_status"] = request(route,owner)[0].status
        assert result["backend_offline_status"] == 503
        counter["mode"] = "ok"
        assert request(route,owner)[0].status == 200
        result["recovered_status"] = 200
        result["assets"] = {}
        for filename,item in json.loads((project / "lib/brand-asset-manifest.json").read_text()).items():
            r,b = request(f"/brand-assets/{item['hash']}/{item['slug']}")
            assert r.status == 200 and hashlib.sha256(b).hexdigest()[:16] == item["hash"]
            assert "immutable" in r.getheader("cache-control", "")
            result["assets"][item["slug"]] = {"bytes":len(b),"hash_ok":True}
        result["backend_http_counts"] = {k:v for k,v in counter.items() if k != "mode"}
        assert counter["bad_auth"] == 0
        result["standalone_bytes"] = sum(p.stat().st_size for p in (project / ".next/standalone").rglob("*") if p.is_file())
        result["passed"] = True
    except Exception as error:
        result["passed"] = False; result["error_type"] = type(error).__name__; result["error"] = str(error)[:160]
    finally:
        if process:
            process.terminate()
            try: process.wait(12)
            except subprocess.TimeoutExpired: process.kill(); process.wait()
        backend.shutdown(); backend.server_close(); thread.join()
        result["retained_project"] = str(project) if args.keep else None
        output.write_text(json.dumps(result,indent=2)+"\n")
        if not args.keep: shutil.rmtree(work)
    print(json.dumps(result)); return int(not result.get("passed"))


if __name__ == "__main__":
    raise SystemExit(main())

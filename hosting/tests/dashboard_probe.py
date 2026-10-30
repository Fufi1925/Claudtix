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
    parser.add_argument("--browser-admin", action="store_true", help="Also verify admin partial data and declined-consent UI in local Chromium")
    parser.add_argument("--browser-lavalink", action="store_true", help="Verify disconnected Lavalink warning and configuration diagnosis in Chromium")
    parser.add_argument("--browser-public", action="store_true", help="Verify public pages, current guides, languages and mobile layout")
    parser.add_argument("--browser-support", action="store_true", help="Verify support notification permissions in the actual mobile dashboard")
    parser.add_argument("--project", type=Path, help="Reuse only a retained cloudtix-free-dashboard-* fixture, never a real checkout")
    args = parser.parse_args(); output = args.output.resolve(); output.parent.mkdir(parents=True, exist_ok=True)
    if args.browser_lavalink:
        args.browser_admin = True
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
            if self.path == '/api/v1/cookies/consent':
                assert claim['actor'] in OWNERS and claim['service'] == 'bff'
                data = b'{"ok":true}'
            else:
                assert self.path == '/api/v1/firewall/check' and claim['service'] == 'oauth'
                data = b'{"allowed":true}'
            self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers()
            self.wfile.write(data)
        def do_GET(self):
            if self.headers.get('X-Cloudtix-Actor'):
                self.actor_claim()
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
            elif args.browser_lavalink and urlsplit(self.path).path == '/api/v1/admin/health':
                data = dict(bot_ready=True, uptime_seconds=123, flags={}, shard_latency={'0':30},
                    lavalink_nodes={'fixture':'DISCONNECTED'}, lavalink_reconnects=0,
                    lavalink={'ready':False,'code':'disconnected','detail':'Synthetic Lavalink configuration required'},
                    discord_status='operational',discord_incidents=[],integrity={},last_backup_at=None,
                    last_cleanup_removed=0,failed_extensions=[],recovered_extensions=[],oauth_errors=0,
                    session_warning=None,command_errors={})
            elif urlsplit(self.path).path == '/api/v1/coins/me':
                data = {'balance':10,'earned':10,'days_collected':1,'streak':1,'longest_streak':1,'public':False,'can_claim':False,'last_claim_at':int(time.time()),'claimed_today':True,'next_claim_at':int(time.time())+86400,'daily_reward':10,'transactions':[],'offers':[]}
            elif "session-valid" in self.path: data = {"valid":True, "revoked_before_ms":0}
            elif "/access/check/" in self.path: data = {"banned":False, "reason":""}
            elif urlsplit(self.path).path == '/api/v1/guild-access/200000000000000000/check/333333333333333333':
                data = {"allowed":True,"source":"user"}
            elif "/team/me/" in self.path: data = {"is_owner":any(urlsplit(self.path).path.endswith(user) for user in OWNERS), "permissions":[], "roles":[], "accessible_guilds":[], "highest_rank":0, "can_manage_owners":False}
            elif "oauth-policy" in self.path: data = {"scopes":["identify","guilds"]}
            elif urlsplit(self.path).path == '/api/v1/guilds/':
                if counter.get('guild_offline'):
                    self.send_response(503); self.send_header('Content-Type','application/json'); self.end_headers(); self.wfile.write(b'{"detail":"Synthetic optional list unavailable"}'); return
                data = [{'id':'200000000000000000','name':'Synthetic guild'}]
            elif urlsplit(self.path).path == '/api/v1/servers/':
                data = {'servers':[{'id':'200000000000000000','name':'Synthetic guild'}], 'count':1}
            elif urlsplit(self.path).path == '/api/v1/commands/':
                data = {'commands':[], 'prefix':'>', 'categories':[], 'top_count':0}
            elif urlsplit(self.path).path == '/api/v1/guilds/200000000000000000/setup':
                data = {'guild_id':'200000000000000000','language':'de','prefix':'>','seen':True}
            elif urlsplit(self.path).path == '/api/v1/guilds/200000000000000000':
                data = {'id':'200000000000000000','name':'Synthetic guild','owner_id':OWNER,'icon':None,'member_count':1,'role_count':1,'channel_count':2}
            elif urlsplit(self.path).path == '/api/v1/bot/growth':
                data = {'mode':'live','captured_at':int(time.time()),'metrics':{'servers':125,'users':6500,'shards':1,'accounts':None,'actions':None,'panel_actions':None},'history':[],'team':[]}
            elif urlsplit(self.path).path in ('/api/v1/admin/stats','/api/v1/admin/overview'):
                claim = self.actor_claim()
                assert claim['actor'] in OWNERS and claim['owner'] is True
                if urlsplit(self.path).path.endswith('/stats'):
                    data = {'total_users':'6500','active_servers':'125','api_latency':'20ms','db_size':'2 MB','nodes':[]}
                else:
                    data = {'period_hours':24,'captured_at':int(time.time()),'baseline_at':int(time.time())-86400,
                        'totals':{'servers':125,'users':6500,'premium_active':3},
                        'new':{'servers':1,'users':10,'firewall_blocks':0,'premium_purchases':0,'ideas':0,'applications':0},
                        'pending':{'premium_purchases':0,'ideas':0,'applications':0},
                        'system':{'api_latency_ms':20,'ready':True,'guilds_available':True}}
            elif urlsplit(self.path).path == '/api/v1/admin/config': data = {'maintenance_mode':False,'global_notification':''}
            elif urlsplit(self.path).path == '/api/v1/absences/200000000000000000':
                claim = self.actor_claim()
                assert claim['actor'] in OWNERS + ['333333333333333333']
                assert claim['headers']['x-dashboard-guild-access'] == '200000000000000000'
                data = {"entries":[],"verified_dashboard_grant":True}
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
        for admin_route in ('stats','overview'):
            admin_response,admin_body=request('/api/bot/admin/'+admin_route,owner)
            assert admin_response.status==200,(admin_route,admin_response.status)
            assert '125' in admin_body.decode(), (admin_route, 'missing expected total', admin_body[:120].decode())
            assert request('/api/bot/admin/'+admin_route)[0].status==401, ('admin anonymous denied incorrectly',admin_route)
            other_admin=request('/api/bot/admin/'+admin_route,cookie('222222222222222222'))[0].status
            assert other_admin==403, ('admin unrelated account',admin_route,other_admin)
        result['admin_signed_owner_reads_and_access_boundaries']=True
        declined,_=request('/api/auth/callback/discord?error=access_denied&state=synthetic-refusal')
        assert declined.status==307 and 'error=ConsentDeclined' in declined.headers.get('Location','')
        assert 'session-token' not in declined.headers.get('Set-Cookie','')
        result['discord_consent_refusal']=True
        if args.browser_admin:
            counter['guild_offline']=True
            browser_script=work/'admin-browser.cjs'
            browser_script.write_text('''const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 try{
  const context=await browser.newContext({locale:'de-DE',viewport:{width:1440,height:1000}});
  await context.addCookies([{name:'__Secure-next-auth.session-token',value:process.env.FIXTURE_COOKIE.slice(process.env.FIXTURE_COOKIE.indexOf('=')+1),domain:'127.0.0.1',path:'/',secure:true,httpOnly:true,sameSite:'Lax'}]);
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname!=='127.0.0.1')return route.abort();
   return route.continue();
  });
  const page=await context.newPage();const failures=[];page.on('pageerror',error=>failures.push(error.message));
  await page.goto(process.env.FIXTURE_ORIGIN+'/dashboard/admin',{waitUntil:'domcontentloaded'});
  try{await page.locator('.cloudtix-admin-overview').waitFor({timeout:20000})}
  catch(error){console.error(JSON.stringify({url:page.url(),body:(await page.locator('body').innerText()).slice(0,1500),failures}));throw error;}
  await page.locator('.ct-admin-metric').filter({hasText:'125'}).waitFor();
  const notice=page.getByRole('button',{name:/^(Got it|Verstanden|Alles klar)$/});
  if(await notice.count())await notice.click();
  const totals=await page.locator('.ct-admin-metric').allTextContents();
  if(!totals.some(value=>/6[.,]?500/.test(value)))throw new Error('Missing independent user total');
  if(process.env.FIXTURE_LAVALINK==='1'){
   await page.goto(process.env.FIXTURE_ORIGIN+'/dashboard/admin#health',{waitUntil:'domcontentloaded'});
   await page.getByText('Synthetic Lavalink configuration required',{exact:true}).waitFor({timeout:20000});
   const card=page.locator('.cloudtix-admin-card').filter({has:page.getByRole('heading',{name:'Lavalink',exact:true})});
   if(!(await card.getAttribute('class')).includes('border-amber'))throw new Error('DISCONNECTED displayed as healthy');
   if(!/DISCONNECTED/.test(await card.innerText()))throw new Error('Actual node state missing');
  }
  await page.screenshot({path:process.env.FIXTURE_SCREENSHOT,fullPage:true});
  await page.goto(process.env.FIXTURE_ORIGIN+'/auth/error?error=ConsentDeclined&next=%2Fdashboard%2Fadmin',{waitUntil:'domcontentloaded'});
  const text=await page.locator('body').innerText();
  if(!/Anmeldung abgebrochen|Sign-in cancelled/.test(text))throw new Error('Missing declined-consent explanation');
  if(/Diagnose|Redirect URI|OAuth-Callback fehlgeschlagen/.test(text))throw new Error('Consent refusal contains configuration diagnosis');
  if(!/Erneut versuchen|Try again/.test(text))throw new Error('Retry action missing');
  if(failures.length)throw new Error('Browser runtime error: '+failures[0]);
  console.log(JSON.stringify({admin_numbers_despite_optional_503:true,consent_refusal_has_retry_without_diagnosis:true,lavalink_disconnected_warning_and_diagnosis:process.env.FIXTURE_LAVALINK==='1',browser_errors:0}));
 }finally{await browser.close()}
})().catch(error=>{console.error(error.message);process.exitCode=1});
''')
            playwright_module=subprocess.check_output(['node','-p',"require.resolve('playwright')"],cwd=ROOT,text=True).strip()
            browser_script.write_text(browser_script.read_text().replace("require('playwright')", 'require('+json.dumps(playwright_module)+')'))
            browser_env=dict(env,FIXTURE_COOKIE=owner,FIXTURE_ORIGIN=f'http://127.0.0.1:{frontend_port}',FIXTURE_SCREENSHOT=str(output.parent/'admin-partial-data.png'),FIXTURE_LAVALINK='1' if args.browser_lavalink else '0')
            browser_check=subprocess.run(['node',str(browser_script)],cwd=project,env=browser_env,capture_output=True,text=True,timeout=90)
            (output.parent/'browser.log').write_text(browser_check.stdout+'\n'+browser_check.stderr)
            assert browser_check.returncode==0,browser_check.stderr[:500]
            result['browser_admin_recovery']=json.loads(browser_check.stdout.strip().splitlines()[-1])
            counter['guild_offline']=False
        guild_response,guild_body = request('/api/bot/guilds', owner)
        assert guild_response.status == 200 and json.loads(guild_body)[0]['id'] == '200000000000000000'
        result['canonical_guild_list'] = 200
        if args.browser_support:
            playwright_module=subprocess.check_output(['node','-p',"require.resolve('playwright')"],cwd=ROOT,text=True).strip()
            browser_env=dict(env,FIXTURE_COOKIE=owner,FIXTURE_ORIGIN=f'http://127.0.0.1:{frontend_port}',FIXTURE_PLAYWRIGHT=playwright_module,FIXTURE_SCREENSHOT=str(output.parent/'support-administrator-mobile.png'))
            check=subprocess.run(['node',str(ROOT/'tools/test_support_queue_browser.cjs')],cwd=project,env=browser_env,capture_output=True,text=True,timeout=90)
            (output.parent/'support-browser.log').write_text(check.stdout+'\n'+check.stderr)
            assert check.returncode==0,check.stderr[-1200:]
            result['browser_support']=json.loads(check.stdout.strip().splitlines()[-1])
        if args.browser_public:
            playwright_module=subprocess.check_output(['node','-p',"require.resolve('playwright')"],cwd=ROOT,text=True).strip()
            guide_module=ROOT/'dashboard/lib/public-site-content.ts'
            extract="require('./dashboard/tests/security-fixture.cjs');process.stdout.write(JSON.stringify(require('./dashboard/lib/public-site-content.ts').PUBLIC_GUIDES.map(({id,title})=>({id,title}))))"
            guides=subprocess.check_output(['node','-e',extract],cwd=ROOT,text=True).strip()
            browser_env=dict(env,FIXTURE_ORIGIN=f'http://127.0.0.1:{frontend_port}',FIXTURE_PLAYWRIGHT=playwright_module,FIXTURE_PUBLIC_GUIDES=guides,FIXTURE_SCREENSHOT_PREFIX=str(output.parent/'public-mobile'))
            public_check=subprocess.run(['node',str(ROOT/'tools/test_public_site_browser.cjs')],cwd=project,env=browser_env,capture_output=True,text=True,timeout=180)
            (output.parent/'public-browser.log').write_text(public_check.stdout+'\n'+public_check.stderr)
            assert public_check.returncode==0,public_check.stderr[-1500:]
            result['browser_public']=json.loads(public_check.stdout.strip().splitlines()[-1])
        for collection in ('servers', 'commands'):
            response, body = request('/api/bot/' + collection, owner)
            assert response.status == 200, (collection, response.status)
        result['canonical_admin_collections_with_verified_claims'] = True
        absence_route='/api/bot/absences/200000000000000000'
        for account in (owner,cookie('333333333333333333')):
            absence_response,absence_body=request(absence_route,account,{'x-dashboard-guild-access':'999999999999999999'})
            assert absence_response.status==200,("absence dashboard grant",absence_response.status)
            assert json.loads(absence_body)['verified_dashboard_grant'] is True
        assert request(absence_route)[0].status==401
        assert request(absence_route,cookie('222222222222222222'),{'x-dashboard-guild-access':'200000000000000000'})[0].status==403
        result['absence_signed_dashboard_grant_without_discord_management']=True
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

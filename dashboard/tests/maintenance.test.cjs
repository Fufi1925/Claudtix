require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {NextRequest}=require('next/server');
const {encode}=require('next-auth/jwt');
const maintenance=require('../lib/maintenance.ts');
const {BYPASS_COOKIE,BYPASS_PATH,BYPASS_MAX_AGE,maintenanceOn,maintenanceAccessConfigured,checkBypassPassword,bypassToken,readBypassToken}=maintenance;
const PASSWORD=crypto.randomBytes(32).toString('base64url');
process.env.WARTUNG_PASSWORT=PASSWORD;
process.env.DASHBOARD_API_KEY=crypto.randomBytes(32).toString('base64url');
process.env.API_BASE_URL='https://bot.example.test/api/v1';
process.env.NEXTAUTH_URL='https://website.example.test';
process.env.OWNER_IDS='111111111111111111';
const middleware=require('../middleware.ts').default;

test('maintenance switch accepts its documented values without a public or owner flag',()=>{
 for(const value of ['true','1','yes','ja','on',' TRUE ']){process.env.WARTUNG=value;assert(maintenanceOn())}
 for(const value of ['','false','0','unexpected']){process.env.WARTUNG=value;assert(!maintenanceOn())}
});
test('only the real public Verify flow stays available during maintenance',async()=>{
 process.env.WARTUNG='true';const original=global.fetch;
 global.fetch=async()=>Response.json({allowed:true});
 try{
  for(const path of ['/api/verify/start?guild=123','/api/verify/callback','/verify/123','/verify/123/security','/verify/invalid']){
   const response=await middleware(new NextRequest('https://website.example.test'+path));
   assert.equal(response.headers.get('x-middleware-next'),'1',path);
  }
  const challenge=await middleware(new NextRequest('https://website.example.test/api/verify/security',{method:'POST'}));
  assert.equal(challenge.headers.get('x-middleware-next'),'1');
  for(const path of ['/api/verify/anything','/api/bot/verify/123','/verify/123/anything','/verification','/dashboard/guild/123/verification']){
   const response=await middleware(new NextRequest('https://website.example.test'+path));
   assert.equal(response.headers.get('x-cloudtix-maintenance'),'1',path);
  }
  const {POST}=require('../app/api/verify/security/route.ts');
  const rejected=await POST(new Request('https://website.example.test/api/verify/security',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}));
  assert.notEqual(rejected.status,200,'challenge verification still requires its signed cookie and proof');
 }finally{global.fetch=original}
});
test('a grant expires after exactly two hours on the server, even when the cookie is retained',()=>{
 const now=1_800_000_000_000,token=bypassToken(now);
 assert.equal(BYPASS_MAX_AGE,7200);
 assert.deepEqual(readBypassToken(token,now),{expiresAt:now+7200000});
 assert(readBypassToken(token,now+7199999));
 assert.equal(readBypassToken(token,now+7200000),null);
 assert.equal(readBypassToken(token,now+7200001),null);
 assert.notEqual(bypassToken(now),token,'fresh grants use independent nonces');
 assert(!token.includes(PASSWORD));
});
test('tampering, future timestamps, legacy cookies and password-only signatures cannot open the site',()=>{
 const now=1_800_000_000_000,token=bypassToken(now),[body,signature]=token.split('.');
 const payload=JSON.parse(Buffer.from(body,'base64url'));
 const changed=Buffer.from(JSON.stringify({...payload,exp:payload.exp+7200000})).toString('base64url');
 assert.equal(readBypassToken(changed+'.'+signature,now),null);
 assert.equal(readBypassToken(body+'.'+signature.slice(0,-2)+'AA',now),null);
 assert.equal(readBypassToken(bypassToken(now+300001),now),null);
 assert.equal(readBypassToken(token+'.extra',now),null);
 for(const value of [undefined,'','ok-oldhash','wrong','.'.repeat(2048)])assert.equal(readBypassToken(value,now),null);
 const forged=crypto.createHmac('sha256',PASSWORD).update('cloudtix:maintenance:v2:'+body).digest('base64url');
 assert.equal(readBypassToken(body+'.'+forged,now),null,'knowing the login password is not the signing key');
});
test('password rotation revokes existing grants and missing or weak configuration fails closed',()=>{
 const saved=process.env.NEXTAUTH_SECRET,token=bypassToken();
 assert(maintenanceAccessConfigured());assert(checkBypassPassword(PASSWORD));
 assert(!checkBypassPassword(PASSWORD+' '));assert(!checkBypassPassword('fufi67'));assert(!checkBypassPassword(null));
 process.env.WARTUNG_PASSWORT=crypto.randomBytes(32).toString('base64url');assert.equal(readBypassToken(token),null);
 for(const value of ['', 'fufi67', 'x'.repeat(40)]){process.env.WARTUNG_PASSWORT=value;assert(!maintenanceAccessConfigured());assert(!checkBypassPassword(value));assert.equal(readBypassToken(token),null);assert.throws(()=>bypassToken())}
 process.env.WARTUNG_PASSWORT=PASSWORD;
 delete process.env.NEXTAUTH_SECRET;assert(!maintenanceAccessConfigured());assert.equal(readBypassToken(token),null);
 process.env.NEXTAUTH_SECRET=saved;
});
test('anonymous users and signed-in owners both receive maintenance before identity/firewall checks',async()=>{
 process.env.WARTUNG='true';let network=0;const original=global.fetch;
 global.fetch=async()=>{network++;throw Error('The backend is unavailable')};
 try{
  const owner=await encode({secret:process.env.NEXTAUTH_SECRET,token:{sub:process.env.OWNER_IDS,name:'Synthetic owner',accessToken:'synthetic',sessionIssuedAtMs:Date.now()}});
  for(const path of ['/','/docs','/dashboard/admin','/auth/login','/api/auth/signin/discord'])for(const cookie of ['',`next-auth.session-token=${owner}`]){
   const response=await middleware(new NextRequest('https://website.example.test'+path,{headers:{cookie}}));
   if(path.startsWith('/api/')){assert.equal(response.status,503);assert.equal((await response.json()).maintenance,true)}
   else {assert.equal(response.status,200);assert.equal(new URL(response.headers.get('x-middleware-rewrite')).pathname,'/wartung')}
   assert.equal(response.headers.get('x-cloudtix-maintenance'),'1');assert.match(response.headers.get('cache-control'),/no-store/);
  }
  assert.equal(network,0,'maintenance does not wait for the bot API');
 }finally{global.fetch=original}
});
test('expired grants, the old path and lookalike paths cannot bypass maintenance',async()=>{
 process.env.WARTUNG='true';const expired=bypassToken(Date.now()-7200001);
 for(const path of ['/docs','/526etrzeqwgoqfu32qzi',BYPASS_PATH+'/anything','/_next/data/build/dashboard.json']){
  const response=await middleware(new NextRequest('https://website.example.test'+path,{headers:{cookie:`${BYPASS_COOKIE}=${expired}`}}));
  assert.equal(new URL(response.headers.get('x-middleware-rewrite')).pathname,'/wartung');
 }
});
test('the exact password route and necessary read-only monitor probes remain available without the backend',async()=>{
 process.env.WARTUNG='true';const original=global.fetch;global.fetch=async()=>{throw Error('offline')};
 try{
  for(const path of [BYPASS_PATH,'/api/health','/api/status','/api/status/metrics']){
   const response=await middleware(new NextRequest('https://website.example.test'+path));assert.equal(response.headers.get('x-middleware-next'),'1',path);
  }
  const post=await middleware(new NextRequest('https://website.example.test/api/status/metrics',{method:'POST'}));assert.equal(post.status,503);
  const lookup=await middleware(new NextRequest('https://website.example.test/api/status/lookup',{method:'POST'}));assert.equal(lookup.headers.get('x-middleware-next'),'1','one-use proof validation still happens in the trusted lookup handler');
 }finally{global.fetch=original}
});
test('the monitoring exception does not allow an owner to read lookup data without its one-use proof',async()=>{
 const {POST}=require('../app/api/status/lookup/route.ts');
 const owner=await encode({secret:process.env.NEXTAUTH_SECRET,token:{sub:process.env.OWNER_IDS}});
 const response=await POST(new Request('https://website.example.test/api/status/lookup',{method:'POST',headers:{cookie:`next-auth.session-token=${owner}`},body:'invalid-proof'}));
 assert.equal(response.status,400);assert.deepEqual(await response.json(),{detail:{message:'Invalid lookup request.',code:''}});
});
test('a valid maintenance grant opens public content while Discord sign-in remains mandatory for dashboard access',async()=>{
 process.env.WARTUNG='true';const original=global.fetch;
 global.fetch=async()=>Response.json({allowed:true});
 try{
  const cookie=`${BYPASS_COOKIE}=${bypassToken()}`;
  const publicResponse=await middleware(new NextRequest('https://website.example.test/docs',{headers:{cookie}}));assert.equal(publicResponse.headers.get('x-middleware-next'),'1');
  const privateResponse=await middleware(new NextRequest('https://website.example.test/dashboard/admin',{headers:{cookie}}));assert.equal(privateResponse.status,307);assert.equal(new URL(privateResponse.headers.get('location')).pathname,'/auth/login');
  process.env.WARTUNG='false';const off=await middleware(new NextRequest('https://website.example.test/docs'));assert.equal(off.headers.get('x-middleware-next'),'1');
 }finally{global.fetch=original}
});

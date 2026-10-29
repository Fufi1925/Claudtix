require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{NextRequest}=require('next/server');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename,compile=Module._extensions['.ts'],load=Module._load,originalFetch=global.fetch;
let session={user:{id:'1303627964734246944'}},canManage=true,configuredOwner=false,botOwner=false,guildAccess=true,calls=[],sessionReads=0,upstreamFixture='{}';
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.join(root,name.slice(2)):name,...args)};
Module._load=function(name,...args){
  if(name==='next-auth/next')return {getServerSession:async()=>{sessionReads++;return session}};
  if(name==='@/lib/auth')return {authOptions:{}};
  if(name==='@/lib/website')return {websiteOrigin:()=> 'https://example.test'};
  if(name==='@/lib/guild-auth')return {
    fetchBanState:async()=>({banned:false}),isGlobalAdmin:()=>true,isOwnerId:()=>configuredOwner,
    fetchTeamAccess:async()=>({is_owner:botOwner}),
    verifyGuildAccess:async()=>!session?{allowed:false,status:401,reason:'Sign in'}:guildAccess?{allowed:true}:{allowed:false,status:403,reason:'No guild access'},
    managesGuildOnDiscord:async()=>!!session&&canManage,
  };
  return load.call(this,name,...args);
};
Module._extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const route=require('../app/api/bot/[...path]/route.ts');
global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response(upstreamFixture,{headers:{'content-type':'application/json','content-length':String(Buffer.byteLength(upstreamFixture))}})};
test.after(()=>{global.fetch=originalFetch;Module._resolveFilename=resolve;Module._load=load;if(compile)Module._extensions['.ts']=compile;else delete Module._extensions['.ts']});
const gid='1558791919444697191',rid='a'.repeat(32);
async function request(parts=[],method='GET',body,extra={}){
 const segments=['rp-assistant',gid,...parts];
 return route[method](new NextRequest('https://example.test/api/bot/'+segments.join('/')+'?actor=999',{
   method,headers:{origin:'https://example.test','content-type':'application/json','x-firewall-actor':'999',...extra},body:body===undefined?undefined:JSON.stringify(body)
 }),{params:{path:segments}});
}
async function moduleRequest(method='GET',body,extra={}){
 const segments=['guilds',gid,'modules','rp-assistant'];
 return route[method](new NextRequest('https://example.test/api/bot/'+segments.join('/'),{
  method,headers:{origin:'https://example.test','content-type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body)
 }),{params:{path:segments}});
}
test('RP validators always reauthorize/refetch and session checks run once per HTTP request',async()=>{
 calls=[];sessionReads=0;upstreamFixture=JSON.stringify({fixture:'x'.repeat(5000)});
 try {
  const first=await request();const etag=first.headers.get('etag');assert.ok(etag);assert.equal(sessionReads,1);
  const second=await request([],'GET',undefined,{'if-none-match':etag});assert.equal(second.status,304);
  assert.equal(sessionReads,2);assert.equal(calls.length,2);
  canManage=false;const denied=await request([],'GET',undefined,{'if-none-match':etag});
  assert.equal(denied.status,403);assert.equal(calls.length,2);
 }finally{canManage=true;upstreamFixture='{}'}
});
test('the global RP module switch uses the same configured and trusted owner authority',async()=>{
 canManage=false;guildAccess=false;calls=[];
 try{
  for(const owner of ['configured','bot']){
   configuredOwner=owner==='configured';botOwner=owner==='bot';
   assert.equal((await moduleRequest()).status,200);
   assert.equal((await moduleRequest('PATCH',{enabled:true})).status,200);
  }
  configuredOwner=false;botOwner=false;calls=[];
  assert.equal((await moduleRequest('PATCH',{enabled:true},{'x-firewall-owner':'1'})).status,403);
  assert.equal(calls.length,0);
 }finally{configuredOwner=false;botOwner=false;canManage=true;guildAccess=true;}
});
test('RP module changes still require a session, JSON and same-origin requests',async()=>{
 configuredOwner=true;calls=[];
 try{
  assert.equal((await moduleRequest('PATCH',{enabled:true},{origin:'https://attacker.test'})).status,403);
  assert.equal((await moduleRequest('PATCH',{enabled:true},{'content-type':'text/plain'})).status,415);
  const saved=session;session=null;assert.equal((await moduleRequest()).status,401);session=saved;
  assert.equal(calls.length,0);
 }finally{configuredOwner=false;}
});
test('ordinary global admins need actual server management and an authenticated session',async()=>{
 canManage=false;calls=[];
 assert.equal((await request()).status,403);
 assert.equal((await request(['scan'],'POST',{action:'resume'})).status,403);
 assert.equal(calls.length,0);canManage=true;
 session=null;assert.equal((await request()).status,401);session={user:{id:'1303627964734246944'}};
});
test('configured owners may configure RP without Discord guild management',async()=>{
 configuredOwner=true;canManage=false;guildAccess=false;calls=[];
 try{
  for(const [parts,method,body] of [[[],'GET'],[[],'PUT',{actor:'999'}],[['scan'],'POST',{action:'resume'}],[['profiles',gid],'PUT',{roblox:'Paul'}],[['profiles',gid,'remove'],'POST',{}],[['sources',gid,'sample'],'GET']])assert.equal((await request(parts,method,body)).status,200);
  assert.equal(calls.length,6);
  for(const call of calls)assert.equal(new Headers(call.options.headers).get('X-Firewall-Actor'),session.user.id);
  assert.equal((await request([],'PUT',{}, {origin:'https://attacker.test'})).status,403);
  const saved=session;session=null;assert.equal((await request()).status,401);session=saved;
 }finally{configuredOwner=false;canManage=true;guildAccess=true;}
});
test('only trusted bot owner status is accepted as fallback; browser flags do not grant it',async()=>{
 canManage=false;guildAccess=false;botOwner=true;calls=[];
 try{
  assert.equal((await request([],'PUT',{})).status,200);
  botOwner=false;calls=[];
  assert.equal((await request([],'PUT',{actor:'1303627964734246944'},{'x-firewall-owner':'1'})).status,403);
  assert.equal(calls.length,0);
 }finally{botOwner=false;canManage=true;guildAccess=true;}
});
test('RP routes reject arbitrary paths, cross-origin writes and oversized input',async()=>{
 calls=[];
 assert.equal((await request(['sources','not-an-id','sample'])).status,404);
 assert.equal((await request(['unknown'])).status,404);
 assert.equal((await request(['profiles',gid,'remove'],'POST',{}, {origin:'https://attacker.test'})).status,403);
 assert.equal((await request([],'PUT',{}, {'content-type':'text/plain'})).status,415);
 assert.equal((await request([],'PUT',{content:'x'.repeat(17000)})).status,413);
 assert.equal(calls.length,0);
});
test('RP reads and every mutation receive the session actor, never browser identity',async()=>{
 calls=[];
 for(const [parts,method,body] of [[[],'GET'],[[],'PUT',{actor:'999'}],[['scan'],'POST',{action:'resume',actor:'999'}],[['profiles',gid],'PUT',{roblox:'Paul',actor:'999'}],[['profiles',gid,'remove'],'POST',{}],[['sources',gid,'sample'],'GET']])assert.equal((await request(parts,method,body)).status,200);
 for(const call of calls){assert.equal(new URL(call.url).searchParams.get('actor'),session.user.id);assert.equal(new Headers(call.options.headers).get('X-Firewall-Actor'),session.user.id);if(call.options.body)assert.equal(JSON.parse(call.options.body).actor,session.user.id);}
});

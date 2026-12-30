require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{NextRequest}=require('next/server');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename,compile=Module._extensions['.ts'],load=Module._load,originalFetch=global.fetch;
let session={user:{id:'1303627964734246944'}},guildAccess=true,banned=false,calls=[];
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.join(root,name.slice(2)):name,...args)};
Module._load=function(name,...args){
  if(name==='next-auth/next')return {getServerSession:async()=>session};
  if(name==='@/lib/auth')return {authOptions:{}};
  if(name==='@/lib/website')return {websiteOrigin:()=>'https://example.test'};
  if(name==='@/lib/guild-auth')return {fetchBanState:async()=>({banned}),isGlobalAdmin:()=>true,isOwnerId:()=>false,hasTeamPermission:async()=>true,managesGuildOnDiscord:async()=>true,
    verifyGuildAccess:async()=>guildAccess?{allowed:true}:{allowed:false,status:403,reason:'No access'}};
  return load.call(this,name,...args);
};
Module._extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const route=require('../app/api/bot/[...path]/route.ts');
const {OFFICIAL_SUPPORT_GUILD_ID,isOfficialSupportGuild}=require('../lib/official-server.ts');
global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response('{}',{headers:{'content-type':'application/json'}})};
test.after(()=>{global.fetch=originalFetch;Module._resolveFilename=resolve;Module._load=load;if(compile)Module._extensions['.ts']=compile;else delete Module._extensions['.ts']});
const ticket='1558791919444697191';
function request(guild,parts=[],method='GET',body,extra={}){
  const segments=['support-ai',guild,...parts];
  return route[method](new NextRequest('https://example.test/api/bot/'+segments.join('/')+'?actor=999',{method,headers:{origin:'https://example.test','content-type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body)}),{params:{path:segments}});
}

test('only the official support server reaches the beta, even for global admins',async()=>{
  assert.equal(isOfficialSupportGuild(OFFICIAL_SUPPORT_GUILD_ID),true);assert.equal(isOfficialSupportGuild(ticket),false);assert.equal(isOfficialSupportGuild(null),false);
  calls=[];
  for(const [parts,method] of [[[],'GET'],[['access'],'GET'],[['tickets'],'GET'],[['tickets',ticket],'GET'],[[],'PUT'],[['test'],'POST'],[['knowledge'],'POST'],[['tickets',ticket,'refresh'],'POST']])
    assert.equal((await request(ticket,parts,method,method==='GET'?undefined:{})).status,404);
  assert.equal(calls.length,0);
});
test('allowed calls carry the signed user and server',async()=>{
  calls=[];
  assert.equal((await request(OFFICIAL_SUPPORT_GUILD_ID)).status,200);
  assert.equal((await request(OFFICIAL_SUPPORT_GUILD_ID,['test'],'POST',{message:'x',actor:'999'})).status,200);
  const sent=calls.at(-1),claim=JSON.parse(Buffer.from(new Headers(sent.options.headers).get('x-cloudtix-actor').split('.')[0],'base64url'));
  assert.equal(claim.actor,session.user.id);assert.equal(claim.headers['x-dashboard-guild-access'],OFFICIAL_SUPPORT_GUILD_ID);
  assert.equal(JSON.parse(sent.options.body).actor,session.user.id);
});
test('unknown shapes, foreign origins, missing access and large bodies stop before the bot',async()=>{
  calls=[];const id=OFFICIAL_SUPPORT_GUILD_ID;
  for(const [parts,method] of [[['unknown'],'GET'],[['tickets','abc'],'GET'],[['tickets',ticket,'delete'],'POST'],[['access'],'PUT'],[['guides','..'],'GET'],[[],'DELETE']])
    assert.equal((await request(id,parts,method,method==='GET'||method==='DELETE'?undefined:{})).status,404);
  assert.equal((await request(id,[],'PUT',{},{origin:'https://evil.test'})).status,403);
  assert.equal((await request(id,[],'PUT',{},{'content-type':'text/plain'})).status,415);
  assert.equal((await request(id,['test'],'POST',{message:'a'.repeat(60000)})).status,413);
  guildAccess=false;assert.equal((await request(id)).status,403);guildAccess=true;
  banned=true;assert.equal((await request(id)).status,403);banned=false;
  session=null;assert.equal((await request(id)).status,401);session={user:{id:'1303627964734246944'}};
  assert.equal(calls.length,0);
});

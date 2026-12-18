require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{NextRequest}=require('next/server');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename,compile=Module._extensions['.ts'],load=Module._load,originalFetch=global.fetch;
let session={user:{id:'1303627964734246944'}},canManage=false,guildAccess=true,banned=false,admin=false,calls=[];
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.join(root,name.slice(2)):name,...args)};
Module._load=function(name,...args){
  if(name==='next-auth/next')return {getServerSession:async()=>session};
  if(name==='@/lib/auth')return {authOptions:{}};
  if(name==='@/lib/website')return {websiteOrigin:()=> 'https://example.test'};
  if(name==='@/lib/guild-auth')return {
    fetchBanState:async()=>({banned}),isGlobalAdmin:()=>admin,isOwnerId:()=>false,hasTeamPermission:async()=>false,
    verifyGuildAccess:async()=>!session?{allowed:false,status:401,reason:'Sign in'}:guildAccess?{allowed:true}:{allowed:false,status:403,reason:'No access to this server dashboard'},
    managesGuildOnDiscord:async()=>!!session&&canManage,
  };
  return load.call(this,name,...args);
};
Module._extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const route=require('../app/api/bot/[...path]/route.ts');
global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response('{}',{headers:{'content-type':'application/json'}})};
test.after(()=>{global.fetch=originalFetch;Module._resolveFilename=resolve;Module._load=load;if(compile)Module._extensions['.ts']=compile;else delete Module._extensions['.ts']});
const gid='1558791919444697191',rid='a'.repeat(32);
async function request(parts=[],method='GET',body,extra={},scope='case-menu'){
 const segments=[scope,...(parts[0]==='admin'?parts:[gid,...parts])];
 return route[method](new NextRequest('https://example.test/api/bot/'+segments.join('/')+'?actor=999',{
   method,headers:{origin:'https://example.test','content-type':'application/json','x-firewall-actor':'999',...extra},body:body===undefined?undefined:JSON.stringify(body)
 }),{params:{path:segments}});
}

test('case-menu grants only exact guild dashboard access and signs the current session',async()=>{
 calls=[];assert.equal((await request()).status,200);
 assert.equal((await request([],'PUT',{enabled:false,actor:'999'})).status,200);
 const sent=calls.at(-1);const headers=new Headers(sent.options.headers);
 const claim=JSON.parse(Buffer.from(headers.get('x-cloudtix-actor').split('.')[0],'base64url'));
 assert.equal(claim.actor,session.user.id);assert.equal(claim.headers['x-dashboard-guild-access'],gid);
 assert.equal(JSON.parse(sent.options.body).actor,session.user.id);
 guildAccess=false;calls=[];assert.equal((await request()).status,403);assert.equal(calls.length,0);guildAccess=true;
 session=null;assert.equal((await request()).status,401);session={user:{id:'1303627964734246944'}};
});
test('Discord Check uses signed guild access and rejects other guilds and unsupported routes',async()=>{
 const control=(parts=[],method='GET',body,headers)=>request(parts,method,body,headers,'discord-control');
 calls=[];
 assert.equal((await control()).status,200);
 assert.equal((await control([],'PUT',{enabled:false,actor:'999'})).status,200);
 const claim=JSON.parse(Buffer.from(new Headers(calls.at(-1).options.headers).get('x-cloudtix-actor').split('.')[0],'base64url'));
 assert.equal(claim.actor,session.user.id);
 assert.equal(claim.headers['x-dashboard-guild-access'],gid);
 assert.equal((await control(['admin','servers'])).status,404);
 assert.equal((await control([],'PUT',{enabled:true},{origin:'https://evil.test'})).status,403);
 guildAccess=false;
 try { assert.equal((await control()).status,403); }
 finally { guildAccess=true; }
 assert.equal(calls.length,2);
});
test('server approvals require global permission and do not trust browser actors',async()=>{
 calls=[];assert.equal((await request(['admin','servers'])).status,403);
 assert.equal((await request(['admin','servers'],'POST',{guild_id:gid,approved:true,actor:'owner'})).status,403);
 assert.equal(calls.length,0);admin=true;
 assert.equal((await request(['admin','servers'],'POST',{guild_id:gid,approved:true,actor:'owner'})).status,200);
 const sent=calls.at(-1);assert.equal(JSON.parse(sent.options.body).actor,session.user.id);
 const claim=JSON.parse(Buffer.from(new Headers(sent.options.headers).get('x-cloudtix-actor').split('.')[0],'base64url'));
 assert.equal(claim.headers['x-dashboard-guild-access'],undefined);admin=false;
});
test('unknown shapes, cross-origin writes and large bodies are rejected before forwarding',async()=>{
 calls=[];assert.equal((await request(['unknown'])).status,404);
 assert.equal((await request([],'PUT',{enabled:true},{origin:'https://evil.test'})).status,403);
 assert.equal((await request([],'PUT',{enabled:true},{'content-type':'text/plain'})).status,415);
 assert.equal((await request([],'PUT',{text:'a'.repeat(17000)})).status,413);
 banned=true;assert.equal((await request()).status,403);banned=false;
 assert.equal(calls.length,0);
});

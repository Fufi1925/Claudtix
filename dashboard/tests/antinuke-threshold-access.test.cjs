require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{NextRequest}=require('next/server');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename,compile=Module._extensions['.ts'],load=Module._load,originalFetch=global.fetch;
let session={user:{id:'1303627964734246944'}},canManage=false,guildAccess=true,banned=false,admin=false,roleEdit=false,hasRole=false,calls=[];
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.join(root,name.slice(2)):name,...args)};
Module._load=function(name,...args){
  if(name==='next-auth/next')return {getServerSession:async()=>session};
  if(name==='@/lib/auth')return {authOptions:{}};
  if(name==='@/lib/website')return {websiteOrigin:()=> 'https://example.test'};
  if(name==='@/lib/guild-auth')return {
    fetchBanState:async()=>({banned}),isGlobalAdmin:()=>admin,isOwnerId:()=>false,hasTeamPermission:async()=>roleEdit,fetchTeamAccess:async()=>({roles:hasRole?[{key:"viewer"}]:[]}),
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
async function request(parts=[],method='GET',body,extra={}){
 const segments=['antinuke',gid,'thresholds',...parts];
 return route[method](new NextRequest('https://example.test/api/bot/'+segments.join('/')+'?actor=999',{
   method,headers:{origin:'https://example.test','content-type':'application/json','x-firewall-actor':'999',...extra},body:body===undefined?undefined:JSON.stringify(body)
 }),{params:{path:segments}});
}

test('threshold writes use the current server grant and sign only the session actor',async()=>{
 calls=[];const body={action:'ban',advanced:true,limit:2,window_seconds:120,actor:'999'};
 assert.equal((await request([],'PATCH',body)).status,200);
 const sent=calls.at(-1),headers=new Headers(sent.options.headers),claim=JSON.parse(Buffer.from(headers.get('x-cloudtix-actor').split('.')[0],'base64url'));
 assert.equal(claim.actor,session.user.id);assert.equal(JSON.parse(sent.options.body).actor,session.user.id);
 assert.equal(JSON.parse(sent.options.body).window_seconds,120);assert.equal(JSON.parse(sent.options.body).limit,2);
 guildAccess=false;calls=[];assert.equal((await request([],'PATCH',body)).status,403);assert.equal(calls.length,0);guildAccess=true;
 hasRole=true;assert.equal((await request([],'PATCH',body)).status,403);
 roleEdit=true;assert.equal((await request([],'PATCH',body)).status,200);hasRole=false;roleEdit=false;
});
test('threshold endpoint rejects wrong methods extra paths missing origin and non-JSON',async()=>{
 calls=[];assert.equal((await request()).status,404);assert.equal((await request(['extra'],'PATCH',{})).status,404);
 assert.equal((await request([],'PATCH',{},{origin:'https://evil.test'})).status,403);
 assert.equal((await request([],'PATCH',{},{origin:''})).status,403);
 assert.equal((await request([],'PATCH',{},{'content-type':'text/plain'})).status,415);
 assert.equal(calls.length,0);
 session=null;assert.equal((await request([],'PATCH',{})).status,401);session={user:{id:'1303627964734246944'}};
 banned=true;assert.equal((await request([],'PATCH',{})).status,403);banned=false;
});

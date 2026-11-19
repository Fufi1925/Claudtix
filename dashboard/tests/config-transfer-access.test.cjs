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
 const segments=['guilds',gid,'config','transfer',...parts];
 return route[method](new NextRequest('https://example.test/api/bot/'+segments.join('/')+'?actor=999',{
   method,headers:{origin:'https://example.test','content-type':'application/json','x-firewall-actor':'999',...extra},body:body===undefined?undefined:JSON.stringify(body)
 }),{params:{path:segments}});
}

test('configuration files require settings access for reads and writes and sign only the session actor',async()=>{
 calls=[];
 for(const [action,method,body] of [['catalog','GET'],['library','GET'],['files/'+rid,'GET'],['create','POST',{selection:{},actor:'999'}],['resolve','POST',{source:{code:'CT-test'}}],['plan','POST',{selection:{}}],['apply','POST',{selection:{}}],['files/'+rid,'DELETE']]) {
   assert.equal((await request(action.split('/'),method,body)).status,200);
   const sent=calls.at(-1),claim=JSON.parse(Buffer.from(new Headers(sent.options.headers).get('x-cloudtix-actor').split('.')[0],'base64url'));
   assert.equal(claim.actor,session.user.id);
   if(body)assert.equal(JSON.parse(sent.options.body).actor,session.user.id);
 }
 guildAccess=false;calls=[];assert.equal((await request(['library'])).status,403);assert.equal(calls.length,0);guildAccess=true;
 hasRole=true;assert.equal((await request(['library'])).status,403);assert.equal((await request(['apply'],'POST',{})).status,403);
 roleEdit=true;assert.equal((await request(['library'])).status,200);assert.equal((await request(['apply'],'POST',{})).status,200);
 roleEdit=false;canManage=true;assert.equal((await request(['catalog'])).status,200);canManage=false;hasRole=false;
});
test('transfer routes reject extra paths wrong methods missing origin non-JSON and unsigned callers',async()=>{
 calls=[];
 assert.equal((await request(['create'])).status,404);assert.equal((await request(['files',rid,'extra'])).status,404);
 assert.equal((await request(['files','../secret'])).status,404);
 assert.equal((await request(['apply'],'POST',{},{origin:'https://evil.test'})).status,403);
 assert.equal((await request(['apply'],'POST',{},{origin:''})).status,403);
 assert.equal((await request(['create'],'POST',{},{'content-type':'text/plain'})).status,415);
 assert.equal(calls.length,0);
 session=null;assert.equal((await request(['library'])).status,401);session={user:{id:'1303627964734246944'}};
 banned=true;assert.equal((await request(['library'])).status,403);banned=false;
});


test('export returns the decoded body and reports upstream timeout as a timeout',async()=>{
 const original=global.fetch;
 try{
   global.fetch=async()=>new Response('{"groups":[]}',{headers:{'content-type':'application/json','content-encoding':'gzip','content-length':'23'}});
   const result=await request(['catalog']);
   assert.equal(result.status,200);
   assert.equal(result.headers.has('Content-Length'),false);
   assert.deepEqual(await result.json(),{groups:[]});
   global.fetch=async()=>{throw new DOMException('timed out','TimeoutError');};
   const timeout=await request(['catalog']);
   assert.equal(timeout.status,504);
   assert.match((await timeout.json()).detail,/Exporteinstellungen/);
 }finally{global.fetch=original;}
});

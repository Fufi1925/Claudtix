require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{NextRequest}=require('next/server');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename,compile=Module._extensions['.ts'],load=Module._load,originalFetch=global.fetch;
let session={user:{id:'1303627964734246944'}},canManage=true,calls=[];
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.join(root,name.slice(2)):name,...args)};
Module._load=function(name,...args){
  if(name==='next-auth/next')return {getServerSession:async()=>session};
  if(name==='@/lib/auth')return {authOptions:{}};
  if(name==='@/lib/website')return {websiteOrigin:()=> 'https://example.test'};
  if(name==='@/lib/guild-auth')return {
    fetchBanState:async()=>({banned:false}),isGlobalAdmin:()=>true,isOwnerId:()=>true,
    verifyGuildAccess:async()=>session?{allowed:true}:{allowed:false,status:401,reason:'Sign in'},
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
 const segments=['partnerships',gid,...parts];
 return route[method](new NextRequest('https://example.test/api/bot/'+segments.join('/')+'?actor=999',{
   method,headers:{origin:'https://example.test','content-type':'application/json','x-firewall-actor':'999',...extra},body:body===undefined?undefined:JSON.stringify(body)
 }),{params:{path:segments}});
}
test('a global admin cannot partner a server they do not manage',async()=>{
 canManage=false;calls=[];
 assert.equal((await request()).status,403);
 assert.equal((await request(['requests'],'POST',{target_id:gid})).status,403);
 assert.equal(calls.length,0);canManage=true;
 session=null;assert.equal((await request()).status,401);session={user:{id:'1303627964734246944'}};
});
test('only known routes, JSON and same-origin writes are forwarded',async()=>{
 calls=[];
 assert.equal((await request(['unknown'])).status,404);
 assert.equal((await request(['requests',rid,'delete'],'POST',{})).status,404);
 assert.equal((await request(['requests','invalid','accept'],'POST',{})).status,404);
 assert.equal((await request(['requests'],'POST',{}, {origin:'https://attacker.test'})).status,403);
 assert.equal((await request([],'PUT',{}, {'content-type':'text/plain'})).status,415);
 assert.equal((await request(['requests'],'POST',{message:'x'.repeat(17000)})).status,413);
 assert.equal(calls.length,0);
});
test('reads and mutations derive actor from the session, never the browser',async()=>{
 calls=[];
 for(const [parts,method,body] of [[[],'GET'],[[],'PUT',{actor:'999',enabled:true}],[['requests'],'POST',{actor:'999',target_id:gid}],[['requests',rid,'accept'],'POST',{actor:'999'}]])assert.equal((await request(parts,method,body)).status,200);
 for(const call of calls){assert.equal(new URL(call.url).searchParams.get('actor'),session.user.id);assert.equal(new Headers(call.options.headers).get('X-Firewall-Actor'),session.user.id);}
 for(const call of calls.slice(1))assert.equal(JSON.parse(call.options.body).actor,session.user.id);
});

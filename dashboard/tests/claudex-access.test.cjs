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
async function request(parts=[],method='GET',body,extra={}){
 const segments=['claudex',...(parts[0]==='admin'?parts:[gid,...parts])];
 return route[method](new NextRequest('https://example.test/api/bot/'+segments.join('/')+'?actor=999',{
   method,headers:{origin:'https://example.test','content-type':'application/json','x-firewall-actor':'999',...extra},body:body===undefined?undefined:JSON.stringify(body)
 }),{params:{path:segments}});
}

test('Claudex requires a session and exact guild dashboard access, no Discord management role',async()=>{
 calls=[];assert.equal((await request()).status,200);
 assert.equal((await request([],'PATCH',{config:{enabled:false}})).status,200);
 const claim=JSON.parse(Buffer.from(new Headers(calls.at(-1).options.headers).get('x-cloudtix-actor').split('.')[0],'base64url'));
 assert.equal(claim.headers['x-dashboard-guild-access'],gid);assert.equal(claim.actor,session.user.id);
 guildAccess=false;calls=[];assert.equal((await request()).status,403);assert.equal(calls.length,0);guildAccess=true;
 session=null;assert.equal((await request()).status,401);session={user:{id:'1303627964734246944'}};
});
test('credit approvals require global admin permission, forged browser actor cannot grant credits',async()=>{
 calls=[];assert.equal((await request(['admin','requests'])).status,403);
 assert.equal((await request(['admin','requests',rid,'decision'],'POST',{approve:true,amount:9999,actor:'owner'})).status,403);
 assert.equal(calls.length,0);admin=true;
 assert.equal((await request(['admin','requests',rid,'decision'],'POST',{approve:true,amount:100,actor:'999'})).status,200);
 const claim=JSON.parse(Buffer.from(new Headers(calls.at(-1).options.headers).get('x-cloudtix-actor').split('.')[0],'base64url'));
 assert.equal(claim.actor,session.user.id);assert.equal(claim.headers['x-dashboard-guild-access'],undefined);admin=false;
});
test('Claudex endpoint shapes, same-origin checks, and file upload bounds',async()=>{
 calls=[];assert.equal((await request(['unknown'])).status,404);
 assert.equal((await request(['sources','not-an-id'],'DELETE')).status,404);
 assert.equal((await request(['sources'],'POST',{kind:'url',url:'https://example.com'},{origin:'https://attacker.test'})).status,403);
 assert.equal((await request(['sources'],'POST',{kind:'url'},{'content-type':'text/plain'})).status,415);
 assert.equal((await request(['sources'],'POST',{kind:'file',filename:'guide.txt',data:'a'.repeat(350000)})).status,200);
 const count=calls.length;
 assert.equal((await request(['sources'],'POST',{kind:'file',data:'a'.repeat(400000)})).status,413);
 assert.equal(calls.length,count);
});
test('bans and foreign guild proof cannot bypass tenant access',async()=>{
 calls=[];banned=true;assert.equal((await request()).status,403);banned=false;
 guildAccess=false;assert.equal((await request([],'GET',undefined,{'x-dashboard-guild-access':gid,'x-firewall-owner':'1'})).status,403);guildAccess=true;
 assert.equal(calls.length,0);
});

test('Claudex AI test and diagnostic reads require global premium management',async()=>{
 calls=[];admin=false;
 assert.equal((await request(['admin','test'])).status,403);
 assert.equal((await request(['admin','test'],'POST',{language:'de'})).status,403);
 assert.equal(calls.length,0);admin=true;
 assert.equal((await request(['admin','test'])).status,200);
 assert.equal((await request(['admin','test'],'POST',{language:'en'})).status,200);
 const claim=JSON.parse(Buffer.from(new Headers(calls.at(-1).options.headers).get('x-cloudtix-actor').split('.')[0],'base64url'));
 assert.equal(claim.actor,session.user.id);assert.equal(claim.headers['x-dashboard-guild-access'],undefined);
 const forwarded=JSON.parse(calls.at(-1).options.body);assert.deepEqual(forwarded,{language:'en',actor:session.user.id});admin=false;
});
test('Claudex tests reject cross-origin writes, arbitrary subroutes and unsupported methods',async()=>{
 admin=true;calls=[];
 try {
  assert.equal((await request(['admin','test'],'POST',{language:'de'},{origin:'https://attacker.test'})).status,403);
  assert.equal((await request(['admin','test','run'],'POST',{language:'de'})).status,404);
  assert.equal((await request(['admin','test'],'DELETE')).status,404);
  assert.equal(calls.length,0);
 }finally{admin=false}
});

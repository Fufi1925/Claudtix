require('./security-fixture.cjs');
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{NextRequest}=require('next/server');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename,compile=Module._extensions['.ts'],load=Module._load,originalFetch=global.fetch;
const me='100000000000000005',other='100000000000000004';
let team=null,calls=[];
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.join(root,name.slice(2)):name,...args)};
Module._load=function(name,...args){
  if(name==='next-auth/next')return {getServerSession:async()=>({user:{id:me}})};
  if(name==='@/lib/auth')return {authOptions:{}};
  if(name==='@/lib/website')return {websiteOrigin:()=>'https://example.test'};
  if(name==='@/lib/guild-auth')return {fetchBanState:async()=>({banned:false}),isGlobalAdmin:()=>false,isOwnerId:()=>false,
    fetchTeamAccess:async()=>team,hasTeamPermission:async(id,key)=>Boolean(team?.permissions.includes(key))};
  return load.call(this,name,...args);
};
Module._extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const route=require('../app/api/bot/[...path]/route.ts');
const {proxyPath,validProxySegments}=require('../lib/bff-path.ts');
global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response('{}',{headers:{'content-type':'application/json'}})};
test.after(()=>{global.fetch=originalFetch;Module._resolveFilename=resolve;Module._load=load;if(compile)Module._extensions['.ts']=compile;else delete Module._extensions['.ts']});
// `parts` sind bereits dekodiert, so wie Next sie der Route übergibt.
async function status(parts,method='GET',body){
  const response=await route[method](new NextRequest('https://example.test/api/bot/x',{method,headers:{origin:'https://example.test','content-type':'application/json'},body:body&&JSON.stringify(body)}),{params:{path:parts}});
  return response.status;
}
test('a segment can never reach a different backend path than the one authorized',async()=>{
  calls=[];team=null;
  for(const parts of [['premium','me','../accounts'],['premium','me','..','accounts'],['premium','x/%2e%2e/accounts'],['premium','me','%2e%2e','accounts'],
    ['premium','ac%63ounts'],['premium','acc\tounts'],['bot','../admin/backups'],['bot','..\\admin'],['bot','stats?actor=1'],['bot','stats#x'],['bot','','stats'],['bot','.','stats']]){
    assert.equal(validProxySegments(parts),false,JSON.stringify(parts));
    assert.equal(await status(parts),404,JSON.stringify(parts));
  }
  assert.equal(await status(['premium','me','../accounts/grant'],'POST',{user_id:me,lifetime:true}),404);
  assert.equal(await status(['premium','accounts ']),404);
  assert.equal(calls.length,0);
});
test('accepted segments keep their meaning, including spaces and unicode',()=>{
  const parts=['actions','1','custom-commands','grüße dich','a:b@c','v1..2','🎫'];
  assert.equal(validProxySegments(parts),true);
  const url=new URL('http://bot/api/v1/'+proxyPath(parts));
  assert.deepEqual(url.pathname.split('/').slice(3).map(decodeURIComponent),parts);
  assert.equal(url.search,'');
});
test('the own Premium status is bound to the signed-in account',async()=>{
  calls=[];team=null;
  assert.equal(await status(['premium','me',other]),403);
  assert.equal(await status(['premium','me']),404);
  assert.equal(calls.length,0);
  assert.equal(await status(['premium','me',me]),200);
  assert.ok(new URL(calls[0].url).pathname.endsWith('/premium/me/'+me));
});
const admin=[['accounts'],['accounts-v2'],['keys'],['codes'],['trials'],['admin','server-grants']];
const writes=[['accounts','grant'],['accounts','revoke'],['codes'],['codes','revoke'],['keys'],['revoke'],['delete'],['purge'],['trials','reset'],['requests','1','decide']];
test('Premium administration needs premium.manage, not just any team role',async()=>{
  calls=[];
  for(const value of [null,{is_owner:false,roles:[{key:'tester'}],permissions:['dashboard.access','tester.access'],accessible_guilds:null},
    {is_owner:false,roles:[{key:'premium_manager'}],permissions:['premium.manage'],accessible_guilds:['77']}]){
    team=value;
    for(const parts of admin)assert.equal(await status(['premium',...parts]),403,parts.join('/'));
    for(const parts of writes)assert.equal(await status(['premium',...parts],'POST',{}),403,parts.join('/'));
  }
  assert.equal(calls.length,0);
  team={is_owner:false,roles:[{key:'premium_manager'}],permissions:['premium.manage'],accessible_guilds:null};
  for(const parts of admin)assert.equal(await status(['premium',...parts]),200,parts.join('/'));
  for(const parts of writes)assert.equal(await status(['premium',...parts],'POST',{}),200,parts.join('/'));
});
test('account actions stay available and unknown Premium routes are closed',async()=>{
  team=null;
  for(const [parts,method] of [[['redeem'],'POST'],[['purchase-request'],'POST'],[['notice','dismiss'],'POST'],[['server-notice'],'GET'],[['server-notice','12','dismiss'],'POST'],[['codes','servers'],'GET'],[['codes','check'],'POST'],[['codes','redeem'],'POST']])
    assert.equal(await status(['premium',...parts],method,method==='POST'?{}:undefined),200,parts.join('/'));
  calls=[];assert.equal(await status(['premium','future-admin-route']),404);assert.equal(calls.length,0);
});

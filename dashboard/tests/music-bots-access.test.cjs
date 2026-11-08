require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const {NextRequest}=require('next/server');
const originalLoad=Module._load,originalFetch=global.fetch;
const actor='900000000000000001';let session={user:{id:actor}},admin=false,calls=[];
process.env.API_BASE_URL='https://synthetic-bot.example.test/api/v1';process.env.NEXTAUTH_URL='https://frontend.example.test';
Module._load=function(name,...args){
 if(name==='next-auth/next')return {getServerSession:async()=>session};
 if(name==='@/lib/auth')return {authOptions:{}};
 if(name==='@/lib/guild-auth')return {fetchBanState:async()=>({banned:false}),isGlobalAdmin:()=>admin,isOwnerId:()=>admin,verifyAdminAccess:async()=>({allowed:false,status:403,reason:'Owner required'}),hasTeamPermission:async()=>false};
 return originalLoad.call(this,name,...args);
};
const route=require('../app/api/bot/[...path]/route.ts');
global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response('{"ok":true}',{headers:{'content-type':'application/json'}})};
test.after(()=>{Module._load=originalLoad;global.fetch=originalFetch});
async function request(method='GET',body,suffix=[]){const segments=['admin','music-bots',...suffix];return route[method](new NextRequest('https://frontend.example.test/api/bot/'+segments.join('/'),{method,headers:{origin:'https://frontend.example.test','content-type':'application/json','x-firewall-actor':'forged'},body:body===undefined?undefined:JSON.stringify(body)}),{params:{path:segments}})}
test('anonymous and ordinary accounts cannot reach music token management',async()=>{
 session=null;assert.equal((await request()).status,401);
 session={user:{id:actor}};admin=false;
 for(const method of ['GET','POST','PATCH','DELETE'])assert.equal((await request(method,method==='POST'?{token:'synthetic credential'}:undefined,method==='PATCH'||method==='DELETE'?['900000000000000003']:[])).status,403);
 assert.equal(calls.length,0);
});
test('owner requests forward only the session actor with a body-bound assertion',async()=>{
 admin=true;calls=[];const response=await request('POST',{token:'synthetic bot token for bounded forwarding',actor:'forged'});
 assert.equal(response.status,200);assert.equal(calls.length,1);
 const headers=new Headers(calls[0].options.headers);assert.equal(headers.get('x-firewall-actor'),actor);
 const proof=JSON.parse(Buffer.from(headers.get('x-cloudtix-actor').split('.')[0],'base64url'));
 assert.equal(proof.actor,actor);assert.equal(proof.method,'POST');assert.equal(proof.path,'/api/v1/admin/music-bots');
 assert.equal(JSON.parse(calls[0].options.body).token,'synthetic bot token for bounded forwarding');
});
test('token payloads over 2 KiB never reach the bot or echo to the browser',async()=>{
 calls=[];const value='synthetic_sensitive_value_'.repeat(130);const response=await request('POST',{token:value});
 assert.equal(response.status,413);assert.equal(calls.length,0);assert(!((await response.text()).includes(value)));
});

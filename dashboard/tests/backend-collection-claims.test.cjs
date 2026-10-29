require('./security-fixture.cjs');
const {test}=require('node:test'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const Module=require('node:module');const originalLoad=Module._load, originalFetch=global.fetch;
const session={user:{id:'1303627964734246944'}};
process.env.DASHBOARD_API_KEY='synthetic-collection-key-not-production';
process.env.API_BASE_URL='https://backend.example.test/api/v1';
Module._load=function(name,...args){
 if(name==='next-auth/next')return {getServerSession:async()=>session};
 if(name==='@/lib/auth')return {authOptions:{}};
 if(name==='@/lib/guild-auth')return {fetchBanState:async()=>({banned:false}),isGlobalAdmin:()=>true,isOwnerId:()=>true};
 return originalLoad.call(this,name,...args);
};
const {NextRequest}=require('next/server');
const route=require('../app/api/bot/[...path]/route.ts');
test.after(()=>{Module._load=originalLoad;global.fetch=originalFetch});
test('collection claims match the actual canonical URL with and without a browser trailing slash',async()=>{
 const calls=[];
 global.fetch=async(input,init)=>{
  const url=new URL(input);const token=new Headers(init.headers).get('x-cloudtix-actor');
  const [payload,signature]=token.split('.');
  assert.equal(signature,crypto.createHmac('sha256',process.env.INTERNAL_ACTOR_SECRET).update('cloudtix:actor:v1.'+payload).digest('base64url'));
  const claim=JSON.parse(Buffer.from(payload,'base64url'));
  const valid=claim.path===url.pathname&&claim.query===url.search.slice(1)&&claim.method==='GET';
  calls.push({path:url.pathname,actor:claim.actor,redirect:init.redirect});
  return Response.json(valid?{servers:[],commands:[],guilds:[]}:{detail:'Invalid or expired internal assertion'},{status:valid?200:401});
 };
 for(const collection of ['servers','commands','guilds'])for(const slash of ['', '/']){
  const response=await route.GET(new NextRequest(`https://example.test/api/bot/${collection}${slash}?sort=name&actor=999`),{params:Promise.resolve({path:[collection]})});
  assert.equal(response.status,200,`${collection}${slash}: signed URL must match sent URL`);
 }
 assert.equal(calls.length,6);
 for(const call of calls){assert.ok(call.path.endsWith('/'));assert.equal(call.actor,session.user.id);assert.equal(call.redirect,'error');}
});

require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {NextRequest}=require('next/server');
const {discordConsentDeclined}=require('../lib/auth-errors.ts');
const {readAdminSnapshot}=require('../lib/admin-snapshot.ts');

test('Discord consent refusal ends the attempt without token exchange or a new session',async()=>{
 const saved=global.fetch,origin=process.env.NEXTAUTH_URL;
 process.env.NEXTAUTH_URL='https://frontend.example.test';let exchanges=0;
 global.fetch=async()=>{exchanges++;throw new Error('No network is needed for refusal')};
 try{
  const {GET}=require('../app/api/auth/[...nextauth]/route.ts');
  const response=await GET(new NextRequest('https://frontend.example.test/api/auth/callback/discord?error=access_denied&state=synthetic-state',{
   headers:{cookie:'__Secure-next-auth.callback-url='+encodeURIComponent('https://frontend.example.test/dashboard/admin')}}),{params:Promise.resolve({nextauth:['callback','discord']})});
  const target=new URL(response.headers.get('location'));
  assert.equal(target.pathname,'/auth/error');assert.equal(target.searchParams.get('error'),'ConsentDeclined');
  assert.equal(target.searchParams.get('next'),'/dashboard/admin');assert.equal(exchanges,0);
  assert(!response.headers.get('set-cookie').includes('session-token'));
  assert.match(response.headers.get('set-cookie'),/Max-Age=0/);
  const foreign=await GET(new NextRequest('https://frontend.example.test/api/auth/callback/discord?error=access_denied',{
   headers:{cookie:'next-auth.callback-url='+encodeURIComponent('https://attacker.example.test/')}}),{params:Promise.resolve({nextauth:['callback','discord']})});
  assert.equal(new URL(foreign.headers.get('location')).origin,'https://frontend.example.test');
  assert.equal(new URL(foreign.headers.get('location')).searchParams.get('next'),'/dashboard');
 }finally{global.fetch=saved;if(origin===undefined)delete process.env.NEXTAUTH_URL;else process.env.NEXTAUTH_URL=origin;}
});

test('actual callback failures and access bans remain distinct from consent refusal',()=>{
 for(const error of ['OAuthCallback','AccessDenied','invalid_client','server_error'])
  assert.equal(discordConsentDeclined(['callback','discord'],new URLSearchParams({error})),false);
 assert.equal(discordConsentDeclined(['callback','other'],new URLSearchParams({error:'access_denied'})),false);
 assert.equal(discordConsentDeclined(['callback','discord'],new URLSearchParams({error:'access_denied',code:'value'})),false);
});

test('admin totals survive an optional resource failure; fresh retries replace failed results',async()=>{
 const stats={active_servers:'125'},overview={totals:{servers:125}},config={global_notification:'unchanged'};
 let badGuilds=true;
 const sources={stats:async()=>stats,overview:async()=>overview,config:async()=>config,guilds:async()=>{if(badGuilds)throw Object.assign(new Error('No guild listing permission'),{status:403});return [{id:'123'}]}};
 const first=await readAdminSnapshot(sources);
 assert.equal(first.stats.value,stats);assert.equal(first.overview.value,overview);assert.equal(first.config.value,config);
 assert.equal(first.guilds.status,'rejected');badGuilds=false;
 const recovered=await readAdminSnapshot(sources);assert.deepEqual(recovered.guilds.value,[{id:'123'}]);
 const rejected=await readAdminSnapshot(Object.fromEntries(Object.keys(sources).map(key=>[key,async()=>{throw Object.assign(new Error('Denied'),{status:401})}])));
 assert(Object.values(rejected).every(value=>value.status==='rejected'),'authentication failures must not turn into allowed or invented zero data');
});

test('mismatched service keys return a bounded configuration failure, not a Discord sign-in error',async()=>{
 const saved=global.fetch,base=process.env.API_BASE_URL,vercel=process.env.VERCEL;
 process.env.API_BASE_URL='https://backend.example.test/api/v1';delete process.env.VERCEL;let calls=0;
 global.fetch=async()=>{calls++;return Response.json({detail:'Invalid API key.'},{status:401,headers:{'X-Cloudtix-Auth-Error':'api-key'}})};
 try{
  const {backendFetch}=require('../lib/backend-url.ts');
  for(let i=0;i<20;i++){
   const response=await backendFetch('https://backend.example.test/api/v1/admin/stats',{headers:{Authorization:'Bearer synthetic-bad'}});
   assert.equal(response.status,503);assert.equal(response.headers.get('retry-after'),'2');assert.equal(response.headers.get('cache-control'),'no-store');
  }
  assert.equal(calls,1);
  global.fetch=async()=>{calls++;return Response.json({active_servers:'125'})};
  const fixed=await backendFetch('https://backend.example.test/api/v1/admin/stats',{headers:{Authorization:'Bearer synthetic-correct'}});
  assert.equal(fixed.status,200);assert.equal(calls,2);
 }finally{global.fetch=saved;if(base===undefined)delete process.env.API_BASE_URL;else process.env.API_BASE_URL=base;if(vercel===undefined)delete process.env.VERCEL;else process.env.VERCEL=vercel;}
});

test('admin figures publish before a slow optional resource has finished',async()=>{
 let finish;const seen=[];
 const result=readAdminSnapshot({stats:async()=>({active_servers:'125'}),overview:async()=>({totals:{servers:125}}),config:async()=>({}),guilds:()=>new Promise(resolve=>{finish=resolve})},
  {stats:value=>seen.push(value.active_servers),overview:value=>seen.push(value.totals.servers)});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(seen,['125',125]);finish([]);assert.equal((await result).guilds.status,'fulfilled');
});

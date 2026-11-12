require('./security-fixture.cjs');
const {test,beforeEach,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const {NextRequest}=require('next/server');
process.env.NEXTAUTH_URL='https://cloudtix.vercel.app';
process.env.API_BASE_URL='https://backend.example.test/api/v1';
process.env.VERCEL='1';
process.env.DASHBOARD_API_KEY='Synthetic-verification-service-G7p4A8m2C9v0R3z6J1b5';
process.env.DISCORD_CLIENT_ID='111111111111111111';
process.env.DISCORD_CLIENT_SECRET='Synthetic-discord-secret';
const {verificationClientIp,VERIFY_STATE_COOKIE,VERIFY_CHALLENGE_COOKIE}=require('../lib/verification-security.ts');
const {createVerifyState}=require('../lib/verification-oauth.ts');
const start=require('../app/api/verify/start/route.ts');
const security=require('../app/api/verify/security/route.ts');
const callback=require('../app/api/verify/callback/route.ts');
const origin=process.env.NEXTAUTH_URL,guild='111111111111111111',originalFetch=global.fetch;
beforeEach(()=>{global.fetch=async()=>{throw Error('No external request allowed in tests')};process.env.VERCEL='1';delete process.env.VERIFY_TRUSTED_IP_HEADER;});
afterEach(()=>{global.fetch=originalFetch;});
function request(url,options={}){return new NextRequest(url,{...options,headers:new Headers(options.headers)});}

test('Vercel verification ignores a retired Cloudflare header and spoofed generic forwarding',()=>{
 process.env.VERIFY_TRUSTED_IP_HEADER='cf-connecting-ip';
 const headers={'cf-connecting-ip':'1.1.1.1','x-forwarded-for':'9.9.9.9','x-real-ip':'4.4.4.4','x-vercel-forwarded-for':'8.8.8.8'};
 assert.equal(verificationClientIp(request(origin,{headers})),'8.8.8.8');
 delete headers['x-vercel-forwarded-for'];assert.equal(verificationClientIp(request(origin,{headers})),'');
 headers['x-vercel-forwarded-for']='8.8.8.8, 1.1.1.1';assert.equal(verificationClientIp(request(origin,{headers})),'');
 headers['x-vercel-forwarded-for']='2606:4700:4700::1111';assert.equal(verificationClientIp(request(origin,{headers})),'2606:4700:4700::1111');
});
test('self-hosted verification still requires an explicit single trusted proxy header',()=>{
 delete process.env.VERCEL;
 const req=request(origin,{headers:{'x-forwarded-for':'8.8.8.8','x-verified-proxy-ip':'1.1.1.1'}});
 assert.equal(verificationClientIp(req),'');process.env.VERIFY_TRUSTED_IP_HEADER='x-verified-proxy-ip';assert.equal(verificationClientIp(req),'1.1.1.1');
});
test('old aliases reach the canonical host before an OAuth cookie is created',async()=>{
 const response=await start.GET(request(`https://old-alias.example.test/api/verify/start?guild=${guild}&lang=de`));
 const target=new URL(response.headers.get('location'));assert.equal(target.origin,origin);assert.equal(target.pathname,'/api/verify/start');
 assert.equal(target.searchParams.get('guild'),guild);assert.equal(target.searchParams.get('lang'),'de');assert.equal(response.headers.get('set-cookie'),null);
});
test('canonical start uses the same callback origin and a secure browser-bound state cookie',async()=>{
 global.fetch=async url=>Response.json(String(url).includes('oauth-policy')?{scopes:['identify','guilds']}:{user_pull_enabled:false});
 const response=await start.GET(request(`${origin}/api/verify/start?guild=${guild}&lang=de`));const target=new URL(response.headers.get('location'));
 assert.equal(target.origin,'https://discord.com');assert.equal(target.searchParams.get('redirect_uri'),origin+'/api/verify/callback');
 assert.equal(target.searchParams.get('scope'),'identify guilds');assert.equal(response.cookies.get(VERIFY_STATE_COOKIE).value,target.searchParams.get('state'));
 assert.match(response.headers.get('set-cookie'),/HttpOnly/);assert.match(response.headers.get('set-cookie'),/Secure/);
});
test('OAuth callback forwards canonical website and platform IP in its server-selected completion',async()=>{
 const state=createVerifyState(guild,'de','identify guilds');let completion;
 global.fetch=async(url,init)=>{
  const value=String(url);
  if(value==='https://discord.com/api/v10/oauth2/token')return Response.json({access_token:'synthetic-access',refresh_token:'synthetic-refresh',scope:'identify guilds'});
  if(value==='https://discord.com/api/v10/users/@me')return Response.json({id:'222222222222222222',username:'Synthetic'});
  if(value.startsWith('https://discord.com/api/v10/users/@me/guilds'))return Response.json([{id:guild,name:'Synthetic guild'}]);
  assert.equal(value,process.env.API_BASE_URL+'/verify/oauth/complete');completion=JSON.parse(init.body);assert(new Headers(init.headers).has('x-cloudtix-actor'));
  return Response.json({status:'pending',challenge_token:'synthetic-private-challenge'});
 };
 const response=await callback.GET(request(`${origin}/api/verify/callback?code=synthetic-code&state=${encodeURIComponent(state)}`,{headers:{cookie:`${VERIFY_STATE_COOKIE}=${state}`,'x-vercel-forwarded-for':'8.8.8.8','cf-connecting-ip':'1.1.1.1'}}));
 assert.equal(completion.client_ip,'8.8.8.8');assert.equal(completion.website_origin,origin);
 assert.equal(new URL(response.headers.get('location')).pathname,`/verify/${guild}/security`);
 assert.equal(response.cookies.get(VERIFY_CHALLENGE_COOKIE).value,'synthetic-private-challenge');
});
test('solve ignores browser-supplied origin, client IP and success flags',async()=>{
 let sent;
 global.fetch=async(url,init)=>{assert.equal(String(url),process.env.API_BASE_URL+'/verify/oauth/security/solve');sent=JSON.parse(init.body);assert(new Headers(init.headers).has('x-cloudtix-actor'));return Response.json({status:'pending',reason:'browser_failed',remaining_attempts:4});};
 const response=await security.POST(request(origin+'/api/verify/security',{method:'POST',headers:{origin,cookie:`${VERIFY_CHALLENGE_COOKIE}=synthetic-private-challenge`,'x-vercel-forwarded-for':'8.8.8.8'},body:JSON.stringify({guild_id:guild,website_origin:'https://attacker.example',client_ip:'1.1.1.1',success:true,browser_token:'synthetic-widget-receipt'})}));
 assert.equal(sent.website_origin,origin);assert.equal(sent.client_ip,'8.8.8.8');assert.equal(sent.success,undefined);
 assert.equal((await response.json()).reason,'browser_failed');assert.equal(response.headers.get('cache-control'),'no-store');
});
test('cross-origin submits and missing sessions remain blocked without backend calls',async()=>{
 const forged=await security.POST(request(origin+'/api/verify/security',{method:'POST',headers:{origin:'https://attacker.example'},body:'{}'}));assert.equal(forged.status,403);
 const expired=await security.GET(request(origin+`/api/verify/security?guild=${guild}`));assert.equal(expired.status,410);
});

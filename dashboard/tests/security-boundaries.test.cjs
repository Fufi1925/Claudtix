require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {encode}=require('next-auth/jwt');
const {getDiscordAccessToken}=require('../lib/server-discord-token.ts');
const {DASHBOARD_AUTH_VERSION}=require('../lib/discord-oauth.ts');
const {signedActorHeader}=require('../lib/internal-claims.ts');
const {trustedIngress}=require('../lib/trusted-ingress.ts');
const {boundedStream}=require('../lib/bounded-stream.ts');
const {consentToken,extendedConsent}=require('../lib/oauth-consent.ts');

test('encrypted chunked cookies still supply a server token, never a public session token',async()=>{
  process.env.NEXTAUTH_URL='https://example.test';
  const token=await encode({secret:process.env.NEXTAUTH_SECRET,token:{sub:'111',accessToken:'synthetic-private-access',authVersion:DASHBOARD_AUTH_VERSION}});
  const request=new Request('https://example.test/api/private',{headers:{cookie:`__Secure-next-auth.session-token.0=${token.slice(0,100)}; __Secure-next-auth.session-token.1=${token.slice(100)}`}});
  const session={user:{id:'111'},hasDiscordToken:true};
  assert.equal(await getDiscordAccessToken(session,request),'synthetic-private-access');
  assert.equal(await getDiscordAccessToken({...session,revoked:true},request),undefined);
  assert.equal(await getDiscordAccessToken({...session,user:{id:'222'}},request),undefined);
  assert.equal(await getDiscordAccessToken({...session,hasDiscordToken:false},request),undefined);
  assert.equal(await getDiscordAccessToken(session,new Request('https://example.test')),undefined);
});
test('internal assertions bind exact action, body and authenticated actor with independent HMAC',async()=>{
  const url=new URL('https://backend.test/api/v1/actions/123/ban?actor=111');
  const value=await signedActorHeader(url,'POST','111',false,{},'{"actor":"111"}');
  const [payload,signature]=value.split('.');
  const expected=crypto.createHmac('sha256',process.env.INTERNAL_ACTOR_SECRET).update('cloudtix:actor:v1.'+payload).digest('base64url');
  assert.equal(signature,expected);
  const claim=JSON.parse(Buffer.from(payload,'base64url'));
  assert.equal(claim.path,url.pathname);assert.equal(claim.query,'actor=111');assert.equal(claim.actor,'111');
  assert.equal(claim.body,crypto.createHash('sha256').update('{"actor":"111"}').digest('hex'));
  assert.equal(claim.exp-claim.iat,30);assert.equal(claim.owner,false);
});
test('consent is minimal without a valid unexpired explicit opt-in',()=>{
  const token=consentToken(true);assert.equal(extendedConsent(token),true);
  assert.equal(extendedConsent(consentToken(false)),false);
  assert.equal(extendedConsent(token+'a'),false);assert.equal(extendedConsent('true'),false);
  const now=Date.now;Date.now=()=>now()+601000;
  try{assert.equal(extendedConsent(token),false)}finally{Date.now=now}
});
test('untrusted forwarding headers never determine IP or owner identity',()=>{
  const old=process.env.VERCEL;delete process.env.VERCEL;
  const spoof=new Headers({'cf-connecting-ip':'127.0.0.1','x-real-ip':'1.1.1.1','x-forwarded-for':'2.2.2.2','x-firewall-owner':'1'});
  assert.deepEqual(trustedIngress(spoof),{ip:'unknown',country:''});
  process.env.VERCEL='1';assert.deepEqual(trustedIngress(spoof),{ip:'unknown',country:''});
  spoof.set('x-vercel-forwarded-for','2001:db8::1');assert.equal(trustedIngress(spoof).ip,'2001:db8::1');
  spoof.set('x-vercel-forwarded-for','127.0.0.1, 2.2.2.2');assert.equal(trustedIngress(spoof).ip,'unknown');
  if(old===undefined)delete process.env.VERCEL;else process.env.VERCEL=old;
});
test('streaming uploads stop and cancel their source when actual bytes exceed the cap',async()=>{
  let cancelled=false;
  const source=new ReadableStream({start(c){c.enqueue(new Uint8Array(3));c.enqueue(new Uint8Array(3));},cancel(){cancelled=true}});
  const reader=boundedStream(source,4,1000).getReader();
  assert.equal((await reader.read()).value.byteLength,3);
  await assert.rejects(reader.read(),/limit|transport/);assert.equal(cancelled,true);
});


test('verification states require their independent secret and reject tampering and expiry',()=>{
  const {createVerifyState,readVerifyState}=require('../lib/verification-oauth.ts');
  const original=process.env.VERIFICATION_OAUTH_SECRET;
  try {
    delete process.env.VERIFICATION_OAUTH_SECRET;
    assert.throws(()=>createVerifyState('111'));
    process.env.VERIFICATION_OAUTH_SECRET=process.env.NEXTAUTH_SECRET;
    assert.throws(()=>createVerifyState('111'));
    process.env.VERIFICATION_OAUTH_SECRET=original;
    const state=createVerifyState('111');
    assert.equal(readVerifyState(state).guildId,'111');
    assert.equal(readVerifyState(state+'x'),null);
    const now=Date.now;Date.now=()=>now()+601000;
    try { assert.equal(readVerifyState(state),null); } finally { Date.now=now; }
  } finally { process.env.VERIFICATION_OAUTH_SECRET=original; }
});

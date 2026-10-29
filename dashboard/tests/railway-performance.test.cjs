require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function load(name,globals={}) {
 const fixture={exports:{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib',name),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:fixture,exports:fixture.exports,require,Response,Request,Uint8Array,...globals});
 return fixture.exports;
}
const {validatePrivateJson}=load('private-json-validator.ts');
function upstream(body='x'.repeat(5000),headers={}) {return new Response(JSON.stringify({fixture:body}),{headers:{'content-type':'application/json','content-length':String(Buffer.byteLength(JSON.stringify({fixture:body}))),...headers}})}
test('private validators separate user/server/data version and require revalidation',async()=>{
 const req=new Request('http://local.invalid');
 const first=await validatePrivateJson(req,upstream(),'actor-A','guild-1');const etag=first.headers.get('etag');
 assert.match(first.headers.get('cache-control'),/^private, no-cache/);
 assert.match(first.headers.get('vary'),/Cookie/);
 const second=await validatePrivateJson(new Request(req,{headers:{'if-none-match':etag}}),upstream(),'actor-A','guild-1');
 assert.equal(second.status,304);assert.equal(await second.text(),'');assert.equal(second.headers.get('content-length'),null);
 for(const [actor,guild,body]of [['actor-B','guild-1','x'.repeat(5000)],['actor-A','guild-2','x'.repeat(5000)],['actor-A','guild-1','changed'.repeat(1000)]]) {
  const response=await validatePrivateJson(new Request(req,{headers:{'if-none-match':etag}}),upstream(body),actor,guild);
  assert.equal(response.status,200);assert.notEqual(response.headers.get('etag'),etag);
 }
});
test('files, small/error/encoded/oversize responses retain streaming and no-store defaults',async()=>{
 const req=new Request('http://local.invalid');
 for(const response of [upstream('small'),new Response('denied',{status:403}),upstream(undefined,{'content-disposition':'attachment'}),upstream(undefined,{'content-encoding':'gzip'}),upstream('x'.repeat(600000))]) {
  assert.equal(await validatePrivateJson(req,response,'actor','target'),null);assert.equal(response.bodyUsed,false);
 }
});
function browser() {
 const timers=new Map(),listeners=new Set();let id=0;
 const document={hidden:false,addEventListener:(_,fn)=>listeners.add(fn),removeEventListener:(_,fn)=>listeners.delete(fn)};
 const window={setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:id=>timers.delete(id)};
 const change=hidden=>{document.hidden=hidden;for(const fn of listeners)fn()};
 return {timers,listeners,document,window,change,...load('visible-polling.ts',{document,window})};
}
const settle=async()=>{for(let i=0;i<5;i++)await Promise.resolve()};
test('hidden polling stops HTTP/timers, resumes immediately and cleans up',async()=>{
 const b=browser();let calls=0;const stop=b.startVisiblePolling(async()=>{calls++},30000);await settle();
 assert.equal(calls,1);assert.equal(b.timers.size,1);
 b.change(true);assert.equal(b.timers.size,0);assert.equal(calls,1);
 b.change(false);await settle();assert.equal(calls,2);
 stop();assert.equal(b.listeners.size,0);assert.equal(b.timers.size,0);
});
test('parallel visibility events cannot overlap an in-flight poll or restart after unmount',async()=>{
 const b=browser();let calls=0,release;const stop=b.startVisiblePolling(()=>{calls++;return new Promise(resolve=>release=resolve)},2000);
 b.change(false);b.change(false);assert.equal(calls,1);stop();release();await settle();
 assert.equal(b.timers.size,0);assert.equal(b.listeners.size,0);
});
test('unexpected request errors back off without an unhandled rejection',async()=>{
 const b=browser();const stop=b.startVisiblePolling(async()=>{throw Error('offline fixture')},2000);await settle();
 assert.equal([...b.timers.values()][0].ms,4000);stop();
});
test('immutable brand URLs match actual GIF bytes and preserve image content',async()=>{
 const crypto=require('node:crypto'),assets=require('../lib/brand-asset-manifest.json'),config=require('../next.config.js');
 const headers=await config.headers(),rewrites=await config.rewrites();
 for(const [name,entry]of Object.entries(assets)) {
  const bytes=fs.readFileSync(path.join(__dirname,'../public',name));assert.equal(bytes.subarray(0,3).toString(),'GIF');
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16),entry.hash);
  const url=`/brand-assets/${entry.hash}/${entry.slug}`;assert.equal(rewrites.find(x=>x.source===url).destination,'/'+encodeURIComponent(name));
  assert.match(headers.find(x=>x.source===url).headers[0].value,/immutable/);
 }
 assert.ok(!headers.some(x=>x.source.startsWith('/api')&&x.headers.some(h=>h.key==='Cache-Control'&&h.value.includes('public'))));
});

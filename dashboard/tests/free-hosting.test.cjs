require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const http = require('node:http');
const { validate } = require('../scripts/vercel-preflight.cjs');
const valid = { VERCEL:'1', VERCEL_GIT_COMMIT_REF:'main', CLOUDTIX_VERCEL_ACTIVATED:'1', NEXTAUTH_URL:'https://frontend.example.test', API_BASE_URL:'https://backend.example.test/api/v1', NEXTAUTH_SECRET:'x'.repeat(40), DASHBOARD_API_KEY:'y'.repeat(40), DISCORD_CLIENT_ID:'111111111111111111', DISCORD_CLIENT_SECRET:'synthetic' };
function backend(env, fetch) {
  const Module = require('node:module');
  Module._extensions['.ts'] ||= (mod,file) => mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } }).outputText, file);
  const module = { exports:{} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/backend-url.ts'),'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText, { module, exports:module.exports, process:{env}, URL, AbortSignal, Headers, Response, ReadableStream, Uint8Array, fetch, require(name) { if (name === './internal-claims') return require('../lib/internal-claims.ts'); if (name === './backend-request-url') return require('../lib/backend-request-url.ts'); throw new Error('Unexpected dependency: '+name); } });
  return module.exports;
}
test('browser API uses the BFF without reading server-only backend configuration', async () => {
  const module = { exports:{} }; let calls=0;
  const noop=()=>{};
  const request=async(url,init)=>{calls++;assert.equal(url,'/api/bot/bot/info');assert.equal(init.headers.has('authorization'),false);return new Response('{"ok":true}',{headers:{'content-type':'application/json'}})};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/api.ts'),'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText, { module,exports:module.exports,window:{},process:{env:{VERCEL:'1'}},Headers,AbortSignal,URLSearchParams,console,
    require(name) {
      if(name==='@/lib/backend-url') return {backendApiBaseUrl(){throw new Error('Server configuration accessed in browser')},backendFetch(){throw new Error('Direct backend access')}};
      if(name==='@/lib/security-fetch') return {fetchSecurityRead:(url,init)=>request(url,init)};
      if(name==='./role-impact') return {roleProjection:noop};
      if(name==='@/lib/cloudy-events') return {notifyCloudySettingsSaved:noop,observeCloudySettingsState:noop};
      return {};
    },
    fetch:request });
  const result=await module.exports.api.getBotInfo();assert.equal(result.ok,true);assert.equal(calls,1);
});
test('Vercel deploy requires explicit activation and main branch; local/container builds stay valid', () => {
  validate({}); validate(valid);
  for(const change of [{CLOUDTIX_VERCEL_ACTIVATED:''},{VERCEL_GIT_COMMIT_REF:'kostenlos'},{VERCEL_GIT_COMMIT_REF:'backup/main-safe'}, {NEXT_PUBLIC_DASHBOARD_API_KEY:'synthetic'}]) assert.throws(()=>validate({...valid,...change}));
  assert.equal(JSON.parse(fs.readFileSync(path.join(__dirname,'../vercel.json'))).git.deploymentEnabled,false);
});
test('invalid HTTPS backend/canonical URL fail closed without exposing values', () => {
  for(const value of ['http://backend.example.test/api/v1','https://user:password@backend.example.test/api/v1','https://backend.example.test/api/v1?token=secret','https://worker.railway.internal/api/v1','https://127.0.0.1/api/v1']) {
    assert.throws(()=>validate({...valid,API_BASE_URL:value}));
    assert.throws(()=>backend({...valid,API_BASE_URL:value},fetch).backendApiBaseUrl());
  }
});
test('local split transport preserves binary bytes and auth; redirects are not followed and writes not retried', async () => {
  let writes=0,redirectTarget=0;
  const bytes=Buffer.from([0,255,1,2,128,99]);
  const server=http.createServer(async(req,res)=>{
    if(req.url==='/api/v1/file') { assert.equal(req.headers.authorization,'Bearer synthetic'); res.setHeader('content-disposition','attachment; filename=test.zip'); return res.end(bytes); }
    if(req.url==='/api/v1/redirect') { res.writeHead(302,{location:'/api/v1/target'}); return res.end(); }
    if(req.url==='/api/v1/target') redirectTarget++;
    if(req.method==='POST') { writes++; res.writeHead(503); }
    res.end('{}');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}/api/v1`;
  const api=backend({API_BASE_URL:base},fetch);
  try {
    const response=await api.backendFetch(base+'/file',{headers:{Authorization:'Bearer synthetic'}});
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
    assert.match(response.headers.get('content-disposition'),/test.zip/);
    await assert.rejects(api.backendFetch(base+'/redirect'));
    assert.equal(redirectTarget,0);
    assert.equal((await api.backendFetch(base+'/write',{method:'POST',body:'{}'})).status,503);
    assert.equal(writes,1);
    await assert.rejects(api.backendFetch('https://untrusted.example.test/api/v1'));
  } finally { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); }
});
test('backend transport has a real timeout and preserves shorter caller deadlines', async () => {
  let options;
  const api=backend({API_BASE_URL:'http://localhost:8080/api/v1'},async(_url,init)=>{options=init;return new Response('{}')});
  await api.backendFetch('http://localhost:8080/api/v1/test');
  assert.ok(options.signal);assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
  const signal=AbortSignal.timeout(10);
  await api.backendFetch('http://localhost:8080/api/v1/test',{signal});
  assert.equal(options.signal,signal);
});
test('existing FastAPI collection URLs are canonical before the first GET', async () => {
  const calls=[];
  const api=backend({API_BASE_URL:'http://localhost:8080/api/v1'},async(url,init)=>{calls.push([url,init]);return new Response('[]')});
  for(const path of ['guilds','commands','servers']) {
    await api.backendFetch(`http://localhost:8080/api/v1/${path}?actor=fixture`);
    assert.equal(calls.at(-1)[0],`http://localhost:8080/api/v1/${path}/?actor=fixture`);
    assert.equal(calls.at(-1)[1].redirect,'error');
  }
  assert.equal(calls.length,3);
});
test('compressed RP transport retains private validator length without truncating oversized streams', async () => {
  for(const size of [5000,600000]) {
    const body='x'.repeat(size);
    const api=backend({API_BASE_URL:'http://localhost:8080/api/v1'},async()=>new Response(body,{headers:{'content-type':'application/json','content-encoding':'gzip','content-length':'50'}}));
    const response=await api.backendFetch('http://localhost:8080/api/v1/rp-assistant/111111111111111111');
    assert.equal(response.headers.get('content-encoding'),null);
    assert.equal(response.headers.get('content-length'),size<=512*1024?String(size):null);
    assert.equal(await response.text(),body);
  }
});

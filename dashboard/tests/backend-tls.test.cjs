require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),https=require('node:https'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),{execFileSync}=require('node:child_process');
const {getGlobalDispatcher,setGlobalDispatcher}=require('undici');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-pinned-tls-'));
fs.writeFileSync(path.join(fixture,'template.py'),"TLS_BUNDLE = ''\n");
const python=process.env.CLOUDTIX_TEST_PYTHON||'python3';
for(const name of ['a','b'])execFileSync(python,[path.resolve('../hosting/cpu_fix/prepare_tls_entry.py'),'--starter',path.join(fixture,'template.py'),'--output',path.join(fixture,name),'--hostname','localhost','--port','40254'],{stdio:'pipe'});
const material=name=>JSON.parse(fs.readFileSync(path.join(fixture,name,'private-tls-material.json')));
const module_={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/backend-tls.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:module_,exports:module_.exports,require,process,URL,Date});
const {configureBackendTls}=module_.exports;
function server(name){const m=material(name);return https.createServer({key:m.key,cert:m.certificate},(req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,auth:req.headers.authorization||null}))})}
async function listen(server){await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return `https://localhost:${server.address().port}`}
test('the private CA is verified and trusted only for the exact bot host and port',async()=>{
 const a=server('a'),b=server('b'),old=getGlobalDispatcher();const saved={...process.env};let agent;
 try{
  const originA=await listen(a),originB=await listen(b);
  process.env.API_BASE_URL=originA+'/api/v1';process.env.BACKEND_TLS_CA_CERT=material('a').certificate;
  configureBackendTls();agent=getGlobalDispatcher();
  const r=await fetch(originA,{headers:{Authorization:'Bearer synthetic-fixture'}});
  assert.deepEqual(await r.json(),{ok:true,auth:'Bearer synthetic-fixture'});
  await assert.rejects(fetch(originB)); // The configured CA is NOT a global trust bypass.
  await agent.close();setGlobalDispatcher(old);
  process.env.API_BASE_URL=originB+'/api/v1';configureBackendTls();agent=getGlobalDispatcher();
  await assert.rejects(fetch(originB)); // Correct hostname, wrong certificate authority.
  process.env.API_BASE_URL=originA.replace('localhost','127.0.0.1')+'/api/v1';
  assert.throws(()=>configureBackendTls(),/hostname|validity/);
 }finally{
  if(agent!==old)await agent.close();setGlobalDispatcher(old);
  for(const key of ['API_BASE_URL','BACKEND_TLS_CA_CERT']){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key]}
  await Promise.all([a,b].map(s=>new Promise(resolve=>{s.closeAllConnections();s.close(resolve)})));
  fs.rmSync(fixture,{recursive:true,force:true});
 }
});

require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),https=require('node:https'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {getGlobalDispatcher,setGlobalDispatcher}=require('undici');
const {NextRequest}=require('next/server');

test('the separate Node middleware worker establishes verified backend TLS before firewall checks',async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-middleware-tls-'));
  const saved={...process.env},previous=getGlobalDispatcher();let server,agent;
  try {
    fs.writeFileSync(path.join(root,'template.py'),"TLS_BUNDLE = ''\n");
    execFileSync(process.env.CLOUDTIX_TEST_PYTHON||'python3',[path.resolve('../hosting/cpu_fix/prepare_tls_entry.py'),'--starter',path.join(root,'template.py'),'--output',path.join(root,'cert'),'--hostname','localhost','--port','40254'],{stdio:'pipe'});
    const material=JSON.parse(fs.readFileSync(path.join(root,'cert/private-tls-material.json')));
    let checked=0;
    server=https.createServer({key:material.key,cert:material.certificate},(req,res)=>{
      const chunks=[];req.on('data',chunk=>chunks.push(chunk));req.on('end',()=>{
        assert.equal(req.url,'/api/v1/firewall/check');
        assert.equal(req.headers.authorization,'Bearer '+process.env.DASHBOARD_API_KEY);
        const [payload,signature]=req.headers['x-cloudtix-actor'].split('.');
        assert.equal(signature,crypto.createHmac('sha256',process.env.INTERNAL_ACTOR_SECRET).update('cloudtix:actor:v1.'+payload).digest('base64url'));
        const claim=JSON.parse(Buffer.from(payload,'base64url'));
        assert.equal(claim.body,crypto.createHash('sha256').update(Buffer.concat(chunks)).digest('hex'));
        checked++;res.setHeader('content-type','application/json');res.end('{"allowed":true}');
      });
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    delete process.env.VERCEL;
    process.env.API_BASE_URL=`https://localhost:${server.address().port}/api/v1`;
    process.env.BACKEND_TLS_CA_CERT=material.certificate;
    process.env.DASHBOARD_API_KEY=crypto.randomBytes(48).toString('base64url');
    process.env.NEXTAUTH_URL='https://frontend.example.test';process.env.WARTUNG='false';
    const module=require('../middleware.ts');
    assert.equal(module.config.runtime,'nodejs','private CA transport cannot execute in Edge');
    const response=await module.default(new NextRequest('https://frontend.example.test/api/bot/admin/config'));
    agent=getGlobalDispatcher();
    assert.equal(response.status,401,'successful firewall transport must reach the actual anonymous-session rejection');
    assert.equal(checked,1);
    const {configureBackendTls}=require('../lib/backend-tls.ts');
    configureBackendTls();assert.equal(getGlobalDispatcher(),agent,'repeated requests must reuse their owned transport');
    process.env.BACKEND_TLS_CA_CERT='INVALID_SYNTHETIC_CERTIFICATE';
    const failed=await module.default(new NextRequest('https://frontend.example.test/api/bot/admin/config'));
    assert.equal(failed.status,503,'invalid CA must remain fail-closed');
    assert.equal(checked,1);
  } finally {
    if(agent&&agent!==previous)await agent.close();setGlobalDispatcher(previous);
    for(const key of ['VERCEL','API_BASE_URL','BACKEND_TLS_CA_CERT','DASHBOARD_API_KEY','NEXTAUTH_URL','WARTUNG']){
      if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];
    }
    if(server)await new Promise(resolve=>{server.closeAllConnections();server.close(resolve)});
    fs.rmSync(root,{recursive:true,force:true});
  }
});

require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),crypto=require('node:crypto');
const load=Module._load,css=Module._extensions['.css'];let session={user:{id:'223456789012345678'}},calls=[];
Module._extensions['.css']=()=>{};
Module._load=function(name,...args){
 if(name==='next-auth/next')return {getServerSession:async()=>session};
 if(name==='next/navigation')return {redirect:url=>{throw Error('redirect:'+url)}};
 if(name==='@/lib/auth')return {authOptions:{}};
 if(name==='@/lib/backend-url')return {backendApiBaseUrl:()=> 'https://backend.example.test/api/v1',backendFetch:async(url,options)=>{calls.push({url,options});return Response.json({detail:'No transcript access'},{status:403})}};
 return load.call(this,name,...args);
};
const page=require('../app/Tickets/Transkript/[ticketId]/page.tsx').default;
test.after(()=>{Module._load=load;if(css)Module._extensions['.css']=css;else delete Module._extensions['.css']});
test('a transcript request uses the verified backend transport and a real actor-bound HMAC',async()=>{
 calls=[];await page({params:Promise.resolve({ticketId:'323456789012345678'})});assert.equal(calls.length,1);
 const {url,options}=calls[0];const [payload,signature]=options.headers['X-Cloudtix-Actor'].split('.');
 assert.equal(signature,crypto.createHmac('sha256',process.env.INTERNAL_ACTOR_SECRET).update('cloudtix:actor:v1.'+payload).digest('base64url'));
 const claim=JSON.parse(Buffer.from(payload,'base64url'));assert.equal(claim.actor,session.user.id);assert.equal(claim.path,url.pathname);assert.equal(claim.query,'actor='+session.user.id);assert.equal(claim.method,'GET');assert.equal(claim.owner,false);
});
test('anonymous users and invalid transcript IDs never reach the backend',async()=>{
 calls=[];const saved=session;session=null;await assert.rejects(page({params:Promise.resolve({ticketId:'323456789012345678'})}),/redirect:/);session=saved;
 await page({params:Promise.resolve({ticketId:'invalid'})});assert.equal(calls.length,0);
});

require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function fixture(){
 const pending=new Map(),calls=[];let id=0;
 const document={hidden:false},navigator={connection:{saveData:false,effectiveType:'4g'}};
 const module={exports:{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/intent-prefetch.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,document,navigator,Date,Map,
  setTimeout(fn,ms){pending.set(++id,{fn,ms});return id},clearTimeout(id){pending.delete(id)}});
 const control=module.exports.createIntentPrefetch(href=>calls.push(href));
 return {control,pending,calls,document,navigator,run(){const jobs=[...pending.values()];pending.clear();for(const job of jobs)job.fn()}};
}
test('rendering menus does no network work; deliberate intent warms only one destination',()=>{
 const f=fixture();assert.equal(f.pending.size,0);assert.deepEqual(f.calls,[]);
 f.control.schedule('/dashboard/guild/1/tickets');f.control.schedule('/dashboard/guild/1/shifts');
 assert.equal(f.pending.size,1);assert.equal([...f.pending.values()][0].ms,90);f.run();assert.deepEqual(f.calls,['/dashboard/guild/1/shifts']);
 f.control.schedule('/dashboard/guild/1/shifts');assert.equal(f.pending.size,0);
});
test('quick mouse crossings, blur/unmount, hidden tabs and data saver never spend prefetch traffic',()=>{
 const f=fixture();f.control.schedule('/dashboard/guild/1/tickets');f.control.cancel();f.run();assert.equal(f.calls.length,0);
 f.document.hidden=true;f.control.schedule('/dashboard/guild/1/shifts');assert.equal(f.pending.size,0);
 f.document.hidden=false;f.navigator.connection.saveData=true;f.control.schedule('/dashboard/guild/1/shifts');assert.equal(f.pending.size,0);
 f.navigator.connection.saveData=false;f.control.schedule('/dashboard/guild/1/tickets');f.control.dispose();f.run();assert.equal(f.calls.length,0);
 f.control.schedule('/dashboard/guild/1/shifts');assert.equal(f.pending.size,0);
});
test('external and non-dashboard destinations cannot be warmed',()=>{
 const f=fixture();for(const url of ['https://external.invalid','//external.invalid','/api/bot/owner','/'])f.control.schedule(url);
 f.run();assert.deepEqual(f.calls,[]);
});

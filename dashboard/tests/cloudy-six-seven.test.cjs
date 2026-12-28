require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createSixSevenDetector}=require('../lib/cloudy-six-seven.ts');
const {CLOUDY_TRICKS,nextAmbientTrick}=require('../lib/cloudy-tricks.ts');
const run=presses=>{const detect=createSixSevenDetector();return presses.map(([key,at])=>detect(key,at));};
test('6 then 7 within five seconds triggers once',()=>{
 assert.deepEqual(run([['6',0],['7',5000]]),[false,true]);
 assert.deepEqual(run([['6',0],['7',5001]]),[false,false]);
 assert.deepEqual(run([['6',0],['7',300],['7',400]]),[false,true,false]);
 assert.deepEqual(run([['6',0],['7',300],['6',400],['7',600]]),[false,true,false,true]);
});
test('both keys at once count in either order, other input does not',()=>{
 assert.deepEqual(run([['7',0],['6',60]]),[false,true]);
 assert.deepEqual(run([['7',0],['6',900]]),[false,false]);
 assert.deepEqual(run([['6',0],['8',100],['7',200]]),[false,false,false]);
 assert.deepEqual(run([['7',0]]),[false]);
});
test('the easter egg stays out of the menu and the idle tricks',()=>{
 assert(!CLOUDY_TRICKS.some(item=>item.id==='sixseven'));
 for(let i=0;i<200;i++)assert.notEqual(nextAmbientTrick(null,i/200),'sixseven');
});

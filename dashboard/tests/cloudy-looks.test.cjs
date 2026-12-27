require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {CLOUDY_DEFAULT_LOOK,CLOUDY_PLAIN_LOOK,CLOUDY_EXTRAS,normalizeCloudyAccessories,randomCloudyLook,sameCloudyLook,legacyCloudyLook}=require('../lib/cloudy-accessories.ts');
test('random looks are always valid, dressed and different from the last one',()=>{
 let look=CLOUDY_DEFAULT_LOOK;const hats=new Set(),skins=new Set(),outfits=new Set(),extras=new Set();
 for(let i=0;i<3000;i++){
  const next=randomCloudyLook(look);
  assert.deepEqual(normalizeCloudyAccessories(next),next);
  assert.notEqual(next.skin,look.skin);assert.notEqual(next.hat,look.hat);assert.notEqual(next.hat,'none');
  const worn=CLOUDY_EXTRAS.filter(item=>next[item.id]);assert(worn.length<=1);
  hats.add(next.hat);skins.add(next.skin);outfits.add(next.outfit);worn.forEach(item=>extras.add(item.id));look=next;
 }
 assert.deepEqual([skins.size,hats.size,outfits.size,extras.size],[8,20,18,4]);
 // The edges of Math.random() must not leave the lists.
 for(const value of [0,0.999999999])assert.deepEqual(normalizeCloudyAccessories(randomCloudyLook(look,()=>value)),randomCloudyLook(look,()=>value));
});
test('the default look is not the plain cloud and older bots get only what they know',()=>{
 assert(!sameCloudyLook(CLOUDY_DEFAULT_LOOK,CLOUDY_PLAIN_LOOK));
 assert.deepEqual(legacyCloudyLook(CLOUDY_DEFAULT_LOOK),{hat:'none',outfit:'none',bow:false,glasses:false});
 assert.deepEqual(normalizeCloudyAccessories({hat:'cap',balloon:'yes'}),{...CLOUDY_PLAIN_LOOK,hat:'cap'});
});

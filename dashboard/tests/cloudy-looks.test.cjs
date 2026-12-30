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

test('the walk-in wardrobe has a render and a place for every look',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const {CLOSET_ITEMS,CLOSET_PAGE,closetLayers,closetPage}=require('../lib/cloudy-closet.ts');
 const looks=require('../lib/cloudy-accessories.ts');
 const has=name=>assert(fs.existsSync(path.join(__dirname,'../public/images/cloudy-wardrobe',name+'.webp')),name);
 for(const {id:skin} of looks.CLOUDY_SKINS)for(const {name} of closetLayers({...looks.CLOUDY_PLAIN_LOOK,skin}))if(name)has(name);
 for(const {id:hat} of looks.CLOUDY_HATS)for(const {name} of closetLayers({...looks.CLOUDY_PLAIN_LOOK,hat}))if(name)has(name);
 for(const {id:outfit} of looks.CLOUDY_OUTFITS)for(const {name} of closetLayers({...looks.CLOUDY_PLAIN_LOOK,outfit}))if(name)has(name);
 for(const {id} of looks.CLOUDY_EXTRAS)for(const {name} of closetLayers({...looks.CLOUDY_PLAIN_LOOK,[id]:true}))if(name)has(name);
 for(const name of ['eyes','pupils','closed','happy','mouth'])has('face-'+name);
 for(const items of Object.values(CLOSET_ITEMS))for(const {image} of items)if(image)has(image);
 const places=require('../lib/cloudy-wardrobe-places.json');assert.equal(Object.keys(places['closet-large'].points).length,CLOSET_PAGE*3);
 for(const name of Object.keys(places))has(name);
 for(const item of CLOSET_ITEMS.hats){const look=item.wear(looks.CLOUDY_DEFAULT_LOOK);assert(item.worn(look));assert(CLOSET_ITEMS.hats.slice(closetPage('hats',look)*CLOSET_PAGE).slice(0,CLOSET_PAGE).includes(item))}
});

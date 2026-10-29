require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {CLOUDY_DEFAULTS,normalizeCloudyMovement,cloudyMovementDuration}=require('../lib/cloudy.ts');
test('default movement preserves the existing flight duration exactly',()=>{
 assert.equal(CLOUDY_DEFAULTS.movement_ms,225);
 for(const duration of [300,700,1800,2800])assert.equal(cloudyMovementDuration(duration,225),duration);
});
test('milliseconds per 100 pixels scale motion and malformed legacy values reset safely',()=>{
 assert.equal(cloudyMovementDuration(1000,450),2000);
 assert.equal(cloudyMovementDuration(900,75),300);
 for(const invalid of [undefined,null,'100',true,NaN,Infinity,49,1001,225.5])assert.equal(normalizeCloudyMovement(invalid),225);
 for(const valid of [50,226,500,1000])assert.equal(normalizeCloudyMovement(valid),valid);
});

require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { outfitCode, parseOutfitCode, describeLook } = require('../lib/cloudy-gallery.ts');
const { CLOUDY_DEFAULT_LOOK, CLOUDY_HATS, CLOUDY_OUTFITS, CLOUDY_SKINS } = require('../lib/cloudy-accessories.ts');

test('outfit codes round trip all combinations independently of catalogue order', () => {
  const codes = new Set();
  for (const { id: skin } of CLOUDY_SKINS) for (const { id: hat } of CLOUDY_HATS) {
    for (const { id: outfit } of CLOUDY_OUTFITS) for (let bits = 0; bits < 16; bits++) {
      const look = { skin, hat, outfit, bow: !!(bits & 1), glasses: !!(bits & 2), moustache: !!(bits & 4), balloon: !!(bits & 8) };
      const code = outfitCode(look);
      assert.deepEqual(parseOutfitCode(code), look);
      assert.ok(!codes.has(code));
      codes.add(code);
    }
  }
  assert.equal(codes.size, CLOUDY_SKINS.length * CLOUDY_HATS.length * CLOUDY_OUTFITS.length * 16);
});
test('only public item choices travel, no names or account information', () => {
  const look = { ...CLOUDY_DEFAULT_LOOK, glasses: true, balloon: true };
  const code = outfitCode({ ...look, id: "123", name: "private", favorite: true, owner: "private" });
  assert.equal(code, 'CT1-SKY-SPROUT-NONE-A');
  assert.deepEqual(parseOutfitCode('   ' + code.toLowerCase() + ' '), look);
  assert.equal(describeLook(look, 0), 'Himmelblau · Keimling · Sonnenbrille · Luftballon');
  assert.equal(describeLook(look, 1), 'Sky blue · Sprout · Sunglasses · Balloon');
});
test('import rejects unknown IDs, versions, flag values and extra text', () => {
  for (const bad of ['', 'CT1-SKY-SPROUT-NONE-10', 'CT2-SKY-SPROUT-NONE-0', 'CT1-SKY-UNKNOWN-NONE-0',
    'CT1-UNKNOWN-NONE-NONE-0', 'CT1-SKY-NONE-UNKNOWN-0', 'CT1-SKY-NONE-NONE-0-extra',
    'CT1-SKY-NONE-NONE-Z', 'https://example.org/', 'x'.repeat(1000)]) assert.equal(parseOutfitCode(bad), null);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(name) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib', name + '.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, Math, Array, JSON });
  return module.exports;
}
const { ChristmasSnow, createSnowLedge, depositSnow, seedNavbarSnow, SNOW_LIMITS } = load('christmas-snow');
const { normalizeSeason, readSeason, seasonStorageKey } = load('website-season');
const { christmasHatLocked, resetSeasonalHat, CHRISTMAS_HAT_END } = load('christmas-hat');
const { placeSeasonDock, dockIntersects } = load('season-dock-placement');
const { cloudSnowEnvelope } = load('snow-outline');

test('normal is the default; malformed storage and other accounts never enable Christmas', () => {
  const values = new Map([[seasonStorageKey('A'), JSON.stringify({ mode: 'christmas', paused: true })]]);
  const storage = { getItem: key => values.get(key) || null };
  assert.equal(readSeason(storage, 'A').mode, 'christmas');
  assert.equal(readSeason(storage, 'A').paused, true);
  assert.equal(readSeason(storage, 'B').mode, 'normal');
  assert.equal(normalizeSeason({ mode: 'Halloween', paused: 'true' }).mode, 'normal');
  assert.equal(normalizeSeason({ mode: 'christmas', paused: 'true' }).paused, false);
  values.set(seasonStorageKey('A'), '{broken');
  assert.equal(readSeason(storage, 'A').mode, 'normal');
  assert.equal(readSeason({ getItem() { throw Error('blocked'); } }, 'A').mode, 'normal');
});

test('saved fall speed upgrades old preferences and rejects invalid or extreme values', () => {
  assert.equal(normalizeSeason({mode:'christmas',paused:true}).snowSpeed,1);
  assert.equal(normalizeSeason({snowSpeed:.5}).snowSpeed,.5);
  assert.equal(normalizeSeason({snowSpeed:2}).snowSpeed,2);
  assert.equal(normalizeSeason({snowSpeed:100}).snowSpeed,2);
  assert.equal(normalizeSeason({snowSpeed:-1}).snowSpeed,.5);
  for (const snowSpeed of [null, '2', NaN, Infinity, {}, undefined]) assert.equal(normalizeSeason({snowSpeed}).snowSpeed,1);
  const values = new Map([[seasonStorageKey('A'),JSON.stringify({mode:'christmas',snowSpeed:1.7})]]);
  const storage = {getItem:key=>values.get(key)||null};
  assert.equal(readSeason(storage,'A').snowSpeed,1.7);
  assert.equal(readSeason(storage,'B').snowSpeed,1);
});

test('changing fall speed moves existing flakes immediately without changing time or creating extra flakes', () => {
  const slow = new ChristmasSnow(300,400,()=>.5), fast = new ChristmasSnow(300,400,()=>.5);
  const flake = {x:110,y:20,radius:1,speed:40,phase:0,alpha:.6};
  slow.flakes.push({...flake});fast.flakes.push({...flake});
  slow.step(.08,[],.5);fast.step(.08,[],2);
  assert(Math.abs((fast.flakes[0].y-20)/(slow.flakes[0].y-20)-4)<1e-9);
  const before=slow.flakes[0].y;
  slow.step(.08,[],2);
  assert(Math.abs((slow.flakes[0].y-before)-6.4)<1e-9);
  assert.equal(slow.flakes.length,1);
  assert.equal(slow.time,.16);
  const card=createSnowLedge(0,100,220), hit=new ChristmasSnow(300,400,()=>.5);
  hit.flakes.push({...flake,y:94});hit.step(.08,[card],2);
  assert.equal(hit.flakes.length,0);assert(card.heights.some(height=>height>0));
});

test('snow starts above the viewport and builds slowly with a bounded flake population', () => {
  const snow = new ChristmasSnow(1440, 900, () => .5);
  for (let i = 0; i < 20; i++) snow.step(.05, []);
  assert(snow.flakes.length <= 4);
  assert(snow.flakes.every(flake => flake.y < 40));
  for (let i = 0; i < 6000; i++) snow.step(.05, []);
  assert(snow.flakes.length <= SNOW_LIMITS.flakes);
  assert(snow.dust.length <= SNOW_LIMITS.dust);
});

test('only a falling flake crossing a real card edge deposits snow', () => {
  const card = createSnowLedge(0, 100, 220);
  const snow = new ChristmasSnow(300, 400, () => .5);
  snow.flakes.push({ x: 110, y: 90, radius: 1, speed: 180, phase: 0, alpha: .6 });
  snow.step(.08, [card]);
  assert.equal(snow.flakes.length, 0);
  assert(card.heights.some(height => height > 0));
  const empty = createSnowLedge(0, 100, 220);
  for (let i = 0; i < 10; i++) new ChristmasSnow(300, 400).step(.05, [empty]);
  assert(empty.heights.every(height => height === 0));
});

test('an upper card catches the flake before a lower card', () => {
  const upper = createSnowLedge(0, 100, 220), lower = createSnowLedge(0, 200, 220);
  const snow = new ChristmasSnow(300, 400, () => .5);
  snow.flakes.push({ x: 110, y: 90, radius: 1, speed: 180, phase: 0, alpha: .6 });
  snow.step(.08, [upper, lower]);
  assert(upper.heights.some(height => height > 0));
  assert(lower.heights.every(height => height === 0));
});

test('even long sessions cannot bury card labels or buttons in snow', () => {
  const card = createSnowLedge(0, 100, 400);
  for (let i = 0; i < 10000; i++) depositSnow(card, 200, i);
  assert(Math.max(...card.heights) <= SNOW_LIMITS.cardDepth);
  assert.equal(card.heights[0], 0);
  assert.equal(card.heights.at(-1), 0);
});

test('Cloudy shakes only after enough landed snow, clears it and observes a cooldown', () => {
  const cloudy = createSnowLedge(0, 100, 90, true, 9);
  for (let i = 0; i < SNOW_LIMITS.cloudyLoad - 1; i++) assert.equal(depositSnow(cloudy, 45, 60 + i), false);
  assert.equal(depositSnow(cloudy, 45, 70), true);
  assert.equal(cloudy.load, 0);
  assert(cloudy.heights.every(height => height === 0));
  for (let i = 0; i < 10; i++) assert.equal(depositSnow(cloudy, 45, 71), false);
  assert(Math.max(...cloudy.heights) <= SNOW_LIMITS.cloudyDepth);
  assert.equal(depositSnow(cloudy, 45, 100), true);
});

test('real collision triggers Cloudy reaction and a small bounded dust burst', () => {
  const cloudy = createSnowLedge(0, 100, 90, true);
  const snow = new ChristmasSnow(300, 400, () => .5);
  for (let i = 0; i < 6; i++) {
    snow.flakes.push({ x: 45, y: 90, radius: 1, speed: 180, phase: 0, alpha: .6 });
    const reactions = snow.step(.08, [cloudy]);
    assert.equal(reactions.length, i === 5 ? 1 : 0);
  }
  assert(snow.dust.length > 0 && snow.dust.length <= SNOW_LIMITS.dust);
});

test('a suspended clock cannot cause a snow burst on resume', () => {
  const snow = new ChristmasSnow(1440, 900, () => .5);
  snow.step(3600, []);
  assert(snow.time <= .08);
  assert(snow.flakes.length <= 1);
});

test('the Santa lock ends after the Berlin Christmas holidays and preserves clothes/extras', () => {
  assert.equal(christmasHatLocked(CHRISTMAS_HAT_END - 1), true);
  assert.equal(christmasHatLocked(CHRISTMAS_HAT_END), false);
  const look = { hat: 'crown', outfit: 'hoodie', bow: true, glasses: false };
  const reset = resetSeasonalHat(look, Date.UTC(2026, 10, 8, 12));
  assert.equal(reset.hat, 'none'); assert.equal(reset.outfit, 'hoodie'); assert.equal(reset.bow, true);
  assert.equal(look.hat, 'crown');
  assert.equal(resetSeasonalHat(look, CHRISTMAS_HAT_END).hat, 'crown');
});

test('the design dock starts bottom-left and avoids sidebar, save bar and other controls', () => {
  const empty = placeSeasonDock(1440, 1000, []); assert.equal(empty.left, 16); assert.equal(empty.bottom, 984);
  const obstacles = [{ left: 0, top: 0, right: 260, bottom: 1000 }, { left: 260, top: 900, right: 1440, bottom: 1000 }, { left: 270, top: 820, right: 400, bottom: 890 }];
  const placed = placeSeasonDock(1440, 1000, obstacles);
  assert(placed); assert(placed.left > 260); assert(placed.bottom < 900);
  assert(obstacles.every(box => !dockIntersects(placed, box)));
  assert.equal(placeSeasonDock(390, 844, [{ left: 0, top: 0, right: 390, bottom: 844 }]), null);
});

test('the cloud snow envelope follows the actual outline instead of a flat bounding box', () => {
  const envelope = cloudSnowEnvelope([{ x: 0, y: 20 }, { x: 50, y: 0 }, { x: 100, y: 20 }, { x: 50, y: 60 }, { x: 0, y: 40 }]);
  assert.equal(envelope.width, 100); assert.equal(envelope.contour[16], 0);
  assert(envelope.contour[0] > envelope.contour[16]);
  assert(envelope.contour.every(Number.isFinite));
  assert.equal(cloudSnowEnvelope([]), null);
});

test('navbar snow starts with small uneven mounds and never exceeds its limit', () => {
  const nav = createSnowLedge(0, 100, 1000); seedNavbarSnow(nav);
  assert.equal(nav.navbar, true); assert(Math.max(...nav.heights) > 5);
  assert(new Set(nav.heights.map(value => value.toFixed(1))).size > 6);
  for (let i = 0; i < 1000; i++) depositSnow(nav, 500, i);
  assert(Math.max(...nav.heights) <= SNOW_LIMITS.navbarDepth);
});

test('depth layers allow background snow past the navbar while foreground snow lands on it', () => {
  const nav = createSnowLedge(0, 100, 220); seedNavbarSnow(nav);
  const snow = new ChristmasSnow(300, 400, () => .5), initial = nav.heights.reduce((a,b)=>a+b,0);
  snow.flakes.push({ x: 110, y: 80, radius: 1, speed: 300, phase: 0, alpha: .6, depth: .8 });
  snow.step(.08, [nav]); assert.equal(snow.flakes.length, 1);
  assert.equal(nav.heights.reduce((a,b)=>a+b,0), initial);
  snow.flakes = [{ x: 110, y: 80, radius: 1, speed: 300, phase: 0, alpha: .6, depth: .1 }];
  snow.step(.08, [nav]); assert.equal(snow.flakes.length, 0);
  assert(nav.heights.reduce((a,b)=>a+b,0) > initial);
});

test('flying Cloudy leaves falling grains behind and tipping releases the whole layer', () => {
  const cloud = createSnowLedge(0, 100, 120, true), snow = new ChristmasSnow(500, 800, () => .5);
  for (let i = 0; i < 5; i++) depositSnow(cloud, 60, i);
  const before = cloud.heights.reduce((a,b)=>a+b,0);
  snow.moveCloud(cloud, 10, 0, 0, .05);
  assert(cloud.heights.reduce((a,b)=>a+b,0) < before);
  assert(snow.dust.length > 0); assert(snow.dust.every(grain => grain.vx < 200));
  snow.moveCloud(cloud, 0, 0, 70, .05);
  assert(cloud.heights.every(value => value === 0)); assert.equal(cloud.load, 0);
  for (let i = 0; i < 20; i++) snow.step(.05, []);
  assert(snow.dust.every(grain => grain.vy > 0));
});

test('shed snow falls under gravity and can land on a lower card', () => {
  const cloud = createSnowLedge(0, 100, 120, true), card = createSnowLedge(0, 220, 300), snow = new ChristmasSnow(500, 800, () => .5);
  for (let i = 0; i < 5; i++) depositSnow(cloud, 60, i);
  snow.releaseSnow(cloud); assert(snow.dust.length > 0);
  for (let i = 0; i < 50; i++) snow.step(.05, [card]);
  assert(card.heights.some(height => height > 0));
  assert.equal(snow.dust.length, 0);
});

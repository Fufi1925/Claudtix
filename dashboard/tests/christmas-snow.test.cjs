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
const { ChristmasSnow, createSnowLedge, depositSnow, SNOW_LIMITS } = load('christmas-snow');
const { normalizeSeason, readSeason, seasonStorageKey } = load('website-season');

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

test('snow starts above the viewport and builds slowly with a bounded flake population', () => {
  const snow = new ChristmasSnow(1440, 900, () => .5);
  for (let i = 0; i < 20; i++) snow.step(.05, []);
  assert(snow.flakes.length <= 2);
  assert(snow.flakes.every(flake => flake.y < 10));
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

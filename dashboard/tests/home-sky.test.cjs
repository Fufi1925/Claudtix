require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { HOME_SKY_PATH, HOME_GLASS_PATH, HOME_GLASS_BACKUP_PATH, isGlassPreview, isSkyPreview } = require('../lib/home-sky.ts');
const { publicPageDesign } = require('../lib/public-page-design.ts');
const { previewByPath } = require('../lib/link-previews.ts');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the sky homepage has its own hidden address and leaves the current one alone', () => {
  assert.ok(fs.existsSync(path.join(__dirname, '../app', HOME_SKY_PATH, 'page.tsx')));
  assert.equal(publicPageDesign(HOME_SKY_PATH), 'home');
  assert.equal(previewByPath(HOME_SKY_PATH), undefined, 'the sitemap lists every link preview page');
  assert.match(read('app/neue-homepage/page.tsx'), /robots: NO_INDEX/);
  assert.match(read('app/page.tsx'), /<NewHomepage \/>/);
});
test('light and dark each have every sky in both sizes', () => {
  const css = read('components/home/homepage-sky.module.css');
  const used = [...css.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]);
  const wanted = ['light', 'dark'].flatMap((mode) => ['hero', 'clouds', 'sunset', 'night'].flatMap((sky) =>
    [1100, 2200].map((width) => `/images/home-sky/${mode}-${sky}-${width}.webp`)));
  assert.deepEqual([...used].sort(), wanted.sort());
  for (const file of used) assert.ok(fs.existsSync(path.join(__dirname, '../public', file)), file);
});
test('the page keeps every legal link, because the shared footer is hidden there', () => {
  const page = read('components/home/homepage-sky.tsx');
  for (const href of ['/imprint', '/privacy', '/terms', '/cookies', '/dashboard/premium/widerruf', '/legal']) assert.ok(page.includes(`"${href}"`), href);
});

test('glass preview stays separate and unlisted with the common website footer', () => {
  assert.equal(HOME_GLASS_BACKUP_PATH, '/newhomepage.back');
  assert.equal(HOME_GLASS_PATH, '/homepage-glas');
  for (const route of [HOME_GLASS_PATH, HOME_GLASS_BACKUP_PATH, HOME_SKY_PATH]) {
    assert.ok(isSkyPreview(route));
    assert.equal(isGlassPreview(route), route !== HOME_SKY_PATH);
    assert.equal(publicPageDesign(route), 'home');
    assert.equal(previewByPath(route), undefined);
  }
  assert.ok(!isSkyPreview('/'));
  for (const [route, canonical] of [[HOME_GLASS_PATH, 'HOME_GLASS_PATH'], [HOME_GLASS_BACKUP_PATH, 'HOME_GLASS_BACKUP_PATH']]) {
    const page = read(`app${route}/page.tsx`);
    assert.match(page, /robots: NO_INDEX/);
    assert.ok(page.includes(`canonical: ${canonical}`));
    assert.doesNotMatch(read(`app${route}/glass-home.tsx`), /<footer/);
  }
  const footer = read('components/public-footer.tsx');
  assert.match(footer, /pathname === HOME_SKY_PATH/);
  assert.doesNotMatch(footer, /isSkyPreview|HOME_GLASS_PATH/);
  for (const href of ['/imprint', '/privacy', '/terms', '/cookies', '/dashboard/premium/widerruf', '/legal']) {
    assert.ok(footer.includes(`"${href}"`), href);
  }
});

test('Cloudy leads the new hero while the backup keeps the original introduction', () => {
  const active = read(`app${HOME_GLASS_PATH}/glass-home.tsx`);
  const previous = read(`app${HOME_GLASS_BACKUP_PATH}/glass-home.tsx`);
  assert.match(active, /<Cloudy \/>[\s\S]*<h1>.*Hi, ich bin Cloudy\..*Hi, I’m Cloudy\./);
  assert.match(previous, /<h1>.*Mehr Zeit für.*deine Leute\.[\s\S]*<Cloudy \/>/);
  for (const page of [active, previous]) {
    assert.match(page, /id="cloudy"/);
    assert.match(page, /CLOUDY_DEFAULT_LOOK/);
    assert.match(page, /<BotNumbers \/>/);
    assert.match(page, /<SupportGuide \/>/);
  }
});

test('glass preview uses only the opening and closing skies at each size', () => {
  const css = read('app/homepage-glas/glass.module.css');
  const used = [...css.matchAll(/url\("([^"]+)"\)/g)].map(match => match[1]);
  const expected = [
    ...['day', 'night'].flatMap(sky =>
      [1200, 2400].map(width => `/images/home-2027/${sky}-${width}.webp`)),
    ...['dark-hero', 'light-sunset'].flatMap(sky =>
      [1100, 2200].map(width => `/images/home-sky/${sky}-${width}.webp`)),
  ];
  assert.deepEqual(used.sort(), expected.sort());
  for (const file of used) assert.ok(fs.existsSync(path.join(__dirname, '../public', file)), file);
});

test('glass page owns both palettes and fades into the matching footer', () => {
  const css = read('app/homepage-glas/glass.module.css');
  assert.doesNotMatch(css, /invert\(/i);
  assert.match(css, /--footer: #060606/);
  assert.match(css, /--footer: #f5f7fb/);
  assert.match(css, /linear-gradient\(var\(--bg\), var\(--footer\)\)/);
  assert.match(read('components/public-footer.module.css'), /:has\(\[data-glass-sky\]\)/);
  assert.match(read('app/homepage-glas/glass-home.tsx'), /data-glass-sky/);
});

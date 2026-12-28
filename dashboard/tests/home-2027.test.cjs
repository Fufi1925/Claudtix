require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { HOME_2027_PATH } = require('../lib/home-2027.ts');
const { publicPageDesign } = require('../lib/public-page-design.ts');
const { previewByPath } = require('../lib/link-previews.ts');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the test homepage has its own hidden address and leaves the current one alone', () => {
  assert.ok(fs.existsSync(path.join(__dirname, '../app', HOME_2027_PATH, 'page.tsx')));
  assert.equal(publicPageDesign(HOME_2027_PATH), 'home');
  assert.equal(previewByPath(HOME_2027_PATH), undefined, 'the sitemap lists every link preview page');
  assert.match(read('app/new-homepage-2027/page.tsx'), /robots: NO_INDEX/);
});
test('every picture used by the test homepage is part of the website', () => {
  const css = read('components/home/homepage-2027.module.css');
  const used = [...css.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]);
  assert.equal(used.length, 4);
  for (const name of ['night', 'dawn', 'day']) for (const width of [1200, 2400]) used.push(`/images/home-2027/${name}-${width}.webp`);
  for (const file of used) assert.ok(fs.existsSync(path.join(__dirname, '../public', file)), file);
});

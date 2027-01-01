#!/usr/bin/env node
/**
 * Liest die sichtbaren Namen der Seitenleiste aus der echten Oberfläche.
 * Die Website übersetzt einzelne Bezeichnungen erst im Browser, deshalb reicht
 * der Quelltext dafür nicht.
 *
 *   node tools/knowledge/navigation.cjs
 */
const fs = require('node:fs'), path = require('node:path');
const { start } = require('../support_ai_harness.cjs');
(async () => {
  const app = await start(), result = {};
  try {
    for (const language of ['de', 'en']) {
      const page = await app.page({}, { script: value => localStorage.setItem('language', value), data: language });
      await page.goto(app.origin + '/dashboard/guild/111111111111111111/help');
      await page.locator('[data-audit-route]').waitFor({ timeout: 15000 });
      await page.evaluate(value => window.monoLanguage(value), language);
      await page.waitForFunction(() => document.querySelectorAll('.cloudtix-workspace-navigation a').length > 40, null, { timeout: 8000 });
      await page.waitForTimeout(700);
      for (const [route, label] of await page.evaluate(() => [...document.querySelectorAll('.cloudtix-workspace-navigation a[href^="/dashboard/guild/111111111111111111"]')]
        .map(link => [link.getAttribute('href').split('/').slice(4).join('/'), (link.querySelector('.ct-nav-link-copy') || link).textContent.trim()]))) {
        if (!label || /^CloudTIX/.test(label) || /^(Sprache|Language):/.test(label)) continue;
        (result[route] ??= {})[language] ??= label === label.toUpperCase() && label.length > 4 ? label[0] + label.slice(1).toLowerCase() : label;
      }
    }
  } finally { await app.stop(); }
  const file = path.resolve(__dirname, '../../knowledge/_data/navigation.json');
  fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(result).sort()), null, 1) + '\n');
  console.log(Object.keys(result).length + ' Bereiche');
})().catch(error => { console.error(String(error).slice(0, 600)); process.exit(1); });

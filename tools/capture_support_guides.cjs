#!/usr/bin/env node
/**
 * Nimmt die Bildanleitungen der Beta Ticket-KI aus den echten Dashboard-Seiten auf.
 *
 *   node tools/capture_support_guides.cjs           alle Bilder
 *   node tools/capture_support_guides.cjs tickets   nur einen Bereich
 *
 * Alle Daten sind erfunden. Danach `python tools/knowledge/build.py` ausführen:
 * der Lauf hält fest, zu welchem Quellstand die Bilder gehören.
 */
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { start } = require('./support_ai_harness.cjs');
const folder = path.resolve(__dirname, '../bot/assets/support_ai/guides');
const SAVE = ['Änderungen speichern', 'Speichern', 'Save changes'];
// text: sichtbare Beschriftung des Bedienelements, das markiert wird.
const GUIDES = [
  ['server-stats', 'Server-Statistiken einrichten', 'Set up server statistics', [['Sortieren', 'Reihenfolge ändern', 'Change the order'], ['Eigene Statistik', 'Eigene Statistik anlegen', 'Create a custom statistic']]],
  ['tickets', 'Ticket-Panel einrichten und senden', 'Set up and send a ticket panel', [['general', 'Panel-Kanal wählen', 'Choose the panel channel'], ['Kategorie erstellen', 'Kategorie erstellen', 'Create a category'], ['Panel senden', 'Panel senden', 'Send the panel']]],
  ['welcome', 'Begrüßung einrichten', 'Set up the welcome message', [[SAVE, 'Speichern', 'Save']]],
  ['verification', 'Verifizierung einrichten', 'Set up verification', [[SAVE, 'Speichern', 'Save']]],
  ['automod', 'AutoMod einschalten', 'Turn on AutoMod', [[['AutoMod', 'Aus'], 'Mit Empfehlung einschalten', 'Turn on with our defaults'], ['Spam', 'Regeln auswählen', 'Choose rules']]],
  ['antinuke', 'Anti-Nuke prüfen', 'Check Anti-Nuke', [[['Anti-Nuke', 'Aus'], 'Mit Empfehlung einschalten', 'Turn on with our defaults'], [['Ausgewogen', 'Ausgewogen Empfohlen', 'AusgewogenEmpfohlen'], 'Stufe wählen', 'Choose a level']]],
  ['autorole', 'Auto-Rollen festlegen', 'Choose auto roles', [['Rolle hinzufügen', 'Rolle hinzufügen', 'Add a role']]],
  ['reactionroles', 'Rollen-Panel erstellen', 'Create a role panel', [['Buttons', 'Art wählen', 'Choose a type'], ['Weiter', 'Weiter', 'Continue']]],
  ['logging', 'Protokolle einrichten', 'Set up logs', [[SAVE, 'Speichern', 'Save']]],
  ['leveling', 'Level-System einrichten', 'Set up leveling', [[SAVE, 'Speichern', 'Save']]],
  ['j2c', 'Temporäre Sprachkanäle einrichten', 'Set up Join to Create', [[SAVE, 'Speichern', 'Save']]],
  ['backup', 'Sicherung erstellen', 'Create a backup', [[['Backup erstellen', 'Jetzt sichern', 'Sicherung erstellen'], 'Backup erstellen', 'Create a backup']]],
  ['dashboard-access', 'Dashboard-Zugriff geben', 'Give dashboard access', []],
  ['applications', 'Bewerbungen einrichten', 'Set up applications', [[SAVE, 'Speichern', 'Save']]],
  ['supportqueue', 'Support-Warteraum einrichten', 'Set up the support waiting room', [[SAVE, 'Speichern', 'Save']]],
  ['setup', 'Sprache und Präfix ändern', 'Change language and prefix', [[SAVE, 'Speichern', 'Save']]],
  ['joindm', 'Beitritts-DM einrichten', 'Set up the join DM', [[SAVE, 'Speichern', 'Save']]],
  ['sticky', 'Sticky-Nachricht einrichten', 'Set up a sticky message', [[SAVE, 'Speichern', 'Save']]],
];
const guild = '111111111111111111', only = process.argv[2];

/** Läuft im Browser: sichtbares Bedienelement zu einer Beschriftung suchen. */
function locate(names) {
  const visible = element => {
    const box = element.getBoundingClientRect(), style = getComputedStyle(element);
    if (style.visibility === 'hidden' || box.width < 8 || box.height < 8 || box.top < 0 || box.left < 0 || box.bottom > innerHeight || box.right > innerWidth) return null;
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit && (element.contains(hit) || hit.contains(element)) ? box : null;
  };
  for (const name of names) {
    const found = [...document.querySelectorAll(':is(.ct-tab-frame, .ct-event) :is(button, a, label, input, .ct-event-switch, [role="combobox"], select)')]
      .filter(element => [element.innerText, element.getAttribute('aria-label'), element.placeholder].some(value => value && value.trim().split('\n')[0] === name))
      .map(visible).filter(Boolean).sort((a, b) => a.width * a.height - b.width * b.height)[0];
    if (found) return [found.left, found.top, found.width, found.height].map(Math.round);
  }
  return null;
}

(async () => {
  fs.mkdirSync(folder, { recursive: true });
  const app = await start(), rows = [], failed = [];
  try {
    for (const view of ['desktop', 'mobile']) {
      const mobile = view === 'mobile', scale = mobile ? 2 : 1;
      const page = await app.page(mobile ? { viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1180, height: 800 } });
      await page.goto(`${app.origin}/dashboard/guild/${guild}/help`);
      await page.locator('[data-audit-route]').waitFor({ timeout: 15000 });
      await page.addStyleTag({ content: '[data-cloudy-layer],[data-sonner-toaster]{display:none!important}*{animation:none!important;transition:none!important;caret-color:transparent!important}' });
      for (const [module, title, titleEn, wanted] of GUIDES) {
        if (only && only !== module) continue;
        await page.evaluate(href => { window.scrollTo(0, 0); window.monoNavigate(href); }, `/dashboard/guild/${guild}/${module}`);
        try { await page.locator(`[data-audit-route="${module}"]`).waitFor({ timeout: 6000 }); } catch { failed.push(module + ' lädt nicht'); continue; }
        await page.waitForTimeout(650);
        const broken = await page.evaluate(() => window.auditError?.message || (window.auditMissing || []).join(',') || window.auditRedirect);
        if (broken) { failed.push(`${module}: ${broken}`); continue; }
        // Serverkarte überspringen, damit die eigentlichen Einstellungen im Bild sind.
        const nav = mobile ? null : await page.evaluate(route => {
          const link = document.querySelector(`.cloudtix-workspace-navigation a[href$="/${route}"]`);
          link?.scrollIntoView({ block: 'center' });
          const box = link?.getBoundingClientRect();
          return box && box.width ? [box.left, box.top, box.width, box.height].map(Math.round) : null;
        }, module);
        await page.evaluate(() => { const top = document.querySelector('.ct-tab-heading, .ct-setup, .ct-lanes, .ct-event-hero')?.getBoundingClientRect().top || 0; (document.scrollingElement).scrollBy(0, Math.max(0, top - 150)); document.querySelectorAll('main, [data-dashboard-scroll]').forEach(e => { if (e.scrollHeight > e.clientHeight + 40) e.scrollBy(0, Math.max(0, top - 150)); }); });
        await page.waitForTimeout(120);
        const marks = nav ? [{ label: 'Bereich öffnen', label_en: 'Open this area', box: nav }] : [];
        for (const [text, label, labelEn] of wanted) {
          const box = await page.evaluate(locate, [].concat(text));
          if (box) marks.push({ label, label_en: labelEn, box });
        }
        if (!marks.length) continue; // Ohne erkennbares Ziel hilft das Bild nicht.
        const id = `${module}-${view}`, png = path.join(folder, id + '.png');
        await page.screenshot({ path: png });
        rows.push({ id, module, view, title, title_en: titleEn, file: id + '.webp', marks: marks.slice(0, 4).map(mark => ({ ...mark, box: mark.box.map(value => value * scale) })) });
      }
      if (page.problems.length) failed.push(`${view}: ${page.problems.slice(0, 2).join(' | ')}`);
    }
  } finally { await app.stop(); }
  execFileSync(process.env.PYTHON || 'python3', ['-c', `
import sys,pathlib
from PIL import Image
for file in pathlib.Path(sys.argv[1]).glob('*.png'):
    Image.open(file).convert('RGB').save(file.with_suffix('.webp'),'WEBP',quality=74,method=6)
    file.unlink()
`, folder], { stdio: 'inherit' });
  const target = path.join(folder, 'guides.json');
  const earlier = only && fs.existsSync(target) ? JSON.parse(fs.readFileSync(target)).guides.filter(row => row.module !== only) : [];
  fs.writeFileSync(target, JSON.stringify({ guides: [...earlier, ...rows].sort((a, b) => a.id.localeCompare(b.id)) }, null, 1) + '\n');
  console.log(`${rows.length} Bilder`, failed.length ? 'Ohne Bild: ' + failed.join('; ') : '');
})().catch(error => { console.error(String(error.stack || error).slice(0, 900)); process.exit(1); });

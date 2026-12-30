/**
 * Geht jeden Reiter des Admin-Dashboards im Browser durch.
 *
 * Verwendet das echte Layout und den echten AdminContent in einer getrennten
 * Next-App. Die Schnittstelle antwortet mit erfundenen Daten, es wird nichts
 * gespeichert und kein Bild abgelegt.
 *
 *   node tools/check_admin_dashboard.cjs            alle Durchgänge
 *   node tools/check_admin_dashboard.cjs premium    nur ein Reiter
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const dashboard = path.resolve(__dirname, '../dashboard');
const { answer, G, U, U2 } = require(path.join(dashboard, 'tests/fixtures/admin-dashboard-data.cjs'));
const only = process.argv.slice(2);
// Ein laufender Prüfserver (ADMIN_CHECK_SERVE=1) lässt sich mit ADMIN_CHECK_BASE weiterverwenden.
const shots = process.env.ADMIN_CHECK_SHOTS || '';
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudtix-admin-dashboard-'));
const put = (name, text) => { fs.mkdirSync(path.dirname(path.join(fixture, name)), { recursive: true }); fs.writeFileSync(path.join(fixture, name), text); };
for (const name of ['node_modules', 'public']) fs.symlinkSync(path.join(dashboard, name), path.join(fixture, name), 'dir');
put('package.json', JSON.stringify({ private: true, name: 'admin-dashboard-check' }));
put('next.config.js', `module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias={...c.resolve.alias,'@':${JSON.stringify(dashboard)}};return c;}}`);
put('tsconfig.json', JSON.stringify({ compilerOptions: { jsx: 'preserve', module: 'esnext', moduleResolution: 'bundler', esModuleInterop: true, resolveJsonModule: true, target: 'ES2020', paths: { '@/*': [dashboard + '/*'] } } }));
put('tailwind.config.ts', fs.readFileSync(path.join(dashboard, 'tailwind.config.ts'), 'utf8').replace(/"\.\/(pages|components|app)\//g, (_, dir) => `"${dashboard}/${dir}/`));
put('postcss.config.js', `module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture, 'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard, 'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard, 'postcss/light-theme.cjs'))}]:{}}}`);
put('app/layout.tsx', `import '@/app/globals.css';import '@/app/theme-palette.css';import '@/components/ui/interaction-motion.css';import {Providers} from './providers';
export default function Layout({children}){return <html lang="de" data-theme="dark" suppressHydrationWarning><body><Providers>{children}</Providers></body></html>}`);
put('app/providers.tsx', `'use client';import {SessionProvider} from 'next-auth/react';import {Toaster} from 'sonner';import {CoinsProvider} from '@/components/coins/coins-provider';import {LanguageProvider} from '@/lib/i18n/LanguageContext';
export function Providers({children}){return <SessionProvider session={{hasDiscordToken:true,user:{id:'${U}',name:'Alex Beispiel'},expires:'2099-01-01'} as any} refetchOnWindowFocus={false} refetchInterval={0}><LanguageProvider initialLanguage="de"><CoinsProvider>{children}<Toaster/></CoinsProvider></LanguageProvider></SessionProvider>}`);
put('app/[[...route]]/page.tsx', `'use client';
import {usePathname} from 'next/navigation';import Layout from '@/app/dashboard/layout';import {AdminContent} from '@/components/dashboard/admin-content';
import {OwnerLouckupPanel} from '@/components/dashboard/owner-louckup-panel';import {TesterChangeArchive,TesterChangeDetail} from '@/components/dashboard/tester-change-archive';
export default function Page(){const route=usePathname(),parts=route.split('/').slice(3);
if(!route.startsWith('/dashboard/admin'))return <p id="ready">bereit</p>;
if(parts[0]==='louckup')return <Layout><AdminContent configuredOwner ownerId page="louckup"><OwnerLouckupPanel mode={parts[1]==='login'?'login':'workspace'}/></AdminContent></Layout>;
if(parts[0]==='tester')return <Layout><AdminContent configuredOwner ownerId page="tester">{parts[2]?<TesterChangeDetail commit={parts[2]}/>:<TesterChangeArchive/>}</AdminContent></Layout>;
return <Layout><AdminContent configuredOwner ownerId serverId={parts[0]==='servers'?parts[1]:undefined} dashboardUserId={parts[0]==='users'?parts[1]:undefined}/></Layout>}`);

const source = fs.readFileSync(path.join(dashboard, 'components/dashboard/admin-content.tsx'), 'utf8');
const listed = source.slice(source.indexOf('const tabs'), source.indexOf('TAB_GROUPS'));
const TABS = [...listed.matchAll(/\bid: "([a-z-]+)"/g)].map((match) => match[1]).filter((id) => id !== 'louckup');
const PAGES = [...TABS.map((id) => [id, `/dashboard/admin#${id}`]), ['server-detail', `/dashboard/admin/servers/${G}`], ['user-detail', `/dashboard/admin/users/${U2}`],
  ['lookup', '/dashboard/admin/louckup'], ['tester-archive', '/dashboard/admin/tester/changelog'], ['tester-entry', '/dashboard/admin/tester/changelog/abcdef1']];
const dataText = [...new Set(fs.readFileSync(path.join(dashboard, 'tests/fixtures/admin-dashboard-data.cjs'), 'utf8').match(/(?<=')[^'\n]{4,}(?=')/g))].filter((text) => /[ äöüß]/.test(text) || /^(Pixelwerkstatt|Beschreibung)/.test(text)).concat('Beispiel');
const problems = [], unknown = new Set();
const note = (where, text) => { problems.push(`${where}: ${text}`); console.error(`  ✗ ${where}: ${text}`); };

/** Prüft, was in jedem Zustand gelten muss. */
function audit() {
  const out = [], visible = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' && !e.closest('[inert],[aria-hidden="true"]'); };
  const label = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/)[0] : ''} „${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 34)}“`;
  const root = document.querySelector('.adm');
  if (!root) return ['kein Admin-Rahmen'];
  if (document.documentElement.scrollWidth > innerWidth + 1) {
    const wide = [...root.querySelectorAll('*')].filter((e) => visible(e) && e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.adm-table-wrap,.adm-segmented,.adm-index,.adm-scroll')).slice(0, 2).map(label);
    out.push(`läuft seitlich über (${document.documentElement.scrollWidth} > ${innerWidth}) ${wide.join(', ')}`);
  }
  for (const e of root.querySelectorAll('button,a[href],input,textarea,select,[role="switch"],summary')) {
    if (!visible(e)) continue;
    const name = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.textContent.trim() || e.closest('label')?.textContent.trim() || (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)?.textContent.trim());
    if (!name) out.push(`ohne Namen: ${label(e)} ${e.outerHTML.slice(0, 90)}`);
    const inline = e.matches('.adm-copy,.adm-copy button,.adm-inspect,.adm-person,.adm-link,.adm-config-note button,.adm-foot a,input[type="checkbox"],input[type="radio"],input[type="file"],input[type="color"],p a,.adm-table th button,.adm-changes a,.adm-cell-open,.adm-figures button') || e.closest('.adm-crumb');
    const box = e.matches('input') && e.closest('.adm-search') ? e.closest('.adm-search') : e;
    if (!inline && box.getBoundingClientRect().height < 43.5) out.push(`Bedienfläche ${Math.round(box.getBoundingClientRect().height)} px: ${label(e)}`);
  }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id), twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (twice.length) out.push(`doppelte id ${[...new Set(twice)].join(', ')}`);
  const heads = [...root.querySelectorAll('h1')].filter((e) => e.getClientRects().length);
  if (heads.length !== 1) out.push(`${heads.length} Hauptüberschriften`);
  for (const e of root.querySelectorAll('.adm-main .adm-surface .adm-surface')) if (visible(e)) { out.push(`Fläche in Fläche: ${label(e)}`); break; }
  const cut = [...root.querySelectorAll('.adm-btn span')].find((e) => visible(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline');
  if (cut) out.push(`abgeschnittene Taste ${label(cut)}`);
  const text = root.querySelector('.adm-main').innerText;
  if (/\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date/.test(text)) out.push(`Platzhalterwert im Text: ${text.match(/.{0,30}(undefined|NaN|\[object Object\]|Invalid Date).{0,20}/)[0].replace(/\s+/g, ' ')}`);
  return [...new Set(out)];
}
/** Sichtbare, nicht als Eigenname markierte Texte, die in der englischen Ansicht deutsch geblieben sind. */
function german(data) {
  const walk = document.createTreeWalker(document.querySelector('.adm'), NodeFilter.SHOW_TEXT), found = new Set();
  const words = /[äöüß]|\b(und|der|die|das|den|dem|ein|eine|einen|nicht|kein|keine|mit|für|von|auf|ist|wird|werden|noch|nur|alle|Suche|Speichern|Löschen|Abbrechen|Nutzer|Mitglieder|Konto|Konten|Anfragen|Stand|Zeit|Ziel|Aktiv|Offen|Neu|seit|vor|Tage|Grund|Kanal|Rolle|Rollen|Regeln|Übersicht|Bereich|Gesperrt|Einstellungen|Seit|Noch|davon|Sprache|einer|eines|vom|zum|zur|Eigene|fehlerfrei|bis|auf|wenn|Diese[rsn]?|Bitte|Keiner|Wähle|Aufheben|beim|jede[rsn]?|ohne|unbegrenzt|insgesamt|letzte[rn]?)\b/i;
  while (walk.nextNode()) {
    const node = walk.currentNode, e = node.parentElement, text = node.nodeValue.trim();
    if (!text || !words.test(text) || e.closest('[data-no-translate],code,pre,script,style,textarea') || !e.getClientRects().length) continue;
    found.add(text.slice(0, 90));
  }
  for (const e of document.querySelectorAll('.adm [aria-label],.adm [placeholder]')) if (!e.closest('[data-no-translate]') && e.getClientRects().length)
    for (const key of ['aria-label', 'placeholder']) { const text = e.getAttribute(key); if (text && words.test(text)) found.add(`[${key}] ${text.slice(0, 80)}`); }
  // Namen und Texte aus den Testdaten sind Inhalt, keine Beschriftung.
  return [...found].filter((text) => !data.some((item) => text.includes(item)));
}

let browser, server, log = '';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function open(context, mode, where) {
  const page = await context.newPage();
  page.expectOutage = false;
  page.on('pageerror', (error) => note(where(), `Skriptfehler ${error.message.slice(0, 300)}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if ((mode === 'error' || page.expectOutage) && /\[API (HTTP|Network)|Failed to fetch notifications/.test(text)) return;
    if (/Failed to load resource|Download the React DevTools|net::ERR/.test(text)) return;
    note(where(), `Konsole ${text.replace(/\s+/g, ' ').slice(0, 400)}`);
  });
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/auth/')) return route.fulfill({ json: { hasDiscordToken:true, user: { id: U, name: 'Alex Beispiel' }, expires: '2099-01-01' } });
    const data = answer(url.pathname, url.searchParams), essential = /team\/me\/|owner-louckup\/status/.test(url.pathname);
    if (mode === 'error' && !essential) return route.fulfill({ status: 503, json: { detail: 'Der Dienst antwortet gerade nicht.' } });
    if (url.pathname === '/api/bot/coins/claim') return route.fulfill({ json: data });
    if (route.request().method() !== 'GET') return route.fulfill({ json: {} });
    if (data === undefined) { if (url.pathname.startsWith('/api/bot/')) unknown.add(url.pathname); return route.fulfill({ json: {} }); }
    if (mode === 'empty' && !essential) return route.fulfill({ json: hollow(data) });
    return route.fulfill({ json: data });
  });
  return page;
}
/** Dieselbe Form ohne Inhalt: Listen leer, Zahlen null. */
function hollow(value) {
  if (Array.isArray(value)) return [];
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, hollow(inner)]));
  return typeof value === 'number' ? 0 : value;
}
const settled = (page) => page.waitForFunction(() => document.querySelector('.adm-main h1') && !document.querySelector('.adm-main .adm-skeleton'), undefined, { timeout: 45000 });

async function visit(run, pages) {
  let current = run.name;
  const context = await browser.newContext({ viewport: run.size, hasTouch: run.size.width < 900, reducedMotion: 'reduce', locale: run.language === 'en' ? 'en-GB' : 'de-DE' });
  await context.addInitScript(([language, theme]) => {
    if (location.protocol === 'about:') return;
    localStorage.setItem('language', language); localStorage.setItem('cloudtix.language', language); localStorage.setItem('theme', theme); localStorage.setItem('cloudtix-theme', theme);
    document.cookie = `cloudtix_language=${language};path=/`; document.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.theme = theme; document.documentElement.lang = language; });
  }, [run.language, run.theme]);
  const page = await open(context, run.mode, () => current);
  for (const [id, target] of pages) {
    current = `${run.name}/${id}`;
    try {
      await page.goto('about:blank');
      await page.goto(run.base + target, { waitUntil: 'domcontentloaded' });
      await settled(page);
      if (id === 'lookup' && run.mode === 'full') { await page.getByLabel('Discord-ID').fill(U2); await page.keyboard.press('Enter'); await page.locator('.adm-identity').waitFor(); }
      await pause(run.language === 'en' ? 700 : 250);
      const look = async (where) => {
        for (const text of await page.evaluate(audit)) note(where, text);
        if (run.language === 'en') for (const text of await page.evaluate(german, dataText)) note(where, `deutsch: ${text}`);
      };
      await look(current);
      if (run.deep) {
        // Alle Ansichten und Filter der Seite, danach der erste Eintrag der Liste.
        const views = await page.locator('.adm-main .adm-segmented button:not([aria-checked="true"]):not(:disabled):visible').evaluateAll((items) => items.map((item) => item.textContent));
        for (const name of [...new Set(views)].slice(0, 12)) {
          const button = page.locator('.adm-main .adm-segmented button:visible').filter({ hasText: name }).first();
          if (!await button.count() || !await button.isEnabled()) continue;
          await button.click(); await settled(page); await pause(180); await look(`${current} → ${name}`);
        }
        if (views.length) { await page.goto('about:blank'); await page.goto(run.base + target, { waitUntil: 'domcontentloaded' }); await settled(page); }
        const row = page.locator('.adm-main .adm-row-open:is(button), .adm-main .adm-cell-open').first();
        if (await row.count()) { await row.click(); await settled(page); await pause(400); await look(`${current} → Eintrag`); if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape'); }
        for (const summary of await page.locator('.adm-main details:not([open]) > summary:visible').all()) await summary.click({ timeout: 2000 }).catch(() => {});
        await pause(250); await look(`${current} → aufgeklappt`);
      }
      if (run.mode === 'error' && !await page.locator('.adm-main [role="alert"], .adm-main .adm-notice, .adm-main .adm-empty, .adm-main form').count()) note(current, 'zeigt den Ausfall nicht an');
      if (shots) await page.screenshot({ path: path.join(shots, `${current.replace(/\//g, '_')}.png`), fullPage: true });
    } catch (error) { note(current, `nicht fertig geladen: ${error.message.split('\n')[0]}`); }
  }
  await context.close();
}

/** Tastatur, Suche, Menüs, Dialoge und Seitenwechsel. */
async function behaviour(base) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'de-DE' });
  const page = await open(context, 'full', () => 'Bedienung');
  const step = async (name, task) => { try { await task(); } catch (error) { note(`Bedienung/${name}`, error.message.split('\n').slice(0, 2).join(' ')); } };
  await page.goto(base + '/dashboard/admin'); await settled(page);
  await step('Zu erledigen', async () => {
    const heading = page.locator('.adm-main h1'), detail = page.locator('.adm-detail'), rows = page.locator('.adm-main .adm-detail').locator('xpath=preceding-sibling::*').locator('.adm-row');
    const total = await rows.count(); assert(total >= 5, 'alle Quellen stehen in der Liste'); assert.equal(await heading.innerText(), `${total} Sachen warten`);
    assert.equal(await page.locator('.adm-main .adm-row[data-selected]').count(), 1, 'der oberste Vorgang ist offen'); assert.equal(await page.getByText('Offen', { exact: true }).count(), 0, 'unbestätigte Hilfeangebote warten nicht auf das Team');
    await page.locator('.adm-segmented button').filter({ hasText: 'Bewerbungen' }).click(); await detail.getByText('Weil ich helfe.').waitFor();
    assert(await detail.getByRole('button', { name: 'Ablehnen' }).isDisabled(), 'ohne Begründung keine Entscheidung');
    let sent = 0; const watch = (request) => { if (request.method() !== 'GET' && /webapply/.test(request.url())) sent += 1; }; page.on('request', watch);
    await detail.locator('textarea').fill('Danke, gerade kein Platz.'); await detail.getByRole('button', { name: 'Ablehnen' }).click(); await pause(400); page.off('request', watch); assert.equal(sent, 1, 'eine Entscheidung wird genau einmal gesendet');
  });
  await step('Suche', async () => {
    await page.keyboard.press('Control+k'); const box = page.locator('.adm-command'); await box.waitFor();
    await page.keyboard.type('firewall'); await page.keyboard.press('Enter'); await box.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => location.hash === '#firewall'); await page.getByRole('heading', { level: 1, name: 'Firewall' }).waitFor();
  });
  await step('Suche nach ID', async () => { await page.keyboard.press('/'); await page.keyboard.type(U2); await page.locator('.adm-command button').filter({ hasText: U2 }).first().waitFor(); await page.keyboard.press('Escape'); await page.locator('.adm-command').waitFor({ state: 'hidden' }); });
  await step('Zurück', async () => { await page.goBack(); await page.waitForFunction(() => location.hash !== '#firewall'); await settled(page); await page.goForward(); await page.waitForFunction(() => location.hash === '#firewall'); });
  await step('Tooltip', async () => { await page.locator('.adm-topbar [data-tip]').first().focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); await page.locator('.adm-tip[data-open="true"]').waitFor(); await page.keyboard.press('Escape'); });
  await step('Profilmenü', async () => { const button = page.locator('.adm-profile'); await button.click(); await page.locator('.adm-popover').first().waitFor(); await page.keyboard.press('Escape'); await page.locator('.adm-popover').first().waitFor({ state: 'hidden' }); });
  await step('Seitenleiste', async () => { const side = page.locator('#cloudtix-admin-navigation'), before = (await side.boundingBox()).width; await page.getByRole('button', { name: 'Seitenleiste einklappen' }).click(); await page.waitForFunction((width) => document.querySelector('#cloudtix-admin-navigation').getBoundingClientRect().width < width - 40, before); await page.getByRole('button', { name: 'Seitenleiste ausklappen' }).click(); });
  await step('Entwurf schützt', async () => {
    await page.goto(base + '/dashboard/admin#system'); await settled(page); await page.locator('.adm-main textarea').fill('Neuer Hinweis');
    await page.locator('button[data-admin-tab="overview"]').first().click(); await pause(300); assert.equal(await page.evaluate(() => location.hash), '#system', 'ungespeicherter Hinweis hält den Wechsel an');
    await page.getByRole('button', { name: /Verwerfen/ }).first().click(); await page.locator('button[data-admin-tab="overview"]').first().click(); await page.waitForFunction(() => location.hash === '#overview');
  });
  await step('Rückfrage', async () => {
    await page.goto(base + '/dashboard/admin#premium'); await settled(page); await page.locator('.adm-row-open').first().click();
    let sent = 0; page.on('request', (request) => { if (request.method() === 'POST' && /premium/.test(request.url())) sent += 1; });
    await page.getByRole('button', { name: 'Premium entziehen' }).click(); const dialog = page.getByRole('alertdialog'); await dialog.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Abbrechen', 'Fokus liegt auf der sicheren Taste');
    await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' }); assert.equal(sent, 0, 'Abbrechen sendet nichts');
    await page.getByRole('button', { name: 'Premium entziehen' }).click(); await dialog.getByRole('button', { name: 'Entziehen' }).click(); await pause(300); assert.equal(sent, 1, 'Bestätigen sendet genau einmal');
  });
  await step('Fokus bleibt im Dialog', async () => {
    await page.goto(base + '/dashboard/admin#servers'); await settled(page); await page.getByRole('button', { name: /Rolle auf .* vergeben/ }).first().click(); await page.locator('dialog.adm-dialog[open]').waitFor();
    for (let i = 0; i < 14; i++) await page.keyboard.press('Tab'); assert(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement.closest('dialog,[data-dashboard-surface]'))));
    await page.keyboard.press('Escape'); await page.locator('dialog.adm-dialog[open]').waitFor({ state: 'hidden' });
  });
  await step('Discord-ID', async () => {
    await page.goto(base + '/dashboard/admin#speedrun'); await settled(page); await page.locator('.adm-cell-open small').first().click(); await pause(300);
    assert.equal(await page.getByRole('dialog', { name: 'Discord-ID' }).count(), 0, 'eine Zeile öffnet ihre Einzelansicht, nicht das ID-Fenster');
    await page.goto(base + '/dashboard/admin#access'); await settled(page); await page.locator('.adm-copy button').first().click();
    const box = page.getByRole('dialog', { name: 'Discord-ID' }); await box.getByText('Nordlicht Community').waitFor(); await page.keyboard.press('Escape'); await box.waitFor({ state: 'hidden' });
  });
  await step('Bann überall wartet', async () => {
    await page.goto(base + '/dashboard/admin#userlookup'); await settled(page); await page.getByLabel('Discord-ID').fill(U2); await page.keyboard.press('Enter'); await page.locator('.adm-measures').waitFor();
    assert(await page.getByRole('button', { name: 'Bannen', exact: true }).isDisabled(), 'ohne Grund gesperrt'); await page.getByRole('radio', { name: 'Betrug' }).click(); await page.getByRole('button', { name: 'Bannen', exact: true }).click();
    const button = page.locator('dialog[open] footer button').last(); await button.waitFor(); await page.locator('dialog[open] input').fill('beispielkonto'); assert(await button.isDisabled(), 'Wartezeit gilt trotz richtigem Namen');
  });
  // Zuletzt, weil der Entwicklungsserver nach Fehlermeldungen eine Anzeige über die Seite legt.
  await step('Zu erledigen bei Teilausfall', async () => {
    await page.goto(base + '/dashboard/admin#overview'); await settled(page); const heading = page.locator('.adm-main h1');
    page.expectOutage = true; await page.route('**/ideas/admin/overview**', (route) => route.fulfill({ status: 503, json: { detail: 'Der Dienst antwortet gerade nicht.' } }));
    await page.getByRole('button', { name: 'Aktualisieren' }).click({ force: true }); await page.getByText('Ein Teil fehlt gerade').waitFor(); assert.equal(await heading.innerText(), 'Zu erledigen', 'eine unvollständige Liste nennt keine Zahl'); assert(await page.locator('.adm-main .adm-row').count() > 2, 'der Rest bleibt bedienbar');
    await page.unroute('**/ideas/admin/overview**'); await page.getByRole('button', { name: 'Erneut versuchen' }).click({ force: true }); await page.getByText('Ein Teil fehlt gerade').waitFor({ state: 'hidden' }); page.expectOutage = false;
  });
  await step('Kein Zugriff ohne Rolle', async () => {
    await page.route('**/team/me/**', (route) => route.fulfill({ json: { user_id: U, is_owner: false, roles: [{ key: 'trial', label: 'Trial' }], permissions: ['dashboard.access', 'members.view'], accessible_guilds: [], highest_rank: 10 } }));
    await page.goto('about:blank'); await page.goto(base + '/dashboard/admin#firewall'); await settled(page);
    const tabs = await page.locator('button[data-admin-tab]').evaluateAll((items) => [...new Set(items.map((item) => item.dataset.adminTab))]);
    assert(!tabs.includes('firewall') && !tabs.includes('team') && !tabs.includes('servers'), `zu viele Reiter: ${tabs}`); assert.notEqual(await page.evaluate(() => location.hash), '#firewall');
  });
  await context.close();
}

(async () => {
  const socket = require('node:net').createServer(); await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port; await new Promise((resolve) => socket.close(resolve));
  if (!process.env.ADMIN_CHECK_BASE) server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'dev', fixture, '--webpack', '-H', '127.0.0.1', '-p', String(port)], { cwd: fixture, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server?.stdout.on('data', (value) => { log += value; }); server?.stderr.on('data', (value) => { log += value; });
  const base = process.env.ADMIN_CHECK_BASE || 'http://127.0.0.1:' + port;
  let ready = false;
  for (let i = 0; i < 240 && !ready; i++) { try { ready = (await fetch(base + '/bereit', { signal: AbortSignal.timeout(60000) })).ok; } catch { /* startet noch */ } if (!ready) await pause(500); }
  assert(ready, log.slice(-3000));
  if (process.env.ADMIN_CHECK_SERVE) { console.log(base); await new Promise((resolve) => { process.on('SIGTERM', resolve); process.on('SIGINT', resolve); }); return; }
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const pages = PAGES.filter(([id]) => !only.length || only.includes(id));
  const runs = [
    { name: 'pc-dunkel', size: { width: 1440, height: 950 }, theme: 'dark', language: 'de', mode: 'full' }, { name: 'pc-hell-en', deep: true, size: { width: 1440, height: 950 }, theme: 'light', language: 'en', mode: 'full' },
    { name: 'tablet', size: { width: 834, height: 1112 }, theme: 'dark', language: 'de', mode: 'full' }, { name: 'handy', deep: true, size: { width: 375, height: 812 }, theme: 'light', language: 'de', mode: 'full' },
    { name: 'leer', size: { width: 1280, height: 900 }, theme: 'dark', language: 'de', mode: 'empty' }, { name: 'ausfall', size: { width: 1280, height: 900 }, theme: 'dark', language: 'de', mode: 'error' },
  ].filter((run) => !process.env.ADMIN_CHECK_RUNS || process.env.ADMIN_CHECK_RUNS.split(',').includes(run.name));
  // Jede Seite einmal öffnen, damit die Teile übersetzt sind; danach laufen vier Fenster nebeneinander.
  const jobs = runs.flatMap((run) => [0, 1].map((half) => () => visit({ ...run, base }, pages.filter((_, i) => i % 2 === half))));
  if (process.env.ADMIN_CHECK_RUNS ? process.env.ADMIN_CHECK_RUNS.includes('bedienung') : !only.length) jobs.unshift(() => behaviour(base));
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, async () => { while (jobs.length) await jobs.shift()(); }));
  if (unknown.size) console.log('Ohne Testantwort: ' + [...unknown].join(' '));
  console.log(problems.length ? `${problems.length} Befunde` : `In Ordnung: ${pages.length} Seiten in ${runs.length} Durchgängen`);
  process.exitCode = problems.length ? 1 : 0;
})().catch((error) => { console.error(error); console.error(log.slice(-3000)); process.exitCode = 1; }).finally(async () => {
  await browser?.close(); server?.kill(); fs.rmSync(fixture, { recursive: true, force: true });
});

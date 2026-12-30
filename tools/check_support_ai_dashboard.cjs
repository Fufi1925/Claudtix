#!/usr/bin/env node
/** Prüft die Seite „Beta Ticket-KI“ mit erfundenen Daten im Browser. Speichert keine Bilder. */
const assert = require('node:assert/strict');
const { start } = require('./support_ai_harness.cjs');
const official = '1530378233579704370';
const shots = process.env.SUPPORT_AI_SHOTS; // Nur zum Ansehen beim Entwickeln.

/** Läuft im Browser und ersetzt die Schnittstelle. */
function fake() {
  const day = back => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
  const state = window.supportState = {
    calls: [], fail: '',
    data: {
      can_manage: true, limits: { auto_close_hours: [2, 168], max_answers: [3, 40], hourly_limit: [5, 60] },
      settings: { enabled: false, answer_opening: true, read_images: true, send_guides: true, category_ids: [], support_info: true, info_channel_id: '', ping_team: true, ask_rating: true, auto_close: false, auto_close_hours: 24, max_answers: 20, hourly_limit: 30 },
      status: { state: 'off', problems: [], configured: true, available: true, last_error: '', model: 'm', vision_model: 'v' },
      knowledge: { pinned: false, active: null, versions: [
        { version: '2026.12.30-aaaaaaaa', date: '2026-12-30', entries: 1813, added: 12, changed: 4, removed: 1, stale: ['Tickets'], kinds: { feature: 66, command: 505, error: 960 }, position: 0 },
        { version: '2026.12.12-bbbbbbbb', date: '2026-12-12', entries: 1790, added: 3, changed: 9, removed: 0, stale: [], kinds: { feature: 65, command: 500 }, position: 1 }] },
      statistics: { days: 30, answers: 0, cached: 0, opened: 0, solved: 0, escalated: 0, errors: 0, images: 0, guides: 0, off_topic: 0, ratings: 0, rating: null, median_ms: null, daily: [], reasons: [], last: null },
      categories: [{ id: 5, name: 'Technik' }, { id: 6, name: 'Premium' }], channels: [{ id: '700', name: 'team-intern' }], guides: { available: 33, stale: 0 },
    },
  };
  state.data.knowledge.active = state.data.knowledge.versions[0];
  state.busy = () => { state.data.statistics = { ...state.data.statistics, answers: 148, opened: 61, solved: 39, escalated: 14, ratings: 22, rating: 4.4, median_ms: 2300, reasons: [{ reason: 'user_request', count: 8 }],
    last: { kind: 'answer', at: Math.floor(Date.now() / 1000) - 240, detail: '' }, daily: Array.from({ length: 21 }, (_, i) => ({ day: day(20 - i), answers: 2 + (i * 7) % 13, escalated: i % 3 === 0 ? 1 : 0, solved: i % 4 })) }; };
  const snapshot = (server = '91') => ({
    user: { id: '222222222222222222', name: 'mira.k', display_name: 'Mira', avatar: '', created_at: 1600000000, joined_at: 1790000000, present: true }, collected_at: Math.floor(Date.now() / 1000), server_id: server,
    servers: [{ id: '91', name: 'Nordlicht RP mit einem wirklich langen Servernamen', icon: '', members: 420, authority_label: 'Inhaber', owner: true, administrator: true, permissions: ['Administrator', 'Server verwalten'] }, { id: '92', name: 'Zweitserver', icon: '', members: 12, authority_label: 'Server verwalten', owner: false, administrator: false, permissions: ['Server verwalten'] }],
    dashboard: { level: 'Inhaber', areas: Array(58).fill('x'), restricted: [] },
    server: { id: server, name: server === '91' ? 'Nordlicht RP' : 'Zweitserver', icon: '', bot_ready: true, bot_administrator: false, bot_missing: ['Kanäle verwalten'], roles_above_bot: 2, premium: false, prefix: '>', deep: true,
      modules: [{ key: 'server-stats', name: 'Server-Statistiken', enabled: true, configured: true, missing: ['Kanäle verwalten'], path: '' }, { key: 'music', name: 'Musik', enabled: false, configured: false, missing: [], path: '' }, { key: 'tickets', name: 'Tickets', enabled: true, configured: true, missing: [], path: '' }],
      causes: [{ severity: 'high', area: 'Server-Statistiken', problem: 'Dem Bot fehlt: Kanäle verwalten', solution: 'Bot-Rolle in den Servereinstellungen ergänzen.' }, { severity: 'medium', area: 'Rollenhierarchie', problem: '2 Rollen stehen auf oder über der Bot-Rolle.', solution: 'Bot-Rolle nach oben ziehen.' }] },
  });
  const ticket = { channel_id: '800000000000000001', channel_name: 'ticket-0042', ticket_number: 42, category: 'Technik', language: 'de', status: 'escalated', opened_at: 1798500000, updated_at: 1798580000, answers: 3, server_id: '91', rating: 0, closed_at: 0 };
  const detail = server => ({ ticket: { ...ticket, summary: '', snapshot_at: 1, url: 'https://discord.com/channels/1/2' }, snapshot: snapshot(server), messages_complete: true,
    escalation: { reason_label: 'Keine verlässliche Lösung', problem: 'Die Zähler der Server-Statistiken werden nicht angelegt.', tried: ['Kategorie prüfen'], errors: ['Kategorie ist voll'], cause: 'Fehlende Berechtigung', outcome: 'offen', screenshots: 1, at: 1 },
    messages: [{ id: '1', role: 'user', author: 'Mira', text: 'Meine Statistiken fehlen', attachments: 1, at: 1798500000 }, { id: '2', role: 'ai', author: 'CloudTIX', text: 'Prüfe zuerst **Kanäle verwalten**.', attachments: 0, at: 1798500004 }] });
  const reply = (name, value) => (...args) => { state.calls.push([name, ...args.slice(1)]); if (state.fail === name) return Promise.reject(Object.assign(new Error('Speichern gerade nicht möglich.'), { status: 503 })); return Promise.resolve(structuredClone(typeof value === 'function' ? value(...args) : value)); };
  window.auditApi = {
    supportAiAccess: reply('access', { allowed: true, can_manage: true }), getSupportOperationsAccess: reply('ops', { allowed: false }),
    supportAi: reply('load', () => state.data),
    saveSupportAi: reply('save', (_, change) => { Object.assign(state.data.settings, change); state.data.status.state = state.data.settings.enabled ? 'on' : 'off'; return state.data; }),
    chooseSupportKnowledge: reply('knowledge', (_, version) => { const k = state.data.knowledge; k.active = k.versions.find(row => row.version === version); k.pinned = k.active.position > 0; return state.data; }),
    testSupportAi: reply('test', (_, text) => ({ action: /3/.test(text) ? 'off_topic' : 'answer', text: 'Öffne Statistik & Logs → Server-Statistiken.', language: 'de', reason: '', guides: [], sources: [{ id: 'a', title: 'Server-Statistiken', stale: false }], confidence: 1, cached: false, model: true, milliseconds: 2100 })),
    supportAiTickets: reply('tickets', () => ({ tickets: state.empty ? [] : [{ ...ticket, user: 'mira.k', reason: 'Keine verlässliche Lösung' }, { ...ticket, channel_id: '800000000000000002', status: 'active', user: 'jonas', category: 'Premium' }] })),
    supportAiTicket: reply('ticket', () => detail('91')), refreshSupportTicket: reply('refresh', (_, __, server) => detail(server || '91')),
    resumeSupportTicket: reply('resume', () => { const value = detail('91'); value.ticket.status = 'active'; return value; }),
  };
}

(async () => {
  const app = await start();
  const url = id => `${app.origin}/dashboard/guild/${id}/beta-ticket-ki`;
  const calls = (page, name) => page.evaluate(wanted => window.supportState.calls.filter(row => row[0] === wanted), name);
  const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false }); };
  try {
    // Fremder Server: weder Seite noch Navigation.
    const foreign = await app.page({}, { script: fake });
    await foreign.goto(url('111111111111111111'));
    await foreign.locator('[data-audit-error]').waitFor();
    assert.equal(await foreign.locator('a[href$="/beta-ticket-ki"]').count(), 0);

    const page = await app.page({ viewport: { width: 1440, height: 950 } }, { script: fake });
    await page.goto(url(official));
    await page.getByText('Ausgeschaltet', { exact: true }).waitFor();
    assert.equal(await page.locator('.cloudtix-workspace-navigation a[href$="/beta-ticket-ki"]').count(), 1);
    // Ohne Daten keine erfundenen Zahlen und kein leeres Diagramm.
    assert.match(await page.locator('dl').first().innerText(), /–/);
    assert.equal(await page.getByRole('img', { name: /Antworten pro Tag/ }).count(), 0);
    // Schalter speichert, Ausschalten fragt nach.
    const power = page.getByRole('switch', { name: 'Beta Ticket-KI', exact: true });
    await power.click();
    await page.getByText('Beantwortet Tickets', { exact: true }).waitFor();
    assert.deepEqual((await calls(page, 'save'))[0][1], { enabled: true });
    await power.click();
    await page.getByText('Beta Ticket-KI ausschalten?').waitFor();
    await page.getByRole('button', { name: 'Ausschalten', exact: true }).click();
    await page.getByText('Die bisherige Ticket-KI ist zuständig.').waitFor();
    await page.evaluate(() => { window.supportState.fail = 'save'; });
    await power.click();
    await page.getByText('Speichern gerade nicht möglich.').first().waitFor();
    assert.equal(await power.getAttribute('aria-checked'), 'false');
    await page.evaluate(() => { window.supportState.fail = ''; });

    // Ticket-Detail mit allen geforderten Angaben.
    await page.getByRole('button', { name: /mira\.k/ }).click();
    for (const heading of ['KI-Zusammenfassung', 'Nutzer', 'Verwaltbare Server mit CloudTIX', 'Berechtigungen', 'CloudTIX auf Nordlicht RP', 'Erkannte Ursachen', 'Verlauf']) await page.getByRole('heading', { name: heading, exact: true }).waitFor();
    await shot(page, 'detail');
    await page.getByRole('button', { name: /Zweitserver/ }).click();
    await page.getByRole('heading', { name: 'CloudTIX auf Zweitserver' }).waitFor();
    assert.equal((await calls(page, 'refresh'))[0][2], '92');
    await page.getByRole('button', { name: 'Diagnose aktualisieren' }).click();
    await page.getByText('Diagnose aktualisiert.').waitFor();
    await page.getByRole('button', { name: 'An KI zurückgeben' }).click();
    await page.getByText('Die KI antwortet wieder.').waitFor();

    // Tastatur wechselt die Bereiche.
    await page.getByRole('tab', { name: 'Tickets' }).focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.getByRole('tab', { name: 'Testbereich' }).getAttribute('aria-selected'), 'true');
    await page.getByRole('textbox', { name: 'Testfrage' }).fill('Wie aktiviere ich die Statistiken?');
    await page.keyboard.press('Enter');
    await page.getByText('Öffne Statistik & Logs → Server-Statistiken.').waitFor();
    await page.getByRole('textbox', { name: 'Testfrage' }).fill('Und danach?');
    await page.getByRole('button', { name: 'Senden' }).click();
    await page.waitForFunction(() => window.supportState.calls.filter(row => row[0] === 'test').length === 2);
    assert.equal((await calls(page, 'test'))[1][2].length, 2);
    await shot(page, 'trial');

    await page.getByRole('tab', { name: 'Einstellungen' }).click();
    await page.getByRole('switch', { name: 'Bei Inaktivität schließen' }).click();
    const hours = page.getByLabel(/Wartezeit in Stunden/);
    await hours.fill('1');
    await page.getByText('Ein Wert liegt außerhalb der Grenzen').first().waitFor();
    await hours.fill('48');
    await page.getByLabel('Technik').check();
    await shot(page, 'settings');
    await page.getByRole('button', { name: 'Änderungen speichern' }).last().click();
    await page.getByText('Gespeichert.').first().waitFor();
    const saved = (await calls(page, 'save')).at(-1)[1];
    assert.deepEqual(saved, { category_ids: [5], auto_close: true, auto_close_hours: 48 });

    await page.getByRole('tab', { name: 'Wissen' }).click();
    await page.getByRole('button', { name: 'Auf diesen Stand zurück' }).click();
    await page.getByRole('button', { name: 'Wechseln', exact: true }).click();
    await page.getByText('Du nutzt bewusst einen früheren Stand.', { exact: false }).waitFor();
    await shot(page, 'knowledge');

    // Gefüllte Zahlen, helles Design, Englisch, Handy ohne seitliches Scrollen.
    for (const [name, options, theme, language] of [['light', { viewport: { width: 1280, height: 900 } }, 'light', 'en'], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 'dark', 'de']]) {
      const view = await app.page(options, { script: fake });
      await view.addInitScript(lang => { window.supportState.busy(); localStorage.setItem('language', lang); }, language);
      await view.goto(url(official));
      await view.getByRole('tab', { name: 'Tickets' }).waitFor();
      await view.evaluate(([mode, lang]) => { document.documentElement.dataset.theme = mode; document.documentElement.lang = lang; window.monoLanguage(lang); }, [theme, language]);
      await view.getByRole('img', { name: language === 'en' ? /Answers per day/ : /Antworten pro Tag/ }).waitFor();
      if (language === 'en') assert.equal(await view.getByText(/Beantwortet|Einstellungen|Wissen/).count(), 0);
      const extra = await view.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert(extra <= 1, `${name}: ${extra} px zu breit`);
      const small = await view.evaluate(() => [...document.querySelectorAll('.ct-tab-content button, .ct-tab-content a, .ct-tab-content summary')].filter(e => e.getAttribute('role') !== 'switch' && e.offsetHeight && e.offsetHeight < 44).map(e => e.innerText || e.getAttribute('aria-label')));
      assert.deepEqual(small, []);
      await shot(view, name);
      if (name === 'phone') {
        await view.getByRole('button', { name: /mira\.k/ }).click();
        await view.getByRole('button', { name: 'Alle Tickets' }).waitFor();
        assert(await view.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
        await view.getByRole('heading', { name: 'KI-Zusammenfassung' }).scrollIntoViewIfNeeded();
        await shot(view, 'phone-detail');
        await view.getByRole('button', { name: 'Alle Tickets' }).click();
        await view.getByRole('button', { name: /jonas/ }).waitFor();
      }
      assert.deepEqual(view.problems, []);
    }
    assert.deepEqual(page.problems, []);
    console.log('Beta Ticket-KI: Dashboard geprüft');
  } finally { await app.stop(); }
})().catch(error => { console.error(String(error.stack || error).slice(0, 1500)); process.exit(1); });

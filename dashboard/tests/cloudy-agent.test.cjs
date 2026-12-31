/** Server checks for Cloudy: registry, risk, signed release and audit marker. */
require('./security-fixture.cjs');
const { test } = require('node:test'), assert = require('node:assert/strict'), Module = require('node:module'), fs = require('node:fs'), path = require('node:path');
process.env.DASHBOARD_API_KEY = require('node:crypto').randomBytes(40).toString('base64url');
const { NextRequest } = require('next/server');
const G = '111111111111111111', O = '222222222222222222', U = '333333333333333333';
let session, guilds, banned, team, sent = [];
const reset = () => { session = { user: { id: U } }; guilds = new Set([G]); banned = false; team = null; sent = []; };
const load = Module._load;
Module._load = function (name, ...args) {
  if (name === 'next-auth/next') return { getServerSession: async () => session };
  if (name === '@/lib/auth') return { authOptions: {} };
  if (name === '@/lib/cloudy-context-server') return { cloudyContextBanState: async () => banned };
  if (name === '@/lib/guild-auth') return { verifyGuildAccess: async id => guilds.has(id) ? { allowed: true, status: 200 } : { allowed: false, status: 403, reason: 'Denied' }, fetchBanState: async () => ({ banned: false }), isGlobalAdmin: () => false, isOwnerId: () => false, fetchTeamAccess: async () => team, hasTeamPermission: async () => false, managesGuildOnDiscord: async () => true };
  return load.call(this, name, ...args);
};
const realFetch = global.fetch;
global.fetch = async (url, options) => { sent.push({ url: String(url), claim: JSON.parse(Buffer.from(new Headers(options.headers).get('X-Cloudtix-Actor').split('.')[0], 'base64url')) }); return new Response('{}', { headers: { 'content-type': 'application/json' } }); };
test.after(() => { global.fetch = realFetch; Module._load = load; });
test.beforeEach(reset);
const policy = require('../lib/cloudy-policy.ts'), tickets = require('../lib/cloudy-ticket.ts'), route = require('../app/api/cloudy/authorize/route.ts'), bff = require('../app/api/bot/[...path]/route.ts');
const toggle = (module, enabled, guild = G) => ({ path: `/guilds/${guild}/modules/${module}`, method: 'PATCH', body: { enabled } });
async function ask(body, headers = {}) { const response = await route.POST(new NextRequest('http://localhost/api/cloudy/authorize', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })); return { status: response.status, ...await response.json() }; }
async function write(change, headers = {}, body = JSON.stringify(change.body)) { return bff[change.method](new NextRequest('http://localhost/api/bot' + change.path, { method: change.method, headers, body }), { params: Promise.resolve({ path: change.path.slice(1).split('/') }) }); }

test('only registered endpoints, fields and values are actions', () => {
  for (const [bad, why] of [
    [toggle('dashboard-access', true), 'unknown module'], [toggle('tickets', 'yes'), 'wrong type'], [{ ...toggle('tickets', true), method: 'DELETE' }, 'method'], [{ ...toggle('tickets', true), body: { enabled: true, owner: 'x' } }, 'extra field'],
    [{ path: `/guild-access/${G}/users`, method: 'POST', body: { user_id: U } }, 'access grants'], [{ path: `/backup/${G}/auto`, method: 'POST', body: { enabled: true } }, 'backups'], [{ path: `/guilds/${G}/modules/tickets/../../x`, method: 'PATCH', body: { enabled: true } }, 'path tricks'],
    [{ path: `/premium/server/${G}`, method: 'POST', body: {} }, 'premium'], [{ path: '/admin/member-action', method: 'POST', body: { guild_id: G, user_id: U, action: 'delete_channel', reason: 'x' } }, 'other admin action'],
    [{ path: '/admin/member-action', method: 'POST', body: { guild_id: G, user_id: U, action: 'mute', reason: 'x' } }, 'mute without duration'], [{ path: `/leveling/${G}`, method: 'PATCH', body: { min_xp: -1 } }, 'range'], [null, 'nothing'], [{ path: 5, method: 'PATCH', body: {} }, 'shape'],
  ]) assert.equal(policy.cloudyWriteTarget(bad), null, why);
  assert.equal(policy.cloudyWritePlan([toggle('tickets', true), toggle('tickets', true, O)]), null, 'one server per plan');
  assert.equal(policy.cloudyWritePlan([]), null);
});
test('harmless means reversible and without influence on protection or roles', () => {
  const asks = (writes, review) => policy.cloudyWritePlan(writes, review).confirm;
  assert.equal(asks([toggle('tickets', true)]), false);
  assert.equal(asks([{ path: `/guilds/${G}/welcome`, method: 'PATCH', body: { welcome_message: 'Hallo' } }]), false);
  assert.equal(asks([toggle('tickets', true)], true), true, 'suggested by the AI');
  for (const change of [toggle('tickets', false), toggle('antinuke', true), toggle('jail', true), toggle('voice-stats', true), { path: `/antinuke/${G}`, method: 'PATCH', body: { status: true } }, { path: `/verify/${G}`, method: 'PATCH', body: { enabled: true } }, { path: `/guilds/${G}/autorole`, method: 'PATCH', body: { humans: [O] } }, { path: `/guilds/${G}/prefix`, method: 'POST', body: { prefix: '!' } }, { path: `/moderation/${G}/warnings`, method: 'POST', body: { user_id: U, reason: 'Spam' } }])
    assert.equal(asks([change]), true, change.path);
  assert.equal(asks(['tickets', 'welcome', 'leave'].map(key => toggle(key, true))), true, 'many modules at once');
});
test('every module of the bot that Cloudy may switch is known to the website', () => {
  const python = fs.readFileSync(path.join(__dirname, '../../bot/utils/guild_modules.py'), 'utf8').match(/MODULE_KEYS = frozenset\(\{([\s\S]*?)\}\)/)[1];
  for (const key of [...python.matchAll(/"([a-z0-9-]+)"/g)].map(match => match[1]).filter(key => !['voice-stats', 'ai-chat', 'rp-assistant'].includes(key))) assert.ok(policy.cloudyWriteTarget(toggle(key, true)), key);
});
test('identity, access and confirmation are decided on the server', async () => {
  const writes = [toggle('tickets', true)], sensitive = [toggle('tickets', false)];
  assert.deepEqual(await ask({ writes }), { status: 200, allowed: true, confirm: false });
  assert.ok((await ask({ writes, release: true })).ticket);
  const pending = await ask({ writes: sensitive, release: true }); assert.equal(pending.confirm, true); assert.equal(pending.ticket, undefined, 'no release without a yes');
  assert.ok((await ask({ writes: sensitive, release: true, confirmed: true })).ticket);
  assert.equal((await ask({ writes: [toggle('tickets', true, O)], release: true })).code, 'guild');
  assert.equal((await ask({ path: `/dashboard/guild/${O}/tickets` })).code, 'guild'); assert.equal((await ask({ path: `/dashboard/guild/${G}/tickets` })).allowed, true);
  assert.equal((await ask({ path: '/dashboard/admin#owner' })).code, 'admin'); team = { roles: [{ key: 'support' }] }; assert.equal((await ask({ path: '/dashboard/admin' })).allowed, true);
  assert.equal((await ask({ path: `/dashboard/guild/${G}`, writes: [toggle('tickets', true, O)] })).code, 'invalid');
  guilds.add(policy.CLOUDY_READONLY_GUILD); assert.equal((await ask({ writes: [toggle('tickets', true, policy.CLOUDY_READONLY_GUILD)] })).code, 'readonly');
  banned = true; assert.equal((await ask({ writes })).code, 'banned'); banned = undefined; assert.equal((await ask({ writes })).status, 503);
  banned = false; session = null; assert.equal((await ask({ writes })).status, 401); assert.equal((await ask({ path: '/premium' })).allowed, true);
});
test('malformed and foreign requests are refused', async () => {
  for (const body of ['{', '[]', {}, { path: 'https://evil.example' }, { path: '//evil.example' }, { path: '/dashboard/guild/1/tickets' }, { path: '/x?y=1' }, { writes: 'x' }, { writes: Array(17).fill(toggle('tickets', true)) }]) assert.equal((await ask(body)).code, 'invalid', JSON.stringify(body));
  assert.equal((await ask({ path: '/premium' }, { origin: 'https://evil.example' })).code, 'origin'); assert.equal((await ask({ path: '/premium' }, { 'sec-fetch-site': 'cross-site' })).code, 'origin');
});
test('a release fits one person, one path, one content and a short time', async () => {
  const change = toggle('tickets', true), body = JSON.stringify(change.body), now = Date.now(), ticket = tickets.signCloudyTicket(U, G, [change], false, now);
  const check = (over = {}) => tickets.verifyCloudyTicket(over.ticket ?? ticket, over.sub ?? U, 'PATCH', over.path ?? change.path, over.body ?? body, over.now ?? now);
  assert.deepEqual(check(), { confirmed: false });
  const [payload, mac] = ticket.split('.'), forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url')), confirmed: true })).toString('base64url');
  for (const over of [{ sub: O }, { path: `/guilds/${G}/modules/antinuke` }, { body: '{"enabled":false}' }, { now: now + 120_000 }, { now: now - 60_000 }, { ticket: `${forged}.${mac}` }, { ticket: 'x' }, { ticket: '' }, { ticket: `${ticket}.x` }]) assert.equal(check(over), null, JSON.stringify(over));
});
test('the proxy marks Cloudy in the signed claim and refuses a wrong release', async () => {
  const change = toggle('tickets', true), { ticket } = await ask({ writes: [change], release: true });
  assert.equal((await write(change, { 'x-cloudy-ticket': ticket })).status, 200); assert.equal(sent[0].claim.headers['x-dashboard-via'], 'cloudy'); assert.equal(sent[0].claim.headers['x-dashboard-via-confirmed'], '0');
  sent = []; assert.equal((await write(toggle('tickets', false), { 'x-cloudy-ticket': ticket })).status, 403); assert.equal((await write(change, { 'x-cloudy-ticket': 'x.y' })).status, 403); assert.equal(sent.length, 0);
  // A release never replaces the permission check of the write itself.
  guilds.clear(); assert.equal((await write(change, { 'x-cloudy-ticket': ticket })).status, 403); assert.equal(sent.length, 0); guilds.add(G);
  await write(change, { 'x-dashboard-via': 'cloudy' }); assert.equal(sent[0].claim.headers['x-dashboard-via'], undefined, 'browser headers are not trusted');
  await write(change, { 'x-cloudy-page': '1' }); assert.equal(sent[1].claim.headers['x-dashboard-via'], 'cloudy-page');
});
test('answers of the AI cannot carry code, selectors or addresses', () => {
  const { normalizeCloudyIntent } = require('../lib/cloudy-intent.ts');
  assert.deepEqual(normalizeCloudyIntent({ kind: 'back' }), { kind: 'back' }); assert.equal(normalizeCloudyIntent({ kind: 'configure', review: true, changes: [{ module: 'tickets', field: 'enabled', value: true }] }).review, true);
  for (const bad of [{ kind: 'ui', steps: [{ control: '#delete', action: 'press' }] }, { kind: 'ui', steps: [{ control: 'c1', action: 'eval', value: 'alert(1)' }] }, { kind: 'ui', steps: [{ control: 'c1', action: 'press', value: 'x' }] }, { kind: 'ui', steps: Array(6).fill({ control: 'c1', action: 'press' }) }, { kind: 'ui' }, { kind: 'navigate', destination: 'https://evil.example' }, { kind: 'navigate', destination: 'tickets', steps: [{ control: 'c1', action: 'press' }] }, { kind: 'script' }])
    assert.equal(normalizeCloudyIntent(bad), null, JSON.stringify(bad));
});
test('the way back shortens the trail and unknown settings fall back safely', () => {
  const visit = require('../lib/cloudy-session.ts'); visit.resetCloudyTrail(); assert.equal(visit.previousCloudyVisit(), null);
  for (const page of ['/a', '/b', '/b', '/c']) visit.recordCloudyVisit(page); assert.equal(visit.previousCloudyVisit(), '/b'); visit.recordCloudyVisit('/b'); assert.equal(visit.previousCloudyVisit(), '/a');
  assert.deepEqual(visit.normalizeCloudyAutomation({ mode: 'root', motion: 1 }), { mode: 'auto', motion: 'full' }); assert.deepEqual(visit.normalizeCloudyAutomation(null), visit.CLOUDY_AUTOMATION_DEFAULT);
  const done = visit.beginCloudyPageAction(), track = visit.trackCloudyPageWrite(); track(new Error('nein')); done.end(); assert.equal(done.writes.failed, 1); assert.equal(visit.trackCloudyPageWrite(), null);
});
test('every registered page exists and has a permission scope', () => {
  const root = path.join(__dirname, '../app'), pages = require('../public/cloudy-knowledge.json').filter(entry => entry.path);
  for (const { id, path: page } of pages) {
    const href = page.replace('{guildId}', G), scope = policy.cloudyDestinationScope(href);
    assert.equal(scope, page.includes('{guildId}') ? 'guild' : page.startsWith('/dashboard/admin') ? 'admin' : 'public', id);
    const folder = path.join(root, page.split('#')[0].replace('{guildId}', '[guildId]'));
    assert.ok(fs.existsSync(path.join(folder, 'page.tsx')) || fs.existsSync(path.join(folder, 'route.ts')), `${id}: ${page}`);
  }
});

test('the outfit gallery is limited to the signed-in account and its own read and write methods', async () => {
  const path = '/bot/account/' + U + '/companion/outfits';
  const save = { path, method: 'PATCH', body: { op: 'create', name: 'Cloudy', look: require('../lib/cloudy-accessories.ts').CLOUDY_DEFAULT_LOOK } };
  for (const method of ['GET', 'PATCH']) {
    assert.equal((await write({ ...save, method, body: method === 'GET' ? undefined : save.body })).status, 200);
    assert.equal(sent.at(-1).claim.actor, U);
    assert.equal((await write({ path: path.replace(U, O), method })).status, 403);
  }
  for (const method of ['POST', 'DELETE', 'PUT']) assert.equal((await write({ path, method })).status, 405);
  assert.equal((await write({ ...save, path: path + '/other' })).status, 404);
  session = null;
  assert.equal((await write(save)).status, 401);
  assert.equal(sent.length, 2);
});

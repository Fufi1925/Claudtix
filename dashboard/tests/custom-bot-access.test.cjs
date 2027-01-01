/** Custom bot routes of the proxy: allowed shapes, Manage Server, origin and the signed actor. */
require('./security-fixture.cjs');
const { test } = require('node:test'), assert = require('node:assert/strict'), Module = require('node:module');
const { NextRequest } = require('next/server');
const originalLoad = Module._load, originalFetch = global.fetch;
const actor = '900000000000000001', guild = '900000000000000002', site = 'https://frontend.example.test';
let session, access, manages, calls = [];
process.env.API_BASE_URL = 'https://synthetic-bot.example.test/api/v1'; process.env.NEXTAUTH_URL = site;
Module._load = function (name, ...args) {
  if (name === 'next-auth/next') return { getServerSession: async () => session };
  if (name === '@/lib/auth') return { authOptions: {} };
  if (name === '@/lib/guild-auth') return { fetchBanState: async () => ({ banned: false }), isGlobalAdmin: () => false, isOwnerId: () => false, isConfiguredOwner: () => false,
    verifyAdminAccess: async () => ({ allowed: false, status: 403, reason: 'Owner required' }), hasTeamPermission: async () => false, fetchTeamAccess: async () => null, hasAcceptedSupportAccess: async () => false,
    verifyGuildAccess: async () => access ? { allowed: true } : { allowed: false, status: 403, reason: 'No access' }, managesGuildOnDiscord: async () => manages, ownsGuildOnDiscord: async () => false, verifyOwnerIdAccess: async () => ({ allowed: false, status: 403, reason: 'No' }) };
  return originalLoad.call(this, name, ...args);
};
const route = require('../app/api/bot/[...path]/route.ts');
global.fetch = async (url, options) => { calls.push({ url: String(url), options }); return new Response('{"detail":{"code":"invalid_token"}}', { status: 400, headers: { 'content-type': 'application/json' } }); };
test.after(() => { Module._load = originalLoad; global.fetch = originalFetch; });
test.beforeEach(() => { session = { user: { id: actor } }; access = manages = true; calls = []; });
const send = (method, segments, { body, origin = site, type = 'application/json' } = {}) => route[method](new NextRequest(`${site}/api/bot/${segments.join('/')}`,
  { method, headers: { ...(origin ? { origin } : {}), 'content-type': type }, body: body && JSON.stringify(body) }), { params: { path: segments } });

test('only the documented actions exist', async () => {
  for (const [method, rest] of [['POST', []], ['PATCH', []], ['GET', ['token']], ['POST', ['runtime']], ['POST', ['token', 'x']], ['DELETE', ['token']]])
    assert.equal((await send(method, ['custom-bot', guild, ...rest], { body: method === 'GET' ? undefined : {} })).status, 404, method + rest);
  assert.equal(calls.length, 0);
});
test('reading needs access, every change needs Manage Server on that server', async () => {
  access = false; assert.equal((await send('GET', ['custom-bot', guild])).status, 403);
  access = true; manages = false;
  for (const action of ['token', 'check', 'activate', 'deactivate']) assert.equal((await send('POST', ['custom-bot', guild, action], { body: {} })).status, 403);
  assert.equal((await send('DELETE', ['custom-bot', guild])).status, 403);
  assert.equal(calls.length, 0);
});
test('changes start on the website itself', async () => {
  assert.equal((await send('POST', ['custom-bot', guild, 'activate'], { body: {}, origin: 'https://other.example.test' })).status, 403);
  assert.equal((await send('POST', ['custom-bot', guild, 'activate'], { body: {}, origin: null })).status, 403);
  assert.equal((await send('POST', ['custom-bot', guild, 'activate'], { body: {}, type: 'text/plain' })).status, 415);
  assert.equal(calls.length, 0);
});
test('the token is forwarded once with a signed actor and never comes back', async () => {
  const token = 'synthetic-token-for-this-test-only-0000';
  const response = await send('POST', ['custom-bot', guild, 'token'], { body: { token } });
  assert.equal(response.status, 400); assert.equal(calls.length, 1);
  const text = await response.text();
  assert.equal(text.includes(token), false); assert.deepEqual(JSON.parse(text).detail, { code: 'invalid_token' });
  const proof = JSON.parse(Buffer.from(new Headers(calls[0].options.headers).get('x-cloudtix-actor').split('.')[0], 'base64url'));
  assert.deepEqual([proof.actor, proof.path], [actor, `/api/v1/custom-bot/${guild}/token`]);
  assert.equal((await send('POST', ['custom-bot', guild, 'token'], { body: { token: 'x'.repeat(3000) } })).status, 413);
});
test('grants stay with the owners', async () => {
  for (const [method, rest] of [['GET', []], ['POST', []], ['GET', ['servers']], ['DELETE', [guild]]]) assert.equal((await send(method, ['admin', 'custom-bots', ...rest], { body: method === 'POST' ? { guild_id: guild } : undefined })).status, 403);
  assert.equal(calls.length, 0);
});

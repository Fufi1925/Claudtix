require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { hasFreshSecurityCheck } = require('../lib/session-security.ts');
const { DASHBOARD_AUTH_VERSION } = require('../lib/discord-oauth.ts');
const { consentToken, consentedScopes } = require('../lib/oauth-consent.ts');
const { fetchSecurityRead } = require('../lib/security-fetch.ts');

test('verification proof is bound to signed identity, session and original deadline', () => {
  const now = Date.now();
  const token = { sub: '111', authVersion: DASHBOARD_AUTH_VERSION, sessionIssuedAtMs: now - 1000,
    securitySubject: '111', securitySessionIssuedAtMs: now - 1000, securityVerifiedUntilMs: now + 5000 };
  assert.equal(hasFreshSecurityCheck(token, now), true);
  for (const patch of [{ sub: '222' }, { securitySubject: '222' }, { sessionIssuedAtMs: now },
    { authVersion: 'old' }, { sessionRevoked: true }, { securityUnavailable: true },
    { securityVerifiedUntilMs: now }, { securityVerifiedUntilMs: now + 15001 }, { securityVerifiedUntilMs: '99999999999999' }]) {
    assert.equal(hasFreshSecurityCheck({ ...token, ...patch }, now), false);
  }
});
test('signed consent carries selected policy and never adds unselected metadata scopes', () => {
  assert.equal(consentedScopes(consentToken(true, 'identify guilds connections')), 'identify guilds connections');
  assert.equal(consentedScopes(consentToken(false, 'identify guilds connections')), 'identify guilds');
  assert.equal(consentedScopes(consentToken(true, 'identify guilds email')), 'identify guilds');
  assert.equal(consentedScopes(consentToken(true, 'identify guilds connections') + 'x'), 'identify guilds');
});
test('read retry recovers transient verification; writes and denials are never replayed', async () => {
  const original = global.fetch;
  try {
    let calls = 0;
    global.fetch = async () => ++calls === 1 ? Response.json({ code: 'security_unavailable' }, { status: 503 }) : Response.json({ ok: true });
    assert.equal((await fetchSecurityRead('/synthetic', {})).status, 200); assert.equal(calls, 2);
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      calls = 0;
      global.fetch = async () => { calls++; return Response.json({ code: 'security_unavailable' }, { status: 503 }); };
      assert.equal((await fetchSecurityRead('/synthetic', { method })).status, 503); assert.equal(calls, 1);
    }
    calls = 0;
    global.fetch = async () => { calls++; return Response.json({ detail: 'denied' }, { status: 403 }); };
    assert.equal((await fetchSecurityRead('/synthetic', {})).status, 403); assert.equal(calls, 1);
  } finally { global.fetch = original; }
});
test('cancelled retries do not issue another network read', async () => {
  const original = global.fetch, controller = new AbortController(); let calls = 0;
  try {
    global.fetch = async () => { calls++; controller.abort(); return Response.json({ code: 'security_unavailable' }, { status: 503 }); };
    await assert.rejects(fetchSecurityRead('/synthetic', { signal: controller.signal })); assert.equal(calls, 1);
  } finally { global.fetch = original; }
});

test('login metadata is queued after the response rather than blocking authorization', async () => {
  const Module = require('node:module'), originalLoad = Module._load, originalFetch = global.fetch;
  const queue = [], requests = [];
  Module._load = function(name, ...args) {
    const result = originalLoad.call(this, name, ...args);
    return name === 'next/server' ? { ...result, after: work => queue.push(work) } : result;
  };
  const authPath = require.resolve('../lib/auth.ts'); delete require.cache[authPath];
  process.env.DASHBOARD_API_KEY = 'synthetic-metadata-key';
  global.fetch = async (url, options) => {
    requests.push({ url: String(url), method: options?.method || 'GET' });
    return Response.json(String(url).startsWith('https://discord.com/') ? [] : { banned: false, revoked_before_ms: 0 });
  };
  try {
    const options = require(authPath).createAuthOptions('identify guilds', { entryPath: '/dashboard/guilds', userAgent: 'Synthetic' });
    const token = await options.callbacks.jwt({ token: { sub: 'metadata-user' }, account: { scope: 'identify guilds', access_token: 'synthetic-metadata-access' }, profile: {} });
    assert.equal(token.sessionRevoked, false); assert.equal(queue.length, 1);
    assert(requests.every(row => row.method === 'GET'), 'no history writes or guild snapshot before returning the session');
    assert(!requests.some(row => row.url.startsWith('https://discord.com/')));
    await queue[0]();
    assert(requests.some(row => row.url.includes('/access/logins') && row.method === 'POST'));
    assert(requests.some(row => row.url.includes('/owner-louckup/oauth-snapshot') && row.method === 'POST'));
  } finally { Module._load = originalLoad; global.fetch = originalFetch; delete require.cache[authPath]; }
});

test('readiness independently rejects missing, revoked and pending sessions', async () => {
  const Module = require('node:module'), originalLoad = Module._load;
  let session = null;
  Module._load = function(name, ...args) {
    if (name === 'next-auth/next') return { getServerSession: async () => session };
    return originalLoad.call(this, name, ...args);
  };
  try {
    const { GET } = require('../app/api/session-ready/route.ts');
    assert.equal((await GET()).status, 401);
    session = { user: { id: '111' }, hasDiscordToken: true, securityUnavailable: true };
    assert.equal((await GET()).status, 503);
    session = { user: { id: '111' }, hasDiscordToken: true, revoked: true };
    assert.equal((await GET()).status, 401);
    session = { user: { id: '111' }, hasDiscordToken: true };
    const ready = await GET(); assert.equal(ready.status, 204); assert.equal(ready.headers.get('cache-control'), 'no-store');
  } finally { Module._load = originalLoad; }
});

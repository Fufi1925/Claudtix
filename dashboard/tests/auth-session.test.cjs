require('./security-fixture.cjs');
/* Run with: node --test tests/auth-session.test.cjs */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { NextRequest } = require('next/server');
const { encode } = require('next-auth/jwt');
const { getServerSession } = require('next-auth/next');
const root = path.resolve(__dirname, '..');
const resolve = Module._resolveFilename;
const compile = Module._extensions['.ts'];
Module._resolveFilename = function (name, ...args) {
  return resolve.call(this, name.startsWith('@/') ? path.join(root, name.slice(2)) : name, ...args);
};
Module._extensions['.ts'] = (mod, file) => {
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, file);
};
const originalFetch = global.fetch;
const { DASHBOARD_AUTH_VERSION } = require('../lib/discord-oauth.ts');
const envNames = ['INTERNAL_ACTOR_SECRET', 'NEXTAUTH_SECRET', 'DASHBOARD_API_KEY', 'NEXTAUTH_URL', 'WARTUNG'];
const originalEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
let revoked = false;
global.fetch = async url => new Response(JSON.stringify(
  String(url).includes('/session-valid') ? { valid: !revoked, revoked_before_ms: revoked ? Date.now() + 10_000 : 0 } :
  String(url).includes('/access/check/') ? { banned: false } : { allowed: true }
), { headers: { 'content-type': 'application/json' } });
test.after(() => {
  global.fetch = originalFetch;
  Module._resolveFilename = resolve;
  if (compile) Module._extensions['.ts'] = compile; else delete Module._extensions['.ts'];
  for (const name of envNames) { if (originalEnv[name] === undefined) delete process.env[name]; else process.env[name] = originalEnv[name]; }
});
function load(secret, origin, dedicated) {
  process.env.DASHBOARD_API_KEY = dedicated ? crypto.randomBytes(32).toString('hex') : secret;
  if (dedicated) process.env.NEXTAUTH_SECRET = secret; else delete process.env.NEXTAUTH_SECRET;
  process.env.NEXTAUTH_URL = origin;
  process.env.WARTUNG = 'false';
  revoked = false;
  for (const file of ['middleware.ts', 'lib/auth.ts', 'lib/auth-session.ts', 'lib/auth-checks.ts']) delete require.cache[path.join(root, file)];
  return { middleware: require('../middleware.ts').default, options: require('../lib/auth.ts').authOptions };
}
function cookie(origin, token) {
  const name = origin.startsWith('https:') ? '__Secure-next-auth.session-token' : 'next-auth.session-token';
  // NextAuth splits larger cookies. Exercise that path too.
  return { [`${name}.0`]: token.slice(0, 100), [`${name}.1`]: token.slice(100) };
}
function request(origin, cookies, endpoint = '/dashboard') {
  return new NextRequest('http://127.0.0.1:3000' + endpoint, { headers: {
    'x-forwarded-host': new URL(origin).host,
    'x-forwarded-proto': new URL(origin).protocol.slice(0, -1),
    cookie: Object.entries(cookies).map(([key, value]) => `${key}=${value}`).join('; '),
  } });
}
for (const origin of ['http://localhost:3000', 'https://dashboard.example.test']) {
  for (const dedicated of [false, true]) {
    test(`Session survives dashboard/API navigation: ${new URL(origin).protocol} ${dedicated ? 'NEXTAUTH_SECRET' : 'API-key fallback'}`, async () => {
      const secret = crypto.randomBytes(32).toString('hex');
      if (!dedicated) { assert.throws(() => load(secret, origin, false), /NEXTAUTH_SECRET/); return; }
      const { middleware, options } = load(secret, origin, dedicated);
      const token = await encode({ secret: options.secret, token: { sub: '111', name: 'Test', accessToken: 'test-token', sessionIssuedAtMs: Date.now(), authVersion: DASHBOARD_AUTH_VERSION } });
      const cookies = cookie(origin, token);
      const session = await getServerSession({ headers: {}, cookies }, { getHeader() {}, setHeader() {}, setCookie() {} }, options);
      assert.equal(session?.user?.id, '111', 'server components must see the signed-in account');
      for (const endpoint of ['/dashboard', '/dashboard/guilds', '/api/bot/guilds/']) {
        const response = await middleware(request(origin, cookies, endpoint));
        assert.equal(response.status, 200, 'middleware must accept the same encrypted cookie');
        assert.equal(response.headers.get('location'), null, 'must not bounce to the homepage');
      }
    });
  }
}
test('Missing, forged, expired and revoked sessions stay blocked', async () => {
  const secret = crypto.randomBytes(32).toString('hex');
  const origin = 'https://dashboard.example.test';
  const { middleware } = load(secret, origin, true);
  const forged = await encode({ secret: crypto.randomBytes(32).toString('hex'), token: { sub: '111' } });
  const expired = await encode({ secret, token: { sub: '111' }, maxAge: -60 });
  for (const cookies of [{}, cookie(origin, forged), cookie(origin, expired)]) {
    const response = await middleware(request(origin, cookies));
    assert.equal(response.status, 307);
  }
  revoked = true;
  const token = await encode({ secret, token: { sub: 'revoked-user', sessionIssuedAtMs: Date.now() - 10_000, authVersion: DASHBOARD_AUTH_VERSION } });
  const response = await middleware(request(origin, cookie(origin, token)));
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get('location')).searchParams.get('error'), 'SessionRevoked');
});

test('all pre-cutover cookies lose dashboard, API and server-session access; new consent remains valid', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware, options } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  for (const authVersion of [undefined, 'previous-consent']) {
    const value = await encode({ secret: options.secret, token: { sub: 'old-user', accessToken: 'old-access', refreshToken: 'old-refresh', sessionIssuedAtMs: Date.now(), authVersion } });
    const cookies = cookie(origin, value);
    assert.equal((await middleware(request(origin, cookies))).status, 307);
    assert.equal((await middleware(request(origin, cookies, '/api/bot/guilds/'))).status, 401);
    const session = await getServerSession({ headers: {}, cookies }, { getHeader() {}, setHeader() {}, setCookie() {} }, options);
    assert.equal(session.user, undefined); assert.equal(session.accessToken, undefined); assert.equal(session.revoked, true);
  }
  const fresh = await options.callbacks.jwt({ token: { sub: 'new-user' }, account: { scope: 'identify connections guilds guilds.members.read', access_token: 'new-access' }, profile: {} });
  assert.equal(fresh.authVersion, DASHBOARD_AUTH_VERSION); assert.equal(fresh.sessionRevoked, false);
  const incomplete = await options.callbacks.jwt({ token: { sub: 'new-user' }, account: { scope: 'identify', access_token: 'old-scope-access' }, profile: {} });
  assert.equal(incomplete.sessionRevoked, true); assert.equal(incomplete.accessToken, undefined);
});

test('Auth logs retain the reason and omit credentials, tokens and state values', () => {
  const { options } = load(crypto.randomBytes(32).toString('hex'), 'https://dashboard.example.test', true);
  const entries = [];
  const original = console.error;
  const marker = 'do-not-log-test-secret';
  try {
    console.error = (...args) => entries.push(args);
    options.logger.error('OAUTH_CALLBACK_ERROR', {
      error: Object.assign(new Error('invalid_client (client authentication failed)'), {
        request: { headers: { Authorization: marker }, client_secret: marker },
        access_token: marker,
      }),
      providerId: 'discord',
    });
    options.logger.error('OAUTH_CALLBACK_ERROR', {
      error: new Error(`state mismatch, expected ${marker}, got ${marker}`),
      providerId: 'discord',
    });
  } finally { console.error = original; }
  assert.equal(entries[0][0], '[next-auth][OAUTH_CALLBACK_ERROR]');
  assert.equal(entries[0][1].message, 'invalid_client (client authentication failed)');
  assert.equal(entries[0][1].providerId, 'discord');
  assert.equal(entries[1][1].message, 'state mismatch (values redacted)');
  assert(!JSON.stringify(entries).includes(marker));
});

test('parallel middleware and NextAuth checks share a cutoff while old and new sessions remain distinct', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware, options } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  const previousFetch = global.fetch; let sessionCalls = 0, banCalls = 0;
  const cutoff = Date.now() - 5000;
  global.fetch = async url => {
    if (String(url).includes('/session-valid')) sessionCalls++;
    if (String(url).includes('/access/check/')) banCalls++;
    await new Promise(resolve => setTimeout(resolve, 20));
    return new Response(JSON.stringify(String(url).includes('/session-valid') ? { revoked_before_ms: cutoff } :
      String(url).includes('/access/check/') ? { banned: false } : { allowed: true }));
  };
  try {
    const token = { sub: 'overlap-user', sessionIssuedAtMs: cutoff + 1000, authVersion: DASHBOARD_AUTH_VERSION };
    const encoded = await encode({ secret: options.secret, token });
    const cookies = cookie(origin, encoded);
    const requests = await Promise.all(Array.from({ length: 20 }, () => middleware(request(origin, cookies))));
    assert.ok(requests.every(response => response.status === 200));
    const session = await options.callbacks.jwt({ token: { ...token }, account: null });
    assert.equal(Boolean(session.sessionRevoked), false);
    const old = await options.callbacks.jwt({ token: { ...token, sessionIssuedAtMs: cutoff - 1000 }, account: null });
    assert.equal(old.sessionRevoked, true);
    assert.equal(sessionCalls, 1); assert.equal(banCalls, 1);
  } finally { global.fetch = previousFetch; }
});
test('firewall failures close protected routes while health remains independent', async () => {
  const {middleware}=load(crypto.randomBytes(32).toString('hex'),'https://dashboard.example.test',true);
  const savedFetch=global.fetch;
  try {
    for(const mode of ['500','network','invalid','timeout']) {
      global.fetch=async (_url,init)=>{
        if(mode==='network')throw new TypeError('Synthetic network failure');
        if(mode==='timeout')return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(new DOMException('Synthetic timeout','TimeoutError')),{once:true}));
        return new Response(mode==='invalid'?'{}':'{}',{status:mode==='500'?500:200});
      };
      const response=await middleware(new NextRequest('https://dashboard.example.test/api/bot/admin/config'));
      assert.equal(response.status,503);assert.equal(response.headers.get('cache-control'),'no-store');
      assert.equal((await middleware(new NextRequest('https://dashboard.example.test/api/health'))).status,200);
    }
    global.fetch=async()=>new Response('{"allowed":false,"reason":"Synthetic deny"}');
    assert.equal((await middleware(new NextRequest('https://dashboard.example.test/api/bot/admin/config'))).status,403);
    global.fetch=async()=>new Response('{"allowed":true}');
    assert.equal((await middleware(new NextRequest('https://dashboard.example.test/'))).status,200);
  } finally {global.fetch=savedFetch}
});
test('a failed account check preserves identity but never authorizes protected routes',async()=>{
  const {options}=load(crypto.randomBytes(32).toString('hex'),'https://dashboard.example.test',true);
  const savedFetch=global.fetch;
  try {
    for(const response of [()=>new Response('{}',{status:500}),()=>new Response('{}'),()=>Promise.reject(new TypeError('Synthetic outage'))]) {
      global.fetch=async()=>response();
      assert.equal(await options.callbacks.signIn({user:{id:'111'},profile:{id:'111'}}),true);
      const token = await options.callbacks.jwt({ token: { sub: '111' }, account: { scope: 'identify guilds', access_token: 'synthetic' }, profile: {} });
      assert.equal(token.securityUnavailable, true);
      assert.equal(token.accessToken, 'synthetic');
      assert.notEqual(token.sessionRevoked, true);
      const session = await options.callbacks.session({ session: { user: {} }, token });
      assert.equal(session.securityUnavailable, true);
      assert.equal(session.securityVerifiedUntilMs, 0);
      assert.equal(await require('../lib/server-discord-token.ts').getDiscordAccessToken(session), undefined);
    }
  } finally {global.fetch=savedFetch}
});

test('temporary failures give pages an automatic recovery screen and APIs a bounded retry response', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware, options } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  const value = await encode({ secret: options.secret, token: { sub: 'pending-user', sessionIssuedAtMs: Date.now(), authVersion: DASHBOARD_AUTH_VERSION } });
  const savedFetch = global.fetch;
  global.fetch = async url => new Response(JSON.stringify(String(url).includes('/firewall/check') ? { allowed: true } : {}), { status: String(url).includes('/firewall/check') ? 200 : 503 });
  try {
    const page = await middleware(request(origin, cookie(origin, value), '/dashboard/guilds?sort=name'));
    assert.equal(page.status, 307);
    const rewrite = new URL(page.headers.get('location'));
    assert.equal(rewrite.pathname, '/auth/check'); assert.equal(rewrite.searchParams.get('next'), '/dashboard/guilds?sort=name');
    const api = await middleware(request(origin, cookie(origin, value), '/api/bot/guilds/'));
    assert.equal(api.status, 503); assert.equal((await api.json()).code, 'security_unavailable');
    assert.equal(api.headers.get('retry-after'), '2');
    assert.equal(api.headers.get('location'), null);
    const probe = await middleware(request(origin, cookie(origin, value), '/api/session-ready'));
    assert.equal(probe.status, 503); assert.equal((await probe.json()).code, 'security_unavailable');
  } finally { global.fetch = savedFetch; }
});

test('a known ban still refuses consent and a real revocation still removes access', async () => {
  const { options } = load(crypto.randomBytes(32).toString('hex'), 'https://dashboard.example.test', true);
  const savedFetch = global.fetch;
  global.fetch = async url => new Response(JSON.stringify(String(url).includes('/access/check/') ? { banned: true } : { revoked_before_ms: 0 }));
  try {
    assert.equal(await options.callbacks.signIn({ user: { id: 'banned-user' }, profile: {} }), false);
    const token = await options.callbacks.jwt({ token: { sub: 'banned-user', authVersion: DASHBOARD_AUTH_VERSION, sessionIssuedAtMs: Date.now(), accessToken: 'synthetic' } });
    assert.equal(token.sessionRevoked, true); assert.equal(token.accessToken, undefined);
  } finally { global.fetch = savedFetch; }
});

test('Discord login opens Discord only, keeps the target and reports a temporary outage', async () => {
  const { startDashboardDiscordSignIn } = require('../lib/dashboard-discord-signin.ts');
  const origin = 'https://dashboard.example.test';
  const previousFetch = global.fetch;
  try {
    for (const [status, data, expected] of [
      [200, { url: 'https://discord.com/api/oauth2/authorize?response_type=code' }, 'authorize'],
      [503, { code: 'security_unavailable' }, 'unavailable'],
      [403, { firewall: true }, 'failed'],
      [200, { url: origin + '/auth/success' }, 'failed'],
      [200, { url: 'https://discord.com.example.test/api/oauth2/authorize' }, 'failed'],
      [200, {}, 'failed'],
    ]) {
      const requests = [];
      global.fetch = async (url, options) => {
        requests.push({ url, options });
        return url === '/api/auth/csrf'
          ? Response.json({ csrfToken: 'synthetic-csrf' })
          : Response.json(data, { status });
      };
      const result = await startDashboardDiscordSignIn('/dashboard/guild/123?tab=settings', origin, false);
      assert.equal(result.kind, expected);
      assert.equal(requests.length, 2);
      const { url, options } = requests[1];
      assert.equal(new URL(url, origin).searchParams.get('scope'), 'identify guilds');
      assert.equal(options.body.get('csrfToken'), 'synthetic-csrf');
      assert.equal(options.body.get('callbackUrl'), '/auth/success?next=%2Fdashboard%2Fguild%2F123%3Ftab%3Dsettings');
    }
  } finally { global.fetch = previousFetch; }
});

test('Discord sign-in retries once when the firewall declines to forward the first request', async () => {
  const { startDashboardDiscordSignIn } = require('../lib/dashboard-discord-signin.ts');
  const priorFetch = global.fetch;
  const posts = [];
  global.fetch = async (url, options) => {
    if (url === '/api/auth/csrf') return Response.json({ csrfToken: 'synthetic-csrf' });
    posts.push({ url, body: options.body.toString() });
    if (posts.length === 1) return Response.json(
      { code: 'security_unavailable' }, { status: 503, headers: { 'Retry-After': '2' } },
    );
    return Response.json({ url: 'https://discord.com/api/oauth2/authorize?response_type=code' });
  };
  try {
    const result = await startDashboardDiscordSignIn('/dashboard', 'https://dashboard.example.test', false);
    assert.equal(result.kind, 'authorize');
    assert.equal(posts.length, 2);
    assert.deepEqual(posts[0], posts[1]);
  } finally { global.fetch = priorFetch; }
});

test('a slow or unavailable firewall still leads anonymous dashboard visitors to the guarded sign-in', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  const previousFetch = global.fetch;
  try {
    for (const busy of [false, true]) {
      global.fetch = async (_url, { signal }) => {
        if (busy) return Response.json({}, { status: 503 });
        await new Promise(resolve => setTimeout(resolve, 1600));
        signal.throwIfAborted();
        return Response.json({ allowed: true });
      };
      const response = await middleware(new NextRequest(origin + '/dashboard/guilds?sort=name'));
      assert.equal(response.status, 307);
      assert.equal(response.headers.get('x-middleware-next'), null);
      const location = new URL(response.headers.get('location'));
      assert.equal(location.pathname, '/auth/login');
      assert.equal(location.searchParams.get('next'), '/dashboard/guilds?sort=name');
    }
  } finally { global.fetch = previousFetch; }
});

test('Discord sign-in respects a denial but never waits for a slow or missing firewall answer', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  const previousFetch = global.fetch;
  try {
    for (const [verdict, expected] of [[true, 200], [false, 403], [null, 200]]) {
      global.fetch = async () => verdict === null
        ? Response.json({}, { status: 503 })
        : Response.json({ allowed: verdict });
      const response = await middleware(new NextRequest(origin + '/api/auth/signin/discord', { method: 'POST', headers: { 'user-agent': 'verdict-' + verdict } }));
      assert.equal(response.status, expected);
      assert.equal(response.headers.get('x-middleware-next'), verdict === false ? null : '1');
    }
  } finally { global.fetch = previousFetch; }
});

test('dashboard starts security reads during the firewall check, and still respects denial', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware, options } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  const value = await encode({secret: options.secret, token: {sub:'123', sessionIssuedAtMs:Date.now(),authVersion:DASHBOARD_AUTH_VERSION}});
  const savedFetch = global.fetch;
  let release;
  const firewall = new Promise(resolve => { release = resolve; });
  const calls = [];
  global.fetch = async url => {
    calls.push(String(url));
    if (String(url).includes('/firewall/check')) return firewall;
    return Response.json({banned:false,revoked_before_ms:0});
  };
  try {
    const response = middleware(request(origin,cookie(origin,value),'/dashboard/guilds'));
    await new Promise(resolve => setTimeout(resolve,80));
    release(Response.json({allowed:false}));
    assert.ok(calls.some(url=>url.includes('/session-valid')));
    assert.ok(calls.some(url=>url.includes('/access/check/')));
    assert.match((await response).headers.get('x-middleware-rewrite'), /firewall-blocked/);
  } finally { global.fetch = savedFetch; }
});

const slow = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms));
test('a slow bot delays neither public pages, the login redirect, the sign-in nor a dashboard document', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware, options } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  const value = await encode({ secret: options.secret, token: { sub: '555', sessionIssuedAtMs: Date.now(), authVersion: DASHBOARD_AUTH_VERSION } });
  const savedFetch = global.fetch, background = [];
  global.fetch = async url => { await slow(1500); return Response.json(String(url).includes('/firewall/check') ? { allowed: true } : { banned: false, revoked_before_ms: 0 }); };
  try {
    const timed = async (req, status) => {
      const started = performance.now();
      const response = await middleware(req, { waitUntil: work => background.push(work) });
      assert.equal(response.status, status, req.nextUrl.pathname);
      return performance.now() - started;
    };
    for (const path of ['/', '/api/auth/csrf', '/api/auth/session']) assert.ok(await timed(new NextRequest(origin + path), 200) < 700, path);
    assert.ok(await timed(new NextRequest(origin + '/dashboard/guilds'), 307) < 700);
    assert.ok(await timed(new NextRequest(origin + '/api/auth/signin/discord', { method: 'POST' }), 200) < 700);
    for (const path of ['/dashboard/guilds', '/konto', '/dashboard/guild/123456789012345678']) assert.ok(await timed(request(origin, cookie(origin, value), path), 200) < 1000, path);
    // Private data and partial guild navigations still wait for every check.
    assert.ok(await timed(request(origin, cookie(origin, value), '/api/bot/guilds/'), 200) >= 1400);
    assert.ok(background.length > 0, 'slow lookups finish after the response');
    await Promise.all(background);
  } finally { global.fetch = savedFetch; }
});

test('a late firewall denial blocks the next request; a late revocation never opens data', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware, options } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  const value = await encode({ secret: options.secret, token: { sub: '556', sessionIssuedAtMs: Date.now() - 1000, authVersion: DASHBOARD_AUTH_VERSION } });
  const savedFetch = global.fetch;
  try {
    global.fetch = async () => { await slow(500); return Response.json({ allowed: false, reason: 'Synthetic deny' }); };
    const visit = () => middleware(new NextRequest(origin + '/premium', { headers: { 'user-agent': 'late-deny' } }));
    assert.equal((await visit()).headers.get('x-middleware-next'), '1');
    await slow(400);
    assert.match((await visit()).headers.get('x-middleware-rewrite'), /firewall-blocked/);
    global.fetch = async url => {
      if (String(url).includes('/firewall/check')) return Response.json({ allowed: true });
      await slow(600); return Response.json({ banned: false, revoked_before_ms: Date.now() });
    };
    assert.equal((await middleware(request(origin, cookie(origin, value), '/dashboard/guilds'))).status, 200);
    assert.equal((await middleware(request(origin, cookie(origin, value), '/api/bot/guilds/'))).status, 401);
    assert.match((await middleware(request(origin, cookie(origin, value), '/dashboard/guilds'))).headers.get('location'), /SessionRevoked/);
  } finally { global.fetch = savedFetch; }
});

test('only answers the bot marks as reusable skip the next firewall lookup', async () => {
  const origin = 'https://dashboard.example.test';
  const { middleware } = load(crypto.randomBytes(32).toString('hex'), origin, true);
  const savedFetch = global.fetch;
  try {
    for (const [reusable, expected] of [[undefined, 2], [true, 1]]) {
      let calls = 0;
      global.fetch = async () => { calls++; return Response.json({ allowed: true, reusable }); };
      for (let i = 0; i < 2; i++) await middleware(new NextRequest(origin + '/team', { headers: { 'user-agent': 'reuse-' + reusable } }));
      assert.equal(calls, expected);
    }
  } finally { global.fetch = savedFetch; }
});

test('a recent confirmation opens page frames for five minutes and never counts as fresh', () => {
  const { hasFreshSecurityCheck, hasRecentSecurityCheck } = require('../lib/session-security.ts');
  const now = Date.now(), token = { sub: '1', authVersion: DASHBOARD_AUTH_VERSION, sessionIssuedAtMs: now - 9e5,
    securitySubject: '1', securitySessionIssuedAtMs: now - 9e5, securityVerifiedUntilMs: now - 60_000 };
  assert.equal(hasFreshSecurityCheck(token, now), false);
  assert.equal(hasRecentSecurityCheck(token, now), true);
  for (const patch of [{ securityVerifiedUntilMs: now - 300_001 }, { securityVerifiedUntilMs: now + 15_001 }, { sub: '2' }, { sessionRevoked: true }, { securityUnavailable: true }])
    assert.equal(hasRecentSecurityCheck({ ...token, ...patch }, now), false);
  assert.equal(hasRecentSecurityCheck(null, now), false);
});

test('the login page token is reused once and a slow policy read uses the last confirmed selection', async () => {
  const signin = require('../lib/dashboard-discord-signin.ts');
  const savedFetch = global.fetch; let tokens = 0;
  global.fetch = async url => {
    if (url === '/api/auth/csrf') { tokens++; return Response.json({ csrfToken: 'synthetic' }); }
    return Response.json({ url: 'https://discord.com/api/oauth2/authorize?x=1' });
  };
  try {
    signin.prepareDashboardDiscordSignIn(); signin.prepareDashboardDiscordSignIn();
    for (const expected of [1, 2]) {
      assert.equal((await signin.startDashboardDiscordSignIn('/dashboard', 'https://dashboard.example.test', false)).kind, 'authorize');
      assert.equal(tokens, expected);
    }
    process.env.DASHBOARD_API_KEY = 'synthetic-policy-key';
    const { configuredOAuthScopes } = require('../lib/dashboard-oauth-policy.ts');
    global.fetch = async () => Response.json({ scopes: ['identify', 'guilds'] });
    assert.equal(await configuredOAuthScopes(), 'identify guilds');
    global.fetch = async () => { await slow(1200); return Response.json({ scopes: ['identify', 'guilds'] }); };
    const started = performance.now();
    assert.equal(await configuredOAuthScopes(), 'identify guilds');
    assert.ok(performance.now() - started < 700);
    await slow(1200);
    global.fetch = async () => Response.json({}, { status: 503 });
    await assert.rejects(configuredOAuthScopes(), /unavailable/);
  } finally { global.fetch = savedFetch; }
});

test('only the name shown in the browser skips a slow account check; it never counts as confirmed', async () => {
  const { options } = load(crypto.randomBytes(32).toString('hex'), 'https://dashboard.example.test', true);
  const { displayAuthOptions } = require('../lib/auth.ts');
  const savedFetch = global.fetch;
  global.fetch = async url => { await slow(900); return Response.json({ banned: String(url).includes('/access/check/'), revoked_before_ms: 0 }); };
  const token = () => ({ sub: '777', authVersion: DASHBOARD_AUTH_VERSION, sessionIssuedAtMs: Date.now(), accessToken: 'synthetic' });
  try {
    const started = performance.now();
    const shown = await displayAuthOptions.callbacks.jwt({ token: token() });
    assert.ok(performance.now() - started < 750);
    const session = await displayAuthOptions.callbacks.session({ session: { user: {} }, token: shown });
    assert.equal(session.user.id, '777'); assert.equal(session.securityVerifiedUntilMs, 0);
    assert.equal(session.accessToken, undefined);
    assert.equal((await options.callbacks.jwt({ token: token() })).sessionRevoked, true);
    assert.equal((await displayAuthOptions.callbacks.jwt({ token: token() })).sessionRevoked, true, 'a known ban ends the shown session');
  } finally { global.fetch = savedFetch; }
});

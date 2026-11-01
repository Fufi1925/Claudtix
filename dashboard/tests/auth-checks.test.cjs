require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load() {
  let now = 1000, calls = [], handler = async () => ({ revoked_before_ms: 0 });
  const env = { API_BASE_URL: 'https://backend.test/api/v1', DASHBOARD_API_KEY: 'synthetic-one' };
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/auth-checks.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, process: { env }, AbortSignal,
    Date: { now: () => now }, Map, Error, Number,
    require() { return { backendApiBaseUrl: () => env.API_BASE_URL, backendFetch: async (url, init) => {
      calls.push({ url, init });
      const value = await handler(url, init);
      return { ok: value.status ? value.status < 400 : true, json: async () => value };
    } }; },
  });
  return { api: module.exports, env, calls, time: value => { now = value; }, response: value => { handler = value; } };
}
const pause = () => new Promise(resolve => setImmediate(resolve));

test('JWT verification deadline reuses the earliest backend read and never stacks cache windows', async () => {
  const f = load();
  f.response(async url => url.includes('/access/check/') ? { banned: false } : { revoked_before_ms: 0 });
  await f.api.fetchDashboardBan('123'); // original ban deadline = 16000
  f.time(10000);
  const security = await f.api.fetchAccountSecurity('123');
  assert.equal(security.verifiedUntilMs, 16000);
  f.time(15000);
  assert.equal((await f.api.fetchAccountSecurity('123')).verifiedUntilMs, 16000);
  assert.equal(f.calls.length, 2);
});

test('40 overlapping session checks share one fetch; later checks respect original TTL', async () => {
  const f = load(); let release;
  f.response(() => new Promise(resolve => { release = resolve; }));
  const jobs = Array.from({ length: 40 }, () => f.api.fetchSessionRevokedBefore('123'));
  await pause(); assert.equal(f.calls.length, 1);
  f.time(12000); release({ revoked_before_ms: 50 });
  assert.deepEqual(await Promise.all(jobs), Array(40).fill(50));
  assert.equal(await f.api.fetchSessionRevokedBefore('123'), 50); assert.equal(f.calls.length, 1);
  f.time(16001); f.response(async () => ({ revoked_before_ms: 90 }));
  assert.equal(await f.api.fetchSessionRevokedBefore('123'), 90); assert.equal(f.calls.length, 2);
});

test('different accounts, backends and API credentials never share checks', async () => {
  const f = load(); f.response(async () => ({ revoked_before_ms: 0 }));
  await Promise.all(['123', '456'].map(id => f.api.fetchSessionRevokedBefore(id)));
  assert.equal(f.calls.length, 2);
  f.env.DASHBOARD_API_KEY = 'synthetic-two'; await f.api.fetchSessionRevokedBefore('123');
  f.env.API_BASE_URL = 'https://other.test/api/v1'; await f.api.fetchSessionRevokedBefore('123');
  assert.equal(f.calls.length, 4);
  for (const { init } of f.calls) { assert.equal(init.cache, 'no-store'); assert.ok(init.signal); }
  assert.equal(f.calls.at(-1).init.headers.Authorization, 'Bearer synthetic-two');
});

test('failed or malformed responses are shared without caching an allowed result', async () => {
  for (const response of [{ status: 503 }, {}, { revoked_before_ms: '0' }, { revoked_before_ms: -1 }]) {
    const f = load(); f.response(async () => { await pause(); return response; });
    const result = await Promise.allSettled(Array.from({ length: 20 }, () => f.api.fetchSessionRevokedBefore('123')));
    assert.ok(result.every(row => row.status === 'rejected')); assert.equal(f.calls.length, 1);
    f.response(async () => ({ revoked_before_ms: 101 }));
    assert.equal(await f.api.fetchSessionRevokedBefore('123'), 101); assert.equal(f.calls.length, 2);
  }
});

test('ban checks coalesce, retain known denials on outage, and observe unban on recovery', async () => {
  const f = load(); f.response(async () => { await pause(); return { banned: true, reason: 'denied' }; });
  const result = await Promise.all(Array.from({ length: 30 }, () => f.api.fetchDashboardBan('123')));
  assert.ok(result.every(row => row.banned)); assert.equal(f.calls.length, 1);
  f.time(16001); f.response(async () => ({ status: 503 }));
  assert.equal((await f.api.fetchDashboardBan('123')).banned, true); assert.equal(f.calls.length, 2);
  f.response(async () => ({ banned: false }));
  assert.equal((await f.api.fetchDashboardBan('123')).banned, false); assert.equal(f.calls.length, 3);
  f.time(31002); f.response(async () => ({ banned: 'false' }));
  await assert.rejects(f.api.fetchDashboardBan('123'));
});

test('a reply slower than TTL does not receive a fresh cache window at completion', async () => {
  const f = load(); f.response(async () => { f.time(17000); return { revoked_before_ms: 0 }; });
  await f.api.fetchSessionRevokedBefore('123');
  f.response(async () => ({ revoked_before_ms: 99 }));
  assert.equal(await f.api.fetchSessionRevokedBefore('123'), 99); assert.equal(f.calls.length, 2);
});

test('a login denial cannot be overwritten by an older pending allowed response', async () => {
  const f = load(); let release;
  f.response(() => new Promise(resolve => { release = resolve; }));
  const older = f.api.fetchDashboardBan('123'); await pause();
  f.api.rememberDashboardDenial('123'); release({ banned: false });
  assert.equal((await older).banned, true);
  assert.equal((await f.api.fetchDashboardBan('123')).banned, true);
});

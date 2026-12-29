require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load({ session = { user: { id: '7' }, accessToken: 'token' }, discordError = false } = {}) {
  const calls = [];
  const wait = result => new Promise(resolve => setTimeout(() => resolve(result), 120));
  const passthrough = ({ children }) => React.createElement('div', {}, children);
  const imports = {
    react: React,
    'lucide-react': { Plus: passthrough, ShieldCheck: passthrough, Users: passthrough },
    '@/components/dashboard/dashboard-page-header': { DashboardPrimaryAction: passthrough, DashboardTabFrame: passthrough },
    '@/components/dashboard/server-home': { EmptyServers: () => null, ServerHomeHeader: () => null },
    '@/components/coins/dashboard-summary': { DashboardCoinSummary: () => null },
    '@/components/dashboard/guild-load-recovery': { GuildRecoveryReset: () => null, GuildLoadRecovery: ({ message }) => React.createElement('p', {}, message) },
    '@/components/dashboard/guild-grid': { GuildGrid: ({ connected, missing }) => React.createElement('pre', {}, JSON.stringify({ connected, missing })) },
    '@/lib/auth-navigation': { loginUrl: value => '/login?return=' + value },
    '@/lib/auth': { authOptions: {} },
    '@/lib/server-discord-token': { getDiscordAccessToken: async session => session?.accessToken },
    'next/navigation': { redirect: value => { throw new Error('REDIRECT:' + value); } },
    'next-auth/next': { getServerSession: async () => session },
    '@/lib/api': { api: {
      listGuilds: () => { calls.push('fleet'); return wait([{ id: '42', member_count: 30, premium: true, premium_frozen: true }, { id: '43', member_count: 12, premium: false }]); },
      getServerPremium: () => { calls.push('per-guild-premium'); return new Promise(resolve => setTimeout(() => resolve({}), 1500)); },
    } },
    '@/lib/guild-auth': {
      fetchDelegatedGuilds: () => { calls.push('delegated'); return wait([{ id: '43', name: 'Delegated', member_count: 12 }]); },
      fetchUserGuildsStrict: async () => { calls.push('discord'); await wait(null); if (discordError) throw new Error('Discord unavailable'); return [{ id: '42', name: 'Managed', permissions: '32' }, { id: '99', name: 'Not managed', permissions: '0' }]; },
    },
  };
  const source = fs.readFileSync(path.join(__dirname, '../app/dashboard/guilds/page.tsx'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, process: { env: {} }, require: name => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error('Unexpected dependency: ' + name);
  } });
  return { page: module.exports.default, calls };
}

test('picker renders authorized cards and premium badges in parallel without per-guild requests', async () => {
  const { page, calls } = load();
  const started = performance.now();
  const html = renderToStaticMarkup(await page());
  assert.ok(performance.now() - started < 1000);
  assert.deepEqual(calls.sort(), ['delegated', 'discord', 'fleet']);
  assert.match(html, /Managed/);
  assert.match(html, /Delegated/);
  assert.match(html, /premiumFrozen[^,]*true/);
  assert.doesNotMatch(html, /Not managed/);
});
test('anonymous picker redirects before making API requests', async () => {
  const { page, calls } = load({ session: null });
  await assert.rejects(page(), /REDIRECT:/);
  assert.deepEqual(calls, []);
});
test('failed Discord authorization displays recovery and never the guild cards', async () => {
  const { page } = load({ discordError: true });
  const html = renderToStaticMarkup(await page());
  assert.match(html, /Discord unavailable/);
  assert.doesNotMatch(html, /Managed|Delegated/);
});

test('temporary security outage does not send an authenticated account back through login', async () => {
  const { page, calls } = load({session:{user:{id:'7'},securityUnavailable:true}});
  await assert.rejects(page(),/REDIRECT:\/auth\/check/);
  assert.deepEqual(calls,[]);
});

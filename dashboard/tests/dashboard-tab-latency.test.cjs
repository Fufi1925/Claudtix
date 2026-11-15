require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');

const guildId = '123456789012345678', userId = '223456789012345678';
function authorization({ permissions = '8', banned = false, delegated = false, token = true, source = 'user', configured = false, ownerEnv = false, adminEnv = false } = {}) {
  let sessions = 0;
  const calls = [];
  const session = { user: { id: userId } };
  const imports = {
    './server-discord-token': { getDiscordAccessToken: async () => token ? 'synthetic-oauth' : undefined },
    '@/lib/auth-checks': { fetchDashboardBan: async () => ({ banned, reason: '' }), rememberDashboardDenial() {} },
    '@/lib/backend-url': { backendApiBaseUrl: () => 'https://mock.invalid/api/v1', backendFetch: async url => {
      calls.push(url);
      if (url.includes('/guild-access/')) return Response.json({ allowed: delegated && url.includes('/guild-access/'+guildId+'/'), source });
      if (url.includes('/support/access/')) return Response.json({ allowed: false });
      if (url.includes('/team/me/')) return Response.json({ is_owner: false, is_configured_owner: configured, roles: [], accessible_guilds: [], permissions: [] });
      throw Error('Unexpected endpoint: ' + url);
    } },
    'next-auth/next': { getServerSession: async () => { sessions++; return session; } },
    '@/lib/auth': { authOptions: {} },
  };
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/guild-auth.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: name => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw Error('Unexpected dependency: ' + name);
  }, process: { env: { OWNER_IDS: ownerEnv ? userId : "", ADMIN_IDS: adminEnv ? userId : "" } }, Response, AbortSignal, setTimeout, console,
    fetch: async () => { calls.push('discord'); return Response.json([{ id: guildId, name: 'Synthetic', permissions }]); },
  });
  return { ...module.exports, session, calls, sessions: () => sessions };
}

test('native Administrator opens its guild without waiting for delegation, support or team APIs', async () => {
  const auth = authorization();
  assert.equal((await auth.verifyGuildAccess(guildId)).allowed, true);
  assert.deepEqual(auth.calls, ['discord']);
});
test('a checked request session is reused without repeating JWT callbacks', async () => {
  const auth = authorization();
  assert.equal((await auth.verifyGuildAccess(guildId, auth.session)).allowed, true);
  assert.equal(await auth.managesGuildOnDiscord(guildId, auth.session), true);
  assert.equal(auth.sessions(), 0);
  assert.deepEqual(auth.calls, ['discord']);
});
test('bans still deny administrators before any Discord or delegation read', async () => {
  const auth = authorization({ banned: true });
  assert.equal((await auth.verifyGuildAccess(guildId)).status, 403);
  assert.deepEqual(auth.calls, []);
});
test('no native rights still requires explicit delegation; no token cannot create access', async () => {
  const denied = authorization({ permissions: '0' });
  assert.equal((await denied.verifyGuildAccess(guildId)).allowed, false);
  const delegated = authorization({ permissions: '0', delegated: true, token: false });
  assert.equal((await delegated.verifyGuildAccess(guildId)).allowed, true);
  const expired = authorization({ token: false });
  assert.equal((await expired.verifyGuildAccess(guildId)).status, 401);
});

test('assigned CloudTIX ownership opts into guild management but never global ownership', async()=>{
  const assigned=authorization({permissions:'0',delegated:true,source:'cloudtix_owner'});
  assert.equal(await assigned.managesGuildOnDiscord(guildId,assigned.session),false);
  assert.equal(await assigned.managesGuildOnDiscord(guildId,assigned.session,true),true);
  assert.equal(await assigned.ownsGuildOnDiscord(guildId),false);
  assert.equal(await assigned.ownsGuildOnDiscord(guildId,true),true);
  assert.equal(await assigned.managesGuildOnDiscord("333333333333333333",assigned.session,true),false);
  assert.equal((await assigned.verifyOwnerIdAccess()).allowed,false);
  assert.equal(assigned.isOwnerId(userId),false);
  const ordinary=authorization({permissions:'0',delegated:true});
  assert.equal(await ordinary.managesGuildOnDiscord(guildId,ordinary.session,true),false);
});
test('transfer authority accepts only OWNER_IDS or the trusted configured-owner assertion',async()=>{
  assert.equal((await authorization({adminEnv:true}).verifyOwnerIdAccess()).status,403);
  assert.equal((await authorization({ownerEnv:true}).verifyOwnerIdAccess()).allowed,true);
  assert.equal((await authorization({configured:true}).verifyOwnerIdAccess()).allowed,true);
});

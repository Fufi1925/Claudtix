const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('typescript');
const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/jail.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: mod, exports: mod.exports });
const { readJail, jailDuration, jailProblem } = mod.exports;
const de = (text) => text, en = (_text, text) => text;

test('large Discord IDs stay text and missing values stay empty', () => {
  const state = readJail({ version: 2, server_time: 1010, jail_role: { id: '1557183988672766043' }, jail_channel: { id: null }, notify_member: false }, 1000);
  assert.equal(state.settings.jail_role, '1557183988672766043');
  assert.equal(state.settings.jail_channel, null);
  assert.equal(state.settings.notify_member, false);
  assert.equal(state.settings.notify_channel, true);
  assert.equal(state.offset, 10);
});

test('the former bot answer is read as UTC and marked as old', () => {
  const state = readJail({ jail_role: { id: '1' }, jail_channel: { id: '2' }, inmates: [{ user_id: '5', name: 'Robin', mod_name: 'Alex', reason: 'No reason provided', jailed_at: '2027-01-01T10:00:00.123456', duration: 3600 }] });
  assert.equal(state.current, false);
  assert.equal(state.configured, true);
  assert.equal(state.inmates[0].startedAt, Date.UTC(2027, 0, 1, 10) / 1000);
  assert.equal(state.inmates[0].endsAt - state.inmates[0].startedAt, 3600);
  assert.equal(state.inmates[0].reason, '');
});

test('durations use singular and plural in both languages', () => {
  assert.equal(jailDuration(90000, de), '1 Tag, 1 Stunde');
  assert.equal(jailDuration(7320, en), '2 hours, 2 minutes');
  assert.equal(jailDuration(5, de), '1 Minute');
});

test('every setup problem of the bot has its own help', () => {
  const service = fs.readFileSync(path.join(__dirname, '../../bot/utils/jail_service.py'), 'utf8');
  const rules = service.slice(service.indexOf('def role_problem'), service.indexOf('def _own_roles'));
  const codes = [...rules.matchAll(/"([a-z_]+)"(?= if|$| *\n)/gm)].map((match) => match[1]).filter((code) => code !== 'permissions');
  assert(codes.length >= 6);
  for (const code of codes) assert.notEqual(jailProblem(code, de), jailProblem('unknown', de), code);
});

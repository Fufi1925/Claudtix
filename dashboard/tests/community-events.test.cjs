const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('typescript');
const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/community-events.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: mod, exports: mod.exports });
const { readBooster, readInviteLog, editDraft, fillTokens, bannerFileProblem } = mod.exports;
const de = (text) => text;

test('IDs stay text and an older bot is recognised', () => {
  const old = readBooster({ boost: { channel: ['1557183988672766043'], message: 'Hi', embed: false } });
  assert.equal(old.current, false);
  assert.equal(old.settings.channels[0], '1557183988672766043');
  assert.equal(old.settings.banner.mode, 'none', 'nothing is promised that an older bot cannot send');
  assert.equal(readInviteLog({ version: 2, channel_id: '1557183988672766043' }).channel.id, '1557183988672766043');
});
test('a draft holds only real differences', () => {
  const saved = { title: null, channels: ['1'] };
  assert.deepEqual({ ...editDraft({}, saved, { title: '' }) }, { title: '' }, 'an empty title is a choice');
  assert.deepEqual({ ...editDraft({ title: '' }, saved, { title: null, channels: ['1'] }) }, {});
});
test('placeholders are filled once and typos stay visible', () => {
  assert.equal(fillTokens('{user.name} {user.nmae}', { '{user.name}': '{server.name}', '{server.name}': 'X' }), '{server.name} {user.nmae}');
});
test('banner files are checked before the upload', () => {
  assert.equal(bannerFileProblem({ type: 'image/png', size: 3 * 1024 * 1024 }, de), null);
  assert.ok(bannerFileProblem({ type: 'image/svg+xml', size: 10 }, de));
  assert.ok(bannerFileProblem({ type: 'image/png', size: 3 * 1024 * 1024 + 1 }, de));
});

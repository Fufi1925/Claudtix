require('./security-fixture.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('typescript');
const root = path.join(__dirname, '..');
const module_ = {exports: {}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'lib/emoji-search.ts'), 'utf8'),
  {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText,
  {module: module_, exports: module_.exports});
const {EMOJI_SECTIONS, emojiSection, groupEmojis, searchEmojis} = module_.exports;
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/emojis/cloudtix/emojis.json'), 'utf8')).emojis;
// So liefert sie der Bot: Schlüssel mit CT_, englische Namen nur in den Suchbegriffen.
const entries = manifest.map((entry, index) => ({...entry, label_en: undefined, key: `CT_${entry.key.toUpperCase()}`,
  group: `CloudTIX Grau · ${entry.category}`, url: entry.file, id: String(index), raw: `<:${entry.name}:${10n ** 17n + BigInt(index)}>`}));
const first = (query) => searchEmojis(entries, query)[0]?.key.toLowerCase().slice(3);

test('every bundled emoji has a real section and each section has its own icon', () => {
  assert.deepEqual(entries.filter((entry) => emojiSection(entry).name === 'Weitere').map((entry) => entry.key), []);
  const groups = groupEmojis(entries);
  assert.equal(groups.reduce((sum, group) => sum + group.entries.length, 0), entries.length);
  const keys = new Set(entries.map((entry) => entry.key.toLowerCase().slice(3)));
  for (const section of EMOJI_SECTIONS.filter((item) => item.name !== 'Partnerschaft'))
    assert(keys.has(`mono_${section.icon}`) || keys.has(section.icon), section.name);
  for (const {section, entries: list} of groups) assert(list.length <= 30, `${section.name}: ${list.length}`);
});

test('the best match comes first in German and English', () => {
  for (const [query, key] of Object.entries({
    wichtig: 'mono_important', important: 'mono_important', '!': 'mono_warning', bannen: 'mono_ban', ban: 'mono_ban',
    entbannen: 'mono_unban', kick: 'mono_kick', 'mitglied hinzufügen': 'mono_member_add',
    'ticket schließen': 'mono_ticket_close', 'close ticket': 'mono_ticket_close', löschen: 'mono_delete',
    loeschen: 'mono_delete', LOSCHEN: 'mono_delete', boost: 'mono_boost', regeln: 'mono_rules', krone: 'mono_owner',
    warnung: 'mono_warning', geburtstag: 'mono_birthday', willkommen: 'mono_welcome', musik: 'mono_music',
  })) assert.equal(first(query), key, query);
});

test('typing errors help only without a real match, nonsense finds nothing', () => {
  assert.equal(first('wichtg'), 'mono_important');
  assert.equal(first('tikcet'), 'mono_ticket');
  assert.equal(searchEmojis(entries, 'qqqqqq').length, 0);
  assert.equal(searchEmojis(entries, '   ').length, 0);
});

test('insertable emojis win over missing uploads with the same match', () => {
  const pair = [{...entries[0], key: 'a', label: 'Gleich', keywords: [], raw: null}, {...entries[0], key: 'b', label: 'Gleich', keywords: []}];
  assert.deepEqual([...searchEmojis(pair, 'gleich')].map((entry) => entry.key), ['b', 'a']);
});

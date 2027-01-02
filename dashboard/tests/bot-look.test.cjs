const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const root = path.resolve(__dirname, '..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
const load = file => { const module = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(module, module.exports, require); return module.exports; };
const design = load('lib/guild-design.ts'), behaviour = load('lib/guild-behaviour.ts'), de = text => text;
const effects = [['solid', 1], ['gradient', 2], ['neon', 1], ['prism', 5]].map(([key, colors]) => ({ key, name: key, colors, available: true }));

test('fonts and keys match the bot, and every font file ships with its licence', () => {
  const bot = fs.readFileSync(path.join(root, '../bot/utils/name_style.py'), 'utf8'), keys = [...bot.split('FONTS = {')[1].split('\n}')[0].matchAll(/"(\w+)": \(\d+/g)].map(match => match[1]);
  assert.equal(keys.length, 12);
  const css = read('components/dashboard/design/design-fonts.css');
  for (const key of keys.filter(name => name !== 'ggsans')) {
    const family = design.fontFace(key).family.match(/"([^"]+)"/)[1];
    assert(css.includes(`font-family:"${family}"; src:url("/fonts/design/${key}.woff2")`), key);
    assert(fs.existsSync(path.join(root, `public/fonts/design/${key}.woff2`))); assert.match(read(`public/fonts/design/${key}-OFL.txt`), /SIL OPEN FONT LICENSE/i);
  }
});

test('a style always carries the colours its effect needs', () => {
  assert.equal(design.restyle(null, {}, effects), null, 'white gg sans is the normal look');
  assert.deepEqual(design.restyle(null, { font: 'sakura' }, effects), { font: 'sakura', effect: 'solid', colors: ['#FFFFFF'] });
  const prism = design.restyle({ font: 'sakura', effect: 'solid', colors: ['#112233'] }, { effect: 'prism' }, effects);
  assert.equal(prism.colors.length, 5); assert.equal(prism.colors[0], '#112233'); assert.equal(design.restyle(prism, { effect: 'neon' }, effects).colors.length, 1);
});

test('only real changes are sent, and a picture is either uploaded or from the collection', () => {
  const saved = design.readDesign({ editable_nickname: 'Bot', logo_id: 'classic', current: { guild_avatar: 'x' }, name_style: { value: null, fonts: [], effects: [] } });
  assert.deepEqual(design.editDesign({}, saved, { nickname: 'Bot' }), {}); assert.deepEqual(design.editDesign({ nickname: 'A' }, saved, { nickname: 'Bot' }), {});
  assert.deepEqual(design.editDesign({ avatar: 'data:x' }, saved, { logo: 'cloud' }), { logo: 'cloud' }); assert.deepEqual(design.editDesign({ logo: 'cloud' }, saved, { avatar: 'data:x' }), { avatar: 'data:x' });
  assert.deepEqual(design.editDesign({}, saved, { banner: null }), {}, 'nothing to remove'); assert.deepEqual(design.editDesign({}, saved, { style: null }), {});
});

test('the guided start never meets a configured server', () => {
  assert(design.needsSetup({ step: null, done: false, configured: false })); assert(design.needsSetup({ step: 'images', done: false, configured: true }), 'started ones continue');
  assert(!design.needsSetup({ step: null, done: false, configured: true })); assert(!design.needsSetup({ step: 'images', done: true, configured: false })); assert(!design.needsSetup(null), 'the former bot knows no setup');
});

test('settings: same keys and limits as the bot, retired switches disappear', () => {
  const bot = fs.readFileSync(path.join(root, '../bot/utils/guild_settings.py'), 'utf8'), keys = [...bot.matchAll(/GuildSetting\(\s*"(\w+)"/g)].map(match => match[1]);
  assert.deepEqual([...keys, 'prefix'].sort(), Object.keys(behaviour.DEFAULTS).sort());
  for (const [key, [low, high]] of Object.entries(behaviour.LIMITS)) { const block = bot.split(`"${key}", `)[1].split('GuildSetting(')[0]; assert.match(block, new RegExp(`minimum=${low}, maximum=${high === 40320 ? 'MAX_MUTE_MINUTES' : high}`), key); }
  const state = behaviour.readBehaviour({ prefix: '!', settings: [{ key: 'ignore_bots', value: true }, { key: 'command_cooldown', value: 'x' }] });
  assert.equal(state.current, false); assert.equal(state.settings.prefix, '!'); assert.equal(state.settings.command_cooldown, 0); assert(!('ignore_bots' in state.settings));
  assert.equal(behaviour.settingProblem('prefix', { ...state.settings, prefix: 'a b' }, [], state.settings, de), 'Bitte ohne Leerzeichen.');
  assert.equal(behaviour.settingProblem('command_cooldown', { ...state.settings, command_cooldown: NaN }, [], state.settings, de), 'Erlaubt sind 0 bis 60.');
  assert.match(behaviour.settingProblem('disabled_commands', { ...state.settings, disabled_commands: 'weg, neu' }, ['ban'], { ...state.settings, disabled_commands: 'weg' }, de), /„neu“/, 'former commands may stay');
});

test('writing prefix and behaviour needs the right to manage the server', () => {
  assert.match(read('app/api/bot/[...path]/route.ts'), /\(rest\[1\] === "setup" && rest\[2\] !== "seen" \|\| rest\[1\] === "behaviour" \|\| rest\[1\] === "prefix"\) && request\.method !== "GET" && !await mayChangeGuildSetup/);
});

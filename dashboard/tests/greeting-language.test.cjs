require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const colorModule={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/message-color.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{module:colorModule,exports:colorModule.exports});
const source = fs.readFileSync(path.join(__dirname, '../components/dashboard/welcome-form.tsx'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
function preview(kind, language, savedLanguage, extra = {}) {
  const none = () => null;
  const icons = new Proxy({}, { get: () => none });
  const imports = {
    './message-design-notice': { MessageDesignNotice: none },
    '@/lib/message-color': colorModule.exports, './design-color-picker': {MessageColorPicker:()=>null},
    react: React, 'lucide-react': icons, sonner: { toast: {} },
    'next-auth/react': { useSession: () => ({ data: null }) },
    '@/lib/api': { api: {} }, '@/lib/website': { PUBLIC_WEBSITE_URL: 'https://example.com' },
    '@/lib/website-motion': { WEBSITE_REDUCED_MOTION_QUERY: '(max-width: 767px) and (prefers-reduced-motion: reduce)' },
    '@/lib/utils': { cn: (...values) => values.filter(Boolean).join(' ') },
    '@/lib/i18n/LanguageContext': { useLanguage: () => ({ language }) },
    '@/lib/i18n/dom-translations': { translateWebsiteText: text => text },
    '@/components/dashboard/form-elements': { InlineToggle: none },
    '@/components/dashboard/pickers': { ChannelPicker: none },
    '@/components/dashboard/save-bar': { StickySaveBar: none, useSaveGuard: () => ({ shake: false }) },
    '@/components/dashboard/emoji-field': { EmojiText: none },
    '@/components/dashboard/discord-emoji': { DiscordEmojiText: ({ text }) => React.createElement('span', {}, text) },
  };
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, URL, require: name => Object.hasOwn(imports, name) ? imports[name] : require(name) });
  const banner = kind === 'leave' ? 'goodbye' : 'welcome';
  return renderToStaticMarkup(React.createElement(module.exports.WelcomeForm, {
    guildId: '123', kind, initialConfig: { channel_id: '123456789012345678', welcome_type: 'embed', image_enabled: true,
      embed_data: { title: 'Custom title', description: 'Our own words', image: `https://example.com/greetings/${banner}${savedLanguage === 'de' ? '-de' : ''}-cloudtix-v1.gif` }, ...extra },
  }));
}
function images(html) { return [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map(match => match[1]); }

for (const kind of ['welcome', 'leave']) {
  for (const language of ['en', 'de']) {
    test(`${kind}: exactly one ${language} banner with either saved stock language`, () => {
      const name = kind === 'leave' ? 'goodbye' : 'welcome';
      for (const saved of ['en', 'de']) {
        const html = preview(kind, language, saved);
        const banners = images(html).filter(src => src.includes('/greetings/'));
        assert.deepEqual(banners, [`/greetings/${name}${language === 'de' ? '-de' : ''}-cloudtix-v1.gif`]);
        assert.match(html, new RegExp(`/greetings/${name}${language === 'de' ? '-de' : ''}-cloudtix-v1-still\\.png`));
        assert.match(html, /Custom title/);
        assert.match(html, /Our own words/);
      }
    });
  }
}
test('departure image off hides both language variants; custom images stay custom', () => {
  assert.equal(images(preview('leave', 'de', 'de', { image_enabled: false })).filter(src => src.includes('/greetings/')).length, 0);
  const html = preview('leave', 'de', 'de', { embed_data: { image: 'https://example.org/our-card.png' } });
  assert(images(html).includes('https://example.org/our-card.png'));
  assert.equal(images(html).filter(src => src.includes('/greetings/')).length, 1);
});
test('simple greetings also use only the selected language', () => {
  for (const kind of ['welcome', 'leave']) {
    const html = preview(kind, 'de', 'en', { welcome_type: 'simple' });
    const banners = images(html).filter(src => src.includes('/greetings/'));
    assert.deepEqual(banners, [`/greetings/${kind === 'leave' ? 'goodbye' : 'welcome'}-de-cloudtix-v1.gif`]);
  }
});

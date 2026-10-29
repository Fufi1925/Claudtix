require('./security-fixture.cjs');
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const ts = require("typescript"),
  React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const root = path.join(__dirname, "..");
function load(file, overrides = {}, globals = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(
    fs.readFileSync(path.join(root, file), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
    },
  ).outputText;
  vm.runInNewContext(
    code,
    {
      module,
      exports: module.exports,
      React,
      AbortSignal,
      setTimeout,
      clearTimeout,
      Date,
      ...globals,
      require: (name) => {
        if (Object.hasOwn(overrides, name)) return overrides[name];
        if (name === "@/lib/message-color") return load("lib/message-color.ts");
        if (name === "@/lib/utils")
          return { cn: (...values) => values.filter(Boolean).join(" ") };
        if (name === "@/lib/brand") return { BRAND: "CloudTIX" };
        if (name === "@/lib/i18n/locale")
          return { useWebsiteLocale: () => "de-DE" };
        return require(name);
      },
    },
    { filename: file },
  );
  return module.exports;
}
function renderers() {
  const catalog = load("lib/bot-emoji-catalog.ts");
  const emoji = load("components/dashboard/discord-emoji.tsx", {
    "@/lib/bot-emoji-catalog": catalog,
  });
  const preview = load("components/dashboard/compose-message-preview.tsx", {
    "./discord-emoji": emoji,
  });
  return { emoji, preview };
}

test("animated, static and historical emoji render as images without visible names", () => {
  const { emoji } = renderers();
  for (const [value, extension] of [
    ["<a:cloudy__icon:123456789012345678>", "gif"],
    ["<:static_icon:123456789012345679>", "png"],
    ["<emoji:123456789012345678>", "gif"],
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(emoji.DiscordEmoji, { value }),
    );
    assert.match(html, new RegExp(`\\.${extension}\\?`));
    assert.match(html, /alt=""/);
    assert.doesNotMatch(html, />:[^<]+:</);
    assert.doesNotMatch(html, /<span/);
  }
});

test("markdown cannot corrupt emoji names or inject markup, including code spans", () => {
  const { preview } = renderers();
  const raw = "<a:cloudy__test__emoji:123456789012345678>";
  const html = preview.markdown(
    `**fett** ${raw} ${raw} \`${raw}\` <script>alert(1)</script>`,
  );
  assert.equal((html.match(/<img /g) || []).length, 3);
  assert.doesNotMatch(html, /<u>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /<b>fett<\/b>/);
  assert.match(html, /<code[^>]*><img /);
  assert.match(html, /&lt;script&gt;/);
  const forged = preview.markdown("\uE0000\uE001 " + raw);
  assert.equal((forged.match(/<img /g) || []).length, 1);
});

test("catalog requests are coalesced and successful results survive empty refreshes", async () => {
  const catalog = load("lib/bot-emoji-catalog.ts");
  let calls = 0;
  const entries = [{ key: "fixture", raw: "<:fixture:123456789012345678>" }];
  let release;
  const waiting = new Promise((resolve) => {
    release = resolve;
  });
  const loader = async (signal) => {
    assert(signal instanceof AbortSignal);
    calls++;
    await waiting;
    return { emojis: entries };
  };
  const first = catalog.loadBotEmojis(loader),
    second = catalog.loadBotEmojis(loader);
  assert.equal(first, second);
  release();
  assert.equal(await first, entries);
  assert.equal(calls, 1);
  let empties = 0;
  await assert.rejects(
    catalog.loadBotEmojis(async () => {
      empties++;
      return { emojis: [] };
    }, true),
  );
  assert.equal(empties, 2);
  assert.equal(catalog.cachedBotEmojis(), entries);
  assert.equal(await catalog.loadBotEmojis(loader), entries);
  assert.equal(calls, 1);
});

test("temporary catalog failure retries, while a permission denial does not loop", async () => {
  let catalog = load("lib/bot-emoji-catalog.ts"),
    calls = 0;
  const entries = [{ key: "ready" }];
  assert.equal(
    await catalog.loadBotEmojis(async () => {
      if (++calls === 1) throw Error("restart");
      return { emojis: entries };
    }),
    entries,
  );
  assert.equal(calls, 2);
  catalog = load("lib/bot-emoji-catalog.ts");
  calls = 0;
  await assert.rejects(
    catalog.loadBotEmojis(async () => {
      calls++;
      throw Object.assign(Error("forbidden"), { status: 403 });
    }),
  );
  assert.equal(calls, 1);
});

test("public artwork stays visible during outages and never fabricates Discord IDs", async () => {
  const catalog = load(
    "lib/bot-emoji-catalog.ts",
    {},
    {
      fetch: async () => ({
        ok: true,
        json: async () => ({
          emojis: [
            {
              key: "manual",
              name: "cloudy_break",
              file: "cloudy/cloudy_break.gif",
              style: "gray",
              category: "Team",
              manual_only: true,
            },
          ],
        }),
      }),
    },
  );
  const entries = await catalog.emojiArtwork();
  assert.equal(entries[0].raw, null);
  assert.equal(entries[0].id, null);
  assert.equal(entries[0].manual_only, true);
  assert.equal(entries[0].url, "/emojis/cloudtix/cloudy/cloudy_break.gif");
});

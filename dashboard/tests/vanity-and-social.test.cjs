const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), Module = require("node:module"), ts = require("typescript");
const root = path.join(__dirname, "..");
function load(file, mocks = {}) {
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const module = { exports: {} }, require_ = (name) => name in mocks ? mocks[name] : name.startsWith("@/") ? load(name.slice(2) + ".ts", mocks) : Module.createRequire(path.join(root, file))(name);
  new Function("module", "exports", "require", code)(module, module.exports, require_);
  return module.exports;
}
const vanity = load("lib/vanity.ts"), social = load("lib/social.ts");

test("the browser judges a status like the bot", () => {
  for (const text of [".gg/abc", "gg/abc", "/abc", "DISCORD.GG/abc!", "https://www.discord.gg/abc", "discord.com/invite/abc", "(discordapp.com/invite/abc)"]) assert(vanity.statusMatches("abc", text, "invite"), text);
  for (const text of ["abc", "twitch.tv/abc", "foo/abc", ".gg/abcd", ".gg/abc-2", ""]) assert(!vanity.statusMatches("abc", text, "invite"), text);
  assert(vanity.statusMatches("abc", "wir sind ABC", "text"));
  for (const text of [".gg/MeinServer", "https://discord.com/invite/meinserver/", " meinserver ", "meinserver?ref=x"]) assert.equal(vanity.normaliseTrigger(text), "meinserver");
});

test("answers of the former bot stay usable", () => {
  const rules = vanity.readVanity({ setups: [{ vanity: "a", display: ".gg/a", role_id: "1", role_name: "R", enabled: true, holders: 2 }], stats: { holders: 2 }, presence_intent: true });
  assert.deepEqual([rules.current, rules.rules[0].match, rules.holders], [false, "text", 2]);
  const old = social.readSocial({ entries: [{ channel_id: "UC1", title: "Kanal", url: "u", post_channel: "5", post_channel_name: "news", role_missing: true, on_upload: true, on_live: false }], max: 3 });
  assert.deepEqual([old.current, old.creators[0].settings.events.video.on, old.creators[0].settings.events.live.on, old.creators[0].pingProblem], [false, true, false, "ping_missing"]);
});

test("a pasted link names its platform", () => {
  assert.deepEqual(["https://www.youtube.com/@x", "youtu.be/x", "twitch.tv/x", "https://m.tiktok.com/@x", "nur ein Name", "https://nottwitch.tv.evil.test"].map(social.platformOf), ["youtube", "youtube", "twitch", "tiktok", null, null]);
});

class Answer extends Response { static redirect(url, init) { return new Response(null, { ...init, headers: { ...init.headers, location: String(url) } }); } }
function route(reply) {
  const calls = [];
  const handlers = load("app/api/social/[platform]/route.ts", {
    "next/server": { NextResponse: Answer }, "@/lib/website": { websiteOrigin: () => "https://site.test" },
    "@/lib/backend-url": { backendApiBaseUrl: () => "https://bot.test/api/v1", backendFetch: async (url, init) => { calls.push([url, JSON.parse(init.body)]); return reply(); } },
  });
  const ask = (method, platform, url, options = {}) => { const request = new Request(url, { method, ...options }); request.nextUrl = new URL(url); return handlers[method](request, { params: Promise.resolve({ platform }) }); };
  return { calls, ask };
}

test("push messages reach the bot unchanged and only with a signature", async () => {
  const { calls, ask } = route(() => Response.json({ status: 200, text: "challenge" }));
  const url = "https://site.test/api/social/twitch", headers = { "twitch-eventsub-message-signature": "sha256=1", "twitch-eventsub-message-id": "m", cookie: "secret=1" };
  const answer = await ask("POST", "twitch", url, { headers, body: '{"a":"ü"}' });
  assert.deepEqual([answer.status, await answer.text(), answer.headers.get("content-type")], [200, "challenge", "text/plain; charset=utf-8"]);
  assert.equal(calls[0][0], "https://bot.test/api/v1/social/push/twitch");
  assert.equal(Buffer.from(calls[0][1].body, "base64").toString(), '{"a":"ü"}');
  assert.deepEqual(Object.keys(calls[0][1].headers).sort(), ["twitch-eventsub-message-id", "twitch-eventsub-message-signature"]);
  assert.equal((await ask("POST", "twitch", url, { body: "{}" })).status, 403);
  assert.equal((await ask("POST", "twitch", url, { headers, body: "x".repeat(300_000) })).status, 413);
  assert.equal((await ask("POST", "tiktok", url, { headers, body: "{}" })).status, 404);
  assert.equal((await ask("GET", "youtube", "https://site.test/api/social/youtube")).status, 404);
  assert.equal(calls.length, 1);
  assert.equal((await ask("GET", "youtube", "https://site.test/api/social/youtube?hub.mode=subscribe&hub.challenge=c")).status, 200);
  assert.equal(calls[1][1].query["hub.challenge"], "c");
});

test("an outage of the bot asks the platform to try again", async () => {
  const { ask } = route(() => { throw new Error("down"); });
  assert.equal((await ask("POST", "youtube", "https://site.test/api/social/youtube", { headers: { "x-hub-signature": "sha1=1" }, body: "<feed/>" })).status, 503);
});

test("a TikTok creator always lands on a page that says what happened", async () => {
  const target = async (reply, query) => new URL((await route(reply).ask("GET", "tiktok", "https://site.test/api/social/tiktok" + query)).headers.get("location"));
  const done = await target(() => Response.json({ creator: "Tanz & Co" }), "?state=s&code=c");
  assert.deepEqual([done.origin + done.pathname, done.searchParams.get("result"), done.searchParams.get("name")], ["https://site.test/creator-connected", "done", "Tanz & Co"]);
  assert.equal((await target(() => Response.json({ detail: "x" }, { status: 400 }), "?state=s&code=c")).searchParams.get("result"), "expired");
  assert.equal((await target(() => Response.json({}), "?error=access_denied&state=s")).searchParams.get("result"), "declined");
});

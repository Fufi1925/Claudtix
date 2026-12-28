const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const folder = path.join(__dirname, "../../hosting/cloudflare-status");
const source = import("data:text/javascript;base64," + fs.readFileSync(path.join(folder, "worker.js")).toString("base64"));
const DAY = 86400, noon = Date.parse("2026-12-28T12:00:00Z") / 1000;

/** The few D1 calls the worker uses, on a real SQLite database. */
function database() {
  const db = new DatabaseSync(":memory:"); db.exec(fs.readFileSync(path.join(folder, "schema.sql"), "utf8"));
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => db.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...values) }),
    run: async () => db.prepare(sql).run(...values), now: () => db.prepare(sql).run(...values),
  });
  return { prepare: sql => statement(sql), batch: async list => { db.exec("BEGIN"); for (const item of list) item.now(); db.exec("COMMIT"); } };
}
const health = (reachable, ready, authenticated, status = 200) => async () => Response.json({ backend_reachable: reachable, backend_ready: ready, backend_authenticated: authenticated, backend_roundtrip_ms: 90 }, { status });
const states = value => Object.fromEntries(Object.entries(value).map(([id, item]) => [id, item.state]));

test("probe separates website, server, API and bot", async () => {
  const { probe } = await source;
  assert.deepEqual(states(await probe("https://x.test", health(true, true, true))), { website: "operational", server: "operational", api: "operational", bot: "operational" });
  assert.deepEqual(states(await probe("https://x.test", health(true, false, false, 503))), { website: "operational", server: "operational", api: "degraded", bot: "degraded" });
  assert.deepEqual(states(await probe("https://x.test", health(false, false, false, 503))), { website: "operational", server: "down", api: "down", bot: "unknown" });
});
test("an unreachable website leaves the bot unknown; a refused monitor is no outage", async () => {
  const { probe } = await source;
  assert.deepEqual(states(await probe("https://x.test", async () => { throw Error("network"); })), { website: "down", server: "unknown", api: "unknown", bot: "unknown" });
  assert.equal((await probe("https://x.test", async () => new Response("<html>", { status: 502 }))).website.state, "down");
  assert.equal((await probe("https://x.test", async () => new Response("<html>", { status: 403 }))).website.state, "unknown");
});
test("one failed request is confirmed before it counts", async () => {
  const { check } = await source; let calls = 0, waited = 0;
  const flaky = async () => { calls++; if (calls === 1) throw Error("blip"); return health(true, true, true)(); };
  assert.equal((await check("https://x.test", flaky, Date.now, async ms => { waited = ms; })).website.state, "operational");
  assert.equal(calls, 2); assert.equal(waited, 10000);
});
test("time is credited to the earlier state, split at midnight and never bridges gaps", async () => {
  const { probe, record, history } = await source, db = database();
  const good = await probe("https://x.test", health(true, true, true)), bad = await probe("https://x.test", health(false, false, false));
  const midnight = Math.floor(noon / DAY) * DAY;
  await record(db, good, midnight - 30); await record(db, bad, midnight + 30); await record(db, good, midnight + 90);
  await record(db, good, midnight + 90 + 5000); // monitor was off
  const value = await history(db, 48, midnight + 6000), [before, today] = value.components.server;
  assert.equal(before.operational_seconds, 30); assert.equal(today.operational_seconds, 30 + 150); assert.equal(today.down_seconds, 60);
  assert.equal(today.known_seconds, 240); assert.equal(today.latency_ms, 90);
  // Bot state was unknown while the server was away: no time is invented.
  assert.equal(value.components.bot[1].known_seconds, 180);
});
test("duplicate triggers count once, old days disappear and the website accepts the format", async () => {
  const { probe, record, history, status } = await source, db = database(), ts = require("typescript"), module = { exports: {} };
  new Function("module", "exports", ts.transpileModule(fs.readFileSync(path.join(__dirname, "../lib/public-status.ts"), "utf8"), { compilerOptions: { module: 1, target: 9 } }).outputText)(module, module.exports);
  assert.equal(await status(db), null);
  const good = await probe("https://x.test", health(true, true, true), () => noon * 1000);
  await record(db, good, noon - 100 * DAY); await record(db, good, noon - 100 * DAY + 60);
  await record(db, good, noon - 60); await record(db, good, noon); await record(db, good, noon + 5);
  const data = await history(db, 2160, noon), rows = module.exports.serviceDays({ ...data, source: "monitor" }, "api", 90, noon);
  assert.equal(data.components.api.length, 1); assert.equal(rows.at(-1).known_seconds, 60); assert.equal(module.exports.uptime(rows).percent, 100);
  const now = await status(db);
  assert.equal(now.state, "online"); assert.equal(now.main.bot_ready, true); assert.equal(module.exports.currentState(now.components.api, noon), "operational");
});
test("public routes are read-only and hide errors", async () => {
  const worker = (await source).default;
  assert.equal((await worker.fetch(new Request("https://m.test/status.json", { method: "POST" }), {})).status, 405);
  const broken = await worker.fetch(new Request("https://m.test/status.json"), { DB: { prepare() { throw Error("secret detail"); } } });
  assert.equal(broken.status, 503); assert.ok(!(await broken.text()).includes("secret"));
  assert.equal((await worker.fetch(new Request("https://m.test/x"), {})).status, 404);
});

const HOOK = "https://discord.com/api/webhooks/123456789012345678/" + "a".repeat(68);
const services = (states = {}) => Object.fromEntries(["server", "website", "api", "bot"].map(id => [id, { state: states[id] || "operational", checked_at: noon, latency_ms: 90 }]));
function discord() {
  const calls = []; let next = 100, failure = null;
  return { calls, fail: value => { failure = value; }, fetch: async (url, init) => {
    const body = JSON.parse(init.body); calls.push({ method: init.method, url, body, text: JSON.stringify(body.components) });
    if (failure) { const value = failure; failure = value.once ? null : failure; return Response.json({ code: value.code }, { status: value.status }); }
    return Response.json({ id: url.match(/messages\/(\d+)/)?.[1] || String(++next) });
  } };
}
test("only real Discord webhook addresses are used", async () => {
  const { webhook, notify } = await source;
  assert.equal(webhook(HOOK).id, "123456789012345678"); assert.ok(webhook(" " + HOOK.replace("discord.com", "discordapp.com") + " "));
  for (const bad of ["", undefined, "http" + HOOK.slice(5), HOOK.replace("discord.com", "discord.com.evil.test"), HOOK + "/../x", HOOK + "?a=1"]) assert.equal(webhook(bad), null);
  assert.equal(await notify({ DB: null }, services(), noon, () => assert.fail()), null);
});
test("one panel is created, refreshed quietly and replaced when somebody deletes it", async () => {
  const { notify } = await source, api = discord(), env = { DB: database(), DISCORD_WEBHOOK_URL: HOOK, WEBSITE_URL: "https://x.test" };
  await notify(env, services(), noon, api.fetch); await notify(env, services(), noon + 60, api.fetch);
  assert.equal(api.calls.length, 1); assert.equal(api.calls[0].method, "POST"); assert.equal(api.calls[0].body.flags, 32768); assert.match(api.calls[0].url, /with_components=true/);
  assert.match(api.calls[0].text, /All services are running/); assert.deepEqual(api.calls[0].body.allowed_mentions.parse, []);
  await notify(env, services(), noon + 300, api.fetch); assert.equal(api.calls[1].method, "PATCH");
  await notify(env, services({ api: "degraded" }), noon + 360, api.fetch); assert.match(api.calls[2].text, /API is disrupted/);
  api.fail({ status: 404, code: 10008, once: true }); await notify(env, services(), noon + 420, api.fetch);
  assert.deepEqual(api.calls.slice(3).map(call => call.method), ["PATCH", "POST"]);
  await notify({ ...env, DISCORD_WEBHOOK_URL: HOOK.replace("1234", "9234") }, services(), noon + 480, api.fetch); assert.equal(api.calls.at(-1).method, "POST");
});
test("short restarts stay silent; lasting disruptions are announced once and closed once", async () => {
  const { notify } = await source, api = discord(), role = "998877665544332211", env = { DB: database(), DISCORD_WEBHOOK_URL: HOOK, WEBSITE_URL: "https://x.test", DISCORD_ALERT_ROLE_ID: role };
  const posts = () => api.calls.filter(call => call.method === "POST").slice(1);
  await notify(env, services(), noon, api.fetch);
  await notify(env, services({ bot: "degraded" }), noon + 60, api.fetch); await notify(env, services(), noon + 120, api.fetch); await notify(env, services(), noon + 180, api.fetch);
  assert.equal(posts().length, 0);
  for (const at of [240, 300, 360, 420]) await notify(env, services({ server: "down", api: "down", bot: "unknown" }), noon + at, api.fetch);
  assert.equal(posts().length, 1); assert.match(posts()[0].text, /Bot server and API are disrupted/); assert.deepEqual(posts()[0].body.allowed_mentions.roles, [role]);
  await notify(env, services({ api: "degraded" }), noon + 480, api.fetch); await notify(env, services(), noon + 540, api.fetch); assert.equal(posts().length, 1);
  await notify(env, services(), noon + 600, api.fetch); await notify(env, services(), noon + 660, api.fetch);
  assert.equal(posts().length, 2); assert.match(posts()[1].text, /running again/); assert.match(posts()[1].text, /5 min/); assert.deepEqual(posts()[1].body.allowed_mentions.roles, []);
});
test("a refused announcement is repeated and never stops the monitor", async () => {
  const { notify } = await source, api = discord(), env = { DB: database(), DISCORD_WEBHOOK_URL: HOOK, WEBSITE_URL: "https://x.test" }, down = services({ website: "down", server: "unknown", api: "unknown", bot: "unknown" });
  await notify(env, down, noon, api.fetch); api.fail({ status: 429, code: 0 }); await notify(env, down, noon + 120, api.fetch); api.fail(null);
  await assert.rejects(notify(env, down, noon + 180, async () => { throw Error("network"); }));
  await notify(env, down, noon + 240, api.fetch);
  assert.match(api.calls.at(-1).text, /Website is disrupted/); assert.equal(api.calls.at(-1).method, "POST");
});

const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), Module = require("node:module"), ts = require("typescript");
const root = path.join(__dirname, "..");
function load(file) {
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  const module = { exports: {} }, require_ = (name) => name.startsWith("@/") ? load(name.slice(2) + ".ts") : name.startsWith("./") ? load(path.join(path.dirname(file), name) + ".ts") : Module.createRequire(path.join(root, file))(name);
  new Function("module", "exports", "require", code)(module, module.exports, require_);
  return module.exports;
}
const stats = load("lib/server-stats.ts"), policy = load("lib/cloudy-policy.ts");
const server = { members: 200, server: "Testserver", language: "de" };

test("a draft looks like the channel the bot will name", () => {
  // The same cases as in bot/tests/test_server_stats.py.
  assert.equal(stats.channelName("👤", "Nutzer", 12345, server), "👤 Nutzer: 12345");
  assert.equal(stats.channelName("", "{count} von {total} ({percent})", 25, server), "25 von 200 (13 %)");
  assert.equal(stats.channelName("👤", "Nutzer", null, server), "👤 Nutzer: –");
  for (const [value, style, language, expected] of [[12345, "grouped", "de", "12.345"], [12345, "grouped", "en", "12,345"], [999, "short", "en", "999"], [1250, "short", "de", "1,2 Tsd."], [1999, "short", "en", "1.9K"], [2000, "short", "en", "2K"], [1500000, "short", "de", "1,5 Mio."], [999999, "short", "en", "999.9K"]])
    assert.equal(stats.statNumber(value, style, language), expected);
});

test("answers of the former bot stay usable", () => {
  const old = stats.readServerStats({ premium: true, can_manage_channels: true, humans_enabled: true, counts: { humans: 9, bots: 1 }, channels: { humans: { id: "6", name: "👤 Nutzer: 9", can_update: true } }, default_styles: { humans: { name: "Nutzer", emoji: "👤" } }, counter_styles: {},
    custom_counters: [{ id: "a", name: "Team", emoji: "", role_id: "5", enabled: true, count: 2, channel_id: "7", channel_name: "Team: 2", can_update: true }], category_id: null });
  assert.deepEqual([old.current, old.configured, old.slots.stored, old.stats.find((stat) => stat.key === "humans").state], [false, true, 1, "active"]);
  assert.deepEqual(stats.counterBody(old, { id: "a", patch: { enabled: false } }), { custom_counters: [{ id: "a", name: "Team", emoji: "", role_id: "5", enabled: false }] });
  assert.deepEqual(stats.counterBody(old, { id: "a", remove: true }), { custom_counters: [] });
  const added = stats.counterBody(old, { patch: { name: "Neu", emoji: "⭐", roles: ["8"], source: "members" } }).custom_counters;
  assert.deepEqual([added.length, added[1].role_id, added[1].source], [2, "8", undefined], "only keys the former bot knows");
  assert.deepEqual(stats.counterBody({ ...old, current: true }, { id: "a", remove: true }), { remove: "a" });
});

test("nothing is configured on a new server", () => {
  assert.equal(stats.readServerStats({ version: 2, configured: false, stats: [] }).configured, false);
  assert.equal(stats.readServerStats({}).configured, false);
});

test("Cloudy adds a statistic at once and asks before he removes a channel", () => {
  const plan = (body) => policy.cloudyWritePlan([{ path: "/server-stats/111111111111111111", method: "PATCH", body }]);
  assert.equal(plan({ humans_enabled: true }).confirm, false);
  assert.equal(plan({ humans_enabled: false }).confirm, true);
  for (const body of [{ custom_counters: [] }, { humans_enabled: "ja" }, { category_id: null }, {}]) assert.equal(plan(body), null);
});

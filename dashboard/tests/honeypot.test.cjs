require("./security-fixture.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readHoneypot, readPublicHoneypot, honeypotBars, honeypotScale, honeypotResult, honeypotAction, HONEYPOT_ACTIONS } = require("../lib/honeypot.ts");
const { publicPageDesign } = require("../lib/public-page-design.ts");
const { isHoneypotStatsPath } = require("../lib/honeypot-path.ts");
const de = (text) => text, en = (_, text) => text;
const point = (day, moderations, servers = 0) => ({ day, moderations, servers, detections: null, messages: null });

test("an answer of the former bot is readable and marked as such", () => {
  const state = readHoneypot({ enabled: true, channel_id: "5", channel_name: null, channel_missing: true, kicks: 46, delete_days: 0, whitelist_roles: ["1"], channels: [], roles: [], permissions: { ok: false, detail: "x" } });
  assert.equal(state.current, false);
  assert.equal(state.settings.delete_days, 0);
  assert.equal(state.settings.action, "softban");
  assert.deepEqual(state.issues.map((issue) => issue.code), ["channel_missing", "no_ban"]);
  assert.equal(state.total, 46); assert.equal(state.week, null); assert.deepEqual(state.events, []);
  assert.throws(() => readHoneypot({})); assert.throws(() => readHoneypot(null));
});

test("every action and every result has a German and an English sentence", () => {
  for (const action of HONEYPOT_ACTIONS) {
    assert.notEqual(honeypotAction(action, de).text, honeypotAction(action, en).text);
    assert(honeypotResult({ action, result: "done" }, de).ok && honeypotResult({ action, result: "done" }, en).text);
  }
  for (const reason of ["rank", "no_ban", "no_kick", "no_timeout", "refused"]) {
    const result = honeypotResult({ action: "ban", result: `failed:${reason}` }, en);
    assert.equal(result.ok, false); assert(result.text);
  }
});

test("unknown days stay unknown and weeks end today", () => {
  const history = Array.from({ length: 90 }, (_, index) => point(`d${index}`, index < 8 ? null : 1, 1));
  const weeks = honeypotBars(history, "moderations", 84);
  assert.equal(weeks.length, 12);
  assert.deepEqual([weeks[0].value, weeks[11].value, weeks[11].to], [5, 7, "d89"]);
  assert.equal(honeypotBars(history.slice(0, 7), "moderations", 14)[0].value, null);
  // The same server must not be counted once per day.
  assert.equal(honeypotBars(history, "servers", 84).length, 84);
  assert.deepEqual(honeypotBars(history.slice(0, 5), "messages", 14).map((bar) => bar.value), [null, null, null, null, null]);
});

test("the axis ends at a round number above the highest value", () => {
  for (const [value, top] of [[0, 4], [3, 4], [5, 8], [9, 10], [11, 20], [45, 50], [99, 100], [130, 200], [1001, 2000]]) assert.equal(honeypotScale([null, value]), top, String(value));
});

test("public numbers missing from an older bot stay missing", () => {
  const raw = { total_moderations: 46, total_servers: 142, moderations_7d: 7, triggered_servers_7d: 4, history: [{ day: "2026-12-31", moderations: 1, servers: 1 }], tracking_since: "x", updated_at: "y" };
  const stats = readPublicHoneypot(raw);
  assert.deepEqual([stats.total, stats.active, stats.detections, stats.messages, stats.detailsSince, stats.history[0].detections], [46, null, null, null, null, null]);
  assert.throws(() => readPublicHoneypot({ ...raw, total_moderations: "46" })); assert.throws(() => readPublicHoneypot({ error: "x" }));
  assert.equal(publicPageDesign("/honeypot/stats"), "honeypot");
  assert(isHoneypotStatsPath("/honeypot/stats/") && !isHoneypotStatsPath("/honeypot"));
});

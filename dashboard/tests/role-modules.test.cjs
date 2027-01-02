const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), Module = require("node:module"), ts = require("typescript");
const root = path.join(__dirname, "..");
function load(file) {
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} }, require_ = (name) => name.startsWith("@/") ? load(name.slice(2) + ".ts") : Module.createRequire(path.join(root, file))(name);
  new Function("module", "exports", "require", code)(module, module.exports, require_);
  return module.exports;
}
const auto = load("lib/autorole.ts"), panels = load("lib/role-panels.ts"), de = (text) => text;

test("auto roles of the former bot stay usable and count as configured", () => {
  const old = auto.readAutorole({ humans: ["1"], bots: [] });
  assert.deepEqual([old.current, old.configured, old.settings.humans, old.settings.humans_enabled, old.max], [false, true, ["1"], true, 3]);
  assert.equal(auto.readAutorole({ humans: [], bots: [] }).configured, false);
  assert.equal(auto.readAutorole({ version: 2, configured: true, humans: [], bots: [] }).configured, true, "emptied on purpose");
});

test("team permissions are recognised beyond 32 bits", () => {
  for (const bits of ["8", "4", String(2n ** 40n), String(2n ** 40n + 1024n)]) assert(auto.isPowerful(bits), bits);
  for (const bits of ["0", "1024", String(2n ** 41n), undefined, "x"]) assert(!auto.isPowerful(bits), String(bits));
});

test("delays read like a sentence", () => assert.deepEqual([0, 30, 60, 600, 3600, 21600].map((seconds) => auto.delayWords(seconds, de)),
  ["Sofort", "Nach 30 Sekunden", "Nach 1 Minute", "Nach 10 Minuten", "Nach 1 Stunde", "Nach 6 Stunden"]));

const row = (role_id, emoji = "") => ({ role_id, emoji, label: "", description: "", style: 2 });
test("a draft is checked like in the bot", () => {
  const draft = (kind, roles) => ({ ...panels.EMPTY_DRAFT, kind, roles });
  assert.match(panels.rolesProblem(draft("button", []), 25, de), /mindestens eine/);
  assert.match(panels.rolesProblem(draft("reaction", [row("1")]), 20, de), /braucht ein Emoji/);
  assert.match(panels.rolesProblem(draft("reaction", [row("1", "❤️"), row("2", "❤")]), 20, de), /nur einmal/, "the variation mark does not matter");
  assert.match(panels.rolesProblem(draft("reaction", [row("1", "<:a:123456789012345678>"), row("2", "<:b:123456789012345678>")]), 20, de), /nur einmal/);
  assert.match(panels.rolesProblem(draft("menu", [row("1"), row("2")]), 1, de), /höchstens 1/);
  assert.equal(panels.rolesProblem(draft("button", [row("1"), row("2")]), 25, de), null);
  assert.equal(panels.nextEmoji([row("1", "🔵")]), "🟢");
});

test("only changes are sent and links belong to this server", () => {
  const before = { ...panels.EMPTY_DRAFT, roles: [row("1")] };
  assert.deepEqual(panels.panelChanges(before, { ...before, roles: [row("1")] }), {});
  assert.deepEqual(panels.panelChanges(before, { ...before, mode: "single" }), { mode: "single" });
  assert.deepEqual(panels.parseMessageLink(" https://ptb.discord.com/channels/1/2/3 ", "1"), { channel: "2", message: "3" });
  for (const link of ["https://discord.com/channels/9/2/3", "https://discord.com.evil.test/channels/1/2/3", "3"]) assert.equal(panels.parseMessageLink(link, "1"), null);
});

test("messages of the former bot become panels", () => {
  const state = panels.readPanels({ messages: [{ message_id: "7", entries: [{ emoji: "🎮", role_id: "1", role_name: null, missing_role: true }] }] });
  assert.deepEqual([state.current, state.panels[0].kind, state.panels[0].own, state.panels[0].info[0].problem], [false, "reaction", false, "role_missing"]);
});

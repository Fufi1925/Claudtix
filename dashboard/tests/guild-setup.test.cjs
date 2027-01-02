const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "lib/guild-setup.ts"), "utf8");
const loaded = { exports: {} };
new Function("exports", "module", ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(loaded.exports, loaded);
const s = loaded.exports;
const setup = (more = {}) => ({ guild_id: "1", language: "en", prefix: ">", seen: false, language_set: false, progress: s.NO_PROGRESS, ...more });
const on = (...keys) => keys.map((key) => ({ key, configured: true, enabled: true }));
const de = (german) => german;

test("the language question depends on a stored choice, not on the default", () => {
  assert.equal(s.languageSet(setup()), false);
  assert.equal(s.languageSet(setup({ seen: true })), false);
  assert.equal(s.languageSet(setup({ language_set: true })), true);
  // A bot before this update: German was always a choice, English only when somebody answered.
  assert.equal(s.languageSet(setup({ language_set: undefined })), false);
  assert.equal(s.languageSet(setup({ language_set: undefined, language: "de" })), true);
  assert.equal(s.languageSet(setup({ language_set: undefined, seen: true })), true);
});

test("the page opens where it makes sense", () => {
  const open = (data, modules = []) => s.firstView(data.progress, s.stepStates(data, data.progress, modules));
  assert.equal(open(setup()), "intro");
  assert.equal(open(setup({ language_set: true })), "intro");
  assert.equal(open(setup({ language_set: true }), on("tickets")), "overview", "servers from before are not greeted");
  const started = { started: true, finished: false, step: "roles", skipped: ["welcome"] };
  assert.equal(open(setup({ language_set: true, progress: started })), "roles");
  assert.equal(open(setup({ language_set: true, progress: started }), on("autorole")), "protection", "set up elsewhere counts as done");
  assert.equal(open(setup({ progress: { ...started, finished: true } })), "overview");
  assert.equal(open(setup({ language_set: true, progress: started }), on("autorole", "automod", "logging", "tickets")), "overview");
});

test("skipping never covers the required step and open steps are found in order", () => {
  const progress = s.applyProgress(s.NO_PROGRESS, { skip: "welcome", step: "roles" });
  assert.deepEqual(progress, { started: true, finished: false, step: "roles", skipped: ["welcome"] });
  assert.deepEqual(s.applyProgress(progress, { unskip: "welcome" }).skipped, []);
  const states = s.stepStates(setup(), progress, on("automod"));
  assert.deepEqual(states, { language: "open", welcome: "skipped", roles: "open", protection: "done", logs: "open", tickets: "open" });
  assert.equal(s.nextStep(states, "tickets"), "language");
  assert.equal(s.nextStep(states, "roles"), "logs");
  assert.equal(s.nextStep(Object.fromEntries(s.SETUP_STEPS.map((step) => [step, "done"]))), null);
});

test("the overview offers to continue only an unfinished setup", () => {
  assert.equal(s.setupWaiting(setup(), 0), false, "not behind the language question");
  assert.equal(s.setupWaiting(setup({ language_set: true }), 0), true);
  assert.equal(s.setupWaiting(setup({ language_set: true }), 4), false);
  assert.equal(s.setupWaiting(setup({ language_set: true, progress: { ...s.NO_PROGRESS, started: true } }), 4), true);
  assert.equal(s.setupWaiting(setup({ language_set: true, progress: { ...s.NO_PROGRESS, started: true, finished: true } }), 0), false);
  assert.equal(s.setupWaiting(null, 0), false);
});

test("problems say what to do and keep the words of the bot", () => {
  const error = (status, message, rawDetail = message) => Object.assign(new Error(message), { status, rawDetail });
  assert.match(s.setupProblem(new TypeError("Failed to fetch"), de), /Keine Verbindung/);
  assert.match(s.setupProblem(error(403, "Übersetzt", "Changing server setup requires Manage Server or settings.edit."), de), /Server verwalten/);
  assert.equal(s.setupProblem(error(403, "Der Bot darf hier nicht schreiben."), de), "Der Bot darf hier nicht schreiben.");
  assert.match(s.setupProblem(error(503, "x"), de), /Bot antwortet/);
  assert.match(s.setupProblem(Object.assign(new Error("t"), { name: "TimeoutError" }), de), /Bot antwortet/);
  assert.match(s.setupProblem(error(401, "x"), de), /abgelaufen/);
  for (const wrong of ["", "a b", "x".repeat(11)]) assert.equal(s.validPrefix(wrong), false);
  assert.equal(s.validPrefix("!"), true);
});

test("steps match the bot and only managers may write", () => {
  const python = fs.readFileSync(path.join(root, "../bot/utils/guild_locale.py"), "utf8").match(/SETUP_STEPS = \(([^)]*)\)/)[1].match(/\w+/g);
  assert.deepEqual([...s.SETUP_STEPS], python);
  const route = fs.readFileSync(path.join(root, "app/api/bot/[...path]/route.ts"), "utf8");
  assert.match(route, /rest\[1\] === "setup" && rest\[2\] !== "seen" .*&& request\.method !== "GET" && !await mayChangeGuildSetup/);
});

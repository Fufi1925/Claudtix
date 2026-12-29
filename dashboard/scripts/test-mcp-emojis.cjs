// Feed the real compose.emojis response on stdin. No request leaves this process.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const ts = require("typescript");
const root = path.resolve(__dirname, "..");
const picker = JSON.parse(fs.readFileSync(0, "utf8"));
const expected = Object.fromEntries(picker.emojis.filter(e => e.raw && !e.retired)
  .map(e => [e.key.slice(3).toLowerCase(), e.raw]));
const posts = [], dashboard = [];
const mocks = {
  "@/lib/ai-device": {device: async (_, action, args) => {
    if (action === "discord") posts.push(args);
    if (action === "dashboard") dashboard.push(args);
    return Response.json({});
  }},
  "@/lib/public-team": {}, "@/lib/internal-claims": {},
  "./backend-url": {backendApiBaseUrl: () => "https://example.test", backendFetch: async url => {
    assert.equal(url, "https://example.test/compose/emojis");
    return Response.json(picker);
  }},
};
function load(filename) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(root, filename), "utf8"),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const out = {};
  new Function("exports", "require", outputText)(out, name => mocks[name] || require(name));
  return out;
}
mocks["./emoji-search"] = load("lib/emoji-search.ts");
mocks["@/lib/mcp-emojis"] = load("lib/mcp-emojis.ts");
const { POST } = load("app/api/mcp/route.ts");
async function call(name, args) {
  const res = await POST(new Request("https://example.test/api/mcp", {
    method:"POST", headers:{"content-type":"application/json","mcp-session-id":"a".repeat(64)},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})
  }));
  return res.json();
}
async function list(args) {
  return JSON.parse((await call("bot_emojis",args)).result.content[0].text);
}
(async () => {
  const init = cookie => POST(new Request("https://example.test/api/mcp", {
    method:"POST", headers:{"content-type":"application/json",cookie},
    body:JSON.stringify({jsonrpc:"2.0",id:2,method:"initialize",params:{}})
  }));
  const first = await init("");
  const cookie = first.headers.get("set-cookie").split(";")[0];
  const sid = first.headers.get("mcp-session-id");
  assert.ok(sid);
  assert.equal((await init(cookie)).headers.get("mcp-session-id"),sid);
  assert.notEqual((await init("")).headers.get("mcp-session-id"),sid);
  assert.deepEqual(await list({}),expected);
  assert.ok(expected.mono_bot && expected.mono_link && expected.neutral_ticket);
  assert.equal((await list({search:"mono_bot"})).mono_bot,expected.mono_bot);
  assert.equal((await list({category:"Messages"})).mono_link,expected.mono_link);
  const channel="test", text="{{emoji:mono_bot}} CloudTIX", emoji="{{emoji:mono_link}}";
  const label="CloudTIX", url="https://cloudtix.vercel.app";
  await call("send_components_v2",{channel,text,button_label:label,button_url:url,button_emoji:emoji});
  await call("discord",{action:"post",channel,layout:{kind:"v2",blocks:[
    {type:"text",text},{type:"buttons",buttons:[{label,url,emoji}]}]}});
  assert.equal(posts.length,2);
  for (const {layout:{blocks}} of posts) {
    assert.equal(blocks[0].text,expected.mono_bot+" CloudTIX");
    assert.equal(blocks[1].buttons[0].emoji,expected.mono_link);
  }
  assert.ok((await call("send_components_v2",{channel,text:"{{emoji:missing_key}}" })).error);
  assert.equal(posts.length,2);
  // A complete design reaches the bot in order; emojis work inside every block.
  await call("send_components_v2",{channel,color:"#101010",blocks:[
    {type:"section",text,button:{label,url,emoji}},{type:"gallery",images:[url+"/a.png"]}]});
  assert.equal(posts.length,3);
  assert.equal(posts[2].layout.blocks[0].text,expected.mono_bot+" CloudTIX");
  assert.equal(posts[2].layout.blocks[0].button.emoji,expected.mono_link);
  assert.equal(posts[2].layout.blocks[1].type,"gallery");
  assert.ok((await call("send_components_v2",{channel,text,blocks:[{type:"text",text}]})).error);
  await call("dashboard",{action:"update",module:"tickets",changes:{categories:[{add:true,name:"Bug",emoji}]}});
  assert.equal(dashboard.at(-1).changes.categories[0].emoji,expected.mono_link);
  await call("dashboard",{action:"update",module:"tickets",changes:{layout:{blocks:[{type:"text",text},{type:"tickets"}]}}});
  assert.equal(dashboard.at(-1).changes.layout.blocks[0].text,expected.mono_bot+" CloudTIX");
  const sent=dashboard.length;
  assert.ok((await call("dashboard",{action:"update",module:"tickets",changes:{categories:[{add:true,name:"x",emoji:"{{emoji:nope}}"}]}})).error);
  assert.equal(dashboard.length,sent);
  console.log("Picker parity and both send paths OK:",Object.keys(expected).length);
})().catch(err=>{console.error(err);process.exitCode=1;});

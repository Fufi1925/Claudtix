require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function load(file){const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;vm.runInNewContext(code,{module,exports:module.exports,require:name=>{
 if(name==='@/lib/bot-emoji-catalog')return{emojiArtwork:async()=>[]};
 if(name==='@/lib/message-color')return load('lib/message-color.ts');
 if(name==='@/lib/advertising-banner')return load('lib/advertising-banner.ts');
 if(name.startsWith('./')&&name.endsWith('.json'))return JSON.parse(fs.readFileSync(path.join(__dirname,'..',path.dirname(file),name),'utf8'));
 if(name==='@/lib/utils')return{cn:(...values)=>values.filter(Boolean).join(' ')};
 if(name.startsWith('./'))return load(path.join(path.dirname(file),name+'.tsx'));
 return require(name);
}});return module.exports;}
const {TeamUpdateMessagePreview,fillTeamTemplate}=load('components/dashboard/team-update-message-preview.tsx');
const templates=require('./fixtures/team-update-copy.json');
const values={user:'@Alex',user_username:'alex',actor_details:'@Jordan (`jordan`)',actor:'@Jordan',actor_name:'jordan',alt:'@Supporter',neu:'@Senior Supporter',grund:'Our custom {server} reason',server:'Our server',unterschriften:'@Jordan, @Sam',datum:'<t:1792410000:F>',anzahl:'3'};
for(const language of ['en','de'])for(const action of Object.keys(templates[language]))test(`${language} ${action} renders a localized structured card without emoji or timestamp code`,()=>{
 const template=templates[language][action];const html=renderToStaticMarkup(React.createElement(TeamUpdateMessagePreview,{title:template.title,body:fillTeamTemplate(template.body,values),language,colour:template.colour}));
 assert.match(html,/src="\/support-footer.gif\?v=[a-f0-9]{12}"/);assert.doesNotMatch(html,/Powered by|Bereitgestellt von/);
 assert.match(html,/data-no-translate/);assert.match(html,/<strong[^>]*>/);assert.match(html,/Our custom \{server\} reason/);assert.match(html,/cdn.discordapp.com\/emojis/);assert.doesNotMatch(html,/&lt;t:|&lt;:|\*\*/);assert.match(html,language==='de'?/Grund:/:/Reason:/);assert.match(html,/Alex/);assert.match(html,/jordan/);
});
test('draft substitutions are single-pass, preserve unknown tokens and escape user HTML',()=>{
 assert.equal(fillTeamTemplate('{grund} {unknown}',{grund:'Leave {server} alone',server:'Wrong replacement'}),'Leave {server} alone {unknown}');
 const html=renderToStaticMarkup(React.createElement(TeamUpdateMessagePreview,{title:'<script>bad()</script>',body:'**Our title**\n\n<img src=x onerror=bad()>',language:'en',colour:0x123456}));
 assert.doesNotMatch(html,/<script>|onerror="bad/);assert.match(html,/&lt;script&gt;/);assert.match(html,/#123456/);
});
test('Premium can render both languages without any banner or advertising text',()=>{
 for(const language of ['en','de']){
  const html=renderToStaticMarkup(React.createElement(TeamUpdateMessagePreview,{title:'Custom',body:'Our text',language,colour:0,showBanner:false}));
  assert.doesNotMatch(html,/support-footer|data-team-branding|CloudTIX|Powered by|Bereitgestellt von/);
 }
});

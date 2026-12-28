require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
process.env.NEXTAUTH_URL='https://cloudtix.vercel.app';
process.env.API_BASE_URL='https://backend.example/api/v1';
process.env.DASHBOARD_API_KEY=require('node:crypto').randomBytes(32).toString('hex');
const load=Module._load;
Module._load=function(name,...args){return name==='next/cache'?{unstable_cache:fn=>fn}:load.call(this,name,...args)};

const pack=JSON.parse(fs.readFileSync(path.join(__dirname,'../../bot/assets/emojis/cloudtix/mono/emojis.json'),'utf8')).emojis;
const known=new Set(pack.map(entry=>entry.key.slice(5)));
const answers={
 '/bot/premium-preview':{application_id:'1530370000000000000',support_url:'https://discord.gg/F3TedBAVZT',command_uses:2240},
 '/bot/cloudtix-emojis':{emojis:pack.map((entry,i)=>({key:entry.key,retired:false,discord_code:`<:${entry.name}:${1558678252959170560n+BigInt(i)}>`}))},
 '/bot/numbers':{guilds:137,users:9697,slash_commands:111,prefix_commands:523,latency_ms:127.4},
 '/bot/growth':{metrics:{servers:137,users:9697,panel_actions:7228},history:[{captured_at:1790984374,servers:111,users:3385}]},
 '/commands':{commands:[{category:'Musik',uses:91},{category:'Moderation',uses:3},{category:'Schutz',uses:1}]},
 '/honeypot/live-stats':{total_moderations:40},
 '/webapply/roles':{roles:[{label:'Designer',open:true},{label:'Tester',open:true},{label:'Closed',open:false}]},
};
let online=true;
global.fetch=async input=>{
 const name=new URL(typeof input==='string'?input:input.url||input.href).pathname.replace('/api/v1','').replace(/\/$/,'');
 return online&&answers[name]?Response.json(answers[name]):new Response('{}',{status:503});
};
const {LINK_PREVIEW_PAGES,previewBySlug,previewByPath}=require('../lib/link-previews.ts');
const {LINK_PREVIEW_CARDS}=require('../lib/link-preview-cards.ts');
const {pageComponentEmbed}=require('../lib/discord-component-embed.ts');
const parts=json=>JSON.parse(json).component.components;
const texts=json=>parts(json).filter(part=>part.type===10).map(part=>part.content);

test('every page has its own card with known emojis and working targets',()=>{
 assert.deepEqual(Object.keys(LINK_PREVIEW_CARDS).sort(),LINK_PREVIEW_PAGES.map(page=>page.slug).sort());
 const titles=new Set(),bodies=new Set();
 for(const [slug,card] of Object.entries(LINK_PREVIEW_CARDS)){
  titles.add(card.title);bodies.add(card.text);
  for(const emoji of [card.emoji,...card.points.map(row=>row[0]),...card.buttons.map(row=>row[2])])assert(known.has(emoji),`${slug}: ${emoji}`);
  for(const [label,target] of card.buttons){assert(label.length<=80);assert(['invite','support'].includes(target)||previewByPath(target),`${slug}: ${target}`)}
 }
 assert.equal(titles.size,28);assert.equal(bodies.size,28);
});

test('cards fit into the Discord limit with every custom emoji',async()=>{
 online=true;
 for(const page of LINK_PREVIEW_PAGES){
  const json=await pageComponentEmbed(page),card=LINK_PREVIEW_CARDS[page.slug];
  assert(Buffer.byteLength(json)<=3000,page.slug);
  const [image,...rest]=parts(json);
  assert.match(image.items[0].media.url,/\/link-previews\/[a-z-]+\.gif\?v=/);
  assert(rest.at(-1).components.every(button=>button.emoji?.name.startsWith('ct_mono_')),`${page.slug}: ${Buffer.byteLength(json)}`);
  assert.equal(texts(json).length,card.stats?3:2,page.slug);
 }
});

test('statistics are individual and use live values',async()=>{
 const line=async slug=>texts(await pageComponentEmbed(previewBySlug(slug))).at(-1).replace(/<a?:\w+:\d+> /g,'');
 assert.equal(await line('home'),'**137** servers · **9.7K** members');
 assert.equal(await line('growth'),'**+26** servers and **+6.3K** members since <t:1790984374:D>');
 assert.equal(await line('music'.replace(/^/,'features-')),'**1** music command · **91** uses in 30 days');
 assert.equal(await line('honeypot'),'**40** accounts caught');
 assert.equal(await line('team-apply'),'Open now: Designer, Tester');
 assert.match(await line('status'),/^\*\*127 ms\*\* to Discord, measured <t:\d+:R>$/);
 const all=await Promise.all(Object.entries(LINK_PREVIEW_CARDS).filter(row=>row[1].stats).map(row=>line(row[0])));
 assert.equal(new Set(all).size,all.length);
});

test('without the bot the card stays readable and shows no placeholders',async()=>{
 online=false;
 for(const page of LINK_PREVIEW_PAGES){
  const json=await pageComponentEmbed(page);
  assert.equal(texts(json).length,2);assert(!json.includes('ct_mono_'));assert(!/undefined|NaN|null|—/.test(json));
 }
});

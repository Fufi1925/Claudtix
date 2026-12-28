/* Content, inventories and versions of the legal area. A changed text needs a new
 * revision: UPDATE_LEGAL_FINGERPRINTS=1 node --test tests/legal-content.test.cjs */
require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.join(__dirname,'..');
const {LEGAL_DOCUMENTS,legalDate}=require('../lib/legal-content/index.ts');
const {LEGAL_PATHS,isLegalPath,legalHref}=require('../lib/legal-content/paths.ts');
const {legalSearchIndex,searchLegal}=require('../lib/legal-content/search.ts');
const {COOKIES}=require('../lib/cookie-consent.ts');
const {BROWSER_STORAGE}=require('../lib/browser-storage.ts');
const {publicPageDesign}=require('../lib/public-page-design.ts');
const {previewByPath}=require('../lib/link-previews.ts');
const legal=require('../lib/legal.ts');
const strings=value=>Array.isArray(value)&&value.length===2&&value.every(v=>typeof v==='string')?[value]:value&&typeof value==='object'?Object.values(value).flatMap(strings):[];
const german=doc=>strings(doc).map(pair=>pair[0]).join('\n');
const files=(dir,out=[])=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())files(f,out);else if(/\.(ts|tsx)$/.test(e.name))out.push(f)}return out};
const source=['app','components','lib'].flatMap(dir=>files(path.join(root,dir)));

test('both languages are complete, with the same markup and links',()=>{
 const marks=text=>[(text.match(/\*\*/g)||[]).length,(text.match(/`/g)||[]).length,[...text.matchAll(/\]\(([^)]+)\)/g)].map(m=>m[1]).sort().join()];
 for(const doc of LEGAL_DOCUMENTS)for(const [de,en] of strings(doc)){
  assert(de.trim()&&en.trim());assert.deepEqual(marks(de),marks(en),de.slice(0,80));
  assert(!/TODO|Platzhalter|placeholder|Lorem|XXX/i.test(de+en),de);
 }
});
test('section ids are unique and earlier anchors stay available',()=>{
 for(const doc of LEGAL_DOCUMENTS){
  const ids=doc.sections.flatMap(s=>[s.id,...(s.aliases||[])]).concat('fassungen');
  assert.equal(new Set(ids).size,ids.length,doc.slug);for(const id of ids)assert.match(id,/^[a-z0-9-]+$/);
 }
 const anchors=slug=>LEGAL_DOCUMENTS.find(d=>d.slug===slug).sections.flatMap(s=>[s.id,...(s.aliases||[])]);
 assert(anchors('terms').includes('boost-premium'));assert(anchors('privacy').includes('boost-premium'));
 for(const old of ['read-verantwortlich','read-ip-adressen','read-eure-rechte','read-voice-stats'])assert(anchors('privacy').includes(old),old);
});
test('internal links lead to existing pages and sections',()=>{
 const ids=Object.fromEntries(LEGAL_DOCUMENTS.map(d=>[d.path,new Set(d.sections.map(s=>s.id))]));
 const account=fs.readFileSync(path.join(root,'components/account-workspace.tsx'),'utf8');
 let count=0;
 for(const doc of LEGAL_DOCUMENTS)for(const pair of strings(doc))for(const text of pair)for(const [,target] of text.matchAll(/\]\(([^)]+)\)/g)){
  if(!target.startsWith('/')){assert.match(target,/^(https:\/\/|mailto:)/);continue}
  const [page,hash]=target.split('#');count++;
  assert(fs.existsSync(path.join(root,'app',page,'page.tsx')),target);
  if(hash&&ids[page])assert(ids[page].has(hash),target);
  if(hash&&page==='/konto')assert(account.includes(`["${hash}"`),target);
 }
 assert(count>20);
});
test('operator details appear once in lib/legal.ts and nowhere else in the texts',()=>{
 for(const name of ['imprint','privacy','terms','cookies']){
  const raw=fs.readFileSync(path.join(root,`lib/legal-content/${name}.ts`),'utf8');
  for(const value of [legal.OPERATOR,legal.EMAIL,...legal.ADDRESS.split('\n')])assert(!raw.includes(value),`${name}: ${value}`);
 }
 const imprint=german(LEGAL_DOCUMENTS[0]);
 for(const value of [legal.OPERATOR,legal.EMAIL,legal.ADDRESS.replace('\n',', '),'§ 5','Art. 11 DSA','Art. 12 DSA'])assert(imprint.includes(value),value);
 // Not supplied by the operator, so it must not be claimed.
 assert(!/USt|Umsatzsteuer|Handelsregister|HRB|§ 19 UStG/.test(imprint));
});
test('the privacy policy covers the mandatory information and claims nothing false',()=>{
 const text=german(LEGAL_DOCUMENTS.find(d=>d.slug==='privacy'));
 for(const needle of ['Art. 6 Abs. 1 lit. a','Art. 6 Abs. 1 lit. b','Art. 6 Abs. 1 lit. c','Art. 6 Abs. 1 lit. f','Art. 15','Art. 16','Art. 17','Art. 18','Art. 20','Art. 21','Art. 22','Art. 77','Standardvertragsklauseln','USA','90 Tage','400 Tagen','366 Tage','country.is','ProxyCheck','xAI','nicht automatisch'])assert(text.includes(needle),needle);
 assert(!/AES-256|100 ?%|garantier|rechtssicher|DSGVO-konform|absolut sicher/i.test(text));
 const terms=german(LEGAL_DOCUMENTS.find(d=>d.slug==='terms'));
 assert(!/rechtssicher|jegliche Haftung|keinerlei Haftung|ohne Gewähr/i.test(terms));
});
test('retention periods match the code of the bot',()=>{
 const bot=file=>fs.readFileSync(path.join(root,'../bot',file),'utf8');
 assert.match(bot('utils/firewall.py'),/RETENTION_SECONDS = 90 \* 86400/);
 assert.match(bot('utils/cookie_consent.py'),/KEEP_DAYS = 400/);
 assert.match(bot('utils/voice_stats_store.py'),/RETENTION = 366 \* DAY/);
 assert.match(bot('cogs/commands/ticket.py'),/timedelta\(days=90\)/);
 assert.match(bot('utils/ai_chat.py'),/RETENTION = 30 \* 86400/);
 assert.match(bot('utils/claudex_store.py'),/HISTORY_MAX_AGE = 86400/);
 assert.match(bot('utils/anonchat_store.py'),/"log_retention_days": 30/);
 assert.match(bot('utils/homepage_visitors.py'),/COOLDOWN_SECONDS = 10 \* 60/);
 assert.match(bot('utils/homepage_visitors.py'),/RECENT_RETENTION_SECONDS = 60 \* 60/);
 assert.match(bot('utils/owner_louckup.py'),/min\(7 \* 86400, int\(os.getenv\("OAUTH_SNAPSHOT_RETENTION_HOURS", "24"\)/);
 assert.match(bot('utils/guild_backup.py'),/MAX_NACHRICHTEN = 500/);
});
test('terms and the consent text of Boost Premium name the same offer',()=>{
 const code=fs.readFileSync(path.join(root,'../bot/utils/premium_boosts.py'),'utf8');
 const text=german(LEGAL_DOCUMENTS.find(d=>d.slug==='terms'));
 for(const [boosts,months] of [[1,2],[2,5]]){assert.match(code,new RegExp(`"boosts": ${boosts}, "months": ${months}|"months": ${months}, "boosts": ${boosts}`));assert(text.includes(`${boosts} Boost`)&&text.includes(`${months} Kalendermonate`))}
 for(const value of ['28 Tage','21 Tage','14 Tagen','drei Server','nicht automatisch'])assert(text.includes(value),value);
 // Labels of the statutory withdrawal function, section 356a BGB.
 const read=file=>fs.readFileSync(path.join(root,file),'utf8');
 for(const file of ['components/dashboard/premium-boosts.tsx','components/public-footer.tsx','app/premium/page.tsx','app/dashboard/premium/widerruf/page.tsx'])assert(read(file).includes('Vertrag widerrufen'),file);
 assert(read('components/dashboard/boost-withdrawal.tsx').includes('Widerruf bestätigen'));
 for(const label of ['Vertrag widerrufen','Widerruf bestätigen','/dashboard/premium/widerruf'])assert(text.includes(label),label);
 assert(code.includes('„Vertrag widerrufen“')&&code.includes('/dashboard/premium/widerruf'));
});
test('every cookie set in the source is listed, and every listed one exists',()=>{
 const louckup=['config.py','main.py'].map(f=>fs.readFileSync(path.join(root,'../louckup/louckup_app',f),'utf8')).join('\n');
 const text=source.filter(f=>!f.endsWith('cookie-consent.ts')&&!f.includes('legal-content')).map(f=>fs.readFileSync(f,'utf8')).join('\n');
 const names=new Set(COOKIES.map(c=>c.name));assert.equal(names.size,COOKIES.length);
 for(const [,name] of text.matchAll(/export const \w*COOKIE = "([^"]+)"/g))assert(names.has(name),`missing: ${name}`);
 for(const [,name] of text.matchAll(/document\.cookie = `([a-z-]+)=/g))assert(names.has(name),`missing: ${name}`);
 for(const [,name] of louckup.matchAll(/set_cookie\(\s*"([^"]+)"/g))assert(names.has(name),`missing: ${name}`);
 for(const {name} of COOKIES)if(!name.startsWith('next-auth.')&&!name.startsWith('ub_'))assert(text.includes(name)||louckup.includes(name),`unused: ${name}`);
 for(const c of COOKIES)assert(c.zweck&&c.zweckEn&&c.dauer&&c.dauerEn);
});
test('browser storage entries are listed and exist',()=>{
 const outside=source.filter(f=>!f.endsWith('browser-storage.ts'));
 const text=outside.map(f=>fs.readFileSync(f,'utf8')).join('\n');
 for(const {key} of BROWSER_STORAGE)assert(text.includes(key),`unused: ${key}`);
 for(const [,key] of text.matchAll(/(?:local|session)Storage\.setItem\(\s*["'`]([a-z][\w.:-]*)/g))assert(BROWSER_STORAGE.some(e=>key.startsWith(e.key)),`missing: ${key}`);
 for(const [,key] of text.matchAll(/=\s*(?:userId \? )?[`"](cloudtix(?:[.:-])[\w.:-]*)\$?/g))if(/\.(cloudy|workspace|admin|monochrome)\.|:guild-recovery|bug-report-draft|tester-draft/.test(key))assert(BROWSER_STORAGE.some(e=>key.startsWith(e.key)||e.key.startsWith(key)),`missing: ${key}`);
});
test('search finds the section people expect in both languages',()=>{
 const de=legalSearchIndex('de'),en=legalSearchIndex('en');
 const top=(index,query)=>searchLegal(index,query).slice(0,3).map(h=>`${h.slug}#${h.id}`);
 assert(top(de,'widerruf').includes('terms#widerruf'));assert(top(de,'IP-Adresse').some(x=>x.startsWith('privacy#')));
 assert(top(de,'minderjährig').length);assert(top(de,'haftung').includes('terms#haftung'));assert(top(de,'löschen').length);
 assert(top(en,'withdrawal').includes('terms#widerruf'));assert(top(en,'your rights').includes('privacy#rechte'));
 assert.deepEqual(searchLegal(de,'zzzzqq'),[]);assert.deepEqual(searchLegal(de,' '),[]);
 for(const hit of searchLegal(de,'discord'))if(hit.match)assert.equal(hit.excerpt.slice(...hit.match).toLowerCase(),'discord');
});
test('routes, language addresses and dates',()=>{
 for(const p of LEGAL_PATHS){assert(isLegalPath(p));assert(previewByPath(p),p);assert.equal(publicPageDesign(p),p.slice(1))}
 assert(!isLegalPath('/'));assert.equal(legalHref('/privacy','de','ki'),'/privacy?lang=de#ki');assert.equal(legalHref('/privacy','en'),'/privacy');
 assert.equal(legalDate('2026-12-28','de'),'28. Dezember 2026');assert.equal(legalDate('2026-12-28','en'),'28 December 2026');
});
test('a changed text comes with a new version',()=>{
 const file=path.join(root,'lib/legal-content/fingerprints.json');
 const now=Object.fromEntries(LEGAL_DOCUMENTS.map(doc=>{
  const extra=doc.slug==='cookies'?[COOKIES,BROWSER_STORAGE]:[];
  return [`${doc.slug}@${doc.revisions[0].version}`,createHash('sha256').update(JSON.stringify([doc.headline,doc.intro,doc.sections,extra])).digest('hex')];
 }));
 const saved=JSON.parse(fs.readFileSync(file,'utf8'));
 if(process.env.UPDATE_LEGAL_FINGERPRINTS==='1'){fs.writeFileSync(file,JSON.stringify({...saved,...now},null,2)+'\n');return}
 for(const [key,hash] of Object.entries(now))assert.equal(saved[key],hash,`${key} changed. Add a revision, then update the fingerprints.`);
 for(const doc of LEGAL_DOCUMENTS){const dates=doc.revisions.map(r=>r.date);assert.deepEqual(dates,[...dates].sort().reverse());assert.equal(new Set(doc.revisions.map(r=>r.version)).size,doc.revisions.length)}
});

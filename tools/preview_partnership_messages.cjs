/** Local visual check of the actual Discord V2 payloads; no Discord requests. */
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), http = require("node:http"), assert = require("node:assert/strict"), {execFileSync} = require("node:child_process");
const {chromium} = require("playwright");
const root = path.resolve(__dirname, ".."), output = fs.mkdtempSync(path.join(os.tmpdir(), "cloudtix-partnership-"));
const source = `import asyncio,json,os,sys,types
from pathlib import Path
from unittest.mock import patch
os.environ['PYTHON_DOTENV_DISABLED']='1'
os.environ['DASHBOARD_URL']='https://cloudtix.up.railway.app'
os.environ['SUPPORT_INVITE_URL']='https://discord.gg/F3TedBAVZT'
root=Path.cwd();sys.path.insert(0,str(root/'bot'))
utils=types.ModuleType('utils');utils.__path__=[str(root/'bot/utils')];sys.modules['utils']=utils
from utils import application_emojis as emojis
from utils.partnership_messages import build_card
async def main():
 entries=[e for e in emojis.MANIFEST['emojis'] if e['key'].startswith('partner_')]
 records={e['key']:{'name':e['name'],'id':str(123456789012345678+i),'sha256':e['sha256'],'animated':False} for i,e in enumerate(entries)}
 result={'cards':{},'emojis':{e['name']:e['file'] for e in entries}}
 with patch.object(emojis,'_cache',return_value=records):
  for language in ('de','en'):
   for kind in ('benefits','introduction'):
    view,asset,_=build_card(kind,language);result['cards'][kind+'-'+language]={'components':view.to_components(),'banner':asset.name};view.stop()
 print(json.dumps(result))
asyncio.run(main())`;
const data = JSON.parse(execFileSync(root+"/.venv/bin/python", ["-c", source], {cwd:root,encoding:"utf8"}));
fs.writeFileSync(output+"/payloads.json",JSON.stringify(data,null,2));
const escape = text=>String(text).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const emoji = name=>data.emojis[name]?`<img class="emoji" alt="" src="/emojis/${data.emojis[name]}">`:"";
const inline = value=>escape(value).replace(/&lt;a?:([A-Za-z0-9_]+):\d+&gt;/g,(_,name)=>emoji(name)).replace(/\*\*(.*?)\*\*/g,"<strong>$1</strong>").replace(/__(.*?)__/g,"<u>$1</u>").replace(/(?<!\*)\*([^*]+)\*(?!\*)/g,"<em>$1</em>");
function text(value){let quote=false,html="";for(const line of value.split("\n")){const current=line.startsWith("> ");if(current&&!quote)html+="<blockquote>";if(!current&&quote)html+="</blockquote>";quote=current;html+=`<div class="line">${inline(current?line.slice(2):line)||"&nbsp;"}</div>`;}return html+(quote?"</blockquote>":"");}
function render(component,card){if(component.type===17)return `<main class="container">${component.components.map(c=>render(c,card)).join("")}</main>`;if(component.type===12)return `<img class="banner" alt="CloudTIX" src="/banners/${card.banner}">`;if(component.type===14)return '<hr>';if(component.type===10)return `<section>${text(component.content)}</section>`;if(component.type===1)return `<div class="buttons">${component.components.map(c=>render(c,card)).join("")}</div>`;if(component.type===2)return `<a href="${escape(component.url)}">${emoji(component.emoji?.name)}${escape(component.label)} <span>↗</span></a>`;throw Error("Unsupported V2 component: "+component.type);}
const server=http.createServer((request,response)=>{
 const url=new URL(request.url,"http://localhost");
 let file;if(url.pathname.startsWith('/banners/'))file=root+'/bot/assets/partnership/'+path.basename(url.pathname);if(url.pathname.startsWith('/emojis/partnership/'))file=root+'/dashboard/public/emojis/cloudtix/partnership/'+path.basename(url.pathname);
 if(file&&fs.existsSync(file)){response.setHeader('content-type',file.endsWith('.gif')?'image/gif':'image/png');return response.end(fs.readFileSync(file));}
 const key=url.searchParams.get('card')||'benefits-de',card=data.cards[key];if(!card){response.statusCode=404;return response.end();}
 response.setHeader('content-type','text/html');response.end(`<!doctype html><html lang="${key.endsWith('de')?'de':'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#14161b;color:#b8bbc5;font:16px/1.55 Arial,sans-serif}.container{max-width:850px;margin:0 auto;padding:16px;background:#1d2027;border:1px solid #30333c;border-radius:14px}.banner{display:block;width:100%;height:auto;border-radius:10px}hr{border:0;border-top:1px solid #343740;margin:15px 0}section{margin:18px 0}.line{min-height:25px;overflow-wrap:anywhere}blockquote{margin:6px 0 0;padding:0 0 0 14px;border-left:4px solid #3e424e}strong{font-weight:700;color:#c1c4ce}u{text-underline-offset:3px}.emoji{width:22px;height:22px;object-fit:contain;vertical-align:-5px;margin-right:5px}.buttons{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}.buttons a{display:flex;align-items:center;gap:6px;padding:9px 13px;background:#292c35;border:1px solid #343842;border-radius:8px;color:#bec2cf;font-weight:600;text-decoration:none}.buttons span{margin-left:6px}@media(max-width:480px){body{padding:8px;font-size:14px}.container{padding:12px}section{margin:15px 0}.emoji{width:20px;height:20px}.buttons a{font-size:13px;padding:8px 10px}}</style>${card.components.map(c=>render(c,card)).join('')}</html>`);
});
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const errors=[];
try{const page=await browser.newPage();page.on('pageerror',error=>errors.push(String(error)));await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());for(const key of Object.keys(data.cards)){for(const width of [1100,390]){await page.setViewportSize({width,height:950});await page.goto(origin+'?card='+key);await page.waitForFunction(()=>Array.from(document.images).every(image=>image.complete&&image.naturalWidth>0));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await page.locator('.banner').count(),1);assert.equal(await page.locator('.buttons a').count(),key.startsWith('benefits')?2:4);await page.screenshot({path:output+'/'+key+'-'+width+'.png',fullPage:true});}}assert.deepEqual(errors,[]);console.log(JSON.stringify({output,previews:8,errors}));}finally{await browser.close();server.close();}})().catch(error=>{console.error(error);server.close();process.exitCode=1;});

// Animierte Banner der Moderations-DMs: dunkle Kacheln, Farbschein, rollende Kapsel.
//
//   node tools/build_moderation_banners.cjs                alle Motive, Deutsch und Englisch
//   node tools/build_moderation_banners.cjs ban honeypot   nur diese Motive
//   --out <Ordner>                                         anderer Zielordner
//
// Der Bot verlinkt die Dateien auf der Website (bot/utils/moderation_notices.py).
// Bei geändertem Inhalt die Version im Dateinamen erhöhen, Discord merkt sich Bilder.
//
// Benötigt Playwright mit Chromium, ffmpeg, gifsicle (Pfad über GIFSICLE) und die
// Schrift Inter. Die Symbole sind die SVG-Quellen des Emoji-Pakets „mono“.
const fs = require('node:fs');
const path = require('node:path');
const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const icons = path.join(root, 'bot/assets/emojis/cloudtix/mono/sources');
const args = process.argv.slice(2);
const flag = args.indexOf('--out');
const output = flag >= 0 ? path.resolve(args.splice(flag, 2)[1]) : path.join(root, 'dashboard/public/moderation');

// [heller Ton, dunkler Ton, Rahmen, Farbschein]
const COLORS = {
  red: ['#ff8a8a', '#ea2f3d', '#f0444f', '112,20,30'],
  orange: ['#ffe071', '#f5a50c', '#f7a516', '104,66,8'],
  blue: ['#8cc4ff', '#2f7ff0', '#4285f4', '26,56,112'],
  green: ['#6cf09c', '#17b257', '#24bf62', '16,84,42'],
};
// Motiv: Farbe, drei Symbole, dann je Sprache Zeile, Kapsel und kleine Zeile.
const BANNERS = {
  nuke: ['red', ['protected','locked','server'],
    ['Nuke-Angriff','gestoppt','Prüfe das Serverprotokoll.'], ['Nuke attack','stopped','Check the server log.']],
  escalation: ['orange',['permissions','member','warning'],
    ['Adminrechte','prüfen','Eine Rolle wurde selbst vergeben.'], ['Review','admin access','A member assigned themselves a role.']],
  ban: ['red', ['blocked', 'locked', 'gavel'],
    ['Serverzugang', 'Bann', 'Mitgliedschaft und Rückkehr'], ['Server access', 'Ban', 'Membership and rejoining']],
  kick: ['orange', ['leave', 'member', 'server'],
    ['Mitgliedschaft', 'Kick', 'Hinweise zur Rückkehr'], ['Membership', 'Kick', 'Before you rejoin']],
  mute: ['blue', ['mic_off', 'volume_off', 'clock'],
    ['Chat und Ton', 'Timeout', 'Schreiben und Sprechen'], ['Text and voice', 'Timeout', 'Messaging and voice access']],
  unmute: ['green', ['mic', 'voice_channel', 'message'],
    ['Timeout', 'beendet', 'Chat und Sprachkanäle'], ['Timeout', 'ended', 'Text and voice channels']],
  unban: ['green', ['unlocked', 'welcome', 'undo'],
    ['Serverzugang', 'freigegeben', 'Rückkehr mit Einladung'], ['Server access', 'restored', 'Rejoin with an invite']],
  warn: ['orange', ['warning', 'rules', 'bell'],
    ['Regelverstoß', 'Verwarnung', 'Bitte prüfe den Grund.'], ['Rule violation', 'Warning', 'Please review the reason.']],
  warnings_cleared: ['green', ['new', 'purge', 'yes'],
    ['Verwarnungen', 'gelöscht', 'Dein aktueller Stand'], ['Warnings', 'cleared', 'Your current record']],
  warning_removed: ['green', ['checklist', 'protected', 'like'],
    ['Eine Warnung', 'entfernt', 'Dein aktueller Stand'], ['One warning', 'removed', 'Your current record']],
  honeypot: ['red', ['protected', 'fingerprint', 'permissions'],
    ['Honeypot', 'ausgelöst', 'Sichere dein Discord-Konto.'], ['Honeypot', 'triggered', 'Secure your Discord account.']],
};
// Spalten neben der mittleren; die mittlere trägt die Symbole des Motivs.
const GRID = {
  '-1': ['love', 'bell', 'member_verified'],
  1: ['giveaway', 'music', 'star'],
  2: ['trophy', 'support', 'message_new'],
};
const WIDTH = 1000, HEIGHT = 400, DELAY = 12, FRAMES = 48; // 5,76 s, drei gleiche Phasen

const svg = (name) => fs.readFileSync(path.join(icons, `${name}.svg`), 'utf8');
const uri = (source) => `data:image/svg+xml;base64,${Buffer.from(source).toString('base64')}`;
const tint = (name, [from, to]) => {
  const source = svg(name);
  const tinted = source.replace(/(<linearGradient id="symbol"[^>]*>)<stop stop-color="[^"]+"\/><stop offset="1" stop-color="[^"]+"\/>/,
    `$1<stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/>`);
  if (!tinted.includes(from)) throw new Error(`Symbol ${name} lässt sich nicht einfärben`);
  return tinted;
};
// Nur das Symbol ohne Kachel.
const bare = (source) => source.replace(/<rect x="5\.5"[^>]*\/>/, '');

function html([color, symbols, ...copy], language) {
  const tone = COLORS[color], glow = tone[3];
  const [line, term, note] = copy[language === 'de' ? 0 : 1];
  const tinted = symbols.map((name) => tint(name, tone));
  const columns = {...GRID, 0: tinted.map(uri)};
  for (const key of ['-1', '1', '2']) columns[key] = GRID[key].map((name) => uri(svg(name)));
  const cloud = uri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 24"><path fill="#fff" d="M8 23a7 7 0 0 1-1.200-13.900A5 5 0 0 1 11.500 6.200 8.300 8.300 0 0 1 26.600 8.600 7.200 7.200 0 0 1 28.500 23Z"/></svg>');
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:#000;color:#fff;font-family:Inter, Arial, sans-serif}
#glow{position:absolute;inset:0;background:radial-gradient(ellipse 460px 250px at 70px 420px,rgb(${glow}),rgba(${glow},.45) 45%,transparent),radial-gradient(ellipse 480px 330px at 900px 0,rgb(${glow}),rgba(${glow},.45) 45%,transparent)}
img{display:block}.cell,#hero{position:absolute;left:0;top:0;will-change:transform}
.cell{width:96px;height:96px}
#hero{width:240px;height:240px;border-radius:70px;background:#000;padding:9px}
#ring{width:222px;height:222px;border-radius:62px;padding:15px;background:${tone[2]}}
#face{position:relative;width:192px;height:192px;border-radius:47px;border:4px solid #77787d;border-color:#9a9ba0 #6d6e73 #55565a #85868b;background:linear-gradient(160deg,#3b3b40,#17171a 62%)}
#face img{position:absolute;left:-13px;top:-13px;width:210px;height:210px}
#brand{position:absolute;left:46px;top:47px;display:flex;align-items:center;gap:13px;font:600 23px Inter, Arial, sans-serif;letter-spacing:-.2px}
#brand img{width:34px;height:23px;margin:0 5px 0 5px}
h1{position:absolute;left:48px;top:120px;font:700 62px/76px Inter, Arial, sans-serif;letter-spacing:-2.6px;white-space:nowrap;color:#f6f6f7}
#pill{position:absolute;left:48px;top:204px;height:76px;border-radius:24px;background:#17171a;border:1px solid #2c2c30;overflow:hidden}
.term{display:flex;align-items:center;gap:15px;height:74px;padding:0 19px 0 13px;font:700 48px/74px Inter, Arial, sans-serif;letter-spacing:-1.9px;white-space:nowrap;color:#f6f6f7}
.term img{width:54px;height:54px}
p{position:absolute;left:49px;top:317px;font:400 21.5px/28px Inter, Arial, sans-serif;color:#b3b3b8;white-space:nowrap}
#grid{opacity:.17}
#glow{background:repeating-radial-gradient(circle at 79.5% 50%,transparent 0 42px,rgba(${glow},.48) 43px 45px),radial-gradient(circle at 79.5% 50%,rgb(${glow}),#10121c 55%)}
#pill{background:${tone[0]};border:0;border-radius:38px}
.term{color:#11131d}
#ring{background:linear-gradient(135deg,${tone[0]},${tone[1]})}
p{font-size:26px;color:#dedee6}
</style><div id="glow"></div><div id="grid"></div><div id="hero"><div id="ring"><div id="face"><img></div></div></div>
<div id="brand"><img src="${cloud}">CloudTIX</div><h1>${line}</h1>
<div id="pill"><div id="roll">${[2, 0, 1, 2].map((i) => `<div class="term"><img src="${uri(tinted[i])}">${term}</div>`).join('')}</div></div><p>${note}</p>
<script>
const columns=${JSON.stringify(columns)},faces=${JSON.stringify(tinted.map((source) => uri(bare(source))))};
const PITCH=107,TILT=14*Math.PI/180,CX=795,CY=200,LEN=2,mod=(a,n)=>((a%n)+n)%n;
const clamp=x=>Math.min(1,Math.max(0,x)),mix=(a,b,x)=>a+(b-a)*x,smooth=x=>x*x*(3-2*x);
const back=x=>1+2.2*Math.pow(x-1,3)+1.2*Math.pow(x-1,2);
const place=(c,y)=>[CX+c*PITCH*Math.cos(TILT)-y*Math.sin(TILT),CY+c*PITCH*Math.sin(TILT)+y*Math.cos(TILT)];
const grid=document.getElementById('grid'),hero=document.getElementById('hero'),ring=document.getElementById('ring'),face=document.querySelector('#face img'),roll=document.getElementById('roll');
const cells=[];for(const c of [-1,0,1,2])for(let r=-4;r<8;r++){const image=new Image();image.className='cell';image.src=columns[c][mod(r,3)];grid.append(image);cells.push([image,c,r]);}
// Alle Bilder vorab laden, damit kein Einzelbild leer bleibt.
const ready=Promise.all([document.fonts.ready,...[...document.images].filter(i=>i.src).map(i=>i.decode()),...faces.map(s=>{const i=new Image();i.src=s;return i.decode();})]);
async function draw(progress){
  const t=mod(progress*3*LEN+.62,3*LEN),phase=Math.floor(t/LEN),local=t-phase*LEN;
  for(const [image,c,r] of cells){const [x,y]=place(c,(r+.5-t/LEN)*PITCH);
    image.style.transform='translate('+(x-48)+'px,'+(y-48)+'px) rotate(14deg)';}
  const grow=clamp(local/.42),shrink=smooth(clamp((local-1.56)/.32));
  const size=mix(back(grow),0,shrink),[hx,hy]=place(0,(.5-local/LEN)*PITCH),near=clamp(size);
  const settle=mix(-9,1,1-Math.pow(1-clamp((local-.3)/1.3),2));
  const angle=mix(mix(14,settle,smooth(grow)),14,shrink);
  hero.style.transform='translate('+(mix(hx,CX,near)-120)+'px,'+(mix(hy,CY,near)-120)+'px) rotate('+angle+'deg) scale('+mix(.4,1,size)+')';
  hero.style.opacity=clamp(near*5);
  if(face.dataset.phase!==String(phase)){face.dataset.phase=phase;face.src=faces[phase];await face.decode();}
  // Kapsel: Begriff und Symbol rollen zu Beginn jeder Phase nach oben.
  roll.style.transform='translateY('+(-74*mix(phase,phase+1,smooth(clamp(local/.42))))+'px)';
}
</script>`;
}

async function render(browser, name, language) {
  const page = await browser.newPage({viewport: {width: WIDTH, height: HEIGHT}, deviceScaleFactor: 1});
  await page.setContent(html(BANNERS[name], language));
  await page.evaluate(() => ready);
  const target = path.join(output, `${name}-${language}-v3.gif`), raw = `${target}.raw.gif`;
  const ffmpeg = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', `100/${DELAY}`, '-i', 'pipe:0',
    '-filter_complex', 'split[f][c];[c]palettegen=max_colors=200:stats_mode=full[p];[f][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
    '-loop', '0', raw], {stdio: ['pipe', 'inherit', 'inherit']});
  const closed = once(ffmpeg, 'close');
  for (let frame = 0; frame < FRAMES; frame++) {
    await page.evaluate((progress) => draw(progress), frame / FRAMES);
    if (!ffmpeg.stdin.write(await page.screenshot({type: 'png'}))) await once(ffmpeg.stdin, 'drain');
  }
  ffmpeg.stdin.end();
  const [code] = await closed;
  if (code) throw new Error(`ffmpeg: ${code}`);
  if (!process.env.GIFSICLE) fs.renameSync(raw, target);
  else {
    execFileSync(process.env.GIFSICLE || 'gifsicle', ['-O3', `--lossy=${process.env.LOSSY || 30}`, `--delay=${DELAY}`, '--loopcount=forever', raw, '-o', target], {stdio: ['ignore', 'inherit', 'inherit']});
    fs.unlinkSync(raw);
  }
  await page.close();
  console.log(`${path.basename(target)} ${Math.round(fs.statSync(target).size / 1024)} KiB`);
}

(async () => {
  const names = args.length ? args : Object.keys(BANNERS);
  for (const name of names) if (!BANNERS[name]) throw new Error(`Unbekanntes Motiv: ${name}`);
  fs.mkdirSync(output, {recursive: true});
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    for (const name of names) await Promise.all(['de', 'en'].map((language) => render(browser, name, language)));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });

// Lucide artwork (ISC), rendered with the dashboard's installed dependencies.
const fs = require('node:fs'), path = require('node:path');
const dep = name => require('../dashboard/node_modules/' + name);
const {createElement} = dep('react'), {renderToStaticMarkup} = dep('react-dom/server');
const sharp = dep('sharp'), icons = dep('lucide-react');
// Render vector scenes, then encode frame deltas with a stable grayscale palette.
const {execFileSync}=require('node:child_process');
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'join-'));
const white='#fafafa', gray='#b2b2b2';
const text=(x,y,s,size=22,w=400,c=white)=>`<text x="${x}" y="${y}" font-family="DejaVu Sans" font-size="${size}" font-weight="${w}" letter-spacing="${-size*.045}" fill="${c}">${s}</text>`;
const box=(x,y,w,h,r=16,c='#181818',stroke='#383838')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${stroke}"/>`;
const icon=(key,x,y,size,color=white)=>renderToStaticMarkup(createElement(icons[key],{x:x-size/2,y:y-size/2,size,color,strokeWidth:1.9}));
const circle=(x,y,r,c,stroke='none')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke}"/>`;
const logo=fs.readFileSync(path.join(__dirname,'../dashboard/public/design-logos/cloud.png')).toString('base64');
const mark=(x,y,n)=>`<image x="${x-n/2}" y="${y-n/2}" width="${n}" height="${n}" href="data:image/png;base64,${logo}"/>`;
function orbit(t){
 let art='';
 for(const [r,keys] of [[214,['ShieldCheck','Hand','Bell','MessageCircle','ChartNoAxesColumn','ClipboardList']],[135,['Ticket','Users','Hash','Gavel','Headphones']]]){
  art+=circle(858,300,r,'none','#424242');
  const phase=r===135?t:-t;
  for(let j=0;j<7;j++){const a=phase-j*.024*(r===135?1:-1);art+=circle(858+r*Math.cos(a),300+r*Math.sin(a),4-j*.48,gray)}
  keys.forEach((key,i)=>{
   const a=2*Math.PI*i/keys.length+(r===135?-.34:0);
   const x=858+r*Math.cos(a),y=300+r*Math.sin(a);
   art+=box(x-30,y-30,60,60,16,'url(#tile)','#494949')+icon(key,x,y,29,'#'+Math.round(178+72*Math.pow((1+Math.cos(a-t))/2,8)).toString(16).repeat(3));
  });
 }
 return art+circle(858,300,85+2*Math.sin(t),'url(#halo)')+box(804,246,108,108,30,'#101010')+mark(858,300,78);
}
function desk(t){
 let art=box(574,95,602,410,24,'#101010')+icon('PanelsTopLeft',620,138,26)+text(646,146,'Support overview',23,700);
 for(const [i,name,value] of [[0,'Open','12'],[1,'In progress','8'],[2,'Resolved','96']]){
  const x=604+168*i;
  art+=box(x,179,156,100)+text(x+16,209,name,16,400,gray)+text(x+16,258,value,34,700);
 }
 art+=text(606,330,'Ticket activity',19,700);
 for(let i=0;i<4;i++) art+=box(606,356+32*i,520,1,0,'#262626','none');
 for(let i=0;i<2;i++){
  const y=x=>406+13*i+22*Math.sin(x/54+t+2*i)+8*Math.sin(x/23-t)-x*.05;
  let d='M606 '+y(0);
  for(let x=2;x<=520;x+=2)d+=' L'+(606+x)+' '+y(x);
  art+=`<path d="${d}" stroke="${i?'#868686':white}" stroke-width="2.5" fill="none"/>`;
  const x=240+180*Math.sin(t+i);
  art+=circle(606+x,y(x),5,i?gray:white);
 }
 return art;
}
// Keep the original 5.4-second loop. GIF uses centiseconds.
const framesPerLoop = 162;
async function render(kind){
 const intro=kind==='welcome';
 for(let i=0;i<framesPerLoop;i++){
  const t=i*2*Math.PI/framesPerLoop;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="588"><defs>
  <radialGradient id="bg" cx=".78" cy=".2" r=".75"><stop stop-color="#292929"/><stop offset="1" stop-color="#080808"/></radialGradient>
  <radialGradient id="halo"><stop stop-color="#606060"/><stop offset="1" stop-color="#303030"/></radialGradient>
  <linearGradient id="tile" x2="0" y2="1"><stop stop-color="#242424"/><stop offset="1" stop-color="#101010"/></linearGradient></defs>`;
  svg+=box(0,0,1120,588,0,'url(#bg)','none')+mark(89,79,60)+text(124,92,'CloudTIX',35,700);
  svg+=text(62,244,intro?'Your server.':'Your tickets.',67,700)+text(62,319,intro?'One bot.':'One place.',67,700);
  svg+=text(66,386,intro?'Tickets, moderation and voice':'Track requests, assign teammates',25,400,gray)+text(66,422,intro?'tools for your community.':'and get help when you need it.',25,400,gray);
  svg+=text(66,532,'C L O U D T I X . V E R C E L . A P P',15,400,'#909090');
  svg+=(intro?orbit(t):desk(t))+'</svg>';
  await sharp(Buffer.from(svg)).resize(704).png().toFile(path.join(tmp,i+'.png'));
 }
 execFileSync('python',['-c',`from PIL import Image
import sys,math
pal=Image.new("P",(1,1))
pal.putpalette([round(i*255/63) for i in range(64) for c in range(3)])
cloud=Image.open(sys.argv[3])
from PIL import ImageChops, ImageSequence
layers=[frame.convert('L').crop((0,0,1000,316)).resize((704,222))
        for frame in ImageSequence.Iterator(cloud)]
frames=[]
count=int(sys.argv[4])
for i in range(count):
 index, fraction=divmod(i*len(layers),count)
 layer=Image.blend(layers[index],layers[(index+1)%len(layers)],fraction/count).point(lambda v:round(v*.03)*8)
 scene=Image.open(sys.argv[1]+'/'+str(i)+'.png').convert('L')
 scene.paste(ImageChops.lighter(scene.crop((0,148,704,370)),layer),(0,148))
 # Limit antialias shades on moving chart lines while keeping text sharp.
 if "support" in sys.argv[2]:
  area=(375,216,704,301)
  scene.paste(scene.crop(area).point(lambda v:16+round((v-16)/24)*24),area)
 frames.append(scene.convert('RGB').quantize(palette=pal,dither=0))
frames[0].save(sys.argv[2],save_all=True,append_images=frames[1:],loop=0,duration=[30,40,30]*(count//3),optimize=True,disposal=1)`,tmp,path.join(__dirname,'../bot/assets/join-'+kind+'.gif'),path.join(__dirname,'../dashboard/public/banner_cloudtix_nur_wolken_weiss.gif'),String(framesPerLoop)]);
}
(async()=>{try{if(!process.argv.includes('--contact-only')){await render('welcome');await render('support')}await renderContact()}finally{fs.rmSync(tmp,{recursive:true})}})();

// A narrow third panel keeps the support links close to the setup instructions.
async function renderContact(){
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="560" height="100">
 ${box(0,0,560,100,0,'#090909','none')}${mark(49,50,54)}
 ${text(90,47,'Need a hand?',27,700)}${text(91,70,'CloudTIX Support',16,400,gray)}
 ${icon('Headphones',502,50,40)}</svg>`;
 const base=await sharp(Buffer.from(svg)).png().toBuffer();
 execFileSync('python',['-c',`from PIL import Image,ImageChops,ImageDraw,ImageSequence
import sys,math
base=Image.open(sys.stdin.buffer).convert('L')
pal=Image.new("P",(1,1))
pal.putpalette([round(i*255/31) for i in range(32) for c in range(3)])
cloud=Image.open(sys.argv[1])
layers=[f.convert('L').crop((0,0,1000,316)).resize((76,24)).point(lambda v:round(v*.03)*8)
        for f in ImageSequence.Iterator(cloud)]
frames=[]
count=int(sys.argv[3])
for i in range(count):
 a,b=divmod(i*len(layers),count)
 layer=Image.blend(layers[a],layers[(a+1)%len(layers)],b/count)
 scene=base.copy()
 scene.paste(ImageChops.lighter(base.crop((349,38,425,62)),layer),(349,38))
 draw=ImageDraw.Draw(scene)
 for j in range(3):
  radius=3+2*math.cos(4*math.pi*i/count-j)
  x=379+j*16
  draw.ellipse((x-radius,50-radius,x+radius,50+radius),fill=round(40+radius*40))
 frames.append(scene.convert("RGB").quantize(palette=pal,dither=0))
frames[0].save(sys.argv[2],save_all=True,append_images=frames[1:],loop=0,duration=[30,40,30]*(count//3),optimize=True,disposal=1)`,
 path.join(__dirname,'../dashboard/public/banner_cloudtix_nur_wolken_weiss.gif'),
 path.join(__dirname,'../bot/assets/join-contact.gif'),String(framesPerLoop)],{input:base});
}

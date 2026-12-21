// Lucide artwork (ISC), rendered with the dashboard's installed dependencies.
const fs = require('node:fs'), path = require('node:path');
const dep = name => require('../dashboard/node_modules/' + name);
const {createElement} = dep('react'), {renderToStaticMarkup} = dep('react-dom/server');
const sharp = dep('sharp'), icons = dep('lucide-react');
const dir = path.join(__dirname, '../bot/assets/emojis/cloudtix/help-gray');
const names = {
  home:'House', gavel:'Gavel', ticket:'Ticket', security:'ShieldCheck', star:'Star',
  headphone:'Headphones', statistics:'ChartNoAxesColumn', welcome:'Hand', bot:'Bot',
  bell:'Bell', audit:'ClipboardList', globe:'Globe', info:'Info', custom_role:'BadgeCheck',
  ai:'Sparkles', tools:'Wrench', developer:'Terminal', party:'PartyPopper', game:'Gamepad2',
  book:'BookOpen', owner:'Crown', staff:'Users', mail:'Mail', prev:'ChevronLeft',
  next:'ChevronRight', last:'ChevronsRight', close:'X', dashboard:'PanelsTopLeft',
  error:'CircleAlert', arrow:'ArrowRight', cloud:'Cloud', gift:'Gift', mic:'Mic',
  invite:'UserPlus', pin:'Pin', lock:'Lock', count:'Hash', boost:'Rocket', eye:'EyeOff',
  message:'MessageSquare', repeat:'Repeat', role:'UserRoundCheck', pickaxe:'Pickaxe',
  verify:'Shield', calendar:'CalendarDays', heart:'Heart'
};
async function main(){
  fs.mkdirSync(dir,{recursive:true});
  fs.copyFileSync(path.join(__dirname,'../dashboard/node_modules/lucide-react/LICENSE'),path.join(dir,'LICENSE'));
  const emojis=[];
  for(const [key,icon] of Object.entries(names)){
    const drawing=renderToStaticMarkup(createElement(icons[icon],{size:82,strokeWidth:2.5,color:'#fafafa'}));
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#777"/><stop offset="1" stop-color="#383838"/></linearGradient></defs><circle cx="64" cy="64" r="62" fill="url(#g)" stroke="#aaa" stroke-width="2"/><g transform="translate(23 23)">'+drawing+'</g></svg>';
    const png=await sharp(Buffer.from(svg)).png({palette:true,colours:16,dither:0}).toBuffer();
    const pixels=await sharp(png).ensureAlpha().raw().toBuffer();
    for(let i=0;i<pixels.length;i+=4) if(pixels[i+3] && (pixels[i]!==pixels[i+1]||pixels[i]!==pixels[i+2])) throw Error(key);
    const sha256=require('node:crypto').createHash('sha256').update(png).digest('hex');
    fs.writeFileSync(path.join(dir,key+'.png'),png);
    emojis.push({key:'help_'+key,name:'ct_help_'+key+'_'+sha256.slice(0,6),file:'help-gray/'+key+'.png',label:icon,
      fallback:'',constants:[],category:'Help',provider:'CloudTIX Help',animated:false,width:128,height:128,
      bytes:png.length,sha256,style:'gray',dashboard_visible:false});
  }
  fs.writeFileSync(path.join(dir,'emojis.json'),JSON.stringify({emojis},null,2)+'\n');
  console.log(emojis.length,emojis.reduce((n,e)=>n+e.bytes,0));
}
main();

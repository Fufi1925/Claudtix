const fs=require('fs'),z=require('zlib'),crypto=require('crypto'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),lucide=require('lucide-react'),sharp=require('sharp');
const dir='../bot/assets/emojis/cloudtix/sound';fs.mkdirSync(dir,{recursive:true});
const names={pause:'Pause',resume:'CirclePlay',play:'Play',skip:'SkipForward',stop:'Square',loop:'Repeat',autoplay:'Infinity',previous:'SkipBack',shuffle:'Shuffle',rewind:'Rewind',forward:'FastForward',replay:'RotateCcw',like:'Heart',dislike:'ThumbsDown',save:'Bookmark',saved:'BookMarked',likes:'ListChecks',profile:'CircleUserRound',suggest:'Sparkles',radio:'Radio',louder:'Volume2',quieter:'Volume1',queue:'ListMusic',next:'ListEnd',remaining:'Timer',artist:'MicVocal',title:'Music2',again:'ListPlus',history:'History',position:'Clock3',error:'TriangleAlert',wait:'Hourglass',search:'Search',voice:'Headphones',access:'LockKeyhole',delete:'Trash2',enabled:'CircleCheck',link:'ExternalLink',user:'UserRound',back30:'RotateCcwSquare',ahead30:'RotateCwSquare'};
function num(i){let b=Buffer.alloc(4);b.writeUInt32BE(i);return b}
function chunk(type,data){let v=Buffer.concat([Buffer.from(type),data]);return Buffer.concat([num(data.length),v,num(z.crc32(v))])}
// Run from dashboard. Use the same shapes and inset as the original CloudTIX
// microphone tile. Additional glyphs use Lucide (LICENSE.lucide.txt).
const legacy={loop:'repeat',title:'track',position:'duration'};
const original=key=>'../bot/assets/emojis/cloudtix/playback/sources/'+key+'.svg';
const template=fs.readFileSync(original('artist'),'utf8');
const sprite=[];
(async()=>{
const emojis=[];
for(const [action,key] of Object.entries(names)){
  const file=original(legacy[action]||action);
  const red=action==='like';
  const glyph=renderToStaticMarkup(React.createElement(lucide[key],{
    size:128,strokeWidth:2.6,color:red?'#ef4051':'#d6d6d6',fill:red?'#ef4051':'none'
  }));
  const svg=fs.existsSync(file)?fs.readFileSync(file,'utf8'):
    template.slice(0,template.indexOf('<g transform'))+
    '<g transform="translate(21 21) scale(.67)">'+glyph+'</g></svg>';
  const rgba=await sharp(Buffer.from(svg)).resize(64,64).ensureAlpha().raw().toBuffer();
  // Four transparent edge levels and twelve solid shades keep the pinned
  // bot package small while retaining the rounded tile and smooth edges.
  const pixels=Buffer.alloc(33*64);
  const palette=Array.from({length:16},(_,i)=>{
    const g=i<4?54:51+Math.round((i-4)*16);
    return red&&i>=4?[51+17*(i-4),51+i-4,51+3*(i-4)]:[g,g,g];
  });
  for(let i=0;i<4096;i++){
    const [r,g,b,a]=rgba.subarray(i*4,i*4+4);
    const value=red?r:(r+g+b)/3;
    const index=a<224?Math.round(a/64):4+Math.max(0,Math.min(11,Math.round((value-51)/(red?17:16))));
    pixels[Math.floor(i/64)*33+1+Math.floor(i%64/2)]|=index<<(i%2?0:4);
  }
  const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([num(64),num(64),Buffer.from([4,3,0,0,0])])),
    chunk('PLTE',Buffer.from(palette.flat())),chunk('tRNS',Buffer.from([0,64,128,192])),
    chunk('IDAT',z.deflateSync(pixels,{level:9})),chunk('IEND',Buffer.alloc(0))]);
  const sha256=crypto.createHash('sha256').update(png).digest('hex');
  fs.writeFileSync(dir+'/'+action+'.png',png);
  sprite.push({input:png,left:0,top:64*emojis.length});
  emojis.push({key:'sound_'+action,name:'ct_sound_'+action+'_'+sha256.slice(0,6),file:'sound/'+action+'.png',label:key,label_en:key,category:'Musik',constants:[],keywords:[action],fallback:'▫️',dashboard_visible:false,animated:false,bytes:png.length,sha256});
}
fs.writeFileSync(dir+'/emojis.json',JSON.stringify({provider:'CloudTIX Music · Lucide',emojis},null,2)+'\n');
fs.writeFileSync('components/dashboard/music-tiles.json',JSON.stringify(Object.keys(names))+'\n');
await sharp({create:{width:64,height:sprite.length*64,channels:4,background:'#00000000'}}).composite(sprite).png({palette:true}).toFile('components/dashboard/music-tiles.png');
})();

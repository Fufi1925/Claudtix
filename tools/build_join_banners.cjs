// Run with the dashboard dependencies installed and ffmpeg on PATH.
const sharp = require('../dashboard/node_modules/sharp');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'bot/assets');
const clouds = path.join(root, 'dashboard/public/banner_cloudtix_nur_wolken_weiss.gif');

async function render(support) {
  const name = support ? 'join-support' : 'join-welcome';
  const height = support ? 188 : 260;
  const logo = await sharp(path.join(assets, 'cloudtix-icon.png')).resize(64).png().toBuffer();
  const symbol = support
    ? '<path d="M-59 7v-10a59 59 0 0 1 118 0v36q0 26-28 26H9"/><rect x="-62" y="-7" width="25" height="46" rx="10"/><rect x="37" y="-7" width="25" height="46" rx="10"/><path d="M0 59h14"/>'
    : '<path d="M-66 -40H66V-17a17 17 0 0 0 0 34V40H-66V17a17 17 0 0 0 0-34Z"/><path d="M24 -38V38" stroke-dasharray="6 14"/><path d="M-42 -1l14 14 24-27"/>';
  const overlay = await sharp(Buffer.from(`<svg width="1000" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="fade"><stop stop-color="#050505" stop-opacity=".85"/><stop offset="1" stop-opacity=".05"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#fade)"/>
    <g fill="white" font-family="DejaVu Sans" font-weight="bold">
      <text x="121" y="${support?68:90}" font-size="32" letter-spacing="-1">CloudTIX</text>
      <text x="48" y="${support?146:201}" font-size="${support?62:91}" letter-spacing="-4">${support?'Need a hand?':'Welcome!'}</text>
    </g>
    <g transform="translate(814,${height/2}) scale(${support?.88:1.24})" fill="none" stroke="#fff">
      <circle r="99" stroke-opacity=".16" stroke-dasharray="3 5"/>
      <circle r="84" stroke-opacity=".25" fill="#101010" fill-opacity=".72"/>
      <g transform="rotate(${support?0:-14})" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">${symbol}</g>
      <path fill="white" d="M90 -76l4 14 14 4-14 4-4 14-4-14-14-4 14-4Z"/>
    </g></svg>`)).composite([{input:logo,left:46,top:support?24:46}]).png().toBuffer();
  execFileSync('ffmpeg',['-loglevel','error','-y','-filter_complex_threads','1','-i',clouds,'-i','pipe:0',
    '-filter_complex',`[0:v]crop=1000:${height}:0:48,fps=10[bg];[bg][1:v]overlay=0:0,scale=700:-1:flags=lanczos,split[f][c];[c]palettegen=max_colors=40[p];[f][p]paletteuse=dither=none`,
    '-loop','0',path.join(assets,name+'.gif')],{input:overlay});
}
(async()=>{await render(false);await render(true)})();

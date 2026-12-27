// Ticket banners over the original CloudTIX cloud animation.
// Run with the dashboard dependencies installed and ffmpeg on PATH.
const sharp = require('../dashboard/node_modules/sharp');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const clouds = path.join(root, 'dashboard/public/banner_cloudtix_nur_wolken_weiss.gif');
const output = path.join(root, 'dashboard/public/tickets');
const banners = [
  ['support', 'Support', 'Pick a topic. We take it from there.',
    '<path d="M-62 -38H62V-16a16 16 0 0 0 0 32V38H-62V16a16 16 0 0 0 0-32Z"/><path d="M22 -36V36" stroke-dasharray="6 13"/><path d="M-40 -1l13 13 23-25"/>'],
  ['ban-appeal', 'Ban Appeal', 'Tell us your side.',
    '<path d="M0 -58V52M-30 52H30M-52 -38H52"/><path d="M-52 -38L-74 10H-30ZM52 -38L30 10H74Z"/><path d="M-74 10a22 18 0 0 0 44 0M30 10a22 18 0 0 0 44 0"/>'],
  ['general-question', 'Question', 'Ask us anything about CloudTIX.',
    '<path d="M-60 -48H60a10 10 0 0 1 10 10V22a10 10 0 0 1-10 10H-10L-38 56V32H-60a10 10 0 0 1-10-10V-38a10 10 0 0 1 10-10Z"/><path d="M-16 -22a17 17 0 1 1 22 17q-6 3-6 9"/><path d="M0 17v1"/>'],
  ['problem-bug', 'Problem / Bug', 'Show us what went wrong.',
    '<path d="M-28 -14a28 28 0 0 1 56 0V20a28 34 0 0 1-56 0Z"/><path d="M-28 -12H28M0 -12V52M-16 -38L-28 -56M16 -38L28 -56M-28 4H-58M28 4H58M-28 -10L-52 -28M28 -10L52 -28M-26 28L-50 46M26 28L50 46"/>'],
  ['report-player', 'Report a Player', 'Keep the community safe.',
    '<path d="M0 -60L52 -40V-4Q52 38 0 60Q-52 38-52 -4V-40Z"/><path d="M0 -28V8M0 27v1"/>'],
];

async function render([name, title, subtitle, symbol]) {
  const logo = await sharp(path.join(root, 'bot/assets/cloudtix-icon.png')).resize(52).png().toBuffer();
  const overlay = await sharp(Buffer.from(`<svg width="1000" height="300" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="fade"><stop stop-color="#050505" stop-opacity=".9"/><stop offset=".62" stop-color="#050505" stop-opacity=".55"/><stop offset="1" stop-color="#050505" stop-opacity=".1"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#fade)"/>
    <g font-family="Inter">
      <text x="116" y="75" font-size="28" font-weight="600" fill="#fff">CloudTIX</text>
      <text x="50" y="190" font-size="80" font-weight="700" letter-spacing="-2.5" fill="#fff">${title}</text>
      <text x="54" y="242" font-size="30" font-weight="500" fill="#d0d0d0">${subtitle}</text>
    </g>
    <g transform="translate(846,150)" fill="none" stroke="#fff" stroke-linejoin="round" stroke-linecap="round">
      <circle r="104" stroke-opacity=".3" stroke-width="2" fill="#0b0b0b" fill-opacity=".78"/>
      <g stroke-width="7">${symbol}</g>
    </g></svg>`)).composite([{input: logo, left: 50, top: 39}]).png().toBuffer();
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-filter_complex_threads', '1', '-i', clouds, '-i', 'pipe:0',
    '-filter_complex', '[0:v]crop=1000:300:0:0,fps=10[bg];[bg][1:v]overlay=0:0,split[f][c];[c]palettegen=max_colors=48[p];[f][p]paletteuse=dither=none',
    '-loop', '0', path.join(output, name + '-v1.gif')], {input: overlay});
}

fs.mkdirSync(output, {recursive: true});
Promise.all(banners.map(render));

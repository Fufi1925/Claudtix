// Vorschaubilder für geteilte Links: Kachelwand mit aufspringender Taste.
//
//   node tools/build_link_preview_banners.cjs [slug …]
//
// Erzeugt je Seite dashboard/public/link-previews/<slug>.gif (Discord-Karte) und
// <slug>.png (Standbild für alle anderen Dienste). Texte, Motive und Farben stehen
// in tools/link_preview_banners.json. Die Motive kommen aus dem Emoji-Paket „mono“.
// Benötigt Playwright mit Chromium, ffmpeg und die Schrift Inter.
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const sources = path.join(root, 'bot/assets/emojis/cloudtix/mono/sources');
const output = path.join(root, 'dashboard/public/link-previews');
const pages = JSON.parse(fs.readFileSync(path.join(__dirname, 'link_preview_banners.json'), 'utf8'));
const COLORS = {
  r: ['#ff7b7b', '#ea2f3d'], g: ['#6cf09c', '#17b257'], y: ['#ffe071', '#f5a50c'],
  o: ['#ffb36b', '#f2661c'], p: ['#ff9be6', '#d63be0'], b: ['#8cc4ff', '#2f7ff0'],
};
const W = 1200, H = 630;
const FRAMES_PER_STEP = 24, DELAY_CS = 8; // GIF rechnet in Hundertstelsekunden.
const GIF_WIDTH = 840, COLOR_COUNT = 128, DITHER = 'bayer:bayer_scale=5';

const uri = (type, data) => `data:${type};base64,${Buffer.from(data).toString('base64')}`;
function tile(key, color) {
  let svg = fs.readFileSync(path.join(sources, `${key}.svg`), 'utf8');
  if (color) svg = svg.replace(/(<linearGradient id="symbol"[^>]*>)<stop stop-color="[^"]+"\/><stop offset="1" stop-color="[^"]+"\/>/,
    `$1<stop stop-color="${COLORS[color][0]}"/><stop offset="1" stop-color="${COLORS[color][1]}"/>`);
  return uri('image/svg+xml', svg);
}

// Gefüllte weiße Wolke wie in den übrigen Kachelbannern.
const logo = () => uri('image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="#fff">'
  + '<rect x="3" y="23" width="42" height="17" rx="8.5"/><circle cx="21" cy="21" r="12"/><circle cx="33" cy="26" r="8.5"/></svg>');

// Läuft im Browser: zeichnet den Zustand zum Zeitpunkt t (0 … Anzahl Schritte).
function scene({page, heroes, wall, logo, W, H}) {
  const CX = 950, CY = 315, PITCH = 142, TILE = 128, TILT = 14, n = heroes.length;
  document.body.innerHTML = `<style>
    *{box-sizing:border-box;margin:0} body{width:${W}px;height:${H}px;overflow:hidden;background:#030303;font-family:Inter;color:#f7f7f8;position:relative}
    .glow{position:absolute;inset:0;background:radial-gradient(620px 520px at 100% 0,var(--glow),transparent),radial-gradient(620px 330px at 8% 108%,var(--glow),transparent)}
    img{position:absolute;display:block} #wall{position:absolute;left:${CX}px;top:${CY}px;transform:rotate(${TILT}deg)}
    #hero{position:absolute;left:${CX}px;top:${CY}px} #hero div{position:absolute}
    .brand{position:absolute;left:64px;top:62px;height:44px;display:flex;align-items:center;gap:16px;font-size:30px;font-weight:600;letter-spacing:-.4px}
    .brand img{position:static;width:46px;height:46px}
    h1{position:absolute;left:61px;top:188px;font-size:88px;line-height:1;font-weight:700;letter-spacing:-4px;white-space:nowrap}
    #pill{position:absolute;left:62px;top:300px;height:104px;border-radius:29px;background:#17181a;box-shadow:inset 0 0 0 1.5px #303237;overflow:hidden}
    .row{position:absolute;left:18px;top:0;height:104px;display:flex;align-items:center;gap:18px;font-size:58px;font-weight:650;letter-spacing:-2.4px;white-space:nowrap;padding-right:28px}
    .row img{position:static;width:70px;height:70px}
    p{position:absolute;left:65px;top:458px;font-size:30px;color:#b9bbc1;letter-spacing:-.2px}
  </style><div class="glow"></div><div id="wall"></div><div id="hero"><div id="edge"></div><div id="ring"></div><img></div>
  <div class="brand"><img src="${logo}">CloudTIX</div><h1></h1><div id="pill"></div><p></p>`;
  const $ = (q) => document.querySelector(q);
  $('h1').textContent = page.heading;
  $('p').textContent = page.caption;
  $('#pill').innerHTML = heroes.map((src, i) => `<div class="row"><img src="${src}"><span>${page.steps[i].text}</span></div>`).join('');
  const rows = [...document.querySelectorAll('.row')];
  const widths = rows.map((row) => row.getBoundingClientRect().width + 18);
  // Spalte 0 trägt die Haupttasten, die übrigen Spalten laufen im selben Takt mit.
  const cells = [];
  for (let col = -1; col <= 3; col++) for (let row = -4; row <= n + 4; row++) {
    const mod = ((row % n) + n) % n, el = new Image();
    el.src = col ? wall[Math.max(col, 0)][mod] : heroes[mod];
    Object.assign(el.style, {width: `${TILE}px`, height: `${TILE}px`});
    $('#wall').append(el);
    cells.push({el, col, row});
  }
  const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const mix = (from, to, share) => `rgb(${rgb(from).map((c, i) => Math.round(c + (rgb(to)[i] - c) * share))})`;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (v) => 1 - (1 - clamp(v)) ** 3;
  const back = (v) => { const x = clamp(v) - 1; return 1 + 2.3 * x ** 3 + 1.3 * x ** 2; };
  window.draw = (t) => {
    const k = Math.floor(t + 0.5), v = t - k, active = ((k % n) + n) % n;
    const s = v < 0 ? back((v + 0.42) / 0.17) : 1 - ease((v - 0.27) / 0.13);
    const up = v < 0 ? v > -0.42 : v < 0.4;
    for (const {el, col, row} of cells) {
      el.style.transform = `translate(${col * PITCH - TILE / 2}px,${(row - t) * PITCH - TILE / 2}px)`;
      el.style.visibility = up && col === 0 && row === k ? 'hidden' : 'visible';
    }
    $('#hero').style.visibility = up ? 'visible' : 'hidden';
    const y = (k - t) * PITCH * (1 - s), a = TILT * Math.PI / 180;
    const sway = -5 + 2.5 * Math.sin(v * Math.PI);
    $('#hero').style.transform = `translate(${-y * Math.sin(a)}px,${y * Math.cos(a)}px) rotate(${TILT + (sway - TILT) * s}deg)`;
    const size = TILE * (1 + 1.45 * s), body = size * 117 / 128, ring = 27 * clamp(s), edge = 15 * clamp(s), r = size * 31 / 128;
    const box = (el, grow, color) => Object.assign(el.style, {left: `${-body / 2 - grow}px`, top: `${-body / 2 - grow}px`,
      width: `${body + 2 * grow}px`, height: `${body + 2 * grow}px`, borderRadius: `${r + grow}px`, background: color});
    box($('#edge'), ring + edge, '#030303');
    box($('#ring'), ring, page.steps[active].accent);
    const img = $('#hero img');
    img.src = heroes[active];
    Object.assign(img.style, {left: `${-size / 2}px`, top: `${-size / 2}px`, width: `${size}px`, height: `${size}px`});
    // Der Text rollt weiter, während die nächste Taste aufspringt.
    const prev = (active - 1 + n) % n, roll = ease((v + 0.45) / 0.17);
    rows.forEach((row, i) => {
      const pos = i === active ? 1 - roll : i === prev ? -roll : null;
      row.style.visibility = pos === null || Math.abs(pos) >= 1 ? 'hidden' : 'visible';
      if (pos !== null) row.style.transform = `translateY(${pos * 104}px)`;
    });
    // Der Farbschein blendet mit dem Text zur Farbe des nächsten Motivs über.
    $('.glow').style.setProperty('--glow', mix(page.steps[prev].glow, page.steps[active].glow, clamp((v + 0.5) / 0.3)));
    $('#pill').style.width = `${widths[prev] + (widths[active] - widths[prev]) * roll}px`;
  };
}

async function build(browser, slug) {
  const page = pages[slug];
  if (!page) throw new Error(`Unbekannte Seite: ${slug}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'link-preview-'));
  const tab = await browser.newPage({viewport: {width: W, height: H}});
  try {
    await tab.evaluate(scene, {
      page, W, H,
      heroes: page.steps.map(({icon, color}) => tile(icon, color)),
      wall: page.wall.map((column) => column.map((key) => tile(key))),
      logo: logo(),
    });
    await tab.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].filter((img) => img.src).map((img) => img.decode()));
    });
    const total = page.steps.length * FRAMES_PER_STEP;
    for (let i = 0; i < total; i++) {
      await tab.evaluate(async (t) => { window.draw(t); await document.querySelector('#hero img').decode(); }, i / FRAMES_PER_STEP);
      await tab.screenshot({path: path.join(tmp, `${String(i).padStart(4, '0')}.png`)});
    }
    fs.mkdirSync(output, {recursive: true});
    fs.copyFileSync(path.join(tmp, '0000.png'), path.join(output, `${slug}.png`));
    // Jeder Farbabschnitt bekommt eine eigene Palette, sonst zeigen die Verläufe Stufen.
    const cuts = [0, ...page.steps.map((_, i) => Math.round((i + 0.65) * FRAMES_PER_STEP)), total];
    const parts = cuts.slice(1).map((end, i) => `[s${i}]trim=start_frame=${cuts[i]}:end_frame=${end},setpts=PTS-STARTPTS,split[f${i}][c${i}];`
      + `[c${i}]palettegen=max_colors=${COLOR_COUNT}:stats_mode=full[p${i}];[f${i}][p${i}]paletteuse=dither=${DITHER}:diff_mode=rectangle[o${i}]`);
    const labels = (name) => parts.map((_, i) => `[${name}${i}]`).join('');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', `100/${DELAY_CS}`, '-i', path.join(tmp, '%04d.png'),
      '-filter_complex', `scale=${GIF_WIDTH}:-1:flags=lanczos,split=${parts.length}${labels('s')};${parts.join(';')};${labels('o')}concat=n=${parts.length}:v=1:a=0`,
      '-loop', '0', path.join(output, `${slug}.gif`)]);
    for (const type of ['png', 'gif']) console.log(`${slug}.${type}: ${fs.statSync(path.join(output, `${slug}.${type}`)).size} Bytes`);
  } finally {
    await tab.close();
    fs.rmSync(tmp, {recursive: true, force: true});
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const slug of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(pages)) await build(browser, slug);
  } finally {
    await browser.close();
  }
})();

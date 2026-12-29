// Emoji-Pack „mono“: 362 Motive in Schwarz, Weiß und Grau mit wenigen Signalfarben.
//
//   node tools/build_mono_emojis.cjs                     PNGs und Manifeste aus den SVG-Quellen
//   node tools/build_mono_emojis.cjs --icons <Ordner>    SVG-Quellen vorher neu zusammensetzen
//
// <Ordner> ist das entpackte npm-Paket @phosphor-icons/core (MIT), genauer dessen
// Unterordner "assets". Namen, Suchbegriffe, Farben und Bereiche stehen in
// tools/mono_emojis.json. Benötigt die installierten Dashboard-Abhängigkeiten.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('../dashboard/node_modules/sharp');

const root = path.resolve(__dirname, '..');
const pack = path.join(root, 'bot/assets/emojis/cloudtix/mono');
const publicRoot = path.join(root, 'dashboard/public/emojis/cloudtix');
const {sections} = JSON.parse(fs.readFileSync(path.join(__dirname, 'mono_emojis.json'), 'utf8'));
const COLORS = {
  r: ['#ff7b7b', '#ea2f3d'], g: ['#6cf09c', '#17b257'], y: ['#ffe071', '#f5a50c'],
  o: ['#ffb36b', '#f2661c'], p: ['#ff9be6', '#d63be0'], b: ['#8cc4ff', '#2f7ff0'],
  k: ['#4a4d53', '#2c2e32'],
};
const SILVER = ['#fff', '#9b9fa6'], PLATE = ['#fff', '#c3c7ce'];
const BOLD = new Set(['plus', 'minus', 'check', 'x', 'arrow-right', 'arrow-up', 'arrow-counter-clockwise',
  'code', 'link', 'magnifying-glass', 'prohibit', 'sign-out']);

function compose({icon, color}, assets) {
  const read = (name, weight) => fs.readFileSync(path.join(assets, weight, `${name}-${weight}.svg`), 'utf8')
    .match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1];
  const [base, badge] = icon.split('+');
  const gradient = (id, [from, to], units = '') =>
    `<linearGradient id="${id}" ${units || 'x1="0" y1="0" x2="0" y2="1"'}><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
  const ink = ['r', 'g', 'p', 'b'].includes(color) ? '#fff' : '#111214';
  const mark = () => {
    if (badge === 'info!') return `<circle cx="93" cy="82.9" r="3.8" fill="${ink}"/><path d="M93 90.3V103.8" stroke="${ink}" stroke-width="6.6" stroke-linecap="round"/>`;
    if (badge === 'warn!') return `<circle cx="93" cy="103.1" r="3.8" fill="${ink}"/><path d="M93 82.2V95.7" stroke="${ink}" stroke-width="6.6" stroke-linecap="round"/>`;
    if (badge.startsWith('lock-simple')) {
      const shackle = badge === 'lock-simple' ? 'M85 92v-6a8 8 0 0 1 16 0v6' : 'M85 92v-9a8 8 0 0 1 15-3.5';
      return `<rect x="80" y="91" width="26" height="17" rx="4" fill="${ink}"/><path d="${shackle}" fill="none" stroke="${ink}" stroke-width="4.6" stroke-linecap="round"/>`;
    }
    return `<g transform="translate(93 93) scale(${33 / 256}) translate(-128 -128)" fill="${ink}">${read(badge, BOLD.has(badge) ? 'bold' : 'fill')}</g>`;
  };
  const [size, at] = badge ? [78, 54] : [80, 64];
  let art = `<g transform="translate(${at} ${at}) scale(${size / 256}) translate(-128 -128)" fill="url(#symbol)">${read(base.replace('*', ''), base === 'link' || base.endsWith('*') ? 'bold' : 'fill')}</g>`;
  if (badge) art = `<g mask="url(#cut)">${art}</g><circle cx="93" cy="93" r="23.5" fill="url(#plate)"/>${mark()}`;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs>'
    + gradient('symbol', color && !badge ? COLORS[color] : SILVER, 'gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="216"')
    + gradient('rim', ['#a9adb4', '#3a3c40'])
    + '<linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3b3d41"/><stop offset=".5" stop-color="#1b1c1e"/><stop offset="1" stop-color="#0c0c0d"/></linearGradient>'
    + (badge ? gradient('plate', color ? COLORS[color] : PLATE)
      + '<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128"><rect width="128" height="128" fill="#fff"/><circle cx="93" cy="93" r="28.5" fill="#000"/></mask>' : '')
    + `</defs><rect x="5.5" y="5.5" width="117" height="117" rx="31" fill="url(#tile)" stroke="url(#rim)" stroke-width="3"/>${art}</svg>\n`;
}

async function main() {
  const flag = process.argv.indexOf('--icons');
  const assets = flag > 0 ? path.resolve(process.argv[flag + 1]) : null;
  fs.mkdirSync(path.join(pack, 'sources'), {recursive: true});
  fs.mkdirSync(path.join(publicRoot, 'mono'), {recursive: true});
  const entries = [];
  for (const section of sections) for (const motif of section.emojis) {
    const source = path.join(pack, 'sources', `${motif.key}.svg`);
    if (assets) fs.writeFileSync(source, compose(motif, assets));
    // Kleine Dateien: Das Pack reist im Infynix-Startpaket mit.
    const data = await sharp(fs.readFileSync(source), {density: 288}).resize(128, 128)
      .png({palette: true, quality: 100, colours: 256, effort: 10, dither: 0.6}).toBuffer();
    const sha256 = crypto.createHash('sha256').update(data).digest('hex');
    const file = `mono/${motif.key}.png`;
    fs.writeFileSync(path.join(pack, `${motif.key}.png`), data);
    fs.writeFileSync(path.join(publicRoot, file), data);
    entries.push({
      key: `mono_${motif.key}`,
      // Discord erlaubt höchstens 32 Zeichen.
      name: `ct_mono_${motif.key.slice(0, 17)}_${sha256.slice(0, 6)}`,
      label: motif.label, label_en: motif.label_en, category: section.name, category_en: section.name_en,
      fallback: motif.fallback, constants: [], replaces_keys: [],
      keywords: [...new Set([motif.label, motif.label_en, ...motif.keywords])],
      file, source_file: `mono/sources/${motif.key}.svg`, equivalent_sources: [], source_url: '',
      animated: false, width: 128, height: 128, bytes: data.length, sha256,
      provider: 'CloudTIX Mono', style: 'gray', background: 'gray', visual_style: 'mono-signal',
      dashboard_visible: true, manual_only: true,
    });
  }
  const write = (target, value) => fs.writeFileSync(target, JSON.stringify(value, null, 2) + '\n');
  write(path.join(pack, 'emojis.json'), {
    schema_version: 1, brand: 'CloudTIX', provider: 'CloudTIX Mono',
    source: 'Phosphor Icons 2.1.1 (MIT) on CloudTIX tiles with own badges and signal colors', emojis: entries,
  });
  // Öffentliche Vorschau: nur die Einträge dieses Packs austauschen.
  const catalogPath = path.join(publicRoot, 'emojis.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  catalog.emojis = [...entries, ...catalog.emojis.filter((entry) => entry.provider !== 'CloudTIX Mono')];
  catalog.provider = [...new Set(catalog.emojis.map((entry) => entry.provider))].join(' + ');
  write(catalogPath, catalog);
  console.log(`${entries.length} Emojis, ${entries.reduce((sum, entry) => sum + entry.bytes, 0)} Bytes`);
}

main();

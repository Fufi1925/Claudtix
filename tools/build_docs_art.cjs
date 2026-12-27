#!/usr/bin/env node
/**
 * Animierte SVG-Banner und Ablaufgrafiken der Dokumentation.
 *
 *   node tools/build_docs_art.cjs
 *
 * Schwarz, Grau und Weiß wie die CloudTIX-Banner. Alle Bewegungen laufen über
 * CSS und stehen bei `prefers-reduced-motion` still; ohne Animation bleibt
 * jede Grafik vollständig lesbar. Symbole: Lucide (ISC) aus dem Dashboard.
 */
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, ".."), out = path.join(root, "docs/assets");
const icons = path.join(root, "dashboard/node_modules/lucide-react/dist/esm/icons");
const esc = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const CLOUD = "M24 62a18 18 0 0 1 3-35.7A27 27 0 0 1 78 20a22 22 0 0 1 28 21 11 11 0 0 1-2 21z";
const FONT = "font-family:Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

function icon(name, x, y, size, color = "#fff", cls = "") {
  const source = fs.readFileSync(path.join(icons, name + ".mjs"), "utf8");
  const alias = source.match(/export \{[^}]*\} from '\.\/([a-z0-9-]+)\.mjs'/);
  if (alias) return icon(alias[1], x, y, size, color, cls);
  const data = source.match(/const __iconData = (\{[\s\S]*?\n\});/);
  if (!data) throw new Error("Lucide-Symbol nicht lesbar: " + name);
  const body = new Function("return " + data[1])().node.map(([tag, attributes]) =>
    `<${tag} ${Object.entries(attributes).filter(([key]) => key !== "key").map(([key, value]) => `${key}="${value}"`).join(" ")}/>`).join("");
  return `<g transform="translate(${x} ${y}) scale(${size / 24})"><g class="${cls}" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</g></g>`;
}
const still = "@media (prefers-reduced-motion:reduce){*{animation:none!important}}";
function svg(width, height, title, style, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>text{${FONT}}${style}${still}</style>${body}</svg>\n`;
}

function banner(file, title, subtitle, symbol, large = false) {
  const width = 1200, height = large ? 380 : 230, seed = [...file].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const clouds = Array.from({ length: large ? 11 : 7 }, (_, i) => {
    const n = (seed * 7 + i * 53) % 97, scale = .45 + (n % 7) * .13, y = 8 + ((n * 13 + i * 37) % (height - 90));
    const duration = 46 + (n % 5) * 11, delay = -((i * 137 + n * 3) % 1000) / 1000 * duration;
    return `<g class="drift" style="animation-duration:${duration}s;animation-delay:${delay.toFixed(1)}s"><path transform="translate(0 ${y}) scale(${scale.toFixed(2)})" d="${CLOUD}" fill="#fff" opacity="${(.05 + (n % 5) * .022).toFixed(3)}"/></g>`;
  }).join("");
  const cx = large ? 1000 : 1060, cy = height / 2, r = large ? 92 : 62;
  const style = `.drift{animation:drift linear infinite}@keyframes drift{from{transform:translateX(-170px)}to{transform:translateX(${width + 60}px)}}` +
    `.ring{transform-origin:${cx}px ${cy}px;animation:turn 40s linear infinite}@keyframes turn{to{transform:rotate(360deg)}}` +
    `.float{animation:float 6s ease-in-out infinite}@keyframes float{50%{transform:translateY(-7px)}}` +
    `.line{animation:grow 5s ease-in-out infinite;transform-origin:64px 0}@keyframes grow{50%{transform:scaleX(1.7)}}`;
  const ty = large ? 178 : cy + 4;
  const body = `<defs><radialGradient id="g" cx="78%" cy="45%" r="75%"><stop offset="0" stop-color="#2b2b2e"/><stop offset=".55" stop-color="#121214"/><stop offset="1" stop-color="#060607"/></radialGradient><clipPath id="c"><rect width="${width}" height="${height}" rx="22"/></clipPath></defs>` +
    `<g clip-path="url(#c)"><rect width="${width}" height="${height}" fill="url(#g)"/>${clouds}` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#0c0c0e" stroke="#4a4a4f"/><circle class="ring" cx="${cx}" cy="${cy}" r="${r + 14}" fill="none" stroke="#6b6b70" stroke-dasharray="3 9"/>` +
    (large ? `<g class="float"><path transform="translate(${cx - 78} ${cy - 50}) scale(1.24)" d="${CLOUD}" fill="#fff"/></g>` : `<g class="float">${icon(symbol, cx - 28, cy - 28, 56)}</g>`) +
    `<path transform="translate(64 ${large ? 62 : 36}) scale(.34)" d="${CLOUD}" fill="#fff"/><text x="112" y="${large ? 81 : 54}" fill="#c9c9ce" font-size="17" font-weight="600" letter-spacing=".4">CloudTIX</text>` +
    `<text x="62" y="${ty + (large ? 10 : 12)}" fill="#fff" font-size="${large ? 88 : 52}" font-weight="750" letter-spacing="-1.6">${esc(title)}</text>` +
    `<text x="64" y="${ty + (large ? 62 : 50)}" fill="#b4b4ba" font-size="${large ? 25 : 21}">${esc(subtitle)}</text>` +
    `<rect class="line" x="64" y="${ty + (large ? 96 : 72)}" width="86" height="4" rx="2" fill="#fff"/></g>` +
    `<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="22" fill="none" stroke="#2f2f33"/>`;
  fs.writeFileSync(path.join(out, "banner", file + ".svg"), svg(width, height, `${title} – ${subtitle}`, style, body));
}

/** Schritte in einer oder mehreren Reihen; ein Lichtpunkt zeigt die Richtung. */
function flow(file, title, rows) {
  const width = 1200, rowHeight = 168, top = 74, height = top + rows.length * rowHeight + 6;
  let body = `<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="22" fill="#0b0b0d" stroke="#2f2f33"/><text x="40" y="46" fill="#fff" font-size="22" font-weight="650">${esc(title)}</text>`;
  let step = 0;
  rows.forEach((row, line) => {
    // Beginnt eine Reihe mit "-", stehen ihre Karten ohne Pfeile nebeneinander.
    const linked = row[0] !== "-";
    if (!linked) row = row.slice(1);
    const gap = 56, box = (width - 80 - gap * (row.length - 1)) / row.length, y = top + line * rowHeight;
    row.forEach(([symbol, name, ...details], i) => {
      const x = 40 + i * (box + gap);
      if (i && linked) {
        const from = x - gap + 6, length = gap - 12, cy = y + 66;
        body += `<path class="dash" d="M${from} ${cy}h${length - 6}" stroke="#6f6f75" stroke-width="2" stroke-dasharray="5 5"/><path d="M${from + length - 8} ${cy - 5}l7 5-7 5" fill="none" stroke="#b9b9be" stroke-width="2"/><circle class="dot" cx="${from}" cy="${cy}" r="4.5" fill="#fff" style="--w:${length - 6}px;animation-delay:${(step * .45).toFixed(2)}s"/>`;
      }
      body += `<rect class="card" x="${x}" y="${y}" width="${box}" height="132" rx="16" fill="#17171a" stroke="#38383d" style="animation-delay:${(step * .45).toFixed(2)}s"/>` + icon(symbol, x + 18, y + 18, 26) +
        `<text x="${x + 54}" y="${y + 37}" fill="#fff" font-size="17" font-weight="650">${esc(name)}</text>` +
        details.map((text, n) => `<text x="${x + 18}" y="${y + 72 + n * 22}" fill="#b4b4ba" font-size="14.5">${esc(text)}</text>`).join("");
      step++;
    });
  });
  const style = `.dash{animation:dash 1s linear infinite}@keyframes dash{to{stroke-dashoffset:-10}}.dot{animation:move 2.4s ease-in-out infinite}@keyframes move{0%{transform:translateX(0);opacity:0}20%{opacity:1}80%{opacity:1}100%{transform:translateX(var(--w));opacity:0}}.card{animation:glow ${(step * .45 + 2).toFixed(1)}s ease-in-out infinite}@keyframes glow{0%,30%,100%{stroke:#38383d}12%{stroke:#d8d8dc}}`;
  fs.writeFileSync(path.join(out, "grafik", file + ".svg"), svg(width, height, title, style, body));
}

const { banners, flows, hero } = require("./docs_art.json");
fs.mkdirSync(path.join(out, "banner"), { recursive: true }); fs.mkdirSync(path.join(out, "grafik"), { recursive: true });
banner("cloudtix", ...hero, "cloud", true);
for (const [file, ...rest] of banners) banner(file, ...rest);
for (const [file, title, ...rows] of flows) flow(file, title, rows);
console.log(`${banners.length + 1} Banner, ${flows.length} Grafiken`);

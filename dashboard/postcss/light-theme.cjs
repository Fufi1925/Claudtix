/**
 * Compile explicit light variants for legacy CSS and Tailwind utilities.
 * Colours are assigned to surface/ink/line/status roles from a curated palette;
 * no pixels, images, user-selected colours or runtime DOM are filtered.
 */
const values = require("postcss-value-parser");
const selectors = require("postcss-selector-parser");

const INK = "#182338";
const LINE = "#d8e0eb";
const STATUS = [
  ["#b42335", "#fff1f3", "#fecdd3"], // red
  ["#9a4c0f", "#fff7ed", "#fed7aa"], // orange
  ["#8a610b", "#fffbea", "#f5df9c"], // yellow
  ["#157347", "#ecfdf3", "#b9e8cc"], // green
  ["#0e6479", "#ecfeff", "#a5dbe5"], // cyan
  ["#2858a5", "#eff6ff", "#bed4f4"], // blue
  ["#6b43a5", "#f5f0ff", "#d8c8f0"], // violet
];

function parse(text) {
  const named = { white: "#ffffff", black: "#000000" };
  text = named[text.toLowerCase()] || text;
  const hex = /^#([\da-f]{3,8})$/i.exec(text);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  const variableAlpha = /^rgba?\(([\d.%\s]+)\s*\/\s*(var\(.+\))\)$/i.exec(text);
  if (variableAlpha) {
    const channels = variableAlpha[1].trim().split(/\s+/);
    if (channels.length === 3 && channels.every(v => /^\d*\.?\d+%?$/.test(v)))
      return [...channels.map(v => parseFloat(v) * (v.endsWith("%") ? 2.55 : 1)), variableAlpha[2]];
  }
  const rgb = /^rgba?\(([^()]+)\)$/i.exec(text);
  if (!rgb) return null;
  const parts = rgb[1].trim().split(/[\s,/]+/);
  if (parts.length < 3 || parts.length > 4 || parts.some(v => !/^\d*\.?\d+%?$/.test(v))) return null;
  return parts.map((v, i) => parseFloat(v) * (v.endsWith("%") ? (i === 3 ? .01 : 2.55) : 1)).concat(parts.length === 3 ? [1] : []);
}

function propertiesRole(prop) {
  if (/mask|filter|animation|transition|content|url/i.test(prop)) return null;
  if (prop.startsWith("--")) {
    if (/rgb$|opacity|position|size|width|height|offset|angle|pointer|progress/i.test(prop)) return null;
    if (/^--tw-gradient-(from|to|via)$/.test(prop)) return "surface";
    if (/border|line/.test(prop)) return "line";
    if (/shadow|glow/.test(prop)) return "shadow";
    if (/background|surface|card|field|panel|hover|page|black|\bbg\b/.test(prop)) return "surface";
    if (/color|foreground|accent|primary|text|white|gray|muted|green|blue|amber|red|success|warning|danger/.test(prop)) return "ink";
    return null;
  }
  if (/shadow/.test(prop)) return "shadow";
  if (/background/.test(prop)) return "surface";
  if (/border|outline|decoration/.test(prop)) return "line";
  if (/^(color|fill|stroke|caret-color|accent-color|stop-color)$/.test(prop)) return "ink";
  return null;
}

function hue(rgb) {
  const [r, g, b] = rgb.map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  return ((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
}

function lightColour(rgba, role, context) {
  const [r, g, b, alpha] = rgba;
  const opacityValue = typeof alpha === "number" ? alpha : 1;
  if (opacityValue === 0) return "transparent";
  const high = Math.max(r, g, b), low = Math.min(r, g, b);
  const neutral = high - low < 36;
  const brightness = .2126 * r + .7152 * g + .0722 * b;
  if (role === "shadow") return `rgb(24 35 56 / ${Math.min(opacityValue, .09).toFixed(3)})`;
  if (role === "surface" && context.scrim) return `rgb(24 35 56 / ${Math.min(opacityValue, .38).toFixed(3)})`;
  let colour;
  if (neutral) {
    if (role === "ink") colour = context.action ? "#ffffff" : brightness > 205 ? INK : brightness > 160 ? "#394861" : brightness > 120 ? "#52627a" : brightness > 80 ? "#607087" : "#1e293b";
    else if (role === "line") colour = LINE;
    else colour = context.action ? INK : alpha < .3 ? INK : brightness < 13 ? "#f5f7fb" : brightness < 29 ? "#ffffff" : brightness < 56 ? "#eef2f7" : brightness < 101 ? "#e2e8f0" : brightness < 201 ? "#dbe3ee" : "#f0f3f8";
  } else {
    const h = hue([r, g, b]);
    const palette = STATUS[h < 15 || h >= 340 ? 0 : h < 45 ? 1 : h < 75 ? 2 : h < 165 ? 3 : h < 200 ? 4 : h < 260 ? 5 : 6];
    // Low-opacity status surfaces use the strong hue at their original opacity.
    colour = palette[role === "ink" || role === "surface" && alpha < .5 ? 0 : role === "line" ? 2 : 1];
  }
  if (alpha === 1) return colour;
  const [nr, ng, nb] = parse(colour);
  const opacity = typeof alpha === "string" ? alpha : (role === "ink" ? Math.max(alpha, .65) : role === "line" ? Math.max(alpha, .16) : alpha).toFixed(3);
  return `rgb(${nr} ${ng} ${nb} / ${opacity})`;
}

function convert(value, role, context) {
  const parsed = values(value);
  parsed.walk(node => {
    if (node.type === "function" && /^(var|url|env|light-dark)$/i.test(node.value)) return false;
    const colour = parse(values.stringify(node));
    if (colour) {
      node.type = "word";
      node.value = lightColour(colour, role, context);
      delete node.nodes;
      return false;
    }
  });
  return parsed.toString();
}

function lightSelector(selector) {
  const gate = 'html[data-theme="light"]';
  const fixed = ':not(:where([data-theme-fixed], [data-theme-fixed] *))';
  const tree = selectors().astSync(selector);
  return tree.nodes.map(part => {
    const text = part.toString().trim();
    // A root rule must target the themed root itself, not a descendant html.
    if (/^:root(?=\b|\[|$)/.test(text)) return text.replace(/^:root/, `:root:where([data-theme="light"])`);
    if (/^html(?=\b|\[|[.:#\s]|$)/.test(text)) return text.replace(/^html/, 'html:where([data-theme="light"])');
    const copy = part.clone();
    // Insert before pseudo-elements; ::before:not(...) is not a valid selector.
    const pseudo = copy.nodes.findIndex(n => n.type === "pseudo" && n.value.startsWith("::"));
    if (pseudo >= 0) copy.insertBefore(copy.nodes[pseudo], selectors().astSync(fixed).first.first);
    else copy.append(selectors().astSync(fixed).first.first);
    return `:where(${gate}) ${copy.toString().trim()}`;
  }).join(",\n");
}

module.exports = () => ({
  postcssPlugin: "cloudtix-light-theme",
  OnceExit(root, { result }) {
    const file = root.source?.input.file || "";
    // Tell webpack that every transformed stylesheet depends on this palette
    // compiler too, so a palette update cannot reuse old dark-only CSS.
    result.messages.push({ type: "dependency", plugin: "cloudtix-light-theme", file: __filename, parent: file });
    // The isolated monochrome workspace has a fixed palette, like the Cloudy artwork.
    if (/theme-palette\.css$|cloudy-motion\.css$|monochrome-(?:workspace|studio)\.css$/.test(file)) return;
    const rules = [];
    root.walkRules(rule => rules.push(rule));
    for (const rule of rules) {
      if (/data-theme|view-transition|data-theme-fixed/.test(rule.selector)) continue;
      let parent = rule.parent;
      let keyframes = false;
      while (parent) { if (parent.type === "atrule" && /keyframes/i.test(parent.name)) keyframes = true; parent = parent.parent; }
      if (keyframes) continue;
      if (/homepage-cloudy\.module\.css$/.test(file) && !/tooltip|bubble|speech|message|caption/i.test(rule.selector)) continue;
      // Cloudy's vector, particles and clothing are artwork, not page surfaces.
      if (/cloudy\.css$/.test(file) && !/cloudy-(speech|menu|companion|wardrobe|hat-grid|hat-preview|choice|flip|chat|prompt|input|dialog|action|setting|help|close|toast|tour|guide|bubble|badge|reply|consent|status|context|preview|typing|command|message|feedback|option|toggle|field|suggestion|send|form|tip|recommendation|secondary|primary|replay|spinner)/.test(rule.selector)) continue;
      const background = rule.nodes.find(n => n.type === "decl" && /^(background|background-color)$/.test(n.prop));
      const foreground = rule.nodes.find(n => n.type === "decl" && n.prop === "color");
      const bg = background && parse(background.value), fg = foreground && parse(foreground.value);
      const context = {
        action: !!(fg && Math.max(...fg.slice(0, 3)) < 80 && (bg && Math.min(...bg.slice(0, 3)) > 200 || /var\(--[\w-]*(?:accent|green|blue|amber)/.test(background?.value || ""))),
        scrim: rule.selector.includes("bg-black\\/") || /scrim|(?:modal|menu|dialog|nav)[\w-]*(?:overlay|backdrop)|overlay[\w-]*(?:modal|dialog)/i.test(rule.selector),
        textClip: rule.nodes.some(n => n.type === "decl" && /background-clip$/.test(n.prop) && n.value === "text"),
      };
      const clone = rule.clone({ nodes: [] });
      for (const declaration of rule.nodes) {
        if (declaration.type !== "decl") continue;
        let changed = declaration.value;
        if (declaration.prop === "color-scheme" && changed === "dark") changed = "light";
        else if (declaration.prop === "scrollbar-color") changed = "#bac5d5 #f5f7fb";
        else {
          let role = propertiesRole(declaration.prop);
          if (!role) continue;
          if (role === "surface" && context.textClip) role = "ink";
          changed = convert(declaration.value, role, context);
        }
        if (changed !== declaration.value) clone.append(declaration.clone({ value: changed }));
      }
      if (!clone.nodes.length) continue;
      clone.selector = lightSelector(rule.selector);
      rule.after(clone);
    }
  },
});
module.exports.postcss = true;

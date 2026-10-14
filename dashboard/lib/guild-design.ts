import type { CSSProperties } from "react";

export type NameStyle = {
  font: "standard" | "bold" | "serif" | "monospace" | "script";
  effect: "solid" | "glow" | "gradient" | "neon" | "toon" | "pop";
  color: string | null;
  preview_font: PreviewFont;
  secondary_color: string;
};
export type PreviewFont = "standard" | "bangers" | "biorhyme" | "cherrybombone" | "chicle" | "museomoderno" | "pixelifysans" | "zillaslab" | "unbounded";
export const DESIGN_FONTS: { value: PreviewFont; label: string; family: string; weight: number }[] = [
  { value: "standard", label: "Standard", family: "var(--font-inter), sans-serif", weight: 650 },
  { value: "bangers", label: "Bangers", family: "CloudTIX Bangers, cursive", weight: 400 },
  { value: "biorhyme", label: "BioRhyme", family: "CloudTIX BioRhyme, serif", weight: 700 },
  { value: "cherrybombone", label: "Cherry Bomb", family: "CloudTIX Cherry Bomb, cursive", weight: 400 },
  { value: "chicle", label: "Chicle", family: "CloudTIX Chicle, cursive", weight: 400 },
  { value: "museomoderno", label: "Museo Moderno", family: "CloudTIX Museo Moderno, sans-serif", weight: 600 },
  { value: "pixelifysans", label: "Pixelify Sans", family: "CloudTIX Pixelify Sans, monospace", weight: 600 },
  { value: "zillaslab", label: "Zilla Slab", family: "CloudTIX Zilla Slab, serif", weight: 400 },
  { value: "unbounded", label: "Unbounded", family: "CloudTIX Unbounded, sans-serif", weight: 800 },
];
export const DEFAULT_NAME_STYLE: NameStyle = {
  font: "standard",
  effect: "solid",
  color: null,
  preview_font: "standard",
  secondary_color: "#FFFFFF",
};
/** Old saved profiles gain the new preview fields without becoming dirty. */
export function normalizeNameStyle(style?: Partial<NameStyle> | null): NameStyle {
  return {
    font: style?.font || DEFAULT_NAME_STYLE.font,
    effect: style?.effect || DEFAULT_NAME_STYLE.effect,
    color: style?.color ?? DEFAULT_NAME_STYLE.color,
    preview_font: DESIGN_FONTS.some(font => font.value === style?.preview_font) ? style!.preview_font! : "standard",
    secondary_color: /^#[0-9a-f]{6}$/i.test(style?.secondary_color || "") ? style!.secondary_color! : "#FFFFFF",
  };
}
export type DesignLogo = {
  id: string;
  name: string;
  url: string;
  category: string;
};
export type GuildDesign = {
  guild_id: string;
  premium: boolean;
  may_edit: boolean;
  guild_name: string;
  editable_nickname: string;
  bio: string;
  logo_id: string | null;
  logos: DesignLogo[];
  display_name_style: NameStyle;
  permissions: { ok: boolean; detail: string };
  deviates: { abweichung: boolean };
  limits: {
    nickname: number;
    bio: number;
    image_bytes: number;
    types: string[];
  };
  current: {
    name: string;
    nickname: string | null;
    avatar: string | null;
    guild_avatar: string | null;
    global_avatar: string | null;
    banner: string | null;
  };
};
export function renderProfileName(value: string, font: NameStyle["font"]) {
  if (font === "standard") return value;
  const offsets = {
    bold: [0x1d5d4, 0x1d5ee, 0x1d7ec],
    serif: [0x1d400, 0x1d41a, 0x1d7ce],
    monospace: [0x1d670, 0x1d68a, 0x1d7f6],
    script: [0x1d4d0, 0x1d4ea, null],
  }[font];
  return Array.from(value, (letter) => {
    const code = letter.codePointAt(0)!;
    if (code >= 65 && code <= 90)
      return String.fromCodePoint(offsets[0]! + code - 65);
    if (code >= 97 && code <= 122)
      return String.fromCodePoint(offsets[1]! + code - 97);
    if (offsets[2] !== null && code >= 48 && code <= 57)
      return String.fromCodePoint(offsets[2]! + code - 48);
    return letter;
  }).join("");
}
export function namePreviewStyle(style: NameStyle): CSSProperties {
  const color =
    style.color && /^#[0-9a-f]{6}$/i.test(style.color)
      ? style.color
      : "#F2F2F2";
  const font = DESIGN_FONTS.find(font => font.value === style.preview_font) || DESIGN_FONTS[0];
  const typography: CSSProperties = { fontFamily: font.family, fontWeight: font.weight };
  if (style.effect === "gradient")
    return {
      ...typography,
      backgroundImage: `linear-gradient(110deg, ${color}, ${/^#[0-9a-f]{6}$/i.test(style.secondary_color) ? style.secondary_color : "#FFFFFF"})`,
      backgroundClip: "text",
      WebkitBackgroundClip: "text",
      color: "transparent",
    };
  const effects: Record<NameStyle["effect"], CSSProperties> = {
    solid: {},
    gradient: {},
    glow: { textShadow: `0 0 8px ${color}88, 0 0 20px ${color}55` },
    neon: { color: "#FFFFFF", WebkitTextStroke: `1px ${color}`, textShadow: `0 0 3px ${color}, 0 0 9px ${color}, 0 0 24px ${color}AA` },
    toon: { WebkitTextStroke: "1px #090909", textShadow: `2px 2px 0 #090909, -1px -1px 0 #090909, 3px 3px 0 ${color}77` },
    pop: { textShadow: `1px 1px 0 #090909, 2px 2px 0 ${color}99, 3px 3px 0 ${color}77, 4px 4px 0 #090909` },
  };
  return { ...typography, color, textShadow: "none", ...effects[style.effect] };
}

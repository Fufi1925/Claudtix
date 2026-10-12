import type { CSSProperties } from "react";

export type NameStyle = {
  font: "standard" | "bold" | "serif" | "monospace" | "script";
  effect: "solid" | "glow" | "gradient";
  color: string | null;
};
export const DEFAULT_NAME_STYLE: NameStyle = {
  font: "standard",
  effect: "solid",
  color: null,
};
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
  if (style.effect === "gradient")
    return {
      backgroundImage: `linear-gradient(110deg, ${color}, #ffffff)`,
      backgroundClip: "text",
      WebkitBackgroundClip: "text",
      color: "transparent",
    };
  return {
    color,
    textShadow:
      style.effect === "glow"
        ? `0 0 8px ${color}88, 0 0 20px ${color}55`
        : "none",
  };
}

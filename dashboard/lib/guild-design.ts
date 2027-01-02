import type { CSSProperties } from "react";
import type { Copy } from "@/lib/community-events";

/** Discord's own display name styles. Keys and numbers belong to bot/utils/name_style.py. */
export type NameStyle = Readonly<{ font: string; effect: string; colors: readonly string[] }>;
export type SyncState = "ok" | "differs" | "unknown";
export type DesignField = "nickname" | "name_style" | "avatar" | "banner" | "bio";
export const DESIGN_STEPS = ["name", "images", "bio"] as const;
export type DesignStep = (typeof DESIGN_STEPS)[number];

type FontFace = Readonly<{ family: string; weight: number; /** The preview uses a similar font, Discord shows the original. */ similar?: true }>;
/** Real files of Discord's fonts where their licence allows it, see public/fonts/design. */
const FACES: Readonly<Record<string, FontFace>> = {
  ggsans: { family: "var(--font-inter), system-ui, sans-serif", weight: 600, similar: true },
  tempo: { family: '"CloudTIX Tempo", serif', weight: 600 },
  sakura: { family: '"CloudTIX Sakura", cursive', weight: 400 },
  jellybean: { family: '"CloudTIX Jellybean", cursive', weight: 400 },
  modern: { family: '"CloudTIX Modern", sans-serif', weight: 600 },
  medieval: { family: '"CloudTIX Medieval", serif', weight: 600, similar: true },
  "8bit": { family: '"CloudTIX 8Bit", monospace', weight: 600 },
  vampyre: { family: '"CloudTIX Vampyre", serif', weight: 700 },
  monkeybars: { family: '"CloudTIX Monkey Bars", cursive', weight: 600 },
  mainframe: { family: '"CloudTIX Mainframe", sans-serif', weight: 700 },
  headbang: { family: '"CloudTIX Headbang", serif', weight: 400 },
  journal: { family: '"CloudTIX Journal", cursive', weight: 700 },
};
export const fontFace = (key: string): FontFace => FACES[key] ?? FACES.ggsans;

/** Five calm starting colours, so an effect with several never starts empty. */
const PALETTE = ["#62A8FF", "#F07CC0", "#F5C84B", "#3FD29A", "#A78BFA"] as const;

export type DesignData = Readonly<{
  guildId: string; guildName: string; premium: boolean; mayEdit: boolean;
  nickname: string; bio: string;
  logoId: string | null; logos: ReadonlyArray<Readonly<{ id: string; name: string; url: string }>>;
  /** Null while the bot runs a version without Discord's own styles. */
  styles: Readonly<{
    value: NameStyle | null; suggested: NameStyle | null;
    fonts: ReadonlyArray<Readonly<{ key: string; name: string; available: boolean }>>;
    effects: ReadonlyArray<Readonly<{ key: string; name: string; colors: number; available: boolean }>>;
  }> | null;
  unicodeName: boolean; nicknameProblem: string | null;
  sync: Readonly<Partial<Record<DesignField, SyncState>>>; checkedAt: number | null;
  setup: Readonly<{ step: DesignStep | null; done: boolean; configured: boolean }> | null;
  limits: Readonly<{ nickname: number; bio: number; imageBytes: number }>;
  live: Readonly<{ name: string; nickname: string | null; avatar: string | null; guildAvatar: string | null; globalAvatar: string | null; banner: string | null }>;
  /** Fields that differ from the bot's normal look. */
  own: ReadonlySet<DesignField>;
}>;

const text = (value: unknown): string => typeof value === "string" ? value : "";
const maybe = (value: unknown): string | null => text(value) || null;
const list = (value: unknown): any[] => Array.isArray(value) ? value : [];

export function readNameStyle(raw: any): NameStyle | null {
  return raw && typeof raw.font === "string" && typeof raw.effect === "string" && Array.isArray(raw.colors)
    ? { font: raw.font, effect: raw.effect, colors: raw.colors.filter((color: unknown): color is string => /^#[0-9a-f]{6}$/i.test(text(color))) } : null;
}

export function readDesign(raw: any): DesignData {
  const current = raw?.current ?? {}, styles = raw?.name_style, setup = raw?.setup;
  const own = new Set<DesignField>();
  if (current.nickname) own.add("nickname");
  if (current.guild_avatar) own.add("avatar");
  if (current.banner) own.add("banner");
  if (raw?.bio) own.add("bio");
  if (styles?.value) own.add("name_style");
  return {
    guildId: text(raw?.guild_id), guildName: text(raw?.guild_name), premium: raw?.premium === true, mayEdit: raw?.may_edit === true,
    nickname: text(raw?.editable_nickname ?? current.nickname), bio: text(raw?.bio),
    logoId: maybe(raw?.logo_id), logos: list(raw?.logos),
    styles: styles ? { value: readNameStyle(styles.value), suggested: readNameStyle(styles.suggested), fonts: list(styles.fonts), effects: list(styles.effects) } : null,
    unicodeName: raw?.unicode_name === true, nicknameProblem: raw?.permissions?.ok === false ? text(raw.permissions.detail) : null,
    sync: raw?.sync?.fields ?? {}, checkedAt: typeof raw?.sync?.checked_at === "number" ? raw.sync.checked_at : null,
    setup: setup ? { step: DESIGN_STEPS.includes(setup.step) ? setup.step : null, done: setup.done === true, configured: setup.configured === true } : null,
    limits: { nickname: raw?.limits?.nickname ?? 32, bio: raw?.limits?.bio ?? 190, imageBytes: raw?.limits?.image_bytes ?? 8 * 1024 * 1024 },
    live: { name: text(current.name) || "CloudTIX", nickname: maybe(current.nickname), avatar: maybe(current.avatar), guildAvatar: maybe(current.guild_avatar), globalAvatar: maybe(current.global_avatar), banner: maybe(current.banner) },
    own,
  };
}

/** The guided start appears once per server and never where something is set up already. */
export const needsSetup = (setup: { step: unknown; done: boolean; configured: boolean } | null): boolean =>
  Boolean(setup && !setup.done && (setup.step !== null || !setup.configured));

/** Undefined means untouched, null means "the bot's normal picture". */
export type ImageDraft = string | null | undefined;
export type DesignDraft = Readonly<{ nickname?: string; bio?: string; style?: NameStyle | null; avatar?: ImageDraft; banner?: ImageDraft; /** A picture of the CloudTIX collection. */ logo?: string }>;

const same = (a: NameStyle | null, b: NameStyle | null) => JSON.stringify(a) === JSON.stringify(b);
/** Keeps only what really differs from the saved design. */
export function editDesign(draft: DesignDraft, saved: DesignData, patch: DesignDraft): DesignDraft {
  const next: Record<string, unknown> = { ...draft, ...patch };
  // A picture is either uploaded or taken from the collection.
  if ("logo" in patch && patch.logo !== undefined) delete next.avatar;
  if ("avatar" in patch && patch.avatar !== undefined) delete next.logo;
  if (next.nickname === saved.nickname) delete next.nickname;
  if (next.bio === saved.bio) delete next.bio;
  if ("style" in next && same(next.style as NameStyle | null, saved.styles?.value ?? null)) delete next.style;
  if (next.logo === saved.logoId) delete next.logo;
  if (next.avatar === null && !saved.live.guildAvatar) delete next.avatar;
  if (next.banner === null && !saved.live.banner) delete next.banner;
  for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
  return next as DesignDraft;
}

/** Changes font, effect or colours and keeps the rest valid. */
export function restyle(style: NameStyle | null, patch: Partial<NameStyle>, effects: ReadonlyArray<{ key: string; colors: number }>): NameStyle | null {
  const next = { font: "ggsans", effect: "solid", colors: [] as readonly string[], ...style, ...patch };
  const needed = effects.find((effect) => effect.key === next.effect)?.colors ?? 1;
  const colors = Array.from({ length: needed }, (_, index) => next.colors[index] ?? (needed === 1 ? "#FFFFFF" : PALETTE[index % PALETTE.length]));
  // White gg sans without an effect is exactly how Discord shows every name.
  return next.font === "ggsans" && next.effect === "solid" && colors[0].toUpperCase() === "#FFFFFF" ? null : { font: next.font, effect: next.effect, colors };
}

const shade = (hex: string, amount: number) => `color-mix(in srgb, ${hex} ${100 - Math.abs(amount)}%, ${amount > 0 ? "#fff" : "#000"})`;
/** CSS close to what the Discord app draws. Only the preview uses it. */
export function namePreview(style: NameStyle | null): { style: CSSProperties; effect: string } {
  const face = fontFace(style?.font ?? "ggsans");
  const base: CSSProperties = { fontFamily: face.family, fontWeight: face.weight };
  if (!style) return { style: { ...base, color: "#F2F3F5" }, effect: "none" };
  const colors = style.colors.length ? style.colors : ["#FFFFFF"], first = colors[0];
  const clip = (image: string): CSSProperties => ({ ...base, backgroundImage: image, backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" });
  const drawn: Record<string, CSSProperties> = {
    solid: { ...base, color: first },
    gradient: clip(`linear-gradient(90deg, ${colors.join(", ")})`),
    neon: { ...base, color: "#fff", textShadow: `0 0 2px ${first}, 0 0 7px ${first}, 0 0 16px ${first}` },
    toon: { ...clip(`linear-gradient(180deg, ${shade(first, 45)} 15%, ${first} 60%, ${shade(first, -25)})`), filter: "drop-shadow(0 1px 0 #0009) drop-shadow(1px 0 0 #0009) drop-shadow(-1px 0 0 #0009)" },
    pop: { ...base, color: "#fff", textShadow: `1px 1px 0 ${first}, 2px 2px 0 ${first}` },
    gummy: clip(`linear-gradient(180deg, ${shade(first, 60)} 20%, ${first} 52%, ${shade(first, -18)} 56%, ${shade(first, 20)})`),
    prism: { ...clip(`linear-gradient(90deg, ${[...colors, colors[0]].join(", ")})`), backgroundSize: "200% 100%" },
  };
  return { style: drawn[style.effect] ?? drawn.solid, effect: style.effect };
}

export const count = (value: string) => Array.from(value).length;
export const limit = (value: string, most: number) => Array.from(value).slice(0, most).join("");

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
export const IMAGE_ACCEPT = IMAGE_TYPES.join(",");
export function imageProblem(file: { type: string; size: number }, most: number, t: Copy): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return t("Bitte wähle PNG, JPEG, GIF oder WebP.", "Choose PNG, JPEG, GIF or WebP.");
  if (!file.size) return t("Diese Datei ist leer.", "This file is empty.");
  return file.size > most ? t(`Das Bild darf höchstens ${Math.floor(most / 1048576)} MB groß sein.`, `The picture may be up to ${Math.floor(most / 1048576)} MB.`) : null;
}

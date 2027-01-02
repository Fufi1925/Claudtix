"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useId, useRef, useState } from "react";
import { Check, ImagePlus, Loader2, RotateCcw, Trash2, Upload } from "lucide-react";
import { DesignColorPicker } from "@/components/dashboard/design-color-picker";
import type { Copy } from "@/lib/community-events";
import { count, fontFace, IMAGE_ACCEPT, imageProblem, limit, restyle, type DesignData, type DesignDraft, type ImageDraft, type NameStyle } from "@/lib/guild-design";
import { StyledName } from "./design-stage";

export type DesignProps = Readonly<{ data: DesignData; draft: DesignDraft; name: string; style: NameStyle | null; busy: boolean; t: Copy; set: (patch: DesignDraft) => void }>;

const COLORS = ["#FFFFFF", "#62A8FF", "#3FD29A", "#F5C84B", "#FF8A5B", "#F07CC0", "#A78BFA"] as const;
const effectText = (key: string, t: Copy) => ({ solid: t("Einfarbig", "Solid"), gradient: t("Verlauf", "Gradient"), neon: "Neon", toon: "Toon", pop: "Pop", gummy: "Gummy", prism: "Prism" }[key] ?? key);

export function NameField({ data, draft, busy, t, set }: DesignProps) {
  const id = useId(), value = draft.nickname ?? data.nickname;
  return <div className="ct-look-field">
    <label htmlFor={id}>{t("Name auf diesem Server", "Name on this server")}</label>
    <div className="ct-look-input"><input id={id} value={value} disabled={busy || Boolean(data.nicknameProblem)} placeholder={data.live.name} autoComplete="off" translate="no" onChange={(event) => set({ nickname: limit(event.target.value, data.limits.nickname) })} /><span aria-live="polite">{count(value)}/{data.limits.nickname}</span></div>
    <p>{data.nicknameProblem ? t("CloudTIX fehlt das Recht „Nickname ändern“. Gib es der Bot-Rolle in den Servereinstellungen von Discord.", "CloudTIX lacks the “Change Nickname” permission. Give it to the bot role in Discord’s server settings.") : t("Leer heißt: der normale Name des Bots.", "Empty means the bot’s normal name.")}</p>
  </div>;
}

/** Discord's fonts, each drawn with the name it will carry. */
export function FontField({ data, name, style, busy, t, set }: DesignProps) {
  const group = useId();
  if (!data.styles) return null;
  const chosen = style?.font ?? "ggsans", effects = data.styles.effects;
  return <fieldset className="ct-look-field" disabled={busy}>
    <legend>{t("Schrift", "Font")}</legend>
    <div className="ct-look-fonts">{data.styles.fonts.map((font) => <label key={font.key} data-checked={chosen === font.key || undefined} data-locked={!font.available || undefined}>
      <input type="radio" name={group} checked={chosen === font.key} disabled={!font.available} onChange={() => set({ style: restyle(style, { font: font.key }, effects) })} />
      <span style={{ fontFamily: fontFace(font.key).family, fontWeight: fontFace(font.key).weight }} aria-hidden="true" translate="no">{name}</span><small translate="no">{font.name}</small><Check size={16} aria-hidden="true" /></label>)}</div>
    <p>{data.styles.fonts.some((font) => !font.available) ? t("Blasse Schriften hat Discord zuletzt abgelehnt. Morgen kannst du sie wieder versuchen.", "Discord refused the faded fonts recently. You can try them again tomorrow.")
      : chosen === "medieval" ? t("Medieval ist hier mit einer ähnlichen Schrift gezeichnet. Discord zeigt das Original.", "Medieval is drawn with a similar font here. Discord shows the original.")
        : t("Das sind die Schriften aus Discord selbst, keine Sonderzeichen.", "These are Discord’s own fonts, not special characters.")}</p>
  </fieldset>;
}

export function EffectField({ data, style, busy, t, set }: DesignProps) {
  const group = useId();
  if (!data.styles) return null;
  const effects = data.styles.effects, chosen = style?.effect ?? "solid", colors = style?.colors ?? ["#FFFFFF"];
  const paint = (index: number, color: string) => set({ style: restyle(style, { colors: colors.map((old, at) => at === index ? color : old) }, effects) });
  return <>
    <fieldset className="ct-look-field" disabled={busy}><legend>{t("Effekt", "Effect")}</legend>
      <div className="ct-look-effects">{effects.map((effect) => <label key={effect.key} data-checked={chosen === effect.key || undefined} data-locked={!effect.available || undefined}>
        <input type="radio" name={group} checked={chosen === effect.key} disabled={!effect.available} onChange={() => set({ style: restyle(style, { effect: effect.key }, effects) })} />
        <span data-theme-fixed="dark" aria-hidden="true"><StyledName name="Aa" style={{ font: style?.font ?? "ggsans", effect: effect.key, colors: restyle(style, { effect: effect.key }, effects)?.colors ?? ["#FFFFFF"] }} /></span><small>{effectText(effect.key, t)}</small></label>)}</div></fieldset>
    <div className="ct-look-field" role="group" aria-label={t("Farben", "Colours")}><b>{colors.length === 1 ? t("Farbe", "Colour") : t("Farben", "Colours")}</b>
      <div className="ct-look-colors">{colors.length === 1 && COLORS.map((color) => <button key={color} type="button" disabled={busy} style={{ background: color }} aria-label={color} aria-pressed={colors[0].toUpperCase() === color} onClick={() => paint(0, color)}><Check size={18} aria-hidden="true" /></button>)}
        {colors.map((color, index) => <DesignColorPicker key={index} label={colors.length === 1 ? t("Eigene Farbe", "Own colour") : t(`Farbe ${index + 1}`, `Colour ${index + 1}`)} value={color} allowNone={false} disabled={busy} onChange={(next) => paint(index, next || "#FFFFFF")} />)}</div></div>
  </>;
}

export function PictureField({ kind, title, text, data, draft, busy, t, set }: DesignProps & { kind: "avatar" | "banner"; title: string; text: string }) {
  const input = useRef<HTMLInputElement>(null), reader = useRef<FileReader | null>(null), latest = useRef(set);
  const [wrong, setWrong] = useState<string | null>(null), [reading, setReading] = useState(false), [over, setOver] = useState(false);
  latest.current = set;
  useEffect(() => () => reader.current?.abort(), []);
  const logo = kind === "avatar" && draft.logo ? data.logos.find((entry) => entry.id === draft.logo)?.url ?? null : null;
  const saved = kind === "avatar" ? data.live.guildAvatar : data.live.banner, mine: ImageDraft = logo ?? draft[kind];
  const shown = mine === undefined ? saved : mine;
  const take = (file: File | undefined) => {
    if (!file) return;
    const problem = imageProblem(file, data.limits.imageBytes, t);
    setWrong(problem);
    if (problem) return;
    reader.current?.abort();
    const next = new FileReader();
    reader.current = next; setReading(true);
    next.onload = () => { setReading(false); latest.current({ [kind]: String(next.result) }); };
    next.onerror = () => { setReading(false); setWrong(t("Das Bild ließ sich nicht lesen. Versuche ein anderes.", "The picture could not be read. Try another one.")); };
    next.readAsDataURL(file);
  };
  return <div className="ct-look-field" role="group" aria-label={title}>
    <b>{title}</b>
    <div className="ct-look-picture" data-kind={kind} data-over={over || undefined} onDragOver={(event) => { event.preventDefault(); if (!busy) setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); if (!busy) take(event.dataTransfer.files[0]); }}>
      <button type="button" disabled={busy} className="ct-look-drop" onClick={() => input.current?.click()} aria-label={shown ? t(`${title} austauschen`, `Replace: ${title}`) : t(`${title} wählen`, `Choose: ${title}`)}>
        {shown ? <img key={shown} src={shown} alt="" /> : reading ? <Loader2 size={24} className="animate-spin" aria-hidden="true" /> : <ImagePlus size={24} aria-hidden="true" />}</button>
      <input ref={input} type="file" accept={IMAGE_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => { take(event.target.files?.[0]); event.target.value = ""; }} />
      <div><p>{text}</p><div className="ct-look-actions">
        <button type="button" disabled={busy} onClick={() => input.current?.click()}><Upload size={17} aria-hidden="true" />{t("Bild wählen", "Choose picture")}</button>
        {mine !== undefined ? <button type="button" disabled={busy} onClick={() => set(kind === "avatar" ? { avatar: undefined, logo: undefined } : { banner: undefined })}><RotateCcw size={17} aria-hidden="true" />{t("Änderung verwerfen", "Discard change")}</button>
          : saved && <button type="button" disabled={busy} onClick={() => set({ [kind]: null })}><Trash2 size={17} aria-hidden="true" />{t("Entfernen", "Remove")}</button>}</div>
        {wrong ? <p className="ct-event-problem" role="alert">{wrong}</p> : mine === null && <p role="status">{t("Wird beim Speichern entfernt.", "Will be removed when you save.")}</p>}</div>
    </div>
  </div>;
}

/** Ready-made pictures by CloudTIX. */
export function LogoField({ data, draft, busy, t, set }: DesignProps) {
  const chosen = draft.avatar !== undefined ? null : draft.logo ?? data.logoId;
  return data.logos.length ? <div className="ct-look-field" role="group" aria-label={t("Logos von CloudTIX", "Logos by CloudTIX")}><b>{t("Oder ein Logo von CloudTIX", "Or a logo by CloudTIX")}</b>
    <div className="ct-look-logos">{data.logos.map((logo) => <button key={logo.id} type="button" disabled={busy} aria-pressed={chosen === logo.id} onClick={() => set({ logo: logo.id })}><img src={logo.url} alt="" /><span translate="no">{logo.name}</span></button>)}</div></div> : null;
}

export function BioField({ data, draft, busy, t, set }: DesignProps) {
  const id = useId(), value = draft.bio ?? data.bio;
  return <div className="ct-look-field"><label htmlFor={id}>{t("Über mich", "About me")}</label>
    <div className="ct-look-input"><textarea id={id} rows={4} value={value} disabled={busy} translate="no" placeholder={t("Zum Beispiel: Hilfe bekommst du im Kanal #support.", "For example: You can get help in #support.")} onChange={(event) => set({ bio: limit(event.target.value, data.limits.bio) })} /><span aria-live="polite">{count(value)}/{data.limits.bio}</span></div>
    <p>{t("Steht im Profil des Bots, nur auf diesem Server.", "Appears in the bot’s profile, on this server only.")}</p></div>;
}

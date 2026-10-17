"use client";

import { useRef } from "react";
import { ArrowDown, ArrowUp, Image, Link2, Plus, Trash2, Type, Minus, Copy } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { EmojiOnly } from "./emoji-field";
import { EmojiPicker, insertAtCursor, type BotEmoji } from "./emoji-picker";
import { DiscordEmoji } from "./discord-emoji";
import { dizzyControlTemplate } from "./sticky-templates";
import styles from "./sticky.module.css";

export type StickyBlock = { id?: string; type: "text" | "divider" | "image" | "buttons"; text?: string; url?: string; invisible?: boolean; buttons?: { label: string; url: string; emoji?: string }[] };
export type StickyPayload = { kind: "text" | "embed" | "v2"; content?: string; color?: string; allow_mentions?: boolean; blocks?: StickyBlock[]; embed?: { title?: string; description?: string; color?: string; author_name?: string; footer_text?: string; image?: string; thumbnail?: string; author_icon?: string; footer_icon?: string; timestamp?: boolean; fields?: { name: string; value: string; inline?: boolean }[] } };

export function initialPayload(kind: StickyPayload["kind"] = "text"): StickyPayload {
  return kind === "text" ? { kind, content: "", allow_mentions: false } : kind === "embed" ? { kind, content: "", embed: { title: "", description: "", color: "#000000", fields: [] }, allow_mentions: false } : { kind, color: "#000000", blocks: [{ id: "first", type: "text", text: "" }], allow_mentions: false };
}

function TextField({ label, value, onChange, limit, rows = 2, suggestions }: { label: string; value: string; onChange: (text: string) => void; limit: number; rows?: number; suggestions?: BotEmoji[] }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const { language } = useLanguage();
  function insert(raw: string) {
    const node = input.current;
    const next = insertAtCursor(node, value, raw);
    if (next.text.length <= limit) {
      onChange(next.text);
      requestAnimationFrame(() => { node?.focus(); node?.setSelectionRange(next.caret, next.caret); });
    }
  }
  return <div className={styles.editorField}><label><span>{label}</span><textarea ref={input} className={styles.field} value={value} onChange={e => onChange(e.target.value)} rows={rows} maxLength={limit} spellCheck={false} /></label><div className={styles.textTools}><EmojiPicker onPick={insert} label={language === "en" ? "Custom emojis" : "Custom-Emojis"} /><span>{value.length}/{limit}</span></div>{!!suggestions?.length && <div className={styles.suggestions}>{suggestions.map(emoji => <button type="button" key={emoji.key} onClick={() => insert(emoji.raw!)} title={emoji.name} aria-label={`${language === "en" ? "Insert emoji" : "Emoji einfügen"}: ${emoji.name}`}><DiscordEmoji value={emoji.raw!} /></button>)}</div>}</div>;
}

export function StickyMessageEditor({ value, onChange, suggestions, templateEmoji = "🎮" }: { value: StickyPayload; onChange: (payload: StickyPayload) => void; suggestions: BotEmoji[]; templateEmoji?: string }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  const embed = value.embed || {};
  const blocks = value.blocks || [];
  const editEmbed = (patch: Partial<NonNullable<StickyPayload["embed"]>>) => onChange({ ...value, embed: { ...embed, ...patch } });
  const editBlock = (index: number, patch: Partial<StickyBlock>) => onChange({ ...value, blocks: blocks.map((b, i) => i === index ? { ...b, ...patch } : b) });
  function move(index: number, delta: number) { const next = [...blocks]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; onChange({ ...value, blocks: next }); }
  function add(type: StickyBlock["type"]) { if (blocks.length >= 12) return; onChange({ ...value, blocks: [...blocks, { id: crypto.randomUUID(), type, ...(type === "text" ? { text: "" } : type === "image" ? { url: "" } : type === "buttons" ? { buttons: [{ label: "", url: "", emoji: "" }] } : {}) }] }); }
  const colour = value.kind === "embed" ? embed.color || "#000000" : value.color || "#000000";
  function applyDizzyTemplate() {
    const hasDraft = !!(value.content?.trim() || value.embed?.title || value.embed?.description || value.embed?.image || value.embed?.thumbnail || value.embed?.fields?.length || value.blocks?.some(b => b.text?.trim() || b.url || b.buttons?.length));
    if (hasDraft && !window.confirm(t("Aktuellen Nachrichtenentwurf durch die Vorlage ersetzen?", "Replace the current message draft with this template?"))) return;
    onChange(dizzyControlTemplate(language, templateEmoji, window.location.origin));
  }
  return <div className={styles.editor}>
    <div className={styles.templatePicker}>
      <span>{t("Vorlagen", "Templates")}</span>
      <button type="button" className={styles.templateButton} onClick={applyDizzyTemplate}>
        <DiscordEmoji value={templateEmoji} /><span><strong>{t("Dizzy-Kontrolle", "Discord Check")}</strong><small>{t("Roblox-Benutzername · Components v2 · violette Fußleiste", "Roblox username · Components v2 · purple footer")}</small></span><Plus size={17} />
      </button>
      <p className={styles.hint}>{t("Vorlage auswählen, Texte und Bild anpassen, dann speichern. Die Vorlage prüft keine Roblox-Konten automatisch.", "Select a template, customize its text and image, then save. This template does not automatically verify Roblox accounts.")}</p>
    </div>
    <div className={styles.formatSwitch} aria-label={t("Nachrichtenformat", "Message format")}>{(["text", "embed", "v2"] as const).map(kind => <button type="button" key={kind} aria-pressed={value.kind === kind} onClick={() => onChange({ ...value, kind, ...(kind === "embed" && !value.embed ? { embed: initialPayload("embed").embed } : {}), ...(kind === "v2" && !value.blocks ? { blocks: initialPayload("v2").blocks, color: "#000000" } : {}) })}>{kind === "text" ? t("Text", "Text") : kind === "embed" ? "Embed" : "Components v2"}</button>)}</div>
    {value.kind !== "v2" && <TextField label={value.kind === "text" ? t("Deine Nachricht", "Your message") : t("Text vor dem Embed (optional)", "Text above the embed (optional)")} value={value.content || ""} onChange={content => onChange({ ...value, content })} limit={2000} rows={value.kind === "text" ? 6 : 2} suggestions={suggestions} />}
    {value.kind !== "text" && <label className={styles.colour}><span>{t("Akzentfarbe", "Accent colour")}</span><input type="color" aria-label={t("Farbe wählen", "Choose colour")} value={/^#[\da-f]{6}$/i.test(colour) ? colour : "#000000"} onChange={e => value.kind === "embed" ? editEmbed({ color: e.target.value }) : onChange({ ...value, color: e.target.value })} /><input className={styles.field} aria-label={t("Hex-Farbe", "Hex colour")} maxLength={7} value={colour} onChange={e => value.kind === "embed" ? editEmbed({ color: e.target.value }) : onChange({ ...value, color: e.target.value })} /></label>}
    {value.kind === "embed" && <>
      <TextField label={t("Titel", "Title")} value={embed.title || ""} onChange={title => editEmbed({ title })} limit={256} rows={1} />
      <TextField label={t("Beschreibung", "Description")} value={embed.description || ""} onChange={description => editEmbed({ description })} limit={4096} rows={5} suggestions={suggestions} />
      <div className={styles.twoColumns}>{([ ["image", t("Großes Bild · URL", "Large image · URL")], ["thumbnail", t("Kleines Bild · URL", "Thumbnail · URL")] ] as const).map(([key, label]) => <label key={key} className={styles.editorField}>{label}<input type="url" className={styles.field} value={embed[key] || ""} onChange={e => editEmbed({ [key]: e.target.value })} placeholder="https://…" /></label>)}</div>
      <details className={styles.details}><summary>{t("Autor, Fußzeile und Felder", "Author, footer and fields")}</summary><div>
        <label className={styles.check}><input type="checkbox" checked={!!embed.timestamp} onChange={e => editEmbed({ timestamp: e.target.checked })} />{t("Zeitstempel anzeigen", "Show timestamp")}</label>
        <TextField label={t("Autor", "Author")} value={embed.author_name || ""} onChange={author_name => editEmbed({ author_name })} limit={256} rows={1} />
        <TextField label={t("Fußzeile", "Footer")} value={embed.footer_text || ""} onChange={footer_text => editEmbed({ footer_text })} limit={2048} rows={1} />
        <div className={styles.twoColumns}>{([ ["author_icon", t("Autor-Bild · URL", "Author icon · URL")], ["footer_icon", t("Fußzeilen-Bild · URL", "Footer icon · URL")] ] as const).map(([key, label]) => <label key={key} className={styles.editorField}>{label}<input type="url" className={styles.field} value={embed[key] || ""} onChange={e => editEmbed({ [key]: e.target.value })} placeholder="https://…" /></label>)}</div>
        {(embed.fields || []).map((field, index) => <div key={index} className={styles.block}><div className={styles.blockToolbar}><strong>{t("Feld", "Field")} {index + 1}</strong><button type="button" aria-label={t("Feld entfernen", "Remove field")} onClick={() => editEmbed({ fields: embed.fields!.filter((_, i) => i !== index) })}><Trash2 size={15} /></button></div><TextField label={t("Name", "Name")} value={field.name} onChange={name => editEmbed({ fields: embed.fields!.map((f, i) => i === index ? { ...f, name } : f) })} limit={256} rows={1} /><TextField label={t("Inhalt", "Value")} value={field.value} onChange={text => editEmbed({ fields: embed.fields!.map((f, i) => i === index ? { ...f, value: text } : f) })} limit={1024} /><label className={styles.check}><input type="checkbox" checked={!!field.inline} onChange={e => editEmbed({ fields: embed.fields!.map((f, i) => i === index ? { ...f, inline: e.target.checked } : f) })} />{t("Nebeneinander", "Inline")}</label></div>)}
        <button type="button" className={styles.button} disabled={(embed.fields?.length || 0) >= 25} onClick={() => editEmbed({ fields: [...(embed.fields || []), { name: "", value: "", inline: false }] })}><Plus size={15} />{t("Feld hinzufügen", "Add field")}</button>
      </div></details>
    </>}
    {value.kind === "v2" && <>
      <p className={styles.hint}>{t("Ordne Text, Bilder, Trennlinien und Link-Knöpfe frei an. Bis zu 12 Bausteine und insgesamt 4.000 Textzeichen.", "Arrange text, images, dividers and link buttons freely. Up to 12 blocks and 4,000 text characters in total.")}</p>
      {blocks.map((block, index) => <div key={block.id || index} className={styles.block}>
        <div className={styles.blockToolbar}><strong>{index + 1} · {block.type === "text" ? t("Text", "Text") : block.type === "image" ? t("Bild", "Image") : block.type === "divider" ? t("Trennlinie", "Divider") : t("Link-Knöpfe", "Link buttons")}</strong><div><button type="button" disabled={!index} aria-label={t("Nach oben", "Move up")} onClick={() => move(index, -1)}><ArrowUp size={15} /></button><button type="button" disabled={index === blocks.length - 1} aria-label={t("Nach unten", "Move down")} onClick={() => move(index, 1)}><ArrowDown size={15} /></button><button type="button" disabled={blocks.length >= 12} aria-label={t("Baustein duplizieren", "Duplicate block")} onClick={() => onChange({ ...value, blocks: [...blocks.slice(0, index + 1), { ...structuredClone(block), id: crypto.randomUUID() }, ...blocks.slice(index + 1)] })}><Copy size={15} /></button><button type="button" aria-label={t("Baustein entfernen", "Remove block")} onClick={() => onChange({ ...value, blocks: blocks.filter((_, i) => i !== index) })}><Trash2 size={15} /></button></div></div>
        {block.type === "text" && <TextField label={t("Text mit Markdown", "Text with Markdown")} value={block.text || ""} onChange={text => editBlock(index, { text })} limit={4000} rows={4} suggestions={suggestions} />}
        {block.type === "image" && <label className={styles.editorField}>{t("Bild-URL", "Image URL")}<input type="url" className={styles.field} placeholder="https://…" value={block.url || ""} onChange={e => editBlock(index, { url: e.target.value })} /></label>}
        {block.type === "divider" && <label className={styles.check}><input type="checkbox" checked={!!block.invisible} onChange={e => editBlock(index, { invisible: e.target.checked })} />{t("Nur Abstand, keine sichtbare Linie", "Spacing only, no visible line")}</label>}
        {block.type === "buttons" && <div className={styles.linkButtons}>{(block.buttons || []).map((button, i) => <div key={i} className={styles.linkButton}>
          <label className={styles.editorField}>{t("Beschriftung", "Label")}<input className={styles.field} maxLength={80} value={button.label} onChange={e => editBlock(index, { buttons: block.buttons!.map((b, n) => n === i ? { ...b, label: e.target.value } : b) })} /></label>
          <label className={styles.editorField}>{t("Ziel-Link", "Destination URL")}<input type="url" className={styles.field} value={button.url} placeholder="https://…" onChange={e => editBlock(index, { buttons: block.buttons!.map((b, n) => n === i ? { ...b, url: e.target.value } : b) })} /></label>
          <div className={styles.buttonEmoji}><EmojiOnly value={button.emoji || ""} onChange={emoji => editBlock(index, { buttons: block.buttons!.map((b, n) => n === i ? { ...b, emoji } : b) })} label={t("Custom-Emoji wählen", "Choose custom emoji")} /><button type="button" className={styles.iconButton} aria-label={t("Knopf entfernen", "Remove button")} onClick={() => editBlock(index, { buttons: block.buttons!.filter((_, n) => n !== i) })}><Trash2 size={15} /></button></div>
        </div>)}<button type="button" className={styles.button} disabled={(block.buttons?.length || 0) >= 5} onClick={() => editBlock(index, { buttons: [...(block.buttons || []), { label: "", url: "", emoji: "" }] })}><Plus size={15} />{t("Link-Knopf hinzufügen", "Add link button")}</button></div>}
      </div>)}
      <div className={styles.addBlocks}>{([{ type: "text", label: t("Text", "Text"), icon: Type }, { type: "image", label: t("Bild", "Image"), icon: Image }, { type: "divider", label: t("Trennlinie", "Divider"), icon: Minus }, { type: "buttons", label: t("Knöpfe", "Buttons"), icon: Link2 }] as const).map(item => <button type="button" className={styles.button} key={item.type} onClick={() => add(item.type)} disabled={blocks.length >= 12}><item.icon size={15} />{item.label}</button>)}</div>
    </>}
    <label className={styles.check}><input type="checkbox" checked={!!value.allow_mentions} onChange={e => onChange({ ...value, allow_mentions: e.target.checked })} />{t("Erwähnungen benachrichtigen lassen", "Allow mention notifications")}</label><p className={styles.hint}>{t("Standardmäßig werden Nutzer, Rollen und @everyone nicht benachrichtigt.", "Users, roles and @everyone are not notified by default.")}</p>
  </div>;
}

"use client";

import { MessageDesignNotice } from "./message-design-notice";
import { cssColor } from "@/lib/message-color";

import { MessageColorPicker } from "./design-color-picker";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";


/**
 * The welcome message, editable in full.
 *
 * What this replaces: a form with six fields, in English, where the
 * channel came from a plain <Select> (which turned the channel id into a
 * JavaScript number and corrupted it), the embed's author and footer
 * could not be set at all, and the only "preview" was posting into a
 * real channel.
 *
 * Now every field the bot reads is here, the preview renders next to the
 * form as you type, and the placeholders can be inserted by clicking
 * them rather than being typed from memory.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign, Eye, Image as ImageIcon, Loader2, MessageSquare, Save, Send,
  Sparkles, Trash2, Type,
} from "lucide-react";
import { toast } from "sonner";
import { useSession } from "next-auth/react";
import { api } from "@/lib/api";
import { PUBLIC_WEBSITE_URL } from "@/lib/website";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { cn } from "@/lib/utils";
import { InlineToggle } from "@/components/dashboard/form-elements";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { WelcomeConfig } from "@/types/api";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { EmojiText } from "@/components/dashboard/emoji-field";
import { DiscordEmojiText } from "@/components/dashboard/discord-emoji";

const INPUT =
  "w-full cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-primary/50 transition-colors";

/** Exactly the placeholders utils/greet_render.py understands. */
const TOKENS = [
  { token: "{user}", hint: "Erwähnt das Mitglied", english: "Mentions the member", sample: "@Neuer" },
  { token: "{user.name}", hint: "Benutzername", english: "Username", sample: "neuer" },
  { token: "{user.display}", hint: "Anzeigename", english: "Display name", sample: "Neuer" },
  { token: "{server}", hint: "Servername", english: "Server name", sample: "Mein Server" },
  { token: "{count}", hint: "Mitgliederzahl", english: "Member count", sample: "1.204" },
  { token: "{user_name}", hint: "Benutzername", english: "Username", sample: "neuer" },
  { token: "{user_nick}", hint: "Anzeigename", english: "Display name", sample: "Neuer" },
  { token: "{user_id}", hint: "ID des Mitglieds", english: "Member ID", sample: "123456789012345678" },
  { token: "{user_avatar}", hint: "Link zum Profilbild", english: "Profile picture URL", sample: "https://cdn.discordapp.com/embed/avatars/0.png" },
  { token: "{user_createdate}", hint: "Account erstellt am", english: "Account created on", sample: "Mo, Jan 08, 2024" },
  { token: "{user_joindate}", hint: "Beigetreten am", english: "Joined on", sample: "Fr, Jul 25, 2026" },
  { token: "{server_name}", hint: "Servername", english: "Server name", sample: "Mein Server" },
  { token: "{server_membercount}", hint: "Mitgliederzahl", english: "Member count", sample: "1.204" },
  { token: "{server_icon}", hint: "Link zum Serverbild", english: "Server icon URL", sample: "https://cdn.discordapp.com/embed/avatars/0.png" },
];

/**
 * Die Vorlagen, falls der Bot nicht antwortet.
 *
 * Sie kommen normalerweise von `/compose/templates/welcome`, damit die
 * Emoji-Codes aus derselben Quelle stammen wie die Auswahl
 * (`utils/emoji.py`). Eine zweite, hier gepflegte Liste liefe beim
 * ersten neuen Emoji auseinander -- genau dieser Fehler stand schon
 * einmal im Changelog, als vier Emojis auf geloeschte IDs zeigten und
 * als roher Text erschienen.
 *
 * Dieser Rueckfall traegt deshalb bewusst **keine** Emojis: ein hier
 * eingefrorener Code waere die zweite Quelle, die vermieden werden
 * soll. Ohne Verbindung bekommt man schlichte Vorlagen -- brauchbar,
 * nur ohne Bild.
 */
function standardCard(kind: "welcome" | "leave", language: "en" | "de" = "en") {
  return {
    title: translateWebsiteText(kind === "leave" ? "Goodbye" : "Welcome", language),
    description: translateWebsiteText(kind === "leave" ? "**{user_nick}** has left **{server_name}**. Thanks for being part of us." : "Welcome {user} to **{server_name}**! Make yourself at home.", language),
    color: "#000000",
    thumbnail: "{user_avatar}",
    image: `${PUBLIC_WEBSITE_URL}/greetings/${kind === "leave" ? "goodbye" : "welcome"}${language === "de" ? "-de" : ""}-cloudtix-v1.gif`,
  };
}
function isStandardBanner(url: string, kind: "welcome" | "leave") {
  try {
    const name = kind === "leave" ? "goodbye" : "welcome";
    return ["", "-de"].some(suffix => new URL(url, PUBLIC_WEBSITE_URL).pathname === `/greetings/${name}${suffix}-cloudtix-v1.gif`);
  }
  catch { return false; }
}

const FALLBACK_TEMPLATES = [
  { name: "CloudTIX Standard", type: "embed", embed: standardCard("welcome") },
  {
    name: "Kurz & freundlich",
    type: "simple",
    message:
      "Welcome {user} to **{server_name}**! Make yourself at home. You are member #{server_membercount}.",
  },
  {
    name: "Mit Bild",
    type: "embed",
    embed: {
      title: "Welcome to {server_name}!",
      description:
        "Glad you're here, {user}!\n\nMake yourself at home. You are member #{server_membercount}.",
      color: "#000000",
      thumbnail: "{user_avatar}",
      footer_text: "Joined on {user_joindate}",
    },
  },
  {
    name: "Sachlich",
    type: "embed",
    embed: {
      title: "New member",
      description: "{user} has joined the server.",
      color: "#000000",
      footer_text: "Member #{server_membercount}",
    },
  },
];

function Field({ label, hint, children }: any) {
  return (
    <div className="space-y-2">
      <span className="text-xs font-black uppercase tracking-widest text-slate-500">
        {label}
      </span>
      {children}
      {hint && <p className="text-[11px] text-slate-600 leading-relaxed">{hint}</p>}
    </div>
  );
}

/** Fill the placeholders the same way the bot does, for the preview. */
function fillTokens(text: string, avatarUrl?: string) {
  let out = text || "";
  for (const t of TOKENS) {
    out = out.split(t.token).join(t.token === "{user_avatar}" && avatarUrl ? avatarUrl : t.sample);
  }
  return out;
}

function isImage(url: string) {
  const filled = fillTokens(url || "");
  return /^https?:\/\//.test(filled);
}

type GreetingConfig = WelcomeConfig & { image_enabled?: boolean; image_url?: string };

const LEAVE_TEMPLATES = [
  { name: "CloudTIX Standard", type: "embed", embed: standardCard("leave") },
  { name: "Kurz & freundlich", type: "simple", message: "**{user_nick}** has left **{server_name}**. Thanks for being part of us." },
  { name: "Mit Bild", type: "embed", embed: { title: "Goodbye, {user_nick}!", description: "Thanks for being part of **{server_name}**.", color: "#000000", thumbnail: "{user_avatar}", footer_text: "{server_membercount} members" } },
  { name: "Sachlich", type: "embed", embed: { title: "Member left the server", description: "{user_name} · {user_id}", color: "#000000" } },
];

export function WelcomeForm({
  initialConfig,
  guildId,
  kind = "welcome",
  onSaveConfig,
  onTestConfig,
}: {
  initialConfig: GreetingConfig;
  kind?: "welcome" | "leave";
  onSaveConfig?: (config: GreetingConfig) => Promise<void>;
  onTestConfig?: (config: GreetingConfig) => Promise<any>;
  channels?: any[];
  guildId: string;
}) {
  const { data: session } = useSession();
  const { language } = useLanguage();
  const previewAvatar = session?.user?.image || "https://cdn.discordapp.com/embed/avatars/0.png";
  const [config, setConfig] = useState<GreetingConfig>(() => {
    const existing = initialConfig.embed_data || {};
    const hasCard = Object.values(existing).some(value => value !== null && value !== "");
    return { ...initialConfig,
      welcome_type: initialConfig.welcome_type || "embed",
      welcome_message: initialConfig.welcome_message || standardCard(kind, language).description,
      embed_data: hasCard ? { ...existing, color: existing.color || "#000000" } : standardCard(kind, language),
    };
  });
  const [saved, setSaved] = useState<GreetingConfig>(config);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const lastFocused = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const [welcomeImage, setWelcomeImage] = useState({ enabled: true, url: "" });
  // A connected AI can store a complete design that replaces these fields.
  const [design, setDesign] = useState<{ blocks?: unknown[] } | null>(null);
  const [removingDesign, setRemovingDesign] = useState(false);
  useEffect(() => {
    let alive = true;
    api.getGreetExtras(guildId).then((value: any) => { if (alive) setDesign(value?.[`${kind}_layout`] || null); }).catch(() => {});
    return () => { alive = false; };
  }, [guildId, kind]);
  const removeDesign = async () => {
    setRemovingDesign(true);
    try {
      await api.saveGreetExtras(guildId, { [`${kind}_layout`]: null });
      setDesign(null);
      toast.success(language === "en" ? "Classic design active." : "Klassisches Design aktiv.");
    } catch (error: any) {
      toast.error(error?.message || (language === "en" ? "Could not save." : "Speichern fehlgeschlagen."));
    } finally { setRemovingDesign(false); }
  };
  useEffect(() => {
    if (kind !== "welcome") return;
    let alive = true;
    const apply = (value: any) => { if (alive) setWelcomeImage({ enabled: value.welcome_image_enabled !== false, url: value.welcome_image_url || "" }); };
    api.getGreetExtras(guildId).then(apply).catch(() => {});
    const changed = (event: Event) => { const detail = (event as CustomEvent).detail; if (detail?.guildId === guildId) apply(detail.settings); };
    window.addEventListener("cloudtix-greeting-image", changed);
    return () => { alive = false; window.removeEventListener("cloudtix-greeting-image", changed); };
  }, [guildId, kind]);
  const showStandardBanner = kind === "leave" ? config.image_enabled !== false && !config.image_url?.trim() : welcomeImage.enabled && !welcomeImage.url;
  const bannerKind = `${kind === "leave" ? "goodbye" : "welcome"}${language === "de" ? "-de" : ""}`;


  // Die Vorlagen vom Bot holen. Er liest die Emoji-Codes aus
  // `utils/emoji.py` -- dieselbe Quelle wie die Auswahl. Schlaegt der
  // Aufruf fehl, bleiben die schlichten Vorlagen oben stehen.
  const [templates, setTemplates] = useState<any[]>(kind === "leave" ? LEAVE_TEMPLATES : FALLBACK_TEMPLATES);
  useEffect(() => {
    if (kind === "leave") return;
    let alive = true;
    api
      .getWelcomeTemplates()
      .then((answer: any) => {
        if (alive && Array.isArray(answer?.templates) && answer.templates.length) {
          setTemplates(answer.templates);
        }
      })
      .catch(() => {
        // Kein Fehler fuer den Nutzer: die Vorlagen sind eine Abkuerzung,
        // keine Voraussetzung. Die schlichten tun es auch.
      });
    return () => {
      alive = false;
    };
  }, [kind]);

  // Memoised: a fresh `{}` on every render would make the preview below
  // recompute constantly.
  const embed = useMemo(
    () => (config.embed_data || {}) as Record<string, any>,
    [config.embed_data]
  );
  const isEmbed = (config.welcome_type || "embed") === "embed";

  // How many top-level fields differ from what is on the server. The
  // whole embed counts as one -- reporting "7 changes" because seven
  // embed keys moved would be noise.
  const dirty = useMemo(() => {
    const keys = new Set([...Object.keys(config), ...Object.keys(saved)]);
    let count = 0;
    for (const key of keys) {
      const a = (config as any)[key];
      const b = (saved as any)[key];
      if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) count += 1;
    }
    return count;
  }, [config, saved]);

  const guard = useSaveGuard(dirty, `${kind}-save-bar`);

  const setEmbed = (patch: any) =>
    setConfig({ ...config, embed_data: { ...embed, ...patch } });

  /** Insert a placeholder where the cursor last was. */
  const insert = (token: string) => {
    const el = lastFocused.current;
    if (!el) return toast.info("Erst in ein Textfeld klicken, dann den Platzhalter.");
    if (el.isContentEditable) {
      el.dispatchEvent(new CustomEvent("rich-text-insert", { detail: token }));
      return;
    }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    const next = el.value.slice(0, start) + token + el.value.slice(end);
    // React does not see a direct .value write, so dispatch an input event.
    const setter = Object.getOwnPropertyDescriptor(
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype,
      "value"
    )?.set;
    setter?.call(el, next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus();
    el.setSelectionRange(start + token.length, start + token.length);
  };

  const track = {
    onFocus: (e: any) => { lastFocused.current = e.target; },
  };

  const save = async () => {
    if (!config.channel_id) {
      return toast.error("Bitte zuerst einen Kanal wählen.");
    }
    setSaving(true);
    try {
      if (onSaveConfig) await onSaveConfig(config);
      else await api.updateWelcome(guildId, config);
      const committed = kind === "leave" ? { ...config, image_url: config.image_url?.trim() || "" } : config;
      setConfig(committed);
      setSaved(committed);
      toast.success(kind === "leave" ? "Abschied gespeichert." : "Begrüßung gespeichert.");
    } catch (err: any) {
      toast.error(err?.message || "Speichern fehlgeschlagen.");
    } finally {
      setSaving(false);
    }
  };

  /** Post it into the channel exactly as a member would see it. */
  const sendTest = async () => {
    if (!config.channel_id) {
      return toast.error("Bitte zuerst einen Kanal wählen.");
    }
    setTesting(true);
    try {
      const res = onTestConfig ? await onTestConfig(config) : await api.testWelcome(guildId, config.channel_id, {
        welcome_type: config.welcome_type || "embed",
        welcome_message: config.welcome_message || "",
        embed_data: config.embed_data || null,
      });
      toast.success(res?.result || "Vorschau gesendet.");
    } catch (err: any) {
      toast.error(err?.message || "Konnte nicht gesendet werden.");
    } finally {
      setTesting(false);
    }
  };

  const preview = useMemo(() => ({
    content: fillTokens(
      isEmbed ? embed.message || "" : config.welcome_message || ""
    ),
    title: fillTokens(embed.title || ""),
    description: fillTokens(embed.description || ""),
    footer: fillTokens(embed.footer_text || ""),
    author: fillTokens(embed.author_name || ""),
    thumbnail: fillTokens(embed.thumbnail || "", previewAvatar),
    image: fillTokens(embed.image || "", previewAvatar),
    colour: embed.color || "#000000",
  }), [config, embed, isEmbed, previewAvatar]);

  return (
    <div className={cn("space-y-5", kind === "leave" && "leave-editor")}>
    {design && <MessageDesignNotice blocks={design.blocks?.length || 0} disabled={saving || testing} pending={removingDesign} onRemove={() => void removeDesign()} />}
    <fieldset disabled={saving || testing} className="min-w-0 space-y-5 border-0 p-0">
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
      {/* ══ Form ═══════════════════════════════════════ */}
      <div className="xl:col-span-3 space-y-6">
        <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6 space-y-5">
          <Field label="Kanal" hint={kind === "leave" ? "Hier landet die Abschiedsnachricht." : "Hier landet die Begrüßung."}>
            <ChannelPicker
              disabled={saving || testing}
              guildId={guildId}
              value={config.channel_id || ""}
              onChange={(id) => setConfig({ ...config, channel_id: id || null })}
              placeholder="Kanal wählen"
              channelTypes={["0", "5"]}
            />
          </Field>

          <Field label="Art der Nachricht">
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "simple", icon: MessageSquare, label: "Nur Text", desc: "Eine normale Nachricht" },
                { id: "embed", icon: Sparkles, label: "Components v2", desc: "Mit Text, Farbe und animiertem Banner" },
              ].map((o) => (
                <button
                  key={o.id}
                  onClick={() => setConfig({ ...config, welcome_type: o.id, ...(o.id === "embed" && !config.embed_data ? { embed_data: standardCard(kind, language) } : {}) })}
                  className={cn(
                    "text-left rounded-2xl border p-4 transition-all",
                    (config.welcome_type || "embed") === o.id
                      ? "bg-primary/10 border-primary/40"
                      : "cloudtix-workspace-field bg-[#0f0f0f] border-slate-800 hover:border-slate-700"
                  )}
                >
                  <o.icon className={cn(
                    "h-4 w-4 mb-2",
                    (config.welcome_type || "embed") === o.id ? "text-primary" : "text-slate-500"
                  )} />
                  <p className="text-sm font-bold text-white">{o.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{o.desc}</p>
                </button>
              ))}
            </div>
          </Field>

          <Field
            label="Nach X Sekunden löschen"
            hint={kind === "leave" ? "0 heißt: die Abschiedsnachricht bleibt stehen." : "0 heißt: die Begrüßung bleibt stehen."}
          >
            <input
              aria-label={language === "en" ? "Delete message after seconds" : "Nachricht löschen nach Sekunden"}
              type="number"
              min={0}
              max={kind === "leave" ? 86400 : undefined}
              value={config.auto_delete_duration || 0}
              onChange={(e) =>
                setConfig({
                  ...config,
                  auto_delete_duration: Math.max(0, Math.min(kind === "leave" ? 86400 : Infinity, Math.trunc(Number(e.target.value) || 0))),
                })
              }
              className={INPUT}
            />
          </Field>
        </div>

        {/* Placeholders */}
        <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6 space-y-3">
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-slate-500">
              Platzhalter
            </p>
            <p className="text-[11px] text-slate-600 mt-1.5">
              Ins Textfeld klicken, dann hier auf einen Platzhalter — er wird
              an der Cursorstelle eingefügt.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TOKENS.map((t) => (
              <button
                key={t.token}
                title={`${language === "en" ? t.english : t.hint} → ${t.sample}`}
                onClick={() => insert(t.token)}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-[11px] font-mono text-slate-300 hover:text-primary hover:border-primary/30 transition-all"
              >
                {t.token}
              </button>
            ))}
          </div>
        </div>

        {kind === "leave" && <section className="rounded-2xl border border-white/[.07] cloudtix-workspace-card bg-[#202124] p-4 sm:p-6 space-y-5">
          <InlineToggle disabled={saving || testing} checked={!!config.image_enabled} onCheckedChange={value => setConfig({ ...config, image_enabled: value })} label="Bild beim Abschied" hint="Animiertes CloudTIX-Banner in der Bot-Sprache aus dem Setup." />
          <Field label="Eigenes Hintergrundbild" hint="Leer lassen für das animierte CloudTIX-Standardbanner.">
            <input aria-label="Eigenes Hintergrundbild" value={config.image_url || ""} disabled={!config.image_enabled || saving || testing} onChange={e => setConfig({ ...config, image_url: e.target.value })} placeholder="https://…/hintergrund.png" className={INPUT} />
          </Field>
          {config.image_enabled && config.image_url && isImage(config.image_url) && <img src={config.image_url} alt="Vorschau des Hintergrundbildes" className="max-h-40 w-full rounded-xl object-cover" />}
        </section>}

        {/* Text */}
        {!isEmbed && (
          <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6">
            <Field label="Nachricht">
              <EmojiText
                disabled={saving || testing}
                {...track}
                value={config.welcome_message || ""}
                onChange={(next) =>
                  setConfig({ ...config, welcome_message: next })
                }
                rows={5}
                limit={2000}
                showCount
                placeholder={kind === "leave" ? "**{user_nick}** has left {server_name}." : "Welcome {user} to {server_name}!"}
                onLimitReached={(max) =>
                  toast.error(`Das passt nicht mehr in ${max} Zeichen.`)
                }
              />
            </Field>
          </div>
        )}

        {/* Embed */}
        {isEmbed && (
          <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6 space-y-5">
            <Field
              label="Zusatztext"
              hint="Optionaler Text vor dem Hauptinhalt der Nachricht."
            >
              <EmojiText
                disabled={saving || testing}
                {...track}
                value={embed.message || ""}
                onChange={(next) => setEmbed({ message: next })}
                limit={2000}
                placeholder="{user}"
                onLimitReached={(max) =>
                  toast.error(`Das passt nicht mehr in ${max} Zeichen.`)
                }
              />
            </Field>

            <div className="grid md:grid-cols-2 gap-5">
              <Field label="Überschrift">
                <EmojiText
                disabled={saving || testing}
                  {...track}
                  value={embed.title || ""}
                  onChange={(next) => setEmbed({ title: next })}
                  limit={256}
                  placeholder={kind === "leave" ? "Goodbye, {user_nick}!" : "Welcome to {server_name}!"}
                  onLimitReached={(max) =>
                    toast.error(`Eine Überschrift darf höchstens ${max} Zeichen haben.`)
                  }
                />
              </Field>
              <Field label="Farbe"><MessageColorPicker label="Farbe" value={embed.color} onChange={color => setEmbed({ color })} /></Field>
            </div>

            <Field label="Beschreibung">
              <EmojiText
                disabled={saving || testing}
                {...track}
                value={embed.description || ""}
                onChange={(next) => setEmbed({ description: next })}
                rows={4}
                limit={4096}
                showCount
                placeholder={kind === "leave" ? "Take care, {user_nick}!" : "Glad you're here, {user}!"}
                onLimitReached={(max) =>
                  toast.error(`Die Beschreibung darf höchstens ${max} Zeichen haben.`)
                }
              />
            </Field>

            <div className="border-t border-slate-800 pt-5 space-y-5">
              <p className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                <AtSign className="h-3.5 w-3.5" /> Kopfzeile
              </p>
              <div className="grid md:grid-cols-2 gap-5">
                <Field label="Name">
                  <EmojiText
                disabled={saving || testing}
                    {...track}
                    value={embed.author_name || ""}
                    onChange={(next) => setEmbed({ author_name: next })}
                    limit={256}
                    placeholder="{user_name}"
                    onLimitReached={(max) =>
                      toast.error(`Die Kopfzeile darf höchstens ${max} Zeichen haben.`)
                    }
                  />
                </Field>
                <Field label="Bild daneben" hint="Muss mit https:// anfangen.">
                  <input
                    {...track}
                    value={embed.author_icon || ""}
                    onChange={(e) => setEmbed({ author_icon: e.target.value })}
                    placeholder="{user_avatar}"
                    className={INPUT}
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-5 space-y-5">
              <p className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                <Type className="h-3.5 w-3.5" /> Fußzeile
              </p>
              <div className="grid md:grid-cols-2 gap-5">
                <Field label="Text">
                  <EmojiText
                disabled={saving || testing}
                    {...track}
                    value={embed.footer_text || ""}
                    onChange={(next) => setEmbed({ footer_text: next })}
                    limit={2048}
                    placeholder="Member #{server_membercount}"
                    onLimitReached={(max) =>
                      toast.error(`Die Fußzeile darf höchstens ${max} Zeichen haben.`)
                    }
                  />
                </Field>
                <Field label="Bild daneben">
                  <input
                    {...track}
                    value={embed.footer_icon || ""}
                    onChange={(e) => setEmbed({ footer_icon: e.target.value })}
                    placeholder="{server_icon}"
                    className={INPUT}
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-5 space-y-5">
              <p className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                <ImageIcon className="h-3.5 w-3.5" /> Bilder
              </p>
              <div className="grid md:grid-cols-2 gap-5">
                <Field label="Kleines Bild oben rechts">
                  <input
                    {...track}
                    value={embed.thumbnail || ""}
                    onChange={(e) => setEmbed({ thumbnail: e.target.value })}
                    placeholder="{user_avatar}"
                    className={INPUT}
                  />
                </Field>
                <Field label="Großes Bild unten">
                  <input
                    {...track}
                    value={embed.image || ""}
                    onChange={(e) => setEmbed({ image: e.target.value })}
                    placeholder="https://…"
                    className={INPUT}
                  />
                </Field>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══ Preview + actions ══════════════════════════ */}
      <div className="xl:col-span-2 space-y-5">
        <div className="xl:sticky xl:top-6 space-y-5">
          <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4">
            <p className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
              <Eye className="h-3.5 w-3.5" /> Vorschau
            </p>

            <div data-discord-preview data-theme-fixed="dark" className="rounded-2xl bg-[#313338] p-4 space-y-2">
              {preview.content && (
                <p data-no-translate className="text-sm text-[#dbdee1] whitespace-pre-line break-words">
                  <DiscordEmojiText text={preview.content} />
                </p>
              )}

              {isEmbed ? (
                <div
                  className="rounded border-l-4 bg-[#2b2d31] p-3.5 space-y-2"
                  style={{
                    borderLeftColor: cssColor(preview.colour, "#000000"),
                  }}
                >
                  <div className="flex gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {preview.author && (
                        <p data-no-translate className="text-xs font-semibold text-white">
                          <DiscordEmojiText text={preview.author} />
                        </p>
                      )}
                      {preview.title && (
                        <p data-no-translate className="text-[15px] font-bold text-white break-words">
                          <DiscordEmojiText text={preview.title} />
                        </p>
                      )}
                      {preview.description && (
                        <p data-no-translate className="text-sm text-[#dbdee1] whitespace-pre-line break-words">
                          <DiscordEmojiText text={preview.description} />
                        </p>
                      )}
                    </div>
                    {isImage(preview.thumbnail) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={preview.thumbnail}
                        alt=""
                        className="h-16 w-16 rounded object-cover shrink-0"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    )}
                  </div>

                  {isImage(preview.image) && !isStandardBanner(preview.image, kind) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview.image}
                      alt=""
                      className="w-full rounded object-cover max-h-48"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                    />
                  )}

                  {showStandardBanner && <picture>
                <source media={WEBSITE_REDUCED_MOTION_QUERY} srcSet={`/greetings/${bannerKind}-cloudtix-v1-still.png`} />
                {/* Animated media is served unchanged so the GIF keeps its frames. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/greetings/${bannerKind}-cloudtix-v1.gif`} alt={kind === "leave" ? "CloudTIX Goodbye-Banner" : "CloudTIX Welcome-Banner"} className="mt-3 h-auto w-full rounded-xl" />
              </picture>}
                  {preview.footer && (
                    <p data-no-translate className="text-[11px] text-[#949ba4] break-words">
                      <DiscordEmojiText text={preview.footer} />
                    </p>
                  )}
                </div>
              ) : (
                !preview.content && (
                  <p className="text-sm text-slate-600 italic">
                    Noch kein Text eingetragen.
                  </p>
                )
              )}

              {!isEmbed && showStandardBanner && <picture>
                <source media={WEBSITE_REDUCED_MOTION_QUERY} srcSet={`/greetings/${bannerKind}-cloudtix-v1-still.png`} />
                {/* Animated media is served unchanged so the GIF keeps its frames. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/greetings/${bannerKind}-cloudtix-v1.gif`} alt={kind === "leave" ? "CloudTIX Goodbye-Banner" : "CloudTIX Welcome-Banner"} className="mt-3 h-auto w-full rounded-xl" />
              </picture>}
            </div>

            <p className="text-[11px] text-slate-600 leading-relaxed">
              Die Platzhalter sind hier mit Beispielwerten gefüllt. Wie es
              wirklich aussieht, zeigt &bdquo;In den Kanal senden&ldquo;.
            </p>
          </div>

          {/* The save button used to live here, four screens below the
              field you were editing. It is one bar at the bottom now. */}
          <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6 space-y-3">
            <button
              onClick={sendTest}
              disabled={testing}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-white/[0.03] border border-white/10 text-xs font-black uppercase tracking-widest text-slate-300 hover:text-primary hover:border-primary/30 disabled:opacity-40 transition-all"
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              In den Kanal senden
            </button>
            <p className="text-[11px] text-slate-600 text-center">
              Sendet den aktuellen Stand — auch ungespeichert.
            </p>
          </div>

          <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6 space-y-3">
            <p className="text-xs font-black uppercase tracking-widest text-slate-500">
              Vorlagen
            </p>
            {templates.map((t: any) => (
              <button
                key={t.name}
                onClick={() =>
                  setConfig({
                    ...config,
                    welcome_type: t.type,
                    ...(t.type === "simple"
                      ? { welcome_message: t.message }
                      : { embed_data: isStandardBanner(t.embed?.image || "", kind) ? standardCard(kind, language) : t.embed as any }),
                  })
                }
                className="w-full text-left px-4 py-3 rounded-xl cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 text-sm text-slate-300 hover:text-primary hover:border-primary/30 transition-all"
              >
                {t.name}
              </button>
            ))}

            <button
              onClick={() =>
                setConfig({
                  ...config,
                  welcome_message: "",
                  embed_data: null,
                })
              }
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-[11px] font-black uppercase tracking-widest text-slate-500 hover:text-red-400 transition-all"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Texte leeren
            </button>
          </div>
        </div>
      </div>
      </div>

      </fieldset>
      <StickySaveBar
        id={`${kind}-save-bar`}
        count={dirty}
        busy={saving}
        shake={guard.shake}
        blocked={!config.channel_id ? "Ohne Kanal kann nichts gespeichert werden." : null}
        onDiscard={() => setConfig(saved)}
        onSave={save}
      />
    </div>
  );
}

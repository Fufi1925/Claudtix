"use client";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import { WebsiteSelect } from "@/components/ui/website-select";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronRight, ExternalLink, Hash, Loader2, Pause, Pencil, Pin, Play, Plus, RefreshCw, Save, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { DashboardSaveAction } from "./dashboard-page-header";
import { AnimatedSaveBar } from "@/components/ui/animated-save-bar";
import { useSaveFeedback } from "@/components/ui/use-save-feedback";
import { ComposeMessagePreview } from "./compose-message-preview";
import { DiscordEmojiText } from "./discord-emoji";
import type { BotEmoji } from "./emoji-picker";
import { StickyMessageEditor, initialPayload, type StickyPayload } from "./sticky-message-editor";
import styles from "./sticky.module.css";

type Draft = { channel_id: string; payload: StickyPayload; enabled: boolean; delay_seconds: number; trigger_count: number; auto_delete_after: number; ignore_bots: boolean; ignore_commands: boolean };
type Entry = Draft & { channel_name: string | null; missing: boolean; can_post: boolean; missing_permissions: string[]; administrator: boolean; error?: string; last_message_id?: string };
type Channel = { id: string; name: string; administrator: boolean; can_post: boolean; can_embed: boolean; missing_permissions: string[] };
type Data = { entries: Entry[]; channels: Channel[]; bot_administrator: boolean; module_enabled: boolean };
const fresh = (): Draft => ({ channel_id: "", payload: initialPayload(), enabled: true, delay_seconds: 2, trigger_count: 1, auto_delete_after: 0, ignore_bots: true, ignore_commands: true });
function draftOf(entry: Entry): Draft { return { channel_id: entry.channel_id, payload: entry.payload ? { ...entry.payload, blocks: entry.payload.blocks?.map((block, index) => ({ ...block, id: block.id || `saved-${index}` })) } : initialPayload(), enabled: !!entry.enabled, delay_seconds: entry.delay_seconds, trigger_count: entry.trigger_count, auto_delete_after: entry.auto_delete_after, ignore_bots: !!entry.ignore_bots, ignore_commands: !!entry.ignore_commands }; }

export function StickyPanel({ guildId }: { guildId: string }) {
  const ask = useDashboardConfirmation();
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  const explain = (message: string) => message.startsWith("Fehlende Kanalrechte: ")
    ? t("Fehlende Kanalrechte: ", "Missing channel permissions: ") + message.slice("Fehlende Kanalrechte: ".length).split(", ").map(part => translateWebsiteText(part, language)).join(", ")
    : translateWebsiteText(message, language);
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState<Draft>(fresh);
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState(() => JSON.stringify(fresh()));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<BotEmoji[]>([]);
  const [templateEmoji, setTemplateEmoji] = useState("🎮");
  const mounted = useRef(true);
  const lock = useRef(false);
  const editor = useRef<HTMLDivElement>(null);
  const dirty = JSON.stringify(draft) !== saved;
  const saveFeedback = useSaveFeedback(Number(dirty), busy, save);
  const load = useCallback(async () => { const result = await api.getSticky(guildId); if (mounted.current) setData(result); return result as Data; }, [guildId]);
  useEffect(() => { mounted.current = true; setLoading(true); setError(""); setDraft(fresh()); setSaved(JSON.stringify(fresh())); setEditing(null); load().catch(e => { if (mounted.current) setError(e.message); }).finally(() => { if (mounted.current) setLoading(false); }); return () => { mounted.current = false; }; }, [load]);
  useEffect(() => { let current = true; api.getBotEmojis().then(result => {
    if (!current) return;
    const available = (result.emojis || []).filter((e: BotEmoji) => e.raw && !e.retired) as BotEmoji[];
    setTemplateEmoji(available.find(e => e.key === "CT_NEUTRAL_DISCORD")?.raw || "🎮");
    const priority = (e: BotEmoji) => /github/i.test(e.key) ? 3 : /discord/i.test(e.key) ? 2 : Number(/pin|info|rule|message|check|support|link/i.test(e.key));
    setSuggestions(available.sort((a, b) => priority(b) - priority(a)).slice(0, 8));
  }).catch(() => {}); return () => { current = false; }; }, []);
  useEffect(() => { if (!dirty) return; const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; }; window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn); }, [dirty]);
  const selected = data?.channels.find(c => c.id === draft.channel_id);
  const needsEmbed = draft.payload.kind === "embed" || draft.payload.kind === "v2" && draft.payload.blocks?.some(b => b.type === "image");
  const missingPermissions = !selected || selected.administrator || data?.bot_administrator ? [] : [...selected.missing_permissions, ...(needsEmbed && !selected.can_embed ? [t("Links einbetten", "Embed Links")] : [])];
  const hasContent = draft.payload.kind === "text" ? !!draft.payload.content?.trim() : draft.payload.kind === "embed" ? !!(draft.payload.embed?.title || draft.payload.embed?.description || draft.payload.embed?.image || draft.payload.embed?.thumbnail || draft.payload.embed?.fields?.length) : !!draft.payload.blocks?.length;
  const numbersValid = Number.isInteger(draft.delay_seconds) && draft.delay_seconds >= 1 && draft.delay_seconds <= 300 && Number.isInteger(draft.trigger_count) && draft.trigger_count >= 1 && draft.trigger_count <= 100 && Number.isInteger(draft.auto_delete_after) && draft.auto_delete_after >= 0 && draft.auto_delete_after <= 86400;
  const valid = !!selected && hasContent && numbersValid && (!draft.enabled || !missingPermissions.length);
  function patch(values: Partial<Draft>) { setDraft(old => ({ ...old, ...values })); }
  async function start(entry?: Entry) {
    if (dirty && !await ask({ message: t("Ungespeicherte Änderungen verwerfen?", "Discard unsaved changes?"), confirmLabel: "Verwerfen", destructive: true })) return;
    const next = entry ? draftOf(entry) : fresh(); setDraft(next); setSaved(JSON.stringify(next)); setEditing(entry?.channel_id || null); setError(""); requestAnimationFrame(() => editor.current?.scrollIntoView({ behavior: "auto", block: "start" })); }
  async function save() {
    if (!valid || lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const result = await api.setSticky(guildId, draft);
      if (!mounted.current) return;
      setSaved(JSON.stringify(draft)); setEditing(draft.channel_id);
      if (result.warning) { setError(result.warning); toast.warning(explain(result.warning)); }
      else toast.success(result.posted ? t("Gespeichert und im Kanal aktualisiert.", "Saved and updated in the channel.") : t("Sticky-Nachricht gespeichert.", "Sticky message saved."));
      await load();
    } catch (e: any) { if (mounted.current) setError(e.message); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  }
  async function entryAction(entry: Entry, action: "remove" | "publish" | "pause") {
    if (lock.current) return;
    if (dirty && editing === entry.channel_id) { toast.error(t("Speichere oder verwirf zuerst deinen Entwurf.", "Save or discard your draft first.")); return; }
    if (action === "remove" && !await ask({ message: t("Sticky-Nachricht und aktuelle Kopie entfernen?", "Remove the sticky configuration and current copy?"), confirmLabel: "Entfernen", destructive: true })) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const result = action === "remove" ? await api.removeSticky(guildId, entry.channel_id) : action === "publish" ? await api.publishSticky(guildId, entry.channel_id) : await api.setSticky(guildId, { ...draftOf(entry), enabled: !entry.enabled });
      if (!mounted.current) return;
      if (result.warning) { setError(result.warning); toast.warning(explain(result.warning)); }
      else toast.success(t("Sticky-Nachricht aktualisiert.", "Sticky message updated."));
      const nextData = await load();
      if (editing === entry.channel_id) { const next = action === "remove" ? fresh() : draftOf(nextData.entries.find(e => e.channel_id === entry.channel_id)!); setDraft(next); setSaved(JSON.stringify(next)); if (action === "remove") setEditing(null); }
    } catch (e: any) { if (mounted.current) setError(e.message); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  }
  if (loading) return <div className={styles.loading} role="status"><Loader2 size={20} className="animate-spin" />{t("Sticky-Nachrichten werden geladen …", "Loading sticky messages …")}</div>;
  return <div className={styles.page}>
    <DashboardSaveAction count={Number(dirty)} onSave={save} busy={busy} blocked={!valid ? t("Prüfe deine Einstellungen.", "Check your settings.") : undefined} feedback={saveFeedback} className={`${styles.button} ${styles.primary}`} fallbackOnly={false} />
    {error && <div role="alert" className={styles.alert}>{explain(error)}</div>}
    {!data ? <button type="button" className={styles.button} onClick={() => { setLoading(true); load().catch(e => setError(e.message)).finally(() => setLoading(false)); }}>{t("Erneut laden", "Reload")}</button> : <>
      {!data.module_enabled && <p className={styles.notice}>{t("Das Sticky-Modul ist ausgeschaltet. Du kannst Nachrichten vorbereiten; der Bot veröffentlicht sie erst nach dem Aktivieren.", "The Sticky module is off. You can prepare messages; the bot publishes them after the module is enabled.")}</p>}
      <div className={styles.layout}>
        <div ref={editor} className={styles.card}>
          <div className={styles.heading}><span className={styles.icon}><Pin size={18} /></span><div><h2>{editing ? t("Sticky bearbeiten", "Edit sticky") : t("Neue Sticky-Nachricht", "New sticky message")}</h2><p>{t("Eine Nachricht pro Kanal, automatisch wieder unten.", "One message per channel, automatically moved to the bottom.")}</p></div>{editing && <button type="button" disabled={busy} className={styles.iconButton} title={t("Neue Nachricht", "New message")} onClick={() => start()}><Plus size={18} /></button>}</div>
          <fieldset className={styles.fieldset} disabled={busy}>
            <label className={styles.editorField}>{t("Kanal", "Channel")}<WebsiteSelect className={styles.field} value={draft.channel_id} disabled={!!editing} onChange={e => { const existing = data.entries.find(item => item.channel_id === e.target.value); if (existing) start(existing); else patch({ channel_id: e.target.value }); }}><option value="">{t("Textkanal auswählen", "Select text channel")}</option>{data.channels.map(channel => <option key={channel.id} value={channel.id}># {channel.name}</option>)}{editing && !selected && <option value={editing}>{t("Kanal nicht mehr vorhanden", "Channel no longer exists")}</option>}</WebsiteSelect></label>
            {!!missingPermissions.length && <div className={styles.notice}>{t("Im gewählten Kanal fehlen:", "Missing in the selected channel:")} {missingPermissions.map(p => translateWebsiteText(p, language)).join(", ")}</div>}
            {(data.bot_administrator || selected?.administrator) && <p className={styles.permission}><ShieldCheck size={15} />{t("Administrator erkannt · alle benötigten Kanalrechte vorhanden.", "Administrator recognized · all required channel permissions available.")}</p>}
            <StickyMessageEditor value={draft.payload} onChange={payload => patch({ payload })} suggestions={suggestions} templateEmoji={templateEmoji} />
            <details className={styles.details}><summary>{t("Verhalten einstellen", "Configure behaviour")}<ChevronRight size={16} /></summary><div>
              <label className={styles.check}><DashboardToggle checked={draft.enabled} onChange={e => patch({ enabled: e.target.checked })} />{t("Sticky aktiv", "Sticky active")}</label>
              <div className={styles.twoColumns}><label className={styles.editorField}>{t("Verzögerung · Sekunden", "Delay · Seconds")}<input type="number" className={styles.field} min={1} max={300} step={1} value={Number.isFinite(draft.delay_seconds) ? draft.delay_seconds : ""} onChange={e => patch({ delay_seconds: e.target.valueAsNumber })} /></label><label className={styles.editorField}>{t("Nach wie vielen Nachrichten?", "After how many messages?")}<input type="number" className={styles.field} min={1} max={100} step={1} value={Number.isFinite(draft.trigger_count) ? draft.trigger_count : ""} onChange={e => patch({ trigger_count: e.target.valueAsNumber })} /></label></div>
              <label className={styles.editorField}>{t("Automatisch löschen nach · Sekunden", "Auto-delete after · Seconds")}<input type="number" className={styles.field} min={0} max={86400} step={1} value={Number.isFinite(draft.auto_delete_after) ? draft.auto_delete_after : ""} onChange={e => patch({ auto_delete_after: e.target.valueAsNumber })} /><span className={styles.hint}>{t("0 lässt die Nachricht stehen. Die nächste passende Nachricht kann sie erneut auslösen.", "0 keeps the message. The next matching message can trigger it again.")}</span></label>
              <label className={styles.check}><DashboardToggle checked={draft.ignore_bots} onChange={e => patch({ ignore_bots: e.target.checked })} />{t("Bot-Nachrichten ignorieren", "Ignore bot messages")}</label>
              <label className={styles.check}><DashboardToggle checked={draft.ignore_commands} onChange={e => patch({ ignore_commands: e.target.checked })} />{t("Präfix-Befehle ignorieren", "Ignore prefix commands")}</label>
              {!numbersValid && <p className={styles.error}>{t("Erlaubt: 1–300 Sekunden Verzögerung, 1–100 Nachrichten und 0–86.400 Sekunden bis zur Löschung.", "Allowed: 1–300 seconds of delay, 1–100 messages and 0–86,400 seconds until deletion.")}</p>}
            </div></details>
          </fieldset>
        </div>
        <aside className={styles.previewColumn}><section className={styles.card}><div className={styles.heading}><h2>{t("Live-Vorschau", "Live preview")}</h2><span className={styles.badge}>{draft.payload.kind === "v2" ? "Components v2" : draft.payload.kind === "embed" ? "Embed" : t("Text", "Text")}</span></div><ComposeMessagePreview payload={draft.payload} /><p className={styles.hint}>{t("Die Vorschau sendet nichts. Beim Speichern wird die vorhandene Kopie ersetzt, wenn die Sticky-Nachricht aktiv ist.", "The preview sends nothing. Saving replaces the current copy when the sticky message is active.")}</p></section><section className={styles.help}><Check size={17} /><p>{t("CloudTIX entfernt nur seine eigene Sticky-Kopie. Dafür ist „Nachrichten verwalten“ nicht erforderlich.", "CloudTIX removes only its own sticky copy. Manage Messages is not required for that.")}</p></section></aside>
      </div>
      <AnimatedSaveBar visible={dirty || saveFeedback.saved} className={styles.saveBar}><span role="status" className="inline-flex items-center gap-2">{saveFeedback.saved && <Check size={18} className="ct-save-check" />}{saveFeedback.saved ? t("Gespeichert", "Saved") : t("Ungespeicherte Änderungen", "Unsaved changes")}</span><div><button type="button" className={styles.button} disabled={busy || saveFeedback.pending || saveFeedback.saved} onClick={() => { saveFeedback.reset(); setDraft(JSON.parse(saved)); setError(""); }}>{t("Verwerfen", "Discard")}</button><button type="button" className={`${styles.button} ${styles.primary}`} disabled={busy || saveFeedback.pending || !valid || !dirty} onClick={saveFeedback.submit} data-save-confirmed={saveFeedback.saved}>{saveFeedback.saved ? <Check size={18} className="ct-save-check" /> : <Save size={15} />}{saveFeedback.saved ? t("Gespeichert", "Saved") : t("Speichern", "Save")}</button></div></AnimatedSaveBar>
      <section className={styles.card}><div className={styles.heading}><div><h2>{t("Deine Sticky-Nachrichten", "Your sticky messages")}</h2><p>{data.entries.length} {t("Kanäle eingerichtet", "channels configured")}</p></div><button type="button" className={styles.button} disabled={busy} onClick={() => { load().catch(e => setError(e.message)); }}><RefreshCw size={14} />{t("Aktualisieren", "Refresh")}</button></div>
        {!data.entries.length ? <div className={styles.empty}><Pin size={26} /><strong>{t("Noch keine Sticky-Nachricht.", "No sticky messages yet.")}</strong><p>{t("Wähle oben einen Kanal und gestalte deine erste Nachricht.", "Choose a channel above and design your first message.")}</p></div> : <ul className={styles.entries}>{data.entries.map(entry => <li key={entry.channel_id}>
          <div className={styles.entryHeading}><Hash size={17} /><strong data-no-translate>{entry.channel_name || entry.channel_id}</strong><span className={styles.badge}>{entry.missing ? t("Kanal gelöscht", "Channel deleted") : entry.enabled ? t("Aktiv", "Active") : t("Pausiert", "Paused")}</span><span className={styles.badge}>{entry.payload.kind === "v2" ? "Components v2" : entry.payload.kind === "embed" ? "Embed" : t("Text", "Text")}</span></div>
          {(entry.missing || !entry.can_post || entry.error) && <p className={styles.error}>{entry.missing ? t("Dieser Kanal existiert nicht mehr.", "This channel no longer exists.") : translateWebsiteText(entry.error || `${t("Fehlende Kanalrechte:", "Missing channel permissions:")} ${entry.missing_permissions.join(", ")}`, language)}</p>}
          <p className={styles.excerpt} data-no-translate><DiscordEmojiText text={(entry.payload.content || entry.payload.embed?.description || entry.payload.embed?.title || entry.payload.blocks?.find(b => b.type === "text")?.text || t("Nachricht mit Medien", "Message with media")).slice(0, 240)} /></p>
          <div className={styles.entryActions}><button type="button" className={styles.button} disabled={busy || entry.missing} onClick={() => start(entry)}><Pencil size={14} />{t("Bearbeiten", "Edit")}</button><button type="button" className={styles.button} disabled={busy || entry.missing} onClick={() => entryAction(entry, "pause")}>{entry.enabled ? <Pause size={14} /> : <Play size={14} />}{entry.enabled ? t("Pausieren", "Pause") : t("Aktivieren", "Enable")}</button><button type="button" className={styles.button} disabled={busy || !entry.enabled || entry.missing || !entry.can_post || !data.module_enabled} onClick={() => entryAction(entry, "publish")}><RefreshCw size={14} />{t("Jetzt aktualisieren", "Refresh now")}</button>{entry.last_message_id && !entry.missing && <a className={styles.button} href={`https://discord.com/channels/${guildId}/${entry.channel_id}/${entry.last_message_id}`} target="_blank" rel="noreferrer"><ExternalLink size={14} />Discord</a>}<button type="button" className={`${styles.button} ${styles.danger}`} disabled={busy} onClick={() => entryAction(entry, "remove")}><Trash2 size={14} />{t("Entfernen", "Remove")}</button></div>
        </li>)}</ul>}
      </section>
    </>}
  </div>;
}

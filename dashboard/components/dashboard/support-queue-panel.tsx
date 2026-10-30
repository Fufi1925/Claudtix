"use client";
import Link from "next/link";

import { StageConfiguration } from "./operations-workspace";
import { WebsiteSelect } from "@/components/ui/website-select";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, AudioLines, Check, ChevronDown, Clock3, Headphones, Loader2, LockKeyhole, Plus, Radio, RefreshCw, Save, Settings2, Trash2, Upload, Users, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { DashboardSaveAction } from "@/components/dashboard/dashboard-page-header";
import { AnimatedSaveBar } from "@/components/ui/animated-save-bar";
import { useSaveFeedback } from "@/components/ui/use-save-feedback";

import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { useWebsiteLocale } from "@/lib/i18n/locale";

import { SERVER_ACTIVITY_COLORS, SERVER_OVERVIEW_CARD } from "@/lib/server-activity-palette";
import styles from "./support-queue.module.css";

type Slot = { start: string; end: string };
type Draft = { enabled: boolean; channel_id: string; notify_channel_id: string; staff_role_id: string; ping_role_id: string; duty_only: boolean; room_name: string; channel_prefix: string; notes_enabled: boolean; use_existing_channels: boolean; support_category_id: string; show_banner: boolean; language: "en" | "de"; schedule_enabled: boolean; timezone: string; opening_hours: Record<string, Slot[]>; volume: number };
type Kind = "open" | "closed";
const TIMEZONES = (() => {
  try { return ["UTC", ...Intl.supportedValuesOf("timeZone")]; }
  catch { return ["UTC", "Europe/Berlin", "Europe/Vienna", "Europe/Zurich", "Europe/London", "America/New_York"]; }
})();
const days = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const tabs = [{ id: "setup", label: "Einrichtung", icon: Settings2 }, { id: "notifications", label: "Benachrichtigungen", icon: Users }, { id: "hours", label: "Öffnungszeiten", icon: Clock3 }, { id: "audio", label: "Audio", icon: AudioLines }, { id: "live", label: "Live-Status", icon: Radio }];
const card = styles.card;
const field = styles.field;
const button = styles.button;
const palette = {
  "--queue-card": SERVER_OVERVIEW_CARD,
  "--queue-green": SERVER_ACTIVITY_COLORS[2],
  "--queue-blue": SERVER_ACTIVITY_COLORS[1],
  "--queue-amber": SERVER_ACTIVITY_COLORS[3],
} as React.CSSProperties;
function draftOf(data: any): Draft {
  return { enabled: !!data.enabled, channel_id: data.channel_id || "", notify_channel_id: data.notify_channel_id || "", staff_role_id: data.staff_role_id || "", ping_role_id: data.ping_role_id || "", duty_only: !!data.duty_only, room_name: data.room_name || "Support", channel_prefix: data.channel_prefix || "", notes_enabled: !!data.notes_enabled, use_existing_channels: data.use_existing_channels !== false, support_category_id: data.support_category_id || "", show_banner: data.show_banner !== false, language: data.language === "de" ? "de" : "en", schedule_enabled: !!data.schedule_enabled, timezone: data.timezone || "Europe/Berlin", opening_hours: Object.fromEntries(days.map((_, i) => [String(i), data.opening_hours?.[i] || []])), volume: data.volume ?? 35 };
}
function since(stamp: number, locale: string) {
  const minutes = Math.max(0, Math.floor((Date.now() / 1000 - stamp) / 60));
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-minutes, "minute");
}
function Switch({ checked, onChange, label, description, disabled = false }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string; disabled?: boolean }) {
  return <label className={styles.switchRow} data-disabled={disabled}>
    <span><span className={styles.switchLabel}>{label}</span><span className={styles.hint}>{description}</span></span>
    <span className={styles.switchControl}><input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} /><span aria-hidden="true" /></span>
  </label>;
}

function AudioCard({ guildId, kind, data, refresh }: { guildId: string; kind: Kind; data: any; refresh: () => Promise<void> }) {
  const tr = useWebsiteText();
  const [mode, setMode] = useState<"file" | "url">("file");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [job, setJob] = useState("");
  const [jobLabel, setJobLabel] = useState("");
  const mounted = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!job) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await api.supportQueueAudioJob(guildId, job);
        if (disposed) return;
        if (result.status === "done") {
          setJob(""); setBusy(false); setFile(null); setUrl("");
          if (input.current) input.current.value = "";
          await refresh(); toast.success(tr("Audiospur gespeichert. Sie wird automatisch übernommen."));
        } else if (result.status === "error") {
          setError(result.error || tr("Import fehlgeschlagen.")); setJob(""); setBusy(false);
        } else {
          setJobLabel(result.status === "queued" ? tr("Wartet auf Verarbeitung …") : tr("Datei wird geprüft und umgewandelt …"));
          timer = setTimeout(poll, 2000);
        }
      } catch (err: any) {
        if (!disposed) { setError(err.message || tr("Importstatus nicht erreichbar.")); setJob(""); setBusy(false); }
      }
    }
    poll();
    return () => { disposed = true; clearTimeout(timer); };
  }, [job, guildId, refresh, tr]);
  const track = data.audio?.[kind];
  const premium = !!data.premium;
  const standard = kind === "open" ? "/warteraum.mp3" : "/support-closed.mp3";
  async function upload() {
    setError(""); setBusy(true); setJobLabel(tr("Upload wird vorbereitet …"));
    try {
      let payload: { url?: string; base64?: string; name: string };
      if (mode === "url") {
        if (!url.trim().startsWith("https://")) throw new Error(tr("Bitte einen direkten HTTPS-Audiolink eingeben."));
        payload = { url: url.trim(), name: tr("Audio aus Link") };
      } else {
        if (!file) throw new Error(tr("Wähle zuerst eine Audiodatei aus."));
        if (file.size > 8 * 1024 * 1024) throw new Error(tr("Die Datei darf höchstens 8 MiB groß sein."));
        const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.onerror = () => reject(new Error(tr("Datei konnte nicht gelesen werden."))); reader.readAsDataURL(file); });
        payload = { base64, name: file.name };
      }
      const result = await api.supportQueueAudioImport(guildId, kind, payload);
      if (mounted.current) setJob(result.id);
    } catch (err: any) { if (mounted.current) { setError(err.message || tr("Import fehlgeschlagen.")); setBusy(false); } }
  }
  async function reset() {
    setBusy(true); setError("");
    try { await api.supportQueueAudioReset(guildId, kind); await refresh(); toast.success(tr("Standard-Audio wiederhergestellt.")); }
    catch (err: any) { setError(err.message); }
    finally { if (mounted.current) setBusy(false); }
  }
  return <section className={cn(card, styles.audioCard)} data-tone={kind === "open" ? "green" : "blue"}>
    <div className={styles.cardHeading}>
      <span className={styles.icon}><AudioLines size={19} /></span>
      <div><p className={styles.eyebrow}>{kind === "open" ? tr("Support geöffnet") : tr("Support geschlossen")}</p><h3>{kind === "open" ? tr("Wartemusik") : tr("Schließungsansage")}</h3></div>
    </div>
    <p className={styles.hint}>{kind === "open" ? tr("Läuft in Schleife, solange jemand wartet.") : tr("Die Standardansage ist auf Englisch. Außerhalb der Öffnungszeiten wird das Team nicht erwähnt.")}</p>
    <div className={styles.player}>
      <div className={styles.trackHeading}><span className={styles.trackName}>{track?.custom ? track.name : tr("CloudTIX Standard")}</span><span className={styles.badge}>{track?.active ? tr("Eigene Spur aktiv") : tr("Standard aktiv")}</span></div>
      <audio key={`${track?.preview}-${track?.updated_at}-${premium}`} controls preload="none" src={track?.custom && premium ? `${track.preview}?v=${track.updated_at || 0}` : standard} aria-label={kind === "open" ? tr("Wartemusik anhören") : tr("Schließungsansage anhören")} />
      {track?.custom && !track.active && <p className={styles.hint}>{tr("Die eigene Datei bleibt gespeichert. Ohne aktives Premium spielt der Bot die Standardspur.")}</p>}
    </div>
    <div className={styles.customAudio}>
      <div className={styles.trackHeading}><h4 className={styles.inlineTitle}>{premium ? <Upload size={15} /> : <LockKeyhole size={15} />}{tr("Eigenes Audio")}</h4><span className={styles.badge}>Premium</span></div>
      {premium ? <>
        <div className={styles.modeSwitch}>{(["file", "url"] as const).map(v => <button type="button" key={v} onClick={() => setMode(v)} disabled={busy} aria-pressed={mode === v}>{v === "file" ? tr("Datei hochladen") : tr("HTTPS-Link")}</button>)}</div>
        {mode === "file" ? <div className={styles.filePicker}>
          <input ref={input} type="file" accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.webm" disabled={busy} onChange={e => setFile(e.target.files?.[0] || null)} className="sr-only" aria-label={tr("Eigene Audiodatei auswählen")} />
          <button type="button" className={button} disabled={busy} onClick={() => input.current?.click()}><Upload size={15} />{tr("Datei auswählen")}</button><span>{file?.name || tr("Keine Datei ausgewählt")}</span>
        </div> : <input className={field} type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…/audio.mp3" disabled={busy} aria-label={tr("Direkter HTTPS-Audiolink")} />}
        <p className={styles.hint}>{tr("Bis 8 MiB · 10 Minuten · MP3, WAV, OGG, FLAC, M4A, AAC, WebM")}</p>
        <button type="button" className={cn(button, styles.fullWidth)} onClick={upload} disabled={busy || (mode === "file" ? !file : !url.trim())}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}{busy ? tr(jobLabel) || tr("Bitte warten …") : tr("Audiospur übernehmen")}</button>
      </> : <p className={styles.hint}>{tr("Mit Premium ersetzt du die Standardspur durch eine eigene Datei oder einen direkten Audiolink.")}</p>}
      {error && <p role="alert" className={styles.errorText}>{tr(error)}</p>}
    </div>
    {track?.custom && <button type="button" disabled={busy} className={cn(button, styles.resetAudio)} onClick={reset}><RefreshCw size={14} />{tr("Standard wiederherstellen")}</button>}
  </section>;
}

export function SupportQueuePanel({ guildId }: { guildId: string }) {
  const tr = useWebsiteText();
  const locale = useWebsiteLocale();
  const [data, setData] = useState<any>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState("");
  const [tab, setTab] = useState("setup");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const editing = useRef(false);
  const refresh = useCallback(async () => {
    const result = await api.supportQueue(guildId);
    setData(result);
    // External module switches should update a pristine form, never an edited draft.
    if (!editing.current) {
      const next = draftOf(result);
      setDraft(next);
      setSaved(JSON.stringify(next));
    }
  }, [guildId]);
  useEffect(() => {
    let disposed = false;
    setLoading(true); setError("");
    api.supportQueue(guildId).then(result => { if (!disposed) { setData(result); const d = draftOf(result); setDraft(d); setSaved(JSON.stringify(d)); } }).catch(err => { if (!disposed) setError(err.message || "Warteraum konnte nicht geladen werden."); }).finally(() => { if (!disposed) setLoading(false); });
    const timer = setInterval(() => { if (!document.hidden) refresh().catch(() => {}); }, 15000);
    return () => { disposed = true; clearInterval(timer); };
  }, [guildId, refresh]);
  const dirty = !!draft && JSON.stringify(draft) !== saved;
  const saveFeedback = useSaveFeedback(Number(dirty), saving, save);
  editing.current = dirty;
  useEffect(() => { if (!dirty) return; const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; }; window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn); }, [dirty]);
  function patch(values: Partial<Draft>) { setDraft(prev => prev ? { ...prev, ...values } : prev); }
  async function save() {
    if (!draft) return;
    setSaving(true); setError("");
    try { const result = await api.supportQueueSave(guildId, draft); setData(result); const d = draftOf(result); setDraft(d); setSaved(JSON.stringify(d)); toast.success(tr("Warteraum gespeichert. Die Einstellungen sind jetzt aktiv.")); }
    catch (err: any) { setError(err.message || tr("Speichern fehlgeschlagen.")); }
    finally { setSaving(false); }
  }
  async function reconnect() {
    setReconnecting(true);
    try { await api.supportQueueReconnect(guildId); await refresh(); toast.success(data?.waiting?.length ? tr("Voice-Verbindung wird neu aufgebaut.") : tr("Bereit. Der Bot verbindet sich, sobald jemand wartet.")); }
    catch (err: any) { toast.error(tr(err.message)); }
    finally { setReconnecting(false); }
  }
  if (loading) return <div data-no-translate className={styles.page} style={palette}><div className={cn(card, styles.loading)} role="status"><Loader2 size={18} className="animate-spin" />{tr("Warteraum wird geladen …")}</div></div>;
  if (!draft || !data) return <div data-no-translate className={styles.page} style={palette}><div className={card}><p role="alert" className={styles.errorText}>{tr(error)}</p><button type="button" className={button} onClick={() => window.location.reload()}>{tr("Erneut laden")}</button></div></div>;
  const voice = data.voice_channels?.find((v: any) => v.id === draft.channel_id);
  const notify = data.text_channels?.find((v: any) => v.id === draft.notify_channel_id);
  const botAdministrator = data.bot_administrator === true;
  const live = data.runtime || {};
  const isOpen = !!data.opening?.is_open;
  const updateSlots = (day: number, slots: Slot[]) => patch({ opening_hours: { ...draft.opening_hours, [day]: slots } });
  const waitingCount = data.waiting?.length || 0;
  const supportEnabled = data.enabled && data.module_enabled;
  const changeTab = (next: string) => {
    setTab(next);
    requestAnimationFrame(() => document.getElementById(`support-tab-${next}`)?.focus());
  };
  const handleTabKey = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault(); changeTab(tabs[next].id);
  };
  return <div data-no-translate className={styles.page} style={palette}>
    <DashboardSaveAction count={Number(dirty)} onSave={save} busy={saving} feedback={saveFeedback} className={cn(button, styles.primary)} fallbackOnly={false} />
    {error && <div role="alert" className={styles.alert}><AlertTriangle size={18} />{tr(error)}</div>}
    <div className={styles.metrics} aria-label={tr("Live-Status")}>
      {[
        { label: "Support", value: !supportEnabled ? tr("Ausgeschaltet") : isOpen ? tr("Geöffnet") : tr("Geschlossen"), icon: Headphones, tone: supportEnabled && isOpen ? "green" : "neutral" },
        { label: tr("Warteschlange"), value: `${waitingCount} ${tr(waitingCount === 1 ? "Person" : "Personen")}`, icon: Users, tone: "blue" },
        { label: tr("Voice-Verbindung"), value: live.connected ? tr("Verbunden") : live.state === "error" ? tr("Prüfung nötig") : live.state === "connecting" ? tr("Verbindet …") : tr("Bereit"), icon: Radio, tone: live.state === "error" ? "amber" : live.connected ? "green" : "neutral" },
        { label: tr("Nächster Wechsel"), value: data.opening?.next_change ? new Date(data.opening.next_change * 1000).toLocaleString(locale, { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: data.timezone }) : data.schedule_enabled ? tr("Kein Wechsel") : tr("Immer geöffnet"), icon: Clock3, tone: "blue" },
      ].map(item => <div key={item.label} className={styles.metric} data-tone={item.tone}><item.icon size={17} /><span>{item.label}</span><strong>{item.value}</strong></div>)}
    </div>
    {!data.module_enabled && <div className={styles.notice}><AlertTriangle size={17} /><p>{tr("Das Modul ist ausgeschaltet. Aktiviere es oben, damit der Warteraum läuft. Deine Einstellungen bleiben gespeichert.")}</p></div>}
    <div className={styles.tabs} role="tablist" aria-label={tr("Warteraum-Bereiche")}>{tabs.map((item, index) => <button type="button" key={item.id} id={`support-tab-${item.id}`} aria-controls={`support-panel-${item.id}`} role="tab" tabIndex={tab === item.id ? 0 : -1} aria-selected={tab === item.id} onClick={() => setTab(item.id)} onKeyDown={e => handleTabKey(e, index)}><item.icon size={17} />{tr(item.label)}{item.id === "live" && waitingCount > 0 && <span>{waitingCount}</span>}</button>)}</div>
    <div role="tabpanel" id={`support-panel-${tab}`} aria-labelledby={`support-tab-${tab}`} tabIndex={0} className={styles.tabPanel}>
      <fieldset disabled={saving} className={styles.fieldset}>
      {tab === "setup" && <div className={styles.setupGrid}>
        <section className={card}>
          <div className={styles.cardHeading}><span className={styles.icon}><Settings2 size={19} /></span><div><h3>{tr("Einrichtung")}</h3><p>{tr("Kanal auswählen, Team verbinden, fertig.")}</p></div></div>
          <div className={styles.formGroup}><label htmlFor="support-room-name">{tr("Name des Raums")}<span>{draft.room_name.length} / 100</span></label><input id="support-room-name" className={field} maxLength={100} value={draft.room_name} onChange={e => patch({ room_name: e.target.value })} /><p className={styles.hint}>{tr("Name in den Fallkarten und in automatisch erstellten Supportkanälen.")}</p></div>
          <Switch checked={draft.enabled} onChange={v => patch({ enabled: v })} label={tr("Support-Warteraum aktivieren")} description={tr("Der Bot kommt dazu, sobald ein Mitglied den gewählten Sprachkanal betritt.")} />
          <div className={styles.formGroup}><label htmlFor="support-voice">{tr("Warteraum-Sprachkanal")}</label><WebsiteSelect id="support-voice" className={field} value={draft.channel_id} onChange={e => patch({ channel_id: e.target.value })}><option value="">{tr("Sprachkanal auswählen")}</option>{data.voice_channels?.map((c: any) => <option key={c.id} value={c.id}>{c.category ? `${c.category} / ` : ""}{c.name}{!botAdministrator && (!c.can_join || !c.can_speak) ? tr(" · Rechte fehlen") : ""}</option>)}</WebsiteSelect>
            {voice && !botAdministrator && (!voice.can_join || !voice.can_speak) && <p className={styles.warning}>{tr("Der Bot benötigt Kanal ansehen, Verbinden und Sprechen.")}</p>}
            {!voice && draft.channel_id && <p className={styles.warning}>{tr("Der gespeicherte Kanal existiert nicht mehr. Bitte neu auswählen.")}</p>}
          </div>
          <div className={styles.optionGroup}>
            <h4>{tr("Supportkanäle")}</h4>
            <Switch checked={draft.use_existing_channels} onChange={v => patch({ use_existing_channels: v })} label={tr("Vorhandene Kanäle verwenden")} description={tr("Der Nutzer wird in den Sprachkanal des Supporters verschoben. Ausgeschaltet: CloudTIX erstellt einen privaten Kanal für den Fall und verschiebt beide Teilnehmer dorthin.")} />
            <div className={styles.formGroup}><label htmlFor="support-category">{tr("Support-Kategorie")}<span>{draft.use_existing_channels ? tr("Optional") : tr("Erforderlich")}</span></label><WebsiteSelect id="support-category" className={field} value={draft.support_category_id} onChange={e => patch({ support_category_id: e.target.value })}><option value="">{tr("Kategorie auswählen")}</option>{data.categories?.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</WebsiteSelect><p className={styles.hint}>{tr("Vorhandene Kanäle werden auf diese Kategorie begrenzt, wenn ausgewählt. Automatische Kanäle werden hier erstellt und nach Fallende gelöscht, sobald sie leer sind.")}</p></div>
            <div className={styles.formGroup}><label htmlFor="support-prefix">{tr("Support-Kanalpräfix")}<span>{draft.channel_prefix.length} / 50</span></label><input id="support-prefix" className={field} maxLength={50} disabled={draft.use_existing_channels} value={draft.channel_prefix} onChange={e => patch({ channel_prefix: e.target.value })} placeholder="│ " /><p className={styles.hint}>{tr("Nur für automatisch erstellte Kanäle. Vorhandene Kanäle werden nicht umbenannt.")}</p></div>
            {!draft.use_existing_channels && <p className={styles.hint}>{tr("Beispiel")}: <strong>{`${draft.channel_prefix}${draft.room_name || "Support"} · A1B2`.slice(0, 100)}</strong></p>}
          </div>
          <button type="button" className={button} onClick={() => changeTab("notifications")}>{tr("Benachrichtigungskanal einrichten")}<ArrowRight size={16} /></button>
        </section>
        <aside className={styles.aside}>
          <section className={card} data-tone="blue"><div className={styles.cardHeading}><span className={styles.icon}><Check size={19} /></span><div><h3>{tr("Deine nächsten Schritte")}</h3><p>{tr("Alles für deinen Empfang an einem Ort.")}</p></div></div>
            <ol className={styles.steps}>
              <li><span data-complete={!!draft.channel_id}>{draft.channel_id ? <Check size={14} /> : "1"}</span><div><strong>{tr("Warteraum wählen")}</strong><p>{voice?.name || tr("Wähle deinen Sprachkanal im Formular.")}</p></div></li>
              <li><span data-complete={draft.schedule_enabled}>{draft.schedule_enabled ? <Check size={14} /> : "2"}</span><div><button type="button" onClick={() => changeTab("hours")}>{tr("Öffnungszeiten festlegen")}<ArrowRight size={14} /></button><p>{draft.schedule_enabled ? draft.timezone : tr("Aktuell rund um die Uhr geöffnet.")}</p></div></li>
              <li><span>3</span><div><button type="button" onClick={() => changeTab("audio")}>{tr("Audio anhören")}<ArrowRight size={14} /></button><p>{tr("Zwei Standardspuren sind bereits bereit.")}</p></div></li>
            </ol>
          </section>
          <details className={cn(card, styles.details)}><summary>{tr("So läuft dein Support")}<ChevronDown size={16} /></summary><div><p>{tr("Ein Mitglied betritt den Warteraum. CloudTIX verbindet sich automatisch.")}</p><p>{tr("Der Zeitplan entscheidet: Wartemusik bei geöffnetem Support, Schließungsansage außerhalb der Zeiten.")}</p><p>{tr("Bei geöffnetem Support entsteht pro Nutzer ein Fall im Benachrichtigungskanal. Das Team übernimmt direkt an der Fallnachricht.")}</p><p>{tr("Übernehmen verschiebt den Nutzer zum Supporter. Verlässt er den Warteraum vorher, wird der Fall abgebrochen. Nach Beginn beendet Verlassen des Supportkanals den Fall. Zusätzliche Erinnerungsnachrichten entfallen.")}</p></div></details>
        </aside>
      </div>}
      {tab === "notifications" && <div className={styles.setupGrid}>
        <section className={card}>
          <div className={styles.cardHeading}><span className={styles.icon}><Users size={19} /></span><div><h3>{tr("Supportfälle & Benachrichtigungen")}</h3><p>{tr("Alle Aktionen direkt an einer dauerhaft aktualisierten Nachricht.")}</p></div></div>
          <div className={styles.formGroup}><label htmlFor="support-notify">{tr("Benachrichtigungskanal")}<span>{tr("Optional")}</span></label><WebsiteSelect id="support-notify" className={field} value={draft.notify_channel_id} onChange={e => patch({ notify_channel_id: e.target.value })}><option value="">{tr("Keine Team-Meldungen")}</option>{data.text_channels?.map((c: any) => <option key={c.id} value={c.id}># {c.name}{!botAdministrator && !c.can_send ? tr(" · Schreibrecht fehlt") : ""}</option>)}</WebsiteSelect><p className={styles.hint}>{tr("Ein Supportfall erhält genau eine Nachricht. Übernahme, Übertragung, Kommentare und Abschluss aktualisieren dieselbe Nachricht.")}</p>{notify && !botAdministrator && !notify.can_send && <p className={styles.warning}>{tr("Prüfe Kanal ansehen, Nachrichten senden, Nachrichtenverlauf lesen und Dateien anhängen.")}</p>}</div>
          <div className={styles.formGroup}><label htmlFor="support-role">{tr("Support-Team-Rolle")}<span>{tr("Optional")}</span></label><WebsiteSelect id="support-role" className={field} value={draft.staff_role_id} onChange={e => patch({ staff_role_id: e.target.value })}><option value="">{tr("Nur Serverleitung")}</option>{data.roles?.map((r: any) => <option key={r.id} value={r.id}>@ {r.name}</option>)}</WebsiteSelect></div>
          <p className={styles.hint}>{tr("Diese Rolle darf Fälle übernehmen und kommentieren. Die Serverleitung behält Zugriff.")}</p>
          <div className={styles.formGroup}><label htmlFor="support-ping-role">{tr("Ping-Rolle")}<span>{tr("Optional")}</span></label><WebsiteSelect id="support-ping-role" className={field} value={draft.ping_role_id} onChange={e => patch({ ping_role_id: e.target.value })}><option value="">{tr("Keine Rolle erwähnen")}</option>{data.roles?.filter((r: any) => !r.managed).map((r: any) => <option key={r.id} value={r.id}>@ {r.name}</option>)}</WebsiteSelect><p className={styles.hint}>{tr("Ohne Duty-Modus wird diese Rolle beim ersten Versand eines neuen Falls erwähnt.")}</p></div>
          <div className={styles.optionGroup}>
            <h4>{tr("Duty-Modus")}</h4>
            <Switch checked={draft.duty_only} onChange={v => patch({ duty_only: v })} label={tr("Nur Teammitglieder mit aktiver Schicht benachrichtigen")} description={tr("Erwähnt eingecheckte Support-Teammitglieder einzeln. Pausierende und ausgecheckte Mitglieder erhalten keinen Ping. Eine gewählte Ping-Rolle grenzt die Empfänger zusätzlich ein.")} />
            {draft.duty_only && <p className={styles.hint}>{tr("Ohne passende aktive Schicht wird der Fall ohne Ping erstellt. Pro Fall werden höchstens 75 verfügbare Teammitglieder erwähnt.")}</p>}
            {draft.duty_only && !data.shifts_enabled && <p className={styles.warning}>{tr("Das Schichtsystem ist ausgeschaltet. Aktiviere es, damit der Duty-Modus Teammitglieder benachrichtigen kann.")}</p>}
            <a className={button} href={`/dashboard/guild/${guildId}/shifts`}>{tr("Schichtsystem einrichten")}<ArrowRight size={15} /></a>
          </div>
          <div className={styles.optionGroup}>
            <h4>{tr("Support-Notizen")}</h4>
            <Switch checked={draft.notes_enabled} onChange={v => patch({ notes_enabled: v })} label={tr("Notizthread pro Supportfall erstellen")} description={tr("Erstellt einen Thread direkt an der Fallnachricht. Der Thread übernimmt den Zugriff des Benachrichtigungskanals und ist über die Fallkarte erreichbar.")} />
            {draft.notes_enabled && !botAdministrator && <p className={styles.hint}>{tr("Zusätzlich benötigt: Öffentliche Threads erstellen und Nachrichten in Threads senden. Nutze einen privaten Teamkanal für interne Notizen.")}</p>}
          </div>
          <div className={styles.optionGroup}>
            <div className={styles.trackHeading}><h4 className={styles.inlineTitle}>{!data.banner_customizable && <LockKeyhole size={15} />}{tr("Kleines Nachrichtenbanner")}</h4><span className={styles.badge}>Premium</span></div>
            <Switch checked={data.banner_customizable ? draft.show_banner : !!data.banner_effective} disabled={!data.banner_customizable} onChange={v => patch({ show_banner: v })} label={tr("CloudTIX-Banner anzeigen")} description={tr("Zeigt die kleine animierte Fußzeile in Supportfall-Nachrichten und Bewertungs-DMs. Bestehende Nachrichten werden beim Speichern aktualisiert.")} />
            {!data.banner_customizable && <p className={styles.hint}>{tr("Nur Premium-Server können das kleine Banner ein- oder ausschalten.")}</p>}
          </div>
          <div className={styles.formGroup}><p className={styles.hint}>{tr("Fallnachrichten und zugehörige Bewertungs-DMs folgen der Server-Sprache im")} <Link href={`/dashboard/guild/${guildId}/setup`}>Setup</Link>.</p></div>
          <p className={styles.hint}>{botAdministrator ? (locale.startsWith("de") ? "Administrator ist aktiv. Die benötigten Kanal-, Rollen- und Threadrechte sind damit bereits abgedeckt." : "Administrator is enabled. Required channel, role and thread permissions are already included.") : tr("Benötigte Kanalrechte: Kanal ansehen, Nachrichten senden, Nachrichtenverlauf lesen und Dateien anhängen.")}</p>
          {data.notification_error && <p role="alert" className={styles.warning}>{tr(data.notification_error)}</p>}
        </section>
        <aside className={styles.aside}>
          <section className={card}><h3>{tr("Ein Fall, eine Nachricht")}</h3><ol className={styles.steps}>
            <li><span>1</span><div><strong>{tr("Neu")}</strong><p>{tr("Fall-ID, Nutzer, Erstellungszeit und Übernehmen-Button.")}</p></div></li>
            <li><span>2</span><div><strong>{tr("In Bearbeitung")}</strong><p>{tr("Supporter und Sprachkanal sowie Schließen, Übertragen und Kommentar hinzufügen.")}</p></div></li>
            <li><span>3</span><div><strong>{tr("Beendet oder abgebrochen")}</strong><p>{tr("Der Status wird am ursprünglichen Fall aktualisiert. Nach Abschluss erhält der Nutzer eine Bewertungs-DM; Sterne und Feedback bearbeiten dieselbe DM.")}</p></div></li>
          </ol><p className={styles.hint}>{tr("Jeder neue Supportfall erhält eine eigene Nachricht. Statuswechsel senden keine zusätzlichen Kanalnachrichten.")}</p></section>
        </aside>
      </div>}
      {tab === "hours" && <section className={card}>
        <div className={styles.cardHeading}><span className={styles.icon}><Clock3 size={19} /></span><div><h3>{tr("Öffnungszeiten")}</h3><p>{tr("Lege fest, wann dein Team erreichbar ist.")}</p></div></div>
        <Switch checked={draft.schedule_enabled} onChange={v => patch({ schedule_enabled: v })} label={tr("Öffnungszeiten verwenden")} description={tr("Ohne Zeitplan ist der Support rund um die Uhr geöffnet.")} />
        <div className={styles.scheduleTools}><div className={styles.formGroup}><label htmlFor="support-zone">{tr("Zeitzone")}</label><WebsiteSelect id="support-zone" searchable value={draft.timezone} onChange={e => patch({ timezone: e.target.value })} className={field}>{[...new Set([draft.timezone, ...TIMEZONES])].filter(Boolean).map(z => <option key={z} value={z}>{z}</option>)}</WebsiteSelect></div><button type="button" className={button} onClick={() => patch({ opening_hours: Object.fromEntries(days.map((_, i) => [i, i < 5 ? [{ start: "09:00", end: "18:00" }] : []])) })}>{tr("Mo–Fr 09–18 Uhr übernehmen")}</button></div>
        <div className={styles.week} data-disabled={!draft.schedule_enabled}>{days.map((day, index) => <div key={day} className={styles.day}>
          <strong>{tr(day)}</strong><div className={styles.slots}>{!draft.opening_hours[index]?.length && <span className={styles.closed}>{tr("Geschlossen")}</span>}{draft.opening_hours[index]?.map((slot, n) => <div key={n} className={styles.slot}>
            <input aria-label={`${tr(day)} ${tr("Beginn")} ${n + 1}`} className={field} type="time" value={slot.start} onChange={e => updateSlots(index, draft.opening_hours[index].map((s, k) => k === n ? { ...s, start: e.target.value } : s))} /><span aria-hidden="true">–</span><input aria-label={`${tr(day)} ${tr("Ende")} ${n + 1}`} className={field} type="text" inputMode="numeric" placeholder="18:00" maxLength={5} value={slot.end} onChange={e => updateSlots(index, draft.opening_hours[index].map((s, k) => k === n ? { ...s, end: e.target.value } : s))} /><button type="button" className={styles.iconButton} aria-label={`${tr(day)}: ${tr("Zeitfenster entfernen")}`} onClick={() => updateSlots(index, draft.opening_hours[index].filter((_, k) => k !== n))}><Trash2 size={16} /></button>
          </div>)}</div><button type="button" className={cn(button, styles.addSlot)} aria-label={`${tr(day)}: ${tr("Zeitfenster hinzufügen")}`} disabled={(draft.opening_hours[index]?.length || 0) >= 4} onClick={() => updateSlots(index, [...(draft.opening_hours[index] || []), { start: "09:00", end: "18:00" }])}><Plus size={15} /><span>{tr("Zeitfenster")}</span></button>
        </div>)}</div>
        <details className={styles.scheduleHelp}><summary>{tr("Über Nacht und ganztägig öffnen")}<ChevronDown size={15} /></summary><p>{tr("Bis zu vier Zeitfenster je Tag. Ein Ende vor dem Beginn bedeutet: bis zum nächsten Morgen. 00:00–24:00 öffnet den ganzen Tag. Tage ohne Zeitfenster bleiben geschlossen. Sommer- und Winterzeit richten sich nach der Zeitzone.")}</p></details>
      </section>}
      {tab === "audio" && <div className={styles.audioSection}>
        <section className={cn(card, styles.volumeCard)}><div><label htmlFor="support-volume"><Volume2 size={18} />{tr("Lautstärke im Sprachkanal")}</label><p className={styles.hint}>{tr("Gilt für Wartemusik und Schließungsansage.")}</p></div><div className={styles.volumeControl}><input id="support-volume" type="range" min={0} max={100} value={draft.volume} onChange={e => patch({ volume: Number(e.target.value) })} /><output htmlFor="support-volume">{draft.volume}%</output></div></section>
        <div className={styles.audioGrid}><AudioCard guildId={guildId} kind="open" data={data} refresh={refresh} /><AudioCard guildId={guildId} kind="closed" data={data} refresh={refresh} /></div>
        <p className={styles.hint}>{tr("Audioimporte werden direkt gespeichert. Lautstärke und Zeitplan über „Änderungen speichern“ übernehmen.")}</p>
      </div>}
      {tab === "live" && <div className={styles.liveGrid}>
        <section className={card}><div className={styles.cardHeading}><span className={styles.icon}><Users size={19} /></span><div><h3>{tr("Wer gerade wartet")}</h3><p>{tr("Aktualisiert sich alle 15 Sekunden.")}</p></div><span className={styles.count}>{waitingCount}</span></div>
          {waitingCount ? <ol className={styles.waitingList}>{data.waiting.map((person: any, index: number) => <li key={person.user_id}><span className={styles.position}>{index + 1}</span><div><strong>{person.name}</strong><span>{person.user_id}</span></div><time>{since(person.since, locale)}</time></li>)}</ol> : <div className={styles.empty}><Users size={28} /><strong>{tr("Gerade wartet niemand.")}</strong><p>{tr("Sobald jemand den Warteraum betritt, erscheint die Person hier.")}</p></div>}
          <p className={styles.hint}>{tr("Nach einem Neustart beginnt die angezeigte Wartezeit neu.")}</p>
        </section>
        <section className={card} data-tone="blue"><div className={styles.cardHeading}><span className={styles.icon}><Radio size={19} /></span><div><h3>{tr("Verbindung & Diagnose")}</h3><p>{tr("Prüfe die Voraussetzungen für deinen Warteraum.")}</p></div></div>
          <ul className={styles.checkList}>{[{ label: tr("Voice-Pakete & FFmpeg"), ok: live.dependencies_ready }, { label: tr("Warteraum ansehen & betreten"), ok: !!voice?.can_join }, { label: tr("Im Warteraum sprechen"), ok: !!voice?.can_speak }, { label: tr("Discord-Verbindung"), ok: live.connected }].map(item => <li key={item.label}><span data-ok={!!item.ok}>{item.ok ? <Check size={14} /> : <span />}</span>{item.label}</li>)}</ul>
          <p className={styles.runtime} data-error={live.state === "error"}>{tr(live.detail || "")}</p>
          <button type="button" className={cn(button, styles.fullWidth)} disabled={reconnecting || dirty || !supportEnabled} onClick={reconnect}><RefreshCw size={16} className={reconnecting ? "animate-spin" : ""} />{tr("Verbindung neu aufbauen")}</button>
          {dirty && <p className={styles.hint}>{tr("Speichere zuerst deine Änderungen.")}</p>}
          <details className={styles.scheduleHelp}><summary>{tr("Hinweise zur Voice-Verbindung")}<ChevronDown size={15} /></summary><p>{tr("Der Bot verbindet sich, wenn jemand wartet, und verlässt einen leeren Warteraum. Discord erlaubt pro Bot und Server eine Voice-Verbindung. Eine laufende Musiksitzung in einem anderen Kanal hat Vorrang.")}</p></details>
        </section>
      </div>}
      </fieldset>
      <StageConfiguration guildId={guildId} module="supportqueue" config={draft} />
    </div>
    <AnimatedSaveBar visible={dirty || saveFeedback.saved} className={styles.saveBar}><span role="status">{saveFeedback.saved ? <Check size={18} className="ct-save-check" /> : <i />}{tr(saveFeedback.saved ? "Gespeichert" : "Ungespeicherte Änderungen")}</span><div><button type="button" className={button} disabled={saving || saveFeedback.pending || saveFeedback.saved} onClick={() => { saveFeedback.reset(); setDraft(JSON.parse(saved)); setError(""); }}>{tr("Verwerfen")}</button><button type="button" className={cn(button, styles.primary)} disabled={saving || saveFeedback.pending || !dirty} onClick={saveFeedback.submit} data-save-confirmed={saveFeedback.saved}>{saveFeedback.saved ? <Check size={18} className="ct-save-check" /> : saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{tr(saveFeedback.saved ? "Gespeichert" : "Speichern")}</button></div></AnimatedSaveBar>
  </div>;
}

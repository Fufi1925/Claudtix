"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  AlertCircle, ArrowRight, AudioLines, Bell, CalendarDays, Check, ChevronDown, Clock3,
  Headphones, Loader2, LockKeyhole, Pause, Play, Plus, Radio, RefreshCw, Save,
  Settings2, Trash2, Upload, Users, Volume2, type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { cn } from "@/lib/utils";
import { AnimatedSaveBar } from "@/components/ui/animated-save-bar";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { useSaveFeedback } from "@/components/ui/use-save-feedback";
import { WebsiteSelect } from "@/components/ui/website-select";
import { DashboardSaveAction } from "./dashboard-page-header";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DateTimePicker } from "./date-time-picker";
import { OperationsWorkspace, StageConfiguration } from "./operations-workspace";
import { useUnsavedGuard } from "./save-bar";
import styles from "./support-queue.module.css";

type Slot = { start: string; end: string };
type Draft = {
  enabled: boolean; channel_id: string; notify_channel_id: string; staff_role_id: string;
  ping_role_id: string; duty_only: boolean; room_name: string; channel_prefix: string;
  notes_enabled: boolean; use_existing_channels: boolean; support_category_id: string;
  show_banner: boolean; language: "en" | "de"; schedule_enabled: boolean;
  timezone: string; opening_hours: Record<string, Slot[]>; volume: number;
};
type Kind = "open" | "closed";
type Named = { id: string; name: string };
type Queue = Partial<Draft> & {
  voice_channels: (Named & { category?: string; can_join: boolean; can_speak: boolean })[];
  text_channels: (Named & { can_send: boolean })[];
  roles: (Named & { managed?: boolean })[];
  categories: Named[];
  bot_administrator: boolean;
  module_enabled: boolean;
  shifts_enabled: boolean;
  premium: boolean;
  banner_effective: boolean;
  banner_customizable: boolean;
  notification_error?: string;
  waiting: { user_id: string; name: string; since: number }[];
  opening?: { is_open?: boolean; next_change?: number };
  runtime?: { connected?: boolean; state?: string; dependencies_ready?: boolean; detail?: string };
  audio?: Record<Kind, { custom: boolean; active: boolean; name: string; preview?: string; updated_at: number }>;
};
type Settings = { draft: Draft; patch: (values: Partial<Draft>) => void };
type Tab = "setup" | "notifications" | "hours" | "audio" | "appointments" | "live";

const TIMEZONES = (() => {
  try { return ["UTC", ...Intl.supportedValuesOf("timeZone")]; }
  catch { return ["UTC", "Europe/Berlin", "Europe/Vienna", "Europe/Zurich", "Europe/London", "America/New_York"]; }
})();
const days = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const card = styles.card;
const field = styles.field;
const button = styles.button;

function useCopy() {
  const { language } = useLanguage();
  return (de: string, en: string) => language === "en" ? en : de;
}

function draftOf(data: Queue): Draft {
  return {
    enabled: !!data.enabled,
    channel_id: data.channel_id || "",
    notify_channel_id: data.notify_channel_id || "",
    staff_role_id: data.staff_role_id || "",
    ping_role_id: data.ping_role_id || "",
    duty_only: !!data.duty_only,
    room_name: data.room_name || "Support",
    channel_prefix: data.channel_prefix || "",
    notes_enabled: !!data.notes_enabled,
    use_existing_channels: data.use_existing_channels !== false,
    support_category_id: data.support_category_id || "",
    show_banner: data.show_banner !== false,
    language: data.language === "de" ? "de" : "en",
    schedule_enabled: !!data.schedule_enabled,
    timezone: data.timezone || "Europe/Berlin",
    opening_hours: Object.fromEntries(days.map((_, i) => [String(i), data.opening_hours?.[i] || []])),
    volume: data.volume ?? 35,
  };
}

function Heading({ icon: Icon, children, detail }: { icon: LucideIcon; children: ReactNode; detail?: string }) {
  return <div className={styles.cardHeading}>
    <Icon size={20} aria-hidden />
    <div><h2>{children}</h2>{detail && <p>{detail}</p>}</div>
  </div>;
}

function Switch({ checked, onChange, label, description, disabled = false }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description: string; disabled?: boolean;
}) {
  return <label className={styles.switchRow} data-disabled={disabled}>
    <span><strong>{label}</strong><span className={styles.hint}>{description}</span></span>
    <DashboardToggle checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
  </label>;
}

function Help({ title, children }: { title: string; children: ReactNode }) {
  return <details className={styles.help}>
    <summary>{title}<ChevronDown size={16} aria-hidden /></summary>
    <div className={styles.hint}>{children}</div>
  </details>;
}

const clock = (v: number) => Math.floor(v / 60) + ":" + String(Math.floor(v % 60)).padStart(2, "0");

function Preview({ src, label, active, onPlay }: {
  src: string; label: string; active: boolean; onPlay: (player: HTMLAudioElement) => void;
}) {
  const t = useCopy();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const player = audio.current;
    if (!active) player?.pause();
    return () => player?.pause();
  }, [active]);

  async function toggle() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) { player.pause(); return; }
    setLoading(true);
    if (failed) { setFailed(false); player.load(); }
    try { await player.play(); }
    catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
    } finally { setLoading(false); }
  }

  return <>
    <audio ref={audio} src={src} preload="none" hidden
      onPlay={event => { onPlay(event.currentTarget); setPlaying(true); }}
      onPause={() => setPlaying(false)}
      onEnded={() => { setPosition(0); setPlaying(false); }}
      onTimeUpdate={event => setPosition(event.currentTarget.currentTime)}
      onDurationChange={event => {
        const length = event.currentTarget.duration;
        if (Number.isFinite(length)) setDuration(length);
      }} />
    <div className={styles.transport}>
      <button type="button" className={styles.play} onClick={toggle}
        aria-label={label + " · " + (playing ? t("Pausieren", "Pause") : t("Anhören", "Play"))}>
        {loading ? <Loader2 className="animate-spin" size={18} /> : playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
      <input type="range" min={0} max={duration || 1} step={0.1} disabled={!duration} value={position}
        aria-label={label + " · " + t("Position", "Position")} aria-valuetext={clock(position)}
        onChange={event => { if (audio.current) audio.current.currentTime = event.currentTarget.valueAsNumber; }} />
      <span>{clock(position)} / {clock(duration)}</span>
    </div>
    {failed && <p role="alert" className={styles.errorText}>{t("Vorschau nicht verfügbar. Versuche es erneut.", "Preview unavailable. Try again.")}</p>}
  </>;
}

function AudioCard({ guildId, kind, data, refresh, active, onPlay }: {
  guildId: string; kind: Kind; data: Queue; refresh: () => Promise<void>;
  active: boolean; onPlay: (player: HTMLAudioElement) => void;
}) {
  const t = useCopy();
  const ask = useDashboardConfirmation();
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
  const trackName = kind === "open" ? tr("Wartemusik") : tr("Schließungsansage");
  const source = track?.custom && premium && track.preview ? track.preview + "?v=" + (track.updated_at || 0) : standard;
  async function reset() {
    if (!await ask({
      title: trackName,
      message: t("Eigene Audiodatei löschen und die Standardspur wiederherstellen?", "Delete the custom audio file and restore the default track?"),
      confirmLabel: t("Wiederherstellen", "Restore default"), destructive: true,
    })) return;
    setBusy(true); setError("");
    try { await api.supportQueueAudioReset(guildId, kind); await refresh(); toast.success(tr("Standard-Audio wiederhergestellt.")); }
    catch (err: any) { setError(err.message); }
    finally { if (mounted.current) setBusy(false); }
  }
  return <section className={card}>
    <Heading icon={AudioLines}>{trackName}</Heading>
    <p className={styles.hint}>{kind === "open" ? tr("Läuft in Schleife, solange jemand wartet.") : t("Außerhalb der Öffnungszeiten läuft die Ansage ohne Teamerwähnung. Die Standardspur ist auf Englisch.", "Outside opening hours, members hear this message without notifying the team. The default track is in English.")}</p>
    <div className={styles.player}>
      <div className={styles.trackHeading}><span className={styles.trackName}>{track?.custom ? track.name : tr("CloudTIX Standard")}</span><span className={styles.badge}>{track?.active ? tr("Eigene Spur aktiv") : tr("Standard aktiv")}</span></div>
      <Preview key={source} src={source} label={trackName} active={active} onPlay={onPlay} />
      {track?.custom && !track.active && <p className={styles.hint}>{tr("Die eigene Datei bleibt gespeichert. Ohne aktives Premium spielt der Bot die Standardspur.")}</p>}
    </div>
    <div className={styles.customAudio}>
      <div className={styles.trackHeading}><h3 className={styles.inlineTitle}>{premium ? <Upload size={15} /> : <LockKeyhole size={15} />}{tr("Eigenes Audio")}</h3><span className={styles.badge}>Premium</span></div>
      {premium ? <>
        <div className={styles.modeSwitch}>{(["file", "url"] as const).map(v => <button type="button" key={v} onClick={() => setMode(v)} disabled={busy} aria-pressed={mode === v}>{v === "file" ? tr("Datei hochladen") : tr("HTTPS-Link")}</button>)}</div>
        {mode === "file" ? <div className={styles.filePicker}>
          <input ref={input} type="file" accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.webm" disabled={busy} onChange={e => { if (e.target.files?.[0]) setFile(e.target.files[0]); }} hidden aria-label={tr("Eigene Audiodatei auswählen")} />
          <button type="button" className={button} disabled={busy} onClick={() => input.current?.click()}><Upload size={15} />{tr("Datei auswählen")}</button><span>{file?.name || tr("Keine Datei ausgewählt")}</span>
        </div> : <input className={field} type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…/audio.mp3" disabled={busy} aria-label={tr("Direkter HTTPS-Audiolink")} />}
        <p className={styles.hint}>{tr("Bis 8 MiB · 10 Minuten · MP3, WAV, OGG, FLAC, M4A, AAC, WebM")}</p>
        <button type="button" className={cn(button, styles.primary, styles.fullWidth)} onClick={upload} disabled={busy || (mode === "file" ? !file : !url.trim())}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}{busy ? jobLabel || tr("Bitte warten …") : tr("Audiospur übernehmen")}</button>
      </> : <p className={styles.hint}>{tr("Mit Premium ersetzt du die Standardspur durch eine eigene Datei oder einen direkten Audiolink.")}</p>}
      {error && <p role="alert" className={styles.errorText}>{tr(error)}</p>}
    </div>
    {track?.custom && <button type="button" disabled={busy} className={cn(button, styles.resetAudio)} onClick={reset}><RefreshCw size={14} />{tr("Standard wiederherstellen")}</button>}
  </section>;
}

function Setup({ draft, patch, data, go }: Settings & { data: Queue; go: (tab: Tab) => void }) {
  const t = useCopy();
  const voice = data.voice_channels?.find(channel => channel.id === draft.channel_id);
  const notify = data.text_channels?.find(channel => channel.id === draft.notify_channel_id);
  const automatic = !draft.use_existing_channels;
  const missing = (channel: NonNullable<typeof voice>) => !data.bot_administrator && (!channel.can_join || !channel.can_speak);
  const roomWarning = voice && missing(voice)
    ? t("Der Bot benötigt die Rechte „Kanal ansehen“, „Verbinden“ und „Sprechen“.", "Allow the bot to view the channel, connect and speak.")
    : !voice && draft.channel_id
      ? t("Dieser Kanal ist nicht mehr verfügbar. Wähle einen anderen.", "This channel is unavailable. Choose another one.")
      : null;
  return <div className={styles.setupGrid}>
    <div className={styles.stack}>
      <section className={card}>
        <Heading icon={Headphones}>{t("Empfang", "Reception")}</Heading>
        <Switch checked={draft.enabled} onChange={enabled => patch({ enabled })}
          label={t("Support-Warteraum aktivieren", "Enable the support waiting room")}
          description={t("Der Bot tritt dem Kanal bei, sobald jemand wartet.", "The bot joins the channel when someone starts waiting.")} />
        <div className={styles.formGroup}>
          <label htmlFor="support-voice">{t("Sprachkanal", "Voice channel")}</label>
          <WebsiteSelect id="support-voice" className={field} value={draft.channel_id}
            onChange={event => patch({ channel_id: event.target.value })}>
            <option value="">{t("Sprachkanal auswählen", "Choose a voice channel")}</option>
            {data.voice_channels?.map(channel => <option key={channel.id} translate="no" value={channel.id}>
              {channel.category ? channel.category + " / " : ""}{channel.name}{missing(channel) ? t(" · Rechte fehlen", " · Missing permissions") : ""}
            </option>)}
          </WebsiteSelect>
          {roomWarning && <p className={styles.warning}>{roomWarning}</p>}
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="support-room-name">{t("Name des Raums", "Room name")}<span>{draft.room_name.length} / 100</span></label>
          <input id="support-room-name" className={field} maxLength={100} value={draft.room_name}
            onChange={event => patch({ room_name: event.target.value })} />
          <p className={styles.hint}>{t("Der Name erscheint in Fallnachrichten und neuen Supportkanälen.", "This name appears in case messages and new support channels.")}</p>
        </div>
      </section>
      <section className={card}>
        <Heading icon={Settings2}>{t("Supportgespräch", "Support call")}</Heading>
        <Switch checked={!automatic} onChange={use_existing_channels => patch({ use_existing_channels })}
          label={t("Vorhandene Kanäle verwenden", "Use existing channels")}
          description={automatic
            ? t("CloudTIX erstellt für jedes Gespräch einen privaten Kanal. Nach Fallende löscht der Bot den leeren Kanal.", "CloudTIX creates a private channel for each call and removes it once the case is closed and the channel is empty.")
            : t("Wer den Fall übernimmt, holt das Mitglied in den eigenen Sprachkanal.", "When a team member takes the case, the bot moves the waiting member into their voice channel.")} />
        <div className={styles.formGroup}>
          <label htmlFor="support-category">{t("Kategorie", "Category")}<span>{automatic ? t("Erforderlich", "Required") : t("Optional", "Optional")}</span></label>
          <WebsiteSelect id="support-category" className={field} value={draft.support_category_id}
            onChange={event => patch({ support_category_id: event.target.value })}>
            <option value="">{automatic ? t("Kategorie auswählen", "Choose a category") : t("Alle Kategorien", "All categories")}</option>
            {data.categories?.map(category => <option key={category.id} translate="no" value={category.id}>{category.name}</option>)}
          </WebsiteSelect>
          <p className={styles.hint}>{automatic
            ? t("Hier erstellt der Bot die privaten Kanäle.", "The bot creates private channels in this category.")
            : t("Beschränke Gespräche bei Bedarf auf eine Kategorie.", "You can limit calls to a single category.")}</p>
        </div>
        {automatic && <div className={styles.formGroup}>
          <label htmlFor="support-prefix">{t("Kanalpräfix", "Channel prefix")}<span>{draft.channel_prefix.length} / 50</span></label>
          <input id="support-prefix" className={field} maxLength={50} value={draft.channel_prefix} placeholder="│ "
            onChange={event => patch({ channel_prefix: event.target.value })} />
          <p className={styles.hint}>{t("Beispiel", "Example")} · <strong>{(draft.channel_prefix + (draft.room_name || "Support") + " · A1B2").slice(0, 100)}</strong></p>
        </div>}
      </section>
    </div>
    <aside className={styles.stack}>
      <section className={cn(card, styles.overview)}>
        <h2>{t("Deine Einstellungen", "Your settings")}</h2>
        {[
          { id: "notifications", icon: Bell, name: t("Team benachrichtigen", "Notify the team"), value: notify ? "# " + notify.name : t("Kein Kanal gewählt", "No channel selected") },
          { id: "hours", icon: Clock3, name: t("Öffnungszeiten", "Opening hours"), value: draft.schedule_enabled ? draft.timezone : t("Rund um die Uhr", "Around the clock") },
          { id: "audio", icon: AudioLines, name: t("Wartemusik", "Hold music"), value: (data.audio?.open?.active ? data.audio.open.name : "CloudTIX Standard") + " · " + draft.volume + " %" },
          { id: "appointments", icon: CalendarDays, name: t("Termine", "Appointments"), value: t("Fachgebiete und Buchungen", "Specialties and bookings") },
        ].map(({ id, icon: Icon, name, value }) =>
          <button type="button" key={id} onClick={() => go(id as Tab)}>
            <Icon size={18} aria-hidden /><span>{name}<small>{value}</small></span><ArrowRight size={16} aria-hidden />
          </button>)}
        <Help title={t("Wie läuft ein Fall ab?", "How does a case work?")}>
          <p>{t("Während der Öffnungszeiten hört das Mitglied Wartemusik. Das Team übernimmt den Fall in der Nachricht im gewählten Textkanal.", "During opening hours, members hear hold music. The team takes the case from the message in the selected text channel.")}</p>
          <p>{t("Verlässt das Mitglied den Warteraum vorher, bricht der Bot den Fall ab. Nach Gesprächsbeginn endet der Fall beim Verlassen des Supportkanals.", "Leaving the queue cancels the case. Once the call starts, leaving the support channel ends the case.")}</p>
        </Help>
      </section>
    </aside>
  </div>;
}

function Notifications({ draft, patch, data, guildId }: Settings & { data: Queue; guildId: string }) {
  const t = useCopy();
  const tr = useWebsiteText();
  const notify = data.text_channels?.find(channel => channel.id === draft.notify_channel_id);
  const admin = data.bot_administrator;
  return <div className={styles.setupGrid}>
    <div className={styles.stack}>
      <section className={card}>
        <Heading icon={Bell} detail={t("Das Team übernimmt, überträgt und schließt den Fall über dieselbe Nachricht.", "Team members take, transfer and close each case in a single message.")}>
          {t("Fallnachrichten", "Case messages")}
        </Heading>
        <div className={styles.formGroup}>
          <label htmlFor="support-notify">{t("Benachrichtigungskanal", "Notification channel")}</label>
          <WebsiteSelect id="support-notify" className={field} value={draft.notify_channel_id}
            onChange={event => patch({ notify_channel_id: event.target.value })}>
            <option value="">{t("Keine Team-Meldungen", "No team notifications")}</option>
            {data.text_channels?.map(c => <option key={c.id} translate="no" value={c.id}># {c.name}{!admin && !c.can_send ? t(" · Schreibrecht fehlt", " · Cannot send messages") : ""}</option>)}
          </WebsiteSelect>
          {notify && !admin && !notify.can_send && <p className={styles.warning}>{tr("Prüfe Kanal ansehen, Nachrichten senden, Nachrichtenverlauf lesen und Dateien anhängen.")}</p>}
          {draft.notify_channel_id && !notify && <p className={styles.warning}>{t("Wähle einen anderen Textkanal. Der gespeicherte ist nicht mehr verfügbar.", "Choose another text channel. The saved one is unavailable.")}</p>}
          {data.notification_error && <p role="alert" className={styles.warning}>{tr(data.notification_error)}</p>}
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="support-role">{t("Support-Team-Rolle", "Support team role")}</label>
          <WebsiteSelect id="support-role" className={field} value={draft.staff_role_id}
            onChange={event => patch({ staff_role_id: event.target.value })}>
            <option value="">{t("Nur Serverleitung", "Server managers only")}</option>
            {data.roles?.map(r => <option key={r.id} translate="no" value={r.id}>@ {r.name}</option>)}
          </WebsiteSelect>
          <p className={styles.hint}>{t("Diese Rolle darf Fälle übernehmen und kommentieren. Die Serverleitung behält Zugriff.", "This role can take and comment on cases. Server managers keep access.")}</p>
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="support-ping-role">{t("Rolle für Benachrichtigungen", "Notification role")}</label>
          <WebsiteSelect id="support-ping-role" className={field} value={draft.ping_role_id}
            onChange={event => patch({ ping_role_id: event.target.value })}>
            <option value="">{t("Keine Rolle erwähnen", "Do not mention a role")}</option>
            {data.roles?.filter(r => !r.managed).map(r => <option key={r.id} translate="no" value={r.id}>@ {r.name}</option>)}
          </WebsiteSelect>
          <p className={styles.hint}>{t("Der Bot erwähnt die Rolle einmal pro neuem Fall.", "The bot mentions this role once per new case.")}</p>
        </div>
        <Switch checked={draft.duty_only} onChange={duty_only => patch({ duty_only })}
          label={t("Nur im Dienst benachrichtigen", "Notify on-duty staff only")}
          description={t("Der Bot erwähnt bis zu 75 aktive Teammitglieder einzeln. Eine gewählte Rolle grenzt die Auswahl ein.", "The bot mentions up to 75 on-duty staff individually. A selected role narrows the list.")} />
        {draft.duty_only && <p className={styles.hint}>{t("Ist niemand verfügbar, erstellt der Bot den Fall ohne Erwähnung.", "If nobody is available, the bot creates the case without mentions.")}</p>}
        {draft.duty_only && !data.shifts_enabled && <p className={styles.warning}>{t("Aktiviere das Schichtsystem, damit dein Team Benachrichtigungen erhält.", "Enable shifts so your team can receive notifications.")}</p>}
        <Link className={styles.link} href={`/dashboard/guild/${guildId}/shifts`}>{t("Schichtsystem einrichten", "Set up shifts")}<ArrowRight size={15} /></Link>
      </section>
      <section className={card}>
        <Heading icon={Settings2}>{t("Notizen und Banner", "Notes and banner")}</Heading>
        <Switch checked={draft.notes_enabled} onChange={notes_enabled => patch({ notes_enabled })}
          label={t("Thread für Notizen erstellen", "Create a notes thread")}
          description={t("Alle mit Zugriff auf den Benachrichtigungskanal können mitlesen. Nutze für interne Notizen einen privaten Teamkanal.", "Anyone with access to the notification channel can read the thread. Use a private team channel for internal notes.")} />
        {draft.notes_enabled && !draft.notify_channel_id && <p className={styles.warning}>{t("Wähle zuerst einen Benachrichtigungskanal.", "First choose a notification channel.")}</p>}
        {draft.notes_enabled && !admin && <p className={styles.hint}>{t("Erlaube dem Bot, öffentliche Threads zu erstellen und darin zu schreiben.", "Allow the bot to create public threads and post in them.")}</p>}
        <Switch checked={data.banner_customizable ? draft.show_banner : !!data.banner_effective} disabled={!data.banner_customizable}
          onChange={show_banner => patch({ show_banner })}
          label={t("CloudTIX-Banner anzeigen", "Show the CloudTIX banner")}
          description={t("Das Banner erscheint in Fallnachrichten und Bewertungsanfragen. Speichern aktualisiert auch bestehende Nachrichten.", "The banner appears in case messages and feedback requests. Saving also updates existing messages.")} />
        {!data.banner_customizable && <p className={styles.badge}><LockKeyhole size={14} />{t("Mit Premium anpassbar", "Customizable with Premium")}</p>}
      </section>
    </div>
    <aside className={styles.stack}>
      <section className={card}>
        <h2>{t("Zugriff und Sprache", "Access and language")}</h2>
        <p className={styles.hint}>{admin
          ? t("Administrator ist aktiv. Die benötigten Kanal-, Rollen- und Threadrechte sind damit bereits abgedeckt.", "Administrator is enabled. Required channel, role and thread permissions are already included.")
          : t("Erlaube dem Bot, den Kanal zu sehen, Nachrichten zu senden, den Verlauf zu lesen und Dateien anzuhängen.", "Allow the bot to view the channel, send messages, read message history and attach files.")}</p>
        <p className={styles.hint}>{t("Nach dem Gespräch erhält das Mitglied eine Direktnachricht zur Bewertung. Für alle Nachrichten gilt die Serversprache.", "After the call, the member receives a direct message asking for feedback. All messages use the server language.")}</p>
        <Link className={styles.link} href={`/dashboard/guild/${guildId}/setup`}>{t("Serversprache ändern", "Change server language")}<ArrowRight size={15} /></Link>
      </section>
    </aside>
  </div>;
}

function Hours({ draft, patch }: Settings) {
  const t = useCopy();
  const tr = useWebsiteText();
  const ask = useDashboardConfirmation();
  const changeDay = (day: number, slots: Slot[]) => patch({ opening_hours: { ...draft.opening_hours, [day]: slots } });
  async function weekdays() {
    if (Object.values(draft.opening_hours).some(day => day.length) && !await ask({
      title: t("Zeitplan ersetzen?", "Replace schedule?"),
      message: t("Die Vorlage ersetzt alle Zeitfenster. Der Support öffnet montags bis freitags von 09:00 bis 18:00 Uhr und bleibt am Wochenende geschlossen.", "This replaces all time slots with Monday to Friday, 09:00 to 18:00. Support will be closed at weekends."),
      confirmLabel: t("Ersetzen", "Replace"),
    })) return;
    patch({ opening_hours: Object.fromEntries(days.map((_, i) => [i, i < 5 ? [{ start: "09:00", end: "18:00" }] : []])) });
  }

  return <section className={card}>
    <Heading icon={Clock3}>{t("Öffnungszeiten", "Opening hours")}</Heading>
    <Switch checked={draft.schedule_enabled} onChange={schedule_enabled => patch({ schedule_enabled })}
      label={t("Zeitplan verwenden", "Use schedule")}
      description={draft.schedule_enabled
        ? t("Außerhalb der Zeiten hören Mitglieder die Ansage. Das Team erhält keine Benachrichtigung.", "Outside these hours, members hear the closed message and the team receives no notifications.")
        : t("Der Support ist rund um die Uhr geöffnet. Deine Zeitfenster bleiben gespeichert.", "Support is open around the clock. Your time slots stay saved.")} />
    <div className={styles.scheduleTools}>
      <div className={styles.formGroup}>
        <label htmlFor="support-zone">{t("Zeitzone", "Time zone")}</label>
        <WebsiteSelect id="support-zone" searchable value={draft.timezone} className={field}
          onChange={event => patch({ timezone: event.target.value })}>
          {[...new Set([draft.timezone, ...TIMEZONES])].filter(Boolean).map(z => <option key={z} value={z}>{z}</option>)}
        </WebsiteSelect>
      </div>
      <button type="button" className={button} onClick={weekdays}>{t("Mo–Fr 09:00–18:00 übernehmen", "Use Mon–Fri 09:00–18:00")}</button>
    </div>
    <div className={styles.week}>
      {days.map((day, index) => {
        const name = tr(day);
        const slots = draft.opening_hours[index];
        return <div key={day} className={styles.day} role="group" aria-label={name}>
          <strong>{name}</strong>
          <div className={styles.slots}>
            {!slots.length && <span className={styles.closed}>{t("Geschlossen", "Closed")}</span>}
            {slots.map((slot, n) => <div key={n} className={styles.slot}>
              <DateTimePicker kind="time" label={name + " · " + t("Beginn ", "Start ") + (n + 1)}
                value={slot.start} onChange={start => changeDay(index, slots.map((s, k) => k === n ? { ...s, start } : s))} />
              <span aria-hidden>–</span>
              <DateTimePicker kind="time" label={name + " · " + t("Ende ", "End ") + (n + 1)} allowMidnightEnd
                value={slot.end} onChange={end => changeDay(index, slots.map((s, k) => k === n ? { ...s, end } : s))} />
              <button type="button" className={styles.remove} aria-label={name + " · " + t("Zeitfenster entfernen ", "Remove slot ") + (n + 1)}
                onClick={() => changeDay(index, slots.filter((_, k) => k !== n))}><Trash2 size={16} /></button>
              {slot.start === slot.end && <span role="alert" className={styles.warning}>{t("Wähle eine andere Endzeit.", "Choose another end time.")}</span>}
              {slot.start > slot.end && <span className={styles.hint}>{t("Endet am nächsten Tag", "Ends the next day")}</span>}
            </div>)}
          </div>
          <button type="button" className={cn(button, styles.addSlot)} aria-label={name + " · " + t("Zeitfenster hinzufügen", "Add slot")}
            disabled={slots.length >= 4} onClick={() => changeDay(index, [...slots, { start: "09:00", end: "18:00" }])}>
            <Plus size={16} /><span>{t("Zeitfenster", "Add slot")}</span>
          </button>
        </div>;
      })}
    </div>
    <Help title={t("Ganztägig oder über Nacht öffnen", "Open all day or overnight")}>
      <p>{t("Lege bis zu vier Zeitfenster je Tag fest. Für einen ganzen Tag wähle 00:00–24:00. Liegt das Ende vor dem Beginn, läuft der Zeitraum bis zum nächsten Tag.", "Set up to four time slots per day. Use 00:00–24:00 for a full day. An end time before the start time continues into the next day.")}</p>
      <p>{t("An Tagen ohne Zeitfenster bleibt der Support geschlossen. Die Zeitzone berücksichtigt die Zeitumstellung.", "Support stays closed on days without slots. The selected time zone accounts for daylight saving time.")}</p>
    </Help>
  </section>;
}

function Audio({ draft, patch, guildId, data, refresh, active }: Settings & {
  guildId: string; data: Queue; refresh: () => Promise<void>; active: boolean;
}) {
  const t = useCopy();
  const current = useRef<HTMLAudioElement | null>(null);
  function listen(player: HTMLAudioElement) {
    if (current.current !== player) current.current?.pause();
    current.current = player;
  }
  return <div className={styles.stack}>
    <section className={cn(card, styles.volumeCard)}>
      <div>
        <label htmlFor="support-volume"><Volume2 size={18} />{t("Lautstärke im Sprachkanal", "Voice channel volume")}</label>
        <p className={styles.hint}>{t("Speichere die Lautstärke für beide Spuren. Neue Audiodateien übernimmt der Bot sofort.", "Save the volume for both tracks. New audio files take effect immediately.")}</p>
      </div>
      <div className={styles.volumeControl}>
        <input id="support-volume" type="range" min={0} max={100} value={draft.volume} aria-valuetext={draft.volume + " %"}
          onChange={event => patch({ volume: event.target.valueAsNumber })} />
        <output htmlFor="support-volume">{draft.volume} %</output>
      </div>
    </section>
    <div className={styles.audioGrid}>
      {(["open", "closed"] as const).map(kind =>
        <AudioCard key={kind} kind={kind} guildId={guildId} data={data} refresh={refresh} active={active} onPlay={listen} />)}
    </div>
  </div>;
}

function Live({ data, receivedAt, dirty, enabled, reconnecting, reconnect }: {
  data: Queue; receivedAt: number; dirty: boolean; enabled: boolean; reconnecting: boolean; reconnect: () => void;
}) {
  const t = useCopy();
  const tr = useWebsiteText();
  const relative = new Intl.RelativeTimeFormat(t("de-DE", "en-GB"), { numeric: "auto" });
  const voice = data.voice_channels?.find(v => v.id === data.channel_id);
  const admin = data.bot_administrator;
  const live = data.runtime || {};
  const checks = [
    { label: t("Sprachpakete und FFmpeg", "Voice packages and FFmpeg"), ok: live.dependencies_ready },
    { label: t("Kanal ansehen und beitreten", "View and join channel"), ok: voice && (admin || voice.can_join) },
    { label: t("Im Warteraum sprechen", "Speak in waiting room"), ok: voice && (admin || voice.can_speak) },
    { label: t("Discord-Verbindung", "Discord connection"), ok: live.connected, idle: !live.connected && live.state !== "error" },
  ];
  return <div className={styles.setupGrid}>
    <section className={card}>
      <Heading icon={Users} detail={t("Aktualisierung alle 15 Sekunden", "Updates every 15 seconds")}>{t("Warteschlange", "Queue")}</Heading>
      {data.waiting?.length ? <ol className={styles.waitingList}>
        {data.waiting.map((person, index) => <li key={person.user_id}>
          <span className={styles.position}>{index + 1}</span>
          <div><strong>{person.name}</strong><small>{person.user_id}</small></div>
          <time dateTime={new Date(person.since * 1000).toISOString()}>
            {relative.format(-Math.max(0, Math.floor((receivedAt - person.since) / 60)), "minute")}
          </time>
        </li>)}
      </ol> : <div className={styles.empty}>
        <Headphones size={28} aria-hidden />
        <strong>{t("Gerade wartet niemand.", "Nobody is waiting.")}</strong>
        <p>{t("Sobald jemand beitritt, erscheint der Name hier.", "Names appear here as soon as someone joins.")}</p>
      </div>}
      <p className={styles.hint}>{t("Nach einem Neustart beginnt die angezeigte Wartezeit neu.", "The displayed wait time resets after a restart.")}</p>
    </section>
    <section className={card}>
      <Heading icon={Radio}>{t("Verbindung", "Connection")}</Heading>
      <ul className={styles.checkList}>
        {checks.map(item => <li key={item.label}>
          {item.label}
          {item.ok ? <Check size={18} aria-label={t("Bereit", "Ready")} role="img" />
            : item.idle ? <span>{live.state === "connecting" ? t("Verbindet …", "Connecting…") : t("Inaktiv", "Idle")}</span>
              : <AlertCircle size={18} className={styles.warning} aria-label={t("Prüfen", "Check")} role="img" />}
        </li>)}
      </ul>
      {live.detail && <p className={live.state === "error" ? styles.warning : styles.hint}>{tr(live.detail)}</p>}
      <button type="button" className={button} disabled={reconnecting || dirty || !enabled} onClick={reconnect}>
        <RefreshCw size={16} className={reconnecting ? "animate-spin" : ""} />{t("Neu verbinden", "Reconnect")}
      </button>
      {dirty && <p className={styles.hint}>{t("Speichere zuerst deine Änderungen.", "Save your changes first.")}</p>}
      <Help title={t("Wann verbindet sich der Bot?", "When does the bot connect?")}>
        <p>{t("Der Bot tritt bei, sobald jemand wartet, und verlässt den leeren Raum. Discord erlaubt pro Bot und Server eine Sprachverbindung. Eine laufende Musiksitzung hat Vorrang.", "The bot joins when someone is waiting and leaves when the room is empty. Discord allows one voice connection per bot per server. An active music session takes priority.")}</p>
      </Help>
    </section>
  </div>;
}

function QueueOverview({ data }: { data: Queue }) {
  const t = useCopy();
  const enabled = data.module_enabled && data.enabled;
  const live = data.runtime || {};
  const wait = data.waiting?.length ?? 0;
  const next = data.opening?.next_change;
  const metrics = [
    { label: t("Support", "Support"), value: !enabled ? t("Aus", "Off") : data.opening?.is_open ? t("Geöffnet", "Open") : t("Geschlossen", "Closed"), icon: Headphones },
    { label: t("Warteschlange", "Queue"), value: wait + " " + (wait === 1 ? t("Person", "person") : t("Personen", "people")), icon: Users },
    { label: t("Verbindung", "Connection"), value: live.connected ? t("Verbunden", "Connected") : live.state === "error" ? t("Prüfen", "Check") : live.state === "connecting" ? t("Verbindet …", "Connecting…") : t("Inaktiv", "Idle"), icon: Radio },
    { label: t("Nächster Wechsel", "Next change"), value: enabled && next
      ? new Date(next * 1000).toLocaleString(t("de-DE", "en-GB"), { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: data.timezone })
      : enabled && !data.schedule_enabled ? t("Ganztägig", "All day") : t("Keiner", "None"), icon: Clock3 },
  ];
  return <dl className={styles.metrics} aria-label={t("Aktueller Status", "Current status")}>
    {metrics.map(({ label, value, icon: Icon }) => <div key={label}>
      <dt><Icon size={16} aria-hidden />{label}</dt><dd>{value}</dd>
    </div>)}
  </dl>;
}

export function SupportQueuePanel({ guildId }: { guildId: string }) {
  const t = useCopy();
  const tr = useWebsiteText();
  const [data, setData] = useState<Queue | null>(null);
  const [receivedAt, setReceivedAt] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState("");
  const [tab, setTab] = useState<Tab>("setup");
  const [visited, setVisited] = useState<Partial<Record<Tab, boolean>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const editing = useRef(false);
  const pending = useRef(false);
  const revision = useRef(0);

  const sync = useCallback((result: Queue, reset: boolean) => {
    setData(result);
    setReceivedAt(Date.now() / 1000);
    setStale(false);
    if (reset) {
      const next = draftOf(result);
      setDraft(next);
      setSaved(JSON.stringify(next));
      setError("");
    }
  }, []);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (pending.current || signal?.aborted) return;
    const request = ++revision.current;
    try {
      const result = await api.supportQueue(guildId);
      // A late poll must not replace a more recent save, or an unfinished edit.
      if (!signal?.aborted && request === revision.current) sync(result, !editing.current);
    } catch {
      if (!signal?.aborted && request === revision.current) setStale(true);
    } finally {
      if (!signal?.aborted && request === revision.current) setLoading(false);
    }
  }, [guildId, sync]);

  useEffect(() => {
    const controller = new AbortController();
    const update = () => { if (!document.hidden) void refresh(controller.signal); };
    void refresh(controller.signal);
    const timer = setInterval(update, 15000);
    document.addEventListener("visibilitychange", update);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);

  const dirty = !!draft && JSON.stringify(draft) !== saved;
  const saveFeedback = useSaveFeedback(Number(dirty), saving, save);
  editing.current = dirty;
  useUnsavedGuard(dirty, () => toast.info(t("Speichere oder verwirf deine Änderungen, bevor du diese Seite verlässt.", "Save or discard your changes before leaving this page.")));

  function patch(values: Partial<Draft>) {
    setDraft(previous => previous ? { ...previous, ...values } : previous);
  }
  async function save() {
    if (!draft || pending.current || !dirty) return;
    ++revision.current;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await api.supportQueueSave(guildId, draft);
      sync(result, true);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : t("Speichern fehlgeschlagen.", "Could not save your changes.");
      setError(message);
      toast.error(tr(message));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  async function reconnect() {
    setReconnecting(true);
    try {
      await api.supportQueueReconnect(guildId);
      await refresh();
      toast.success(data?.waiting?.length ? tr("Voice-Verbindung wird neu aufgebaut.") : tr("Bereit. Der Bot verbindet sich, sobald jemand wartet."));
    } catch (reason) {
      toast.error(reason instanceof Error ? tr(reason.message) : t("Verbindung fehlgeschlagen.", "Could not reconnect."));
    } finally { setReconnecting(false); }
  }

  const tabs: { id: Tab; label: string; icon: LucideIcon }[] = [
    { id: "setup", label: t("Einrichtung", "Setup"), icon: Settings2 },
    { id: "notifications", label: t("Benachrichtigungen", "Notifications"), icon: Bell },
    { id: "hours", label: t("Öffnungszeiten", "Opening hours"), icon: Clock3 },
    { id: "audio", label: "Audio", icon: AudioLines },
    { id: "appointments", label: t("Termine", "Appointments"), icon: CalendarDays },
    { id: "live", label: t("Live-Status", "Live status"), icon: Radio },
  ];

  function changeTab(next: Tab) {
    setTab(next);
    if (next === "audio" || next === "appointments") setVisited(current => ({ ...current, [next]: true }));
    document.getElementById("support-tab-" + next)?.focus();
  }
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    changeTab(tabs[(next + tabs.length) % tabs.length].id);
  }

  const ready = draft && data;
  return <div data-no-translate className={styles.page}>
    {ready && <DashboardSaveAction count={Number(dirty)} onSave={save} busy={saving} feedback={saveFeedback} className={cn(button, styles.primary)} fallbackOnly={false} />}
    {data && <QueueOverview data={data} />}
    {data && !data.module_enabled && <div className={styles.notice}>
      <AlertCircle size={18} /><p>{t("Das Modul ist aus. Schalte es oben ein, um den Warteraum zu nutzen. Deine Einstellungen bleiben erhalten.", "The module is off. Turn it on above to use the waiting room. Your settings are saved.")}</p>
    </div>}
    {error && <div role="alert" className={styles.notice}><AlertCircle size={18} />{tr(error)}</div>}
    {stale && data && <p role="status" className={styles.notice}><RefreshCw size={17} />{t("Der letzte Abruf ist fehlgeschlagen. Wir versuchen es in 15 Sekunden erneut.", "Could not update the status. Retrying in 15 seconds.")}</p>}
    <div className={styles.tabs} role="tablist" aria-label={t("Warteraum-Bereiche", "Waiting room sections")}>
      {tabs.map(({ id, label, icon: Icon }, index) =>
        <button type="button" key={id} id={"support-tab-" + id} aria-controls={"support-panel-" + id}
          role="tab" tabIndex={tab === id ? 0 : -1} aria-selected={tab === id}
          onClick={() => changeTab(id)} onKeyDown={event => navigate(event, index)}>
          <Icon size={17} aria-hidden /><span>{label}</span>
        </button>)}
    </div>
    {tabs.map(({ id }) => <div key={id} role="tabpanel" hidden={tab !== id} id={"support-panel-" + id}
      aria-labelledby={"support-tab-" + id} tabIndex={0} className={styles.tabPanel}>
      {id === "appointments" && visited.appointments && <OperationsWorkspace guildId={guildId} area="support" />}
      {id !== "appointments" && (tab === id || (id === "audio" && visited.audio)) && (
        draft && data ? <fieldset disabled={saving} className={styles.fieldset} aria-labelledby={"support-tab-" + id}>
          {id === "setup" && <Setup draft={draft} patch={patch} data={data} go={changeTab} />}
          {id === "notifications" && <Notifications draft={draft} patch={patch} data={data} guildId={guildId} />}
          {id === "hours" && <Hours draft={draft} patch={patch} />}
          {id === "audio" && <Audio draft={draft} patch={patch} data={data} guildId={guildId} refresh={refresh} active={tab === "audio"} />}
          {id === "live" && <Live data={data} receivedAt={receivedAt} dirty={dirty} enabled={!!data.enabled && data.module_enabled} reconnecting={reconnecting} reconnect={reconnect} />}
        </fieldset> : <div className={card}>
          {loading ? <p role="status" className={styles.loading}><Loader2 className="animate-spin" size={18} />{tr("Warteraum wird geladen …")}</p> : <>
            <p role="alert">{t("Der Warteraum konnte nicht geladen werden.", "Could not load the waiting room.")}</p>
            <button type="button" className={button} onClick={() => { setLoading(true); void refresh(); }}>{tr("Erneut laden")}</button>
          </>}
        </div>
      )}
    </div>)}
    {draft && <div hidden={tab === "appointments"}><StageConfiguration guildId={guildId} module="supportqueue" config={draft} /></div>}
    <AnimatedSaveBar visible={dirty || saveFeedback.saved} className={styles.saveBar}>
      <span role="status">{saveFeedback.saved && <Check size={18} className="ct-save-check" />}{tr(saveFeedback.saved ? "Gespeichert" : "Ungespeicherte Änderungen")}</span>
      <div>
        <button type="button" className={button} disabled={saving || saveFeedback.pending || saveFeedback.saved} onClick={() => {
          saveFeedback.reset(); setDraft(JSON.parse(saved)); setError("");
        }}>{tr("Verwerfen")}</button>
        <button type="button" className={cn(button, styles.primary)} disabled={saving || saveFeedback.pending || !dirty}
          onClick={saveFeedback.submit} data-save-confirmed={saveFeedback.saved}>
          {saveFeedback.saved ? <Check size={18} className="ct-save-check" /> : saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {tr(saveFeedback.saved ? "Gespeichert" : "Speichern")}
        </button>
      </div>
    </AnimatedSaveBar>
  </div>;
}

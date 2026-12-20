"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import { cssColor } from "@/lib/message-color";

import { MessageColorPicker } from "./design-color-picker";
import Link from "next/link";

import { WebsiteSelect } from "@/components/ui/website-select";
import { useEffect, useRef, useState } from "react";
import { Activity, Clock, MessageSquare, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { Button } from "@/components/ui/button";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { StickySaveBar, useSaveGuard } from "./save-bar";
import { StageConfiguration } from "./operations-workspace";
import { DiscordEmojiText } from "./discord-emoji";
import styles from "./team-tool.module.css";

type Kind = "activity-check" | "shifts" | "ai-chat";
type Config = { channel_id: string | null; log_channel_id?: string | null; role_ids?: string[]; minutes?: number; title?: string; language?: string;
  message?: string; result_text?: string; image_url?: string; color?: string; confirm_label?: string; on_label?: string; off_label?: string;
  result_roles_enabled?: boolean; active_role_id?: string | null; inactive_role_id?: string | null;
  enabled?: boolean; commands_enabled?: boolean; cooldown_seconds?: number; history_pairs?: number; personality?: string };
type Check = { id: string; title: string; deadline: number; state: string; channel_id: string; message_id: string | null; responded: number; pending: number; role_progress?: Record<string, number> };
type State = { config: Config; channels: { id: string; name: string }[]; roles: { id: string; name: string; assignable?: boolean }[];
  module_enabled: boolean; provider_configured?: boolean; checks?: Check[];
  active?: { user_id: string; name: string; started_at: number; paused_at?: number | null }[]; panel?: { channel_id: string; message_id: string } | null };

export function TeamToolPanel({ guildId, kind }: { guildId: string; kind: Kind }) {
  const { language } = useLanguage();
  const t = useWebsiteText();
  const s = (de: string, en: string) => language === "de" ? de : en;
  const [state, setState] = useState<State | null>(null);
  const [draft, setDraft] = useState<Config | null>(null);
  const [saved, setSaved] = useState<Config | null>(null);
  const [error, setError] = useState("");
  const [imageFailed, setImageFailed] = useState("");
  const [pollError, setPollError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ id: string; responded: string[]; pending: string[] } | null>(null);
  const alive = useRef(true);
  const pending = useRef(false);
  const dirty = draft && saved && JSON.stringify(draft) !== JSON.stringify(saved) ? 1 : 0;
  const guard = useSaveGuard(dirty, `team-tool-save-${kind}`);

  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    let initialized = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async (first: boolean) => {
      try {
        const response: State = await api.getTeamTool(guildId, kind);
        if (cancelled) return;
        setState(response); setPollError(false);
        if (first) { setDraft(response.config); setSaved(response.config); setError(""); initialized = true; }
      } catch (err: any) {
        if (cancelled) return;
        if (first) setError(err.message || "Einstellungen konnten nicht geladen werden."); else setPollError(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
          timer = setTimeout(() => refresh(!initialized), 15000);
        }
      }
    };
    setLoading(true); refresh(true);
    return () => { cancelled = true; alive.current = false; clearTimeout(timer); };
  }, [guildId, kind, revision]);

  useEffect(() => {
    const onModuleState = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (String(detail?.guildId) === guildId && detail?.module === kind) {
        setState(current => current ? { ...current, module_enabled: !!detail.enabled } : current);
      }
    };
    window.addEventListener("guild-module-state", onModuleState);
    return () => window.removeEventListener("guild-module-state", onModuleState);
  }, [guildId, kind]);

  const change = <K extends keyof Config>(key: K, value: Config[K]) => setDraft(current => current ? { ...current, [key]: value } : current);
  const perform = async (action: "save" | "publish" | "end" | "cancel" | "report" | "retry-roles", checkId?: string) => {
    if (pending.current || !draft) return;
    pending.current = true; setBusy(true); setError("");
    try {
      const response = action === "save" ? await api.saveTeamTool(guildId, kind, draft)
        : action === "publish" ? await api.publishTeamTool(guildId, kind)
        : await api.teamCheckAction(guildId, checkId!, action);
      if (!alive.current) return;
      if (action === "report") setReport({ id: checkId!, ...response });
      else {
        setState(response);
        if (action === "save") { setDraft(response.config); setSaved(response.config); }
        toast.success(s(action === "save" ? "Einstellungen gespeichert." : "Aktion abgeschlossen.", action === "save" ? "Settings saved." : "Action completed."));
      }
    } catch (err: any) {
      if (alive.current) setError(err.message || "Die Aktion konnte nicht abgeschlossen werden.");
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const link = (channel: string, message: string) => `https://discord.com/channels/${guildId}/${channel}/${message}`;
  const date = (timestamp: number) => new Date(timestamp * 1000).toLocaleString(language === "de" ? "de-DE" : "en-GB");
  const Icon = kind === "activity-check" ? Activity : kind === "shifts" ? Clock : MessageSquare;
  const status = (value: string) => ({ open: s("Läuft", "Open"), closing: s("Wird ausgewertet", "Closing"), closed: s("Beendet", "Ended"), cancelled: s("Abgebrochen", "Cancelled") }[value] || value);

  if (loading) return <div role="status" className="flex items-center gap-3 py-10"><RefreshCw className="animate-spin" size={20} />{s("Einstellungen werden geladen …", "Loading settings…")}</div>;
  if (!state || !draft) return <div className={styles.page}><p role="alert" className={styles.error}>{t(error)}</p><Button onClick={() => setRevision(value => value + 1)}>{s("Erneut versuchen", "Try again")}</Button></div>;

  const panelText = (de: string, en: string) => language === "de" ? de : en;
  const previewControls = [
    ["check", draft.on_label || panelText("Schicht starten", "Start shift")],
    ["cross", draft.off_label || panelText("Schicht beenden", "End shift")],
    ["timeout", panelText("Pause starten", "Start break")],
    ["right", panelText("Pause beenden", "End break")],
    ["statistics", panelText("Meine Statistiken", "My statistics")],
    ["calendar", panelText("Wochenübersicht", "Weekly overview")],
    ["audit", panelText("Schichthistorie", "Shift history")],
    ["members", panelText("Teamübersicht", "Team roster")],
    ["repeat", panelText("Aktualisieren", "Refresh")],
    ["website", panelText("Meine Schichten", "My shifts")],
    ["clock", panelText("Planung & Übergaben", "Planning & handovers")],
  ];
  const pausedCount = state.active?.filter(shift => shift.paused_at != null).length || 0;

  return <><div className={styles.page} data-no-translate>
    {kind !== "ai-chat" && <DashboardPrimaryAction priority={dirty ? 10 : 40}>
      <Button disabled={busy || !!dirty || !state.module_enabled || !draft.channel_id} onClick={() => perform("publish")} className="gap-2"><Send size={16} />{kind === "activity-check" ? s("Aktivität prüfen", "Start activity check") : s("Schichtpanel veröffentlichen", "Publish shift panel")}</Button>
    </DashboardPrimaryAction>}
    {error && <p role="alert" className={styles.error}>{t(error)}</p>}
    {pollError && <p role="status" className={styles.hint}>{s("Die Übersicht konnte nicht aktualisiert werden. Ein neuer Versuch folgt automatisch.", "The overview could not be refreshed. It will retry automatically.")}</p>}
    {!state.module_enabled && <p className={styles.error}>{s("Das Modul ist deaktiviert. Aktiviere es oben, um es in Discord zu verwenden.", "This module is disabled. Enable it above to use it in Discord.")}</p>}
    <div className={styles.grid}>
      <section className={styles.card}>
        <h2 className="flex items-center gap-2"><Icon size={20} />{s("Einstellungen", "Settings")}</h2>
        <p className={styles.hint}>{kind === "activity-check" ? s("Lege die Vorgaben für neue Checks fest. Bereits laufende Checks behalten ihre Teilnehmer und Laufzeit.", "Set defaults for new checks. Existing checks keep their participants and deadline.") : kind === "shifts" ? s("Mitglieder der ausgewählten Rollen können ihre Schicht per Button oder /shift on und /shift off verwalten.", "Members with the selected roles can manage their shift with buttons or /shift on and /shift off.") : s("CloudTIX antwortet im ausgewählten Kanal oder über /chat. Jede Person hat ihren eigenen Gesprächsverlauf.", "CloudTIX replies in the selected channel or through /chat. Each person has their own conversation history.")}</p>
        <fieldset disabled={busy} className={styles.fields}>
          {kind === "ai-chat" && <>
            <label className={styles.toggle}><DashboardToggle checked={!!draft.enabled} onChange={e => change("enabled", e.target.checked)} />{s("Automatische Antworten im Chatkanal", "Automatic replies in the chat channel")}</label>
            <label className={styles.toggle}><DashboardToggle checked={!!draft.commands_enabled} onChange={e => change("commands_enabled", e.target.checked)} />{s("KI-Chat über Befehle erlauben", "Allow AI chat through commands")}</label>
          </>}
          <label>{s("Discord-Textkanal", "Discord text channel")}
            <WebsiteSelect value={draft.channel_id || ""} onChange={e => change("channel_id", e.target.value || null)}><option value="">{s("Kanal auswählen", "Select a channel")}</option>{state.channels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}</WebsiteSelect>
          </label>
          {kind === "shifts" && <section className="rounded-xl border border-[var(--card-border)] p-4 space-y-3" aria-labelledby="shift-log-heading">
            <h3 id="shift-log-heading" className="font-semibold">{s("Separates Schichtprotokoll", "Separate shift log")}</h3>
            <label>{s("Schicht-Log-Kanal", "Shift log channel")}
              <WebsiteSelect value={draft.log_channel_id || ""} onChange={e => change("log_channel_id", e.target.value || null)}>
                <option value="">{s("Deaktiviert – kein Log-Kanal", "Disabled – no log channel")}</option>
                {draft.log_channel_id && !state.channels.some(channel => channel.id === draft.log_channel_id) && <option value={draft.log_channel_id}>{s("Kanal nicht verfügbar", "Channel unavailable")} · {draft.log_channel_id}</option>}
                {state.channels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
              </WebsiteSelect>
            </label>
            <p className={styles.hint}>{s("Protokolliert Schichtbeginn und -ende, Pausen, automatische Abmeldungen, Schichtplanung, Buchungen, Tausch, Übergaben, Ziele und Abwesenheiten. Jede Meldung zeigt die beteiligten Personen und den Zeitpunkt. Die Sprache folgt dem Server-Setup.", "Logs shift starts and ends, breaks, automatic check-outs, planning, bookings, exchanges, handovers, goals and absences. Each entry shows the people involved and the time. Messages follow the server language.")}</p>
            <p className={styles.hint}>{s("Unabhängig vom Panel-Kanal. Der Bot benötigt Kanal ansehen, Nachrichten senden und Links einbetten. Änderungen unten speichern.", "Independent of the panel channel. The bot needs View Channel, Send Messages and Embed Links. Save your changes below.")}</p>
          </section>}
          {kind !== "ai-chat" ? <>
            <label>{s("Titel der Discord-Nachricht", "Discord message title")}<input value={draft.title || ""} maxLength={120} onChange={e => change("title", e.target.value)} /></label>
            <p className={styles.hint}>{s("Die Nachrichten folgen der Serversprache.", "Messages use the server language.")} <Link className="ct-dashboard-text-link" href={`/dashboard/guild/${guildId}/setup`}>{s("Sprache ändern", "Change language")}</Link></p>
            {kind === "activity-check" && <label>{s("Dauer in Minuten", "Duration in minutes")}<input type="number" min={1} max={10080} value={draft.minutes ?? 1440} onChange={e => change("minutes", Number(e.target.value))} /></label>}
            <label>{s("Nachrichtentext", "Message text")}<textarea rows={4} maxLength={1200} value={draft.message || ""} placeholder={s("Leer lassen für den Standardtext.", "Leave blank to use the default text.")} onChange={e => change("message", e.target.value)} /></label>
            <label>{s("Bild oder GIF als HTTPS-Link", "Image or GIF as an HTTPS link")}<input type="url" maxLength={2048} placeholder="https://…" value={draft.image_url || ""} onChange={e => change("image_url", e.target.value)} /></label>
            <div><span>{s("Nachrichtenfarbe", "Message colour")}</span><MessageColorPicker label={s("Nachrichtenfarbe", "Message colour")} value={draft.color} onChange={color => change("color", color)} /></div>
            {kind === "activity-check" ? <>
              <label>{s("Text des Bestätigungsbuttons", "Confirmation button text")}<input maxLength={80} value={draft.confirm_label || ""} placeholder={s("Bestätigen", "Confirm")} onChange={e => change("confirm_label", e.target.value)} /></label>
              <label>{s("Zusatztext der Auswertung", "Additional summary text")}<textarea rows={3} maxLength={1200} value={draft.result_text || ""} onChange={e => change("result_text", e.target.value)} /></label>
              <label className={styles.toggle}><DashboardToggle checked={!!draft.result_roles_enabled} onChange={e => change("result_roles_enabled", e.target.checked)} />{s("Nach dem Check Statusrollen vergeben", "Assign status roles after the check")}</label>
              <label>{s("Rolle: Aktiv / reagiert", "Role: Active / responded")}<WebsiteSelect disabled={!draft.result_roles_enabled} value={draft.active_role_id || ""} onChange={e => change("active_role_id", e.target.value || null)}><option value="">{s("Keine Rolle", "No role")}</option>{state.roles.map(role => <option key={role.id} value={role.id} disabled={role.assignable === false}>{role.name}{role.assignable === false ? s(" (über der Bot-Rolle)", " (above the bot role)") : ""}</option>)}</WebsiteSelect></label>
              <label>{s("Rolle: Nicht aktiv / nicht reagiert", "Role: Inactive / no response")}<WebsiteSelect disabled={!draft.result_roles_enabled} value={draft.inactive_role_id || ""} onChange={e => change("inactive_role_id", e.target.value || null)}><option value="">{s("Keine Rolle", "No role")}</option>{state.roles.map(role => <option key={role.id} value={role.id} disabled={role.assignable === false}>{role.name}{role.assignable === false ? s(" (über der Bot-Rolle)", " (above the bot role)") : ""}</option>)}</WebsiteSelect></label>
              <p className={styles.hint}>{s("Nach Ablauf oder manuellem Beenden wird die passende Rolle vergeben und die Gegenrolle entfernt. Abgebrochene Checks ändern keine Rollen. Wähle eigene Statusrollen unter der Bot-Rolle; neue Einstellungen gelten nur für neue Checks.", "After the deadline or manual ending, the matching role is assigned and the opposite role is removed. Cancelled checks do not change roles. Choose separate status roles below the bot role; new settings apply only to new checks.")}</p>
            </> : <>
              <label>{s("Text des On-Shift-Buttons", "On-Shift button text")}<input maxLength={80} value={draft.on_label || ""} onChange={e => change("on_label", e.target.value)} /></label>
              <label>{s("Text des Off-Shift-Buttons", "Off-Shift button text")}<input maxLength={80} value={draft.off_label || ""} onChange={e => change("off_label", e.target.value)} /></label>
            </>}
            <div><p className="text-sm mb-2">{s("Teilnehmende Teamrollen", "Participating team roles")}</p><div className={styles.roles}>{[...state.roles, ...(draft.role_ids || []).filter(id => !state.roles.some(role => role.id === id)).map(id => ({ id, name: s("Gelöschte Rolle", "Deleted role") + " · " + id }))].map(role => <label key={role.id}><DashboardToggle checked={draft.role_ids?.includes(role.id) || false} disabled={!draft.role_ids?.includes(role.id) && (draft.role_ids?.length || 0) >= 25} onChange={e => change("role_ids", e.target.checked ? [...(draft.role_ids || []), role.id] : draft.role_ids?.filter(id => id !== role.id))} />{role.name}</label>)}</div>
              <p className={`${styles.hint} mt-2`}>{s("Keine Auswahl: Rollen aus Teamliste und Team-Update übernehmen. Maximal 25 Rollen.", "No selection: use roles from Team List and Team Update. Up to 25 roles.")}</p>
            </div>
          </> : <>
            <label>{s("Cooldown pro Person in Sekunden", "Cooldown per person in seconds")}<input type="number" min={10} max={300} value={draft.cooldown_seconds ?? 10} onChange={e => change("cooldown_seconds", Number(e.target.value))} /></label>
            <label>{s("Gespeicherte Nachrichtenpaare", "Saved message pairs")}<input type="number" min={0} max={10} value={draft.history_pairs ?? 10} onChange={e => change("history_pairs", Number(e.target.value))} /></label>
            <p className={styles.hint}>{s("Ein Paar enthält eine Frage und eine Antwort. 0 deaktiviert den Verlauf für neue Antworten. Alte Verläufe werden beim nächsten Gespräch bereinigt.", "One pair contains a question and an answer. 0 disables history for new replies. Older history is trimmed on the next conversation.")}</p>
            <label>{s("Gesprächsstil und Hinweise", "Conversation style and instructions")}<textarea rows={5} maxLength={2000} value={draft.personality || ""} placeholder={s("Zum Beispiel: freundlich, kurze Antworten, Hilfe für unsere Community.", "For example: friendly, concise answers, help for our community.")} onChange={e => change("personality", e.target.value)} /></label>
          </>}
        </fieldset>
        {kind !== "ai-chat" && <div className={styles.actions}><Button disabled={busy || !!dirty || !state.module_enabled || !draft.channel_id} onClick={() => perform("publish")}>{kind === "activity-check" ? s("Aktivität prüfen", "Start activity check") : s("Panel veröffentlichen / aktualisieren", "Publish / update panel")}</Button></div>}
        {kind !== "ai-chat" && <StageConfiguration guildId={guildId} module={kind} config={draft} />}
        {!!dirty && <p className={`${styles.hint} mt-3`}>{s("Speichere deine Änderungen vor dem Veröffentlichen.", "Save your changes before publishing.")}</p>}
      </section>
      <aside className={styles.card}>
        {kind === "activity-check" && <section className={styles.preview} style={{ borderLeftColor: cssColor(draft.color, "#83c8a1") }}>
          <p className={styles.hint}>{s("Nachrichtenvorschau", "Message preview")}</p><h3 className="font-semibold mt-2">{draft.title}</h3>
          <p className="text-sm whitespace-pre-wrap my-3">{draft.message || (language === "de" ? "Bestätige mit dem Button, dass du aktiv bist." : "Press the button to confirm that you are active.")}</p>
          {draft.image_url?.startsWith("https://") && imageFailed !== draft.image_url && <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.previewImage} src={draft.image_url} alt={s("Nachrichtenbild", "Message image")} loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(draft.image_url || "")} />
          </>}
          {draft.image_url && imageFailed === draft.image_url && <p className={styles.error}>{s("Das Bild konnte nicht geladen werden. Prüfe den direkten Bildlink.", "The image could not be loaded. Check the direct image URL.")}</p>}
          <div className={styles.actions}><span className={styles.status}>{draft.confirm_label || (language === "de" ? "Bestätigen" : "Confirm")}</span></div>
        </section>}
        {kind === "shifts" && <section className={styles.preview} style={{ borderLeftColor: cssColor(draft.color, "#83c8a1") }}>
          <p className={styles.hint}>{s("Components-v2-Vorschau · Buttons werden in Discord bedient", "Components v2 preview · Use the buttons in Discord")}</p>
          <h3 className="font-semibold mt-2"><DiscordEmojiText text={draft.title || panelText("Schichtsystem", "Shift system")} /></h3>
          <p className="text-sm whitespace-pre-wrap my-3"><DiscordEmojiText text={draft.message || panelText("Melde dich zum Dienst an und verwalte deine Schicht direkt hier.", "Check in for duty and manage your shift right here.")} /></p>
          <div className={styles.previewDivider} />
          <p className="text-sm font-semibold">{panelText("Im Dienst", "On duty")}: {(state.active?.length || 0) - pausedCount} · {panelText("In Pause", "On break")}: {pausedCount}</p>
          <p className={styles.hint}>{panelText("Die aktuelle Teamübersicht erscheint hier.", "The current team roster appears here.")}</p>
          <div className={styles.previewDivider} />
          <div className={styles.previewControls}>{previewControls.map(([icon, label]) => <span key={icon} className={styles.previewControl}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/emojis/cloudtix/neutral/neutral_${icon}.png`} alt="" width={18} height={18} />
            <DiscordEmojiText text={label} />
          </span>)}</div>
          <div className={styles.previewDivider} />
          <p className={styles.hint}>{panelText("Rückmeldungen und persönliche Auswertungen sind nur für dich sichtbar. Pausen zählen nicht als Dienstzeit.", "Confirmations and personal statistics are private. Breaks do not count as duty time.")}</p>
          <p className={styles.hint}>CloudTIX · Europe/Berlin · {panelText("Montag–Sonntag", "Monday–Sunday")}</p>
          {draft.image_url?.startsWith("https://") && imageFailed !== draft.image_url && <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.previewImage} src={draft.image_url} alt={s("Nachrichtenbild", "Message image")} loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(draft.image_url || "")} />
          </>}
          {draft.image_url && imageFailed === draft.image_url && <p className={styles.error}>{s("Das Bild konnte nicht geladen werden. Prüfe den direkten Bildlink.", "The image could not be loaded. Check the direct image URL.")}</p>}
        </section>}
        {kind === "activity-check" ? <>
          <h2>{s("Letzte Aktivitäts-Checks", "Recent activity checks")}</h2><p className={styles.hint}>{s("Bis zu drei Checks gleichzeitig. Die Auswertung erscheint nach Ablauf automatisch im selben Discord-Kanal.", "Up to three checks at once. The summary appears automatically in the same Discord channel when time runs out.")}</p>
          {!state.checks?.length && <p className={`${styles.hint} mt-4`}>{s("Noch keine Checks gestartet.", "No checks started yet.")}</p>}
          {state.checks?.map(check => <article key={check.id} className={styles.row}>
            <strong>{check.title}</strong><span className={styles.status}>{status(check.state)}</span><p>{check.responded} {s("reagiert", "responded")} · {check.pending} {s("nicht reagiert", "not responded")}</p><p className={styles.hint}>{s("Frist", "Deadline")}: {date(check.deadline)}</p>{check.role_progress && Object.keys(check.role_progress).length > 0 && <p className={styles.hint}>{s("Statusrollen", "Status roles")}: {check.role_progress.done || 0} {s("angewendet", "applied")} · {check.role_progress.failed || 0} {s("fehlgeschlagen", "failed")} · {check.role_progress.pending || 0} {s("ausstehend", "pending")} · {check.role_progress.left || 0} {s("Server verlassen", "left the server")}</p>}{(check.role_progress?.failed || 0) > 0 && <p className={styles.error}>{s("Prüfe Rollen verwalten und die Position der Statusrollen unter der Bot-Rolle. Danach kannst du fehlgeschlagene Änderungen erneut versuchen.", "Check Manage Roles and ensure the status roles are below the bot role. Then retry failed changes.")}</p>}
            {check.message_id && <a className="ct-dashboard-text-link" target="_blank" rel="noopener noreferrer" href={link(check.channel_id, check.message_id)}>{s("In Discord öffnen", "Open in Discord")}</a>}
            <div className={styles.actions}><Button size="sm" variant="outline" disabled={busy} onClick={() => perform("report", check.id)}>{s("Auswertung", "Results")}</Button>{check.state === "closed" && (check.role_progress?.failed || 0) > 0 && <Button size="sm" variant="outline" disabled={busy || !state.module_enabled} onClick={() => perform("retry-roles", check.id)}>{s("Statusrollen erneut versuchen", "Retry status roles")}</Button>}{check.state === "open" && <><Button size="sm" variant="outline" disabled={busy} onClick={() => perform("end", check.id)}>{s("Beenden", "End")}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => perform("cancel", check.id)}>{s("Abbrechen", "Cancel")}</Button></>}</div>
          </article>)}
          {report && <div className={styles.report} aria-live="polite">{(["responded", "pending"] as const).map(key => <section className={styles.row} key={key}><h3 className="font-semibold">{key === "responded" ? s("Reagiert", "Responded") : s("Nicht reagiert", "Not responded")} ({report[key].length})</h3>{report[key].map(id => <a key={id} href={`https://discord.com/users/${id}`} target="_blank" rel="noopener noreferrer">@{id}</a>)}{!report[key].length && <span>—</span>}</section>)}</div>}
        </> : kind === "shifts" ? <>
          <h2>{s("Gerade im Dienst", "Currently on shift")} · {state.active?.length || 0}</h2><p className={styles.hint}>{s("Schichten bleiben nach einem Bot-Neustart erhalten. Bei Verlust der Teamrolle endet die Schicht automatisch.", "Shifts survive a bot restart. Losing the team role automatically ends a shift.")}</p>
          {state.panel && <a className="ct-dashboard-text-link text-sm mt-4" href={link(state.panel.channel_id, state.panel.message_id)} target="_blank" rel="noopener noreferrer">{s("Schichtpanel in Discord öffnen", "Open shift panel in Discord")}</a>}
          {state.active?.map(shift => <div key={shift.user_id} className={styles.row}><strong>{shift.name}</strong><span className={styles.hint}>{s("Seit", "Since")} {date(shift.started_at)}</span></div>)}
          {!state.active?.length && <p className={`${styles.hint} mt-4`}>{s("Aktuell ist niemand on-shift.", "Nobody is on shift right now.")}</p>}
          <p className={`${styles.hint} mt-4`}>{s("Pro Server gibt es ein aktives Schichtpanel. Veröffentlichst du es in einem neuen Kanal, ersetzt es das vorherige Panel.", "Each server has one active shift panel. Publishing in a new channel replaces the previous panel.")}</p>
        </> : <>
          <h2>{s("KI-Chat im Überblick", "AI chat at a glance")}</h2><p className={state.provider_configured ? styles.status : styles.error}>{state.provider_configured ? s("KI-Anbieter eingerichtet", "AI provider configured") : s("Noch kein KI-Anbieter eingerichtet. Der Bot-Inhaber muss den API-Key in der Serverumgebung hinterlegen.", "No AI provider configured yet. The bot owner needs to set the API key in the server environment.")}</p>
          <div className={styles.row}><strong>/chat</strong><p className={styles.hint}>{s("Mit dem Bot schreiben. Antworten folgen der Server-Sprache im Setup.", "Talk to the bot. Replies follow the server language in Setup.")}</p></div>
          <div className={styles.row}><strong>/chat-clear</strong><p className={styles.hint}>{s("Löscht den eigenen gespeicherten Gesprächsverlauf auf diesem Server.", "Deletes your own saved conversation history on this server.")}</p></div>
          <p className={`${styles.hint} mt-4`}>{s("Verläufe sind nach Person, Server und Kanal getrennt und werden höchstens 30 Tage gespeichert. Fragen werden zur Beantwortung an den eingerichteten KI-Anbieter gesendet. Der Bot führt keine Aktionen aus.", "History is separate for each person, server and channel and is kept for up to 30 days. Questions are sent to the configured AI provider for a reply. The bot cannot perform actions.")}</p>
        </>}
      </aside>
    </div>
    </div>
    <StickySaveBar id={`team-tool-save-${kind}`} count={dirty} busy={busy} shake={guard.shake} onSave={() => perform("save")} onDiscard={() => { setDraft(saved); setError(""); }} />
  </>;
}

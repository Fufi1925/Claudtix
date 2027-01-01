"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ExternalLink, Loader2, RefreshCw, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { SupportAiOverview, SupportAiSettings, SupportAiTicket, SupportAiTicketDetail, SupportAiTrial } from "@/lib/support-ai";
import styles from "./support-ai.module.css";

type Copy = (de: string, en: string) => string;
type View = "tickets" | "trial" | "settings" | "knowledge";

function useCopy() {
  const { language } = useLanguage();
  const english = language === "en";
  const t = useCallback<Copy>((de, en) => (english ? en : de), [english]);
  return { t, english, locale: english ? "en-GB" : "de-DE" };
}

const message = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);
const KIND: Record<string, [string, string]> = {
  feature: ["Bereiche", "areas"], guide: ["Anleitungen", "guides"], interface: ["Oberflächen", "screens"], setting: ["Einstellungen", "settings"],
  error: ["Meldungen", "messages"], command: ["Befehle", "commands"], discord: ["Discord-Themen", "Discord topics"], api: ["Team-Einträge", "team entries"],
};
const REASON: Record<string, [string, string]> = {
  user_request: ["Wunsch nach einem Menschen", "Asked for a human"], no_solution: ["Keine verlässliche Lösung", "No reliable solution"], bug: ["Möglicher Fehler", "Possible bug"],
  permission: ["Braucht Rechte des Teams", "Needs team permissions"], manual: ["Manuelle Prüfung", "Manual review"], outage: ["KI-Zugang gestört", "AI access failed"], limit: ["Sehr langes Gespräch", "Very long conversation"],
};
const STATUS: Record<SupportAiTicket["status"], [string, string, string]> = {
  active: ["KI antwortet", "AI is answering", "good"], ask: ["Wartet auf Bestätigung", "Waiting for confirmation", ""], solved: ["Gelöst", "Solved", "good"],
  escalated: ["Team gerufen", "Team called", "warn"], human: ["Team hilft", "Team is helping", ""],
};

function Status({ ticket, t }: { ticket: Pick<SupportAiTicket, "status" | "closed_at">; t: Copy }) {
  if (ticket.closed_at) return <span className={styles.tag}>{t("Geschlossen", "Closed")}</span>;
  const [de, en, tone] = STATUS[ticket.status] ?? STATUS.active;
  return <span className={styles.tag} data-tone={tone}>{t(de, en)}</span>;
}

export function SupportAiPanel({ guildId }: { guildId: string }) {
  const { t, locale } = useCopy();
  const confirm = useDashboardConfirmation();
  const [data, setData] = useState<SupportAiOverview | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("tickets");
  const [switching, setSwitching] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const value = await api.supportAi(guildId, signal);
      setData(value); setError("");
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") return;
      setError(message(cause, "Error"));
    }
  }, [guildId]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (!data) return <div data-no-translate className={styles.root}>{error
    ? <div className={styles.empty} role="alert"><h2>{t("Die Beta Ticket-KI lässt sich gerade nicht laden", "The beta ticket AI can't be loaded right now")}</h2><p className={styles.note}>{error}</p>
        <button type="button" className={styles.button} onClick={() => { setError(""); void load(); }}>{t("Erneut laden", "Try again")}</button></div>
    : <div className={styles.wait} role="status"><Loader2 className="animate-spin" size={22} aria-hidden />{t("Status wird geladen …", "Loading status …")}</div>}</div>;

  const toggle = async (enabled: boolean) => {
    if (!enabled && !await confirm({
      title: { de: "Beta Ticket-KI ausschalten?", en: "Turn off the beta ticket AI?" }, confirmLabel: { de: "Ausschalten", en: "Turn off" },
      message: { de: "Danach antwortet auf diesem Server wieder die bisherige Ticket-KI mit ihrem eigenen Wissen.", en: "The previous ticket AI and its own knowledge will answer on this server again." },
    })) return;
    setSwitching(true);
    try {
      setData(await api.saveSupportAi(guildId, { enabled }));
      toast.success(enabled ? t("Beta Ticket-KI ist an.", "Beta ticket AI is on.") : t("Beta Ticket-KI ist aus. Die bisherige Ticket-KI übernimmt.", "Beta ticket AI is off. The previous ticket AI takes over."));
    } catch (cause) { toast.error(message(cause, t("Das hat nicht geklappt.", "That didn't work."))); }
    finally { setSwitching(false); }
  };
  const { status, statistics } = data;
  const problems: Record<string, string> = {
    key: t("Auf dem Bot-Server fehlt der vorhandene KI-Zugang der Ticket-KI.", "The existing ticket AI access is missing on the bot server."),
    paused: t("Der KI-Zugang hat mehrfach nicht geantwortet. Neue Versuche starten nach einer kurzen Pause. Tickets gehen bis dahin an das Team.", "The AI access failed several times. It is tried again after a short pause. Until then tickets go to the team."),
    knowledge: t("Das Wissenspaket fehlt. Spiele das aktuelle Bot-Paket ein.", "The knowledge package is missing. Install the current bot package."),
    tickets: t("Das Ticket-System ist noch nicht bereit.", "The ticket system is not ready yet."),
  };
  const views: [View, string][] = [["tickets", "Tickets"], ["trial", t("Testbereich", "Try it")], ["settings", t("Einstellungen", "Settings")], ["knowledge", t("Wissen", "Knowledge")]];
  const move = (event: React.KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + views.length) % views.length;
    setView(views[next][0]);
    tabs.current?.querySelectorAll("button")[next]?.focus();
  };

  return <div data-no-translate className={styles.root}>
    <section className={styles.state} aria-label={t("Betriebsstatus", "Operating status")}>
      <span className={styles.signal} data-state={status.state} aria-hidden />
      <div className={styles.stateText}>
        <strong>{status.state === "on" ? t("Beantwortet Tickets", "Answering tickets") : status.state === "off" ? t("Ausgeschaltet", "Turned off") : t("Eingeschränkt", "Limited")}</strong>
        <span className={styles.note}>{status.state === "off"
          ? t("Die bisherige Ticket-KI ist zuständig.", "The previous ticket AI is in charge.")
          : statistics.last ? t("Zuletzt aktiv ", "Last active ") + new Date(statistics.last.at * 1000).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : t("Noch keine Antwort gesendet.", "No answer sent yet.")}</span>
      </div>
      <label className={styles.power}>{t("Beta aktiv", "Beta active")}
        <Switch checked={data.settings.enabled} disabled={!data.can_manage || switching} onCheckedChange={value => void toggle(value)} aria-label={t("Beta Ticket-KI", "Beta ticket AI")} /></label>
    </section>
    {status.problems.length > 0 && <div role="status">{status.problems.map(key => <p key={key} className={styles.problem}>{problems[key] ?? key}</p>)}</div>}
    <Figures data={data} />
    <div className={styles.tabs} role="tablist" aria-label={t("Bereiche", "Sections")} ref={tabs}>
      {views.map(([key, label], index) => <button key={key} type="button" role="tab" id={`support-ai-tab-${key}`} aria-controls="support-ai-view" aria-selected={view === key} tabIndex={view === key ? 0 : -1}
        onClick={() => setView(key)} onKeyDown={event => move(event, index)}>{label}</button>)}
    </div>
    <div id="support-ai-view" role="tabpanel" aria-labelledby={`support-ai-tab-${view}`} key={view} className={styles.view}>
      {view === "tickets" && <Tickets guildId={guildId} />}
      {view === "trial" && <Trial guildId={guildId} />}
      {view === "settings" && <Settings guildId={guildId} data={data} onSaved={setData} />}
      {view === "knowledge" && <Knowledge guildId={guildId} data={data} onChanged={setData} />}
    </div>
  </div>;
}

function Figures({ data }: { data: SupportAiOverview }) {
  const { t, locale } = useCopy();
  const { statistics: s } = data;
  const [hover, setHover] = useState<number | null>(null);
  const number = (value: number) => value.toLocaleString(locale);
  const days = useMemo(() => {
    const known = new Map(s.daily.map(row => [row.day, row]));
    return Array.from({ length: s.days }, (_, index) => {
      const day = new Date(Date.now() - (s.days - 1 - index) * 86400000).toISOString().slice(0, 10);
      return known.get(day) ?? { day, answers: 0, escalated: 0, solved: 0 };
    });
  }, [s]);
  const top = Math.max(1, ...days.map(row => row.answers));
  const date = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString(locale, { day: "numeric", month: "short" });
  const shown = hover === null ? null : days[hover];
  return <section className={styles.chart} aria-labelledby="support-ai-figures">
    <h2 id="support-ai-figures">{t("Letzte 30 Tage", "Last 30 days")}</h2>
    <dl className={styles.figures}>
      <div className={styles.figure}><dt>{t("KI-Antworten", "AI answers")}</dt><dd>{number(s.answers)}</dd><small>{s.median_ms ? t(`meist in ${(s.median_ms / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} s`, `usually in ${(s.median_ms / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} s`) : t("noch keine Zeitmessung", "no timing yet")}</small></div>
      <div className={styles.figure}><dt>{t("Gelöste Tickets", "Solved tickets")}</dt><dd>{number(s.solved)}</dd><small>{t(`von ${number(s.opened)} neuen Tickets`, `of ${number(s.opened)} new tickets`)}</small></div>
      <div className={styles.figure}><dt>{t("An das Team", "Passed to the team")}</dt><dd>{number(s.escalated)}</dd><small>{s.reasons[0] ? t("häufigster Grund: ", "top reason: ") + t(...(REASON[s.reasons[0].reason] ?? [s.reasons[0].reason, s.reasons[0].reason])) : t("keine Übergabe", "no handover")}</small></div>
      <div className={styles.figure}><dt>{t("Bewertung", "Rating")}</dt><dd>{s.rating === null ? "–" : s.rating.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</dd><small>{s.ratings ? t(`von 5, ${number(s.ratings)} Stimmen`, `out of 5, ${number(s.ratings)} votes`) : t("noch keine Stimmen", "no votes yet")}</small></div>
    </dl>
    {s.answers > 0 && <>
      <div className={styles.chartHead}><h3>{t("Antworten pro Tag", "Answers per day")}</h3><span className={styles.small} aria-live="polite">{shown ? `${date(shown.day)}: ${number(shown.answers)}` : `${date(days[0].day)} – ${date(days[days.length - 1].day)}`}</span></div>
      <div className={styles.bars} role="img" aria-label={t(`Antworten pro Tag, höchstens ${top} an einem Tag`, `Answers per day, up to ${top} on one day`)} onMouseLeave={() => setHover(null)}>
        {days.map((row, index) => <span key={row.day} className={styles.bar} onMouseEnter={() => setHover(index)}><i style={{ height: row.answers ? `${Math.max(4, row.answers / top * 100)}%` : 0 }} /></span>)}
      </div>
      <details><summary className={styles.small} style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer" }}>{t("Als Tabelle zeigen", "Show as table")}</summary>
        <table className={styles.table}><thead><tr><th scope="col">{t("Tag", "Day")}</th><th scope="col">{t("Antworten", "Answers")}</th><th scope="col">{t("Gelöst", "Solved")}</th><th scope="col">{t("An das Team", "To the team")}</th></tr></thead>
          <tbody>{s.daily.map(row => <tr key={row.day}><td>{date(row.day)}</td><td>{number(row.answers)}</td><td>{number(row.solved)}</td><td>{number(row.escalated)}</td></tr>)}</tbody></table></details>
    </>}
  </section>;
}

/* ── Tickets ─────────────────────────────────────────────────────── */

function Tickets({ guildId }: { guildId: string }) {
  const { t, locale } = useCopy();
  const [rows, setRows] = useState<SupportAiTicket[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const load = useCallback((signal?: AbortSignal) => api.supportAiTickets(guildId, signal).then(value => { setRows(value.tickets); setError(""); })
    .catch(cause => { if (!(cause instanceof Error && cause.name === "AbortError")) setError(message(cause, "Error")); }), [guildId]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  if (error) return <div className={styles.empty} role="alert"><h2>{t("Tickets konnten nicht geladen werden", "Tickets could not be loaded")}</h2><p className={styles.note}>{error}</p><button type="button" className={styles.button} onClick={() => void load()}>{t("Erneut laden", "Try again")}</button></div>;
  if (!rows) return <div className={styles.wait} role="status"><Loader2 className="animate-spin" size={22} aria-hidden />{t("Tickets werden geladen …", "Loading tickets …")}</div>;
  if (!rows.length) return <div className={styles.empty}><h2>{t("Noch keine Tickets", "No tickets yet")}</h2><p className={styles.note}>{t("Neue Tickets erscheinen hier mit Support-Informationen und Zusammenfassung. 30 Tage nach dem Schließen werden sie entfernt.", "New tickets appear here with support information and a summary. They are removed 30 days after closing.")}</p></div>;
  return <div className={styles.desk} data-open={Boolean(open)}>
    <nav className={styles.side} aria-label={t("Tickets", "Tickets")}><ul className={styles.list}>{rows.map(row => <li key={row.channel_id}>
      <button type="button" aria-current={open === row.channel_id} onClick={() => setOpen(row.channel_id)}>
        <strong>{row.user || t("Unbekannt", "Unknown")}</strong><time dateTime={new Date(row.updated_at * 1000).toISOString()}>{new Date(row.updated_at * 1000).toLocaleDateString(locale, { day: "numeric", month: "short" })}</time>
        <Status ticket={row} t={t} /><span>{row.category || (row.channel_name && `#${row.channel_name}`)}</span></button></li>)}</ul></nav>
    {open ? <Detail key={open} guildId={guildId} channelId={open} onBack={() => setOpen("")} onChanged={() => void load()} />
      : <div className={styles.detail}><div className={styles.empty}><h2>{t("Ticket auswählen", "Select a ticket")}</h2><p className={styles.note}>{t("Du siehst dann Nutzer, Server, technische Diagnose und den Verlauf.", "You will see the user, servers, technical diagnosis and the conversation.")}</p></div></div>}
  </div>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return <section className={styles.section} aria-labelledby={id}><h3 id={id}>{title}</h3>{children}</section>;
}

function Detail({ guildId, channelId, onBack, onChanged }: { guildId: string; channelId: string; onBack: () => void; onChanged: () => void }) {
  const { t, locale } = useCopy();
  const [data, setData] = useState<SupportAiTicketDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.supportAiTicket(guildId, channelId, controller.signal).then(setData).catch(cause => { if (!(cause instanceof Error && cause.name === "AbortError")) setError(message(cause, "Error")); });
    return () => controller.abort();
  }, [guildId, channelId]);
  const act = async (kind: string, work: () => Promise<SupportAiTicketDetail>, done: string) => {
    setBusy(kind);
    try { setData(await work()); onChanged(); toast.success(done); }
    catch (cause) { toast.error(message(cause, t("Das hat nicht geklappt.", "That didn't work."))); }
    finally { setBusy(""); }
  };
  const back = <button type="button" className={`${styles.button} ${styles.back}`} onClick={onBack}><ArrowLeft size={16} aria-hidden />{t("Alle Tickets", "All tickets")}</button>;
  if (error) return <div className={styles.detail}>{back}<div className={styles.empty} role="alert"><h2>{t("Ticket nicht verfügbar", "Ticket unavailable")}</h2><p className={styles.note}>{error}</p></div></div>;
  if (!data) return <div className={styles.detail}>{back}<div className={styles.wait} role="status"><Loader2 className="animate-spin" size={22} aria-hidden />{t("Ticket wird geladen …", "Loading ticket …")}</div></div>;
  const { ticket, snapshot, escalation } = data;
  const when = (value: number, time = false) => value ? new Date(value * 1000).toLocaleString(locale, time ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }) : t("unbekannt", "unknown");
  const server = snapshot?.server;
  const own = snapshot?.servers.find(item => item.id === snapshot.server_id);
  const tone = { critical: "bad", high: "bad", medium: "warn", low: "" } as const;
  const roles = { user: snapshot?.user.name || t("Nutzer", "User"), ai: t("Beta Ticket-KI", "Beta ticket AI"), bot: "CloudTIX", team: "Team" };
  return <article className={styles.detail}>
    {back}
    <header className={styles.detailHead}><div style={{ display: "grid", gap: 6 }}><h2>{snapshot?.user.name || ticket.channel_name || t("Ticket", "Ticket")}</h2><Status ticket={ticket} t={t} /></div>
      <div className={styles.actions}>
        {(ticket.status === "human" || ticket.status === "escalated") && !ticket.closed_at && <button type="button" className={styles.button} disabled={Boolean(busy)} onClick={() => void act("resume", () => api.resumeSupportTicket(guildId, channelId), t("Die KI antwortet wieder.", "The AI is answering again."))}><RotateCcw size={16} aria-hidden />{t("An KI zurückgeben", "Return to AI")}</button>}
        <button type="button" className={styles.button} disabled={Boolean(busy)} aria-busy={busy === "refresh"} onClick={() => void act("refresh", () => api.refreshSupportTicket(guildId, channelId), t("Diagnose aktualisiert.", "Diagnosis updated."))}><RefreshCw size={16} aria-hidden className={busy === "refresh" ? "animate-spin" : ""} />{t("Diagnose aktualisieren", "Update diagnosis")}</button>
        {ticket.url && <a className={styles.button} href={ticket.url} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden />{t("In Discord öffnen", "Open in Discord")}</a>}
      </div></header>

    {(escalation || ticket.summary) && <Section title={t("KI-Zusammenfassung", "AI summary")}>
      {escalation ? <dl className={styles.facts} style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
        <div><dt>{t("Grund der Übergabe", "Reason for handover")}</dt><dd>{escalation.reason_label}</dd></div>
        {escalation.problem && <div><dt>{t("Ursprüngliches Problem", "Original problem")}</dt><dd>{escalation.problem}</dd></div>}
        {escalation.cause && <div><dt>{t("Mögliche Ursache", "Possible cause")}</dt><dd>{escalation.cause}</dd></div>}
        {escalation.tried.length > 0 && <div><dt>{t("Schon vorgeschlagen", "Already suggested")}</dt><dd><ul style={{ paddingLeft: 18, listStyle: "disc" }}>{escalation.tried.map(item => <li key={item}>{item}</li>)}</ul></dd></div>}
        {escalation.errors.length > 0 && <div><dt>{t("Fehlermeldungen", "Error messages")}</dt><dd>{escalation.errors.join(" · ")}</dd></div>}
        {escalation.screenshots > 0 && <div><dt>Screenshots</dt><dd>{t(`${escalation.screenshots} im Ticket`, `${escalation.screenshots} in the ticket`)}</dd></div>}
      </dl> : <p className={styles.note}>{ticket.summary}</p>}</Section>}

    {snapshot ? <>
      <Section title={t("Nutzer", "User")}><dl className={styles.facts}>
        <div><dt>{t("Discord-ID", "Discord ID")}</dt><dd>{snapshot.user.id}</dd></div><div><dt>{t("Konto erstellt", "Account created")}</dt><dd>{when(snapshot.user.created_at)}</dd></div>
        <div><dt>{t("Auf dem Support-Server seit", "On the support server since")}</dt><dd>{snapshot.user.present ? when(snapshot.user.joined_at) : t("nicht mehr Mitglied", "no longer a member")}</dd></div></dl></Section>
      <Section title={t("Verwaltbare Server mit CloudTIX", "Managed servers with CloudTIX")}>{snapshot.servers.length ? <ul className={styles.servers}>{snapshot.servers.map(item => <li key={item.id}>
        <button type="button" aria-pressed={item.id === snapshot.server_id} disabled={Boolean(busy)} onClick={() => void act(item.id, () => api.refreshSupportTicket(guildId, channelId, item.id), t("Betroffener Server gewählt.", "Affected server selected."))}>
          {item.icon ? <img className={styles.icon} src={item.icon} alt="" referrerPolicy="no-referrer" /> : <span className={styles.icon} aria-hidden>{item.name.slice(0, 1).toUpperCase()}</span>}
          <span><strong>{item.name}</strong><small>{item.authority_label} · {item.id}</small></span>{busy === item.id && <Loader2 size={16} className="animate-spin" aria-hidden />}</button></li>)}</ul>
        : <p className={styles.note}>{t("Diese Person verwaltet keinen Server mit CloudTIX.", "This person does not manage a server with CloudTIX.")}</p>}</Section>
      {own && <Section title={t("Berechtigungen", "Permissions")}><dl className={styles.facts}>
        <div><dt>{t(`Rechte auf ${own.name}`, `Permissions on ${own.name}`)}</dt><dd>{own.permissions.join(", ") || t("keine", "none")}</dd></div>
        <div><dt>{t("Dashboard", "Dashboard")}</dt><dd>{snapshot.dashboard ? t(`Alle ${snapshot.dashboard.areas.length} Bereiche`, `All ${snapshot.dashboard.areas.length} areas`) + (snapshot.dashboard.restricted.length ? t(", außer: ", ", except: ") + snapshot.dashboard.restricted.join(", ") : "") : "–"}</dd></div></dl></Section>}
      {server && <>
        <Section title={t(`CloudTIX auf ${server.name}`, `CloudTIX on ${server.name}`)}><dl className={styles.facts}>
          <div><dt>Status</dt><dd>{server.bot_ready ? t("Bereit", "Ready") : t("Startet gerade", "Starting")}</dd></div>
          <div><dt>{t("Bot-Rechte", "Bot permissions")}</dt><dd>{server.bot_administrator ? "Administrator" : server.bot_missing.length ? t("Es fehlen: ", "Missing: ") + server.bot_missing.join(", ") : t("Grundrechte vorhanden", "Basic permissions present")}</dd></div>
          <div><dt>Premium</dt><dd>{server.premium ? t("Aktiv", "Active") : t("Nicht aktiv", "Not active")}</dd></div>{server.prefix && <div><dt>{t("Präfix", "Prefix")}</dt><dd>{server.prefix}</dd></div>}</dl>
          <ul className={styles.modules}>{server.modules.filter(item => item.configured || !item.enabled || item.missing.length > 0 && item.configured).map(item => <li key={item.key} className={styles.tag} data-tone={!item.enabled ? "" : item.missing.length ? "bad" : "good"}>{item.name}{!item.enabled && t(" (aus)", " (off)")}{item.enabled && item.missing.length > 0 && t(" (Rechte fehlen)", " (missing permissions)")}</li>)}</ul></Section>
        <Section title={t("Erkannte Ursachen", "Detected causes")}>{server.causes.length ? <ul className={styles.causes}>{server.causes.map((item, index) => <li key={index}><span className={styles.tag} data-tone={tone[item.severity]}><b>{item.area}</b></span><span>{item.problem}</span><span className={styles.small}>{item.solution}</span></li>)}</ul>
          : <p className={styles.note}>{t("Nichts Auffälliges gefunden.", "Nothing unusual found.")}</p>}<p className={styles.small}>{t("Stand ", "As of ") + when(snapshot.collected_at, true)}{!server.deep && t(". „Diagnose aktualisieren“ prüft zusätzlich gelöschte Kanäle, Rollen und Panels.", ". “Update diagnosis” also checks deleted channels, roles and panels.")}</p></Section></>}
    </> : <Section title={t("Support-Informationen", "Support information")}><p className={styles.note}>{t("Noch nicht erfasst. Wähle „Diagnose aktualisieren“.", "Not collected yet. Choose “Update diagnosis”.")}</p></Section>}

    <Section title={t("Verlauf", "Conversation")}>{data.messages.length ? <ol className={styles.talk} tabIndex={0} aria-label={t("Nachrichten im Ticket", "Messages in this ticket")}>{data.messages.map(item => <li key={item.id} data-role={item.role}>
      <span className={styles.small}>{item.role === "team" ? item.author : roles[item.role]} · {new Date(item.at * 1000).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</span>
      <div className={styles.bubble}>{item.text}{item.attachments > 0 && <span className={styles.small}>{item.text && "\n"}{t(`${item.attachments} Anhang`, `${item.attachments} attachment`)}</span>}</div></li>)}</ol>
      : <p className={styles.note}>{t("Der Kanal ist gelöscht oder enthält keine Nachrichten. CloudTIX speichert den Verlauf hier nicht.", "The channel was deleted or has no messages. CloudTIX does not store the conversation here.")}</p>}</Section>
  </article>;
}

/* ── Testbereich ─────────────────────────────────────────────────── */

type Line = { role: "user" | "assistant"; text: string; result?: SupportAiTrial };

function Trial({ guildId }: { guildId: string }) {
  const { t, locale } = useCopy();
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const send = async (value: string) => {
    const question = value.trim();
    if (!question || busy) return;
    const history = lines.slice(-10).map(({ role, text: said }) => ({ role, text: said.slice(0, 2000) }));
    setLines(current => [...current, { role: "user", text: question }]); setText(""); setBusy(true); setError("");
    try {
      const result = await api.testSupportAi(guildId, question, history);
      setLines(current => [...current, { role: "assistant", text: result.text, result }]);
    } catch (cause) { setError(message(cause, t("Keine Antwort erhalten.", "No answer received."))); setLines(current => current.slice(0, -1)); setText(question); }
    finally { setBusy(false); requestAnimationFrame(() => end.current?.scrollIntoView({ block: "nearest" })); }
  };
  const samples = [t("Wie aktiviere ich die Statistiken?", "How do I enable the statistics?"), t("Der Bot vergibt nach der Verifizierung keine Rolle", "The bot doesn't give a role after verification"), t("Wie verstecke ich einen Kanal?", "How do I hide a channel?")];
  const action: Record<SupportAiTrial["action"], string> = { answer: t("Antwort", "Answer"), clarify: t("Rückfrage", "Question"), escalate: t("Übergabe an das Team", "Handover to the team"), solved: t("Problem gelöst", "Problem solved"), off_topic: t("Thema abgelehnt", "Topic declined"), smalltalk: t("Kurze Antwort", "Short reply") };
  return <div className={styles.trial}>
    <p className={styles.note}>{t("Stelle eine Frage wie in einem Ticket. Der Test nutzt dasselbe Wissen, sendet nichts an Discord und zählt nicht in den Statistiken.", "Ask a question as in a ticket. The test uses the same knowledge, sends nothing to Discord and is not counted in the statistics.")}</p>
    {!lines.length && <div className={styles.samples}>{samples.map(item => <button key={item} type="button" disabled={busy} onClick={() => void send(item)}>{item}</button>)}</div>}
    <ol className={styles.talk} style={{ maxHeight: "none" }} aria-live="polite">{lines.map((line, index) => <li key={index} data-role={line.role === "assistant" ? "ai" : "user"}>
      <div className={styles.bubble}>{line.text}</div>
      {line.result?.guides.map(guide => <figure key={guide.id} style={{ margin: 0, display: "grid", gap: 6 }}><img className={styles.shot} src={`/api/bot/support-ai/${guildId}/guides/${guide.id}`} alt={guide.caption} /><figcaption className={styles.meta}>{guide.caption}</figcaption></figure>)}
      {line.result && <p className={styles.meta}>{action[line.result.action]}{line.result.reason && ` (${line.result.reason})`} · {line.result.model ? `${(line.result.milliseconds / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} s` : line.result.cached ? t("aus dem Zwischenspeicher", "from cache") : t("ohne KI-Anfrage", "without an AI request")}{line.result.sources.length > 0 && <><br />{t("Wissen: ", "Knowledge: ")}{line.result.sources.map(item => item.title + (item.stale ? t(" (zu prüfen)", " (needs review)") : "")).join(", ")}</>}</p>}</li>)}
      {busy && <li data-role="ai"><div className={styles.bubble} role="status"><Loader2 size={16} className="animate-spin" aria-hidden /> <span className="sr-only">{t("Antwort wird geschrieben …", "Writing an answer …")}</span></div></li>}</ol>
    {error && <p role="alert" className={styles.problem}>{error}</p>}
    <form className={styles.composer} onSubmit={event => { event.preventDefault(); void send(text); }}>
      <textarea className={styles.field} value={text} maxLength={2000} rows={2} aria-label={t("Testfrage", "Test question")} placeholder={t("Beschreibe ein Problem …", "Describe a problem …")} onChange={event => setText(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(text); } }} />
      <button type="submit" className={styles.button} data-main="true" disabled={busy || !text.trim()}><Send size={16} aria-hidden />{t("Senden", "Send")}</button></form>
    {lines.length > 0 && <button type="button" className={styles.button} style={{ width: "max-content" }} disabled={busy} onClick={() => { setLines([]); setError(""); }}>{t("Neues Gespräch", "New conversation")}</button>}
    <div ref={end} />
  </div>;
}

/* ── Einstellungen ───────────────────────────────────────────────── */

function Settings({ guildId, data, onSaved }: { guildId: string; data: SupportAiOverview; onSaved: (value: SupportAiOverview) => void }) {
  const { t } = useCopy();
  const [draft, setDraft] = useState<SupportAiSettings>(data.settings);
  const [busy, setBusy] = useState(false);
  const changed = (Object.keys(draft) as (keyof SupportAiSettings)[]).filter(key => key !== "enabled" && key !== "updated_at" && JSON.stringify(draft[key]) !== JSON.stringify(data.settings[key]));
  const guard = useSaveGuard(changed.length, "support-ai-save");
  const locked = !data.can_manage || busy;
  const set = <K extends keyof SupportAiSettings>(key: K, value: SupportAiSettings[K]) => setDraft(current => ({ ...current, [key]: value }));
  const invalid = (["auto_close_hours", "max_answers", "hourly_limit"] as const).some(key => !Number.isInteger(draft[key]) || draft[key] < data.limits[key][0] || draft[key] > data.limits[key][1]);
  const save = async () => {
    setBusy(true);
    try {
      const value = await api.saveSupportAi(guildId, Object.fromEntries(changed.map(key => [key, draft[key]])));
      onSaved(value); setDraft(value.settings); toast.success(t("Gespeichert.", "Saved."));
    } catch (cause) { toast.error(message(cause, t("Speichern hat nicht geklappt.", "Saving didn't work."))); }
    finally { setBusy(false); }
  };
  const toggle = (key: "answer_opening" | "read_images" | "send_guides" | "support_info" | "ping_team" | "ask_rating" | "auto_close", title: string, hint: string) =>
    <label className={styles.option}><span><b>{title}</b><span className={styles.small}>{hint}</span></span><Switch checked={draft[key]} disabled={locked} onCheckedChange={value => set(key, value)} aria-label={title} /></label>;
  const amount = (key: "auto_close_hours" | "max_answers" | "hourly_limit", title: string, hint: string) =>
    <label className={styles.option}><span><b>{title}</b><span className={styles.small}>{hint} {t(`${data.limits[key][0]} bis ${data.limits[key][1]}.`, `${data.limits[key][0]} to ${data.limits[key][1]}.`)}</span></span>
      <input className={styles.field} type="number" inputMode="numeric" min={data.limits[key][0]} max={data.limits[key][1]} value={Number.isNaN(draft[key]) ? "" : draft[key]} disabled={locked} onChange={event => set(key, event.target.valueAsNumber)} /></label>;
  return <div className={styles.options}>
    {!data.can_manage && <p className={styles.problem}>{t("Du kannst Tickets ansehen und testen. Einstellungen ändert, wer den Server verwaltet oder das Teamrecht für Tickets hat.", "You can view tickets and run tests. Settings can be changed by server managers or team members with the ticket permission.")}</p>}
    <section className={styles.group}><h2>{t("Antworten", "Answers")}</h2>
      {toggle("answer_opening", t("Beim Öffnen direkt antworten", "Answer as soon as a ticket opens"), t("Nutzt Kategorie, Formular und Anhänge. Sonst begrüßt die KI nur.", "Uses category, form and attachments. Otherwise the AI only says hello."))}
      {toggle("read_images", t("Screenshots auswerten", "Read screenshots"), t("Bis zu drei Bilder je Nachricht, höchstens 5 MB pro Bild.", "Up to three images per message, 5 MB each."))}
      {toggle("send_guides", t("Bilder zu Anleitungen senden", "Send pictures with instructions"), t(`${data.guides.available} aktuelle Dashboard-Bilder vorhanden.`, `${data.guides.available} current dashboard pictures available.`) + (data.guides.stale ? t(` ${data.guides.stale} sind veraltet und werden nicht gesendet.`, ` ${data.guides.stale} are outdated and not sent.`) : ""))}
      {amount("max_answers", t("Antworten je Ticket", "Answers per ticket"), t("Danach übernimmt das Team.", "Then the team takes over."))}
      {amount("hourly_limit", t("Antworten je Person und Stunde", "Answers per person and hour"), t("Schützt das gemeinsame KI-Kontingent.", "Protects the shared AI quota."))}
    </section>
    <section className={styles.group}><h2>{t("Ticket-Kategorien", "Ticket categories")}</h2><p className={styles.small}>{t("Ohne Auswahl antwortet die KI in allen Kategorien.", "Without a selection the AI answers in every category.")}</p>
      {data.categories.length ? <div className={styles.checks}>{data.categories.map(item => <label key={item.id}><input type="checkbox" disabled={locked} checked={draft.category_ids.includes(item.id)} onChange={event => set("category_ids", event.target.checked ? [...draft.category_ids, item.id].sort((a, b) => a - b) : draft.category_ids.filter(id => id !== item.id))} />{item.name}</label>)}</div>
        : <p className={styles.note}>{t("Noch keine Ticket-Kategorien angelegt.", "No ticket categories yet.")}</p>}</section>
    <section className={styles.group}><h2>{t("Übergabe an das Team", "Handover to the team")}</h2>
      {toggle("ping_team", t("Teamrollen erwähnen", "Mention team roles"), t("Einmal je Übergabe. Übernommene Tickets lösen keinen Ping aus.", "Once per handover. Claimed tickets never ping."))}
      {toggle("support_info", t("Support-Informationen erfassen", "Collect support information"), t("Konto, verwaltete Server mit CloudTIX und deren Zustand. Nutzer werden im Ticket darüber informiert.", "Account, managed servers with CloudTIX and their state. Users are informed in the ticket."))}
      <label className={styles.option}><span><b>{t("Interner Kanal", "Internal channel")}</b><span className={styles.small}>{t("Erhält Support-Karten und Zusammenfassungen. Zur Wahl stehen nur Kanäle, die @everyone nicht sieht.", "Receives support cards and summaries. Only channels hidden from @everyone are listed.")}</span></span>
        <select className={styles.field} value={draft.info_channel_id} disabled={locked} onChange={event => set("info_channel_id", event.target.value)}><option value="">{t("Nur über den Button im Ticket", "Only through the ticket button")}</option>{data.channels.map(item => <option key={item.id} value={item.id}>#{item.name}</option>)}</select></label>
    </section>
    <section className={styles.group}><h2>{t("Abschluss", "Closing")}</h2>
      {toggle("ask_rating", t("Nach Bewertung fragen", "Ask for a rating"), t("Erst nachdem die Person die Lösung bestätigt hat.", "Only after the person confirms the solution."))}
      {toggle("auto_close", t("Bei Inaktivität schließen", "Close when inactive"), t("Mit Hinweis vorher. Tickets, die das Team betreut, bleiben offen.", "With a notice first. Tickets handled by the team stay open."))}
      {draft.auto_close && amount("auto_close_hours", t("Wartezeit in Stunden", "Waiting time in hours"), t("Gezählt ab der letzten Antwort der KI.", "Counted from the AI's last answer."))}
    </section>
    <StickySaveBar id="support-ai-save" count={changed.length} busy={busy} shake={guard.shake} blocked={invalid ? t("Ein Wert liegt außerhalb der Grenzen", "A value is out of range") : null} onDiscard={() => setDraft(data.settings)} onSave={() => void save()} />
  </div>;
}

/* ── Wissen ──────────────────────────────────────────────────────── */

function Knowledge({ guildId, data, onChanged }: { guildId: string; data: SupportAiOverview; onChanged: (value: SupportAiOverview) => void }) {
  const { t, locale } = useCopy();
  const confirm = useDashboardConfirmation();
  const [busy, setBusy] = useState("");
  const { active, versions, pinned } = data.knowledge;
  if (!active) return <div className={styles.empty}><h2>{t("Kein Wissen geladen", "No knowledge loaded")}</h2><p className={styles.note}>{t("Das Paket fehlt auf dem Bot-Server.", "The package is missing on the bot server.")}</p></div>;
  const day = (value: string) => value ? new Date(value + "T12:00:00Z").toLocaleDateString(locale, { dateStyle: "medium" }) : "–";
  const choose = async (version: string, newest: boolean) => {
    if (!await confirm({ title: { de: "Wissensstand wechseln?", en: "Switch knowledge version?" }, confirmLabel: { de: "Wechseln", en: "Switch" }, message: newest
      ? { de: "Die KI nutzt danach wieder den neuesten Stand und folgt künftigen Updates.", en: "The AI will use the newest version again and follow future updates." }
      : { de: `Die KI nutzt danach den Stand ${version} und bleibt dabei, bis du den neuesten wählst.`, en: `The AI will use version ${version} and keep it until you choose the newest one.` } })) return;
    setBusy(version);
    try { onChanged(await api.chooseSupportKnowledge(guildId, version)); toast.success(t("Wissensstand gewechselt.", "Knowledge version switched.")); }
    catch (cause) { toast.error(message(cause, t("Das hat nicht geklappt.", "That didn't work."))); }
    finally { setBusy(""); }
  };
  return <div className={styles.options}>
    <section className={styles.group}><h2>{t(`Stand vom ${day(active.date)}`, `Version from ${day(active.date)}`)}</h2>
      <p className={styles.note}>{pinned ? t("Du nutzt bewusst einen früheren Stand. Neue Updates ändern ihn nicht.", "You are using an earlier version on purpose. New updates do not change it.") : t("Das ist der neueste mitgelieferte Stand. Er wird aus Code, Dashboard und Anleitungen erzeugt und kommt mit jedem Bot-Update.", "This is the newest version included. It is generated from code, dashboard and guides and arrives with every bot update.")}</p>
      <dl className={styles.facts} style={{ paddingTop: 18 }}><div><dt>{t("Einträge", "Entries")}</dt><dd>{active.entries.toLocaleString(locale)}</dd></div>{Object.entries(active.kinds).map(([key, value]) => <div key={key}><dt>{t(...(KIND[key] ?? [key, key]))}</dt><dd>{value.toLocaleString(locale)}</dd></div>)}</dl></section>
    <section className={styles.group}><h2>{t("Zu prüfen", "Needs review")}</h2><p className={styles.note}>{active.stale.length ? t("Der Code dieser Bereiche hat sich seit der letzten Prüfung geändert. Die KI nutzt sie mit Vorsicht: ", "The code behind these areas changed since the last review. The AI uses them with caution: ") + active.stale.join(", ") : t("Alle Anleitungen passen zum aktuellen Code.", "All guides match the current code.")}</p></section>
    <section className={styles.group}><h2>{t("Versionen", "Versions")}</h2><ul className={styles.versions}>{versions.map(item => <li key={item.version}><span style={{ display: "grid", gap: 3 }}><b style={{ fontWeight: 560, fontSize: 14 }}>{item.version}</b><span className={styles.small}>{t(`${item.added} neu, ${item.changed} geändert, ${item.removed} entfernt`, `${item.added} new, ${item.changed} changed, ${item.removed} removed`)}</span></span>
      {item.version === active.version ? <span className={styles.tag} data-tone="good">{t("Aktiv", "Active")}</span> : <button type="button" className={styles.button} disabled={!data.can_manage || Boolean(busy)} aria-busy={busy === item.version} onClick={() => void choose(item.version, item.position === 0)}>{item.position === 0 ? t("Neuesten Stand nutzen", "Use newest version") : t("Auf diesen Stand zurück", "Go back to this version")}</button>}</li>)}</ul>
      {versions.length < 2 && <p className={styles.small}>{t("Frühere Stände erscheinen hier nach dem nächsten Wissens-Update.", "Earlier versions appear here after the next knowledge update.")}</p>}</section>
  </div>;
}

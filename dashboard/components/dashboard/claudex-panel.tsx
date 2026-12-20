"use client";
import { WebsiteSelect } from "@/components/ui/website-select";
import { DashboardHeadingContent } from "./dashboard-page-header";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BrainCircuit, Check, FileText, LockKeyhole, MessageSquare, Plus, RefreshCw, ShieldCheck, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { ClaudexConfig, ClaudexState } from "@/lib/claudex";
import { SettingsFormActions } from "./settings-form-actions";
import styles from "./claudex.module.css";

export function ClaudexPanel({ guildId }: { guildId: string }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const [state, setState] = useState<ClaudexState | null>(null);
  const [draft, setDraft] = useState<ClaudexConfig | null>(null);
  const [saved, setSaved] = useState<ClaudexConfig | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [url, setUrl] = useState("");
  const [modal, setModal] = useState(false);
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState("");
  const [amount, setAmount] = useState(1000);
  const file = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const close = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const alive = useRef(true);
  const mutating = useRef(false);
  const dirty = Boolean(draft && saved && JSON.stringify(draft) !== JSON.stringify(saved));

  useEffect(() => {
    alive.current = true;
    let ended = false, initial = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function refresh() {
      if (!document.hidden && !mutating.current) {
        try {
          const result = await api.getClaudex(guildId, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
          if (ended) return;
          setState(result);
          if (initial) { setDraft(result.config); setSaved(result.config); initial = false; }
        } catch (err) { if (!ended) setError(err instanceof Error ? err.message : t("Laden fehlgeschlagen.", "Could not load settings.")); }
      }
      if (!ended) timer = setTimeout(refresh, 30000);
    }
    void refresh();
    return () => { ended = true; alive.current = false; clearTimeout(timer); controller.abort(); };
  }, [guildId, revision]); // locale affects copy, never restart a live settings request

  useEffect(() => {
    if (!modal) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    close.current?.focus();
    return () => { document.body.style.overflow = previous; trigger.current?.focus(); };
  }, [modal]);

  function patch<K extends keyof ClaudexConfig>(key: K, value: ClaudexConfig[K]) {
    setDraft(current => current ? { ...current, [key]: value } : current);
    setSuccess("");
  }
  async function mutate(action: () => Promise<ClaudexState>, save = false) {
    if (mutating.current) return;
    mutating.current = true; setBusy(true); setError(""); setSuccess("");
    try {
      const result = await action();
      if (!alive.current) return;
      setState(result);
      if (save) { setDraft(result.config); setSaved(result.config); }
      setSuccess(t("Gespeichert.", "Saved."));
    } catch (err) { if (alive.current) setError(err instanceof Error ? err.message : t("Aktion fehlgeschlagen.", "Action failed.")); }
    finally { mutating.current = false; if (alive.current) setBusy(false); }
  }
  async function upload() {
    const selected = file.current?.files?.[0];
    if (!selected) return;
    if (selected.size > 262144 || !/\.(txt|md|csv|pdf)$/i.test(selected.name)) { setError(t("Nur TXT, MD, CSV oder PDF bis 256 KiB.", "Only TXT, MD, CSV or PDF up to 256 KiB.")); return; }
    const bytes = new Uint8Array(await selected.arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    await mutate(() => api.addClaudexSource(guildId, { kind: "file", filename: selected.name, data: btoa(binary) }));
    if (file.current) file.current.value = "";
    setFileName("");
  }

  if (!state || !draft) return <section className={styles.page}><div className={styles.loading}>{error || t("Claudex wird geladen …", "Loading Claudex …")}<div className={styles.actions}><button className={styles.secondary} onClick={() => setRevision(v => v + 1)}><RefreshCw size={15}/>{t("Erneut laden", "Try again")}</button></div></div></section>;
  const locked = !state.premium;
  const conversationReady = (state.config.conversation_version ?? 0) >= 2;
  const monthly = state.usage.monthly, daily = state.usage.daily;
  const usedPercent = Math.min(100, (monthly.used + monthly.reserved) / Math.max(1, monthly.total) * 100);
  const format = (n: number) => n.toLocaleString(language === "de" ? "de-DE" : "en-GB");
  const pending = state.requests.some(item => item.status === "pending");
  const deletionRule = t("Ich bestätige: Wird die Slowmode fünfmal innerhalb von 60 Sekunden unter 5 Sekunden gesetzt, stoppt der KI-Chat und der ausgewählte Discord-Kanal wird dauerhaft gelöscht. Der Serverinhaber erhält eine DM, sofern seine DMs geöffnet sind.", "I confirm: if slowmode is set below 5 seconds five times within 60 seconds, AI chat stops and the selected Discord channel is permanently deleted. The server owner receives a DM if their DMs are open.");
  return <section className={styles.page}>
    <DashboardHeadingContent><header className={styles.intro}><div><div className={styles.eyebrow}>CLOUDTIX · CLAUDEX KI</div><h1>{t("Ein Kanal. Gute Gespräche.", "One channel. Good conversations.")}</h1><p>{t("Dein KI-Chat für die Community. Klar begrenzt, einfach eingerichtet.", "Your community’s AI chat. Clear limits, simple setup.")}</p></div><span className={styles.badge}>SERVER PREMIUM</span></header></DashboardHeadingContent>
    {error && <div role="alert" className={styles.error}>{error}</div>}
    {success && <div role="status" className={styles.success}><Check size={15} style={{display:"inline",marginRight:8}}/>{success}</div>}
    <div className={locked ? styles.locked : undefined} inert={locked} aria-hidden={locked || undefined}>
      <div className={styles.grid}>
        <div className={styles.column}>
          <section className={styles.card}><h2><MessageSquare size={19}/>{t("Dein Chat-Kanal", "Your chat channel")}</h2><p className={styles.muted}>{t("Schreib einfach los. Claudex antwortet direkt im Kanal, ohne Erwähnung oder Antwort-Verknüpfung. Nachrichten werden nacheinander bearbeitet.", "Just start typing. Claudex writes directly in the channel, without mentions or reply links. Messages are processed one at a time.")}</p>
            {!state.module_enabled && state.premium && <div className={styles.warning}>{t("Das Modul KI-Chat ist ausgeschaltet. Aktiviere es in der Modulübersicht, damit Claudex antwortet.", "The AI Chat module is off. Enable it in the module overview so Claudex can respond.")}</div>}
            {!state.provider_configured && state.premium && <div className={styles.warning}>{t("Der KI-Dienst ist noch nicht betriebsbereit. Bitte wende dich an den CloudTIX-Support.", "The AI service is not ready yet. Please contact CloudTIX support.")}</div>}
            {draft.stopped_reason && <div className={styles.warning}>{draft.stopped_reason === "slowmode_abuse" ? t("Claudex wurde wegen wiederholter Slowmode-Änderungen gestoppt. Wähle einen neuen Kanal und bestätige die Regel erneut.", "Claudex stopped after repeated slowmode changes. Choose a new channel and confirm the rule again.") : t("Bitte bestätige die neuen Kanalregeln, um Claudex zu aktivieren.", "Please confirm the new channel rules to activate Claudex.")}</div>}
            <label>{t("Textkanal", "Text channel")}<WebsiteSelect value={draft.channel_id || ""} onChange={e => {patch("channel_id", e.target.value || null);patch("deletion_ack",false);}} disabled={busy}><option value="">{t("Kanal auswählen", "Choose a channel")}</option>{state.channels.map(channel => <option key={channel.id} translate="no" value={channel.id}># {channel.name}</option>)}</WebsiteSelect></label>
            <label className={styles.toggle}><DashboardToggle checked={draft.enabled} onChange={e => patch("enabled", e.target.checked)} disabled={busy}/><span>{t("KI-Chat aktivieren", "Enable AI chat")}<small className={styles.muted} style={{display:"block"}}>{t("Mindestens 5 Sekunden Slowmode, automatisch wiederhergestellt.", "Minimum 5-second slowmode, restored automatically.")}</small></span></label>
            <div className={styles.pair}><label>{t("Persönlichkeit", "Personality")}<WebsiteSelect value={draft.personality_mode} onChange={e => patch("personality_mode", e.target.value as ClaudexConfig["personality_mode"])} disabled={busy}><option value="neutral">{t("Neutral · natürlich und sachlich", "Neutral · natural and factual")}</option>{conversationReady && <><option value="friendly">{t("Freundlich · warm und hilfsbereit", "Friendly · warm and helpful")}</option><option value="casual">{t("Locker · direkt und entspannt", "Casual · direct and relaxed")}</option><option value="bavarian">{t("Bayerisch · a bisserl Dialekt", "Bavarian · a touch of dialect")}</option><option value="austrian">{t("Österreichisch · Servus und passt", "Austrian · Servus and passt")}</option><option value="swiss">{t("Schweizerdeutsch · Grüezi", "Swiss German · Grüezi")}</option><option value="berlin">{t("Berlinerisch · locker und freundlich", "Berlin dialect · casual and friendly")}</option></>}<option value="custom">{t("Eigener Gesprächsstil", "Custom conversational style")}</option></WebsiteSelect></label><label>{t("Antwortlänge", "Response length")}<WebsiteSelect value={draft.response_length} onChange={e => patch("response_length", e.target.value as ClaudexConfig["response_length"])} disabled={busy}><option value="short">{t(conversationReady ? "Kurz · Standard, 1–3 Sätze" : "Kurz", conversationReady ? "Short · default, 1–3 sentences" : "Short")}</option><option value="normal">{t("Etwas ausführlicher", "A little more detail")}</option></WebsiteSelect></label></div>
            <p className={styles.muted}>{conversationReady ? t("Antwortet automatisch in der Sprache der aktuellen Nachricht. Kurze Rückfragen übernehmen die Sprache des bisherigen eigenen Gesprächs. Dialekte gelten für deutsche Antworten.", "Automatically matches the language of the current message. Short follow-ups use the language of that user's conversation. Dialects apply to German answers.") : t("Aktualisiere den Main-Bot für neue Persönlichkeiten, kurze Standardantworten und automatische Sprache.", "Update the main bot for new personalities, short default replies and automatic language matching.")}</p>
            {draft.personality_mode === "custom" && <label>{t("Beschreibe den Gesprächsstil", "Describe the conversational style")}<textarea maxLength={1200} value={draft.personality} onChange={e => patch("personality", e.target.value)} disabled={busy} placeholder={t("Zum Beispiel: freundlich, ruhig und mit kurzen Beispielen.", "For example: friendly, calm and with short examples.")}/><small className={styles.muted}>{t("Der Stil ändert weder Identität noch Sicherheitsregeln.", "Style changes never override identity or safety rules.")} {draft.personality.length}/1200</small></label>}
            <label>{t("Aktuelle Gesprächspaare pro Person", "Recent conversation pairs per person")}<input type="number" min={0} max={10} value={draft.history_pairs} disabled={busy} onChange={e => patch("history_pairs", Number(e.target.value))}/><small className={styles.muted}>{conversationReady ? t("0 = kein Kontext. Sonst liest Claudex die letzten Gesprächsrunden und passende frühere eigene Nachrichten erneut. Höchstens 40 Gesprächspaare, jeweils maximal 24 Stunden, getrennt nach Server, Kanal und Nutzer-ID. /chat-clear löscht den eigenen Kontext sofort.", "0 = no context. Otherwise Claudex rereads recent turns and relevant earlier messages from the same user. Up to 40 conversation pairs, each kept for at most 24 hours, separated by server, channel and user ID. /chat-clear clears your context immediately.") : t("0 = kein Verlauf. Sonst höchstens 7 Tage, getrennt nach Server, Kanal und Nutzer. /chat-clear löscht den eigenen Verlauf.", "0 = no history. Otherwise up to 7 days, separated by server, channel and user. /chat-clear deletes your history.")}</small></label>
            <label className={styles.toggle}><DashboardToggle checked={draft.commands_enabled} onChange={e => patch("commands_enabled",e.target.checked)} disabled={busy}/>{t("Zusätzlich /chat und ai ask im gewählten Kanal erlauben", "Also allow /chat and ai ask in the selected channel")}</label>
            <div className={styles.warning}><label className={styles.toggle} style={{marginTop:0}}><DashboardToggle checked={draft.deletion_ack} onChange={e => patch("deletion_ack",e.target.checked)} disabled={busy}/><span>{deletionRule}</span></label></div>
            <p className={styles.muted}>{t("Eine zugestellte Antwort kostet einen Credit.", "Each delivered reply costs one credit.")}</p>
            <SettingsFormActions dirty={dirty} busy={busy} allowRepeat
              blocked={draft.enabled && (!draft.channel_id || !draft.deletion_ack)
                ? t("Wähle einen Kanal und bestätige die Kanalregeln.", "Select a channel and confirm the channel rules.") : ""}
              onSave={() => void mutate(() => api.saveClaudex(guildId, draft), true)}
              onDiscard={() => { if (saved) setDraft(saved); setSuccess(""); }} />
          </section>
          <section className={styles.card}><h2><FileText size={19}/>{t("Wissen für deinen Server", "Knowledge for your server")}</h2><p className={styles.muted}>{t("Bis zu 5 Quellen · zusammen 60.000 Textzeichen. Nur Text wird übernommen. Keine Bilder, Zugangsdaten oder ausführbaren Inhalte.", "Up to 5 sources · 60,000 text characters in total. Only text is extracted. No images, credentials or executable content.")}</p>
            {state.sources.map(source => <div className={styles.source} key={source.id}><span>{source.title}<small>{source.kind === "url" ? "HTTPS" : t("Datei", "File")} · {format(source.characters)} {t("Zeichen", "characters")}</small></span><button type="button" className={styles.secondary} aria-label={`${t("Entfernen", "Remove")}: ${source.title}`} disabled={busy} onClick={() => void mutate(() => api.removeClaudexSource(guildId,source.id))}><Trash2 size={15}/></button></div>)}
            <form onSubmit={e => {e.preventDefault();void mutate(() => api.addClaudexSource(guildId,{kind:"url",url}));}}><label>{t("Öffentliche HTTPS-Webseite", "Public HTTPS webpage")}<input type="url" required maxLength={2048} value={url} disabled={busy} onChange={e => setUrl(e.target.value)} placeholder="https://example.com/community"/></label><div className={styles.actions}><button className={styles.secondary} disabled={busy || !url || state.sources.length >= 5}><Plus size={15}/>{t("Webseite hinzufügen", "Add webpage")}</button></div></form>
            <div className={styles.rule} />
            <div className="space-y-3">
              <h3>{t("Wissensdatei hochladen", "Upload knowledge file")}</h3>
              <input ref={file} type="file" accept=".txt,.md,.csv,.pdf" hidden
                disabled={busy || state.sources.length >= 5} onChange={event => setFileName(event.target.files?.[0]?.name || "")} />
              <div className={styles.actions}>
                <button type="button" className={styles.secondary} disabled={busy || state.sources.length >= 5}
                  onClick={() => file.current?.click()}>{t("Datei auswählen", "Choose file")}</button>
                <span data-no-translate>{fileName || t("Keine Datei ausgewählt", "No file selected")}</span>
              </div>
              <p className={styles.muted}>TXT, MD, CSV, PDF · 256 KiB · {t("20.000 Zeichen pro Quelle, PDF bis 20 Seiten", "20,000 characters per source, PDFs up to 20 pages")}</p>
              <button type="button" className={styles.secondary} disabled={!fileName || busy || state.sources.length >= 5}
                onClick={() => void upload()}><Plus size={15}/>{t("Datei hinzufügen", "Add file")}</button>
            </div>
          </section>
          <section className={styles.card}><h2><ShieldCheck size={19}/>{t("Klare Grenzen", "Clear boundaries")}</h2><p className={styles.muted} style={{marginBottom:0}}>{t("Claudex KI führt normale Textgespräche. Keine Bilder, Videos, Dateien, Programmierung oder schädlichen Inhalte. Quellen und Gesprächsverläufe sind nur für diesen Server. Anfragen werden an den KI-Dienst übertragen; Secrets und interner CloudTIX-Code sind keine Wissensquelle.", "Claudex KI provides ordinary text conversations. No images, videos, files, programming or harmful content. Sources and history belong to this server only. Requests are sent to the AI service; credentials and internal CloudTIX code are never knowledge sources.")}</p></section>
        </div>
        <aside className={`${styles.card} ${styles.sidebar}`}><div className={styles.eyebrow}>{t("Dein Kontingent", "Your allowance")}</div><h2>{t("Monatliche Credits", "Monthly credits")}</h2><div className={styles.ring} role="img" aria-label={`${monthly.used} / ${monthly.total} ${t("verbraucht", "used")}`}><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43" fill="none" stroke="currentColor" opacity=".1" strokeWidth="6"/><circle cx="50" cy="50" r="43" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" pathLength="100" strokeDasharray={`${usedPercent} 100`}/></svg><div className={styles.ringText}><strong>{format(monthly.remaining)}</strong><span>{t("noch verfügbar", "remaining")}</span></div></div><div className={styles.stat}><span>{t("Verbraucht", "Used")}</span><strong>{format(monthly.used)} / {format(monthly.total)}</strong></div>{monthly.reserved > 0 && <div className={styles.stat}><span>{t("In Bearbeitung", "Processing")}</span><strong>{monthly.reserved}</strong></div>}<div className={styles.rule}/><div className={styles.stat}><strong>{t("Heute", "Today")}</strong><span>{format(daily.used)} / {format(daily.total)}</span></div><div className={styles.progress}><span style={{width:`${Math.min(100,(daily.used+daily.reserved)/Math.max(1,daily.total)*100)}%`}}/></div><p className={styles.muted}>{t("400 Antworten pro Tag, 12.000 pro Monat. Zurücksetzung um 00:00 UTC bzw. am Monatsersten. Fehler und abgelehnte Inhalte kosten keine Credits.", "400 answers per day, 12,000 per month. Resets at 00:00 UTC and the first day of the month. Errors and refused requests cost no credits.")}</p>{!!state.usage.bonus && <p className={styles.muted}>+{format(state.usage.bonus)} {t("Zusatzcredits für diesen UTC-Monat; erhöhen auch die Tagesgrenze.", "bonus credits for this UTC month; also increase the daily limit.")}</p>}<button ref={trigger} className={styles.secondary} style={{width:"100%"}} disabled={busy || pending} onClick={() => setModal(true)}><Plus size={15}/>{pending ? t("Anfrage wird geprüft", "Request under review") : t("Mehr Credits anfordern", "Request more credits")}</button>{state.requests.slice(0,3).map(item => <div className={styles.request} key={item.id}><strong>{item.status === "pending" ? t("In Prüfung", "Under review") : item.status === "approved" ? t("Genehmigt", "Approved") : t("Abgelehnt", "Declined")}</strong><div>{format(item.status === "approved" ? item.granted : item.requested)} Credits {item.grant_month || ""}</div>{item.note && <p>{item.note}</p>}</div>)}</aside>
      </div>
    </div>
    {locked && <div className={styles.gate}><LockKeyhole size={36}/><div className={styles.eyebrow}>CLAUDEX KI</div><h2>{t("Premium erforderlich", "Premium required")}</h2><p className={styles.muted}>{t("Aktiviere Premium für diesen Server und gib deiner Community einen eigenen KI-Chat — mit Wissen, Persönlichkeit und monatlichen Credits.", "Activate Premium for this server and give your community its own AI chat — with knowledge, personality and monthly credits.")}</p><Link className={styles.button} href={`/dashboard/guild/${guildId}/premium`}><BrainCircuit size={17}/>{t("Server-Premium entdecken", "Explore Server Premium")}</Link></div>}
    {modal && !locked && <div className={styles.backdrop} onMouseDown={e => {if(e.target===e.currentTarget && !busy)setModal(false);}}><section role="dialog" aria-modal="true" aria-labelledby="claudex-request-title" className={`${styles.card} ${styles.dialog}`} onKeyDown={e => {if(e.key === "Escape" && !busy)setModal(false); if(e.key === "Tab"){const items=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input,textarea'));const first=items[0],last=items[items.length-1];if(e.shiftKey && document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus();}}}}><div className={styles.row}><h2 id="claudex-request-title">{t("Mehr Raum für Gespräche", "More room for conversation")}</h2><button ref={close} type="button" aria-label={t("Schließen", "Close")} className={styles.secondary} disabled={busy} onClick={() => setModal(false)}><X size={16}/></button></div><p className={styles.muted}>{t("Deine Anfrage geht zur Prüfung ins CloudTIX-Admin-Dashboard. Eine offene Anfrage je Server, höchstens eine pro 24 Stunden.", "Your request is reviewed in the CloudTIX admin dashboard. One pending request per server, at most one per 24 hours.")}</p><form onSubmit={e => {e.preventDefault();void mutate(() => api.requestClaudexCredits(guildId,{reason,feedback,amount}));}}><label>{t("Wie viele zusätzliche Credits?", "How many additional credits?")}<input type="number" min={1} max={100000} required value={amount} onChange={e => setAmount(Number(e.target.value))} disabled={busy}/></label><label>{t("Warum benötigt ihr mehr Credits?", "Why do you need more credits?")}<textarea minLength={20} maxLength={2000} required value={reason} onChange={e => setReason(e.target.value)} disabled={busy}/></label><label>{t("Was gefällt euch am System?", "What do you like about the system?")}<textarea minLength={20} maxLength={2000} required value={feedback} onChange={e => setFeedback(e.target.value)} disabled={busy}/></label>{error && <p role="alert" className={styles.error}>{error}</p>}{pending ? <div role="status" className={styles.success}>{t("Anfrage eingereicht. Du kannst dieses Fenster schließen.", "Request submitted. You can close this window.")}</div> : <div className={styles.actions}><button className={styles.button} disabled={busy}>{busy ? t("Wird gesendet …", "Sending …") : t("Anfrage senden", "Send request")}</button></div>}</form></section></div>}
  </section>;
}

"use client";
import { WebsiteSelect } from "@/components/ui/website-select";

import { useCallback, useEffect, useRef, useState } from "react";
import { Handshake, Inbox, Send, Users, ScrollText, Settings2, Plus, X, Check, ExternalLink, RefreshCw, ChevronLeft, ChevronRight, AlertCircle, ArrowUpRight } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { Partnership, PartnershipAction, PartnershipOverview, PartnershipSettings } from "@/lib/partnerships";
import { EmojiText } from "./emoji-field";
import { DiscordEmojiText } from "./discord-emoji";
import styles from "./partnerships-panel.module.css";

type Tab = "configuration" | "requests" | "partners" | "audit";
const defaults: PartnershipSettings = { enabled: false, receive_requests: false, invite_url: "", description: "", channel_id: null };
const PAGE_SIZE = 25;

export function PartnershipsPanel({ guildId }: { guildId: string }) {
  const { language } = useLanguage();
  const de = language === "de";
  const t = (german: string, english: string) => de ? german : english;
  const [tab, setTab] = useState<Tab>("configuration");
  const [data, setData] = useState<PartnershipOverview | null>(null);
  const [draft, setDraft] = useState(defaults);
  const [offset, setOffset] = useState(0);
  const [compose, setCompose] = useState(false);
  const [target, setTarget] = useState("");
  const [message, setMessage] = useState("");
  const [selectedChannels, setSelectedChannels] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<{ row: Partnership; action: PartnershipAction } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const initialized = useRef(false);
  useEffect(() => {
    if (!confirmation) return;
    const previous = document.activeElement as HTMLElement | null;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) { event.preventDefault(); setConfirmation(null); }
      if (event.key === "Tab") {
        const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") || []);
        const first = controls[0], last = controls[controls.length - 1];
        if (!first) { event.preventDefault(); return; }
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => { document.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [confirmation]);
  const page = useRef(offset);
  page.current = offset;
  const refresh = useCallback(async (at: number) => {
    const current = ++sequence.current;
    const next = await api.getPartnerships(guildId, at);
    if (current !== sequence.current) return;
    setData(next);
    if (!initialized.current) { setDraft(next.settings); initialized.current = true; }
  }, [guildId]);

  useEffect(() => {
    let mounted = true;
    const read = () => refresh(offset).catch(e => { if (mounted) setError(e.message); });
    void read();
    const timer = setInterval(() => { if (!document.hidden && !busyRef.current) void read(); }, 15000);
    return () => { mounted = false; sequence.current++; clearInterval(timer); };
  }, [refresh, offset]);

  async function mutate(work: () => Promise<unknown>, success: string) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(""); setNotice(""); sequence.current++;
    try {
      await work();
      setNotice(success);
      await refresh(page.current);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Die Aktion ist fehlgeschlagen. Bitte aktualisieren.", "The action failed. Please refresh."));
      // A timed-out write may have committed. Refresh before allowing another action.
      await refresh(page.current).catch(() => {});
    } finally { busyRef.current = false; setBusy(false); }
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(data?.settings || defaults);
  const date = (value: number) => new Intl.DateTimeFormat(de ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(value * 1000);
  const stateNames: Record<string, string> = {
    pending: t("Offen", "Pending"), accepted: t("Bestätigung ausstehend", "Awaiting confirmation"), active: t("Aktiv", "Active"),
    rejected: t("Abgelehnt", "Declined"), cancelled: t("Zurückgezogen", "Withdrawn"), ended: t("Beendet", "Ended"),
    requested: t("Anfrage gesendet", "Request sent"), settings: t("Konfiguration gespeichert", "Configuration saved"),
  };
  const actionNames: Record<PartnershipAction, string> = { accept: t("Annehmen", "Accept"), reject: t("Ablehnen", "Decline"), confirm: t("Bestätigen", "Confirm"), cancel: t("Zurückziehen", "Withdraw"), end: t("Partnerschaft beenden", "End partnership") };
  const deliveryNames: Record<string, string> = {
    pending: t("Wird zugestellt", "Queued"), sending: t("Wird gesendet", "Sending"), sent: t("Zugestellt", "Delivered"),
    failed: t("Nicht zugestellt", "Not delivered"), unknown: t("Zustellung unbestätigt", "Delivery unconfirmed"),
    dm_blocked: t("Owner-DMs gesperrt", "Owner DMs blocked"), channel_unavailable: t("Kanal nicht erreichbar", "Channel unavailable"),
    server_unavailable: t("Server nicht erreichbar", "Server unavailable"), delivery_uncertain: t("Discord hat die Zustellung nicht bestätigt. Keine automatische Wiederholung.", "Discord did not confirm delivery. No automatic retry."), delivery_failed: t("Zustellung fehlgeschlagen", "Delivery failed"),
  };
  const switchTab = (value: Tab) => { setTab(value); setOffset(0); };
  const selectChannel = (value: string, onChange: (value: string) => void, label: string) => <WebsiteSelect aria-label={label} value={value} onChange={e => onChange(e.target.value)} disabled={busy}>
    <option value="">{t("Kein zusätzlicher Kanal", "No additional channel")}</option>
    {data?.channels.map(c => <option key={c.id} value={c.id}># {c.name}</option>)}
  </WebsiteSelect>;

  const requestCard = (row: Partnership) => {
    const source = row.source_id === guildId;
    const name = source ? row.target_name : row.source_name;
    const id = source ? row.target_id : row.source_id;
    const invite = source ? row.target_invite : row.source_invite;
    const canAct = !!data?.settings.enabled && !busy;
    const action = (value: PartnershipAction, primary = false) => <button type="button" disabled={!canAct} className={primary ? styles.primary : ["end", "reject"].includes(value) ? styles.danger : ""} onClick={() => setConfirmation({ row, action: value })}>
      {primary ? <Check size={14} /> : <X size={14} />}{actionNames[value]}
    </button>;
    return <article className={styles.requestCard} key={row.id} data-request-id={row.id}>
      <div className={styles.serverRow}><span className={styles.avatar}>{Array.from(name)[0]?.toUpperCase() || "?"}</span><div><div className={styles.serverTitle}><strong>{name}</strong><span className={styles.status} data-state={row.state}>{stateNames[row.state]}</span></div><code>{id}</code></div></div>
      {row.message && <blockquote><DiscordEmojiText text={row.message} /></blockquote>}
      {/^https:\/\/discord\.gg\/[A-Za-z0-9_-]+$/.test(invite) && <a className={styles.invite} href={invite} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /><span>{invite}</span><ArrowUpRight size={14} /></a>}
      {!source && row.state === "pending" && <label className={styles.channelChoice}>{t("Zusätzlicher Ereigniskanal (optional)", "Additional event channel (optional)")}{selectChannel(selectedChannels[row.id] ?? data?.settings.channel_id ?? "", value => setSelectedChannels(prev => ({ ...prev, [row.id]: value })), t("Kanal für diese Partnerschaft", "Channel for this partnership"))}</label>}
      <footer><time dateTime={new Date(row.created_at * 1000).toISOString()}>{t("Erstellt am ", "Created ")}{date(row.created_at)}</time><div className={styles.actions}>
        {!source && row.state === "pending" && <>{action("reject")}{action("accept", true)}</>}
        {source && row.state === "accepted" && action("confirm", true)}
        {source && ["pending", "accepted"].includes(row.state) && action("cancel")}
        {!source && row.state === "accepted" && <span className={styles.waiting}>{t("Wartet auf den anderen Server", "Waiting for the other server")}</span>}
        {row.state === "active" && <button type="button" className={styles.danger} disabled={busy} onClick={() => setConfirmation({ row, action: "end" })}>{actionNames.end}</button>}
      </div></footer>
    </article>;
  };

  const total = data ? tab === "audit" ? data.audit_total : tab === "partners" ? data.partners_total : Math.max(data.incoming_total, data.outgoing_total) : 0;
  return <section className={styles.root} data-no-translate="true" aria-busy={busy}>
    <header className={styles.header}><div><span className={styles.eyebrow}><Handshake size={15} /> CLOUDTIX · {t("COMMUNITY", "COMMUNITY")}</span><h1>{t("Partnerschaften", "Partnerships")}</h1><p>{t("Verwalte Partneranfragen und bestehende Partnerschaften mit anderen Servern.", "Manage partnership requests and your existing server partnerships.")}</p></div><div className={styles.headerActions}>
      <button type="button" role="switch" aria-checked={draft.enabled} className={styles.toggle} disabled={busy || !data} onClick={() => setDraft(prev => ({ ...prev, enabled: !prev.enabled }))}>{t("Modul aktivieren", "Enable module")}<span data-on={draft.enabled}>{draft.enabled && <Check size={12} />}</span></button>
      <button type="button" className={styles.primary} disabled={busy || !data || !dirty} onClick={() => void mutate(async () => { const saved = await api.savePartnerships(guildId, draft); setDraft(saved); }, t("Einstellungen gespeichert.", "Settings saved."))}>{busy ? <RefreshCw size={15} className={styles.spin} /> : <Check size={15} />}{t("Speichern", "Save")}</button>
    </div></header>
    <nav className={styles.tabs} aria-label={t("Partnerschaftsbereiche", "Partnership sections")}>
      {([["configuration", Settings2, t("Konfiguration", "Configuration")], ["requests", Inbox, t("Anfragen", "Requests")], ["partners", Users, t("Partner", "Partners")], ["audit", ScrollText, t("Audit-Logs", "Audit logs")]] as const).map(([value, Icon, title]) => <button type="button" key={value} aria-current={tab === value ? "page" : undefined} onClick={() => switchTab(value)}><Icon size={16} />{title}{value === "requests" && !!data?.attention && <span className={styles.badge}>{data.attention}</span>}</button>)}
    </nav>
    {error && <div className={styles.error} role="alert"><AlertCircle size={17} /><span>{error}</span><button type="button" onClick={() => { setError(""); void refresh(offset).catch(e => setError(e.message)); }}>{t("Aktualisieren", "Refresh")}</button></div>}
    {notice && <div className={styles.notice} role="status"><Check size={17} />{notice}</div>}
    {!data && !error && <div className={styles.empty} role="status"><RefreshCw className={styles.spin} size={20} />{t("Partnerschaften werden geladen …", "Loading partnerships …")}</div>}
    {data && <>
      {!data.settings.enabled && <div className={styles.hint}>{t("Das Modul ist aus. Aktiviere und speichere es, um Anfragen zu senden oder anzunehmen. Bestehende Partnerschaften kannst du weiterhin beenden.", "The module is off. Enable it and save to send or accept requests. You can still end existing partnerships.")}</div>}
      {dirty && tab !== "configuration" && <div className={styles.hint}>{t("Deine Konfiguration enthält ungespeicherte Änderungen.", "Your configuration has unsaved changes.")}</div>}
      {tab === "configuration" && <div className={styles.configGrid}><div className={styles.card}>
        <h2>{t("Dein Partnerschaftsprofil", "Your partnership profile")}</h2><p>{t("Einladungslink und Vorstellung werden mit dem anderen Server geteilt. Der Bot muss auf beiden Servern sein.", "Your invite and introduction are shared with the other server. The bot must be on both servers.")}</p>
        <label className={styles.field}>{t("Einladungslink deines Servers", "Your server invite")}<input value={draft.invite_url} maxLength={250} placeholder="https://discord.gg/…" disabled={busy} onChange={e => setDraft(prev => ({ ...prev, invite_url: e.target.value }))} /></label>
        <div className={styles.field}><span>{t("Vorstellung (optionale Nachrichtenvorlage)", "Introduction (optional message template)")}</span><EmojiText value={draft.description} onChange={description => setDraft(prev => ({ ...prev, description }))} limit={1000} rows={4} disabled={busy} inputLabel={t("Servervorstellung", "Server introduction")} label={t("Emoji auswählen", "Choose emoji")} showCount /></div>
        <label className={styles.field}>{t("Zusätzlicher Ereigniskanal (optional)", "Additional event channel (optional)")}{selectChannel(draft.channel_id || "", channel_id => setDraft(prev => ({ ...prev, channel_id: channel_id || null })), t("Partnerschaftskanal", "Partnership channel"))}</label>
        <p className={styles.small}>{t("Zusätzlich zu den Owner-DMs sendet der Bot Ereignisse in diesen Kanal. Die Auswahl wird für neue Anfragen übernommen.", "In addition to owner DMs, the bot sends events to this channel. The selection applies to new requests.")}</p>
      </div><aside className={styles.card}>
        <span className={styles.roundIcon}><Inbox size={23} /></span><h2>{t("Offen für neue Verbindungen?", "Open to new connections?")}</h2><p>{t("Partnerschaftsanfragen sind standardmäßig ausgeschaltet. Nur mit deiner Zustimmung können andere Server dir Anfragen senden.", "Partnership requests are off by default. Other servers can only send you requests after you opt in.")}</p>
        <button type="button" role="switch" aria-checked={draft.receive_requests} disabled={busy} className={styles.receiveSwitch} onClick={() => setDraft(prev => ({ ...prev, receive_requests: !prev.receive_requests }))}><div><strong>{t("Anfragen empfangen", "Receive requests")}</strong><small>{draft.receive_requests ? t("Nach dem Speichern aktiviert", "Enabled when saved") : t("Ausgeschaltet", "Disabled")}</small></div><span className={styles.switchTrack} data-on={draft.receive_requests}><span /></span></button>
        <div className={styles.steps}><h3>{t("So funktioniert es", "How it works")}</h3>{[t("Server-ID eingeben und Anfrage senden.", "Enter the server ID and send a request."), t("Der Owner entscheidet im Dashboard.", "The owner decides in the dashboard."), t("Der Absender bestätigt – beide erhalten eine DM.", "The sender confirms — both owners receive a DM.")].map((step, i) => <div key={i}><span>{i + 1}</span><p>{step}</p></div>)}</div>
        <p className={styles.small}>{t("Bis zu 10 neue Anfragen pro Stunde. Nach Ablehnung, Rücknahme oder Beendigung gilt für dieses Serverpaar eine Pause von 24 Stunden.", "Up to 10 new requests per hour. After decline, withdrawal or termination, this server pair has a 24-hour cooldown.")}</p>
      </aside></div>}
      {tab === "requests" && <>
        <div className={styles.card}><div className={styles.sectionHeading}><h2>{t("Neue Anfrage senden", "Send a new request")}</h2><button type="button" disabled={busy || !data.settings.enabled} className={compose ? "" : styles.primary} aria-expanded={compose} onClick={() => { setCompose(!compose); setMessage(data.settings.description.slice(0,1000)); }}>{compose ? <X size={17} /> : <><Plus size={16} />{t("Neue Partnerschaft anfragen", "Request a partnership")}</>}</button></div>
        {compose && <form onSubmit={e => { e.preventDefault(); void mutate(async () => { await api.requestPartnership(guildId, target.trim(), message); setCompose(false); setTarget(""); setMessage(""); setOffset(0); page.current = 0; }, t("Anfrage gesendet. Der Owner wird benachrichtigt.", "Request sent. The owner will be notified.")); }} className={styles.compose}>
          <label className={styles.field}>{t("Server-ID", "Server ID")}<input required pattern="[1-9][0-9]{16,19}" inputMode="numeric" maxLength={20} value={target} onChange={e => setTarget(e.target.value)} disabled={busy} placeholder="1558791919444697191" /></label>
          <div className={styles.field}><span>{t("Nachricht (optional)", "Message (optional)")}</span><EmojiText value={message} onChange={setMessage} limit={1000} rows={3} disabled={busy} inputLabel={t("Partnerschaftsnachricht", "Partnership message")} label={t("Emoji auswählen", "Choose emoji")} showCount /></div>
          <p className={styles.small}>{t("Der Zielserver muss das Modul und den Empfang von Anfragen aktiviert haben. Anfragen an den eigenen Server sind nicht möglich.", "The target server must have enabled the module and incoming requests. You cannot request your own server.")}</p>
          <div className={styles.formActions}><button type="button" disabled={busy} onClick={() => setCompose(false)}>{t("Abbrechen", "Cancel")}</button><button className={styles.primary} disabled={busy || !target.trim() || target.trim() === guildId} type="submit"><Send size={15} />{t("Anfrage absenden", "Send request")}</button></div>
        </form>}</div>
        <div className={styles.requestGrid}>{([["incoming", Inbox, t("Eingehend", "Incoming")], ["outgoing", Send, t("Ausgehend", "Outgoing")]] as const).map(([key, Icon, title]) => <div key={key} className={styles.card}><h2 className={styles.listHeading}><Icon size={18} />{title}<span>{data[`${key}_total`]}</span></h2><div className={styles.list}>{data[key].length ? data[key].map(requestCard) : <div className={styles.empty}>{offset ? t("Keine weiteren Anfragen.", "No further requests.") : key === "incoming" ? t("Keine eingehenden Anfragen.", "No incoming requests.") : t("Keine ausgehenden Anfragen.", "No outgoing requests.")}</div>}</div></div>)}</div>
      </>}
      {tab === "partners" && <div className={styles.card}><h2 className={styles.listHeading}><Handshake size={19} />{t("Aktive Partnerschaften", "Active partnerships")}<span>{data.partners_total}</span></h2>{data.partners.length ? <div className={styles.partnerGrid}>{data.partners.map(requestCard)}</div> : <div className={styles.empty}><Handshake size={28} /><strong>{t("Hier wachsen neue Verbindungen.", "New connections start here.")}</strong><p>{t("Nach Annahme und Bestätigung erscheint euer Partner hier.", "Once accepted and confirmed, your partner appears here.")}</p><button type="button" onClick={() => switchTab("requests")}>{t("Zu den Anfragen", "View requests")}<ArrowUpRight size={15} /></button></div>}</div>}
      {tab === "audit" && <div className={styles.card}><h2>{t("Nachvollziehbar, Schritt für Schritt", "A clear record of every step")}</h2><p>{t("Alle Änderungen mit Zeitpunkt und handelnder Discord-ID.", "Every change with its timestamp and the acting Discord ID.")}</p><div className={styles.auditList}>{data.audit.length ? data.audit.map(event => <div key={event.id} className={styles.auditRow}><span className={styles.auditDot} /><div><strong>{stateNames[event.action] || event.action}</strong><small>{event.source_id === event.target_id ? event.source_id : `${event.source_id} ↔ ${event.target_id}`}</small><small>{t("Durch ", "By ")}{event.actor_id || t("Gelöschtes Konto", "Deleted account")}</small></div><time>{date(event.created_at)}</time></div>) : <div className={styles.empty}>{t("Noch keine Ereignisse.", "No events yet.")}</div>}</div>
      <h3>{t("Letzte Benachrichtigungen für diesen Server", "Latest notifications for this server")}</h3><p className={styles.small}>{t("Fehlgeschlagene DMs ändern den Status der Partnerschaft nicht. Im Dashboard bleibt jede Anfrage verfügbar.", "Failed DMs do not change the partnership status. Every request remains available in the dashboard.")}</p><div className={styles.deliveryList}>{data.delivery.map(item => <div key={item.id} data-failed={["failed", "unknown"].includes(item.status)}><div><strong>{stateNames[item.event] || item.event}</strong><small>{item.destination === "owner" ? t("Owner-DM", "Owner DM") : t("Ereigniskanal", "Event channel")} · {date(item.created_at)}</small></div><span title={deliveryNames[item.detail] || ""}>{deliveryNames[item.detail] || deliveryNames[item.status] || item.status}</span></div>)}</div></div>}
      {tab !== "configuration" && total > PAGE_SIZE && <div className={styles.pagination}><button type="button" disabled={!offset || busy} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}><ChevronLeft size={16} />{t("Zurück", "Previous")}</button><span>{t("Seite ", "Page ")}{Math.floor(offset / PAGE_SIZE) + 1} / {Math.ceil(total / PAGE_SIZE)}</span><button type="button" disabled={offset + PAGE_SIZE >= total || busy} onClick={() => setOffset(offset + PAGE_SIZE)}>{t("Weiter", "Next")}<ChevronRight size={16} /></button></div>}
    </>}
    {confirmation && <div className={styles.modalBackdrop} onClick={() => !busy && setConfirmation(null)}><div ref={dialogRef} className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="partnership-confirm-title" onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === "Escape" && !busy) setConfirmation(null); }}>
      <span className={styles.roundIcon}><Handshake size={24} /></span><h2 id="partnership-confirm-title">{actionNames[confirmation.action]}?</h2><p>{confirmation.action === "accept" ? t("Der anfragende Server bestätigt anschließend noch einmal. Danach ist eure Partnerschaft aktiv.", "The requesting server will confirm once more. Your partnership will then be active.") : confirmation.action === "confirm" ? t("Damit wird die Partnerschaft aktiv. Beide Owner erhalten eine Benachrichtigung.", "This activates the partnership. Both owners will be notified.") : t("Diese Änderung wird für beide Server gespeichert und die Owner werden benachrichtigt.", "This change is saved for both servers and the owners will be notified.")}</p>
      <div className={styles.formActions}><button type="button" autoFocus disabled={busy} onClick={() => setConfirmation(null)}>{t("Abbrechen", "Cancel")}</button><button type="button" className={styles.primary} disabled={busy} onClick={() => { const { row, action } = confirmation; void mutate(async () => { await api.changePartnership(guildId, row.id, action, action === "accept" ? selectedChannels[row.id] ?? data?.settings.channel_id ?? "" : undefined); setConfirmation(null); }, t("Partnerschaft aktualisiert.", "Partnership updated.")); }}>{busy ? <RefreshCw size={15} className={styles.spin} /> : <Check size={15} />}{actionNames[confirmation.action]}</button></div>
    </div></div>}
  </section>;
}

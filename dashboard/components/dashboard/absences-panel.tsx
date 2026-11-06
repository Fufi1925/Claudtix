"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";

import Link from "next/link";
import { WebsiteSelect } from "@/components/ui/website-select";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarClock, Settings2, Users, ScrollText, Activity, Check, RefreshCw, Send, Search, ArrowUpRight, Clock, UserRound, AlertCircle, ChevronLeft, ChevronRight, Crown } from "lucide-react";
import { api } from "@/lib/api";
import { ADVERTISING_BANNER_URL } from "@/lib/advertising-banner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { AbsenceEntry, AbsenceOverview, AbsenceSettings } from "@/lib/absences";
import { absenceErrorMessage } from "@/lib/absences";
import { EmojiText } from "./emoji-field";
import { DiscordEmojiText } from "./discord-emoji";
import base from "./partnerships-panel.module.css";
import styles from "./absences-panel.module.css";

type Tab = "configuration" | "entries" | "audit" | "live";
const defaults: AbsenceSettings = {enabled:false,channel_id:null,ask_reason:true,ask_duration:true,log_in_chat:false,show_banner:true,panel_title:"",panel_text:"",sync_shifts:false,absent_role_id:null};

export function AbsencesPanel({ guildId }: { guildId: string }) {
  const { language } = useLanguage();
  const de = language === "de";
  const t = (german:string,english:string) => de ? german : english;
  const [tab,setTab] = useState<Tab>("configuration");
  const [data,setData] = useState<AbsenceOverview|null>(null);
  const [draft,setDraft] = useState(defaults);
  const [offset,setOffset] = useState(0);
  const [search,setSearch] = useState("");
  const [query,setQuery] = useState("");
  const [activeOnly,setActiveOnly] = useState(false);
  const [busy,setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [ending,setEnding] = useState<AbsenceEntry|null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const revision = useRef(0);
  const location = useRef({offset,query,activeOnly});
  location.current = {offset,query,activeOnly};
  const refresh = useCallback(async (at:number, filter:string, active:boolean) => {
    const current = ++revision.current;
    const answer = await api.getAbsences(guildId,at,filter,active);
    if(current !== revision.current) return;
    setData(answer);
    setError("");
    if(!initialized.current){setDraft({...defaults,...answer.settings});initialized.current=true;}
  },[guildId]);
  useEffect(()=>{const timer=setTimeout(()=>{setQuery(search.trim());setOffset(0);},300);return()=>clearTimeout(timer);},[search]);
  useEffect(()=>{
    let mounted=true;
    const read=()=>refresh(offset,query,activeOnly).catch(e=>{if(mounted)setError(absenceErrorMessage(e,language))});
    void read();
    const timer=setInterval(()=>{if(!document.hidden&&!busyRef.current)void read()},15000);
    return()=>{mounted=false;revision.current++;clearInterval(timer)};
  },[refresh,offset,query,activeOnly,language]);
  useEffect(()=>{
    if(!ending)return;
    const previous=document.activeElement as HTMLElement|null;
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==="Escape"&&!busyRef.current){event.preventDefault();setEnding(null)}
      if(event.key==="Tab"){
        const controls=Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")||[]);
        const first=controls[0],last=controls[controls.length-1];
        if(!first){event.preventDefault();return}
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
      }
    };
    document.addEventListener("keydown",onKey);
    return()=>{document.removeEventListener("keydown",onKey);previous?.focus()};
  },[ending]);
  async function mutate(action:()=>Promise<unknown>,success:string){
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setError("");setNotice("");revision.current++;
    try{await action();setNotice(success);const p=location.current;await refresh(p.offset,p.query,p.activeOnly)}
    catch(e){const p=location.current;await refresh(p.offset,p.query,p.activeOnly).catch(()=>{});setError(absenceErrorMessage(e,language))}
    finally{busyRef.current=false;setBusy(false)}
  }
  const dirty=JSON.stringify(draft)!==JSON.stringify({...defaults,...data?.settings});
  const date=(at:number|null)=>at?new Intl.DateTimeFormat(de?"de-DE":"en-GB",{dateStyle:"medium",timeStyle:"short"}).format(at*1000):"—";
  const name=(uid:string,fallback?:string)=>data?.members[uid]?.name||fallback||uid;
  const stateNames:Record<string,string>={special_requested:t("Sonderabmeldung angefragt","Special absence requested"),special_approved:t("Sonderabmeldung genehmigt","Special absence approved"),special_rejected:t("Sonderabmeldung abgelehnt","Special absence rejected"),special_settings:t("Sonderabmeldungen konfiguriert","Special absences configured"),active:t("Abgemeldet","Absent"),returned:t("Wieder da","Returned"),expired:t("Abgelaufen","Expired"),started:t("Abgemeldet","Marked absent"),settings:t("Konfiguration gespeichert","Configuration saved"),panel:t("Panel veröffentlicht / aktualisiert","Panel published / updated")};
  const deliveryNames:Record<string,string>={pending:t("Wartet auf Versand","Queued"),sending:t("Wird gesendet","Sending"),sent:t("DM zugestellt","DM delivered"),failed:t("DM fehlgeschlagen","DM failed"),unknown:t("Zustellung unbestätigt","Delivery unconfirmed"),dm_blocked:t("DMs gesperrt","DMs blocked"),uncertain:t("Zustellung unbestätigt; keine automatische Wiederholung","Delivery unconfirmed; no automatic retry")};
  const panelNames:Record<string,string>={ready:t("Panel verfügbar","Panel available"),publishing:t("Wird veröffentlicht","Publishing"),missing:t("Panel wurde gelöscht – erneut senden","Panel was deleted — publish again"),uncertain:t("Versand unbestätigt – Kanal vor erneutem Senden prüfen","Publication unconfirmed — check the channel before publishing again"),error:t("Veröffentlichung fehlgeschlagen","Publication failed")};
  const setSection=(value:Tab)=>{setTab(value);setOffset(0)};
  const previewTitle=draft.panel_title||t("Abmeldung & Rückkehr","Absence & return");
  const previewText=draft.panel_text||t("Eine Auszeit geplant? Hinterlege deine Abmeldung, damit dein Team Bescheid weiß. Sobald du zurück bist, meldest du dich mit einem Klick wieder verfügbar.","Taking some time away? Record your absence so your team can plan ahead. When you return, mark yourself available again with one click.");
  const roleSupported=!!data&&Object.hasOwn(data.settings,"absent_role_id");
  const shiftSyncSupported=!!data&&typeof data.settings.sync_shifts==="boolean";
  const chatLog=!!data?.chat_log_customizable&&draft.log_in_chat;
  const banner=!data?.banner_customizable||draft.show_banner;
  function option(key:"ask_reason"|"ask_duration"|"show_banner"|"log_in_chat"|"sync_shifts",title:string,description:string,disabled=false){return <label className={styles.option}><span><strong>{title}</strong><small>{description}</small></span><DashboardToggle checked={key==="show_banner"?banner:key==="log_in_chat"?chatLog:draft[key]} disabled={busy||disabled} onChange={e=>setDraft(prev=>({...prev,[key]:e.target.checked}))}/></label>}
  function entry(row:AbsenceEntry){
    const state=row.display_state||row.state;
    const finished=row.ended_at||(state==="expired"?row.ends_at:null);
    return <article key={row.id} className={styles.entry} data-entry-id={row.id}>
      <div className={styles.entryTop}><div className={styles.person}><span className={styles.personIcon}><UserRound size={17}/></span><div><strong>{name(row.user_id,row.user_name)}</strong><small>{row.user_id}</small></div></div><span className={base.status} data-state={state==="active"?"pending":"active"}>{row.is_special?t("Sonderabmeldung · ","Special absence · "):""}{stateNames[state]}</span></div>
      {row.reason&&<p><DiscordEmojiText text={row.reason}/></p>}
      <dl className={styles.dates}><div><dt>{t("Abgemeldet seit","Absent since")}</dt><dd>{date(row.started_at)}</dd></div><div><dt>{finished?t("Beendet am","Ended at"):t("Geplante Rückkehr","Planned return")}</dt><dd>{finished?date(finished):row.ends_at?date(row.ends_at):t("Bis zur Rückmeldung","Until marked back")}</dd></div></dl>
      {state==="active"&&<div className={styles.entryBottom}><span>{t("Abmeldedetails im Dashboard","Absence details in the dashboard")}</span><button type="button" disabled={busy} onClick={()=>setEnding(row)}><Check size={13}/>{t("Als zurück markieren","Mark as returned")}</button></div>}
    </article>;
  }
  const totals=data?(tab==="audit"?data.audit_total:tab==="live"?data.stats.users:data.entries_total):0;
  useEffect(()=>{
    if(data&&tab!=="configuration"&&offset>0&&offset>=totals)setOffset(Math.max(0,Math.ceil(totals/25)-1)*25);
  },[data,tab,offset,totals]);
  return <section className={base.root} data-no-translate="true" aria-busy={busy}>
    <header className={base.header}><div><span className={base.eyebrow}><CalendarClock size={15}/> CLOUDTIX · {t("VERFÜGBARKEIT","AVAILABILITY")}</span><h1>{t("Abmeldung","Absence")}</h1><p>{t("Abwesenheiten erfassen. Rückkehr im Blick behalten.","Record absences. Keep track of who is returning.")}</p></div><div className={base.headerActions}>
      <button type="button" role="switch" aria-checked={draft.enabled} disabled={busy||!data} className={base.toggle} onClick={()=>setDraft(prev=>({...prev,enabled:!prev.enabled}))}>{t("Modul aktivieren","Enable module")}<span data-on={draft.enabled}>{draft.enabled&&<Check size={12}/>}</span></button>
      <button type="button" className={base.primary} disabled={busy||!data||!dirty} onClick={()=>void mutate(async()=>{const payload={...draft,show_banner:!data?.banner_customizable||draft.show_banner,log_in_chat:!!data?.chat_log_customizable&&draft.log_in_chat};if(!shiftSyncSupported)delete payload.sync_shifts;if(!roleSupported)delete payload.absent_role_id;const saved=await api.saveAbsences(guildId,payload);setDraft({...defaults,...saved.settings})},t("Einstellungen gespeichert.","Settings saved."))}>{busy?<RefreshCw size={15} className={base.spin}/>:<Check size={15}/>} {t("Speichern","Save")}</button>
    </div></header>
    <nav className={`${base.tabs} ${styles.navigation}`} aria-label={t("Abmeldebereiche","Absence sections")}>{([["configuration",Settings2,t("Konfiguration","Configuration")],["entries",Users,t("Abmeldungen","Absences")],["audit",ScrollText,t("Audit-Log","Audit log")],["live",Activity,t("Live-Stats","Live stats")]] as const).map(([value,Icon,label])=><button type="button" key={value} aria-current={tab===value?"page":undefined} onClick={()=>setSection(value)}><Icon size={16}/>{label}{value==="entries"&&!!data?.stats.active&&<span className={base.badge}>{data.stats.active}</span>}</button>)}</nav>
    {error&&<div className={base.error} role="alert"><AlertCircle size={17}/><span>{error}</span><button type="button" onClick={()=>{setError("");void refresh(offset,query,activeOnly).catch(e=>setError(e.message))}}>{t("Aktualisieren","Refresh")}</button></div>}
    {notice&&<div className={base.notice} role="status"><Check size={17}/>{notice}</div>}
    {!data&&!error&&<div className={base.empty} role="status"><RefreshCw size={20} className={base.spin}/>{t("Abmeldungen werden geladen …","Loading absences …")}</div>}
    {data&&<>
      {!data.settings.enabled&&<div className={base.hint}>{t("Neue Abmeldungen sind deaktiviert. Bestehende Abmeldungen können weiterhin beendet werden.","New absences are disabled. Existing absences can still be ended.")}</div>}
      {tab==="configuration"&&<div className={base.configGrid}><div className={base.card}><h2>{t("Panel einrichten","Set up your panel")}</h2><p>{t("Wähle den Kanal für das öffentliche Panel. Gründe und Zeitangaben werden privat abgefragt.","Choose a channel for the public panel. Reasons and duration are collected privately.")}</p>
        <label className={base.field}>{t("Panel-Kanal","Panel channel")}<WebsiteSelect aria-label={t("Panel-Kanal","Panel channel")} value={draft.channel_id||""} disabled={busy} onChange={e=>setDraft(prev=>({...prev,channel_id:e.target.value||null}))}><option value="">{t("Kanal auswählen","Select a channel")}</option>{data.channels.map(c=><option key={c.id} value={c.id}># {c.name}</option>)}</WebsiteSelect></label>
        <p className={base.small}>{t("Administrator schließt alle benötigten Kanalrechte des Bots ein.","Administrator includes every channel permission the bot needs.")}</p>
        <label className={base.field}>{t("Abwesenheitsrolle · Kostenlos","Absence role · Free")}<WebsiteSelect aria-label={t("Abwesenheitsrolle · Kostenlos","Absence role · Free")} value={draft.absent_role_id||""} disabled={busy||!roleSupported} onChange={e=>setDraft(prev=>({...prev,absent_role_id:e.target.value||null}))}><option value="">{t("Keine Rolle vergeben","Do not assign a role")}</option>{draft.absent_role_id&&!(data.roles||[]).some(role=>role.id===draft.absent_role_id)&&<option value={draft.absent_role_id}>{t("Ausgewählte Rolle derzeit nicht verfügbar","Selected role currently unavailable")}</option>}{(data.roles||[]).map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</WebsiteSelect><small>{roleSupported?t("Bei Abmelden vergeben, bei Wieder da oder Ablauf entfernen. Bereits vorhandene Rollen bleiben erhalten. Der Bot benötigt Rollen verwalten und muss über der gewählten Rolle stehen.","Assigned on check-out, removed on return or expiry. Pre-existing roles are preserved. The bot needs Manage Roles and must rank above the selected role."):t("Aktualisiere den Main-Bot, um eine kostenlose Abwesenheitsrolle auszuwählen.","Update the main bot to choose a free absence role.")}</small></label>
        {!!data.role_status?.pending&&<p role="status">{data.role_status.errors.length?t("Rollenaktualisierung wartet: Bitte Bot-Rechte und Rollenhierarchie prüfen. Die Automatik versucht es erneut.","Role update pending: check the bot permissions and role hierarchy. The automation will retry."):t("Rollenaktualisierung ausstehend.","Role update pending.")}</p>}
        <div className={base.field}><strong>{t("Sonderabmeldungen","Special absences")}</strong><small>{data.special_settings?.enabled?t(`Ab ${data.special_settings.threshold_days} Tagen ist eine Freigabe erforderlich. Bis zur Genehmigung bleibt die Anfrage ausstehend.`,`From ${data.special_settings.threshold_days} days, approval is required. The request stays pending until approved.`):t("Für längere Abmeldungen eine Freigabe mit eigenem Kanal und bis zu fünf Rollen einrichten.","Set up approval for longer absences with a separate channel and up to five roles.")}</small>{data.special_supported?<Link className={base.primary} aria-disabled={dirty} onClick={e=>{if(dirty){e.preventDefault();setNotice(t("Speichere zuerst die Abmelde-Einstellungen.","Save the absence settings first."));}}} href={`/dashboard/guild/${guildId}/absences/special`}>{t("Sonderabmeldungen einstellen","Configure special absences")} <ArrowUpRight size={14}/></Link>:<small>{t("Aktualisiere den Main-Bot für Sonderabmeldungen.","Update the main bot to use special absences.")}</small>}</div>
        <div className={styles.options}>{option("ask_reason",t("Grund abfragen","Ask for a reason"),t("Ein Pflichtfeld im privaten Formular. Ausgeschaltet wird kein Grund gespeichert.","A required field in the private form. When off, no reason is saved."))}{option("ask_duration",t("Dauer abfragen","Ask for a duration"),t("Beispielsweise 2d oder 3 Stunden. Nach Ablauf endet die Abmeldung automatisch.","For example 2d or 3 hours. The absence ends automatically when the duration expires."),!!data.special_settings?.enabled)}{option("sync_shifts",t("Schicht bei Abmeldung auf abwesend setzen · Kostenlos","Mark shift absent on check-out · Free"),shiftSyncSupported?t("Eine laufende Schicht wird bei Abmelden auf abwesend gesetzt und bei Wieder da fortgesetzt. Manuelle Pausen bleiben erhalten.","An active shift is marked absent on check-out and resumed when you return. Manual breaks are preserved."):t("Aktualisiere den Main-Bot, um diese kostenlose Verknüpfung zu nutzen.","Update the main bot to use this free integration."),!shiftSyncSupported)}{option("log_in_chat",t("Chat-Log im Panel-Kanal · Premium","Chat log in panel channel · Premium"),t("Veröffentlicht Mitglied, Grund und Dauer als Components-v2-Nachricht im Panel-Kanal. Danach wird das Panel neu darunter gesendet; die Abmeldungen bleiben im Chat stehen.","Posts the member, reason and duration as a Components v2 message in the panel channel. The panel is then reposted underneath; absence messages stay in the chat."),!data.chat_log_customizable)}{option("show_banner",t("CloudTIX-Banner anzeigen","Show CloudTIX banner"),data.banner_customizable?t("Premium: Du kannst das kleine Banner entfernen.","Premium: You can remove the small banner."):t("Das kleine Banner ist standardmäßig dabei. Zum Ausblenden wird Server-Premium benötigt.","The small banner is included by default. Server Premium is required to hide it."),!data.banner_customizable)}</div>
        {!data.banner_customizable&&<p className={base.small}><Crown size={13} className="inline"/> {t("Das gleiche animierte Banner wie beim Support-Warteraum.","The same animated banner as the support waiting room.")}</p>}
        <div className={base.field}><span>{t("Eigener Titel (optional)","Custom title (optional)")}</span><EmojiText value={draft.panel_title} onChange={panel_title=>setDraft(prev=>({...prev,panel_title}))} limit={100} disabled={busy} inputLabel={t("Panel-Titel","Panel title")}/></div>
        <div className={base.field}><span>{t("Eigener Panel-Text (optional)","Custom panel text (optional)")}</span><EmojiText value={draft.panel_text} onChange={panel_text=>setDraft(prev=>({...prev,panel_text}))} limit={1200} rows={4} showCount disabled={busy} inputLabel={t("Panel-Text","Panel text")}/></div>
      </div><aside className={base.card}><span className={styles.previewLabel}>{t("Discord-Vorschau","Discord preview")}</span>{chatLog&&<div className={styles.chatPreview} aria-label={t("Chat-Log-Vorschau","Chat log preview")}><strong><CalendarClock size={15}/>{t("Abmeldung erfasst","Absence recorded")}</strong><p><UserRound size={13}/> @Alex</p><p><Clock size={13}/>{t("Dauer: 2d · Geplante Rückkehr","Duration: 2d · Planned return")}</p>{draft.ask_reason&&<p><ScrollText size={13}/>{t("Grund: Urlaub","Reason: Holiday")}</p>}<small>{t("Darunter steht anschließend das aktuelle Abmeldepanel.","The current absence panel appears underneath.")}</small></div>}<div className={styles.preview}><div className={styles.previewText}><h3><DiscordEmojiText text={previewTitle}/></h3><p><DiscordEmojiText text={previewText}/></p><p className="mt-3">{draft.ask_reason&&<>{t("• Grund angeben","• Provide a reason")}<br/></>}{draft.ask_duration?t("• Dauer angeben – z. B. 2d oder 3 Stunden","• Provide a duration — e.g. 2d or 3 hours"):t("• Ohne feste Dauer – bis du wieder da bist","• No fixed duration — until you return")}{draft.absent_role_id&&<><br/>{t("• Abwesenheitsrolle bis zur Rückkehr","• Absence role until you return")}</>}{data.special_settings?.enabled&&<><br/>{t(`• Ab ${data.special_settings.threshold_days} Tagen: Sonderabmeldung mit Freigabe`,`• From ${data.special_settings.threshold_days} days: special approval required`)}</>}</p><div><span><CalendarClock size={13}/>{t("Abmelden","Mark absent")}</span><span><Check size={13}/>{t("Wieder da","I'm back")}</span></div><p className="mt-4">{chatLog?t("Chat-Log aktiv: Mitglied, Grund und Dauer erscheinen in diesem Kanal. Bestätigung zusätzlich per DM.","Chat log enabled: member, reason and duration appear in this channel. Confirmation also sent by DM."):data.special_settings?.enabled?t("Bestätigung per DM · Sonderanfragen samt Grund sind im Freigabekanal sichtbar. Normale Gründe sehen nur du und Server-Verwalter im Dashboard.","Confirmation by DM · special requests and their reasons are visible in the approval channel. Ordinary reasons are visible only to you and server managers in the dashboard."):t("Bestätigung per DM · Gründe sehen nur du und Server-Verwalter im Dashboard.","Confirmation by DM · reasons are visible only to you and server managers in the dashboard.")}</p></div>{banner&&<img className={styles.footer} src={ADVERTISING_BANNER_URL} alt={t("Animiertes CloudTIX-Banner","Animated CloudTIX banner")}/>}</div>

        <p className={base.small}>{t("Standardtexte folgen der Serversprache. Eigene Texte und Gründe werden unverändert übernommen.","Default texts follow the server language. Custom texts and reasons are preserved.")}</p>
        <div className={base.formActions}><button type="button" className={base.primary} disabled={busy||dirty||!data.settings.enabled||!data.settings.channel_id} onClick={()=>void mutate(()=>api.publishAbsencePanel(guildId),t("Panel veröffentlicht / aktualisiert.","Panel published / updated."))}><Send size={15}/>{data.panel?.message_id?t("Panel aktualisieren","Update panel"):t("Panel senden","Publish panel")}</button></div>
        {dirty&&<p className={base.small}>{t("Speichere Änderungen, bevor du das Panel sendest.","Save changes before publishing the panel.")}</p>}
        <div className={styles.panelState}><span>{data.panel?panelNames[data.panel.status]||data.panel.status:t("Noch kein Panel gesendet","No panel published yet")}</span>{data.panel?.message_id&&data.panel.channel_id&&<a href={`https://discord.com/channels/${guildId}/${data.panel.channel_id}/${data.panel.message_id}`} target="_blank" rel="noopener noreferrer">{t("In Discord öffnen","Open in Discord")}<ArrowUpRight size={13}/></a>}</div>
        <div className={base.steps}><h3>{t("So funktioniert es","How it works")}</h3>{[t("Mitglied klickt auf „Abmelden“.","A member clicks “Mark absent”."),t("Grund und Dauer werden nach deiner Konfiguration abgefragt.","Reason and duration are requested according to your settings."),t("Die Abmeldung wird gespeichert und per DM bestätigt.","The absence is saved and confirmed by DM.")].map((text,index)=><div key={index}><span>{index+1}</span><p>{text}</p></div>)}</div>
      </aside></div>}
      {tab==="entries"&&<div className={base.card}><h2>{t("Alle Abmeldungen","All absences")}</h2><div className={styles.toolbar}><label className={styles.search}><Search size={16}/><input aria-label={t("Nutzer suchen","Search users")} placeholder={t("Name oder User-ID","Name or user ID")} value={search} maxLength={100} onChange={e=>setSearch(e.target.value)}/></label><div className={styles.filters}>{t("Anzeigen:","Show:")}<button type="button" aria-pressed={!activeOnly} onClick={()=>{setActiveOnly(false);setOffset(0)}}>{t("Alle","All")}</button><button type="button" aria-pressed={activeOnly} onClick={()=>{setActiveOnly(true);setOffset(0)}}>{t("Aktuell abgemeldet","Currently absent")}</button></div></div>{data.entries.length?<div className={base.partnerGrid}>{data.entries.map(entry)}</div>:<div className={base.empty}><CalendarClock size={24}/>{t("Keine passenden Abmeldungen.","No matching absences.")}</div>}</div>}
      {tab==="live"&&<>
        <div className={styles.stats}>{([[Users,t("Aktuell abgemeldet","Currently absent"),data.stats.active],[CalendarClock,t("Abmeldungen gesamt","Total absences"),data.stats.total],[Activity,t("In den letzten 7 Tagen","In the last 7 days"),data.stats.started_7d],[Check,t("Zurückgekehrt","Returned"),data.stats.returned+data.stats.expired]] as const).map(([Icon,label,value])=><div className={styles.stat} key={label}><span><Icon size={14}/>{label}</span><strong>{value}</strong></div>)}</div>
        <div className={base.card}><h2>{t("Gerade nicht da","Currently away")}</h2><div className={styles.liveStatus}><span/>{t("Aktualisiert alle 15 Sekunden im sichtbaren Browser-Tab","Updates every 15 seconds while the browser tab is visible")}</div>{data.active.length?<div className={base.partnerGrid}>{data.active.map(entry)}</div>:<div className={base.empty}>{t("Aktuell ist niemand abgemeldet.","Nobody is currently absent.")}</div>}{data.stats.active>data.active.length&&<p className={base.small}>{t("Die ersten 100 aktiven Abmeldungen werden angezeigt. Alle findest du im Tab Abmeldungen.","Showing the first 100 active absences. Find all of them in the Absences tab.")}</p>}</div>
        <div className={base.card}><h2>{t("Abmeldungen je Nutzer","Absences per user")}</h2><p>{t("Häufigkeit und letzter Beginn – über den gesamten gespeicherten Verlauf.","Frequency and latest start across the full saved history.")}</p>{data.users.length?data.users.map(user=><div className={styles.leaderRow} key={user.user_id}><div><strong>{name(user.user_id)}</strong><small>{user.user_id} · {t("Zuletzt ","Latest ")}{date(user.last_at)}</small></div><span>{user.count}</span></div>):<div className={base.empty}>{t("Noch keine Abmeldungen.","No absences yet.")}</div>}</div>
      </>}
      {tab==="audit"&&<div className={base.card}><h2>{t("Audit-Log","Audit log")}</h2><p>{t("Wer sich wann abgemeldet hat, zurückgekehrt ist oder eine Änderung vorgenommen hat.","Who marked an absence, returned or changed a setting, and when.")}</p><div className={base.auditList}>{data.audit.length?data.audit.map(event=><div className={base.auditRow} key={event.id}><span className={base.auditDot}/><div><strong>{stateNames[event.action]||event.action}</strong>{event.user_id&&<small>{t("Nutzer: ","User: ")}{name(event.user_id)} · {event.user_id}</small>}<small>{t("Durch: ","By: ")}{event.actor_id==="system"?t("System (automatisch)","System (automatic)"):event.actor_id?name(event.actor_id):t("Gelöschtes Konto","Deleted account")}</small>{event.entry_id&&<small>{t("Vorgang: ","Record: ")}{event.entry_id.slice(0,10)}</small>}</div><time>{date(event.created_at)}</time></div>):<div className={base.empty}>{t("Noch keine Ereignisse.","No events yet.")}</div>}</div>
        <h3>{t("Letzte DM-Bestätigungen","Latest DM confirmations")}</h3><p className={base.small}>{t("Eine gesperrte DM verhindert die Abmeldung nicht. Unbestätigte Zustellungen werden nicht automatisch wiederholt.","Blocked DMs do not prevent an absence. Unconfirmed deliveries are not retried automatically.")}</p><div className={base.deliveryList}>{data.delivery.map(item=><div key={item.id} data-failed={["failed","unknown"].includes(item.status)}><div><strong>{name(item.user_id)} · {stateNames[item.event]}</strong><small>{date(item.created_at)}</small></div><span>{deliveryNames[item.detail]||deliveryNames[item.status]||item.status}</span></div>)}</div></div>}
      {tab==="audit"&&!!data.chat_delivery?.length&&<div className={base.card}><h2>{t("Chat-Log und Panelversand","Chat log and panel delivery")}</h2>{data.chat_delivery.map(row=><div className={styles.leaderRow} key={row.entry_id}><div><strong>{name(row.user_id)}</strong><small>{date(row.created_at)} · {({pending:t("Wartet auf Versand","Queued"),sending:t("Wird gesendet","Sending"),posted:t("Log gesendet · Panel ausstehend","Log posted · panel pending"),moving:t("Panel wird neu gesendet","Reposting panel"),sent:t("Log und Panel gesendet","Log and panel delivered"),failed:t("Versand fehlgeschlagen","Delivery failed"),unknown:t("Versand unbestätigt · Kanal prüfen","Delivery unconfirmed · check the channel"),skipped:t("Übersprungen · deaktiviert oder Kanal geändert","Skipped · disabled or channel changed")} as Record<string,string>)[row.status]||row.status}{row.detail==="old_panel_cleanup_failed"&&` · ${t("Altes Panel konnte nicht entfernt werden","Old panel could not be removed")}`}</small></div>{row.message_id&&<a href={`https://discord.com/channels/${guildId}/${row.channel_id}/${row.message_id}`} target="_blank" rel="noopener noreferrer"><ArrowUpRight size={15}/><span className="sr-only">{t("Log öffnen","Open log")}</span></a>}</div>)}</div>}

      {tab!=="configuration"&&totals>25&&<div className={base.pagination}><button type="button" disabled={!offset||busy} onClick={()=>setOffset(Math.max(0,offset-25))}><ChevronLeft size={15}/>{t("Zurück","Previous")}</button><span>{t("Seite ","Page ")}{Math.floor(offset/25)+1} / {Math.ceil(totals/25)}</span><button type="button" disabled={offset+25>=totals||busy} onClick={()=>setOffset(offset+25)}>{t("Weiter","Next")}<ChevronRight size={15}/></button></div>}
    </>}
    {ending&&<div className={base.modalBackdrop} onClick={()=>!busy&&setEnding(null)}><div className={base.modal} role="dialog" aria-modal="true" aria-labelledby="absence-end-title" ref={dialog} onClick={e=>e.stopPropagation()}><span className={base.roundIcon}><Clock size={23}/></span><h2 id="absence-end-title">{t("Abmeldung beenden?","End this absence?")}</h2><p>{t("Die Abmeldung wird beendet und der Nutzer erhält eine DM. Diese Aktion erscheint im Audit-Log.","The absence will end and the user will receive a DM. This action is recorded in the audit log.")}</p><div className={base.formActions}><button type="button" autoFocus disabled={busy} onClick={()=>setEnding(null)}>{t("Abbrechen","Cancel")}</button><button type="button" className={base.primary} disabled={busy} onClick={()=>void mutate(async()=>{await api.endAbsence(guildId,ending.id);setEnding(null)},t("Abmeldung beendet.","Absence ended."))}><Check size={15}/>{t("Als zurück markieren","Mark as returned")}</button></div></div></div>}
  </section>;
}

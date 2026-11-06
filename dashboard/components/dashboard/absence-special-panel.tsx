"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowUpRight,CalendarClock,Check,RefreshCw,ShieldCheck} from "lucide-react";
import {api} from "@/lib/api";
import {useLanguage} from "@/lib/i18n/LanguageContext";
import {WebsiteSelect} from "@/components/ui/website-select";
import type {SpecialAbsenceOverview,SpecialAbsenceSettings} from "@/lib/absences";
import {useSaveGuard} from "./save-bar";
import base from "./partnerships-panel.module.css";
import styles from "./absences-panel.module.css";

export function AbsenceSpecialPanel({guildId}:{guildId:string}) {
  const {language}=useLanguage(),de=language==="de";
  const t=(a:string,b:string)=>de?a:b;
  const [data,setData]=useState<SpecialAbsenceOverview|null>(null);
  const [draft,setDraft]=useState<SpecialAbsenceSettings|null>(null);
  const [saved,setSaved]=useState<SpecialAbsenceSettings|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [revision,setRevision]=useState(0);
  const mutating=useRef(false),alive=useRef(false);
  const dirty=!!draft&&JSON.stringify(draft)!==JSON.stringify(saved);
  useSaveGuard(dirty?1:0,"special-absence-save");
  useEffect(()=>{
    alive.current=true;let cancelled=false,first=true;
    const controller=new AbortController();let timer:ReturnType<typeof setTimeout>;
    async function refresh(){
      if(!document.hidden&&!mutating.current){
        try{
          const answer=await api.getSpecialAbsences(guildId,AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]));
          if(cancelled)return;
          setData(answer);setError("");
          if(first){setDraft(answer.settings);setSaved(answer.settings);first=false;}
        }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Could not load special absences.");}
      }
      if(!cancelled)timer=setTimeout(refresh,30000);
    }
    void refresh();return()=>{cancelled=true;alive.current=false;controller.abort();clearTimeout(timer);};
  },[guildId,revision]);
  function patch<K extends keyof SpecialAbsenceSettings>(key:K,value:SpecialAbsenceSettings[K]){
    setDraft(prev=>prev?{...prev,[key]:value}:prev);setNotice("");
  }
  async function save(){
    if(!draft||mutating.current)return;
    mutating.current=true;setBusy(true);setError("");setNotice("");
    try{
      const answer=await api.saveSpecialAbsences(guildId,draft);
      if(!alive.current)return;
      setData(answer);setDraft(answer.settings);setSaved(answer.settings);
      setNotice(t("Sonderabmeldungen gespeichert.","Special absences saved."));
    }catch(e){if(alive.current)setError(e instanceof Error?e.message:t("Speichern fehlgeschlagen.","Could not save settings."));}
    finally{mutating.current=false;if(alive.current)setBusy(false);}
  }
  const back=`/dashboard/guild/${guildId}/absences`;
  if(!data||!draft)return <section className={base.root} data-no-translate="true"><Link href={back}><ArrowLeft size={16}/>{t("Zur Abmeldung","Back to absences")}</Link><div className={base.card}><h1>{t("Sonderabmeldungen","Special absences")}</h1><p role={error?"alert":"status"}>{error||t("Einstellungen werden geladen …","Loading settings …")}</p>{error&&<><p>{t("Falls der Bereich fehlt, aktualisiere zuerst den Main-Bot.","If this section is unavailable, update the main bot first.")}</p><button type="button" onClick={()=>setRevision(v=>v+1)}>{t("Erneut laden","Try again")}</button></>}</div></section>;
  const invalid=draft.threshold_days<1||draft.threshold_days>365||!Number.isInteger(draft.threshold_days)||(draft.enabled&&(!draft.channel_id||!draft.reviewer_role_ids.length||!data.normal_channel_id));
  const date=(value:number)=>new Intl.DateTimeFormat(de?"de-DE":"en-GB",{dateStyle:"medium",timeStyle:"short"}).format(value*1000);
  const status=(value:string)=>({pending:t("Ausstehend","Pending"),approved:t("Genehmigt","Approved"),rejected:t("Abgelehnt","Rejected")}[value]||value);
  return <section className={base.root} data-no-translate="true" aria-busy={busy}>
    <Link href={back} className={base.small}><ArrowLeft size={14} style={{display:"inline"}}/> {t("Zur Abmeldung","Back to absences")}</Link>
    <header className={base.header}><div><span className={base.eyebrow}><ShieldCheck size={15}/> CLOUDTIX · {t("FREIGABEN","APPROVALS")}</span><h1>{t("Sonderabmeldungen","Special absences")}</h1><p>{t("Längere Auszeiten gemeinsam freigeben. Ein Status, von der Anfrage bis zur Entscheidung.","Approve longer absences together. One status from request to decision.")}</p></div><div className={base.headerActions}><button type="button" className={base.primary} disabled={busy||!dirty||invalid} onClick={()=>void save()}>{busy?<RefreshCw size={15}/>:<Check size={15}/>} {t("Speichern","Save")}</button></div></header>
    {error&&<div role="alert" className={base.card}>{error}</div>}
    {notice&&<div role="status" className={base.card}>{notice}</div>}
    <div className={styles.configGrid}><div className={base.card}>
      <h2>{t("Freigabe einrichten","Set up approvals")}</h2>
      <label className={styles.option}><span><strong>{t("Sonderabmeldungen aktivieren · Kostenlos","Enable special absences · Free")}</strong><small>{t("Die normale Dauerabfrage wird automatisch eingeschaltet.","The regular duration field is enabled automatically.")}</small></span><DashboardToggle checked={draft.enabled} disabled={busy} onChange={e=>patch("enabled",e.target.checked)}/></label>
      <label className={base.field}>{t("Freigabe erforderlich ab Tagen","Approval required from days")}<input aria-label={t("Freigabe erforderlich ab Tagen","Approval required from days")} type="number" min={1} max={365} value={draft.threshold_days} disabled={busy} onChange={e=>patch("threshold_days",Number(e.target.value))}/><small>{t(`Ab ${draft.threshold_days} Tagen einschließlich. Kürzere Abmeldungen bleiben normal.`,`From ${draft.threshold_days} days inclusive. Shorter absences remain ordinary.`)}</small></label>
      <label className={base.field}>{t("Freigabekanal","Approval channel")}<WebsiteSelect aria-label={t("Freigabekanal","Approval channel")} value={draft.channel_id||""} disabled={busy} onChange={e=>patch("channel_id",e.target.value||null)}><option value="">{t("Kanal auswählen","Choose a channel")}</option>{data.channels.map(c=><option key={c.id} value={c.id}># {c.name}</option>)}</WebsiteSelect><small>{t("Hier werden Anfragen mit Mitglied, Grund und Dauer veröffentlicht. Kanalrechte legst du in Discord fest.","Requests with member, reason and duration are posted here. Configure channel access in Discord.")}</small></label>
      <label className={base.field}>{t("Freigaberollen · höchstens 5","Reviewer roles · up to 5")}<WebsiteSelect aria-label={t("Freigaberollen · höchstens 5","Reviewer roles · up to 5")} multiple value={draft.reviewer_role_ids} disabled={busy} onChange={e=>{const ids=Array.from(e.target.selectedOptions,x=>x.value);if(ids.length<=5){patch("reviewer_role_ids",ids);setError("");}else setError(t("Du kannst höchstens fünf Rollen auswählen.","Select no more than five roles."));}}>{data.roles.map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</WebsiteSelect><small>{draft.reviewer_role_ids.length}/5 · {t("Nur diese Rollen dürfen in Discord genehmigen oder ablehnen. Die Berechtigung wird bei jeder Entscheidung neu geprüft.","Only these roles may approve or reject in Discord. Permission is rechecked for every decision.")}</small></label>
      <label className={styles.option}><span><strong>{t("Eigene Anfragen entscheiden dürfen","Allow decisions on own requests")}</strong><small>{t("Ausgeschaltet muss eine andere Person die Anfrage prüfen.","When off, another person must review the request.")}</small></span><DashboardToggle checked={draft.allow_self_approval} disabled={busy} onChange={e=>patch("allow_self_approval",e.target.checked)}/></label>
      <label className={styles.option}><span><strong>{t("Ablehnungsgrund erforderlich","Require a rejection reason")}</strong><small>{t("Die Begründung erscheint in der Status-DM und in der Anfrage.","The reason appears in the status DM and request card.")}</small></span><DashboardToggle checked={draft.require_rejection_reason} disabled={busy} onChange={e=>patch("require_rejection_reason",e.target.checked)}/></label>
      <label className={base.field}>{t("Titel der Anfrage · optional","Request title · optional")}<input maxLength={100} value={draft.request_title} disabled={busy} onChange={e=>patch("request_title",e.target.value)}/></label>
      <label className={base.field}>{t("Einleitung für das Team · optional","Team introduction · optional")}<textarea rows={3} maxLength={600} value={draft.request_text} disabled={busy} onChange={e=>patch("request_text",e.target.value)}/></label>
      {!data.normal_channel_id&&<p role="alert">{t("Richte zuerst den normalen Abmeldekanal ein.","Set up the regular absence channel first.")}</p>}
    </div><aside className={base.card}><h2><CalendarClock size={18}/> {t("So läuft es ab","How it works")}</h2><div className={base.steps}>{[t("Ab der Grenze entsteht eine ausstehende Anfrage, keine aktive Abmeldung.","At the threshold, a pending request is created instead of an active absence."),t("Das Freigabeteam entscheidet im ausgewählten Discord-Kanal.","The review team decides in the selected Discord channel."),t("Die bestehende Status-DM und Anfragekarte werden bearbeitet. Der Nutzer erhält einmal eine kurze Antwort mit Ping auf seine Status-DM.","The existing status DM and request card are edited. The user receives one short reply with a mention on the status DM."),t("Erst bei Genehmigung beginnen Dauer, Abwesenheitsrolle und Schichtverknüpfung. Im normalen Kanal wird die Sonderabmeldung über dem Abmeldepanel eingetragen.","Only approval starts the duration, absence role and shift integration. The special absence is posted above the panel in the regular absence channel.")].map((copy,i)=><div key={i}><span>{i+1}</span><p>{copy}</p></div>)}</div><p className={base.small}>{t("Ein neuer Freigabekanal gilt für neue Anfragen. Bereits offene Karten bleiben in ihrem bisherigen Kanal; aktuelle Freigaberollen gelten auch dort.","A new approval channel applies to new requests. Pending cards stay in their original channel; current reviewer roles apply there too.")}</p></aside></div>
    <div className={base.card}><h2>{t("Anfragen","Requests")} · {data.pending_count} {t("ausstehend","pending")}</h2><p className={base.small}>{t("Die letzten 50 Anfragen. Entscheidungen erfolgen über die geprüften Discord-Buttons.","Latest 50 requests. Decisions use the verified Discord buttons.")}</p>{data.requests.length?<div className={base.partnerGrid}>{data.requests.map(row=><article key={row.id} className={styles.entry}><div className={styles.entryTop}><strong>{row.user_name}</strong><span className={base.status}>{status(row.status)}</span></div><p>{row.reason}</p><small>{date(row.created_at)} · {row.seconds===null?t("Bis zur Rückmeldung","Until marked back"):`${Number((row.seconds/86400).toFixed(2))} ${t("Tage","days")}`}</small>{row.decision_note&&<p>{row.decision_note}</p>}{(row.dm_state==="failed"||row.dm_state==="unknown"||row.channel_state==="failed"||row.channel_state==="unknown")&&<p>{t("Zustellung nicht bestätigt. Prüfe DM- oder Kanalrechte. Unbestätigte Erstnachrichten werden nicht doppelt versendet.","Delivery is unconfirmed. Check DM or channel permissions. Unconfirmed initial messages are not sent twice.")}</p>}{row.channel_message_id&&<a href={`https://discord.com/channels/${guildId}/${row.channel_id}/${row.channel_message_id}`} target="_blank" rel="noopener noreferrer">{t("Anfrage in Discord","Open request in Discord")} <ArrowUpRight size={13}/></a>}</article>)}</div>:<p>{t("Noch keine Sonderabmeldungen angefragt.","No special absences requested yet.")}</p>}</div>
  </section>;
}

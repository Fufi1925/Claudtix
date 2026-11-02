"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, FlaskConical, LockKeyhole, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { CaseOverview, CaseSettings } from "@/lib/case-menu";
import styles from "./claudex.module.css";
import beta from "./case-menu.module.css";

const defaults:CaseSettings = {enabled:false,channel_id:null,kicks:true,bans:true,dm_kick_text:"",dm_ban_text:""};
export function CaseMenuPanel({guildId}:{guildId:string}) {
  const {language} = useLanguage();
  const t = (de:string,en:string)=>language==="de"?de:en;
  const [data,setData] = useState<CaseOverview|null>(null);
  const [draft,setDraft] = useState(defaults);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [offset,setOffset] = useState(0);
  const [revision,setRevision] = useState(0);
  const running = useRef(false);
  const dirty = JSON.stringify(draft)!==JSON.stringify(data?.settings ? clean(data.settings) : defaults);
  const load = useCallback((signal:AbortSignal)=>api.caseMenu(guildId,offset,signal),[guildId,offset]);
  useEffect(()=>{
    let cancelled=false;const controller=new AbortController();
    load(controller.signal).then(value=>{if(!cancelled){setData(value);setDraft(value.settings?clean(value.settings):defaults);setError("");}}).catch(err=>{
      if(!cancelled)setError(err.status===404?t("Aktualisiere zuerst den Hauptbot mit der neuen Startdatei.","Update the main bot using the new starter first."):err.message);
    });
    return ()=>{cancelled=true;controller.abort();};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[load,revision]);
  const save = async()=>{
    if(running.current)return;
    running.current=true;setBusy(true);setError("");setNotice("");
    try {const value=await api.saveCaseMenu(guildId,draft);setData(value);setDraft(value.settings?clean(value.settings):defaults);setOffset(0);setNotice(t("Gespeichert. Neue Spielaktionen werden ab Aktivierung erfasst.","Saved. New game actions are recorded from activation onward."));}
    catch(err:unknown){setError(err instanceof Error?err.message:t("Speichern fehlgeschlagen.","Save failed."));}
    finally{running.current=false;setBusy(false);}
  };
  return <section className={styles.page} data-no-translate="true" aria-busy={busy}>
    <header className={styles.intro}><div><div className={styles.eyebrow}>CLOUDTIX · NOTRUF HAMBURG</div><h1>{t("Case-Menü","Case menu")}</h1><p>{t("Aus dem Spiel-Log zum vollständigen Case. Ohne doppelte Einträge.","From game log to complete case. Without duplicate entries.")}</p></div><span className={styles.badge}><FlaskConical size={14}/> BETA</span></header>
    {error&&<div className={styles.error} role="alert">{error}<button className={styles.secondary} style={{marginLeft:16}} disabled={busy} onClick={()=>setRevision(n=>n+1)}>{t("Erneut laden","Retry")}</button></div>}
    {notice&&<div className={styles.success} role="status">{notice}</div>}
    {!data&&!error&&<p className={styles.loading}>{t("Case-Menü wird geladen …","Loading case menu …")}</p>}
    {data&&!data.eligible&&<section className={styles.card} style={{maxWidth:680,margin:"50px auto",textAlign:"center"}}><LockKeyhole size={32} style={{margin:"0 auto 24px"}}/><h2 style={{justifyContent:"center"}}>{!data.premium?t("Premium erforderlich","Premium required"):t("Beta-Freigabe erforderlich","Beta approval required")}</h2><p className={styles.muted}>{t("Das Case-Menü ist ausschließlich für Premium-Server mit offizieller Beta-Freigabe verfügbar.","The case menu is exclusively available to Premium servers with official Beta approval.")}</p><p>{data.approved?"✓":"○"} {t("Offizielle Server-Beta","Official server Beta")} · {data.premium?"✓":"○"} {t("Server-Premium","Server Premium")}</p><span className={styles.badge}>{t("Bewerben: Coming soon","Applications: Coming soon")}</span><div className={styles.actions} style={{justifyContent:"center"}}><a className={styles.button} href={`/dashboard/guild/${guildId}/premium`}>{t("Server-Premium öffnen","Open server Premium")}</a></div></section>}
    {data?.eligible&&<><div className={styles.grid}><div className={styles.column}>
      {(!data.rp_enabled||!data.module_enabled)&&<div className={styles.warning}>{!data.rp_enabled?<>{t("Aktiviere zuerst den RP-Assistenten und richte eine vertrauenswürdige Logquelle ein.","Enable the RP assistant and configure a trusted log source first.")} <a href={`/dashboard/guild/${guildId}/rp-assistant`}>{t("RP-Assistent öffnen →","Open RP assistant →")}</a></>:t("Aktiviere den Modulschalter für das Case-Menü, bevor du die automatische Erfassung einschaltest.","Enable the case menu module switch before turning on automatic recording.")}</div>}
      <form className={styles.card} onSubmit={e=>{e.preventDefault();void save();}}><h2>{t("Automatische Erfassung","Automatic recording")}</h2><p className={styles.muted}>{t("Nur bereits ausgeführte Kicks und Bans in Notruf Hamburg. CloudTIX führt keine Strafe selbst aus.","Only kicks and bans already executed in Notruf Hamburg. CloudTIX does not execute punishments.")}</p>
        <fieldset disabled={busy} style={{border:0,padding:0,margin:0}}>
          <label className={styles.toggle}><input type="checkbox" checked={draft.enabled} disabled={!data.rp_enabled||!data.module_enabled} onChange={e=>setDraft(p=>({...p,enabled:e.target.checked}))}/>{t("Case-Menü aktivieren","Enable case menu")}</label>
          <label>{t("Kanal für neue Cases","Channel for new cases")}<select value={draft.channel_id||""} onChange={e=>setDraft(p=>({...p,channel_id:e.target.value||null}))}><option value="">{t("Textkanal auswählen","Select text channel")}</option>{data.channels?.map(c=><option key={c.id} value={c.id}>#{c.name}</option>)}</select></label>
          <div className={styles.pair}><label className={styles.toggle}><input type="checkbox" checked={draft.kicks} onChange={e=>setDraft(p=>({...p,kicks:e.target.checked}))}/>{t("Kicks eintragen","Record kicks")}</label><label className={styles.toggle}><input type="checkbox" checked={draft.bans} onChange={e=>setDraft(p=>({...p,bans:e.target.checked}))}/>{t("Bans eintragen","Record bans")}</label></div>
          <div className={beta.notice}>{t("Ohne eindeutige Roblox-/Discord-Zuordnung des Moderators wird kein Case angelegt. Grund und Ban-Dauer werden niemals aus dem Log erfunden. Alte Logs vor der Aktivierung werden nicht nachgetragen.","No case is created without an unambiguous Roblox/Discord link for the moderator. Reason and ban duration are never invented from the log. Logs from before activation are not imported.")}</div>
          <h2 style={{marginTop:28}}>{t("Deine Moderator-DMs","Your moderator DMs")}</h2><p className={styles.muted}>{t("Getrennte Nachrichten für Kick und Ban. Leer lassen für die Standardnachricht in der Server-Sprache.","Separate messages for kicks and bans. Leave empty for the default message in the server language.")}</p>
          <label>{t("DM-Text bei Kick","Kick DM text")}<textarea value={draft.dm_kick_text} maxLength={1000} placeholder={t("Deine Spielaktion wurde als Case eingetragen. Bitte ergänze den Grund.","Your game action was recorded as a case. Please add the reason.")} onChange={e=>setDraft(p=>({...p,dm_kick_text:e.target.value}))}/></label>
          <label>{t("DM-Text bei Ban","Ban DM text")}<textarea value={draft.dm_ban_text} maxLength={1000} placeholder={t("Bitte ergänze den Grund und die Ban-Dauer.","Please add the reason and ban duration.")} onChange={e=>setDraft(p=>({...p,dm_ban_text:e.target.value}))}/></label>
          <p className={beta.notice}>{t("Grund und Dauer werden im gewählten Case-Kanal veröffentlicht. Wähle einen Kanal mit der gewünschten Sichtbarkeit.","Reason and duration are published in the chosen case channel. Choose a channel with the intended visibility.")}</p>
          <div className={styles.actions}><button className={styles.button} disabled={!dirty||busy}><Check size={16}/>{t("Einstellungen speichern","Save settings")}</button><button type="button" className={styles.secondary} disabled={busy||dirty} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={15}/>{t("Cases aktualisieren","Refresh cases")}</button></div>
        </fieldset>
      </form>
    </div><aside className={styles.column}><section className={styles.card}><div className={styles.eyebrow}>{t("SO SIEHT DEIN PANEL AUS","YOUR PANEL AT A GLANCE")}</div><div className={beta.preview}><span className={beta.tag}>NOTRUF HAMBURG</span><h3>{t("Neuer Case","New case")} · Ban</h3><p><strong>Case:</strong> C-7F2A84<br/><strong>{t("Moderator","Moderator")}:</strong> @Team<br/><strong>{t("Spieler","Player")}:</strong> RobloxUser<br/><strong>{t("Grund","Reason")}:</strong> {t("Noch nicht angegeben","Not provided yet")}<br/><strong>{t("Dauer","Duration")}:</strong> {t("Noch nicht angegeben","Not provided yet")}</p><div className={beta.footer}>☁ CLOUDTIX</div></div><p className={styles.muted} style={{marginTop:20}}>{t("Beispielvorschau · keine echten Nutzerdaten.","Example preview · no real user data.")}</p></section><section className={styles.card}><h2>{t("In drei Schritten","Three simple steps")}</h2><ol className={beta.steps}><li>{t("Log erkennen und Moderator verknüpfen","Read log and link moderator")}</li><li>{t("Case posten und Moderator per DM fragen","Post case and DM moderator")}</li><li>{t("Grund und Dauer ergänzen; Panel aktualisiert sich","Add reason and duration; panel updates")}</li></ol><p className={styles.muted} style={{marginTop:20}}>{t("Kick: nur Grund. Ban: permanent oder 1–1.000.000.000 Tage. „Kein Grund vorhanden“ ist möglich.","Kick: reason only. Ban: permanent or 1–1,000,000,000 days. “No reason available” is supported.")}</p></section></aside></div>
    <section className={styles.card} style={{marginTop:24}}><div className={styles.row}><h2>{t("Letzte Cases","Recent cases")}</h2><span className={styles.badge}>{data.records?.total??0}</span></div>{!data.records?.items.length&&<p className={styles.muted}>{t("Noch keine neuen Kicks oder Bans erfasst.","No new kicks or bans recorded yet.")}</p>}{data.records?.items.map(row=><article className={beta.record} key={row.id}><h3><span className={beta.tag}>{row.action.toUpperCase()}</span> C-{row.id.slice(0,10).toUpperCase()} <span className={styles.muted}>{row.completed_at?t("Vollständig","Complete"):t("Wartet auf Moderator","Awaiting moderator")}</span></h3><p>{row.actor_name} → {row.target_name||t("Spieler nicht im Log angegeben","Player not provided in log")}</p><p>{t("Grund","Reason")}: {row.reason??t("Noch nicht angegeben","Not provided yet")}{row.reason===""&&t("Kein Grund vorhanden","No reason available")}{row.action==="ban"&&<> · {t("Dauer","Duration")}: {row.duration_mode==="permanent"?"Permanent":row.duration_mode==="days"?`${row.duration_days?.toLocaleString(language)} ${t("Tage","days")}`:t("Offen","Pending")}</>}</p><small>{new Date(row.occurred_at*1000).toLocaleString(language)} · DM: {({pending:t("Ausstehend","Pending"),sent:t("Gesendet","Sent"),closed:t("DMs geschlossen","DMs closed")} as Record<string,string>)[row.dm_state]||row.dm_state}{row.delivery_error&&` · ${t("Zustellung prüfen","Check delivery")}: ${row.delivery_error}`}</small></article>)}<div className={styles.actions}><button className={styles.secondary} disabled={offset===0||busy||dirty} onClick={()=>setOffset(n=>Math.max(0,n-25))}>{t("Zurück","Previous")}</button><button className={styles.secondary} disabled={offset+25>=(data.records?.total??0)||busy||dirty} onClick={()=>setOffset(n=>n+25)}>{t("Weiter","Next")}</button></div></section></>}
  </section>;
}
function clean(value:CaseSettings):CaseSettings { return {enabled:value.enabled,channel_id:value.channel_id,kicks:value.kicks,bans:value.bans,dm_kick_text:value.dm_kick_text,dm_ban_text:value.dm_ban_text}; }

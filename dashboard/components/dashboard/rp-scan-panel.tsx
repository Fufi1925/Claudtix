"use client";

import {useEffect,useState} from "react";
import {Play,Pause,RotateCcw,RefreshCw,CheckCircle2,Clock3,MessagesSquare,Layers3} from "lucide-react";
import {useLanguage} from "@/lib/i18n/LanguageContext";
import type {RPOverview} from "@/lib/rp-assistant";
import styles from "./rp-assistant-panel.module.css";
import {RPIdentitySource} from "./rp-identity-source";

export function RPScanPanel({data,busy,dirty,onControl}:{data:RPOverview;busy:boolean;dirty:boolean;onControl:(action:string)=>void}){
 const {language}=useLanguage(),de=language==="de",t=(g:string,e:string)=>de?g:e;
 const [now,setNow]=useState(()=>Date.now()/1000);
 const [lastChecked,setLastChecked]=useState(()=>Date.now()/1000);
 useEffect(()=>{setLastChecked(Date.now()/1000)},[data]);
 useEffect(()=>{const timer=setInterval(()=>{if(!document.hidden)setNow(Date.now()/1000)},1000);return()=>clearInterval(timer)},[]);
 const rows=data.cursors||[];
 const completed=rows.filter(row=>row.completed??row.state==="synced").length;
 const scan=data.scan||{state:"ready",total_sources:data.settings?.sources.length||0,completed_sources:completed,
  processed_messages:rows.reduce((n,row)=>n+row.count,0),processed_batches:rows.reduce((n,row)=>n+(row.pages||0),0),
  started_at:0,finished_at:0,updated_at:Math.max(0,...rows.map(row=>row.updated_at)),can_start:true,blocked_reason:"",live_enabled:true};
 const statuses:Record<string,string>={ready:t("Bereit zum Start","Ready to start"),not_started:t("Noch nicht gestartet","Not started"),
  queued:t("Wartet auf Verarbeitung","Queued"),running:t("Scan läuft","Scanning"),synced:t("Historie vollständig · Live aktiv","History complete · live active"),
  complete:t("Scan abgeschlossen · Live aktiv","Scan complete · live active"),live:t("Live-Abgleich läuft","Checking live updates"),
  paused:t("Scan pausiert","Scan paused"),retry:t("Wiederholung geplant","Retry scheduled"),blocked:t("Einrichtung prüfen","Check setup")};
 const duration=(seconds:number)=>{const value=Math.max(0,Math.floor(seconds));return value>=3600?`${Math.floor(value/3600)}:${String(Math.floor(value/60)%60).padStart(2,"0")}:${String(value%60).padStart(2,"0")}`:`${Math.floor(value/60)}:${String(value%60).padStart(2,"0")}`};
 const date=(at:number)=>at?new Intl.DateTimeFormat(de?"de-DE":"en-GB",{dateStyle:"medium",timeStyle:"medium"}).format(at*1000):"—";
 const running=["running","queued","live"].includes(scan.state);
 const disabled=busy||dirty||!data.settings?.enabled||!scan.total_sources||!scan.can_start;
 const errors:Record<string,string>={source_permission:t("Quellrechte fehlen. Kanalrechte prüfen.","Source access is missing. Check channel permissions."),
  roblox:t("Roblox war nicht erreichbar. Der Scan versucht es erneut.","Roblox was unavailable. The scan will retry."),
  roblox_missing:t("Ein Roblox-Profil wurde nicht gefunden.","A Roblox profile could not be found."),
  control_format_unrecognized:t("Ein Kontroll-Eintrag ist nicht eindeutig. Benutzername und Anzeigename getrennt angeben.","A control entry is ambiguous. Provide the username separately from the display name."),
  unresolved_profile:t("Ein Roblox-Profil wurde nicht gefunden.","A Roblox profile could not be found."),
  log_format_unrecognized:t("Logformat nicht erkannt. Feldzuordnung prüfen.","Log format not recognized. Check the field mapping."),
  TimeoutError:t("Zeitlimit erreicht. Gespeicherter Fortschritt bleibt erhalten; Wiederholung folgt.","Time limit reached. Saved progress is preserved; a retry will follow.")};
 const error=(code:string)=>errors[code]||t("Quelle konnte nicht gelesen werden. Rechte und Verbindung prüfen.","The source could not be read. Check permissions and connectivity.");
 return <div className={styles.box} data-rp-scan="">
  <div className={styles.toolbar}><div><h2>{t("Server-Scan","Server scan")}</h2><p role="status">{statuses[scan.state]||scan.state}</p></div>
   <div className={styles.scanActions}>
    <button type="button" className={styles.button} disabled={disabled||running} onClick={()=>onControl("start")}><Play size={15}/>{t("Server-Scan starten","Start server scan")}</button>
    <button type="button" className={styles.button} disabled={busy||!rows.length||scan.state==="paused"} onClick={()=>onControl("pause")}><Pause size={15}/>{t("Pausieren","Pause")}</button>
    <button type="button" className={styles.button} disabled={disabled||!["paused","retry"].includes(scan.state)} onClick={()=>onControl("resume")}><Play size={15}/>{t("Fortsetzen","Resume")}</button>
    <button type="button" className={styles.button} disabled={disabled} onClick={()=>onControl("restart")}><RotateCcw size={15}/>{t("90 Tage erneut lesen","Rescan 90 days")}</button>
   </div>
  </div>
  {dirty&&<p className={styles.notice}>{t("Speichere deine Änderungen, bevor du einen Scan startest.","Save your changes before starting a scan.")}</p>}
  {scan.blocked_reason&&<p className={styles.notice}>{scan.blocked_reason}</p>}
  <RPIdentitySource data={data}/>
  <div className={styles.scanStats}>
   <div><CheckCircle2 size={18}/><strong data-scan-sources>{scan.completed_sources} / {scan.total_sources}</strong><span>{t("Quellen abgeschlossen","Sources completed")}</span></div>
   <div><MessagesSquare size={18}/><strong data-scan-messages>{scan.processed_messages.toLocaleString(de?"de-DE":"en-GB")}</strong><span>{t("Nachrichten verarbeitet","Messages processed")}</span></div>
   <div><Layers3 size={18}/><strong>{scan.processed_batches.toLocaleString(de?"de-DE":"en-GB")}</strong><span>{t("Blöcke gelesen","Batches read")}</span></div>
   <div><Clock3 size={18}/><strong>{scan.started_at?duration((scan.finished_at||now)-scan.started_at):"—"}</strong><span>{scan.finished_at?t("Dauer","Duration"):t("Seit Start","Since start")}</span></div>
  </div>
  <label className={styles.scanProgress}>{t("Fortschritt nach Quellen","Progress by source")}<progress aria-label={t("Abgeschlossene Quellen","Completed sources")} value={scan.completed_sources} max={Math.max(1,scan.total_sources)}/></label>
  <p className={styles.hint}><RefreshCw size={12} className="inline"/> {t("Aktualisiert alle 2 Sekunden im sichtbaren Tab. Zuletzt geprüft:","Updates every 2 seconds while this tab is visible. Last checked:")} {date(lastChecked)}</p>
  {rows.length?rows.map(row=><article className={styles.scanSource} key={row.channel_id}>
   <div className={styles.toolbar}><strong>#{row.name||data.channels?.find(c=>c.id===row.channel_id)?.name||row.channel_id}</strong><span className={styles.tag}>{row.readable===false?t("Zugriff fehlt","Access missing"):statuses[row.state]||row.state}</span></div>
   <p>{row.count.toLocaleString(de?"de-DE":"en-GB")} {t("Nachrichten verarbeitet","messages processed")} · {row.pages||0} {t("Blöcke","batches")}</p>
   <small>{t("Letzter Fortschritt:","Last progress:")} {date(row.updated_at)}</small>
   {row.last_id&&<small>{t("Leseposition:","Read position:")} <code>{row.last_id}</code></small>}
   {row.scan_id&&<small>{t("Prüflauf:","Scan ID:")} <code>{row.scan_id}</code></small>}
   {row.error&&<p className={styles.danger}>{error(row.error)}</p>}
   {row.state==="retry"&&!!row.retry_at&&<small>{t("Nächster Versuch in","Next attempt in")} {duration(row.retry_at-now)}</small>}
  </article>):<div className={styles.empty}>{t("Keine zusätzlichen Kanalquellen. Nicknames wird automatisch abgeglichen.","No additional channel sources. Nicknames syncs automatically.")}</div>}
  <p className={styles.hint}>{t("Pause stoppt das Lesen der Historie. Neue Nachrichten werden bei aktivem Modul weiterhin erfasst. Nach einem Neustart wird an der gespeicherten Position fortgesetzt.","Pause stops history scanning. New messages are still ingested while the module is enabled. After a restart, scanning resumes from the saved position.")}</p>
 </div>;
}

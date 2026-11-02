"use client";
import { useEffect, useRef, useState } from "react";
import { FlaskConical, Plus, RefreshCw, ShieldCheck, X } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { BetaServers } from "@/lib/case-menu";
import styles from "./claudex.module.css";
import beta from "./case-menu.module.css";

export function ServerBetaAdmin() {
  const {language} = useLanguage();
  const t = (de:string,en:string) => language === "de" ? de : en;
  const [data,setData] = useState<BetaServers | null>(null);
  const [id,setId] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [revision,setRevision] = useState(0);
  const running = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    api.betaServers(controller.signal).then(value=>{if(!cancelled){setData(value);setError("");}}).catch(err=>{
      if(!cancelled)setError(err.status===404 ? t("Aktualisiere zuerst die Startdatei des Hauptbots; die Beta-API fehlt noch.","Update the main bot starter first; the Beta API is missing.") : err.message);
    });
    return ()=>{cancelled=true;controller.abort();};
  // The language only affects an error fallback; changing it reloads the data.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[revision,language]);
  const change = async (guildId:string,approved:boolean) => {
    if(running.current)return;
    running.current=true;setBusy(true);setError("");
    try {setData(await api.approveBetaServer(guildId,approved));if(approved)setId("");}
    catch(err:unknown){setError(err instanceof Error ? err.message : t("Änderung fehlgeschlagen.","Change failed."));}
    finally {running.current=false;setBusy(false);}
  };
  return <section className={styles.page} data-no-translate="true" aria-busy={busy}>
    <header className={styles.intro}><div><div className={styles.eyebrow}>CLOUDTIX · EARLY ACCESS</div><h1>Beta</h1><p>{t("Neue Funktionen. Ausgewählte Server. Gemeinsam weiterentwickeln.","New features. Selected servers. Built together.")}</p></div><span className={styles.badge}><FlaskConical size={14}/> {t("Geschlossene Server-Beta","Closed server Beta")}</span></header>
    {error&&<div role="alert" className={styles.error}>{error}</div>}
    <div className={styles.grid}><div className={styles.column}>
      <form className={styles.card} onSubmit={e=>{e.preventDefault();void change(id,true);}}>
        <h2><ShieldCheck size={20}/>{t("Server freischalten","Approve a server")}</h2><p className={styles.muted}>{t("Die Freigabe gehört zum Server. Sie vergibt kein Premium und gilt nur zusammen mit aktivem Server-Premium.","Approval belongs to the server. It does not grant Premium and only unlocks features alongside active server Premium.")}</p>
        <label>{t("Discord-Server-ID","Discord server ID")}<input value={id} onChange={e=>setId(e.target.value.trim())} placeholder="123456789012345678" inputMode="numeric" maxLength={20}/></label>
        <div className={styles.actions}><button className={styles.button} disabled={busy||!(/^[1-9][0-9]{16,19}$/.test(id)&&BigInt(id)<=BigInt("9223372036854775807"))}><Plus size={16}/>{t("Zur Beta hinzufügen","Add to Beta")}</button><button type="button" className={styles.secondary} disabled={busy} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={15}/>{t("Aktualisieren","Refresh")}</button></div>
      </form>
      <section className={styles.card}><div className={styles.row}><h2>{t("Freigeschaltete Server","Approved servers")}</h2><span className={styles.badge}>{data?.servers.length??"—"}</span></div>
        {!data&&!error&&<p role="status">{t("Server werden geladen …","Loading servers …")}</p>}
        {data?.servers.length===0&&<p className={styles.muted}>{t("Noch keine Server freigeschaltet.","No servers approved yet.")}</p>}
        {data?.servers.map(server=><article className={beta.server} key={server.guild_id}><div><strong>{server.name||t("Server noch nicht verbunden","Server not connected yet")}</strong><code>{server.guild_id}</code><small>{server.premium?t("Premium aktiv · Beta freigeschaltet","Premium active · Beta unlocked"):t("Freigabe gespeichert · wartet auf Server-Premium","Approval saved · awaiting server Premium")}</small></div><button type="button" className={styles.secondary} disabled={busy} onClick={()=>{if(window.confirm(t("Beta-Freigabe für diesen Server entziehen?","Revoke Beta approval for this server?")))void change(server.guild_id,false);}} aria-label={t("Beta-Freigabe entziehen","Revoke Beta approval")}><X size={15}/></button></article>)}
      </section>
    </div><aside className={styles.column}><section className={`${styles.card} ${beta.feature}`}><FlaskConical size={29}/><span className={styles.eyebrow}>BETA 01 · NOTRUF HAMBURG</span><h2>{t("Case-Menü","Case menu")}</h2><p className={styles.muted}>{t("Kicks und Bans aus Spiel-Logs. Automatisch verknüpft, vom Moderator vervollständigt.","Kicks and bans from game logs. Linked automatically, completed by the moderator.")}</p><ol className={beta.steps}><li>{t("Aktives Server-Premium","Active server Premium")}</li><li>{t("Offizielle Beta-Freigabe","Official Beta approval")}</li><li>{t("RP-Assistent mit Logquelle","RP assistant with a log source")}</li></ol></section><section className={styles.card}><span className={styles.badge}>Coming soon</span><h2 style={{marginTop:16}}>{t("Für die Beta bewerben","Apply for Beta")}</h2><p className={styles.muted}>{t("Bewerbungen öffnen später. Aktuell werden Server hier manuell freigeschaltet.","Applications open later. For now, servers are approved manually here.")}</p></section></aside></div>
  </section>;
}

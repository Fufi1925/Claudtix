"use client";
import {Link2,Radio,ShieldCheck} from "lucide-react";
import {useLanguage} from "@/lib/i18n/LanguageContext";
import type {RPOverview} from "@/lib/rp-assistant";
import styles from "./rp-assistant-panel.module.css";

export function RPIdentitySource({data}:{data:RPOverview}){
 const {language}=useLanguage(),de=language==="de",t=(g:string,e:string)=>de?g:e;
 const source=data.automatic_sources?.find(row=>row.key==="nicknames");
 const active=Boolean(source?.active),synced=source?.state==="synced";
 const checked=source?.checked_at?new Intl.DateTimeFormat(de?"de-DE":"en-GB",{dateStyle:"short",timeStyle:"short"}).format(source.checked_at*1000):t("Noch nicht abgeglichen","Not synced yet");
 return <article className={styles.source} data-rp-identity-source="nicknames">
  <div className={styles.toolbar}><strong><Link2 size={17} className="inline"/> {t("Nicknames · automatische Quelle","Nicknames · automatic source")}</strong><span className={styles.tag}>{active?(synced?t("Live verbunden","Connected live"):t("Abgleich folgt","Sync pending")):t("Bereit beim Aktivieren","Ready on activation")}</span></div>
  <p><ShieldCheck size={15} className="inline"/> {t("Vertraute Zuordnungsquelle: bestätigte Ingame-Namen aus deinem Nicknames-Panel werden automatisch übernommen. Keine zusätzliche Kanalquelle nötig.","Trusted association source: confirmed in-game names from your Nicknames panel are included automatically. No additional source channel needed.")}</p>
  <div className={styles.row}><span className={styles.tag}>{source?.count??0} {t("Zuordnungen","associations")}</span><span className={styles.hint}><Radio size={12} className="inline"/> {t("Abgleich:","Last sync:")} {checked}</span></div>
  {!!source?.conflicts&&<p className={styles.danger}>{source.conflicts} {t("widersprüchliche Zuordnungen prüfen. Manuelle Korrekturen behalten Vorrang.","conflicting associations need review. Manual corrections take precedence.")}</p>}
  <p className={styles.hint}>{t("Eigenangaben sind kein Besitznachweis. Neue Bestätigungen und Änderungen werden laufend gelesen; im RP-Assistenten entfernte Profile bleiben ausgeschlossen.","Self-reports do not prove ownership. New confirmations and changes are read live; profiles removed from the RP assistant remain excluded.")}</p>
 </article>;
}

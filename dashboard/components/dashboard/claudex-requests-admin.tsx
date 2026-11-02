"use client";
import { useEffect, useRef, useState } from "react";
import { BrainCircuit, Check, RefreshCw, X } from "lucide-react";
import { api } from "@/lib/api";
import type { CreditRequest } from "@/lib/claudex";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { ClaudexDiagnosticsAdmin } from "./claudex-diagnostics-admin";
import styles from "./claudex.module.css";

export function ClaudexRequestsAdmin() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const [requests, setRequests] = useState<CreditRequest[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const alive = useRef(true);
  const writing = useRef(false);
  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    api.claudexRequests().then(data => {if(!cancelled){setRequests(data.requests);setError("");}}).catch(err => {if(!cancelled)setError(err instanceof Error ? err.message : "Request failed.");});
    return () => {cancelled = true;alive.current = false;};
  }, [revision]);
  async function decide(id: string, approve: boolean, amount: number, note: string) {
    if (writing.current) return;
    writing.current = true;setBusy(true);setError("");
    try { const result = await api.decideClaudex(id,approve,amount,note);if(alive.current)setRequests(result.requests); }
    catch(err){if(alive.current)setError(err instanceof Error ? err.message : "Request failed.");}
    finally{writing.current=false;if(alive.current)setBusy(false);}
  }
  const pending = requests?.filter(item => item.status === "pending") || [];
  return <section className={styles.page}><header className={styles.intro}><div><div className={styles.eyebrow}>CLAUDEX · {t("VERWALTUNG", "ADMIN")}</div><h1>{t("Claudex KI", "Claudex KI")}</h1><p>{t("Teste den KI-Zugang, prüfe Fehler und verwalte zusätzliche Credits.", "Test AI access, inspect errors and manage extra credits.")}</p></div><button className={styles.secondary} disabled={busy} onClick={() => setRevision(v=>v+1)}><RefreshCw size={16}/>{t("Aktualisieren", "Refresh")}</button></header>{error && <div role="alert" className={styles.error}>{error}</div>}
    <ClaudexDiagnosticsAdmin/>
    <div className={styles.grid}><div className={styles.list}>
      {requests === null && !error && <p className={styles.loading}>{t("Anfragen werden geladen …", "Loading requests …")}</p>}
      {requests && !pending.length && <div className={styles.empty}>{t("Keine offenen Anfragen. Alles auf dem neuesten Stand.", "No pending requests. You’re all caught up.")}</div>}
      {pending.map(item => <CreditReview key={item.id} item={item} busy={busy} decide={decide}/>)}
      {!!requests?.some(item=>item.status!=="pending") && <section className={styles.card}><h2>{t("Entschiedene Anfragen", "Reviewed requests")}</h2>{requests.filter(item=>item.status!=="pending").map(item=><div className={styles.request} key={item.id}><div className={styles.row}><strong>{item.guild_name}</strong><span>{item.status==="approved" ? t("Genehmigt", "Approved") : t("Abgelehnt", "Declined")}</span></div><small>{item.guild_id} · {item.granted.toLocaleString()} Credits · {item.grant_month}</small>{item.note && <p>{item.note}</p>}</div>)}</section>}
    </div><aside className={`${styles.card} ${styles.sidebar}`}><BrainCircuit size={24}/><div className={styles.rule}/><div className={styles.eyebrow}>{t("Offene Anfragen", "Pending requests")}</div><strong style={{fontSize:48}}>{pending.length}</strong><p className={styles.muted} style={{marginTop:18}}>{t("Basis: 400 Antworten pro Tag und 12.000 pro Monat. Eine Freigabe erhöht das Monatskontingent und die Tagesgrenze um denselben Betrag. Zusatzcredits verfallen zum nächsten UTC-Monat. Jede Anfrage kann nur einmal entschieden werden.", "Base: 400 answers per day and 12,000 per month. A grant increases the monthly allowance and daily limit by the same amount. Bonus credits expire next UTC month. Each request can be decided only once.")}</p></aside></div>
  </section>;
}

function CreditReview({item,busy,decide}:{item:CreditRequest;busy:boolean;decide:(id:string,approve:boolean,amount:number,note:string)=>Promise<void>}) {
  const {language}=useLanguage();const t=(de:string,en:string)=>language==="de"?de:en;
  const [amount,setAmount]=useState(item.requested),[note,setNote]=useState("");
  return <article className={styles.card}><div className={styles.row}><h2>{item.guild_name}</h2><span className={styles.badge}>{item.requested.toLocaleString()} Credits</span></div><div className={styles.muted}>{item.guild_id} · {item.requester} · {new Date(item.created_at*1000).toLocaleDateString(language==="de"?"de-DE":"en-GB",{timeZone:"UTC"})}</div><div className={styles.request}><strong>{t("Warum mehr Credits?", "Why more credits?")}</strong><p>{item.reason}</p><strong>{t("Feedback zum System", "Feedback on the system")}</strong><p>{item.feedback}</p></div><form onSubmit={e=>{e.preventDefault();void decide(item.id,true,amount,note);}}><div className={styles.pair}><label>{t("Credits vergeben", "Credits to grant")}<input aria-label={t("Credits vergeben", "Credits to grant")} type="number" min={1} max={100000} required value={amount} disabled={busy} onChange={e=>setAmount(Number(e.target.value))}/></label><label>{t("Nachricht an den Server", "Note to the server")}<input maxLength={1000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label></div><div className={styles.actions}><button className={styles.button} disabled={busy}><Check size={15}/>{t("Genehmigen", "Approve")}</button><button type="button" className={styles.secondary} disabled={busy} onClick={()=>void decide(item.id,false,0,note)}><X size={15}/>{t("Ablehnen", "Decline")}</button></div></form></article>;
}

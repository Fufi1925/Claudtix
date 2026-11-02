"use client";
import { useEffect, useRef, useState } from "react";
import { Activity, Check, Play, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import type { ClaudexDiagnostic, ClaudexDiagnostics } from "@/lib/claudex";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./claudex.module.css";

export function ClaudexDiagnosticsAdmin() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const [data, setData] = useState<ClaudexDiagnostics | null>(null);
  const [result, setResult] = useState<ClaudexDiagnostic | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const alive = useRef(true);
  const running = useRef(false);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    alive.current = true;
    generation.current++; running.current = false; setBusy(false); setResult(null);
    let cancelled = false;
    const read = new AbortController();
    setError("");
    api.claudexDiagnostics(language, read.signal).then(value => { if (!cancelled) setData(value); }).catch(err => {
      if (!cancelled) setError(apiError(err, language));
    });
    return () => { cancelled = true; alive.current = false; read.abort(); controller.current?.abort(); };
  }, [language, refresh]);
  async function test() {
    if (running.current) return;
    const current = generation.current;
    running.current = true; setBusy(true); setError(""); setResult(null);
    controller.current = new AbortController();
    try {
      const value = await api.testClaudex(language, controller.current.signal);
      if (!alive.current || current !== generation.current) return;
      setResult(value);
      const snapshot = await api.claudexDiagnostics(language, controller.current.signal);
      if (alive.current && current === generation.current) setData(snapshot);
    } catch (err) { if (alive.current && current === generation.current) setError(apiError(err, language)); }
    finally { if (current === generation.current) { running.current = false; if (alive.current) setBusy(false); } }
  }
  return <section className={styles.card} style={{marginBottom:24}} aria-labelledby="claudex-test-title" data-no-translate>
    <div className={styles.row}><h2 id="claudex-test-title"><Activity size={20}/>{t("KI-Chat testen", "Test AI chat")}</h2><span className={styles.badge}>{data ? data.configured ? t("Ticket-KI-Zugang gefunden", "Ticket AI credential found") : t("Ticket-KI-Zugang prüfen", "Check Ticket AI credential") : t("Wird geprüft …", "Checking …")}</span></div>
    <p className={styles.muted}>{t("Sendet eine kurze Testfrage über denselben Schlüssel, dieselben Modelle und dieselben Schutzregeln wie Claudex. Es werden keine Discord-Nachrichten gesendet und keine Server-Credits verbraucht. Der Test prüft den KI-Zugang; Premium, Kanalrechte und Gesprächskonfiguration werden im jeweiligen Server eingerichtet.", "Sends a short test prompt using the same credential, models and safety rules as Claudex. It sends no Discord messages and uses no server credits. This checks AI access; Premium, channel permissions and conversation settings are configured on each server.")}</p>
    <div className={styles.actions}><button type="button" className={styles.button} disabled={busy} onClick={() => void test()}><Play size={15}/>{busy ? t("KI wird getestet …", "Testing AI …") : t("KI testen", "Test AI")}</button><button type="button" className={styles.secondary} disabled={busy} onClick={() => setRefresh(value => value + 1)}><RefreshCw size={15}/>{t("Fehlerverlauf aktualisieren", "Refresh error history")}</button></div>
    {error && <div className={styles.error} role="alert" style={{marginTop:20}}>{error}</div>}
    {result && <div className={result.ok ? styles.success : styles.warning} role={result.ok ? "status" : "alert"} style={{marginTop:20}}>
      <strong>{result.ok && <Check size={15} style={{display:"inline",marginRight:8}}/>}{result.message}</strong>
      <div><code>{result.code}</code>{result.http_status != null && <> · HTTP {result.http_status}</>}{result.duration_ms != null && <> · {result.duration_ms} ms</>}</div>
      {result.action && <p style={{margin:"10px 0 0"}}>{result.action}</p>}
      {result.retry_after != null && <p style={{margin:"10px 0 0"}}>{t("Erneut versuchen in", "Retry in")} {result.retry_after} {t("Sekunden", "seconds")}.</p>}
      {result.reference && <div>{t("Fehlerreferenz", "Error reference")}: <code>{result.reference}</code></div>}
      {result.answer && <p style={{margin:"12px 0 0",whiteSpace:"pre-wrap"}}>{result.answer}</p>}
    </div>}
    <div className={styles.rule}/><h3>{t("Letzte KI-Fehler aus Discord und Tests", "Recent AI errors from Discord and tests")}</h3>
    <p className={styles.muted}>{t("Maximal zehn aktuelle Einträge. Gespeichert werden nur Fehlercode, HTTP-Status, Zeit und Server-ID — keine Nachrichten oder Secrets.", "Up to ten recent entries. Only error code, HTTP status, time and server ID are stored — no messages or secrets.")}</p>
    {data?.recent.length === 0 && <p className={styles.muted}>{t("Noch keine Fehler protokolliert.", "No errors recorded yet.")}</p>}
    {data?.recent.map(item => <article key={item.reference} className={styles.request}><div className={styles.row}><strong>{item.message}</strong><code>{item.code}</code></div><div className={styles.muted}>{item.guild_id ? `${t("Server", "Server")}: ${item.guild_id}` : t("Admin-Test", "Admin test")}{item.http_status != null && ` · HTTP ${item.http_status}`}{item.retry_after != null && ` · Retry-after: ${item.retry_after}s`}{item.checked_at && ` · ${new Date(item.checked_at * 1000).toLocaleString(language === "de" ? "de-DE" : "en-GB", {timeZone:"UTC"})} UTC`}</div><p>{item.action}</p><small>{t("Referenz", "Reference")}: {item.reference}</small></article>)}
  </section>;
}

function apiError(error: unknown, language: string) {
  const status = error && typeof error === "object" && "status" in error ? error.status : null;
  if (status === 404) return language === "de" ? "Die KI-Testfunktion fehlt im laufenden Hauptbot. Aktualisiere den Hauptbot mit der neuesten Startdatei und starte ihn neu." : "The running main bot does not have the AI test endpoint. Update it with the latest starter and restart.";
  return error instanceof Error ? error.message : language === "de" ? "Die Verbindung zum Hauptbot ist fehlgeschlagen." : "Could not connect to the main bot.";
}

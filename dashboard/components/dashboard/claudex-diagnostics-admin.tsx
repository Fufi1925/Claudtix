"use client";

/** Prüft den KI-Zugang von Claudex und zeigt die letzten Fehler. Beide Anfragen lassen sich abbrechen. */

import React, { useEffect, useRef, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import type { ClaudexDiagnostic, ClaudexDiagnostics } from "@/lib/claudex";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { dateTime } from "@/lib/admin-format";
import { Button, Empty, IconButton, Notice, Row, Rows, Section, Skeleton, Status } from "./admin-ui";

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
    api.claudexDiagnostics(language, read.signal).then((value) => { if (!cancelled) setData(value); }).catch((err) => { if (!cancelled) setError(apiError(err, language)); });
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
  const recent = data?.recent || [];
  return <div className="adm-stack" data-no-translate>
    <Section title={t("KI-Zugang", "AI access")} hint={t("Der Test stellt eine kurze Frage über denselben Zugang wie Claudex. Er sendet nichts auf Discord und verbraucht keine Credits.", "The test asks a short question using the same access as Claudex. It sends nothing on Discord and uses no credits.")}
      actions={<Button icon={Play} busy={busy} onClick={() => void test()}>{busy ? t("Test läuft …", "Testing …") : t("KI testen", "Test AI")}</Button>}>
      <Status tone={!data ? "idle" : data.configured ? "ok" : "bad"}>{!data ? t("Wird geprüft …", "Checking …") : data.configured ? t("Zugang eingerichtet", "Access configured") : t("Kein Zugang gefunden. Prüfe den Schlüssel der Ticket-KI.", "No access found. Check the Ticket AI key.")}</Status>
      {error && <div style={{ marginTop: 14 }}><Notice tone="bad" title={t("Das hat nicht geklappt.", "That did not work.")}>{error}</Notice></div>}
      {result && <div style={{ marginTop: 14 }} role="status"><Notice tone={result.ok ? "ok" : "bad"} title={result.message}>
        {result.answer && <p className="adm-prose">{result.answer}</p>}
        {result.action && <p>{result.action}</p>}
        <p className="adm-small adm-muted">{[result.code, result.http_status != null && `HTTP ${result.http_status}`, result.duration_ms != null && `${result.duration_ms} ms`, result.retry_after != null && `${t("Erneut in", "Retry in")} ${result.retry_after} s`, result.reference && `${t("Referenz", "Reference")} ${result.reference}`].filter(Boolean).join(" · ")}</p>
      </Notice></div>}
    </Section>
    <Section title={t("Letzte KI-Fehler", "Recent AI errors")} flush hint={t("Gespeichert werden nur Fehlercode, Zeit und Server-ID, keine Nachrichten.", "Only error code, time and server ID are stored, no messages.")}
      actions={<IconButton icon={RefreshCw} label={t("Aktualisieren", "Refresh")} disabled={busy} onClick={() => setRefresh((value) => value + 1)} />}>
      {!data ? !error && <Skeleton rows={2} /> : !recent.length ? <Empty title={t("Keine Fehler protokolliert", "No errors recorded")} /> : <Rows>{recent.map((item) => (
        <Row key={item.reference} title={item.message} meta={<>{item.action}<br />{item.guild_id ? `Server ${item.guild_id}` : t("Admin-Test", "Admin test")}{item.checked_at ? ` · ${dateTime(item.checked_at)}` : ""} · {item.reference}</>}
          trailing={<code className="adm-code">{item.code}{item.http_status != null && ` · ${item.http_status}`}</code>} />
      ))}</Rows>}
    </Section>
  </div>;
}

function apiError(error: unknown, language: string) {
  const status = error && typeof error === "object" && "status" in error ? error.status : null;
  if (status === 404) return language === "de" ? "Der laufende Hauptbot kennt diesen Test noch nicht. Aktualisiere ihn mit der neuesten Startdatei und starte ihn neu." : "The running main bot does not support this test yet. Update it with the latest starter and restart.";
  return error instanceof Error ? error.message : language === "de" ? "Die Verbindung zum Hauptbot ist fehlgeschlagen." : "Could not connect to the main bot.";
}

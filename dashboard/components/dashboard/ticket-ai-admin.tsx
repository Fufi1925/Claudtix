"use client";

/** Ticket-KI: Zugang prüfen und sehen, welche Premium-Server sie nutzen können. */

import React, { useCallback, useState } from "react";
import { Play } from "lucide-react";
import { api } from "@/lib/api";
import { number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Avatar, Button, CopyId, DataTable, Empty, errorText, Field, Figures, Loaded, Notice, SearchField, Section, Segmented, Split, Stack, Status, TextArea, Toolbar, useResource } from "./admin-ui";

type Guild = { guild_id: string; name: string; icon: string | null; members: number; premium: boolean; enabled: boolean };

export function TicketAiAdmin() {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => locale === "en-GB" ? en : de;
  const load = useCallback(async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Zeitüberschreitung beim Laden der Serverliste.")), 12000); });
      const result = await Promise.race([api.getTicketAiAccess(), timeout]);
      return { guilds: (result.guilds || []) as Guild[], keyReady: Boolean(result.api_key_configured) };
    } finally { clearTimeout(timer); }
  }, []);
  const resource = useResource(load);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"enabled" | "all">("enabled");
  return (
    <Stack>
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <Loaded resource={resource} figures={3} rows={6}>{({ guilds, keyReady }) => {
        const needle = search.trim().toLowerCase(), enabled = guilds.filter((guild) => guild.enabled);
        const visible = (filter === "enabled" ? enabled : guilds).filter((guild) => !needle || `${guild.name} ${guild.guild_id}`.toLowerCase().includes(needle));
        return <>
          <Figures items={[
            { label: "Mit Ticket-KI", value: number(enabled.length), note: <>von {number(guilds.length)} Servern</> },
            { label: "Groq-Schlüssel", value: keyReady ? "Eingerichtet" : "Fehlt", tone: keyReady ? undefined : "bad", note: keyReady ? undefined : "Die KI antwortet nicht" },
          ]} />
          <Split ratio="main">
            <Section title="Server" surface={false} hint={t("Premium-Server erhalten die Ticket-KI automatisch. Wissen und Kategorien richten die Server selbst ein.", "Premium servers get Ticket AI automatically. Servers set up knowledge and categories themselves.")}>
              <Toolbar><SearchField value={search} onChange={setSearch} placeholder="Name oder ID" /><Segmented label="Auswahl" value={filter} onChange={setFilter} options={[{ value: "enabled", label: "Mit KI" }, { value: "all", label: "Alle" }]} /></Toolbar>
              <div className="adm-surface" data-flush>{!visible.length ? <Empty title="Kein Server gefunden" /> : <DataTable label="Server" rows={visible} rowKey={(guild) => guild.guild_id} initialSort={{ id: "members", down: true }} columns={[
                { id: "name", label: "Server", cell: (guild) => <span className="adm-person"><Avatar square src={guild.icon} name={guild.name} size={32} /><span><b data-no-translate>{guild.name}</b><CopyId value={guild.guild_id} /></span></span>, sort: (guild) => guild.name },
                { id: "members", label: "Mitglieder", align: "end", cell: (guild) => number(guild.members), sort: (guild) => guild.members },
                { id: "state", label: "Ticket-KI", align: "end", cell: (guild) => <Status tone={guild.enabled ? "ok" : "idle"}>{guild.enabled ? "Verfügbar" : guild.premium ? "Nicht verfügbar" : "Ohne Premium"}</Status>, sort: (guild) => Number(guild.enabled) },
              ]} />}</div>
            </Section>
            <AiTest ready={keyReady} />
          </Split>
        </>;
      }}</Loaded>
    </Stack>
  );
}

function AiTest({ ready }: { ready: boolean }) {
  const [question, setQuestion] = useState("Wie viel ist 17 × 6?");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const run = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setResult(null); setError("");
    try { setResult(await api.testTicketAi(question.trim())); }
    catch (failure) { setError(errorText(failure, "Der KI-Test ist fehlgeschlagen.")); }
    finally { setBusy(false); }
  };
  return (
    <Section title="Groq-KI direkt testen" hint="Ohne Wissenssuche, ohne Discord.">
      <form className="adm-form" onSubmit={(event) => void run(event)}>
        <Field label="Frage"><TextArea rows={2} maxLength={1000} value={question} onChange={(event) => setQuestion(event.target.value)} /></Field>
        <div className="adm-form-end"><Button type="submit" icon={Play} busy={busy} disabled={!ready || !question.trim()}>{busy ? "Test läuft …" : "KI testen"}</Button></div>
        <div aria-live="polite">
          {result && <Notice tone="ok" title={`Antwort nach ${number(result.duration_ms)} ms`}><p className="adm-prose" data-no-translate>{result.answer}</p><p className="adm-small adm-muted" data-no-translate>{(result.models || []).join(" → ")}</p></Notice>}
          {error && <Notice tone="bad" title="KI-Test fehlgeschlagen"><p className="adm-prose adm-code">{error}</p></Notice>}
        </div>
      </form>
    </Section>
  );
}

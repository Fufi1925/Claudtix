"use client";

/** Bots, die CloudTIX von allen Servern fernhält. */

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { dateTime, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { startVisiblePolling } from "@/lib/visible-polling";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Button, CopyId, Empty, Field, IconButton, Input, Loaded, Notice, Row, Rows, Section, Split, Stack, Status, useAction, useResource, type Tone } from "./admin-ui";

type Entry = { bot_id: string; name: string; reason: string; added_at: number; cleanup?: { status: string; channels: number; deleted: number; errors: number } };
type Event = { id: number; bot_id: string; guild_id: string; kind: string; detail: string; created_at: number };
type Data = { bots: Entry[]; events: Event[]; active?: boolean };
const STATUS: Record<string, [string, Tone]> = {
  running: ["Bereinigung läuft", "info"], completed: ["Bereinigt", "ok"], partial: ["Teilweise bereinigt", "warn"], cancelled: ["Bereinigung gestoppt", "idle"], failed: ["Bereinigung fehlgeschlagen", "bad"],
  banned: ["Bot gebannt", "ok"], ban_failed: ["Bann fehlgeschlagen", "bad"], message_deleted: ["Nachricht gelöscht", "ok"], delete_failed: ["Löschen fehlgeschlagen", "bad"],
};

export function BotBanPanel() {
  useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const load = useCallback(() => api.botBans() as Promise<Data>, []);
  const resource = useResource(load);
  const { reload, setData } = resource;
  const { busy, run } = useAction();
  const [botId, setBotId] = useState("");
  const [reason, setReason] = useState("");
  const running = resource.data?.bots?.some((entry) => !entry.cleanup || entry.cleanup.status === "running") ?? false;
  // Nur während einer Bereinigung ändert sich hier etwas von selbst.
  useEffect(() => running ? startVisiblePolling(async () => { if (!await reload()) throw new Error("unavailable"); }, 10000) : undefined, [running, reload]);
  const act = async (key: string, task: () => Promise<any>, text: string) => {
    const ok = await run(key, async () => { const data = await task(); setData((old) => ({ active: old?.active, ...data })); }, text);
    if (ok) await reload();
    return ok;
  };
  const valid = /^\d{17,20}$/.test(botId);
  return (
    <Loaded resource={resource} rows={5}>{(data) => <Stack>
      {data.active === false && <Notice tone="warn" title="Der Schutz ist gerade nicht geladen.">Neue Sperren sind erst möglich, wenn das Modul wieder läuft.</Notice>}
      <Split ratio="main">
        <Stack>
          <Section title="Gesperrte Bots" flush>
            {!data.bots?.length ? <Empty title="Kein Bot gesperrt" /> : <Rows label="Gesperrte Bots">{data.bots.map((entry) => {
              const [label, tone] = entry.cleanup ? STATUS[entry.cleanup.status] || [entry.cleanup.status, "idle" as Tone] : ["Wird vorbereitet", "info" as Tone];
              return <Row key={entry.bot_id} title={<span data-no-translate>{entry.name}</span>} meta={<><CopyId value={entry.bot_id} />{entry.reason && <><br /><span data-no-translate>{entry.reason}</span></>}
                {entry.cleanup && <><br />{number(entry.cleanup.deleted)} Nachrichten gelöscht, {number(entry.cleanup.channels)} Kanäle geprüft{entry.cleanup.errors > 0 && <>, {number(entry.cleanup.errors)} nicht erreichbar</>}</>}</>}
                trailing={<><Status tone={tone}>{label}</Status>
                  <IconButton icon={RefreshCw} label="Erneut bereinigen" busy={busy === `clean-${entry.bot_id}`} disabled={Boolean(busy) || entry.cleanup?.status === "running"} onClick={() => void act(`clean-${entry.bot_id}`, () => api.cleanupBotBan(entry.bot_id), "Bereinigung gestartet.")} />
                  <IconButton icon={Trash2} tone="danger" label="Sperre aufheben" busy={busy === entry.bot_id} disabled={Boolean(busy)} onClick={async () => {
                    if (await confirm({ title: "Sperre aufheben?", message: `${entry.name} wird nicht mehr automatisch gebannt. Bestehende Bans auf den Servern bleiben, gelöschte Nachrichten kommen nicht zurück.`, confirmLabel: "Sperre aufheben", destructive: true }))
                      await act(entry.bot_id, () => api.removeBlockedBot(entry.bot_id), "Sperre aufgehoben.");
                  }} /></>} />;
            })}</Rows>}
          </Section>
          <Section title="Letzte Aktionen" flush>
            {!data.events?.length ? <Empty title="Noch keine Aktion" /> : <div className="adm-scroll"><Rows label="Letzte Aktionen">{data.events.map((entry) => {
              const [label, tone] = STATUS[entry.kind] || [entry.kind, "idle" as Tone];
              return <Row key={entry.id} title={<Status tone={tone}>{label}</Status>} meta={<>{entry.detail}<br />Bot <span data-no-translate>{entry.bot_id}</span> · Server <span data-no-translate>{entry.guild_id || "—"}</span></>} trailing={dateTime(entry.created_at)} />;
            })}</Rows></div>}
          </Section>
        </Stack>
        <Section title="Bot sperren" hint="Der Bot wird auf allen CloudTIX-Servern gebannt und seine erreichbaren Nachrichten werden gelöscht.">
          <form className="adm-form" onSubmit={async (event) => {
            event.preventDefault();
            if (!await confirm({ title: "Bot auf allen Servern sperren?", message: `Bot-ID ${botId}\n\nBann und Bereinigung beginnen sofort auf jedem Server mit CloudTIX.`, confirmLabel: "Sperren und bereinigen", destructive: true })) return;
            if (await act("add", () => api.addBlockedBot(botId, reason.trim()), "Bot gesperrt. Die Bereinigung läuft.")) { setBotId(""); setReason(""); }
          }}>
            <Field label="Bot-ID" error={botId && !valid && "Eine Bot-ID hat 17 bis 20 Ziffern."}><Input inputMode="numeric" autoComplete="off" value={botId} maxLength={20} onChange={(event) => setBotId(event.target.value.replace(/\D/g, ""))} /></Field>
            <Field label="Grund" optional><Input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /></Field>
            <div className="adm-form-end"><Button type="submit" tone="danger" busy={busy === "add"} disabled={!valid || Boolean(busy) || data.active === false}>Sperren und bereinigen</Button></div>
          </form>
          <details style={{ marginTop: 12 }}><summary>Voraussetzungen und Grenzen</summary><ul className="adm-bullets"><li>CloudTIX braucht „Mitglieder bannen“, „Nachrichten verwalten“ und „Nachrichtenverlauf anzeigen“. Seine Rolle muss über dem gesperrten Bot stehen.</li><li>Private App-Antworten kann CloudTIX weder sehen noch verhindern.</li><li>Discord kann eine Nachricht kurz anzeigen, bevor sie gelöscht wird.</li></ul></details>
        </Section>
      </Split>
    </Stack>}</Loaded>
  );
}

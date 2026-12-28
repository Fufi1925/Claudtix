"use client";

/** System: der Schalter für die Wartung, der Hinweis im Dashboard, die Dienste. */

import React from "react";
import type { AdminConfig, AdminStats } from "@/types/api";
import { Field, LoadError, Notice, Button, Row, Rows, Section, Setting, Skeleton, Split, Stack, Status, TextArea, Toggle } from "./admin-ui";

export function SystemPanel({ stats, config, error, busy, saving, onRetry, onToggleMaintenance, notification, setNotification }: {
  stats: AdminStats | null; config: AdminConfig | null; error: boolean; busy: boolean; saving: boolean; onRetry: () => void;
  onToggleMaintenance: () => void; notification: string; setNotification: (value: string) => void;
}) {
  if (!config && !stats) return error ? <LoadError busy={busy} onRetry={onRetry} /> : <Skeleton rows={4} />;
  return (
    <Stack>
      {error && <Notice tone="warn" title="Ein Teil der Angaben ist gerade nicht erreichbar." actions={<Button busy={busy} onClick={onRetry}>Erneut versuchen</Button>} />}
      {config && <Section flush>
        <Setting title="Wartungsmodus" hint={config.maintenance_mode ? "Bot-Befehle reagieren gerade nur für Bot-Inhaber. Einstellungen werden weiter gespeichert." : "Der Bot arbeitet normal."}>
          <Status tone={config.maintenance_mode ? "warn" : "ok"}>{config.maintenance_mode ? "Wartung läuft" : "Normalbetrieb"}</Status>
          <Toggle label="Wartungsmodus" checked={config.maintenance_mode} busy={saving} onChange={onToggleMaintenance} />
        </Setting>
      </Section>}
      <Split ratio="main">
        <Section title="Hinweis im Dashboard" hint="Erscheint bei allen angemeldeten Nutzern unter der Glocke. Discord-Nachrichten verschickt der Rundruf.">
          <Field label="Text" hint="Leer lassen, um den Hinweis zu entfernen."><TextArea rows={5} value={notification} disabled={!config} onChange={(event) => setNotification(event.target.value)} /></Field>
        </Section>
        <Section title="Dienste" hint="Aktualisiert sich alle 30 Sekunden." flush>
          {!stats ? <Skeleton rows={4} /> : <Rows label="Dienste">{stats.nodes.map((node) => (
            <Row key={node.name} title={node.name} meta={<>Auslastung: {node.load}</>} trailing={<Status tone={node.status === "Healthy" ? "ok" : "warn"}>{({ Healthy: "In Ordnung", Warning: "Auffällig", Booting: "Startet" } as Record<string, string>)[node.status] || node.status}</Status>} />
          ))}</Rows>}
        </Section>
      </Split>
    </Stack>
  );
}

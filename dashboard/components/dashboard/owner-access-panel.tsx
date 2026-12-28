"use client";

/** Wer uneingeschränkten Zugriff hat. Festgelegt wird das nur in der Installation, nie im Dashboard. */

import React, { useCallback } from "react";
import { api } from "@/lib/api";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Avatar, CopyId, Empty, Loaded, Notice, Row, Rows, Section, Stack, Status, useResource } from "./admin-ui";

interface OwnerEntry { user_id: string; kind: "owner" | "admin"; source: "env" | "dashboard"; locked: boolean; note: string; username: string | null; avatar: string | null }

export function OwnerAccessPanel({ currentUserId }: { currentUserId?: string }) {
  const load = useCallback(async (): Promise<OwnerEntry[] | "denied"> => {
    try { return (await api.getOwners()).owners || []; }
    catch (error) {
      if (String((error as { rawDetail?: string }).rawDetail || (error as Error).message || "").includes("Only owners")) return "denied";
      throw error;
    }
  }, []);
  const resource = useResource(load);
  return (
    <Loaded resource={resource} rows={4}>{(owners) => owners === "denied"
      ? <Section><Empty title="Nur für Owner">Team-Rollen öffnen diese Liste nicht, auch nicht Co-Owner.</Empty></Section>
      : <Stack>
        <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
        <Notice title="Festgelegt in der Installation">Voller Zugriff kommt aus <code className="adm-code">OWNER_IDS</code> und <code className="adm-code">ADMIN_IDS</code>. Er lässt sich im Dashboard weder vergeben noch entziehen.</Notice>
        {(["owner", "admin"] as const).map((kind) => {
          const list = owners.filter((entry) => entry.kind === kind);
          return list.length > 0 && <Section key={kind} title={kind === "owner" ? "Owner" : "Admins"} flush><Rows label={kind === "owner" ? "Owner" : "Admins"}>{list.map((entry) => (
            <Row key={entry.user_id} lead={<Avatar src={entry.avatar} name={entry.username} size={38} />} title={<><span data-no-translate>{entry.username || "Unbekannter Nutzer"}</span>{entry.user_id === currentUserId && <span className="adm-muted"> · du</span>}</>}
              meta={<><CopyId value={entry.user_id} />{entry.note && <><br /><span data-no-translate>{entry.note}</span></>}</>} trailing={<Status tone="idle">{entry.locked || entry.source === "env" ? "Fest hinterlegt" : "Dashboard"}</Status>} />
          ))}</Rows></Section>;
        })}
        {!owners.length && <Section><Empty title="Keine Einträge" /></Section>}
      </Stack>}</Loaded>
  );
}

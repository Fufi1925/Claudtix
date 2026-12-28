"use client";

/** Wer auf seinen Servern den KI-Tab sieht. Änderungen der KI brauchen immer eine Bestätigung. */

import React, { useCallback, useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { date } from "@/lib/admin-format";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { validDiscordId } from "./admin-member-field";
import { Button, CopyId, Empty, Field, IconButton, Input, Loaded, Row, Rows, Section, Split, Status, useAction, useResource } from "./admin-ui";

type AiUser = { user_id: string; granted_by: string; granted_at: number };

export function DashboardAiAccessAdmin() {
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => {
    const data = await api.getDashboardAiUsers();
    return { users: (data.users || []) as AiUser[], ready: Boolean(data.api_key_configured) };
  }, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [userId, setUserId] = useState("");
  const valid = validDiscordId(userId);
  const revoke = async (id: string) => {
    if (!await confirm({ title: "KI-Zugriff entziehen?", message: `Das Konto ${id} sieht den KI-Tab danach nicht mehr.`, confirmLabel: "Entziehen", destructive: true })) return;
    if (await run(id, () => api.revokeDashboardAiUser(id), "KI-Zugriff entfernt.")) await resource.reload();
  };
  return (
    <Loaded resource={resource} rows={4}>{({ users, ready }) => (
      <Split ratio="main">
        <Section flush title="Freigegebene Konten" hint="Sie sehen den KI-Tab auf allen Servern, die sie verwalten." actions={<Status tone={ready ? "ok" : "warn"}>{ready ? "KI-Schlüssel hinterlegt" : "KI-Schlüssel fehlt"}</Status>}>
          {!users.length ? <Empty title="Noch kein Konto freigegeben" /> : <Rows label="Freigegebene Konten">{users.map((user) => (
            <Row key={user.user_id} title={<CopyId value={user.user_id} />} meta={`Seit ${date(user.granted_at)}`}
              trailing={<IconButton icon={Trash2} tone="danger" label="KI-Zugriff entziehen" busy={busy === user.user_id} disabled={Boolean(busy)} onClick={() => void revoke(user.user_id)} />} />
          ))}</Rows>}
        </Section>
        <Section title="Konto freigeben">
          <form className="adm-form" onSubmit={async (event) => {
            event.preventDefault();
            if (await run("grant", () => api.grantDashboardAiUser(userId.trim()), "Konto freigegeben.")) { setUserId(""); await resource.reload(); }
          }}>
            <Field label="Nutzer-ID" error={userId && !valid && "Eine Nutzer-ID hat 15 bis 22 Ziffern."}><Input inputMode="numeric" autoComplete="off" value={userId} onChange={(event) => setUserId(event.target.value.replace(/\D/g, ""))} /></Field>
            {!ready && <p className="adm-muted">Auf dem Host fehlt GROQ_TICKET_AI_KEY. Die Freigabe wirkt erst, wenn er gesetzt ist.</p>}
            <div className="adm-form-end"><Button type="submit" tone="primary" busy={busy === "grant"} disabled={!valid || Boolean(busy)}>Freigeben</Button></div>
          </form>
        </Section>
      </Split>
    )}</Loaded>
  );
}

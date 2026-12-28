"use client";

/**
 * Server, auf denen außer dem Inhaber auch andere das Design ändern dürfen.
 * Das Nutzer-Dashboard erwähnt diese Liste bewusst nicht.
 */

import React, { useCallback, useState } from "react";
import { Lock } from "lucide-react";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Button, CopyId, DataTable, Empty, Field, Input, Loaded, Section, Select, Stack, useAction, useResource } from "./admin-ui";

interface Entry { guild_id: string; granted_at: number; granted_by: string; note: string }

export function DesignUnlockPanel({ guilds = [] }: { guilds?: Array<{ id: string; name: string }> }) {
  useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => ((await api.designUnlocked()).servers || []) as Entry[], []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [guildId, setGuildId] = useState("");
  const [note, setNote] = useState("");
  const name = (id: string) => guilds.find((guild) => String(guild.id) === id)?.name;
  const open = guilds.filter((guild) => !resource.data?.some((entry) => entry.guild_id === String(guild.id)));
  return (
    <Stack>
      <Section title="Server freischalten" hint="Danach dürfen neben dem Inhaber auch andere Verwalter das Aussehen des Bots ändern. Premium am Konto bleibt nötig.">
        <form className="adm-target" onSubmit={async (event) => {
          event.preventDefault();
          if (await run("add", async () => resource.setData((await api.designUnlock(guildId, note.trim())).servers || []), "Freigeschaltet.")) { setGuildId(""); setNote(""); }
        }}>
          <Field label="Server"><Select literal value={guildId} onChange={setGuildId} placeholder="Server wählen" options={open.map((guild) => ({ value: String(guild.id), label: guild.name }))} /></Field>
          <Field label="Notiz" optional><Input value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} /></Field>
          <div className="adm-form-end" style={{ alignSelf: "end", justifyContent: "flex-start" }}><Button type="submit" tone="primary" busy={busy === "add"} disabled={!guildId || Boolean(busy)}>Freischalten</Button></div>
        </form>
      </Section>
      <Section title="Freigeschaltet" flush>
        <Loaded resource={resource} rows={3}>{(entries) => !entries.length ? <Empty title="Kein Server freigeschaltet">Überall ändert nur der Inhaber das Design.</Empty> : <DataTable label="Freigeschaltete Server" rows={entries} rowKey={(entry) => entry.guild_id} columns={[
          { id: "server", label: "Server", cell: (entry) => <span className="adm-person"><span><b data-no-translate>{name(entry.guild_id) || "Bot ist nicht auf diesem Server"}</b><CopyId value={entry.guild_id} /></span></span> },
          { id: "note", label: "Notiz", cell: (entry) => entry.note ? <span data-no-translate>{entry.note}</span> : <span className="adm-muted">—</span> },
          { id: "since", label: "Seit", cell: (entry) => dateTime(entry.granted_at) },
          { id: "remove", label: "Zurücknehmen", hideLabel: true, align: "end", cell: (entry) => <Button icon={Lock} busy={busy === entry.guild_id} disabled={Boolean(busy)} onClick={async () => {
            if (await confirm({ title: "Freischaltung zurücknehmen?", message: `Auf „${name(entry.guild_id) || entry.guild_id}“ kann danach nur noch der Inhaber das Design ändern.`, confirmLabel: "Zurücknehmen", destructive: true }))
              await run(entry.guild_id, async () => resource.setData((await api.designLock(entry.guild_id)).servers || []), "Freischaltung zurückgenommen.");
          }}>Zurücknehmen</Button> },
        ]} />}</Loaded>
      </Section>
    </Stack>
  );
}

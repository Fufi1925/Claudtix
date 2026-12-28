"use client";

/** Verwarnungen eines Servers: verwarnen, nachlesen, zurücknehmen. */

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { ago, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { EmojiText } from "@/components/dashboard/emoji-field";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { MemberField } from "./admin-member-field";
import { Button, CopyId, Dialog, Empty, IconButton, Loaded, Row, Rows, SearchField, Section, Select, Status, Toolbar, useAction, useResource } from "./admin-ui";

interface WarnEntry { id: number; moderator_id: string; moderator: string | null; reason: string; created_at: number }
interface WarnUser { user_id: string; username: string | null; count: number; entries: WarnEntry[] }

export function WarningsPanel({ guilds = [] }: { guilds?: Array<{ id: string; name: string }> }) {
  useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const [guildId, setGuildId] = useState("");
  const [query, setQuery] = useState("");
  const [composing, setComposing] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  useEffect(() => { setGuildId((old) => old || String(guilds[0]?.id || "")); }, [guilds]);
  const load = useCallback(() => api.getWarnings(guildId) as Promise<{ users: WarnUser[]; total: number }>, [guildId]);
  const resource = useResource(guildId ? load : null);
  const { busy, run } = useAction();

  const add = async () => {
    if (!await run("add", () => api.addWarning(guildId, targetId, reason.trim()), "Verwarnung eingetragen.")) return;
    setComposing(false); setTargetId(""); setReason("");
    await resource.reload();
  };
  const remove = async (user: WarnUser, entry?: WarnEntry) => {
    const name = user.username || user.user_id;
    if (!await confirm({
      title: entry ? "Verwarnung entfernen?" : "Alle Verwarnungen entfernen?", destructive: true, confirmLabel: "Entfernen",
      message: entry ? `${name}: ${entry.reason}` : `${name} hat danach keine Verwarnung mehr. Die Einträge lassen sich nicht wiederherstellen.`,
    })) return;
    if (await run(entry ? `${entry.id}` : user.user_id, () => entry ? api.removeWarning(guildId, entry.id) : api.clearWarnings(guildId, user.user_id), "Entfernt.")) await resource.reload();
  };
  const needle = query.trim().toLowerCase();
  return (
    <div>
      <DashboardPrimaryAction><button type="button" disabled={!guildId} onClick={() => setComposing(true)}><Plus size={16} />Mitglied verwarnen</button></DashboardPrimaryAction>
      <Toolbar>
        <Select aria-label="Server" literal value={guildId} onChange={setGuildId} placeholder="Server wählen" options={guilds.map((guild) => ({ value: String(guild.id), label: guild.name }))} />
        <SearchField value={query} onChange={setQuery} placeholder="Name, ID oder Grund" />
      </Toolbar>
      <div>
        {!guildId ? <Section><Empty title="Wähle zuerst einen Server" /></Section> : <Loaded resource={resource} rows={6}>{(data) => {
          const users = (data.users || []).filter((user) => !needle || `${user.username} ${user.user_id} ${user.entries.map((entry) => entry.reason).join(" ")}`.toLowerCase().includes(needle));
          return <Section flush>
            {!users.length ? <Empty title={needle ? "Nichts gefunden" : "Auf diesem Server gibt es keine Verwarnungen"} /> : <Rows label="Verwarnte Mitglieder">{users.map((user) => (
              <Row key={user.user_id} title={<span data-no-translate>{user.username || user.user_id}</span>} meta={<CopyId value={user.user_id} />}
                trailing={<><Status tone={user.count >= 3 ? "bad" : "warn"}>{number(user.count)} {user.count === 1 ? "Verwarnung" : "Verwarnungen"}</Status>
                  <IconButton icon={Trash2} tone="danger" label="Alle entfernen" busy={busy === user.user_id} disabled={Boolean(busy)} onClick={() => void remove(user)} /></>}>
                {user.entries.length ? <details><summary>Gründe ansehen</summary><Rows>{user.entries.map((entry) => (
                  <Row key={entry.id} title={<span data-no-translate>{entry.reason}</span>} meta={<><span data-no-translate>{entry.moderator || entry.moderator_id || "Unbekannt"}</span> · {ago(entry.created_at)}</>}
                    trailing={<IconButton icon={X} label="Verwarnung entfernen" busy={busy === `${entry.id}`} disabled={Boolean(busy)} onClick={() => void remove(user, entry)} />} />
                ))}</Rows></details> : <p className="adm-small adm-muted">Nur die Anzahl ist bekannt. Diese Verwarnungen sind älter als das Protokoll.</p>}
              </Row>
            ))}</Rows>}
          </Section>;
        }}</Loaded>}
      </div>
      {composing && <Dialog title="Mitglied verwarnen" description="Das Mitglied erhält den Grund als Direktnachricht, sofern es Nachrichten zulässt." busy={busy === "add"} onClose={() => setComposing(false)} footer={<>
        <Button disabled={busy === "add"} onClick={() => setComposing(false)}>Abbrechen</Button>
        <Button tone="primary" busy={busy === "add"} disabled={!targetId || !reason.trim()} onClick={() => void add()}>Verwarnen</Button></>}>
        <div className="adm-form">
          <MemberField guildId={guildId} value={targetId} onChange={setTargetId} />
          <div className="adm-field"><span className="adm-small">Grund</span><EmojiText value={reason} onChange={setReason} limit={500} rows={3} showCount inputLabel="Grund" placeholder="Was ist passiert?" className="adm-input" /></div>
        </div>
      </Dialog>}
    </div>
  );
}

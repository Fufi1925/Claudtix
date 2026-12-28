"use client";

/** Ausnahmen je Owner. Jede hebt eine Schutzregel nur für diese Person auf. */

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { Avatar, Button, CopyId, Empty, LoadError, Row, Rows, SearchField, Section, Setting, Skeleton, Split, Toggle } from "./admin-ui";

type PrivilegeKey =
  | "guild_owner_bypass"
  | "premium_bypass"
  | "beta_bypass"
  | "maintenance_bypass"
  | "security_bypass"
  | "limits_bypass";

type OwnerEntry = {
  user_id: string;
  username: string | null;
  avatar: string | null;
  privileges: Record<PrivilegeKey, boolean>;
};

const PRIVILEGES: Array<{
  key: PrivilegeKey;
  label: string;
  description: string;
}> = [
  {
    key: "guild_owner_bypass",
    label: "Inhaber-Bypass",
    description:
      "Nutzt Bereiche und Aktionen, die sonst nur dem Discord-Serverinhaber offenstehen.",
  },
  {
    key: "premium_bypass",
    label: "Premium-Bypass",
    description: "Nutzt persönliche Premium-Funktionen ohne aktives Premium.",
  },
  {
    key: "beta_bypass",
    label: "Beta-Bypass",
    description: "Nutzt geschlossene Beta-Befehle und Beta-Funktionen.",
  },
  {
    key: "maintenance_bypass",
    label: "Wartungs-Bypass",
    description: "Bleibt bei Wartung, Befehlssperre und Notfallsperre handlungsfähig.",
  },
  {
    key: "security_bypass",
    label: "Sicherheits-Bypass",
    description: "Globale Nutzer- und Server-Blacklists gelten bei Bot-Befehlen nicht.",
  },
  {
    key: "limits_bypass",
    label: "Limit-Bypass",
    description: "Darf geschützte Mengen-, Ticket- und Aktionslimits überschreiten.",
  },
];

export function OwnerPrivilegesPanel({ currentUserId }: { currentUserId: string }) {
  const [owners, setOwners] = useState<OwnerEntry[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Record<PrivilegeKey, boolean> | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const owner = owners.find((entry) => entry.user_id === selectedId);
  const changed = Boolean(owner && draft && PRIVILEGES.some(({ key }) => Boolean(draft[key]) !== Boolean(owner.privileges[key])));
  const guard = useSaveGuard(Number(changed || busy), "owner-privileges-save-bar");
  const filtered = owners.filter((entry) => `${entry.username || ""} ${entry.user_id}`.toLowerCase().includes(query.toLowerCase()));
  const activeCount = (entry: OwnerEntry) => PRIVILEGES.filter(({ key }) => entry.privileges[key]).length;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setOwners([]);
    setDraft(null);
    api.getOwnerPrivileges(currentUserId).then((data) => {
      if (!active) return;
      const entries: OwnerEntry[] = data.owners || [];
      const selected = entries.find((entry) => entry.user_id === currentUserId) || entries[0];
      setOwners(entries);
      setSelectedId(selected?.user_id || "");
      setDraft(selected ? { ...selected.privileges } : null);
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof Error ? failure.message : "Owner-Rechte konnten nicht geladen werden.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [currentUserId, reload]);

  const save = async () => {
    if (!owner || !draft || busy) return;
    setBusy(true);
    try {
      const result = await api.updateOwnerPrivileges(owner.user_id, currentUserId, draft);
      setOwners((entries) => entries.map((entry) => entry.user_id === owner.user_id ? { ...entry, privileges: result.privileges } : entry));
      setDraft({ ...result.privileges });
      toast.success("Owner-Rechte gespeichert.");
    } catch (failure: unknown) {
      toast.error(failure instanceof Error ? failure.message : "Speichern fehlgeschlagen. Deine Änderungen bleiben erhalten.");
    } finally { setBusy(false); }
  };

  if (loading) return <Skeleton rows={6} />;
  if (error) return <LoadError message={error} onRetry={() => setReload((value) => value + 1)} />;
  if (!owners.length) return <Section><Empty title="Keine Owner verfügbar" /></Section>;

  const choose = (entry: OwnerEntry) => {
    if (entry.user_id === selectedId) return;
    // Ein offener Entwurf gehört zur bisherigen Person.
    if (changed) { guard.refuse(); return; }
    setSelectedId(entry.user_id);
    setDraft({ ...entry.privileges });
  };
  return (
    <>
      <Split ratio="list">
        <Section title="Owner" surface={false} actions={owners.length > 5 && <SearchField value={query} onChange={setQuery} placeholder="Name oder ID" />}>
          <div className="adm-surface" data-flush>{!filtered.length ? <Empty title="Niemand gefunden" /> : <Rows label="Owner">{filtered.map((entry) => (
            <Row key={entry.user_id} selected={selectedId === entry.user_id} onOpen={() => choose(entry)} lead={<Avatar src={entry.avatar} name={entry.username} size={36} />}
              title={<><span data-no-translate>{entry.username || "Owner"}</span>{entry.user_id === currentUserId && <span className="adm-muted"> · du</span>}</>} meta={<>{activeCount(entry)} von {PRIVILEGES.length} Ausnahmen aktiv</>} />
          ))}</Rows>}</div>
        </Section>
        {owner && draft && <Section title={<span data-no-translate>{owner.username || "Owner"}</span>} hint={<CopyId value={owner.user_id} />} flush
          actions={<Button tone="plain" disabled={busy || !PRIVILEGES.some(({ key }) => draft[key])} onClick={() => setDraft(Object.fromEntries(PRIVILEGES.map(({ key }) => [key, false])) as Record<PrivilegeKey, boolean>)}>Alle ausschalten</Button>}>
          {PRIVILEGES.map(({ key, label, description }) => <Setting key={key} title={<span id={`owner-${key}`}>{label}</span>} hint={description}>
            <Toggle aria-labelledby={`owner-${key}`} checked={Boolean(draft[key])} disabled={busy} onChange={(value) => setDraft({ ...draft, [key]: value })} />
          </Setting>)}
        </Section>}
      </Split>
      <StickySaveBar headerAction={false} id="owner-privileges-save-bar" count={changed && owner && draft ? PRIVILEGES.filter(({ key }) => Boolean(draft[key]) !== Boolean(owner.privileges[key])).length : 0} busy={busy} shake={guard.shake} onSave={() => void save()} onDiscard={() => owner && setDraft({ ...owner.privileges })} />
    </>
  );
}

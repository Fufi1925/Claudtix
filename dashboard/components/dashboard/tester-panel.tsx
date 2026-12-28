"use client";

/** Tester-Bereich: Meldungen bearbeiten und die letzten Änderungen nachlesen. */

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { startVisiblePolling } from "@/lib/visible-polling";
import { TESTER_CHANGELOG_PATH, testerDate, type ChangeArchive, type TesterStatus } from "@/lib/tester";
import { ChangeTimeline } from "@/components/dashboard/tester-changes";
import { TesterBugs } from "@/components/dashboard/tester-bugs";
import { CopyId, Empty, LoadError, Loaded, Row, Rows, Section, Segmented, Skeleton, Stack, useResource } from "./admin-ui";

type TesterMember = { user_id: string; granted_at: number; other_roles?: string[] };

export function TesterPanel() {
  const locale = useWebsiteLocale();
  const loadStatus = useCallback(() => api.testerStatus() as Promise<TesterStatus>, []);
  const loadArchive = useCallback(() => api.testerChangelog(5) as Promise<ChangeArchive>, []);
  const status = useResource(loadStatus), archive = useResource(loadArchive);
  const loadMembers = useCallback(async () => ((await api.testerMembers()).members || []) as TesterMember[], []);
  const members = useResource(status.data?.owner ? loadMembers : null);
  const [view, setView] = useState<"reports" | "changes" | "members">("reports");
  const { reload } = archive;
  useEffect(() => {
    let first = true;
    return startVisiblePolling(async () => { if (first) { first = false; return; } await reload(); }, 60000);
  }, [reload]);
  if (status.loading) return <Skeleton rows={6} />;
  if (status.error && !status.data) return <LoadError message={status.error} busy={status.busy} onRetry={() => void status.reload()} />;
  if (!status.data?.tester) return <Section><Empty title="Für diesen Bereich brauchst du die Tester-Rolle" /></Section>;
  const owner = status.data.owner;
  return (
    <Stack>
      <Segmented label="Ansicht" value={view} onChange={setView} options={[{ value: "reports", label: "Meldungen" }, { value: "changes", label: "Änderungen", count: archive.data?.total }, ...(owner ? [{ value: "members" as const, label: "Tester", count: members.data?.length }] : [])]} />
      {view === "reports" && <TesterBugs owner={owner} canDelete={status.data.can_delete} changes={archive.data?.entries || []} />}
      {view === "changes" && <Section title="Letzte Änderungen" flush actions={<Link className="adm-btn" href={TESTER_CHANGELOG_PATH}>Gesamten Verlauf öffnen</Link>}>
        <Loaded resource={archive} rows={5}>{(data) => data.entries.length ? <ChangeTimeline entries={data.entries.slice(0, 5)} /> : <Empty title="Noch keine Änderungen im Archiv" />}</Loaded>
      </Section>}
      {view === "members" && <Section title="Tester" flush hint="Die Rolle öffnet diesen Bereich und enthält Premium." actions={<Link href="/dashboard/admin#team" className="adm-btn">Rollen verwalten</Link>}>
        <Loaded resource={members} rows={3}>{(list) => list.length ? <Rows label="Tester">{list.map((member) => <Row key={member.user_id} title={<CopyId value={member.user_id} />} meta={<>Seit {testerDate(member.granted_at, locale)}{member.other_roles?.length ? <> · {member.other_roles.join(", ")}</> : null}</>} />)}</Rows> : <Empty title="Noch keine Tester" />}</Loaded>
      </Section>}
    </Stack>
  );
}

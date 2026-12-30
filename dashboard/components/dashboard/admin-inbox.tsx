"use client";

/**
 * „Zu erledigen“: alles, was auf eine Entscheidung des Teams wartet, in einer
 * Liste. Jede Zeile öffnet dieselbe Einzelansicht wie der zugehörige Reiter,
 * mit denselben Aktionen und Rückfragen.
 *
 * Support-Fälle stehen hier erst, wenn der Serverinhaber zugestimmt hat. Bis
 * dahin wartet das Team auf ihn und nicht umgekehrt.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, BadgeCheck, Gem, Inbox, LifeBuoy, Lightbulb } from "lucide-react";
import { api } from "@/lib/api";
import { ago } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { ApplicationCase } from "./applications-admin";
import { ACTIONS, ApprovalCase, type QueueEntry } from "./approvals-panel";
import { DashboardReloadAction } from "./dashboard-page-header";
import { IdeaCase } from "./ideas-admin";
import { BoostReview, boostNeedsReview } from "./premium-boosts-admin";
import { SupportCase } from "./support-requests-admin";
import { Button, Empty, Loaded, MasterDetail, Notice, Row, Rows, Segmented, useAction, useResource, useWide } from "./admin-ui";

type Kind = "support" | "approvals" | "premium" | "webapply" | "ideas";
type Task = { key: string; kind: Kind; at: number | null; data: any };
type Answer = { tasks: Task[]; failed: Kind[]; blocked: string[] };

/** Reihenfolge der Liste: Eingriffe mit Folgen für einen Server zuerst. */
const KINDS: Record<Kind, { label: string; icon: React.ElementType }> = {
  support: { label: "Hilfe", icon: LifeBuoy },
  approvals: { label: "Freigaben", icon: BadgeCheck },
  premium: { label: "Premium", icon: Gem },
  webapply: { label: "Bewerbungen", icon: Inbox },
  ideas: { label: "Ideen", icon: Lightbulb },
};
const ORDER = Object.keys(KINDS) as Kind[];

const SOURCES: Record<Kind, () => Promise<{ tasks: Task[]; blocked?: string[] }>> = {
  support: async () => ({ tasks: ((await api.getAdminSupportCases("all")).cases || []).filter((item: any) => item.status === "accepted")
    .map((item: any) => ({ key: `support-${item.id}`, kind: "support", at: item.accepted_at || item.created_at, data: item })) }),
  approvals: async () => {
    try {
      return { tasks: ((await api.getAdminApprovals("pending")).entries || []).map((item: any) => ({ key: `approvals-${item.id}`, kind: "approvals", at: item.created_at, data: item })) };
    } catch (error) {
      // Ausgeschaltete Freigaben sind kein Ausfall.
      if (String((error as { rawDetail?: string }).rawDetail || (error as Error).message || "").includes("disabled")) return { tasks: [] };
      throw error;
    }
  },
  premium: async () => ({ tasks: ((await api.adminBoostPremium()).orders || []).filter(boostNeedsReview)
    .map((item: any) => ({ key: `premium-${item.id}`, kind: "premium", at: item.created_at || null, data: item })) }),
  webapply: async () => ({ tasks: ((await api.listApplications("open")).applications || []).filter((item: any) => item.status === "open")
    .map((item: any) => ({ key: `webapply-${item.user_id}`, kind: "webapply", at: item.created_at, data: item })) }),
  ideas: async () => {
    const answers = await Promise.all(["open", "needs_info"].map((status) => api.ideasAdminOverview(`status=${status}`)));
    const found = new Map<string, any>();
    for (const answer of answers) for (const idea of answer.ideas || []) if (["open", "needs_info"].includes(idea.status)) found.set(String(idea.id), idea);
    return { tasks: [...found.values()].map((item) => ({ key: `ideas-${item.id}`, kind: "ideas", at: item.created_at || null, data: item })), blocked: (answers[0].blacklisted || []).map((entry: any) => String(entry.user_id)) };
  },
};

export function AdminInbox({ canOpen, onOpen, onCount, currentUserId, canResolve, guilds }: {
  canOpen: (tab: string) => boolean; onOpen: (tab: string) => void; onCount: (count: number | null) => void;
  currentUserId: string; canResolve: boolean; guilds: Array<{ id: string; name: string }>;
}) {
  useWebsiteLocale();
  const wide = useWide();
  const allowed = ORDER.filter(canOpen).join(",");
  const load = useCallback(async (): Promise<Answer> => {
    const kinds = allowed ? allowed.split(",") as Kind[] : [];
    const results = await Promise.allSettled(kinds.map((kind) => SOURCES[kind]()));
    const answer: Answer = { tasks: [], failed: [], blocked: [] };
    results.forEach((result, index) => {
      if (result.status === "rejected") { answer.failed.push(kinds[index]); return; }
      answer.tasks.push(...result.value.tasks);
      if (result.value.blocked) answer.blocked = result.value.blocked;
    });
    // Nur wenn gar nichts antwortet, ist die Liste als Ganzes nicht erreichbar.
    if (kinds.length && answer.failed.length === kinds.length) throw new Error("Die offenen Vorgänge sind gerade nicht erreichbar.");
    answer.tasks.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.at ?? Infinity) - (b.at ?? Infinity));
    return answer;
  }, [allowed]);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [selected, setSelected] = useState<string | null>(null);
  const tasks = useMemo(() => resource.data?.tasks || [], [resource.data]);
  const complete = Boolean(resource.data) && !resource.data!.failed.length;
  useEffect(() => { onCount(complete ? tasks.length : null); }, [complete, tasks.length, onCount]);
  useEffect(() => () => onCount(null), [onCount]);

  const present = ORDER.filter((kind) => tasks.some((task) => task.kind === kind));
  const active = filter !== "all" && !present.includes(filter) ? "all" : filter;
  const visible = active === "all" ? tasks : tasks.filter((task) => task.kind === active);
  // Breit ist immer der oberste Vorgang offen; nach dem Erledigen rückt der nächste nach.
  const current = visible.find((task) => task.key === selected) || (wide ? visible[0] : undefined);
  const guildName = (id: string) => guilds.find((guild) => String(guild.id) === String(id))?.name;
  const done = () => { setSelected(null); void resource.reload(); };

  if (!allowed) return <div className="adm-surface"><Empty title="Für deine Rolle gibt es hier keine Vorgänge">Deine Bereiche findest du in der Seitenleiste.</Empty></div>;
  return <>
    <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
    <Loaded resource={resource} rows={6}>{({ failed, blocked }) => <div className="adm-form">
      {failed.length > 0 && <Notice tone="warn" title="Ein Teil fehlt gerade" actions={<Button busy={resource.busy} onClick={() => void resource.reload()}>Erneut versuchen</Button>}>
        <span>Nicht erreichbar:</span> {failed.map((kind, index) => <React.Fragment key={kind}>{index > 0 && ", "}<span>{KINDS[kind].label}</span></React.Fragment>)}</Notice>}
      {!tasks.length ? !failed.length && <div className="adm-surface"><Empty title="Alles erledigt">Neue Bewerbungen, Ideen, Prüfungen und Freigaben erscheinen hier.</Empty></div> : <>
        {present.length > 1 && <Segmented label="Art" value={active} onChange={(value) => { setFilter(value); setSelected(null); }}
          options={[{ value: "all" as const, label: "Alle", count: tasks.length }, ...present.map((kind) => ({ value: kind, label: KINDS[kind].label, count: tasks.filter((task) => task.kind === kind).length }))]} />}
        <MasterDetail title={current ? <Title task={current} guildName={guildName} /> : "Vorgang"} onClose={() => setSelected(null)}
          detail={current ? <div key={current.key}>
            {current.kind === "support" && <><p className="adm-prose" data-no-translate>{current.data.problem}</p><SupportCase item={current.data} busy={busy} run={run} reload={resource.reload} onDeleted={() => setSelected(null)} /></>}
            {current.kind === "approvals" && <ApprovalCase plain entry={current.data as QueueEntry} guildName={guildName(current.data.guild_id)} currentUserId={currentUserId} canResolve={canResolve} onDone={done} />}
            {current.kind === "premium" && <BoostReview plain row={current.data} onDone={done} />}
            {current.kind === "webapply" && <ApplicationCase entry={current.data} onDone={done} />}
            {current.kind === "ideas" && <IdeaCase idea={current.data} blocked={blocked.includes(String(current.data.user_id))} onChanged={done} />}
            <div className="adm-block"><Button tone="plain" onClick={() => onOpen(current.kind)}>Ganzen Bereich öffnen <ArrowRight size={15} aria-hidden="true" /></Button></div>
          </div> : null}
          list={<div className="adm-surface" data-flush><Rows label="Offene Vorgänge">{visible.map((task) => {
            const Icon = KINDS[task.kind].icon;
            return <Row key={task.key} selected={current?.key === task.key} onOpen={() => setSelected(task.key)} lead={<span className="adm-task-icon"><Icon size={17} aria-hidden="true" /></span>}
              title={<Title task={task} guildName={guildName} />} meta={<Meta task={task} guildName={guildName} />} trailing={task.at ? <span className="adm-muted">{ago(task.at)}</span> : undefined} />;
          })}</Rows></div>} />
      </>}
    </div>}</Loaded>
  </>;
}

type Naming = { task: Task; guildName: (id: string) => string | undefined };
function Title({ task }: Naming) {
  const { kind, data } = task;
  if (kind === "support") return <span data-no-translate>{data.guild_name}</span>;
  if (kind === "approvals") return <>{ACTIONS[data.action] || data.action}</>;
  if (kind === "premium") return <>Boost für Premium prüfen</>;
  if (kind === "webapply") return <span data-no-translate>{data.user_name || data.user_id}</span>;
  return <span data-no-translate>{data.title}</span>;
}
function Meta({ task, guildName }: Naming) {
  const { kind, data } = task;
  if (kind === "support") return <><span>Zugriff aktiv</span>{data.problem && <> · <span data-no-translate>{data.problem}</span></>}</>;
  if (kind === "approvals") return <span data-no-translate>{guildName(data.guild_id) || data.guild_id}</span>;
  if (kind === "premium") return <span data-no-translate>{data.user_id}</span>;
  if (kind === "webapply") return <><span>Bewerbung</span> · {data.role_label}</>;
  return <><span>Idee</span> · <span data-no-translate>{data.user_name}</span></>;
}

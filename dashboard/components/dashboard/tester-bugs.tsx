"use client";


/**
 * Bugs und Ideen der Tester. Tester sehen nur eigene Meldungen, Owner alle.
 * Der Entwurf bleibt je Konto auf dem Gerät erhalten, bis er gesendet ist.
 */

import React, { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { ExternalLink, Send, ThumbsUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { changeHref, testerDate, FEEDBACK_STATES, FEEDBACK_PRIORITIES, type ChangeEntry, type FeedbackEntry, type FeedbackList } from "@/lib/tester";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { Button, Dialog, Empty, Facts, Field, Figures, Input, LoadError, MasterDetail, Notice, Pager, Row, Rows, SearchField, Segmented, Select, Skeleton, Stack, Status, TextArea, Toolbar, type Tone } from "./admin-ui";

type Draft = {
  kind: string;
  title: string;
  body: string;
  area: string;
  priority: string;
  steps: string;
  expected: string;
  actual: string;
  environment: string;
  release_commit: string;
  screenshot_url: string;
};
const EMPTY: Draft = {
  kind: "bug",
  title: "",
  body: "",
  area: "",
  priority: "normal",
  steps: "",
  expected: "",
  actual: "",
  environment: "",
  release_commit: "",
  screenshot_url: "",
};

const STATE_TONE: Record<string, Tone> = { open: "warn", confirmed: "info", in_progress: "info", done: "ok", rejected: "idle", duplicate: "idle" };
const StateBadge = ({ value }: { value: string }) => <Status tone={STATE_TONE[value]}>{(FEEDBACK_STATES[value] || FEEDBACK_STATES.open).label}</Status>;
const STATE_OPTIONS = Object.entries(FEEDBACK_STATES).map(([value, state]) => ({ value, label: state.label }));
const PRIORITY_OPTIONS = Object.entries(FEEDBACK_PRIORITIES).map(([value, label]) => ({ value, label }));

export function TesterBugs({
  owner,
  canDelete,
  changes,
}: {
  owner: boolean;
  canDelete: boolean;
  changes: ChangeEntry[];
}) {
  const locale = useWebsiteLocale();
  const { data: session } = useSession();
  const userId = session?.user?.id || "";
  const [draft, setDraft] = useState<Draft>({ ...EMPTY });
  const [draftUserId, setDraftUserId] = useState("");
  const [releaseInitialized, setReleaseInitialized] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");
  const [reports, setReports] = useState<FeedbackList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<FeedbackEntry | null>(null);
  const [detailError, setDetailError] = useState("");
  const [busy, setBusy] = useState(false);
  const limit = 20;

  useEffect(() => {
    if (!userId) return;
    let next = { ...EMPTY };
    try {
      const saved = JSON.parse(
        localStorage.getItem(`cloudtix-tester-draft:${userId}`) || "null",
      );
      if (saved && typeof saved === "object")
        for (const key of Object.keys(EMPTY) as (keyof Draft)[]) {
          if (typeof saved[key] === "string") next[key] = saved[key];
        }
    } catch {
      /* The form also works when local storage is unavailable. */
    }
    const release = new URLSearchParams(window.location.search).get("change");
    if (release && /^[0-9a-f]{7,40}$/i.test(release)) {
      next.release_commit = release;
      setFormOpen(true);
    }
    if (next.title || next.steps || next.body) setFormOpen(true);
    setDraft(next);
    setDraftUserId(userId);
    setReleaseInitialized(false);
  }, [userId]);
  useEffect(() => {
    if (!userId || draftUserId !== userId) return;
    try {
      localStorage.setItem(
        `cloudtix-tester-draft:${userId}`,
        JSON.stringify(draft),
      );
    } catch {
      /* Optional local draft. */
    }
  }, [draft, draftUserId, userId]);
  useEffect(() => {
    if (changes[0] && draftUserId === userId && !releaseInitialized) {
      setDraft((value) =>
        value.release_commit
          ? value
          : { ...value, release_commit: changes[0].id },
      );
      setReleaseInitialized(true);
    }
  }, [changes, draftUserId, userId, releaseInitialized]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .testerFeedbackFiltered(limit, stateFilter, kindFilter, {
        offset,
        query: search,
      })
      .then((result) => {
        if (active) setReports(result);
      })
      .catch((err: Error) => {
        if (active)
          setError(
            err.message || "Die Meldungen konnten nicht geladen werden.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [offset, stateFilter, kindFilter, search, revision]);
  useEffect(() => {
    let active = true;
    setDetail((current) => (current?.id === selected ? current : null));
    setDetailError("");
    if (selected !== null)
      api
        .testerDetail(selected)
        .then((result) => {
          if (active) setDetail(result);
        })
        .catch((err: Error) => {
          if (active)
            setDetailError(
              err.message || "Die Meldung konnte nicht geladen werden.",
            );
        });
    return () => {
      active = false;
    };
  }, [selected, revision]);

  const edit = (key: keyof Draft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setFormError("");
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (draft.title.trim().length < 5 || !draft.area.trim()) {
      setFormError(
        "Bitte gib einen aussagekräftigen Titel und den betroffenen Bereich an.",
      );
      return;
    }
    if (
      draft.kind === "bug" &&
      (draft.steps.trim().length < 10 ||
        draft.expected.trim().length < 5 ||
        draft.actual.trim().length < 5)
    ) {
      setFormError(
        "Beschreibe die Schritte sowie das erwartete und tatsächliche Ergebnis.",
      );
      return;
    }
    if (draft.kind === "idea" && draft.body.trim().length < 10) {
      setFormError("Erkläre deinen Vorschlag mit mindestens zehn Zeichen.");
      return;
    }
    if (draft.screenshot_url) {
      try {
        const url = new URL(draft.screenshot_url);
        if (url.protocol !== "https:" || url.username || url.password)
          throw new Error();
      } catch {
        setFormError(
          "Bitte verwende einen gültigen HTTPS-Link für den Screenshot.",
        );
        return;
      }
    }
    setSending(true);
    setFormError("");
    try {
      const result = await api.testerSubmit({
        ...draft,
        ...(draft.kind === "idea"
          ? {
              steps: "",
              expected: "",
              actual: "",
              environment: "",
              priority: "normal",
            }
          : {}),
      });
      setSelected(result.id);
      setRevision((value) => value + 1);
      setDraft({
        ...EMPTY,
        kind: draft.kind,
        release_commit: changes[0]?.id || "",
      });
      setFormOpen(false);
      toast.success(`Meldung #${result.id} wurde gespeichert.`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Die Meldung konnte nicht gespeichert werden.",
      );
    } finally {
      setSending(false);
    }
  };
  const mutate = async (action: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    try {
      await action();
      setRevision((value) => value + 1);
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Die Änderung konnte nicht gespeichert werden.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  const counts = owner && reports?.stats ? reports.stats : null;
  const bug = draft.kind === "bug";
  const text = (key: keyof Draft) => (event: { target: { value: string } }) => edit(key, event.target.value);
  const reset = () => { setOffset(0); setSelected(null); };
  return (
    <Stack>
      <DashboardPrimaryAction><button type="button" onClick={() => setFormOpen(true)}>{draft.title ? "Entwurf fortsetzen" : "Neue Meldung"}</button></DashboardPrimaryAction>
      {counts && <Figures items={[{ label: "Offen", value: number(counts.open || 0) }, { label: "In Arbeit", value: number(counts.working || 0) }, { label: "Erledigt", value: number(counts.done || 0) }, { label: "Kritisch", value: number(counts.critical || 0), tone: counts.critical ? "bad" : undefined }]} />}
      <MasterDetail title={detail ? <span data-no-translate>{detail.title}</span> : selected !== null ? <>Meldung #{selected}</> : "Meldung"} hint="Wähle eine Meldung, um sie zu lesen." onClose={() => setSelected(null)}
        detail={selected === null ? null : detailError ? <LoadError message={detailError} onRetry={() => setRevision((value) => value + 1)} /> : !detail ? <Skeleton rows={4} /> : (
          <FeedbackDetail entry={detail} owner={owner} canDelete={canDelete} busy={busy} mutate={mutate} select={setSelected} onDelete={async (id) => {
            if (await mutate(() => api.testerDelete(id))) { setSelected(null); setDetail(null); setOffset(0); toast.success("Bug gelöscht."); }
          }} />
        )}
        list={<div>
          <Toolbar>
            <SearchField value={query} onChange={setQuery} placeholder="Meldung suchen" />
            <Select aria-label="Bearbeitungsstand" value={stateFilter || "all"} onChange={(value) => { setStateFilter(value === "all" ? "" : value); reset(); }} options={[{ value: "all", label: "Alle Stände" }, ...STATE_OPTIONS]} />
          </Toolbar>
          <div>
            <Segmented label="Art der Meldung" value={(kindFilter || "all") as "all" | "bug" | "idea"} onChange={(value) => { setKindFilter(value === "all" ? "" : value); reset(); }} options={[{ value: "all", label: owner ? "Alle Meldungen" : "Deine Meldungen", count: kindFilter ? undefined : reports?.total }, { value: "bug", label: "Bugs" }, { value: "idea", label: "Ideen" }]} />
            <div style={{ marginTop: 14 }}>{error ? <LoadError message={error} busy={loading} onRetry={() => setRevision((value) => value + 1)} /> : !reports ? <Skeleton rows={5} /> : <div className="adm-surface" data-flush aria-busy={loading}>
              {!reports.entries.length ? <Empty title={search || stateFilter || kindFilter ? "Keine Meldung gefunden" : "Noch keine Meldungen"} /> : <Rows label="Meldungen">{reports.entries.map((entry) => <Row key={entry.id} selected={selected === entry.id} onOpen={() => setSelected(entry.id)} title={<span data-no-translate>{entry.title}</span>}
                meta={<>#{entry.id} · {entry.kind === "bug" ? "Bug" : "Idee"} · <span data-no-translate>{entry.area || "—"}</span> · {testerDate(entry.updated_at || entry.at, locale)}{["high", "critical"].includes(entry.priority) && entry.kind === "bug" && <> · {FEEDBACK_PRIORITIES[entry.priority]}</>}</>} trailing={<StateBadge value={entry.state} />} />)}</Rows>}
            </div>}</div>
            <Pager page={Math.floor(offset / limit) + 1} pages={Math.ceil((reports?.total || 0) / limit)} busy={loading} onPage={(page) => setOffset((page - 1) * limit)} />
          </div>
        </div>} />
      {formOpen && <Dialog size="large" title="Neue Meldung" description="Dein Entwurf bleibt auf diesem Gerät erhalten. Nur du und die Owner sehen die Meldung." busy={sending} onClose={() => setFormOpen(false)} footer={<>
        <Button disabled={sending} onClick={() => setFormOpen(false)}>Später fortsetzen</Button><Button type="submit" form="tester-report" tone="primary" icon={Send} busy={sending}>{sending ? "Wird gespeichert …" : "Meldung senden"}</Button></>}>
        <form id="tester-report" noValidate className="adm-form" onSubmit={submit}>
          {formError && <Notice tone="bad" title={formError} />}
          <Segmented label="Art" value={draft.kind as "bug" | "idea"} onChange={(value) => edit("kind", value)} options={[{ value: "bug", label: "Bug" }, { value: "idea", label: "Idee" }]} />
          <Field label="Kurz zusammengefasst"><Input data-initial-focus maxLength={120} value={draft.title} onChange={text("title")} placeholder={bug ? "Zum Beispiel: Ticket-Bewertung speichert meine Sterne nicht" : "Welche Funktion würde dir helfen?"} /></Field>
          <div className="adm-target">
            <Field label="Bereich"><Input maxLength={60} value={draft.area} onChange={text("area")} placeholder="Zum Beispiel: Tickets" /></Field>
            <Field label="Getestete Änderung" optional><Select literal value={draft.release_commit || "none"} onChange={(value) => edit("release_commit", value === "none" ? "" : value)} options={[{ value: "none", label: "Ohne Zuordnung" }, ...(draft.release_commit && !changes.some((entry) => entry.id === draft.release_commit) ? [{ value: draft.release_commit, label: draft.release_commit.slice(0, 7) }] : []), ...changes.map((entry) => ({ value: entry.id, label: `${entry.commit} · ${entry.summary}` }))]} /></Field>
          </div>
          {bug && <>
            <Field label="So lässt sich der Fehler wiederholen"><TextArea maxLength={2000} value={draft.steps} onChange={text("steps")} placeholder={"1. Ticket schließen\n2. In der DM auf drei Sterne klicken\n3. Begründung abschicken"} /></Field>
            <div className="adm-target">
              <Field label="Das sollte passieren"><TextArea rows={3} maxLength={1500} value={draft.expected} onChange={text("expected")} /></Field>
              <Field label="Das passiert tatsächlich"><TextArea rows={3} maxLength={1500} value={draft.actual} onChange={text("actual")} /></Field>
            </div>
            <div className="adm-target">
              <Field label="Auswirkung"><Select value={draft.priority} onChange={(value) => edit("priority", value)} options={PRIORITY_OPTIONS} /></Field>
              <Field label="Gerät und Browser" optional><Input maxLength={300} value={draft.environment} onChange={text("environment")} placeholder="Zum Beispiel: Android, Discord-App" /></Field>
            </div>
          </>}
          {bug ? <Field label="Weitere Hinweise" optional><TextArea rows={3} maxLength={4000} value={draft.body} onChange={text("body")} /></Field> : <Field label="Dein Vorschlag und sein Nutzen"><TextArea maxLength={4000} value={draft.body} onChange={text("body")} /></Field>}
          <Field label="Screenshot-Link" optional><Input type="url" maxLength={1000} value={draft.screenshot_url} onChange={text("screenshot_url")} placeholder="https://" /></Field>
        </form>
      </Dialog>}
    </Stack>
  );
}

function FeedbackDetail({ entry, owner, canDelete, onDelete, busy, mutate, select }: {
  entry: FeedbackEntry; owner: boolean; canDelete: boolean; onDelete: (id: number) => Promise<void>; busy: boolean;
  mutate: (action: () => Promise<unknown>) => Promise<boolean>; select: (id: number) => void;
}) {
  const locale = useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const [reply, setReply] = useState("");
  const [ownerState, setOwnerState] = useState(entry.state);
  const [ownerPriority, setOwnerPriority] = useState(entry.priority);
  const [duplicate, setDuplicate] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => { setReply(""); setNote(""); setDuplicate(""); }, [entry.id]);
  useEffect(() => { setOwnerState(entry.state); setOwnerPriority(entry.priority); }, [entry.id, entry.state, entry.priority]);
  const parts = [["Schritte zum Wiederholen", entry.steps], ["Erwartetes Ergebnis", entry.expected], ["Tatsächliches Ergebnis", entry.actual], [entry.kind === "idea" ? "Vorschlag" : "Weitere Hinweise", entry.body], ["Gerät und Umgebung", entry.environment]].filter(([, value]) => value);
  return <>
    <Facts items={[
      ["Stand", <StateBadge key="s" value={entry.state} />], ["Meldung", <>#{entry.id} · {entry.kind === "bug" ? "Bug" : "Idee"} · {testerDate(entry.at, locale)}</>], ["Bereich", <span key="a" data-no-translate>{entry.area || "—"}</span>],
      ...(owner ? [["Von", <span key="u" data-no-translate>{entry.user_name || entry.user_id}</span>] as [string, React.ReactNode]] : []), ...(entry.assignee ? [["Zuständig", <span key="z" data-no-translate>{entry.assignee}</span>] as [string, React.ReactNode]] : []),
      ...(entry.release_commit ? [["Getestete Änderung", <Link key="r" className="adm-link" href={changeHref(entry.release_commit)}>{entry.release_commit.slice(0, 7)}</Link>] as [string, React.ReactNode]] : []),
    ]} />
    {parts.map(([label, value]) => <div key={label} className="adm-block"><h3>{label}</h3><p className="adm-prose" data-no-translate>{value}</p></div>)}
    <div className="adm-block adm-actions">
      <Button icon={ThumbsUp} aria-pressed={entry.voted} disabled={busy} onClick={() => void mutate(() => api.testerVote(entry.id))}>{entry.voted ? "Zustimmung zurücknehmen" : "Betrifft mich auch"} · {entry.votes}</Button>
      {entry.screenshot_url?.startsWith("https://") && <a href={entry.screenshot_url} target="_blank" rel="noopener noreferrer" className="adm-btn"><ExternalLink size={16} aria-hidden="true" /><span>Screenshot öffnen</span></a>}
      {entry.duplicate_of && <Button onClick={() => select(entry.duplicate_of!)}>Original #{entry.duplicate_of} ansehen</Button>}
    </div>
    <div className="adm-block"><h3>Verlauf</h3>
      <ol className="adm-thread"><li><small>{testerDate(entry.at, locale)}</small><p>Meldung eingereicht.</p></li>{entry.log?.map((item) => <li key={item.id} data-own={item.author === entry.user_id || undefined}><small>{testerDate(item.at, locale)} · {item.author === entry.user_id ? "Melder" : "Team"}{item.kind !== "comment" && " · Änderung"}</small><p data-no-translate>{item.text}</p></li>)}</ol>
      <form className="adm-send" onSubmit={async (event) => { event.preventDefault(); if (reply.trim() && await mutate(() => api.testerComment(entry.id, reply.trim()))) setReply(""); }}>
        <TextArea aria-label="Antwort" rows={2} maxLength={2000} value={reply} disabled={busy} placeholder="Antworten oder etwas ergänzen" onChange={(event) => setReply(event.target.value)} /><Button type="submit" icon={Send} disabled={busy || !reply.trim()}>Senden</Button>
      </form>
    </div>
    {owner && <form className="adm-block adm-form" onSubmit={async (event) => {
      event.preventDefault();
      if (await mutate(() => api.testerUpdate(entry.id, { state: ownerState, priority: entry.kind === "bug" ? ownerPriority : "normal", note, ...(duplicate ? { duplicate_of: Number(duplicate) } : {}) }))) { setNote(""); setDuplicate(""); }
    }}><h3>Bearbeiten</h3>
      <div className="adm-target"><Field label="Stand"><Select value={ownerState} onChange={setOwnerState} options={STATE_OPTIONS} /></Field>{entry.kind === "bug" && <Field label="Priorität"><Select value={ownerPriority} onChange={setOwnerPriority} options={PRIORITY_OPTIONS} /></Field>}<Field label="Duplikat von" optional><Input type="number" min={1} value={duplicate} placeholder="Nummer" onChange={(event) => setDuplicate(event.target.value)} /></Field></div>
      <Field label="Vermerk im Verlauf" optional><Input maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <div className="adm-form-end"><Button disabled={busy} onClick={() => void mutate(() => api.testerUpdate(entry.id, { assignee: entry.assignee ? "" : "me" }))}>{entry.assignee ? "Zuständigkeit lösen" : "Übernehmen"}</Button><Button type="submit" tone="primary" busy={busy}>Speichern</Button></div>
    </form>}
    {canDelete && entry.kind === "bug" && <div className="adm-block"><Button tone="danger" icon={Trash2} disabled={busy} onClick={async () => {
      if (await confirm({ title: `Bug #${entry.id} löschen?`, message: "Meldung, Antworten und Stimmen werden endgültig entfernt. Verknüpfte Duplikate werden wieder geöffnet.", confirmLabel: "Endgültig löschen", destructive: true })) await onDelete(entry.id);
    }}>Bug löschen</Button></div>}
  </>;
}

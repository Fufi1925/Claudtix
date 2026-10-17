"use client";

import { WebsiteSelect } from "@/components/ui/website-select";
import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bug,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Lightbulb,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import {
  changeHref,
  testerDate,
  FEEDBACK_STATES,
  FEEDBACK_PRIORITIES,
  TESTER_BUTTON,
  TESTER_CARD,
  TESTER_FIELD,
  type ChangeEntry,
  type FeedbackEntry,
  type FeedbackList,
} from "@/lib/tester";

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
const labelClass = "flex flex-col gap-2 text-xs font-medium text-slate-300";

function StateBadge({ value }: { value: string }) {
  const state = FEEDBACK_STATES[value] || FEEDBACK_STATES.open;
  return (
    <span
      className={cn(
        "inline-flex rounded-lg px-2 py-1 text-[11px] font-medium",
        state.color,
      )}
    >
      {state.label}
    </span>
  );
}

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
  const [submitted, setSubmitted] = useState<number | null>(null);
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
  const detailPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected !== null && window.innerWidth < 1024) {
      detailPanel.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [selected]);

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
      setSubmitted(result.id);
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
  return (
    <section className="space-y-4" aria-labelledby="tester-bugs-heading">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-sky-300">
            Feedback & Fehler
          </p>
          <h2
            id="tester-bugs-heading"
            className="text-xl font-semibold text-white"
          >
            Vom Fund zur Lösung
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            {owner
              ? "Alle Meldungen prüfen, beantworten und bis zur Lösung begleiten."
              : "Melde einen Fehler oder eine Idee und verfolge deine Antworten und den Bearbeitungsstand."}
          </p>
        </div>
        <button
          className={cn(
            TESTER_BUTTON,
            "border-sky-400/30 bg-sky-400/10 text-sky-200",
          )}
          onClick={() => {
            setFormOpen(!formOpen);
            setSubmitted(null);
          }}
        >
          {formOpen ? <X size={16} /> : <Plus size={16} />}
          {formOpen ? "Formular schließen" : "Neue Meldung"}
        </button>
      </header>
      {counts && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Offen", counts.open],
            ["In Arbeit", counts.working],
            ["Erledigt", counts.done],
            ["Kritisch", counts.critical],
          ].map(([label, value]) => (
            <div key={label} className={cn(TESTER_CARD, "px-4 py-3")}>
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-1 text-xl font-semibold text-white">
                {value || 0}
              </p>
            </div>
          ))}
        </div>
      )}
      {submitted && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4 text-sm text-emerald-200"
        >
          <CheckCircle2 size={18} />
          Meldung #{submitted} ist gespeichert. Den weiteren Verlauf findest du
          unten.
        </div>
      )}
      {formOpen && (
        <form onSubmit={submit} className={cn(TESTER_CARD, "p-4 sm:p-6")}>
          <fieldset disabled={sending} className="space-y-5">
            <legend className="sr-only">Neue Meldung</legend>
            <div className="flex flex-wrap gap-2">
              {[
                ["bug", "Bug melden", Bug],
                ["idea", "Idee vorschlagen", Lightbulb],
              ].map(([value, label, Icon]) => {
                const Symbol = Icon as typeof Bug;
                return (
                  <button
                    type="button"
                    key={String(value)}
                    aria-pressed={draft.kind === value}
                    onClick={() => edit("kind", String(value))}
                    className={cn(
                      TESTER_BUTTON,
                      draft.kind === value &&
                        "border-sky-400/40 bg-sky-400/10 text-sky-200",
                    )}
                  >
                    <Symbol size={16} />
                    {String(label)}
                  </button>
                );
              })}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={cn(labelClass, "sm:col-span-2")}>
                Kurz zusammengefasst
                <input
                  required
                  minLength={5}
                  maxLength={120}
                  className={TESTER_FIELD}
                  value={draft.title}
                  onChange={(event) => edit("title", event.target.value)}
                  placeholder={
                    draft.kind === "bug"
                      ? "Zum Beispiel: Ticket-Bewertung speichert meine Sterne nicht"
                      : "Welche Funktion würde dir helfen?"
                  }
                />
              </label>
              <label className={labelClass}>
                Betroffener Bereich
                <input
                  required
                  maxLength={60}
                  className={TESTER_FIELD}
                  value={draft.area}
                  onChange={(event) => edit("area", event.target.value)}
                  placeholder="Zum Beispiel: Tickets · Feedback-DM"
                />
              </label>
              <label className={labelClass}>
                Getestete Änderung
                <WebsiteSelect
                  className={TESTER_FIELD}
                  value={draft.release_commit}
                  onChange={(event) =>
                    edit("release_commit", event.target.value)
                  }
                >
                  <option value="">Ohne Zuordnung</option>
                  {draft.release_commit &&
                    !changes.some(
                      (entry) => entry.id === draft.release_commit,
                    ) && (
                      <option value={draft.release_commit}>
                        Änderung {draft.release_commit.slice(0, 7)}
                      </option>
                    )}
                  {changes.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.commit} · {entry.summary}
                    </option>
                  ))}
                </WebsiteSelect>
              </label>
            </div>
            {draft.kind === "bug" && (
              <>
                <label className={labelClass}>
                  1. So lässt sich der Fehler wiederholen
                  <textarea
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={4}
                    className={TESTER_FIELD}
                    value={draft.steps}
                    onChange={(event) => edit("steps", event.target.value)}
                    placeholder={
                      "1. Ticket schließen\n2. In der DM auf drei Sterne klicken\n3. Begründung abschicken"
                    }
                  />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClass}>
                    2. Das sollte passieren
                    <textarea
                      required
                      minLength={5}
                      maxLength={1500}
                      rows={3}
                      className={TESTER_FIELD}
                      value={draft.expected}
                      onChange={(event) => edit("expected", event.target.value)}
                      placeholder="Welches Ergebnis hast du erwartet?"
                    />
                  </label>
                  <label className={labelClass}>
                    3. Das passiert tatsächlich
                    <textarea
                      required
                      minLength={5}
                      maxLength={1500}
                      rows={3}
                      className={TESTER_FIELD}
                      value={draft.actual}
                      onChange={(event) => edit("actual", event.target.value)}
                      placeholder="Was siehst du stattdessen? Gibt es eine Fehlermeldung?"
                    />
                  </label>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClass}>
                    Wie stark schränkt der Fehler dich ein?
                    <WebsiteSelect
                      className={TESTER_FIELD}
                      value={draft.priority}
                      onChange={(event) => edit("priority", event.target.value)}
                    >
                      {Object.entries(FEEDBACK_PRIORITIES).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ),
                      )}
                    </WebsiteSelect>
                  </label>
                  <label className={labelClass}>
                    Gerät / Browser / Discord-Version{" "}
                    <span className="sr-only">optional</span>
                    <input
                      maxLength={300}
                      className={TESTER_FIELD}
                      value={draft.environment}
                      onChange={(event) =>
                        edit("environment", event.target.value)
                      }
                      placeholder="Optional, z. B. Android · Discord-App"
                    />
                  </label>
                </div>
              </>
            )}
            <label className={labelClass}>
              {draft.kind === "idea"
                ? "Dein Vorschlag und sein Nutzen"
                : "Weitere Hinweise (optional)"}
              <textarea
                required={draft.kind === "idea"}
                minLength={draft.kind === "idea" ? 10 : undefined}
                maxLength={4000}
                rows={3}
                className={TESTER_FIELD}
                value={draft.body}
                onChange={(event) => edit("body", event.target.value)}
                placeholder={
                  draft.kind === "idea"
                    ? "Beschreibe deine Idee und für wen sie hilfreich ist."
                    : "Zum Beispiel: tritt nur bei einer bestimmten Ticket-Kategorie auf."
                }
              />
            </label>
            <label className={labelClass}>
              Screenshot-Link (optional)
              <input
                type="url"
                maxLength={1000}
                className={TESTER_FIELD}
                value={draft.screenshot_url}
                onChange={(event) => edit("screenshot_url", event.target.value)}
                placeholder="https://…"
              />
            </label>
            {formError && (
              <p
                role="alert"
                className="rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-300"
              >
                {formError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
              <p className="max-w-md text-xs leading-relaxed text-slate-500">
                Dein Entwurf bleibt auf diesem Gerät erhalten. Deine Meldungen
                sind für dich und die Owner sichtbar.
              </p>
              <button
                type="submit"
                className={cn(TESTER_BUTTON, "bg-sky-400/10 text-sky-200")}
              >
                {sending ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Send size={15} />
                )}
                {sending ? "Wird gespeichert …" : "Meldung senden"}
              </button>
            </div>
          </fieldset>
        </form>
      )}
      <div className={cn(TESTER_CARD, "overflow-hidden")}>
        <div className="grid gap-3 border-b border-slate-800 p-4 sm:grid-cols-[1fr_170px_150px]">
          <label className="relative">
            <span className="sr-only">Meldungen suchen</span>
            <Search
              size={15}
              className="absolute left-3 top-3 text-slate-500"
            />
            <input
              maxLength={200}
              className={cn(TESTER_FIELD, "pl-10")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Meldungen durchsuchen …"
            />
          </label>
          <WebsiteSelect
            aria-label="Bearbeitungsstand"
            className={TESTER_FIELD}
            value={stateFilter}
            onChange={(event) => {
              setStateFilter(event.target.value);
              setOffset(0);
              setSelected(null);
            }}
          >
            <option value="">Alle Stände</option>
            {Object.entries(FEEDBACK_STATES).map(([value, state]) => (
              <option key={value} value={value}>
                {state.label}
              </option>
            ))}
          </WebsiteSelect>
          <WebsiteSelect
            aria-label="Art der Meldung"
            className={TESTER_FIELD}
            value={kindFilter}
            onChange={(event) => {
              setKindFilter(event.target.value);
              setOffset(0);
              setSelected(null);
            }}
          >
            <option value="">Bugs & Ideen</option>
            <option value="bug">Nur Bugs</option>
            <option value="idea">Nur Ideen</option>
          </WebsiteSelect>
        </div>
        <div className="grid lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
          <div className="border-b border-slate-800 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between px-4 py-3 text-xs text-slate-500">
              <span>{owner ? "Alle Meldungen" : "Deine Meldungen"}</span>
              <span>{reports?.total ?? reports?.entries.length ?? 0}</span>
            </div>
            {error ? (
              <div role="alert" className="p-4 text-sm text-red-300">
                {error}
                <button
                  className={cn(TESTER_BUTTON, "mt-3")}
                  onClick={() => setRevision((value) => value + 1)}
                >
                  Erneut laden
                </button>
              </div>
            ) : loading ? (
              <div role="status" className="flex justify-center p-12">
                <Loader2 className="animate-spin text-sky-300" />
                <span className="sr-only">Meldungen werden geladen</span>
              </div>
            ) : !reports?.entries.length ? (
              <div className="p-8 text-center">
                <Bug className="mx-auto mb-3 text-slate-600" />
                <p className="text-sm text-slate-400">
                  {search || stateFilter || kindFilter
                    ? "Keine passenden Meldungen."
                    : "Hier sind noch keine Meldungen."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/70">
                {reports.entries.map((entry) => (
                  <li key={entry.id}>
                    <button
                      onClick={() => setSelected(entry.id)}
                      aria-controls="tester-report-details"
                      aria-pressed={selected === entry.id}
                      className={cn(
                        "w-full space-y-2 p-4 text-left transition hover:bg-white/[0.03]",
                        selected === entry.id && "bg-sky-400/[0.07]",
                      )}
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        {entry.kind === "bug" ? (
                          <Bug size={13} />
                        ) : (
                          <Lightbulb size={13} />
                        )}
                        #{entry.id}
                        <span className="ml-auto">
                          <StateBadge value={entry.state} />
                        </span>
                      </div>
                      <p className="break-words text-sm font-medium text-slate-200">
                        {entry.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {entry.area || "Kein Bereich"}
                      </p>
                      <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
                        <span>
                          {testerDate(entry.updated_at || entry.at, locale)}
                        </span>
                        {entry.priority === "critical" && (
                          <span className="text-red-300">Kritisch</span>
                        )}
                        {entry.priority === "high" && (
                          <span className="text-orange-300">
                            Stört die Nutzung
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {reports && (reports.total || 0) > limit && (
              <nav
                aria-label="Meldungsseiten"
                className="flex items-center justify-between gap-2 border-t border-slate-800 p-3"
              >
                <button
                  className={TESTER_BUTTON}
                  disabled={loading || offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - limit))}
                  aria-label="Vorherige Meldungsseite"
                >
                  <ArrowLeft size={14} />
                </button>
                <span className="text-xs text-slate-500">
                  {Math.floor(offset / limit) + 1} /{" "}
                  {Math.ceil((reports.total || 0) / limit)}
                </span>
                <button
                  className={TESTER_BUTTON}
                  disabled={loading || offset + limit >= (reports.total || 0)}
                  onClick={() => setOffset(offset + limit)}
                  aria-label="Nächste Meldungsseite"
                >
                  <ArrowRight size={14} />
                </button>
              </nav>
            )}
          </div>
          <div
            ref={detailPanel}
            id="tester-report-details"
            className="min-w-0 scroll-mt-24 p-4 sm:p-6"
            aria-live="polite"
          >
            {selected === null ? (
              <div className="flex min-h-[250px] flex-col items-center justify-center gap-3 text-center text-slate-500">
                <MessageSquare size={28} />
                <p className="text-sm">
                  Wähle eine Meldung, um Details,
                  <br />
                  Antworten und ihren Verlauf zu lesen.
                </p>
              </div>
            ) : detailError ? (
              <p role="alert" className="text-sm text-red-300">
                {detailError}
              </p>
            ) : !detail ? (
              <div role="status" className="flex justify-center py-20">
                <Loader2 className="animate-spin text-sky-300" />
                <span className="sr-only">Details werden geladen</span>
              </div>
            ) : (
              <FeedbackDetail
                entry={detail}
                owner={owner}
                canDelete={canDelete}
                onDelete={async (id) => {
                  const deleted = await mutate(() => api.testerDelete(id));
                  if (deleted) {
                    setSelected(null);
                    setDetail(null);
                    setOffset(0);
                    toast.success("Bug gelöscht.");
                  }
                }}
                busy={busy}
                mutate={mutate}
                select={setSelected}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function FeedbackDetail({
  entry,
  owner,
  canDelete,
  onDelete,
  busy,
  mutate,
  select,
}: {
  entry: FeedbackEntry;
  owner: boolean;
  canDelete: boolean;
  onDelete: (id: number) => Promise<void>;
  busy: boolean;
  mutate: (action: () => Promise<unknown>) => Promise<boolean>;
  select: (id: number) => void;
}) {
  const locale = useWebsiteLocale();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reply, setReply] = useState("");
  const [ownerState, setOwnerState] = useState(entry.state);
  const [ownerPriority, setOwnerPriority] = useState(entry.priority);
  const [duplicate, setDuplicate] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    setReply("");
    setConfirmDelete(false);
    setNote("");
    setDuplicate("");
  }, [entry.id]);
  useEffect(() => {
    setOwnerState(entry.state);
    setOwnerPriority(entry.priority);
  }, [entry.id, entry.state, entry.priority]);
  return (
    <div className="space-y-6">
      <header>
        <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span>
            #{entry.id} · {entry.kind === "bug" ? "Bug" : "Idee"}
          </span>
          <StateBadge value={entry.state} />
        </div>
        <h3 className="break-words text-lg font-semibold text-white">
          {entry.title}
        </h3>
        <p className="mt-2 text-xs text-slate-500">
          Gemeldet am {testerDate(entry.at, locale)}
          {owner && ` · ${entry.user_name || entry.user_id}`}
        </p>
        <p className="mt-2 text-xs text-slate-400">
          {entry.area}
          {entry.assignee && ` · Zuständig: ${entry.assignee}`}
        </p>
      </header>
      {entry.release_commit && (
        <Link
          className="inline-flex items-center gap-2 text-xs text-sky-300 hover:text-sky-200"
          href={changeHref(entry.release_commit)}
        >
          <ExternalLink size={13} />
          Getestete Änderung {entry.release_commit.slice(0, 7)}
        </Link>
      )}
      <div className="space-y-4">
        {[
          ["Schritte zum Wiederholen", entry.steps],
          ["Erwartetes Ergebnis", entry.expected],
          ["Tatsächliches Ergebnis", entry.actual],
          [
            entry.kind === "idea" ? "Vorschlag" : "Weitere Hinweise",
            entry.body,
          ],
          ["Gerät und Umgebung", entry.environment],
        ]
          .filter(([, text]) => Boolean(text))
          .map(([label, text]) => (
            <section key={label}>
              <h4 className="mb-2 text-xs font-medium text-slate-500">
                {label}
              </h4>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">
                {text}
              </p>
            </section>
          ))}
      </div>
      {entry.screenshot_url?.startsWith("https://") && (
        <a
          href={entry.screenshot_url}
          target="_blank"
          rel="noopener noreferrer"
          className={TESTER_BUTTON}
        >
          <ExternalLink size={14} />
          Screenshot öffnen
        </a>
      )}
      {entry.duplicate_of && (
        <button
          className="text-xs text-sky-300"
          onClick={() => select(entry.duplicate_of!)}
        >
          Duplikat von #{entry.duplicate_of} ansehen
        </button>
      )}
      <button
        className={cn(
          TESTER_BUTTON,
          entry.voted && "border-sky-400/40 text-sky-300",
        )}
        disabled={busy}
        onClick={() => mutate(() => api.testerVote(entry.id))}
      >
        <ThumbsUp size={14} />
        {entry.voted ? "Zustimmung zurücknehmen" : "Betrifft mich auch"} ·{" "}
        {entry.votes}
      </button>
      {canDelete && entry.kind === "bug" && (
        <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.03] p-4">
          {confirmDelete ? (
            <>
              <p className="text-sm font-medium text-red-200">
                Bug #{entry.id} endgültig löschen?
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Die Meldung, Antworten und Stimmen werden entfernt. Verknüpfte
                Duplikate werden wieder geöffnet.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  disabled={busy}
                  onClick={() => void onDelete(entry.id)}
                  className={cn(TESTER_BUTTON, "text-red-300")}
                >
                  <Trash2 size={14} />
                  Endgültig löschen
                </button>
                <button
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                  className={TESTER_BUTTON}
                >
                  Abbrechen
                </button>
              </div>
            </>
          ) : (
            <button
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
              className={cn(TESTER_BUTTON, "text-red-300")}
            >
              <Trash2 size={14} />
              Bug löschen
            </button>
          )}
        </div>
      )}
      {owner && (
        <details className="rounded-xl border border-slate-800 p-4">
          <summary className="flex cursor-pointer items-center justify-between text-sm font-medium text-slate-200">
            Bearbeitung & Zuständigkeit
            <ChevronDown size={14} />
          </summary>
          <fieldset disabled={busy} className="mt-4 space-y-3">
            <legend className="sr-only">Meldung bearbeiten</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Bearbeitungsstand
                <WebsiteSelect
                  className={TESTER_FIELD}
                  value={ownerState}
                  onChange={(event) => setOwnerState(event.target.value)}
                >
                  {Object.entries(FEEDBACK_STATES).map(([value, state]) => (
                    <option value={value} key={value}>
                      {state.label}
                    </option>
                  ))}
                </WebsiteSelect>
              </label>
              {entry.kind === "bug" && (
                <label className={labelClass}>
                  Priorität
                  <WebsiteSelect
                    className={TESTER_FIELD}
                    value={ownerPriority}
                    onChange={(event) => setOwnerPriority(event.target.value)}
                  >
                    {Object.entries(FEEDBACK_PRIORITIES).map(
                      ([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ),
                    )}
                  </WebsiteSelect>
                </label>
              )}
            </div>
            <label className={labelClass}>
              Duplikat von Meldung (optional)
              <input
                type="number"
                min={1}
                className={TESTER_FIELD}
                value={duplicate}
                onChange={(event) => setDuplicate(event.target.value)}
                placeholder="Meldungsnummer"
              />
            </label>
            <label className={labelClass}>
              Vermerk im Verlauf (optional)
              <textarea
                maxLength={2000}
                rows={2}
                className={TESTER_FIELD}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                className={TESTER_BUTTON}
                onClick={async () => {
                  if (
                    await mutate(() =>
                      api.testerUpdate(entry.id, {
                        state: ownerState,
                        priority:
                          entry.kind === "bug" ? ownerPriority : "normal",
                        note,
                        ...(duplicate
                          ? { duplicate_of: Number(duplicate) }
                          : {}),
                      }),
                    )
                  ) {
                    setNote("");
                    setDuplicate("");
                  }
                }}
              >
                Änderungen speichern
              </button>
              <button
                className={TESTER_BUTTON}
                onClick={() =>
                  mutate(() =>
                    api.testerUpdate(entry.id, {
                      assignee: entry.assignee ? "" : "me",
                    }),
                  )
                }
              >
                {entry.assignee ? "Zuständigkeit lösen" : "Übernehmen"}
              </button>
            </div>
          </fieldset>
        </details>
      )}
      <section className="border-t border-slate-800 pt-5">
        <h4 className="mb-4 text-sm font-semibold text-slate-200">
          Antworten & Verlauf
        </h4>
        <ol className="space-y-4 border-l border-slate-700 pl-4">
          <li>
            <p className="text-xs text-slate-500">
              {testerDate(entry.at, locale)}
            </p>
            <p className="mt-1 text-sm text-slate-300">Meldung eingereicht.</p>
          </li>
          {entry.log?.map((item) => (
            <li key={item.id}>
              <p className="text-xs text-slate-500">
                {testerDate(item.at, locale)} ·{" "}
                {item.author === entry.user_id ? "Melder" : "Team"}
                {item.kind !== "comment" && " · Änderung"}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">
                {item.text}
              </p>
            </li>
          ))}
        </ol>
        <form
          className="mt-5 space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              reply.trim() &&
              (await mutate(() => api.testerComment(entry.id, reply.trim())))
            )
              setReply("");
          }}
        >
          <label className={labelClass}>
            Antwort oder weitere Informationen
            <textarea
              required
              maxLength={2000}
              rows={3}
              className={TESTER_FIELD}
              value={reply}
              disabled={busy}
              onChange={(event) => setReply(event.target.value)}
              placeholder="Eine Rückfrage beantworten oder weitere Hinweise ergänzen …"
            />
          </label>
          <button className={TESTER_BUTTON} disabled={busy || !reply.trim()}>
            <Send size={14} />
            Antwort senden
          </button>
        </form>
      </section>
    </div>
  );
}

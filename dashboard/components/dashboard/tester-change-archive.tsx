"use client";

import { WebsiteSelect } from "@/components/ui/website-select";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  History,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";
import { ChangeTimeline } from "@/components/dashboard/tester-changes";
import {
  changeHref,
  testerDate,
  TESTER_CHANGELOG_PATH,
  TESTER_BUTTON,
  TESTER_CARD,
  TESTER_FIELD,
  type ChangeArchive,
  type ChangeEntry,
} from "@/lib/tester";

const KINDS = {
  feat: "Neue Funktionen",
  fix: "Fehler behoben",
  perf: "Verbesserungen",
  refactor: "Umbauten",
  docs: "Dokumentation",
  style: "Darstellung",
  chore: "Sonstige Arbeiten",
  build: "Build",
  ci: "Automatisierung",
  test: "Tests",
};

export function TesterChangeArchive() {
  useWebsiteLocale();
  const [archive, setArchive] = useState<ChangeArchive | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [order, setOrder] = useState("desc");
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const limit = 30;
  useEffect(() => {
    const timeout = setTimeout(() => {
      setSearch(query);
      setOffset(0);
    }, 300);
    return () => clearTimeout(timeout);
  }, [query]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .testerChangelog(limit, { offset, order, query: search, kind })
      .then((result) => {
        if (active) setArchive(result);
      })
      .catch((err: Error) => {
        if (active)
          setError(err.message || "Der Verlauf konnte nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [offset, order, search, kind, revision]);
  return (
    <>
      <Link
        href="/dashboard/admin#tester"
        className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
      >
        <ArrowLeft size={16} />
        Zum Tester-Bereich
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-sky-300">
            CloudTIX · Änderungen
          </p>
          <h1 className="text-3xl font-semibold text-white">
            Der vollständige Verlauf
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">
            Vom ersten Eintrag bis heute. Jede Änderung hat eine eigene Seite,
            eine Zeitangabe und einen Link zum Teilen.
          </p>
        </div>
        <button
          className={TESTER_BUTTON}
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCw size={15} />
          Aktualisieren
        </button>
      </header>
      <section className={cn(TESTER_CARD, "p-4 sm:p-6")}>
        <div className="grid gap-3 md:grid-cols-[1fr_200px_210px]">
          <label className="relative">
            <span className="sr-only">Im gesamten Verlauf suchen</span>
            <Search
              size={16}
              className="absolute left-3 top-3 text-slate-500"
            />
            <input
              className={cn(TESTER_FIELD, "pl-10")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Titel oder vollständigen Text suchen …"
              maxLength={200}
            />
          </label>
          <WebsiteSelect
            aria-label="Änderungstyp"
            className={TESTER_FIELD}
            value={kind}
            onChange={(event) => {
              setKind(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Alle Änderungen</option>
            {Object.entries(KINDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </WebsiteSelect>
          <WebsiteSelect
            aria-label="Reihenfolge"
            className={TESTER_FIELD}
            value={order}
            onChange={(event) => {
              setOrder(event.target.value);
              setOffset(0);
            }}
          >
            <option value="desc">Neueste zuerst</option>
            <option value="asc">Von Anfang an lesen</option>
          </WebsiteSelect>
        </div>
        <div className="mb-5 mt-4 flex items-center gap-2 text-xs text-slate-500">
          <History size={13} />
          {archive
            ? `${archive.total} ${search || kind ? "passende" : "archivierte"} Änderungen`
            : "Archiv wird geladen"}
        </div>
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        ) : loading ? (
          <div role="status" className="flex justify-center py-16">
            <Loader2 className="animate-spin text-sky-300" />
            <span className="sr-only">Änderungen werden geladen</span>
          </div>
        ) : archive?.entries.length ? (
          <ChangeTimeline entries={archive.entries} />
        ) : (
          <p className="py-10 text-center text-sm text-slate-400">
            {search || kind
              ? "Keine Änderungen für diese Suche gefunden."
              : "Noch keine Änderungen im Archiv."}
          </p>
        )}
        {archive && !error && (
          <nav
            aria-label="Verlaufseiten"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4"
          >
            <button
              className={TESTER_BUTTON}
              disabled={loading || offset === 0}
              onClick={() => setOffset(Math.max(0, offset - limit))}
            >
              <ArrowLeft size={15} />
              Zurück
            </button>
            <span className="text-xs text-slate-500">
              Seite {Math.floor(offset / limit) + 1} von{" "}
              {Math.max(1, Math.ceil(archive.total / limit))}
            </span>
            <button
              className={TESTER_BUTTON}
              disabled={loading || !archive.has_more}
              onClick={() => setOffset(offset + limit)}
            >
              Weiter
              <ArrowRight size={15} />
            </button>
          </nav>
        )}
      </section>
    </>
  );
}

export function TesterChangeDetail({ commit }: { commit: string }) {
  const locale = useWebsiteLocale();
  const [entry, setEntry] = useState<ChangeEntry | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    setEntry(null);
    setError("");
    api
      .testerChangeDetail(commit)
      .then((result) => {
        if (active) setEntry(result);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [commit]);
  return (
    <>
      <Link
        href={TESTER_CHANGELOG_PATH}
        className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
      >
        <ArrowLeft size={16} />
        Zum vollständigen Verlauf
      </Link>
      {error ? (
        <div role="alert" className={cn(TESTER_CARD, "p-6 text-red-300")}>
          {error}
        </div>
      ) : !entry ? (
        <div role="status" className="flex justify-center py-24">
          <Loader2 className="animate-spin text-sky-300" />
          <span className="sr-only">Änderung wird geladen</span>
        </div>
      ) : (
        <>
          <article className={cn(TESTER_CARD, "overflow-hidden")}>
            <header className="border-b border-slate-800 p-5 sm:p-8">
              <p className="mb-3 flex flex-wrap gap-3 text-xs text-sky-300">
                <span>{entry.kind_label}</span>
                {entry.scope && <span>{entry.scope}</span>}
                <time
                  className="text-slate-400"
                  dateTime={new Date(entry.at * 1000).toISOString()}
                >
                  {testerDate(entry.at, locale)}
                </time>
              </p>
              <h1 className="break-words text-2xl font-semibold leading-snug text-white sm:text-3xl">
                {entry.summary}
              </h1>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  className={TESTER_BUTTON}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(window.location.href);
                      setCopied(true);
                      toast.success("Link kopiert");
                    } catch {
                      toast.error("Der Link konnte nicht kopiert werden.");
                    }
                  }}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}Link
                  kopieren
                </button>
                <Link
                  href={`/dashboard/admin?change=${entry.id}#tester`}
                  className={TESTER_BUTTON}
                >
                  Fehler dazu melden
                </Link>
                <span className="font-mono text-xs text-slate-500">
                  {entry.commit}
                </span>
              </div>
              <p className="mt-4 break-all text-xs text-slate-500">
                {typeof window !== "undefined"
                  ? new URL(changeHref(entry.id), window.location.origin).href
                  : changeHref(entry.id)}
              </p>
            </header>
            <div className="p-5 sm:p-8">
              {entry.breaking && (
                <p className="mb-6 rounded-xl border border-orange-400/20 bg-orange-400/5 p-4 text-sm text-orange-300">
                  Diese Änderung enthält eine Umstellung. Lies die Hinweise
                  vollständig, bevor du sie ausprobierst.
                </p>
              )}
              <h2 className="mb-4 text-xs font-semibold uppercase tracking-widest text-slate-500">
                Vollständiger Änderungsbericht
              </h2>
              <div className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-300">
                {entry.body?.trim() ||
                  "Für diese Änderung wurde kein zusätzlicher Beschreibungstext hinterlegt. Der vollständige Änderungstitel steht oben."}
              </div>
            </div>
          </article>
          <nav
            aria-label="Benachbarte Änderungen"
            className="flex flex-wrap justify-between gap-3"
          >
            {entry.previous ? (
              <Link className={TESTER_BUTTON} href={changeHref(entry.previous)}>
                <ArrowLeft size={15} />
                Vorherige Änderung
              </Link>
            ) : (
              <span />
            )}
            {entry.next && (
              <Link className={TESTER_BUTTON} href={changeHref(entry.next)}>
                Nächste Änderung
                <ArrowRight size={15} />
              </Link>
            )}
          </nav>
        </>
      )}
    </>
  );
}

"use client";
import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  FlaskConical,
  Gem,
  History,
  Loader2,
  RefreshCw,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import {
  TESTER_CARD,
  TESTER_BUTTON,
  TESTER_CHANGELOG_PATH,
  testerDate,
  type ChangeArchive,
  type TesterStatus,
} from "@/lib/tester";
import { ChangeTimeline } from "@/components/dashboard/tester-changes";
import { TesterBugs } from "@/components/dashboard/tester-bugs";

type TesterMember = {
  user_id: string;
  granted_at: number;
  other_roles?: string[];
};

export function TesterPanel() {
  const locale = useWebsiteLocale();
  const [status, setStatus] = useState<TesterStatus | null>(null);
  const [archive, setArchive] = useState<ChangeArchive | null>(null);
  const [members, setMembers] = useState<TesterMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [archiveError, setArchiveError] = useState("");
  const [membersError, setMembersError] = useState("");
  const load = useCallback(async () => {
    setRefreshing(true);
    const [access, changes] = await Promise.allSettled([
      api.testerStatus(),
      api.testerChangelog(5),
    ]);
    if (access.status === "fulfilled") {
      setStatus(access.value);
      setAccessError("");
      if (access.value.owner) {
        try {
          const result = await api.testerMembers();
          setMembers(result.members || []);
          setMembersError("");
        } catch (err) {
          setMembersError(
            err instanceof Error
              ? err.message
              : "Die Tester-Liste konnte nicht geladen werden.",
          );
        }
      } else {
        setMembers([]);
      }
    } else {
      setAccessError(
        access.reason?.message || "Der Zugang konnte nicht geprüft werden.",
      );
    }
    if (changes.status === "fulfilled") {
      setArchive(changes.value);
      setArchiveError("");
    } else {
      setArchiveError(
        changes.reason?.message ||
          "Die Änderungen konnten nicht geladen werden.",
      );
    }
    setLoading(false);
    setRefreshing(false);
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);
  if (loading)
    return (
      <div role="status" className="grid min-h-[300px] place-items-center">
        <Loader2 className="animate-spin text-sky-300" />
        <span className="sr-only">Tester-Bereich wird geladen</span>
      </div>
    );
  if (accessError || !status?.tester)
    return (
      <div className={cn(TESTER_CARD, "p-6")} role="alert">
        <h2 className="font-semibold text-white">
          Tester-Bereich nicht verfügbar
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          {accessError || "Für diesen Bereich brauchst du die Tester-Rolle."}
        </p>
        <button
          className={cn(TESTER_BUTTON, "mt-4")}
          disabled={refreshing}
          onClick={load}
        >
          Zugang erneut prüfen
        </button>
      </div>
    );
  return (
    <div className="space-y-8">
      <DashboardReloadAction onReload={load} label="Tester-Bereich aktualisieren" />

      <header
        className={cn(TESTER_CARD, "relative overflow-hidden p-5 sm:p-7")}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-sky-400/20 bg-sky-400/10 text-sky-300">
              <FlaskConical size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-sky-300">
                CloudTIX · {status.role_label || "Tester"}
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-white">
                Ausprobieren. Melden. Verbessern.
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">
                Entdecke die neuesten Änderungen, lies jeden Bericht vollständig
                und begleite deine Meldungen bis zur Lösung.
              </p>
            </div>
          </div>
          <button
            className={TESTER_BUTTON}
            disabled={refreshing}
            onClick={load}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            Aktualisieren
          </button>
        </div>
        <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-800 pt-4 text-xs text-slate-400">
          <span className="inline-flex items-center gap-2">
            <History size={14} />
            {archive?.total ?? "—"} Änderungen im Archiv
          </span>
          {status.premium_bypass && (
            <span className="inline-flex items-center gap-2 text-amber-300">
              <Gem size={14} />
              Premium & Early Access mit deiner Tester-Rolle freigeschaltet
            </span>
          )}
          <span className="sm:ml-auto">
            {status.owner
              ? "Owner sehen alle Meldungen"
              : "Deine Meldungen bleiben für andere Tester privat"}
          </span>
        </div>
      </header>
      <section
        className={cn(TESTER_CARD, "p-4 sm:p-6")}
        aria-labelledby="tester-latest-heading"
      >
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3
              id="tester-latest-heading"
              className="text-lg font-semibold text-white"
            >
              Die letzten fünf Änderungen
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Neueste zuerst · mit Datum und Uhrzeit · vollständige Berichte im
              Archiv
            </p>
          </div>
          <Link className={TESTER_BUTTON} href={TESTER_CHANGELOG_PATH}>
            Gesamten Verlauf öffnen
            <ArrowUpRight size={15} />
          </Link>
        </div>
        {archiveError ? (
          <p
            role="alert"
            className="rounded-xl bg-red-400/5 p-4 text-sm text-red-300"
          >
            {archiveError}
          </p>
        ) : archive?.entries.length ? (
          <ChangeTimeline entries={archive.entries.slice(0, 5)} />
        ) : (
          <p className="py-6 text-sm text-slate-400">
            Noch keine Änderungen im Archiv. Neue Einträge erscheinen hier
            automatisch.
          </p>
        )}
      </section>
      <TesterBugs
        owner={status.owner}
        canDelete={status.can_delete}
        changes={archive?.entries || []}
      />
      {status.owner && (
        <details className={cn(TESTER_CARD, "p-4 sm:p-6")}>
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-200">
            <Users size={16} />
            Tester-Zugänge
            <span className="ml-auto text-xs font-normal text-slate-500">
              {members.length} Personen
            </span>
          </summary>
          <div className="mt-4 space-y-3">
            <p className="text-xs leading-relaxed text-slate-400">
              Die Tester-Rolle schaltet diesen Bereich und Premium frei. Rollen
              kannst du in der Teamverwaltung ändern.
            </p>
            {membersError ? (
              <p role="alert" className="text-sm text-red-300">
                {membersError}
              </p>
            ) : !members.length ? (
              <p className="text-sm text-slate-500">
                Noch keine Tester zugewiesen.
              </p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {members.map((member) => (
                  <li
                    key={member.user_id}
                    className="flex flex-wrap justify-between gap-2 py-3 text-xs"
                  >
                    <span className="font-mono text-slate-300">
                      {member.user_id}
                    </span>
                    <span className="text-slate-500">
                      Seit {testerDate(member.granted_at, locale)}
                      {member.other_roles?.length
                        ? ` · ${member.other_roles.join(", ")}`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/dashboard/admin#dashusers" className={TESTER_BUTTON}>
              Rollen verwalten
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </details>
      )}
    </div>
  );
}

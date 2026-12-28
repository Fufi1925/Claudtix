"use client";

/** Das vollständige Änderungsarchiv und die Einzelberichte. */

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Link2 } from "lucide-react";
import { api } from "@/lib/api";
import { number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { ChangeTimeline } from "@/components/dashboard/tester-changes";
import { changeHref, testerDate, TESTER_CHANGELOG_PATH, type ChangeArchive, type ChangeEntry } from "@/lib/tester";
import { DashboardReloadAction, DashboardTabFrame } from "./dashboard-page-header";
import { Button, copyText, Empty, Loaded, Notice, Pager, SearchField, Section, Segmented, Select, Toolbar, useResource } from "./admin-ui";

const KINDS = { feat: "Neue Funktionen", fix: "Fehler behoben", perf: "Verbesserungen", refactor: "Umbauten", docs: "Dokumentation", style: "Darstellung", chore: "Sonstige Arbeiten", build: "Build", ci: "Automatisierung", test: "Tests" };
const LIMIT = 30;

export function TesterChangeArchive() {
  useWebsiteLocale();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("all");
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  useEffect(() => { const timer = setTimeout(() => { setSearch(query.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [query]);
  const load = useCallback(() => api.testerChangelog(LIMIT, { offset: (page - 1) * LIMIT, order, query: search, kind: kind === "all" ? "" : kind }) as Promise<ChangeArchive>, [page, order, search, kind]);
  const resource = useResource(load);
  return <>
    <Link href="/dashboard/admin#tester" className="adm-back"><ArrowLeft size={16} aria-hidden="true" />Tester</Link>
    <DashboardTabFrame eyebrow={null} title="Änderungsverlauf" description="Jede Änderung seit dem ersten Eintrag, mit vollständigem Bericht.">
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <Toolbar>
        <SearchField value={query} onChange={setQuery} placeholder="Titel oder Text suchen" />
        <Select aria-label="Art der Änderung" value={kind} onChange={(value) => { setKind(value); setPage(1); }} options={[{ value: "all", label: "Alle Änderungen" }, ...Object.entries(KINDS).map(([value, label]) => ({ value, label }))]} />
        <Segmented label="Reihenfolge" value={order} onChange={(value) => { setOrder(value); setPage(1); }} options={[{ value: "desc", label: "Neueste zuerst" }, { value: "asc", label: "Von Anfang an" }]} />
      </Toolbar>
      <div>
        <Loaded resource={resource} rows={8}>{(archive) => <>
          <Section hint={<>{number(archive.total)} Änderungen</>} flush>{archive.entries.length ? <ChangeTimeline entries={archive.entries} /> : <Empty title="Keine Änderung gefunden" />}</Section>
          <Pager page={page} pages={Math.max(1, Math.ceil(archive.total / LIMIT))} busy={resource.busy} onPage={(next) => { setPage(next); window.scrollTo({ top: 0 }); }} />
        </>}</Loaded>
      </div>
    </DashboardTabFrame>
  </>;
}

export function TesterChangeDetail({ commit }: { commit: string }) {
  const locale = useWebsiteLocale();
  const load = useCallback(() => api.testerChangeDetail(commit) as Promise<ChangeEntry>, [commit]);
  const resource = useResource(load);
  return <>
    <Link href={TESTER_CHANGELOG_PATH} className="adm-back"><ArrowLeft size={16} aria-hidden="true" />Änderungsverlauf</Link>
    {!resource.data && <h1 className="sr-only">Änderung</h1>}
    <Loaded resource={resource} rows={6}>{(entry) => <article className="adm-article">
      <p className="adm-small adm-muted">{entry.kind_label}{entry.scope && ` · ${entry.scope}`} · <time dateTime={new Date(entry.at * 1000).toISOString()}>{testerDate(entry.at, locale)}</time> · <span className="adm-code" data-no-translate>{entry.commit}</span></p>
      <h1>{entry.summary}</h1>
      <div className="adm-actions" style={{ marginTop: 16 }}>
        <Link href={`/dashboard/admin?change=${entry.id}#tester`} className="adm-btn">Fehler dazu melden</Link>
        <Button icon={Link2} onClick={() => void copyText(new URL(changeHref(entry.id), window.location.origin).href, "Link kopiert")}>Link kopieren</Button>
      </div>
      {entry.breaking && <div style={{ marginTop: 20 }}><Notice tone="warn" title="Diese Änderung enthält eine Umstellung.">Lies den Bericht vollständig, bevor du sie ausprobierst.</Notice></div>}
      <div className="adm-prose">{entry.body?.trim() || "Zu dieser Änderung gibt es keinen weiteren Text."}</div>
      <nav aria-label="Benachbarte Änderungen" className="adm-block adm-actions">
        {entry.previous && <Link className="adm-btn" href={changeHref(entry.previous)}>Vorherige Änderung</Link>}
        {entry.next && <Link className="adm-btn" href={changeHref(entry.next)}>Nächste Änderung</Link>}
      </nav>
    </article>}</Loaded>
  </>;
}

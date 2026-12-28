"use client";

/** Alle Server, auf denen der Bot ist: suchen, eingrenzen, öffnen. */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Link2, UserPlus } from "lucide-react";
import { DEFAULT_SERVER_FILTERS, SERVER_SORTS, filterServers, type AdminServer, type ServerFilters } from "@/lib/admin-servers";
import { number } from "@/lib/admin-format";
import { Avatar, Button, Empty, IconButton, Pager, SearchField, Section, Segmented, Select, Status, Toolbar } from "./admin-ui";

const STATUS = ["all", "issues", "blacklisted", "unknown", "unavailable"] as const;
const PREMIUM = [{ value: "all", label: "Premium und Standard" }, { value: "premium", label: "Nur Premium" }, { value: "standard", label: "Nur Standard" }] as const;
const SIZE = [{ value: "all", label: "Alle Größen" }, { value: "small", label: "Unter 100 Mitglieder" }, { value: "medium", label: "100 bis 999" }, { value: "large", label: "Ab 1.000" }] as const;
const PAGE = 40;

/** Was an einem Server auffällt, das Wichtigste zuerst. */
export function ServerState({ server }: { server: AdminServer }) {
  if (server.blacklisted) return <Status tone="bad">Gesperrt</Status>;
  if (server.unavailable) return <Status tone="warn">Nicht erreichbar</Status>;
  if (!server.permissions.known) return <Status tone="warn">Rechte unbekannt</Status>;
  if (server.permissions.missing.length) return <Status tone="warn">{server.permissions.missing.length} fehlende Rechte</Status>;
  if (server.member_count > 20 && server.bot_ratio > 0.5) return <Status tone="warn">Hoher Bot-Anteil</Status>;
  return <Status tone="ok">In Ordnung</Status>;
}

export function ServerDirectory({ servers, busy, userId, invites, onInvite, onRole, onInstall }: {
  servers: AdminServer[]; busy: string | null; userId?: string; invites: Record<string, string>;
  onInvite: (server: AdminServer) => void; onRole: (server: AdminServer) => void; onInstall: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<ServerFilters>(DEFAULT_SERVER_FILTERS);
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState("");
  const cacheKey = userId ? `cloudtix.admin.server-directory.${userId}` : "";

  // Suche und Filter überstehen den Weg in die Einzelansicht und zurück.
  useEffect(() => {
    const next: ServerFilters = { ...DEFAULT_SERVER_FILTERS };
    let search = "";
    try {
      const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
      if (cached && cacheKey) {
        if (typeof cached.query === "string") search = cached.query.slice(0, 200);
        const value = cached.filters || {};
        if (SERVER_SORTS.some((sort) => sort.value === value.sort)) next.sort = value.sort;
        if (STATUS.includes(value.status)) next.status = value.status;
        if (PREMIUM.some((item) => item.value === value.premium)) next.premium = value.premium;
        if (SIZE.some((item) => item.value === value.size)) next.size = value.size;
      }
    } catch { /* Ohne Speicher beginnt die Liste ungefiltert. */ }
    setQuery(search); setFilters(next); setReady(cacheKey);
  }, [cacheKey]);
  useEffect(() => {
    if (!cacheKey || ready !== cacheKey) return;
    try { sessionStorage.setItem(cacheKey, JSON.stringify({ query, filters })); } catch { /* siehe oben */ }
  }, [cacheKey, ready, query, filters]);

  const visible = useMemo(() => filterServers(servers, query, filters), [servers, query, filters]);
  const counts = useMemo(() => Object.fromEntries(STATUS.map((status) => [status, filterServers(servers, "", { ...DEFAULT_SERVER_FILTERS, status }).length])), [servers]);
  const change = (patch: Partial<ServerFilters>) => { setFilters((old) => ({ ...old, ...patch })); setPage(1); };
  const filtered = Boolean(query) || filters.status !== "all" || filters.premium !== "all" || filters.size !== "all";
  const pages = Math.max(1, Math.ceil(visible.length / PAGE));
  const current = Math.min(page, pages);

  return (
    <div className="adm-stack">
      <Segmented label="Serverstatus" value={filters.status} onChange={(status) => change({ status })} options={[
        { value: "all", label: "Alle", count: counts.all },
        { value: "issues", label: "Prüfen", count: counts.issues },
        { value: "unknown", label: "Rechte unbekannt", count: counts.unknown },
        { value: "unavailable", label: "Nicht erreichbar", count: counts.unavailable },
        { value: "blacklisted", label: "Gesperrt", count: counts.blacklisted },
      ]} />
      <Toolbar>
        <SearchField value={query} onChange={(value) => { setQuery(value.slice(0, 200)); setPage(1); }} placeholder="Server, ID oder Besitzer" label="Server durchsuchen" />
        <Select aria-label="Premium" value={filters.premium} onChange={(premium) => change({ premium })} options={[...PREMIUM]} />
        <Select aria-label="Mitglieder" value={filters.size} onChange={(size) => change({ size })} options={[...SIZE]} />
        <Select aria-label="Sortierung" value={filters.sort} onChange={(sort) => change({ sort })} options={[...SERVER_SORTS]} />
      </Toolbar>
      <Section title={<span aria-live="polite">{number(visible.length)} Server</span>} flush actions={<>
        {filtered && <Button tone="plain" onClick={() => { setQuery(""); setFilters((old) => ({ ...DEFAULT_SERVER_FILTERS, sort: old.sort })); setPage(1); }}>Filter zurücksetzen</Button>}
        <Button icon={Link2} busy={busy === "install"} disabled={Boolean(busy)} onClick={onInstall}>Bot-Einladung kopieren</Button>
      </>}>
        {!visible.length ? <Empty title={servers.length ? "Kein Server passt" : "Der Bot meldet noch keinen Server"} /> : (
          <ul className="adm-fleet">
            {visible.slice((current - 1) * PAGE, current * PAGE).map((server) => (
              <li key={server.id}>
                <Link href={`/dashboard/admin/servers/${server.id}`} prefetch={false}>
                  <Avatar src={server.icon_url} name={server.name} size={40} square />
                  <span><b data-no-translate>{server.name}</b><small data-no-translate>{server.owner_name || server.owner_id}</small></span>
                </Link>
                <span className="adm-fleet-size"><b>{number(server.member_count)}</b><small>Mitglieder</small></span>
                <span className="adm-fleet-state"><ServerState server={server} />{server.premium && <small>Premium</small>}</span>
                <span className="adm-actions">
                  <IconButton icon={Link2} label={`Einladung für ${server.name} kopieren`} busy={busy === `invite-${server.id}`} disabled={Boolean(busy)} onClick={() => onInvite(server)} />
                  <IconButton icon={UserPlus} label={`Rolle auf ${server.name} vergeben`} disabled={Boolean(busy)} onClick={() => onRole(server)} />
                  <ChevronRight size={16} aria-hidden="true" />
                </span>
                {invites[server.id] && <a className="adm-link" href={invites[server.id]} target="_blank" rel="noopener noreferrer">{invites[server.id]}</a>}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Pager page={current} pages={pages} onPage={setPage} />
    </div>
  );
}

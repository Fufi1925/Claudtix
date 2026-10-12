"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  SlidersHorizontal,
  UserPlus,
  X,
} from "lucide-react";
import { PopoverLayer } from "@/components/ui/popover-layer";
import {
  DEFAULT_SERVER_FILTERS,
  SERVER_SORTS,
  filterServers,
  serverNumber,
  type AdminServer,
  type ServerFilters,
} from "@/lib/admin-servers";

type Props = {
  servers: AdminServer[];
  loading: boolean;
  error: string;
  busy: string;
  userId?: string;
  invites: Record<string, string>;
  onInvite: (server: AdminServer) => void;
  onRole: (server: AdminServer) => void;
  onReload: () => void;
  onInstall: () => void;
};
export function ServerDirectory({
  servers,
  loading,
  error,
  busy,
  userId,
  invites,
  onInvite,
  onRole,
  onReload,
  onInstall,
}: Props) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<ServerFilters>(DEFAULT_SERVER_FILTERS);
  const [draft, setDraft] = useState<ServerFilters>(DEFAULT_SERVER_FILTERS);
  const [open, setOpen] = useState(false);
  const [cacheReady, setCacheReady] = useState("");
  const anchor = useRef<HTMLButtonElement>(null);
  const firstFilter = useRef<HTMLButtonElement>(null);
  const id = useId();
  const cacheKey = userId ? `cloudtix.admin.server-directory.${userId}` : "";
  useEffect(() => {
    let next: ServerFilters = { ...DEFAULT_SERVER_FILTERS },
      search = "";
    try {
      const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
      if (cached && cacheKey) {
        if (typeof cached.query === "string")
          search = cached.query.slice(0, 200);
        const value = cached.filters || {};
        if (SERVER_SORTS.some((sort) => sort.value === value.sort))
          next.sort = value.sort;
        if (
          ["all", "issues", "blacklisted", "unknown", "unavailable"].includes(
            value.status,
          )
        )
          next.status = value.status;
        if (["all", "premium", "standard"].includes(value.premium))
          next.premium = value.premium;
        if (["all", "small", "medium", "large"].includes(value.size))
          next.size = value.size;
      }
    } catch {}
    setQuery(search);
    setFilters(next);
    setCacheReady(cacheKey);
  }, [cacheKey]);
  useEffect(() => {
    if (!cacheKey || cacheReady !== cacheKey) return;
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ query, filters }));
    } catch {}
  }, [cacheKey, cacheReady, query, filters]);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => firstFilter.current?.focus());
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") anchor.current?.focus();
    };
    document.addEventListener("keydown", escape);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const visible = useMemo(
    () => filterServers(servers, query, filters),
    [servers, query, filters],
  );
  const count = Object.entries(filters).filter(
    ([key, value]) =>
      value !== DEFAULT_SERVER_FILTERS[key as keyof ServerFilters],
  ).length;
  const reset = () => {
    setQuery("");
    setFilters({ ...DEFAULT_SERVER_FILTERS });
  };
  const choices = (
    key: keyof ServerFilters,
    values: Array<[string, string]>,
  ) => (
    <div className="ct-fleet-filter-choices">
      {values.map(([value, label]) => (
        <button
          type="button"
          key={value}
          aria-pressed={draft[key] === value}
          onClick={() => setDraft((current) => ({ ...current, [key]: value }))}
        >
          {label}
          {draft[key] === value && <Check size={13} />}
        </button>
      ))}
    </div>
  );

  return (
    <div className="ct-fleet-directory">
      <div className="ct-fleet-intro">
        <p>
          Alle Discord-Server, auf denen CloudTIX installiert ist. Öffne einen
          Server für seine Informationen und Aktionen.
        </p>
        <button type="button" onClick={onInstall} disabled={Boolean(busy)}>
          <Link2 size={15} />
          Bot-Einladungslink
        </button>
      </div>
      <div className="ct-fleet-toolbar">
        <label className="ct-fleet-search">
          <Search size={18} />
          <input
            value={query}
            maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Server, ID oder Besitzer suchen …"
            aria-label="Server durchsuchen"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Suche löschen"
            >
              <X size={16} />
            </button>
          )}
        </label>
        <div className="ct-fleet-toolbar-actions">
          <button
            type="button"
            onClick={onReload}
            disabled={loading || Boolean(busy)}
            aria-label="Serverliste aktualisieren"
            title="Aktualisieren"
          >
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
          </button>
          <button
            ref={anchor}
            type="button"
            onClick={() => {
              setDraft({ ...filters });
              setOpen((value) => !value);
            }}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={id}
          >
            <SlidersHorizontal size={16} />
            Filter{count > 0 && <b>{count}</b>}
          </button>
        </div>
      </div>
      <PopoverLayer
        anchor={anchor}
        open={open}
        onClose={close}
        align="end"
        width={350}
        maxHeight={620}
        minHeight={0}
        className="ct-fleet-filter"
      >
        <div
          id={id}
          role="dialog"
          aria-labelledby={`${id}-title`}
          className="ct-fleet-filter-body"
        >
          <header>
            <h2 id={`${id}-title`}>Server filtern</h2>
            <button
              ref={firstFilter}
              type="button"
              onClick={() => {
                close();
                anchor.current?.focus();
              }}
              aria-label="Filter schließen"
            >
              <X size={18} />
            </button>
          </header>
          <div className="ct-fleet-filter-scroll">
            <fieldset>
              <legend>Sortierung</legend>
              {choices(
                "sort",
                SERVER_SORTS.map((sort) => [sort.value, sort.label]),
              )}
            </fieldset>
            <fieldset>
              <legend>Status</legend>
              {choices("status", [
                ["all", "Alle Server"],
                ["issues", "Prüfen"],
                ["blacklisted", "Gesperrt"],
                ["unknown", "Rechte unbekannt"],
                ["unavailable", "Nicht erreichbar"],
              ])}
            </fieldset>
            <fieldset>
              <legend>Premium</legend>
              {choices("premium", [
                ["all", "Alle"],
                ["premium", "Premium"],
                ["standard", "Standard"],
              ])}
            </fieldset>
            <fieldset>
              <legend>Mitglieder</legend>
              {choices("size", [
                ["all", "Alle Größen"],
                ["small", "Unter 100"],
                ["medium", "100 bis 999"],
                ["large", "Ab 1.000"],
              ])}
            </fieldset>
          </div>
          <footer>
            <button
              type="button"
              onClick={() => setDraft({ ...DEFAULT_SERVER_FILTERS })}
            >
              Zurücksetzen
            </button>
            <button
              type="button"
              className="ct-fleet-primary"
              onClick={() => {
                setFilters({ ...draft });
                close();
                anchor.current?.focus();
              }}
            >
              Anwenden
            </button>
          </footer>
        </div>
      </PopoverLayer>
      <div className="ct-fleet-results" aria-live="polite">
        <p>
          {loading
            ? "Server werden geladen …"
            : error
              ? "Serverdaten nicht verfügbar"
              : `${serverNumber(visible.length)} von ${serverNumber(servers.length)} Servern`}
          {!loading && !error && (
            <span>
              {" "}
              ·{" "}
              {SERVER_SORTS.find((sort) => sort.value === filters.sort)?.label}
            </span>
          )}
        </p>
        {(count > 0 || query) && (
          <button type="button" onClick={reset}>
            Alle Filter zurücksetzen
          </button>
        )}
      </div>
      {error ? (
        <div role="alert" className="ct-fleet-empty">
          <Shield size={26} />
          <h2>Server konnten nicht geladen werden</h2>
          <p>{error}</p>
          <button type="button" onClick={onReload}>
            Erneut versuchen
          </button>
        </div>
      ) : loading ? (
        <div className="ct-fleet-empty" role="status">
          <Loader2 size={24} className="animate-spin" />
          <p>Server werden geladen …</p>
        </div>
      ) : !visible.length ? (
        <div className="ct-fleet-empty">
          <Search size={26} />
          <h2>
            {servers.length ? "Keine passenden Server" : "Noch keine Server"}
          </h2>
          <p>
            {servers.length
              ? "Passe deine Suche oder Filter an."
              : "Aktuell meldet der Bot keine verbundenen Server."}
          </p>
          {servers.length > 0 && (
            <button type="button" onClick={reset}>
              Filter zurücksetzen
            </button>
          )}
        </div>
      ) : (
        <section className="ct-fleet-list" aria-label="Verbundene Server">
          {visible.map((server) => (
            <article className="ct-fleet-row" key={server.id}>
              <Link
                className="ct-fleet-identity"
                href={`/dashboard/admin/servers/${server.id}`}
                title={`Informationen zu ${server.name}`}
              >
                {server.icon_url ? (
                  <img src={server.icon_url} alt="" width={46} height={46} />
                ) : (
                  <span className="ct-fleet-icon">
                    <Shield size={22} />
                  </span>
                )}
                <span>
                  <strong data-no-translate>{server.name}</strong>
                  <small>
                    Besitzer:{" "}
                    <span data-no-translate>
                      {server.owner_name || server.owner_id}
                    </span>
                  </small>
                  <code>{server.id}</code>
                </span>
              </Link>
              <div className="ct-fleet-numbers">
                <b>{serverNumber(server.member_count)}</b>
                <span>Mitglieder</span>
                <small>
                  {serverNumber(server.channel_count)} Kanäle ·{" "}
                  {serverNumber(server.role_count)} Rollen
                </small>
              </div>
              <div className="ct-fleet-state">
                {server.blacklisted && (
                  <span data-state="danger">Gesperrt</span>
                )}
                {server.unavailable && (
                  <span data-state="warning">Nicht erreichbar</span>
                )}
                {!server.permissions.known ? (
                  <span data-state="warning">Rechte unbekannt</span>
                ) : server.permissions.missing.length > 0 ? (
                  <span data-state="warning">
                    {server.permissions.missing.length} fehlende Rechte
                  </span>
                ) : (
                  <span>Rechte erfasst</span>
                )}
                {server.premium && <span>Premium</span>}
                {server.member_count > 20 && server.bot_ratio > 0.5 && (
                  <span data-state="warning">Hoher Bot-Anteil</span>
                )}
              </div>
              <div className="ct-fleet-row-actions">
                <button
                  type="button"
                  onClick={() => onInvite(server)}
                  disabled={Boolean(busy)}
                  aria-label={`Einladung für ${server.name} kopieren`}
                  title="Einladung kopieren"
                >
                  {busy === `invite-${server.id}` ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <Link2 size={17} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onRole(server)}
                  disabled={Boolean(busy)}
                  aria-label={`Rollen auf ${server.name} vergeben`}
                  title="Rollen vergeben"
                >
                  <UserPlus size={17} />
                </button>
                <Link href={`/dashboard/admin/servers/${server.id}`}>
                  Details
                  <ChevronRight size={16} />
                </Link>
              </div>
              {invites[server.id] && (
                <div className="ct-fleet-row-invite">
                  <Check size={14} />
                  <a
                    href={invites[server.id]}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {invites[server.id]}
                  </a>
                  <ArrowUpRight size={13} />
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

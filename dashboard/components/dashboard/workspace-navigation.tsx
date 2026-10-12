"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Clock3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Gem,
  Home,
  LifeBuoy,
  Pin,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BRAND_LOGO } from "@/lib/brand";
import { guildModuleFromHref } from "@/lib/guild-modules";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";

type Destination = {
  name: string;
  href: string;
  icon: React.ElementType;
  highlight?: boolean;
  notification?: number;
  children?: Destination[];
};
export type WorkspaceNavigationItem =
  | Destination
  | { name: string; items: Destination[] };

export function WorkspaceNavigation({
  items,
  guildId,
  guild,
  moduleStates,
  mobileOpen,
  onClose,
  userName,
  userId,
  role,
  premium,
  supportInvite,
  collapsed,
  onCollapsedChange,
}: {
  items: WorkspaceNavigationItem[];
  guildId: string | null;
  guild: { name: string; icon: string | null } | null;
  moduleStates: Record<string, boolean>;
  mobileOpen: boolean;
  onClose: () => void;
  userName: string;
  userId: string;
  role: string;
  premium: boolean;
  supportInvite: string;
  collapsed: boolean;
  onCollapsedChange: (value: boolean) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [favoriteRecord, setFavoriteRecord] = useState<{
    key: string;
    values: string[];
  }>({ key: "", values: [] });
  const [recentRecord, setRecentRecord] = useState<{
    key: string;
    values: string[];
  }>({ key: "", values: [] });
  const panel = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const storageKey = `cloudtix.workspace.favorites.${userId}`;
  const recentKey = `cloudtix.workspace.recent.${userId}`;
  const favorites =
    favoriteRecord.key === storageKey ? favoriteRecord.values : [];
  const recentIds = recentRecord.key === recentKey ? recentRecord.values : [];
  const collapseKey = `cloudtix.workspace.collapsed.${userId}`;
  const base = guildId ? `/dashboard/guild/${guildId}` : "/dashboard";
  const favoriteKey = (href: string) =>
    guildId && (href === base || href.startsWith(`${base}/`))
      ? `server:${href.slice(base.length) || "/"}`
      : `page:${href}`;
  const active = (href: string) =>
    pathname === href ||
    (href !== base && href !== "/dashboard" && pathname.startsWith(`${href}/`));
  const activeGroup = items.find(
    (item) => "items" in item && item.items.some((link) => active(link.href)),
  )?.name;

  useEffect(() => {
    const load = () => {
      try {
        const saved: unknown = JSON.parse(
          localStorage.getItem(storageKey) || "[]",
        );
        setFavoriteRecord({
          key: storageKey,
          values: Array.isArray(saved)
            ? saved
                .filter((value): value is string => typeof value === "string")
                .slice(0, 100)
            : [],
        });
        onCollapsedChange(localStorage.getItem(collapseKey) === "true");
      } catch {
        setFavoriteRecord({ key: storageKey, values: [] });
        onCollapsedChange(false);
      }
    };
    load();
    const sync = (event: StorageEvent) => {
      if (
        event.key === storageKey ||
        event.key === collapseKey ||
        event.key === null
      )
        load();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey, collapseKey, onCollapsedChange]);
  useEffect(() => {
    if (activeGroup)
      setExpanded((current) => ({ ...current, [activeGroup]: true }));
  }, [activeGroup]);
  useEffect(() => {
    setQuery("");
  }, [guildId]);
  const routeKey = favoriteKey(pathname);
  useEffect(() => {
    let saved: string[] = [];
    try {
      const value: unknown = JSON.parse(
        localStorage.getItem(recentKey) || "[]",
      );
      if (Array.isArray(value))
        saved = value.filter(
          (entry): entry is string => typeof entry === "string",
        );
    } catch {
      /* Navigation stays usable when browser storage is unavailable. */
    }
    const values = [
      routeKey,
      ...saved.filter((entry) => entry !== routeKey),
    ].slice(0, 6);
    setRecentRecord({ key: recentKey, values });
    try {
      localStorage.setItem(recentKey, JSON.stringify(values));
    } catch {}
  }, [recentKey, routeKey]);
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (event.target instanceof HTMLElement &&
          event.target.closest(
            'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]',
          ))
      )
        return;
      if (!mobileOpen && !window.matchMedia("(min-width: 1024px)").matches)
        return;
      event.preventDefault();
      onCollapsedChange(false);
      requestAnimationFrame(() => search.current?.focus());
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [mobileOpen, onCollapsedChange]);
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = requestAnimationFrame(() => {
      if (!document.body.hasAttribute("data-cloudy-guiding"))
        panel.current
          ?.querySelector<HTMLButtonElement>(".cloudtix-workspace-nav-close")
          ?.focus({ preventScroll: true });
    });
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const elements = Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not(:disabled), input:not(:disabled)",
        ) || [],
      ).filter(
        (element) =>
          element.getClientRects().length > 0 &&
          getComputedStyle(element).visibility !== "hidden",
      );
      const first = elements[0],
        last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const resized = () => {
      if (desktop.matches) onClose();
    };
    desktop.addEventListener("change", resized);
    document.addEventListener("keydown", keys);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", keys);
      desktop.removeEventListener("change", resized);
      previous?.focus();
    };
  }, [mobileOpen, onClose]);

  const toggleFavorite = (item: Destination) => {
    const key = favoriteKey(item.href);
    const pinned = favorites.includes(key);
    const next = pinned
      ? favorites.filter((value) => value !== key)
      : [...favorites, key];
    setFavoriteRecord({ key: storageKey, values: next });
    if (!pinned)
      requestAnimationFrame(() => {
        const scroll = panel.current?.querySelector<HTMLElement>(
          ".cloudtix-workspace-nav-scroll",
        );
        if (scroll) scroll.scrollTop = 0;
      });
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* Still usable when browser storage is disabled. */
    }
    toast.success(
      pinned ? `${item.name} aus Favoriten entfernt` : `${item.name} angepinnt`,
    );
  };
  const visit = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    onClose();
  };
  const toggleCollapsed = () => {
    const guided = document.body.hasAttribute("data-cloudy-guiding");
    if (!guided) setQuery("");
    if (window.matchMedia("(max-width: 1023px)").matches) {
      onClose();
      return;
    }
    onCollapsedChange(!collapsed);
    if (!guided)
      try {
        localStorage.setItem(collapseKey, String(!collapsed));
      } catch {
        /* Session preference remains available. */
      }
  };
  const normalizeSearch = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase();
  const needle = normalizeSearch(query.trim());
  const contexts = new Map<string, string>();
  const addContext = (item: Destination, context: string) => {
    contexts.set(item.href, context);
    item.children?.forEach((child) =>
      addContext(child, `${context} ${item.name}`),
    );
  };
  items.forEach((item) =>
    "items" in item
      ? item.items.forEach((link) => addContext(link, item.name))
      : addContext(item, ""),
  );
  const matches = (item: Destination) =>
    !needle ||
    normalizeSearch(
      `${item.name} ${contexts.get(item.href) || ""} ${item.href.split("/").pop()}`,
    ).includes(needle);
  const allLinks: Destination[] = [];
  const addLink = (item: Destination) => {
    if (
      item.name !== "Zurück zur Serverliste" &&
      !allLinks.some((link) => link.href === item.href)
    )
      allLinks.push(item);
    item.children?.forEach(addLink);
  };
  items.forEach((item) =>
    "items" in item ? item.items.forEach(addLink) : addLink(item),
  );
  const pinned = favorites.flatMap((key) => {
    const item = allLinks.find((link) => favoriteKey(link.href) === key);
    return item && matches(item) ? [item] : [];
  });
  const isPinned = (item: Destination) =>
    pinned.some((link) => link.href === item.href);
  const visible = items.flatMap<WorkspaceNavigationItem>((item) => {
    if (!("items" in item))
      return matches(item) &&
        !isPinned(item) &&
        item.name !== "Zurück zur Serverliste"
        ? [item]
        : [];
    const links = item.items.filter(
      (link) =>
        (!isPinned(link) || link.children?.some((child) => !isPinned(child))) &&
        (item.name.toLocaleLowerCase().includes(needle) || matches(link)),
    );
    return links.length ? [{ ...item, items: links }] : [];
  });
  const recent = recentIds
    .flatMap((key) => {
      const item = allLinks.find((link) => favoriteKey(link.href) === key);
      return item &&
        !active(item.href) &&
        !isPinned(item) &&
        !items.some((entry) => !("items" in entry) && entry.href === item.href)
        ? [item]
        : [];
    })
    .slice(0, 3);
  const primary = visible.filter(
    (item): item is Destination => !("items" in item),
  );
  const sections = visible.filter(
    (item): item is { name: string; items: Destination[] } => "items" in item,
  );
  const searchResults = allLinks.filter(matches);
  const navLink = (
    item: Destination,
    child = false,
    favorite = favorites.includes(favoriteKey(item.href)),
  ) => {
    const selected = active(item.href);
    const key = guildId ? guildModuleFromHref(item.href, guildId) : null;
    const state = key ? moduleStates[key] : undefined;
    return (
      <div
        key={item.href}
        className={`ct-workspace-nav-row ${child ? "is-child" : ""}`}
        data-active={selected}
      >
        <Link
          data-cloudy-nav-target
          data-cloudy-tour={
            item.href === "/dashboard/guilds"
              ? "servers"
              : item.href.endsWith("/premium")
                ? "premium"
                : undefined
          }
          href={item.href}
          onClick={visit}
          onKeyDown={(event) => {
            if (event.altKey && event.key.toLowerCase() === "p") {
              event.preventDefault();
              toggleFavorite(item);
            }
          }}
          title={item.name}
          aria-label={`${item.name}${favorite ? " (Favorit)" : ""}`}
          className={`cloudtix-workspace-nav-link ${child ? "is-child" : ""} ${favorite ? "is-favorite" : ""}`}
          aria-current={selected ? "page" : undefined}
        >
          <item.icon size={18} aria-hidden="true" />
          <span>{item.name}</span>
          {Number(item.notification || 0) > 0 ? (
            <b className="cloudtix-workspace-notice">{item.notification}</b>
          ) : key ? (
            <i
              className="cloudtix-workspace-module-dot"
              data-enabled={state === undefined ? "unknown" : String(state)}
              title={
                state === true
                  ? "Aktiviert"
                  : state === false
                    ? "Deaktiviert"
                    : "Status nicht verfügbar"
              }
            />
          ) : item.highlight ? (
            <Gem size={12} className="cloudtix-workspace-premium-mark" />
          ) : null}
        </Link>
        <button
          type="button"
          className="ct-workspace-nav-pin"
          aria-label={`${item.name} ${favorite ? "aus Favoriten lösen" : "anheften"}`}
          aria-pressed={favorite}
          title={favorite ? "Aus Favoriten lösen" : "Anheften"}
          onClick={() => toggleFavorite(item)}
        >
          <Pin size={14} aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="cloudtix-workspace-nav-scrim"
          onClick={() => {
            onClose();
          }}
          aria-hidden="true"
        />
      )}
      <aside
        data-cloudy-tour="navigation"
        ref={panel}
        id="cloudtix-workspace-navigation"
        className={`cloudtix-workspace-navigation ${mobileOpen ? "is-open" : ""} ${collapsed ? "is-collapsed" : ""}`}
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen || undefined}
        aria-label="Dashboard-Navigation"
      >
        <Link
          href="/dashboard"
          className="cloudtix-workspace-brand"
          onClick={onClose}
          title="CloudTIX Dashboard"
        >
          <img src={BRAND_LOGO} alt="" width={38} height={38} />
          <span>
            CloudTIX
            <small>{guildId ? "SERVER WORKSPACE" : "DEIN WORKSPACE"}</small>
          </span>
        </Link>
        <button
          type="button"
          data-cloudy-nav-close
          className="cloudtix-workspace-nav-close"
          onClick={() => {
            onClose();
          }}
          aria-label="Navigation schließen"
        >
          <X size={18} />
        </button>
        {guildId && (
          <div className="cloudtix-workspace-server-switch">
            <Link
              href="/dashboard/guilds"
              onClick={onClose}
              title="Server wechseln"
            >
              <ArrowLeft size={13} />
              <span>Server wechseln</span>
              <ArrowUpRight size={12} />
            </Link>
            <div>
              {guild?.icon ? (
                <img src={guild.icon} alt="" width={34} height={34} />
              ) : (
                <b>{(guild?.name || "S").slice(0, 1).toUpperCase()}</b>
              )}
              <span data-no-translate>
                {guild?.name || "Server wird geladen …"}
                <small>Serververwaltung</small>
              </span>
            </div>
          </div>
        )}
        <label className="cloudtix-workspace-nav-search">
          <Search size={17} />
          <input
            ref={search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && needle && searchResults[0]) {
                onClose();
                router.push(searchResults[0].href);
              }
            }}
            placeholder="Bereich suchen …"
            aria-label="Dashboard-Bereiche durchsuchen"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                search.current?.focus();
              }}
              aria-label="Suche löschen"
            >
              <X size={16} />
            </button>
          ) : (
            <kbd className="ct-nav-search-key" aria-hidden="true">
              /
            </kbd>
          )}
        </label>
        <div className="cloudtix-workspace-nav-scroll">
          <nav aria-label="Dashboard-Bereiche">
            {needle ? (
              <section>
                <p className="cloudtix-workspace-nav-caption">
                  SUCHERGEBNISSE · {searchResults.length}
                </p>
                {searchResults.map((item) => navLink(item))}
                {!searchResults.length && (
                  <p className="cloudtix-workspace-nav-empty">
                    Kein passender Bereich gefunden.
                  </p>
                )}
              </section>
            ) : (
              <>
                {primary.length > 0 && (
                  <section className="ct-nav-primary">
                    <p className="cloudtix-workspace-nav-caption">
                      SCHNELLZUGRIFF
                    </p>
                    {primary.map((item) => navLink(item))}
                  </section>
                )}
                <section
                  className="cloudtix-workspace-favorites"
                  aria-label="Favoriten"
                >
                  <p className="cloudtix-workspace-nav-caption">
                    <Pin size={12} />
                    FAVORITEN <span>{pinned.length}</span>
                  </p>
                  {pinned.length ? (
                    pinned.map((item) => navLink(item, false, true))
                  ) : (
                    <p className="ct-nav-hint">
                      Hefte Bereiche mit der Stecknadel an.
                    </p>
                  )}
                </section>
                {recent.length > 0 && (
                  <section className="ct-nav-recent">
                    <p className="cloudtix-workspace-nav-caption">
                      <Clock3 size={12} />
                      ZULETZT GEÖFFNET
                    </p>
                    {recent.map((item) => navLink(item))}
                  </section>
                )}
                {sections.length > 0 && (
                  <p className="cloudtix-workspace-nav-caption">
                    ALLE BEREICHE
                  </p>
                )}
                {sections.map((item, index) => {
                  const open = Boolean(expanded[item.name]);
                  const Icon = item.items[0].icon;
                  const id = `workspace-nav-group-${index}`;
                  return (
                    <div
                      className={`cloudtix-workspace-nav-group ${open ? "is-expanded" : ""}`}
                      key={item.name}
                    >
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={id}
                        data-cloudy-nav-group
                        className="cloudtix-workspace-nav-group-title"
                        onClick={() =>
                          setExpanded((current) => ({
                            ...current,
                            [item.name]: !open,
                          }))
                        }
                      >
                        <Icon size={16} />
                        <span>{item.name}</span>
                        <small>{item.items.length}</small>
                        <ChevronDown
                          size={14}
                          className={open ? "is-open" : ""}
                        />
                      </button>
                      <div id={id} className="cloudtix-workspace-nav-items">
                        {item.items.map((link) => (
                          <React.Fragment key={link.href}>
                            {!isPinned(link) && navLink(link)}
                            {active(link.href) &&
                              link.children
                                ?.filter(
                                  (child) =>
                                    child.href !== link.href &&
                                    !isPinned(child),
                                )
                                .map((child) => navLink(child, true))}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </nav>
        </div>
        <footer className="cloudtix-workspace-nav-footer">
          <Link
            className="cloudtix-workspace-account"
            href="/konto"
            onClick={onClose}
            aria-label="Mein Konto öffnen"
            title="Mein Konto"
          >
            <span>
              <b className="font-medium" data-no-translate>
                {userName}
              </b>
              <small>
                {role}
                {premium ? " · Premium" : ""}
              </small>
            </span>
            <i className="cloudtix-workspace-account-icon" aria-hidden="true">
              <ArrowUpRight size={16} />
            </i>
          </Link>
          <a
            href={supportInvite}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Support auf Discord"
            title="Support auf Discord"
          >
            <LifeBuoy size={16} />
            <span>Support auf Discord</span>
            <ArrowUpRight size={12} />
          </a>
          <Link
            href="/"
            onClick={onClose}
            aria-label="Zur Website"
            title="Zur Website"
          >
            <Home size={16} />
            <span>Zur Website</span>
          </Link>
          <div className="cloudtix-workspace-nav-bottom">
            <ThemeToggle embedded compact />
            <button
              type="button"
              data-cloudy-nav-expand
              className="cloudtix-workspace-collapse"
              onClick={toggleCollapsed}
              aria-label={
                collapsed ? "Sidebar ausklappen" : "Sidebar einklappen"
              }
              aria-expanded={!collapsed}
              title={collapsed ? "Sidebar ausklappen" : "Sidebar einklappen"}
            >
              {collapsed ? (
                <ChevronRight size={18} />
              ) : (
                <ChevronLeft size={18} />
              )}
            </button>
          </div>
          <div className="dashboard-mobile-language">
            <LanguageSwitcher />
          </div>
        </footer>
      </aside>
    </>
  );
}

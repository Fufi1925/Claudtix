"use client";

import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateNavigationLabel } from "@/lib/i18n/navigation";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Command,
  Home,
  LayoutDashboard,
  Pin,
  Search,
  Server,
  UserRound,
  X,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { BRAND_LOGO } from "@/lib/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ADMIN_TAB_DETAILS } from "./admin-tab-details";

type NavigationTab = { id: string; label: string; icon: React.ElementType };
type NavigationGroup = { name: string; icon: React.ElementType; ids: string[] };

export function AdminNavigation({
  tabs,
  groups,
  active,
  onOpen,
  role,
  loading = false,
}: {
  tabs: NavigationTab[];
  groups: NavigationGroup[];
  active: string;
  onOpen: (id: string) => void;
  role: string;
  loading?: boolean;
}) {
  const { language } = useLanguage();
  const label = (value: string) => translateNavigationLabel(value, language);
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const { data: session } = useSession();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const storageKey = userId ? `cloudtix.admin.favorites.${userId}` : "";
  const recentKey = userId ? `cloudtix.admin.recent.${userId}` : "";
  const collapseKey = userId ? `cloudtix.admin.collapsed.${userId}` : "";
  const [recentRecord, setRecentRecord] = useState<{
    key: string;
    ids: string[];
  }>({ key: "", ids: [] });
  const [collapseRecord, setCollapseRecord] = useState<{
    key: string;
    value: boolean;
  }>({ key: "", value: false });
  const collapsed = collapseRecord.key === collapseKey && collapseRecord.value;
  const [favorites, setFavorites] = useState<{ key: string; ids: string[] }>({
    key: "",
    ids: [],
  });
  const favoriteIds = favorites.key === storageKey ? favorites.ids : [];
  const panel = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const activeGroup = groups.find((group) => group.ids.includes(active))?.name;

  useEffect(() => {
    let value = false;
    try {
      value = Boolean(
        collapseKey && localStorage.getItem(collapseKey) === "true",
      );
    } catch {}
    setCollapseRecord({ key: collapseKey, value });
  }, [collapseKey]);

  useEffect(() => {
    if (!recentKey || loading || !tabs.some((tab) => tab.id === active)) return;
    let previous: string[] = [];
    try {
      const saved: unknown = JSON.parse(
        localStorage.getItem(recentKey) || "[]",
      );
      if (Array.isArray(saved))
        previous = saved.filter((id): id is string => typeof id === "string");
    } catch {}
    const ids = [active, ...previous.filter((id) => id !== active)].slice(0, 6);
    setRecentRecord({ key: recentKey, ids });
    try {
      localStorage.setItem(recentKey, JSON.stringify(ids));
    } catch {}
  }, [recentKey, active, tabs, loading]);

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
      setCollapseRecord({ key: collapseKey, value: false });
      requestAnimationFrame(() => search.current?.focus());
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [collapseKey, mobileOpen]);

  useEffect(() => {
    let ids: string[] = [];
    try {
      const saved: unknown = storageKey
        ? JSON.parse(localStorage.getItem(storageKey) || "[]")
        : [];
      if (Array.isArray(saved))
        ids = [
          ...new Set(
            saved.filter(
              (id): id is string =>
                typeof id === "string" && /^[a-z][a-z0-9-]{0,99}$/.test(id),
            ),
          ),
        ];
    } catch {
      /* Favorites remain usable if browser storage is unavailable. */
    }
    setFavorites({ key: storageKey, ids });
  }, [storageKey]);

  useEffect(() => {
    setExpanded((current) =>
      Object.fromEntries(
        groups.map((group) => [group.name, current[group.name] ?? false]),
      ),
    );
  }, [groups]);

  useEffect(() => {
    if (activeGroup)
      setExpanded((current) => ({ ...current, [activeGroup]: true }));
  }, [activeGroup]);

  useEffect(() => {
    const toggle = () => setMobileOpen((current) => !current);
    window.addEventListener("cloudtix-admin-navigation-toggle", toggle);
    return () =>
      window.removeEventListener("cloudtix-admin-navigation-toggle", toggle);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = requestAnimationFrame(() => {
      if (!document.body.hasAttribute("data-cloudy-guiding"))
        panel.current
          ?.querySelector<HTMLButtonElement>(".cloudtix-admin-nav-close")
          ?.focus({ preventScroll: true });
    });
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const elements = Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not(:disabled), input:not(:disabled)",
        ) || [],
      ).filter((element) => element.getClientRects().length > 0);
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const resize = () => {
      if (desktop.matches) setMobileOpen(false);
    };
    desktop.addEventListener("change", resize);
    document.addEventListener("keydown", keys);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", keys);
      desktop.removeEventListener("change", resize);
      previous?.focus();
    };
  }, [mobileOpen]);

  const normalizeSearch = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase();
  const needle = normalizeSearch(query.trim());
  const matches = (tab: NavigationTab) =>
    !needle ||
    normalizeSearch(
      `${tab.label} ${translateNavigationLabel(tab.label, "en")} ${translateNavigationLabel(tab.label, "de")} ${translateWebsiteText(ADMIN_TAB_DETAILS[tab.id]?.description || "", "en")} ${ADMIN_TAB_DETAILS[tab.id]?.description || ""} ${groups.find((group) => group.ids.includes(tab.id))?.name || ""}`,
    ).includes(needle);
  // Resolve favorites against the permission-filtered tabs only.
  const pinned = favoriteIds.flatMap((id) => {
    const tab = tabs.find((item) => item.id === id);
    return tab && matches(tab) ? [tab] : [];
  });
  const recent = (recentRecord.key === recentKey ? recentRecord.ids : [])
    .flatMap((id) => {
      const tab = tabs.find((item) => item.id === id);
      return tab &&
        id !== active &&
        !favoriteIds.includes(id) &&
        !["overview", "servers", "dashusers", "coins"].includes(id)
        ? [tab]
        : [];
    })
    .slice(0, 3);
  const quick = ["overview", "servers", "dashusers", "coins"].flatMap((id) => {
    const tab = tabs.find((item) => item.id === id);
    return tab ? [tab] : [];
  });
  const visible = groups
    .map((group) => ({
      ...group,
      tabs: group.ids
        .map((id) => tabs.find((tab) => tab.id === id))
        .filter((tab): tab is NavigationTab => Boolean(tab))
        .filter((tab) => !favoriteIds.includes(tab.id) && matches(tab)),
    }))
    .filter((group) => group.tabs.length);

  function toggleFavorite(tab: NavigationTab) {
    const wasPinned = favoriteIds.includes(tab.id);
    const ids = wasPinned
      ? favoriteIds.filter((id) => id !== tab.id)
      : [...favoriteIds, tab.id];
    setFavorites({ key: storageKey, ids });
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(ids));
      } catch {
        /* Keep the preference for this session. */
      }
    }
    if (wasPinned) {
      const group = groups.find((item) => item.ids.includes(tab.id));
      if (group) setExpanded((current) => ({ ...current, [group.name]: true }));
    }
    requestAnimationFrame(() => {
      if (!wasPinned) {
        const scroll = panel.current?.querySelector<HTMLElement>(
          ".cloudtix-admin-nav-scroll",
        );
        if (scroll) scroll.scrollTop = 0;
      }
      panel.current
        ?.querySelector<HTMLButtonElement>(`[data-admin-tab="${tab.id}"]`)
        ?.focus({ preventScroll: true });
    });
    toast.success(
      wasPinned
        ? `${tab.label} aus Favoriten entfernt`
        : `${tab.label} angepinnt`,
    );
  }

  const navTab = (tab: NavigationTab, favorite = false) => (
    <div
      key={tab.id}
      className="ct-admin-nav-row"
      data-active={active === tab.id}
      data-favorite={favorite}
    >
      <button
        type="button"
        data-admin-tab={tab.id}
        aria-label={label(tab.label)}
        title={label(tab.label)}
        aria-current={active === tab.id ? "page" : undefined}
        className={`cloudtix-admin-nav-item ${favorite ? "is-favorite" : ""}`}
        onClick={() => {
          onOpen(tab.id);
          setMobileOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.altKey && event.key.toLowerCase() === "p") {
            event.preventDefault();
            toggleFavorite(tab);
          }
        }}
      >
        <tab.icon size={18} aria-hidden="true" />
        <span data-no-translate>{label(tab.label)}</span>
      </button>
      <button
        type="button"
        className="ct-admin-nav-pin"
        aria-label={`${label(tab.label)} ${favorite ? "aus Favoriten lösen" : "anheften"}`}
        aria-pressed={favorite}
        title={favorite ? "Aus Favoriten lösen" : "Anheften"}
        onClick={() => toggleFavorite(tab)}
      >
        <Pin size={13} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <>
      {mobileOpen && (
        <div
          className="cloudtix-admin-nav-scrim"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        ref={panel}
        data-cloudy-tour="navigation"
        id="cloudtix-admin-navigation"
        className={`cloudtix-admin-navigation ${mobileOpen ? "is-open" : ""} ${collapsed ? "is-collapsed" : ""}`}
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen || undefined}
        aria-label="Admin-Navigation"
      >
        <Link
          href="/dashboard/admin"
          className="cloudtix-admin-brand"
          onClick={() => setMobileOpen(false)}
          title="CloudTIX Admin-Dashboard"
        >
          <img src={BRAND_LOGO} alt="" width={38} height={38} />
          <span>
            CloudTIX<small>ADMIN WORKSPACE</small>
          </span>
          <Command size={15} />
        </Link>
        <button
          data-cloudy-nav-close
          className="cloudtix-admin-nav-close"
          type="button"
          aria-label="Admin-Navigation schließen"
          onClick={() => setMobileOpen(false)}
        >
          <X size={19} />
        </button>
        <label className="cloudtix-admin-nav-search">
          <Search size={15} />
          <input
            ref={search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              const first = pinned[0] || visible[0]?.tabs[0];
              if (event.key === "Enter" && query.trim() && first) {
                onOpen(first.id);
                setMobileOpen(false);
              }
            }}
            placeholder="Bereich suchen …"
            aria-label="Admin-Bereiche durchsuchen"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                search.current?.focus();
              }}
              aria-label="Suche löschen"
            >
              <X size={13} />
            </button>
          )}
          {!query && (
            <kbd className="ct-nav-search-key" aria-hidden="true">
              /
            </kbd>
          )}
        </label>
        <div className="cloudtix-admin-nav-scroll">
          {pinned.length > 0 && (
            <section
              className="cloudtix-admin-nav-favorites"
              aria-label="Favoriten"
            >
              <div className="cloudtix-admin-nav-caption">
                <span>
                  <Pin size={12} />
                  Favoriten
                </span>
                <span>{pinned.length}</span>
              </div>
              <nav aria-label="Angepinnte Admin-Bereiche">
                {pinned.map((tab) => navTab(tab, true))}
              </nav>
            </section>
          )}
          {!needle && quick.length > 0 && (
            <section className="ct-admin-quick">
              <p className="cloudtix-admin-nav-caption">SCHNELLZUGRIFF</p>
              <div className="ct-admin-quick-grid">
                {quick.map((tab) => (
                  <button
                    type="button"
                    key={tab.id}
                    data-admin-tab={tab.id}
                    aria-label={label(tab.label)}
                    aria-current={active === tab.id ? "page" : undefined}
                    title={label(tab.label)}
                    onClick={() => {
                      onOpen(tab.id);
                      setMobileOpen(false);
                    }}
                  >
                    <tab.icon size={18} aria-hidden="true" />
                    <span data-no-translate>{label(tab.label)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          <nav aria-label="Admin-Bereiche">
            <p className="cloudtix-admin-nav-caption">
              {needle ? "SUCHERGEBNISSE" : "ALLE BEREICHE"}
            </p>
            {visible.map((group) => {
              const open = Boolean(needle) || expanded[group.name];
              const groupId = `admin-group-${groups.findIndex((entry) => entry.name === group.name)}`;
              return (
                <div key={group.name} className="cloudtix-admin-nav-group">
                  <button
                    className="cloudtix-admin-nav-group-title"
                    type="button"
                    aria-expanded={Boolean(open)}
                    aria-controls={groupId}
                    data-cloudy-nav-group
                    data-cloudy-nav-tabs={JSON.stringify(
                      group.tabs.map((tab) => tab.id),
                    )}
                    onClick={() =>
                      setExpanded((current) => ({
                        ...current,
                        [group.name]: !open,
                      }))
                    }
                  >
                    <group.icon size={16} />
                    <span>{group.name}</span>
                    <ChevronDown size={13} className={open ? "is-open" : ""} />
                  </button>
                  {open && (
                    <div id={groupId} className="cloudtix-admin-nav-items">
                      {group.tabs.map((tab) => navTab(tab))}
                    </div>
                  )}
                </div>
              );
            })}
            {loading && (
              <p className="cloudtix-admin-nav-empty">
                Berechtigungen werden geprüft …
              </p>
            )}
            {!loading && !visible.length && !pinned.length && (
              <p className="cloudtix-admin-nav-empty">
                {needle
                  ? "Kein passender Bereich gefunden."
                  : "Keine verfügbaren Bereiche."}
              </p>
            )}
          </nav>
          {!needle && recent.length > 0 && (
            <details className="ct-nav-recent">
              <summary className="ct-nav-history-toggle">
                <Clock3 size={14} aria-hidden="true" />
                <span>Zuletzt geöffnet</span>
                <small>{recent.length}</small>
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              {recent.map((tab) => navTab(tab))}
            </details>
          )}
        </div>
        <div className="cloudtix-admin-nav-footer">
          <Link
            href="/konto"
            className="ct-sidebar-account"
            aria-label="Mein Konto öffnen"
            title="Mein Konto"
            onClick={() => setMobileOpen(false)}
          >
            {session?.user?.image ? (
              <img src={session.user.image} alt="" width={36} height={36} />
            ) : (
              <UserRound size={24} />
            )}
            <span>
              <b data-no-translate>{session?.user?.name || "Mein Konto"}</b>
              <small>{role}</small>
            </span>
          </Link>
          <Link href="/dashboard">
            <LayoutDashboard size={15} />
            Mein Dashboard
          </Link>
          <Link href="/dashboard/guilds">
            <Server size={15} />
            Meine Server
          </Link>
          <Link href="/">
            <Home size={15} />
            Zur Website
          </Link>
          <div className="dashboard-mobile-language">
            <LanguageSwitcher />
          </div>
          <div className="ct-sidebar-tools">
            <ThemeToggle embedded compact />
            <button
              type="button"
              data-cloudy-nav-expand
              className="ct-sidebar-collapse"
              aria-label={
                collapsed ? "Sidebar ausklappen" : "Sidebar einklappen"
              }
              aria-expanded={!collapsed}
              title={collapsed ? "Sidebar ausklappen" : "Sidebar einklappen"}
              onClick={() => {
                const value = !collapsed;
                setCollapseRecord({ key: collapseKey, value });
                if (
                  !document.body.hasAttribute("data-cloudy-guiding") &&
                  collapseKey
                )
                  try {
                    localStorage.setItem(collapseKey, String(value));
                  } catch {}
              }}
            >
              {collapsed ? (
                <ChevronRight size={18} />
              ) : (
                <ChevronLeft size={18} />
              )}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

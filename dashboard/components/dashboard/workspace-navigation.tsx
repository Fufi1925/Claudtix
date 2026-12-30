"use client";

import React, { useEffect, useRef, useState } from "react";
import { isOfficialSupportGuild } from "@/lib/official-server";
import { SupportSections } from "./support-sections";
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
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateNavigationLabel } from "@/lib/i18n/navigation";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { BRAND_LOGO } from "@/lib/brand";
import { guildModuleFromHref } from "@/lib/guild-modules";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { CloudyServerName } from "@/components/cloudy/cloudy-dashboard-motion";
import { useIntentPrefetch } from "@/lib/use-intent-prefetch";

type Destination = {
  name: string;
  href: string;
  icon: React.ElementType;
  highlight?: boolean;
  disabled?: boolean;
  notification?: number;
  children?: Destination[];
  keywords?: string;
  section?: string;
};
export type WorkspaceNavigationGroup = {
  name: string;
  icon?: React.ElementType;
  description?: string;
  items: Destination[];
};
export type WorkspaceNavigationItem =
  | Destination
  | WorkspaceNavigationGroup;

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
  const { language } = useLanguage();
  const label = (value: string) => translateNavigationLabel(value, language);
  const text = (de: string, en: string) => language === "en" ? en : de;
  const pathname = usePathname();
  const router = useRouter();
  const intentPrefetch = useIntentPrefetch(`${userId}:${guildId || "account"}`);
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
      setExpanded({ [activeGroup]: true });
  }, [activeGroup, pathname]);
  useEffect(() => {
    setQuery("");
  }, [guildId, pathname]);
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
    const frame = document.querySelector<HTMLElement>(".cloudtix-workspace-frame");
    const wasInert = frame?.inert;
    if (frame) frame.inert = true;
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
          !element.closest("[inert]") && element.getClientRects().length > 0 &&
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
      if (frame) frame.inert = Boolean(wasInert);
      document.removeEventListener("keydown", keys);
      desktop.removeEventListener("change", resized);
      previous?.focus({ preventScroll: true });
    };
  }, [mobileOpen, onClose]);

  const toggleFavorite = (item: Destination) => {
    if (item.disabled) return;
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
      pinned ? `${label(item.name)} ${language === "en" ? "removed from favourites" : "aus Favoriten entfernt"}` : `${label(item.name)} ${language === "en" ? "pinned" : "angepinnt"}`,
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
      .toLocaleLowerCase()
      .replace(/ß/g, "ss");
  const needle = normalizeSearch(query.trim());
  const contexts = new Map<string, string>();
  const searchContexts = new Map<string, string>();
  const addContext = (item: Destination, context: string[]) => {
    const parts = item.section ? [...context, item.section] : context;
    contexts.set(item.href, parts.map(label).join(" · "));
    searchContexts.set(item.href, parts.flatMap(value => [
      translateNavigationLabel(value, "de"), translateNavigationLabel(value, "en"),
    ]).join(" "));
    item.children?.forEach((child) =>
      addContext(child, [...parts, item.name]),
    );
  };
  items.forEach((item) =>
    "items" in item
      ? item.items.forEach((link) => addContext(link, [item.name]))
      : addContext(item, []),
  );
  const matches = (item: Destination) =>
    !needle ||
    needle.split(/\s+/).every((term) => normalizeSearch(
      `${item.name} ${translateNavigationLabel(item.name, "en")} ${translateNavigationLabel(item.name, "de")} ${item.keywords || ""} ${searchContexts.get(item.href) || ""} ${item.href.split("/").pop()}`,
    ).includes(term));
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
  const activeHref = allLinks.filter(item => active(item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const pinned = favorites.flatMap((key) => {
    const item = allLinks.find((link) => favoriteKey(link.href) === key);
    return item && matches(item) ? [item] : [];
  });
  const isPinned = (item: Destination) =>
    pinned.some((link) => link.href === item.href);
  const visible = items.filter((item) =>
    "items" in item || item.name !== "Zurück zur Serverliste",
  );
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
    (item): item is WorkspaceNavigationGroup => "items" in item,
  );
  const pilot = isOfficialSupportGuild(guildId);
  const searchResults = allLinks.filter(matches);

  // Keep the current destination in view when returning to a long menu.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const sidebar = panel.current;
      if (!sidebar || (!mobileOpen && window.innerWidth < 1024)) return;
      const scroll = sidebar.querySelector(".cloudtix-workspace-nav-scroll");
      if (needle) {
        if (scroll) scroll.scrollTop = 0;
        return;
      }
      const current = sidebar.querySelector(
        '.cloudtix-workspace-nav-group [aria-current="page"]',
      );
      current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, mobileOpen, collapsed, needle]);
  const navLink = (
    item: Destination,
    child = false,
    favorite = favorites.includes(favoriteKey(item.href)),
    quick = false,
  ) => {
    if (item.disabled) return (
      <div key={item.href} className={`ct-workspace-nav-row ${child ? "is-child" : ""} ${quick ? "is-quick" : ""}`}>
        <span role="link" aria-disabled="true" className="cloudtix-workspace-nav-link is-unavailable"
          title={language === "de" ? "Noch nicht verfügbar" : "Not available yet"}>
          <item.icon size={18} aria-hidden="true" />
          <span className="ct-nav-link-copy" data-no-translate>{label(item.name)}</span>
        </span>
      </div>
    );
    const selected = activeHref === item.href;
    const key = guildId ? guildModuleFromHref(item.href, guildId) : null;
    const state = key ? moduleStates[key] : undefined;
    return (
      <div
        key={item.href}
        className={`ct-workspace-nav-row ${child ? "is-child" : ""} ${quick ? "is-quick" : ""}`}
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
          prefetch={false}
          onPointerEnter={(event) => { if (event.pointerType !== "touch") intentPrefetch.schedule(item.href); }}
          onPointerLeave={intentPrefetch.cancel}
          onFocus={() => intentPrefetch.schedule(item.href)}
          onBlur={intentPrefetch.cancel}
          onClick={visit}
          onKeyDown={(event) => {
            if (event.altKey && event.key.toLowerCase() === "p") {
              event.preventDefault();
              toggleFavorite(item);
            }
          }}
          title={label(item.name)}
          aria-label={`${label(item.name)}${favorite ? text(" (Favorit)", " (Favourite)") : ""}`}
          className={`cloudtix-workspace-nav-link ${child ? "is-child" : ""} ${favorite ? "is-favorite" : ""}`}
          aria-current={selected ? "page" : undefined}
        >
          <item.icon size={18} aria-hidden="true" />
          <span className="ct-nav-link-copy">
            <span data-no-translate>{label(item.name)}</span>
            {needle && contexts.get(item.href) && <small>{contexts.get(item.href)}</small>}
          </span>
          {Number(item.notification || 0) > 0 ? (
            <b className="cloudtix-workspace-notice">{item.notification}</b>
          ) : key ? (
            <i
              className="cloudtix-workspace-module-dot"
              data-enabled={state === undefined ? "unknown" : String(state)}
              title={
                state === true
                  ? text("Aktiviert", "Enabled")
                  : state === false
                    ? text("Deaktiviert", "Disabled")
                    : text("Status nicht verfügbar", "Status unavailable")
              }
            />
          ) : item.highlight && !quick ? (
            <Gem size={12} className="cloudtix-workspace-premium-mark" />
          ) : null}
        </Link>
        {!quick && <button
          type="button"
          className="ct-workspace-nav-pin"
          aria-label={`${label(item.name)} ${favorite ? text("aus Favoriten lösen", "unpin") : text("anheften", "pin")}`}
          aria-pressed={favorite}
          title={favorite ? text("Aus Favoriten lösen", "Unpin") : text("Anheften", "Pin")}
          onClick={() => toggleFavorite(item)}
        >
          <Pin size={14} aria-hidden="true" />
        </button>}
      </div>
    );
  };

  const renderSectionLinks = (item: WorkspaceNavigationGroup) => item.items.map((link, linkIndex) => (
      <React.Fragment key={link.href}>
        {link.section && item.items[linkIndex - 1]?.section !== link.section && (
          <p className="ct-nav-subheading" data-no-translate>{label(link.section)}</p>
        )}
        {navLink(link)}
        {active(link.href) &&
          link.children
            ?.filter(
              (child) => child.href !== link.href,
            )
            .map((child) => navLink(child, true))}
      </React.Fragment>
    ));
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
        data-support-sidebar={pilot || undefined}
        data-account-nav={!guildId || undefined}
        ref={panel}
        id="cloudtix-workspace-navigation"
        className={`cloudtix-workspace-navigation ${mobileOpen ? "is-open" : ""} ${collapsed ? "is-collapsed" : ""}`}
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen || undefined}
        aria-label={text("Dashboard-Navigation", "Dashboard navigation")}
      >
        <div className="ct-nav-header">
          <Link href={guildId ? base : "/dashboard/guilds"} className="cloudtix-workspace-brand" onClick={onClose} title="CloudTIX">
            <img src={BRAND_LOGO} alt="" width={34} height={34} />
            <span>CloudTIX<small>{guildId ? "Server-Workspace" : "Dein Workspace"}</small></span>
          </Link>
          <button type="button" data-cloudy-nav-expand className="cloudtix-workspace-collapse"
            onClick={toggleCollapsed} aria-label={collapsed ? text("Sidebar ausklappen", "Expand sidebar") : text("Sidebar einklappen", "Collapse sidebar")}
            aria-expanded={!collapsed} title={collapsed ? text("Sidebar ausklappen", "Expand sidebar") : text("Sidebar einklappen", "Collapse sidebar")}>
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
          <button type="button" data-cloudy-nav-close className="cloudtix-workspace-nav-close" onClick={onClose} aria-label={text("Navigation schließen", "Close navigation")}>
            <X size={20} />
          </button>
        </div>
        {guildId && (
          pilot ? <Link aria-label={text("Server wechseln", "Switch server")} className="support-switch" href="/dashboard/guilds" onClick={onClose} title={text("Server wechseln", "Switch server")}>
            <img src={guild?.icon || BRAND_LOGO} width={26} height={26} alt=""/>
            <span data-no-translate>{guild?.name || "CloudTIX Support"}</span><ChevronDown size={16}/>
          </Link> : <div className="cloudtix-workspace-server-switch">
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
                <CloudyServerName guildId={guildId}>{guild?.name || translateWebsiteText("Server wird geladen …", language)}</CloudyServerName>
                <small>{translateWebsiteText("Serververwaltung", language)}</small>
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
              const destination = searchResults.find(item => !item.disabled);
              if (event.key === "Enter" && !event.nativeEvent.isComposing && needle && destination) {
                onClose();
                router.push(destination.href);
              }
            }}
            placeholder={guildId ? text("Modul suchen", "Search modules") : text("Navigation durchsuchen", "Search navigation")}
            aria-label={text("Dashboard-Bereiche durchsuchen", "Search dashboard sections")}
            autoComplete="off"
            spellCheck={false}
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                search.current?.focus();
              }}
              aria-label={text("Suche löschen", "Clear search")}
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
          <nav aria-label={text("Dashboard-Bereiche", "Dashboard sections")}>
            {needle ? (
              <section>
                <p className="cloudtix-workspace-nav-caption">
                  {text("Suchergebnisse", "Search results")} <span>{searchResults.length}</span>
                </p>
                {searchResults.map((item) => navLink(item))}
                {!searchResults.length && (
                  <p className="cloudtix-workspace-nav-empty" role="status">{text("Kein Bereich gefunden.", "No matching section.")}</p>
                )}
              </section>
            ) : (
              <>
                {primary.length > 0 && (
                  <section className="ct-nav-primary" aria-label={text("Schnellzugriff", "Quick access")}>
                    {guildId ? <div className="ct-nav-shortcuts">{(pilot ? primary.filter(item => item.href === base) : primary).map((item) => navLink(item, false, false, true))}</div> :
                      [false, true].map((management) => {
                        const links = primary.filter(item => ["/dashboard/admin", "/dashboard/transfer"].includes(item.href) === management);
                        if (!links.length) return null;
                        return <div key={String(management)} className="sh-nav-block">
                          <p>{management ? text("Verwaltung", "Administration") : text("Mein Bereich", "Personal")}</p>
                          <div className="ct-nav-shortcuts">{links.map(item => navLink(item, false, false, true))}</div>
                        </div>;
                      })}
                  </section>
                )}
                {pinned.length > 0 && (
                  <section className="cloudtix-workspace-favorites" aria-label={text("Favoriten", "Favourites")}>
                    <p className="cloudtix-workspace-nav-caption"><Pin size={12} />{text("Favoriten", "Favourites")} <span>{pinned.length}</span></p>
                    {pinned.slice(0, 3).map((item) => navLink(item, false, true))}
                    {pinned.length > 3 && <details className="ct-nav-more-favorites">
                      <summary>{text(`Weitere ${pinned.length - 3} Favoriten`, `${pinned.length - 3} more favourites`)} <ChevronDown size={14} /></summary>
                      {pinned.slice(3).map((item) => navLink(item, false, true))}
                    </details>}
                  </section>
                )}
                {pilot ? <>
                  <SupportSections key={pathname} sections={sections} activeGroup={activeGroup} text={text} label={label}
                    expandSidebar={() => { if (collapsed && window.innerWidth >= 1024) toggleCollapsed(); }}
                    renderLinks={renderSectionLinks} />
                  <div className="support-bottom">{primary.filter(item => item.href !== base).map(item => navLink(item, false, false, true))}</div>
                </> : <>
                {sections.length > 0 && (
                  <p className="cloudtix-workspace-nav-caption">
                    {text("Bereiche", "Sections")}
                  </p>
                )}
                {sections.map((item, index) => {
                  const open = Boolean(expanded[item.name]);
                  const Icon = item.icon || item.items[0]?.icon || Home;
                  const id = `workspace-nav-group-${index}`;
                  return (
                    <div
                      className={`cloudtix-workspace-nav-group ${open ? "is-expanded" : ""}`}
                      data-current={item.name === activeGroup}
                      key={item.name}
                    >
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={id}
                        title={item.description ? label(item.description) : label(item.name)}
                        aria-label={label(item.name)}
                        data-cloudy-nav-group
                        className="cloudtix-workspace-nav-group-title"
                        onClick={() => {
                          if (collapsed && window.matchMedia("(min-width: 1024px)").matches) {
                            onCollapsedChange(false);
                            try { localStorage.setItem(collapseKey, "false"); } catch {}
                            setExpanded({ [item.name]: true });
                          } else {
                            setExpanded(current => ({ ...current, [item.name]: !open }));
                          }
                          if (!open) requestAnimationFrame(() => {
                            const group = document.getElementById(id)?.parentElement;
                            group?.scrollIntoView({ block: "nearest", behavior: "instant" });
                          });
                        }}
                      >
                        <Icon size={16} />
                        <span className="ct-nav-group-copy" data-no-translate>
                          <span>{label(item.name)}</span>

                        </span>
                        <span className="ct-group-count" aria-hidden="true">{item.items.length}</span>
                        <ChevronDown
                          size={14}
                          className={open ? "is-open" : ""}
                        />
                      </button>
                      <div id={id} className="cloudtix-workspace-nav-items" hidden={!open}>
                        {renderSectionLinks(item)}
                      </div>
                    </div>
                  );
                })}
                </>}
                {recent.length > 0 && (
                  <details className="ct-nav-recent">
                    <summary className="ct-nav-history-toggle">
                      <Clock3 size={14} aria-hidden="true" />
                      <span>{text("Zuletzt geöffnet", "Recently opened")}</span>
                      <small>{recent.length}</small>
                      <ChevronDown size={14} aria-hidden="true" />
                    </summary>
                    {recent.map((item) => navLink(item))}
                  </details>
                )}
              </>
            )}
          </nav>
          <div className="ct-nav-mobile-preferences">
            <span>Anzeige</span>
            <ThemeToggle embedded compact />
            <LanguageSwitcher compactLabel />
          </div>
        </div>
        <footer className="cloudtix-workspace-nav-footer">
          <Link className="cloudtix-workspace-account" href="/konto" onClick={onClose}
            aria-label="Mein Konto öffnen" title={`${userName} · ${role}${premium ? " · Premium" : ""}`}>
            <span><b data-no-translate>{userName}</b><small>{role}{premium ? " · Premium" : ""}</small></span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          <div className="ct-nav-footer-links">
            <a href={supportInvite} target="_blank" rel="noopener noreferrer" aria-label="Support auf Discord" title="Support auf Discord">
              <LifeBuoy size={16} /><span>Support</span>
            </a>
            <Link href="/" onClick={onClose} aria-label="Zur Website" title="Zur Website"><Home size={16} /><span>Website</span></Link>
          </div>
        </footer>
      </aside>
    </>
  );
}

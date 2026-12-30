"use client";

/**
 * Seitenleiste, Kopfzeile und Suche des Admin-Dashboards.
 *
 * Die Seitenleiste ordnet die Reiter nach der Aufgabe, für die man sie
 * öffnet. Angezeigt wird nur, was die Berechtigungen hergeben: `tabs` ist
 * bereits gefiltert, und Suche, Favoriten und Verlauf lesen ausschließlich
 * diese Liste.
 */

import { DashboardPreferences } from "@/components/dashboard/dashboard-preferences";
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  ArrowRight, Bell, ChevronDown, CornerDownLeft, Gem, Home, LayoutDashboard, LifeBuoy, LogOut, Menu,
  PanelLeftClose, PanelLeftOpen, Pin, PinOff, Search, Server, UserRound, Wrench, X,
} from "lucide-react";
import { toast } from "sonner";
import { PopoverLayer } from "@/components/ui/popover-layer";
import { AnimatedCollapse } from "@/components/ui/animated-collapse";
import { CoinBadge } from "@/components/coins/coin-panel";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateNavigationLabel } from "@/lib/i18n/navigation";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { BRAND_LOGO } from "@/lib/brand";
import { ADMIN_TAB_DETAILS } from "./admin-tab-details";
import { useAdminChrome } from "./admin-shell";
import { Avatar, IconButton } from "./admin-ui";

export type NavigationTab = { id: string; label: string; icon: React.ElementType };
export type NavigationGroup = { name: string; icon: React.ElementType; ids: string[] };
export type SearchEntry = { id: string; label: string; hint?: string; href: string; icon: React.ElementType };

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();

/** Gespeicherte Liste je Konto. Ohne Browserspeicher gilt sie bis zum Neuladen. */
function useStoredIds(key: string) {
  const [record, setRecord] = useState<{ key: string; ids: string[] }>({ key: "", ids: [] });
  useEffect(() => {
    let ids: string[] = [];
    try {
      const saved: unknown = key ? JSON.parse(localStorage.getItem(key) || "[]") : [];
      if (Array.isArray(saved)) ids = [...new Set(saved.filter((id): id is string => typeof id === "string" && /^[a-z][a-z0-9-]{0,99}$/.test(id)))];
    } catch { /* Beschädigter oder gesperrter Speicher zählt als leer. */ }
    setRecord({ key, ids });
  }, [key]);
  const save = useCallback((ids: string[]) => {
    setRecord({ key, ids });
    try { if (key) localStorage.setItem(key, JSON.stringify(ids)); } catch { /* gilt für diese Sitzung */ }
  }, [key]);
  return [record.key === key ? record.ids : [], save, record.key === key] as const;
}

export function AdminNavigation({
  tabs, groups, active, onOpen, role, loading = false, counts = {}, entries = [],
}: {
  tabs: NavigationTab[]; groups: NavigationGroup[]; active: string; onOpen: (id: string) => void; role: string;
  loading?: boolean;
  /** Offene Vorgänge je Reiter. */
  counts?: Record<string, number | undefined>;
  /** Weitere Suchziele, etwa die Server des Bots. */
  entries?: SearchEntry[];
}) {
  const { language } = useLanguage();
  const label = useCallback((value: string) => translateNavigationLabel(value, language), [language]);
  const { data: session } = useSession();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const [favorites, saveFavorites] = useStoredIds(userId ? `cloudtix.admin.favorites.${userId}` : "");
  const [recent, saveRecent, recentReady] = useStoredIds(userId ? `cloudtix.admin.recent.${userId}` : "");
  const collapseKey = userId ? `cloudtix.admin.collapsed.${userId}` : "";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const panel = useRef<HTMLElement>(null);
  const baseId = useId();
  const activeGroup = groups.find((group) => group.ids.includes(active));
  const activeTab = tabs.find((tab) => tab.id === active);

  useEffect(() => {
    let value = false;
    try { value = Boolean(collapseKey && localStorage.getItem(collapseKey) === "true"); } catch { /* offen */ }
    setCollapsed(value);
  }, [collapseKey]);
  useEffect(() => { if (activeGroup) setExpanded((old) => ({ ...old, [activeGroup.name]: true })); }, [activeGroup?.name]);
  useEffect(() => {
    if (!recentReady || loading || !activeTab || recent[0] === active) return;
    saveRecent([active, ...recent.filter((id) => id !== active)].slice(0, 6));
  }, [active, activeTab, loading, recent, recentReady, saveRecent]);

  useEffect(() => {
    const toggle = () => setMobileOpen((open) => !open);
    window.addEventListener("cloudtix-admin-navigation-toggle", toggle);
    return () => window.removeEventListener("cloudtix-admin-navigation-toggle", toggle);
  }, []);

  // Über dem Himmel ist die Kopfzeile durchsichtig, beim Scrollen bekommt sie ihre Fläche.
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  // Strg/Cmd + K überall, / außerhalb von Eingabefeldern.
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      const command = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k";
      const slash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey
        && !(event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]'));
      if (!command && !slash || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);

  // Mobil ist die Leiste ein Dialog: Fokus bleibt darin, Escape schließt.
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => {
      if (!document.body.hasAttribute("data-cloudy-guiding")) panel.current?.querySelector<HTMLElement>("[data-cloudy-nav-close]")?.focus({ preventScroll: true });
    });
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMobileOpen(false); return; }
      if (event.key !== "Tab") return;
      const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)") || [])
        .filter((item) => item.getClientRects().length > 0 && !item.closest("[inert]"));
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const resize = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener("change", resize);
    document.addEventListener("keydown", keys);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", keys);
      desktop.removeEventListener("change", resize);
      previous?.focus();
    };
  }, [mobileOpen]);

  const open = useCallback((id: string) => { onOpen(id); setMobileOpen(false); }, [onOpen]);
  const collapse = (value: boolean) => {
    setCollapsed(value);
    if (document.body.hasAttribute("data-cloudy-guiding") || !collapseKey) return;
    try { localStorage.setItem(collapseKey, String(value)); } catch { /* gilt für diese Sitzung */ }
  };
  const togglePin = (tab: NavigationTab) => {
    const pinned = favorites.includes(tab.id);
    saveFavorites(pinned ? favorites.filter((id) => id !== tab.id) : [...favorites, tab.id]);
    toast.success(pinned ? `${label(tab.label)} aus Favoriten entfernt` : `${label(tab.label)} angepinnt`);
  };

  const pinned = favorites.flatMap((id) => tabs.find((tab) => tab.id === id) || []);
  const last = recent.filter((id) => id !== active && id !== "overview" && !favorites.includes(id))
    .flatMap((id) => tabs.find((tab) => tab.id === id) || []).slice(0, 3);
  const visible = groups
    .map((group) => ({ ...group, tabs: group.ids.flatMap((id) => tabs.find((tab) => tab.id === id) || []) }))
    .filter((group) => group.tabs.length);

  const item = (tab: NavigationTab, favorite = false) => {
    const isPinned = favorites.includes(tab.id), count = counts[tab.id];
    return (
      <div key={`${favorite}-${tab.id}`} className="adm-nav-row" data-active={active === tab.id || undefined}>
        <button type="button" data-admin-tab={tab.id} aria-current={active === tab.id ? "page" : undefined}
          aria-label={count ? `${label(tab.label)}, ${count} offen` : label(tab.label)}
          data-tip={collapsed ? label(tab.label) : undefined} data-tip-side="right" onClick={() => open(tab.id)}
          onKeyDown={(event) => { if (event.altKey && event.key.toLowerCase() === "p") { event.preventDefault(); togglePin(tab); } }}>
          <tab.icon size={17} aria-hidden="true" />
          <span data-no-translate>{label(tab.label)}</span>
          {count ? <small aria-hidden="true">{count > 99 ? "99+" : count}</small> : null}
        </button>
        <button type="button" className="adm-nav-pin" aria-pressed={isPinned} onClick={() => togglePin(tab)}
          aria-label={`${label(tab.label)} ${isPinned ? "aus Favoriten lösen" : "anheften"}`}>
          {isPinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
        </button>
      </div>
    );
  };

  return (
    <>
      <div className="adm-scrim" data-open={mobileOpen || undefined} onClick={() => setMobileOpen(false)} aria-hidden="true" />
      <aside ref={panel} id="cloudtix-admin-navigation" data-cloudy-tour="navigation" className="adm-sidebar"
        data-open={mobileOpen || undefined} data-collapsed={collapsed || undefined}
        role={mobileOpen ? "dialog" : undefined} aria-modal={mobileOpen || undefined} aria-label="Admin-Navigation">
        <div className="adm-sidebar-head">
          <Link href="/dashboard/admin" className="cloudtix-admin-brand adm-brand" onClick={() => setMobileOpen(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={BRAND_LOGO} alt="" width={28} height={28} />
            <span>CloudTIX<small>Verwaltung</small></span>
          </Link>
          <button type="button" data-cloudy-nav-close className="adm-iconbtn adm-only-mobile" aria-label="Admin-Navigation schließen" onClick={() => setMobileOpen(false)}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <nav className="adm-sidebar-scroll" aria-label="Admin-Bereiche" data-cloudy-nav-tabs={JSON.stringify(tabs.map((tab) => tab.id))}>
          <DashboardPreferences />
          {tabs.some((tab) => tab.id === "overview") && item(tabs.find((tab) => tab.id === "overview")!)}
          {pinned.length > 0 && <section className="adm-nav-pinned" aria-label="Favoriten">
            <p>Favoriten</p>
            {pinned.map((tab) => item(tab, true))}
          </section>}
          {visible.map((group, index) => {
            const isOpen = Boolean(expanded[group.name]), id = `${baseId}-group-${index}`;
            const total = isOpen ? 0 : group.tabs.reduce((sum, tab) => sum + (counts[tab.id] || 0), 0);
            return (
              <div key={group.name} className="adm-nav-group" data-current={activeGroup?.name === group.name || undefined}>
                <button type="button" className="adm-nav-group-title" aria-expanded={isOpen} aria-controls={id}
                  data-cloudy-nav-group data-cloudy-nav-tabs={JSON.stringify(group.tabs.map((tab) => tab.id))}
                  data-tip={collapsed ? label(group.name) : undefined} data-tip-side="right"
                  onClick={() => {
                    if (collapsed && !mobileOpen) { collapse(false); setExpanded((old) => ({ ...old, [group.name]: true })); return; }
                    setExpanded((old) => ({ ...old, [group.name]: !isOpen }));
                  }}>
                  <group.icon size={17} aria-hidden="true" />
                  <span data-no-translate>{label(group.name)}</span>
                  {total > 0 && <small aria-hidden="true">{total > 99 ? "99+" : total}</small>}
                  <ChevronDown size={14} aria-hidden="true" className="adm-chevron" />
                </button>
                <AnimatedCollapse open={isOpen && (!collapsed || mobileOpen)} id={id}>
                  <div className="adm-nav-items">{group.tabs.map((tab) => item(tab))}</div>
                </AnimatedCollapse>
              </div>
            );
          })}
          {last.length > 0 && !loading && <section className="adm-nav-recent" aria-label="Zuletzt benutzt">
            <p>Zuletzt benutzt</p>
            {last.map((tab) => <button key={tab.id} type="button" data-no-translate onClick={() => open(tab.id)}>{label(tab.label)}</button>)}
          </section>}
          {loading && <div className="adm-nav-loading" role="status"><span className="sr-only">Berechtigungen werden geprüft …</span>{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>}
        </nav>
        <div className="adm-sidebar-foot">
          <Link href="/dashboard/guilds" data-tip={collapsed ? "Meine Server" : undefined} data-tip-side="right"><Server size={17} aria-hidden="true" /><span>Meine Server</span></Link>
          <button type="button" data-cloudy-nav-expand className="adm-only-desktop" aria-expanded={!collapsed}
            aria-label={collapsed ? "Seitenleiste ausklappen" : "Seitenleiste einklappen"} data-tip={collapsed ? "Seitenleiste ausklappen" : undefined} data-tip-side="right" onClick={() => collapse(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
            <span>Einklappen</span>
          </button>
        </div>
      </aside>

      <header data-dashboard-bar className="adm-topbar" data-scrolled={scrolled || undefined}>
        <button type="button" className="adm-iconbtn" aria-label="Admin-Navigation umschalten" aria-controls="cloudtix-admin-navigation"
          data-cloudy-nav-toggle onClick={() => window.matchMedia("(min-width: 1024px)").matches ? collapse(!collapsed) : setMobileOpen(true)}><Menu size={20} aria-hidden="true" /></button>
        <p className="adm-crumb" data-no-translate>
          <b>{activeTab ? label(activeTab.label) : "CloudTIX"}</b>
        </p>
        <button type="button" className="adm-search-trigger" aria-label="Bereich, Server oder ID suchen" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K /" onClick={() => setSearchOpen(true)}>
          <Search size={16} aria-hidden="true" /><span>Bereich, Server oder ID suchen</span><kbd aria-hidden="true">Strg K</kbd>
        </button>
        <div className="adm-topbar-end">
          <DashboardPreferences desktop />
          <Notifications onOpenTab={open} counts={counts} tabs={tabs} />
          <CoinBadge />
          <Profile role={role} />
        </div>
      </header>

      {searchOpen && <CommandSearch tabs={tabs} groups={groups} entries={entries} recent={recent.filter((id) => id !== active)}
        onOpen={open} onClose={() => setSearchOpen(false)} />}
    </>
  );
}

/* ── Benachrichtigungen ───────────────────────────────────────────── */

function Notifications({ counts, tabs, onOpenTab }: { counts: Record<string, number | undefined>; tabs: NavigationTab[]; onOpenTab: (id: string) => void }) {
  const chrome = useAdminChrome();
  const { language } = useLanguage();
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const waiting = tabs.filter((tab) => (counts[tab.id] || 0) > 0);
  const some = waiting.length > 0 || Boolean(chrome.notification) || chrome.maintenance;
  return (
    <div ref={anchor}>
      <button type="button" className="adm-iconbtn" aria-haspopup="dialog" aria-expanded={open} data-tip="Benachrichtigungen"
        aria-label={some ? "Benachrichtigungen, neue Einträge" : "Benachrichtigungen"} onClick={() => setOpen(!open)}>
        <Bell size={18} aria-hidden="true" />{some && <i className="adm-dot" aria-hidden="true" />}
      </button>
      <PopoverLayer anchor={anchor} open={open} onClose={() => setOpen(false)} align="end" width={340} minHeight={0} className="adm-popover">
        <div className="adm-popover-scroll" role="region" aria-label="Benachrichtigungen">
          <p className="adm-popover-title">Benachrichtigungen</p>
          {chrome.maintenance && <div className="adm-popover-note"><Wrench size={16} aria-hidden="true" /><p><b>Wartungsmodus ist an.</b> Bot-Befehle reagieren nur für Bot-Inhaber.</p></div>}
          {chrome.notification && <div className="adm-popover-note">
            <Bell size={16} aria-hidden="true" /><p data-no-translate>{chrome.notification}</p>
            <IconButton icon={X} label="Ausblenden" onClick={chrome.dismissNotification} />
          </div>}
          {waiting.map((tab) => (
            <button key={tab.id} type="button" className="adm-menu-item" onClick={() => { setOpen(false); onOpenTab(tab.id); }}>
              <tab.icon size={16} aria-hidden="true" /><span data-no-translate>{translateNavigationLabel(tab.label, language)}</span><small>{counts[tab.id]} offen</small>
            </button>
          ))}
          {!some && <p className="adm-popover-empty">Nichts offen.</p>}
        </div>
      </PopoverLayer>
    </div>
  );
}

/* ── Profil und Einstellungen ─────────────────────────────────────── */

function Profile({ role }: { role: string }) {
  const { data: session } = useSession();
  const chrome = useAdminChrome();
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div ref={anchor} data-cloudy-tour="account">
      <button type="button" className="adm-profile" aria-haspopup="dialog" aria-expanded={open} aria-label="Kontomenü" onClick={() => setOpen(!open)}>
        <Avatar src={session?.user?.image} name={session?.user?.name} size={30} /><ChevronDown size={14} aria-hidden="true" className="adm-chevron" />
      </button>
      <PopoverLayer anchor={anchor} open={open} onClose={close} align="end" width={288} minHeight={0} maxHeight={560} className="adm-popover">
        <div className="adm-popover-scroll">
          <DashboardPreferences />
          <div className="adm-profile-head">
            <Avatar src={session?.user?.image} name={session?.user?.name} size={40} />
            <div><b data-no-translate>{session?.user?.name || "Mein Konto"}</b><small>{[role, chrome.premium].filter(Boolean).join(" · ")}</small></div>
          </div>
          <div className="adm-menu-group">
            <Link href="/konto" className="adm-menu-item" onClick={close}><UserRound size={16} aria-hidden="true" /><span>Mein Konto</span></Link>
            <Link href="/dashboard" className="adm-menu-item" onClick={close}><LayoutDashboard size={16} aria-hidden="true" /><span>Mein Dashboard</span></Link>
            <Link href="/dashboard/premium" className="adm-menu-item" onClick={close}><Gem size={16} aria-hidden="true" /><span>Premium</span></Link>
            <Link href="/" className="adm-menu-item" onClick={close}><Home size={16} aria-hidden="true" /><span>Zur Website</span></Link>
            <a href={chrome.supportInvite} target="_blank" rel="noopener noreferrer" className="adm-menu-item"><LifeBuoy size={16} aria-hidden="true" /><span>Support-Server</span></a>
          </div>
          <div className="adm-menu-group">
            <button type="button" className="adm-menu-item" onClick={() => signOut({ callbackUrl: "/" })}><LogOut size={16} aria-hidden="true" /><span>Abmelden</span></button>
          </div>
        </div>
      </PopoverLayer>
    </div>
  );
}

/* ── Suche ────────────────────────────────────────────────────────── */

type Hit = { key: string; label: string; hint: string; icon: React.ElementType; run: () => void; literal?: boolean };

function CommandSearch({ tabs, groups, entries, recent, onOpen, onClose }: {
  tabs: NavigationTab[]; groups: NavigationGroup[]; entries: SearchEntry[]; recent: string[];
  onOpen: (id: string) => void; onClose: () => void;
}) {
  const router = useRouter();
  const { language } = useLanguage();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement;
    node.showModal();
    input.current?.focus();
    return () => { node.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, []);

  const sections = useMemo(() => {
    const needle = normalize(query.trim());
    const has = (tab: string) => tabs.some((entry) => entry.id === tab);
    const groupOf = (tab: string) => translateNavigationLabel(groups.find((group) => group.ids.includes(tab))?.name || "", language);
    const toHit = (tab: NavigationTab): Hit => ({
      key: `tab-${tab.id}`, label: translateNavigationLabel(tab.label, language), hint: groupOf(tab.id), icon: tab.icon, literal: true,
      run: () => onOpen(tab.id),
    });
    const link = (key: string, label: string, hint: string, icon: React.ElementType, href: string, literal = false): Hit =>
      ({ key, label, hint, icon, literal, run: () => router.push(href) });
    const result: Array<{ title: string; hits: Hit[] }> = [];
    if (!needle) {
      const last = recent.flatMap((tab) => tabs.find((entry) => entry.id === tab) || []).slice(0, 4);
      if (last.length) result.push({ title: "Zuletzt geöffnet", hits: last.map(toHit) });
      result.push({ title: "Bereiche", hits: tabs.filter((tab) => !last.includes(tab)).map(toHit) });
      return result;
    }
    if (/^\d{15,22}$/.test(needle)) {
      const hits: Hit[] = [];
      if (has("dashusers")) hits.push(link("id-user", "Dashboard-Konto öffnen", needle, UserRound, `/dashboard/admin/users/${needle}`));
      if (has("servers")) hits.push(link("id-server", "Server öffnen", needle, Server, `/dashboard/admin/servers/${needle}`));
      if (hits.length) result.push({ title: "Discord-ID", hits });
    }
    const words = needle.split(/\s+/);
    const scored = tabs.flatMap((tab) => {
      const names = [tab.label, translateNavigationLabel(tab.label, "de"), translateNavigationLabel(tab.label, "en")].map(normalize);
      const details = ADMIN_TAB_DETAILS[tab.id];
      const rest = normalize([details?.description, translateWebsiteText(details?.description || "", "en"), details?.keywords, groups.find((group) => group.ids.includes(tab.id))?.name].filter(Boolean).join(" "));
      if (!words.every((word) => names.some((name) => name.includes(word)) || rest.includes(word))) return [];
      return [{ tab, score: names.some((name) => name.startsWith(needle)) ? 0 : names.some((name) => name.includes(needle)) ? 1 : 2 }];
    }).sort((a, b) => a.score - b.score);
    if (scored.length) result.push({ title: "Bereiche", hits: scored.map(({ tab }) => toHit(tab)) });
    const found = entries.filter((entry) => normalize(`${entry.label} ${entry.id}`).includes(needle)).slice(0, 6);
    if (found.length) result.push({ title: "Server", hits: found.map((entry) => link(`entry-${entry.id}`, entry.label, entry.hint || "", entry.icon, entry.href, true)) });
    return result;
  }, [query, tabs, groups, entries, recent, language, onOpen, router]);

  const hits = sections.flatMap((section) => section.hits);
  const position = Math.min(cursor, Math.max(0, hits.length - 1));
  useEffect(() => { document.getElementById(`${id}-${position}`)?.scrollIntoView({ block: "nearest" }); }, [id, position]);
  const choose = (hit?: Hit) => { if (!hit) return; onClose(); hit.run(); };

  let index = -1;
  return (
    <dialog ref={dialog} className="adm-command" aria-label="Suche" onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div>
        <label className="cloudtix-admin-nav-search">
          <Search size={18} aria-hidden="true" />
          <input ref={input} value={query} role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list" aria-label="Admin-Bereiche durchsuchen"
            aria-activedescendant={hits.length ? `${id}-${position}` : undefined} placeholder="Bereich, Server oder ID suchen" autoComplete="off" spellCheck={false}
            onChange={(event) => { setQuery(event.target.value); setCursor(0); }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (hits.length) setCursor((position + (event.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length);
              } else if (event.key === "Enter") { event.preventDefault(); choose(hits[position]); }
            }} />
          <button type="button" className="adm-command-close" onClick={onClose}>Schließen</button>
        </label>
        <div id={`${id}-list`} role="listbox" aria-label="Ergebnisse" className="adm-command-list">
          {sections.map((section) => (
            <div key={section.title} role="group" aria-label={section.title}>
              <p aria-hidden="true">{section.title}</p>
              {section.hits.map((hit) => {
                index += 1;
                const at = index;
                return (
                  <button key={hit.key} id={`${id}-${at}`} type="button" role="option" tabIndex={-1} aria-selected={at === position}
                    onPointerMove={() => { if (at !== position) setCursor(at); }} onClick={() => choose(hit)}>
                    <hit.icon size={17} aria-hidden="true" /><span data-no-translate={hit.literal || undefined}>{hit.label}</span>
                    <small data-no-translate>{hit.hint}</small>
                    {at === position ? <CornerDownLeft size={14} aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" style={{ opacity: 0 }} />}
                  </button>
                );
              })}
            </div>
          ))}
          {!hits.length && <p className="adm-command-empty" role="status">Nichts gefunden. Versuche einen anderen Begriff.</p>}
        </div>
      </div>
    </dialog>
  );
}

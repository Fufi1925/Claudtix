"use client";
import { DashboardPreferences } from "@/components/dashboard/dashboard-preferences";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { motion, MotionConfig } from "motion/react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  ChevronRight,
  Command,
  Globe2,
  LifeBuoy,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateNavigationLabel } from "@/lib/i18n/navigation";
import { guildModuleFromHref } from "@/lib/guild-modules";
import {
  isMonochromeGuildPath,
  MONOCHROME_GUILD_ID,
} from "@/lib/monochrome-workspace";
import { CoinBadge } from "@/components/coins/coin-panel";
import { CloudyServerName } from "@/components/cloudy/cloudy-dashboard-motion";
import { GUILD_TAB_DETAILS } from "@/lib/dashboard-tab-details";
import type { WorkspaceNavigationItem } from "./workspace-navigation";
import { PopoverLayer } from "@/components/ui/popover-layer";
import "./monochrome-workspace.css";
import "./monochrome-studio.css";
import { useStudioMotion } from "./monochrome-motion";

type Destination = Extract<WorkspaceNavigationItem, { href: string }>;
type Props = {
  children: React.ReactNode;
  items: WorkspaceNavigationItem[];
  guild: { id: string; name: string; icon: string | null } | null;
  moduleStates: Record<string, boolean>;
  user: { id: string; name: string; image?: string | null };
  role: string;
  premium: boolean;
  supportInvite: string;
  notification: string | null;
  supportRequests: number;
  maintenance: boolean;
  onClearNotification: () => void;
};
export function MonochromeWorkspace(props: Props) {
  const pathname = usePathname();
  return isMonochromeGuildPath(pathname) ? (
    <Workspace {...props} />
  ) : (
    <>{props.children}</>
  );
}
function Workspace(props: Props) {
  const motionEnabled = useStudioMotion();
  const pathname = usePathname(),
    { language } = useLanguage();
  const s = (de: string, en: string) => (language === "de" ? de : en);
  const label = (value: string) => translateNavigationLabel(value, language);
  const [mobile, setMobile] = useState(false),
    [narrow, setNarrow] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [query, setQuery] = useState(""),
    [expanded, setExpanded] = useState<Record<string, boolean>>({}),
    [notifications, setNotifications] = useState(false),
    [paused, setPaused] = useState(false);
  const sidebar = useRef<HTMLElement>(null),
    content = useRef<HTMLDivElement>(null),
    search = useRef<HTMLInputElement>(null),
    bell = useRef<HTMLButtonElement>(null);
  const profile = useRef<HTMLButtonElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const focusSearchOnOpen = useRef(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const update = () => {
      setNarrow(media.matches);
      if (!media.matches) setMobile(false);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const root = `/dashboard/guild/${MONOCHROME_GUILD_ID}`;
  const storageKey = `cloudtix.monochrome.sidebar.${props.user.id}.${MONOCHROME_GUILD_ID}`;
  const all = useMemo(() => {
    const links: Destination[] = [];
    const seen = new Set<string>();
    const add = (item: Destination) => {
      if (!seen.has(item.href)) {
        links.push(item);
        seen.add(item.href);
      }
      item.children?.forEach(add);
    };
    props.items.forEach((item) =>
      "items" in item ? item.items.forEach(add) : add(item),
    );
    return links;
  }, [props.items]);
  const activeHref = all
    .filter(
      (item) =>
        pathname === item.href ||
        (item.href !== root && pathname.startsWith(item.href + "/")),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const route = pathname.slice(root.length).replace(/^\//, "");
  const title =
    (route ? GUILD_TAB_DETAILS[route]?.[0] : s("Übersicht", "Overview")) ||
    all.find((item) => item.href === activeHref)?.name ||
    s("Serververwaltung", "Server management");
  const close = useCallback(() => setMobile(false), []);
  const openSearch = useCallback(() => {
    setCollapsed(false);
    if (
      window.innerWidth < 1024 &&
      sidebar.current?.getAttribute("aria-modal") !== "true"
    ) {
      focusSearchOnOpen.current = true;
      setMobile(true);
      return;
    }
    requestAnimationFrame(() => search.current?.focus({ preventScroll: true }));
  }, []);
  useEffect(() => {
    setMobile(false);
    setQuery("");
    setNotifications(false);
  }, [pathname]);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(storageKey) === "true");
    } catch {}
  }, [storageKey]);
  const activeGroup = props.items.find(
      (item) =>
        "items" in item &&
        item.items.some(
          (link) =>
            activeHref === link.href ||
            link.children?.some((child) => child.href === activeHref),
        ),
    )?.name;
  useEffect(() => {
    if (activeGroup) setExpanded({ [activeGroup]: true });
  }, [activeHref, activeGroup]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest(
          'input,textarea,select,[contenteditable],dialog,[role="dialog"]',
        )
      )
        return;
      if (
        (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) ||
        (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey)
      ) {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("cloudtix-mono-open-search", openSearch);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("cloudtix-mono-open-search", openSearch);
    };
  }, [openSearch]);
  useEffect(() => {
    const change = () => setPaused(document.hidden);
    change();
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    const previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    const frame = content.current,
      wasInert = frame?.inert;
    if (frame) frame.inert = true;
    document.body.style.overflow = "hidden";
    // Wait for the drawer's visibility transition to enter its first frame.
    // Focusing an input while its ancestor is still hidden is ignored.
    let focusFrame = 0;
    const timer = requestAnimationFrame(() => {
      focusFrame = requestAnimationFrame(() => {
        const target = focusSearchOnOpen.current
          ? search.current
          : sidebar.current?.querySelector<HTMLButtonElement>(
              "[data-mono-close]",
            );
        focusSearchOnOpen.current = false;
        target?.focus({ preventScroll: true });
      });
    });
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobile(false);
      }
      if (event.key === "Tab") {
        const links = Array.from(
          sidebar.current?.querySelectorAll<HTMLElement>(
            "a[href],button:not(:disabled),input:not(:disabled)",
          ) || [],
        ).filter((el) => el.getClientRects().length > 0);
        const first = links[0],
          last = links[links.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(timer);
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = overflow;
      if (frame) frame.inert = wasInert || false;
      window.removeEventListener("keydown", key);
      previous?.focus({ preventScroll: true });
    };
  }, [mobile]);
  const toggle = () =>
    setCollapsed((value) => {
      try {
        localStorage.setItem(storageKey, String(!value));
      } catch {}
      return !value;
    });
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/ß/g, "ss");
  const matches = (item: Destination) => {
    const group = props.items.find(entry => "items" in entry && entry.items.some(parent => parent.href === item.href || parent.children?.some(child => child.href === item.href)));
    const context = [item.name, item.section || "", group?.name || ""];
    const haystack = normalize(`${context.flatMap(value => [translateNavigationLabel(value, "de"), translateNavigationLabel(value, "en")]).join(" ")} ${item.keywords || ""}`);
    return normalize(query.trim()).split(/\s+/).every(term => haystack.includes(term));
  };
  const link = (item: Destination, nested = false) => {
    const selected = activeHref === item.href,
      key = guildModuleFromHref(item.href, MONOCHROME_GUILD_ID),
      disabled = !!item.disabled,
      off = key && props.moduleStates[key] === false;
    const contents = (
      <>
        <item.icon size={17} />
        <span className="mono-nav-label">{label(item.name)}</span>
        {!!item.notification && (
          <b className="mono-nav-badge">{item.notification}</b>
        )}
        {off && (
          <i
            className="mono-module-off"
            title={s("Modul deaktiviert", "Module disabled")}
          />
        )}{" "}
        {selected && (
          <motion.span
            className="mono-nav-active-mark"
            layoutId="studio-active-nav"
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
          />
        )}
      </>
    );
    return disabled ? (
      <span
        key={item.href}
        className="mono-nav-link mono-unavailable"
        role="link"
        aria-disabled="true"
        title={label(item.name)}
      >
        {contents}
      </span>
    ) : (
      <Link
        key={item.href}
        href={item.href}
        aria-current={selected ? "page" : undefined}
        title={label(item.name)}
        onClick={close}
        className={`mono-nav-link ${selected ? "mono-selected" : ""} ${nested ? "mono-nested" : ""}`}
      >
        {contents}
      </Link>
    );
  };
  return (
    <MotionConfig reducedMotion={motionEnabled ? "never" : "always"}>
      <div
        data-theme-fixed="monochrome"
        data-user-dashboard="true"
        data-mono-dashboard={MONOCHROME_GUILD_ID}
        data-motion-paused={paused || undefined}
        className={`mono-workspace user-dashboard-theme ct-user-dashboard ${collapsed && !narrow ? "mono-collapsed" : ""}`}
      >
        <a className="mono-skip" href="#mono-main">
          {s("Zum Inhalt", "Skip to content")}
        </a>
        <div className="mono-atmosphere" aria-hidden="true">
          <div />
          <div />
        </div>
        {mobile && (
          <button
            className="mono-backdrop"
            onClick={close}
            aria-label={s("Navigation schließen", "Close navigation")}
            tabIndex={-1}
          />
        )}
        <aside
          ref={sidebar}
          id="cloudtix-monochrome-navigation"
          data-no-translate
          className={`mono-sidebar ${mobile ? "mono-mobile-open" : ""}`}
          role={mobile ? "dialog" : undefined}
          aria-modal={mobile || undefined}
          aria-label={s("Dashboard-Navigation", "Dashboard navigation")}
        >
          <div className="mono-brand">
            <Link href={root} onClick={close} aria-label="CloudTIX">
              <span className="mono-logomark">
                <Command size={19} />
              </span>
              <strong>
                cloudtix<span>studio</span>
              </strong>
            </Link>
            <button
              className="mono-collapse"
              onClick={toggle}
              aria-label={s(
                collapsed ? "Sidebar ausklappen" : "Sidebar einklappen",
                collapsed ? "Expand sidebar" : "Collapse sidebar",
              )}
            >
              {collapsed ? (
                <PanelLeftOpen size={16} />
              ) : (
                <PanelLeftClose size={16} />
              )}
            </button>
            <button
              data-mono-close
              className="mono-mobile-close"
              onClick={close}
              aria-label={s("Navigation schließen", "Close navigation")}
            >
              <X size={19} />
            </button>
          </div>
          <Link
            href="/dashboard/guilds"
            onClick={close}
            className="mono-server"
            title={s("Server wechseln", "Switch server")}
          >
            <span className="mono-server-icon">
              {props.guild?.id === MONOCHROME_GUILD_ID && props.guild.icon ? (
                <Image
                  src={props.guild.icon}
                  alt=""
                  width={29}
                  height={29}
                  unoptimized
                />
              ) : (
                <ShieldCheck size={19} />
              )}
            </span>
            <span className="mono-nav-label">
              <b data-no-translate>
                <CloudyServerName guildId={MONOCHROME_GUILD_ID}>
                  {props.guild?.id === MONOCHROME_GUILD_ID
                    ? props.guild.name
                    : s("Dein Server", "Your server")}
                </CloudyServerName>
              </b>
              <small>{s("Server-Workspace", "Server workspace")}</small>
            </span>
            <ChevronDown size={15} />
          </Link>
          <div className="mono-search">
            <Search size={15} />
            <input
              ref={search}
              aria-label={s("Module durchsuchen", "Search modules")}
              placeholder={s("Suchen …", "Search …")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query ? (
              <button
                onClick={() => setQuery("")}
                aria-label={s("Suche löschen", "Clear search")}
              >
                <X size={14} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
          {collapsed && (
            <button
              className="mono-search-collapsed"
              onClick={openSearch}
              aria-label={s("Module durchsuchen", "Search modules")}
            >
              <Search size={19} />
            </button>
          )}
          <nav
            className="mono-nav"
            aria-label={s("Server-Bereiche", "Server sections")}
          >
            {!query && <DashboardPreferences />}
            {query ? (
              <section className="mono-nav-section">
                <p>{s("Suchergebnisse", "Search results")}</p>
                {all.filter(matches).map((item) => link(item))}
                {!all.some(matches) && (
                  <div className="mono-no-results">
                    {s("Keine passenden Module.", "No matching modules.")}
                  </div>
                )}
              </section>
            ) : (
              <>
                <section className="mono-nav-section mono-primary-nav">
                  <p>Workspace</p>
                  {props.items
                    .filter((item): item is Destination => !("items" in item))
                    .map((item) => link(item))}
                </section>
                {props.items
                  .filter(
                    (
                      item,
                    ): item is Extract<
                      WorkspaceNavigationItem,
                      { items: Destination[] }
                    > => "items" in item,
                  )
                  .map((group, index) => {
                    const open = expanded[group.name] === true;
                    const Icon = group.icon || group.items[0]?.icon || Command;
                    return (
                      <section className="mono-nav-section" data-current={group.name === activeGroup} key={group.name}>
                        <button
                          type="button"
                          className="mono-group-toggle"
                          aria-label={label(group.name)}
                          title={label(group.name)}
                          onClick={() => {
                            if (collapsed && !narrow) {
                              setCollapsed(false);
                              try { localStorage.setItem(storageKey, "false"); } catch {}
                              setExpanded({ [group.name]: true });
                            } else setExpanded(current => ({ ...current, [group.name]: !open }));
                          }}
                          aria-expanded={open}
                          aria-controls={`mono-nav-group-${index}`}
                        >
                          <Icon className="mono-group-icon" size={17} aria-hidden="true"/>
                          <span className="mono-group-copy" data-no-translate><span>{label(group.name)}</span></span>
                          <ChevronDown
                            size={13}
                            className={open ? "mono-rotated" : ""}
                          />
                        </button>
                        <div
                          id={`mono-nav-group-${index}`}
                          className={`mono-group-content ${open ? "mono-group-open" : ""}`}
                          {...(!open ? { "aria-hidden": true } : {})}
                        >
                          <div>
                            {group.items.map((item, itemIndex) => (
                              <React.Fragment key={item.href}>
                                {item.section && group.items[itemIndex - 1]?.section !== item.section && <p className="mono-nav-subheading" data-no-translate>{label(item.section)}</p>}
                                {link(item)}
                                {item.children
                                  ?.filter((child) => child.href !== item.href)
                                  .map((child) => link(child, true))}
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      </section>
                    );
                  })}
              </>
            )}
          </nav>
          <div className="mono-sidebar-bottom">
            <a
              href={props.supportInvite}
              target="_blank"
              rel="noopener noreferrer"
              className="mono-support-link"
            >
              <LifeBuoy size={16} />
              <span className="mono-nav-label">
                {s("Support & Hilfe", "Support & help")}
              </span>
              <ArrowUpRight size={13} />
            </a>
            <Link href="/konto" className="mono-account" onClick={close}>
              <span className="mono-avatar">
                {props.user.image ? (
                  <Image
                    src={props.user.image}
                    alt=""
                    width={28}
                    height={28}
                    unoptimized
                  />
                ) : (
                  props.user.name.charAt(0).toUpperCase()
                )}
              </span>
              <span className="mono-nav-label">
                <b data-no-translate>{props.user.name}</b>
                <small>
                  {props.role}
                  {props.premium ? " · Premium" : ""}
                </small>
              </span>
              <ChevronRight size={14} />
            </Link>
          </div>
        </aside>
        <div ref={content} className="mono-frame">
          <header data-dashboard-bar className="mono-topbar" data-no-translate>
            <button
              className="mono-mobile-menu"
              aria-controls="cloudtix-monochrome-navigation"
              onClick={() => narrow ? setMobile(true) : toggle()}
              aria-label={s("Navigation umschalten", "Toggle navigation")}
            >
              <Menu size={20} />
            </button>
            <div className="mono-breadcrumb">
              <strong>{label(title)}</strong>
            </div>
              <button
                className="mono-command-search"
                onClick={openSearch}
                aria-label={s("Module durchsuchen", "Search modules")}
              >
                <Search size={15} />
                <span>{s("Suchen", "Search")}</span>
                <kbd>⌘ K</kbd>
              </button>
            <div className="mono-top-actions">
              <DashboardPreferences desktop />
              <button
                ref={bell}
                className="mono-bell"
                onClick={() => setNotifications((v) => !v)}
                aria-label={s("Benachrichtigungen", "Notifications")}
                aria-expanded={notifications}
              >
                <Bell size={17} />
                {(props.notification || props.supportRequests > 0) && <i />}
              </button>
              <CoinBadge />
              <button className="ct-bar-profile" ref={profile} aria-expanded={profileOpen}
                aria-label={s("Kontomenü", "Account menu")} onClick={() => setProfileOpen(!profileOpen)}>
                <span className="mono-top-avatar">
                  {props.user.image ? <img src={props.user.image} alt="" /> : props.user.name.charAt(0).toUpperCase()}
                </span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            </div>
          </header>
          <PopoverLayer anchor={profile} open={profileOpen} onClose={() => setProfileOpen(false)}
            width={288} align="end" minHeight={0} maxHeight={460} className="mono-notifications ct-top-menu">
            <DashboardPreferences />
            <section onClick={() => setProfileOpen(false)}>
              <Link href="/konto">{s("Mein Konto", "My account")}</Link>
              <Link href={`${root}/setup`}><Globe2 size={15} /> {s("Serversprache", "Server language")} · {language.toUpperCase()}</Link>
            </section>
          </PopoverLayer>
          <PopoverLayer
            anchor={bell}
            open={notifications}
            onClose={() => setNotifications(false)}
            width={320}
            align="end"
            minHeight={0}
            maxHeight={360}
            className="mono-notifications ct-top-menu"
          >
            <section data-no-translate>
              <header>
                <b>{s("Benachrichtigungen", "Notifications")}</b>
                <button
                  onClick={() => setNotifications(false)}
                  aria-label={s("Schließen", "Close")}
                >
                  <X size={16} />
                </button>
              </header>
              {props.supportRequests > 0 && (
                <Link
                  href={`${root}/help`}
                  onClick={() => setNotifications(false)}
                >
                  <LifeBuoy size={17} />
                  <span>
                    {props.supportRequests > 1 ? s(
                      `${props.supportRequests} offene Support-Anfragen`,
                      `${props.supportRequests} open support requests`,
                    ) : s(
                      "Eine Support-Anfrage wartet auf dich.",
                      "A support request is waiting for you.",
                    )}
                  </span>
                  <ArrowUpRight size={15} />
                </Link>
              )}
              {props.notification && <p>{props.notification}</p>}
              {!props.notification && !props.supportRequests && (
                <p>
                  {s("Alles auf dem neuesten Stand.", "You’re all caught up.")}
                </p>
              )}
              {props.notification && (
                <button
                  className="mono-text-button"
                  onClick={props.onClearNotification}
                >
                  {s("Als gelesen markieren", "Mark as read")}
                </button>
              )}
            </section>
          </PopoverLayer>
          <main id="mono-main" tabIndex={-1} className="mono-main">
            {props.maintenance && (
              <div className="mono-maintenance" role="status">
                <ShieldCheck size={17} />
                {s("Wartungsmodus aktiv.", "Maintenance mode is active.")}
              </div>
            )}
            <div key={pathname} className="mono-page-enter">
              {props.children}
            </div>
            <footer className="mono-page-footer" data-no-translate>
              <span>
                CloudTIX <b>Workspace</b>
              </span>
              <span>
                {s("Dein Server. Deine Regeln.", "Your server. Your rules.")}
              </span>
            </footer>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}

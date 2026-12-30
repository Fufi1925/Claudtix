"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "next-auth/react";
import styles from "./ai-connect.module.css";
import { Search, ChevronLeft, ChevronRight, Cloud, Crown, Files, LifeBuoy, LockKeyhole, LogOut, Plug, Settings2, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { AccountDialog, useAccountCopy } from "@/components/account-ui";

const GROUPS = [
  { title: null, items: [
    ["profil", "Übersicht", "Overview", UserRound],
    ["premium", "Premium", "Premium", Crown],
  ] },
  { title: ["Anpassen", "Personalize"], items: [
    ["einstellungen", "Einstellungen", "Settings", Settings2],
    ["cloudy", "Cloudy", "Cloudy", Cloud],
    ["ki-verbinden", "KI verbinden", "Connect AI", Plug],
  ] },
  { title: ["Hilfe und Team", "Help and team"], items: [
    ["support", "Support", "Support", LifeBuoy],
    ["bewerbungen", "Bewerbung", "Application", Files],
  ] },
  { title: ["Schutz", "Protection"], items: [
    ["sicherheit", "Sicherheit", "Security", ShieldCheck],
    ["datenschutz", "Datenschutz", "Privacy", LockKeyhole],
    ["gefahrenbereich", "Konto löschen", "Delete account", Trash2],
  ] },
] as const;
type Section = typeof GROUPS[number]["items"][number];
export type AccountSection = Section[0];
const SECTIONS: readonly Section[] = GROUPS.flatMap(group => [...group.items] as Section[]);
/** Links from earlier versions of this page keep working. */
const ALIASES: Record<string, AccountSection> = { aktivitaet: "profil", konto: "profil" };
const PHONE = "(max-width: 800px)";

function sectionFromHash(hash: string): AccountSection | null {
  const key = hash.replace(/^#/, "");
  return ALIASES[key] ?? SECTIONS.find(item => item[0] === key)?.[0] ?? null;
}

/**
 * Phones browse a list and push a detail view; wide windows show both at once.
 * Every section exists in both layouts and has its own address.
 */
export function AccountWorkspace({ header, panels, values }: {
  header: ReactNode;
  panels: Record<AccountSection, ReactNode>;
  values: Partial<Record<AccountSection, ReactNode>>;
}) {
  const { en, t } = useAccountCopy();
  const [query, setQuery] = useState("");
  const matches = ([key,de,en]: Section) => [key,de,en,key === "ki-verbinden" ? "MCP ChatGPT Claude" : ""].some(label => label.toLowerCase().includes(query.trim().toLowerCase()));
  const [open, setOpen] = useState<AccountSection | null>(null);
  const [visited, setVisited] = useState<ReadonlySet<AccountSection>>(() => new Set(["profil"]));
  const [leaving, setLeaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const active = open ?? "profil";
  const nav = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  const previous = useRef<AccountSection | null | undefined>(undefined);

  const show = useCallback((key: AccountSection | null) => {
    if (key) setVisited(old => (old.has(key) ? old : new Set([...old, key])));
    setOpen(key);
  }, []);

  useEffect(() => {
    const sync = () => show(sectionFromHash(location.hash));
    // Next's Link changes the hash without a hashchange event, for example
    // "Einstellungen" in the main navigation while this page is already open.
    const links = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || nav.current?.contains(link)) return;
      if (link.origin !== location.origin || link.pathname !== location.pathname) return;
      show(sectionFromHash(link.hash));
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    document.addEventListener("click", links);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
      document.removeEventListener("click", links);
    };
  }, [show]);

  // Move position and keyboard focus with the view, but not on first paint.
  useEffect(() => {
    const before = previous.current;
    previous.current = open;
    if (before === undefined || before === open) return;
    if (matchMedia(PHONE).matches) {
      if (open) {
        window.scrollTo(0, 0);
        title.current?.focus({ preventScroll: true });
      } else {
        window.scrollTo(0, listScroll.current);
        nav.current?.querySelector<HTMLElement>(`[data-section="${before}"]`)?.focus({ preventScroll: true });
      }
    } else if (root.current && root.current.getBoundingClientRect().top < 0) {
      root.current.scrollIntoView({ block: "start" });
    }
  }, [open]);

  const current = SECTIONS.find(item => item[0] === active)!;
  const currentTitle = en ? current[2] : current[1];
  useEffect(() => {
    document.title = `${open ? currentTitle : en ? "Account" : "Konto"} · CloudTIX`;
  }, [open, currentTitle, en]);

  // One highlight travels between the sidebar rows instead of blinking.
  useLayoutEffect(() => {
    const list = nav.current;
    if (!list) return;
    const place = () => {
      const row = list.querySelector<HTMLElement>(`[data-section="${active}"]`);
      if (!row) { delete list.dataset.marked; return; }
      list.style.setProperty("--mark-top", `${row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop}px`);
      list.style.setProperty("--mark-height", `${row.offsetHeight}px`);
      list.dataset.marked = "true";
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(list);
    return () => resize.disconnect();
  }, [active, en, query]);

  function back() {
    if (history.state?.ctAccountList) { history.back(); return; }
    history.replaceState(null, "", location.pathname + location.search);
    show(null);
  }

  return (
    <div className="ct-workspace" data-view={open ? "detail" : "list"} ref={root}>
      <div className="ct-master">
        {header}
        <nav ref={nav} aria-label={t("Kontobereiche", "Account sections")}>
          <span className="ct-mark" aria-hidden />
          <label className={styles.find}>
            <Search size={18} aria-hidden/>
            <input type="search" aria-label={t("Tab suchen","Search tabs")} placeholder={t("Tab suchen …","Search tabs …")} value={query} onChange={event => setQuery(event.target.value)}/>
          </label>
          {!SECTIONS.some(matches) && <p role="status">{t("Kein Tab gefunden.","No matching tabs.")}</p>}
          {GROUPS.map((group, index) => group.items.some(matches) && (
            <div className="ct-nav-group" key={index}>
              {group.title && <h2>{en ? group.title[1] : group.title[0]}</h2>}
              <ul>
                {group.items.filter(matches).map(([key, de, english, Icon]) => {
                  const value = values[key];
                  return <li key={key}>
                    <a href={"#" + key} data-section={key} data-destructive={key === "gefahrenbereich" || undefined}
                      aria-current={key === active ? "page" : undefined}
                      onClick={event => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        if (!open) listScroll.current = window.scrollY;
                        if (open !== key) {
                          // Only a phone's list is a place to return to with one step.
                          history.pushState({ ctAccountList: !open }, "", "#" + key);
                          show(key);
                        }
                      }}>
                      <Icon size={20} strokeWidth={1.8} aria-hidden />
                      <span>{en ? english : de}</span>
                      {value && <small>{value}</small>}
                      <ChevronRight className="ct-chevron" size={18} aria-hidden />
                    </a>
                  </li>;
                })}
              </ul>
            </div>
          ))}
          <div className="ct-nav-group">
            <ul><li><button type="button" onClick={() => setLeaving(true)}>
              <LogOut size={20} strokeWidth={1.8} aria-hidden /><span>{t("Abmelden", "Sign out")}</span>
            </button></li></ul>
          </div>
        </nav>
      </div>

      <div className="ct-detail">
        <button type="button" className="ct-back" onClick={back}><ChevronLeft size={22} aria-hidden />{t("Konto", "Account")}</button>
        <h2 className="ct-title" ref={title} tabIndex={-1}>{currentTitle}</h2>
        {SECTIONS.map(([key, de, english]) => visited.has(key) &&
          <div className="ct-pane" role="region" aria-label={en ? english : de} hidden={active !== key} key={key}>{panels[key]}</div>)}
      </div>

      <AccountDialog open={leaving} onClose={() => setLeaving(false)} busy={signingOut} title={t("Von CloudTIX abmelden?", "Sign out of CloudTIX?")}>
        <p>{t("Du wirst nur in diesem Browser abgemeldet. Deine Daten und Einstellungen bleiben erhalten.", "You’ll be signed out in this browser only. Your data and settings stay in place.")}</p>
        <div className="ct-dialog-actions">
          <button type="button" className="ct-button" disabled={signingOut} onClick={() => setLeaving(false)}>{t("Abbrechen", "Cancel")}</button>
          <button type="button" className="ct-button" data-kind="primary" disabled={signingOut}
            onClick={() => { setSigningOut(true); void signOut({ callbackUrl: "/" }).catch(() => setSigningOut(false)); }}>{t("Abmelden", "Sign out")}</button>
        </div>
      </AccountDialog>
    </div>
  );
}

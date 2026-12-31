"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import localFont from "next/font/local";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowRight, LogIn, Menu, Sparkles, UserRound, X } from "lucide-react";
import { BRAND, BRAND_LOGO } from "@/lib/brand";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { GLASS_INVITE_URL, INVITE_URL } from "@/components/site-nav";
import { SUPPORT_INVITE } from "@/lib/legal";
import { HOME_2027_PATH } from "@/lib/home-2027";
import { HOME_GLASS_PATH, isSkyPreview } from "@/lib/home-sky";
import { loginUrl } from "@/lib/auth-navigation";
import styles from "./global-navigation.module.css";

const menuFont = localFont({
  src: "../public/fonts/unbounded-latin-variable.woff",
  weight: "200 900",
  display: "swap",
  preload: false,
  variable: "--font-public-menu",
});

/** Shared navigation on public pages and authenticated workspaces. */
export function GlobalNavigation() {
  const { language } = useLanguage();
  const { data: session, status } = useSession();
  const signedIn =
    status === "authenticated" &&
    Boolean(session?.user?.id && session.hasDiscordToken && !session.revoked);
  const showLogin = status !== "loading" && !signedIn;
  const loginHref = loginUrl("/dashboard/guilds");
  const dashboardHref = status === "unauthenticated" ? loginHref : "/dashboard/guilds";
  const copy = (de: string, en: string) => (language === "en" ? en : de);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [active, setActive] = useState("");
  // Test homepages keep section links on their own address.
  const glass = pathname === HOME_GLASS_PATH;
  const sky = isSkyPreview(pathname);
  const preview = pathname === HOME_2027_PATH || sky;
  const homepage = pathname === "/" || preview;
  const home = preview ? pathname : "/";
  const [scrolled, setScrolled] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const links =
    homepage
      ? [
          { href: dashboardHref, label: "Dashboard" },
          { href: `${home}#cloudy`, label: "Cloudy" },
          { href: glass ? `${home}#tickets` : sky ? "/docs" : `${home}#setup`, label: glass ? "Tickets" : copy("Einrichtung", "Setup") },
          { href: glass ? "/premium" : `${home}#premium`, label: "Premium" },
          { href: `${home}#faq`, label: "FAQ" },
        ]
      : !["/dashboard", "/konto", "/account"].some(prefix => pathname.startsWith(prefix)) ? [
          { href: "/docs", label: copy("Dokumentation", "Documentation") },
          { href: "/commands", label: copy("Befehle", "Commands") },
          { href: "/premium", label: "Premium" },
          { href: "/status", label: "Status" },
          { href: "/team", label: "Team" },
          { href: "/growth", label: copy("Wachstum", "Growth") },
        ] : [
          { href: dashboardHref, label: "Dashboard" },
          { href: "/team", label: "Team" },
          { href: "/growth", label: copy("Wachstum", "Growth") },
          {
            href: "/konto#einstellungen",
            label: copy("Einstellungen", "Settings"),
          },
          { href: "/konto", label: copy("Profil", "Profile") },
        ];

  const menuLinks = homepage ? [
    { href: `${home}#${sky ? "tickets" : "features"}`, label: glass ? "Tickets" : "Features" },
    { href: `${home}#cloudy`, label: "Cloudy" },
    ...(sky ? [] : [{ href: `${home}#setup`, label: copy("Einrichtung", "Setup") }]),
    { href: glass ? "/premium" : `${home}#premium`, label: "Premium" },
    { href: `${home}#faq`, label: "FAQ" },
    { href: "/growth", label: copy("Wachstum", "Growth") },
    { href: "/docs", label: copy("Dokumentation", "Documentation") },
    { href: "/commands", label: copy("Befehle", "Commands") },
    { href: "/status", label: "Status" },
  ] : links;

  const closeMenu = () => setOpen(false);
  const isActive = (href: string) => href.includes("#")
    ? pathname + active === href
    : pathname === href && !active;

  useEffect(() => {
    setOpen(false);
    const update = () => setActive(window.location.hash);
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [pathname]);
  useEffect(() => {
    if (!preview) return;
    const update = () => setScrolled(window.scrollY > 40);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [preview]);
  useEffect(() => {
    if (!open) return;
    const dialog = panel.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("[data-cloudy-nav-close]")?.focus();
    const previousOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    const wide = window.matchMedia("(min-width: 1101px)");
    const resize = () => {
      if (wide.matches) setOpen(false);
    };
    wide.addEventListener("change", resize);
    return () => {
      wide.removeEventListener("change", resize);
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      if (dialog.open) dialog.close();
      anchor.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    };
  }, [open]);

  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/"))
    return null;

  const navLinks = () =>
    links.map((link) => (
      <Link
        key={link.href}
        href={link.href}
        className={
          (
            link.href === "/dashboard/guilds"
              ? pathname.startsWith("/dashboard")
              : link.href.includes("#")
                ? pathname + active === link.href
                : pathname === link.href && !active
          )
            ? styles.active
            : undefined
        }
        aria-current={pathname + active === link.href ? "page" : undefined}
        onClick={() => {
          setActive(
            link.href.includes("#") ? "#" + link.href.split("#")[1] : "",
          );
          setOpen(false);
        }}
      >
        {link.label}
      </Link>
    ));

  return (
    <>
      <div className={styles.spacer} aria-hidden="true" />
      <header className={styles.header} data-clear={preview && !scrolled ? "true" : undefined}
        data-sky={sky ? "true" : undefined} data-glass-home={glass || undefined}
        data-theme-fixed={glass || (sky && !scrolled) ? "" : undefined} data-no-translate>
        <nav
          className={styles.bar}
          data-dashboard={String(pathname.startsWith("/dashboard"))}
          data-public-nav
          data-show-login={String(showLogin)}
          aria-label={copy("Hauptnavigation", "Main navigation")}
        >
          <Link
            href="/"
            className={styles.brand}
            aria-label={`${BRAND} ${copy("Startseite", "home")}`}
          >
            <img src={BRAND_LOGO} alt="" width={32} height={32} />
            <span>{BRAND}</span>
          </Link>
          <div className={styles.links}>{navLinks()}</div>
          <div className={styles.actions}>
            <div className={styles.theme}>
              <ThemeToggle embedded compact={!sky} />
            </div>
            <div className={styles.language}>
              <LanguageSwitcher compactLabel />
            </div>
            {signedIn && session?.user && (
              <Link
                href="/konto"
                className={styles.account}
                aria-label={copy("Mein Konto", "My account")}
                title={copy("Mein Konto", "My account")}
              >
                {session.user.image ? (
                  <img src={session.user.image} alt="" width={30} height={30} />
                ) : (
                  <UserRound size={18} />
                )}
              </Link>
            )}
            {showLogin && (
              <Link
                href={loginHref}
                className={`${styles.login} theme-filter-reset`}
              >
                <LogIn size={16} aria-hidden="true" />
                {copy("Anmelden", "Sign in")}
              </Link>
            )}

            <a
              href={glass ? GLASS_INVITE_URL : INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.invite} theme-filter-reset`}
            >
              {copy("Bot einladen", "Invite bot")}
            </a>
            <div className={styles.menuAnchor} ref={anchor}>
              <button
                type="button"
                className={styles.menuButton}
                aria-label={copy("Menü", "Menu")}
                aria-expanded={open}
                aria-controls="public-navigation-drawer"
                data-cloudy-nav-toggle
                onClick={() => setOpen((value) => !value)}
              >
                {open ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </nav>
      </header>
      {open && createPortal(
        <dialog id="public-navigation-drawer" ref={panel}
          className={`${styles.drawer} ${menuFont.variable} theme-filter-reset`}
          aria-label={copy("Hauptnavigation", "Main navigation")} aria-modal="true" data-no-translate
          onCancel={event => { event.preventDefault(); closeMenu(); }} onClose={closeMenu}>
          <div className={styles.menuViewport}>
            <div className={styles.drawerContent}>
              <div className={styles.drawerBar}>
                <Link href="/" className={styles.drawerBrand} onClick={() => { setActive(""); closeMenu(); }}>
                  <img src={BRAND_LOGO} alt="" width={38} height={38} /><span>{BRAND}</span>
                </Link>
                <button type="button" className={styles.drawerClose} data-cloudy-nav-close
                  aria-label={copy("Menü schließen", "Close menu")} onClick={closeMenu}><X size={24} /></button>
              </div>
              <nav className={styles.drawerLinks} aria-label={copy("Seiten und Bereiche", "Pages and sections")}>
                {menuLinks.map((link, index) => <Link key={link.href} href={link.href}
                  data-active={isActive(link.href)} aria-current={isActive(link.href) ? "location" : undefined}
                  style={{ animationDelay: `${index * 35}ms` }}
                  onClick={() => { setActive(link.href.includes("#") ? "#" + link.href.split("#")[1] : ""); closeMenu(); }}>
                  <span className={styles.linkNumber} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <span className={styles.linkLabel}>{link.label}</span><ArrowRight size={20} aria-hidden="true" />
                </Link>)}
              </nav>
              <div className={styles.drawerSettings}>
                <LanguageSwitcher inline />
                <div className={styles.drawerTheme}><ThemeToggle embedded compact showLabel /></div>
              </div>
              <div className={styles.drawerActions}>
                <Link href={showLogin ? loginHref : "/dashboard/guilds"} onClick={closeMenu}>
                  {showLogin ? <LogIn size={18} /> : <UserRound size={18} />}{showLogin ? copy("Anmelden", "Sign in") : "Dashboard"}
                </Link>
                <a href={glass ? GLASS_INVITE_URL : INVITE_URL} target="_blank" rel="noopener noreferrer" onClick={closeMenu}>
                  {copy("Bot einladen", "Invite bot")}<ArrowRight size={18} />
                </a>
              </div>
              <aside className={styles.drawerNote}>
                <Sparkles size={23} aria-hidden="true" /><div><strong>{copy("Dein Server. Dein Überblick.", "Your server. Your overview.")}</strong>
                <p>{copy("Module, Rollen und Einstellungen – alles an einem Ort.", "Modules, roles and settings – all in one place.")}</p></div>
              </aside>
              <nav className={styles.drawerSecondary} aria-label={copy("Weitere Links", "More links")}>
                <Link href="/team" onClick={closeMenu}>Team</Link>
                <Link href="/commands" onClick={closeMenu}>{copy("Befehle", "Commands")}</Link>
                <Link href="/ideas" onClick={closeMenu}>{copy("Ideen", "Ideas")}</Link>
                <Link href="/premium" onClick={closeMenu}>{copy("Preise", "Pricing")}</Link>
                <Link href="/konto" onClick={closeMenu}>{copy("Mein Konto", "My account")}</Link>
                <a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer" onClick={closeMenu}>Support</a>
              </nav>
            </div>
          </div>
        </dialog>, document.body,
      )}
    </>
  );
}

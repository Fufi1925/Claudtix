"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { LogIn, Menu, UserRound, X } from "lucide-react";
import { BRAND, BRAND_LOGO } from "@/lib/brand";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { PopoverLayer } from "@/components/ui/popover-layer";
import { INVITE_URL } from "@/components/site-nav";
import { SUPPORT_INVITE } from "@/lib/legal";
import { loginUrl } from "@/lib/auth-navigation";
import styles from "./global-navigation.module.css";

/** Shared navigation on public pages and authenticated workspaces. */
export function GlobalNavigation() {
  const { language } = useLanguage();
  const { data: session, status } = useSession();
  const signedIn =
    status === "authenticated" &&
    Boolean(session?.user?.id && session.accessToken && !session.revoked);
  const showLogin = status !== "loading" && !signedIn;
  const loginHref = loginUrl("/dashboard");
  const copy = (de: string, en: string) => (language === "en" ? en : de);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [active, setActive] = useState("");
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const links =
    pathname === "/"
      ? [
          { href: "/dashboard", label: "Dashboard" },
          { href: "/#cloudy", label: "Cloudy" },
          { href: "/#setup", label: copy("Einrichtung", "Setup") },
          { href: "/#premium", label: "Premium" },
          { href: "/#faq", label: "FAQ" },
        ]
      : [
          { href: "/dashboard", label: "Dashboard" },
          { href: "/team", label: "Team" },
          { href: "/growth", label: copy("Wachstum", "Growth") },
          {
            href: "/konto#einstellungen",
            label: copy("Einstellungen", "Settings"),
          },
          { href: "/konto", label: copy("Profil", "Profile") },
        ];

  useEffect(() => {
    setOpen(false);
    const update = () => setActive(window.location.hash);
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      panel.current?.querySelector<HTMLAnchorElement>("a")?.focus(),
    );
    const wide = window.matchMedia("(min-width: 1101px)");
    const resize = () => {
      if (wide.matches) setOpen(false);
    };
    wide.addEventListener("change", resize);
    return () => {
      cancelAnimationFrame(frame);
      wide.removeEventListener("change", resize);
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
            link.href === "/dashboard"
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
      <header className={styles.header} data-no-translate>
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
              <ThemeToggle embedded compact />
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
              href={INVITE_URL}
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
        <PopoverLayer
          anchor={anchor}
          open={open}
          onClose={() => {
            setOpen(false);
            anchor.current?.querySelector<HTMLButtonElement>("button")?.focus();
          }}
          align="end"
          width={340}
          minHeight={0}
          className={styles.popup}
        >
          <div
            id="public-navigation-drawer"
            ref={panel}
            className={styles.mobileMenu}
          >
            <div className={styles.menuHeading}>
              <span>{copy("Menü", "Menu")}</span>
              <button
                type="button"
                data-cloudy-nav-close
                aria-label={copy("Menü schließen", "Close menu")}
                onClick={() => {
                  setOpen(false);
                  anchor.current
                    ?.querySelector<HTMLButtonElement>("button")
                    ?.focus();
                }}
              >
                <X size={18} />
              </button>
            </div>
            {navLinks()}
            {showLogin && (
              <Link href={loginHref} onClick={() => setOpen(false)}>
                {copy("Anmelden", "Sign in")}
              </Link>
            )}
            {pathname === "/" && (
              <>
                <Link href="/team" onClick={() => setOpen(false)}>
                  Team
                </Link>
                <Link href="/growth" onClick={() => setOpen(false)}>
                  {copy("Wachstum", "Growth")}
                </Link>
                <Link href="/konto" onClick={() => setOpen(false)}>
                  {copy("Profil", "Profile")}
                </Link>
              </>
            )}
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              {copy("Bot einladen", "Invite bot")}
            </a>
            <Link href="/#features" onClick={() => setOpen(false)}>
              Features
            </Link>
            <Link href="/premium" onClick={() => setOpen(false)}>
              {copy("Preise", "Pricing")}
            </Link>
            <Link href="/commands" onClick={() => setOpen(false)}>
              {copy("Befehle", "Commands")}
            </Link>
            <Link href="/ideas" onClick={() => setOpen(false)}>
              {copy("Ideen", "Ideas")}
            </Link>
            <a
              href={SUPPORT_INVITE}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              {copy("Support-Server", "Support server")}
            </a>
            <div className={styles.mobileControls}>
              <ThemeToggle embedded compact />
              <LanguageSwitcher compactLabel />
            </div>
          </div>
        </PopoverLayer>
      </header>
    </>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Menu, UserRound, X } from "lucide-react";
import { BRAND, BRAND_LOGO } from "@/lib/brand";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { PopoverLayer } from "@/components/ui/popover-layer";
import { INVITE_URL } from "@/components/site-nav";
import { SUPPORT_INVITE } from "@/lib/legal";
import styles from "./homepage-nav.module.css";

/** The homepage navigation is mounted exclusively by the homepage. */
export function HomepageNav() {
  const { language } = useLanguage();
  const { data: session } = useSession();
  const copy = (de: string, en: string) => (language === "en" ? en : de);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("#features");
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const links = [
    { href: "#features", label: "Features" },
    { href: "#premium", label: copy("Preise", "Pricing") },
    { href: "#faq", label: "FAQ" },
    { href: "/commands", label: copy("Befehle", "Commands") },
    { href: "/team", label: "Team" },
    { href: "/ideas", label: copy("Ideen", "Ideas") },
  ];

  useEffect(() => {
    const sections = ["features", "premium", "faq"]
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => Boolean(element));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) setActive(`#${entry.target.id}`);
      },
      { rootMargin: "-15% 0px -65% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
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

  const navLinks = () =>
    links.map((link) => (
      <Link
        key={link.href}
        href={link.href}
        className={active === link.href ? styles.active : undefined}
        aria-current={active === link.href ? "location" : undefined}
        onClick={() => {
          if (link.href.startsWith("#")) setActive(link.href);
          setOpen(false);
        }}
      >
        {link.label}
      </Link>
    ));

  return (
    <header className={styles.header} data-no-translate>
      <nav
        className={styles.bar}
        data-public-nav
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
          {session?.user && (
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
          <Link href="/dashboard" className={styles.dashboard}>
            Dashboard
          </Link>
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
          <Link href="/dashboard" onClick={() => setOpen(false)}>
            Dashboard
          </Link>
          {session?.user && (
            <Link href="/konto" onClick={() => setOpen(false)}>
              {copy("Mein Konto", "My account")}
            </Link>
          )}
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
  );
}

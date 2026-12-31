"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { applyTheme, changeTheme, THEME_CHANGE, THEME_BUSY, type DashboardTheme } from "@/lib/theme";
import { HOME_2027_PATH } from "@/lib/home-2027";
import { HOME_GLASS_PATH, isSkyPreview } from "@/lib/home-sky";
export type { DashboardTheme } from "@/lib/theme";

/** Global, persistent light/dark switch. Dark is the default for new users. */
export function ThemeToggle({
  embedded = false,
  compact = false,
  showLabel = false,
}: {
  embedded?: boolean;
  compact?: boolean;
  showLabel?: boolean;
}) {
  const [theme, setTheme] = useState<DashboardTheme>("dark");
  const [busy, setBusy] = useState(false);
  const pathname = usePathname();
  const { language } = useLanguage();

  useEffect(() => {
    let selected: DashboardTheme =
      document.documentElement.dataset.theme === "light" ? "light" : "dark";
    try {
      const saved = window.localStorage.getItem("dashboard-theme");
      if (saved === "light" || saved === "dark") selected = saved;
    } catch {
      /* The current document theme still works without storage. */
    }
    setTheme(selected);
    applyTheme(selected);
    const sync = (event: Event) => {
      const next = (event as CustomEvent<DashboardTheme>).detail;
      if (next === "light" || next === "dark") setTheme(next);
    };
    const progress = (event: Event) => setBusy((event as CustomEvent<boolean>).detail);
    const storage = (event: StorageEvent) => {
      if (event.key === "dashboard-theme" && (event.newValue === "light" || event.newValue === "dark")) applyTheme(event.newValue);
    };
    window.addEventListener(THEME_CHANGE, sync);
    window.addEventListener(THEME_BUSY, progress);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener(THEME_CHANGE, sync);
      window.removeEventListener(THEME_BUSY, progress);
      window.removeEventListener("storage", storage);
    };
  }, []);

  const choose = (next: DashboardTheme) => {
    void changeTheme(next, pathname === HOME_GLASS_PATH && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  };

  // The homepage and login panel already include their own theme controls.
  if (
    !embedded &&
    (pathname === "/" ||
      pathname === HOME_2027_PATH ||
      isSkyPreview(pathname) ||
      pathname.startsWith("/auth/") ||
      pathname.startsWith("/dashboard") ||
      pathname.startsWith("/Tickets/Transkript/"))
  )
    return null;

  if (compact)
    return (
      <button
        type="button"
        className="cloudtix-workspace-theme-button"
        disabled={busy}
        aria-busy={busy}
        onClick={() => choose(theme === "dark" ? "light" : "dark")}
        aria-label={
          theme === "dark"
            ? (language === "en" ? "Enable light mode" : "Helles Design aktivieren")
            : (language === "en" ? "Enable dark mode" : "Dunkles Design aktivieren")
        }
        title={theme === "dark" ? (language === "en" ? "Light mode" : "Helles Design") : (language === "en" ? "Dark mode" : "Dunkles Design")}
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        {showLabel && <span>{theme === "dark" ? (language === "en" ? "Light" : "Hell") : (language === "en" ? "Dark" : "Dunkel")}</span>}
      </button>
    );

  return (
    <div
      className={`dashboard-theme-toggle flex items-center rounded-full p-1 ${embedded ? "relative" : "fixed bottom-5 right-5 z-40"}`}
      role="group"
      aria-label={language === "en" ? "Colour theme" : "Farbschema"}
      aria-busy={busy}
    >
      <button
        type="button"
        onClick={() => choose("light")}
        disabled={busy}
        aria-label={language === "en" ? "Light mode" : "Helles Design"}
        aria-pressed={theme === "light"}
        title={language === "en" ? "Light" : "Hell"}
        className="grid h-8 w-8 place-items-center rounded-full transition-colors"
      >
        <Sun className="h-4 w-4" />
        {showLabel && (language === "en" ? "Light" : "Hell")}
      </button>
      <button
        type="button"
        onClick={() => choose("dark")}
        disabled={busy}
        aria-label={language === "en" ? "Dark mode" : "Dunkles Design"}
        aria-pressed={theme === "dark"}
        title={language === "en" ? "Dark" : "Dunkel"}
        className="grid h-8 w-8 place-items-center rounded-full transition-colors"
      >
        <Moon className="h-4 w-4" />
        {showLabel && (language === "en" ? "Dark" : "Dunkel")}
      </button>
    </div>
  );
}

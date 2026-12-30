"use client";

import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export function DashboardPreferences({ desktop = false }: { desktop?: boolean }) {
  const { language } = useLanguage();
  const en = language === "en";
  if (desktop) return (
    <div className="ct-bar-settings">
      <ThemeToggle embedded />
      <LanguageSwitcher compactLabel />
    </div>
  );
  return (
    <div className="ct-menu-settings" data-no-translate>
      <div>
        <strong>{en ? "Language" : "Sprache"}</strong>
        <LanguageSwitcher inline />
      </div>
      <div>
        <strong>{en ? "Appearance" : "Darstellung"}</strong>
        <ThemeToggle embedded showLabel />
      </div>
    </div>
  );
}

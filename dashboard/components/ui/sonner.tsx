/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                                                                  ║
 * ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
 * ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
 * ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
 * ║                                                                  ║
 * ║           © 2026 CloudTIX Devs — All Rights Reserved               ║
 * ║                                                                  ║
 * ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
 * ║   youtube  ──  https://youtube.com/@UniversityBotDevs                   ║
 * ║                                                                  ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import "./notifications.css";
import { Check, CircleAlert, Info, TriangleAlert, LoaderCircle, X } from "lucide-react";
import { Toaster as Sonner } from "sonner";
import { currentTheme, THEME_CHANGE, type DashboardTheme } from "@/lib/theme";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const [theme, setTheme] = useState<DashboardTheme>("dark");
  useEffect(() => {
    setTheme(currentTheme());
    const update = () => setTheme(currentTheme());
    window.addEventListener(THEME_CHANGE, update);
    return () => window.removeEventListener(THEME_CHANGE, update);
  }, []);
  const de = useLanguage().language === "de";
  return (
    <Sonner
      theme={theme}
      className="ct-alert-stack"
      duration={5400}
      visibleToasts={3}
      gap={10}
      offset={{ top: "calc(env(safe-area-inset-top, 0px) + 18px)" }}
      mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 10px)", left: 12, right: 12 }}
      containerAriaLabel={de ? "Mitteilungen" : "Notifications"}
      icons={{
        success: <Check />, error: <CircleAlert />, info: <Info />,
        warning: <TriangleAlert />, loading: <LoaderCircle />, close: <X />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: de ? "Schließen" : "Close",
        classNames: { toast: "ct-alert" },
      }}
      {...props}
    />
  );
};

export { Toaster };

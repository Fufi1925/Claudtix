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
import { Check } from "lucide-react";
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
  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: (
          <span
            style={{
              display: "grid",
              placeItems: "center",
              width: 24,
              height: 24,
              borderRadius: "50%",
              background: "#18b868",
              color: "white",
            }}
          >
            <Check size={15} strokeWidth={3} />
          </span>
        ),
      }}
      toastOptions={{
        style: {
          background: "var(--theme-panel, #151518)",
          color: "var(--theme-ink, #fafafa)",
          border: "1px solid var(--theme-line, #343438)",
        },
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-[#151515] group-[.toaster]:text-slate-200 group-[.toaster]:border-slate-800 group-[.toaster]:shadow-2xl group-[.toaster]:rounded-2xl group-[.toaster]:p-4",
          description:
            "group-[.toast]:text-slate-500 group-[.toast]:text-[11px] group-[.toast]:font-medium",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-slate-800 group-[.toast]:text-slate-400",
          success:
            "group-[.toaster]:border-emerald-500/50 group-[.toaster]:bg-emerald-500/5",
          error:
            "group-[.toaster]:border-blue-500/50 group-[.toaster]:bg-blue-500/5",
          loading:
            "group-[.toaster]:border-primary/50 group-[.toaster]:bg-primary/5",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };

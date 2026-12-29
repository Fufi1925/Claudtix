"use client";

import { LayoutTemplate } from "lucide-react";
import { useWebsiteLocale } from "@/lib/i18n/locale";

/** Shown while a connected AI's Components V2 design replaces the fields below. */
export function MessageDesignNotice({ blocks, disabled, onRemove, pending = false }: {
  blocks: number; disabled?: boolean; onRemove: () => void; pending?: boolean;
}) {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => locale === "en-GB" ? en : de;
  return <div role="status" data-no-translate className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/[0.04] p-4 sm:flex-row sm:items-center">
    <LayoutTemplate size={20} aria-hidden="true" className="shrink-0 text-slate-300" />
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-white">{t("Eigenes Components-V2-Design aktiv", "Custom Components V2 design active")}</p>
      <p className="mt-1 text-sm leading-6 text-slate-400">{t(
        `Deine verbundene KI hat ein Design mit ${blocks} Bausteinen gespeichert. Titel, Text und Bilder unten werden nicht angezeigt.`,
        `Your connected AI saved a design with ${blocks} blocks. The title, text and images below are not shown.`)}</p>
    </div>
    <button type="button" disabled={disabled || pending} aria-busy={pending} onClick={onRemove}
      className="min-h-11 shrink-0 rounded-xl border border-white/20 px-4 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-50">
      {t("Klassisches Design nutzen", "Use classic design")}
    </button>
  </div>;
}

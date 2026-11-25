"use client";

import React, { useId, useRef } from "react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { Check, ChevronDown, X } from "lucide-react";

/** Website language selection shared by public navigation and dashboards. */

// Flagge und Name je Sprache an einer Stelle — die beiden gehoeren
// zusammen und stehen deshalb nicht einzeln in Knopf und Liste.
const SPRACHEN = [
  { code: "de", flagge: "🇩🇪", name: "Deutsch" },
  { code: "en", flagge: "🇬🇧", name: "English" },
] as const;

function LanguageFlag({ code }: { code: "de" | "en" }) {
  return (
    <svg
      viewBox="0 0 30 20"
      width="20"
      height="14"
      className="shrink-0 rounded-sm theme-filter-reset"
      aria-hidden="true"
    >
      {code === "de" ? (
        <>
          <path fill="#111" d="M0 0h30v7H0z" />
          <path fill="#d00" d="M0 7h30v6H0z" />
          <path fill="#ffce00" d="M0 13h30v7H0z" />
        </>
      ) : (
        <>
          <path fill="#012169" d="M0 0h30v20H0z" />
          <path stroke="#fff" strokeWidth="4" d="m0 0 30 20M30 0 0 20" />
          <path stroke="#c8102e" strokeWidth="1.5" d="m0 0 30 20M30 0 0 20" />
          <path fill="#fff" d="M12 0h6v20h-6zM0 7h30v6H0z" />
          <path fill="#c8102e" d="M13.5 0h3v20h-3zM0 8.5h30v3H0z" />
        </>
      )}
    </svg>
  );
}

export function LanguageSwitcher({
  compactLabel = false,
  inline = false,
}: {
  compactLabel?: boolean;
  inline?: boolean;
}) {
  const { language, setLanguage, t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const english = language === "en";

  const aktuell = SPRACHEN.find((s) => s.code === language) ?? SPRACHEN[0];

  if (inline) return (
    <div role="group" aria-label={t("language")} className="flex w-full items-center gap-2 rounded-full bg-[#191919] p-2">
      {SPRACHEN.map(sprache => <button key={sprache.code} type="button"
        aria-label={sprache.name} aria-pressed={language === sprache.code}
        onClick={() => setLanguage(sprache.code)}
        className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm transition-colors ${language === sprache.code ? "bg-[#080808] text-white" : "text-neutral-400 hover:bg-white/5 hover:text-white"}`}>
        <LanguageFlag code={sprache.code} /><span data-no-translate>{sprache.code.toUpperCase()}</span>
      </button>)}
    </div>
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="flex h-10 items-center gap-2 rounded-2xl border border-white/[.08] bg-white/[.045] px-2.5 text-sm font-medium text-slate-300 transition-all hover:bg-white/[.09] hover:text-white"
        title={t("language")}
        aria-label={t("language")}
        aria-haspopup="dialog"
      >
        {/* Flagge zuerst — sie sagt die Sprache auch ohne Text. */}
        <LanguageFlag code={aktuell.code} />
        <span
          data-no-translate
          className="hidden sm:inline text-xs font-bold tracking-wider"
        >
          {compactLabel ? aktuell.code.toUpperCase() : aktuell.name}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 text-slate-500"
        />
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(580px,calc(100vw_-_2rem))] max-h-[calc(100dvh_-_2rem)] overflow-y-auto rounded-[26px] border border-neutral-600 bg-neutral-900 p-5 text-white shadow-xl backdrop:bg-black/70 backdrop:backdrop-blur-md sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-2xl font-semibold tracking-tight">{english ? "Website language" : "Sprache der Website"}</h2>
            <p className="mt-2 text-sm text-neutral-300">{english ? "Choose a language for CloudTIX." : "Wähle deine Sprache für CloudTIX."}</p>
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label={english ? "Close" : "Schließen"}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-neutral-800 hover:bg-neutral-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          {SPRACHEN.map(sprache => (
            <button type="button" key={sprache.code} aria-pressed={language === sprache.code}
              onClick={() => { setLanguage(sprache.code); dialog.current?.close(); }}
              className="flex min-h-16 items-center gap-3 rounded-2xl border border-neutral-700 bg-neutral-800 px-4 text-left hover:bg-neutral-700 aria-pressed:border-neutral-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
              <LanguageFlag code={sprache.code} />
              <span className="flex min-w-0 flex-1 flex-col" data-no-translate>
                <strong className="text-sm">{sprache.name}</strong>
                <span className="mt-0.5 text-xs uppercase text-neutral-300">{sprache.code}</span>
              </span>
              {language === sprache.code && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </dialog>
    </div>
  );
}

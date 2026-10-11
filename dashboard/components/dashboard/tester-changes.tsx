"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Clock3,
  Copy,
  GitCommitHorizontal,
  Wrench,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { changeHref, testerDate, type ChangeEntry } from "@/lib/tester";

export function ChangeTimeline({ entries }: { entries: ChangeEntry[] }) {
  const locale = useWebsiteLocale();
  return (
    <ol className="relative divide-y divide-slate-800/70 before:absolute before:bottom-6 before:left-[18px] before:top-5 before:w-px before:bg-slate-800 before:content-['']">
      {entries.map((entry) => {
        const Icon =
          entry.tone === "new"
            ? Sparkles
            : entry.tone === "fix"
              ? Wrench
              : GitCommitHorizontal;
        return (
          <li
            key={entry.id}
            className="group flex gap-4 py-5 first:pt-1 last:pb-1"
          >
            <div className="relative z-10 mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-700/70 bg-[#171a22] text-sky-300">
              <Icon size={17} />
            </div>
            <article className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                <span className="font-medium text-sky-300">
                  {entry.kind_label}
                </span>
                {entry.scope && <span>{entry.scope}</span>}
                <time
                  dateTime={new Date(entry.at * 1000).toISOString()}
                  className="inline-flex items-center gap-1.5"
                >
                  <Clock3 size={12} />
                  {testerDate(entry.at, locale)}
                </time>
                {entry.breaking && (
                  <span className="rounded bg-orange-500/10 px-2 py-0.5 text-orange-300">
                    Umstellung beachten
                  </span>
                )}
              </div>
              <Link
                href={changeHref(entry.id)}
                className="block break-words text-base font-semibold leading-snug text-slate-100 hover:text-sky-300"
              >
                {entry.summary}
              </Link>
              {entry.detail && (
                <p className="text-sm leading-relaxed text-slate-400">
                  {entry.detail}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  href={changeHref(entry.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 hover:text-sky-200"
                >
                  Vollständig lesen <ArrowUpRight size={13} />
                </Link>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-200"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        new URL(changeHref(entry.id), window.location.origin)
                          .href,
                      );
                      toast.success("Link kopiert");
                    } catch {
                      toast.error("Der Link konnte nicht kopiert werden.");
                    }
                  }}
                  aria-label={`Link zu ${entry.summary} kopieren`}
                >
                  <Copy size={12} />
                  Link kopieren
                </button>
                <span className="ml-auto font-mono text-[11px] text-slate-600">
                  {entry.commit}
                </span>
              </div>
            </article>
          </li>
        );
      })}
    </ol>
  );
}

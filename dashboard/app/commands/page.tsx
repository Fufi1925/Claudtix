"use client";

/**
 * Das Befehlsverzeichnis.
 *
 * ── Aufbau ──────────────────────────────────────────────────────────
 *
 *   1. Suchfeld und Kategorie-Filter.
 *   2. Die besten 100 — nach echter Nutzung, sonst nach Rangfolge.
 *   3. Alle übrigen, nach Kategorie gruppiert.
 *
 * ── Warum die Liste vom Bot kommt ───────────────────────────────────
 *
 * Eine von Hand gepflegte Liste ist am Tag nach dem nächsten neuen
 * Befehl falsch. `/commands/` fragt den laufenden Bot: was er
 * anbietet, steht hier — ohne dass jemand daran denken muss.
 *
 * ── Warum „besten 100“ ehrlich beschriftet ist ──────────────────────
 *
 * Solange keine Nutzungszahlen vorliegen (frischer Deploy), ist die
 * Reihenfolge eine handverlesene Rangfolge, keine Rangliste. Genau
 * das steht dann auch da, statt eine Statistik zu behaupten, die es
 * nicht gibt.
 */

import { PublicPageArt } from "@/components/public-page-art";
import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";
import React from "react";
import Link from "next/link";
import {
  ChevronDown, Loader2, Search, Slash, Terminal,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/LanguageContext";

interface Befehl {
  name: string;
  category: string;
  description: string;
  aliases: string[];
  slash: boolean;
  signature: string;
  uses: number;
}

/** Eine Zeile in der Liste. */
function Zeile({ befehl, prefix }: { befehl: Befehl; prefix: string }) {
  useWebsiteLocale();
  const commandPrefix = befehl.category === "Slash" ? "/" : prefix;
  return (
    <div className="command-row" data-public-reveal>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-[14px] font-semibold text-white">
              {commandPrefix}
              {befehl.name}
            </code>
            {befehl.slash && (
              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
                <Slash className="h-2.5 w-2.5" />
                Slash
              </span>
            )}
            {befehl.uses > 0 && (
              <span className="text-[11px] text-slate-600">
                {befehl.uses.toLocaleString(websiteLocale())}&times; benutzt
              </span>
            )}
          </div>

          {befehl.signature && (
            <div className="mt-1 font-mono text-[11px] text-slate-600 truncate">
              {commandPrefix}
              {befehl.name} {befehl.signature}
            </div>
          )}

          {befehl.description && (
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
              {befehl.description}
            </p>
          )}

          {befehl.aliases.length > 0 && (
            <p className="mt-1.5 text-[11px] text-slate-600">
              Auch:{" "}
              {befehl.aliases.map((a) => (
                <code key={a} className="mr-1.5 text-slate-500">
                  {prefix}
                  {a}
                </code>
              ))}
            </p>
          )}
        </div>

        <span className="shrink-0 rounded-md border border-slate-800 px-2 py-0.5 text-[10px] text-slate-500">
          {befehl.category}
        </span>
      </div>
    </div>
  );
}

export default function CommandsPage() {
  useWebsiteLocale();
  const { language } = useLanguage();
  const t = (de:string,en:string) => language === "de" ? de : en;
  const [daten, setDaten] = React.useState<any>(null);
  const [laden, setLaden] = React.useState(true);
  const [fehler, setFehler] = React.useState("");
  const [suche, setSuche] = React.useState("");
  const [kategorie, setKategorie] = React.useState("");
  const [alleZeigen, setAlleZeigen] = React.useState(false);
  const [refresh, setRefresh] = React.useState(0);
  const [slashOnly, setSlashOnly] = React.useState(false);
  const [updated, setUpdated] = React.useState<Date | null>(null);

  React.useEffect(() => {
    let active = true;
    setLaden(true); setFehler("");
    api
      .getCommands()
      .then(value => { if(active){setDaten(value);setUpdated(new Date());} })
      .catch((e: any) =>
        {if(active)setFehler(e?.message || "Die Befehle ließen sich nicht laden.");},
      )
      .finally(() => {if(active)setLaden(false)});
    return () => {active=false};
  }, [refresh]);

  const alle: Befehl[] = daten?.commands || [];
  const prefix: string = daten?.prefix || ">";

  /** Was nach Suche und Filter übrig bleibt. */
  const gefiltert = React.useMemo(() => {
    const q = suche.trim().toLowerCase();
    return alle.filter((c) => {
      if (slashOnly && !c.slash) return false;
      if (kategorie && c.category !== kategorie) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.signature.toLowerCase().includes(q) ||
        c.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [alle, suche, kategorie, slashOnly]);

  // Wird gesucht oder gefiltert, ergibt eine Aufteilung in „Top 100“
  // und „Rest“ keinen Sinn mehr — dann zählt nur das Ergebnis.
  const sucht = Boolean(suche.trim() || kategorie || slashOnly);
  const top = gefiltert.slice(0, daten?.top_count ?? 100);
  const rest = gefiltert.slice(daten?.top_count ?? 100);

  /** Der Rest, nach Kategorie gruppiert. */
  const gruppen = React.useMemo(() => {
    const map = new Map<string, Befehl[]>();
    for (const c of rest) {
      if (!map.has(c.category)) map.set(c.category, []);
      map.get(c.category)!.push(c);
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [rest]);

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-slate-200">
      <SiteNav />

      <main className="public-container" data-page-layout="commands">
        <header className="commands-hero"><div>
          <span className="public-eyebrow">
            <Terminal className="h-3.5 w-3.5" />
            Befehle
          </span>
          <h1 className="public-title" data-no-translate>{t("CloudTIX-Befehle.","CloudTIX commands.")}<br /><span>{t("Suchen und nutzen.","Find and use them.")}</span></h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-slate-400">
            {laden
              ? "Wird geladen …"
              : fehler ? t("Das aktuelle Verzeichnis ist gerade nicht verfügbar.","The current directory is temporarily unavailable.") : t(`${alle.length} Befehle. Standard-Präfix: ${prefix}. Suche, filtere und finde deinen nächsten Befehl.`,`${alle.length} commands. Default prefix: ${prefix}. Search, filter and find your next command.`)}
          </p>
          <div data-no-translate className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-400"><button type="button" disabled={laden} onClick={()=>setRefresh(value=>value+1)} className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-40">{t("Verzeichnis aktualisieren","Refresh directory")}</button>{updated&&<span>{t("Vom laufenden Bot geladen um ","Loaded from the running bot at ")}{updated.toLocaleTimeString(websiteLocale())}</span>}<Link className="underline underline-offset-4" href="/docs#befehle">{t("Präfix & Befehlsrechte","Prefix & command permissions")}</Link></div>
        </div><PublicPageArt kind="commands" /></header>

        {/* Suche und Filter */}
        <div className="command-controls space-y-3">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              value={suche}
              aria-label={t("Befehle durchsuchen","Search commands")}
              onChange={(e) => setSuche(e.target.value)}
              placeholder={t("Befehl suchen …", "Search commands …")}
              className="w-full rounded-xl border border-slate-800 bg-[var(--cloudtix-card)] py-3 pl-11 pr-4 text-[15px] text-white placeholder:text-slate-600 focus:outline-none focus:border-slate-700 transition-colors"
            />
          </div>
          <label data-no-translate className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={slashOnly} onChange={event=>setSlashOnly(event.target.checked)}/>{t("Nur mit Slash-Befehl","Only commands with a slash variant")}</label>

          {daten?.categories?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setKategorie("")}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-[13px] transition-colors",
                  !kategorie
                    ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                    : "border-slate-800 bg-[var(--cloudtix-card)] text-slate-400 hover:border-slate-700",
                )}
              >
                Alle ({alle.length})
              </button>
              {daten.categories.map((k: any) => (
                <button
                  key={k.name}
                  type="button"
                  onClick={() => setKategorie(kategorie === k.name ? "" : k.name)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[13px] transition-colors",
                    kategorie === k.name
                      ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                      : "border-slate-800 bg-[var(--cloudtix-card)] text-slate-400 hover:border-slate-700",
                  )}
                >
                  {k.name} ({k.count})
                </button>
              ))}
            </div>
          )}
        </div>

        {laden && (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-400 opacity-60" />
          </div>
        )}

        {fehler && !laden && (
          <div className="rounded-2xl border border-slate-800 bg-[var(--cloudtix-card)] p-6">
            <p className="text-[15px] text-slate-300">{fehler}</p>
            <p className="mt-2 text-[13px] text-slate-500">
              Der Bot antwortet gerade nicht. Die Befehle stehen auch im
              Discord unter <code className="text-slate-400">{prefix}help</code>.
            </p>
          </div>
        )}

        {!laden && !fehler && (
          <>
            {sucht ? (
              <>
                <h2 className="mb-4 text-[15px] font-bold text-white">
                  {gefiltert.length}{" "}
                  {gefiltert.length === 1 ? "Treffer" : "Treffer"}
                </h2>
                <div className="space-y-2">
                  {gefiltert.map((c) => (
                    <Zeile key={c.name} befehl={c} prefix={prefix} />
                  ))}
                </div>
                {gefiltert.length === 0 && (
                  <p className="py-12 text-center text-[15px] text-slate-500">
                    Nichts gefunden. Andere Schreibweise versuchen?
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="mb-4 flex items-baseline justify-between gap-4">
                  <h2 className="text-[20px] font-bold text-white">
                    Die {top.length} wichtigsten
                  </h2>
                  <span className="text-[12px] text-slate-600">
                    {daten?.ranked_by_usage
                      ? "nach tatsächlicher Nutzung"
                      : "nach Wichtigkeit sortiert"}
                  </span>
                </div>
                <div className="space-y-2">
                  {top.map((c) => (
                    <Zeile key={c.name} befehl={c} prefix={prefix} />
                  ))}
                </div>

                {rest.length > 0 && (
                  <div className="mt-12">
                    <button
                      type="button"
                      onClick={() => setAlleZeigen((a) => !a)}
                      className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[var(--cloudtix-card)] px-5 py-4 text-left transition-colors hover:border-slate-700"
                    >
                      <span>
                        <span className="block text-[16px] font-bold text-white">
                          Alle übrigen {rest.length} Befehle
                        </span>
                        <span className="mt-0.5 block text-[13px] text-slate-500">
                          Nach Kategorie geordnet
                        </span>
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-5 w-5 shrink-0 text-indigo-400 transition-transform",
                          alleZeigen && "rotate-180",
                        )}
                      />
                    </button>

                    {alleZeigen && (
                      <div className="mt-6 space-y-8">
                        {gruppen.map(([name, liste]) => (
                          <div key={name}>
                            <h3 className="mb-3 text-[13px] font-bold uppercase tracking-widest text-slate-500">
                              {name} ({liste.length})
                            </h3>
                            <div className="space-y-2">
                              {liste.map((c) => (
                                <Zeile key={c.name} befehl={c} prefix={prefix} />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}

        <div className="mt-16 rounded-2xl border border-slate-800 bg-[var(--cloudtix-card)] p-6">
          <h3 className="text-[16px] font-bold text-white">
            Etwas nicht gefunden?
          </h3>
          <p className="mt-2 text-[14px] leading-relaxed text-slate-400">
            Im Discord zeigt <code className="text-slate-300">{prefix}help</code>{" "}
            die im jeweiligen Kontext verfügbaren Hilfen. Einstellungen zu den
            Befehlen — Präfix, wer sie ohne Präfix nutzen darf, welche Module
            an sind — stehen im{" "}
            <Link href="/dashboard" className="text-indigo-400 hover:text-indigo-300">
              Dashboard
            </Link>
            .
          </p>
          <div data-no-translate className="mt-4 flex flex-wrap gap-4 text-sm text-indigo-300"><Link href="/docs#support-warteraum">{t("Support-Warteraum einrichten","Set up the support waiting room")}</Link><Link href="/docs#abmeldung">{t("Abmeldung einrichten","Set up absences")}</Link><Link href="/docs#cloudy">{t("Cloudy einstellen","Customize Cloudy")}</Link></div>
        </div>
      </main>


    </div>
  );
}

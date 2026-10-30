"use client";

/** Public setup guides and searchable, directly linkable product topics. */

import React from "react";
import { normalisiereMarke } from "@/lib/brand";
import Link from "next/link";
import {
  ArrowUpRight, Bot, LayoutDashboard, LifeBuoy, Search, Shield,
  SlidersHorizontal, Terminal, X,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SUPPORT_INVITE } from "@/lib/legal";
import { cn } from "@/lib/utils";
import { PublicGuide } from "@/components/public-guide";
import { PUBLIC_GUIDES, PUBLIC_CONTENT_UPDATED, publicCopy, type PublicGuide as Guide } from "@/lib/public-site-content";
import { useLanguage } from "@/lib/i18n/LanguageContext";

const BRAND = normalisiereMarke(process.env.NEXT_PUBLIC_BRAND_NAME);

/** Das Standard-Präfix. Steht so in der FAQ der Startseite. */
const PREFIX = ">";

type Abschnitt = {
  id: string;
  titel: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Zusätzliche Suchbegriffe, die nicht im sichtbaren Text stehen. */
  stichworte: string;
  inhalt: React.ReactNode;
  guide?: Guide;
};

/** Ein Absatz. */
function P({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[15px] leading-relaxed text-slate-400">{children}</p>
  );
}
function CopyP({de,en}:{de:string,en:string}) {
  const {language}=useLanguage();
  return <p data-no-translate className="text-[15px] leading-relaxed text-slate-400">{language === "de" ? de : en}</p>;
}

/** Ein Befehl oder Wert zum Abtippen. */
function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded-md border border-slate-800 bg-[var(--cloudtix-field)] px-1.5 py-0.5 font-mono text-[13px] text-indigo-300">
      {children}
    </code>
  );
}

/** Eine nummerierte Anleitung. */
function Schritte({ items }: { items: string[] }) {
  return (
    <ol className="space-y-3">
      {items.map((text, i) => (
        <li key={text} className="flex gap-3">
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border border-slate-800 bg-[var(--cloudtix-field)] text-[11px] font-semibold tabular-nums text-slate-400">
            {i + 1}
          </span>
          <span className="text-[15px] leading-relaxed text-slate-400">
            {text}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Die Bereiche des Dashboards.
 *
 * Abgezählt aus `app/dashboard/guild/[guildId]/` — dort liegt pro
 * Bereich ein Ordner. Die Liste hier ist eine Auswahl der
 * gebräuchlichsten Module und Werkzeuge.
 */
const DASHBOARD_BEREICHE = [
  "Automod", "Anti-Nuke", "Verifizierung", "Tickets", "Willkommen",
  "Abschied", "Level-System", "Musik", "Gewinnspiele", "Bewerbungen",
  "Teamliste", "Team-Update", "Protokollierung", "Auto-Rollen",
  "Reaktions-Rollen", "Join to Create", "Support-Warteraum",
  "Server-Vorlagen", "Einladungen", "Zählen",
];


const ABSCHNITTE: Abschnitt[] = [
  {
    id: "start",
    titel: "Bot hinzufügen",
    icon: Bot,
    stichworte: "einladen invite installieren anfangen rechte berechtigungen",
    inhalt: (
      <>
        <P>
          {BRAND} wird über Discord autorisiert. Du brauchst auf dem Server
          das Recht <em>Server verwalten</em> oder Administrator — sonst
          bietet Discord den Server bei der Auswahl gar nicht an.
        </P>
        <Schritte
          items={[
            "Oben auf „Bot hinzufügen“ klicken. Discord fragt, auf welchen Server er soll.",
            "Server auswählen und die Rechte bestätigen.",
            "Im Dashboard anmelden — mit demselben Discord-Konto.",
            "Server auswählen und die Bereiche einschalten, die du brauchst.",
          ]}
        />
        <P>
          Nach dem Hinzufügen ist der Bot da, aber noch fast untätig: außer
          den Grundbefehlen ist nichts eingeschaltet. Das ist Absicht — ein
          Bot, der ungefragt moderiert, richtet mehr Schaden an als Nutzen.
        </P>
      </>
    ),
  },
  {
    id: "rechte",
    titel: "Welche Rechte der Bot braucht",
    icon: Shield,
    stichworte: "permissions berechtigungen administrator rollen sicherheit",
    inhalt: (
      <>
        <CopyP de="CloudTIX fragt bei der Einladung Administrator an. Das deckt die Kanal- und Verwaltungsrechte der einzelnen Module ab. Ist Administrator vorhanden, musst du nicht zusätzlich einzelne Bot-Rechte einschalten." en="CloudTIX requests Administrator when invited. This includes the channel and management permissions required by individual modules. With Administrator enabled, you do not need to add separate bot permissions."/>
        <CopyP de="Bot-Rechte und dein Dashboard-Zugang sind getrennt. Ein freigegebener Zugang zum Server-Dashboard reicht zum Beispiel für Abmeldung auch ohne eigene Discord-Verwaltungsrechte. Besonders geschützte Aktionen wie Partnerschaften oder User Pull prüfen zusätzliche Rechte gesondert." en="Bot permissions and your dashboard access are separate. Granted access to the server dashboard is sufficient for Absence without your own Discord management permissions. Specially protected actions such as partnerships or User Pull check additional permissions separately."/>
        <P>
          <strong className="text-slate-300">Wichtig:</strong> Die Rolle des
          Bots muss in der Rollenliste <em>über</em> den Rollen stehen, die er
          vergeben oder entziehen soll. Discord lässt sonst nichts zu, egal
          welche Rechte die Rolle hat. Das ist die häufigste Ursache, wenn
          „nichts passiert“.
        </P>
      </>
    ),
  },
  {
    id: "dashboard",
    titel: "Das Dashboard",
    icon: LayoutDashboard,
    stichworte: "einstellungen konfiguration weboberflaeche panel",
    inhalt: (
      <>
        <CopyP de="Nach der Discord-Anmeldung einen freigegebenen Server auswählen. Die Module und Werkzeuge sind nach Themen geordnet. Laufende Module lassen sich einzeln schalten; Editoren und Bibliotheken sind Werkzeuge." en="After signing in with Discord, choose an authorized server. Modules and tools are grouped by topic. Running modules can be switched individually; editors and libraries are tools."/>
        <div className="flex flex-wrap gap-1.5">
          {DASHBOARD_BEREICHE.map((name) => (
            <span
              key={name}
              className="rounded-md border border-slate-800 bg-[var(--cloudtix-field)] px-2 py-1 text-[12px] text-slate-400"
            >
              {name}
            </span>
          ))}
          <span className="rounded-md border border-slate-800 bg-[var(--cloudtix-field)] px-2 py-1 text-[12px] text-slate-600">
            Weitere Module und Werkzeuge im Server-Dashboard
          </span>
        </div>
        <CopyP de="Einstellungen vor dem Verlassen speichern. Für normale Änderungen ist kein Bot-Neustart nötig. Eine Vorschau veröffentlicht noch keine Nachricht: Panels werden über Senden oder Aktualisieren ausdrücklich nach Discord übernommen." en="Save settings before leaving. Normal changes do not require a bot restart. A preview does not publish a message: use Send or Update to explicitly publish a panel on Discord."/>
        <CopyP de="Serverinhaber und Discord-Administratoren können ihren Server einrichten. Ein freigegebener Rollen- oder Nutzerzugang kann den Server-Dashboard-Zugang ebenfalls erteilen. Eine Anmeldung allein öffnet keine fremden Server; geschützte Aktionen behalten ihre eigenen Prüfungen." en="Server owners and Discord administrators can configure their server. A granted role or user access can also authorize the server dashboard. Signing in alone does not open other servers; protected actions retain their own checks."/>
      </>
    ),
  },
  {
    id: "befehle",
    titel: "Befehle und Präfix",
    icon: Terminal,
    stichworte: "prefix slash commands hilfe help noprefix",
    inhalt: (
      <>
        <CopyP de={`Klassische Befehle verwenden standardmäßig ${PREFIX}, Slash-Befehle /. Nicht jeder Präfix-Befehl besitzt auch eine Slash-Variante; das aktuelle Verzeichnis kennzeichnet die verfügbaren Varianten.`} en={`Prefix commands use ${PREFIX} by default; slash commands use /. Not every prefix command has a slash variant; the current directory labels the available variants.`}/>
        <P>
          <Code>{PREFIX}help</Code> zeigt die Hilfe, nach Kategorien geordnet.
          Die vollständige Liste steht durchsuchbar auf der Seite{" "}
          <Link
            href="/commands"
            className="text-indigo-400 underline decoration-slate-700 underline-offset-4 hover:text-indigo-300"
          >
            Alle Befehle
          </Link>
          .
        </P>
        <CopyP de="Das Präfix lässt sich in den Server-Einstellungen ändern. Unter No Prefix verwaltest du die zulässigen Freigaben und Limits. Das öffentliche Verzeichnis zeigt das Standard-Präfix, nicht deine privaten Servereinstellungen." en="Change the prefix in Server Settings. Manage permitted grants and limits under No Prefix. The public directory shows the default prefix, not your private server settings."/>
        <CopyP de="Fehlen Slash-Befehle, prüfe die Installation mit applications.commands und die Discord-Befehlsrechte im Kanal. Discord kann Änderungen verzögert anzeigen. Das Verzeichnis lädt die registrierten Befehle des laufenden Bots." en="If slash commands are missing, check the applications.commands installation scope and Discord command permissions in the channel. Discord can show changes with a delay. The directory loads registered commands from the running bot."/>
      </>
    ),
  },
  {
    id: "einrichten",
    titel: "Die ersten drei Module",
    icon: SlidersHorizontal,
    stichworte: "verifizierung automod tickets einrichten anleitung",
    inhalt: (
      <>
        <P>
          Wenn du nicht weißt, wo du anfangen sollst — diese drei lohnen sich
          auf fast jedem Server:
        </P>

        <div className="space-y-4">
          {[
            {
              titel: "Verifizierung",
              text:
                "Neue Mitglieder müssen einen Knopf drücken oder ein Captcha lösen, bevor sie schreiben dürfen. Hält den größten Teil automatisierter Konten fern. Du brauchst dafür eine Rolle, die der Bot vergeben darf.",
            },
            {
              titel: "Automod",
              text:
                "Filter gegen Spam, Massenerwähnungen und Einladungslinks. Jede Regel hat eine eigene Strafe — von „nur löschen“ bis Timeout. Fang mit Löschen an und verschärfe später.",
            },
            {
              titel: "Tickets",
              text:
                "Ein Panel mit Knopf; wer draufdrückt, bekommt einen eigenen Kanal, den nur er und das Team sehen. Ersetzt Direktnachrichten an Moderatoren, die sonst niemand mitbekommt.",
            },
          ].map((m) => (
            <div
              key={m.titel}
              className="rounded-xl border border-slate-800 bg-[var(--cloudtix-card)] p-4"
            >
              <h4 className="text-[15px] font-semibold text-white">
                {m.titel}
              </h4>
              <p className="mt-1.5 text-[14px] leading-relaxed text-slate-400">
                {m.text}
              </p>
            </div>
          ))}
        </div>
      </>
    ),
  },
  {
    id: "hilfe",
    titel: "Wenn etwas nicht geht",
    icon: LifeBuoy,
    stichworte: "support fehler problem hilfe status kontakt",
    inhalt: (
      <>
        <P>
          Bevor du fragst — diese drei Dinge erklären die meisten Fälle:
        </P>
        <Schritte
          items={[
            "Steht die Rolle des Bots über der Rolle, die er vergeben soll? Discord verweigert sonst alles.",
            "Ist das Modul im Dashboard wirklich eingeschaltet und gespeichert?",
            "Läuft der Bot? Die Status-Seite zeigt es, samt Verlauf der letzten Tage.",
          ]}
        />
        <P>
          Hilft das nicht, komm in den Support-Server. Dort gibt es ein
          Ticket-System; schreib dazu, was du erwartet hast und was
          stattdessen passiert ist — das spart eine Rückfrage.
        </P>
        <div className="flex flex-wrap gap-3 pt-1">
          <a
            href={SUPPORT_INVITE}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            Support-Server
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
          <Link
            href="/status"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-800 px-5 py-2.5 text-[14px] text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
          >
            Status ansehen
          </Link>
        </div>
      </>
    ),
  },
  ...PUBLIC_GUIDES.map((guide) => ({
    id: guide.id, titel: guide.title.de, icon: SlidersHorizontal, guide,
    stichworte: (guide.keywords + " " + JSON.stringify([guide.title, guide.summary, guide.steps, guide.note])).toLowerCase(),
    inhalt: <PublicGuide guide={guide} />,
  })),
];

export default function DocsPage() {
  const { language } = useLanguage();
  const title = (section: Abschnitt) => section.guide ? publicCopy(section.guide.title, language) : section.titel;
  const [suche, setSuche] = React.useState("");
  const [aktiv, setAktiv] = React.useState(ABSCHNITTE[0].id);
  React.useEffect(() => {
    const readHash = () => {
      const id = window.location.hash.slice(1);
      if (ABSCHNITTE.some(section => section.id === id)) { setSuche(""); setAktiv(id); }
    };
    readHash(); window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  const select = (id: string) => { setAktiv(id); window.history.replaceState(null, "", "#" + id); };

  /**
   * Die Suche filtert wirklich.
   *
   * Vorher stand hier ein Feld, das nichts tat: tippen veränderte die
   * Seite nicht — im Browser nachgemessen. Gesucht wird jetzt über
   * Titel und Stichworte; der sichtbare Text ist JSX und damit keine
   * Zeichenkette, die sich durchsuchen ließe, deshalb trägt jeder
   * Abschnitt seine Begriffe mit.
   */
  const gefiltert = React.useMemo(() => {
    const q = suche.trim().toLowerCase();
    if (!q) return ABSCHNITTE;
    return ABSCHNITTE.filter(
      (a) =>
        a.titel.toLowerCase().includes(q) ||
        a.stichworte.includes(q),
    );
  }, [suche]);

  // Verschwindet der offene Abschnitt aus der Auswahl, springt die
  // Anzeige auf den ersten Treffer. Sonst steht rechts ein Text, der
  // links nicht mehr in der Liste ist.
  React.useEffect(() => {
    if (gefiltert.length && !gefiltert.some((a) => a.id === aktiv)) {
      setAktiv(gefiltert[0].id);
    }
  }, [gefiltert, aktiv]);

  const offen = ABSCHNITTE.find((a) => a.id === aktiv) ?? ABSCHNITTE[0];

  return (
    <div className="min-h-screen bg-transparent font-sans text-slate-200">
      <SiteNav />

      <div className="mx-auto max-w-[1200px] px-6 py-14 lg:px-10">
        <header className="max-w-2xl">
          <h1 className="text-[32px] font-bold tracking-tight text-white sm:text-[38px]">
            Dokumentation
          </h1>
          <p className="mt-3 text-[16px] leading-relaxed text-slate-400">
            Wie du {BRAND} hinzufügst, einrichtest und wieder in den Griff
            bekommst, wenn etwas klemmt.
          </p>
          <p data-no-translate className="mt-3 text-xs text-slate-500">{language === "de" ? "Inhalte aktualisiert: " : "Content updated: "}<time dateTime={PUBLIC_CONTENT_UPDATED}>{new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", {dateStyle:"long",timeZone:"UTC"}).format(new Date(PUBLIC_CONTENT_UPDATED+"T00:00:00Z"))}</time></p>
        </header>

        <div className="mt-10 grid gap-8 lg:grid-cols-[240px_1fr] lg:gap-12">
          {/* ── Inhaltsverzeichnis ─────────────────────────────── */}
          <nav className="lg:sticky lg:top-8 lg:self-start">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
              <input
                value={suche}
                onChange={(e) => setSuche(e.target.value)}
                placeholder="Suchen"
                aria-label="Dokumentation durchsuchen"
                className="w-full rounded-lg border border-slate-800 bg-[var(--cloudtix-card)] py-2 pl-9 pr-8 text-[14px] text-white placeholder:text-slate-600 transition-colors focus:border-slate-700 focus:outline-none"
              />
              {suche && (
                <button
                  type="button"
                  onClick={() => setSuche("")}
                  aria-label="Suche zurücksetzen"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-600 transition-colors hover:text-slate-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {gefiltert.length === 0 ? (
              <p className="mt-4 text-[13px] leading-relaxed text-slate-500">
                Nichts gefunden. Im{" "}
                <a
                  href={SUPPORT_INVITE}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-400 hover:text-indigo-300"
                >
                  Support-Server
                </a>{" "}
                fragen?
              </p>
            ) : (
              <ul className="mt-4 space-y-0.5">
                {gefiltert.map((a) => {
                  const Icon = a.icon;
                  const ist = a.id === offen.id;
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => select(a.id)}
                        aria-current={ist ? "page" : undefined}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px] transition-colors",
                          ist
                            ? "bg-white/[0.05] font-semibold text-white"
                            : "text-slate-400 hover:bg-white/[0.02] hover:text-slate-200",
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            ist ? "text-indigo-400" : "text-slate-600",
                          )}
                        />
                        {title(a)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </nav>

          {/* ── Inhalt ─────────────────────────────────────────── */}
          <main className="min-w-0">
            <article className="rounded-2xl border border-slate-800 bg-[var(--cloudtix-card)] p-6 sm:p-8">
              <h2 className="text-[22px] font-bold tracking-tight text-white">
                {title(offen)}
              </h2>
              <div className="mt-5 space-y-5">{offen.inhalt}</div>
            </article>

            {/* Weiter zum nächsten Abschnitt. Eine Doku, die unten
                aufhört, lässt einen im Nichts stehen. */}
            {(() => {
              const i = ABSCHNITTE.findIndex((a) => a.id === offen.id);
              const naechster = ABSCHNITTE[i + 1];
              if (!naechster) return null;
              return (
                <button
                  type="button"
                  onClick={() => {
                    select(naechster.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="group mt-4 flex w-full items-center justify-between rounded-2xl border border-slate-800 bg-[var(--cloudtix-card)] px-6 py-4 text-left transition-colors hover:border-slate-700"
                >
                  <span>
                    <span className="block text-[12px] text-slate-500">
                      Weiter
                    </span>
                    <span className="mt-0.5 block text-[15px] font-semibold text-white">
                      {title(naechster)}
                    </span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 rotate-45 text-slate-600 transition-colors group-hover:text-indigo-400" />
                </button>
              );
            })()}
          </main>
        </div>
      </div>
    </div>
  );
}

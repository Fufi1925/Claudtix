"use client";

/** Public setup guides and searchable, directly linkable product topics. */

import { PublicCopy } from "@/components/public-copy";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { PublicPageArt } from "@/components/public-page-art";
import React from "react";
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

function CopyP({de,en}:{de:string,en:string}) {
  const {language}=useLanguage();
  return <p data-no-translate className="text-[15px] leading-relaxed text-slate-400">{language === "de" ? de : en}</p>;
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


function DocSteps({ items }: { items: Array<{ de: string; en: string }> }) {
  const { language } = useLanguage();
  return <Schritte items={items.map(item => language === "de" ? item.de : item.en)} />;
}
const CORE_TITLES: Record<string,string> = {start:"Add the bot",rechte:"Bot permissions",dashboard:"The dashboard",befehle:"Commands & prefix",einrichten:"Your first three modules",hilfe:"When something goes wrong"};

const ABSCHNITTE: Abschnitt[] = [
  {id:"start",titel:"Bot hinzufügen",icon:Bot,stichworte:"einladen invite install setup getting started anfangen rechte",
    inhalt:<>
      <CopyP de="Füge CloudTIX über die offizielle Discord-Einladung hinzu. Um einen Bot auf einem Server zu installieren, benötigst du dort die passenden Discord-Verwaltungsrechte." en="Add CloudTIX through the official Discord invitation. Installing a bot on a server requires the appropriate Discord management permissions on that server." />
      <DocSteps items={[
        {de:"Oben auf Bot hinzufügen klicken und den gewünschten Server wählen.",en:"Choose Invite bot at the top and select your server."},
        {de:"Die angefragten Rechte bei Discord prüfen und die Einladung bestätigen.",en:"Review the requested Discord permissions and confirm the invitation."},
        {de:"Mit deinem Discord-Konto im Dashboard anmelden.",en:"Sign in to the dashboard with your Discord account."},
        {de:"Einen freigegebenen Server öffnen, Module einrichten und speichern.",en:"Open an authorized server, configure the modules you need and save."},
      ]} />
      <CopyP de="Das Hinzufügen ersetzt die Einrichtung nicht. Prüfe die Einstellungen und veröffentliche gewünschte Panels ausdrücklich über das Dashboard." en="Adding the bot does not replace setup. Review the settings and explicitly publish any panels you need from the dashboard." />
    </>},
  {id:"rechte",titel:"Welche Rechte der Bot braucht",icon:Shield,stichworte:"permissions administrator rollen sicherheit security",
    inhalt:<>
      <CopyP de="CloudTIX fragt bei der Einladung Administrator an. Das deckt die Kanal- und Verwaltungsrechte der einzelnen Module ab. Ist Administrator vorhanden, musst du nicht zusätzlich einzelne Bot-Rechte einschalten." en="CloudTIX requests Administrator when invited. This covers the channel and management permissions needed by its modules. With Administrator enabled, separate bot permission grants are unnecessary." />
      <CopyP de="Bot-Rechte und dein Dashboard-Zugang sind getrennt. Freigegebener Zugang zum Server-Dashboard kann auch ohne eigene Discord-Verwaltungsrechte ausreichen. Besonders geschützte Aktionen behalten zusätzliche Prüfungen." en="Bot permissions and your dashboard access are separate. Granted access to the server dashboard can be sufficient without your own Discord management permissions. Specially protected actions retain additional checks." />
      <CopyP de="Die Rolle des Bots muss über den Rollen stehen, die er verwalten soll. Auch Administrator hebt Discords Rollenhierarchie nicht auf." en="The bot's role must be above the roles it needs to manage. Administrator does not override Discord's role hierarchy." />
    </>},
  {id:"dashboard",titel:"Das Dashboard",icon:LayoutDashboard,stichworte:"settings einstellungen konfiguration panel modules",
    inhalt:<>
      <CopyP de="Wähle nach der Anmeldung einen freigegebenen Server. Module und Werkzeuge sind nach Themen geordnet. Laufende Module lassen sich einzeln schalten; Editoren und Bibliotheken sind Werkzeuge." en="After signing in, choose an authorized server. Modules and tools are grouped by topic. Running modules can be switched individually; editors and libraries are tools." />
      <div className="flex flex-wrap gap-2">{DASHBOARD_BEREICHE.map(name=><span key={name} className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-400">{name}</span>)}</div>
      <CopyP de="Speichere Einstellungen vor dem Verlassen. Normale Änderungen brauchen keinen Bot-Neustart. Eine Vorschau veröffentlicht noch keine Nachricht: nutze Senden oder Aktualisieren, um Panels nach Discord zu übernehmen." en="Save settings before leaving. Normal changes do not require a bot restart. A preview does not publish a message: use Send or Update to publish a panel on Discord." />
      <CopyP de="Eine Anmeldung allein öffnet keine fremden Server. Ein eingerichteter Rollen- oder Nutzerzugang kann den Zugang zum jeweiligen Server-Dashboard erteilen." en="Signing in alone does not open someone else's server. A configured role or user grant can authorize access to that specific server dashboard." />
    </>},
  {id:"befehle",titel:"Befehle und Präfix",icon:Terminal,stichworte:"prefix slash commands hilfe help noprefix",
    inhalt:<>
      <CopyP de={"Präfix-Befehle verwenden standardmäßig "+PREFIX+", Slash-Befehle /. Nicht jeder Befehl hat beide Varianten."} en={"Prefix commands use "+PREFIX+" by default; slash commands use /. Not every command supports both variants."} />
      <CopyP de={PREFIX+"help öffnet die Hilfe nach Kategorien. Suche und Filter im Verzeichnis helfen dir, einen bestimmten Befehl zu finden."} en={PREFIX+"help opens category-based help. Use search and filters in the directory to find a specific command."} />
      <Link href="/commands" className="public-action"><PublicCopy de="Befehlsverzeichnis öffnen" en="Open the command directory" /> ↗</Link>
      <CopyP de="Das Präfix lässt sich in den Server-Einstellungen ändern. Das öffentliche Verzeichnis zeigt den Standard, nicht deine privaten Servereinstellungen." en="Change the prefix in Server Settings. The public directory shows the default, not your private server settings." />
      <CopyP de="Fehlen Slash-Befehle, prüfe die Installation mit applications.commands und die Discord-Befehlsrechte im Kanal. Discord kann Änderungen verzögert anzeigen." en="If slash commands are missing, check the applications.commands installation scope and Discord command permissions in the channel. Discord can show changes with a delay." />
    </>},
  {id:"einrichten",titel:"Die ersten drei Module",icon:SlidersHorizontal,stichworte:"verification automod tickets first modules einrichten anleitung",
    inhalt:<>
      <CopyP de="Noch nicht sicher, wo du anfangen sollst? Diese drei Bereiche bieten sich für viele Communities an." en="Not sure where to start? These three areas are useful for many communities." />
      <CopyP de="Verifizierung: Bestimme, wie neue Mitglieder ihren Zugang bestätigen. Die Rolle, die CloudTIX vergibt, muss unter seiner eigenen Rolle stehen." en="Verification: choose how new members confirm their access. Any role assigned by CloudTIX must sit below the bot's own role." />
      <CopyP de="Automod: Richte Regeln gegen Spam, Massenerwähnungen und unerwünschte Links ein. Starte mit passenden, zurückhaltenden Maßnahmen." en="Automod: configure rules for spam, mass mentions and unwanted links. Start with appropriate, proportionate actions." />
      <CopyP de="Tickets: Erstelle ein Panel, über das Mitglieder einen privaten Supportkanal mit dem Team öffnen können." en="Tickets: create a panel that lets members open a private support channel with your team." />
    </>},
  {id:"hilfe",titel:"Wenn etwas nicht geht",icon:LifeBuoy,stichworte:"support troubleshooting fehler problem help status kontakt",
    inhalt:<>
      <DocSteps items={[
        {de:"Prüfe die Rolle und die tatsächlichen Rechte des Bots.",en:"Check the bot's role position and actual permissions."},
        {de:"Prüfe, ob das betroffene Modul aktiviert und die Einstellung gespeichert ist.",en:"Check that the relevant module is enabled and the setting was saved."},
        {de:"Prüfe den aktuellen Systemzustand auf der Statusseite.",en:"Check the current system state on the status page."},
      ]} />
      <CopyP de="Hilft das nicht, öffne ein Ticket auf dem Support-Server. Beschreibe die erwartete Aktion und das tatsächliche Ergebnis; bitte keine Tokens oder anderen Secrets senden." en="If that does not help, open a ticket on the support server. Describe the expected action and the actual result; do not send tokens or other secrets." />
      <div className="docs-jumps"><a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer" className="public-action public-action-primary"><PublicCopy de="Support öffnen" en="Open support" /> ↗</a><Link href="/status" className="public-action"><PublicCopy de="Status ansehen" en="View status" /></Link></div>
    </>},
  ...PUBLIC_GUIDES.map((guide) => ({
    id: guide.id, titel: guide.title.de, icon: SlidersHorizontal, guide,
    stichworte: (guide.keywords + " " + JSON.stringify([guide.title, guide.summary, guide.steps, guide.note])).toLowerCase(),
    inhalt: <PublicGuide guide={guide} />,
  })),
];

export default function DocsPage() {
  const { language } = useLanguage();
  const copy = (de: string, en: string) => language === "de" ? de : en;
  const title = (section: Abschnitt) => section.guide ? publicCopy(section.guide.title, language) : language === "en" ? CORE_TITLES[section.id] || translateWebsiteText(section.titel, language) : section.titel;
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
        title(a).toLowerCase().includes(q) || a.titel.toLowerCase().includes(q) ||
        a.stichworte.includes(q),
    );
  }, [suche, language]);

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

      <div className="public-container" data-page-layout="docs">
        <header className="docs-hero">
          <div data-public-reveal><p className="public-eyebrow" data-no-translate>CloudTIX / {copy("DOKUMENTATION", "DOCUMENTATION")}</p>
            <h1 className="public-title" data-no-translate>{copy("Dein Server.", "Your server.")}<br /><span>{copy("Dein Handbuch.", "Your field guide.")}</span></h1>
            <p className="public-description" data-no-translate>{copy("Vom ersten Klick bis zum letzten Detail. Richte CloudTIX ein und entdecke, was deine Community weiterbringt.", "From the first click to the finer details. Set up CloudTIX and discover what moves your community forward.")}</p>
            <div className="docs-jumps" data-no-translate><button className="public-action public-action-primary" onClick={() => select(ABSCHNITTE[0].id)}>{copy("Erste Schritte", "Get started")} <ArrowUpRight size={15} /></button><Link className="public-action" href="/commands">{copy("Befehle entdecken", "Explore commands")}</Link></div>
            <p data-no-translate className="public-route-note">{copy("Aktualisiert: ", "Updated: ")}<time dateTime={PUBLIC_CONTENT_UPDATED}>{new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", {dateStyle:"long",timeZone:"UTC"}).format(new Date(PUBLIC_CONTENT_UPDATED+"T00:00:00Z"))}</time></p>
          </div><PublicPageArt kind="docs" />
        </header>

        <div className="docs-workspace">
          {/* ── Inhaltsverzeichnis ─────────────────────────────── */}
          <nav className="docs-index">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
              <input
                value={suche}
                onChange={(e) => setSuche(e.target.value)}
                placeholder={copy("Suchen", "Search")}
                aria-label={copy("Dokumentation durchsuchen", "Search documentation")}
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
          <main className="docs-reading min-w-0">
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

"use client";

import { useState } from "react";
import localFont from "next/font/local";
import Link from "next/link";
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { CloudyFace } from "@/components/cloudy/cloudy-face";
import { GLASS_INVITE_URL } from "@/components/site-nav";
import { CLOUDY_DEFAULT_LOOK, CLOUDY_HATS } from "@/lib/cloudy-accessories";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SUPPORT_INVITE } from "@/lib/legal";
import { localizedPublicPath } from "@/lib/public-seo";
import { BotNumbers, CommandFinder } from "./bot-tools";
import s from "./glass.module.css";

const geist = localFont({
  src: "../../public/fonts/workspace/geist-latin-variable.woff2",
  weight: "100 900",
  display: "swap",
});

function useCopy() {
  const { language } = useLanguage();
  return (de: string, en: string) => language === "en" ? en : de;
}

function Cloudy() {
  const { language } = useLanguage();
  const t = useCopy();
  const [index, setIndex] = useState(() => CLOUDY_HATS.findIndex(hat => hat.id === CLOUDY_DEFAULT_LOOK.hat));
  const hat = CLOUDY_HATS[index];
  const change = (by: number) => setIndex(current => (current + by + CLOUDY_HATS.length) % CLOUDY_HATS.length);

  return (
    <section className={s.cloudy} id="cloudy" aria-label={t("Cloudys Kopfbedeckungen", "Cloudy’s hats")}>
      <div key={hat.id} className={s.portrait} aria-hidden>
        <CloudyFace accessories={{ ...CLOUDY_DEFAULT_LOOK, hat: hat.id }} still happy />
      </div>
      <div className={s.glass}>
        <button aria-label={t("Vorherige Kopfbedeckung", "Previous hat")} onClick={() => change(-1)}><ChevronLeft /></button>
        <span aria-live="polite">{hat.label[language === "de" ? 0 : 1]}</span>
        <button aria-label={t("Nächste Kopfbedeckung", "Next hat")} onClick={() => change(1)}><ChevronRight /></button>
      </div>
    </section>
  );
}

function GuideLink({ path, children }: { path: string; children: string }) {
  const { language } = useLanguage();
  return <Link className={s.support} href={localizedPublicPath("/docs#" + path, language)}>
    {children}<ArrowRight size={18} aria-hidden />
  </Link>;
}

function SupportGuide() {
  const t = useCopy();
  const [voice, setVoice] = useState(false);
  const steps = voice ? [
    [t("Warteraum öffnen", "Open the waiting room"), t("Wähle einen Sprachkanal und lege fest, wann dein Team erreichbar ist.", "Choose a voice channel and set your team’s opening hours.")],
    [t("Team benachrichtigen", "Notify the team"), t("Lege fest, welche Rolle beim Betreten des Warteraums eine Nachricht bekommt. Außerhalb der Öffnungszeiten bleibt der Ping aus.", "Choose who gets notified when someone joins. Outside opening hours, the team won’t get a ping.")],
    [t("Gespräch übernehmen", "Take the call"), t("Geh in einen Support-Sprachkanal und übernimm die Anfrage über die Benachrichtigung.", "Join a support voice channel and claim the request from its notification.")],
  ] : [
    [t("Anliegen sortieren", "Route requests"), t("Lege im Dashboard Kategorien und Teamrollen fest. Veröffentliche das Ticket-Panel in einem Discord-Kanal.", "Set categories and team roles in your dashboard. Publish the ticket panel in a Discord channel.")],
    [t("Privat schreiben", "Start a private conversation"), t("Mitglieder wählen eine Kategorie. CloudTIX öffnet einen eigenen Kanal für die Anfrage und das zuständige Team.", "Members choose a category. CloudTIX opens a dedicated channel for them and the team handling the request.")],
    [t("Antworten nachlesen", "Keep a record"), t("Lege fest, wo dein Team nach dem Schließen das Transkript findet. Häufige Antworten lassen sich als Textbausteine speichern.", "Choose where the team can find the transcript after closing. Save frequent replies as snippets.")],
  ];
  return (
    <section id="tickets" className={s.story} aria-labelledby="support-title">
      <div>
        <p className={s.kicker}>Support</p>
        <h2 id="support-title">{t("Lieber schreiben oder reden?", "Would you rather type or talk?")}</h2>
        <div className={s.segment} role="group" aria-label={t("Supportweg", "Support channel")}>
          <button aria-pressed={!voice} onClick={() => setVoice(false)}>Tickets</button>
          <button aria-pressed={voice} onClick={() => setVoice(true)}>{t("Warteraum", "Waiting room")}</button>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <ol className={s.steps} key={String(voice)}>
          {steps.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}
        </ol>
        <GuideLink path={voice ? "support-warteraum" : "ticket-ki"}>
          {voice ? t("Warteraum einrichten", "Set up the waiting room") : t("Tickets einrichten", "Set up tickets")}
        </GuideLink>
      </div>
    </section>
  );
}

export function GlassHome() {
  const t = useCopy();
  const questions = [
    [t("Welche Rechte braucht CloudTIX?", "What permissions does CloudTIX need?"),
      t("Bei der Einladung fragt CloudTIX nach Administratorrechten. Platziere die Bot-Rolle über den Rollen, die CloudTIX verwalten soll. Discord prüft diese Reihenfolge auch bei Administratoren.", "CloudTIX requests administrator permissions when you invite it. Place the bot’s role above the roles it manages. Discord checks role order even for administrators.")],
    [t("Wieso fehlt mein Server im Dashboard?", "Why can’t I see my server?"),
      t("Prüfe, mit welchem Discord-Konto du angemeldet bist. Du brauchst die passenden Verwaltungsrechte oder einen Zugang, den dir dein Team im Dashboard freigegeben hat.", "Check which Discord account you’re using. You need server management permissions or dashboard access granted by your team.")],
    [t("Brauche ich Premium für Tickets?", "Do tickets require Premium?"),
      t("Du kannst kostenlos ein Ticket-Panel einrichten. Für eigene Eröffnungsformulare pro Kategorie brauchst du Premium.", "You can set up a ticket panel for free. Custom forms for individual categories require Premium.")],
    [t("Warum sehe ich meine Änderungen am Panel nicht?", "Why hasn’t my panel changed?"),
      t("Speichern aktualisiert den Entwurf im Dashboard. Sende das Panel danach erneut, damit die Änderungen auch im Discord-Kanal erscheinen.", "Saving updates the dashboard draft. Send the panel again to show your changes in the Discord channel.")],
    [t("Wo ändere ich Cloudys Aussehen dauerhaft?", "How do I keep Cloudy’s look?"),
      t("Die Hüte oben probierst du nur auf dieser Seite an. Öffne im Konto den Bereich Cloudy, um Aussehen, Sichtbarkeit und Tempo einzustellen.", "The hats above are just for trying on here. Open Cloudy in your account to set appearance, visibility and speed.")],
  ];
  const invite = <a className={s.primary} href={GLASS_INVITE_URL}>{t("Zu Discord hinzufügen", "Add to Discord")}<ArrowRight size={19} aria-hidden /></a>;

  return (
    <main className={`${s.home} ${geist.className} theme-filter-reset`} data-theme-fixed data-no-translate>
      <div className={s.sky}>
        <div className={s.hero}>
          <div className={s.intro}>
            <h1>{t("Mehr Zeit für", "More time for")}<br />{t("deine Leute.", "your people.")}</h1>
            <p>{t("CloudTIX begrüßt neue Mitglieder, filtert Spam und bringt Fragen direkt zu deinem Discord-Team.", "CloudTIX welcomes new members, filters spam and takes questions straight to your Discord team.")}</p>
            <div className={s.actions}>
              {invite}
              <Link href="/dashboard/guilds">Dashboard</Link>
            </div>
          </div>
          <Cloudy />
        </div>
      </div>
      <BotNumbers />
      <SupportGuide />
      <section className={s.moderation} aria-labelledby="protection-title">
        <div className={s.inner}>
          <p className={s.kicker}>Moderation</p>
          <h2 id="protection-title">{t("Wer darf rein?", "Who gets in?")}<br /><span>{t("Was darf bleiben?", "What stays in chat?")}</span></h2>
          <div className={s.columns}>
            <div>
              <h3>{t("Beim Beitritt", "When someone joins")}</h3>
              <p>{t("Bestimme, wo sich neue Mitglieder verifizieren und welche Rolle sie danach erhalten. So öffnest du die passenden Kanäle erst nach der Prüfung.", "Choose where new members verify and which role they receive afterwards. Open the right channels once they’ve passed the check.")}</p>
              <GuideLink path="verifizierung">{t("Verifizierung einrichten", "Set up verification")}</GuideLink>
            </div>
            <div>
              <h3>{t("Im laufenden Chat", "In the conversation")}</h3>
              <p>{t("Mit AutoMod legst du für Spam, Einladungslinks und Massenerwähnungen eigene Regeln fest. Für jeden Filter kannst du Ausnahmen zulassen.", "Set individual AutoMod rules for spam, invite links and mass mentions. Each filter has its own exceptions.")}</p>
              <GuideLink path="einrichten">{t("Mit AutoMod starten", "Get started with AutoMod")}</GuideLink>
            </div>
          </div>
        </div>
      </section>
      <CommandFinder />
      <section className={s.team} aria-labelledby="team-title">
        <div className={s.inner}>
          <h2 id="team-title">{t("Wenn das Team wechselt.", "When the shift changes.")}</h2>
          <div className={s.columns}>
            <div>
              <h3>{t("Heute im Dienst", "On duty today")}</h3>
              <p>{t("Dein Team startet und beendet Schichten direkt in Discord. Pausen lassen sich dort ebenfalls eintragen. Im Dashboard siehst du die Auswertung.", "Your team clocks in, takes breaks and clocks out directly in Discord. Review the shift reports in your dashboard.")}</p>
              <GuideLink path="schichten">{t("Schichten planen", "Set up shifts")}</GuideLink>
            </div>
            <div>
              <h3>{t("Ein paar Tage weg", "Taking time off")}</h3>
              <p>{t("Mitglieder melden sich im selben Discord-Panel ab und zurück. Du entscheidest, ob sie einen Grund oder die Dauer angeben sollen.", "Members use one Discord panel to mark themselves away and back. You decide whether to ask for a reason or a duration.")}</p>
              <GuideLink path="abmeldung">{t("Abmeldungen einrichten", "Set up absences")}</GuideLink>
            </div>
          </div>
        </div>
      </section>
      <section id="faq" className={s.faq} aria-labelledby="faq-title">
        <h2 id="faq-title">{t("Vor dem Start", "Before you start")}</h2>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}<ChevronDown size={21} aria-hidden /></summary>
              <p>{answer}</p>
            </details>
          ))}
          <a className={s.support} href={SUPPORT_INVITE}>{t("Im Support nachfragen", "Ask support")}<ArrowRight size={18} aria-hidden /></a>
        </div>
      </section>
      <div className={s.end}>
        <h2>{t("CloudTIX einrichten", "Set up CloudTIX")}</h2>
        <p>{t("Wähle deinen Server bei Discord und prüfe die angefragten Rechte. Danach kannst du im Dashboard die ersten Module aktivieren.", "Choose your Discord server and review the requested permissions. Then enable your first modules in the dashboard.")}</p>
        {invite}
      </div>
    </main>
  );
}

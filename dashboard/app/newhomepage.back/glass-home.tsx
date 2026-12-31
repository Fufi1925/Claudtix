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
    [t("Zeiten festlegen", "Set opening hours"), t("Wähle den Sprachkanal und gib an, wann dein Team erreichbar ist.", "Choose a voice channel and set the hours your team is available.")],
    [t("Team informieren", "Notify the team"), t("Wähle die Rolle für Benachrichtigungen. Außerhalb der Öffnungszeiten bleibt der Ping aus.", "Choose a role to notify. Outside opening hours, the team won’t get a ping.")],
    [t("Gespräch übernehmen", "Take the call"), t("Geh in einen Support-Sprachkanal und übernimm die Anfrage über die Benachrichtigung.", "Join a support voice channel and claim the request from the notification.")],
  ] : [
    [t("Panel veröffentlichen", "Publish a panel"), t("Wähle Kategorien und Teamrollen im Dashboard. Sende das Panel an einen Discord-Kanal.", "Set categories and team roles in the dashboard. Send the panel to a Discord channel.")],
    [t("Privat antworten", "Reply privately"), t("Ein Mitglied wählt eine Kategorie. CloudTIX öffnet einen Kanal für das Mitglied und dein Team.", "A member picks a category. CloudTIX opens a channel for them and your team.")],
    [t("Verlauf aufbewahren", "Keep a record"), t("Bestimme, wo dein Team nach dem Schließen des Tickets das Transkript findet.", "Choose where your team can find the transcript after closing a ticket.")],
  ];
  return (
    <section id="tickets" className={s.supportGuide} aria-labelledby="support-title">
      <div className={s.guideTop}>
        <div>
          <p className={s.kicker}>Support</p>
          <h2 id="support-title">{t("Schreiben oder sprechen?", "Chat or voice?")}</h2>
        </div>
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
      t("CloudTIX fragt bei der Einladung nach Administratorrechten. Ordne die Bot-Rolle über den Rollen an, die der Bot verwalten soll.", "CloudTIX requests administrator permissions when you invite it. Place the bot’s role above the roles it manages.")],
    [t("Wieso fehlt mein Server im Dashboard?", "Why can’t I see my server?"),
      t("Prüfe dein Discord-Konto. Du brauchst Verwaltungsrechte für den Server oder eine Freigabe deines Teams im Dashboard.", "Check which Discord account you’re using. You need server management permissions or dashboard access granted by your team.")],
    [t("Brauche ich Premium für Tickets?", "Do tickets require Premium?"),
      t("Du kannst kostenlos ein Ticket-Panel einrichten. Für eigene Eröffnungsformulare pro Kategorie brauchst du Premium.", "You can set up a ticket panel for free. Custom forms for individual categories require Premium.")],
    [t("Wie aktualisiere ich ein Panel?", "Why hasn’t my panel changed?"),
      t("Speichern aktualisiert den Entwurf im Dashboard. Sende das Panel danach erneut, damit die Änderungen auch im Discord-Kanal erscheinen.", "Saving updates the dashboard draft. Send the panel again to show your changes in the Discord channel.")],
    [t("Wo ändere ich Cloudys Aussehen dauerhaft?", "How do I keep Cloudy’s look?"),
      t("Die Hüte oben kannst du hier anprobieren. Für dauerhafte Änderungen öffne „Cloudy“ in deinem Konto.", "The hats above are just for trying on here. Open Cloudy in your account to set appearance, visibility and speed.")],
  ];
  const invite = <a className={s.primary} href={GLASS_INVITE_URL}>{t("Zu Discord hinzufügen", "Add to Discord")}<ArrowRight size={19} aria-hidden /></a>;

  return (
    <main className={`${s.home} ${geist.className}`} data-theme-fixed data-glass-sky data-no-translate>
      <div className={s.sky}>
        <div className={s.hero}>
          <div className={s.intro}>
            <h1>{t("Mehr Zeit für", "More time for")}<br />{t("deine Leute.", "your people.")}</h1>
            <p>{t("CloudTIX filtert Spam auf deinem Discord-Server und bringt Fragen direkt zu deinem Team.", "CloudTIX filters spam on your Discord server and routes questions straight to your team.")}</p>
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
          <h2 id="protection-title">{t("Regeln für deinen Server", "Rules for your server")}</h2>
          <div className={s.columns}>
            <div>
              <h3>{t("Beim Beitritt", "When someone joins")}</h3>
              <p>{t("Wähle eine Rolle für verifizierte Mitglieder. Damit entscheidest du, welche Kanäle sich nach der Prüfung öffnen.", "Choose where new members verify and which role they receive afterwards. Open the right channels once they’ve passed the check.")}</p>
              <GuideLink path="verifizierung">{t("Verifizierung einrichten", "Set up verification")}</GuideLink>
            </div>
            <div>
              <h3>{t("Im Chat", "In the conversation")}</h3>
              <p>{t("AutoMod filtert Spam, Einladungslinks und Massenerwähnungen. Du bestimmst für jeden Filter, wer davon ausgenommen ist.", "Set individual AutoMod rules for spam, invite links and mass mentions. Each filter has its own exceptions.")}</p>
              <GuideLink path="einrichten">{t("Mit AutoMod starten", "Get started with AutoMod")}</GuideLink>
            </div>
          </div>
        </div>
      </section>
      <CommandFinder />
      <section className={s.team} aria-labelledby="team-title">
        <div className={s.inner}>
          <div>
            <p className={s.kicker}>{t("Teamplanung", "Team scheduling")}</p>
            <h2 id="team-title">{t("Wer ist im Dienst?", "Who’s on duty?")}</h2>
          </div>
          <div className={s.columns}>
            <div>
              <h3>{t("Schichten", "Shifts")}</h3>
              <p>{t("Dein Team trägt Dienstzeiten und Pausen in Discord ein. Die Auswertung findest du im Dashboard.", "Your team clocks in, takes breaks and clocks out directly in Discord. Review the shift reports in your dashboard.")}</p>
              <GuideLink path="schichten">{t("Schichten einrichten", "Set up shifts")}</GuideLink>
            </div>
            <div>
              <h3>{t("Abwesenheiten", "Time off")}</h3>
              <p>{t("Mitglieder melden sich über ein Panel ab und zurück. Du legst fest, ob sie Grund und Dauer angeben.", "Members use one Discord panel to mark themselves away and back. You decide whether to ask for a reason or a duration.")}</p>
              <GuideLink path="abmeldung">{t("Abmeldungen einrichten", "Set up absences")}</GuideLink>
            </div>
          </div>
        </div>
      </section>
      <section id="faq" className={s.faq} aria-labelledby="faq-title">
        <div className={s.faqTitle}>
          <span className={s.helper} aria-hidden><CloudyFace still action="curious" accessories={{ ...CLOUDY_DEFAULT_LOOK, glasses: true }} /></span>
          <h2 id="faq-title">{t("Häufige Fragen", "Common questions")}</h2>
        </div>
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
        <span className={s.farewell} aria-hidden>
          <span className={s.sunny}><CloudyFace still action="waving" accessories={CLOUDY_DEFAULT_LOOK} /></span>
          <span className={s.sleepy}><CloudyFace still evening action="asleep" accessories={{ ...CLOUDY_DEFAULT_LOOK, hat: "none" }} /></span>
        </span>
        <h2>{t("CloudTIX einrichten", "Set up CloudTIX")}</h2>
        <p>{t("Wähle deinen Server in Discord und prüfe die Rechte. Danach aktivierst du die Module im Dashboard.", "Choose your Discord server and review the requested permissions. Then enable your first modules in the dashboard.")}</p>
        {invite}
      </div>
    </main>
  );
}

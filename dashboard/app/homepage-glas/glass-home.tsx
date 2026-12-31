"use client";

import { useState } from "react";
import localFont from "next/font/local";
import Link from "next/link";
import { ArrowDown, ArrowRight, ChevronDown, Hash, ShieldCheck, Ticket, Users, RotateCcw } from "lucide-react";
import { CloudyFace } from "@/components/cloudy/cloudy-face";
import { GLASS_INVITE_URL } from "@/components/site-nav";
import { CLOUDY_DEFAULT_LOOK } from "@/lib/cloudy-accessories";
import { HOSTING_PARTNER_URL } from "@/lib/hosting-partner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SUPPORT_INVITE } from "@/lib/legal";
import { localizedPublicPath } from "@/lib/public-seo";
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

function DashboardDemo() {
  const t = useCopy();
  const [active, setActive] = useState([true, true, false]);
  const [happy, setHappy] = useState(false);
  const modules = [
    { icon: Ticket, name: "Tickets", hint: t("Hilfe im privaten Kanal", "Help in a private channel") },
    { icon: ShieldCheck, name: "AutoMod", hint: t("Spam im Chat filtern", "Filter spam in chat") },
    { icon: Users, name: t("Begrüßung", "Welcome"), hint: t("Neue Mitglieder begrüßen", "Greet new members") },
  ];

  return (
    <section className={s.demo} id="cloudy" aria-labelledby="demo-title">
      <button className={s.cloudy} aria-label={t("Cloudy aufmuntern", "Cheer Cloudy up")}
        aria-pressed={happy} onClick={() => setHappy(!happy)}>
        <CloudyFace accessories={CLOUDY_DEFAULT_LOOK} still happy={happy} action={happy ? "waving" : "idle"} />
      </button>
      <div className={s.glass}>
        <div className={s.top}>
          <h2 id="demo-title">Dashboard</h2>
          <span>{t("Vorschau", "Preview")}</span>
        </div>
        {modules.map(({ icon: Icon, name, hint }, index) => (
          <button key={index} role="switch" aria-checked={active[index]} aria-label={name}
            className={s.setting} onClick={() => setActive(values => values.map((value, i) => i === index ? !value : value))}>
            <span className={s.icon}><Icon aria-hidden size={22} /></span>
            <span>{name}<small>{hint}</small></span>
            <span className={s.track} aria-hidden><span /></span>
          </button>
        ))}
        <p className={s.status}>
          <span aria-live="polite">{active.filter(Boolean).length} {t("von 3 aktiv", "of 3 active")}</span>
          {t("Nur zum Ausprobieren", "Try the switches")}
        </p>
      </div>
    </section>
  );
}

function TicketDemo() {
  const t = useCopy();
  const [step, setStep] = useState(0);
  const steps = [
    {
      status: t("Offen", "Open"),
      action: t("Ticket übernehmen", "Claim ticket"),
      name: "Nika",
      message: t("Ich sehe den Kanal fürs Turnier nicht. Könnt ihr mir helfen?", "I can’t see the tournament channel. Can you help?"),
    },
    {
      status: t("Bei dir", "Assigned to you"),
      action: t("Antwort senden", "Send reply"),
      name: "CloudTIX",
      message: t("Du hast das Ticket übernommen. Dein Team sieht, dass du dich kümmerst.", "You claimed this ticket. Your team can see you’re on it."),
    },
    {
      status: t("Beantwortet", "Answered"),
      action: t("Ticket schließen", "Close ticket"),
      name: t("Du", "You"),
      message: t("Klar! Hol dir in #rollen die Turnierrolle. Dann siehst du den Kanal.", "Sure! Pick the tournament role in #roles to see the channel."),
    },
    {
      status: t("Geschlossen", "Closed"),
      action: t("Noch mal testen", "Try again"),
      name: "CloudTIX",
      message: t("Das Ticket ist geschlossen. Der Verlauf ist als Transkript verfügbar.", "Ticket closed. The transcript is available."),
    },
  ];
  return (
    <section className={s.story} id="tickets" aria-labelledby="ticket-title">
      <div>
        <p className={s.kicker}>{t("Tickets für Discord", "Discord tickets")}</p>
        <h2 id="ticket-title">{t("Wer kümmert sich um Nika?", "Who’s helping Nika?")}</h2>
        <p className={s.description}>{t(
          "Eine Frage geht im Gruppenchat schnell unter. Im Ticket bleibt sie beim richtigen Team. Übernimm Nikas Anfrage und probier den Ablauf aus.",
          "A question can get lost in a busy chat. A ticket keeps it with the right team. Try taking Nika’s request from start to finish."
        )}</p>
      </div>
      <div className={s.ticket}>
        <div className={s.channel}><Hash size={20} aria-hidden />ticket-042
          <span>{t("Beispiel", "Example")}</span>
        </div>
        <div aria-live="polite" aria-relevant="additions text">
          {steps.slice(0, step + 1).map(({ name, message }, i) => (
            <div className={s.message} key={i}>
              <span aria-hidden>{name[0]}</span>
              <p><strong>{name}</strong>{message}</p>
            </div>
          ))}
        </div>
        {step === 1 && <p className={s.draft}>{t("Deine Antwort", "Your reply")} · {steps[2].message}</p>}
        <div className={s.control}>
          <button onClick={() => setStep((step + 1) % steps.length)}>
            {steps[step].action}{step === 3 ? <RotateCcw size={17} /> : <ArrowRight size={17} />}
          </button>
          <span role="status">{steps[step].status}</span>
        </div>
      </div>
    </section>
  );
}

export function GlassHome() {
  const { language } = useLanguage();
  const t = useCopy();
  const page = (path: string) => localizedPublicPath(path, language);
  const questions = [
    [t("Was brauche ich für den Start?", "What do I need to get started?"),
      t("Du brauchst ein Discord-Konto und die Berechtigung „Server verwalten“. Lade CloudTIX ein und wähle deinen Server im Dashboard aus.", "You need a Discord account and the Manage Server permission. Invite CloudTIX and select your server in the dashboard.")],
    [t("Ändert die Vorschau meinen Server?", "Does this preview change my server?"),
      t("Nein. Die Schalter und das Ticket sind Beispiele. Beim Neuladen beginnt die Vorschau von vorn.", "No. The switches and ticket are examples. Reload the page to reset them.")],
    [t("Brauche ich Premium für Tickets?", "Do tickets require Premium?"),
      t("Tickets und AutoMod kannst du kostenlos nutzen. Premium bietet dir unter anderem mehr Platz für eigene Befehle und Server-Backups.", "Tickets and AutoMod are free. Premium gives you more room for custom commands and server backups.")],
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
              <a href="#tickets">{t("Ticket testen", "Try a ticket")}<ArrowDown size={17} aria-hidden /></a>
            </div>
          </div>
          <DashboardDemo />
        </div>
      </div>
      <TicketDemo />
      <section id="faq" className={s.faq} aria-labelledby="faq-title">
        <h2 id="faq-title">{t("Vor dem Start", "Before you start")}</h2>
        <div>
          {questions.map(([question, answer], i) => (
            <details key={i}>
              <summary>{question}<ChevronDown size={21} aria-hidden /></summary>
              <p>{answer}</p>
            </details>
          ))}
          <a className={s.support} href={SUPPORT_INVITE}>{t("Im Support nachfragen", "Ask support")}<ArrowRight size={18} /></a>
        </div>
      </section>
      <div className={s.end}>
        <h2>{t("Dein Server ist dran.", "Your server is next.")}</h2>
        {invite}
        <footer>
          <nav aria-label={t("Weitere Links", "More links")}>
            <Link href={page("/docs")}>{t("Dokumentation", "Docs")}</Link>
            <Link href={page("/commands")}>{t("Befehle", "Commands")}</Link>
            <Link href={page("/status")}>Status</Link>
            <Link href={page("/team")}>Team</Link>
            <Link href={page("/ideas")}>{t("Ideen", "Ideas")}</Link>
            <a href={HOSTING_PARTNER_URL}>{t("Gehostet bei Infynix", "Hosted by Infynix")}</a>
          </nav>
          <nav aria-label={t("Rechtliches", "Legal")}>
            <Link href={page("/imprint")}>{t("Impressum", "Legal notice")}</Link>
            <Link href={page("/privacy")}>{t("Datenschutz", "Privacy")}</Link>
            <Link href={page("/terms")}>{t("Nutzungsbedingungen", "Terms of Service")}</Link>
            <Link href={page("/cookies")}>Cookies</Link>
            <Link href="/dashboard/premium/widerruf">{t("Vertrag widerrufen", "Withdraw from contract")}</Link>
            <Link href={page("/legal")}>{t("Rechtliches im Überblick", "Legal overview")}</Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}

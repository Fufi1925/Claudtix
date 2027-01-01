"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import localFont from "next/font/local";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Minus,
  Pause,
  Plus,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { CloudyFace, type CloudyAction } from "@/components/cloudy/cloudy-face";
import { INVITE_URL } from "@/components/site-nav";
import type { CloudyAccessories } from "@/lib/cloudy";
import { CLOUDY_DEFAULT_LOOK } from "@/lib/cloudy-accessories";
import { HOSTING_PARTNER_URL } from "@/lib/hosting-partner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SUPPORT_INVITE } from "@/lib/legal";
import { localizedPublicPath } from "@/lib/public-seo";
import { FAQ, type Copy } from "./new-homepage";
import styles from "./homepage-sky.module.css";

const geist = localFont({
  src: "../../public/fonts/workspace/geist-latin-variable.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-home-sky",
});

const WAVE = [8, 14, 22, 34, 46, 30, 54, 40, 62, 48, 70, 56, 38, 60, 74, 52, 66, 44, 58, 36, 50, 28, 42, 24, 34, 20, 30, 16, 26, 14, 20, 10, 16, 8];

/** Cloudy as drawn in the dashboard. A tap cheers him up, or wakes him for a moment. */
function Pet({ look, asleep = false, happy = false, className, label }: {
  look?: Partial<CloudyAccessories>;
  asleep?: boolean;
  happy?: boolean;
  className: string;
  label: string;
}) {
  const [tapped, setTapped] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const action: CloudyAction = tapped ? (asleep ? "curious" : "waving") : asleep ? "asleep" : "idle";
  return (
    <button
      type="button"
      className={`${styles.pet} ${className}`}
      data-tapped={tapped}
      aria-label={label}
      onClick={() => {
        setTapped(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setTapped(false), 1800);
      }}
    >
      <CloudyFace
        accessories={{ ...CLOUDY_DEFAULT_LOOK, ...look }}
        action={action}
        happy={happy || (tapped && !asleep)}
        evening={asleep}
      />
    </button>
  );
}

function Numbers({ copy, language }: { copy: Copy; language: string }) {
  const [numbers, setNumbers] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/bot/bot/numbers", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) setNumbers(data);
      })
      .catch(() => { /* Without an answer the page shows no numbers instead of old ones. */ });
    return () => controller.abort();
  }, []);
  const format = new Intl.NumberFormat(language === "en" ? "en-US" : "de-DE");
  const entries = ([
    ["guilds", "Communities"],
    ["users", copy("Mitglieder", "Members")],
    ["commands", copy("Befehle", "Commands")],
  ] as const).flatMap(([key, label]) => {
    const value = numbers?.[key];
    return typeof value === "number" ? [{ key, label, value }] : [];
  });
  return (
    <dl className={styles.numbers} data-ready={entries.length > 0}>
      {entries.map(({ key, label, value }) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>{format.format(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Moment({ id, time, title, text, flip = false, pet, children }: {
  id: string;
  time: string;
  title: ReactNode;
  text: string;
  flip?: boolean;
  pet: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className={styles.moment} data-flip={flip} aria-labelledby={`sky-${id}`}>
      <div className={styles.story}>
        <time dateTime={time}>{time}</time>
        <h2 id={`sky-${id}`}>{title}</h2>
        <p>{text}</p>
      </div>
      <div className={styles.stage}>
        {pet}
        {children}
      </div>
    </section>
  );
}

function Rows({ rows }: { rows: { title: string; note?: string; end: string }[] }) {
  return (
    <ul className={styles.card}>
      {rows.map((row) => (
        <li key={row.title}>
          <div>
            <strong>{row.title}</strong>
            {row.note && <small>{row.note}</small>}
          </div>
          <span>{row.end}</span>
        </li>
      ))}
    </ul>
  );
}

export function HomepageSky() {
  const { language } = useLanguage();
  const copy: Copy = (de, en) => (language === "en" ? en : de);
  const page = (path: string) => localizedPublicPath(path, language);
  const tap = copy("Cloudy anstupsen", "Give Cloudy a tap");
  const yes = <><Check size={22} aria-hidden="true" /><span className="sr-only">{copy("Ja", "Yes")}</span></>;
  const no = <><Minus size={22} aria-hidden="true" /><span className="sr-only">{copy("Nein", "No")}</span></>;
  const invite = (
    <a href={INVITE_URL} target="_blank" rel="noopener noreferrer" className={styles.primary}>
      {copy("Bot einladen", "Invite bot")}
      <ArrowRight size={20} aria-hidden="true" />
    </a>
  );
  const plans: [string, ReactNode, ReactNode][] = [
    [copy("Tickets, AutoMod, Musik", "Tickets, AutoMod, music"), yes, yes],
    [copy("Eigene Befehle", "Custom commands"), "3", "20"],
    [copy("Server-Backups", "Server backups"), "1", "10"],
    [copy("CloudTIX-Banner abschalten", "Hide CloudTIX banners"), no, yes],
  ];

  return (
    <main className={`${styles.home} ${geist.variable} theme-filter-reset`} data-theme-fixed data-no-translate>
      <div className={styles.daytime}>
        <div className={`${styles.sky} ${styles.clouds}`} aria-hidden="true" />
        <div className={`${styles.sky} ${styles.heroSky}`} aria-hidden="true" />
        <section className={styles.hero} aria-labelledby="sky-title">
          <div className={styles.word}>
            <span aria-hidden="true">CloudTIX</span>
            <Pet className={styles.onWord} label={tap} />
          </div>
          <div className={styles.intro}>
            <div>
              <h1 id="sky-title">
                <span className="sr-only">CloudTIX. </span>
                {copy("Dein Server.", "Your server.")}
                <br />
                {copy("Rund um die Uhr.", "Around the clock.")}
              </h1>
              <p>
                {copy(
                  "Ein Discord-Bot für Tickets, Schutz und Musik. Eingerichtet im Browser, ohne Programmieren.",
                  "A Discord bot for tickets, protection and music. Set up in your browser, no coding.",
                )}
              </p>
              <div className={styles.actions}>
                {invite}
                <Link href="/dashboard" className={styles.glass}>Dashboard</Link>
              </div>
            </div>
            <Numbers copy={copy} language={language} />
          </div>
        </section>

        <Moment
          id="tickets"
          time="08:02"
          title={copy("Mara braucht Hilfe.", "Mara needs help.")}
          text={copy(
            "Sie klickt auf einen Button, und ein Ticket ist offen. Dein Team sieht sofort, wer sich kümmert.",
            "She presses a button and a ticket opens. Your team sees right away who is on it.",
          )}
          pet={<Pet look={{ hat: "cap", outfit: "scarf" }} className={styles.right} label={tap} />}
        >
          <Rows rows={[
            { title: copy("Ticket geöffnet", "Ticket opened"), note: copy("Thema: Hilfe", "Topic: help"), end: "08:02" },
            { title: copy("Jonas übernimmt", "Jonas takes over"), note: copy("Alle anderen sehen es", "Everyone else can see it"), end: "08:03" },
            { title: copy("Geschlossen", "Closed"), note: copy("Der Verlauf ist gespeichert", "The transcript is saved"), end: "08:07" },
          ]} />
        </Moment>

        <Moment
          id="automod"
          flip
          time="14:15"
          title={copy("Jemand spammt.", "Someone is spamming.")}
          text={copy(
            "AutoMod löscht die Nachrichten, bevor sie jemanden stören. Du bestimmst, wie streng.",
            "AutoMod deletes the messages before they bother anyone. You decide how strict it is.",
          )}
          pet={<Pet look={{ hat: "viking", outfit: "cape" }} className={styles.left} label={tap} />}
        >
          <Rows rows={[
            { title: copy("5 gleiche Nachrichten", "5 identical messages"), end: copy("erkannt", "detected") },
            { title: copy("Nachrichten gelöscht", "Messages deleted"), end: copy("#allgemein", "#general") },
            { title: copy("Pause vergeben", "Timeout given"), end: copy("10 Minuten", "10 minutes") },
          ]} />
        </Moment>
      </div>

      <div className={styles.evening}>
        <div className={`${styles.sky} ${styles.night}`} aria-hidden="true" />
        <div className={`${styles.sky} ${styles.sunset}`} aria-hidden="true" />
        <Moment
          id="music"
          time="20:30"
          title={copy("Alle sind im Sprachkanal.", "Everyone is in voice.")}
          text={copy(
            "Lina startet ihre Playlist. Gesteuert wird mit Buttons, direkt in Discord.",
            "Lina starts her playlist. The controls are buttons, right inside Discord.",
          )}
          pet={<Pet look={{ hat: "headphones" }} happy className={styles.right} label={tap} />}
        >
          <div className={`${styles.card} ${styles.player}`}>
            <strong>{copy("Abendrunde", "Evening mix")}</strong>
            <small>{copy("Playlist von Lina, 24 Titel", "Playlist by Lina, 24 tracks")}</small>
            <div aria-hidden="true">
              <div className={styles.wave}>
                {WAVE.map((height, index) => <i key={index} style={{ height: `${height}%` }} data-played={index < 15} />)}
              </div>
              <div className={styles.controls}>
                <Shuffle size={22} /><SkipBack size={26} />
                <span><Pause size={27} /></span>
                <SkipForward size={26} /><Repeat size={22} />
              </div>
            </div>
          </div>
        </Moment>

        <Moment
          id="cloudy"
          flip
          time="03:21"
          title={<>
            {copy("Cloudy schläft.", "Cloudy is asleep.")}{" "}
            <br />
            {copy("Der Schutz nicht.", "Protection isn’t.")}
          </>}
          text={copy(
            "Jemand löscht plötzlich Kanäle. Anti-Nuke greift ein, bevor du davon wach wirst.",
            "Someone suddenly deletes channels. Anti-Nuke steps in before you even wake up.",
          )}
          pet={<Pet asleep look={{ hat: "none" }} className={styles.left} label={copy("Cloudy wecken", "Wake Cloudy")} />}
        >
          <Rows rows={[
            { title: copy("3 Kanäle gelöscht", "3 channels deleted"), end: copy("in 4 Sekunden", "in 4 seconds") },
            { title: copy("Anti-Nuke greift ein", "Anti-Nuke steps in"), end: copy("Rechte entzogen", "Permissions removed") },
            { title: copy("Team benachrichtigt", "Team notified"), end: copy("#mod-protokoll", "#mod-log") },
          ]} />
        </Moment>

        <section id="premium" className={styles.plans} aria-labelledby="sky-premium">
          <div>
            <h2 id="sky-premium">
              {copy("Kostenlos. Und wenn es mehr sein soll: Premium.", "Free. And if you want more: Premium.")}
            </h2>
            <Link href={page("/premium")} className={styles.textLink}>
              {copy("Alle Vorteile ansehen", "See all benefits")}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <table>
            <thead>
              <tr>
                <td />
                <th scope="col">{copy("Kostenlos", "Free")}</th>
                <th scope="col">Premium</th>
              </tr>
            </thead>
            <tbody>
              {plans.map(([name, free, premium]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{free}</td>
                  <td>{premium}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section id="faq" className={styles.faq} aria-labelledby="sky-faq">
          <h2 id="sky-faq">{copy("Noch Fragen?", "Any questions?")}</h2>
          <div>
            {FAQ.map(([deQ, enQ, deA, enA]) => (
              <details key={enQ} name="home-sky-faq">
                <summary>{copy(deQ, enQ)}<Plus size={24} aria-hidden="true" /></summary>
                <p>{copy(deA, enA)}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.end} aria-labelledby="sky-end">
          <h2 id="sky-end">
            {copy("Morgen früh", "By tomorrow morning")}
            <br />
            {copy("läuft es schon.", "it’s up and running.")}
          </h2>
          <Pet happy className={styles.beside} label={tap} />
          <div className={styles.actions}>
            {invite}
            <a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer" className={styles.textLink}>
              {copy("Fragen? Supportserver öffnen", "Questions? Open the support server")}
            </a>
          </div>
        </section>

        <footer className={styles.footer}>
          <nav aria-label={copy("Weitere Seiten", "More pages")}>
            <strong>CloudTIX</strong>
            <Link href={page("/docs")}>{copy("Dokumentation", "Documentation")}</Link>
            <Link href={page("/commands")}>{copy("Befehle", "Commands")}</Link>
            <Link href={page("/status")}>Status</Link>
            <Link href={page("/team")}>Team</Link>
            <Link href={page("/ideas")}>{copy("Ideen", "Ideas")}</Link>
          </nav>
          <nav aria-label={copy("Rechtliche Informationen", "Legal information")}>
            <Link href={page("/imprint")}>{copy("Impressum", "Legal notice")}</Link>
            <Link href={page("/privacy")}>{copy("Datenschutz", "Privacy")}</Link>
            <Link href={page("/terms")}>{copy("Nutzungsbedingungen", "Terms of Service")}</Link>
            <Link href={page("/cookies")}>Cookies</Link>
            <Link href="/dashboard/premium/widerruf">{copy("Vertrag widerrufen", "Withdraw from contract")}</Link>
            <Link href={page("/legal")}>{copy("Rechtliches im Überblick", "Legal overview")}</Link>
          </nav>
          <p>
            © 2026 CloudTIX. {copy("Namen und Karten auf dieser Seite sind Beispiele.", "Names and cards on this page are examples.")}{" "}
            <a href={HOSTING_PARTNER_URL} target="_blank" rel="noopener noreferrer">{copy("Gehostet bei Infynix", "Hosted by Infynix")}</a>
          </p>
        </footer>
      </div>
    </main>
  );
}

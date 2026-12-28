"use client";

import { useEffect, useRef, useState } from "react";
import localFont from "next/font/local";
import Link from "next/link";
import {
  ArrowRight,
  LayoutDashboard,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { CloudyFace } from "@/components/cloudy/cloudy-face";
import { INVITE_URL } from "@/components/site-nav";
import { CLOUDY_DEFAULT_LOOK } from "@/lib/cloudy-accessories";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SUPPORT_INVITE } from "@/lib/legal";
import { localizedPublicPath, type PublicLanguage } from "@/lib/public-seo";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
import { FAQ, LiveNumbers, PhonePreview, type Copy } from "./new-homepage";
import styles from "./homepage-2027.module.css";

const geist = localFont({
  src: "../../public/fonts/workspace/geist-latin-variable.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-home-2027",
});

/** Scenes of the shared phone preview: setup, overview, support queue. */
const PHONES = [
  { scene: 1, label: ["Einrichtung", "Setup"] },
  { scene: 0, label: ["Überblick", "Overview"] },
  { scene: 3, label: ["Support-Warteraum", "Support queue"] },
] as const;

/** Order matches the rendered keys in keys-*.webp. */
const KEYS = [
  {
    name: ["Support", "Support"],
    text: [
      "Ticket-Panels, Übernahme, Transkripte und Support-Warteraum.",
      "Ticket panels, claiming, transcripts and a support queue.",
    ],
    href: "/features/tickets",
    on: true,
  },
  {
    name: ["Sicherheit", "Security"],
    text: [
      "AutoMod, Anti-Nuke und Verifizierung.",
      "AutoMod, Anti-Nuke and verification.",
    ],
    href: "/features/moderation",
    on: true,
  },
  {
    name: ["Voice & Musik", "Voice & music"],
    text: [
      "Playlists und temporäre Sprachkanäle.",
      "Playlists and temporary voice channels.",
    ],
    href: "/features/music",
    on: false,
  },
  {
    name: ["Dein Server", "Your server"],
    text: [
      "Begrüßungen, Rollen, Level und eigene Befehle.",
      "Welcome messages, roles, levels and commands.",
    ],
    href: "/commands",
    on: true,
  },
] as const;

function Clouds({ name, className }: { name: "night" | "dawn" | "day"; className: string }) {
  const src = (width: number) => `/images/home-2027/${name}-${width}.webp`;
  return (
    <img
      src={src(2400)}
      srcSet={`${src(1200)} 1200w, ${src(2400)} 2400w`}
      sizes="(max-width: 760px) 130vw, 125vw"
      width={2400}
      height={1333}
      alt=""
      aria-hidden="true"
      draggable={false}
      loading={name === "day" ? "lazy" : "eager"}
      decoding="async"
      className={`${styles.clouds} ${className}`}
    />
  );
}

function Phones({ copy }: { copy: Copy }) {
  const [front, setFront] = useState(1);
  return (
    <div
      className={styles.phones}
      role="group"
      aria-label={copy("Dashboard-Vorschau", "Dashboard preview")}
    >
      {PHONES.map((phone, i) => {
        const place = ["front", "right", "left"][(i - front + PHONES.length) % PHONES.length];
        const label = copy(phone.label[0], phone.label[1]);
        return (
          <div key={phone.scene} className={styles.phone} data-place={place}>
            <div className={styles.device} inert={place !== "front"}>
              <PhonePreview active={phone.scene} copy={copy} bare />
            </div>
            {place !== "front" && (
              <button
                type="button"
                className={styles.pickPhone}
                onClick={() => setFront(i)}
                aria-label={copy(`${label} zeigen`, `Show ${label}`)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function Keyboard({ copy, language }: { copy: Copy; language: PublicLanguage }) {
  const [on, setOn] = useState<boolean[]>(() => KEYS.map((key) => key.on));
  const toggle = (index: number) =>
    setOn((state) => state.map((value, i) => (i === index ? !value : value)));
  return (
    <>
      <div className={styles.keyboard}>
        {KEYS.map((key, i) => (
          <button
            key={key.href}
            type="button"
            role="switch"
            aria-checked={on[i]}
            aria-label={copy(key.name[0], key.name[1])}
            className={styles.key}
            onClick={() => toggle(i)}
          >
            <span className={styles.lit} />
          </button>
        ))}
      </div>
      <ul className={styles.keyLabels}>
        {KEYS.map((key, i) => (
          <li key={key.href} data-on={on[i]}>
            <h3>
              {copy(key.name[0], key.name[1])}
              <span aria-hidden="true">{on[i] ? copy("An", "On") : copy("Aus", "Off")}</span>
            </h3>
            <p>{copy(key.text[0], key.text[1])}</p>
            <Link href={localizedPublicPath(key.href, language)}>
              {copy("Mehr erfahren", "Learn more")}
              <span className="sr-only">: {copy(key.name[0], key.name[1])}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function BigCloudy({ copy }: { copy: Copy }) {
  const [happy, setHappy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <button
      type="button"
      className={styles.bigCloudy}
      data-happy={happy}
      aria-label={copy("Cloudy anstupsen", "Give Cloudy a tap")}
      onClick={() => {
        setHappy(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setHappy(false), 1800);
      }}
    >
      <CloudyFace accessories={CLOUDY_DEFAULT_LOOK} happy={happy} />
    </button>
  );
}

export function Homepage2027() {
  const { language } = useLanguage();
  const copy: Copy = (de, en) => (language === "en" ? en : de);
  const root = useRef<HTMLElement>(null);

  // One scroll value moves the cloud layers; nothing runs while a scene is off screen.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const media = window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    const scenes = [...element.querySelectorAll<HTMLElement>("[data-scene]")];
    const visible = new Set<HTMLElement>();
    let frame = 0;
    const update = () => {
      frame = 0;
      for (const scene of visible) {
        const offset = media.matches ? 0 : -scene.getBoundingClientRect().top;
        scene.style.setProperty("--scroll", offset.toFixed(1));
      }
    };
    const schedule = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(update);
    };
    const motion = () => {
      const paused = document.hidden || media.matches;
      scenes.forEach((scene) => {
        scene.dataset.moving = String(!paused && visible.has(scene));
      });
      schedule();
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const scene = entry.target as HTMLElement;
        if (entry.isIntersecting) visible.add(scene);
        else visible.delete(scene);
      }
      motion();
    });
    scenes.forEach((scene) => observer.observe(scene));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("visibilitychange", motion);
    media.addEventListener("change", motion);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("visibilitychange", motion);
      media.removeEventListener("change", motion);
    };
  }, []);

  const steps = [
    {
      icon: Plus,
      href: INVITE_URL,
      title: copy("CloudTIX einladen", "Invite CloudTIX"),
      text: copy(
        "Wähle deinen Discord-Server und füge den Bot hinzu.",
        "Choose your Discord server and add the bot.",
      ),
    },
    {
      icon: LayoutDashboard,
      href: "/dashboard",
      title: copy("Dashboard öffnen", "Open the dashboard"),
      text: copy(
        "Mit Discord anmelden und deinen Server auswählen.",
        "Sign in with Discord. Choose your server.",
      ),
    },
    {
      icon: SlidersHorizontal,
      href: "/docs",
      title: copy("Deins draus machen", "Make it yours"),
      text: copy(
        "Module einrichten und dein Team einladen.",
        "Set up modules. Invite your team.",
      ),
    },
  ];

  return (
    <main
      ref={root}
      className={`${styles.home} ${geist.variable} theme-filter-reset`}
      data-theme-fixed="dark"
      data-no-translate
    >
      <section className={styles.hero} data-scene aria-labelledby="home-2027-title">
        <div className={styles.intro}>
          <h1 id="home-2027-title">
            <span className="sr-only">CloudTIX. </span>
            {copy("Dein Discord-Bot.", "Your Discord bot.")}
            <br />
            {copy("Ein Dashboard für alles.", "One dashboard for it all.")}
          </h1>
          <div className={styles.actions}>
            <a href={INVITE_URL} target="_blank" rel="noopener noreferrer" className={styles.primary}>
              {copy("Zu Discord hinzufügen", "Add to Discord")}
              <ArrowRight size={20} strokeWidth={2.3} aria-hidden="true" />
            </a>
            <Link href="/dashboard" className={styles.secondary}>
              {copy("Dashboard öffnen", "Open dashboard")}
            </Link>
          </div>
        </div>
        <div className={styles.sky} aria-hidden="true">
          <Clouds name="night" className={styles.back} />
          <div className={styles.word}>
            <span>Cloud</span>
            <span className={styles.tix}>
              TIX
              <span className={styles.seat}>
                <CloudyFace accessories={CLOUDY_DEFAULT_LOOK} />
              </span>
            </span>
          </div>
          <Clouds name="dawn" className={styles.front} />
        </div>
      </section>

      <section id="dashboard" className={styles.dashboard} aria-labelledby="home-2027-dashboard">
        <div className={styles.inner}>
          <h2 id="home-2027-dashboard">
            {copy("Dein Dashboard.", "Your dashboard.")}
            <br />
            {copy("Alles im Blick.", "The whole picture.")}
          </h2>
          <p className={styles.lead}>
            {copy(
              "Offene Tickets, aktive Module und dein Team. Alles, was du wissen willst, ohne langes Suchen.",
              "Open tickets, active modules and your team. Everything you need to know, without the search.",
            )}
          </p>
          <p className={styles.note}>
            {copy("Interaktive Vorschau mit Beispieldaten", "Interactive preview with sample data")}
          </p>
        </div>
        <Phones copy={copy} />
      </section>

      <section id="features" className={styles.modules} aria-labelledby="home-2027-modules">
        <div className={`${styles.inner} ${styles.split}`}>
          <h2 id="home-2027-modules">
            {copy("Klein anfangen.", "Start small.")}
            <br />
            {copy("Groß werden.", "Grow together.")}
          </h2>
          <p className={styles.lead}>
            {copy(
              "Schalte ein, was du brauchst. Lass aus, was du nicht brauchst.",
              "Turn on what you need. Leave off what you don't.",
            )}{" "}
            <Link href={localizedPublicPath("/features", language)}>
              {copy("Alle Funktionen", "All features")}
            </Link>
          </p>
        </div>
        <Keyboard copy={copy} language={language} />
        <LiveNumbers copy={copy} language={language} className={styles.stats} />
      </section>

      <section id="cloudy" className={styles.cloudy} data-scene aria-labelledby="home-2027-cloudy">
        <Clouds name="day" className={styles.dayClouds} />
        <div className={`${styles.inner} ${styles.cloudyGrid}`}>
          <div>
            <h2 id="home-2027-cloudy">
              {copy("Kleine Wolke.", "A little cloud.")}
              <br />
              {copy("Große Hilfe.", "A lot of help.")}
            </h2>
            <p className={styles.lead}>
              {copy(
                "Seitenhilfe, Chat und ein Look, der zu dir passt. Cloudy ist da, wenn du Orientierung brauchst.",
                "Page help, chat and a look that's yours. Cloudy is there when you need a little guidance.",
              )}
            </p>
            <Link href="/docs#cloudy" className={styles.dark}>
              {copy("Cloudy kennenlernen", "Meet Cloudy")}
              <ArrowRight size={20} strokeWidth={2.3} aria-hidden="true" />
            </Link>
          </div>
          <BigCloudy copy={copy} />
        </div>
      </section>

      <section className={styles.start}>
        <div className={styles.inner} id="setup">
          <h2>
            {copy("Drei Schritte.", "Three steps.")}
            <br />
            {copy("Schon fertig.", "You're ready.")}
          </h2>
          <ol className={styles.steps}>
            {steps.map((step) => (
              <li key={step.href}>
                <a
                  href={step.href}
                  {...(step.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  <span className={styles.stepIcon}>
                    <step.icon size={36} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </a>
              </li>
            ))}
          </ol>
          <Link id="premium" href="/premium" className={styles.textLink}>
            {copy("Mehr mit Premium", "Get more with Premium")}
            <ArrowRight size={20} aria-hidden="true" />
          </Link>
        </div>
        <div className={`${styles.inner} ${styles.faq}`} id="faq">
          <div>
            <h2>{copy("Noch Fragen?", "Any questions?")}</h2>
            <a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer" className={styles.textLink}>
              {copy("Frag unser Team", "Ask our team")}
              <ArrowRight size={20} aria-hidden="true" />
            </a>
          </div>
          <div>
            {FAQ.map(([de, en, answerDe, answerEn]) => (
              <details key={de}>
                <summary>
                  {copy(de, en)}
                  <Plus size={24} strokeWidth={1.8} aria-hidden="true" />
                </summary>
                <p>{copy(answerDe, answerEn)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.final} data-scene aria-labelledby="home-2027-final">
        <Clouds name="night" className={styles.finalClouds} />
        <h2 id="home-2027-final">
          {copy("Deine Community.", "Your community.")}
          <br />
          {copy("Dein nächstes Kapitel.", "Your next chapter.")}
        </h2>
        <a href={INVITE_URL} target="_blank" rel="noopener noreferrer" className={styles.primary}>
          {copy("Mit CloudTIX starten", "Get started with CloudTIX")}
          <ArrowRight size={20} strokeWidth={2.3} aria-hidden="true" />
        </a>
      </section>
    </main>
  );
}

"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link, { useLinkStatus } from "next/link";
import { useSession } from "next-auth/react";
import { loginUrl } from "@/lib/auth-navigation";
import {
  ArrowDown,
  ArrowRight,
  AudioLines,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock3,
  Cloud,
  Command,
  Headphones,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  MessageSquare,
  Plus,
  Radio,
  Settings2,
  ShieldCheck,
  Signal,
  Sparkles,
  Ticket,
  Users,
  WandSparkles,
  Wifi,
  Zap,
} from "lucide-react";
import { brandAsset } from "@/lib/brand";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
import { INVITE_URL } from "@/components/site-nav";
import { localizedPublicPath } from "@/lib/public-seo";
import { SUPPORT_INVITE } from "@/lib/legal";
import { HomepageCloudy } from "./homepage-cloudy";
import styles from "./new-homepage.module.css";

export type Copy = (de: string, en: string) => string;
type Numbers = {
  guilds?: number;
  users?: number;
  modules?: number;
  commands?: number;
};

const CHAPTERS = [
  {
    icon: LayoutDashboard,
    label: ["Überblick", "Overview"],
    title: [
      "Dein Dashboard.\nAlles im Blick.",
      "Your dashboard.\nThe whole picture.",
    ],
    text: [
      "Offene Tickets, aktive Module und dein Team. Genau das, was du wissen willst – ohne langes Suchen.",
      "Open tickets, active modules and your team. Everything you need to know, without the search.",
    ],
    note: ["Dein Server, auf einen Blick.", "Your server, at a glance."],
  },
  {
    icon: Settings2,
    label: ["Einrichtung", "Setup"],
    title: ["Deine Regeln.\nGanz ohne Code.", "Your rules.\nWithout the code."],
    text: [
      "Kanäle auswählen, Rollen zuweisen und Module einschalten. Du entscheidest, wie dein Server funktioniert.",
      "Choose channels, assign roles and enable modules. You decide how your server works.",
    ],
    note: ["Einrichten. Anpassen. Loslegen.", "Set up. Make it yours. Go."],
  },
  {
    icon: Users,
    label: ["Dein Team", "Your team"],
    title: [
      "Zusammen läuft’s\neinfach besser.",
      "Better together.\nEvery day.",
    ],
    text: [
      "Schichten, Teamlisten und Abmeldungen gehören zusammen. Damit alle wissen, wer gerade da ist.",
      "Shifts, team lists and absences belong together. So everyone knows who's around.",
    ],
    note: [
      "Weniger Abstimmen. Mehr Zusammenarbeiten.",
      "Less coordinating. More collaborating.",
    ],
  },
  {
    icon: Headphones,
    label: ["Support", "Support"],
    title: [
      "Jede Anfrage.\nAm richtigen Ort.",
      "Every request.\nIn the right place.",
    ],
    text: [
      "Vom Support-Warteraum bis zum Ticket: Benachrichtigen, übernehmen und gemeinsam weiterhelfen.",
      "From the support queue to a ticket: notify your team, claim a case and help together.",
    ],
    note: [
      "Für die Menschen hinter deinem Server.",
      "For the people behind your server.",
    ],
  },
] as const;

const FEATURES = [
  {
    icon: Ticket,
    tag: ["SUPPORT", "SUPPORT"],
    title: ["Anfragen rein.\nChaos raus.", "Requests in.\nChaos out."],
    text: [
      "Ticket-Panels, Übernahme, Transkripte und Support-Warteraum. Ein klarer Ablauf vom ersten Hallo bis zum gelösten Fall.",
      "Ticket panels, claiming, transcripts and a support queue. A clear flow from the first hello to a resolved case.",
    ],
    href: "/features/tickets",
    wide: true,
  },
  {
    icon: ShieldCheck,
    tag: ["SICHERHEIT", "SECURITY"],
    title: [
      "Deine Community.\nGut geschützt.",
      "Your community.\nWell protected.",
    ],
    text: [
      "AutoMod, Anti-Nuke und Verifizierung. Du legst fest, was auf deinen Server gehört.",
      "AutoMod, Anti-Nuke and verification. You decide what belongs on your server.",
    ],
    href: "/features/moderation",
    wide: false,
  },
  {
    icon: AudioLines,
    tag: ["VOICE & MUSIK", "VOICE & MUSIC"],
    title: ["Zusammen sein.\nZusammen hören.", "Hang out.\nListen together."],
    text: [
      "Musik, Playlists und temporäre Sprachkanäle für eure gemeinsamen Momente.",
      "Music, playlists and temporary voice channels for your moments together.",
    ],
    href: "/features/music",
    wide: false,
  },
  {
    icon: WandSparkles,
    tag: ["DEIN SERVER", "YOUR SERVER"],
    title: ["Nicht irgendein Server.\nDeiner.", "Not just any server.\nYours."],
    text: [
      "Begrüßungen, Rollen, Level und eigene Befehle. Viele Möglichkeiten, ein vertrauter Ort.",
      "Welcome messages, roles, levels and custom commands. Many possibilities, one familiar place.",
    ],
    href: "/commands",
    wide: true,
  },
] as const;

export const FAQ = [
  [
    "Ist CloudTIX kostenlos?",
    "Is CloudTIX free?",
    "Ja. Du kannst mit den kostenlosen Modulen starten. Premium ergänzt Funktionen und erweitert Limits. Welche Extras enthalten sind, siehst du auf der Premium-Seite.",
    "Yes. Start with the free modules. Premium adds features and increases limits. See the Premium page for the included extras.",
  ],
  [
    "Wie fange ich an?",
    "How do I get started?",
    "Lade CloudTIX auf deinen Discord-Server ein, melde dich im Dashboard mit Discord an und wähle deinen Server. Danach kannst du deine Module einrichten.",
    "Invite CloudTIX to your Discord server, sign in to the dashboard with Discord and choose your server. Then set up your modules.",
  ],
  [
    "Funktioniert das Dashboard auf dem Handy?",
    "Does the dashboard work on my phone?",
    "Ja. Du kannst Einstellungen auch im Browser auf deinem Handy verwalten. Eine zusätzliche App brauchst du nicht.",
    "Yes. Manage settings in your phone's browser, too. No extra app required.",
  ],
  [
    "Kann mein Team mithelfen?",
    "Can my team help?",
    "Du kannst den Dashboard-Zugang gezielt für dein Team freigeben. Geschützte Aktionen behalten ihre jeweiligen Sicherheitsprüfungen.",
    "Grant dashboard access to your team. Protected actions keep their own security checks.",
  ],
  [
    "Wo bekomme ich Hilfe?",
    "Where can I get help?",
    "In der Dokumentation findest du Anleitungen zu den Modulen. Bei Fragen hilft dir unser Discord-Support weiter.",
    "The documentation has guides for the modules. Our Discord support team can help with questions.",
  ],
] as const;

function DemoToggle({
  label,
  initial = false,
}: {
  label: string;
  initial?: boolean;
}) {
  const [checked, setChecked] = useState(initial);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => setChecked((value) => !value)}
      className={styles.demoToggle}
      data-checked={checked}
    >
      <span />
    </button>
  );
}

export function PhonePreview({
  active,
  copy,
  bare = false,
}: {
  active: number;
  copy: Copy;
  /** Device only, for pages that bring their own backdrop and caption. */
  bare?: boolean;
}) {
  const [saved, setSaved] = useState(false);
  const [claimed, setClaimed] = useState(false);
  return (
    <div className={styles.phoneWrap}>
      {!bare && <div className={styles.phoneHalo} aria-hidden="true" />}
      <div
        className={styles.phone}
        aria-label={copy(
          "Interaktive Dashboard-Vorschau mit Beispieldaten",
          "Interactive dashboard preview with sample data",
        )}
      >
        <div className={styles.phoneButtons} aria-hidden="true" />
        <div className={styles.phoneScreen}>
          <div className={styles.phoneStatus} aria-hidden="true">
            <span>9:41</span>
            <i />
            <span>
              <Signal size={11} />
              <Wifi size={11} />
              <b />
            </span>
          </div>
          <div className={styles.phoneNav}>
            <img
              src={brandAsset("icon-192.png")}
              width={21}
              height={21}
              alt=""
            />
            <strong>CloudTIX</strong>
            <Bell size={13} />
            <Menu size={15} />
          </div>
          <div className={styles.phoneServer}>
            <span className={styles.serverAvatar}>
              <Cloud size={15} />
            </span>
            <div>
              <strong>{copy("Deine Community", "Your community")}</strong>
              <small>
                {copy("Dein Server · Vorschau", "Your server · Preview")}
              </small>
            </div>
            <ChevronDown size={12} />
          </div>
          <div className={styles.phoneScenes}>
            <div
              className={styles.phoneScene}
              data-active={active === 0}
              aria-hidden={active !== 0}
              inert={active !== 0}
            >
              <span className={styles.phoneEyebrow}>
                {copy("DEIN ÜBERBLICK", "YOUR OVERVIEW")}
              </span>
              <h3>{copy("Alles läuft zusammen.", "It all comes together.")}</h3>
              <p>{copy("Schön, dass du da bist.", "Good to see you.")}</p>
              <div className={styles.phoneStats}>
                <div>
                  <Ticket size={13} />
                  <b>3</b>
                  <span>{copy("Offene Tickets", "Open tickets")}</span>
                </div>
                <div>
                  <Users size={13} />
                  <b>12</b>
                  <span>{copy("Teammitglieder", "Team members")}</span>
                </div>
                <div>
                  <Clock3 size={13} />
                  <b>4 {copy("Min.", "min")}</b>
                  <span>{copy("Antwortzeit", "Response time")}</span>
                </div>
                <div>
                  <CheckCheck size={13} />
                  <b>28</b>
                  <span>{copy("Erledigt", "Resolved")}</span>
                </div>
              </div>
              <div className={styles.phoneCard}>
                <div className={styles.phoneCardTitle}>
                  <span>{copy("Neueste Tickets", "Latest tickets")}</span>
                  <span>3</span>
                </div>
                {[
                  "Frage zu Rollen",
                  "Hilfe beim Setup",
                  "Ein kleiner Vorschlag",
                ].map((label, i) => (
                  <div className={styles.ticketRow} key={label}>
                    <span className={styles.miniAvatar}>
                      {["M", "J", "L"][i]}
                    </span>
                    <div>
                      <strong>
                        {copy(
                          label,
                          [
                            "A question about roles",
                            "Help with setup",
                            "A small suggestion",
                          ][i],
                        )}
                      </strong>
                      <small>#{["0042", "0041", "0040"][i]}</small>
                    </div>
                    <i />
                  </div>
                ))}
              </div>
            </div>
            <div
              className={styles.phoneScene}
              data-active={active === 1}
              aria-hidden={active !== 1}
              inert={active !== 1}
            >
              <span className={styles.phoneEyebrow}>
                {copy("DEIN SETUP", "YOUR SETUP")}
              </span>
              <h3>
                {copy("Passt zu deinem Server.", "Made for your server.")}
              </h3>
              <p>{copy("Probier die Schalter aus.", "Try the switches.")}</p>
              <div className={styles.phoneCard}>
                <div className={styles.settingRow}>
                  <span>
                    <ShieldCheck size={15} />
                    AutoMod
                  </span>
                  <DemoToggle
                    label={copy("AutoMod in der Vorschau", "Preview AutoMod")}
                    initial
                  />
                </div>
                <div className={styles.settingRow}>
                  <span>
                    <Ticket size={15} />
                    Tickets
                  </span>
                  <DemoToggle
                    label={copy("Tickets in der Vorschau", "Preview tickets")}
                    initial
                  />
                </div>
                <div className={styles.settingRow}>
                  <span>
                    <Users size={15} />
                    {copy("Begrüßung", "Welcome")}
                  </span>
                  <DemoToggle
                    label={copy("Begrüßung in der Vorschau", "Preview welcome")}
                  />
                </div>
              </div>
              <div className={styles.phoneCard}>
                <span className={styles.phoneCardTitle}>
                  {copy("Benachrichtigungskanal", "Notification channel")}
                </span>
                <div className={styles.fakeSelect}>
                  # support-ping <ChevronDown size={11} />
                </div>
                <span className={styles.phoneHint}>
                  {copy(
                    "Dein Team wird hier benachrichtigt.",
                    "Your team is notified here.",
                  )}
                </span>
              </div>
              <button
                type="button"
                className={styles.phoneSave}
                onClick={() => setSaved(true)}
              >
                <Check size={13} />
                {saved
                  ? copy("Vorschau gespeichert", "Preview saved")
                  : copy("Vorschau speichern", "Save preview")}
              </button>
              <span className={styles.phoneHint} role="status">
                {saved
                  ? copy(
                      "Nur Beispieldaten. Dein Server bleibt unverändert.",
                      "Sample data only. Your server is unchanged.",
                    )
                  : copy(
                      "Alles an einem Ort. Alles in deiner Hand.",
                      "One place. All in your hands.",
                    )}
              </span>
            </div>
            <div
              className={styles.phoneScene}
              data-active={active === 2}
              aria-hidden={active !== 2}
              inert={active !== 2}
            >
              <span className={styles.phoneEyebrow}>
                {copy("DEIN TEAM", "YOUR TEAM")}
              </span>
              <h3>{copy("Gemeinsam am Start.", "Ready, together.")}</h3>
              <p>{copy("Wissen, wer gerade da ist.", "Know who's around.")}</p>
              <div className={styles.shiftCard}>
                <span>
                  <Radio size={13} />
                  {copy("Im Dienst", "On duty")}
                </span>
                <strong>02:34:12</strong>
                <small>
                  {copy("Deine aktuelle Schicht", "Your current shift")}
                </small>
                <div>
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
              </div>
              <div className={styles.phoneCard}>
                <span className={styles.phoneCardTitle}>
                  {copy("Dein Team heute", "Your team today")}
                </span>
                {[
                  ["M", "Mia", "Support"],
                  ["J", "Jonas", "Moderation"],
                  ["L", "Luca", "Teamleitung"],
                ].map(([initial, name, role]) => (
                  <div className={styles.ticketRow} key={name}>
                    <span className={styles.miniAvatar}>{initial}</span>
                    <div>
                      <strong>{name}</strong>
                      <small>
                        {copy(
                          role,
                          role === "Teamleitung" ? "Team lead" : role,
                        )}
                      </small>
                    </div>
                    <Check size={11} />
                  </div>
                ))}
              </div>
            </div>
            <div
              className={styles.phoneScene}
              data-active={active === 3}
              aria-hidden={active !== 3}
              inert={active !== 3}
            >
              <span className={styles.phoneEyebrow}>
                {copy("SUPPORT-WARTERAUM", "SUPPORT QUEUE")}
              </span>
              <h3>{copy("Ein Hallo reicht.", "It starts with hello.")}</h3>
              <p>
                {copy(
                  "Dein Team ist nur einen Klick entfernt.",
                  "Your team is one click away.",
                )}
              </p>
              <div className={styles.supportNotification}>
                <span className={styles.notificationIcon}>
                  <Headphones size={22} />
                </span>
                <strong>
                  {claimed
                    ? copy("Du hast übernommen.", "You've got this.")
                    : copy("Jemand wartet auf dich.", "Someone is waiting.")}
                </strong>
                <p>
                  {claimed
                    ? copy("Mia wird von dir supportet.", "You're helping Mia.")
                    : copy(
                        "Mia ist dem Warteraum beigetreten.",
                        "Mia joined the support queue.",
                      )}
                </p>
                <div>
                  <span>
                    <Users size={12} />
                    Mia
                  </span>
                  <span>
                    <AudioLines size={12} />
                    Support 1
                  </span>
                </div>
                <button
                  type="button"
                  disabled={claimed}
                  onClick={() => setClaimed(true)}
                >
                  <Check size={12} />
                  {claimed
                    ? copy("Übernommen", "Claimed")
                    : copy("Fall übernehmen", "Claim case")}
                </button>
                <img
                  src={brandAsset("icon-192.png")}
                  width={18}
                  height={18}
                  alt="CloudTIX"
                />
              </div>
            </div>
          </div>
          <div className={styles.phoneBottom} aria-hidden="true">
            <LayoutDashboard size={16} />
            <ShieldCheck size={16} />
            <Ticket size={16} />
            <Users size={16} />
            <Settings2 size={16} />
          </div>
          <div className={styles.homeIndicator} aria-hidden="true" />
        </div>
      </div>
      {!bare && (
        <span className={styles.demoCaption}>
          {copy(
            "Interaktive Vorschau · Beispieldaten",
            "Interactive preview · Sample data",
          )}
        </span>
      )}
    </div>
  );
}

function ProductStory({ copy }: { copy: Copy }) {
  const section = useRef<HTMLElement>(null);
  const index = useRef(0);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const compact = window.matchMedia("(max-width: 700px)");
    let frame = 0;
    const update = () => {
      frame = 0;
      if (document.hidden || compact.matches) return;
      const rect = element.getBoundingClientRect();
      const distance = Math.max(1, rect.height - window.innerHeight);
      const next = Math.max(
        0,
        Math.min(
          CHAPTERS.length - 1,
          Math.floor((-rect.top / distance) * CHAPTERS.length),
        ),
      );
      if (next !== index.current) {
        index.current = next;
        setActive(next);
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    compact.addEventListener("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      compact.removeEventListener("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, []);
  function goToChapter(next: number) {
    const element = section.current;
    if (!element) return;
    if (window.matchMedia("(max-width: 700px)").matches) {
      index.current = next;
      setActive(next);
      return;
    }
    const top = window.scrollY + element.getBoundingClientRect().top;
    const distance = Math.max(1, element.offsetHeight - window.innerHeight);
    const progress = next === 0 ? 0 : (next + 0.25) / CHAPTERS.length;
    window.scrollTo({
      top: top + distance * progress,
      behavior: window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <section
      id="entdecken"
      ref={section}
      className={styles.story}
      aria-label={copy("CloudTIX entdecken", "Discover CloudTIX")}
    >
      <div className={styles.storySticky}>
        <div className={styles.storyText}>
          <span className={styles.sectionIndex}>
            01 / {copy("DEIN SERVER. ÜBERALL.", "YOUR SERVER. EVERYWHERE.")}
          </span>
          <div className={styles.chapterText}>
            {CHAPTERS.map((chapter, i) => (
              <div
                key={chapter.label[0]}
                className={styles.chapter}
                data-active={active === i}
                aria-hidden={active !== i}
              >
                <span className={styles.eyebrow}>
                  <chapter.icon size={15} />
                  {copy(chapter.label[0], chapter.label[1])}
                </span>
                <h2>{copy(chapter.title[0], chapter.title[1])}</h2>
                <p>{copy(chapter.text[0], chapter.text[1])}</p>
              </div>
            ))}
          </div>
          <div
            className={styles.chapterControls}
            aria-label={copy("Vorschau-Kapitel", "Preview chapters")}
          >
            {CHAPTERS.map((chapter, i) => (
              <button
                key={chapter.label[0]}
                type="button"
                onClick={() => goToChapter(i)}
                aria-current={active === i ? "step" : undefined}
                aria-label={copy(chapter.label[0], chapter.label[1])}
              >
                <span />
                <small>0{i + 1}</small>
                <b className={styles.chapterLabel}>
                  {copy(chapter.label[0], chapter.label[1])}
                </b>
              </button>
            ))}
          </div>
          <span className={styles.storyNote}>
            {copy(CHAPTERS[active].note[0], CHAPTERS[active].note[1])}
          </span>
        </div>
        <div className={styles.storyDevice}>
          <div className={styles.floatingNote} key={active}>
            <span>
              <Check size={13} />
            </span>
            <div>
              <strong>
                {copy(CHAPTERS[active].label[0], CHAPTERS[active].label[1])}
              </strong>
              <small>
                {copy("Alles an seinem Platz.", "Everything in its place.")}
              </small>
            </div>
          </div>
          <PhonePreview active={active} copy={copy} />
        </div>
        <span className={styles.scrollHint}>
          <span />
          {copy("WEITERSCROLLEN", "KEEP SCROLLING")}
        </span>
      </div>
    </section>
  );
}

const TOOL_LABELS = [
  "Tickets",
  "AutoMod",
  "Musik",
  "Logs",
  "Level",
  "Team",
  "Rollen",
  "Voice",
];
function Comparison({ copy }: { copy: Copy }) {
  const [unified, setUnified] = useState(false);
  const center = useRef<HTMLSpanElement>(null);
  const userChoice = useRef(false);
  const autoPlayed = useRef(false);
  useEffect(() => {
    const target = center.current;
    if (!target) return;
    let observer: IntersectionObserver;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inCenter = false;
    const cancel = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const play = () => {
      cancel();
      if (
        !inCenter ||
        document.hidden ||
        userChoice.current ||
        autoPlayed.current
      )
        return;
      timer = setTimeout(
        () => {
          if (document.hidden || userChoice.current) return;
          autoPlayed.current = true;
          setUnified(true);
          observer.disconnect();
        },
        window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches ? 0 : 550,
      );
    };
    const observe = () => {
      observer?.disconnect();
      cancel();
      const inset = Math.floor(window.innerHeight * 0.4);
      observer = new IntersectionObserver(
        ([entry]) => {
          inCenter = entry.isIntersecting;
          play();
        },
        { rootMargin: `-${inset}px 0px -${inset}px 0px` },
      );
      observer.observe(target);
    };
    observe();
    window.addEventListener("resize", observe);
    document.addEventListener("visibilitychange", play);
    return () => {
      cancel();
      observer.disconnect();
      window.removeEventListener("resize", observe);
      document.removeEventListener("visibilitychange", play);
    };
  }, []);
  function choose(value: boolean) {
    userChoice.current = true;
    setUnified(value);
  }
  return (
    <div className={styles.comparison} data-unified={unified}>
      <span
        ref={center}
        className={styles.comparisonCenter}
        aria-hidden="true"
      />
      <div
        className={styles.comparisonTabs}
        role="group"
        aria-label={copy("Tools vergleichen", "Compare tools")}
      >
        <button
          type="button"
          aria-pressed={!unified}
          onClick={() => choose(false)}
        >
          {copy("Einzelne Tools", "Separate tools")}
        </button>
        <button
          type="button"
          aria-pressed={unified}
          onClick={() => choose(true)}
        >
          {copy("Mit CloudTIX", "With CloudTIX")}
          <Sparkles size={12} />
        </button>
      </div>
      <div className={styles.orbitDiagram} aria-hidden="true">
        <div className={styles.orbitRing} />
        <div className={styles.orbitRingInner} />
        {TOOL_LABELS.map((label, i) => (
          <span
            key={label}
            className={styles.toolToken}
            style={
              {
                "--x": `${[12, 74, 6, 67, 27, 75, 30, 49][i]}%`,
                "--y": `${[19, 13, 53, 59, 76, 38, 8, 39][i]}%`,
                "--rotation": `${[-9, 8, 5, -7, -6, 8, -4, 6][i]}deg`,
                "--delay": `${i * 35}ms`,
              } as CSSProperties
            }
          >
            <span>
              {
                [
                  <Ticket key="t" size={14} />,
                  <ShieldCheck key="s" size={14} />,
                  <AudioLines key="a" size={14} />,
                  <Command key="c" size={14} />,
                  <Zap key="z" size={14} />,
                  <Users key="u" size={14} />,
                  <LockKeyhole key="l" size={14} />,
                  <Headphones key="h" size={14} />,
                ][i]
              }
            </span>
            {copy(
              label,
              ({ Musik: "Music", Rollen: "Roles" } as Record<string, string>)[
                label
              ] || label,
            )}
          </span>
        ))}
        <div className={styles.unifiedCore}>
          <img src={brandAsset("icon-192.png")} width={64} height={64} alt="" />
          <strong>CloudTIX</strong>
          <span>
            {copy("Ein Bot. Dein Dashboard.", "One bot. Your dashboard.")}
          </span>
        </div>
        <span className={styles.connectedTag}>
          <Check size={13} />
          {copy("Alles verbunden", "All connected")}
        </span>
      </div>
      <p aria-live="polite">
        {unified
          ? copy(
              "Ein Login. Ein Team. Alles an einem Ort.",
              "One login. One team. Everything in one place.",
            )
          : copy(
              "Viele Tools. Viele Tabs. Viel Hin und Her.",
              "Many tools. Many tabs. Lots of switching.",
            )}
      </p>
    </div>
  );
}

function AnimatedStat({
  value,
  label,
  language,
  visible,
}: {
  value: number | undefined;
  label: string;
  language: string;
  visible: boolean;
}) {
  const digits = useRef<HTMLSpanElement>(null);
  const played = useRef(false);
  const valid =
    typeof value === "number" && Number.isFinite(value) && value >= 0;
  const finalText = valid
    ? value.toLocaleString(language === "en" ? "en-US" : "de-DE")
    : "—";
  useEffect(() => {
    const element = digits.current;
    if (
      !element ||
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      !visible
    )
      return;
    const format = new Intl.NumberFormat(language === "en" ? "en-US" : "de-DE");
    const media = window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    let frame = 0;
    const finish = () => {
      cancelAnimationFrame(frame);
      played.current = true;
      element.textContent = format.format(value);
      element.dataset.counting = "false";
    };
    if (played.current || media.matches || document.hidden || value === 0) {
      finish();
      return;
    }
    const start = performance.now();
    element.textContent = "0";
    element.dataset.counting = "true";
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 650);
      element.textContent = format.format(
        Math.round(value * (1 - (1 - progress) ** 3)),
      );
      if (progress < 1) frame = requestAnimationFrame(tick);
      else finish();
    };
    const visibility = () => {
      if (document.hidden) finish();
    };
    frame = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", visibility);
    media.addEventListener("change", finish);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
      media.removeEventListener("change", finish);
    };
  }, [value, language, visible]);
  return (
    <div>
      <strong aria-label={finalText}>
        <span ref={digits} aria-hidden="true">
          {valid ? "0" : "—"}
        </span>
      </strong>
      <span>{label}</span>
    </div>
  );
}

export function LiveNumbers({
  copy,
  language,
  className = styles.stats,
}: {
  copy: Copy;
  language: string;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [numbers, setNumbers] = useState<Numbers | null>(null);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        fetch("/api/bot/bot/numbers", {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000),
          ]),
        })
          .then((response) => {
            if (!response.ok) throw new Error("unavailable");
            return response.json();
          })
          .then((data) => {
            if (!controller.signal.aborted) setNumbers(data);
          })
          .catch(() => {
            if (!controller.signal.aborted) setFailed(true);
          });
      },
      { rootMargin: "240px" },
    );
    observer.observe(element);
    const appearance = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setVisible(true);
        appearance.disconnect();
      },
      { threshold: 0.35 },
    );
    appearance.observe(element);
    return () => {
      controller.abort();
      observer.disconnect();
      appearance.disconnect();
    };
  }, []);
  return (
    <div className={className} ref={root}>
      {(
        [
          ["guilds", numbers?.guilds, copy("Communities", "Communities")],
          ["users", numbers?.users, copy("Mitglieder", "Members")],
          ["modules", numbers?.modules, copy("Module", "Modules")],
          ["commands", numbers?.commands, copy("Befehle", "Commands")],
        ] as const
      ).map(([key, value, label]) => (
        <AnimatedStat
          key={key}
          value={value}
          label={label}
          language={language}
          visible={visible}
        />
      ))}
      <p>
        {failed
          ? copy(
              "Live-Zahlen gerade nicht verfügbar. Mehr zum Systemstatus",
              "Live numbers are currently unavailable. View system status",
            )
          : copy(
              "Live-Zahlen unserer Community.",
              "Live numbers from our community.",
            )}
        <Link href="/status">
          {copy("Status ansehen", "View status")}
          <ArrowRight size={12} />
        </Link>
      </p>
    </div>
  );
}

function DashboardLinkLabel({ copy, guest }: { copy: Copy; guest: boolean }) {
  const { pending } = useLinkStatus();
  return <>
    <span aria-live="polite">{pending
      ? guest ? copy("Anmeldung öffnen …", "Opening sign-in…") : copy("Server werden geladen …", "Loading servers…")
      : copy("Dashboard öffnen", "Open dashboard")}</span>
    <LayoutDashboard aria-hidden size={16} />
  </>;
}

export function NewHomepage() {
  const { data: session, status } = useSession();
  const guest = status === "unauthenticated";
  const destination = guest ? loginUrl("/dashboard/guilds") : "/dashboard/guilds";
  const canPrefetch = guest || Boolean(session?.user?.id && session.hasDiscordToken && !session.revoked && !session.securityUnavailable);
  const { language } = useLanguage();
  const copy: Copy = (de, en) => (language === "en" ? en : de);
  const root = useRef<HTMLElement>(null);
  const statement = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const media = window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.visible = "true";
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 },
    );
    element
      .querySelectorAll("[data-reveal]")
      .forEach((target) => observer.observe(target));
    element.dataset.enhanced = "true";
    let frame = 0;
    const update = () => {
      frame = 0;
      const text = statement.current;
      if (!text || document.hidden) return;
      const rect = text.getBoundingClientRect();
      const progress = media.matches
        ? 1.5
        : Math.max(
            0,
            Math.min(
              1.5,
              (window.innerHeight * 0.85 - rect.top) /
                (rect.height + window.innerHeight * 0.3),
            ),
          );
      text.style.setProperty("--read-progress", String(progress));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const visibility = () => {
      element.dataset.motion =
        document.hidden || media.matches ? "paused" : "active";
      schedule();
    };
    visibility();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("visibilitychange", visibility);
    media.addEventListener("change", visibility);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      delete element.dataset.enhanced;
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("visibilitychange", visibility);
      media.removeEventListener("change", visibility);
    };
  }, []);

  return (
    <main
      ref={root}
      className={`${styles.home} theme-filter-reset`}
      data-new-homepage
      data-theme-fixed="dark"
      data-no-translate
    >
      <div className={styles.cloudSky} aria-hidden="true">
        <span className={styles.driftingCloud} />
        <span className={styles.driftingCloud} />
        <span className={styles.driftingCloud} />
      </div>
      <section className={styles.hero} aria-labelledby="new-home-title">
        <div className={styles.heroGrid} aria-hidden="true" />
        <div className={styles.heroGlow} aria-hidden="true" />
        <div className={styles.heroContent}>
          <Link href="/docs" className={styles.heroBadge}>
            <span />
            {copy(
              "Für die Community, die du dir vorstellst.",
              "For the community you imagine.",
            )}
            <ArrowRight size={13} />
          </Link>
          <h1 id="new-home-title">
            CloudTIX.
            <br />
            <span>{copy("Dein Discord-Bot.", "Your Discord bot.")}</span>
          </h1>
          <p>
            {copy(
              "Tickets, Moderation, Musik und dein Team. CloudTIX bringt deinen Discord-Server zusammen – mit einem Dashboard, das sich nach dir anfühlt.",
              "Tickets, moderation, music and your team. CloudTIX brings your Discord server together with a dashboard that feels like you.",
            )}
          </p>
          <div className={styles.heroActions}>
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.primary}
            >
              {copy("Zu Discord hinzufügen", "Add to Discord")}
              <ArrowRight size={17} />
            </a>
            <Link href={destination} prefetch={canPrefetch} className={styles.secondary}>
              <DashboardLinkLabel copy={copy} guest={guest} />
            </Link>
          </div>
          <span className={styles.heroFootnote}>
            <Check size={12} />
            {copy("Kostenlos starten", "Start for free")}
            <i />
            {copy("Ohne Programmieren", "No coding needed")}
          </span>
        </div>
        <div className={styles.heroVisual} aria-hidden="true">
          <div className={styles.horizon} />
          <div className={styles.heroOrbit} />
          <div className={styles.heroOrbitSmall} />
          <div className={styles.heroLogo}>
            <img
              src={brandAsset("icon-192.png")}
              alt=""
              width={112}
              height={112}
            />
          </div>
          <div className={`${styles.heroChip} ${styles.chipTickets}`}>
            <Ticket size={16} />
            <span>{copy("Support? Geregelt.", "Support? Sorted.")}</span>
            <Check size={12} />
          </div>
          <div className={`${styles.heroChip} ${styles.chipTeam}`}>
            <Users size={16} />
            <span>
              {copy("Dein Team. Verbunden.", "Your team. Connected.")}
            </span>
            <span className={styles.chipAvatars}>
              <i>M</i>
              <i>J</i>
              <i>+2</i>
            </span>
          </div>
          <div className={`${styles.heroChip} ${styles.chipShield}`}>
            <ShieldCheck size={16} />
            <span>
              {copy("Deine Regeln. Dein Server.", "Your rules. Your server.")}
            </span>
          </div>
          <div className={styles.heroWordmark}>CloudTIX</div>
        </div>
        <a href="#entdecken" className={styles.discover}>
          {copy("SCROLLEN & ENTDECKEN", "SCROLL TO EXPLORE")}
          <ArrowDown size={15} />
        </a>
      </section>

      <div
        className={styles.ticker}
        aria-label={copy(
          "Ein Bot für deine Community",
          "One bot for your community",
        )}
      >
        <div>
          {[0, 1].map((repeat) => (
            <span key={repeat} aria-hidden={repeat === 1}>
              {[
                "Tickets",
                "Moderation",
                "Team",
                "Voice",
                "Cloudy",
                "Community",
              ].map((label) => (
                <span key={label}>
                  <Plus size={17} />
                  {label}
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      <ProductStory copy={copy} />

      <section
        className={styles.statementSection}
        aria-label={copy("Alles zusammen", "All together")}
      >
        <span className={styles.sectionIndex}>
          02 / {copy("DAS GROSSE GANZE", "THE BIG PICTURE")}
        </span>
        <p ref={statement} className={styles.statement}>
          {copy(
            "Tickets. Moderation. Team. Musik. Deine ganze Community. Ein Bot. Ein Dashboard. CloudTIX.",
            "Tickets. Moderation. Team. Music. Your entire community. One bot. One dashboard. CloudTIX.",
          )
            .split(" ")
            .map((word, i) => (
              <span
                key={`${word}-${i}`}
                style={{ "--word-index": i } as CSSProperties}
              >
                {word}{" "}
              </span>
            ))}
        </p>
      </section>

      <section
        id="unterschied"
        className={styles.section}
        aria-labelledby="difference-title"
      >
        <div className={styles.centerHeading} data-reveal>
          <span className={styles.pill}>
            {copy("DER UNTERSCHIED", "THE DIFFERENCE")}
          </span>
          <h2 id="difference-title">
            {copy("Weniger Hin und Her.", "Less back and forth.")}
            <br />
            <span>{copy("Mehr für euch.", "More for you.")}</span>
          </h2>
          <p>
            {copy(
              "Deine Community braucht deine Ideen. Nicht noch mehr Tabs. Bring zusammen, was zusammengehört.",
              "Your community needs your ideas. Not more tabs. Bring together what belongs together.",
            )}
          </p>
        </div>
        <div data-reveal>
          <Comparison copy={copy} />
        </div>
        <div className={styles.benefits}>
          {[
            {
              icon: Zap,
              title: copy("Ein Login.", "One login."),
              text: copy(
                "Deine Module direkt im Web-Dashboard. Vom ersten Ticket bis zur nächsten Schicht.",
                "Your modules in one web dashboard. From the first ticket to the next shift.",
              ),
            },
            {
              icon: Users,
              title: copy("Ein Team.", "One team."),
              text: copy(
                "Dashboard-Zugänge gezielt freigeben und gemeinsam den Überblick behalten.",
                "Grant dashboard access and keep track of things together.",
              ),
            },
            {
              icon: Check,
              title: copy("Ein Look.", "One look."),
              text: copy(
                "Eigene Panels, klare Nachrichten und ein vertrautes Gefühl. In Discord und im Dashboard.",
                "Custom panels, clear messages and a familiar feel. In Discord and in the dashboard.",
              ),
            },
          ].map((item) => (
            <article key={item.title} data-reveal>
              <item.icon size={22} />
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
        <LiveNumbers copy={copy} language={language} />
      </section>

      <section
        id="features"
        className={styles.section}
        aria-labelledby="features-title"
      >
        <div className={styles.splitHeading} data-reveal>
          <div>
            <span className={styles.sectionIndex}>
              03 / {copy("DEINE MÖGLICHKEITEN", "YOUR POSSIBILITIES")}
            </span>
            <h2 id="features-title">
              {copy("Klein anfangen.", "Start small.")}
              <br />
              <span>{copy("Groß werden.", "Grow together.")}</span>
            </h2>
          </div>
          <p>
            {copy(
              "Schalte ein, was du brauchst. Lass aus, was du nicht brauchst. CloudTIX passt zu deinem Server – nicht andersherum.",
              "Turn on what you need. Leave off what you don't. CloudTIX fits your server, not the other way around.",
            )}
            {" "}<Link href={localizedPublicPath("/features", language)} className="underline underline-offset-4">{copy("Alle Funktionen und Einrichtung", "All features and setup guides")}</Link>
          </p>
        </div>
        <div className={styles.featureGrid}>
          {FEATURES.map((feature, i) => (
            <Link
              key={feature.tag[0]}
              href={localizedPublicPath(feature.href, language)}
              className={styles.feature}
              data-wide={feature.wide}
              data-reveal
            >
              <span className={styles.featureTag}>
                <feature.icon size={16} />
                {copy(feature.tag[0], feature.tag[1])}
              </span>
              <h3>{copy(feature.title[0], feature.title[1])}</h3>
              <p>{copy(feature.text[0], feature.text[1])}</p>
              <span className={styles.featureLink}>
                {copy("Entdecken", "Explore")}
                <ArrowRight size={15} />
              </span>
              <div className={styles.featureArt} aria-hidden="true">
                {i === 0 ? (
                  <>
                    <div className={styles.artTicket}>
                      <Ticket size={18} />
                      <span>support-0042</span>
                      <CheckCheck size={15} />
                    </div>
                    <div className={styles.artTicket}>
                      <MessageSquare size={18} />
                      <span>
                        {copy("Wir helfen dir.", "We're here to help.")}
                      </span>
                    </div>
                  </>
                ) : i === 1 ? (
                  <div className={styles.artShield}>
                    <ShieldCheck size={85} strokeWidth={0.8} />
                    <span>
                      <Check size={13} />
                      {copy("Deine Regeln", "Your rules")}
                    </span>
                  </div>
                ) : i === 2 ? (
                  <div className={styles.waveform}>
                    {Array.from({ length: 24 }, (_, n) => (
                      <i
                        key={n}
                        style={
                          {
                            "--height": `${[20, 35, 55, 30, 80, 95, 55, 70, 40, 25, 60, 90][n % 12]}%`,
                            animationDelay: `${n * -90}ms`,
                          } as CSSProperties
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <div className={styles.artCommand}>
                    <span>/</span>
                    <span>{copy("deine-idee", "your-idea")}</span>
                    <Command size={23} />
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section
        id="cloudy"
        className={`${styles.section} ${styles.cloudySection}`}
        aria-labelledby="cloudy-title"
      >
        <div className={styles.cloudyArtwork} data-reveal>
          <div className={styles.cloudyRings} />
          <HomepageCloudy id="companion" className={styles.cloudyCharacter} />
          <span className={styles.cloudyBubble}>
            {copy("Hey! Ich bin Cloudy.", "Hey! I'm Cloudy.")}
            <Sparkles size={13} />
          </span>
          <span className={styles.cloudyCaption}>
            {copy("Tipp mich an.", "Give me a tap.")}
            <ArrowRight size={14} />
          </span>
        </div>
        <div data-reveal>
          <span className={styles.sectionIndex}>
            04 / {copy("DEIN KLEINER BEGLEITER", "YOUR LITTLE COMPANION")}
          </span>
          <h2 id="cloudy-title">
            {copy("Ein bisschen Wolke.", "A little cloud.")}
            <br />
            <span>{copy("Ziemlich viel Hilfe.", "A lot of help.")}</span>
          </h2>
          <p>
            {copy(
              "Cloudy ist da, wenn du eine Orientierung brauchst. Mit Seitenhilfe, Chat und einem Look, der zu dir passt. Sogar das Bewegungstempo bestimmst du.",
              "Cloudy is there when you need a little guidance. With page help, chat and a look that's yours. You can even choose how fast Cloudy moves.",
            )}
          </p>
          <Link href="/docs#cloudy" className={styles.textLink}>
            {copy("Cloudy kennenlernen", "Meet Cloudy")}
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <section
        id="setup"
        className={styles.setupSection}
        aria-labelledby="setup-title"
      >
        <div className={styles.section}>
          <div className={styles.centerHeading} data-reveal>
            <span className={styles.pill}>
              {copy("DEIN NÄCHSTER SCHRITT", "YOUR NEXT STEP")}
            </span>
            <h2 id="setup-title">
              {copy("Klingt nach deinem Server?", "Sounds like your server?")}
            </h2>
            <p>{copy("Dann lass uns loslegen.", "Then let's get started.")}</p>
          </div>
          <div className={styles.setupSteps}>
            {[
              {
                title: copy("CloudTIX einladen", "Invite CloudTIX"),
                text: copy(
                  "Wähle deinen Discord-Server und füge den Bot hinzu.",
                  "Choose your Discord server and add the bot.",
                ),
                href: INVITE_URL,
                icon: Plus,
              },
              {
                title: copy("Dashboard öffnen", "Open the dashboard"),
                text: copy(
                  "Mit Discord anmelden. Deinen Server auswählen.",
                  "Sign in with Discord. Choose your server.",
                ),
                href: destination,
                icon: LayoutDashboard,
              },
              {
                title: copy("Deins draus machen", "Make it yours"),
                text: copy(
                  "Module einrichten. Dein Team einladen. Fertig.",
                  "Set up modules. Invite your team. You're ready.",
                ),
                href: "/docs",
                icon: Settings2,
              },
            ].map((step, i) => (
              <a
                href={step.href}
                key={step.title}
                className={styles.setupStep}
                data-reveal
                {...(step.href.startsWith("http")
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                <span>0{i + 1}</span>
                <step.icon size={23} />
                <h3>{step.title}</h3>
                <p>{step.text}</p>
                <ArrowRight size={17} />
              </a>
            ))}
          </div>
          <Link id="premium" href="/premium" className={styles.premiumLink}>
            <Sparkles size={17} />
            <span>
              {copy("Du willst noch mehr?", "Want a little more?")}{" "}
              <strong>{copy("Entdecke Premium.", "Explore Premium.")}</strong>
            </span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <section
        id="faq"
        className={`${styles.section} ${styles.faqSection}`}
        aria-labelledby="faq-title"
      >
        <div data-reveal>
          <span className={styles.sectionIndex}>
            05 / {copy("GUT ZU WISSEN", "GOOD TO KNOW")}
          </span>
          <h2 id="faq-title">{copy("Noch Fragen?", "Any questions?")}</h2>
          <p>{copy("Hier kommen die Antworten.", "Here are some answers.")}</p>
          <a
            href={SUPPORT_INVITE}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.textLink}
          >
            {copy("Frag unser Team", "Ask our team")}
            <ArrowRight size={16} />
          </a>
        </div>
        <div className={styles.faqList}>
          {FAQ.map(([de, en, answerDe, answerEn]) => (
            <details key={de}>
              <summary>
                {copy(de, en)}
                <Plus size={18} />
              </summary>
              <p>{copy(answerDe, answerEn)}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={styles.finalCta} aria-labelledby="final-title">
        <div className={styles.finalGlow} aria-hidden="true" />
        <Cloud size={42} strokeWidth={1} />
        <h2 id="final-title">
          {copy("Deine Community.", "Your community.")}
          <br />
          <span>{copy("Dein nächstes Kapitel.", "Your next chapter.")}</span>
        </h2>
        <a
          href={INVITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.primary}
        >
          {copy("Mit CloudTIX starten", "Get started with CloudTIX")}
          <ArrowRight size={17} />
        </a>
        <Link href="/docs" className={styles.oldHomeLink}>
          {copy("Mehr über CloudTIX", "More about CloudTIX")}
          <ChevronRight size={12} />
        </Link>
        <div className={styles.finalWordmark} aria-hidden="true">
          CloudTIX
        </div>
      </section>
    </main>
  );
}

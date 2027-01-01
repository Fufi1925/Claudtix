"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";
import { TeamCloudy } from "@/components/team/team-cloudy";
import { readPublicHoneypot, useReducedMotion, type PublicHoneypot } from "@/lib/honeypot";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { HoneypotChart } from "./honeypot-chart";
import styles from "./honeypot-stats.module.css";

type Copy = (de: string, en: string) => string;
const REFRESH_MS = 30_000;

/** Runs from the last shown number to the new one, so an update is visible as one. */
function Counter({ value, locale, still }: { value: number; locale: string; still: boolean }) {
  const [shown, setShown] = useState(still ? value : 0);
  const from = useRef(shown);
  useEffect(() => {
    if (still || document.hidden) { from.current = value; setShown(value); return; }
    const start = performance.now(), first = from.current, length = Math.min(1400, 500 + Math.abs(value - first) * 20);
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, (now - start) / length);
      from.current = Math.round(first + (value - first) * (1 - (1 - part) ** 4));
      setShown(from.current);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, still]);
  // Screen readers get the result once, not every step.
  return <><span className={styles.counter} aria-hidden="true">{shown.toLocaleString(locale)}</span><span className={styles.hidden}>{value.toLocaleString(locale)}</span></>;
}

function Fact({ value, children }: { value: ReactNode; children: ReactNode }) {
  return <li data-public-reveal><strong>{value}</strong><p>{children}</p></li>;
}

export function HoneypotStats() {
  const { language } = useLanguage();
  const t: Copy = useCallback((de, en) => language === "de" ? de : en, [language]);
  const locale = language === "de" ? "de-DE" : "en-GB";
  const still = useReducedMotion();
  const [data, setData] = useState<PublicHoneypot | null>(null);
  const [failed, setFailed] = useState(false);
  const [beat, setBeat] = useState(0);
  const [tapped, setTapped] = useState(0);
  const total = useRef<number | null>(null), running = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (running.current) return;
    running.current = true;
    try {
      const response = await fetch("/api/honeypot-stats", { cache: "no-store", signal });
      if (!response.ok) throw new Error("Unavailable");
      const next = readPublicHoneypot(await response.json());
      if (signal?.aborted) return;
      if (total.current !== null && next.total > total.current) setBeat((value) => value + 1);
      total.current = next.total;
      setData(next); setFailed(false);
    } catch { if (!signal?.aborted) setFailed(true); } finally { running.current = false; }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    const timer = window.setInterval(() => { if (!document.hidden) void load(controller.signal); }, REFRESH_MS);
    return () => { controller.abort(); running.current = false; window.clearInterval(timer); };
  }, [load]);

  const day = (value: string) => new Date(value).toLocaleDateString(locale, { dateStyle: "long" });
  const number = (value: number) => <Counter value={value} locale={locale} still={still} />;
  const calm = data && data.week === 0;
  const lines = data ? [
    beat ? t("Gerade ist wieder jemand hineingetappt.", "Someone just fell for it again.") : calm ? t("Diese Woche war es ruhig.", "It was quiet this week.") : t("Ich zähle mit, seit die Falle steht.", "I have been counting since the trap was set."),
    t("Ich lese mit, schreibe aber keine Namen auf.", "I watch, but I write down no names."),
    t("Die meisten lesen die Warnung. Spam-Bots nicht.", "Most people read the warning. Spam bots do not."),
  ] : [failed ? t("Ich komme gerade nicht an die Zahlen.", "I cannot get to the numbers right now.") : t("Moment, ich hole die Zahlen.", "One moment, I am fetching the numbers.")];

  return <main data-no-translate data-page-layout="honeypot" className={styles.page}>
    <section className={styles.hero}>
      <div className={styles.sky} aria-hidden="true" />
      <div className={styles.far} aria-hidden="true"><i /></div>
      <div className={styles.text}>
        {data ? <h1 aria-live="off">{data.total === 1 ? <>{t("Einmal hat die Falle zugeschnappt.", "The trap has snapped shut once.")}</>
          : language === "de" ? <>{number(data.total)} Mal hat die Falle zugeschnappt.</> : <>The trap has snapped shut {number(data.total)} times.</>}</h1>
          : <h1>{failed ? t("Die Zahlen machen Pause.", "The numbers are taking a break.") : t("Wie oft schnappt die Falle zu?", "How often does the trap snap shut?")}</h1>}
        <p className={styles.lead}>{t("Ein Honeypot ist ein Discord-Kanal, in den niemand schreiben soll. Wer es trotzdem tut, wird automatisch gestoppt. Hier stehen die Zahlen aller Server zusammen.", "A honeypot is a Discord channel nobody should write in. Whoever does is stopped automatically. These are the numbers of all servers together.")}</p>
        {failed && <div className={styles.notice} role="status"><p>{data ? t("Die Aktualisierung klappt gerade nicht. Du siehst den letzten Stand.", "Updating does not work right now. You see the last known numbers.") : t("Die Falle auf den Servern arbeitet weiter.", "The traps on the servers keep working.")}</p>
          <button type="button" onClick={() => void load()}><RefreshCw size={18} aria-hidden="true" />{t("Erneut versuchen", "Try again")}</button></div>}
      </div>
      <TeamCloudy duty="beekeeper" className={styles.cloudy} greet={Boolean(data)} beat={beat} gesture="cheer" still={still} bubble="left"
        action={data ? "idle" : failed ? "sad" : "curious"} happy={Boolean(data)} label={t("Cloudy antippen", "Tap Cloudy")}
        line={lines[tapped % lines.length]} onTap={() => setTapped((value) => value + 1)} />
      <div className={styles.near} aria-hidden="true"><i /></div>
    </section>

    <div className={styles.body} aria-busy={!data && !failed}>
      {data ? <>
        <ul className={styles.facts}>
          <Fact value={number(data.week)}>{data.week === 1 ? t("Maßnahme in den letzten 7 Tagen", "action in the last 7 days") : t("Maßnahmen in den letzten 7 Tagen", "actions in the last 7 days")}</Fact>
          <Fact value={number(data.weekServers)}>{data.weekServers === 1 ? t("Server, auf dem die Falle in 7 Tagen ausgelöst hat", "server where the trap went off within 7 days") : t("Server, auf denen die Falle in 7 Tagen ausgelöst hat", "servers where the trap went off within 7 days")}</Fact>
          {data.active !== null && <Fact value={number(data.active)}>{t(`von ${data.servers.toLocaleString(locale)} Servern haben einen Honeypot aktiv`, `of ${data.servers.toLocaleString(locale)} servers have an active honeypot`)}
            {data.servers > 0 && <span className={styles.meter} aria-hidden="true"><i style={{ width: `${Math.min(100, data.active / data.servers * 100)}%` }} /></span>}</Fact>}
          {data.detections !== null && data.messages !== null && data.detailsSince && <Fact value={number(data.detections)}>{t(`erkannte Verstöße mit ${data.messages.toLocaleString(locale)} Nachrichten, gezählt seit ${day(data.detailsSince)}`, `detected violations with ${data.messages.toLocaleString(locale)} messages, counted since ${day(data.detailsSince)}`)}</Fact>}
        </ul>
        {data.history.length > 0 && <HoneypotChart data={data} locale={locale} t={t} />}
      </> : !failed && <div className={styles.loading} role="status"><span className={styles.hidden}>{t("Statistik wird geladen", "Loading statistics")}</span>{[0, 1, 2].map((item) => <i key={item} />)}<b /></div>}

      <section className={styles.method} aria-labelledby="honeypot-method">
        <h2 id="honeypot-method" data-public-reveal>{t("So zählen wir", "How we count")}</h2>
        <dl>
          <div data-public-reveal><dt>{t("Verstoß", "Violation")}</dt><dd>{t("Ein nicht ausgenommenes Konto schreibt im Köderkanal. Das ist ein Hinweis auf Spam, aber kein Beweis für einen Angriff. Mehrere Nachrichten kurz hintereinander zählen einmal.", "An account that is not exempt writes in the bait channel. That hints at spam but does not prove an attack. Several messages in a row count once.")}</dd></div>
          <div data-public-reveal><dt>{t("Maßnahme", "Action")}</dt><dd>{t("CloudTIX hat das Konto wirklich gestoppt, zum Beispiel mit einem Softban. Versuche, die Discord abgelehnt hat, zählen nicht.", "CloudTIX really stopped the account, for example with a softban. Attempts Discord refused do not count.")}</dd></div>
          <div data-public-reveal><dt>{t("Datenschutz", "Privacy")}</dt><dd>{t("Diese Seite kennt nur Summen. Sie zeigt keine Server, keine Konten und keine Nachrichten.", "This page only knows totals. It shows no servers, no accounts and no messages.")}</dd></div>
          {data && <div data-public-reveal><dt>{t("Zeitraum", "Period")}</dt><dd>{t(`Die Tageswerte beginnen am ${day(data.since)}, Tage wechseln um Mitternacht UTC. Die Gesamtzahl enthält auch ältere Maßnahmen.`, `Daily values start on ${day(data.since)}, days change at midnight UTC. The total also contains older actions.`)}{" "}{t("Stand", "As of")}: {new Date(data.updated).toLocaleTimeString(locale, { timeStyle: "short" })}</dd></div>}
        </dl>
      </section>

      <section className={styles.end} data-public-reveal>
        <h2>{t("Stell deine eigene Falle auf", "Set your own trap")}</h2>
        <p>{t("Kostenlos, ein Klick im Dashboard.", "Free, one click in the dashboard.")}</p>
        <div><Link className={styles.primary} href="/dashboard/guilds">{t("Server auswählen", "Choose a server")}<ArrowRight size={19} aria-hidden="true" /></Link>
          <Link className={styles.plain} href="/docs">{t("Anleitung lesen", "Read the guide")}</Link></div>
      </section>
    </div>
  </main>;
}

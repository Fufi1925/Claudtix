"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, Search } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { localizedPublicPath } from "@/lib/public-seo";
import s from "./glass.module.css";

function useBotData<T>(path: string, parse: (data: Record<string, unknown>) => T) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(path, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) })
      .then(response => {
        if (!response.ok) throw new Error("Bot unavailable");
        return response.json();
      })
      .then(parse)
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [path, parse, attempt]);

  return { data, failed, retry: () => { setFailed(false); setAttempt(n => n + 1); } };
}

function readNumbers({ guilds, modules, commands }: Record<string, unknown>) {
  return [guilds, modules, commands].map(value => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error("Missing count");
    return value;
  });
}

export function BotNumbers() {
  const { language } = useLanguage();
  const de = language === "de";
  const { data } = useBotData("/api/bot/bot/numbers", readNumbers);
  if (!data) return null;
  const labels = de ? ["Discord-Server", "Module", "Befehle"] : ["Discord servers", "Modules", "Commands"];
  return (
    <dl className={s.numbers} aria-label={de ? "Zahlen von CloudTIX" : "CloudTIX statistics"}>
      {data.map((value, i) => <div key={labels[i]}>
        <dt>{labels[i]}</dt><dd>{value.toLocaleString(de ? "de-DE" : "en-US")}</dd>
      </div>)}
    </dl>
  );
}

// Only show commands returned by the bot. Labels explain the command in both website languages.
const shortcuts = [
  ["help", "Hilfe nach Kategorien öffnen", "Browse help by category"],
  ["serverinfo", "Infos zum Server anzeigen", "View server information"],
  ["ping", "Antwortzeit prüfen", "Check response time"],
  ["rank", "Eigenen Rang nachsehen", "Check your rank"],
  ["leaderboard", "Bestenliste öffnen", "Open the leaderboard"],
  ["queue", "Musikwarteschlange ansehen", "See the music queue"],
  ["afk", "Abwesenheit melden", "Set your away status"],
  ["uptime", "Laufzeit des Bots anzeigen", "Check bot uptime"],
] as const;

function readCommands({ prefix, commands }: Record<string, unknown>) {
  if (!Array.isArray(commands) || typeof prefix !== "string" || !prefix) throw new Error("Missing commands");
  const names = new Set(commands.filter(c => c && c.category !== "Slash").map(c => c.name));
  return shortcuts.filter(([name]) => names.has(name)).map(([name, de, en]) => ({ command: prefix + name, de, en }));
}

export function CommandFinder() {
  const { language } = useLanguage();
  const de = language === "de";
  const { data, failed, retry } = useBotData("/api/bot/commands", readCommands);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const results = data?.filter(item => (item.command + " " + item[language]).toLowerCase().includes(query.trim().toLowerCase()));
  const shown = expanded || query.trim() ? results : results?.slice(0, 4);
  const search = de ? "Auswahl durchsuchen" : "Search selection";

  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setNotice(command);
    } catch {
      setNotice("error");
    }
  }

  return (
    <section className={s.story} id="commands" aria-labelledby="commands-title">
      <div>
        <p className={s.kicker}>{de ? "Befehle" : "Commands"}</p>
        <h2 id="commands-title">{de ? "Befehle finden und kopieren" : "Find and copy commands"}</h2>
        <p className={s.description}>{de
          ? "Suche nach Name oder Funktion. Nutzt dein Server ein eigenes Präfix? Passe es nach dem Kopieren im Chat an."
          : "Search by name or purpose. If your server uses a custom prefix, change it after pasting into chat."}</p>
        <Link className={s.support} href={localizedPublicPath("/commands", language)}>
          {de ? "Alle Befehle ansehen" : "Browse all commands"} <ArrowRight size={18} aria-hidden />
        </Link>
      </div>
      <div className={s.finder}>
        {failed ? <><p role="status">{de ? "Das Verzeichnis ist gerade nicht erreichbar." : "The directory is unavailable."}</p>
          <button onClick={retry} className={s.support}>{de ? "Erneut versuchen" : "Try again"}</button></>
          : !results ? <p role="status">{de ? "Befehle werden geladen …" : "Loading commands…"}</p> : <>
            <label className={s.search}><Search size={20} aria-hidden />
              <input type="search" aria-label={search} placeholder={search} value={query}
                onChange={event => { setQuery(event.target.value); setNotice(""); }} />
            </label>
            <ul>
              {shown?.map(item => (
                <li key={item.command}>
                  <span><code>{item.command}</code>{item[language]}</span>
                  <button type="button" onClick={() => copy(item.command)}
                    aria-label={de ? item.command + " kopieren" : "Copy " + item.command}>
                    {notice === item.command ? <Check size={19} aria-hidden /> : <Copy size={18} aria-hidden />}
                  </button>
                </li>
              ))}
            </ul>
            {results.length > 4 && !query.trim() && (
              <button className={s.expand} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? (de ? "Weniger anzeigen" : "Show fewer") : (de ? "Mehr anzeigen" : "Show more")}
              </button>
            )}
            <p className={s.notice} role="status">
              {!results.length ? (de ? "Kein Treffer in dieser Auswahl." : "No match in this selection.")
                : notice === "error" ? (de ? "Kopieren nicht möglich. Markiere den Befehl von Hand." : "Couldn’t copy. Select the command manually.")
                : notice ? (de ? notice + " kopiert" : "Copied " + notice) : ""}
            </p>
          </>}
      </div>
    </section>
  );
}

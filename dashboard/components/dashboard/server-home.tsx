"use client";

import { Plus, ShieldCheck, Users } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useDayPhase, type DayPhase } from "@/lib/day-phase";

/** Real sky photographs by Poly Haven, CC0. Sources: docs/dashboard/design.md */
const PHASES: Record<DayPhase, { greeting: readonly [string, string]; cloudy: readonly [string, string] }> = {
  morning: { greeting: ["Guten Morgen", "Good morning"], cloudy: ["Bereit für den Tag?", "Ready for the day?"] },
  day: { greeting: ["Guten Tag", "Good afternoon"], cloudy: ["Schön, dich zu sehen!", "Good to see you!"] },
  evening: { greeting: ["Guten Abend", "Good evening"], cloudy: ["Schön, dass du da bist!", "Glad you’re here!"] },
  night: { greeting: ["Noch wach", "Still awake"], cloudy: ["Zzz …", "Zzz …"] },
};

export function ServerHomeHeader({ inviteUrl, name = "", connected = 0 }: {
  inviteUrl: string;
  name?: string;
  connected?: number;
}) {
  const de = useLanguage().language === "de";
  const phase = useDayPhase();
  const pick = (pair: readonly [string, string]) => pair[de ? 0 : 1];
  const greeting = phase ? pick(PHASES[phase].greeting) : de ? "Willkommen" : "Welcome";
  return (
    <section className="sh-hero" data-phase={phase || undefined} data-theme-fixed aria-labelledby="dashboard-tab-title" data-no-translate>
      {phase && (
        // eslint-disable-next-line @next/next/no-img-element -- decorative, one fixed size
        <img key={phase} className="sh-photo" src={`/images/dashboard-sky/${phase}.webp`} alt="" width={2256} height={640} fetchPriority="high" />
      )}
      <h1 id="dashboard-tab-title">{greeting}{name && <>, <span dir="auto">{name}</span></>}{phase === "night" && "?"}</h1>
      <p>{connected > 1
        ? (de ? `CloudTIX ist auf ${connected} deiner Server dabei.` : `CloudTIX is on ${connected} of your servers.`)
        : (de ? "Wähle einen Server aus, um ihn zu verwalten." : "Choose a server to manage its settings.")}</p>
      <a href={inviteUrl} target="_blank" rel="noopener noreferrer">
        <Plus size={18} aria-hidden="true" />{de ? "CloudTIX hinzufügen" : "Add CloudTIX"}
      </a>
      {/* Cloudy lands here. The scene marks the seat while he is on it. */}
      <div className="sh-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true">
        {phase && <span className="sh-say">{pick(PHASES[phase].cloudy)}</span>}
      </div>
    </section>
  );
}

export function ServerHomeLoading({ session = false }: { session?: boolean }) {
  const de = useLanguage().language === "de";
  return (
    <div className="ct-user-dashboard" data-user-dashboard="true">
      <div className="sh-loading" data-session={session} role="status" data-no-translate>
        <svg width="76" height="76" viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="37" stroke="currentColor" opacity=".14" fill="none" />
          <path pathLength="1" d="M27 54a12 12 0 0 1-2-24 16 16 0 0 1 31 5 10 10 0 0 1-1 19Z"
            stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
        {session ? (de ? "Anmeldung wird geprüft …" : "Checking your sign-in…")
          : (de ? "Server werden geladen …" : "Loading servers…")}
      </div>
    </div>
  );
}

export function EmptyServers({ hasGuilds }: { hasGuilds: boolean }) {
  const de = useLanguage().language === "de";
  const Icon = hasGuilds ? ShieldCheck : Users;
  return (
    <div className="sh-empty" data-no-translate>
      <Icon className="mx-auto" size={28} aria-hidden="true" />
      <h2>{hasGuilds
        ? (de ? "Kein Server zum Verwalten" : "No servers to manage")
        : (de ? "Keine Server gefunden" : "No servers found")}</h2>
      <p>{hasGuilds
        ? (de ? "Du brauchst die Berechtigung „Server verwalten“ oder Administratorrechte." : "You need Manage Server or Administrator permissions.")
        : (de ? "Tritt einem Discord-Server bei oder erstelle einen eigenen." : "Join a Discord server or create your own.")}</p>
    </div>
  );
}

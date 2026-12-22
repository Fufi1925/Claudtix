"use client";

import { Cloud, Plus, ShieldCheck, Users } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export function ServerHomeHeader({ inviteUrl }: { inviteUrl: string }) {
  const de = useLanguage().language === "de";
  return (
    <header className="sh-hero" data-no-translate>
      <svg className="sh-horizon" viewBox="0 0 760 220" fill="none" aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <path key={i} stroke="currentColor" opacity={0.14 + i * 0.015}
            d={`M0 ${177+i*3} C235 ${235-i*6} 290 ${45+i*13} 490 ${143+i*3} S675 ${38+i*5} 800 ${70+i*9}`} />
        ))}
      </svg>
      <div className="sh-sky" aria-hidden="true"><Cloud size={56} strokeWidth={1.6} /></div>
      <h1 id="dashboard-tab-title">{de ? "Deine Server" : "Your servers"}</h1>
      <p>{de ? "Wähle einen Server aus, um ihn zu verwalten." : "Choose a server to manage its settings."}</p>
      <a href={inviteUrl} target="_blank" rel="noopener noreferrer">
        <Plus size={18} aria-hidden="true" />{de ? "CloudTIX hinzufügen" : "Add CloudTIX"}
      </a>
    </header>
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

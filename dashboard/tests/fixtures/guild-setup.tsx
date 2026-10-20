import React from "react";
import { createRoot } from "react-dom/client";
import { GuildSetupBoundary, GuildSetupPanel } from "@/components/dashboard/guild-setup";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageContext";
import { currentSetup, usePathname, useRouter } from "./guild-setup-runtime";

function Body() {
  const { language } = useLanguage();
  const router = useRouter(); const pathname = usePathname();
  return <><nav data-no-translate><button onClick={() => router.push(`/dashboard/guild/${currentSetup().guild_id}/setup`)}>Setup</button><span id="active-language">{language}</span></nav><p id="translated-copy">Einstellungen</p><p data-no-translate id="custom-copy">Unsere eigenen Servertexte</p>{pathname.endsWith("/setup") ? <GuildSetupPanel /> : <h1 data-no-translate>{language === "de" ? "Übersicht" : "Overview"}</h1>}</>;
}
function App() {
  usePathname();
  const user = new URLSearchParams(window.location.search).get("user") || "10";
  return <GuildSetupBoundary initial={currentSetup()} userId={user}><Body /></GuildSetupBoundary>;
}
createRoot(document.getElementById("root")!).render(<LanguageProvider initialLanguage="en"><App /></LanguageProvider>);

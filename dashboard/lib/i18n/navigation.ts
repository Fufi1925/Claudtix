import type { Language } from "./translations";
import { translateWebsiteText } from "./dom-translations";

// Navigation labels need their feature context: voice is not website language,
// and giveaways are competitions rather than promotional gifts.
const labels: Array<[string, string, string]> = [
  ["Case-Menü · Beta", "Case-Menü · Beta", "Case menu · Beta"],
  ["RP-Assistent", "RP-Assistent", "RP assistant"],
  ["Abmeldung", "Abmeldung", "Absence"],
  ["Partnerschaften", "Partnerschaften", "Partnerships"],
  ["Abschied", "Abschied", "Goodbye"],
  ["Abschiedsnachricht", "Abschiedsnachricht", "Goodbye message"],
  ["Farewell", "Abschied", "Goodbye"],
  ["Design", "Design", "Design"],
  ["AutoMod", "AutoMod", "AutoMod"],
  ["Giveaways", "Gewinnspiele", "Giveaways"],
  ["Gewinnspiele", "Gewinnspiele", "Giveaways"],
  ["Join to Create", "Temporäre Sprachkanäle", "Join to Create"],
  ["Sprache", "Sprachkanäle", "Voice"],
  ["Scans", "Sicherheitschecks", "Security checks"],
  ["Zustand", "Systemzustand", "System health"],
  ["Protokoll", "Protokoll", "Audit log"],
  ["Protokoll-Auszug", "Protokoll-Auszug", "Log excerpt"],
  ["Vertraute Bots", "Vertraute Bots", "Trusted bots"],
  ["Server Stats", "Server-Statistiken", "Server statistics"],
  ["Support", "Support", "Support"],
  ["Bot Ban", "Bot-Sperren", "Bot bans"],
];

export function translateNavigationLabel(label: string, language: Language): string {
  const entry = labels.find(([source]) => source === label);
  return entry ? entry[language === "de" ? 1 : 2] : translateWebsiteText(label, language);
}

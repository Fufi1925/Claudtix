/** Translate built-in team descriptions; preserve configured/custom team copy. */
export function publicTeamCopy(value: string, language: string) {
  if (language !== "en") return value;
  const copy: Record<string, string> = {
    "Entwickler & Betrieb": "Development & operations",
    "Entwickler · Template-Bot": "Developer · Template bot",
    "Baut und betreibt den Bot und das Dashboard. Kümmert sich um Updates, Störungen und den Support.": "Builds and runs the bot and dashboard. Handles updates, incidents and support.",
    "Von ihm stammt die ursprüngliche Idee zum Projekt. Entwickelt den Template-Bot mit den fertigen Server-Vorlagen.": "Came up with the original project idea. Develops the template bot with ready-made server templates.",
  };
  return copy[value] || value;
}

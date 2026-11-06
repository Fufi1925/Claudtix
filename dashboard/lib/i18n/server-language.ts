import { cookies, headers } from "next/headers";
import type { Language } from "@/lib/i18n/translations";

export async function websiteLanguage(): Promise<Language> {
  // Middleware removes incoming copies and only forwards a validated public URL language.
  const requested = (await headers()).get("x-cloudtix-public-language");
  if (requested === "de" || requested === "en") return requested;
  return (await cookies()).get("website-language")?.value === "de" ? "de" : "en";
}
export async function websiteLocale(): Promise<string> {
  return (await websiteLanguage()) === "de" ? "de-DE" : "en-GB";
}

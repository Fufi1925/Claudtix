import { normalisiereMarke } from "./brand";

/** Public operator details supplied by the owner, stored directly in source. */
export const IMPRINT = Object.freeze({
  operator: "Laurenz Spicker",
  address: "Berliner Straße 4\n13187 Berlin",
  email: "fufi1925@proton.me",
  responsible: "Laurenz Spicker",
  discordName: "!L",
  discordId: "1303627964734246944",
});

export const OPERATOR = IMPRINT.operator;
export const ADDRESS = IMPRINT.address;
export const EMAIL = IMPRINT.email;
export const RESPONSIBLE = IMPRINT.responsible;
export const DISCORD_CONTACT_NAME = IMPRINT.discordName;
export const DISCORD_CONTACT_URL = `https://discord.com/users/${IMPRINT.discordId}`;
export const PRIVACY_EMAIL = EMAIL;

/** Cosmetic and hosting settings used by the other public legal pages. */
function env(name: string): string | undefined {
  return process.env[name] ?? process.env[`NEXT_PUBLIC_${name}`];
}

function read(value: string | undefined): string {
  const text = (value || "").trim();
  return !text || text === "." || text === "-" ? "" : text;
}

export const BRAND = normalisiereMarke(read(env("BRAND_NAME")));
export const SUPPORT_INVITE = read(env("SUPPORT_INVITE")) || "https://discord.gg/F3TedBAVZT";
export const HOSTER = read(env("HOSTER")) || "Railway Corp.";
export const HOSTER_ADDRESS = read(env("HOSTER_ADDRESS")) ||
  "548 Market St PMB 68956, San Francisco, CA 94104, USA";

export function addressOneLine(): string {
  return ADDRESS.replace(/\n/g, ", ");
}

/** Presence checks for the supplied fields; no assessment of legal sufficiency. */
export function imprintComplete(): boolean {
  return Boolean(OPERATOR && ADDRESS && EMAIL);
}

export function missingFields(): string[] {
  const missing: string[] = [];
  if (!OPERATOR) missing.push("Name des Betreibers");
  if (!ADDRESS) missing.push("Anschrift");
  if (!EMAIL) missing.push("E-Mail-Adresse");
  return missing;
}

/** Date of the shared terms/privacy text; the imprint has no date label. */
export const LEGAL_UPDATED = "21. Oktober 2026";

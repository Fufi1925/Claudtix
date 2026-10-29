import { cookies } from "next/headers";
export async function websiteLocale(): Promise<string> {
  return (await cookies()).get("website-language")?.value === "de" ? "de-DE" : "en-GB";
}

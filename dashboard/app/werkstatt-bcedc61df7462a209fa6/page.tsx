import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LockKeyhole, ArrowRight } from "lucide-react";
import { BYPASS_COOKIE, BYPASS_PATH, BYPASS_MAX_AGE, bypassToken, checkBypassPassword, maintenanceAccessConfigured, maintenanceOn } from "@/lib/maintenance";
import { NO_INDEX } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Wartungszugang", robots: NO_INDEX };

async function unlock(formData: FormData) {
  "use server";
  if (!maintenanceOn()) redirect("/");
  if (!checkBypassPassword(formData.get("password"))) redirect(BYPASS_PATH + "?fehler=1");
  const now = Date.now();
  (await cookies()).set(BYPASS_COOKIE, bypassToken(now), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: BYPASS_MAX_AGE, expires: new Date(now + BYPASS_MAX_AGE * 1000),
  });
  redirect("/");
}

export default async function MaintenanceEntry({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const [params, jar] = await Promise.all([searchParams, cookies()]);
  const de = jar.get("website-language")?.value === "de";
  const t = (german: string, english: string) => de ? german : english;
  const active = maintenanceOn(), configured = maintenanceAccessConfigured();
  return <main data-no-translate className="grid min-h-screen place-items-center px-6 py-16">
    <section className="w-full max-w-md rounded-3xl border border-white/15 bg-gradient-to-br from-zinc-900 to-neutral-950 p-8 sm:p-10">
      <LockKeyhole className="mb-8 h-8 w-8 text-zinc-400" strokeWidth={1.2} aria-hidden="true" />
      <p className="text-[10px] uppercase tracking-[.2em] text-zinc-500">CloudTIX / {t("PRIVATER ZUGANG", "PRIVATE ACCESS")}</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white">{t("Wartungszugang", "Maintenance access")}</h1>
      <p className="mt-5 text-sm leading-7 text-zinc-400">{active ? t("Mit dem Passwort öffnest du die Website für zwei Stunden in diesem Browser. Danach ist erneut ein Passwort nötig — auch für Owner.", "Enter the password to open the website for two hours in this browser. After that, a password is required again — including for owners.") : t("Die Wartung ist derzeit ausgeschaltet.", "Maintenance is currently switched off.")}</p>
      {active && configured && <form action={unlock} className="mt-8">
        <label htmlFor="maintenance-password" className="mb-3 block text-xs text-zinc-300">{t("Passwort", "Password")}</label>
        <input id="maintenance-password" name="password" type="password" required maxLength={256} autoComplete="current-password" className="min-h-12 w-full rounded-xl border border-white/15 bg-black/40 px-4 text-base text-white outline-none focus:border-white/60" aria-describedby={params.fehler ? "maintenance-error" : undefined} aria-invalid={Boolean(params.fehler)} />
        {params.fehler && <p id="maintenance-error" role="alert" className="mt-3 text-sm text-rose-300">{t("Das Passwort ist nicht korrekt.", "The password is incorrect.")}</p>}
        <button type="submit" className="mt-5 flex min-h-12 w-full items-center justify-center gap-4 rounded-xl bg-zinc-100 px-5 text-sm font-semibold text-neutral-950 hover:bg-white">{t("Für 2 Stunden öffnen", "Open for 2 hours")}<ArrowRight size={16} aria-hidden="true" /></button>
      </form>}
      {active && !configured && <p role="status" className="mt-6 text-sm text-zinc-400">{t("Der private Zugang ist derzeit nicht verfügbar.", "Private access is currently unavailable.")}</p>}
      <p className="mt-7 border-t border-white/10 pt-5 text-xs leading-6 text-zinc-500">{t("Der Wartungszugang ersetzt keine Discord-Anmeldung und erteilt keine zusätzlichen Dashboard-Rechte.", "Maintenance access does not replace Discord sign-in or grant any additional dashboard permissions.")}</p>
    </section>
  </main>;
}

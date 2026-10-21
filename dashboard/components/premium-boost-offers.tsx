"use client";

import { Clock3 } from "lucide-react";
import { useWebsiteLocale } from "@/lib/i18n/locale";

/** Public summary; acceptance is recorded in the authenticated dashboard. */
export function PremiumBoostOffers() {
  const de = useWebsiteLocale().startsWith("de");
  return <section data-no-translate data-premium-boost-offers role="status" className="rounded-3xl border border-white/15 bg-white/[0.03] p-5 sm:p-6">
    <h3 className="flex items-center gap-2 text-lg font-bold"><Clock3 size={20} />
      {de ? "Premium durch Server-Boosts" : "Premium through server boosts"}
    </h3>
    <p className="mt-3 text-sm leading-6 text-neutral-400">
      {de ? "1 Server-Boost bringt dir 2 Kalendermonate Premium. 2 Server-Boosts bringen dir 5 Kalendermonate Premium und werden zusätzlich manuell geprüft. Die erforderlichen Boosts müssen mindestens 28 Tage gehalten werden. Premium gehört deinem Konto mit drei Serverplätzen. Die Prämie verlängert sich nicht automatisch."
        : "1 server boost earns 2 calendar months of Premium. 2 server boosts earn 5 calendar months of Premium and also require manual verification. Keep the required boosts for at least 28 days. Premium belongs to your account with three server slots. The reward does not renew automatically."}
    </p>
    <p className="mt-2 text-xs leading-5 text-neutral-500">
      {de ? "Einlösungen sind erst nach Freigabe durch den Betreiber verfügbar. Lies und bestätige zuerst die Bedingungen im Premium-Dashboard. Boost-/Nitro-Kosten und Verlängerungen bei Discord sind unabhängig von dieser Prämie. CloudTIX zieht hier kein Geld ein."
        : "Redemptions open after operator activation. Read and accept the terms in your Premium dashboard first. Discord boost/Nitro costs and renewals are separate from this reward. CloudTIX collects no payment here."}
    </p>
    <a className="mt-4 inline-block rounded-xl border border-white/20 px-4 py-3 text-sm font-bold" href="/dashboard/premium">{de ? "Angebote und Bedingungen öffnen" : "View offers and terms"}</a>
  </section>;
}

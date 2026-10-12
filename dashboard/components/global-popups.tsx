"use client";

import { useCloudy } from "@/components/cloudy/cloudy-provider";
import { useCoins } from "@/components/coins/coins-provider";
import { usePathname } from "next/navigation";
import { CookieHinweis } from "@/components/cookie-hinweis";
import { PremiumHinweis } from "@/components/premium-hinweis";
import { SupportHinweis } from "@/components/support-hinweis";
import { ServerPremiumHinweis } from "@/components/server-premium-hinweis";

/** Keep global dialogs behind the dedicated login-success screen. */
export function GlobalPopups() {
  const pathname = usePathname();
  const { holdPopups } = useCloudy();
  const { open: coinsOpen } = useCoins();
  if (
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/verify/") ||
    pathname.startsWith("/Tickets/Transkript/")
  )
    return null;
  return (
    <>
      <CookieHinweis />
      {!holdPopups && !coinsOpen && (
        <>
          <PremiumHinweis />
          <ServerPremiumHinweis />
          <SupportHinweis />
        </>
      )}
    </>
  );
}

"use client";

import { useCloudy } from "@/components/cloudy/cloudy-provider";
import { usePathname } from "next/navigation";
import { CookieHinweis } from "@/components/cookie-hinweis";
import { PremiumHinweis } from "@/components/premium-hinweis";
import { SupportHinweis } from "@/components/support-hinweis";
import { ServerPremiumHinweis } from "@/components/server-premium-hinweis";

/** Keep global dialogs behind the dedicated login-success screen. */
export function GlobalPopups() {
  const pathname = usePathname();
  const { holdPopups } = useCloudy();
  if (
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/verify/") ||
    pathname.startsWith("/Tickets/Transkript/")
  )
    return null;
  return (
    <>
      <CookieHinweis />
      {!holdPopups && (
        <>
          <PremiumHinweis />
          <ServerPremiumHinweis />
          <SupportHinweis />
        </>
      )}
    </>
  );
}

"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { currentWebsiteLanguage, validLanguage } from "@/lib/i18n/browser-language";
import { api } from "@/lib/api";
import { loginDestination, loginUrl } from "@/lib/auth-navigation";
import { AuthStatusGlyph } from "@/components/auth-status-glyph";
import styles from "./success.module.css";

/** Verify the OAuth session, briefly confirm it, then open a fresh document. */
export default function LoginSuccessPage() {
  const { data: session, status } = useSession();
  const userId = session?.user?.id;
  const verified =
    status === "authenticated" &&
    Boolean(userId && session?.hasDiscordToken && !session?.revoked && !session?.securityUnavailable);

  useEffect(() => {
    if (status === "loading") return;
    if (session?.securityUnavailable) {
      const target = loginDestination(new URLSearchParams(window.location.search).get("next"), "/dashboard/guilds", window.location.origin);
      window.location.replace(`/auth/check?next=${encodeURIComponent(target)}`);
      return;
    }
    if (!verified) {
      window.location.replace(
        loginUrl(window.location.href, window.location.origin),
      );
      return;
    }
    let cancelled = false;
    let redirectTimer: number | undefined;
    let preferenceTimer: number | undefined;
    const confirmedAt = performance.now();
    const requested = new URLSearchParams(window.location.search).get("next");
    const safeRequested = requested
      ? loginDestination(requested, "/dashboard", window.location.origin)
      : null;

    if (userId) void api.recordAccountSession(userId).catch(() => {});
    void (async () => {
      const destination = loginDestination(
        safeRequested && !["/", "/dashboard"].includes(safeRequested)
          ? safeRequested
          : "/dashboard/guilds",
        "/dashboard/guilds",
        window.location.origin,
      );
      if (!safeRequested && userId) {
        const preference: any = await Promise.race([
          api.getAccountPreferences(userId).catch(() => null),
          new Promise((resolve) => {
            preferenceTimer = window.setTimeout(() => resolve(null), 1000);
          }),
        ]);
        if (cancelled) return;
        if (preferenceTimer !== undefined) window.clearTimeout(preferenceTimer);
        if (preference) {
          try {
            // Apply saved appearance on the next document, not halfway through
            // this confirmation. Otherwise the whole screen flashes white.
            const preferredLanguage = validLanguage(preference.language) || currentWebsiteLanguage();
            localStorage.setItem("language", preferredLanguage);
            document.cookie = `website-language=${preferredLanguage}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
            localStorage.setItem(
              "dashboard-theme",
              preference.theme === "light" ? "light" : "dark",
            );
            localStorage.setItem(
              "account-timezone",
              preference.timezone || "Europe/Berlin",
            );
            localStorage.setItem(
              "account-number-format",
              preference.number_format || "de-DE",
            );
            localStorage.setItem(
              "account-date-format",
              preference.date_format || "medium",
            );
            localStorage.setItem(
              "account-start-page",
              preference.start_page || "/dashboard",
            );
          } catch {
            /* Storage restrictions must not prevent signing in. */
          }
        }
      }
      if (cancelled) return;
      redirectTimer = window.setTimeout(
        () => {
          if (!cancelled) window.location.replace(destination);
        },
        Math.max(0, 550 - (performance.now() - confirmedAt)),
      );
    })();
    return () => {
      cancelled = true;
      if (redirectTimer !== undefined) window.clearTimeout(redirectTimer);
      if (preferenceTimer !== undefined) window.clearTimeout(preferenceTimer);
    };
  }, [status, verified, userId, session?.securityUnavailable]);

  return (
    <main className={styles.page} data-no-translate aria-busy={!verified}>
      <AuthStatusGlyph success={verified} />
    </main>
  );
}

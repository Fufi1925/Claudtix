"use client";

import { Check, Loader2 } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./auth-status-glyph.module.css";

/** Success is shown only after the caller has verified its session. */
export function AuthStatusGlyph({
  success = false,
  compact = false,
}: {
  success?: boolean;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  return (
    <span
      className={`${styles.glyph} theme-filter-reset ${success ? styles.success : ""} ${compact ? styles.compact : ""}`}
      role="status"
      aria-live="polite"
    >
      {success ? (
        <Check className={styles.check} aria-hidden="true" />
      ) : (
        <Loader2 className={styles.spinner} aria-hidden="true" />
      )}
      <span className="sr-only">
        {success
          ? language === "en"
            ? "Signed in successfully."
            : "Erfolgreich angemeldet."
          : language === "en"
            ? "Signing in …"
            : "Anmeldung läuft …"}
      </span>
    </span>
  );
}

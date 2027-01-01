"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";

/**
 * Meldet sich nur, wenn der Bot nicht oder nur langsam erreichbar ist. Läuft
 * alles, bleibt der Platz über den Tabs frei.
 */
export function GuildStatusNotice() {
  const en = useWebsiteLocale() === "en-GB";
  const t = (de: string, enText: string) => en ? enText : de;
  const [latency, setLatency] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    const ping = () => api.getBotStatus()
      .then((status) => { if (active) setLatency(typeof status?.latency === "number" ? status.latency : null); })
      .catch(() => { if (active) setLatency(-1); });
    void ping();
    const timer = setInterval(ping, 60_000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  if (latency === undefined || latency === null) return null;
  const offline = latency <= 0 || latency > 5000;
  if (!offline && latency <= 500) return null;
  return (
    <p className="ct-status-notice" role="status" data-no-translate>
      <TriangleAlert size={18} aria-hidden="true" />
      {offline
        ? t("Der Bot ist gerade nicht mit Discord verbunden. Deine gespeicherten Einstellungen bleiben erhalten.", "The bot is not connected to Discord right now. Your saved settings are kept.")
        : t(`Der Bot antwortet langsam (${Math.round(latency)} ms). Befehle können länger dauern.`, `The bot is responding slowly (${Math.round(latency)} ms). Commands may take longer.`)}
    </p>
  );
}

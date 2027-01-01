"use client";

import Link from "next/link";
import { ArrowLeft, FileJson, Settings, Ticket } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";

/** Begrüßung auf dem Himmel. Rechts sitzt der fliegende Cloudy, es gibt keinen zweiten. */
export function OverviewHero({ guildId, guildName, userName, backup, onBackup }: {
  guildId: string; guildName: string; userName?: string | null; backup: boolean; onBackup: (open: boolean) => void;
}) {
  const en = useLanguage().language === "en";
  const t = (de: string, enText: string) => en ? enText : de;
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    setOpen(null);
    api.getTicketPanels(guildId)
      .then((data) => { if (active && Number.isFinite(data?.open_tickets)) setOpen(data.open_tickets); })
      .catch(() => {});
    return () => { active = false; };
  }, [guildId]);
  const root = `/dashboard/guild/${guildId}`;
  // Der Servername bleibt außerhalb der Übersetzung, deshalb mit Platzhalter.
  const sentence = open === 1 ? t("Auf {server} wartet 1 offenes Ticket.", "1 open ticket is waiting on {server}.")
    : open ? t("Auf {server} warten {count} offene Tickets.", "{count} open tickets are waiting on {server}.")
      : t("So läuft es gerade auf {server}.", "Here is how {server} is doing.");
  const line = sentence.replace("{count}", String(open)).replace("{server}", () => guildName);
  const greeting = userName
    ? t("Willkommen zurück, {name}", "Welcome back, {name}").replace("{name}", () => userName)
    : t("Willkommen zurück", "Welcome back");
  return (
    <section className="ct-hero" data-no-translate>
      <div className="ct-hero-copy">
        <h1 id="dashboard-tab-title">
          {backup ? "Export / Import" : greeting}
        </h1>
        <p>{backup ? t("Sichere deine Einstellungen als Datei oder übernimm sie von einem anderen Server.", "Save your settings as a file or bring them over from another server.") : line}</p>
        <div className="ct-hero-actions">
          {backup ? (
            <button type="button" className="ct-hero-button is-quiet" onClick={() => onBackup(false)}><ArrowLeft size={18} aria-hidden="true" />{t("Zurück zur Übersicht", "Back to overview")}</button>
          ) : <>
            <Link href={`${root}/tickets`} className="ct-hero-button"><Ticket size={18} aria-hidden="true" />{t("Tickets öffnen", "Open tickets")}</Link>
            <Link href={`${root}/settings`} className="ct-hero-button is-quiet"><Settings size={18} aria-hidden="true" />{t("Einstellungen", "Settings")}</Link>
            <button type="button" className="ct-hero-button is-quiet" onClick={() => onBackup(true)}><FileJson size={18} aria-hidden="true" />Export / Import</button>
          </>}
        </div>
      </div>
      <span className="ct-hero-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true" />
    </section>
  );
}

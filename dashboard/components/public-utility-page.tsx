"use client";
import Link from "next/link";
import { ArrowUpRight, ShieldAlert, Wrench } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SUPPORT_INVITE } from "@/lib/legal";

export function PublicUtilityPage({ kind, reason }: { kind: "maintenance" | "security"; reason?: string }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const maintenance = kind === "maintenance", Icon = maintenance ? Wrench : ShieldAlert;
  return <main className={"public-utility public-utility-" + kind} data-no-translate data-page-layout={kind}>
    <div className="public-utility-orbit" aria-hidden="true"><Icon size={55} strokeWidth={.8} /></div>
    <section><p className="public-eyebrow">CloudTIX / {maintenance ? t("Wartung", "Maintenance") : t("Sicherheit", "Security")}</p>
      <h1 className="public-title">{maintenance ? t("Ein Moment", "A moment") : t("Diese Anfrage", "This request")}<br /><span>{maintenance ? t("für Neues.", "for what's next.") : t("wurde gestoppt.", "was blocked.")}</span></h1>
      <p className="public-description">{maintenance ? t("Wir arbeiten gerade an Website und Dashboard. Sobald die Wartung abgeschlossen ist, kannst du hier wieder weitermachen. Danke für deine Geduld.", "We are working on the website and dashboard. Once maintenance is complete, you can pick up where you left off. Thanks for your patience.") : t("Unsere Sicherheitsregeln haben diese Anfrage abgelehnt. Falls das unerwartet passiert ist, sende dem Support den Zeitpunkt und die aufgerufene Seite.", "Our security rules rejected this request. If this was unexpected, tell support when it happened and which page you were opening.")}</p>
      {reason && <p className="public-utility-reason">{reason}</p>}
      <div className="docs-jumps"><a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer" className="public-action public-action-primary">{t("Zum Support", "Contact support")}<ArrowUpRight size={15} /></a><Link href={maintenance ? "/status" : "/"} className="public-action">{maintenance ? t("Status ansehen", "View status") : t("Zur Startseite", "Back to home")}</Link></div>
      {maintenance && <p className="public-route-note">{t("Website-Wartung sagt nichts über den aktuellen Zustand des Discord-Bots aus.", "Website maintenance does not indicate the current state of the Discord bot.")}</p>}
    </section>
  </main>;
}

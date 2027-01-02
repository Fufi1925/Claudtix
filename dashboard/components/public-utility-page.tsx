"use client";
import Link from "next/link";
import { ArrowUpRight, ShieldAlert, UserCheck, Wrench } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SUPPORT_INVITE } from "@/lib/legal";

type CreatorResult = "done" | "expired" | "failed" | "declined";

/** What a TikTok creator sees after the sign-in at TikTok. */
function CreatorResultPage({ result, name, t }: { result: CreatorResult; name?: string; t: (de: string, en: string) => string }) {
  const [first, second, text] = {
    done: [t("Geschafft,", "All set,"), t("du bist verbunden.", "you are connected."), t("Neue öffentliche Videos werden ab jetzt auf dem Discord-Server gemeldet, der dich eingeladen hat. CloudTIX liest nur dein öffentliches Profil und deine öffentlichen Videos. Du kannst den Zugriff jederzeit in den TikTok-Einstellungen unter „Apps und Dienste“ beenden.", "New public videos are now announced on the Discord server that invited you. CloudTIX only reads your public profile and public videos. You can end access at any time in the TikTok settings under “Apps and services”.")],
    expired: [t("Dieser Link", "This link"), t("gilt nicht mehr.", "is no longer valid."), t("Er funktioniert einmal und 24 Stunden lang. Bitte den Server um einen neuen Link.", "It works once and for 24 hours. Ask the server for a new link.")],
    failed: [t("Das hat", "That did"), t("nicht geklappt.", "not work."), t("TikTok oder CloudTIX hat nicht geantwortet. Es wurde nichts verbunden. Versuche es später mit einem neuen Link.", "TikTok or CloudTIX did not respond. Nothing was connected. Try again later with a new link.")],
    declined: [t("Nichts wurde", "Nothing was"), t("verbunden.", "connected."), t("Du hast den Zugriff nicht erlaubt. CloudTIX hat keine Daten von dir gespeichert.", "You did not allow access. CloudTIX stored no data about you.")],
  }[result];
  return <main className="public-utility public-utility-security" data-no-translate data-page-layout="security">
    <div className="public-utility-orbit" aria-hidden="true"><UserCheck size={55} strokeWidth={.8} /></div>
    <section><p className="public-eyebrow">CloudTIX / TIKTOK</p>
      <h1 className="public-title">{first}<br /><span>{second}</span></h1>
      {name && result === "done" && <p className="public-utility-reason">{name}</p>}
      <p className="public-description">{text}</p>
      <div className="docs-jumps"><Link href="/" className="public-action public-action-primary">{t("Zur Startseite", "Back to home")}</Link><Link href="/privacy" className="public-action">{t("Datenschutz", "Privacy")}</Link></div>
    </section>
  </main>;
}

export function PublicUtilityPage({ kind, reason, result, name }: { kind: "maintenance" | "security" | "creator"; reason?: string; result?: CreatorResult; name?: string }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  if (kind === "creator") return <CreatorResultPage result={result || "declined"} name={name} t={t} />;
  const maintenance = kind === "maintenance", Icon = maintenance ? Wrench : ShieldAlert;
  return <main className={"public-utility public-utility-" + kind} data-no-translate data-page-layout={kind}>
    <div className="public-utility-orbit" aria-hidden="true"><Icon size={55} strokeWidth={.8} /></div>
    <section><p className="public-eyebrow">CloudTIX / {maintenance ? t("WARTUNG", "MAINTENANCE") : t("SICHERHEIT", "SECURITY")}</p>
      <h1 className="public-title">{maintenance ? t("Ein Moment", "A moment") : t("Diese Anfrage", "This request")}<br /><span>{maintenance ? t("für Neues.", "for what's next.") : t("wurde gestoppt.", "was blocked.")}</span></h1>
      <p className="public-description">{maintenance ? t("Wir arbeiten gerade an Website und Dashboard. Sobald die Wartung abgeschlossen ist, kannst du hier wieder weitermachen. Danke für deine Geduld.", "We are working on the website and dashboard. Once maintenance is complete, you can pick up where you left off. Thanks for your patience.") : t("Unsere Sicherheitsregeln haben diese Anfrage abgelehnt. Falls das unerwartet passiert ist, sende dem Support den Zeitpunkt und die aufgerufene Seite.", "Our security rules rejected this request. If this was unexpected, tell support when it happened and which page you were opening.")}</p>
      {reason && <p className="public-utility-reason">{reason}</p>}
      <div className="docs-jumps"><a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer" className="public-action public-action-primary">{t("Zum Support", "Contact support")}<ArrowUpRight size={15} /></a><Link href={maintenance ? "/status" : "/"} className="public-action">{maintenance ? t("Status ansehen", "View status") : t("Zur Startseite", "Back to home")}</Link></div>
      {maintenance && <p className="public-route-note">{t("Website-Wartung sagt nichts über den aktuellen Zustand des Discord-Bots aus.", "Website maintenance does not indicate the current state of the Discord bot.")}</p>}
    </section>
  </main>;
}

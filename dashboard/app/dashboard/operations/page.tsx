"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";
import { OperationsWorkspace } from "@/components/dashboard/operations-workspace";
import { useLanguage } from "@/lib/i18n/LanguageContext";
function Workspace() {
  const query = useSearchParams();
  const { language } = useLanguage();
  const server = query.get("server") || "";
  const area = query.get("area");
  const t = (de: string, en: string) => language === "de" ? de : en;
  const section = area === "support" || area === "appeals" ? area : "team";
  const [title, description] = {
    team: [t("Teamplanung", "Team planning"), t("Plane deine Schichten und stimme Übergaben ab.", "Plan your shifts and coordinate handovers.")],
    support: [t("Supporttermine", "Support appointments"), t("Wähle ein Fachgebiet und einen passenden Termin.", "Choose a specialty and a time that works for you.")],
    appeals: [t("Einsprüche", "Appeals"), t("Verfolge Moderationsfälle und den Stand deiner Einsprüche.", "Track moderation cases and the status of your appeals.")],
  }[section];

  return <DashboardTabFrame title={title} description={description}>
    {/^[1-9][0-9]{16,19}$/.test(server)
      ? <OperationsWorkspace guildId={server} area={section} standalone />
      : <p role="status">{t("Öffne diesen Bereich über den Link in deinem Discord-Panel.", "Open this area using the link in your Discord panel.")}</p>}
  </DashboardTabFrame>;
}
export default function Page() { return <Suspense><Workspace /></Suspense>; }

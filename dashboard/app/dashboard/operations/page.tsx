"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { OperationsWorkspace } from "@/components/dashboard/operations-workspace";
import { useLanguage } from "@/lib/i18n/LanguageContext";
function Workspace() {
  const query = useSearchParams();
  const { language } = useLanguage();
  const server = query.get("server") || "";
  const area = query.get("area");
  if (!/^[1-9][0-9]{16,19}$/.test(server)) return <p>{language === "de" ? "Öffne diesen Bereich über den Link aus deinem Discord-Panel." : "Open this area using the link in your Discord panel."}</p>;
  return <OperationsWorkspace guildId={server} area={area === "support" ? "support" : area === "appeals" ? "appeals" : "team"} />;
}
export default function Page() { return <Suspense><Workspace /></Suspense>; }

"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { ShiftStatistics } from "@/components/dashboard/shift-statistics";

function PersonalShifts() {
  const query = useSearchParams();
  const { language } = useLanguage();
  const server = query.get("server") || "";
  return <DashboardTabFrame title={language === "de" ? "Meine Schichten" : "My shifts"}
    description={language === "de" ? "Sieh deine Dienstzeiten, Pausen und Wochenberichte ein." : "Review your shifts, breaks and weekly reports."}>
    <ShiftStatistics initialGuildId={/^[1-9][0-9]{16,19}$/.test(server) ? server : ""} />
  </DashboardTabFrame>;
}

export default function Page() {
  return <Suspense><PersonalShifts /></Suspense>;
}

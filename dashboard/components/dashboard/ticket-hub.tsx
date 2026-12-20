"use client";

import { useEffect, useState } from "react";
import { BrainCircuit, Ticket } from "lucide-react";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { DashboardSectionTabs } from "./dashboard-section-tabs";
import { TicketPanels } from "./ticket-panels";
import { TicketAiPanel } from "./ticket-ai-panel";

export function TicketHub({ guildId }: { guildId: string }) {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => locale === "en-GB" ? en : de;
  const [tab, setTab] = useState("panels"), [available, setAvailable] = useState(false);
  useEffect(() => {
    let alive = true;
    api.getTicketAiAvailability(guildId).then(value => { if (alive) setAvailable(value.available); }).catch(() => {});
    const hash = () => setTab(window.location.hash === "#ticket-ai" ? "ai" : "panels");
    hash(); window.addEventListener("hashchange", hash);
    return () => { alive = false; window.removeEventListener("hashchange", hash); };
  }, [guildId]);
  return <div className="space-y-5">
    {available && <DashboardSectionTabs label={t("Ticketbereich", "Ticket workspace")} value={tab}
      onChange={id => {
        setTab(id);
        window.history.replaceState(null, "", window.location.pathname + window.location.search + (id === "ai" ? "#ticket-ai" : ""));
      }}
      items={[
        ["panels", t("Tickets einrichten", "Ticket setup"), Ticket],
        ["ai", t("Ticket-KI", "Ticket AI"), BrainCircuit],
      ]} />}
    {/* Keep editor state when switching between panels and their assistant. */}
    <div hidden={available && tab === "ai"}><TicketPanels guildId={guildId} /></div>
    {available && <div hidden={tab !== "ai"}><TicketAiPanel guildId={guildId} /></div>}
  </div>;
}

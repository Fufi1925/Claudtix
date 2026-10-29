import React from "react";
import { TicketHub } from "@/components/dashboard/ticket-hub";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function TicketsPage(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-7xl mx-auto min-w-0 space-y-5 pb-20 sm:pb-0">
      <TicketHub key={params.guildId} guildId={params.guildId} />
    </div>
  );
}

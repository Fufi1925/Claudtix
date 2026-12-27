"use client";

import { api } from "@/lib/api";
import { SUPPORT_INVITE } from "@/lib/legal";
import { Group, LinkRow, LoadError, Loading, useAccountCopy, useAccountData } from "@/components/account-ui";

export function AccountSupportPanel({ userId }: { userId: string }) {
  const { t, api: text, moment } = useAccountCopy();
  const tickets = useAccountData(() => api.getAccountSupport(userId), userId);
  const live = useAccountData(async () => {
    const response = await fetch("/api/status", { cache: "no-store" });
    const body = await response.json();
    if (!body?.ok) throw new Error("status");
    return body.data;
  }, "status");
  const status: any = live.data;
  const online = status?.state === "online" && status?.main?.bot_ready;
  const [tone, label, detail] = live.loading ? ["quiet", t("Status wird geprüft…", "Checking status…"), ""]
    : !status ? ["quiet", t("Status unbekannt", "Status unknown"), t("Der Statusdienst ist gerade nicht erreichbar.", "The status service can’t be reached right now.")]
      : status.maintenance ? ["warn", t("Geplante Wartung", "Planned maintenance"), text(status.maintenance_note) || t("Einige Funktionen können fehlen.", "Some features may be missing.")]
        : online ? ["good", t("Der Bot läuft", "The bot is running"), text(status.maintenance_note)]
          : ["warn", t("Störung", "Outage"), text(status.maintenance_note) || t("Der Bot ist gerade eingeschränkt.", "The bot is currently limited.")];
  const list: any[] = tickets.data?.tickets || [];
  return <>
    <Group>
      <LinkRow external href={tickets.data?.support_invite || SUPPORT_INVITE} label={t("Hilfe auf Discord", "Get help on Discord")} detail={t("Öffne dort ein Ticket, wenn du nicht weiterkommst.", "Open a ticket there when you’re stuck.")} />
      <LinkRow href="/status" label={label} detail={detail || undefined} lead={<i className="ct-dot" data-tone={tone} />} />
    </Group>
    {tickets.loading ? <Loading rows={2} /> : tickets.failed
      ? <LoadError onRetry={tickets.retry}>{t("Deine Tickets konnten nicht geladen werden.", "Your tickets couldn’t be loaded.")}</LoadError>
      : <Group title={t("Deine offenen Tickets", "Your open tickets")}>
        {list.length ? list.map(ticket => {
          const opened = Date.parse(ticket.created_at);
          return <LinkRow external key={ticket.channel_id} href={ticket.url} label={ticket.guild_name || `Server ${ticket.guild_id}`}
            detail={[ticket.channel_name && `#${ticket.channel_name}`, Number.isNaN(opened) ? ticket.created_at : moment(opened / 1000), ticket.claimed && t("wird bearbeitet", "being handled")].filter(Boolean).join(", ")}
            value={ticket.ticket_number ? `#${ticket.ticket_number}` : undefined} />;
        }) : <p className="ct-text">{t("Keine offenen Tickets. Neue Tickets von Discord erscheinen hier von selbst.", "No open tickets. New tickets from Discord show up here on their own.")}</p>}
      </Group>}
  </>;
}

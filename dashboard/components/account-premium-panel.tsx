"use client";

import Link from "next/link";
import { Group, LoadError, Row, useAccountCopy } from "@/components/account-ui";

export type PremiumSlot = { slot: number; name: string | null; icon: string | null; used: boolean; availableAt: number | null };
export type PremiumView = {
  active: boolean; lifetime: boolean; tester: boolean; daysLeft: number; duration: number;
  grantedAt: number | null; expiresAt: number | null; source: string; slots: PremiumSlot[];
};

export function PremiumLabel({ plan }: { plan: PremiumView }) {
  const { t } = useAccountCopy();
  return !plan.active ? "Free" : plan.lifetime ? t("Dauerhaft", "Lifetime")
    : t(`${plan.daysLeft} Tage`, `${plan.daysLeft} days`);
}

export function AccountPremiumPanel({ premium }: { premium: PremiumView | null }) {
  const { t, number, moment } = useAccountCopy();
  if (!premium) return <LoadError onRetry={() => location.reload()}>{t("Dein Premium-Status ist gerade nicht erreichbar.", "Your Premium status can’t be reached right now.")}</LoadError>;
  const used = premium.slots.filter(slot => slot.used).length;
  const share = Math.max(2, Math.min(100, premium.daysLeft / Math.max(1, premium.duration) * 100));
  const source = premium.tester ? t("Tester-Zugang", "Tester access")
    : premium.source === "boost" ? t("Server-Boost", "Server boost")
      : premium.source === "purchase_request" ? t("Frühere Freigabe", "Earlier approval") : t("Vom CloudTIX-Team", "From the CloudTIX team");
  return <>
    <Group>
      <div className="ct-plan">
        <p className="ct-plan-state">{premium.active ? t("Premium ist aktiv", "Premium is active") : t("Du nutzt CloudTIX Free", "You’re on CloudTIX Free")}</p>
        <p>{!premium.active ? t("Mit Premium schaltest du bis zu drei Server frei. Du bekommst es über Server-Boosts.", "Premium unlocks up to three servers. You get it through server boosts.")
          : premium.lifetime ? t("Ohne Ablaufdatum.", "It never expires.")
            : t(`Noch ${number(premium.daysLeft)} Tage, bis ${moment(premium.expiresAt)}.`, `${number(premium.daysLeft)} days left, until ${moment(premium.expiresAt)}.`)}</p>
        {premium.active && !premium.lifetime && <div className="ct-meter" aria-hidden><i style={{ width: `${share}%` }} /></div>}
        <Link href="/dashboard/premium" className="ct-button" data-kind="primary">{premium.active ? t("Premium verwalten", "Manage Premium") : t("Premium ansehen", "View Premium")}</Link>
      </div>
      {premium.active && <>
        {premium.grantedAt && <Row label={t("Aktiviert am", "Activated")} value={moment(premium.grantedAt)} />}
        <Row label={t("Erhalten durch", "Received through")} value={source} />
      </>}
    </Group>
    {premium.active && <Group title={t("Serverplätze", "Server slots")} note={t(`${used} von 3 belegt. Freie Plätze vergibst du unter „Premium verwalten“.`, `${used} of 3 in use. Assign free slots under “Manage Premium”.`)}>
      {premium.slots.map(slot => <Row key={slot.slot}
        lead={slot.icon
          // eslint-disable-next-line @next/next/no-img-element -- Discord CDN icon
          ? <img src={slot.icon} alt="" width={40} height={40} /> : <b data-free={!slot.used}>{slot.used && slot.name ? slot.name.slice(0, 1).toUpperCase() : slot.slot}</b>}
        label={slot.used ? slot.name || t("Server nicht mehr verfügbar", "Server no longer available") : slot.availableAt ? t("Noch gesperrt", "On cooldown") : t("Frei", "Free")}
        detail={slot.used ? t(`Platz ${slot.slot}`, `Slot ${slot.slot}`) : slot.availableAt ? t(`Wieder frei ab ${moment(slot.availableAt)}`, `Available from ${moment(slot.availableAt)}`) : t(`Platz ${slot.slot}`, `Slot ${slot.slot}`)} />)}
    </Group>}
  </>;
}

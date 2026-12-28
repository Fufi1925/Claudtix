/** Address of the statutory withdrawal function. Linked from the footer on every page. */
export const WITHDRAWAL_PATH = "/dashboard/premium/widerruf";
export type WithdrawalOrder = { id: string; status: string; created_at: number; boosts: number; months: number; withdrawable?: boolean };

/** The bot decides. Until it is updated, its previous 14-day rule applies. */
export function canWithdraw(order: WithdrawalOrder, now = Date.now()): boolean {
  return order.withdrawable ?? (order.status !== "withdrawn" && now / 1000 <= order.created_at + 14 * 86400);
}

/** Works without the bot: a complete declaration by email. */
export function withdrawalMail(email: string, de: boolean, account: string, name: string, order?: WithdrawalOrder): string {
  const subject = de ? "Widerruf Boost-Premium" : "Withdrawal from Boost Premium";
  const body = de
    ? `Hiermit widerrufe ich den von mir abgeschlossenen Vertrag über Boost-Premium.\n\nName: ${name}\nDiscord-ID: ${account}\nBestell-ID: ${order?.id || ""}\n`
    : `I hereby withdraw from my contract for Boost Premium.\n\nName: ${name}\nDiscord ID: ${account}\nOrder ID: ${order?.id || ""}\n`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

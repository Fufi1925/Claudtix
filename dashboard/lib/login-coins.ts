export type CoinOffer = {
  key: string;
  label: string;
  cost: number;
  seconds: number;
};
export type CoinTransaction = {
  id: number;
  kind: string;
  amount: number;
  label: string;
  created_at: number;
};
export type CoinWallet = {
  balance: number;
  earned: number;
  days_collected: number;
  streak: number;
  longest_streak: number;
  public: boolean;
  can_claim: boolean;
  last_claim_at: number;
  claimed_today: boolean;
  next_claim_at: number;
  daily_reward: number;
  transactions: CoinTransaction[];
  offers: CoinOffer[];
  awarded?: boolean;
};
export type CoinEntry = {
  user_id: string;
  username: string;
  avatar: string;
  rank: number;
  score: number;
};

export class CoinError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function coinRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api/bot/coins/${path}`, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new CoinError(
      typeof data?.detail === "string"
        ? data.detail
        : "Die Coins konnten gerade nicht geladen werden.",
      response.status,
    );
  if (!data)
    throw new CoinError("Die Coin-Antwort ist ungültig.", response.status);
  return data as T;
}

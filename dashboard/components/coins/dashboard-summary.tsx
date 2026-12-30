"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Coins } from "lucide-react";
import { useCoins } from "./coins-provider";
import { useLanguage } from "@/lib/i18n/LanguageContext";

/** Seven days of the running streak; the open one is today's reward. */
export function streakDays(streak: number, canClaim: boolean) {
  const first = Math.max(1, streak - (canClaim ? 5 : 6));
  return Array.from({ length: 7 }, (_, index) => {
    const day = first + index;
    return { day, state: day <= streak ? "done" : canClaim && day === streak + 1 ? "open" : "later" } as const;
  });
}

export function DashboardCoinSummary() {
  const coins = useCoins();
  const { language } = useLanguage();
  const [collected, setCollected] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const pressed = useRef(-Infinity);
  const wallet = coins.wallet;
  // The bot decides whether coins were awarded; only then may they fly.
  useEffect(() => {
    if (wallet?.awarded && performance.now() - pressed.current < 30000) setCollected(wallet.last_claim_at);
  }, [wallet?.awarded, wallet?.last_claim_at]);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, [wallet?.next_claim_at]);
  if (!coins.visible) return null;
  const copy = (de: string, en: string) => (language === "en" ? en : de);
  const locale = language === "en" ? "en-US" : "de-DE";
  const minutes = Math.max(1, Math.ceil(((wallet?.next_claim_at || 0) * 1000 - now) / 60000));
  const wait = minutes >= 60
    ? copy(`${Math.ceil(minutes / 60)} Std.`, `${Math.ceil(minutes / 60)} h`)
    : `${minutes} min`;
  return (
    <section className="sh-coins" aria-labelledby="sh-coins-title" data-no-translate>
      <div className="sh-coins-head">
        <div>
          <h2 id="sh-coins-title">{copy("Deine Coins", "Your coins")}</h2>
          <strong key={collected}>{wallet ? wallet.balance.toLocaleString(locale) : "—"}</strong>
        </div>
        <button type="button" onClick={() => coins.setOpen(true)} aria-haspopup="dialog">
          {copy("Einlösen", "Redeem")}
        </button>
      </div>
      {wallet && (
        <ol aria-label={copy(`Tagesserie: ${wallet.streak}`, `Daily streak: ${wallet.streak}`)}>
          {streakDays(wallet.streak, wallet.can_claim).map(({ day, state }) => (
            <li key={day} data-state={state}>
              <i aria-hidden="true" data-theme-fixed={state === "done" || undefined}>{state === "done" ? <Check size={16} strokeWidth={3} /> : state === "open" ? `+${wallet.daily_reward}` : day}</i>
              <span className="sr-only">{copy(`Tag ${day}`, `Day ${day}`)}</span>
            </li>
          ))}
        </ol>
      )}
      <p role="status">
        {coins.error || (!wallet
          ? copy("Coins werden geladen …", "Loading coins…")
          : wallet.can_claim
            ? wallet.streak
              ? copy(`${wallet.streak} ${wallet.streak === 1 ? "Tag" : "Tage in Folge"}. Hol dir heute den nächsten.`, `${wallet.streak} ${wallet.streak === 1 ? "day" : "days in a row"}. Collect the next one today.`)
              : copy("Starte heute deine Serie.", "Start your streak today.")
            : copy(`${wallet.streak} ${wallet.streak === 1 ? "Tag" : "Tage in Folge"}. Weiter geht es in ${wait}`, `${wallet.streak} ${wallet.streak === 1 ? "day" : "days in a row"}. Next coins in ${wait}`))}
      </p>
      <button type="button" className="sh-claim" data-theme-fixed disabled={coins.busy || !wallet?.can_claim} onClick={() => {
        pressed.current = performance.now();
        void coins.claim();
      }}>
        {wallet && !wallet.can_claim
          ? <><Check size={18} aria-hidden="true" />{copy("Heute abgeholt", "Collected today")}</>
          : <><Coins size={18} aria-hidden="true" />{copy(`${wallet?.daily_reward ?? 10} Coins abholen`, `Collect ${wallet?.daily_reward ?? 10} coins`)}</>}
      </button>
      {collected > 0 && (
        <span className="sh-burst" data-theme-fixed key={`burst-${collected}`} aria-hidden="true">
          {Array.from({ length: 9 }, (_, index) => <i key={index} style={{ "--coin": index } as React.CSSProperties} />)}
        </span>
      )}
    </section>
  );
}

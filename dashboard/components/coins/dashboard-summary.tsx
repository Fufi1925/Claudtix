"use client";
import { Coins, ArrowRight } from "lucide-react";
import { useCoins } from "./coins-provider";
import { useLanguage } from "@/lib/i18n/LanguageContext";
export function DashboardCoinSummary() {
  const coins = useCoins();
  const { language } = useLanguage();
  if (!coins.visible) return null;
  return (
    <section
      className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#3d3527] bg-[#13120f] px-5 py-4"
      data-no-translate
    >
      <div className="flex items-center gap-3">
        <Coins size={25} className="text-amber-300" />
        <div>
          <p className="text-sm font-semibold">
            {language === "en" ? "Your login coins" : "Deine Login-Coins"} ·{" "}
            {coins.wallet
              ? coins.wallet.balance.toLocaleString(
                  language === "en" ? "en-US" : "de-DE",
                )
              : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {coins.error ||
              (coins.wallet && !coins.wallet.can_claim
                ? language === "en"
                  ? "Collected. Your next 10 coins are available 24 hours after collection."
                  : "Eingesammelt. Die nächsten 10 Coins gibt es 24 Stunden nach der Abholung."
                : language === "en"
                  ? "Collect 10 coins yourself in the coin panel, every 24 hours."
                  : "Hole deine 10 Coins selbst im Coin-Panel ab – alle 24 Stunden.")}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => coins.setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs"
      >
        {language === "en" ? "Open coin panel" : "Coin-Panel öffnen"}
        <ArrowRight size={14} />
      </button>
    </section>
  );
}

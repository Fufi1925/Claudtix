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
              (coins.wallet?.claimed_today
                ? language === "en"
                  ? "Today's 10 coins have been collected."
                  : "Deine heutigen 10 Coins sind eingesammelt."
                : language === "en"
                  ? "10 coins daily when you open your dashboard."
                  : "Täglich 10 Coins beim Öffnen deines Dashboards.")}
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

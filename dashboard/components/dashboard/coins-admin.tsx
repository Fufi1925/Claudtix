"use client";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { Coins, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { CoinError, coinRequest } from "@/lib/login-coins";
import { useCoins } from "@/components/coins/coins-provider";

type GrantResult = { user_id: string; username: string; amount: number; balance: number; replayed: boolean };

export function CoinsAdmin() {
  const locale = useWebsiteLocale();
  const { data: session } = useSession();
  const coins = useCoins();
  const [userId, setUserId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<GrantResult | null>(null);
  const lock = useRef(false);
  const request = useRef<{ key: string; id: string } | null>(null);
  const valid = /^\d{15,22}$/.test(userId) && /^\d{1,7}$/.test(amount)
    && Number(amount) >= 1 && Number(amount) <= 1_000_000 && reason.trim().length > 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid || lock.current) return;
    lock.current = true;
    setBusy(true); setError(""); setResult(null);
    const key = JSON.stringify([session?.user?.id, userId, Number(amount), reason.trim()]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    try {
      const data = await coinRequest<GrantResult>("grant", "POST", {
        user_id: userId, amount: Number(amount), reason: reason.trim(), request_id: request.current.id,
      });
      setResult(data); request.current = null;
      setAmount(""); setReason("");
      toast.success(`${data.amount.toLocaleString(locale)} Coins für ${data.username} gutgeschrieben.`);
      if (data.user_id === session?.user?.id) await coins.refresh();
    } catch (failure) {
      if (failure instanceof CoinError && [400, 401, 403, 404, 422].includes(failure.status)) request.current = null;
      const message = failure instanceof Error ? failure.message : "Die Gutschrift ist fehlgeschlagen.";
      setError(message); toast.error(message);
    } finally { lock.current = false; setBusy(false); }
  }

  return (
    <section className="cloudtix-admin-card mx-auto w-full max-w-3xl rounded-2xl border border-white/10 bg-[#111111] p-5 sm:p-7">
      <h2 className="flex items-center gap-3 text-xl font-semibold text-white"><Coins size={22} />Coins vergeben</h2>
      <p className="mt-3 text-sm leading-6 text-neutral-400">Schreibe einem Discord-Nutzer Login-Coins gut. Die Gutschrift erscheint in seinem Verlauf. Die Funktion ist für Bot-Owner reserviert.</p>
      <form id="ct-primary-form-coins-admin" onSubmit={submit} className="mt-6 grid min-w-0 gap-5">
        <fieldset disabled={busy} className="grid min-w-0 gap-5 disabled:opacity-60">
          <label className="grid gap-2 text-sm text-neutral-300">Discord-ID
            <input required inputMode="numeric" autoComplete="off" pattern="[0-9]{15,22}" maxLength={22} value={userId}
              onChange={event => { setUserId(event.target.value.replace(/\D/g, "")); setResult(null); }}
              placeholder="Discord-Nutzer-ID" className="min-w-0 rounded-xl border border-white/15 bg-black p-3 text-white" />
          </label>
          <label className="grid gap-2 text-sm text-neutral-300">Anzahl Coins
            <input required type="number" inputMode="numeric" min={1} max={1_000_000} step={1} value={amount}
              onChange={event => { setAmount(event.target.value); setResult(null); }}
              placeholder="Zum Beispiel 100" className="min-w-0 rounded-xl border border-white/15 bg-black p-3 text-white" />
          </label>
          <label className="grid gap-2 text-sm text-neutral-300">Grund
            <textarea required maxLength={300} rows={3} value={reason}
              onChange={event => { setReason(event.target.value); setResult(null); }}
              placeholder="Zum Beispiel Community-Belohnung" className="min-w-0 rounded-xl border border-white/15 bg-black p-3 text-white" />
          </label>
        </fieldset>
        <p className="text-xs leading-5 text-neutral-400">1 bis 1.000.000 Coins pro Gutschrift. Tagesbonus und Login-Serie werden dadurch nicht verändert. Admin-Gutschriften zählen nicht für die Bestenliste „Verdiente Coins“.</p>
        {error && <p role="alert" className="rounded-xl border border-red-400/30 p-3 text-sm text-red-300">{error}</p>}
        {result && <p role="status" className="break-words rounded-xl border border-emerald-400/30 p-4 text-sm text-white">
          <strong>{result.amount.toLocaleString(locale)} Coins gutgeschrieben.</strong><br />
          {result.username} · {result.user_id}<br />Neues Guthaben: {result.balance.toLocaleString(locale)} Coins
        </p>}
        <DashboardPrimaryAction><button form="ct-primary-form-coins-admin" type="submit" disabled={!valid || busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-black px-5 py-3 text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Coins size={18} />}
          {busy ? "Wird gutgeschrieben …" : "Coins gutschreiben"}
        </button></DashboardPrimaryAction>
      </form>
    </section>
  );
}

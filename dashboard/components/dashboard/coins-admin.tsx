"use client";
import { useWebsiteLocale } from "@/lib/i18n/locale";

import { useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { Coins } from "lucide-react";
import { toast } from "sonner";
import { CoinError, coinRequest } from "@/lib/login-coins";
import { useCoins } from "@/components/coins/coins-provider";
import { Button, CopyId, Facts, Field, Input, Notice, Section, Split, TextArea } from "./admin-ui";

type GrantResult = { user_id: string; username: string; amount: number; balance: number; replayed: boolean };

/** Mit `userId` steht das Konto fest, etwa auf der Personenseite. */
export function CoinsAdmin({ userId: fixed }: { userId?: string }) {
  const locale = useWebsiteLocale();
  const { data: session } = useSession();
  const coins = useCoins();
  const [userId, setUserId] = useState(fixed || "");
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

  const field = (set: (value: string) => void) => (event: { target: { value: string } }) => { set(event.target.value); setResult(null); };
  return (
    <Split ratio="main">
      <Section title="Gutschrift" hint="Erscheint im Verlauf des Nutzers.">
        <form className="adm-form" onSubmit={submit}>
          <Field label="Discord-ID" error={userId.length > 0 && !/^\d{15,22}$/.test(userId) && "Eine Discord-ID hat 15 bis 22 Ziffern."}><Input required readOnly={Boolean(fixed)} inputMode="numeric" autoComplete="off" maxLength={22} disabled={busy} value={userId} onChange={(event) => { setUserId(event.target.value.replace(/\D/g, "")); setResult(null); }} /></Field>
          <Field label="Coins" hint="1 bis 1.000.000 pro Gutschrift."><Input required type="number" inputMode="numeric" min={1} max={1_000_000} step={1} disabled={busy} value={amount} onChange={field(setAmount)} /></Field>
          <div className="adm-pick" role="group" aria-label="Häufige Beträge">{[50, 100, 500, 1000].map((value) => <button key={value} type="button" disabled={busy} onClick={() => { setAmount(String(value)); setResult(null); }}>{value.toLocaleString(locale)}</button>)}</div>
          <Field label="Grund"><TextArea required maxLength={300} rows={3} disabled={busy} value={reason} onChange={field(setReason)} placeholder="Zum Beispiel Community-Belohnung" /></Field>
          {error && <Notice tone="bad" title="Nicht gutgeschrieben">{error}</Notice>}
          <div className="adm-form-end"><Button type="submit" tone="primary" icon={Coins} busy={busy} disabled={!valid}>{busy ? "Wird gutgeschrieben …" : "Coins gutschreiben"}</Button></div>
        </form>
      </Section>
      <div className="adm-stack">
        {result && <Section title="Letzte Gutschrift"><div role="status"><Facts items={[["Nutzer", <span key="n" data-no-translate>{result.username}</span>], ["ID", <CopyId key="i" value={result.user_id} />], ["Gutgeschrieben", <b key="a">{result.amount.toLocaleString(locale)}</b>], ["Neues Guthaben", <b key="b">{result.balance.toLocaleString(locale)}</b>]]} /></div></Section>}
        <Section title="Gut zu wissen"><ul className="adm-bullets"><li>Tagesbonus und Login-Serie bleiben unverändert.</li><li>Gutschriften zählen nicht für die Bestenliste „Verdiente Coins“.</li><li>Eine Gutschrift lässt sich hier nicht zurücknehmen.</li></ul></Section>
      </div>
    </Split>
  );
}

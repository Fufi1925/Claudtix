"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { EMAIL } from "@/lib/legal";
import { boostMessage } from "@/lib/premium-boost-copy";
import { canWithdraw, withdrawalMail, type WithdrawalOrder } from "@/lib/premium-withdrawal";
import styles from "./boost-withdrawal.module.css";

type Done = { id: string; receivedAt: number | null; receipt: string | null };

/**
 * Second step after "Withdraw from contract": check the details, then
 * "Confirm withdrawal". The bot stores the declaration and answers with the
 * acknowledgement, which is also sent as a Discord message.
 */
export function BoostWithdrawal({ account, accountName, preselected }: { account: string; accountName: string; preselected: string }) {
  const { language } = useLanguage();
  const de = language === "de";
  const t = (german: string, english: string) => de ? german : english;
  const [orders, setOrders] = useState<WithdrawalOrder[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(preselected);
  const [name, setName] = useState(accountName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const result = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const data = await api.getBoostPremium(language);
      const open = (data.orders as WithdrawalOrder[]).filter((order) => canWithdraw(order));
      setOrders(open);
      setSelected((current) => open.some((order) => order.id === current) ? current : open[0]?.id || "");
    } catch { setFailed(true); }
  }, [language]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (done) result.current?.focus(); }, [done]);

  const date = (seconds: number, time = false) => new Date(seconds * 1000).toLocaleString(de ? "de-DE" : "en-GB",
    { dateStyle: "long", ...(time ? { timeStyle: "medium" as const } : {}), timeZone: "Europe/Berlin" });
  const order = orders?.find((item) => item.id === selected);
  const offer = (item: WithdrawalOrder) => t(`${item.months} Monate Boost-Premium`, `${item.months} months of Boost Premium`);
  const mail = <a href={withdrawalMail(EMAIL, de, account, name, order)}>{EMAIL}</a>;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!order || busy) return;
    setBusy(true); setError("");
    try {
      const answer = await api.withdrawBoostPremium(order.id, { name: name.trim(), language });
      setDone({ id: order.id, receivedAt: answer?.withdrawal?.received_at ?? null, receipt: answer?.receipt ?? null });
    } catch (problem: any) {
      setError(boostMessage(problem?.message || "", de));
    } finally { setBusy(false); }
  };
  const download = () => {
    if (!done?.receipt) return;
    const url = URL.createObjectURL(new Blob(["\ufeff", done.receipt], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `${de ? "widerruf" : "withdrawal"}-${done.id}.txt`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (done) return <section className={styles.panel} data-no-translate data-withdrawal="done">
    <h2 ref={result} tabIndex={-1}>{t("Dein Widerruf ist eingegangen", "We received your withdrawal")}</h2>
    {done.receivedAt && <p>{t("Eingang", "Received")}: <time dateTime={new Date(done.receivedAt * 1000).toISOString()}>{date(done.receivedAt, true)}</time></p>}
    <p>{done.receipt
      ? t("Speichere die Eingangsbestätigung. Wir schicken sie dir auch als Discord-Nachricht, wenn du Nachrichten von CloudTIX erlaubst.", "Save the acknowledgement. We also send it as a Discord message if you allow messages from CloudTIX.")
      : t("Die Eingangsbestätigung bekommst du als Discord-Nachricht.", "You will receive the acknowledgement as a Discord message.")}</p>
    {done.receipt && <button type="button" className={styles.primary} onClick={download}><Download size={18} aria-hidden />{t("Eingangsbestätigung speichern", "Save acknowledgement")}</button>}
    <p className={styles.note}>{t("Dein Boost und ein Nitro-Abonnement laufen bei Discord weiter, bis du sie dort beendest.", "Your boost and any Nitro subscription continue at Discord until you end them there.")}</p>
    <Link className={styles.back} href="/dashboard/premium">{t("Zurück zu Premium", "Back to Premium")}</Link>
  </section>;

  if (failed) return <section className={styles.panel} data-no-translate role="alert">
    <h2>{t("Deine Verträge konnten nicht geladen werden", "Your contracts could not be loaded")}</h2>
    <p>{t("Versuch es noch einmal oder widerrufe per E-Mail an ", "Try again or withdraw by email to ")}{mail}. {t("Die E-Mail genügt, um die Frist einzuhalten.", "The email is enough to meet the deadline.")}</p>
    <button type="button" className={styles.primary} onClick={() => void load()}>{t("Erneut versuchen", "Try again")}</button>
  </section>;
  if (!orders) return <p className={styles.loading} role="status" data-no-translate><Loader2 size={18} className="animate-spin" aria-hidden />{t("Deine Verträge werden geladen …", "Loading your contracts …")}</p>;
  if (!orders.length) return <section className={styles.panel} data-no-translate data-withdrawal="empty">
    <h2>{t("Kein Vertrag zum Widerrufen", "No contract to withdraw from")}</h2>
    <p>{t("Für dieses Konto gibt es keine laufende Einlösung von Boost-Premium. Fehlt hier etwas, schreib an ", "This account has no current Boost Premium redemption. If something is missing, write to ")}{mail}.</p>
    <Link className={styles.back} href="/dashboard/premium">{t("Zurück zu Premium", "Back to Premium")}</Link>
  </section>;

  return <form className={styles.panel} onSubmit={submit} data-no-translate data-withdrawal="form">
    {orders.length > 1 ? <fieldset>
      <legend>{t("Welchen Vertrag möchtest du widerrufen?", "Which contract do you want to withdraw from?")}</legend>
      {orders.map((item) => <label key={item.id} className={styles.choice}>
        <input type="radio" name="order" value={item.id} checked={item.id === selected} onChange={() => setSelected(item.id)} />
        <span>{offer(item)}<small>{t("Registriert am", "Registered on")} {date(item.created_at)}</small></span>
      </label>)}
    </fieldset> : null}
    {order && <dl>
      {orders.length === 1 && <><div><dt>{t("Vertrag", "Contract")}</dt><dd>{offer(order)}</dd></div>
        <div><dt>{t("Registriert am", "Registered on")}</dt><dd>{date(order.created_at)}</dd></div></>}
      <div><dt>{t("Bestell-ID", "Order ID")}</dt><dd><code>{order.id}</code></dd></div>
      <div><dt>{t("Bestätigung an", "Acknowledgement to")}</dt><dd>{t("Discord-Nachricht an dein Konto und als Download", "Discord message to your account and as a download")}</dd></div>
    </dl>}
    <div className={styles.field}>
      <label htmlFor="withdrawal-name">{t("Dein Name", "Your name")}</label>
      <input id="withdrawal-name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required maxLength={120} aria-describedby="withdrawal-name-help" />
      <small id="withdrawal-name-help">{t("Der Name steht nur in deiner Erklärung und in der Eingangsbestätigung.", "The name appears only in your declaration and in the acknowledgement.")}</small>
    </div>
    <p>{t("Mit der Bestätigung widerrufst du den Vertrag. Dein Premium aus dieser Einlösung endet sofort.", "Confirming withdraws you from the contract. The Premium from this redemption ends immediately.")}</p>
    {error && <p role="alert" className={styles.error}>{error} {t("Du kannst auch per E-Mail widerrufen: ", "You can also withdraw by email: ")}{mail}</p>}
    <div className={styles.actions}>
      <button type="submit" className={styles.primary} disabled={busy}>{busy && <Loader2 size={18} className="animate-spin" aria-hidden />}{t("Widerruf bestätigen", "Confirm withdrawal")}</button>
      <Link className={styles.back} href="/dashboard/premium">{t("Abbrechen", "Cancel")}</Link>
    </div>
  </form>;
}

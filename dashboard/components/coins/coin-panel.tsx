"use client";

import { WebsiteSelect } from "@/components/ui/website-select";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  Coins,
  Flame,
  History,
  Loader2,
  ShoppingBag,
  Trophy,
  X,
} from "lucide-react";
import { useCoins } from "./coins-provider";
import { coinRequest, type CoinEntry } from "@/lib/login-coins";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./coins.module.css";

export function CoinBadge() {
  const coins = useCoins();
  const { language } = useLanguage();
  if (!coins.visible) return null;
  const locale = language === "en" ? "en-US" : "de-DE";
  const balance = coins.wallet?.balance;
  return (
    <button
      type="button"
      data-coin-badge className={styles.badge}
      title={balance === undefined ? undefined : `${balance.toLocaleString(locale)} Coins`}
      onClick={() => coins.setOpen(true)}
      aria-label={language === "en" ? "Open login coins" : "Login-Coins öffnen"}
      aria-haspopup="dialog"
    >
      <Coins size={18} />
      <span>
        {balance === undefined
          ? "—"
          : balance.toLocaleString(locale, balance >= 1_000_000
              ? { notation: "compact", maximumFractionDigits: 1 }
              : undefined)}
      </span>
    </button>
  );
}

export function CoinPanel() {
  const coins = useCoins();
  const { language } = useLanguage();
  const copy = (de: string, en: string) => (language === "en" ? en : de);
  const dialog = useRef<HTMLDialogElement>(null),
    closeButton = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState("collect");
  const [metric, setMetric] = useState("current");
  const [board, setBoard] = useState<{
    entries: CoinEntry[];
    own: CoinEntry | null;
  } | null>(null);
  const [servers, setServers] = useState<{ id: string; name: string }[]>([]);
  const [server, setServer] = useState("");
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!coins.open || !coins.visible) {
      if (element.open) element.close();
      return;
    }
    const previous = document.activeElement as HTMLElement | null;
    setNow(Date.now());
    element.showModal();
    closeButton.current?.focus();
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearInterval(timer);
      document.body.style.overflow = overflow;
      if (element.open) element.close();
      previous?.focus();
    };
  }, [coins.open, coins.visible]);
  useEffect(() => {
    setNow(Date.now());
  }, [coins.wallet?.next_claim_at]);
  useEffect(() => {
    if (!coins.open || !coins.visible || tab !== "leaderboard") return;
    let active = true;
    setLoading(true);
    setError("");
    setBoard(null);
    coinRequest<{ entries: CoinEntry[]; own: CoinEntry | null }>(
      `leaderboard?metric=${metric}`,
    )
      .then((data) => {
        if (active) setBoard(data);
      })
      .catch((reason) => {
        if (active) setError(reason.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [coins.open, coins.visible, tab, metric, coins.wallet?.public]);
  useEffect(() => {
    if (!coins.open || !coins.visible || tab !== "shop") return;
    let active = true;
    setLoading(true);
    setError("");
    coinRequest<{ id: string; name: string }[]>("servers")
      .then((data) => {
        if (active) {
          setServers(data);
          setServer((current) =>
            data.some((guild) => guild.id === current) ? current : "",
          );
        }
      })
      .catch((reason) => {
        if (active) setError(reason.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [coins.open, coins.visible, tab]);
  const remaining = Math.max(
    0,
    Math.ceil(((coins.wallet?.next_claim_at || 0) * 1000 - now) / 60000),
  );
  const format = (n: number) =>
    n.toLocaleString(language === "en" ? "en-US" : "de-DE");
  const offerLabel = (key: string, fallback: string) =>
    language === "en"
      ? (
          {
            "30d": "30 days of Premium",
            "1d": "1 day of Premium",
            "3d": "3 days of Premium",
            "7d": "7 days of Premium",
          } as Record<string, string>
        )[key] || fallback
      : fallback;
  const run = async (action: () => Promise<unknown>) => {
    setError("");
    setNotice("");
    try {
      await action();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : copy("Die Aktion ist fehlgeschlagen.", "The action failed."),
      );
    }
  };

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      onCancel={() => coins.setOpen(false)}
      onClick={(event) => {
        if (event.target === event.currentTarget) coins.setOpen(false);
      }}
      aria-labelledby="coins-title"
    >
      <div className={styles.heading}>
        <div>
          <h2 id="coins-title">Login Coins</h2>
          <p>
            {copy(
              "Hole alle 24 Stunden selbst 10 Coins ab und tausche sie gegen Server-Premium.",
              "Collect 10 coins yourself every 24 hours and exchange them for server Premium.",
            )}
          </p>
        </div>
        <button
          ref={closeButton}
          type="button"
          onClick={() => coins.setOpen(false)}
          aria-label={copy("Schließen", "Close")}
        >
          <X size={20} />
        </button>
      </div>
      <div
        className={styles.tabs}
        role="group"
        aria-label={copy("Coin-Bereiche", "Coin sections")}
      >
        {[
          ["collect", copy("Einsammeln", "Collect")],
          ["leaderboard", copy("Bestenliste", "Leaderboard")],
          ["history", copy("Verlauf", "History")],
          ["shop", copy("Shop", "Shop")],
        ].map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              setError("");
              setNotice("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {(coins.error || error) && (
        <p className={styles.error} role="alert">
          {error || coins.error}
          <button type="button" onClick={() => void coins.refresh()}>
            {copy("Erneut laden", "Retry")}
          </button>
        </p>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          <Check size={17} />
          {notice}
        </p>
      )}
      {!coins.wallet ? (
        <div className={styles.empty}>
          {coins.busy ? <Loader2 className="animate-spin" /> : <Coins />}
          <p>{copy("Dein Guthaben wird geladen.", "Loading your balance.")}</p>
        </div>
      ) : (
        <>
          <div className={styles.balance}>
            <span>
              <Coins size={16} />
              {copy("DEIN GUTHABEN", "YOUR BALANCE")}
            </span>
            <strong>
              {format(coins.wallet.balance)}
              <small>Coins</small>
            </strong>
          </div>
          {tab === "collect" && (
            <>
              <div className={styles.stats}>
                {[
                  [coins.wallet.streak, copy("Tage in Folge", "Day streak")],
                  [
                    coins.wallet.longest_streak,
                    copy("Längste Serie", "Longest streak"),
                  ],
                  [
                    coins.wallet.days_collected,
                    copy("Tage gesammelt", "Days collected"),
                  ],
                  [
                    coins.wallet.earned,
                    copy("Insgesamt verdient", "Lifetime earned"),
                  ],
                ].map(([value, label]) => (
                  <div key={String(label)}>
                    <strong>{format(Number(value))}</strong>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
              <section className={styles.card}>
                <h3>
                  {!coins.wallet.can_claim
                    ? copy("Coins eingesammelt", "Coins collected")
                    : copy("Deine 10 Coins sind bereit", "Your 10 coins are ready")}
                </h3>
                <p>
                  {!coins.wallet.can_claim
                    ? `${copy("Nächste Belohnung in", "Next reward in")} ${Math.floor(remaining / 60)}h ${remaining % 60}m · 10 Coins`
                    : copy(
                        "Klicke auf Einsammeln. Danach kannst du in 24 Stunden wieder Coins abholen.",
                        "Click Collect. You can collect coins again 24 hours later.",
                      )}
                </p>
                <button
                  type="button"
                  className={styles.action}
                  disabled={coins.busy || !coins.wallet.can_claim}
                  onClick={() => void coins.claim()}
                >
                  {coins.busy ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Coins size={15} />
                  )}
                  {!coins.wallet.can_claim
                    ? copy("Bereits abgeholt", "Already collected")
                    : copy("10 Coins einsammeln", "Collect 10 coins")}
                </button>
              </section>
              <section className={styles.explanation}>
                <h3>{copy("So funktioniert es", "How it works")}</h3>
                <ol>
                  <li>
                    {copy(
                      "Öffne das Coin-Panel und klicke auf „10 Coins einsammeln“. Die Abholung erfolgt nur durch deinen Klick.",
                      "Open the coin panel and click Collect 10 coins. Coins are only collected when you click.",
                    )}
                  </li>
                  <li>
                    {copy(
                      "Genau 24 Stunden nach deiner Abholung sind die nächsten 10 Coins bereit. Hole sie innerhalb von 48 Stunden ab, um deine Serie fortzusetzen.",
                      "Your next 10 coins are ready exactly 24 hours after collection. Collect within 48 hours to continue your streak.",
                    )}
                  </li>
                  <li>
                    {copy(
                      "Tausche deine Coins für Premium auf einem eigenen Server ein.",
                      "Exchange your coins for Premium on a server you own.",
                    )}
                  </li>
                </ol>
              </section>
            </>
          )}
          {tab === "leaderboard" && (
            <>
              <div className={styles.visibility}>
                <div>
                  <h3>
                    {copy(
                      "Mich in der Bestenliste zeigen",
                      "Show me on the leaderboard",
                    )}
                  </h3>
                  <p>
                    {copy(
                      "Dein Discord-Name und Avatar werden sichtbar. Standardmäßig aus; beim Ausschalten verschwindest du sofort.",
                      "Your Discord name and avatar become visible. Off by default; disabling removes you immediately.",
                    )}{" "}
                    <Link href="/privacy">
                      {copy("Datenschutz", "Privacy")}
                    </Link>
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={coins.wallet.public}
                  aria-label={copy(
                    "An Bestenliste teilnehmen",
                    "Join leaderboard",
                  )}
                  disabled={coins.busy}
                  className={styles.switch}
                  onClick={() =>
                    void run(() => coins.setPublic(!coins.wallet!.public))
                  }
                >
                  <span>{coins.wallet.public ? <Check size={13} /> : "×"}</span>
                </button>
              </div>
              <div className={styles.tabs}>
                {[
                  ["current", copy("Aktuelle Serie", "Current streak")],
                  ["longest", copy("Längste Serie", "Longest streak")],
                  ["earned", copy("Verdiente Coins", "Earned coins")],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={metric === key}
                    onClick={() => setMetric(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <section className={styles.card}>
                <h3>{copy("Deine Platzierung", "Your ranking")}</h3>
                <p>
                  {board?.own
                    ? `#${board.own.rank} · ${format(board.own.score)}`
                    : copy(
                        "Du wirst nicht angezeigt. Schalte oben um, wenn du teilnehmen möchtest.",
                        "You are not shown. Enable the switch above if you want to join.",
                      )}
                </p>
              </section>
              {loading ? (
                <Loader2 className="animate-spin" />
              ) : !board?.entries.length ? (
                <p className={styles.empty}>
                  {copy(
                    "Noch keine freiwilligen Einträge.",
                    "No opt-in entries yet.",
                  )}
                </p>
              ) : (
                <ol className={styles.board}>
                  {board.entries.map((entry) => (
                    <li key={entry.user_id}>
                      <span>#{entry.rank}</span>
                      {entry.avatar ? (
                        <img src={entry.avatar} alt="" width={34} height={34} />
                      ) : (
                        <Trophy size={24} />
                      )}
                      <strong>
                        {entry.username ||
                          copy("CloudTIX-Nutzer", "CloudTIX user")}
                      </strong>
                      <b>
                        {format(entry.score)}
                        {metric === "current" ? copy(" Tage", " days") : ""}
                      </b>
                    </li>
                  ))}
                </ol>
              )}
              {metric === "earned" && (
                <p>
                  {copy(
                    "Gewertet werden alle verdienten Coins. Einlösen ändert deine Platzierung nicht.",
                    "All earned coins count. Redeeming does not lower your ranking.",
                  )}
                </p>
              )}
            </>
          )}
          {tab === "history" && (
            <section className={styles.history}>
              <h3>
                <History size={18} />
                {copy("Letzte Transaktionen", "Recent transactions")}
              </h3>
              {!coins.wallet.transactions.length ? (
                <p>
                  {copy("Noch keine Transaktionen.", "No transactions yet.")}
                </p>
              ) : (
                coins.wallet.transactions.map((tx) => (
                  <div key={tx.id}>
                    <Coins size={18} />
                    <span>
                      <strong>
                        {tx.kind === "daily"
                          ? copy("Tagesbonus", "Daily reward")
                          : tx.label}
                      </strong>
                      <small>
                        {new Date(tx.created_at * 1000).toLocaleString(
                          language === "en" ? "en-GB" : "de-DE",
                        )}
                      </small>
                    </span>
                    <b className={tx.amount > 0 ? styles.positive : ""}>
                      {tx.amount > 0 ? "+" : ""}
                      {format(tx.amount)}
                    </b>
                  </div>
                ))
              )}
            </section>
          )}
          {tab === "shop" && (
            <section className={styles.shop}>
              <h3>
                <ShoppingBag size={18} />
                Coin Shop
              </h3>
              <p>
                {copy(
                  "Premium für einen Server, dessen Inhaber du bist. Der Bot muss dort installiert sein.",
                  "Premium for a server you own. The bot must be installed there.",
                )}
              </p>
              {loading ? (
                <Loader2 className="animate-spin" />
              ) : (
                <label>
                  {copy("Dein Server", "Your server")}
                  <WebsiteSelect
                    value={server}
                    onChange={(event) => setServer(event.target.value)}
                    disabled={coins.busy}
                  >
                    <option value="">
                      {copy("Server auswählen", "Select server")}
                    </option>
                    {servers.map((guild) => (
                      <option value={guild.id} key={guild.id}>
                        {guild.name}
                      </option>
                    ))}
                  </WebsiteSelect>
                </label>
              )}
              {!loading && !servers.length && (
                <p>
                  {copy(
                    "Kein eigener Server mit CloudTIX gefunden.",
                    "No server owned by you with CloudTIX was found.",
                  )}
                </p>
              )}
              {coins.wallet.offers.filter(offer => ["1d", "3d", "7d", "30d"].includes(offer.key)).map((offer) => (
                <div className={styles.offer} key={offer.key}>
                  <span>{offerLabel(offer.key, offer.label)}</span>
                  <button
                    type="button"
                    disabled={
                      coins.busy ||
                      !server ||
                      coins.wallet!.balance < offer.cost
                    }
                    onClick={() =>
                      void run(async () => {
                        const expires = await coins.redeem(offer.key, server);
                        setNotice(
                          `${copy("Premium aktiviert bis", "Premium enabled until")} ${new Date(expires * 1000).toLocaleString(language === "en" ? "en-GB" : "de-DE")}`,
                        );
                      })
                    }
                  >
                    <Coins size={15} />
                    {offer.cost} · {copy("Eintauschen", "Redeem")}
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </dialog>
  );
}

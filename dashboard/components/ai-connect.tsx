"use client";
import { useState } from "react";
import { Copy, Plug, ArrowUpRight, Check } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import s from "./ai-connect.module.css";

type Guild = { name: string; id: string };
type Connection = {
  connected: boolean;
  tested?: boolean;
  seconds?: number;
  result?: string;
  revision?: string;
  pending?: {
    module?: string;
    enabled: boolean;
    message?: string;
    channel_id?: string;
  }[];
};
const endpoint = "https://cloudtix.vercel.app/api/mcp";
const guide = "https://cloudtix.vercel.app/cloudtix-ai.json";

export function AIConnect({ guilds }: { guilds: Guild[] }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "en" ? en : de);
  const [guild, setGuild] = useState<Guild>();
  const [filter, search] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<Connection>();
  const [note, notify] = useState("");
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify(t("Kopiert.", "Copied."));
    } catch {
      notify(
        t("Markiere den Link zum Kopieren.", "Select the link to copy it."),
      );
    }
  }
  async function run(action: string, target = guild) {
    if (!target || busy) return;
    setBusy(true);
    notify("");
    try {
      const response = await fetch(
        "/api/bot/dashboard-ai/" + target.id + "/connection",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            automatic: action === "pair",
            code: action === "pair" ? code : undefined,
            revision: state?.revision,
          }),
        },
      );
      if (!response.ok) throw Error();
      const next: Connection = await response.json();
      if (typeof next.connected !== "boolean") throw Error();
      setState(next);
      setCode("");
      if (action === "disconnect")
        notify(t("Verbindung getrennt.", "Disconnected."));
      else if (action === "status" && next.connected)
        notify(
          next.tested
            ? t(
                "Bestätigt. Der Assistent hat sich nach der Kopplung gemeldet.",
                "Verified. Your assistant contacted CloudTIX after pairing.",
              )
            : t(
                "Bitte die KI, status erneut aufzurufen. Teste danach noch einmal.",
                "Ask your assistant to call status again, then retest.",
              ),
        );
    } catch {
      notify(
        action === "pair"
          ? t(
              "Prüfe den Code und deine Serverrechte.",
              "Check your code and server permissions.",
            )
          : t(
              "Status unklar. Prüfe vor einem neuen Versuch den Stand im Dashboard.",
              "Status unknown. Check your dashboard before retrying.",
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  const results: Record<string, string> = {
    pending: t("Entwurf", "Proposal"),
    applied: t("Gespeichert", "Saved"),
    rejected: t("Abgelehnt", "Rejected"),
    applying: t("Wird gespeichert…", "Saving…"),
    failed: t(
      "Teilweise Speicherung möglich. Prüfe den Server.",
      "Some changes may have been saved. Check your server.",
    ),
  };
  return (
    <section className={s.root}>
      <h2>
        <Plug aria-hidden />
        {t("KI verbinden", "Connect AI")}
      </h2>
      <p>
        {t(
          "Füge die MCP-Adresse in deinem Assistenten als Verbindung hinzu. Schicke ihm danach die Anleitung und bitte ihn, status aufzurufen. Ein Chat ohne MCP-Unterstützung reicht dafür nicht aus.",
          "Add the MCP address as a connector in your assistant. Share the guide and ask it to call status. This requires a chat with MCP support.",
        )}
      </p>
      <div className={s.actions}>
        <button onClick={() => copy(endpoint)}>
          <Copy size={17} /> {t("MCP-Adresse kopieren", "Copy MCP address")}
        </button>
        <button onClick={() => copy(guide)}>
          <Copy size={17} /> {t("Anleitung kopieren", "Copy guide URL")}
        </button>
        <a href={guide} target="_blank" rel="noopener noreferrer">
          {t("Anleitung öffnen", "Open guide")} <ArrowUpRight size={16} />
        </a>
      </div>
      <code>{endpoint}</code>
      <hr />
      {!guild ? (
        <>
          <h3>{t("Server auswählen", "Choose a server")}</h3>
          {guilds.length === 0 ? (
            <p>
              {t(
                "Kein verwaltbarer Server mit CloudTIX verfügbar.",
                "No manageable server with CloudTIX available.",
              )}
            </p>
          ) : (
            <>
              <input
                aria-label={t("Server suchen", "Search servers")}
                placeholder={t("Server suchen", "Search servers")}
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              <div className={s.list}>
                {guilds
                  .filter((g) =>
                    g.name.toLowerCase().includes(filter.toLowerCase()),
                  )
                  .map((g) => (
                    <button
                      key={g.id}
                      onClick={() => {
                        setGuild(g);
                        setState(undefined);
                        void run("status", g);
                      }}
                    >
                      {g.name} <small>{g.id}</small>
                    </button>
                  ))}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <div className={s.actions}>
            <h3>
              {guild.name} <small>{guild.id}</small>
            </h3>
            <button
              disabled={busy}
              onClick={() => {
                setGuild(undefined);
                setCode("");
                notify("");
              }}
            >
              {t("Wechseln", "Switch")}
            </button>
          </div>
          {state?.connected ? (
            <>
              <h3>
                <Check size={18} />
                {t("Verbunden", "Connected")} ·{" "}
                {Math.ceil((state.seconds || 0) / 60)} min
              </h3>
              <p>
                {t(
                  "Bitte deine KI, status aufzurufen. Mit „Testen“ prüfst du den letzten Kontakt und lädst neue Entwürfe.",
                  "Ask your assistant to call status. Test to check its last contact and load new proposals.",
                )}
              </p>
              <div className={s.actions}>
                <button
                  className={s.primary}
                  disabled={busy}
                  onClick={() => run("status")}
                >
                  {t("Testen & aktualisieren", "Test & refresh")}
                </button>
                <button disabled={busy} onClick={() => run("disconnect")}>
                  {t("Trennen", "Disconnect")}
                </button>
              </div>
              <h3>{results[state.result || ""]}</h3>
              {state.pending?.length ? (
                <article key={state.revision}>
                  {state.pending.map((op) => (
                    <p key={op.module || "welcome"}>
                      {op.module ||
                        t(
                          "Begrüßung durch Text ersetzen",
                          "Replace greeting with plain text",
                        )}{" "}
                      ·{" "}
                      <strong>
                        {op.enabled ? t("Ein", "On") : t("Aus", "Off")}
                      </strong>
                      {op.message && (
                        <>
                          <br />#{op.channel_id}
                          <br />
                          <bdi>{op.message}</bdi>
                        </>
                      )}
                    </p>
                  ))}
                  <div className={s.actions}>
                    <button
                      className={s.primary}
                      disabled={busy}
                      onClick={() => run("approve")}
                    >
                      {t("Änderungen übernehmen", "Apply changes")}
                    </button>
                    <button disabled={busy} onClick={() => run("reject")}>
                      {t("Ablehnen", "Reject")}
                    </button>
                  </div>
                </article>
              ) : null}
            </>
          ) : state ? (
            <>
              <p>
                {t(
                  "Nur Codes aus deiner eigenen Sitzung verwenden. Der Code gilt fünf Minuten. Für eine Stunde darf die KI Zählen, Leveling, Musik und Aufgaben direkt ein- und ausschalten. Alle anderen Änderungen brauchen deine Freigabe. Ein Bot-Neustart beendet die Verbindung.",
                  "Use only codes from your own session. Codes last five minutes. For one hour, your assistant can switch counting, leveling, music and tasks on or off directly. All other changes require approval. Restarting the bot ends the connection.",
                )}
              </p>
              <label>
                {t("Einmalcode", "Pairing code")}
                <input
                  autoComplete="off"
                  value={code}
                  placeholder="XXXX XXXX XXXX XXXX"
                  onChange={(e) =>
                    setCode(e.target.value.replace(/[ -]/g, "").toUpperCase())
                  }
                />
              </label>
              <button
                className={s.primary}
                disabled={busy || !/^[A-F0-9]{16}$/.test(code)}
                onClick={() => run("pair")}
              >
                {t("Verbinden", "Connect")}
              </button>
            </>
          ) : null}
        </>
      )}
      <p role="status">
        {busy ? t("Verbindung wird geprüft…", "Checking connection…") : note}
      </p>
    </section>
  );
}

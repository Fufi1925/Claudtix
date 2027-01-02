"use client";
import { websiteLocale } from "@/lib/i18n/locale";
import { useRef, useState } from "react";
import { ConnectTour } from "./connect-tour";
import { Search, Film, ChevronRight, Copy, Settings2, Check } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import s from "./ai-connect.module.css";

import { GuildArt, type GuildIdentity as Guild } from "./dashboard/guild-art";
type Connection = {
  connected: boolean;
  ended?: string;
  history?: { beforeRole?:Record<string,unknown>; afterRole?:Record<string,unknown>; undo?:string; verified?:boolean; module?:string; name?:string; fields?:string[]; at: number; action: string; target: string; result: string }[];
  mode?: string;
  binding?: string;
  tested?: boolean;
  seconds?: number;
  result?: string;
  revision?: string;
  pending?: {
    module?: string;
    action?: string;
    name?: string;
    username?: string;
    member_id?: string;
    role_name?: string;
    permission?: string;
    access?: string;
    title?: string;
    rule?: string;
    min_xp?: number;
    max_xp?: number;
    cooldown_seconds?: number;
    minutes?: number;
    prefix?: string;
    category?: string;
    banner?: string;
    image_url?: string;
    layout?: unknown;
    value?: number;
    playlist_id?: number;
    enabled: boolean;
    message?: string;
    channel_id?: string;
    panel?: string;
    previous_channel?: string;
    changes?: Record<string, unknown>;
  }[];
};
const endpoint = "https://cloudtix.vercel.app/api/mcp";
const guide = "https://cloudtix.vercel.app/cloudtix-ai.json";

export function AIConnect({ guilds, userId }: { userId: string; guilds: Guild[] }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "en" ? en : de);
  const [settings, showSettings] = useState(false);
  const modes = [
    [
      "ask",
      t("Immer fragen", "Always ask"),
      t("Jede Änderung zuerst prüfen.", "Review every change."),
    ],
    [
      "auto",
      t("Automatisch", "Automatic"),
      t(
        "Zählen, Leveling, Musik und Aufgaben direkt. Sonst nachfragen.",
        "Counting, leveling, music and tasks directly. Ask for the rest.",
      ),
    ],
    [
      "full",
      t("Vollzugriff", "Full access"),
      t(
        "Auch Bans und Posts ohne Rückfrage. Nur für deine eigene KI.",
        "Even bans and posts without asking. Only for your own assistant.",
      ),
    ],
  ];
  const [guild, setGuild] = useState<Guild>();
  const [filter, search] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // The first status check runs in the background, so pairing is not blocked.
  const [checking, setChecking] = useState(false);
  const latest = useRef(0);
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
  async function run(action: string, target = guild, mode?: string, undo?: string) {
    if (!target || busy) return;
    const current = ++latest.current;
    const background = action === "status" && !state?.connected;
    setBusy(!background);
    setChecking(background);
    notify("");
    try {
      const send = () => fetch(
        "/api/bot/dashboard-ai/" + target.id + "/connection",
        {
          method: "POST",
          signal: action === "status" ? AbortSignal.timeout(12_000) : undefined,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            mode,
            binding: state?.binding,
            undo,

            code: action === "pair" ? code : undefined,
            revision: state?.revision,
          }),
        },
      );
      // Only status is idempotent. Never replay a pairing, approval or change.
      let response = await send().catch(() => null);
      if (action === "status" && (!response || [502, 503, 504].includes(response.status))) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (current !== latest.current) return;
        response = await send();
      }
      if (current !== latest.current) return;
      if (!response) throw Error();
      if (!response.ok) {
        const reason = (await response.json().catch(() => ({})))?.detail;
        if (current !== latest.current) return;
        const support = target.id === "1530378233579704370";
        if (support && reason === "Support server is read-only") {
          notify(t("Auf dem Bot-Server läuft noch eine ältere Version, die den Supportserver sperrt. Lade die start.py aus dem neuesten Infynix-Release hoch und starte den Bot neu.", "The bot server still runs an older version that locks the support server. Upload start.py from the newest Infynix release and restart the bot."));
          return;
        }
        if (response.status === 403) {
          if (reason === "Manage Server required.") {
            notify(t("Discord konnte „Server verwalten“ nicht bestätigen. Prüfe deine Rechte und melde dich erneut an.", "Discord could not confirm Manage Server. Check your permissions and sign in again."));
          } else if (typeof reason === "string" && reason.startsWith("CloudTIX owner access required")) {
            notify(t("Nur CloudTIX-Besitzer können den Supportserver koppeln.", "Only CloudTIX owners can pair the support server."));
          } else {
            notify(t("Zugriff verweigert. Prüfe Anmeldung und Serverrechte (403).", "Access denied. Check your login and server permissions (403)."));
          }
          return;
        }
        if (response.status === 401) {
          notify(t("Melde dich erneut an.", "Sign in again."));
          return;
        }
        if (action === "status") {
          notify(response.status === 429
            ? t("Zu viele Anfragen. Warte kurz und prüfe erneut.", "Too many requests. Wait a moment and retry.")
            : t(`Der Verbindungsstatus ist nicht verfügbar (HTTP ${response.status}). Prüfe erneut.`, `Connection status unavailable (HTTP ${response.status}). Try again.`));
          return;
        }
        if (
          typeof reason === "string" &&
          /^(Bot lacks [a-z_]+|Actor lacks [a-z_]+|Bot role too low|Actor role too low|Protected target|Session expired|Track not in library|Voice connection failed|Channel access denied|Already connected|Dashboard: Settings changed since save|Undo unavailable|Proposal expired)$/i.test(
            reason,
          )
        ) {
          notify(reason);
          return;
        }
        throw Error();
      }
      const next: Connection = await response.json();
      if (current !== latest.current) return;
      if (typeof next.connected !== "boolean") throw Error();
      if (!next.connected && action === "status") {
        const reasons: Record<string, string> = {
          client: t(
            "Der KI-Client hat die Sitzung beendet.",
            "Your assistant closed the session.",
          ),
          timeout: t(
            "Die Stunde ist abgelaufen.",
            "The one-hour session expired.",
          ),
          account: t("Im Konto getrennt.", "Disconnected in your account."),
        };
        notify(
          reasons[next.ended || ""] ||
            (state?.connected
              ? t(
                  "Sitzung nicht mehr vorhanden. Nach einem Bot-Neustart bitte neu koppeln.",
                  "Session unavailable. Pair again after a restart.",
                )
              : ""),
        );
      }
      setState(next);
      if (action === "mode" || !next.connected) showSettings(false);
      // Keep a code typed while the background check was still running.
      if (action !== "status" || next.connected) setCode("");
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
      if (current !== latest.current) return;
      if (action === "status") {
        notify(t("Keine gültige Antwort vom Bot. Prüfe die Verbindung erneut.", "No valid response from the bot. Retry the connection check."));
        return;
      }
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
      if (current === latest.current) {
        setBusy(false);
        setChecking(false);
      }
    }
  }
  const labels: Record<string, string> = {
    send_rules: t("Regelkarte senden", "Post rules"),
    send_panel: t("Panel senden", "Send panel"),
    create_panel: t("Panel erstellen", "Create panel"),
    update: t("Einstellungen ändern", "Change settings"),
    channel: t("Kanal", "Channel"),
    require_alternate: t("Abwechselnd zählen", "Alternate members"),
    allow_chat: t("Chat erlauben", "Allow chat"),
    current: t("Zählerstand setzen", "Set counter"),
    enabled: t("Aktiv", "Enabled"),
    wrong_number_mode: t("Falsche Zahl", "Wrong number"),
    double_post_mode: t("Doppelter Beitrag", "Double post"),
    role_create: t("Rolle erstellen","Create role"),
    role_delete: t("Rolle dauerhaft löschen","Permanently delete role"),
    role_edit: t("Rolle bearbeiten","Edit role"),
    role_assign: t("Rolle vergeben","Assign role"),
    role_remove: t("Rolle entziehen","Remove role"),
    role_unverified: t("Unverifiziert-Rolle einrichten","Configure unverified role"),
    auto_join: t("Beim Beitritt vergeben","Assign on join"),
    remove_after_verify: t("Nach Verifizierung entfernen","Remove after verification"),
    allow: t("Rechte aktivieren","Enable permissions"),
    deny: t("Rechte deaktivieren","Disable permissions"),
    setup_support: t("Support einrichten und Panel veröffentlichen","Set up support and post panel"),
    clone_tickets: t("Ticketpanel kopieren und veröffentlichen","Clone and publish ticket panel"),
    repair_tickets: t("Panel reparieren und neu senden","Repair and repost panel"),
    merge_tickets: t("Ticketpanels zusammenführen und alte Panels entfernen","Merge ticket panels and remove the old ones"),
    layout: t("Components-V2-Design","Components V2 design"),
    categories: t("Ticket-Arten","Ticket types"),
    types: t("Ticket-Arten","Ticket types"),
    sources: t("Panels, die danach entfernt werden","Panels removed afterwards"),
    category: t("Discord-Kategorie","Discord category"),
    humans: t("Zähler: Nutzer ohne Bots","Counter: members without bots"),
    bots: t("Bots","Bots"),
    boosts: t("Zähler: Boosts","Counter: boosts"),
    online: t("Zähler: Online","Counter: online"),
    styles: t("Text und Emoji der Zähler","Counter text and emoji"),
    statistics: t("Eigene Statistiken","Custom statistics"),
    use_channels: t("Vorhandene Kanäle als Statistik","Existing channels as statistics"),
    order: t("Reihenfolge","Order"),
    interval: t("Abstand in Minuten","Interval in minutes"),
    number_format: t("Zahlenformat","Number format"),
    on_deleted: t("Bei gelöschtem Kanal","When a channel is deleted"),
    auto_repair: t("Kanäle selbst reparieren","Repair channels automatically"),
    sync_order: t("Reihenfolge in Discord übernehmen","Use the order in Discord"),
    save_style: t("Serverstil ersetzen","Replace server style"),
    event: t("Eventkanal und Entwurf vorbereiten","Prepare event channel and draft"),
    create_private: t("Privaten Kanal erstellen", "Create private channel"),
    delete_channel: t("Kanal dauerhaft löschen", "Permanently delete channel"),
    set_access: t("Kanalrechte ändern", "Change channel permissions"),
    message: t("Nachricht", "Message"),
  };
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
  const term = filter.trim().toLowerCase();
  const matchingGuilds = guilds.filter(g => g.name.toLowerCase().includes(term) || g.id.includes(term));
  return (
    <section className={`${s.root} ct-card`}>
      {!state?.connected && (
        <>
          <header className={s.overview} data-tour="overview">
            <div>
            <h2>{t("So verbindest du deine KI", "Connect your assistant")}</h2>
            <p>{t("Adresse hinzufügen, Code anfordern und Server auswählen.", "Add the address, request a code and choose a server.")}</p>
            </div>
            {!guild && <ConnectTour storageKey={`ct:ai-tour-v2:${userId}`} t={t}/>}
          </header>
          <div className={s.setup}>
          <h3>{t("1. MCP-Server hinzufügen","1. Add an MCP server")}</h3>
          <p data-tour="settings">{t("Öffne die Einstellungen deiner KI. Füge unter „MCP“ oder „Connectors“ diese Adresse hinzu.", "Open your assistant’s settings and add this address under MCP or Connectors.")}</p>
          <div className={s.actions}>
            <button data-tour="address" className={s.primary} onClick={() => copy(endpoint)}>
              <Copy size={17} />{t("MCP-Adresse kopieren", "Copy MCP address")}
            </button>
            <button data-tour="guide" onClick={() => copy(guide)}>
              <Copy size={17} />{t("Anleitungslink kopieren", "Copy guide URL")}
            </button>
          </div>
          </div>
          <div className={s.setup}>
          <h3>{t("2. Frag deine KI im Chat", "2. Ask your assistant in chat")}</h3>
          <blockquote data-tour="prompt" className={s.quote}>{t("„Gib mir einen Einmalcode für CloudTIX.“", "“Give me a CloudTIX pairing code.”")}</blockquote>
          </div>
          <div className={s.video}><Film size={22}/><strong>{t("Erklärvideo zur Einrichtung","Setup video")}</strong><small>{t("Demnächst", "Coming soon")}</small></div>
          <details>
            <summary>
              {t("Häufige Verbindungsabbrüche?", "Frequent disconnects?")}
            </summary>
            <p>
              {t(
                "Optional vor dem Koppeln als Bearer-Token im privaten MCP-Client hinterlegen. Nicht in den Chat senden. Jeder Klick erstellt einen neuen Schlüssel.",
                "Optional before pairing. Store as a private MCP Bearer token. Never share in chat. Each click creates a new key.",
              )}
            </p>
            <button
              onClick={() =>
                copy(
                  "ct_mcp_" +
                    Array.from(
                      crypto.getRandomValues(new Uint8Array(32)),
                      (v) => v.toString(16).padStart(2, "0"),
                    ).join(""),
                )
              }
            >
              {t("Schlüssel erstellen und kopieren", "Generate and copy key")}
            </button>
          </details>

        </>
      )}
      <hr />
      {!guild ? (
        <>
          <h3 data-tour={guilds.length ? undefined : "server"}>{t("3. Server auswählen", "3. Choose a server")}</h3>
          <p>{t("Wähle den Discord-Server, den du mit deiner KI verwalten möchtest. Danach gibst du den Code ein.", "Choose the Discord server you want to manage. Then enter your code.")}</p>
          {guilds.length === 0 ? (
            <p>
              {t(
                "Kein verwaltbarer Server mit CloudTIX verfügbar.",
                "No manageable server with CloudTIX available.",
              )}
            </p>
          ) : (
            <>
              <label className={s.find} data-tour="server">
                <Search size={18} aria-hidden/>
                <input type="search" aria-label={t("Server suchen", "Search servers")}
                  placeholder={t("Servername oder ID", "Server name or ID")}
                  value={filter} onChange={(e) => search(e.target.value)}/>
              </label>
              <small role="status">{matchingGuilds.length ? t(`${matchingGuilds.length} von ${guilds.length} Servern`, `${matchingGuilds.length} of ${guilds.length} servers`) : t("Kein Treffer. Prüfe den Namen oder die ID.", "No matches. Check the name or ID.")}</small>
              <div className={s.list}>
                {matchingGuilds.map((g, index) => (
                    <button
                      data-tour={index === 0 ? "list" : undefined}
                      key={g.id}
                      onClick={() => {
                        setGuild(g);
                        setState(undefined);
                        void run("status", g);
                      }}
                    >
                      <GuildArt guild={g} avatar={s.avatar} cover={s.cover} glow={s.glow} />
                      <span>{g.name}<small>ID {g.id}</small></span><ChevronRight size={18} aria-hidden/>
                    </button>
                  ))}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <div className={s.selected}>
            <GuildArt guild={guild} avatar={s.avatar} cover={s.cover} glow={s.glow} />
            <h3>
              {guild.name} <small>ID {guild.id}</small>
            </h3>
            <button
              disabled={busy}
              onClick={() => {
                latest.current++;
                setChecking(false);
                setGuild(undefined);
                setState(undefined);
                showSettings(false);
                setCode("");
                notify("");
              }}
            >
              {t("Wechseln", "Switch")}
            </button>
          </div>
          {!state && !busy && !checking && note && (
            <button type="button" className={s.primary} onClick={() => void run("status", guild)}>
              {t("Status erneut prüfen", "Retry status check")}
            </button>
          )}
          {state?.connected ? (
            <>
              <h3>
                <Check size={18} />
                {t("Verbunden", "Connected")} ·{" "}
                {Math.ceil((state.seconds || 0) / 60)} min
              </h3>
              <div className={s.actions}>
                <button
                  className={s.primary}
                  disabled={busy}
                  onClick={() => run("status")}
                >
                  {t("Verbindung testen", "Test connection")}
                </button>
                <button
                  disabled={busy}
                  aria-expanded={settings}
                  onClick={() => showSettings(!settings)}
                >
                  <Settings2 size={17} />
                  {t("Einstellungen", "Settings")} ·{" "}
                  {modes.find((m) => m[0] === state.mode)?.[1]}
                </button>
                <button disabled={busy} onClick={() => run("disconnect")}>
                  {t("Trennen", "Disconnect")}
                </button>
              </div>
              {settings && (
                <article>
                  <h3>
                    {t("Zugriff für diesen Server", "Access for this server")}
                  </h3>
                  {modes.map(([id, label, hint]) => (
                    <button
                      className={s.choice}
                      key={id}
                      disabled={busy}
                      aria-pressed={state.mode === id}
                      onClick={() => run("mode", guild, id)}
                    >
                      <strong>
                        {label} {state.mode === id && "✓"}
                      </strong>
                      <small>{hint}</small>
                    </button>
                  ))}
                </article>
              )}
              <details>
                <summary>
                  {t(
                    "Aktionsprotokoll · aktuelle Sitzung",
                    "Action log · current session",
                  )}
                </summary>
                {state.history?.length
                  ? state.history.map((item, i) => (
                      <p key={i}>
                        {new Date(item.at * 1000).toLocaleTimeString(websiteLocale())} ·{" "}
                        {[item.action,item.module,item.name,item.target].filter(Boolean).join(" · ")} ·{" "}
                        {item.result==="skipped" ? t("Übersprungen","Skipped") : results[item.result] || item.result}
                        {item.verified && <strong> · {t("Überprüft","Verified")}</strong>}
                        {item.fields?.length ? <span style={{display:"block",overflowWrap:"anywhere"}}>{item.fields.map(k=>labels[k] || k.replaceAll("_"," ")).join(", ")}</span> : null}
                        {(item.beforeRole || item.afterRole) && <span style={{display:"block",overflowWrap:"anywhere"}}>
                          {Array.from(new Set([...Object.keys(item.beforeRole ?? {}), ...Object.keys(item.afterRole ?? {})])).map(key => {
                            const a=item.beforeRole?.[key], b=item.afterRole?.[key];
                            if (JSON.stringify(a)===JSON.stringify(b)) return null;
                            const display=(v:unknown)=>Array.isArray(v)?v.join(", ")||"—":typeof v==="boolean"?(v?t("Ja","Yes"):t("Nein","No")):String(v??"—");
                            return <span key={key} style={{display:"block"}}>{labels[key] || key.replaceAll("_"," ")} · {display(a)} → {display(b)}</span>;
                          })}
                        </span>}
                        {item.undo && <button type="button" style={{minHeight:44}} disabled={busy || !!state.pending?.length} onClick={()=>run("undo",guild,undefined,item.undo)}>{t("Rücknahme prüfen","Review undo")}</button>}
                      </p>
                    ))
                  : t("Noch keine Änderungen.", "No changes yet.")}
              </details>
              <h3>{results[state.result || ""]}</h3>
              {state.pending?.length ? (
                <article key={state.revision}>
                  {state.pending.map((op, index) =>
                    op.action ? (
                      <p key={index}>
                        <strong>{labels[op.action] || op.action}</strong> ·{" "}
                        {[
                          op.module,
                          op.panel,
                          op.previous_channel,
                          op.username,
                          op.title,
                          op.rule &&
                            op.rule +
                              " " +
                              (op.enabled ? t("Ein", "On") : t("Aus", "Off")),
                          op.min_xp &&
                            op.min_xp +
                              "–" +
                              op.max_xp +
                              " XP / " +
                              op.cooldown_seconds +
                              " s",
                          op.prefix,
                          op.category,
                          op.minutes && op.minutes + " min",
                          op.role_name, op.permission, op.access,
                          op.member_id,
                          op.name,
                          op.channel_id,
                          op.value,
                          op.playlist_id,
                          op.banner,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        <br />
                        {op.changes &&
                          Object.entries(op.changes).map(([field, value]) => (
                            <span style={{ display: "block" }} key={field}>
                              {labels[field] || field.replaceAll("_", " ")} ·{" "}
                              <bdi>
                                {typeof value === "boolean"
                                  ? value
                                    ? t("Ein", "On")
                                    : t("Aus", "Off")
                                  : value === null
                                    ? t("Standard", "Default")
                                    : typeof value === "object" ? JSON.stringify(value) : String(value)}
                              </bdi>
                            </span>
                          ))}
                        <bdi style={{whiteSpace:"pre-wrap"}}>{op.message}</bdi>
                        {op.layout != null && <pre style={{whiteSpace:"pre-wrap", overflowWrap:"anywhere"}}>{JSON.stringify(op.layout, null, 2)}</pre>}
                        {op.image_url && <bdi style={{display:"block",overflowWrap:"anywhere"}}>{op.image_url}</bdi>}
                      </p>
                    ) : (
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
                            <bdi>{op.message}</bdi> {op.banner}
                          </>
                        )}
                      </p>
                    ),
                  )}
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
          ) : state || checking || busy ? (
            <>
              <p>
                {t(
                  "Eigener Code · 5 Min. gültig. Start mit „Immer fragen“. Die Sitzung endet nach einer Stunde oder beim Bot-Neustart.",
                  "Use your own code within 5 min. Starts in Always ask. Ends after one hour or when the bot restarts.",
                )}
              </p>
              <label>
                {t("3. Einmalcode eingeben", "Pairing code")}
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
        {busy || checking ? t("Verbindung wird geprüft…", "Checking connection…") : note}
      </p>
    </section>
  );
}

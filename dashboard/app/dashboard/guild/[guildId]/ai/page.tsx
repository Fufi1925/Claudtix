"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Check, ChevronDown, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { DashboardHeadingContent, DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateNavigationLabel } from "@/lib/i18n/navigation";
import { api } from "@/lib/api";
import styles from "./assistant.module.css";

type Message = { role: "user" | "assistant"; content: string };
type Operation =
  | { type: "set_module"; module: string; enabled: boolean }
  | { type: "configure_welcome"; message: string; channel_id: string; enabled: boolean }
  | { type: "antinuke_whitelist"; user_name: string; actions: string[] }
  | { type: "dashboard_api"; method: string; path: string; body?: Record<string, unknown> };

type Plan = { plan_id: string; operations: Operation[] };
const moduleNames: Record<string, string> = {
  antinuke: "Anti-Nuke", automod: "AutoMod", welcome: "Willkommen", leave: "Abschied",
  tickets: "Tickets", verification: "Verifizierung", leveling: "Leveling", giveaways: "Giveaways",
  autorole: "Auto-Rolle", reactionroles: "Reaktionsrollen", logging: "Logging",
  autoreact: "Auto-Reaktionen", autoresponder: "Autoresponder", counting: "Counting",
  music: "Musik", nightmode: "Nachtmodus", jail: "Jail", backup: "Backup",
};

const fieldLabels = new Map<string, [string, string]>([
  ["enabled", ["Aktiv", "Enabled"]], ["status", ["Status", "Status"]],
  ["channel_id", ["Kanal-ID", "Channel ID"]], ["role_id", ["Rollen-ID", "Role ID"]],
  ["message", ["Nachricht", "Message"]], ["prefix", ["Präfix", "Prefix"]],
  ["title", ["Titel", "Title"]], ["name", ["Name", "Name"]],
  ["volume", ["Lautstärke", "Volume"]], ["limit", ["Grenze", "Limit"]],
]);

// Show the proposed settings without dumping arbitrary request bodies into the chat.
function SettingPreview({ fields, en }: { fields: Record<string, unknown>; en: boolean }) {
  const rows = Object.entries(fields);
  if (!rows.length) return null;
  function display(key: string, value: unknown) {
    if (value === null || value === "") return en ? "Clear value" : "Wert entfernen";
    if (typeof value === "boolean") return value ? (en ? "Yes" : "Ja") : (en ? "No" : "Nein");
    if (Array.isArray(value)) return (en ? "Items" : "Einträge") + " · " + value.length;
    if (typeof value === "object") return (en ? "Fields" : "Felder") + " · " + Object.keys(value).length;
    if (fieldLabels.has(key) && (typeof value === "number" || typeof value === "string")) return value;
    return en ? "Value hidden" : "Wert ausgeblendet";
  }
  return <dl className={styles.values}>
    {rows.map(([key, value]) => <div key={key}>
      <dt><bdi>{fieldLabels.get(key)?.[en ? 1 : 0] ?? key.replaceAll("_", " ")}</bdi></dt>
      <dd><bdi>{display(key, value)}</bdi></dd>
    </div>)}
  </dl>;
}

function OperationPreview({ operation }: { operation: Operation }) {
  const { language } = useLanguage();
  const en = language === "en";
  function action(label: string, enable: boolean) {
    return en ? (enable ? "Enable " : "Disable ") + label
      : label + (enable ? " aktivieren" : " deaktivieren");
  }
  switch (operation.type) {
    case "set_module":
      return action(translateNavigationLabel(moduleNames[operation.module] || operation.module, language), operation.enabled);
    case "configure_welcome":
      return <>
        {action(en ? "welcome message" : "Willkommensnachricht", operation.enabled)}
        <small>{en ? "Channel ID" : "Kanal-ID"} · {operation.channel_id}</small>
        <blockquote>{operation.message}</blockquote>
      </>;
    case "antinuke_whitelist":
      return <>
        {en ? "Add an Anti-Nuke exception for " : "Anti-Nuke-Ausnahme hinzufügen für "}
        <bdi>{operation.user_name}</bdi>
        <small>{operation.actions.join(", ")}</small>
      </>;
    case "dashboard_api": {
      const area = operation.path.split("/")[0];
      return <>
        {operation.method === "DELETE" ? (en ? "Delete" : "Löschen") : (en ? "Update" : "Ändern")}
        {" · "}{translateNavigationLabel(moduleNames[area] || area, language)}
        <small><bdi>{operation.method} {operation.path}</bdi></small>
        {operation.method !== "DELETE" && operation.body && <SettingPreview fields={operation.body} en={en} />}
      </>;
    }
    default:
      return en ? "Change server settings" : "Servereinstellungen ändern";
  }
}

export default function DashboardAiPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  return <ServerAssistant key={guildId} guildId={guildId} />;
}

function ServerAssistant({ guildId }: { guildId: string }) {
  const router = useRouter();
  const ask = useDashboardConfirmation();
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  const [allowed, setAllowed] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const includesDelete = plan?.operations.some(op => op.type === "dashboard_api" && op.method === "DELETE");
  const [busy, setBusy] = useState<"planning" | "applying" | null>(null);
  const [error, setError] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const preview = useRef<HTMLElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const deny = () => { if (active) router.replace(`/dashboard/guild/${guildId}`); };
    api.getDashboardAiAccess(guildId)
      .then(data => {
        if (!data.allowed) deny();
        else if (active) setAllowed(true);
      })
      .catch(deny);
    return () => { active = false; };
  }, [guildId, router]);

  function showPreview() {
    preview.current?.focus({ preventScroll: true });
    preview.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setError("");
    setBusy("planning");
    const next = [...messages, { role: "user" as const, content: text }];
    try {
      // The service receives the new instruction separately from the chat history.
      const result = await api.planDashboardAi(guildId, text, messages.slice(-6));
      const hasPlan = !!result.operations?.length;
      setMessages([...next, { role: "assistant", content: result.reply }]);
      setInput("");
      setPlan(hasPlan ? result : null);
      requestAnimationFrame(() => {
        if (hasPlan) showPreview();
        else end.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
      });
    } catch (reason) {
      setError(reason instanceof Error && reason.message ||
        t("Der Vorschlag konnte nicht erstellt werden. Versuche es erneut.", "Couldn’t create a proposal. Try again."));
      requestAnimationFrame(() => field.current?.focus());
    } finally { setBusy(null); }
  }

  async function apply() {
    if (!plan || busy) return;
    if (includesDelete && !await ask({
      title: t("Einträge löschen?", "Delete entries?"),
      message: t(
        "Die mit „Löschen“ markierten Einträge werden entfernt. Alle weiteren Änderungen im Vorschlag werden ebenfalls angewendet.",
        "Entries marked “Delete” will be removed. All other changes in this proposal will also be applied.",
      ),
      confirmLabel: t("Löschen und anwenden", "Delete and apply"),
      destructive: true,
    })) return;
    setBusy("applying");
    setError("");
    try {
      const result = await api.applyDashboardAi(guildId, plan.plan_id);
      let count = 0;
      for (const operation of result.applied || []) {
        if (operation.type === "dashboard_api") await api.executeDashboardAiCall(operation);
        count += 1;
        const key = operation.type === "configure_welcome" ? "welcome" : operation.module;
        if (key) window.dispatchEvent(new CustomEvent("guild-module-state", {
          detail: { guildId, module: key, enabled: Boolean(operation.enabled) },
        }));
      }
      const content = count === 1
        ? t("Eine Änderung wurde übernommen.", "One change applied.")
        : t(count + " Änderungen wurden übernommen.", count + " changes applied.");
      setMessages(current => [...current, { role: "assistant", content }]);
    } catch {
      // The server consumes a plan before applying its operations. Never
      // invite the user to replay a possibly partially completed proposal.
      setError(t("Die Änderungen konnten nicht vollständig bestätigt werden. Prüfe den Stand im jeweiligen Tab, bevor du es erneut versuchst.",
        "Some changes may have been applied. Check the affected tabs before trying again."));
    } finally {
      setPlan(null);
      setBusy(null);
      requestAnimationFrame(() => field.current?.focus());
    }
  }

  if (!allowed) return <p role="status" className={styles.loading}>
    <Loader2 className="animate-spin" size={18} aria-hidden />{t("Zugriff wird geprüft …", "Checking access…")}
  </p>;

  const suggestions = [
    t("Richte eine Willkommensnachricht ein.", "Set up a welcome message."),
    t("Aktiviere Anti-Nuke.", "Enable Anti-Nuke."),
    t("Aktiviere das Ticketsystem.", "Enable the ticket system."),
  ];
  return <section className={styles.assistant} data-no-translate aria-labelledby="assistant-title">
    <DashboardHeadingContent><h1>{t("Dashboard-KI", "Dashboard AI")}</h1></DashboardHeadingContent>
    {plan && <DashboardPrimaryAction>
      <button type="button" onClick={showPreview}><ChevronDown size={16} aria-hidden />
        {t("Vorschlag prüfen", "Review proposal")}
      </button>
    </DashboardPrimaryAction>}
    <header>
      <Sparkles size={20} aria-hidden />
      <h2 id="assistant-title">{t("Einrichtungshilfe", "Setup assistant")}</h2>
      <span><ShieldCheck size={16} aria-hidden />{t("Nur dieser Server", "This server only")}</span>
    </header>
    <div className={styles.conversation}>
      {!messages.length && <div className={styles.intro}>
        <h3>{t("Was möchtest du einrichten?", "What would you like to set up?")}</h3>
        <p>{t("Du erhältst einen Vorschlag in der Serversprache. Erst mit deiner Bestätigung werden Einstellungen geändert.",
          "You’ll get a proposal in the server’s language. Changes require your confirmation.")}</p>
        <div className={styles.suggestions}>
          {suggestions.map(text => <button key={text} type="button" disabled={!!busy}
            onClick={() => { setInput(text); setError(""); field.current?.focus(); }}>{text}</button>)}
        </div>
      </div>}
      <div role="log" aria-label={t("Verlauf", "Conversation")} aria-relevant="additions">
        {messages.map((message, index) => <div key={index} data-author={message.role}>
          <span className="sr-only">{message.role === "user" ? t("Du", "You") : "CloudTIX"}</span>
          <p>{message.content}</p>
        </div>)}
      </div>
      {busy === "planning" && <p className={styles.loading} role="status">
        <Loader2 size={17} className="animate-spin" aria-hidden />{t("Vorschlag wird erstellt …", "Preparing a proposal…")}
      </p>}
      {plan && <section className={styles.review} ref={preview} tabIndex={-1} aria-labelledby="proposal-title">
        <h3 id="proposal-title">{t("Vorgeschlagene Änderungen", "Proposed changes")}</h3>
        <ul>{plan.operations.map((operation, index) => <li key={index}>
          <span aria-hidden>{index + 1}</span><div><OperationPreview operation={operation} /></div>
        </li>)}</ul>
        {includesDelete && <p className={styles.warning}>
          {t("Dieser Vorschlag enthält Löschvorgänge.", "This proposal includes deletions.")}
        </p>}
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={apply} disabled={!!busy}>
            {busy === "applying" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />}
            {t("Änderungen anwenden", "Apply changes")}
          </button>
          <button type="button" disabled={!!busy}
            onClick={() => { setPlan(null); setError(""); field.current?.focus(); }}>{t("Verwerfen", "Discard")}</button>
        </div>
      </section>}
      <div ref={end} />
    </div>
    <form onSubmit={event => { event.preventDefault(); void send(); }}>
      {error && <p role="alert">{error}</p>}
      <div className={styles.composer}>
        <textarea id="assistant-input" value={input} onChange={event => setInput(event.target.value)}
          aria-label={t("Nachricht an die Dashboard-KI", "Message Dashboard AI")} aria-describedby="assistant-privacy"
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault(); void send();
            }
          }}
          disabled={!!busy} maxLength={2000} rows={2}
          placeholder={t("Beschreibe deine gewünschte Änderung …", "Describe the change you want…")} />
        <button type="submit" className={styles.primary} disabled={!!busy || !input.trim()}
          aria-label={t("Nachricht senden", "Send message")}><ArrowUp size={21} aria-hidden /></button>
      </div>
      <p id="assistant-privacy">{t("GroqCloud verarbeitet deine Eingabe und den letzten Chatverlauf. Teile keine Passwörter oder persönlichen Daten.",
        "GroqCloud processes your message and recent conversation. Don’t share passwords or personal details.")}</p>
    </form>
  </section>;
}

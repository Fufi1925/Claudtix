"use client";

import { useState } from "react";
import { Check, CircleAlert, CircleCheck, Loader2 } from "lucide-react";
import { movedPanels, phaseLabel, problemText, type Copy, type CustomBotCheck, type CustomBotStatus } from "@/lib/custom-bot";
import { websiteLocale } from "@/lib/i18n/locale";
import { CheckList, Face, Problem, RefreshButton, TokenForm, type Busy } from "./custom-bot-parts";

/** The bot as members see it, and for which server it is. */
export function BotCard({ state, bot, server, t }: { state: CustomBotStatus; bot: string; server: string; t: Copy }) {
  return <section className="ct-overview-card ct-cb-card" aria-label={t("Bot-Vorschau", "Bot preview")}>
    <div className="ct-cb-member"><Face src={state.bot_avatar} name={bot} size={60} />
      <div><b>{bot}<em>APP</em></b><p className="ct-cb-phase" data-phase={state.phase} key={state.phase}><i aria-hidden="true" />{phaseLabel(state.phase, t)}</p></div></div>
    <dl><div><dt>{t("Server", "Server")}</dt><dd>{server}</dd></div>
      <div><dt>{t("Auf dem Server", "On the server")}</dt><dd>{!state.application_id ? t("Noch kein Bot", "No bot yet") : state.on_server ? t("Ja", "Yes") : t("Noch nicht", "Not yet")}</dd></div></dl>
  </section>;
}

/** Who does what right now. The same split the bot itself uses. */
export function DutyTable({ state, bot, t }: { state: CustomBotStatus; bot: string; t: Copy }) {
  const main = { name: state.main_bot?.name || "CloudTIX", face: state.main_bot?.avatar };
  const own = { name: bot, face: state.bot_avatar };
  const active = state.phase === "active";
  const rows = [
    { task: t("Befehle und Module", "Commands and modules"), who: active ? own : main },
    { task: t("Panels und Nachrichten", "Panels and messages"), who: active ? own : main },
    { task: t("Musik", "Music"), who: main },
    { task: t("Rolle nach der Verifizierung", "Role after verification"), who: main },
  ];
  return <section className="ct-overview-card ct-cb-duties">
    <h2>{t("Wer macht gerade was", "Who does what right now")}</h2>
    <dl>{rows.map(({ task, who }) => <div key={task}><dt>{task}</dt><dd key={who.name}><Face src={who.face} name={who.name} size={26} />{who.name}</dd></div>)}</dl>
  </section>;
}

/** Follows the real start of the process, never a made-up percentage. */
export function Progress({ state, bot, busy, onStop, t }: { state: CustomBotStatus; bot: string; busy: Busy; onStop: () => void; t: Copy }) {
  const stage = state.installation_stage || 1;
  const steps = [
    t("Auftrag angenommen", "Request accepted"), t("Mit Discord verbinden und Emojis übernehmen", "Connect to Discord and copy the emojis"),
    t("Module laden", "Load the modules"), t("Umschalten und Panels umziehen", "Switch and move the panels"),
  ];
  return <section className="ct-overview-card ct-cb-step ct-cb-progress" aria-labelledby="custom-bot-step">
    <h2 id="custom-bot-step">{t(`${bot} wird gestartet`, `${bot} is starting`)}</h2>
    <p role="status">{t(`Schritt ${Math.min(stage, 4)} von 4: ${steps[Math.min(stage, 4) - 1]}`, `Step ${Math.min(stage, 4)} of 4: ${steps[Math.min(stage, 4) - 1]}`)}</p>
    <ol>{steps.map((text, index) => {
      const mark = index + 1 < stage ? "done" : index + 1 === stage ? "current" : "open";
      return <li key={text} data-state={mark}><i aria-hidden="true">{mark === "done" ? <Check size={15} /> : mark === "current" ? <Loader2 size={15} className="ct-cb-spin" /> : index + 1}</i><span>{text}</span></li>;
    })}</ol>
    <p>{stage >= 4 ? t("Das Umschalten dauert meist wenige Sekunden.", "Switching usually takes a few seconds.") : t("CloudTIX arbeitet weiter, bis alles bereit ist. Du kannst die Seite schließen.", "CloudTIX keeps working until everything is ready. You can close this page.")}</p>
    <footer className="ct-cb-actions"><button type="button" className="ct-hero-button is-quiet" disabled={Boolean(busy)} onClick={onStop}>{t("Abbrechen", "Cancel")}</button></footer>
  </section>;
}

export function Manage({ state, checks, busy, problem, bot, celebrate, onCheck, onToken, onActivate, onDeactivate, onRemove, t }: {
  state: CustomBotStatus; checks: CustomBotCheck[] | null; busy: Busy; problem: string | null; bot: string; celebrate: boolean;
  onCheck: () => void; onToken: (token: string) => Promise<boolean>; onActivate: () => void; onDeactivate: () => void; onRemove: () => void; t: Copy;
}) {
  const [changing, setChanging] = useState(false);
  const time = (at: number) => new Date(at * 1000).toLocaleString(websiteLocale(), { dateStyle: "medium", timeStyle: "short" });
  const { moved, failed } = movedPanels(state.panel_report);
  const active = state.phase === "active", returning = state.phase === "returning";
  return <>
    <section className="ct-overview-card ct-cb-step" aria-labelledby="custom-bot-step">
      <div className="ct-cb-state" data-phase={state.phase} data-fresh={celebrate || undefined} role="status">
        <i aria-hidden="true">{active ? <CircleCheck size={26} /> : returning ? <Loader2 size={26} className="ct-cb-spin" /> : <CircleAlert size={26} />}</i>
        <div><h2 id="custom-bot-step">{active ? t(`${bot} ist verbunden`, `${bot} is connected`) : returning ? t("CloudTIX übernimmt wieder", "CloudTIX is taking over again") : t(`${bot} läuft gerade nicht`, `${bot} is not running right now`)}</h2>
          <p>{active ? state.activated_at ? t(`Eingeschaltet am ${time(state.activated_at)}.`, `Turned on ${time(state.activated_at)}.`) : t("Er beantwortet alle regulären Befehle.", "It answers every regular command.")
            : returning ? t("Panels ziehen zurück. Das dauert meist wenige Sekunden.", "Panels are moving back. This usually takes a few seconds.")
              : `${problemText(state.error_code, t)} ${t("CloudTIX hat übernommen.", "CloudTIX has taken over.")}`}</p>
          {state.phase === "error" && Boolean(state.retry_at) && <p>{t(`Nächster Versuch: ${time(state.retry_at!)}.`, `Next attempt: ${time(state.retry_at!)}.`)}</p>}</div>
      </div>
      {active && moved + failed > 0 && <p className="ct-cb-moved">{failed ? t(`${moved} Nachrichten sind umgezogen, ${failed} nicht. Veröffentliche fehlende Panels im jeweiligen Modul noch einmal.`, `${moved} messages moved, ${failed} did not. Publish missing panels again in their module.`)
        : moved === 1 ? t("1 Panel ist umgezogen.", "1 panel moved.") : t(`${moved} Panels und Nachrichten sind umgezogen.`, `${moved} panels and messages moved.`)}</p>}
      <Problem>{problem}</Problem>
      {!returning && <footer className="ct-cb-actions">
        {state.phase === "error" && <button type="button" className="ct-hero-button" disabled={Boolean(busy)} aria-busy={busy === "activate"} onClick={onActivate}>{busy === "activate" && <Loader2 size={18} className="ct-cb-spin" aria-hidden="true" />}{t("Erneut versuchen", "Try again")}</button>}
        <RefreshButton busy={busy === "check"} disabled={Boolean(busy)} onClick={onCheck}>{t("Verbindung prüfen", "Check the connection")}</RefreshButton>
      </footer>}
      {checks && !returning && <CheckList checks={checks} state={state} bot={bot} onToken={() => setChanging(true)} t={t} />}
    </section>
    {!returning && <section className="ct-overview-card ct-cb-manage" aria-label={t("Verwalten", "Manage")}>
      <div className="ct-cb-row"><div><b>{t("Token", "Token")}</b><p>{t("Nach einem Reset im Developer Portal oder für einen anderen Bot. Der bisherige läuft, bis der neue geprüft ist.", "After a reset in the Developer Portal or for another bot. The current one runs until the new one is checked.")}</p></div>
        <button type="button" className="ct-hero-button is-quiet" aria-expanded={changing} disabled={Boolean(busy)} onClick={() => setChanging((open) => !open)}>{changing ? t("Schließen", "Close") : t("Token wechseln", "Change token")}</button></div>
      {changing && <TokenForm label={t("Neuer Bot-Token", "New bot token")} button={t("Prüfen und wechseln", "Check and change")} busy={busy === "token"} disabled={Boolean(busy) && busy !== "token"}
        onSave={async (token) => { const ok = await onToken(token); if (ok) setChanging(false); return ok; }} t={t} />}
      {active && <div className="ct-cb-row"><div><b>{t("Doppelte Befehle im Menü", "Duplicate commands in the menu")}</b><p>{t("Discord zeigt Slash-Befehle beider Bots. In Discord unter Servereinstellungen → Integrationen → CloudTIX kannst du die Befehle von CloudTIX für @everyone ausschalten. Musik läuft weiter, sie nutzt Präfix-Befehle.", "Discord lists slash commands of both bots. In Discord, turn off CloudTIX’s commands for @everyone under Server Settings → Integrations → CloudTIX. Music keeps working, it uses prefix commands.")}</p></div></div>}
      <div className="ct-cb-row"><div><b>{t("Ausschalten", "Turn off")}</b><p>{t("CloudTIX übernimmt wieder alles. Du kannst deinen Bot später wieder einschalten.", "CloudTIX takes over everything again. You can turn your bot back on later.")}</p></div>
        <button type="button" className="ct-hero-button is-quiet" disabled={Boolean(busy)} onClick={onDeactivate}>{t("Ausschalten", "Turn off")}</button></div>
      <div className="ct-cb-row"><div><b>{t("Verbindung entfernen", "Remove the connection")}</b><p>{t("Löscht zusätzlich den gespeicherten Token.", "Also deletes the saved token.")}</p></div>
        <button type="button" className="ct-hero-button is-quiet ct-cb-danger" disabled={Boolean(busy)} onClick={onRemove}>{t("Entfernen", "Remove")}</button></div>
    </section>}
  </>;
}

"use client";

import { Bot, Loader2, Music, ShieldCheck } from "lucide-react";
import { DEVELOPER_PORTAL, type Copy, type CustomBotCheck, type CustomBotStatus } from "@/lib/custom-bot";
import { CheckList, Face, OutsideLink, Problem, RefreshButton, TokenForm, type Busy } from "./custom-bot-parts";

export function IntroStep({ bot, t }: { bot: string; t: Copy }) {
  return <>
    <p>{t("Dein eigener Bot arbeitet mit allem, was du hier schon eingestellt hast. Er antwortet unter seinem Namen und mit seinem Bild.", "Your own bot works with everything you have already set up here. It answers under its own name and with its own picture.")}</p>
    <ul className="ct-cb-facts">
      <li><Bot size={20} aria-hidden="true" /><div><b>{bot}</b><p>{t("Führt Befehle aus, sendet Panels und Nachrichten und kümmert sich um alle Module.", "Runs commands, sends panels and messages and takes care of every module.")}</p></div></li>
      <li><Music size={20} aria-hidden="true" /><div><b>{t("CloudTIX spielt weiter Musik", "CloudTIX keeps playing music")}</b><p>{t("Befehle wie play und skip beantwortet weiterhin CloudTIX.", "CloudTIX still answers commands such as play and skip.")}</p></div></li>
      <li><ShieldCheck size={20} aria-hidden="true" /><div><b>{t("CloudTIX vergibt die Verify-Rolle", "CloudTIX assigns the verified role")}</b><p>{t("Dein Bot zeigt das Panel. Nach der Verifizierung gibt CloudTIX die Rolle. CloudTIX muss deshalb auf dem Server bleiben.", "Your bot shows the panel. After verification CloudTIX gives the role. That is why CloudTIX has to stay on the server.")}</p></div></li>
    </ul>
    <p>{t("Du brauchst dafür nur eine eigene Anwendung bei Discord. Bis zum letzten Schritt ändert sich auf dem Server nichts.", "All you need is your own application on Discord. Nothing changes on the server until the last step.")}</p>
  </>;
}

export function ConnectStep({ state, server, busy, problem, onSave, t }: {
  state: CustomBotStatus; server: string; busy: Busy; problem: string | null; onSave: (token: string) => Promise<boolean>; t: Copy;
}) {
  const connected = Boolean(state.has_token);
  return <>
    {connected && <div className="ct-cb-identity" key={state.application_id}>
      <Face src={state.bot_avatar} name={state.bot_name || "?"} size={56} />
      <div><b>{state.bot_name}</b><p>{t(`Wird für ${server} eingerichtet`, `Being set up for ${server}`)}</p><small>ID {state.application_id}</small></div>
    </div>}
    {!connected && <ol className="ct-cb-guide">
      <li>{t("Öffne im Developer Portal deine Anwendung oder lege mit New Application eine an.", "Open your application in the Developer Portal or create one with New Application.")}</li>
      <li>{t("Schalte unter Bot die drei Schalter Presence Intent, Server Members Intent und Message Content Intent ein.", "Under Bot, turn on Presence Intent, Server Members Intent and Message Content Intent.")}</li>
      <li>{t("Drücke dort Reset Token und kopiere den Token.", "Press Reset Token there and copy the token.")}</li>
    </ol>}
    {!connected && <OutsideLink href={DEVELOPER_PORTAL}>{t("Developer Portal öffnen", "Open the Developer Portal")}</OutsideLink>}
    {connected
      ? <details className="ct-cb-more"><summary>{t("Anderen Bot verbinden", "Connect another bot")}</summary>
        <TokenForm label={t("Token des anderen Bots", "Token of the other bot")} button={t("Verbinden", "Connect")} busy={busy === "token"} disabled={Boolean(busy) && busy !== "token"} onSave={onSave} t={t} /></details>
      : <TokenForm label={t("Bot-Token", "Bot token")} button={t("Verbinden", "Connect")} busy={busy === "token"} disabled={state.hosting_configured === false || Boolean(busy) && busy !== "token"} onSave={onSave} t={t} />}
    <Problem>{state.hosting_configured === false ? t("Tokens lassen sich gerade nicht sicher speichern. Melde dich beim Support.", "Tokens cannot be stored securely right now. Contact support.") : problem}</Problem>
  </>;
}

export function CheckStep({ state, bot, checks, busy, problem, onCheck, onLeave, onToken, t }: {
  state: CustomBotStatus; bot: string; checks: CustomBotCheck[] | null; busy: Busy; problem: string | null; onCheck: () => void; onLeave: () => void; onToken: () => void; t: Copy;
}) {
  const open = checks?.filter((item) => item.state === "blocked").length || 0;
  return <>
    <p className="ct-cb-verdict" role="status">{busy === "check" ? <><Loader2 size={18} className="ct-cb-spin" aria-hidden="true" />{t("Discord wird gefragt …", "Asking Discord…")}</>
      : !checks ? t("Die Prüfung hat noch nicht geklappt.", "The check has not worked yet.")
        : open === 0 ? t(`${bot} kann übernehmen.`, `${bot} can take over.`) : open === 1 ? t("Ein Punkt ist noch offen.", "One point is still open.") : t(`${open} Punkte sind noch offen.`, `${open} points are still open.`)}</p>
    {checks && <CheckList checks={checks} state={state} bot={bot} onLeave={onLeave} onToken={onToken} t={t} />}
    <Problem>{problem}</Problem>
    <div><RefreshButton busy={busy === "check"} disabled={Boolean(busy)} onClick={onCheck}>{t("Erneut prüfen", "Check again")}</RefreshButton></div>
  </>;
}

export function ActivateStep({ bot, server, problem, t }: { bot: string; server: string; problem: string | null; t: Copy }) {
  return <>
    <p>{t(`${bot} startet im Hintergrund. CloudTIX arbeitet auf ${server} weiter, bis alles bereit ist. Erst dann wird umgeschaltet.`, `${bot} starts in the background. CloudTIX keeps working on ${server} until everything is ready. Only then do we switch.`)}</p>
    <ul className="ct-cb-plain">
      <li>{t("Panels und offene Tickets ziehen um. Dafür werden ihre Nachrichten neu gesendet und die alten gelöscht.", "Panels and open tickets move. Their messages are sent again and the old ones deleted.")}</li>
      <li>{t("Deine Einstellungen bleiben, wie sie sind.", "Your settings stay as they are.")}</li>
      <li>{t("Klappt etwas nicht, bleibt CloudTIX zuständig.", "If something fails, CloudTIX stays in charge.")}</li>
    </ul>
    <Problem>{problem}</Problem>
  </>;
}

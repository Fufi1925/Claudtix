export type Copy = (de: string, en: string) => string;
/** granted → ready → starting → active. `returning` hands the server back to CloudTIX. */
export type CustomBotPhase = "none" | "granted" | "ready" | "starting" | "active" | "error" | "returning";
export type CheckKey = "token" | "intents" | "membership" | "permissions" | "role_position" | "main_bot" | "verify_roles";
export type CustomBotCheck = {
  key: CheckKey; state: "ok" | "warning" | "blocked" | "waiting" | "unused"; names?: string[]; count?: number; reason?: string;
};
export type CustomBotStatus = {
  allowed: boolean;
  /** 2 since the setup separates token and activation. Missing on an older bot. */
  api?: number;
  phase?: CustomBotPhase;
  guild_id?: string;
  application_id?: string | null;
  bot_name?: string | null;
  bot_avatar?: string;
  status?: string;
  enabled?: boolean;
  has_token?: boolean;
  custom_active?: boolean;
  on_server?: boolean;
  invite_url?: string;
  server?: { id: string; name: string; icon: string | null; members: number } | null;
  main_bot?: { name: string; avatar: string };
  hosting_configured?: boolean;
  installation_stage?: number;
  error_code?: string;
  retry_at?: number;
  activated_at?: number;
  panel_report?: string;
  updated_at?: number;
  checks?: CustomBotCheck[];
  passed?: boolean;
};
export type CustomBotServer = { id: string; name: string; icon: string | null; members: number; granted: boolean };

export const DEVELOPER_PORTAL = "https://discord.com/developers/applications";
export const portalBotPage = (applicationId?: string | null) => applicationId ? `${DEVELOPER_PORTAL}/${applicationId}/bot` : DEVELOPER_PORTAL;
/** Pasted tokens often carry spaces or the word Bot. */
export const cleanToken = (value: string) => value.trim().replace(/^Bot\s+/i, "");

export const STEPS = ["intro", "connect", "check", "activate"] as const;
export type Step = (typeof STEPS)[number];
export const stepLabel = (step: Step, t: Copy) => ({
  intro: t("Überblick", "Overview"), connect: t("Bot verbinden", "Connect the bot"),
  check: t("Server prüfen", "Check the server"), activate: t("Aktivieren", "Activate"),
})[step];
/** The first step that is still open for this state. */
export function openStep(status: CustomBotStatus): Step {
  return status.has_token ? "check" : "intro";
}

export function phaseLabel(phase: CustomBotPhase | undefined, t: Copy) {
  return ({
    none: t("Nicht freigegeben", "Not enabled"), granted: t("Freigegeben", "Enabled"), ready: t("Eingerichtet", "Set up"), starting: t("Startet", "Starting"),
    active: t("Aktiv", "Active"), error: t("Gestört", "Disrupted"), returning: t("Wechselt zurück", "Switching back"),
  })[phase || "none"];
}

/** Discord's own names for permissions and intents. */
export const nameOf = (key: string, t: Copy): string => ({
  view_channel: t("Kanäle ansehen", "View Channels"), send_messages: t("Nachrichten senden", "Send Messages"), manage_messages: t("Nachrichten verwalten", "Manage Messages"),
  embed_links: t("Links einbetten", "Embed Links"), attach_files: t("Dateien anhängen", "Attach Files"), read_message_history: t("Nachrichtenverlauf anzeigen", "Read Message History"),
  use_external_emojis: t("Externe Emojis verwenden", "Use External Emojis"), add_reactions: t("Reaktionen hinzufügen", "Add Reactions"), manage_channels: t("Kanäle verwalten", "Manage Channels"),
  manage_roles: t("Rollen verwalten", "Manage Roles"), manage_nicknames: t("Nicknames verwalten", "Manage Nicknames"), manage_webhooks: t("Webhooks verwalten", "Manage Webhooks"),
  manage_guild: t("Server verwalten", "Manage Server"), view_audit_log: t("Audit-Log einsehen", "View Audit Log"), create_instant_invite: t("Einladung erstellen", "Create Invite"),
  kick_members: t("Mitglieder kicken", "Kick Members"), ban_members: t("Mitglieder bannen", "Ban Members"), moderate_members: t("Mitglieder im Timeout", "Timeout Members"),
  connect: t("Verbinden", "Connect"), speak: t("Sprechen", "Speak"), mute_members: t("Mitglieder stummschalten", "Mute Members"), move_members: t("Mitglieder verschieben", "Move Members"),
  manage_threads: t("Threads verwalten", "Manage Threads"), send_messages_in_threads: t("Nachrichten in Threads senden", "Send Messages in Threads"),
  presence: t("Presence Intent", "Presence Intent"), server_members: t("Server Members Intent", "Server Members Intent"), message_content: t("Message Content Intent", "Message Content Intent"),
} as Record<string, string>)[key] || key;

/** What was found and, if something is missing, the one thing to do next. */
export function checkText(check: CustomBotCheck, bot: string, t: Copy): { title: string; text?: string; fix?: "token" | "invite" | "portal" | "roles" } {
  const list = (check.names || []).map((name) => nameOf(name, t)).join(", ");
  const ok = check.state === "ok";
  switch (check.key) {
    case "token": return ok ? { title: t("Token ist gültig", "Token is valid") }
      : { title: t("Token ist ungültig", "Token is invalid"), text: t("Er wurde bei Discord zurückgesetzt. Trage den neuen Token ein.", "It was reset on Discord. Enter the new token."), fix: "token" };
    case "intents": return ok ? { title: t("Alle drei Intents sind an", "All three intents are on") }
      : { title: t("Intents fehlen", "Intents are missing"), text: t(`Schalte im Developer Portal unter Bot ein: ${list}.`, `Turn on under Bot in the Developer Portal: ${list}.`), fix: "portal" };
    case "membership": return ok ? { title: t(`${bot} ist auf dem Server`, `${bot} is on the server`) }
      : { title: t(`${bot} ist noch nicht auf dem Server`, `${bot} is not on the server yet`), text: t("Lade ihn ein. Danach prüfen wir noch einmal.", "Invite it. We check again afterwards."), fix: "invite" };
    case "permissions": return ok ? { title: t("Berechtigungen sind vollständig", "Permissions are complete") }
      : check.state === "waiting" ? { title: t("Berechtigungen", "Permissions"), text: t("Wird geprüft, sobald der Bot auf dem Server ist.", "Checked once the bot is on the server.") }
        : { title: t("Berechtigungen fehlen", "Permissions are missing"), text: t(`Gib der Rolle von ${bot} Administrator oder diese Rechte: ${list}.`, `Give ${bot}’s role Administrator or these permissions: ${list}.`), fix: "invite" };
    case "role_position": return ok ? { title: t("Rolle steht hoch genug", "Role is high enough") }
      : check.state === "waiting" ? { title: t("Position der Rolle", "Role position"), text: t("Wird geprüft, sobald der Bot auf dem Server ist.", "Checked once the bot is on the server.") }
        : { title: t("Rolle steht zu tief", "Role is too low"), text: t(`${bot} kann diese Rollen nicht vergeben: ${(check.names || []).join(", ")}${(check.count || 0) > (check.names || []).length ? " …" : ""}. Schieb seine Rolle darüber.`, `${bot} cannot assign these roles: ${(check.names || []).join(", ")}${(check.count || 0) > (check.names || []).length ? " …" : ""}. Move its role above them.`), fix: "roles" };
    case "main_bot": return ok ? { title: t("CloudTIX bleibt auf dem Server", "CloudTIX stays on the server") }
      : { title: t("CloudTIX fehlt auf dem Server", "CloudTIX is missing on the server"), text: t("Lade CloudTIX wieder ein. Ohne CloudTIX gibt es keine Musik und keine Rollen nach der Verifizierung.", "Invite CloudTIX again. Without it there is no music and no role after verification.") };
    case "verify_roles": return ok ? { title: t("CloudTIX kann die Verify-Rolle vergeben", "CloudTIX can assign the verified role") }
      : check.state === "unused" ? { title: t("Verifizierung ist nicht eingerichtet", "Verification is not set up"), text: t("Hier ist nichts zu tun.", "Nothing to do here.") }
        : check.reason === "permission" ? { title: t("CloudTIX darf keine Rollen vergeben", "CloudTIX may not assign roles"), text: t("Gib der Rolle CloudTIX das Recht „Rollen verwalten“.", "Give the CloudTIX role the Manage Roles permission."), fix: "roles" }
          : check.reason === "missing" ? { title: t("Die Verify-Rolle gibt es nicht mehr", "The verified role no longer exists"), text: t("Wähle unter Verifizierung eine neue Rolle.", "Choose a new role under Verification.") }
            : { title: t("CloudTIX steht unter der Verify-Rolle", "CloudTIX is below the verified role"), text: t(`Schieb die Rolle CloudTIX über: ${(check.names || []).join(", ")}.`, `Move the CloudTIX role above: ${(check.names || []).join(", ")}.`), fix: "roles" };
  }
}

/** One sentence per code from the bot: what happened and what to do next. */
export function problemText(code: string | undefined, t: Copy): string {
  const texts: Record<string, string> = {
    token_format: t("Das ist kein Bot-Token. Kopiere ihn im Developer Portal unter Bot.", "That is not a bot token. Copy it under Bot in the Developer Portal."),
    invalid_token: t("Discord kennt diesen Token nicht. Erzeuge im Developer Portal unter Bot einen neuen.", "Discord does not know this token. Create a new one under Bot in the Developer Portal."),
    main_bot_token: t("Das ist der Token von CloudTIX. Nimm den Token deiner eigenen Anwendung.", "This is CloudTIX’s token. Use the token of your own application."),
    used_by_other_server: t("Dieser Bot gehört schon zu einem anderen Server. Lege für diesen Server eine eigene Anwendung an.", "This bot already belongs to another server. Create a separate application for this server."),
    used_by_music_bot: t("Dieser Bot läuft schon als Musikbot. Nimm eine andere Anwendung.", "This bot already runs as a music bot. Use another application."),
    new_bot_not_ready: t("Der neue Bot kann noch nicht übernehmen. Der bisherige läuft weiter. Behebe die Punkte unten und trage den Token noch einmal ein.", "The new bot cannot take over yet. The current one keeps running. Fix the points below and enter the token again."),
    not_ready: t("Ein Punkt ist noch offen. Es wurde nichts umgestellt.", "One point is still open. Nothing was switched."),
    still_returning: t("CloudTIX übernimmt den Server gerade wieder. Versuche es in einer Minute noch einmal.", "CloudTIX is taking the server back right now. Try again in a minute."),
    rate_limited: t("Discord bittet um eine Pause. Der nächste Versuch startet automatisch.", "Discord asks for a pause. The next attempt starts automatically."),
    discord_unavailable: t("Discord antwortet gerade nicht. Versuche es gleich noch einmal.", "Discord is not responding right now. Try again in a moment."),
    main_bot_missing: t("CloudTIX ist nicht mehr auf dem Server. Lade CloudTIX wieder ein.", "CloudTIX is no longer on the server. Invite CloudTIX again."),
    intents_missing: t("Im Developer Portal fehlt ein Intent. Schalte unter Bot alle drei ein.", "An intent is missing in the Developer Portal. Turn on all three under Bot."),
    disconnected: t("Die Verbindung zum Bot ist abgerissen.", "The connection to the bot was lost."),
    startup_timeout: t("Der Bot war nicht rechtzeitig bereit.", "The bot was not ready in time."),
    startup_failed: t("Der Bot ist beim Start stehen geblieben.", "The bot stopped while starting."),
    features_unavailable: t("Die Module konnten nicht geladen werden.", "The modules could not be loaded."),
    hosting_memory: t("Auf unserem Server ist gerade kein Platz für einen weiteren Bot. Melde dich beim Support.", "Our server has no room for another bot right now. Contact support."),
    hosting_error: t("Unser Server konnte den Bot nicht starten. Melde dich beim Support, wenn es so bleibt.", "Our server could not start the bot. Contact support if this continues."),
    encryption_error: t("Der Token kann gerade nicht sicher gespeichert werden. Melde dich beim Support.", "The token cannot be stored securely right now. Contact support."),
  };
  return texts[code || ""] || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again.");
}

/** Errors of the setup carry a code, never Discord's answer. */
export function problemOf(error: unknown): { code: string; checks?: CustomBotCheck[]; invite_url?: string; name?: string } {
  const data = (error as { data?: unknown })?.data;
  if (data && typeof data === "object" && "code" in data) return data as { code: string };
  return { code: "" };
}

export function movedPanels(report?: string): { moved: number; failed: number } {
  try { const data = JSON.parse(report || "{}"); return { moved: Number(data.moved) || 0, failed: Number(data.failed) || 0 }; } catch { return { moved: 0, failed: 0 }; }
}

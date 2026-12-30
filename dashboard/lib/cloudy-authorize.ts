/** Browser side of the server check before Cloudy opens or changes something. */
import type { CloudyWrite } from "./cloudy-policy";

export class CloudyDenied extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = "CloudyDenied";
  }
  /** Missing permission, in contrast to a connection problem. */
  get forbidden() {
    return ["guild", "admin", "banned", "readonly", "origin"].includes(this.code);
  }
}
const MESSAGES: Record<string, [string, string]> = {
  signed_out: ["Deine Sitzung ist abgelaufen. Melde dich neu an und frag mich dann noch einmal. Es wurde nichts geändert.", "Your session has expired. Sign in again and then ask me once more. Nothing was changed."],
  guild: ["Für diesen Server fehlt dir die Berechtigung. Dafür brauchst du „Server verwalten“ oder eine Dashboard-Freigabe.", "You don’t have permission for this server. You need “Manage Server” or dashboard access."],
  admin: ["Dieser Bereich ist nur für das Dashboard-Team. Dein Konto hat dafür keine Berechtigung.", "This area is for the dashboard team only. Your account has no permission for it."],
  banned: ["Dein Konto ist für das Dashboard gesperrt.", "Your account is blocked from the dashboard."],
  readonly: ["Der Support-Server ist schreibgeschützt.", "The support server is read-only."],
  invalid: ["Diese Aktion gehört nicht zu dem, was ich ausführen darf.", "This action isn’t one I’m allowed to run."],
  unavailable: ["Ich konnte deine Berechtigung gerade nicht prüfen. Versuche es gleich noch einmal. Es wurde nichts geändert.", "I couldn’t check your permission right now. Please try again shortly. Nothing was changed."],
};
export const cloudyDenialMessage = (code: string, en: boolean) => (MESSAGES[code] || MESSAGES.unavailable)[en ? 1 : 0];

export type CloudyAuthorization = { confirm: boolean; ticket?: string };

/** Fails closed: without a clear answer nothing is opened or changed. */
export async function authorizeCloudy(
  input: { path?: string; writes?: ReadonlyArray<CloudyWrite>; review?: boolean; confirmed?: boolean; release?: boolean },
  signal: AbortSignal,
  en: boolean,
): Promise<CloudyAuthorization> {
  const fail = (code: string) => new CloudyDenied(code, cloudyDenialMessage(code, en));
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal.aborted) cancel();
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 12_000);
  try {
    let response: Response, body: Record<string, unknown> | null;
    try {
      response = await fetch("/api/cloudy/authorize", {
        method: "POST", credentials: "same-origin", cache: "no-store", signal: controller.signal,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      body = await response.json().catch(() => null);
    } catch (error) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      throw fail("unavailable");
    }
    if (!response.ok || body?.allowed !== true)
      throw fail(typeof body?.code === "string" ? body.code : response.status === 401 ? "signed_out" : "unavailable");
    return { confirm: body.confirm === true, ...(typeof body.ticket === "string" ? { ticket: body.ticket } : {}) };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

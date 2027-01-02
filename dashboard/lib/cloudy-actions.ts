import {
  cloudyFieldRule,
  normalizeCloudyIntent,
  fuzzyCloudyMatches,
  uniqueCloudyMatch,
  type CloudyIntent,
  type CloudyGuild,
  type CloudyNameCandidate,
} from "./cloudy-intent";
import {
  GUILD_MODULE_LABELS_DE,
  GUILD_MODULE_LABELS_EN,
} from "./guild-modules";
import { authorizeCloudy, cloudyDenialMessage } from "./cloudy-authorize";
import type { CloudyWrite } from "./cloudy-policy";
import {
  notifyCloudySettingsSaved,
  notifyCloudySettingsFailed,
  observeCloudySettingsState,
} from "./cloudy-events";

type Values = Record<string, unknown>;
type Step = {
  path: string;
  method: "PATCH" | "POST";
  body: Values;
  readPath?: string;
  before?: Values;
  module?: string;
  label: string;
  memberId?: string;
  action?: string;
};
export type CloudyActionProposal = {
  id: string;
  guild: CloudyGuild;
  items: { label: string; before: string; after: string }[];
  steps: Step[];
  /** The server's decision: this plan needs an explicit yes. */
  confirm: boolean;
  /** Every requested value is already set, so nothing has to be written. */
  unchanged: boolean;
  createdAt: number;
  expiresAt: number;
};
export class CloudyActionClarification extends Error {
  constructor(
    public question: string,
    public choices: (CloudyNameCandidate & {
      kind: "channel" | "role" | "member";
      module?: string;
      field?: string;
      query?: string;
    })[] = [],
  ) {
    super(question);
  }
}
export type CloudyActionResult = {
  status: "complete" | "partial" | "failed" | "cancelled" | "unknown";
  steps: { label: string; status: string; message: string }[];
  message: string;
};

class RequestFailure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
async function request(
  path: string,
  signal: AbortSignal,
  method = "GET",
  body?: Values,
  ticket?: string,
): Promise<Values | Values[]> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal.aborted) cancel();
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 20_000);
  try {
    const response = await fetch(`/api/bot${path}`, {
      method,
      signal: controller.signal,
      credentials: "same-origin",
      cache: "no-store",
      ...(body
        ? {
            headers: {
              "Content-Type": "application/json",
              ...(ticket ? { "X-Cloudy-Ticket": ticket } : {}),
            },
            body: JSON.stringify(body),
          }
        : {}),
    });
    // Some established response schemas still return IDs as JSON integers.
    // Preserve these known ID fields before JSON.parse can round a snowflake.
    // The expression cannot match escaped text inside a JSON string.
    const text = await response.text();
    let data: any = null;
    try {
      data = JSON.parse(
        text.replace(
          /("(?:guild_id|user_id|id|panel_channel|logging_channel|closed_category|panel_message)"\s*:\s*)(\d{15,22})(?=\s*[,}])/g,
          '$1"$2"',
        ),
      );
    } catch {
      /* A malformed response is handled below. */
    }
    if (response.status === 401 && method === "GET")
      throw new RequestFailure(401, cloudyDenialMessage("signed_out", document.documentElement.lang === "en"));
    if (!response.ok)
      throw new RequestFailure(
        response.status,
        typeof data?.detail === "string"
          ? data.detail.slice(0, 300)
          : `HTTP ${response.status}`,
      );
    if (!data || typeof data !== "object") throw new Error("Invalid response");
    if (data.status === "error" || data.status === "failed")
      throw new RequestFailure(
        400,
        String(data.result || data.detail || "Rejected"),
      );
    return data;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
const display = (value: unknown, en: boolean): string =>
  value == null
    ? en
      ? "Not set"
      : "Nicht gesetzt"
    : typeof value === "boolean"
      ? value
        ? en
          ? "On"
          : "An"
        : en
          ? "Off"
          : "Aus"
      : Array.isArray(value)
        ? value.join(", ") || "—"
        : String(value);
const writesOf = (steps: ReadonlyArray<Step>): CloudyWrite[] =>
  steps.map(({ path, method, body }) => ({ path, method, body }));
const same = (left: unknown, right: unknown) =>
  JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
const pathFor = (id: string, module: string, enabled: boolean): string => {
  if (enabled && module === "antinuke") return `/antinuke/${id}`;
  if (enabled && module === "automod") return `/automod/${id}`;
  if (enabled && !["verification", "leveling"].includes(module))
    return `/guilds/${id}/modules/${module}`;
  if (module === "leveling") return `/leveling/${id}`;
  if (module === "verification") return `/verify/${id}`;
  if (module === "server-stats") return `/server-stats/${id}`;
  return `/guilds/${id}/${module}`;
};
function readField(snapshot: Values, field: string): unknown {
  let value = snapshot[field];
  if (
    (field === "enabled" ||
      field === "status" ||
      ["thumbnail_enabled", "delete_command_message", "stack_roles"].includes(
        field,
      )) &&
    (value === 0 || value === 1)
  )
    value = Boolean(value);
  return value;
}
const prepared = new WeakMap<
  CloudyActionProposal,
  { steps: Step[]; guild: CloudyGuild; confirm: boolean; expiresAt: number }
>();
const submitted = new WeakSet<CloudyActionProposal>();
function lockProposal(proposal: CloudyActionProposal): CloudyActionProposal {
  // Execution uses this private copy. A caller cannot inject a path or alter a
  // reviewed payload, even by mutating the public display object afterwards.
  const steps = structuredClone(proposal.steps);
  prepared.set(proposal, {
    steps,
    guild: { ...proposal.guild },
    confirm: proposal.confirm,
    expiresAt: proposal.expiresAt,
  });
  return proposal;
}
const FIELD_NAMES: Record<string, [string, string]> = {
  enabled: ["Aktivierung", "Enabled"],
  panel_channel: ["Panelkanal", "Panel channel"],
  logging_channel: ["Logkanal", "Log channel"],
  closed_category: ["Archivkategorie", "Closed category"],
  panel_type: ["Paneltyp", "Panel type"],
  embed_title: ["Titel", "Title"],
  embed_description: ["Beschreibung", "Description"],
  embed_color: ["Farbe", "Colour"],
  prefix: ["Befehlspräfix", "Command prefix"],
  min_xp: ["Minimale XP", "Minimum XP"],
  max_xp: ["Maximale XP", "Maximum XP"],
  cooldown_seconds: ["XP-Abstand in Sekunden", "XP cooldown in seconds"],
  channel_id: ["Kanal", "Channel"],
  welcome_message: ["Willkommenstext", "Welcome message"],
  humans_enabled: ["Mitglieder", "Members"],
  bots_enabled: ["Bots", "Bots"],
  boosts_enabled: ["Boosts", "Boosts"],
  online_enabled: ["Online", "Online"],
  roles_enabled: ["Rollen", "Roles"],
  channels_enabled: ["Kanäle", "Channels"],
};

export async function prepareCloudyActions(
  intent: CloudyIntent,
  guild: CloudyGuild,
  signal: AbortSignal,
  language: string,
): Promise<CloudyActionProposal> {
  const en = language === "en";
  if (guild.id === "1530378233579704370") throw new Error(en ? "The support server is read-only." : "Der Support-Server ist schreibgeschützt.");
  const normalized = normalizeCloudyIntent(intent);
  if (!normalized || !guild.can_open || !/^\d{15,22}$/.test(guild.id))
    throw new Error(
      en
        ? "Choose a server you can manage."
        : "Wähle einen Server, den du verwalten darfst.",
    );
  intent = normalized;
  if (intent.question) throw new CloudyActionClarification(intent.question);
  const steps: Step[] = [],
    items: CloudyActionProposal["items"] = [];
  if (intent.kind === "moderate" && intent.moderation) {
    const action = intent.moderation;
    if (!action.reason)
      throw new CloudyActionClarification(
        en
          ? "What reason should I record?"
          : "Welchen Grund soll ich eintragen?",
      );
    if (action.action === "mute" && !action.duration_minutes)
      throw new CloudyActionClarification(
        en
          ? "How many minutes should the timeout last?"
          : "Wie viele Minuten soll der Timeout dauern?",
      );
    const response = (await request(
      `/moderation/${guild.id}/members/search?q=${encodeURIComponent(action.member_query)}&limit=50`,
      signal,
    )) as Values;
    const candidates = (
      Array.isArray(response.members) ? response.members : []
    ).map((member: Values) => ({
      id: String(member.id),
      name: String(member.display_name || member.name),
      aliases: [String(member.name || "")],
    }));
    const matches = fuzzyCloudyMatches(action.member_query, candidates);
    const member = uniqueCloudyMatch(matches);
    if (!member)
      throw new CloudyActionClarification(
        en
          ? "Which member do you mean? Choose the exact person, or provide their ID."
          : "Welches Mitglied meinst du? Wähle die genaue Person oder nenne ihre ID.",
        matches.map(({ item }) => ({ ...item, kind: "member" })),
      );
    const names = {
      ban: ["Bannen", "Ban"],
      kick: ["Kicken", "Kick"],
      mute: ["Timeout", "Timeout"],
      unmute: ["Timeout aufheben", "Remove timeout"],
      warn: ["Verwarnen", "Warn"],
    };
    const label = `${names[action.action][en ? 1 : 0]}: ${member.name} (${member.id})`;
    items.push({
      label,
      before: "—",
      after: `${action.reason}${action.action === "mute" ? ` · ${action.duration_minutes} min` : ""}`,
    });
    steps.push(
      action.action === "warn"
        ? {
            path: `/moderation/${guild.id}/warnings`,
            method: "POST",
            body: { user_id: member.id, reason: action.reason },
            label,
            memberId: member.id,
            action: action.action,
          }
        : {
            path: "/admin/member-action",
            method: "POST",
            body: {
              guild_id: guild.id,
              user_id: member.id,
              action: action.action,
              reason: action.reason,
              ...(action.action === "mute"
                ? { duration_minutes: action.duration_minutes }
                : {}),
            },
            label,
            memberId: member.id,
            action: action.action,
          },
    );
  } else if (intent.kind === "configure" && intent.changes?.length) {
    let channels: Values[] | undefined, roles: Values[] | undefined;
    const grouped = new Map<string, Step>();
    for (const change of intent.changes) {
      const rule = cloudyFieldRule(change.module, change.field);
      if (!rule) throw new Error("Unsupported setting");
      let value: unknown = change.value;
      let shown = display(value, en);
      if (
        ["channel", "category", "role", "roles"].includes(rule.kind) &&
        value !== null
      ) {
        const isRole = rule.kind === "role" || rule.kind === "roles";
        if (isRole && !roles)
          roles = (await request(
            `/guilds/${guild.id}/roles`,
            signal,
          )) as Values[];
        if (!isRole && !channels)
          channels = (await request(
            `/guilds/${guild.id}/channels`,
            signal,
          )) as Values[];
        const source = (isRole ? roles! : channels!).filter((entry) =>
          isRole
            ? entry.id !== guild.id &&
              entry.managed !== true &&
              (typeof entry.bot_top_position !== "number" ||
                Number(entry.position) < entry.bot_top_position)
            : rule.kind === "category"
              ? Number(entry.type) === 4
              : [0, 5].includes(Number(entry.type)),
        );
        const resolved: string[] = [],
          names: string[] = [];
        for (const query of Array.isArray(value) ? value : [String(value)]) {
          const matches = fuzzyCloudyMatches(
            query.replace(/^[@#]/, ""),
            source.map((entry) => ({
              id: String(entry.id),
              name: String(entry.name),
            })),
          );
          const found = uniqueCloudyMatch(matches);
          if (!found)
            throw new CloudyActionClarification(
              en
                ? `Which ${isRole ? "role" : "channel"} is “${query}”?`
                : `${isRole ? "Welche Rolle" : "Welcher Kanal"} entspricht „${query}“?`,
              matches.map(({ item }) => ({
                ...item,
                kind: isRole ? "role" : "channel",
                module: change.module,
                field: change.field,
                query,
              })),
            );
          resolved.push(found.id);
          names.push(`${found.name} (${found.id})`);
        }
        value = rule.kind === "roles" ? [...new Set(resolved)] : resolved[0];
        shown = names.join(", ");
      }
      const path = pathFor(guild.id, change.module, change.field === "enabled");
      let step = grouped.get(path);
      if (!step) {
        const snapshot = (await request(path, signal)) as Values;
        observeCloudySettingsState(path, snapshot);
        const label =
          (en ? GUILD_MODULE_LABELS_EN : GUILD_MODULE_LABELS_DE)[
            change.module
          ] || change.module;
        step = {
          path,
          readPath: path,
          method: change.module === "prefix" ? "POST" : "PATCH",
          body: {},
          before: {},
          module: change.module,
          label,
        };
        // Store only fields explicitly requested, rather than unrelated configuration.
        Object.defineProperty(step, "snapshot", { value: snapshot });
        grouped.set(path, step);
      }
      const snapshot = (step as Step & { snapshot: Values }).snapshot;
      const field =
        change.module === "antinuke" && change.field === "enabled"
          ? "status"
          : change.field;
      step.before![field] = readField(snapshot, field);
      step.body[field] = value;
      items.push({
        label: `${step.label} · ${(FIELD_NAMES[change.field] || [change.field, change.field])[en ? 1 : 0]}`,
        before: display(readField(snapshot, field), en),
        after: shown,
      });
      // These systems have an established native master switch in addition to
      // the dashboard gate. Verification synchronizes its gate in native PATCH.
      if (
        change.field === "enabled" &&
        ["antinuke", "automod", "leveling"].includes(change.module)
      ) {
        const gatePath = `/guilds/${guild.id}/modules/${change.module}`;
        const gateSnapshot = (await request(gatePath, signal)) as Values;
        observeCloudySettingsState(gatePath, gateSnapshot);
        const gate = {
          path: gatePath,
          readPath: gatePath,
          method: "PATCH" as const,
          body: { enabled: value },
          before: { enabled: readField(gateSnapshot, "enabled") },
          module: change.module,
          label: `${step.label} · ${en ? "Module switch" : "Modulschalter"}`,
        };
        grouped.set(gatePath, gate);
        items.push({
          label: gate.label,
          before: display(gate.before.enabled, en),
          after: display(value, en),
        });
      }
    }
    // Disabling the gate first pauses a system before its native settings change;
    // enabling it last avoids starting with half-prepared native settings.
    steps.push(
      ...[...grouped.values()].sort((a, b) => {
        const priority = (step: Step) =>
          step.path.includes("/modules/")
            ? step.body.enabled === false
              ? -1
              : 1
            : 0;
        return priority(a) - priority(b);
      }),
    );
    const xp = grouped.get(`/leveling/${guild.id}`);
    if (xp) {
      const snapshot = (xp as Step & { snapshot: Values }).snapshot;
      if (
        Number(xp.body.min_xp ?? snapshot.min_xp) >
        Number(xp.body.max_xp ?? snapshot.max_xp)
      )
        throw new CloudyActionClarification(
          en
            ? "Minimum XP must not exceed maximum XP."
            : "Die minimalen XP dürfen die maximalen XP nicht überschreiten.",
        );
      if (xp.body.min_xp !== undefined || xp.body.max_xp !== undefined) {
        // A concurrent change to the other boundary must not be silently fixed
        // by leveling_store.normalise when this partial PATCH is applied.
        xp.before!.min_xp = snapshot.min_xp;
        xp.before!.max_xp = snapshot.max_xp;
      }
    }
  } else
    throw new CloudyActionClarification(
      en
        ? "Which setting and value should I prepare?"
        : "Welche Einstellung und welchen Wert soll ich vorbereiten?",
    );
  const unchanged =
    intent.kind === "configure" &&
    steps.every((step) =>
      Object.keys(step.body).every((key) => same(step.before?.[key], step.body[key])),
    );
  // The server checks the resolved writes, not the sentence or the AI's plan.
  const { confirm } = unchanged
    ? { confirm: false }
    : await authorizeCloudy({ writes: writesOf(steps), review: intent.review === true }, signal, en);
  const now = Date.now();
  return lockProposal({
    id: crypto.randomUUID(),
    guild: { ...guild },
    items,
    steps,
    confirm,
    unchanged,
    createdAt: now,
    expiresAt: now + 120_000,
  });
}

// A proposal may be submitted once. An uncertain write must never be retried automatically.
export async function executeCloudyActions(
  proposal: CloudyActionProposal,
  signal: AbortSignal,
  language: string,
  confirmed = false,
): Promise<CloudyActionResult> {
  const en = language === "en";
  const plan = prepared.get(proposal);
  if (plan?.guild.id === "1530378233579704370") throw new Error(en ? "The support server is read-only." : "Der Support-Server ist schreibgeschützt.");
  if (!plan || submitted.has(proposal) || Date.now() > plan.expiresAt)
    throw new Error(
      en
        ? "This proposal has expired or was already submitted. Prepare it again."
        : "Dieser Vorschlag ist abgelaufen oder wurde bereits ausgeführt. Bereite ihn neu vor.",
    );
  if (plan.confirm && !confirmed)
    throw new Error(en ? "Please confirm this change first." : "Bestätige diese Änderung bitte zuerst.");
  submitted.add(proposal);
  // Rechecks session and access now and releases exactly these writes.
  const { ticket } = await authorizeCloudy(
    { writes: writesOf(plan.steps), confirmed, release: true, review: plan.confirm },
    signal,
    en,
  );
  if (!ticket) throw new Error(cloudyDenialMessage("unavailable", en));
  const results: CloudyActionResult["steps"] = [];
  let uncertain = false;
  for (const step of plan.steps) {
    if (signal.aborted) {
      results.push({
        label: step.label,
        status: "cancelled",
        message: en
          ? "Cancelled before sending."
          : "Vor dem Senden abgebrochen.",
      });
      break;
    }
    let sent = false,
      accepted = false;
    try {
      if (step.readPath) {
        const current = (await request(step.readPath, signal)) as Values;
        if (
          Object.keys(step.before!).some(
            (key) =>
              !same(readField(current, key), step.before![key]),
          )
        )
          throw new RequestFailure(
            409,
            en
              ? "The setting changed. Prepare a fresh proposal."
              : "Die Einstellung hat sich geändert. Bereite einen neuen Vorschlag vor.",
          );
      } else if (step.memberId) {
        // Re-resolve the confirmed ID, never run moderation against a fresh
        // approximate name match that might now identify somebody else.
        const lookup = (await request(
          `/moderation/${plan.guild.id}/members/search?q=${step.memberId}&limit=1`,
          signal,
        )) as Values;
        if (
          !Array.isArray(lookup.members) ||
          !lookup.members.some(
            (entry: Values) => String(entry.id) === step.memberId,
          )
        )
          throw new RequestFailure(
            409,
            en
              ? "The selected member is no longer available."
              : "Das ausgewählte Mitglied ist nicht mehr verfügbar.",
          );
      }
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      sent = true;
      const response = (await request(
        step.path,
        signal,
        step.method,
        step.body,
        ticket,
      )) as Values;
      accepted = true;
      if (step.readPath) {
        const saved = (await request(step.readPath, signal)) as Values;
        if (
          Object.keys(step.body).some(
            (key) => !same(readField(saved, key), step.body[key]),
          )
        )
          throw new Error(
            en
              ? "Saved values could not be verified."
              : "Gespeicherte Werte konnten nicht bestätigt werden.",
          );
        if (step.module === "verification" && step.body.enabled !== undefined) {
          const gate = (await request(
            `/guilds/${plan.guild.id}/modules/verification`,
            signal,
          )) as Values;
          if (!same(readField(gate, "enabled"), step.body.enabled))
            throw new Error(
              en
                ? "The verification module switch could not be verified."
                : "Der Verifizierungs-Modulschalter konnte nicht bestätigt werden.",
            );
        }
        notifyCloudySettingsSaved(step.path, step.method, step.body);
        if (
          step.body.enabled !== undefined &&
          (step.path.includes("/modules/") || step.module === "verification")
        )
          window.dispatchEvent(
            new CustomEvent("guild-module-state", {
              detail: {
                guildId: plan.guild.id,
                module: step.module,
                enabled: step.body.enabled,
              },
            }),
          );
      } else if (step.memberId) {
        if (
          response.status !== "success" ||
          String(response.user_id) !== step.memberId ||
          (step.action === "warn"
            ? !Number.isSafeInteger(response.count) ||
              Number(response.count) < 1
            : String(response.guild_id) !== plan.guild.id ||
              response.action !== step.action ||
              typeof response.result !== "string")
        )
          throw new Error(
            en
              ? "The moderation result could not be verified."
              : "Das Moderationsergebnis konnte nicht bestätigt werden.",
          );
      }
      results.push({
        label: step.label,
        status: "complete",
        message: en ? "Confirmed by the server." : "Vom Server bestätigt.",
      });
    } catch (error) {
      uncertain =
        sent &&
        (accepted || !(error instanceof RequestFailure) || error.status >= 500);
      const message = uncertain
        ? en
          ? "The result is uncertain. Check the dashboard before retrying."
          : "Das Ergebnis ist unklar. Prüfe das Dashboard, bevor du es erneut versuchst."
        : error instanceof RequestFailure && error.status === 401
          ? cloudyDenialMessage("signed_out", en)
          : error instanceof Error
          ? error.message
          : en
            ? "Action failed."
            : "Aktion fehlgeschlagen.";
      if (step.readPath)
        notifyCloudySettingsFailed(
          step.path,
          step.method,
          error instanceof RequestFailure ? error.status : 0,
        );
      results.push({
        label: step.label,
        status: uncertain ? "unknown" : signal.aborted ? "cancelled" : "failed",
        message,
      });
      break;
    }
  }
  const complete = results.filter((item) => item.status === "complete").length;
  const status = uncertain
    ? "unknown"
    : complete === plan.steps.length
      ? "complete"
      : complete > 0
        ? "partial"
        : signal.aborted
          ? "cancelled"
          : "failed";
  const message = en
    ? `${complete}/${plan.steps.length} actions confirmed.${status !== "complete" ? " Remaining actions were not sent." : ""}`
    : `${complete}/${plan.steps.length} Aktionen bestätigt.${status !== "complete" ? " Weitere Aktionen wurden nicht gesendet." : ""}`;
  return { status, steps: results, message };
}

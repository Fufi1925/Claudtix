import type { Copy } from "@/lib/community-events";

/** The settings tab. Keys, limits and effects belong to bot/utils/guild_settings.py. */
export const WARN_ACTIONS = ["none", "mute", "kick", "ban"] as const;
export type WarnAction = (typeof WARN_ACTIONS)[number];
export type Behaviour = Readonly<{
  prefix: string;
  mention_prefix_response: boolean; delete_command_messages: boolean; delete_command_delay: number; command_cooldown: number; disabled_commands: string;
  dm_mod_actions: boolean; require_reason_moderation: boolean; protect_admin_roles: boolean; mod_log_channel: string;
  warn_threshold: number; warn_action: WarnAction; warn_mute_minutes: number;
  embed_color: string; compact_embeds: boolean; show_command_footer: boolean;
  same_voice_only: boolean; dj_role: string; queue_limit: number;
}>;
export type SettingKey = keyof Behaviour;
export const DEFAULTS: Behaviour = {
  prefix: ">",
  mention_prefix_response: true, delete_command_messages: false, delete_command_delay: 0, command_cooldown: 0, disabled_commands: "",
  dm_mod_actions: true, require_reason_moderation: false, protect_admin_roles: true, mod_log_channel: "",
  warn_threshold: 0, warn_action: "none", warn_mute_minutes: 60,
  embed_color: "", compact_embeds: false, show_command_footer: true,
  same_voice_only: true, dj_role: "", queue_limit: 0,
};
export const LIMITS = { delete_command_delay: [0, 60], command_cooldown: [0, 60], warn_threshold: [0, 20], warn_mute_minutes: [1, 40320], queue_limit: [0, 500] } as const;

export const SETTINGS_STEPS = ["commands", "moderation", "messages"] as const;
export type SettingsStep = (typeof SETTINGS_STEPS)[number];
export const STEP_KEYS: Readonly<Record<SettingsStep, readonly SettingKey[]>> = {
  commands: ["prefix", "mention_prefix_response", "delete_command_messages"],
  moderation: ["dm_mod_actions", "require_reason_moderation", "protect_admin_roles", "mod_log_channel"],
  messages: ["embed_color", "compact_embeds", "show_command_footer"],
};
/** Everything below "Advanced settings". */
export const ADVANCED_KEYS: readonly SettingKey[] = ["delete_command_delay", "command_cooldown", "disabled_commands", "warn_threshold", "warn_action", "warn_mute_minutes", "same_voice_only", "dj_role", "queue_limit"];

export type BehaviourState = Readonly<{
  settings: Behaviour; defaults: Behaviour;
  /** False while the bot runs a version where many of these settings had no effect. */
  current: boolean;
  commands: readonly string[];
  problems: ReadonlyArray<Readonly<{ key: SettingKey; text: readonly [string, string] }>>;
  setup: Readonly<{ step: SettingsStep | null; done: boolean; configured: boolean }> | null;
  checkedAt: number | null;
}>;

const fits = (key: SettingKey, value: unknown) => typeof value === typeof DEFAULTS[key];
export function readBehaviour(raw: any): BehaviourState {
  const settings: Record<string, unknown> = { ...DEFAULTS };
  for (const entry of Array.isArray(raw?.settings) ? raw.settings : []) if (entry?.key in DEFAULTS && fits(entry.key, entry.value)) settings[entry.key] = entry.value;
  const defaults = { ...DEFAULTS, prefix: typeof raw?.default_prefix === "string" ? raw.default_prefix : ">" };
  settings.prefix = typeof raw?.prefix === "string" ? raw.prefix : defaults.prefix;
  if (!WARN_ACTIONS.includes(settings.warn_action as WarnAction)) settings.warn_action = "none";
  const setup = raw?.setup;
  return {
    settings: settings as Behaviour, defaults, current: Boolean(setup),
    commands: Array.isArray(raw?.commands) ? raw.commands.filter((name: unknown) => typeof name === "string") : [],
    problems: (Array.isArray(raw?.problems) ? raw.problems : []).filter((entry: any) => entry?.key in DEFAULTS).map((entry: any) => ({ key: entry.key, text: [String(entry.de), String(entry.en)] as const })),
    setup: setup ? { step: SETTINGS_STEPS.includes(setup.step) ? setup.step : null, done: setup.done === true, configured: setup.configured === true } : null,
    checkedAt: typeof raw?.checked_at === "number" ? raw.checked_at : null,
  };
}

export const changedKeys = (value: Behaviour, defaults: Behaviour): SettingKey[] => (Object.keys(DEFAULTS) as SettingKey[]).filter((key) => value[key] !== defaults[key]);
export const commandList = (value: string): string[] => value.split(",").map((name) => name.trim().toLowerCase()).filter(Boolean);

/** Everything that can be checked before the bot is asked. */
export function settingProblem(key: SettingKey, value: Behaviour, commands: readonly string[], saved: Behaviour, t: Copy): string | null {
  if (key === "prefix") {
    if (!value.prefix) return t("Ohne Präfix erkennt CloudTIX keine Textbefehle.", "Without a prefix CloudTIX cannot recognise text commands.");
    if (/\s/.test(value.prefix)) return t("Bitte ohne Leerzeichen.", "No spaces, please.");
    return value.prefix.length > 10 ? t("Höchstens 10 Zeichen.", "10 characters at most.") : null;
  }
  if (key in LIMITS) {
    const [low, high] = LIMITS[key as keyof typeof LIMITS], number = value[key] as number;
    return Number.isInteger(number) && number >= low && number <= high ? null : t(`Erlaubt sind ${low} bis ${high}.`, `Choose ${low} to ${high}.`);
  }
  if (key === "disabled_commands" && commands.length) {
    const known = new Set([...commands, ...commandList(saved.disabled_commands)]), wrong = commandList(value.disabled_commands).find((name) => !known.has(name));
    return wrong ? t(`Den Befehl „${wrong}“ gibt es nicht.`, `There is no command called “${wrong}”.`) : null;
  }
  return null;
}
export const firstProblem = (value: Behaviour, state: BehaviourState, t: Copy): { key: SettingKey; text: string } | null => {
  for (const key of Object.keys(DEFAULTS) as SettingKey[]) {
    const text = settingProblem(key, value, state.commands, state.settings, t);
    if (text) return { key, text };
  }
  return null;
};

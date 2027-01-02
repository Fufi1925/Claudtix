/** Server language, prefix and the guided setup. The bot stores all of it, see bot/utils/guild_locale.py. */
export type SetupLanguage = "en" | "de";
export const SETUP_STEPS = ["language", "welcome", "roles", "protection", "logs", "tickets"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export type OptionalStep = Exclude<SetupStep, "language">;
export type SetupProgress = Readonly<{ started: boolean; finished: boolean; step: SetupStep | null; skipped: readonly OptionalStep[] }>;
export type ProgressPatch = { step?: SetupStep; skip?: OptionalStep; unskip?: OptionalStep; finished?: boolean };
export interface GuildSetup {
  guild_id: string; language: SetupLanguage; prefix: string;
  /** This account has answered or postponed the language question. */
  seen: boolean;
  /** Missing while an older bot is running. */
  language_set?: boolean;
  progress?: SetupProgress;
}
export type Copy = (de: string, en: string) => string;
export type ModuleState = Readonly<{ key: string; configured: boolean; enabled: boolean }>;
export type StepState = "done" | "skipped" | "open";

export const NO_PROGRESS: SetupProgress = { started: false, finished: false, step: null, skipped: [] };
/** status: key in the module overview. page: path and module switch. */
export const STEP_MODULE: Record<OptionalStep, { status: string; page: string }> = {
  welcome: { status: "welcome", page: "welcome" },
  roles: { status: "autorole", page: "autorole" },
  protection: { status: "automod", page: "automod" },
  logs: { status: "logging", page: "logging" },
  tickets: { status: "tickets", page: "tickets" },
};

/** An older bot does not say whether somebody chose. German is never a default, and nobody is asked twice. */
export const languageSet = (setup: GuildSetup) => setup.language_set ?? (setup.seen || setup.language === "de");

export function applyProgress(current: SetupProgress, patch: ProgressPatch): SetupProgress {
  return {
    started: true,
    finished: patch.finished ?? current.finished,
    step: patch.step ?? current.step,
    skipped: SETUP_STEPS.filter((step): step is OptionalStep => step !== "language" && step !== patch.unskip && (current.skipped.includes(step) || step === patch.skip)),
  };
}

/** What counts is the module itself, so a step set up elsewhere is done here as well. */
export function stepStates(setup: GuildSetup, progress: SetupProgress, modules: readonly ModuleState[]): Record<SetupStep, StepState> {
  return Object.fromEntries(SETUP_STEPS.map((step) => {
    const done = step === "language" ? languageSet(setup) : Boolean(modules.find((module) => module.key === STEP_MODULE[step].status)?.configured);
    return [step, done ? "done" : step !== "language" && progress.skipped.includes(step) ? "skipped" : "open"];
  })) as Record<SetupStep, StepState>;
}

/** The next open step after this one; earlier open ones come last. */
export function nextStep(states: Record<SetupStep, StepState>, after: SetupStep | null = null): SetupStep | null {
  const start = after ? SETUP_STEPS.indexOf(after) + 1 : 0;
  return [...SETUP_STEPS.slice(start), ...SETUP_STEPS.slice(0, start)].find((step) => step !== after && states[step] === "open") ?? null;
}

export type SetupView = "intro" | "overview" | SetupStep;
/** Where the page opens. Servers that were set up long ago go straight to the overview. */
export function firstView(progress: SetupProgress, states: Record<SetupStep, StepState>): SetupView {
  if (progress.finished) return "overview";
  const configured = SETUP_STEPS.some((step) => step !== "language" && states[step] === "done");
  if (!progress.started) return configured ? "overview" : "intro";
  return progress.step && states[progress.step] === "open" ? progress.step : nextStep(states, progress.step) ?? "overview";
}

/** True as long as the overview should offer to continue. Not while the language question covers it. */
export const setupWaiting = (setup: GuildSetup | null | undefined, activeModules: number) =>
  Boolean(setup?.progress && (setup.seen || languageSet(setup)) && !setup.progress.finished && (setup.progress.started || activeModules === 0));

export const validPrefix = (prefix: string) => prefix.length > 0 && prefix.length <= 10 && !/\s/.test(prefix);

/** One sentence that says what to do next. Messages of the bot are already translated. */
export function setupProblem(error: unknown, t: Copy): string {
  const { status, message, name, rawDetail } = (error ?? {}) as { status?: number; message?: string; name?: string; rawDetail?: string };
  if (status === 401) return t("Deine Anmeldung ist abgelaufen. Melde dich neu an.", "Your session has expired. Sign in again.");
  // The bot answers 403 as well, for example when it may not write in a channel. Its own words help more.
  if (status === 403 && (!message || /Manage Server|settings\.edit|not a member/i.test(rawDetail ?? message))) return t("Dafür brauchst du auf diesem Server das Recht „Server verwalten“.", "You need the “Manage Server” permission on this server.");
  if (name === "TimeoutError" || (status && status >= 500)) return t("Der Bot antwortet gerade nicht. Versuche es gleich noch einmal.", "The bot is not responding right now. Try again in a moment.");
  if (!status && (error instanceof TypeError || !message)) return t("Keine Verbindung. Prüfe dein Internet und versuche es noch einmal.", "No connection. Check your internet and try again.");
  return message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again.");
}

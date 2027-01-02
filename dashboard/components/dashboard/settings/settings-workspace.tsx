"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { EventHero, LoadFailed, Notice } from "@/components/dashboard/event-message";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { Fold } from "@/components/dashboard/server-stats/stats-parts";
import { useGuildSetup } from "@/components/dashboard/setup/setup-boundary";
import { useEventModule } from "@/components/dashboard/use-event-module";
import { api } from "@/lib/api";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import { ADVANCED_KEYS, changedKeys, firstProblem, readBehaviour, SETTINGS_STEPS, STEP_KEYS, type Behaviour, type BehaviourState, type SettingKey, type SettingsStep } from "@/lib/guild-behaviour";
import { needsSetup } from "@/lib/guild-design";
import { websiteLocale } from "@/lib/i18n/locale";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { SettingField, settingName, type FieldProps } from "./settings-fields";
import { SettingsScene } from "./settings-scene";
import { SettingsSetup } from "./settings-setup";

const topicOf = (key: SettingKey): SettingsStep | null => SETTINGS_STEPS.find((step) => STEP_KEYS[step].includes(key)) ?? (key.startsWith("warn") ? "moderation" : ["delete_command_delay", "command_cooldown", "disabled_commands"].includes(key) ? "commands" : null);

/** The former bot version stores the prefix on its own route. */
async function store(guildId: string, draft: Partial<Behaviour>, state: BehaviourState) {
  if (state.current) return { config: { version: 1, ...await api.updateGuildBehaviour(guildId, draft) } };
  const { prefix, ...rest } = draft;
  if (Object.keys(rest).length) await api.updateGuildBehaviour(guildId, rest);
  if (prefix !== undefined) await api.updatePrefix(guildId, prefix);
}
async function load(guildId: string) {
  const answer = await api.getGuildBehaviour(guildId);
  return answer.setup ? answer : { ...answer, prefix: (await api.getPrefix(guildId)).prefix };
}

export function SettingsWorkspace({ guildId }: { guildId: string }) {
  const confirm = useDashboardConfirmation(), router = useRouter();
  const allowed = useGuildSetup()?.canEdit !== false;
  const page = useEventModule<BehaviourState>({ load: () => load(guildId), read: readBehaviour, save: (draft, state) => store(guildId, draft, state), test: async () => undefined });
  const { t, state, value } = page;
  const [topic, setTopic] = useState<SettingsStep>("commands");
  const [step, setStep] = useState<SettingsStep | null>(null);
  const [back, setBack] = useState(false);
  const [left, setLeft] = useState(false);
  const [proud, setProud] = useState(false);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);

  // Once started, the guided start stays open: the first saved answer already counts as a setting.
  const guided = Boolean(state?.setup && allowed && !left && (step !== null || needsSetup(state.setup)));
  // The guided start saves step by step and brings no save bar that could hold somebody back.
  const guard = useSaveGuard(guided ? 0 : page.dirty, "settings-save-bar");
  const active = step ?? state?.setup?.step ?? "commands";
  const broken = Boolean(state?.problems.length);
  const mood: CloudyMood = !state ? page.failed ? "worried" : "curious" : failed || broken ? "worried" : proud ? "happy" : guided ? "curious" : "calm";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));

  const name = t("Einstellungen", "Settings");
  if (!state || !value) return page.failed ? <LoadFailed name={name} onRetry={() => void page.refresh()} t={t} />
    : <div className="ct-event ct-prefs" data-calm={page.calm || undefined}><div className="ct-overview-card ct-stats-loading" role="status"><span className="sr-only">{t("Wird geladen …", "Loading…")}</span><i /><i /><i /></div></div>;

  const set = (patch: Partial<Behaviour>) => {
    const next = topicOf(Object.keys(patch)[0] as SettingKey);
    if (next) setTopic(next);
    setProud(false); setFailed(false); page.set(patch);
  };
  const busy = page.busy === "save" || !allowed, wrong = firstProblem(value, state, t), changed = changedKeys(value, state.defaults);
  const fields: FieldProps = { guildId, state, value, busy, t, set };
  /** The setup page holds the prefix as well. It must not write an older one back. */
  const commit = async (values: Partial<Behaviour>) => {
    const ok = await page.commit(values);
    if (ok && values.prefix !== undefined) router.refresh();
    return ok;
  };
  const save = async () => {
    if (wrong) return;
    const ok = await commit(page.draft);
    setProud(ok); setFailed(!ok);
  };
  const progress = (data: { step?: SettingsStep; done?: boolean }) => api.saveBehaviourSetup(guildId, data);
  const proceed = async () => {
    const index = SETTINGS_STEPS.indexOf(active), next = SETTINGS_STEPS[index + 1];
    setStep(active);
    if (page.dirty && !await commit(page.draft)) { setFailed(true); return; }
    setFailed(false);
    try { await progress(next ? { step: next } : { done: true }); } catch { toast.error(t("Gespeichert. Nur dein Stand in der Einrichtung ließ sich nicht merken.", "Saved. Only your place in the setup could not be stored.")); }
    if (next) { setBack(false); setStep(next); } else { setLeft(true); setProud(true); }
  };
  const skip = async () => { page.discard(); setLeft(true); await progress({ done: true }).catch(() => undefined); };
  const check = async () => { setChecking(true); await page.refresh(); setChecking(false); };
  const resetAll = async () => {
    if (!await confirm({ title: { de: "Alle Einstellungen zurücksetzen?", en: "Reset all settings?" }, destructive: true, confirmLabel: { de: "Zurücksetzen", en: "Reset" },
      message: { de: `${changed.length === 1 ? "Eine Einstellung bekommt" : `${changed.length} Einstellungen bekommen`} wieder ihren Standard, auch das Präfix. Andere Module ändern sich nicht.`, en: `${changed.length === 1 ? "One setting returns" : `${changed.length} settings return`} to the default, including the prefix. Other modules do not change.` } })) return;
    const ok = await commit({ ...state.defaults });
    setProud(ok); setFailed(!ok);
  };

  const time = state.checkedAt ? new Date(state.checkedAt * 1000).toLocaleTimeString(websiteLocale(), { hour: "2-digit", minute: "2-digit" }) : null;
  const own = changedKeys(state.settings, state.defaults);
  const sentence = guided ? t("Drei kurze Fragen, dann weiß CloudTIX, wie es sich hier verhalten soll.", "Three short questions and CloudTIX knows how to behave here.")
    : own.length === 0 ? t("Alles steht auf Standard.", "Everything uses the defaults.")
      : own.length === 1 ? t(`Angepasst: ${settingName(own[0], t)}.`, `Adjusted: ${settingName(own[0], t)}.`) : t(`${own.length} Einstellungen sind für deinen Server angepasst.`, `${own.length} settings are adjusted for your server.`);
  const bubble = failed ? t("Das hat nicht geklappt. Deine Eingaben sind noch da.", "That did not work. Your input is still here.")
    : guided ? { commands: t("Ich höre auf dieses Zeichen.", "I listen for this character."), moderation: t("Ich sage den Leuten, warum.", "I tell people why."), messages: t("Gleich geschafft. Welche Farbe magst du?", "Almost done. Which colour do you like?") }[active]
      : broken ? t("Hier fehlt mir etwas.", "I’m missing something here.") : proud ? t("Gemerkt! Gilt ab sofort.", "Got it! It applies right away.") : wrong ? t("Da stimmt noch ein Wert nicht.", "One value is not right yet.") : null;

  const group = (title: string, keys: readonly SettingKey[]): ReactNode => <section className="ct-prefs-group">
    <h2>{title}</h2><div>{keys.map((key) => <SettingField key={key} name={key} {...fields} />)}</div></section>;

  return <div className="cloudtix-workspace-server-overview ct-event ct-prefs" data-calm={page.calm || undefined} data-no-translate>
    <EventHero name={name} showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t} actions={!guided && state.current && <>
      <p className="ct-prefs-sync" role="status" data-state={broken ? "warn" : "ok"} key={state.checkedAt}>{broken ? <CircleAlert size={20} aria-hidden="true" /> : <CheckCircle2 size={20} aria-hidden="true" />}{broken ? t("Nicht alles wirkt in Discord", "Not everything works in Discord") : t(`Vom Bot bestätigt, ${time}`, `Confirmed by the bot, ${time}`)}</p>
      <button type="button" className="ct-hero-button is-quiet" disabled={checking || busy} onClick={() => void check()}><RefreshCw size={18} className={checking ? "animate-spin" : undefined} aria-hidden="true" />{t("Erneut prüfen", "Check again")}</button></>} />
    {!state.current && <Notice>{t("Der Bot wird gerade aktualisiert. Präfix, Löschen und Gründe wirken schon, alles Weitere nach dem Update.", "The bot is being updated. Prefix, deleting and reasons already work, everything else after the update.")}</Notice>}

    {!allowed && <Notice>{t("Du siehst die Einstellungen, ändern kannst du sie nicht. Dafür brauchst du „Server verwalten“.", "You can see the settings but not change them. That takes the “Manage Server” permission.")}</Notice>}

    {guided ? <SettingsSetup {...fields} busy={busy} saving={busy} step={active} back={back} onNext={() => void proceed()} onBack={() => { setBack(true); setStep(SETTINGS_STEPS[SETTINGS_STEPS.indexOf(active) - 1]); }} onSkip={() => void skip()} />
      : <div className="ct-prefs-view">
        <div className="ct-prefs-layout">
          <div className="ct-overview-card ct-prefs-main">
            {group(t("Befehle", "Commands"), STEP_KEYS.commands)}
            {group(t("Moderation", "Moderation"), STEP_KEYS.moderation)}
            {group(t("Nachrichten", "Messages"), STEP_KEYS.messages)}
          </div>
          <aside><SettingsScene value={value} topic={topic} t={t} />
            <div className="ct-vanity-segments" role="group" aria-label={t("Vorschau wählen", "Choose a preview")}>{([["commands", t("Befehl", "Command")], ["moderation", t("Strafe", "Punishment")]] as [SettingsStep, string][]).map(([key, label]) => <button key={key} type="button" aria-pressed={(topic === "moderation") === (key === "moderation")} onClick={() => setTopic(key)}>{label}</button>)}</div></aside>
        </div>
        <Fold title={t("Erweiterte Einstellungen", "Advanced settings")} text={t("Befehle sperren, Verwarnungen und Musik", "Block commands, warnings and music")} open={state.problems.some((problem) => ADVANCED_KEYS.includes(problem.key))}>
          {group(t("Befehle", "Commands"), ["disabled_commands", "command_cooldown", "delete_command_delay"])}
          {group(t("Verwarnungen", "Warnings"), value.warn_action === "mute" ? ["warn_threshold", "warn_action", "warn_mute_minutes"] : ["warn_threshold", "warn_action"])}
          {group(t("Musik", "Music"), ["same_voice_only", "dj_role", "queue_limit"])}
          <button type="button" className="ct-hp-text-button" disabled={busy || !changedKeys(state.settings, state.defaults).length} onClick={() => void resetAll()}><RotateCcw size={17} aria-hidden="true" />{t("Alle Einstellungen zurücksetzen", "Reset all settings")}</button>
        </Fold>
      </div>}
    {!guided && <StickySaveBar id="settings-save-bar" count={page.dirty} busy={busy} shake={guard.shake} headerAction={false} blocked={wrong ? `${settingName(wrong.key, t)}: ${wrong.text}` : null} onDiscard={page.discard} onSave={() => void save()} />}
  </div>;
}

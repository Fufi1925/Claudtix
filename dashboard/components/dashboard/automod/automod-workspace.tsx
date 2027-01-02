"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, MessageSquareHeart, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { EventHero, Face, LoadFailed, Notice, Part, Setting } from "@/components/dashboard/event-message";
import { useModuleSwitch } from "@/components/dashboard/guild-module-status";
import { ChannelPicker, MultiChannelPicker, MultiRolePicker } from "@/components/dashboard/pickers";
import { Issues, Saved, ServerBannerSettings } from "@/components/dashboard/protection-parts";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { PageSkeleton } from "@/components/dashboard/setup-steps";
import { moment, useEventModule } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import type { Copy } from "@/lib/community-events";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { modResult, readAutomod, type ModSettings, type ModState } from "@/lib/protection";
import { AutomodRules, WordRules } from "./automod-rules";
import { AutomodSetup } from "./automod-setup";

function Events({ state, en, t }: { state: ModState; en: boolean; t: Copy }) {
  const [all, setAll] = useState(false);
  const shown = all ? state.events : state.events.slice(0, 5), { total, week } = state.stats;
  return <section className="ct-overview-card" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Letzte Vorfälle", "Latest incidents")}</h2>
      <p>{total ? t(`${total} in ${state.eventDays} Tagen, ${week} davon in den letzten 7. Nachrichtentexte werden nie gespeichert.`, `${total} in ${state.eventDays} days, ${week} of them in the last 7. Message texts are never stored.`) : t("Nachrichtentexte werden nie gespeichert.", "Message texts are never stored.")}</p></div></div>
    {shown.length ? <><ul className="ct-hp-events">{shown.map((event) => {
      const result = modResult(event, t), Icon = result.ok ? CheckCircle2 : AlertTriangle;
      return <li key={event.id} data-ok={result.ok}><Face person={{ ...event.person, name: event.person.name || event.person.id }} /><div><b>{event.person.name || event.person.id}</b>
        <p>{event.rules.map((rule) => rule[en ? 1 : 0]).join(", ")}{event.channel && <> · #{event.channel}</>}{event.messages > 1 && <> · {t(`${event.messages} Nachrichten`, `${event.messages} messages`)}</>}</p>
        <p><Icon size={16} aria-hidden="true" />{result.text}</p></div><time dateTime={new Date(event.at * 1000).toISOString()}>{moment(event.at)}</time></li>;
    })}</ul>{state.events.length > 5 && <button type="button" className="ct-hp-text-button" onClick={() => setAll(!all)}>{all ? t("Weniger zeigen", "Show less") : t(`Die letzten ${state.events.length} zeigen`, `Show the last ${state.events.length}`)}</button>}</>
      : <div className="ct-jail-empty"><MessageSquareHeart size={26} aria-hidden="true" /><b>{t("Alles ruhig", "All quiet")}</b><p>{t("Sobald AutoMod eingreift, steht es hier.", "As soon as AutoMod steps in, it shows up here.")}</p></div>}
  </section>;
}

export function AutomodWorkspace({ guildId }: { guildId: string }) {
  const en = useLanguage().language === "en";
  const confirm = useDashboardConfirmation();
  const control = useModuleSwitch();
  const page = useEventModule<ModState>({ load: () => api.getAutomod(guildId), read: readAutomod, save: (draft) => api.updateAutomod(guildId, draft), test: () => Promise.resolve() });
  const { t, state, value, calm, refresh } = page;
  const guard = useSaveGuard(state?.configured ? page.dirty : 0, "automod-save-bar");
  const [step, setStep] = useState(0);
  const [starting, setStarting] = useState(false);
  const [finished, setFinished] = useState(false);
  const broken = Boolean(state?.issues.some((issue) => issue.level === "error"));
  const mood: CloudyMood = !state ? page.failed ? "worried" : "curious" : !state.configured ? "curious" : !page.enabled ? "resting" : broken ? "worried" : finished ? "happy" : "calm";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));
  const switched = useRef(control?.enabled);
  useEffect(() => { if (switched.current !== control?.enabled) { switched.current = control?.enabled; void refresh(); } }, [control?.enabled, refresh]);

  if (!state || !value) return page.failed ? <LoadFailed name="AutoMod" onRetry={() => void refresh()} t={t} /> : <PageSkeleton label={t("AutoMod wird geladen", "Loading AutoMod")} rows={2} />;

  const start = async (settings: Partial<ModSettings>) => {
    if (starting) return;
    setStarting(true);
    try {
      const answer = await api.updateAutomod(guildId, { ...settings, enabled: true });
      page.take(answer.config);
      window.dispatchEvent(new CustomEvent("guild-module-state", { detail: { guildId, module: "automod", enabled: true } }));
      setFinished(true);
    } catch (error: any) {
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
    } finally { setStarting(false); }
  };
  const empty = value.words.find((rule) => !rule.words.length || !rule.name.trim());
  const save = () => {
    if (empty) { toast.error(!empty.name.trim() ? t("Gib jeder Wortregel einen Namen.", "Give every word rule a name.") : t(`„${empty.name}“ braucht mindestens ein Wort.`, `“${empty.name}” needs at least one word.`)); return; }
    page.save();
  };
  const defaults = async () => {
    if (!await confirm({ title: { de: "Regeln zurücksetzen?", en: "Reset the rules?" }, destructive: true, confirmLabel: { de: "Zurücksetzen", en: "Reset" },
      message: { de: "Alle sieben Regeln bekommen die empfohlenen Werte. Wortregeln, Ausnahmen und Protokoll bleiben.", en: "All seven rules get the recommended values. Word rules, exceptions and the log stay." } })) return;
    try { page.take((await api.resetAutomod(guildId, false)).config); page.discard(); toast.success(t("Regeln zurückgesetzt.", "Rules reset.")); }
    catch (error: any) { toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again.")); }
  };

  const active = Object.values(state.settings.rules).filter((rule) => rule.enabled).length + state.settings.words.filter((rule) => rule.enabled).length;
  const sentence = !state.configured ? t("Liest neue Nachrichten mit und stoppt Spam, Werbung und Massen-Erwähnungen.", "Checks new messages and stops spam, advertising and mass mentions.")
    : !page.enabled ? t("Ausgeschaltet. Deine Regeln sind gespeichert.", "Switched off. Your rules are saved.")
      : broken ? t("Eingeschaltet, aber so nicht wirksam.", "Switched on, but not effective like this.")
        : active === 1 ? t("Aktiv mit einer Regel. Auch bearbeitete Nachrichten werden geprüft.", "Active with one rule. Edited messages are checked as well.") : t(`Aktiv mit ${active} Regeln. Auch bearbeitete Nachrichten werden geprüft.`, `Active with ${active} rules. Edited messages are checked as well.`);
  const bubble = !state.configured ? [t("Drei Fragen, dann lese ich mit.", "Three questions, then I read along."), t("Meistens genügt eine kurze Pause.", "A short break is usually enough."), t("Dein Team lasse ich in Ruhe.", "I leave your team alone."),
    broken ? t("Mir fehlen noch Rechte. Schau kurz hier.", "I am still missing permissions. Have a look here.") : t("Ich bin bereit.", "I am ready.")][step]
    : !page.enabled ? t("Ich mache Pause und lese nichts.", "I’m taking a break and read nothing.") : finished ? t("Geschafft. Ab jetzt räume ich auf.", "Done. From now on I tidy up.") : broken ? t("So kann ich nicht helfen.", "I cannot help like this.") : null;
  const toggle = (key: "protect_staff" | "notify" | "explicit", title: string, text: string) => <Setting title={title} text={text}>{(id) => <DashboardToggle checked={value[key]} onChange={(event) => page.set({ [key]: event.target.checked })} aria-labelledby={id} />}</Setting>;

  return <div className="cloudtix-workspace-server-overview ct-event ct-guard" data-calm={calm || undefined} data-off={(state.configured && !page.enabled) || undefined}>
    <EventHero name="AutoMod" showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t} />
    {!state.current ? <Notice>{t("Die neue Ansicht erscheint nach dem nächsten Update des Bots. Bis dahin gelten deine bisherigen Regeln.", "The new view appears after the next bot update. Until then your former rules apply.")}</Notice>
      : !state.configured ? <AutomodSetup guildId={guildId} state={state} en={en} busy={starting} t={t} onStep={setStep} onFinish={(settings) => void start(settings)} /> : <div className="ct-vanity-view">
        {finished && <Saved>{t("AutoMod ist aktiv und prüft ab jetzt jede neue Nachricht.", "AutoMod is active and checks every new message from now on.")}</Saved>}
        <Issues issues={state.issues} />
        <AutomodRules state={state} value={value} en={en} set={page.set} t={t} />
        <WordRules state={state} value={value} set={page.set} t={t} />
        <Events state={state} en={en} t={t} />
        <section className="ct-overview-card ct-guard-advanced" data-no-translate>
          <h2>{t("Erweiterte Einstellungen", "Advanced settings")}</h2>
          <Part title={t("Ausnahmen", "Exceptions")} text={t("Rollen und Kanäle, in denen AutoMod nicht eingreift", "Roles and channels where AutoMod does not step in")}>
            {toggle("protect_staff", t("Team ausnehmen", "Exempt the team"), t("Alle, die Nachrichten verwalten dürfen.", "Everyone who may manage messages."))}
            <Setting title={t("Rollen", "Roles")}>{() => <MultiRolePicker guildId={guildId} value={[...value.ignored_roles]} onChange={(ignored_roles) => page.set({ ignored_roles })} placeholder={t("Keine", "None")} />}</Setting>
            <Setting title={t("Kanäle", "Channels")} text={t("Eine Kategorie gilt für alle Kanäle darin, ein Kanal auch für seine Threads.", "A category covers all channels in it, a channel also covers its threads.")}>{() => <MultiChannelPicker guildId={guildId} value={[...value.ignored_channels]} onChange={(ignored_channels) => page.set({ ignored_channels })} placeholder={t("Keine", "None")} />}</Setting></Part>
          <Part title={t("Meldungen", "Reports")} text={state.logName ? t(`Protokoll in #${state.logName}`, `Log in #${state.logName}`) : t("Protokoll und Hinweis im Chat", "Log and note in the chat")}>
            <Setting title={t("Protokollkanal", "Log channel")} text={t("Viele Verstöße hintereinander werden zu einer Meldung.", "Many violations in a row become one message.")}>{() => <ChannelPicker guildId={guildId} value={value.log_channel || ""} onChange={(next) => page.set({ log_channel: next || null })} placeholder={t("Kein Protokoll", "No log")} channelTypes={["0", "5"]} />}</Setting>
            {toggle("notify", t("Hinweis im Chat", "Note in the chat"), t("Eine kurze Zeile an die Person, die nach Sekunden verschwindet.", "A short line for the person that disappears after seconds."))}</Part>
          <Part title={t("Filter von Discord", "Discord’s filter")} text={t("Blockiert, bevor jemand die Nachricht sieht", "Blocks before anybody sees the message")}>
            {toggle("explicit", t("Anstößige Wörter blockieren", "Block explicit words"), t("Nutzt die Wortliste von Discord. Der Bot braucht dafür „Server verwalten“.", "Uses Discord’s word list. The bot needs “Manage Server” for this."))}</Part>
          <ServerBannerSettings guildId={guildId} t={t} />
          <Part title={t("Zurücksetzen", "Reset")} text={t("Empfohlene Werte für alle Regeln", "Recommended values for all rules")}>
            <button type="button" className="ct-hp-text-button" onClick={() => void defaults()} disabled={page.busy !== null}><RotateCcw size={17} aria-hidden="true" />{t("Regeln zurücksetzen", "Reset the rules")}</button></Part>
        </section>
      </div>}
    <StickySaveBar id="automod-save-bar" count={state.configured ? page.dirty : 0} busy={page.busy === "save"} shake={guard.shake} headerAction={false} onDiscard={page.discard} onSave={save} />
  </div>;
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, RotateCcw, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { EventHero, LoadFailed, Notice, Part, Setting } from "@/components/dashboard/event-message";
import { useModuleSwitch } from "@/components/dashboard/guild-module-status";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { Issues, OptionCards, Saved, ServerBannerSettings } from "@/components/dashboard/protection-parts";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { PageSkeleton } from "@/components/dashboard/setup-steps";
import { moment, useEventModule } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import type { Copy } from "@/lib/community-events";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { incidentWords, levelOf, levelRules, levelWords, readAntinuke, responseWords, splitNuke, type NukeSettings, type NukeState } from "@/lib/protection";
import { AntinukeAreas } from "./antinuke-areas";
import { AntinukePeople } from "./antinuke-people";
import { AntinukeSetup, levelOptions, responseOptions } from "./antinuke-setup";

/** What really happened. Empty is good news here. */
function Incidents({ state, en, t }: { state: NukeState; en: boolean; t: Copy }) {
  const [all, setAll] = useState(false);
  const shown = all ? state.incidents : state.incidents.slice(0, 5);
  return <section className="ct-overview-card" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Vorfälle", "Incidents")}</h2><p>{t("Ein Angriff ist ein Eintrag. Einträge verschwinden nach 90 Tagen.", "One attack is one entry. Entries disappear after 90 days.")}</p></div></div>
    {shown.length ? <><ul className="ct-hp-events ct-guard-incidents">{shown.map((incident) => {
      const words = incidentWords(incident, t), Icon = incident.result === "observed" ? Eye : words.ok ? CheckCircle2 : AlertTriangle, name = incident.person.name || incident.person.id || t("Unbekannt", "Unknown");
      return <li key={incident.id} data-ok={words.ok}><span className="ct-jail-face" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
        <div><b>{name}</b><p>{incident.events.map((event) => `${event.count}× ${event.name[en ? 1 : 0]}`).join(", ")}</p>
          <p><Icon size={16} aria-hidden="true" />{words.text}{incident.undone > 0 && <> · <RotateCcw size={14} aria-hidden="true" />{t(`${incident.undone} rückgängig gemacht`, `${incident.undone} undone`)}</>}{incident.failed > 0 && <> · {t(`${incident.failed} nicht möglich`, `${incident.failed} not possible`)}</>}</p></div>
        <time dateTime={new Date(incident.at * 1000).toISOString()}>{moment(incident.at)}</time></li>;
    })}</ul>{state.incidents.length > 5 && <button type="button" className="ct-hp-text-button" onClick={() => setAll(!all)}>{all ? t("Weniger zeigen", "Show less") : t(`Alle ${state.incidents.length} zeigen`, `Show all ${state.incidents.length}`)}</button>}</>
      : <div className="ct-jail-empty"><ShieldCheck size={26} aria-hidden="true" /><b>{t("Keine Vorfälle", "No incidents")}</b><p>{t("Niemand hat versucht, deinen Server zu zerstören.", "Nobody tried to destroy your server.")}</p></div>}
  </section>;
}

export function AntinukeWorkspace({ guildId }: { guildId: string }) {
  const en = useLanguage().language === "en";
  const confirm = useDashboardConfirmation();
  const control = useModuleSwitch();
  const page = useEventModule<NukeState>({
    load: () => api.getAntiNuke(guildId), read: readAntinuke, test: () => api.testAntiNuke(guildId),
    save: async (draft, state) => {
      const { rules, alerts } = splitNuke(draft, state.settings);
      let answer;
      if (Object.keys(rules).length) answer = await api.updateAntiNuke(guildId, rules);
      if (Object.keys(alerts).length) answer = await api.updateAntiNukeAlerts(guildId, alerts);
      return answer;
    },
  });
  const { t, state, value, calm } = page;
  const guard = useSaveGuard(state?.configured ? page.dirty : 0, "antinuke-save-bar");
  const [step, setStep] = useState(0);
  const [starting, setStarting] = useState(false);
  const [finished, setFinished] = useState(false);
  const fresh = Boolean(state?.incidents[0] && Date.now() / 1000 - state.incidents[0].at < 86400);
  const broken = Boolean(state?.issues.some((issue) => issue.level === "error"));
  const mood: CloudyMood = !state ? page.failed ? "worried" : "curious" : !state.configured ? step === 3 && broken ? "worried" : "curious" : !page.enabled ? "resting" : broken ? "worried" : finished ? "happy" : "calm";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));
  const { refresh } = page;
  // The switch in the sky belongs to the same settings.
  const switched = useRef(control?.enabled);
  useEffect(() => { if (switched.current !== control?.enabled) { switched.current = control?.enabled; void refresh(); } }, [control?.enabled, refresh]);

  if (!state || !value) return page.failed ? <LoadFailed name="Anti-Nuke" onRetry={() => void page.refresh()} t={t} /> : <PageSkeleton label={t("Anti-Nuke wird geladen", "Loading Anti-Nuke")} rows={2} />;

  const start = async (settings: Partial<NukeSettings>) => {
    if (starting) return;
    setStarting(true);
    try {
      const { rules, alerts } = splitNuke(settings, state.settings);
      // Reports first: once it is on, the first message already goes to the right place.
      await api.updateAntiNukeAlerts(guildId, alerts);
      const answer = await api.updateAntiNuke(guildId, { ...rules, enabled: true });
      page.take(answer.config);
      window.dispatchEvent(new CustomEvent("guild-module-state", { detail: { guildId, module: "antinuke", enabled: true } }));
      setFinished(true);
    } catch (error: any) {
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
    } finally { setStarting(false); }
  };
  const save = async () => {
    if (value.response === "observe" && state.settings.response !== "observe" && !await confirm({ title: { de: "Nur noch melden?", en: "Only report from now on?" }, destructive: true, confirmLabel: { de: "Nur melden", en: "Only report" },
      message: { de: "Ein Angriff wird dann weder gestoppt noch rückgängig gemacht.", en: "An attack is then neither stopped nor undone." } })) return;
    page.save();
  };

  const level = levelOf(state.areas, value.areas), active = state.areas.filter((area) => state.settings.areas[area.key]?.enabled).length;
  const sentence = !state.configured ? t("Stoppt Personen und Bots, die deinen Server zerstören, und baut ihn wieder auf.", "Stops people and bots that destroy your server, and rebuilds it.")
    : !page.enabled ? t("Ausgeschaltet. Deine Einstellungen sind gespeichert.", "Switched off. Your settings are saved.")
      : broken ? t("Eingeschaltet, aber so nicht wirksam.", "Switched on, but not effective like this.")
        : !state.current ? t("Aktiv.", "Active.") : t(`Aktiv in ${active} Bereichen. Wer zu weit geht, ${responseWords(state.settings.response, t).short}.`, `Active in ${active} areas. Whoever goes too far ${responseWords(state.settings.response, t).short}.`);
  const bubble = !state.configured ? [
    state.powerful > 0 ? state.powerful === 1 ? t("Ein Teamkonto könnte hier viel zerstören, wenn es gehackt wird.", "One team account could destroy a lot here if it is hijacked.") : t(`${state.powerful} Teamkonten könnten hier viel zerstören, wenn sie gehackt werden.`, `${state.powerful} team accounts could destroy a lot here if they are hijacked.`) : t("Ich passe auf, auch nachts.", "I keep watch, even at night."),
    t("Erst stoppe ich die Person, dann repariere ich.", "First I stop the person, then I repair."), t("Ein Angriff ist bei mir eine Meldung, nicht vierzig.", "An attack is one report from me, not forty."),
    broken ? t("Mir fehlen noch Rechte. Schau kurz hier.", "I am still missing permissions. Have a look here.") : t("Ich bin bereit.", "I am ready.")][step]
    : !page.enabled ? t("Ich mache Pause. Gerade schützt niemand.", "I’m taking a break. Nobody is protecting right now.") : finished ? t("Geschafft. Ich halte jetzt Wache.", "Done. I am keeping watch now.")
      : broken ? t("So kann ich niemanden stoppen.", "I cannot stop anybody like this.") : fresh ? t("In den letzten 24 Stunden war etwas los. Schau dir die Vorfälle an.", "Something happened in the last 24 hours. Have a look at the incidents.") : null;
  const toggle = (key: "restore" | "reports" | "create_channel" | "clean_channels" | "dm_owner" | "offer_rebuild" | "post_incidents", title: string, text: string) => <Setting title={title} text={text}>
    {(id) => <DashboardToggle checked={value[key]} onChange={(event) => page.set({ [key]: event.target.checked })} aria-labelledby={id} />}</Setting>;

  return <div className="cloudtix-workspace-server-overview ct-event ct-guard" data-calm={calm || undefined} data-off={(state.configured && !page.enabled) || undefined}>
    <EventHero name="Anti-Nuke" showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t} />
    {!state.current ? <Notice>{t("Stufen, Maßnahmen und Vorfälle erscheinen nach dem nächsten Update des Bots. Bis dahin gilt deine bisherige Einstellung.", "Levels, actions and incidents appear after the next bot update. Until then your former settings apply.")}</Notice>
      : !state.configured ? <AntinukeSetup guildId={guildId} state={state} busy={starting} t={t} onStep={setStep} onFinish={(settings) => void start(settings)} /> : <div className="ct-vanity-view">
        {finished && <Saved>{t("Anti-Nuke ist aktiv. Mit einer Testmeldung siehst du, wo Meldungen landen.", "Anti-Nuke is active. A test report shows you where reports arrive.")}</Saved>}
        <Issues issues={state.issues} />
        <section className="ct-overview-card ct-guard-main" data-no-translate>
          <div><div className="ct-card-heading"><div><h2>{t("Stufe", "Level")}</h2><p>{level === "custom" ? levelWords("custom", t).text : t("Wie viel eine Person tun darf, bevor Anti-Nuke eingreift.", "How much one person may do before Anti-Nuke steps in.")}</p></div></div>
            <OptionCards label={t("Stufe", "Level")} value={level as string} options={levelOptions(t)} onChange={(next) => page.set({ areas: levelRules(next as "strict", state.areas, value.areas) })} /></div>
          <div><div className="ct-card-heading"><div><h2>{t("Maßnahme", "Action")}</h2><p>{t("Was mit der Person oder dem Bot passiert.", "What happens to the person or bot.")}</p></div></div>
            <OptionCards label={t("Maßnahme", "Action")} value={value.response} options={responseOptions(t)} onChange={(response) => page.set({ response })} /></div>
        </section>
        <Incidents state={state} en={en} t={t} />
        <AntinukeAreas areas={state.areas} rules={value.areas} en={en} t={t} onChange={(key, rule) => page.set({ areas: { ...value.areas, [key]: rule } })} />
        <section className="ct-overview-card ct-guard-advanced" data-no-translate>
          <h2>{t("Erweiterte Einstellungen", "Advanced settings")}</h2>
          <Part title={t("Personen und Bots", "People and bots")} text={t("Ausnahmen und Vertrauenspersonen", "Exceptions and trusted people")}>
            <AntinukePeople guildId={guildId} areas={state.areas} people={state.people} trustedBots={state.trustedBots} value={value} mayWeaken={state.mayWeaken} isOwner={state.isOwner} en={en} t={t} set={page.set} /></Part>
          <Part title={t("Wiederherstellen", "Restoring")} text={t("Was nach einem Angriff zurückkommt", "What comes back after an attack")}>
            {toggle("restore", t("Änderungen rückgängig machen", "Undo changes"), t("Kanäle, Rollen, Rechte, Banns und Servername. Nachrichten in gelöschten Kanälen sind verloren.", "Channels, roles, permissions, bans and the server name. Messages in deleted channels are lost."))}
            {value.restore && <div className="ct-event-reveal">{toggle("clean_channels", t("Angelegte Kanäle löschen", "Delete created channels"), t("Entfernt Kanäle, die beim Angriff massenhaft entstanden sind.", "Removes channels created in bulk during the attack."))}</div>}
            {toggle("offer_rebuild", t("Hilfe anbieten, wenn etwas fehlt", "Offer help if something is missing"), t("Legt einen privaten Kanal „backup“ an, falls nicht alles zurückkam.", "Creates a private channel “backup” if not everything came back."))}</Part>
          <Part title={t("Meldungen", "Reports")} text={state.target ? t(`Gehen an #${state.target.name}`, `Go to #${state.target.name}`) : t("Kanal und Direktnachricht", "Channel and direct message")}>
            {toggle("reports", t("Angriffe melden", "Report attacks"), t("Ohne Meldungen stehen Vorfälle nur hier.", "Without reports, incidents only appear here."))}
            {value.reports && <div className="ct-event-reveal">
              <Setting title={t("Kanal", "Channel")} text={t("Nimm einen, den nur dein Team sieht.", "Pick one only your team can see.")}>{() => <ChannelPicker guildId={guildId} value={value.channel_id || ""} onChange={(next) => page.set({ channel_id: next || null })} placeholder={t("Automatisch", "Automatic")} channelTypes={["0", "5"]} />}</Setting>
              {toggle("create_channel", t("Kanal anlegen, wenn keiner da ist", "Create a channel if there is none"), t("Hilft, wenn beim Angriff alle Kanäle verschwinden.", "Helps if all channels disappear during the attack."))}
              {toggle("dm_owner", t("Direktnachricht an den Serverbesitz", "Direct message to the owner"), t("Nur nach einem schweren Angriff.", "Only after a serious attack."))}
              {toggle("post_incidents", t("Auch kleinere Vorfälle melden", "Report smaller incidents too"), t("Zum Beispiel zu viele Banns oder neue Webhooks.", "For example too many bans or new webhooks."))}
              <button type="button" className="ct-hp-text-button" disabled={page.busy !== null || page.dirty > 0} onClick={page.test} title={page.dirty ? t("Speichere zuerst deine Änderungen.", "Save your changes first.") : undefined}><Send size={17} aria-hidden="true" />{t("Testmeldung senden", "Send a test report")}</button>
            </div>}</Part>
          <ServerBannerSettings guildId={guildId} t={t} />
        </section>
      </div>}
    <StickySaveBar id="antinuke-save-bar" count={state.configured ? page.dirty : 0} busy={page.busy === "save"} shake={guard.shake} headerAction={false} onDiscard={page.discard} onSave={() => void save()} />
  </div>;
}

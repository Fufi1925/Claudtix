"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowLeft, BadgeCheck, BadgeMinus, CircleAlert, RefreshCw, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { EventHero, LoadFailed, Notice } from "@/components/dashboard/event-message";
import { Loading, StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { moment, useEventModule } from "@/components/dashboard/use-event-module";
import { api } from "@/lib/api";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import type { Copy } from "@/lib/community-events";
import { websiteLocale } from "@/lib/i18n/locale";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { readVanity, vanityProblem, type VanityKind, type VanityRule, type VanityState } from "@/lib/vanity";
import { VanityAdvanced } from "./vanity-advanced";
import { RemoveRule, RuleForm, RuleList, RulePeople, type RuleDraft } from "./vanity-rules";

/** Given above the line, removed below. Only recorded changes. */
function Days({ state, t }: { state: VanityState; t: Copy }) {
  const [active, setActive] = useState<number | null>(null);
  const { granted, removed } = state.days;
  const top = Math.max(1, ...granted, ...removed), today = granted.length - 1;
  const date = (index: number) => new Date(Date.now() - (today - index) * 86400000).toLocaleDateString(websiteLocale(), { day: "numeric", month: "short" });
  const words = (plus: number, minus: number) => t(`${plus} vergeben, ${minus} entfernt`, `${plus} given, ${minus} removed`);
  return <div className="ct-vanity-days">
    <p aria-live="polite">{active === null ? <><b>{words(state.granted, state.removed)}</b> {t(`in ${state.historyDays} Tagen`, `in ${state.historyDays} days`)}</> : <><b>{words(granted[active], removed[active])}</b> {date(active)}</>}</p>
    <div role="img" tabIndex={0} aria-label={t(`Verlauf: ${words(state.granted, state.removed)}. Pfeiltasten wechseln den Tag.`, `History: ${words(state.granted, state.removed)}. Arrow keys change the day.`)} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
      onKeyDown={(event) => { const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0; if (step) { event.preventDefault(); setActive((old) => Math.min(today, Math.max(0, (old ?? today + 1) + step))); } }}>
      {granted.map((plus, index) => <span key={index} data-active={active === index || undefined} onPointerEnter={() => setActive(index)}>
        <i data-empty={!plus || undefined} style={{ height: `${plus / top * 50}%` }} /><i data-empty={!removed[index] || undefined} style={{ height: `${removed[index] / top * 50}%` }} /></span>)}
    </div>
    <div className="ct-hp-axis" aria-hidden="true"><span>{date(0)}</span><span>{t("Heute", "Today")}</span></div>
  </div>;
}

function Activity({ state, t }: { state: VanityState; t: Copy }) {
  const look = { granted: BadgeCheck, removed: BadgeMinus } as const;
  return <section className="ct-overview-card" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Letzte Änderungen", "Latest changes")}</h2><p>{t(`Einträge verschwinden nach ${state.historyDays} Tagen.`, `Entries disappear after ${state.historyDays} days.`)}</p></div></div>
    {state.events.length ? <ol className="ct-vanity-events">{state.events.slice(0, 12).map((event) => {
      const Icon = look[event.kind as VanityKind] ?? CircleAlert;
      return <li key={event.id} data-kind={event.kind}><Icon size={19} aria-hidden="true" />
        <div><b>{event.kind === "failed" && !event.person.id ? event.display : event.person.name || event.person.id}</b>
          <p>{event.kind === "granted" ? t(`hat die Rolle für ${event.display} bekommen`, `received the role for ${event.display}`) : event.kind === "removed" ? t(`trägt ${event.display} nicht mehr`, `no longer carries ${event.display}`) : vanityProblem(event.error, t)}</p></div>
        <time dateTime={new Date(event.at * 1000).toISOString()}>{moment(event.at)}</time></li>;
    })}</ol> : <p className="ct-event-empty">{t("Sobald jemand den Text in den Status schreibt, steht es hier.", "As soon as somebody puts the text in their status, it shows up here.")}</p>}
  </section>;
}

export function VanityWorkspace({ guildId }: { guildId: string }) {
  const confirm = useDashboardConfirmation();
  const testing = useRef<VanityKind>("granted");
  const page = useEventModule({
    load: () => api.getVanityRoles(guildId), read: readVanity, save: (draft) => api.saveVanitySettings(guildId, draft),
    test: (draft, current) => api.testVanityLog(guildId, { kind: testing.current, draft, channel_id: draft.log_channel_id ?? current.settings.log_channel_id }),
  });
  const { t, state, value } = page;
  const guard = useSaveGuard(page.dirty, "vanity-save-bar");
  const [form, setForm] = useState<VanityRule | "new" | null>(null);
  const [removing, setRemoving] = useState<VanityRule | null>(null);
  const [people, setPeople] = useState<VanityRule | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [working, setWorking] = useState(false);

  const broken = Boolean(state && (!state.presence || state.rules.some((rule) => rule.enabled && rule.problem)));
  const fresh = Boolean(state?.events[0]?.kind === "granted" && Date.now() / 1000 - state.events[0].at < 600);
  const mood: CloudyMood = !state ? page.failed ? "worried" : "curious" : !page.enabled ? "resting" : broken ? "worried" : state.rules.length ? fresh ? "happy" : "calm" : "curious";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));

  if (!state || !value) return page.failed ? <LoadFailed name={t("Vanity-Rollen", "Vanity roles")} onRetry={() => void page.refresh()} t={t} /> : <Loading />;

  /** Rules take effect at once. Settings wait for the save bar. */
  const act = async (work: () => Promise<any>, done: string) => {
    if (working) return false;
    setWorking(true);
    try { await work(); await page.refresh(); toast.success(done); return true; }
    catch (error: any) { toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again.")); return false; }
    finally { setWorking(false); }
  };
  const save = async (draft: RuleDraft) => {
    const edited = form !== null && form !== "new" ? form : null;
    if (await act(() => api.saveVanityRole(guildId, state.current ? draft : { vanity: draft.vanity, role_id: draft.role_id, log_channel_id: draft.log_channel_id, enabled: edited?.enabled ?? true }),
      edited ? t("Regel gespeichert.", "Rule saved.") : t("Regel angelegt. Mitglieder mit dem Text bekommen die Rolle gleich.", "Rule created. Members with the text receive the role shortly."))) setForm(null);
  };
  const reset = async (scope: VanityKind | "all") => {
    if (!await confirm(scope === "all" ? { title: { de: "Alles auf Standard zurücksetzen?", en: "Restore all defaults?" }, message: { de: "Verhalten, Ausnahmen und eigene Nachrichten werden verworfen. Regeln und Rollen bleiben.", en: "Behaviour, exceptions and your own messages are discarded. Rules and roles stay." }, confirmLabel: { de: "Zurücksetzen", en: "Reset" }, destructive: true }
      : { title: { de: "Eigene Nachricht verwerfen?", en: "Discard your message?" }, message: { de: "Danach gilt wieder der Standardtext.", en: "The default text applies again." }, confirmLabel: { de: "Standardtext verwenden", en: "Use the default text" } })) return;
    page.discard();
    await act(() => api.resetVanitySettings(guildId, scope), t("Zurückgesetzt.", "Reset."));
  };

  const active = state.rules.filter((rule) => rule.enabled).length;
  const bubble = !page.enabled ? t("Ich mache Pause. Vergebene Rollen bleiben.", "I’m taking a break. Given roles stay.") : !state.rules.length ? t("Zeig mir deinen Link, dann halte ich Ausschau.", "Show me your link and I’ll keep an eye out.")
    : broken ? t("So kann ich keine Rollen vergeben.", "I cannot give roles like this.") : fresh ? t("Gerade wirbt wieder jemand für dich.", "Someone just started promoting you.") : null;
  const sentence = !state.rules.length ? t("Mitglieder mit deinem Einladungslink im Status bekommen automatisch eine Rolle.", "Members with your invite link in their status automatically receive a role.")
    : !page.enabled ? t("Ausgeschaltet. Regeln und Rollen sind gespeichert.", "Switched off. Rules and roles are saved.")
      : state.holders === 1 ? t("1 Mitglied trägt gerade deinen Text im Status.", "1 member carries your text in their status.") : t(`${state.holders} Mitglieder tragen deinen Text im Status.`, `${state.holders} members carry your text in their status.`);

  return <div className="cloudtix-workspace-server-overview ct-event ct-vanity" data-calm={page.calm || undefined} data-off={!page.enabled || undefined}>
    <EventHero name={t("Vanity-Rollen", "Vanity roles")} showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t}
      actions={active > 0 && page.enabled && !advanced && <button type="button" className="ct-hero-button is-quiet" disabled={working} onClick={() => void act(() => api.syncVanityRole(guildId, state.rules[0].vanity), t("Der Abgleich läuft.", "The check is running."))}><RefreshCw size={18} aria-hidden="true" />{t("Jetzt abgleichen", "Check now")}</button>} />
    {!state.presence && <Notice>{t("Dem Bot fehlt die Freigabe für Status-Texte. Der Betreiber muss im Discord Developer Portal den „Presence Intent“ einschalten.", "The bot may not read statuses. The operator has to enable the “Presence Intent” in the Discord Developer Portal.")}</Notice>}
    {!state.current && <Notice>{t("Regeln funktionieren schon. Eigene Nachrichten, Ausnahmen und der Verlauf erscheinen nach dem nächsten Update des Bots.", "Rules already work. Your own messages, exceptions and the history appear after the next bot update.")}</Notice>}

    {advanced ? <div className="ct-vanity-view" key="advanced">
      <div className="ct-event-pane-head" data-no-translate><button type="button" className="ct-jail-icon" onClick={() => setAdvanced(false)} aria-label={t("Zurück zur Übersicht", "Back to the overview")}><ArrowLeft size={20} aria-hidden="true" /></button><h2>{t("Erweiterte Einstellungen", "Advanced settings")}</h2></div>
      <VanityAdvanced guildId={guildId} state={state} value={value} busy={page.busy ?? (working ? "work" : null)} t={t} set={page.set} onTest={(kind) => { testing.current = kind; page.test(); }} onReset={(scope) => void reset(scope)} />
    </div> : <div className="ct-vanity-view" key="overview">
      {(form || !state.rules.length) && <RuleForm key={form && form !== "new" ? form.vanity : "new"} guildId={guildId} rule={form && form !== "new" ? form : null} suggestion={state.rules.length ? null : state.suggestion} logId={value.log_channel_id} current={state.current}
        first={!state.rules.length} busy={working} t={t} onSave={(draft) => void save(draft)} onCancel={state.rules.length ? () => setForm(null) : undefined} />}
      {state.rules.length > 0 && <>
        {!form && <RuleList rules={state.rules} max={state.maxRules} busy={working} t={t} onAdd={() => setForm("new")} onEdit={setForm} onRemove={setRemoving} onPeople={setPeople}
          onToggle={(rule) => void act(() => api.saveVanityRole(guildId, { vanity: rule.vanity, role_id: rule.roleId, log_channel_id: rule.logId, enabled: !rule.enabled }), rule.enabled ? t("Regel pausiert. Vergebene Rollen bleiben.", "Rule paused. Given roles stay.") : t("Regel ist aktiv.", "Rule is active."))} />}
        {state.current && <div className="ct-vanity-grid"><Activity state={state} t={t} />
          <section className="ct-overview-card" data-no-translate><div className="ct-card-heading"><div><h2>{t("Verlauf", "History")}</h2></div></div>
            {state.granted + state.removed > 0 ? <Days state={state} t={t} /> : <p className="ct-event-empty">{t("Das Diagramm beginnt mit der ersten Änderung.", "The chart starts with the first change.")}</p>}</section></div>}
        {state.current && <button type="button" className="ct-event-more" onClick={() => setAdvanced(true)} data-no-translate><SlidersHorizontal size={19} aria-hidden="true" /><span><b>{t("Erweiterte Einstellungen", "Advanced settings")}</b><small>{t("Verhalten, Ausnahmen und eigene Protokollnachrichten", "Behaviour, exceptions and your own log messages")}</small></span></button>}
      </>}
    </div>}

    {removing && <RemoveRule rule={removing} canTakeBack={state.current} busy={working} t={t} onClose={() => setRemoving(null)} onRemove={async (takeBack) => {
      if (await act(() => api.deleteVanityRole(guildId, removing.vanity, takeBack), takeBack ? t("Regel entfernt. Die Rollen werden zurückgenommen.", "Rule removed. The roles are being taken back.") : t("Regel entfernt.", "Rule removed."))) setRemoving(null);
    }} />}
    {people && <RulePeople guildId={guildId} rule={people} t={t} onClose={() => setPeople(null)} />}
    <StickySaveBar id="vanity-save-bar" count={page.dirty} busy={page.busy === "save"} shake={guard.shake} headerAction={false} onDiscard={page.discard} onSave={page.save} />
  </div>;
}

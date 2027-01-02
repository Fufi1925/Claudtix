"use client";

import { useMemo, useState } from "react";
import { CircleAlert, Info, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { EventHero, LoadFailed, Notice, Setting } from "@/components/dashboard/event-message";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { useEventModule } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import { api } from "@/lib/api";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import type { Copy } from "@/lib/community-events";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { DEFAULT_OPTIONS, counterBody, readServerStats, statNumber, type ServerStatsState, type Stat, type StatOptions, type StatSettings } from "@/lib/server-stats";
import { StatEditor, type EditorResult } from "./stat-editor";
import { QuickAdd, StatList } from "./stats-list";
import { Fold } from "./stats-parts";
import { StatsSetup, type SetupAnswer } from "./stats-setup";

function Advanced({ guildId, state, value, busy, t, set }: { guildId: string; state: ServerStatsState; value: StatSettings; busy: boolean; t: Copy; set: (patch: Partial<StatSettings>) => void }) {
  const wait = (minutes: number) => minutes === 0 ? t("So schnell wie möglich", "As soon as possible") : minutes < 60 ? t(`Alle ${minutes} Minuten`, `Every ${minutes} minutes`) : minutes === 60 ? t("Jede Stunde", "Every hour") : t(`Alle ${minutes / 60} Stunden`, `Every ${minutes / 60} hours`);
  const sample = (style: StatOptions["number_format"]) => statNumber(12345, style, state.language);
  const category = t("Kategorie", "Category");
  const standard = (Object.keys(DEFAULT_OPTIONS) as (keyof StatOptions)[]).every((key) => value[key] === DEFAULT_OPTIONS[key]);
  return <Fold title={t("Erweiterte Einstellungen", "Advanced settings")} text={t("Kategorie, Abstand, Zahlenformat und Verhalten", "Category, interval, number format and behaviour")}>
    <Setting title={category} text={t("Beim Speichern ziehen alle Statistikkanäle einmal um.", "When you save, all statistic channels move there once.")}>
      {() => state.current ? <WebsiteSelect aria-label={category} value={value.category_id} disabled={busy} onChange={(event) => set({ category_id: event.target.value })}>
        <option value="">{t("Ohne Kategorie", "No category")}</option><option value="new">{t("Neue Kategorie anlegen", "Create a new category")}</option>
        {state.categories.map((entry) => <option key={entry.id} value={entry.id} disabled={!entry.usable} translate="no">{entry.name}</option>)}</WebsiteSelect>
        : <ChannelPicker guildId={guildId} value={value.category_id} onChange={(next) => set({ category_id: next || "" })} placeholder={t("Ohne Kategorie", "No category")} channelTypes={["4"]} searchable disabled={busy} />}</Setting>
    {state.current && <>
      <Setting title={t("Aktualisieren", "Update")} text={t("Discord erlaubt je Kanal zwei neue Namen in zehn Minuten. Öfter geht es nicht.", "Discord allows two new names per channel in ten minutes. It cannot go faster.")}>
        {() => <WebsiteSelect aria-label={t("Aktualisieren", "Update")} value={value.interval} disabled={busy} onChange={(event) => set({ interval: Number(event.target.value) })}>{state.intervals.map((minutes) => <option key={minutes} value={minutes}>{wait(minutes)}</option>)}</WebsiteSelect>}</Setting>
      <Setting title={t("Zahlenformat", "Number format")} text={t("Gilt für alle Statistiken.", "Applies to all statistics.")}>
        {() => <WebsiteSelect aria-label={t("Zahlenformat", "Number format")} value={value.number_format} disabled={busy} onChange={(event) => set({ number_format: event.target.value as StatOptions["number_format"] })}>
          {(["plain", "grouped", "short"] as const).map((style) => <option key={style} value={style} translate="no">{sample(style)}</option>)}</WebsiteSelect>}</Setting>
      <Setting title={t("Wenn jemand einen Kanal löscht", "When somebody deletes a channel")} text={value.on_deleted === "recreate" ? t("Der Kanal kommt kurz darauf zurück.", "The channel comes back shortly after.") : t("Die Statistik schaltet sich aus und bleibt gespeichert.", "The statistic switches off and stays saved.")}>
        {() => <WebsiteSelect aria-label={t("Wenn jemand einen Kanal löscht", "When somebody deletes a channel")} value={value.on_deleted} disabled={busy} onChange={(event) => set({ on_deleted: event.target.value as StatOptions["on_deleted"] })}>
          <option value="recreate">{t("Neu anlegen", "Create it again")}</option><option value="disable">{t("Statistik ausschalten", "Switch the statistic off")}</option></WebsiteSelect>}</Setting>
      <Setting title={t("Kanäle selbst reparieren", "Repair channels automatically")} text={t("Stellt den Zugriff des Bots und die Beitrittssperre wieder her, wenn Rechte geändert wurden.", "Restores the bot’s access and the join lock when permissions were changed.")}>
        {(id) => <DashboardToggle checked={value.auto_repair} disabled={busy} onChange={(event) => set({ auto_repair: event.target.checked })} aria-labelledby={id} />}</Setting>
      <Setting title={t("Reihenfolge in Discord übernehmen", "Use the order in Discord")} text={t("Sortierst du hier, ziehen die Kanäle in Discord mit.", "When you sort here, the channels in Discord follow.")}>
        {(id) => <DashboardToggle checked={value.sync_order} disabled={busy} onChange={(event) => set({ sync_order: event.target.checked })} aria-labelledby={id} />}</Setting>
      <button type="button" className="ct-hp-text-button" disabled={busy || standard} onClick={() => set({ ...DEFAULT_OPTIONS })}><RotateCcw size={17} aria-hidden="true" />{t("Standard wiederherstellen", "Restore defaults")}</button>
    </>}
  </Fold>;
}

export function StatsWorkspace({ guildId }: { guildId: string }) {
  const confirm = useDashboardConfirmation();
  const page = useEventModule<ServerStatsState>({
    load: () => api.getServerStats(guildId), read: readServerStats, test: async () => undefined,
    save: async ({ category_id, ...options }) => ({ config: await api.updateServerStats(guildId, { ...(category_id === undefined ? {} : { category_id: category_id || null }), ...(Object.keys(options).length ? { options } : {}) }) }),
  });
  const { t, state, value } = page;
  const guard = useSaveGuard(page.dirty, "server-stats-save-bar");
  const [editing, setEditing] = useState<Stat | "new" | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [proud, setProud] = useState(false);

  const shown = state?.stats.filter((stat) => stat.enabled) ?? [], running = shown.filter((stat) => stat.state === "active" && !stat.problem);
  const broken = Boolean(state && (state.issues.some((issue) => issue.level === "error") || shown.some((stat) => stat.problem && !["limit", "premium"].includes(stat.problem))));
  const fresh = Boolean(state && !state.configured && !skipped);
  const mood: CloudyMood = !state ? page.failed ? "worried" : "curious" : !page.enabled ? "resting" : broken ? "worried" : fresh ? "curious" : proud ? "happy" : shown.length ? "calm" : "curious";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));

  const name = t("Server-Statistiken", "Server statistics");
  if (!state || !value) return page.failed ? <LoadFailed name={name} onRetry={() => void page.refresh()} t={t} />
    : <div className="ct-event ct-stats" data-calm={page.calm || undefined}><div className="ct-overview-card ct-stats-loading" role="status"><span className="sr-only">{t("Wird geladen …", "Loading…")}</span><i /><i /><i /></div></div>;

  /** Statistics take effect at once. Only advanced settings wait for the save bar. */
  const act = async (key: string, body: Record<string, unknown>, done: string, options: { leave?: boolean; look?: (stat: Stat, created: string | null) => boolean } = {}) => {
    if (working) return false;
    setWorking(key); if (options.leave) setLeaving(key);
    try {
      const answer = await api.updateServerStats(guildId, body);
      page.take(answer);
      const next = readServerStats(answer), failed = options.look && next.stats.find((stat) => options.look!(stat, answer?.created_id ?? null) && stat.problem), words = failed && next.problems[failed.problem!];
      if (words) toast.error(t(`Gespeichert, aber: ${words[0]}`, `Saved, but: ${words[1]}`)); else { toast.success(done); setProud(true); }
      return true;
    } catch (error: any) {
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
      void page.refresh();
      return false;
    } finally { setWorking(null); setLeaving(null); }
  };
  const same = (key: string) => (stat: Stat) => stat.key === key;
  const switchPreset = (stat: Stat, enabled: boolean) => act(stat.key, { [`${stat.key}_enabled`]: enabled }, enabled ? t(`${stat.name} steht jetzt in Discord.`, `${stat.name} is now in Discord.`) : t("Ausgeschaltet. Der Kanal ist entfernt.", "Switched off. The channel is removed."), { leave: !enabled, look: same(stat.key) });
  const toggle = async (stat: Stat) => {
    if (stat.enabled && stat.channelName && !await confirm({ title: { de: "Statistik ausschalten?", en: "Switch the statistic off?" }, confirmLabel: { de: "Ausschalten", en: "Switch off" },
      message: stat.ownChannel ? { de: `„${stat.channelName}“ bekommt seinen alten Namen zurück.`, en: `“${stat.channelName}” gets its former name back.` } : { de: `Der Kanal „${stat.channelName}“ wird aus Discord entfernt. Einschalten legt ihn neu an.`, en: `The channel “${stat.channelName}” is removed from Discord. Switching on creates it again.` } })) return;
    if (!stat.id) await switchPreset(stat, !stat.enabled);
    else await act(stat.key, counterBody(state, { id: stat.id, patch: { enabled: !stat.enabled } }), stat.enabled ? t("Ausgeschaltet. Die Statistik bleibt gespeichert.", "Switched off. The statistic stays saved.") : t("Eingeschaltet.", "Switched on."), { look: same(stat.key) });
  };
  const remove = async (stat: Stat) => {
    if (!await confirm({ title: { de: `„${stat.name}“ löschen?`, en: `Delete “${stat.name}”?` }, destructive: true, confirmLabel: { de: "Löschen", en: "Delete" },
      message: stat.ownChannel ? { de: "Die Statistik wird gelöscht. Der Kanal bleibt und bekommt seinen alten Namen zurück.", en: "The statistic is deleted. The channel stays and gets its former name back." } : { de: "Die Statistik und ihr Kanal in Discord werden gelöscht.", en: "The statistic and its channel in Discord are deleted." } })) return;
    if (await act(stat.key, counterBody(state, { id: stat.id, remove: true }), t("Gelöscht.", "Deleted."), { leave: true })) setEditing(null);
  };
  const save = async ({ stat, draft, channelChanged }: EditorResult) => {
    const channel = channelChanged ? { channel_id: draft.channelId } : {};
    const ok = stat && !stat.id ? await act(stat.key, { ...(state.premium ? { counter_styles: { [stat.key]: { name: draft.name, emoji: draft.emoji } } } : {}), ...(channelChanged ? { channels: { [stat.key]: draft.channelId } } : {}) }, t("Gespeichert.", "Saved."), { look: same(stat.key) })
      : await act(stat?.key ?? "new", counterBody(state, { id: stat?.id, patch: { source: draft.source, name: draft.name, emoji: draft.emoji, roles: draft.roles, exclude: draft.exclude, match: draft.match, people: draft.people, ...channel } }),
        stat ? t("Gespeichert.", "Saved.") : t(`${draft.name} steht jetzt in Discord.`, `${draft.name} is now in Discord.`), { look: (entry, created) => stat ? entry.key === stat.key : entry.id === created });
    if (ok) setEditing(null);
  };
  const finish = async ({ kinds, category }: SetupAnswer) => {
    if (!page.enabled) {
      const answer = await api.setGuildModuleState(guildId, "server-stats", true).catch((error: any) => { toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again.")); });
      if (!answer?.enabled) return;
      window.dispatchEvent(new CustomEvent("guild-module-state", { detail: { guildId, module: "server-stats", enabled: true } }));
    }
    if (await act("setup", { ...Object.fromEntries(kinds.map((kind) => [`${kind}_enabled`, true])), ...(category ? { category_id: category } : {}), ...(state.current ? { options: { setup_done: true } } : {}) },
      t("Fertig. Die Kanäle stehen in Discord.", "Done. The channels are in Discord."), { look: (stat) => kinds.includes(stat.key) })) setSkipped(true);
  };
  const skip = async () => { setSkipped(true); if (state.current) await api.updateServerStats(guildId, { options: { setup_done: true } }).then(page.take, () => undefined); };
  const again = async () => {
    setWorking("refresh");
    try { page.take(await api.refreshServerStats(guildId)); toast.success(t("Alles geprüft.", "Everything checked.")); }
    catch (error: any) { toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again.")); }
    finally { setWorking(null); }
  };

  const busy = Boolean(working), count = running.length;
  const sentence = fresh ? t("Zeige Zahlen deines Servers als Kanalnamen. CloudTIX hält sie aktuell.", "Show numbers of your server as channel names. CloudTIX keeps them up to date.")
    : !page.enabled ? t("Ausgeschaltet. Die Kanäle bleiben, zeigen aber keine neuen Zahlen.", "Switched off. The channels stay but show no new numbers.")
      : !shown.length ? t("Noch zeigt kein Kanal eine Zahl.", "No channel shows a number yet.") : count < shown.length ? t(`${count} von ${shown.length} Statistiken laufen.`, `${count} of ${shown.length} statistics are running.`)
        : count === 1 ? t("1 Statistik läuft in deinem Server.", "1 statistic is running on your server.") : t(`${count} Statistiken laufen in deinem Server.`, `${count} statistics are running on your server.`);
  const bubble = !page.enabled ? t("Ich zähle gerade nicht.", "I’m not counting right now.") : fresh ? step === 0 ? t("Such dir aus, was ich zählen soll.", "Pick what I should count.") : t("Gleich geschafft. Wo sollen sie hin?", "Almost there. Where should they go?")
    : broken ? t("Hier brauche ich deine Hilfe.", "I need your help here.") : editing === "new" ? t("Was soll ich noch zählen?", "What else should I count?") : proud ? t("Steht! Ich zähle weiter mit.", "It’s up! I’ll keep counting.") : !shown.length ? t("Ein Tipp genügt, dann zähle ich los.", "One tap and I start counting.") : null;

  return <div className="cloudtix-workspace-server-overview ct-event ct-stats" data-calm={page.calm || undefined} data-off={!page.enabled || undefined} data-no-translate>
    <EventHero name={name} showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t}
      actions={state.current && page.enabled && shown.length > 0 && !editing && <button type="button" className="ct-hero-button is-quiet" disabled={busy} onClick={() => void again()}><RefreshCw size={18} className={working === "refresh" ? "animate-spin" : undefined} aria-hidden="true" />{t("Jetzt prüfen", "Check now")}</button>} />
    {!state.current && <Notice>{t("Eigene Statistiken ohne Premium, Filter und die erweiterten Einstellungen erscheinen nach dem nächsten Update des Bots.", "Custom statistics without Premium, filters and the advanced settings appear after the next bot update.")}</Notice>}
    {state.issues.length > 0 && <ul className="ct-hp-issues" role="status">{state.issues.map((issue) => <li key={issue.code} data-level={issue.level}>{issue.level === "info" ? <Info size={20} aria-hidden="true" /> : <CircleAlert size={20} aria-hidden="true" />}<p>{t(issue.text[0], issue.text[1])}</p></li>)}</ul>}

    {fresh ? <StatsSetup guildId={guildId} state={state} busy={busy} step={step} t={t} onStep={setStep} onDone={(answer) => void finish(answer)} onSkip={() => void skip()} />
      : editing ? <div className="ct-stats-view" key="editor"><StatEditor key={editing === "new" ? "new" : editing.key} guildId={guildId} state={state} stat={editing === "new" ? null : editing} busy={busy} t={t} onSave={(result) => void save(result)} onRemove={(stat) => void remove(stat)} onClose={() => setEditing(null)} /></div>
        : <div className="ct-stats-view" key="list" data-back>
          <StatList guildId={guildId} state={state} running={page.enabled} busy={busy} leaving={leaving} calm={page.calm} t={t} onToggle={(stat) => void toggle(stat)} onEdit={setEditing} onRemove={(stat) => void remove(stat)} onCreate={() => setEditing("new")}
            onOrder={(order) => act("order", { order }, t("Reihenfolge gespeichert.", "Order saved."))} />
          <QuickAdd guildId={guildId} state={state} busy={busy} adding={working} t={t} onAdd={(stat) => void switchPreset(stat, true)} />
          <Advanced guildId={guildId} state={state} value={value} busy={page.busy === "save"} t={t} set={page.set} />
        </div>}
    <StickySaveBar id="server-stats-save-bar" count={page.dirty} busy={page.busy === "save"} shake={guard.shake} headerAction={false} onDiscard={page.discard} onSave={page.save} />
  </div>;
}

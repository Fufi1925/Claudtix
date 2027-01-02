"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Pencil, Plus, RefreshCw, Send, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { DiscordEmoji } from "@/components/dashboard/discord-emoji";
import { EventHero, LoadFailed, Notice, Part, Setting } from "@/components/dashboard/event-message";
import { useModuleSwitch } from "@/components/dashboard/guild-module-status";
import { PageSkeleton, useGuildRoles } from "@/components/dashboard/setup-steps";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { useCalmMotion } from "@/lib/calm-motion";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import type { Copy } from "@/lib/community-events";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { panelTitle, readPanels, roleProblem, type Panel, type PanelDraft, type PanelState } from "@/lib/role-panels";
import { PanelCreate } from "./panel-create";
import { PanelEditor } from "./panel-editor";
import { KIND_ICONS, kindWords } from "./panel-fields";

/** Each panel looks like its message: heading, roles, and what it does below. */
function PanelList({ state, busy, t, onEdit, onToggle, onResend, onDelete }: {
  state: PanelState; busy: boolean; t: Copy; onEdit: (panel: Panel) => void; onToggle: (panel: Panel) => void; onResend: (panel: Panel) => void; onDelete: (panel: Panel) => void;
}) {
  return <ul className="ct-rp-list" data-no-translate>{state.panels.map((panel) => {
    const Icon = KIND_ICONS[panel.kind], title = panelTitle(panel, state, t), members = panel.info.reduce((sum, role) => sum + role.members, 0);
    const problems = [...panel.problems, ...new Set(panel.info.map((role) => role.problem).filter(Boolean))] as string[], gone = panel.problems.includes("message_gone");
    return <li key={panel.id} className="ct-overview-card" data-off={!panel.enabled || undefined}>
      <header><div><h2>{title}</h2><p><Icon size={16} aria-hidden="true" />{kindWords(panel.kind, t).name}{panel.channelName ? ` · #${panel.channelName}` : state.searching && !panel.channel_id && !gone ? ` · ${t("Kanal wird gesucht …", "Looking for the channel…")}` : ""}</p></div>
        {state.current && <DashboardToggle checked={panel.enabled} disabled={busy} onChange={() => onToggle(panel)} aria-label={t(`Panel „${title}“ aktiv`, `Panel “${title}” active`)} />}</header>
      <ul className="ct-rp-chips">{panel.roles.slice(0, 8).map((role, index) => <li key={role.role_id} className="ct-vanity-pill" data-missing={!panel.info[index].name || undefined}>
        {role.emoji ? <DiscordEmoji value={role.emoji} className="h-4 w-4" /> : <i style={{ background: panel.info[index].colour || "#99aab5" }} aria-hidden="true" />}{panel.info[index].name ?? t("Gelöschte Rolle", "Deleted role")}</li>)}
        {panel.roles.length > 8 && <li className="ct-rp-rest">{t(`und ${panel.roles.length - 8} weitere`, `and ${panel.roles.length - 8} more`)}</li>}</ul>
      {problems.map((code) => <p key={code} className="ct-event-problem" role="alert">{roleProblem(code, t)}</p>)}
      <footer>{state.current && <span><Users size={17} aria-hidden="true" />{members === 1 ? t("1 vergebene Rolle", "1 role given") : t(`${members} vergebene Rollen`, `${members} roles given`)}</span>}
        {gone && <button type="button" className="ct-jail-more" disabled={busy} onClick={() => onResend(panel)}><Send size={17} aria-hidden="true" />{t("Neu senden", "Send again")}</button>}
        {panel.url && <a className="ct-jail-icon" href={panel.url} target="_blank" rel="noopener noreferrer" aria-label={t(`„${title}“ in Discord öffnen`, `Open “${title}” in Discord`)}><ExternalLink size={18} aria-hidden="true" /></a>}
        {state.current && <button type="button" className="ct-jail-icon" onClick={() => onEdit(panel)} disabled={busy} aria-label={t(`„${title}“ bearbeiten`, `Edit “${title}”`)}><Pencil size={18} aria-hidden="true" /></button>}
        <button type="button" className="ct-jail-icon" onClick={() => onDelete(panel)} disabled={busy} aria-label={t(`„${title}“ löschen`, `Delete “${title}”`)}><Trash2 size={18} aria-hidden="true" /></button></footer>
    </li>;
  })}</ul>;
}

export function RolePanelsWorkspace({ guildId }: { guildId: string }) {
  const en = useLanguage().language === "en";
  const t: Copy = useCallback((de, enText) => en ? enText : de, [en]);
  const confirm = useDashboardConfirmation(), control = useModuleSwitch(), calm = useCalmMotion();
  const roles = useGuildRoles(guildId);
  const [state, setState] = useState<PanelState | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"list" | "new" | { edit: string }>("list");
  const [finished, setFinished] = useState(false);
  const [reaction, setReaction] = useState<"added" | "removed" | null>(null);
  const acting = useRef(false), timer = useRef<number | undefined>(undefined);
  const enabled = control?.enabled !== false;

  const refresh = useCallback(async () => {
    try { setState(readPanels(await api.getRolePanels(guildId))); setFailed(false); } catch { setFailed(true); }
  }, [guildId]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const searching = state?.searching;
  useEffect(() => {
    // Former entries never stored their channel. The bot looks for them once.
    const again = window.setInterval(() => { if (!document.hidden && !acting.current) void refresh(); }, searching ? 4_000 : 60_000);
    return () => window.clearInterval(again);
  }, [refresh, searching]);

  const react = (change: "added" | "removed") => {
    setReaction(change);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setReaction(null), 4000);
  };
  /** One change at a time. Every answer brings the complete state along. */
  const act = async (work: () => Promise<any>, done: string) => {
    if (acting.current) return false;
    acting.current = true; setBusy(true);
    try {
      const answer = await work();
      if (answer?.config?.version) setState(readPanels(answer.config)); else await refresh();
      toast.success(done);
      return true;
    } catch (error: any) {
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
      return false;
    } finally { acting.current = false; setBusy(false); }
  };

  const broken = Boolean(state && (!state.canManage || state.panels.some((panel) => panel.enabled && (panel.problems.length || panel.info.some((role) => role.problem)))));
  const mood: CloudyMood = !state ? failed ? "worried" : "curious" : !enabled ? "resting" : reaction === "added" || finished ? "happy" : broken && view === "list" ? "worried" : state.panels.length ? "calm" : "curious";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));

  const name = t("Reaktions-Rollen", "Reaction roles");
  if (!state) return failed ? <LoadFailed name={name} onRetry={() => void refresh()} t={t} /> : <PageSkeleton label={t("Reaktions-Rollen werden geladen", "Loading reaction roles")} rows={2} />;

  const first = state.panels.length === 0, editing = typeof view === "object" ? state.panels.find((panel) => panel.id === view.edit) ?? null : null;
  const creating = first || view === "new";
  const create = async (draft: PanelDraft) => {
    const { channel_id, message_id, ...panel } = draft;
    const ok = await act(async () => {
      if (state.current) return api.createRolePanel(guildId, { ...panel, channel_id, ...(draft.own ? {} : { message_id }) });
      for (const role of draft.roles) await api.createRolePanel(guildId, { channel_id, message_id, emoji: role.emoji, role_id: role.role_id });
    }, draft.own ? t("Panel gesendet.", "Panel sent.") : t("Reaktionen hinzugefügt.", "Reactions added."));
    if (!ok) return;
    setView("list"); setFinished(true);
    if (!enabled) control?.toggle();
  };
  const resend = (panel: Panel) => void act(() => api.resendRolePanel(guildId, panel.id), t("Panel neu gesendet.", "Panel sent again."));
  const remove = async (panel: Panel) => {
    const title = panelTitle(panel, state, t);
    if (!await confirm({ title: { de: `„${title}“ löschen?`, en: `Delete “${title}”?` }, destructive: true, confirmLabel: { de: "Panel löschen", en: "Delete panel" },
      message: panel.own ? { de: "Die Nachricht verschwindet aus Discord. Mitglieder behalten ihre Rollen.", en: "The message disappears from Discord. Members keep their roles." }
        : { de: "CloudTIX entfernt seine Reaktionen. Die Nachricht bleibt, Mitglieder behalten ihre Rollen.", en: "CloudTIX removes its reactions. The message stays and members keep their roles." } })) return;
    const ok = await act(async () => {
      if (state.current) return api.deleteRolePanel(guildId, panel.id);
      for (const role of panel.roles) await api.removeOldReaction(guildId, panel.message_id, role.emoji);
    }, t("Panel gelöscht.", "Panel deleted."));
    if (ok) { setView("list"); setFinished(false); }
  };
  const check = () => void act(async () => {
    const answer = await api.checkRolePanels(guildId);
    if (answer.gone) toast.warning(answer.gone === 1 ? t("1 Nachricht gibt es nicht mehr.", "1 message no longer exists.") : t(`${answer.gone} Nachrichten gibt es nicht mehr.`, `${answer.gone} messages no longer exist.`));
    return answer;
  }, t("Alle Nachrichten geprüft. Fehlende Reaktionen sind wieder da.", "All messages checked. Missing reactions are back."));

  const total = state.panels.reduce((sum, panel) => sum + panel.roles.length, 0);
  const sentence = first ? t("Mitglieder geben sich ihre Rollen selbst, mit einem Klick unter deiner Nachricht.", "Members give themselves roles with one click below your message.")
    : !enabled ? t("Ausgeschaltet. Deine Panels sind gespeichert.", "Switched off. Your panels are saved.")
      : state.panels.length === 1 ? t(`1 Panel mit ${total} ${total === 1 ? "Rolle" : "Rollen"}.`, `1 panel with ${total} ${total === 1 ? "role" : "roles"}.`) : t(`${state.panels.length} Panels mit ${total} Rollen.`, `${state.panels.length} panels with ${total} roles.`);
  const bubble = reaction === "added" ? t("Die nehme ich mit auf.", "I’ll add that one.") : reaction === "removed" ? t("Ist raus.", "It’s out.") : finished ? t("Gesendet! Probier es in Discord gleich aus.", "Sent! Try it in Discord right away.")
    : !enabled ? t("Ich mache Pause. Vergebene Rollen bleiben.", "I’m taking a break. Given roles stay.") : first ? t("Hallo! Lass uns dein erstes Panel bauen.", "Hi! Let’s build your first panel.")
      : broken && view === "list" ? t("Da braucht ein Panel deine Hilfe.", "One panel needs your help.") : null;

  return <div className="cloudtix-workspace-server-overview ct-event ct-rp" data-calm={calm || undefined} data-off={!enabled || undefined}>
    <EventHero name={name} showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t}
      actions={!creating && !editing && <button type="button" className="ct-hero-button" disabled={busy || state.panels.length >= state.max} onClick={() => { setFinished(false); setView("new"); }}><Plus size={18} aria-hidden="true" />{t("Neues Panel", "New panel")}</button>} />
    {!state.canManage && <Notice>{t("Dem Bot fehlt „Rollen verwalten“. Gib seiner Rolle dieses Recht in den Servereinstellungen von Discord.", "The bot needs “Manage Roles”. Give its role this permission in the Discord server settings.")}</Notice>}
    {!state.current && <Notice>{t("Reaktionen funktionieren schon. Buttons, Menüs und eigene Nachrichten erscheinen nach dem nächsten Update des Bots.", "Reactions already work. Buttons, menus and your own messages appear after the next bot update.")}</Notice>}
    {creating ? <PanelCreate guildId={guildId} state={state} roles={roles} first={first} calm={calm} busy={busy} t={t} onRole={react} onCreate={(draft) => void create(draft)} onCancel={() => setView("list")} />
      : editing ? <PanelEditor key={editing.id} guildId={guildId} panel={editing} state={state} roles={roles} calm={calm} busy={busy} t={t} onRole={react} onBack={() => setView("list")} onResend={() => resend(editing)} onDelete={() => void remove(editing)}
        onSave={(changes) => act(() => api.updateRolePanel(guildId, editing.id, changes), t("Panel gespeichert.", "Panel saved."))} />
        : <div className="ct-vanity-view">
          {finished && <p className="ct-event-ready" role="status"><Check size={20} aria-hidden="true" />{t("Dein Panel steht in Discord und funktioniert sofort.", "Your panel is in Discord and works right away.")}</p>}
          <PanelList state={state} busy={busy} t={t} onEdit={(panel) => { setFinished(false); setView({ edit: panel.id }); }} onResend={resend} onDelete={(panel) => void remove(panel)}
            onToggle={(panel) => void act(() => api.updateRolePanel(guildId, panel.id, { enabled: !panel.enabled }), panel.enabled ? t("Panel pausiert. Vergebene Rollen bleiben.", "Panel paused. Given roles stay.") : t("Panel ist aktiv.", "Panel is active."))} />
          <section className="ct-overview-card ct-auto-advanced" data-no-translate><Part title={t("Erweiterte Einstellungen", "Advanced settings")} text={t("Direktnachrichten und Prüfung", "Direct messages and check")}>
            <Setting title={t("Mitglied per Direktnachricht informieren", "Inform members by direct message")} text={t("Nur bei Reaktionen. Buttons und Menüs antworten immer sichtbar für die Person selbst.", "Only for reactions. Buttons and menus always answer privately.")}>
              {(id) => <DashboardToggle checked={state.dm} disabled={busy} onChange={(event) => void act(() => api.saveRolePanelSettings(guildId, { dm_enabled: event.target.checked }), t("Gespeichert.", "Saved."))} aria-labelledby={id} />}</Setting>
            <Setting title={t("Nachrichten prüfen", "Check messages")} text={t("Findet gelöschte Nachrichten und setzt fehlende Reaktionen wieder.", "Finds deleted messages and puts missing reactions back.")}>
              {() => <button type="button" className="ct-jail-more ct-rp-check" disabled={busy} onClick={check}><RefreshCw size={17} className={busy ? "animate-spin" : undefined} aria-hidden="true" />{t("Jetzt prüfen", "Check now")}</button>}</Setting>
          </Part></section>
        </div>}
  </div>;
}

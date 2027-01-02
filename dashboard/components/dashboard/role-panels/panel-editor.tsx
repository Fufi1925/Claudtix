"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Send, Trash2 } from "lucide-react";
import { Notice } from "@/components/dashboard/event-message";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import type { GuildRole } from "@/components/dashboard/setup-steps";
import type { Copy } from "@/lib/community-events";
import { panelChanges, panelTitle, roleProblem, rolesProblem, type Panel, type PanelDraft, type PanelKind, type PanelState } from "@/lib/role-panels";
import { withEmojis } from "./panel-create";
import { PanelAdvanced, RoleRows, Wording, kindWords } from "./panel-fields";
import { PanelPreview } from "./panel-preview";

/** One panel with everything in view: roles and text first, the rest closed. */
export function PanelEditor({ guildId, panel, state, roles, calm, busy, t, onRole, onSave, onResend, onDelete, onBack }: {
  guildId: string; panel: Panel; state: PanelState; roles: ReadonlyMap<string, GuildRole>; calm: boolean; busy: boolean; t: Copy; onRole: (change: "added" | "removed") => void;
  onSave: (changes: Partial<PanelDraft>) => Promise<boolean>; onResend: () => void; onDelete: () => void; onBack: () => void;
}) {
  const [edited, setEdited] = useState<Partial<PanelDraft>>({});
  const draft: PanelDraft = { ...panel, ...edited }, changes = panelChanges(panel, draft), dirty = Object.keys(changes).length;
  const set = (patch: Partial<PanelDraft>) => setEdited((old) => ({ ...old, ...patch }));
  const guard = useSaveGuard(dirty, "panel-save-bar");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: "nearest" }); }, []);
  const limit = state.limits[draft.kind], problem = rolesProblem(draft, limit, t), gone = panel.problems.includes("message_gone");
  const problems = new Map(panel.info.filter((role) => role.problem).map((role) => [role.id, role.problem!]));
  return <div className="ct-vanity-view ct-rp-editor" data-no-translate>
    <header className="ct-social-head"><button type="button" className="ct-jail-icon" onClick={onBack} aria-label={t("Zurück zu allen Panels", "Back to all panels")}><ArrowLeft size={20} aria-hidden="true" /></button>
      <div><h2 ref={heading} tabIndex={-1}>{panelTitle(panel, state, t)}</h2>{panel.url && <a href={panel.url} target="_blank" rel="noopener noreferrer">{panel.channelName ? `#${panel.channelName}` : t("In Discord öffnen", "Open in Discord")}<ExternalLink size={14} aria-hidden="true" /></a>}</div></header>
    {panel.problems.map((code) => <Notice key={code}>{roleProblem(code, t)}{gone && " "}{gone && t("Alle Einstellungen sind noch da. Sende das Panel einfach neu.", "All settings are still here. Just send the panel again.")}</Notice>)}
    <div className="ct-event-editor">
      <div className="ct-event-pane">
        {panel.own && <div className="ct-vanity-segments" role="group" aria-label={t("Art der Auswahl", "How members choose")}>{(["button", "menu", "reaction"] as PanelKind[]).map((kind) =>
          <button key={kind} type="button" aria-pressed={draft.kind === kind} onClick={() => set({ kind, roles: withEmojis(draft.roles, kind) })}>{kindWords(kind, t).name}</button>)}</div>}
        <h3>{t("Rollen", "Roles")}</h3>
        <RoleRows guildId={guildId} draft={draft} limit={limit} roles={roles} problems={problems} calm={calm} disabled={busy} t={t} onChange={(next, change) => { set({ roles: next }); if (change) onRole(change); }} />
        {problem && <p className="ct-event-problem" role="alert">{problem}</p>}
        {panel.own && <>
          <h3>{t("Nachricht", "Message")}</h3>
          <div className="ct-vanity-field"><b>{t("Kanal", "Channel")}</b><ChannelPicker guildId={guildId} value={draft.channel_id} allowClear={false} onChange={(next) => { if (next) set({ channel_id: next }); }} placeholder={t("Kanal wählen", "Choose a channel")} channelTypes={["0", "5"]} disabled={busy} />
            {changes.channel_id && panel.channel_id && <p>{t("Das Panel zieht um: CloudTIX sendet es im neuen Kanal und löscht die alte Nachricht.", "The panel moves: CloudTIX sends it in the new channel and deletes the old message.")}</p>}</div>
          <Wording draft={draft} state={state} t={t} set={set} />
        </>}
        <PanelAdvanced guildId={guildId} draft={draft} state={state} t={t} set={set} />
      </div>
      <div className="ct-event-side"><PanelPreview draft={draft} state={state} roles={roles} t={t} /></div>
    </div>
    <div className="ct-social-end">
      {(panel.own || gone) && <button type="button" className="ct-hp-text-button" disabled={busy || dirty > 0} title={dirty ? t("Speichere zuerst deine Änderungen.", "Save your changes first.") : undefined} onClick={onResend}><Send size={17} aria-hidden="true" />{t("Neu senden", "Send again")}</button>}
      <button type="button" className="ct-hp-text-button" disabled={busy} onClick={onDelete}><Trash2 size={17} aria-hidden="true" />{t("Panel löschen", "Delete panel")}</button>
    </div>
    <StickySaveBar id="panel-save-bar" count={dirty} busy={busy} shake={guard.shake} headerAction={false} onDiscard={() => setEdited({})} onSave={() => { if (!problem) void onSave(changes).then((done) => { if (done) setEdited({}); }); }} />
  </div>;
}

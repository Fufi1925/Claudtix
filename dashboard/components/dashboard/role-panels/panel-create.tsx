"use client";

import { useState } from "react";
import { ArrowLeft, Loader2, Send } from "lucide-react";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { SetupSteps, StepPane, type GuildRole } from "@/components/dashboard/setup-steps";
import type { Copy } from "@/lib/community-events";
import { EMPTY_DRAFT, nextEmoji, rolesProblem, type PanelDraft, type PanelKind, type PanelRole, type PanelState } from "@/lib/role-panels";
import { KindChoice, MessageChoice, PanelAdvanced, RoleRows, Wording } from "./panel-fields";
import { PanelPreview } from "./panel-preview";

/** Switching to reactions needs an emoji per role. Chosen ones stay. */
export const withEmojis = (roles: readonly PanelRole[], kind: PanelKind): PanelRole[] => kind !== "reaction" ? [...roles]
  : roles.reduce<PanelRole[]>((done, role) => [...done, role.emoji ? role : { ...role, emoji: nextEmoji([...done, ...roles.filter((other) => other.emoji)]) }], []);

/** A new panel in three steps, also the setup of a fresh module. The preview grows along. */
export function PanelCreate({ guildId, state, roles, first, calm, busy, t, onRole, onCreate, onCancel }: {
  guildId: string; state: PanelState; roles: ReadonlyMap<string, GuildRole>; first: boolean; calm: boolean; busy: boolean; t: Copy;
  onRole: (change: "added" | "removed") => void; onCreate: (draft: PanelDraft) => void; onCancel?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [moved, setMoved] = useState<"next" | "back" | null>(null);
  // A former bot can only add reactions to a message that exists.
  const [draft, setDraft] = useState<PanelDraft>(state.current ? EMPTY_DRAFT : { ...EMPTY_DRAFT, kind: "reaction", own: false });
  const set = (patch: Partial<PanelDraft>) => setDraft((old) => ({ ...old, ...patch }));
  const go = (next: number) => { setMoved(next > step ? "next" : "back"); setStep(next); };
  const limit = state.limits[draft.kind], problem = rolesProblem(draft, limit, t);
  const placed = Boolean(draft.channel_id && (draft.own || draft.message_id));
  return <div className="ct-event-editor ct-rp-create" data-no-translate>
    <form className="ct-event-pane ct-setup" onSubmit={(event) => { event.preventDefault(); if (step < 2) go(step + 1); else if (placed && !problem) onCreate(draft); }}>
      <SetupSteps names={[t("Art", "Type"), t("Rollen", "Roles"), draft.own ? t("Nachricht", "Message") : t("Ziel", "Target")]} step={step} onStep={go} t={t} />
      {step === 0 && <StepPane key="kind" title={t("Wie wählen Mitglieder ihre Rollen?", "How do members choose their roles?")} back={moved === "back"} moved={moved !== null}>
        <KindChoice value={draft.kind} only={state.current ? undefined : ["reaction"]} t={t} onChange={(kind) => set({ kind, own: kind === "reaction" ? draft.own : true, roles: withEmojis(draft.roles, kind), ...(draft.own ? {} : { channel_id: "", message_id: "" }) })} />
        {draft.kind === "reaction" && state.current && <div className="ct-vanity-field ct-event-reveal"><b>{t("Auf welcher Nachricht?", "On which message?")}</b><div className="ct-vanity-segments" role="group" aria-label={t("Auf welcher Nachricht?", "On which message?")}>
          {([[true, t("Neue Nachricht", "New message")], [false, t("Vorhandene Nachricht", "Existing message")]] as const).map(([own, label]) => <button key={label} type="button" aria-pressed={draft.own === own} onClick={() => set({ own, channel_id: "", message_id: "" })}>{label}</button>)}</div></div>}
      </StepPane>}
      {step === 1 && <StepPane key="roles" title={t("Welche Rollen stehen zur Auswahl?", "Which roles can they choose from?")} text={draft.kind === "reaction" ? t(`Bis zu ${limit} Rollen, jede mit eigenem Emoji.`, `Up to ${limit} roles, each with its own emoji.`) : t(`Bis zu ${limit} Rollen. Ein Emoji ist freiwillig.`, `Up to ${limit} roles. An emoji is optional.`)} back={moved === "back"} moved>
        <RoleRows guildId={guildId} draft={draft} limit={limit} roles={roles} problems={new Map()} calm={calm} disabled={busy} t={t} onChange={(next, change) => { set({ roles: next }); if (change) onRole(change); }} />
      </StepPane>}
      {step === 2 && <StepPane key="place" title={draft.own ? t("Wo soll die Nachricht stehen?", "Where should the message go?") : t("Welche Nachricht ist gemeint?", "Which message do you mean?")} back={false} moved>
        {draft.own ? <><div className="ct-vanity-field"><b>{t("Kanal", "Channel")}</b><ChannelPicker guildId={guildId} value={draft.channel_id} onChange={(next) => set({ channel_id: next || "" })} placeholder={t("Kanal wählen", "Choose a channel")} channelTypes={["0", "5"]} disabled={busy} /></div>
          <Wording draft={draft} state={state} t={t} set={set} /></> : <MessageChoice guildId={guildId} channel={draft.channel_id} message={draft.message_id} listed={state.current} disabled={busy} t={t} onChange={set} />}
        {state.current && <PanelAdvanced guildId={guildId} draft={draft} state={state} t={t} set={set} />}
      </StepPane>}
      {step === 1 && draft.roles.length > 0 && problem && <p className="ct-event-problem" role="alert">{problem}</p>}
      <div className="ct-vanity-actions">
        {step > 0 ? <button type="button" className="ct-hero-button is-quiet" disabled={busy} onClick={() => go(step - 1)}><ArrowLeft size={18} aria-hidden="true" />{t("Zurück", "Back")}</button>
          : onCancel && !first && <button type="button" className="ct-hero-button is-quiet" onClick={onCancel}>{t("Abbrechen", "Cancel")}</button>}
        <button type="submit" className="ct-hero-button" disabled={busy || step === 1 && Boolean(problem) || step === 2 && !placed}>{step < 2 ? t("Weiter", "Continue")
          : <>{busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}{draft.own ? t("Panel senden", "Send panel") : t("Reaktionen hinzufügen", "Add reactions")}</>}</button>
      </div>
    </form>
    <div className="ct-event-side"><PanelPreview draft={draft} state={state} roles={roles} t={t} /></div>
  </div>;
}

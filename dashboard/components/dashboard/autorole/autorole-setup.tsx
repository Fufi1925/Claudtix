"use client";

import { useState } from "react";
import { ArrowLeft, Bot, Check, Loader2, UserRound } from "lucide-react";
import { SetupSteps, StepPane, type GuildRole } from "@/components/dashboard/setup-steps";
import { GROUPS, type AutoGroup } from "@/lib/autorole";
import type { Copy } from "@/lib/community-events";
import { RoleSlots } from "./role-slots";

export const groupWords = (group: AutoGroup, t: Copy) => group === "humans"
  ? { name: t("Neue Mitglieder", "New members"), text: t("Alle Menschen, die deinem Server beitreten.", "Every person who joins your server.") }
  : { name: t("Neue Bots", "New bots"), text: t("Bots, die dein Team einlädt.", "Bots your team invites.") };
export const GROUP_ICONS = { humans: UserRound, bots: Bot };

/** First visit: who, which roles, done. */
export function AutoroleSetup({ guildId, max, roles, calm, busy, t, onRole, onFinish }: {
  guildId: string; max: number; roles: ReadonlyMap<string, GuildRole>; calm: boolean; busy: boolean; t: Copy; onRole: (change: "added" | "removed") => void;
  onFinish: (lists: Record<AutoGroup, string[]>) => void;
}) {
  const [step, setStep] = useState(0);
  const [moved, setMoved] = useState<"next" | "back" | null>(null);
  const [wanted, setWanted] = useState<Record<AutoGroup, boolean>>({ humans: true, bots: false });
  const [lists, setLists] = useState<Record<AutoGroup, string[]>>({ humans: [], bots: [] });
  const chosen = GROUPS.filter((group) => wanted[group]), ready = chosen.length > 0 && chosen.every((group) => lists[group].length > 0);
  const go = (next: number) => { setMoved(next > step ? "next" : "back"); setStep(next); };
  return <form className="ct-overview-card ct-setup" data-no-translate onSubmit={(event) => {
    event.preventDefault();
    if (step === 0) go(1); else if (ready) onFinish({ humans: wanted.humans ? lists.humans : [], bots: wanted.bots ? lists.bots : [] });
  }}>
    <SetupSteps names={[t("Für wen", "For whom"), t("Rollen", "Roles")]} step={step} onStep={go} t={t} />
    {step === 0 ? <StepPane key="who" title={t("Wer bekommt automatisch eine Rolle?", "Who receives a role automatically?")} back={moved === "back"} moved={moved !== null}>
      <div className="ct-auto-who">{GROUPS.map((group) => {
        const words = groupWords(group, t), Icon = GROUP_ICONS[group];
        return <label key={group} data-selected={wanted[group] || undefined}><input type="checkbox" checked={wanted[group]} onChange={(event) => setWanted({ ...wanted, [group]: event.target.checked })} />
          <Icon size={26} aria-hidden="true" /><span><b>{words.name}</b><small>{words.text}</small></span><Check className="ct-auto-tick" size={18} aria-hidden="true" /></label>;
      })}</div>
    </StepPane> : <StepPane key="roles" title={t("Welche Rollen sollen es sein?", "Which roles should it be?")} text={t(`Bis zu ${max} je Gruppe. Du kannst das jederzeit ändern.`, `Up to ${max} per group. You can change this at any time.`)} back={false} moved>
      {chosen.map((group) => <section key={group} className="ct-auto-pick">{chosen.length > 1 && <h3>{groupWords(group, t).name}</h3>}
        <RoleSlots guildId={guildId} label={groupWords(group, t).name} value={lists[group]} max={max} roles={roles} problems={new Map()} calm={calm} disabled={busy} hint={group === chosen[chosen.length - 1]} t={t}
          onChange={(next, change) => { setLists({ ...lists, [group]: next }); onRole(change); }} /></section>)}
    </StepPane>}
    <div className="ct-vanity-actions">
      {step > 0 && <button type="button" className="ct-hero-button is-quiet" disabled={busy} onClick={() => go(0)}><ArrowLeft size={18} aria-hidden="true" />{t("Zurück", "Back")}</button>}
      <button type="submit" className="ct-hero-button" disabled={busy || (step === 0 ? !chosen.length : !ready)}>{busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}{step === 0 ? t("Weiter", "Continue") : t("Auto-Rollen starten", "Start auto roles")}</button>
    </div>
  </form>;
}

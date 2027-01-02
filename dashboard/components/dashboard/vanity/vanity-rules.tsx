"use client";

import { useEffect, useId, useState } from "react";
import { ArrowRight, Loader2, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { DashboardModal } from "@/components/dashboard/dashboard-modal";
import { Face, Setting } from "@/components/dashboard/event-message";
import { ChannelPicker, RolePicker } from "@/components/dashboard/pickers";
import { day } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import type { Copy, Person } from "@/lib/community-events";
import { normaliseTrigger, vanityProblem, type VanityMatch, type VanityRule } from "@/lib/vanity";
import { RolePill, StatusCard, useRoleLook } from "./status-card";

export type RuleDraft = { vanity: string; role_id: string; log_channel_id: string | null; match: VanityMatch; previous?: string };

/** One sentence becomes a rule: who carries this text receives this role. */
export function RuleForm({ guildId, rule, suggestion, logId, current, first, busy, t, onSave, onCancel }: {
  guildId: string; rule: VanityRule | null; suggestion: string | null; logId: string | null; /** False while the bot runs the former version. */ current: boolean; first: boolean; busy: boolean; t: Copy;
  onSave: (draft: RuleDraft) => void; onCancel?: () => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState(rule?.display ?? (suggestion ? `.gg/${suggestion}` : ""));
  const [roleId, setRoleId] = useState(rule?.roleId ?? "");
  const [log, setLog] = useState<string | null>(rule ? rule.logId : logId);
  const [word, setWord] = useState(rule?.match === "text");
  const trigger = normaliseTrigger(typed), match: VanityMatch = word || !current ? "text" : "invite";
  const look = useRoleLook(guildId, roleId);
  return <form className="ct-overview-card ct-vanity-form" data-no-translate onSubmit={(event) => {
    event.preventDefault();
    onSave({ vanity: trigger, role_id: roleId, log_channel_id: log, match, ...(rule ? { previous: rule.vanity } : {}) });
  }}>
    <div>
      <h2>{rule ? t("Regel bearbeiten", "Edit rule") : first ? t("In einer Minute eingerichtet", "Set up in a minute") : t("Neue Regel", "New rule")}</h2>
      <div className="ct-vanity-field"><label htmlFor={id}>{t("Dieser Text steht im Status", "This text is in the status")}</label>
        <input id={id} className="ct-settings-text" value={typed} maxLength={100} placeholder={t(".gg/dein-server", ".gg/your-server")} autoComplete="off" spellCheck={false} disabled={busy} onChange={(event) => setTyped(event.target.value)} />
        <p>{t("Einladungslink oder Code. Groß- und Kleinschreibung ist egal.", "Invite link or code. Upper and lower case do not matter.")}</p></div>
      <div className="ct-vanity-field"><b>{t("Dafür gibt es diese Rolle", "It gives this role")}</b>
        <RolePicker guildId={guildId} value={roleId} onChange={(next) => setRoleId(next || "")} placeholder={t("Rolle wählen", "Choose a role")} excludeManaged disabled={busy} /></div>
      {current && <Setting title={t("Auch ohne Link zählen", "Count without a link")} text={trigger ? t(`An: „${trigger}“ allein genügt.`, `On: “${trigger}” alone is enough.`) : t("An: Das Wort allein genügt.", "On: the word alone is enough.")}>
        {(labelId) => <DashboardToggle checked={word} disabled={busy} onChange={(event) => setWord(event.target.checked)} aria-labelledby={labelId} />}</Setting>}
      <Setting title={t("Protokoll", "Log")} text={t("Meldet jede vergebene und entfernte Rolle.", "Reports every role given and removed.")}>
        {() => <ChannelPicker guildId={guildId} value={log || ""} onChange={(next) => setLog(next || null)} placeholder={t("Kein Protokoll", "No log")} channelTypes={["0", "5"]} disabled={busy} />}</Setting>
      <div className="ct-vanity-actions">
        <button type="submit" className="ct-hero-button" disabled={busy || !trigger || !roleId}>{busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}{rule ? t("Regel speichern", "Save rule") : t("Regel anlegen", "Create rule")}</button>
        {onCancel && <button type="button" className="ct-hero-button is-quiet" onClick={onCancel} disabled={busy}>{t("Abbrechen", "Cancel")}</button>}
      </div>
    </div>
    <StatusCard trigger={trigger} match={match} role={look} t={t} />
  </form>;
}

export function RuleList({ rules, max, busy, t, onAdd, onEdit, onToggle, onRemove, onPeople }: {
  rules: readonly VanityRule[]; max: number; busy: boolean; t: Copy; onAdd: () => void; onEdit: (rule: VanityRule) => void; onToggle: (rule: VanityRule) => void; onRemove: (rule: VanityRule) => void; onPeople: (rule: VanityRule) => void;
}) {
  return <section className="ct-overview-card" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Deine Regeln", "Your rules")}</h2></div>
      <button type="button" className="ct-jail-more ct-vanity-add" onClick={onAdd} disabled={busy || rules.length >= max}><Plus size={18} aria-hidden="true" />{t("Neue Regel", "New rule")}</button></div>
    <ul className="ct-vanity-rules">{rules.map((rule) => {
      const problem = rule.problem ? rule.problemText && !/^[a-z_]+$/.test(rule.problem) ? rule.problemText : vanityProblem(rule.problem, t) : vanityProblem(rule.logProblem, t);
      return <li key={rule.vanity} data-off={!rule.enabled || undefined}>
        <span className="ct-vanity-says">{rule.display}</span><ArrowRight size={18} aria-hidden="true" />
        <RolePill role={rule.roleName ? { name: rule.roleName, colour: rule.roleColour } : null} t={t} />
        <button type="button" className="ct-vanity-people" onClick={() => onPeople(rule)}><Users size={17} aria-hidden="true" />{rule.holders === 1 ? t("1 Mitglied", "1 member") : t(`${rule.holders} Mitglieder`, `${rule.holders} members`)}</button>
        <span className="ct-vanity-tools">
          <DashboardToggle checked={rule.enabled} disabled={busy} onChange={() => onToggle(rule)} aria-label={t(`Regel ${rule.display} aktiv`, `Rule ${rule.display} active`)} />
          <button type="button" className="ct-jail-icon" onClick={() => onEdit(rule)} disabled={busy} aria-label={t(`${rule.display} bearbeiten`, `Edit ${rule.display}`)}><Pencil size={18} aria-hidden="true" /></button>
          <button type="button" className="ct-jail-icon" onClick={() => onRemove(rule)} disabled={busy} aria-label={t(`${rule.display} entfernen`, `Remove ${rule.display}`)}><Trash2 size={18} aria-hidden="true" /></button>
        </span>
        {problem && <p className="ct-event-problem" role="alert">{problem}</p>}
      </li>;
    })}</ul>
  </section>;
}

/** Deleting a rule raises one question, so the question is the dialog. */
export function RemoveRule({ rule, canTakeBack, busy, t, onClose, onRemove }: { rule: VanityRule; canTakeBack: boolean; busy: boolean; t: Copy; onClose: () => void; onRemove: (takeBack: boolean) => void }) {
  return <DashboardModal label={t("Regel entfernen", "Remove rule")} size="small" onClose={onClose} busy={busy}>
    <div className="ct-vanity-dialog" data-no-translate>
      <h2>{t(`„${rule.display}“ entfernen?`, `Remove “${rule.display}”?`)}</h2>
      <p>{rule.holders === 0 ? t("Gerade hat niemand die Rolle durch diese Regel.", "Nobody has the role through this rule right now.")
        : canTakeBack ? t("Was passiert mit den Rollen, die CloudTIX dafür vergeben hat?", "What happens to the roles CloudTIX gave for it?") : t("Vergebene Rollen behalten die Mitglieder.", "Members keep roles they already received.")}</p>
      <div>
        <button type="button" className="ct-hero-button" onClick={() => onRemove(false)} disabled={busy}>{rule.holders && canTakeBack ? t("Entfernen, Rollen behalten", "Remove, keep roles") : t("Entfernen", "Remove")}</button>
        {rule.holders > 0 && canTakeBack && <button type="button" className="ct-hero-button is-quiet" onClick={() => onRemove(true)} disabled={busy}>{t("Entfernen und Rollen zurücknehmen", "Remove and take roles back")}</button>}
        <button type="button" className="ct-hero-button is-quiet" onClick={onClose} disabled={busy}>{t("Abbrechen", "Cancel")}</button>
      </div>
    </div>
  </DashboardModal>;
}

export function RulePeople({ guildId, rule, t, onClose }: { guildId: string; rule: VanityRule; t: Copy; onClose: () => void }) {
  const [people, setPeople] = useState<ReadonlyArray<Person & { since: number; manual: boolean }> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    api.getVanityHolders(guildId, rule.vanity).then((data) => {
      if (alive) setPeople((data.holders || []).map((row: any) => ({ id: String(row.user_id), name: row.name || null, avatar: row.avatar || null, since: Number(row.since) || 0, manual: Boolean(row.manual) })));
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [guildId, rule.vanity]);
  return <DashboardModal label={t("Mitglieder mit dieser Rolle", "Members with this role")} size="small" onClose={onClose} dismissOutside>
    <div className="ct-vanity-dialog" data-no-translate>
      <header><h2>{rule.display}</h2><button type="button" className="ct-jail-icon" onClick={onClose} aria-label={t("Schließen", "Close")}><X size={20} aria-hidden="true" /></button></header>
      {failed ? <p role="alert">{t("Die Liste konnte nicht geladen werden.", "The list could not be loaded.")}</p> : !people ? <p role="status">{t("Wird geladen …", "Loading…")}</p>
        : people.length ? <ul>{people.map((person) => <li key={person.id}><Face person={person} /><div><b>{person.name || person.id}</b><small>{person.manual ? t("hatte die Rolle schon vorher", "already had the role") : person.since ? t(`seit ${day(person.since)}`, `since ${day(person.since)}`) : ""}</small></div></li>)}</ul>
          : <p>{t("Gerade trägt niemand diesen Text. Mitglieder, die offline sind, behalten ihre Rolle und stehen hier mit.", "Nobody carries this text right now. Members who are offline keep their role and are listed here too.")}</p>}
    </div>
  </DashboardModal>;
}

"use client";

import { useEffect, useId, useState } from "react";
import { Check, Minus } from "lucide-react";
import { CloudShape } from "@/components/dashboard/event-message";
import { api } from "@/lib/api";
import type { Copy } from "@/lib/community-events";
import { colour, shownTrigger, statusMatches, type VanityMatch } from "@/lib/vanity";

export type RoleLook = Readonly<{ name: string; colour: string | null }>;

/** Name and colour of a chosen role. The pickers only hand out its ID. */
export function useRoleLook(guildId: string, roleId: string): RoleLook | null {
  const [found, setFound] = useState<{ id: string; look: RoleLook | null }>({ id: "", look: null });
  useEffect(() => {
    if (!roleId) return;
    let alive = true;
    api.getRoles(guildId).then((roles) => {
      const role = roles.find((entry) => String(entry.id) === roleId);
      if (alive) setFound({ id: roleId, look: role ? { name: role.name, colour: colour(role.color) } : null });
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [guildId, roleId]);
  return found.id === roleId ? found.look : null;
}

export function RolePill({ role, t }: { role: RoleLook | null; t: Copy }) {
  return <span className="ct-vanity-pill" data-missing={!role || undefined}><i style={{ background: role?.colour || "#99aab5" }} aria-hidden="true" />{role?.name ?? t("Rolle", "Role")}</span>;
}

/**
 * A member as Discord shows one. The status can be edited, so everybody sees
 * which wording counts before a single member has to try it.
 */
export function StatusCard({ trigger, match, role, t }: { trigger: string; match: VanityMatch; role: RoleLook | null; t: Copy }) {
  const id = useId();
  const sample = trigger ? t(`komm zu ${shownTrigger(trigger, match)}`, `join ${shownTrigger(trigger, match)}`) : "";
  const [typed, setTyped] = useState<string | null>(null);
  const status = typed ?? sample;
  const counts = statusMatches(trigger, status, match);
  return <div className="ct-vanity-demo" data-counts={counts || undefined} data-no-translate>
    <div className="ct-vanity-profile" data-discord-preview data-theme-fixed="dark">
      <span className="ct-vanity-sky" aria-hidden="true"><CloudShape /><CloudShape /></span>
      <span className="ct-vanity-avatar" aria-hidden="true"><CloudShape /><i /></span>
      <label className="ct-vanity-bubble" htmlFor={id}><span className="sr-only">{t("Status zum Ausprobieren", "Status to try out")}</span>
        <input id={id} value={status} maxLength={128} placeholder={t("Dein Text erscheint hier", "Your text appears here")} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} /></label>
      <b>Mika</b><small>mika</small>
      <div className="ct-vanity-roles"><small>{t("Rollen", "Roles")}</small>{counts ? <RolePill key={role?.name ?? "role"} role={role} t={t} /> : <em>{t("Noch keine", "None yet")}</em>}</div>
    </div>
    <p role="status">{!trigger ? t("Gib einen Text ein und sieh zu, was passiert.", "Enter a text and watch what happens.")
      : counts ? <><Check size={18} aria-hidden="true" />{t("Dieser Status zählt.", "This status counts.")}</> : <><Minus size={18} aria-hidden="true" />{t("Dieser Status zählt nicht.", "This status does not count.")}</>}</p>
  </div>;
}

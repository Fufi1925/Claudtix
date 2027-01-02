"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { RolePicker } from "@/components/dashboard/pickers";
import type { GuildRole } from "@/components/dashboard/setup-steps";
import { isPowerful } from "@/lib/autorole";
import type { Copy } from "@/lib/community-events";
import { roleProblem } from "@/lib/role-panels";

/** Three places, so everybody sees at once how many roles are possible. */
export function RoleSlots({ guildId, label, value, max, roles, problems, calm, disabled, hint = true, t, onChange }: {
  guildId: string; label: string; value: readonly string[]; max: number; roles: ReadonlyMap<string, GuildRole>; /** What the bot says about saved roles. */ problems: ReadonlyMap<string, string>;
  calm: boolean; disabled?: boolean; /** Once per page is enough. */ hint?: boolean; t: Copy; onChange: (roles: string[], change: "added" | "removed") => void;
}) {
  const [leaving, setLeaving] = useState<string | null>(null);
  const remove = (id: string) => {
    const done = () => { setLeaving(null); onChange(value.filter((role) => role !== id), "removed"); };
    if (calm) return done();
    setLeaving(id);
    window.setTimeout(done, 170);
  };
  const known = [...roles.values()], top = known[0]?.botTop ?? 0;
  const hidden = top ? known.filter((role) => !role.managed && role.name !== "@everyone" && role.position >= top).length : 0;
  return <div className="ct-slots" role="group" aria-label={label}>
    <ul>
      {value.map((id) => {
        const role = roles.get(id), missing = roles.size > 0 && !role;
        const problem = missing ? "role_missing" : role && role.botTop && role.position >= role.botTop ? "role_high" : problems.get(id) ?? null;
        const name = role?.name ?? (missing ? t("Gelöschte Rolle", "Deleted role") : "…");
        return <li key={id} data-leaving={leaving === id || undefined} data-problem={Boolean(problem) || undefined}>
          <i style={{ background: role?.colour || "#99aab5" }} aria-hidden="true" /><b>{name}</b>
          <button type="button" className="ct-jail-icon" disabled={disabled || leaving !== null} onClick={() => remove(id)} aria-label={t(`${name} entfernen`, `Remove ${name}`)}><X size={18} aria-hidden="true" /></button>
          {(problem || isPowerful(role?.permissions)) && <p className="ct-event-problem" role={problem ? "alert" : undefined}>{roleProblem(problem, t) ?? t("Diese Rolle hat Teamrechte. Jeder Beitritt bekommt sie.", "This role has team permissions. Everyone who joins receives them.")}</p>}
        </li>;
      })}
      {value.length < max && <li className="ct-slot-add"><RolePicker guildId={guildId} value="" assignable searchable allowClear={false} excludeIds={[...value]} disabled={disabled} placeholder={t("Rolle hinzufügen", "Add a role")}
        onChange={(id) => { if (id && !value.includes(id)) onChange([...value, id], "added"); }} /></li>}
      {Array.from({ length: Math.max(0, max - value.length - 1) }, (_, index) => <li key={`free-${index}`} className="ct-slot-free" aria-hidden="true" />)}
    </ul>
    {hint && hidden > 0 && value.length < max && <p>{hidden === 1 ? t("1 Rolle steht über der Bot-Rolle und fehlt deshalb in der Auswahl.", "1 role is above the bot role and therefore not in the list.")
      : t(`${hidden} Rollen stehen über der Bot-Rolle und fehlen deshalb in der Auswahl.`, `${hidden} roles are above the bot role and therefore not in the list.`)}</p>}
  </div>;
}

"use client";

import { useState } from "react";
import { ChevronDown, Crown, ShieldCheck, X } from "lucide-react";
import { Face } from "@/components/dashboard/event-message";
import { UserPicker } from "@/components/dashboard/user-picker";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import type { Copy, Person } from "@/lib/community-events";
import type { Area, NukeSettings } from "@/lib/protection";

type Props = { guildId: string; areas: readonly Area[]; people: readonly Person[]; trustedBots: readonly Person[]; value: NukeSettings; mayWeaken: boolean; isOwner: boolean; en: boolean; t: Copy; set: (patch: Partial<NukeSettings>) => void };

/** Who may do what without being stopped. As little as possible, so every entry shows its areas. */
export function AntinukePeople({ guildId, areas, people, trustedBots, value, mayWeaken, isOwner, en, t, set }: Props) {
  const confirm = useDashboardConfirmation();
  const [open, setOpen] = useState<string | null>(null);
  const known = (id: string): Person => people.find((person) => person.id === id) ?? { id, name: null, avatar: null };
  const entries = Object.entries(value.exceptions), word = en ? 1 : 0;
  const save = (id: string, keys: readonly string[] | null) => {
    const next = { ...value.exceptions };
    if (keys) next[id] = keys; else delete next[id];
    set({ exceptions: next });
  };
  const trust = async (id: string) => {
    if (!id || value.trusted.includes(id)) return;
    if (await confirm({ title: { de: "Vertrauensperson festlegen?", en: "Add a trusted person?" }, destructive: true, confirmLabel: { de: "Festlegen", en: "Add" },
      message: { de: "Diese Person darf Anti-Nuke ändern oder ausschalten und wird nie gestoppt. Wird das Konto gehackt, hält nichts es auf.", en: "This person may change or turn off Anti-Nuke and is never stopped. If the account is hijacked, nothing stops it." } })) set({ trusted: [...value.trusted, id] });
  };
  return <div className="ct-guard-people">
    <h3>{t("Ausnahmen", "Exceptions")}</h3>
    <p className="ct-jail-hint">{t("Diese Personen und Bots werden in den gewählten Bereichen nicht gestoppt, zum Beispiel ein Backup-Bot, der Kanäle anlegt.", "These people and bots are not stopped in the chosen areas, for example a backup bot that creates channels.")}</p>
    {mayWeaken ? <UserPicker key={`exception-${entries.length}`} guildId={guildId} value="" label={t("Person oder Bot hinzufügen", "Add a person or bot")} placeholder={t("Name suchen oder ID einfügen", "Search by name or paste an ID")}
      onChange={(id) => { if (id && !value.exceptions[id]) { save(id, []); setOpen(id); } }} />
      : <p className="ct-guard-note"><Crown size={18} aria-hidden="true" />{t("Ausnahmen kann nur anlegen, wem der Server gehört, oder eine Vertrauensperson.", "Only the server owner or a trusted person can add exceptions.")}</p>}
    {entries.length > 0 && <ul>{entries.map(([id, keys]) => {
      const person = known(id), shown = open === id, all = keys.length === areas.length, name = person.name ?? id;
      return <li key={id} data-open={shown || undefined}>
        <div className="ct-guard-row">
          <button type="button" aria-expanded={shown} aria-controls={`exception-${id}`} onClick={() => setOpen(shown ? null : id)}><Face person={{ ...person, name }} /><span><b>{name}</b>
            <small>{all ? t("Darf alles", "May do everything") : keys.length ? areas.filter((area) => keys.includes(area.key)).map((area) => area.name[word]).join(", ") : t("Wähle, was erlaubt ist", "Choose what is allowed")}</small></span><ChevronDown size={18} aria-hidden="true" /></button>
          <button type="button" className="ct-guard-remove" onClick={() => save(id, null)} aria-label={t(`${name} entfernen`, `Remove ${name}`)}><X size={18} aria-hidden="true" /></button>
        </div>
        <div id={`exception-${id}`} className="ct-guard-fold" {...(shown ? {} : { inert: true })}><div>
          <div className="ct-guard-chips" role="group" aria-label={t(`${name} darf`, `${name} may`)}>
            {areas.map((area) => { const on = keys.includes(area.key); return <button key={area.key} type="button" aria-pressed={on} disabled={!mayWeaken && !on} onClick={() => save(id, on ? keys.filter((key) => key !== area.key) : [...keys, area.key])}>{area.name[word]}</button>; })}</div>
        </div></div>
      </li>;
    })}</ul>}
    <h3>{t("Vertrauenspersonen", "Trusted people")}</h3>
    <p className="ct-jail-hint">{t("Dürfen den Schutz ändern und werden nie gestoppt. Alle anderen mit Verwaltungsrechten können ihn nur verstärken.", "May change the protection and are never stopped. Everybody else with management permissions can only make it stronger.")}</p>
    {isOwner ? <UserPicker key={`trusted-${value.trusted.length}`} guildId={guildId} value="" label={t("Vertrauensperson hinzufügen", "Add a trusted person")} placeholder={t("Name suchen oder ID einfügen", "Search by name or paste an ID")} onChange={(id) => void trust(id)} />
      : <p className="ct-guard-note"><Crown size={18} aria-hidden="true" />{t("Nur wem der Server gehört, kann diese Liste ändern.", "Only the server owner can change this list.")}</p>}
    {value.trusted.length > 0 && <ul>{value.trusted.map((id) => { const person = known(id), name = person.name ?? id; return <li key={id}><div className="ct-guard-row"><span className="ct-guard-person"><Face person={{ ...person, name }} /><b>{name}</b></span>
      {isOwner && <button type="button" className="ct-guard-remove" onClick={() => set({ trusted: value.trusted.filter((item) => item !== id) })} aria-label={t(`${name} entfernen`, `Remove ${name}`)}><X size={18} aria-hidden="true" /></button>}</div></li>; })}</ul>}
    {trustedBots.length > 0 && <p className="ct-guard-note"><ShieldCheck size={18} aria-hidden="true" />{t("Von CloudTIX freigegeben: ", "Approved by CloudTIX: ")}{trustedBots.map((bot) => bot.name ?? bot.id).join(", ")}</p>}
  </div>;
}

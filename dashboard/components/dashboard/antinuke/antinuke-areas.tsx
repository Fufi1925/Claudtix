"use client";

import { useState } from "react";
import { AtSign, Bot, ChevronDown, FolderMinus, FolderPen, FolderPlus, Gavel, KeyRound, ServerCog, TagX, Tags, UserMinus, UsersRound, Webhook, type LucideIcon } from "lucide-react";
import { Stepper } from "@/components/dashboard/protection-parts";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import type { Copy } from "@/lib/community-events";
import { duration, limitWords, type Area, type AreaRule } from "@/lib/protection";

const ICONS: Record<string, LucideIcon> = { chdl: FolderMinus, chup: FolderPen, chcr: FolderPlus, rldl: TagX, rlup: Tags, rlcr: Tags, memup: KeyRound, ban: Gavel, kick: UserMinus, prune: UsersRound, botadd: Bot, serverup: ServerCog, mngweb: Webhook, meneve: AtSign };
const GROUPS: ReadonlyArray<readonly [de: string, en: string, keys: readonly string[]]> = [
  ["Kanäle", "Channels", ["chdl", "chup", "chcr"]], ["Rollen", "Roles", ["rldl", "memup", "rlup", "rlcr"]],
  ["Mitglieder", "Members", ["ban", "kick", "prune", "meneve"]], ["Server", "Server", ["serverup", "botadd", "mngweb"]],
];
const WINDOWS = [10, 30, 60, 120, 300, 600, 1800, 3600];

/** Every protected area with its limit. One tap opens the limit, the switch is always there. */
export function AntinukeAreas({ areas, rules, en, t, onChange }: { areas: readonly Area[]; rules: Readonly<Record<string, AreaRule>>; en: boolean; t: Copy; onChange: (key: string, rule: AreaRule) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const word = en ? 1 : 0;
  return <section className="ct-overview-card ct-guard-areas" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Was geschützt ist", "What is protected")}</h2><p>{t("Ein Bereich greift ein, sobald eine Person mehr tut als erlaubt.", "An area steps in as soon as one person does more than allowed.")}</p></div></div>
    <div className="ct-guard-groups">{GROUPS.map(([de, english, keys]) => <section key={de}><h3>{t(de, english)}</h3><ul>
      {keys.map((key) => {
        const area = areas.find((item) => item.key === key), rule = rules[key];
        if (!area || !rule) return null;
        const Icon = ICONS[key] ?? ServerCog, shown = open === key, id = `antinuke-area-${key}`;
        return <li key={key} data-off={!rule.enabled || undefined} data-open={shown || undefined}>
          <div className="ct-guard-row">
            <button type="button" aria-expanded={shown} aria-controls={id} onClick={() => setOpen(shown ? null : key)}>
              <Icon size={21} aria-hidden="true" /><span><b id={`${id}-name`}>{area.name[word]}</b><small>{limitWords(rule, t)}</small></span><ChevronDown size={18} aria-hidden="true" /></button>
            <DashboardToggle checked={rule.enabled} onChange={(event) => onChange(key, { ...rule, enabled: event.target.checked })} aria-labelledby={`${id}-name`} />
          </div>
          <div id={id} className="ct-guard-fold" {...(shown ? {} : { inert: true })}><div>
            <p>{area.text[word]}</p>
            <div className="ct-guard-limit">
              <span>{t("Erlaubt sind", "Allowed are")}</span>
              <Stepper label={area.name[word]} value={rule.limit ?? 0} min={0} max={100} unit={t("Änderungen", "changes")} disabled={!rule.enabled} t={t} onChange={(limit) => onChange(key, { ...rule, limit: limit || null })} />
              <span>{t("innerhalb von", "within")}</span>
              <WebsiteSelect aria-label={t(`${area.name[word]}: Zeitraum`, `${area.name[word]}: period`)} value={rule.window} disabled={!rule.enabled || !rule.limit} onChange={(event) => onChange(key, { ...rule, window: Number(event.target.value) })}>
                {[...new Set([...WINDOWS, rule.window])].sort((a, b) => a - b).map((seconds) => <option key={seconds} value={seconds}>{duration(seconds, t)}</option>)}</WebsiteSelect>
            </div>
          </div></div>
        </li>;
      })}
    </ul></section>)}</div>
  </section>;
}

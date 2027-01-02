"use client";

import { X } from "lucide-react";
import { Part, Setting } from "@/components/dashboard/event-message";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { UserPicker } from "@/components/dashboard/user-picker";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import { delayWords, type AutoSettings, type AutoState } from "@/lib/autorole";
import type { Copy } from "@/lib/community-events";
import { roleProblem } from "@/lib/role-panels";

const DELAYS = [0, 30, 60, 300, 600, 1800, 3600, 21600, 86400], AGES = [0, 1, 3, 7, 14, 30, 90];

/** Closed by default: auto roles work without any of this. */
export function AutoroleAdvanced({ guildId, state, value, t, set }: { guildId: string; state: AutoState; value: AutoSettings; t: Copy; set: (patch: Partial<AutoSettings>) => void }) {
  const choices = (list: readonly number[], current: number) => [...new Set([...list, current])].sort((a, b) => a - b);
  const people = value.exempt_users.map((id) => state.exemptPeople.find((person) => person.id === id) ?? { id, name: null });
  const toggle = (key: "wait_for_rules" | "log_given" | "log_failed" | "retry", title: string, text: string, disabled = false) => <Setting title={title} text={text}>
    {(id) => <DashboardToggle checked={value[key]} disabled={disabled} onChange={(event) => set({ [key]: event.target.checked })} aria-labelledby={id} />}</Setting>;
  return <section className="ct-overview-card ct-auto-advanced" data-no-translate>
    <Part title={t("Erweiterte Einstellungen", "Advanced settings")} text={t("Zeitpunkt, Voraussetzungen, Ausnahmen und Protokoll", "Timing, conditions, exceptions and log")}>
      <div className="ct-auto-columns">
        <div>
          <h3>{t("Zeitpunkt", "Timing")}</h3>
          <Setting title={t("Rollen vergeben", "Give roles")} text={t("Die Wartezeit läuft auch nach einem Neustart des Bots weiter.", "The delay continues after a restart of the bot.")}>{() => <WebsiteSelect aria-label={t("Rollen vergeben", "Give roles")} value={value.delay} onChange={(event) => set({ delay: Number(event.target.value) })}>
            {choices(DELAYS, value.delay).map((seconds) => <option key={seconds} value={seconds}>{delayWords(seconds, t)}</option>)}</WebsiteSelect>}</Setting>
          {toggle("wait_for_rules", t("Auf die Regel-Zustimmung warten", "Wait for the server rules"), state.screening ? t("Mitglieder bekommen ihre Rollen erst, wenn sie den Regeln zugestimmt haben.", "Members receive their roles after they accepted the rules.")
            : t("Dein Server verlangt gerade keine Zustimmung. Die Einstellung wirkt, sobald du sie in Discord einschaltest.", "Your server does not ask for approval right now. This takes effect once you turn it on in Discord."))}
          <h3>{t("Voraussetzungen", "Conditions")}</h3>
          <Setting title={t("Mindestalter des Kontos", "Minimum account age")} text={t("Jüngere Konten bekommen keine Rolle. Gilt nicht für Bots.", "Younger accounts receive no role. Does not apply to bots.")}>{() => <WebsiteSelect aria-label={t("Mindestalter des Kontos", "Minimum account age")} value={value.min_account_days} onChange={(event) => set({ min_account_days: Number(event.target.value) })}>
            {choices(AGES, value.min_account_days).map((days) => <option key={days} value={days}>{!days ? t("Egal", "Any age") : days === 1 ? t("1 Tag", "1 day") : t(`${days} Tage`, `${days} days`)}</option>)}</WebsiteSelect>}</Setting>
          <Setting title={t("Ausgeschlossene Nutzer", "Excluded users")} text={t("Sie bekommen auch bei einem erneuten Beitritt keine Rolle.", "They receive no role, even when they join again.")}>{() => <div className="ct-hp-people">
            <UserPicker key={people.length} guildId={guildId} value="" onChange={(id) => { if (id && !value.exempt_users.includes(id)) set({ exempt_users: [...value.exempt_users, id] }); }} label={t("Nutzer hinzufügen", "Add a user")} placeholder={t("Name suchen oder ID einfügen", "Search by name or paste an ID")} />
            {people.length > 0 && <ul>{people.map((person) => <li key={person.id}><span>{person.name ?? person.id}</span>
              <button type="button" onClick={() => set({ exempt_users: value.exempt_users.filter((id) => id !== person.id) })} aria-label={t(`${person.name ?? person.id} entfernen`, `Remove ${person.name ?? person.id}`)}><X size={17} aria-hidden="true" /></button></li>)}</ul>}
          </div>}</Setting>
        </div>
        <div>
          <h3>{t("Protokoll", "Log")}</h3>
          <Setting title={t("Kanal", "Channel")} text={t("Viele Beitritte auf einmal werden zu einer Meldung.", "Many joins at once become one message.")} problem={value.log_channel_id === state.settings.log_channel_id ? roleProblem(state.logProblem, t) : null}>
            {() => <ChannelPicker guildId={guildId} value={value.log_channel_id || ""} onChange={(next) => set({ log_channel_id: next || null })} placeholder={t("Kein Protokoll", "No log")} channelTypes={["0", "5"]} />}</Setting>
          {value.log_channel_id && <div className="ct-event-reveal">
            {toggle("log_given", t("Vergebene Rollen melden", "Report given roles"), t("Wer beigetreten ist und was die Person bekommen hat.", "Who joined and what they received."))}
            {toggle("log_failed", t("Fehler melden", "Report failures"), t("Mit dem Grund, damit dein Team ihn beheben kann.", "With the reason, so your team can fix it."))}
          </div>}
          <h3>{t("Wenn etwas schiefgeht", "When something goes wrong")}</h3>
          {toggle("retry", t("Automatisch erneut versuchen", "Try again automatically"), t("Bei Störungen von Discord bis zu dreimal, mit wachsendem Abstand.", "Up to three times with growing pauses when Discord has problems."))}
        </div>
      </div>
    </Part>
  </section>;
}

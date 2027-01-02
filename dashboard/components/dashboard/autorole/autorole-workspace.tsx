"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Clock3 } from "lucide-react";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { EventHero, LoadFailed, Notice } from "@/components/dashboard/event-message";
import { useModuleSwitch } from "@/components/dashboard/guild-module-status";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { PageSkeleton, useGuildRoles } from "@/components/dashboard/setup-steps";
import { useEventModule } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { GROUPS, delayWords, isPowerful, readAutorole, type AutoState } from "@/lib/autorole";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import type { Copy } from "@/lib/community-events";
import { websiteLocale } from "@/lib/i18n/locale";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { roleProblem } from "@/lib/role-panels";
import { AutoroleAdvanced } from "./autorole-advanced";
import { AutoroleSetup, GROUP_ICONS, groupWords } from "./autorole-setup";
import { RoleSlots } from "./role-slots";

/** Roles per day. Only what Discord confirmed or refused. */
function History({ state, t }: { state: AutoState; t: Copy }) {
  const [active, setActive] = useState<number | null>(null);
  const { days } = state, last = days.length - 1, top = Math.max(1, ...days.map((day) => day.given + day.failed));
  const date = (index: number) => new Date(`${days[index].day}T12:00:00Z`).toLocaleDateString(websiteLocale(), { day: "numeric", month: "short", timeZone: "UTC" });
  const words = (given: number, failed: number) => (given === 1 ? t("1 Rolle vergeben", "1 role given") : t(`${given} Rollen vergeben`, `${given} roles given`)) + (failed ? t(`, ${failed} nicht`, `, ${failed} not`) : "");
  return <section className="ct-overview-card ct-auto-history" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Letzte 30 Tage", "Last 30 days")}</h2><p aria-live="polite">{active === null ? words(state.given, state.failed) : `${date(active)}: ${words(days[active].given, days[active].failed)}`}</p></div></div>
    <div role="img" tabIndex={0} aria-label={t(`Verlauf: ${words(state.given, state.failed)}. Pfeiltasten wechseln den Tag.`, `History: ${words(state.given, state.failed)}. Arrow keys change the day.`)} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
      onKeyDown={(event) => { const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0; if (step) { event.preventDefault(); setActive((old) => Math.min(last, Math.max(0, (old ?? last + 1) + step))); } }}>
      {days.map((day, index) => <span key={day.day} data-active={active === index || undefined} onPointerEnter={() => setActive(index)}>
        {day.failed > 0 && <i data-failed style={{ height: `${day.failed / top * 100}%` }} />}<i data-empty={!day.given || undefined} style={{ height: `${day.given / top * 100}%` }} /></span>)}
    </div>
    <div className="ct-hp-axis" aria-hidden="true"><span>{date(0)}</span><span>{t("Heute", "Today")}</span></div>
    {state.failed > 0 && state.lastError && <p className="ct-event-problem">{t("Zuletzt: ", "Most recent: ")}{roleProblem(state.lastError, t)}</p>}
  </section>;
}

export function AutoroleWorkspace({ guildId }: { guildId: string }) {
  const confirm = useDashboardConfirmation();
  const control = useModuleSwitch();
  const page = useEventModule({
    load: () => api.getAutoRole(guildId), read: readAutorole, save: (draft) => api.updateAutoRole(guildId, draft), test: () => Promise.resolve(),
  });
  const { t, state, value, calm } = page;
  const roles = useGuildRoles(guildId);
  const guard = useSaveGuard(page.dirty, "autorole-save-bar");
  const [finished, setFinished] = useState(false);
  const [starting, setStarting] = useState(false);
  const [reaction, setReaction] = useState<"added" | "removed" | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const problems = useMemo(() => new Map((state?.roles ?? []).filter((role) => role.problem).map((role) => [role.id, role.problem!])), [state]);
  const broken = Boolean(state && (!state.canManage || GROUPS.some((group) => state.settings[`${group}_enabled`] && state.settings[group].some((id) => problems.has(id)))));
  const mood: CloudyMood = !state ? page.failed ? "worried" : "curious" : !page.enabled ? "resting" : reaction === "added" || finished ? "happy" : broken ? "worried" : state.configured ? "calm" : "curious";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));

  const name = t("Auto-Rollen", "Auto roles");
  if (!state || !value) return page.failed ? <LoadFailed name={name} onRetry={() => void page.refresh()} t={t} /> : <PageSkeleton label={t("Auto-Rollen werden geladen", "Loading auto roles")} rows={2} />;

  /** Cloudy notices a change for a moment, then goes back to his job. */
  const react = (change: "added" | "removed") => {
    setReaction(change);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setReaction(null), 4000);
  };
  /** Team rights for everybody who joins are possible, but never by accident. */
  const allowed = async (ids: readonly string[]) => {
    const names = ids.filter((id) => isPowerful(roles.get(id)?.permissions) && ![...state.settings.humans, ...state.settings.bots].includes(id)).map((id) => roles.get(id)!.name);
    return !names.length || confirm({ title: { de: "Teamrechte für alle?", en: "Team permissions for everyone?" }, destructive: true, confirmLabel: { de: "Trotzdem speichern", en: "Save anyway" },
      message: { de: `${names.join(", ")} hat Rechte wie Verwalten oder Bannen. Jeder neue Beitritt bekommt sie ohne Prüfung.`, en: `${names.join(", ")} has permissions such as managing or banning. Everyone who joins receives them without a check.` } });
  };
  const start = async (lists: { humans: string[]; bots: string[] }) => {
    if (starting || !await allowed([...lists.humans, ...lists.bots])) return;
    setStarting(true);
    try {
      if (!await page.commit({ ...lists, ...(state.current ? { humans_enabled: lists.humans.length > 0, bots_enabled: lists.bots.length > 0 } : {}) })) return;
      if (!page.enabled) control?.toggle();
      setFinished(true);
    } finally { setStarting(false); }
  };
  const save = async () => { if (await allowed([...value.humans, ...value.bots])) page.save(); };

  const active = GROUPS.filter((group) => state.settings[`${group}_enabled`] && state.settings[group].length);
  const count = (group: "humans" | "bots") => state.settings[group].length === 1 ? t("eine Rolle", "one role") : t(`${state.settings[group].length} Rollen`, `${state.settings[group].length} roles`);
  const sentence = !state.configured ? t("Neue Mitglieder bekommen ihre Rolle von selbst, sobald sie beitreten.", "New members receive their role by themselves as soon as they join.")
    : !page.enabled ? t("Ausgeschaltet. Deine Auswahl ist gespeichert.", "Switched off. Your selection is saved.")
      : !active.length ? t("Gerade bekommt niemand automatisch eine Rolle.", "Nobody receives a role automatically right now.")
        : active.length === 2 ? t(`Neue Mitglieder bekommen ${count("humans")}, neue Bots ${count("bots")}.`, `New members receive ${count("humans")}, new bots ${count("bots")}.`)
          : active[0] === "humans" ? t(`Neue Mitglieder bekommen ${count("humans")}.`, `New members receive ${count("humans")}.`) : t(`Neue Bots bekommen ${count("bots")}.`, `New bots receive ${count("bots")}.`);
  const bubble = reaction === "added" ? t("Gute Wahl.", "Good choice.") : reaction === "removed" ? t("Ist weg.", "It’s gone.") : finished ? t("Geschafft. Ich begrüße jetzt alle mit ihrer Rolle.", "Done. I now greet everyone with their role.")
    : !page.enabled ? t("Ich mache Pause. Vergebene Rollen bleiben.", "I’m taking a break. Given roles stay.") : !state.configured ? t("Hallo! Zwei Fragen, dann kümmere ich mich darum.", "Hi! Two questions, then I’ll take care of it.")
      : broken ? t("So kann ich nicht alle Rollen vergeben.", "I cannot give all roles like this.") : null;
  const facts = [value.delay > 0 && delayWords(value.delay, t), value.wait_for_rules && t("Erst nach der Regel-Zustimmung", "After accepting the rules"),
    value.min_account_days > 0 && (value.min_account_days === 1 ? t("Konto mindestens 1 Tag alt", "Account at least 1 day old") : t(`Konto mindestens ${value.min_account_days} Tage alt`, `Account at least ${value.min_account_days} days old`))].filter(Boolean) as string[];

  return <div className="cloudtix-workspace-server-overview ct-event ct-auto" data-calm={calm || undefined} data-off={!page.enabled || undefined}>
    <EventHero name={name} showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t} />
    {!state.canManage && <Notice>{t("Dem Bot fehlt „Rollen verwalten“. Gib seiner Rolle dieses Recht in den Servereinstellungen von Discord.", "The bot needs “Manage Roles”. Give its role this permission in the Discord server settings.")}</Notice>}
    {!state.current && <Notice>{t("Die Rollen funktionieren schon. Wartezeit, Ausnahmen und Protokoll erscheinen nach dem nächsten Update des Bots.", "The roles already work. Delay, exceptions and log appear after the next bot update.")}</Notice>}
    {!state.configured ? <AutoroleSetup guildId={guildId} max={state.max} roles={roles} calm={calm} busy={starting} t={t} onRole={react} onFinish={(lists) => void start(lists)} /> : <div className="ct-vanity-view">
      {finished && <p className="ct-event-ready" role="status"><Check size={20} aria-hidden="true" />{t("Alles bereit. Der nächste Beitritt bekommt seine Rollen.", "All set. The next person who joins receives their roles.")}</p>}
      <section className="ct-overview-card ct-lanes" data-no-translate>
        {GROUPS.map((group) => {
          const words = groupWords(group, t), Icon = GROUP_ICONS[group], on = value[`${group}_enabled`];
          return <section key={group} data-off={!on || undefined} aria-labelledby={`autorole-${group}`}>
            <header><Icon size={24} aria-hidden="true" /><div><h2 id={`autorole-${group}`}>{words.name}</h2><p>{group === "humans" && facts.length ? <><Clock3 size={15} aria-hidden="true" />{facts.join(" · ")}</> : words.text}</p></div>
              {state.current && <DashboardToggle checked={on} onChange={(event) => page.set({ [`${group}_enabled`]: event.target.checked })} aria-labelledby={`autorole-${group}`} />}</header>
            <RoleSlots guildId={guildId} label={words.name} value={value[group]} max={state.max} roles={roles} problems={problems} calm={calm} hint={group === "bots"} t={t} onChange={(next, change) => { page.set({ [group]: next }); react(change); }} />
          </section>;
        })}
        {state.waiting > 0 && <p className="ct-auto-waiting"><Clock3 size={17} aria-hidden="true" />{state.waiting === 1 ? t("1 Mitglied wartet gerade auf seine Rollen.", "1 member is waiting for their roles.") : t(`${state.waiting} Mitglieder warten gerade auf ihre Rollen.`, `${state.waiting} members are waiting for their roles.`)}</p>}
      </section>
      {state.current && <AutoroleAdvanced guildId={guildId} state={state} value={value} t={t} set={page.set} />}
      {state.current && state.given + state.failed > 0 && <History state={state} t={t} />}
    </div>}
    <StickySaveBar id="autorole-save-bar" count={state.configured ? page.dirty : 0} busy={page.busy === "save"} shake={guard.shake} headerAction={false} onDiscard={page.discard} onSave={() => void save()} />
  </div>;
}

"use client";

import { useCallback, useEffect, useId, useRef, useState, type ElementType, type ReactNode } from "react";
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, DoorOpen, EyeOff, Hourglass, Loader2, Lock, RefreshCw, Timer, UserLock, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { ChannelPicker, RolePicker } from "@/components/dashboard/pickers";
import { Loading, StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { useDashboardConfirmation, type DashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { UserPicker } from "@/components/dashboard/user-picker";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { websiteLocale } from "@/lib/i18n/locale";
import { JAIL_MAX_MINUTES, jailDuration, jailOutcome, jailProblem, readJail, type JailInmate, type JailPerson, type JailSettings, type JailState } from "@/lib/jail";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";

type Copy = (de: string, en: string) => string;
type Target = { id: string; name: string | null; reason: string } | null;
const HISTORY_STEP = 8;
const DURATIONS = [10, 60, 1440, 10080] as const;

function Face({ person }: { person: JailPerson }) {
  // eslint-disable-next-line @next/next/no-img-element
  return person.avatar ? <img className="ct-jail-face" src={person.avatar} alt="" loading="lazy" /> : <span className="ct-jail-face" aria-hidden="true">{(person.name || "?").slice(0, 1).toUpperCase()}</span>;
}

function Metric({ icon: Icon, tone, label, note, value, children }: {
  icon: ElementType; tone: string; label: string; note?: string; value: string; children?: ReactNode;
}) {
  return <div className="cloudtix-workspace-stat ct-metric" data-tone={tone}>
    <div className="ct-metric-head"><Icon size={17} aria-hidden="true" /><span>{label}</span>{note && <small>{note}</small>}</div>
    <strong>{value}</strong>
    <div className="ct-metric-foot">{children}</div>
  </div>;
}

function Check({ ok, title, text, children }: { ok: boolean; title: string; text: string; children?: ReactNode }) {
  const Icon = ok ? CheckCircle2 : AlertTriangle;
  return <li data-ok={ok}><Icon size={19} aria-hidden="true" /><div><b>{title}</b><p>{text}</p>{children}</div></li>;
}

function Setting({ title, text, children }: { title: string; text: string; children: (labelId: string) => ReactNode }) {
  const labelId = useId();
  return <div className="ct-settings-row ct-jail-setting">
    <div data-no-translate><b id={labelId}>{title}</b><p>{text}</p></div>
    <div className="ct-settings-control" role="group" aria-labelledby={labelId}>{children(labelId)}</div>
  </div>;
}

function JailForm({ guildId, target, busy, t, onSubmit, onClose }: {
  guildId: string; target: Target; busy: boolean; t: Copy; onSubmit: (userId: string, minutes: number | null, reason: string) => void; onClose: () => void;
}) {
  const [user, setUser] = useState(target?.id || "");
  const [choice, setChoice] = useState<number | "open" | "own">(60);
  const [amount, setAmount] = useState("3"), [unit, setUnit] = useState(1440);
  const [reason, setReason] = useState(target?.reason || "");
  const box = useRef<HTMLFormElement>(null);
  const reasonId = useId();
  useEffect(() => { box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); box.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true }); }, []);
  const own = Number(amount) * unit;
  const minutes = choice === "open" ? null : choice === "own" ? own : choice;
  const valid = minutes === null || (Number.isInteger(minutes) && minutes >= 1 && minutes <= JAIL_MAX_MINUTES);
  const names: Record<number, string> = { 10: t("10 Minuten", "10 minutes"), 60: t("1 Stunde", "1 hour"), 1440: t("1 Tag", "1 day"), 10080: t("1 Woche", "1 week") };
  return <form ref={box} className="ct-overview-card ct-jail-form" onSubmit={(event) => { event.preventDefault(); if (user && valid && !busy) onSubmit(user, minutes, reason.trim()); }}>
    <div className="ct-card-heading" data-no-translate>
      <div><h2 tabIndex={-1}>{target ? t("Zeit oder Grund ändern", "Change time or reason") : t("Mitglied ins Jail", "Jail a member")}</h2>
        <p>{target ? t("Die neue Zeit zählt ab jetzt. Die gesicherten Rollen bleiben unverändert.", "The new time starts now. The saved roles stay unchanged.")
          : t("CloudTIX sichert alle Rollen und gibt sie bei der Freilassung zurück.", "CloudTIX saves all roles and gives them back on release.")}</p></div>
      <button type="button" className="ct-jail-icon" onClick={onClose} aria-label={t("Schließen", "Close")}><X size={19} aria-hidden="true" /></button>
    </div>
    <div className="ct-jail-fields">
      {target ? <div className="ct-jail-person" data-no-translate><Face person={{ id: target.id, name: target.name, avatar: null }} /><b>{target.name || target.id}</b></div>
        : <UserPicker guildId={guildId} value={user} onChange={setUser} label={t("Mitglied", "Member")} placeholder={t("Name suchen oder ID einfügen", "Search by name or paste an ID")} />}
      <fieldset data-no-translate>
        <legend>{t("Dauer", "Duration")}</legend>
        <div className="ct-jail-choices">
          {DURATIONS.map((value) => <button key={value} type="button" aria-pressed={choice === value} onClick={() => setChoice(value)}>{names[value]}</button>)}
          <button type="button" aria-pressed={choice === "open"} onClick={() => setChoice("open")}>{t("Ohne Ende", "No end")}</button>
          <button type="button" aria-pressed={choice === "own"} onClick={() => setChoice("own")}>{t("Eigene Dauer", "Custom")}</button>
        </div>
        {choice === "own" && <div className="ct-jail-own">
          <input className="ct-settings-short" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value.replace(/\D/g, "").slice(0, 6))} aria-label={t("Anzahl", "Amount")} aria-invalid={!valid} />
          <div className="ct-jail-choices" role="group" aria-label={t("Einheit", "Unit")}>
            {([[1, t("Minuten", "minutes")], [60, t("Stunden", "hours")], [1440, t("Tage", "days")]] as [number, string][]).map(([value, name]) =>
              <button key={value} type="button" aria-pressed={unit === value} onClick={() => setUnit(value)}>{name}</button>)}
          </div>
          {!valid && <p role="alert">{t("Wähle 1 Minute bis 365 Tage.", "Choose 1 minute to 365 days.")}</p>}
        </div>}
      </fieldset>
      <div data-no-translate>
        <label htmlFor={reasonId}>{t("Grund (optional)", "Reason (optional)")}</label>
        <input id={reasonId} className="ct-settings-text" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
        <p>{t("Das Mitglied und dein Team sehen diesen Grund.", "The member and your team can see this reason.")}</p>
      </div>
    </div>
    <div className="ct-jail-submit" data-no-translate>
      <button type="submit" className="ct-hero-button" disabled={!user || !valid || busy}>{busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Lock size={18} aria-hidden="true" />}
        {target ? t("Änderung übernehmen", "Apply change") : t("Ins Jail", "Put in jail")}</button>
      <button type="button" className="ct-hero-button is-quiet" onClick={onClose}>{t("Abbrechen", "Cancel")}</button>
    </div>
  </form>;
}

function Inmate({ inmate, now, busy, actions, t, onRelease, onChange }: {
  inmate: JailInmate; now: number; busy: boolean; actions: boolean; t: Copy; onRelease: () => void; onChange: () => void;
}) {
  const left = inmate.endsAt ? inmate.endsAt - now : null;
  const share = inmate.endsAt ? Math.min(100, Math.max(0, (now - inmate.startedAt) / Math.max(1, inmate.endsAt - inmate.startedAt) * 100)) : 0;
  const date = (time: number) => new Date(time * 1000).toLocaleString(websiteLocale(), { dateStyle: "medium", timeStyle: "short" });
  const label = inmate.name || inmate.id;
  const rest = left === null ? t("Ohne Ende", "No end") : left <= 0 ? t("Wird gerade freigelassen", "Being released") : t(`Noch ${jailDuration(left, t)}`, `${jailDuration(left, t)} left`);
  return <li className="ct-jail-inmate">
    <Face person={inmate} />
    <div className="ct-jail-copy">
      <div className="ct-jail-line"><b>{label}</b><span title={inmate.endsAt ? date(inmate.endsAt) : undefined}>{inmate.endsAt ? <Timer size={15} aria-hidden="true" /> : <Lock size={15} aria-hidden="true" />}{rest}</span></div>
      <p>{inmate.reason || t("Kein Grund angegeben", "No reason given")}</p>
      {inmate.endsAt && <span className="ct-metric-limit" role="img" aria-label={t(`${Math.round(share)} % der Zeit vergangen`, `${Math.round(share)}% of the time has passed`)}><i style={{ width: `${share}%` }} /></span>}
      <small>{t("Seit", "Since")} {date(inmate.startedAt)}{inmate.moderator && <> · {t("von", "by")} {inmate.moderator.name || inmate.moderator.id}</>}{inmate.left && <> · {t("hat den Server verlassen", "has left the server")}</>}</small>
      {inmate.roles.length > 0 && <div className="ct-jail-roles" role="group" aria-label={t("Gesicherte Rollen", "Saved roles")}>
        {inmate.roles.slice(0, 5).map((role) => <span key={role.id} data-missing={role.missing || undefined}>
          <i style={role.colour ? { background: `#${role.colour.toString(16).padStart(6, "0")}` } : undefined} aria-hidden="true" />{role.name || t("Gelöschte Rolle", "Deleted role")}</span>)}
        {inmate.roles.length > 5 && <span>+{inmate.roles.length - 5}</span>}
      </div>}
      {actions && <div className="ct-jail-actions">
        <button type="button" onClick={onRelease} disabled={busy} aria-label={t(`${label} freilassen`, `Release ${label}`)}><DoorOpen size={17} aria-hidden="true" />{t("Freilassen", "Release")}</button>
        {!inmate.left && <button type="button" onClick={onChange} disabled={busy} aria-label={t(`Zeit oder Grund von ${label} ändern`, `Change time or reason for ${label}`)}><Clock size={17} aria-hidden="true" />{t("Ändern", "Change")}</button>}
      </div>}
    </div>
  </li>;
}

export function JailWorkspace({ guildId }: { guildId: string }) {
  const en = useLanguage().language === "en";
  const t: Copy = useCallback((de, enText) => en ? enText : de, [en]);
  const confirm = useDashboardConfirmation();
  const [state, setState] = useState<JailState | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Partial<JailSettings>>({});
  const [form, setForm] = useState<{ target: Target } | null>(null);
  const [shown, setShown] = useState(HISTORY_STEP);
  const [clock, setClock] = useState(() => Date.now() / 1000);
  const acting = useRef(false);
  const dirty = Object.keys(draft).length;
  const guard = useSaveGuard(dirty, "jail-save-bar");

  // Reading again never touches unsaved settings or an open form.
  const refresh = useCallback(async () => {
    try { setState(readJail(await api.getJail(guildId))); setFailed(false); } catch { setFailed(true); }
  }, [guildId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const running = Boolean(state?.job?.running);
  const now = clock + (state?.offset || 0);
  const nextEnd = state?.inmates.reduce<number | null>((end, row) => row.endsAt && (end === null || row.endsAt < end) ? row.endsAt : end, null) ?? null;
  useEffect(() => {
    const tick = window.setInterval(() => { if (!document.hidden) setClock(Date.now() / 1000); }, 15_000);
    return () => window.clearInterval(tick);
  }, []);
  useEffect(() => {
    if (!running && (nextEnd === null || nextEnd > now)) return;
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, running ? 2_000 : 10_000);
    return () => window.clearInterval(timer);
  }, [running, nextEnd, now, refresh]);

  const act = async (work: () => Promise<any>, ask?: DashboardConfirmation) => {
    if (acting.current) return false;
    acting.current = true;
    try {
      if (ask && !await confirm(ask)) return false;
      setBusy(true);
      const result = await work();
      toast.success(result?.result || t("Gespeichert.", "Saved."));
      return true;
    } catch (error: any) {
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
      return false;
    } finally {
      await refresh();
      acting.current = false;
      setBusy(false);
    }
  };

  if (!state) return failed ? <section className="ct-overview-card ct-jail-empty" role="alert" data-no-translate>
    <AlertTriangle size={26} aria-hidden="true" /><h1 id="dashboard-tab-title">{t("Jail konnte nicht geladen werden", "Jail could not be loaded")}</h1>
    <p>{t("Der Bot antwortet gerade nicht. Deine Einstellungen bleiben gespeichert.", "The bot is not responding right now. Your settings stay saved.")}</p>
    <button type="button" className="ct-hero-button" onClick={() => void refresh()}><RefreshCw size={18} aria-hidden="true" />{t("Erneut versuchen", "Try again")}</button>
  </section> : <Loading />;

  const value = <K extends keyof JailSettings>(key: K): JailSettings[K] => (key in draft ? draft[key] : state.settings[key]) as JailSettings[K];
  const set = <K extends keyof JailSettings>(key: K, next: JailSettings[K]) => setDraft((old) => {
    const copy = { ...old, [key]: next };
    if (state.settings[key] === next) delete copy[key];
    return copy;
  });
  const setup = () => act(() => api.setupJail(guildId), {
    title: state.configured ? { de: "Alle Kanäle sperren?", en: "Lock all channels?" } : { de: "Jail einrichten?", en: "Set up jail?" },
    message: { de: "CloudTIX legt Rolle und Kanal an, falls sie fehlen. Danach sieht die Jail-Rolle nur noch den Jail-Kanal. Für andere Rollen ändert sich nichts.", en: "CloudTIX creates the role and the channel if they are missing. After that, the jail role only sees the jail channel. Nothing changes for other roles." },
    confirmLabel: state.configured ? { de: "Kanäle sperren", en: "Lock channels" } : { de: "Einrichten", en: "Set up" },
  });
  const release = (inmate: JailInmate) => act(() => api.releaseJail(guildId, inmate.id), {
    title: { de: `${inmate.name || inmate.id} freilassen?`, en: `Release ${inmate.name || inmate.id}?` },
    message: inmate.left ? { de: "Die Person ist nicht mehr auf dem Server. Der Eintrag wird beendet und die gesicherten Rollen werden nicht mehr vergeben.", en: "This person is no longer on the server. The entry ends and the saved roles will not be given back." }
      : { de: "CloudTIX entfernt die Jail-Rolle und gibt alle gesicherten Rollen zurück.", en: "CloudTIX removes the jail role and gives back all saved roles." },
    confirmLabel: { de: "Freilassen", en: "Release" },
  });
  const submit = async (userId: string, minutes: number | null, reason: string) => {
    if (await act(() => api.jailMember(guildId, { user_id: userId, minutes, reason }))) setForm(null);
  };
  const count = state.inmates.length;
  const ready = state.current && state.configured;
  const sentence = count === 1 ? t("Gerade ist 1 Mitglied im Jail.", "1 member is in jail right now.")
    : count ? t(`Gerade sind ${count} Mitglieder im Jail.`, `${count} members are in jail right now.`)
      : state.configured ? t("Gerade ist niemand im Jail.", "Nobody is in jail right now.")
        : t("Nimm Mitgliedern für eine Zeit den Zugriff, statt sie zu bannen.", "Take away a member’s access for a while instead of banning them.");
  const waiting = nextEnd !== null && nextEnd > now ? nextEnd - now : null;
  const channels = state.openTotal + state.protectedTotal;
  const roleProblem = jailProblem(state.health.role, t), channelProblem = jailProblem(state.health.channel, t);
  const permissions = state.health.manageRoles && state.health.manageChannels;

  return <div className="cloudtix-workspace-server-overview ct-jail">
    <section className="ct-hero" data-no-translate>
      <div className="ct-hero-copy">
        {!isMonochromeGuild(guildId) && <h1 id="dashboard-tab-title">Jail</h1>}
        <p>{sentence}</p>
        <div className="ct-hero-actions">
          {ready && <button type="button" className="ct-hero-button" onClick={() => setForm({ target: null })} disabled={busy} aria-expanded={form !== null && !form.target}><UserLock size={18} aria-hidden="true" />{t("Mitglied ins Jail", "Jail a member")}</button>}
          <button type="button" className={`ct-hero-button${ready ? " is-quiet" : ""}`} onClick={() => void setup()} disabled={busy || running || dirty > 0} title={dirty ? t("Speichere zuerst deine Änderungen.", "Save your changes first.") : undefined}>
            {running ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Wand2 size={18} aria-hidden="true" />}
            {running ? t(`Sperrt Kanäle: ${state.job!.done} von ${state.job!.total}`, `Locking channels: ${state.job!.done} of ${state.job!.total}`) : state.configured ? t("Kanäle sperren", "Lock channels") : t("Automatisch einrichten", "Set up automatically")}
          </button>
        </div>
      </div>
      <span className="ct-hero-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true" />
    </section>

    {!state.current && <p className="ct-status-notice" role="status" data-no-translate><AlertTriangle size={18} aria-hidden="true" />{t("Einstellungen und Einrichtung funktionieren schon. Verlauf und Freilassen erscheinen nach dem nächsten Update des Bots.", "Settings and setup already work. History and releasing members appear after the next bot update.")}</p>}

    {form && <JailForm key={form.target?.id || "new"} guildId={guildId} target={form.target} busy={busy} t={t} onSubmit={submit} onClose={() => setForm(null)} />}

    {state.current && <section className="cloudtix-workspace-stat-grid" data-no-translate aria-label={t("Jail in Zahlen", "Jail in numbers")}>
      <Metric icon={Lock} tone="violet" label={t("Im Jail", "In jail")} value={String(count)}><small>{t(`davon ${state.inmates.filter((row) => row.endsAt).length} mit Ende`, `${state.inmates.filter((row) => row.endsAt).length} with an end`)}</small></Metric>
      <Metric icon={Hourglass} tone="yellow" label={t("Nächste Freilassung", "Next release")} value={waiting === null ? "–" : jailDuration(waiting, t).split(", ")[0]}>
        <small>{waiting === null ? t("Keine geplant", "None planned") : new Date(nextEnd! * 1000).toLocaleString(websiteLocale(), { dateStyle: "short", timeStyle: "short" })}</small></Metric>
      <Metric icon={CalendarDays} tone="blue" label={t("Neu im Jail", "New in jail")} value={String(state.week.reduce((sum, day) => sum + day, 0))} note={t("in 7 Tagen", "in 7 days")}>
        <div className="ct-metric-bars" role="img" aria-label={t(`Letzte 7 Tage: ${state.week.join(", ")}`, `Last 7 days: ${state.week.join(", ")}`)}>{state.week.map((day, index) => <i key={index} style={{ height: `${Math.max(day / Math.max(...state.week, 1) * 100, 8)}%` }} />)}</div>
        <small>{t(`${state.month} in 30 Tagen`, `${state.month} in 30 days`)}</small></Metric>
      <Metric icon={EyeOff} tone="green" label={t("Gesperrte Kanäle", "Locked channels")} value={String(state.protectedTotal)}>
        {channels > 0 && <span className="ct-metric-limit" role="img" aria-label={t(`${state.protectedTotal} von ${channels} Kanälen gesperrt`, `${state.protectedTotal} of ${channels} channels locked`)}><i style={{ width: `${state.protectedTotal / channels * 100}%` }} /></span>}
        <small>{t(`von ${channels}`, `of ${channels}`)}</small></Metric>
    </section>}

    <div className="ct-jail-grid">
      <section className="ct-overview-card" data-no-translate>
        <div className="ct-card-heading"><div><h2>{t("Gerade im Jail", "In jail now")}</h2><p>{t("Alle gesicherten Rollen kommen bei der Freilassung zurück.", "All saved roles come back on release.")}</p></div>
          <button type="button" className="ct-jail-icon" onClick={() => void refresh()} disabled={busy} aria-label={t("Aktualisieren", "Refresh")}><RefreshCw size={18} aria-hidden="true" /></button></div>
        {count ? <ul className="ct-jail-list">{state.inmates.map((inmate) => <Inmate key={inmate.id} inmate={inmate} now={now} busy={busy} actions={state.current} t={t}
          onRelease={() => void release(inmate)} onChange={() => setForm({ target: { id: inmate.id, name: inmate.name, reason: inmate.reason } })} />)}</ul>
          : <div className="ct-jail-empty"><DoorOpen size={26} aria-hidden="true" /><b>{t("Alles ruhig", "All quiet")}</b><p>{ready ? t("Hier stehen Mitglieder, sobald du sie ins Jail setzt.", "Members appear here once you put them in jail.") : t("Richte Jail zuerst ein. Das dauert nur einen Klick.", "Set up jail first. It only takes one click.")}</p></div>}
      </section>

      <section className="ct-overview-card" data-no-translate>
        <div className="ct-card-heading"><div><h2>{t("Bereitschaft", "Readiness")}</h2><p>{t("Damit Jail wirklich wirkt.", "What jail needs to work.")}</p></div></div>
        {state.current ? <ul className="ct-jail-checks">
          <Check ok={!roleProblem} title={t("Jail-Rolle", "Jail role")} text={roleProblem || t("Der Bot kann sie vergeben.", "The bot can assign it.")} />
          <Check ok={!channelProblem} title={t("Jail-Kanal", "Jail channel")} text={channelProblem || t("Mitglieder im Jail sehen ihn.", "Members in jail can see it.")} />
          <Check ok={permissions} title={t("Berechtigungen", "Permissions")} text={permissions ? t("Rollen und Kanäle darf der Bot verwalten.", "The bot can manage roles and channels.")
            : !state.health.manageRoles ? t("Dem Bot fehlt „Rollen verwalten“.", "The bot needs “Manage Roles”.") : t("Dem Bot fehlt „Kanäle verwalten“.", "The bot needs “Manage Channels”.")} />
          <Check ok={!roleProblem && state.openTotal === 0} title={t("Andere Kanäle", "Other channels")} text={roleProblem ? t("Wird geprüft, sobald die Rolle passt.", "Checked as soon as the role is fine.")
            : state.openTotal === 0 ? t("Alle sind für die Jail-Rolle gesperrt.", "All are locked for the jail role.")
              : state.openTotal === 1 ? t("1 Kanal ist noch sichtbar. Wähle oben „Kanäle sperren“.", "1 channel is still visible. Choose “Lock channels” above.")
                : t(`${state.openTotal} Kanäle sind noch sichtbar. Wähle oben „Kanäle sperren“.`, `${state.openTotal} channels are still visible. Choose “Lock channels” above.`)}>
            {!roleProblem && state.open.length > 0 && <div className="ct-jail-roles">{state.open.slice(0, 6).map((channel) => <span key={channel.id}># {channel.name}</span>)}{state.openTotal > 6 && <span>+{state.openTotal - 6}</span>}</div>}
          </Check>
        </ul> : <p className="ct-jail-hint">{t("Die Prüfung erscheint nach dem nächsten Update des Bots.", "The check appears after the next bot update.")}</p>}
      </section>
    </div>

    <section className="ct-settings-card ct-jail-settings">
      <header data-no-translate><Lock size={19} aria-hidden="true" /><h2>{t("Einstellungen", "Settings")}</h2></header>
      <Setting title={t("Jail-Rolle", "Jail role")} text={t("Ersetzt im Jail alle anderen Rollen.", "Replaces all other roles in jail.")}>
        {() => <RolePicker guildId={guildId} value={value("jail_role") || ""} onChange={(next) => set("jail_role", next || null)} placeholder={t("Rolle wählen", "Choose a role")} excludeManaged />}</Setting>
      <Setting title={t("Jail-Kanal", "Jail channel")} text={t("Der einzige Kanal, den Mitglieder im Jail sehen.", "The only channel members in jail can see.")}>
        {() => <ChannelPicker guildId={guildId} value={value("jail_channel") || ""} onChange={(next) => set("jail_channel", next || null)} placeholder={t("Kanal wählen", "Choose a channel")} channelTypes={["0", "5"]} />}</Setting>
      <Setting title={t("Mod-Rolle", "Moderator role")} text={t("Darf die Befehle auch ohne „Rollen verwalten“ nutzen.", "Can use the commands even without “Manage Roles”.")}>
        {() => <RolePicker guildId={guildId} value={value("mod_role") || ""} onChange={(next) => set("mod_role", next || null)} placeholder={t("Keine", "None")} />}</Setting>
      <Setting title={t("Protokoll-Kanal", "Log channel")} text={t("Jede Aufnahme und Freilassung, mit Taste zum Freilassen.", "Every stay and release, with a button to release.")}>
        {() => <ChannelPicker guildId={guildId} value={value("log_channel") || ""} onChange={(next) => set("log_channel", next || null)} placeholder={t("Kein Protokoll", "No log")} channelTypes={["0", "5"]} />}</Setting>
      {state.current && <>
        <Setting title={t("Direktnachricht", "Direct message")} text={t("Das Mitglied erfährt Grund, Ende und Freilassung.", "The member learns the reason, the end and the release.")}>
          {(labelId) => <DashboardToggle checked={value("notify_member")} onChange={(event) => set("notify_member", event.target.checked)} aria-labelledby={labelId} />}</Setting>
        <Setting title={t("Nachricht im Jail-Kanal", "Message in the jail channel")} text={t("Erklärt dem Mitglied dort, was passiert ist.", "Explains to the member there what happened.")}>
          {(labelId) => <DashboardToggle checked={value("notify_channel")} onChange={(event) => set("notify_channel", event.target.checked)} aria-labelledby={labelId} />}</Setting>
      </>}
    </section>

    {state.current && <section className="ct-overview-card" data-no-translate>
      <div className="ct-card-heading"><div><h2>{t("Verlauf", "History")}</h2><p>{t(`CloudTIX löscht beendete Einträge nach ${state.historyDays} Tagen.`, `CloudTIX deletes finished entries after ${state.historyDays} days.`)}</p></div></div>
      {state.history.length ? <><ul className="ct-jail-history">{state.history.slice(0, shown).map((stay) => <li key={stay.id}>
        <Face person={stay.person} />
        <div><b>{stay.person.name || stay.person.id}</b><p>{stay.reason || t("Kein Grund angegeben", "No reason given")}</p></div>
        <div><b>{jailOutcome(stay.outcome, t)}</b><p>{t(`Nach ${jailDuration(stay.releasedAt - stay.startedAt, t)}`, `After ${jailDuration(stay.releasedAt - stay.startedAt, t)}`)}{stay.releaser && <> · {stay.releaser.name || stay.releaser.id}</>}</p></div>
        <time dateTime={new Date(stay.releasedAt * 1000).toISOString()}>{new Date(stay.releasedAt * 1000).toLocaleDateString(websiteLocale(), { dateStyle: "medium" })}</time>
      </li>)}</ul>
      {state.history.length > shown && <button type="button" className="ct-jail-more" onClick={() => setShown((old) => old + HISTORY_STEP)}>{t("Mehr anzeigen", "Show more")}</button>}</>
        : <p className="ct-jail-hint">{t("Hier stehen Freilassungen mit Grund und Dauer.", "Releases appear here with reason and duration.")}</p>}
    </section>}

    <StickySaveBar id="jail-save-bar" count={dirty} busy={busy} shake={guard.shake} headerAction={false} onDiscard={() => setDraft({})}
      onSave={() => void act(async () => { const result = await api.updateJail(guildId, draft); setState((old) => old && { ...old, settings: { ...old.settings, ...draft } }); setDraft({}); return result; })} />
  </div>;
}

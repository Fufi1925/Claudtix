"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AlertTriangle, ExternalLink, Loader2, Power, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation, type DashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { Loading, StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { api } from "@/lib/api";
import { useCloudyOnDuty, type CloudyDuty } from "@/lib/cloudy-duty";
import { readHoneypot, type HoneypotSettings, type HoneypotState } from "@/lib/honeypot";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { HoneypotEvents, HoneypotFlow, HoneypotIssues, HoneypotNumbers, HoneypotSetup } from "./honeypot-overview";
import { HoneypotSettingsView, type Copy, type SettingsView } from "./honeypot-settings";

type View = "overview" | SettingsView;
const REFRESH_MS = 30_000;

/** How Cloudy feels about the current state, and what he says next to his seat. */
function report(state: HoneypotState | null, failed: boolean, fresh: boolean, t: Copy): CloudyDuty & { line: string } {
  const say = (mood: CloudyDuty["mood"], line: string) => ({ outfit: "beekeeper" as const, mood, line });
  if (!state) return failed ? say("worried", t("Ich erreiche den Bot nicht. Deine Falle arbeitet weiter.", "I cannot reach the bot. Your trap keeps working.")) : say("curious", t("Ich sehe kurz nach.", "Let me have a look."));
  if (!state.enabled) return state.channelId ? say("resting", t("Die Falle ist aus. Ich mache Pause.", "The trap is off. I am taking a break.")) : say("curious", t("Hier steht noch keine Falle. Ein Klick genügt.", "No trap here yet. One click is enough."));
  if (state.issues.some((issue) => issue.level === "error")) return say("worried", t("So fängt die Falle nichts.", "The trap cannot catch anything like this."));
  if (fresh) return say("happy", t("Da ist gerade jemand hineingetappt.", "Someone just fell for it."));
  if (state.settings.action === "observe") return say("curious", t("Ich schaue nur zu und melde es.", "I am only watching and reporting."));
  return say("happy", t("Die Falle steht. Ich passe auf.", "The trap is set. I am keeping watch."));
}

export function HoneypotWorkspace({ guildId }: { guildId: string }) {
  const en = useLanguage().language === "en";
  const t: Copy = useCallback((de, enText) => en ? enText : de, [en]);
  const confirm = useDashboardConfirmation();
  const [state, setState] = useState<HoneypotState | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>("overview");
  const [changes, setChanges] = useState<Partial<HoneypotSettings>>({});
  const [fresh, setFresh] = useState(false);
  const newest = useRef<number | null>(null), acting = useRef(false);
  const tabs = useRef<HTMLDivElement>(null);
  const dirty = Object.keys(changes).length;
  const guard = useSaveGuard(dirty, "honeypot-save-bar");

  const take = useCallback((raw: unknown) => {
    const next = readHoneypot(raw);
    const latest = next.events[0]?.id ?? 0;
    if (newest.current !== null && latest > newest.current) setFresh(true);
    newest.current = latest;
    setState(next); setFailed(false);
    return next;
  }, []);
  // Reading again never touches unsaved settings.
  const refresh = useCallback(async () => {
    try { take(await api.honeypot(guildId)); } catch { setFailed(true); }
  }, [guildId, take]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden && !acting.current) void refresh(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const cloudy = useMemo(() => report(state, failed, fresh, t), [state, failed, fresh, t]);
  useCloudyOnDuty(cloudy);

  /** One change at a time. 409 means: possible, but only after a clear yes. */
  const act = async (work: (confirmed: boolean) => Promise<any>, done: string, ask?: DashboardConfirmation) => {
    if (acting.current) return false;
    acting.current = true;
    try {
      if (ask && !await confirm(ask)) return false;
      setBusy(true);
      let answer;
      try { answer = await work(false); } catch (error: any) {
        if (error?.status !== 409) throw error;
        setBusy(false);
        if (!await confirm({ title: { de: "Diesen Kanal wirklich verwenden?", en: "Really use this channel?" }, message: String(error.message), confirmLabel: { de: "Trotzdem verwenden", en: "Use it anyway" }, destructive: true })) return false;
        setBusy(true);
        answer = await work(true);
      }
      const next = take(answer);
      window.dispatchEvent(new CustomEvent("guild-module-state", { detail: { guildId, module: "honeypot", enabled: next.enabled } }));
      toast.success(done);
      return true;
    } catch (error: any) {
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
      void refresh();
      return false;
    } finally { acting.current = false; setBusy(false); }
  };

  const title = !isMonochromeGuild(guildId) && <h1 id="dashboard-tab-title">Honeypot</h1>;
  /** His words belong to the page: small, without buttons, and only while he sits there. */
  const seat = <><p className="ct-hp-say">{cloudy.line}</p><span className="ct-hero-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true" /></>;
  if (!state) return failed ? <div className="cloudtix-workspace-server-overview ct-honeypot" data-no-translate><section className="ct-hero"><div className="ct-hero-copy">{title}<p>{t("Der Bot antwortet gerade nicht. Deine Einstellungen bleiben gespeichert.", "The bot is not responding right now. Your settings stay saved.")}</p>
    <div className="ct-hero-actions"><button type="button" className="ct-hero-button" onClick={() => void refresh()}><RefreshCw size={18} aria-hidden="true" />{t("Erneut versuchen", "Try again")}</button></div></div>{seat}</section></div> : <Loading />;

  const draft: HoneypotSettings = { ...state.settings, ...changes };
  const set = <K extends keyof HoneypotSettings>(key: K, value: HoneypotSettings[K]) => setChanges((old) => {
    const next = { ...old, [key]: value };
    if (JSON.stringify(state.settings[key]) === JSON.stringify(value)) delete next[key];
    return next;
  });
  const broken = state.issues.some((issue) => issue.level === "error");
  const status = !state.enabled ? "off" : broken ? "broken" : state.settings.action === "observe" ? "watching" : "on";
  const configured = state.channelId !== null;
  const sentence = {
    off: configured ? t("Ausgeschaltet. Kanal und Einstellungen sind gespeichert.", "Turned off. Channel and settings are saved.") : t("Ein Kanal, in den niemand schreiben soll. Wer es doch tut, ist meist ein Spam-Bot.", "A channel nobody should write in. Whoever does is usually a spam bot."),
    broken: t("Eingeschaltet, aber so wirkungslos.", "Turned on, but without effect like this."),
    watching: t("Aktiv. Vorfälle werden nur gemeldet.", "Active. Incidents are only reported."),
    on: t("Aktiv und bereit.", "Active and ready."),
  }[status];

  const start = (first: Partial<HoneypotSettings>) => act(async (confirmed) => {
    const differs = Object.fromEntries(Object.entries(first).filter(([key, value]) => state.settings[key as keyof HoneypotSettings] !== value));
    if (Object.keys(differs).length) await api.honeypotSave(guildId, { ...differs, ...(confirmed ? { confirm: true } : {}) });
    return api.honeypotToggle(guildId, true, confirmed);
  }, t("Honeypot ist aktiv.", "The honeypot is active."));
  const turnOff = () => act(() => api.honeypotToggle(guildId, false), t("Honeypot ist aus.", "The honeypot is off."), {
    title: { de: "Honeypot ausschalten?", en: "Turn the honeypot off?" },
    message: { de: "Wer im Köderkanal schreibt, wird dann nicht mehr gestoppt. Kanal, Warnung und Einstellungen bleiben.", en: "Accounts that write in the bait channel are no longer stopped. Channel, warning and settings stay." },
    confirmLabel: { de: "Ausschalten", en: "Turn off" },
  });
  const resend = () => act(() => api.honeypotResend(guildId), t("Die Warnung ist aktuell.", "The warning is up to date."));
  const save = () => act(async (confirmed) => {
    const answer = await api.honeypotSave(guildId, { ...changes, ...(confirmed ? { confirm: true } : {}) });
    setChanges({});
    return answer;
  }, t("Gespeichert.", "Saved."), changes.action === "ban" ? {
    title: { de: "Dauerhaft bannen?", en: "Ban for good?" }, destructive: true,
    message: { de: "Jedes Konto, das im Köderkanal schreibt, bleibt gebannt, bis dein Team es entbannt. Softban stoppt Spam genauso und lässt gehackte Mitglieder zurückkommen.", en: "Every account that writes in the bait channel stays banned until your team lifts it. Softban stops spam just as well and lets hacked members come back." },
    confirmLabel: { de: "Bann verwenden", en: "Use ban" },
  } : undefined);
  const reset = async (scope: "message" | "all") => {
    const ok = await act(() => api.honeypotReset(guildId, scope), t("Zurückgesetzt.", "Reset."), scope === "message" ? {
      title: { de: "Eigenen Text verwerfen?", en: "Discard your text?" }, message: { de: "Die Warnung im Köderkanal zeigt danach wieder den Standardtext.", en: "The warning in the bait channel then shows the default text again." }, confirmLabel: { de: "Standardtext verwenden", en: "Use the default text" },
    } : {
      title: { de: "Alles auf Standard zurücksetzen?", en: "Restore all defaults?" }, destructive: true,
      message: { de: "Maßnahme, Nachricht, Ausnahmen, Protokollkanal und erwähnte Rolle werden zurückgesetzt. Köderkanal und Zahlen bleiben.", en: "Action, message, exceptions, log channel and mentioned role are reset. The bait channel and the numbers stay." }, confirmLabel: { de: "Zurücksetzen", en: "Reset" },
    });
    if (ok) setChanges((old) => scope === "all" ? {} : Object.fromEntries(Object.entries(old).filter(([key]) => !key.startsWith("notice_"))));
  };

  const items: [View, string][] = [["overview", t("Übersicht", "Overview")], ["action", t("Maßnahme", "Action")], ["message", t("Nachricht", "Message")], ["exceptions", t("Ausnahmen", "Exceptions")], ["channels", t("Kanäle", "Channels")]];
  const open = (next: View) => { setView(next); requestAnimationFrame(() => tabs.current?.scrollIntoView({ block: "nearest" })); };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = items.findIndex(([key]) => key === view);
    const next = { ArrowRight: (index + 1) % items.length, ArrowLeft: (index + items.length - 1) % items.length, Home: 0, End: items.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault(); setView(items[next][0]);
    tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return <div className="cloudtix-workspace-server-overview ct-honeypot" data-no-translate>
    <section className="ct-hero">
      <span className="ct-hp-clouds" aria-hidden="true"><i /><i /></span>
      <div className="ct-hero-copy">
        {title}
        <p className="ct-hp-status" data-status={status}>{status === "broken" ? <AlertTriangle size={20} aria-hidden="true" /> : <ShieldCheck size={20} aria-hidden="true" />}{sentence}</p>
        {(configured || state.enabled) && <div className="ct-hero-actions">
          {state.enabled ? <>
            <button type="button" className="ct-hero-button is-quiet" onClick={() => void turnOff()} disabled={busy}>{busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Power size={18} aria-hidden="true" />}{t("Ausschalten", "Turn off")}</button>
            <button type="button" className="ct-hero-button is-quiet" onClick={() => void resend()} disabled={busy || dirty > 0} title={dirty ? t("Speichere zuerst deine Änderungen.", "Save your changes first.") : undefined}><Send size={18} aria-hidden="true" />{t("Warnung neu senden", "Send warning again")}</button>
            {state.channelName && <a className="ct-hero-button is-quiet" href={`https://discord.com/channels/${guildId}/${state.channelId}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} aria-hidden="true" />{t("In Discord öffnen", "Open in Discord")}</a>}
          </> : <button type="button" className="ct-hero-button" onClick={() => void start({})} disabled={busy || dirty > 0}>{busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Power size={18} aria-hidden="true" />}{t("Einschalten", "Turn on")}</button>}
        </div>}
      </div>
      {seat}
    </section>

    {failed && <p className="ct-status-notice" role="status"><AlertTriangle size={18} aria-hidden="true" />{t("Die Anzeige konnte nicht aktualisiert werden. Du siehst den letzten Stand.", "The page could not be refreshed. You see the last known state.")}</p>}
    {!state.current && <p className="ct-status-notice" role="status"><AlertTriangle size={18} aria-hidden="true" />{t("Kanal, Löschzeitraum und Rollen funktionieren schon. Alles Weitere erscheint nach dem nächsten Update des Bots.", "Channel, clean-up period and roles already work. Everything else appears after the next bot update.")}</p>}

    {!configured && !state.enabled ? <HoneypotSetup state={state} busy={busy} t={t} onStart={(first) => void start(first)} /> : <>
      <div ref={tabs} className="ct-hp-tabs" role="tablist" aria-label={t("Bereiche", "Sections")} onKeyDown={keys}>
        {items.map(([key, name]) => <button key={key} type="button" role="tab" id={`honeypot-tab-${key}`} aria-controls="honeypot-view" aria-selected={view === key} tabIndex={view === key ? 0 : -1} onClick={() => setView(key)}>{name}</button>)}
      </div>
      <div id="honeypot-view" className="ct-hp-view" role="tabpanel" aria-labelledby={`honeypot-tab-${view}`} key={view}>
        {view === "overview" ? <>
          <HoneypotIssues issues={state.issues} en={en} busy={busy} t={t} onOpen={open} onResend={() => void resend()} />
          <HoneypotFlow state={state} running={status === "on" || status === "watching"} t={t} onOpen={open} />
          <div className="ct-hp-grid"><HoneypotEvents state={state} t={t} /><HoneypotNumbers state={state} t={t} /></div>
        </> : <HoneypotSettingsView view={view} guildId={guildId} state={state} draft={draft} set={set} busy={busy} t={t} onReset={(scope) => void reset(scope)} />}
      </div>
    </>}

    <StickySaveBar id="honeypot-save-bar" count={dirty} busy={busy} shake={guard.shake} headerAction={false} onDiscard={() => setChanges({})} onSave={() => void save()} />
  </div>;
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, CircleAlert, CircleSlash, Clock, ExternalLink, Plus, RotateCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { EventHero, Face, LoadFailed, Notice } from "@/components/dashboard/event-message";
import { useModuleSwitch } from "@/components/dashboard/guild-module-status";
import { Loading } from "@/components/dashboard/save-bar";
import { moment } from "@/components/dashboard/use-event-module";
import { api } from "@/lib/api";
import { useCalmMotion } from "@/lib/calm-motion";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import { eventProblem, type Copy } from "@/lib/community-events";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { eventWords, readSocial, socialProblem, type Creator, type EventKey, type SocialMessage, type SocialState } from "@/lib/social";
import { AddCreator, type NewCreator } from "./add-creator";
import { CreatorEditor } from "./creator-editor";
import { PlatformLogo } from "./platform-logo";

const wanted = (creator: Creator, t: Copy) => (Object.keys(creator.settings.events) as EventKey[]).filter((key) => creator.settings.events[key]?.on).map((key) => eventWords(key, creator.platform, t).name).join(", ");

function trouble(creator: Creator, t: Copy): string | null {
  return socialProblem(creator.error, t) ?? creator.channels.map((channel) => eventProblem(channel.problem, t)).find(Boolean) ?? eventProblem(creator.pingProblem, t);
}

function Creators({ state, t, onOpen, onAdd, onRemove }: { state: SocialState; t: Copy; onOpen: (creator: Creator) => void; onAdd: () => void; onRemove: (creator: Creator) => void }) {
  return <section className="ct-overview-card" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Deine Creator", "Your creators")}</h2><p>{t(`${state.creators.length} von ${state.max}`, `${state.creators.length} of ${state.max}`)}</p></div>
      <button type="button" className="ct-jail-more ct-vanity-add" onClick={onAdd} disabled={state.creators.length >= state.max}><Plus size={18} aria-hidden="true" />{t("Hinzufügen", "Add")}</button></div>
    <ul className="ct-social-creators">{state.creators.map((creator) => {
      const problem = trouble(creator, t), channel = creator.channels.find((entry) => entry.id === creator.settings.channel_id);
      const body = <><span className="ct-social-face"><Face person={{ id: creator.id, name: creator.name, avatar: creator.avatar }} /><PlatformLogo platform={creator.platform} size={15} /></span>
        <span className="ct-social-copy"><b>{creator.name}</b><small>{!creator.settings.enabled ? t("Pausiert", "Paused") : creator.waiting ? t("Wird zum ersten Mal geprüft …", "Being checked for the first time…") : wanted(creator, t) || t("Kein Ereignis gewählt", "No event chosen")}</small>
          {problem && <em><CircleAlert size={15} aria-hidden="true" />{problem}</em>}</span>
        {channel?.name && <span className="ct-social-channel">#{channel.name}</span>}</>;
      return <li key={creator.id} data-off={!creator.settings.enabled || undefined}>{state.current ? <button type="button" onClick={() => onOpen(creator)}>{body}<ChevronRight size={20} aria-hidden="true" /></button>
        : <div>{body}<button type="button" className="ct-jail-icon" onClick={() => onRemove(creator)} aria-label={t(`${creator.name} entfernen`, `Remove ${creator.name}`)}><Trash2 size={18} aria-hidden="true" /></button></div>}</li>;
    })}</ul>
  </section>;
}

const LOOK = { sent: Check, open: Clock, skipped: CircleSlash, failed: CircleAlert } as const;

function Messages({ state, busy, t, onRetry }: { state: SocialState; busy: boolean; t: Copy; onRetry: (message: SocialMessage) => void }) {
  const sent = state.sent === 1 ? t("1 Meldung", "1 message") : t(`${state.sent} Meldungen`, `${state.sent} messages`);
  return <section className="ct-overview-card" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Zuletzt gesendet", "Recently sent")}</h2>{state.messages.length > 0 && <p>{t(`${sent} in ${state.historyDays} Tagen`, `${sent} in ${state.historyDays} days`)}{state.failed > 0 && t(`, ${state.failed} fehlgeschlagen`, `, ${state.failed} failed`)}</p>}</div></div>
    {state.messages.length ? <ol className="ct-social-messages">{state.messages.slice(0, 15).map((message) => {
      const Icon = LOOK[message.status as keyof typeof LOOK] ?? Clock, url = message.messageUrl || message.url;
      return <li key={message.id} data-status={message.status}><PlatformLogo platform={message.platform} size={20} />
        <div><b>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{message.title || message.creator}<ExternalLink size={14} aria-hidden="true" /></a> : message.title || message.creator}</b>
          <p>{message.creator} · {eventWords(message.kind, message.platform, t).name}{message.channel && ` · #${message.channel}`}</p>
          {message.status !== "sent" && <p><Icon size={15} aria-hidden="true" />{message.status === "open" ? t("Wird gesendet …", "Sending…") : message.status === "skipped" ? `${t("Nicht gesendet.", "Not sent.")} ${socialProblem(message.error, t) ?? ""}` : socialProblem(message.error, t)}</p>}</div>
        {message.status === "failed" && <button type="button" className="ct-hp-text-button" disabled={busy} onClick={() => onRetry(message)}><RotateCw size={16} aria-hidden="true" />{t("Erneut senden", "Send again")}</button>}
        <time dateTime={new Date(message.at * 1000).toISOString()}>{moment(message.at)}</time></li>;
    })}</ol> : <p className="ct-event-empty">{t("Noch gab es nichts Neues. Was beim Hinzufügen schon online war, wird nicht gemeldet.", "Nothing new yet. Whatever was already online when you added someone is not announced.")}</p>}
  </section>;
}

export function SocialWorkspace({ guildId }: { guildId: string }) {
  const en = useLanguage().language === "en";
  const t: Copy = useCallback((de, enText) => en ? enText : de, [en]);
  const calm = useCalmMotion(), control = useModuleSwitch(), confirm = useDashboardConfirmation();
  const enabled = control?.enabled !== false;
  const [state, setState] = useState<SocialState | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);

  const refresh = useCallback(async () => {
    try { setState(readSocial(await api.getNotify(guildId))); setFailed(false); } catch { setFailed(true); }
  }, [guildId]);
  useEffect(() => { void refresh(); }, [refresh]);
  const waiting = Boolean(state?.creators.some((creator) => creator.waiting) || state?.messages.some((message) => message.status === "open"));
  useEffect(() => {
    // Soon after adding somebody, later only while somebody looks.
    const timer = window.setInterval(() => { if (!document.hidden && !acting.current) void refresh(); }, waiting ? 8_000 : 60_000);
    return () => window.clearInterval(timer);
  }, [refresh, waiting]);

  const problems = state?.creators.filter((creator) => creator.settings.enabled && trouble(creator, t)).length ?? 0;
  const fresh = Boolean(state?.messages.some((message) => message.status === "sent" && Date.now() / 1000 - message.at < 3600));
  const mood: CloudyMood = !state ? failed ? "worried" : "curious" : !enabled ? "resting" : problems ? "worried" : !state.creators.length ? "curious" : fresh ? "happy" : "calm";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));
  const name = t("Benachrichtigungen", "Notifications");
  if (!state) return failed ? <LoadFailed name={name} onRetry={() => void refresh()} t={t} /> : <Loading />;

  const act = async (work: () => Promise<any>, done: string) => {
    if (acting.current) return null;
    acting.current = true; setBusy(true);
    try {
      const answer = await work();
      if (answer?.config?.version) setState(readSocial(answer.config)); else if (done) await refresh();
      if (done) toast.success(done);
      return answer ?? {};
    } catch (error: any) { toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again.")); return null; }
    finally { acting.current = false; setBusy(false); }
  };
  const add = async (creator: NewCreator) => {
    if (await act(() => api.addNotify(guildId, { ...creator, role_id: creator.role_id || "", ...(state.current ? {} : { on_upload: true, on_live: true }) }), t("Hinzugefügt. Ab jetzt kommt alles Neue an.", "Added. Everything new arrives from now on."))) setAdding(false);
  };
  const remove = async (creator: Creator) => {
    if (!await confirm({ title: { de: `${creator.name} entfernen?`, en: `Remove ${creator.name}?` }, message: { de: "Einstellungen und Verlauf dieses Creators werden gelöscht. Gesendete Nachrichten in Discord bleiben.", en: "Settings and history of this creator are deleted. Messages already sent in Discord stay." }, confirmLabel: { de: "Entfernen", en: "Remove" }, destructive: true })) return;
    if (await act(() => api.removeNotify(guildId, creator.id), t("Entfernt.", "Removed."))) setOpen(null);
  };
  const reset = async (creator: Creator) => {
    if (!await confirm({ title: { de: "Auf Standard zurücksetzen?", en: "Reset to default?" }, message: { de: "Texte, Aussehen, Filter, Rolle und eigene Kanäle werden verworfen. Die gewählten Ereignisse bleiben.", en: "Texts, look, filters, role and own channels are discarded. The chosen events stay." }, confirmLabel: { de: "Zurücksetzen", en: "Reset" }, destructive: true })) return false;
    return Boolean(await act(() => api.updateNotify(guildId, creator.id, { reset: true }), ""));
  };

  const editing = state.current ? state.creators.find((creator) => creator.id === open) : undefined;
  const count = state.creators.length, active = state.creators.filter((creator) => creator.settings.enabled).length;
  const sentence = !count ? t("Neue Videos und Livestreams deiner Creator landen von selbst in Discord.", "New videos and live streams from your creators arrive in Discord by themselves.")
    : !enabled ? t("Ausgeschaltet. Deine Creator sind gespeichert.", "Switched off. Your creators are saved.") : active === 1 ? t("CloudTIX achtet auf 1 Creator.", "CloudTIX is watching 1 creator.") : t(`CloudTIX achtet auf ${active} Creator.`, `CloudTIX is watching ${active} creators.`);
  const bubble = !enabled ? t("Ich mache Pause und melde nichts.", "I’m taking a break and won’t announce anything.") : !count ? t("Nenn mir einen Kanal, ich sage Bescheid.", "Name a channel and I’ll let you know.")
    : problems ? t("Bei einem Creator hakt es.", "Something is stuck with a creator.") : fresh ? t("Gerade ist etwas Neues angekommen.", "Something new just arrived.") : null;
  return <div className="cloudtix-workspace-server-overview ct-event ct-social" data-calm={calm || undefined} data-off={!enabled || undefined}>
    <EventHero name={name} showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t} />
    {failed && <Notice>{t("Die Anzeige konnte nicht aktualisiert werden. Du siehst den letzten Stand.", "The page could not be refreshed. You see the last known state.")}</Notice>}
    {!state.current && <Notice>{t("YouTube funktioniert schon. Twitch, TikTok, eigene Texte und der Verlauf erscheinen nach dem nächsten Update des Bots.", "YouTube already works. Twitch, TikTok, your own texts and the history appear after the next bot update.")}</Notice>}
    {editing ? <CreatorEditor key={editing.id} guildId={guildId} state={state} creator={editing} t={t} onBack={() => setOpen(null)} onSaved={(config) => setState(readSocial(config))} onRemove={() => void remove(editing)} onReset={() => reset(editing)} />
      : <div className="ct-vanity-view" key="overview">
        {(adding || !count) && <AddCreator guildId={guildId} state={state} first={!count} busy={busy} t={t} onAdd={(creator) => void add(creator)} onCancel={count ? () => { setAdding(false); void refresh(); } : undefined}
          onLink={async (channelId) => { const answer = await act(() => api.linkNotify(guildId, channelId), ""); return answer?.url ? { url: String(answer.url), expires_at: Number(answer.expires_at) } : null; }} />}
        {count > 0 && <><Creators state={state} t={t} onOpen={(creator) => { setAdding(false); setOpen(creator.id); }} onAdd={() => setAdding(true)} onRemove={(creator) => void remove(creator)} />
          {state.current && <Messages state={state} busy={busy} t={t} onRetry={(message) => void act(() => api.retryNotify(guildId, message.id), t("Wird gleich noch einmal gesendet.", "Will be sent again shortly."))} />}</>}
      </div>}
  </div>;
}

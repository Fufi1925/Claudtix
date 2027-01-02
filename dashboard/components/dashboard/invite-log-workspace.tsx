"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Bot, ChartNoAxesColumn, CircleCheck, CircleHelp, Link2, MessageSquareText, RefreshCw, UserPlus } from "lucide-react";
import { DashboardSectionTabs } from "@/components/dashboard/dashboard-section-tabs";
import { AdvancedMessage, BannerChoice, CloudShape, DiscordPreview, EventHero, Face, LoadFailed, MessageEditor, Notice, Setting, TOKEN_NAMES, TokenField, bannerSource, mention } from "@/components/dashboard/event-message";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { Loading, StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { day, moment, useEventModule } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { eventProblem, readInviteLog, type Copy, type InviteState, type JoinEvent } from "@/lib/community-events";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";

type View = "overview" | "message";
const SAMPLE = "Mika", INVITER = "Jona";

/** How a member arrived. Every kind has its own symbol and words. */
function origin(source: string, t: Copy) {
  switch (source) {
    case "invite": return { icon: UserPlus, label: t("Einladung erkannt", "Invite recognised") };
    case "vanity": return { icon: Link2, label: t("Server-URL", "Server URL") };
    case "bot": return { icon: Bot, label: t("Bot hinzugefügt", "Bot added") };
    default: return { icon: CircleHelp, label: t("Nicht zugeordnet", "Not identified") };
  }
}

function Arrivals({ state, t }: { state: InviteState; t: Copy }) {
  const peak = Math.max(...state.days, 1);
  const people = state.month - (state.sources.bot || 0);
  const share = people > 0 ? Math.round((state.sources.invite || 0) / people * 100) : 0;
  return <section className="ct-overview-card ct-invite-arrivals" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Beitritte in 30 Tagen", "Joins in 30 days")}</h2>{state.since && <p>{t(`Erfasst seit ${day(state.since)}`, `Recorded since ${day(state.since)}`)}</p>}</div><strong>{state.month}</strong></div>
    <div className="ct-invite-sky">
      <CloudShape className="ct-invite-cloud" />
      <div className="ct-invite-bars" role="img" aria-label={t(`${state.month} Beitritte in den letzten 30 Tagen, höchstens ${peak} an einem Tag`, `${state.month} joins in the last 30 days, at most ${peak} on one day`)}>
        {state.days.map((count, index) => <i key={index} data-filled={count > 0} style={{ height: `${count ? 12 + count / peak * 88 : 3}%` }} />)}</div>
    </div>
    <div className="ct-invite-scale" aria-hidden="true"><span>{t("vor 30 Tagen", "30 days ago")}</span><span>{t("heute", "today")}</span></div>
    <ul className="ct-invite-sources">{(["invite", "vanity", "bot", "unknown"] as const).filter((key) => key === "invite" || key === "unknown" || state.sources[key]).map((key) => {
      const { icon: Icon, label } = origin(key, t);
      return <li key={key} data-source={key}><Icon size={17} aria-hidden="true" /><span>{label}</span><b>{state.sources[key] || 0}</b></li>;
    })}<li><span>{t("Davon wieder weg", "Of these, gone again")}</span><b>{state.left}</b></li></ul>
    {people > 0 && <p className="ct-jail-hint">{t(`Bei ${share} % der Mitglieder ist klar, wer sie eingeladen hat.`, `For ${share}% of members it is clear who invited them.`)}</p>}
  </section>;
}

function Join({ event, t }: { event: JoinEvent; t: Copy }) {
  const { icon: Icon, label } = origin(event.source, t);
  const remark = event.credit === "rejoin" ? t("war schon einmal hier", "was here before") : event.credit === "fake" ? t("zählt nicht, Konto zu neu oder eigener Link", "does not count, account too new or own link") : null;
  return <li data-source={event.source}>
    <Face person={event.person} />
    <div><b>{event.person.name || event.person.id}</b>
      <p>{event.inviter ? <>{t("eingeladen von", "invited by")} <strong>{event.inviter.name || event.inviter.id}</strong></> : <><Icon size={15} aria-hidden="true" /> {label}</>}{remark && <> · {remark}</>}{event.leftAt && <> · {t("hat den Server verlassen", "left the server")}</>}</p>
      {event.error && <p className="ct-event-problem">{eventProblem(event.error, t)}</p>}</div>
    <time dateTime={new Date(event.at * 1000).toISOString()}>{moment(event.at)}</time>
  </li>;
}

export function InviteLogWorkspace({ guildId }: { guildId: string }) {
  const [wantsLeave, setLeave] = useState(false);
  const page = useEventModule<InviteState>({
    load: () => api.getInviteLog(guildId), read: readInviteLog,
    test: (draft, saved) => api.testInviteLog(guildId, { draft, leave: wantsLeave && (draft.leave_enabled ?? saved.settings.leave_enabled) }),
    save: (draft, saved) => saved.current ? api.updateInviteLog(guildId, draft) : api.updateTracking(guildId, draft),
  });
  const { t, state, value } = page;
  const guard = useSaveGuard(page.dirty, "tracking-save-bar");
  const [view, setView] = useState<View | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const leave = wantsLeave && Boolean(value?.leave_enabled);
  const name = t("Einladungs-Log", "Invite Log");
  if (!state || !value) return page.failed ? <LoadFailed name={name} onRetry={() => void page.refresh()} t={t} /> : <Loading />;

  const ready = Boolean(state.settings.channel_id);
  // Somebody new lands on the setup, everybody else on what happened.
  const open: View = !state.current ? "message" : view ?? (ready ? "overview" : "message");
  const path = `/extras/${guildId}/invite-log`;
  const banner = state.advertising || value.banner.mode !== "cloudtix" ? bannerSource(value, state.image, path) : null;
  const problems = [!state.canTrack ? t("Dem Bot fehlt „Server verwalten“. Ohne dieses Recht sieht er keine Einladungen.", "The bot needs “Manage Server”. Without it, it cannot see invites.") : null, eventProblem(state.channel?.problem || null, t)].filter(Boolean) as string[];
  const bubble = !page.enabled ? t("Schalte mich ein, dann merke ich mir jede Einladung.", "Switch me on and I’ll remember every invite.")
    : !ready ? t("Wähle unten einen Kanal. Mehr brauche ich nicht.", "Choose a channel below. That’s all I need.")
      : state.current && !state.events.length ? t("Ich warte auf das nächste neue Mitglied.", "I’m waiting for the next new member.") : null;
  const values: Record<string, string> = {
    "{user.mention}": mention(SAMPLE), "{user.name}": SAMPLE, "{user.tag}": SAMPLE.toLowerCase(), "{user.id}": "123456789012345678", "{user.created_at}": day(1700000000),
    "{inviter.mention}": mention(INVITER), "{inviter.name}": INVITER, "{inviter.invites}": "4", "{inviter.total}": "5", "{invite.code}": "aB3dE", "{invite.channel}": t("#willkommen", "#welcome"),
    "{server.member_count}": String(state.members), "{server.name}": state.server || t("Dein Server", "Your server"),
  };
  const message = leave ? { ...value, message: value.leave_message, title: null, ping: false, ping_role: null } : value;
  const texts = leave ? { title: state.defaults.leave_title, message: state.defaults.leave } : { title: state.defaults.title, message: state.defaults.message };
  const toggle = (key: "log_bots" | "log_unknown" | "leave_enabled") => (id: string) => <DashboardToggle checked={value[key]} onChange={(event) => page.set({ [key]: event.target.checked })} aria-labelledby={id} />;
  const channel = <div className="ct-event-field"><Setting title={t("Kanal", "Channel")} text={t("Hier meldet CloudTIX jeden Beitritt.", "CloudTIX reports every join here.")}>
    {() => <ChannelPicker guildId={guildId} value={value.channel_id || ""} onChange={(next) => page.set({ channel_id: next || null })} placeholder={t("Kanal wählen", "Choose a channel")} channelTypes={["0", "5"]} />}</Setting></div>;

  return <div className="cloudtix-workspace-server-overview ct-event ct-invite" data-calm={page.calm || undefined} data-off={!page.enabled || undefined}>
    <EventHero name={name} showName={!isMonochromeGuild(guildId)} bubble={bubble} t={t}
      sentence={t("CloudTIX erkennt, wer ein neues Mitglied eingeladen hat, und meldet es in deinem Kanal.", "CloudTIX recognises who invited a new member and reports it in your channel.")} />

    {!state.current && <Notice>{t("Den Kanal kannst du schon wählen. Eigener Text, Banner und Statistik erscheinen nach dem nächsten Update des Bots.", "You can already choose the channel. Own text, banner and statistics appear after the next bot update.")}</Notice>}
    {page.enabled && problems.map((text) => <Notice key={text}>{text}</Notice>)}
    {state.current && page.enabled && ready && !problems.length && <p className="ct-event-ready" data-no-translate><CircleCheck size={18} aria-hidden="true" />{t(`Bereit. Beitritte erscheinen in #${state.channel?.name || ""}.`, `Ready. Joins appear in #${state.channel?.name || ""}.`)}</p>}
    {state.lastError && !problems.length && <Notice>{t(`Letzter Versuch am ${moment(state.lastError.at)}: `, `Last attempt on ${moment(state.lastError.at)}: `)}{eventProblem(state.lastError.code, t)}</Notice>}

    {state.current ? <DashboardSectionTabs<View> value={open} onChange={setView} label={t("Bereiche des Einladungs-Logs", "Invite log sections")}
      items={[["overview", t("Übersicht", "Overview"), ChartNoAxesColumn], ["message", t("Nachricht", "Message"), MessageSquareText]]} />
      : <section className="ct-overview-card" data-no-translate>{channel}</section>}

    {state.current && open === "overview" && <div className="ct-invite-overview" key="overview">
      <Arrivals state={state} t={t} />
      <section className="ct-overview-card ct-invite-feed" data-no-translate>
        <div className="ct-card-heading"><div><h2>{t("Letzte Beitritte", "Latest joins")}</h2><p>{t(`Wer den Server verlässt, verschwindet nach ${state.historyDays} Tagen.`, `People who left disappear after ${state.historyDays} days.`)}</p></div>
          <button type="button" className="ct-jail-icon" onClick={() => void page.refresh()} aria-label={t("Aktualisieren", "Refresh")}><RefreshCw size={18} aria-hidden="true" /></button></div>
        {state.events.length ? <ol>{state.events.map((event) => <Join key={event.id} event={event} t={t} />)}</ol>
          : <p className="ct-event-empty">{t("Hier steht jedes neue Mitglied zusammen mit der Person, die es eingeladen hat.", "Every new member appears here together with the person who invited them.")}</p>}
      </section>
      <section className="ct-overview-card ct-invite-leaders" data-no-translate>
        <div className="ct-card-heading"><div><h2>{t("Die meisten Einladungen", "Most invites")}</h2><p>{t("Netto, also ohne Ausgetretene und Wiederholungen.", "Net, so without departures and repeats.")}</p></div></div>
        {state.leaders.length ? <ol>{state.leaders.slice(0, 5).map((row) => <li key={row.person.id}><Face person={row.person} /><b>{row.person.name || row.person.id}</b><span><strong>{row.net}</strong> {t(`von ${row.total}`, `of ${row.total}`)}</span></li>)}</ol>
          : <p className="ct-event-empty">{t("Die Rangliste beginnt mit der ersten erkannten Einladung.", "The ranking starts with the first recognised invite.")}</p>}
        <Link className="ct-jail-more" href={`/dashboard/guild/${guildId}/invites`}>{t("Ganze Rangliste", "Full ranking")}<ArrowRight size={17} aria-hidden="true" /></Link>
      </section>
    </div>}

    {state.current && open === "message" && <MessageEditor advanced={advanced} onAdvanced={setAdvanced} onTest={page.test} testing={page.busy === "test"} t={t}
      testBlocked={value.channel_id ? null : t("Wähle zuerst einen Kanal.", "Choose a channel first.")}
      simple={<>
        {channel}
        <TokenField label={t("Text", "Text")} hint={t("Ohne eigenen Text erklärt CloudTIX auch Beitritte ohne erkannte Einladung.", "With the default text, CloudTIX also explains joins without a recognised invite.")} value={value.message} fallback={state.defaults.message} limit={2000}
          tokens={["{user.mention}", "{inviter.mention}", "{inviter.invites}", "{server.member_count}", "{invite.code}"]} names={TOKEN_NAMES(t)} onChange={(next) => page.set({ message: next })} t={t} />
        <BannerChoice value={value} image={state.image} path={path} advertising={state.advertising} ownAllowed={state.ownBannerAllowed} onChange={(next) => page.set({ banner: next })} t={t} />
      </>}
      detailed={<AdvancedMessage guildId={guildId} value={value} defaults={{ title: state.defaults.title }} pingProblem={value.ping_role === state.settings.ping_role ? state.pingProblem : null}
        pingText={t("Das neue Mitglied bekommt eine Erwähnung mit Ton.", "The new member is mentioned with a notification.")} onChange={page.set} t={t}>
        <section className="ct-settings-card ct-jail-settings" data-no-translate>
          <header><h2>{t("Was gemeldet wird", "What is reported")}</h2></header>
          <Setting title={t("Beitritte ohne erkannte Einladung", "Joins without a recognised invite")} text={t("Zum Beispiel nach einem Neustart des Bots.", "For example after the bot restarted.")}>{toggle("log_unknown")}</Setting>
          <Setting title={t("Neue Bots", "New bots")} text={t("Bots zählen nie als Einladung.", "Bots never count as an invite.")}>{toggle("log_bots")}</Setting>
          <Setting title={t("Austritte", "Departures")} text={t("Mit eigenem Text und ohne Erwähnung.", "With their own text and without mentions.")}>{toggle("leave_enabled")}</Setting>
          {value.leave_enabled && <div className="ct-event-reveal"><TokenField label={t("Text beim Austritt", "Departure text")} value={value.leave_message} fallback={state.defaults.leave} limit={2000}
            tokens={["{user.name}", "{inviter.name}", "{inviter.invites}", "{server.member_count}"]} names={TOKEN_NAMES(t)} onChange={(next) => page.set({ leave_message: next })} t={t} /></div>}
          <Setting title={t("Junge Konten nicht zählen", "Do not count young accounts")} text={t("Mindestalter des Kontos in Tagen. 0 zählt alle.", "Minimum account age in days. 0 counts everyone.")}>
            {(id) => <input className="ct-settings-short" inputMode="numeric" value={value.min_account_days} aria-labelledby={id} onChange={(event) => page.set({ min_account_days: Math.min(365, Number(event.target.value.replace(/\D/g, "").slice(0, 3))) })} />}</Setting>
        </section>
        <section className="ct-settings-card ct-event-all-tokens"><TokenField label={t("Text mit allen Platzhaltern", "Text with all placeholders")} value={value.message} fallback={state.defaults.message} limit={2000} tokens={state.tokens} names={TOKEN_NAMES(t)} onChange={(next) => page.set({ message: next })} t={t} /></section>
      </AdvancedMessage>}
      preview={<>
        {value.leave_enabled && <div className="ct-jail-choices" role="group" aria-label={t("Gezeigte Nachricht", "Shown message")} data-no-translate>
          <button type="button" aria-pressed={!leave} onClick={() => setLeave(false)}>{t("Beitritt", "Join")}</button><button type="button" aria-pressed={leave} onClick={() => setLeave(true)}>{t("Austritt", "Departure")}</button></div>}
        <DiscordPreview value={message} defaults={texts} values={values} member={SAMPLE} banner={banner} t={t}
          pictures={{ "{user.avatar}": "/icon-192.png", "{server.icon}": "/icon-192.png" }} note={t(`Beispiel: ${INVITER} hat ${SAMPLE} eingeladen`, `Example: ${INVITER} invited ${SAMPLE}`)} />
      </>} />}

    <StickySaveBar id="tracking-save-bar" count={page.dirty} busy={page.busy === "save"} shake={guard.shake} headerAction={false} onDiscard={page.discard} onSave={page.save} />
  </div>;
}

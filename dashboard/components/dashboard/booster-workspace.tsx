"use client";

import { useState } from "react";
import { CircleCheck, Gem, HeartCrack, RefreshCw } from "lucide-react";
import { AdvancedMessage, BannerChoice, CloudShape, DiscordPreview, EventHero, Face, LoadFailed, MessageEditor, Notice, Setting, TOKEN_NAMES, TokenField, bannerSource, mention } from "@/components/dashboard/event-message";
import { ChannelPicker, MultiChannelPicker, MultiRolePicker } from "@/components/dashboard/pickers";
import { Loading, StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { day, moment, useEventModule } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { eventProblem, readBooster, type BoosterState, type Copy } from "@/lib/community-events";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";

const LEVELS = [2, 7, 14] as const;
const SAMPLE = "Mika";

/** Discord unlocks three levels. The cloud rests where the server stands right now. */
function Ascent({ state, t }: { state: BoosterState; t: Copy }) {
  const top = LEVELS[2];
  const height = (boosts: number) => {
    const marks = [0, ...LEVELS], step = marks.findIndex((mark) => boosts < mark);
    return step < 0 ? 100 : (step - 1 + (boosts - marks[step - 1]) / (marks[step] - marks[step - 1])) / LEVELS.length * 100;
  };
  const missing = state.next ? state.next - state.count : 0;
  return <section className="ct-overview-card ct-boost-ascent" data-no-translate aria-label={t("Boost-Level", "Boost level")}>
    <div className="ct-boost-now"><strong>{state.count}</strong><div><b>{state.count === 1 ? t(`Boost, Level ${state.level}`, `boost, level ${state.level}`) : t(`Boosts, Level ${state.level}`, `boosts, level ${state.level}`)}</b>
      <p>{!state.next ? t("Das höchste Level ist erreicht.", "The highest level is reached.") : missing === 1 ? t("Noch 1 Boost bis zum nächsten Level.", "1 more boost to the next level.")
        : t(`Noch ${missing} Boosts bis zum nächsten Level.`, `${missing} more boosts to the next level.`)}</p></div></div>
    <div className="ct-boost-track" role="img" aria-label={t(`${state.count} von ${top} Boosts bis Level 3`, `${state.count} of ${top} boosts to level 3`)}>
      <i style={{ width: `${height(state.count)}%` }} />
      {LEVELS.map((mark, index) => <span key={mark} data-reached={state.count >= mark} style={{ left: `${(index + 1) / LEVELS.length * 100}%` }}><b>Level {index + 1}</b><small>{mark} Boosts</small></span>)}
      <CloudShape className="ct-boost-cloud" /><em style={{ left: `${height(state.count)}%` }}><CloudShape /></em>
    </div>
  </section>;
}

export function BoosterWorkspace({ guildId }: { guildId: string }) {
  const page = useEventModule({
    load: () => api.getBooster(guildId), read: readBooster, save: (draft) => api.updateBooster(guildId, draft), test: (draft) => api.testBooster(guildId, { draft }),
  });
  const { t, state, value } = page;
  const guard = useSaveGuard(page.dirty, "booster-save-bar");
  const [advanced, setAdvanced] = useState(false);
  const [all, setAll] = useState(false);
  if (!state || !value) return page.failed ? <LoadFailed name="Booster" onRetry={() => void page.refresh()} t={t} /> : <Loading />;

  const path = `/extras/${guildId}/booster`;
  const banner = state.advertising || value.banner.mode !== "cloudtix" ? bannerSource(value, state.image, path) : null;
  const ready = state.settings.channels.length > 0;
  const problems = [...new Set([...state.channels, ...state.roles].map((row) => row.problem).filter(Boolean))].map((code) => eventProblem(code, t)!);
  const names = state.channels.map((row) => `#${row.name || row.id}`).join(", ");
  const sentence = t("CloudTIX bedankt sich bei jedem Mitglied, das deinen Server boostet, und vergibt auf Wunsch Rollen.",
    "CloudTIX thanks every member who boosts your server and can hand out roles as a reward.");
  const bubble = !page.enabled ? t("Schalte mich ein, dann achte ich auf Boosts.", "Switch me on and I’ll watch for boosts.")
    : !ready ? t("Wähle unten einen Kanal, dann kann es losgehen.", "Choose a channel below and we’re ready to go.")
      : state.current && !state.events.length ? t("Noch ist es ruhig. Ich passe auf.", "It’s quiet so far. I’m watching.") : null;
  const values = {
    "{user.mention}": mention(SAMPLE), "{user.name}": SAMPLE, "{user.tag}": SAMPLE.toLowerCase(), "{user.id}": "123456789012345678", "{user.created_at}": day(1700000000),
    "{user.joined_at}": day(1735689600), "{user.boosted_at}": t("heute", "today"), "{user.top_role}": "Booster", "{server.member_count}": String(state.members), "{server.name}": state.server || t("Dein Server", "Your server"),
    "{server.boost_count}": String(state.count), "{server.boost_level}": `Level ${state.level}`, "{server.owner}": t("Inhaber", "Owner"),
  };
  const shown = all ? state.boosters : state.boosters.slice(0, 8);
  const peak = Math.max(...state.days, 1);

  return <div className="cloudtix-workspace-server-overview ct-event ct-boost" data-calm={page.calm || undefined} data-off={!page.enabled || undefined}>
    <EventHero name="Booster" showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t} />

    {!state.current && <Notice>{t("Kanal, Text und Rollen kannst du schon einstellen. Gemeldet werden Boosts nach dem nächsten Update des Bots.", "You can already set channel, text and roles. Boosts are announced after the next bot update.")}</Notice>}
    {page.enabled && problems.map((text) => <Notice key={text}>{text}</Notice>)}
    {state.current && page.enabled && ready && !problems.length && <p className="ct-event-ready" data-no-translate><CircleCheck size={18} aria-hidden="true" />{t(`Bereit. Der nächste Boost erscheint in ${names}.`, `Ready. The next boost appears in ${names}.`)}</p>}
    {state.lastError && !problems.length && <Notice>{t(`Letzter Versuch am ${moment(state.lastError.at)}: `, `Last attempt on ${moment(state.lastError.at)}: `)}{eventProblem(state.lastError.code, t)}</Notice>}

    <MessageEditor advanced={advanced && state.current} onAdvanced={state.current ? setAdvanced : undefined} onTest={page.test} testing={page.busy === "test"} t={t}
      testBlocked={!state.current ? t("Testen geht nach dem nächsten Update des Bots.", "Testing works after the next bot update.") : value.channels.length ? null : t("Wähle zuerst einen Kanal.", "Choose a channel first.")}
      simple={<>
        <div className="ct-event-field"><Setting title={t("Kanal", "Channel")} text={value.channels.length > 1 ? t(`Und ${value.channels.length - 1} weitere, siehe erweiterte Einstellungen.`, `And ${value.channels.length - 1} more, see advanced settings.`) : t("Hier erscheint das Dankeschön.", "This is where the thank you appears.")}>
          {() => <ChannelPicker guildId={guildId} value={value.channels[0] || ""} channelTypes={["0", "5"]} placeholder={t("Kanal wählen", "Choose a channel")}
            onChange={(next) => page.set({ channels: [...new Set([...(next ? [next] : []), ...value.channels.slice(1)])] })} />}</Setting></div>
        <TokenField label={t("Text", "Text")} value={value.message} fallback={state.defaults.message} limit={2000} tokens={state.tokens.slice(0, 5)} names={TOKEN_NAMES(t)} onChange={(message) => page.set({ message })} t={t} />
        <div className="ct-event-field"><Setting title={t("Belohnungs-Rollen", "Reward roles")} text={t("Bekommt jeder Booster automatisch.", "Every booster receives them automatically.")}>
          {() => <MultiRolePicker guildId={guildId} value={[...value.roles]} onChange={(roles) => page.set({ roles })} placeholder={t("Keine", "None")} excludeManaged maxSelected={25} />}</Setting></div>
        {state.current && <BannerChoice value={value} image={state.image} path={path} advertising={state.advertising} ownAllowed={state.ownBannerAllowed} onChange={(next) => page.set({ banner: next })} t={t} />}
      </>}
      detailed={<AdvancedMessage guildId={guildId} value={value} defaults={{ title: state.defaults.title }} pingProblem={value.ping_role === state.settings.ping_role ? state.pingProblem : null}
        pingText={t("Der Booster bekommt eine Erwähnung mit Ton.", "The booster is mentioned with a notification.")} onChange={page.set} t={t}>
        <section className="ct-settings-card ct-jail-settings" data-no-translate>
          <header><h2>{t("Kanäle und Rollen", "Channels and roles")}</h2></header>
          <Setting title={t("Alle Kanäle", "All channels")} text={t("Die Nachricht erscheint in jedem davon, höchstens zehn.", "The message appears in each of them, up to ten.")}>
            {() => <MultiChannelPicker guildId={guildId} value={[...value.channels]} onChange={(channels) => page.set({ channels })} channelTypes={["0", "5"]} maxSelected={10} placeholder={t("Kanäle wählen", "Choose channels")} />}</Setting>
          <Setting title={t("Rollen wieder entziehen", "Take roles back")} text={t("Wenn jemand aufhört zu boosten.", "When somebody stops boosting.")}>
            {(id) => <DashboardToggle checked={value.remove_roles} onChange={(event) => page.set({ remove_roles: event.target.checked })} aria-labelledby={id} />}</Setting>
        </section>
        <section className="ct-settings-card ct-event-all-tokens"><TokenField label={t("Text mit allen Platzhaltern", "Text with all placeholders")} value={value.message} fallback={state.defaults.message} limit={2000} tokens={state.tokens} names={TOKEN_NAMES(t)} onChange={(message) => page.set({ message })} t={t} /></section>
      </AdvancedMessage>}
      preview={<DiscordPreview value={value} defaults={{ title: state.defaults.title, message: state.defaults.message }} values={values} member={SAMPLE} banner={banner} t={t}
        pictures={{ "{user.avatar}": "/icon-192.png", "{server.icon}": "/icon-192.png" }} note={t(`Beispiel mit dem Mitglied ${SAMPLE}`, `Example with the member ${SAMPLE}`)} />} />

    <Ascent state={state} t={t} />

    <div className="ct-boost-people">
      <section className="ct-overview-card" data-no-translate>
        <div className="ct-card-heading"><div><h2>{t("Aktuelle Booster", "Current boosters")}</h2>{state.boostersTotal > 0 && <p>{state.boostersTotal === 1 ? t("1 Mitglied unterstützt den Server.", "1 member supports the server.") : t(`${state.boostersTotal} Mitglieder unterstützen den Server.`, `${state.boostersTotal} members support the server.`)}</p>}</div>
          <button type="button" className="ct-jail-icon" onClick={() => void page.refresh()} aria-label={t("Aktualisieren", "Refresh")}><RefreshCw size={18} aria-hidden="true" /></button></div>
        {shown.length ? <ul className="ct-boost-faces">{shown.map((person) => <li key={person.id}><Face person={person} /><b>{person.name || person.id}</b>{person.since && <small>{t("seit", "since")} {day(person.since)}</small>}</li>)}</ul>
          : <p className="ct-event-empty">{t("Gerade boostet niemand. Sobald jemand anfängt, steht die Person hier.", "Nobody is boosting right now. People appear here once they start.")}</p>}
        {state.boosters.length > 8 && !all && <button type="button" className="ct-jail-more" onClick={() => setAll(true)}>{t("Alle anzeigen", "Show all")}</button>}
      </section>
      <section className="ct-overview-card" data-no-translate>
        <div className="ct-card-heading"><div><h2>{t("Letzte Aktivität", "Latest activity")}</h2><p>{state.since ? t(`${state.month} neue Boosts und ${state.ended} beendete in 30 Tagen`, `${state.month} new boosts and ${state.ended} ended in 30 days`) : t("CloudTIX zeichnet Boosts ab jetzt auf.", "CloudTIX records boosts from now on.")}</p></div></div>
        {state.month > 0 && <div className="ct-boost-month" role="img" aria-label={t(`${state.month} Boosts in den letzten 30 Tagen`, `${state.month} boosts in the last 30 days`)}>{state.days.map((count, index) => <i key={index} data-filled={count > 0} style={{ height: `${count ? 20 + count / peak * 80 : 8}%` }} />)}</div>}
        {state.events.length ? <ol className="ct-boost-events">{state.events.slice(0, 12).map((event) => <li key={event.id} data-kind={event.kind}>
          {event.kind === "ended" ? <HeartCrack size={17} aria-hidden="true" /> : <Gem size={17} aria-hidden="true" />}
          <div><b>{event.person.name || event.person.id}</b><p>{event.kind === "ended" ? t("boostet nicht mehr", "stopped boosting") : event.amount > 1 ? t(`hat ${event.amount}-mal geboostet`, `boosted ${event.amount} times`) : t("hat geboostet", "boosted")}
            {event.error && <> · {eventProblem(event.error, t)}</>}</p></div>
          <time dateTime={new Date(event.at * 1000).toISOString()}>{moment(event.at)}</time></li>)}</ol>
          : <p className="ct-event-empty">{t("Hier steht jeder neue Boost mit Zeitpunkt.", "Every new boost appears here with its time.")}</p>}
      </section>
    </div>

    <StickySaveBar id="booster-save-bar" count={page.dirty} busy={page.busy === "save"} shake={guard.shake} headerAction={false} onDiscard={page.discard} onSave={page.save} />
  </div>;
}

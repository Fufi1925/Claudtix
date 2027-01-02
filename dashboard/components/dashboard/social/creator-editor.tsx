"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronDown, ExternalLink, Loader2, Plus, RotateCcw, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { MessageColorPicker } from "@/components/dashboard/design-color-picker";
import { DiscordPreview, Face, Notice, Setting, TOKEN_NAMES, TokenField, mention } from "@/components/dashboard/event-message";
import { ChannelPicker, RolePicker } from "@/components/dashboard/pickers";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { moment } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import { api } from "@/lib/api";
import { editDraft, eventProblem, fillTokens, type Copy } from "@/lib/community-events";
import { eventWords, missingReason, socialProblem, type Creator, type CreatorSettings, type EventKey, type EventSettings, type SocialButton, type SocialCard, type SocialState } from "@/lib/social";
import { PlatformLogo } from "./platform-logo";

const PICTURE = "/images/home-2027/day-1200.webp";

function Part({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return <details className="ct-social-part"><summary><span><b>{title}</b><small>{text}</small></span><ChevronDown size={20} aria-hidden="true" /></summary><div>{children}</div></details>;
}

function Words({ label, text, value, limit, t, onChange }: { label: string; text: string; value: readonly string[]; limit: number; t: Copy; onChange: (words: string[]) => void }) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const add = () => { const word = typed.trim().toLowerCase(); if (word && !value.includes(word) && value.length < limit) onChange([...value, word]); setTyped(""); };
  return <div className="ct-vanity-field"><label htmlFor={id}>{label}</label><p>{text}</p>
    <div className="ct-social-word"><input id={id} className="ct-settings-text" value={typed} maxLength={60} placeholder={t("Wort oder Satzteil", "Word or phrase")} onChange={(event) => setTyped(event.target.value)} onBlur={add} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} />
      <button type="button" className="ct-jail-icon" onMouseDown={(event) => event.preventDefault()} onClick={add} disabled={!typed.trim()} aria-label={t("Wort hinzufügen", "Add word")}><Plus size={20} aria-hidden="true" /></button></div>
    {value.length > 0 && <ul className="ct-social-words">{value.map((word) => <li key={word}><button type="button" onClick={() => onChange(value.filter((entry) => entry !== word))} aria-label={t(`${word} entfernen`, `Remove ${word}`)}>{word}<X size={15} aria-hidden="true" /></button></li>)}</ul>}
  </div>;
}

function Buttons({ value, standard, limit, t, onChange }: { value: readonly SocialButton[] | null; standard: string; limit: number; t: Copy; onChange: (buttons: readonly SocialButton[] | null) => void }) {
  const shown = value ?? [{ label: standard, url: "{media.url}" }];
  const change = (index: number, patch: Partial<SocialButton>) => onChange(shown.map((button, at) => at === index ? { ...button, ...patch } : button));
  const bad = (url: string) => !["{media.url}", "{creator.url}"].includes(url) && !/^https:\/\/[^\s]+\.[^\s]+/.test(url);
  return <div className="ct-social-buttons">{shown.map((button, index) => <div key={index}>
    <input className="ct-settings-text" value={button.label} maxLength={80} placeholder={t("Beschriftung", "Label")} aria-label={t(`Beschriftung von Button ${index + 1}`, `Label of button ${index + 1}`)} onChange={(event) => change(index, { label: event.target.value })} />
    <WebsiteSelect aria-label={t(`Ziel von Button ${index + 1}`, `Target of button ${index + 1}`)} value={["{media.url}", "{creator.url}"].includes(button.url) ? button.url : "own"} onChange={(event) => change(index, { url: event.target.value === "own" ? "https://" : event.target.value })}>
      <option value="{media.url}">{t("Zum Inhalt", "To the content")}</option><option value="{creator.url}">{t("Zum Kanal", "To the channel")}</option><option value="own">{t("Eigener Link", "Own link")}</option></WebsiteSelect>
    <button type="button" className="ct-jail-icon" onClick={() => onChange(shown.filter((_, at) => at !== index))} aria-label={t(`Button ${index + 1} entfernen`, `Remove button ${index + 1}`)}><Trash2 size={18} aria-hidden="true" /></button>
    {!["{media.url}", "{creator.url}"].includes(button.url) && <input className="ct-settings-text" value={button.url} maxLength={500} aria-label={t(`Link von Button ${index + 1}`, `Link of button ${index + 1}`)} onChange={(event) => change(index, { url: event.target.value })} />}
    {(bad(button.url) || !button.label.trim()) && <p className="ct-event-problem" role="alert">{!button.label.trim() ? t("Gib dem Button eine Beschriftung.", "Give the button a label.") : t("Nutze einen vollständigen Link mit https://.", "Use a complete link starting with https://.")}</p>}
  </div>)}
    <span>{shown.length < limit && <button type="button" className="ct-hp-text-button" onClick={() => onChange([...shown, { label: t("Zum Kanal", "Open channel"), url: "{creator.url}" }])}><Plus size={17} aria-hidden="true" />{t("Button hinzufügen", "Add button")}</button>}
      {value !== null && <button type="button" className="ct-hp-text-button" onClick={() => onChange(null)}><RotateCcw size={17} aria-hidden="true" />{t("Standard", "Default")}</button>}</span>
  </div>;
}

/** Everything about one creator. What most people need is open, the rest waits in closed parts. */
export function CreatorEditor({ guildId, state, creator, t, onBack, onSaved, onRemove, onReset }: {
  guildId: string; state: SocialState; creator: Creator; t: Copy; onBack: () => void; onSaved: (config: unknown) => void; onRemove: () => void; onReset: () => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Partial<CreatorSettings>>({});
  const [busy, setBusy] = useState<"save" | "test" | "reset" | null>(null);
  const platform = state.platforms.find((entry) => entry.key === creator.platform)!;
  const keys = platform.events.filter((event) => creator.settings.events[event.key]).map((event) => event.key);
  const value: CreatorSettings = { ...creator.settings, ...draft };
  const [shown, setShown] = useState<EventKey>(() => keys.find((key) => creator.settings.events[key]?.on) ?? keys[0]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: "nearest" }); }, []);
  const dirty = Object.keys(draft).length;
  const guard = useSaveGuard(dirty, "notify-save-bar");
  const set = (patch: Partial<CreatorSettings>) => setDraft((old) => editDraft(old, creator.settings, patch));
  const setEvent = (key: EventKey, patch: Partial<EventSettings>) => set({ events: { ...value.events, [key]: { ...value.events[key]!, ...patch } } });
  const look = (patch: Partial<SocialCard>) => set({ card: { ...value.card, ...patch } });
  const act = async (kind: "save" | "test" | "reset", work: () => Promise<any>, done: string) => {
    if (busy) return;
    setBusy(kind);
    try { const answer = await work(); if (answer !== false) toast.success(done); if (answer?.config) { onSaved(answer.config); setDraft({}); } }
    catch (error: any) { toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again.")); }
    finally { setBusy(null); }
  };
  const event = value.events[shown]!, standard = state.defaults[creator.platform]?.[shown] ?? { title: "", message: "" };
  const values = {
    "{creator.name}": creator.name, "{creator.url}": creator.url, "{media.title}": t("Beispieltitel", "Example title"), "{media.url}": creator.url, "{media.category}": t("Beispielkategorie", "Example category"),
    "{media.starts_at}": moment(Math.floor(Date.now() / 1000) + 86400), "{platform.name}": platform.name, "{server.name}": state.server || t("Dein Server", "Your server"),
  };
  const links = (value.card.buttons ?? [{ label: shown === "offline" ? state.openChannel : state.watch, url: "" }]).map((button) => fillTokens(button.label, values)).filter(Boolean);
  const linkProblem = (link: string) => link && !/^\{(?:media\.image|creator\.avatar|server\.icon)\}$/.test(link) && !/^https:\/\/[^\s]+\.[^\s]+/.test(link) ? t("Nutze einen vollständigen Link mit https://.", "Use a complete link starting with https://.") : null;
  const pauses: [number, string][] = [[0, t("Keiner", "None")], [5, t("5 Minuten", "5 minutes")], [15, t("15 Minuten", "15 minutes")], [30, t("30 Minuten", "30 minutes")], [60, t("1 Stunde", "1 hour")], [360, t("6 Stunden", "6 hours")], [1440, t("1 Tag", "1 day")]];
  if (!pauses.some(([minutes]) => minutes === value.cooldown)) pauses.push([value.cooldown, t(`${value.cooldown} Minuten`, `${value.cooldown} minutes`)]);
  const own = keys.filter((key) => value.events[key]?.channel).length;
  const problems = [socialProblem(creator.error, t), ...creator.channels.map((channel) => eventProblem(channel.problem, t)), eventProblem(creator.pingProblem, t)].filter(Boolean) as string[];

  return <div className="ct-vanity-view" data-no-translate>
    <header className="ct-social-head"><button type="button" className="ct-jail-icon" onClick={onBack} aria-label={t("Zurück zu allen Creatorn", "Back to all creators")}><ArrowLeft size={20} aria-hidden="true" /></button>
      <span className="ct-social-face"><Face person={{ id: creator.id, name: creator.name, avatar: creator.avatar }} /><PlatformLogo platform={creator.platform} size={15} /></span>
      <div><h2 ref={heading} tabIndex={-1}>{creator.name}</h2><a href={creator.url} target="_blank" rel="noopener noreferrer">{platform.name}<ExternalLink size={14} aria-hidden="true" /></a></div>
      <DashboardToggle checked={value.enabled} onChange={(change) => set({ enabled: change.target.checked })} aria-label={t(`Meldungen zu ${creator.name}`, `Messages about ${creator.name}`)} /></header>
    {[...new Set(problems)].map((text) => <Notice key={text}>{text}</Notice>)}

    <div className="ct-event-editor">
      <div className="ct-event-pane">
        <div className="ct-event-pane-head"><h2>{t("Was soll gemeldet werden?", "What should be announced?")}</h2></div>
        {platform.events.map(({ key, missing }) => {
          const words = eventWords(key, creator.platform, t), settings = value.events[key];
          return <div className="ct-event-field" key={key} data-unavailable={Boolean(missing) || undefined}><Setting title={words.name} text={missingReason(missing, t) ?? words.text}>
            {(id) => <DashboardToggle checked={Boolean(settings?.on)} disabled={!settings || Boolean(missing) && !settings.on} onChange={(change) => { setEvent(key, { on: change.target.checked }); if (change.target.checked) setShown(key); }} aria-labelledby={id} />}</Setting></div>;
        })}
        <div className="ct-event-field"><Setting title={t("Discord-Kanal", "Discord channel")} text={own ? own === 1 ? t("1 Ereignis hat einen eigenen Kanal.", "1 event has its own channel.") : t(`${own} Ereignisse haben eigene Kanäle.`, `${own} events have their own channels.`) : undefined}>
          {() => <ChannelPicker guildId={guildId} value={value.channel_id} onChange={(next) => { if (next) set({ channel_id: next }); }} placeholder={t("Kanal wählen", "Choose a channel")} channelTypes={["0", "5"]} />}</Setting></div>
        <div className="ct-event-field"><Setting title={t("Rolle erwähnen", "Mention a role")} text={t("Alle mit dieser Rolle werden benachrichtigt.", "Everyone with this role is notified.")}>
          {() => <RolePicker guildId={guildId} value={value.card.ping_role || ""} onChange={(next) => look({ ping_role: next || null })} placeholder={t("Niemanden", "Nobody")} />}</Setting></div>

        <div className="ct-social-parts"><h3>{t("Erweitert", "Advanced")}</h3>
          <Part title={t("Texte", "Texts")} text={t("Titel und Nachricht je Ereignis", "Title and message per event")}>
            <div className="ct-vanity-segments" role="group" aria-label={t("Ereignis wählen", "Choose an event")}>{keys.map((key) => <button key={key} type="button" aria-pressed={shown === key} onClick={() => setShown(key)}>{eventWords(key, creator.platform, t).name}</button>)}</div>
            <Setting title={t("Titel", "Title")} text={t("Leer lassen, um ihn auszublenden.", "Leave empty to hide it.")}>{(id) => <input className="ct-settings-text" value={event.title ?? standard.title} maxLength={256} aria-labelledby={id} onChange={(change) => setEvent(shown, { title: change.target.value === standard.title ? null : change.target.value })} />}</Setting>
            <TokenField key={shown} label={t("Nachricht", "Message")} value={event.message} fallback={standard.message} limit={2000} tokens={state.tokens} names={TOKEN_NAMES(t)} onChange={(message) => setEvent(shown, { message })} t={t} />
          </Part>
          <Part title={t("Aussehen und Buttons", "Look and buttons")} text={t("Farbe, Bilder, Fußzeile und Links", "Colour, pictures, footer and links")}>
            <Setting title={t("Als Karte senden", "Send as a card")} text={t("Mit Titel, Farbe und Bild. Aus sendet nur den Text.", "With title, colour and picture. Off sends only the text.")}>{(id) => <DashboardToggle checked={value.card.embed} onChange={(change) => look({ embed: change.target.checked })} aria-labelledby={id} />}</Setting>
            {value.card.embed && <div className="ct-event-reveal">
              <Setting title={t("Farbe am Rand", "Edge colour")}>{() => <MessageColorPicker value={value.card.color || "#C7C7CC"} label={t("Farbe am Rand", "Edge colour")} onChange={(color: string) => look({ color })} />}</Setting>
              <Setting title={t("Großes Bild", "Large picture")} text={t("Automatisch: das Vorschaubild des Inhalts.", "Automatic: the preview picture of the content.")} problem={linkProblem(value.card.image)}>{() => <div className="ct-social-picture">
                <WebsiteSelect aria-label={t("Großes Bild", "Large picture")} value={["{media.image}", ""].includes(value.card.image) ? value.card.image : "own"} onChange={(change) => look({ image: change.target.value === "own" ? "https://" : change.target.value })}><option value="{media.image}">{t("Automatisch", "Automatic")}</option><option value="">{t("Keines", "None")}</option><option value="own">{t("Eigenes Bild", "Own picture")}</option></WebsiteSelect>
                {!["{media.image}", ""].includes(value.card.image) && <input className="ct-settings-text" value={value.card.image} maxLength={2000} aria-label={t("Link zum Bild", "Picture link")} onChange={(change) => look({ image: change.target.value })} />}</div>}</Setting>
              <Setting title={t("Kleines Bild", "Small picture")} text={t("Oben rechts in der Karte.", "Top right in the card.")} problem={linkProblem(value.card.thumbnail)}>{() => <div className="ct-social-picture">
                <WebsiteSelect aria-label={t("Kleines Bild", "Small picture")} value={["{creator.avatar}", "{server.icon}", ""].includes(value.card.thumbnail) ? value.card.thumbnail : "own"} onChange={(change) => look({ thumbnail: change.target.value === "own" ? "https://" : change.target.value })}><option value="">{t("Keines", "None")}</option>{creator.avatar && <option value="{creator.avatar}">{t("Profilbild des Creators", "Creator’s picture")}</option>}<option value="{server.icon}">{t("Serverbild", "Server icon")}</option><option value="own">{t("Eigenes Bild", "Own picture")}</option></WebsiteSelect>
                {!["{creator.avatar}", "{server.icon}", ""].includes(value.card.thumbnail) && <input className="ct-settings-text" value={value.card.thumbnail} maxLength={2000} aria-label={t("Link zum kleinen Bild", "Small picture link")} onChange={(change) => look({ thumbnail: change.target.value })} />}</div>}</Setting>
              <Setting title={t("Fußzeile", "Footer")}>{(id) => <input className="ct-settings-text" value={value.card.footer} maxLength={500} aria-labelledby={id} onChange={(change) => look({ footer: change.target.value })} />}</Setting>
            </div>}
            <div className="ct-vanity-field"><b>{t("Buttons", "Buttons")}</b><Buttons value={value.card.buttons} standard={state.watch} limit={state.maxButtons} t={t} onChange={(buttons) => look({ buttons })} /></div>
          </Part>
          <Part title={t("Filter und Abstand", "Filters and interval")} text={t("Nur bestimmte Inhalte, nicht zu oft", "Only certain content, not too often")}>
            <Words label={t("Nur melden mit", "Only announce with")} text={t("Mindestens eines dieser Wörter muss in Titel oder Kategorie stehen.", "At least one of these words has to be in the title or category.")} value={value.include} limit={20} t={t} onChange={(include) => set({ include })} />
            <Words label={t("Nie melden mit", "Never announce with")} text={t("Inhalte mit einem dieser Wörter werden übersprungen.", "Content with one of these words is skipped.")} value={value.exclude} limit={20} t={t} onChange={(exclude) => set({ exclude })} />
            <Setting title={t("Mindestabstand", "Minimum interval")} text={t("Zwischen zwei Meldungen desselben Ereignisses.", "Between two messages of the same event.")}>{() => <WebsiteSelect aria-label={t("Mindestabstand", "Minimum interval")} value={value.cooldown} onChange={(change) => set({ cooldown: Number(change.target.value) })}>{pauses.map(([minutes, label]) => <option key={minutes} value={minutes}>{label}</option>)}</WebsiteSelect>}</Setting>
            <Setting title={t("Automatisch löschen", "Delete automatically")} text={t("Nach so vielen Sekunden, höchstens 86400. 0 behält die Nachricht.", "After this many seconds, up to 86400. 0 keeps the message.")}>{(id) => <input className="ct-settings-short" inputMode="numeric" value={value.card.autodel} aria-labelledby={id} onChange={(change) => look({ autodel: Math.min(86400, Number(change.target.value.replace(/\D/g, "").slice(0, 6))) })} />}</Setting>
          </Part>
          <Part title={t("Kanal je Ereignis", "Channel per event")} text={t("Zum Beispiel Livestreams in einen eigenen Kanal", "For example live streams in their own channel")}>
            {keys.map((key) => <Setting key={key} title={eventWords(key, creator.platform, t).name}>{() => <ChannelPicker guildId={guildId} value={value.events[key]?.channel || ""} onChange={(next) => setEvent(key, { channel: next || null })} placeholder={t("Wie oben", "Same as above")} channelTypes={["0", "5"]} />}</Setting>)}
          </Part>
        </div>
      </div>
      <div className="ct-event-side">
        <DiscordPreview value={{ ...value.card, title: event.title, message: event.message, ping: false, banner: { mode: "none", url: "" } }} defaults={standard} values={values} member="" banner={null} buttons={links}
          pictures={{ "{media.image}": shown === "offline" ? "" : PICTURE, "{creator.avatar}": creator.avatar || "", "{server.icon}": "/icon-192.png" }} note={t(`Beispiel: ${eventWords(shown, creator.platform, t).name}`, `Example: ${eventWords(shown, creator.platform, t).name}`)} t={t} />
        <button type="button" className="ct-hero-button is-quiet" disabled={Boolean(busy)} onClick={() => void act("test", () => api.testNotify(guildId, creator.id, { kind: shown, draft }).then(() => true), t("Testnachricht gesendet.", "Test message sent."))}>{busy === "test" ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}{t("Testnachricht senden", "Send test message")}</button>
        <p className="ct-jail-hint">{t("Der Test zeigt auch ungespeicherte Änderungen und benachrichtigt niemanden.", "The test includes unsaved changes and notifies nobody.")}</p>
      </div>
    </div>

    <div className="ct-social-end">
      <button type="button" className="ct-hp-text-button" disabled={Boolean(busy)} onClick={() => void act("reset", async () => { const done = await onReset(); if (done) setDraft({}); return done; }, t("Zurückgesetzt.", "Reset."))}><RotateCcw size={17} aria-hidden="true" />{t("Auf Standard zurücksetzen", "Reset to default")}</button>
      <button type="button" className="ct-hp-text-button" disabled={Boolean(busy)} onClick={onRemove}><Trash2 size={17} aria-hidden="true" />{t("Creator entfernen", "Remove creator")}</button>
    </div>
    <StickySaveBar id="notify-save-bar" count={dirty} busy={busy === "save"} shake={guard.shake} headerAction={false} onDiscard={() => setDraft({})} onSave={() => void act("save", () => api.updateNotify(guildId, creator.id, draft), t("Gespeichert.", "Saved."))} />
  </div>;
}

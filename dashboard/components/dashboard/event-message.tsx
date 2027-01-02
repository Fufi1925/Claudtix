"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Ban, Check, ChevronDown, ExternalLink, ImagePlus, Loader2, Lock, RotateCcw, Send, SlidersHorizontal, TriangleAlert, Upload } from "lucide-react";
import { MessageColorPicker } from "@/components/dashboard/design-color-picker";
import { markdown } from "@/components/dashboard/compose-message-preview";
import { RolePicker } from "@/components/dashboard/pickers";
import { useModuleSwitch } from "@/components/dashboard/guild-module-status";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { ADVERTISING_BANNER_URL } from "@/lib/advertising-banner";
import { BRAND } from "@/lib/brand";
import { bannerFileProblem, eventProblem, fillTokens, type BannerImage, type BannerMode, type CardSettings, type Copy, type Person } from "@/lib/community-events";
import { cssColor } from "@/lib/message-color";

const CLOUD = "M14 42h52a13 13 0 0 0 2-25.8A19 19 0 0 0 33 9.6 14 14 0 0 0 16.5 20 11.2 11.2 0 0 0 14 42Z";

/** The cloud of the CloudTIX logo as a quiet shape. */
export function CloudShape({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 82 44" aria-hidden="true" focusable="false"><path d={CLOUD} fill="currentColor" /></svg>;
}

export function Face({ person }: { person: Person }) {
  // eslint-disable-next-line @next/next/no-img-element
  return person.avatar ? <img className="ct-event-face" src={person.avatar} alt="" loading="lazy" />
    : <span className="ct-event-face" aria-hidden="true">{(person.name || "?").slice(0, 1).toUpperCase()}</span>;
}

/** Title, one sentence about the module, its switch and what to do next. */
export function EventHero({ name, showName, sentence, actions, bubble, t }: {
  name: string; showName: boolean; sentence: string; actions?: ReactNode; bubble: string | null; t: Copy;
}) {
  const control = useModuleSwitch();
  const id = useId();
  return <section className="ct-hero ct-event-hero" data-no-translate>
    <div className="ct-hero-copy">
      {showName && <h1 id="dashboard-tab-title">{name}</h1>}
      <p>{sentence}</p>
      <div className="ct-hero-actions">
        {control && <div className="ct-event-switch" data-on={control.enabled} aria-busy={control.saving}>
          <span id={id}>{name}</span>
          <b key={String(control.enabled)} aria-live="polite">{control.saving ? t("Speichert …", "Saving…") : control.enabled ? t("An", "On") : t("Aus", "Off")}</b>
          <DashboardToggle checked={control.enabled} disabled={control.saving} onChange={control.toggle} aria-labelledby={id} />
        </div>}
        {actions}
      </div>
    </div>
    <span className="ct-hero-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true">{bubble && <span className="ct-event-bubble" key={bubble}>{bubble}</span>}</span>
  </section>;
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="ct-status-notice" role="status" data-no-translate><TriangleAlert size={18} aria-hidden="true" /><span>{children}</span></p>;
}

export function LoadFailed({ name, onRetry, t }: { name: string; onRetry: () => void; t: Copy }) {
  return <section className="ct-overview-card ct-jail-empty" role="alert" data-no-translate>
    <TriangleAlert size={26} aria-hidden="true" /><h1 id="dashboard-tab-title">{t(`${name} konnte nicht geladen werden`, `${name} could not be loaded`)}</h1>
    <p>{t("Der Bot antwortet gerade nicht. Deine Einstellungen bleiben gespeichert.", "The bot is not responding right now. Your settings stay saved.")}</p>
    <button type="button" className="ct-hero-button" onClick={onRetry}>{t("Erneut versuchen", "Try again")}</button>
  </section>;
}

export function Setting({ title, text, children, problem }: { title: string; text?: string; problem?: string | null; children: (labelId: string) => ReactNode }) {
  const id = useId();
  return <div className="ct-settings-row ct-jail-setting">
    <div><b id={id}>{title}</b>{text && <p>{text}</p>}{problem && <p className="ct-event-problem" role="alert">{problem}</p>}</div>
    {/* Pickers bring no label of their own, inputs take the id themselves. */}
    <div className="ct-settings-control" {...(children.length ? {} : { role: "group", "aria-labelledby": id })}>{children(id)}</div>
  </div>;
}

/** A closed part for what most servers never need. */
export function Part({ title, text, open, children }: { title: string; text: string; open?: boolean; children: ReactNode }) {
  return <details className="ct-social-part" open={open}><summary><span><b>{title}</b><small>{text}</small></span><ChevronDown size={20} aria-hidden="true" /></summary><div>{children}</div></details>;
}

/** Text with its placeholders. A tap inserts one at the cursor. */
export function TokenField({ label, hint, value, fallback, limit, tokens, names, onChange, t }: {
  label: string; hint?: string; value: string | null; fallback: string; limit: number; tokens: readonly string[];
  names: Readonly<Record<string, string>>; onChange: (value: string | null) => void; t: Copy;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const shown = value ?? fallback;
  const change = (next: string) => onChange(next === fallback || !next.trim() ? null : next);
  const [empty, setEmpty] = useState(false);
  const insert = (token: string) => {
    const node = field.current;
    const start = node?.selectionStart ?? shown.length, end = node?.selectionEnd ?? start;
    const next = shown.slice(0, start) + token + shown.slice(end);
    if (next.length > limit) return;
    setEmpty(false); change(next);
    requestAnimationFrame(() => { node?.focus(); node?.setSelectionRange(start + token.length, start + token.length); });
  };
  return <div className="ct-event-field">
    <div className="ct-event-field-head"><label htmlFor={id}>{label}</label>
      {value !== null && <button type="button" onClick={() => { setEmpty(false); onChange(null); }}><RotateCcw size={15} aria-hidden="true" />{t("Standardtext", "Default text")}</button>}</div>
    {hint && <p id={`${id}-hint`}>{hint}</p>}
    <textarea ref={field} id={id} rows={4} maxLength={limit} value={empty ? "" : shown} aria-describedby={hint ? `${id}-hint` : undefined}
      onChange={(event) => { setEmpty(!event.target.value); change(event.target.value); }} onBlur={() => setEmpty(false)} />
    <div className="ct-event-tokens" role="group" aria-label={t("Platzhalter einfügen", "Insert a placeholder")}>
      {tokens.map((token) => <button key={token} type="button" title={token} onMouseDown={(event) => event.preventDefault()} onClick={() => insert(token)}>{names[token] || token}</button>)}
    </div>
  </div>;
}

const size = (file: File) => new Promise<{ width: number; height: number; url: string }>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(reader.error);
  reader.onload = () => {
    const picture = new Image();
    picture.onerror = () => reject(new Error("unreadable"));
    picture.onload = () => resolve({ width: picture.naturalWidth, height: picture.naturalHeight, url: String(reader.result) });
    picture.src = String(reader.result);
  };
  reader.readAsDataURL(file);
});

export function bannerSource(value: CardSettings, image: BannerImage | null, path: string): string | null {
  const { mode, url, upload, remove } = value.banner;
  if (mode === "cloudtix") return ADVERTISING_BANNER_URL;
  if (mode === "none") return null;
  return upload?.data_url || url || (image && !remove ? `/api/bot${path}/banner/${image.digest}` : null);
}

/** Three ways to end the message: the official banner, an own picture or nothing. */
export function BannerChoice({ value, image, path, advertising, ownAllowed = true, disabled = false, onChange, t }: {
  value: CardSettings; image: BannerImage | null; path: string; advertising: boolean; /** An own picture needs Premium of this server. A saved one may stay. */ ownAllowed?: boolean; disabled?: boolean;
  onChange: (banner: CardSettings["banner"]) => void; t: Copy;
}) {
  const name = useId();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const alive = useRef(0);
  useEffect(() => () => { alive.current = -1; }, []);
  const banner = value.banner;
  const locked = !ownAllowed && value.banner.mode !== "custom";
  const own = bannerSource({ ...value, banner: { ...banner, mode: "custom" } }, image, path);
  const pick = (mode: BannerMode) => {
    setProblem(null);
    if (mode === "custom" && !own) { input.current?.click(); return; }
    onChange({ ...banner, mode });
  };
  const choose = async (file?: File) => {
    if (!file) return;
    const refused = bannerFileProblem(file, t);
    if (refused) { setProblem(refused); return; }
    const run = ++alive.current;
    setReading(true); setProblem(null);
    try {
      const found = await size(file);
      if (alive.current !== run) return;
      if (found.width < 300 || found.height < 60) setProblem(t("Das Bild muss mindestens 300 × 60 Pixel groß sein.", "The picture must be at least 300 × 60 pixels."));
      else if (found.width > 8192 || found.height > 8192 || found.width * found.height > 16777216) setProblem(t("Das Bild darf höchstens 16 Megapixel haben.", "The picture can have up to 16 megapixels."));
      else onChange({ mode: "custom", url: "", upload: { data_url: found.url, name: file.name.slice(0, 100) } });
    } catch {
      if (alive.current === run) setProblem(t("Dieses Bild lässt sich nicht lesen. Wähle ein anderes.", "This picture cannot be read. Choose another one."));
    } finally { if (alive.current === run) setReading(false); }
  };
  const label = banner.upload?.name || (banner.url ? t("Bild über einen Link", "Picture from a link") : !banner.remove && image ? image.name : t("Noch kein Bild", "No picture yet"));
  const options: [BannerMode, string, string, ReactNode][] = [
    // eslint-disable-next-line @next/next/no-img-element
    ["cloudtix", t("CloudTIX-Banner", "CloudTIX banner"), t("Standard", "Default"), <img key="a" src={ADVERTISING_BANNER_URL} alt="" />],
    // eslint-disable-next-line @next/next/no-img-element
    ["custom", t("Eigener Banner", "Own banner"), locked ? t("Mit Server-Premium", "With Server Premium") : label, locked ? <Lock key="b" size={22} aria-hidden="true" /> : own ? <img key="b" src={own} alt="" /> : <ImagePlus key="b" size={22} aria-hidden="true" />],
    ["none", t("Kein Banner", "No banner"), t("Nur deine Nachricht", "Only your message"), <Ban key="c" size={22} aria-hidden="true" />],
  ];
  return <fieldset className="ct-event-banner" aria-busy={reading} disabled={disabled}>
    <legend>{t("Banner unter der Nachricht", "Banner below the message")}</legend>
    <div className="ct-event-banner-options">{options.map(([mode, title, text, visual]) => <label key={mode} data-selected={banner.mode === mode} data-locked={mode === "custom" && locked || undefined}>
      <input type="radio" name={name} value={mode} checked={banner.mode === mode} disabled={mode === "custom" && locked} onChange={() => pick(mode)} />
      <span className="ct-event-banner-visual">{visual}</span>
      <span className="ct-event-banner-copy"><b>{title}</b><small>{text}</small></span>
      <Check className="ct-event-banner-check" size={17} aria-hidden="true" />
    </label>)}</div>
    <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden aria-label={t("Eigenen Banner hochladen", "Upload your own banner")}
      onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />
    <div className="ct-event-banner-actions">
      {ownAllowed && <button type="button" onClick={() => input.current?.click()} disabled={reading}>{reading ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Upload size={17} aria-hidden="true" />}{own ? t("Anderes Bild wählen", "Choose another picture") : t("Bild hochladen", "Upload a picture")}</button>}
      {(banner.mode !== "cloudtix" || own) && <button type="button" onClick={() => { setProblem(null); onChange({ mode: "cloudtix", url: "", ...(image ? { remove: true } : {}) }); }}><RotateCcw size={17} aria-hidden="true" />{t("Auf Standard zurücksetzen", "Reset to default")}</button>}
    </div>
    <p>{ownAllowed ? t("PNG, JPEG, GIF oder WebP bis 3 MB. Breite Bilder passen am besten, zum Beispiel 1000 × 200 Pixel.", "PNG, JPEG, GIF or WebP up to 3 MB. Wide pictures work best, such as 1000 × 200 pixels.")
      : t("Ausschalten geht auf jedem Server. Ein eigenes Bild gehört zu Server-Premium.", "Every server can turn it off. An own picture is part of Server Premium.")}</p>
    {!advertising && banner.mode === "cloudtix" && <p>{t("Das Banner ist für diesen Server ausgeschaltet. Deshalb erscheint hier keins.", "The banner is turned off for this server, so none appears here.")}</p>}
    {problem && <p className="ct-event-problem" role="alert">{problem}</p>}
  </fieldset>;
}

const MENTION = /\uE010([^\uE011]*)\uE011/g;
/** Marks a value that Discord shows as a mention. */
export const mention = (name: string) => `\uE010${name}\uE011`;

export function Text({ value }: { value: string }) {
  const html = useMemo(() => markdown(value).replace(MENTION, '<span class="ct-event-mention">@$1</span>'), [value]);
  // markdown() escapes every typed character before it adds its own tags.
  return <div className="ct-event-text" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** The message as Discord draws it, with every unsaved change. */
export function DiscordPreview({ value, defaults, values, pictures, banner, member, note, buttons = [], t }: {
  value: CardSettings; defaults: { title: string; message: string }; values: Readonly<Record<string, string>>; pictures: Readonly<Record<string, string>>;
  banner: string | null; member: string; note: string; buttons?: readonly string[]; t: Copy;
}) {
  const body = fillTokens(value.message ?? defaults.message, values);
  const title = fillTokens(value.title ?? defaults.title, values);
  const picture = (source: string) => pictures[source] ?? source;
  const notified = [...(value.ping && !body.includes(mention(member)) ? [mention(member)] : []), ...(value.ping_role ? [mention(t("Rolle", "role"))] : [])].join(" ");
  // eslint-disable-next-line @next/next/no-img-element
  const image = (source: string, alt: string) => <img key={source} src={source} alt={alt} className="ct-event-picture" />;
  const footer = fillTokens(value.footer, values);
  const links = buttons.length > 0 && <div className="ct-event-links">{buttons.map((label, index) => <span key={index}>{label}<ExternalLink size={14} aria-hidden="true" /></span>)}</div>;
  return <section className="ct-event-preview" aria-label={t("Vorschau der Discord-Nachricht", "Preview of the Discord message")} data-no-translate>
    <header><h2>{t("Vorschau", "Preview")}</h2><p>{note}</p></header>
    <div className="ct-event-discord" data-discord-preview data-theme-fixed="dark">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="ct-event-avatar" src="/icon-192.png" alt="" />
      <div>
        <div className="ct-event-author"><b>{BRAND}</b><span>APP</span><small>{t("heute", "today")}</small></div>
        {notified && <Text value={notified} />}
        {value.embed ? <div className="ct-event-card" style={{ borderLeftColor: value.color === "none" ? "transparent" : cssColor(value.color || "#C7C7CC") }}>
          <div className="ct-event-main"><div>{title && <h3><Text value={title} /></h3>}<Text value={body} /></div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {value.thumbnail && picture(value.thumbnail) && <img src={picture(value.thumbnail)} alt="" className="ct-event-thumbnail" />}</div>
          {value.image && picture(value.image) && image(picture(value.image), "")}
          {banner && image(banner, t("Banner", "Banner"))}
          {footer && <small><Text value={footer} /></small>}{links}
        </div> : <><Text value={body} />{banner && image(banner, t("Banner", "Banner"))}{links}</>}
      </div>
    </div>
  </section>;
}

/** Everything beyond channel, text and banner. Each page adds its own rows. */
export function AdvancedMessage({ guildId, value, defaults, pingProblem, pingText, onChange, children, t }: {
  guildId: string; value: CardSettings; defaults: { title: string }; pingProblem: string | null; pingText: string;
  onChange: (patch: Partial<CardSettings>) => void; children?: ReactNode; t: Copy;
}) {
  const badLink = (link: string) => link && !/^\{(?:user\.avatar|server\.icon)\}$/.test(link) && !/^https?:\/\/[^\s]+\.[^\s]+/.test(link)
    ? t("Nutze einen vollständigen Link mit https://.", "Use a complete link starting with https://.") : null;
  const text = (key: "title" | "footer" | "image" | "thumbnail", max: number, shown: string, placeholder = "") => (id: string) =>
    <input className="ct-settings-text" value={shown} maxLength={max} placeholder={placeholder} aria-labelledby={id} onChange={(event) => onChange({ [key]: event.target.value })} />;
  return <>
    <section className="ct-settings-card ct-jail-settings" data-no-translate>
      <header><h2>{t("Aussehen", "Appearance")}</h2></header>
      <Setting title={t("Als Karte senden", "Send as a card")} text={t("Mit Titel, Farbe und Bildern. Aus sendet nur den Text.", "With title, colour and pictures. Off sends only the text.")}>
        {(id) => <DashboardToggle checked={value.embed} onChange={(event) => onChange({ embed: event.target.checked })} aria-labelledby={id} />}</Setting>
      {value.embed && <div className="ct-event-reveal">
        <Setting title={t("Titel", "Title")} text={t("Leer lassen, um ihn auszublenden.", "Leave empty to hide it.")}>{text("title", 256, value.title ?? defaults.title)}</Setting>
        <Setting title={t("Farbe am Rand", "Edge colour")}>{() => <MessageColorPicker value={value.color || "#C7C7CC"} label={t("Farbe am Rand", "Edge colour")} onChange={(color: string) => onChange({ color })} />}</Setting>
        <Setting title={t("Bild", "Picture")} text={t("Link zu einem Bild, das groß in der Karte steht.", "Link to a picture shown large in the card.")} problem={badLink(value.image)}>{text("image", 2000, value.image, "https://")}</Setting>
        <Setting title={t("Kleines Bild", "Small picture")} text={t("Oben rechts. Ein Link, {user.avatar} oder {server.icon}.", "Top right. A link, {user.avatar} or {server.icon}.")} problem={badLink(value.thumbnail)}>{text("thumbnail", 2000, value.thumbnail, "{user.avatar}")}</Setting>
        <Setting title={t("Fußzeile", "Footer")} text={t("Kleine Zeile am Ende der Karte.", "A small line at the end of the card.")}>{text("footer", 500, value.footer)}</Setting>
      </div>}
    </section>
    <section className="ct-settings-card ct-jail-settings" data-no-translate>
      <header><h2>{t("Benachrichtigen und aufräumen", "Notify and tidy up")}</h2></header>
      <Setting title={t("Mitglied benachrichtigen", "Notify the member")} text={pingText}>
        {(id) => <DashboardToggle checked={value.ping} onChange={(event) => onChange({ ping: event.target.checked })} aria-labelledby={id} />}</Setting>
      <Setting title={t("Rolle erwähnen", "Mention a role")} text={t("Alle mit dieser Rolle bekommen eine Benachrichtigung.", "Everyone with this role gets a notification.")} problem={eventProblem(pingProblem, t)}>
        {() => <RolePicker guildId={guildId} value={value.ping_role || ""} onChange={(next) => onChange({ ping_role: next || null })} placeholder={t("Keine", "None")} />}</Setting>
      <Setting title={t("Automatisch löschen", "Delete automatically")} text={t("Nach so vielen Sekunden, höchstens 86400. 0 behält die Nachricht.", "After this many seconds, up to 86400. 0 keeps the message.")}>
        {(id) => <input className="ct-settings-short" inputMode="numeric" value={value.autodel} aria-labelledby={id} onChange={(event) => onChange({ autodel: Math.min(86400, Number(event.target.value.replace(/\D/g, "").slice(0, 6))) })} />}</Setting>
    </section>
    {children}
  </>;
}

/** Simple and advanced share one place, so the page never grows past what somebody needs. */
export function MessageEditor({ advanced, onAdvanced, simple, detailed, preview, onTest, testing, testBlocked, t }: {
  advanced: boolean; /** Missing while the bot cannot store these settings yet. */ onAdvanced?: (open: boolean) => void; simple: ReactNode; detailed: ReactNode; preview: ReactNode;
  onTest: () => void; testing: boolean; testBlocked: string | null; t: Copy;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest" });
  }, [advanced]);
  const go = (open: boolean) => { moved.current = true; onAdvanced?.(open); };
  return <div className="ct-event-editor">
    <div className="ct-event-pane" key={advanced ? "advanced" : "simple"} data-view={advanced ? "advanced" : "simple"}>
      <div className="ct-event-pane-head" data-no-translate>
        {advanced && <button type="button" className="ct-jail-icon" onClick={() => go(false)} aria-label={t("Zurück zur einfachen Ansicht", "Back to the simple view")}><ArrowLeft size={20} aria-hidden="true" /></button>}
        <h2 ref={heading} tabIndex={-1}>{advanced ? t("Erweiterte Einstellungen", "Advanced settings") : t("Nachricht", "Message")}</h2>
      </div>
      {advanced ? detailed : simple}
      {!advanced && onAdvanced && <button type="button" className="ct-event-more" onClick={() => go(true)} data-no-translate><SlidersHorizontal size={19} aria-hidden="true" />
        <span><b>{t("Erweiterte Einstellungen", "Advanced settings")}</b><small>{t("Titel, Farben, Bilder, Erwähnungen und mehr", "Title, colours, pictures, mentions and more")}</small></span></button>}
    </div>
    <div className="ct-event-side">
      {preview}
      <button type="button" className="ct-hero-button is-quiet" onClick={onTest} disabled={testing || Boolean(testBlocked)} data-no-translate>
        {testing ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}{t("Testnachricht senden", "Send test message")}</button>
      <p className="ct-jail-hint" data-no-translate>{testBlocked || t("Der Test zeigt auch ungespeicherte Änderungen und benachrichtigt niemanden.", "The test includes unsaved changes and notifies nobody.")}</p>
    </div>
  </div>;
}

/** Readable names for the placeholders, in the language of the page. */
export const TOKEN_NAMES = (t: Copy): Record<string, string> => ({
  "{user.mention}": t("Mitglied", "Member"), "{user.name}": t("Name", "Name"), "{user.tag}": t("Benutzername", "Username"), "{user.id}": t("Mitglieds-ID", "Member ID"),
  "{user.created_at}": t("Konto seit", "Account since"), "{user.joined_at}": t("Dabei seit", "Joined on"), "{user.top_role}": t("Höchste Rolle", "Top role"),
  "{user.boosted_at}": t("Boostet seit", "Boosting since"), "{server.name}": t("Server", "Server"), "{server.boost_count}": t("Anzahl Boosts", "Boost count"),
  "{server.boost_level}": t("Boost-Level", "Boost level"), "{server.member_count}": t("Mitgliederzahl", "Member count"), "{server.owner}": t("Inhaber", "Owner"),
  "{inviter.mention}": t("Eingeladen von", "Invited by"), "{inviter.name}": t("Name des Einladenden", "Inviter’s name"), "{inviter.invites}": t("Einladungen netto", "Net invites"),
  "{inviter.total}": t("Einladungen gesamt", "Total invites"), "{invite.code}": t("Einladungscode", "Invite code"), "{invite.channel}": t("Einladungskanal", "Invite channel"),
  "{vanity.trigger}": t("Text im Status", "Status text"), "{vanity.role}": t("Rolle", "Role"), "{vanity.role_name}": t("Name der Rolle", "Role name"), "{vanity.count}": t("Anzahl mit der Rolle", "Members with the role"),
  "{creator.name}": t("Creator", "Creator"), "{creator.url}": t("Link zum Kanal", "Channel link"), "{media.title}": t("Titel", "Title"), "{media.url}": t("Link", "Link"), "{media.category}": t("Kategorie", "Category"),
  "{media.starts_at}": t("Startzeit", "Start time"), "{platform.name}": t("Plattform", "Platform"), "{panel.roles}": t("Liste der Rollen", "List of roles"),
});

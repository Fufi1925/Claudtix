"use client";

import { useId, useState } from "react";
import { Copy as CopyIcon, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Setting } from "@/components/dashboard/event-message";
import { ChannelPicker, RolePicker } from "@/components/dashboard/pickers";
import { moment } from "@/components/dashboard/use-event-module";
import type { Copy } from "@/lib/community-events";
import { eventWords, missingReason, platformOf, type Platform, type PlatformKey, type SocialState } from "@/lib/social";
import { PlatformLogo } from "./platform-logo";

export type NewCreator = { platform: PlatformKey; name: string; channel_id: string; role_id: string | null };

const summary = (platform: Platform, t: Copy) => {
  const open = platform.events.filter((event) => !event.missing).map((event) => eventWords(event.key, platform.key, t).name);
  if (!platform.ready) return missingReason(platform.events[0]?.missing ?? "off", t)!;
  return platform.login ? t("Neue Videos. Der Creator stimmt einmal zu.", "New videos. The creator agrees once.") : open.slice(0, 3).join(", ") + (open.length > 3 ? t(" und mehr", " and more") : "");
};

/** Three answers: where, who and which Discord channel. */
export function AddCreator({ guildId, state, first, busy, t, onAdd, onLink, onCancel }: {
  guildId: string; state: SocialState; first: boolean; busy: boolean; t: Copy; onAdd: (creator: NewCreator) => void; onLink: (channelId: string) => Promise<{ url: string; expires_at: number } | null>; onCancel?: () => void;
}) {
  const id = useId();
  const [key, setKey] = useState<PlatformKey>(() => state.platforms.find((platform) => platform.ready)?.key ?? "youtube");
  const [name, setName] = useState("");
  const [channel, setChannel] = useState(state.creators[0]?.settings.channel_id ?? "");
  const [role, setRole] = useState<string | null>(null);
  const [link, setLink] = useState<{ url: string; expires_at: number } | null>(null);
  const platform = state.platforms.find((entry) => entry.key === key) ?? state.platforms[0];
  const missing = platform.events.filter((event) => event.missing);
  const type = (value: string) => {
    setName(value);
    const found = platformOf(value), target = found && state.platforms.find((entry) => entry.key === found);
    if (target && target.ready && !target.login) setKey(target.key);
  };
  const example = { youtube: "https://www.youtube.com/@name", twitch: "https://www.twitch.tv/name", tiktok: "" }[platform.key];
  return <form className="ct-overview-card ct-social-add" data-no-translate onSubmit={async (event) => {
    event.preventDefault();
    if (platform.login) setLink(await onLink(channel)); else onAdd({ platform: platform.key, name: name.trim(), channel_id: channel, role_id: role });
  }}>
    <h2>{first ? t("Wem möchtest du folgen?", "Who would you like to follow?") : t("Creator hinzufügen", "Add a creator")}</h2>
    <fieldset className="ct-social-platforms" disabled={busy}><legend className="sr-only">{t("Plattform", "Platform")}</legend>
      {state.platforms.map((entry) => <label key={entry.key} data-selected={entry.key === platform.key || undefined} data-off={!entry.ready || undefined}>
        <input type="radio" name={id} value={entry.key} checked={entry.key === platform.key} disabled={!entry.ready} onChange={() => { setKey(entry.key); setLink(null); }} />
        <PlatformLogo platform={entry.key} size={30} /><span><b>{entry.name}</b><small>{summary(entry, t)}</small></span></label>)}
    </fieldset>
    {platform.ready && <div className="ct-social-fields" key={platform.key}>
      {!platform.login && <div className="ct-vanity-field"><label htmlFor={`${id}-name`}>{t("Link oder Name des Kanals", "Channel link or name")}</label>
        <input id={`${id}-name`} className="ct-settings-text" value={name} maxLength={300} placeholder={example} autoComplete="off" spellCheck={false} disabled={busy} onChange={(event) => type(event.target.value)} /></div>}
      {platform.login && <p className="ct-vanity-note">{t("TikTok erlaubt das nur mit Zustimmung. Erstelle einen Link und schicke ihn dem Creator. Nach der Anmeldung bei TikTok erscheint der Creator hier von selbst.", "TikTok only allows this with consent. Create a link and send it to the creator. After signing in at TikTok, the creator appears here automatically.")}</p>}
      <Setting title={t("Discord-Kanal", "Discord channel")} text={t("Hier erscheinen die Meldungen.", "Messages appear here.")}>
        {() => <ChannelPicker guildId={guildId} value={channel} onChange={(next) => { setChannel(next || ""); setLink(null); }} placeholder={t("Kanal wählen", "Choose a channel")} channelTypes={["0", "5"]} disabled={busy} />}</Setting>
      {!platform.login && <Setting title={t("Rolle erwähnen", "Mention a role")} text={t("Freiwillig. Alle mit dieser Rolle werden benachrichtigt.", "Optional. Everyone with this role is notified.")}>
        {() => <RolePicker guildId={guildId} value={role || ""} onChange={(next) => setRole(next || null)} placeholder={t("Niemanden", "Nobody")} disabled={busy} />}</Setting>}
      {missing.length > 0 && <p className="ct-vanity-note">{missing.map((event) => eventWords(event.key, platform.key, t).name).join(", ")}: {missingReason(missing[0].missing, t)}</p>}
      {link && <div className="ct-social-link" role="status"><label htmlFor={`${id}-link`}>{t("Link für den Creator", "Link for the creator")}</label>
        <div><input id={`${id}-link`} className="ct-settings-text" readOnly value={link.url} onFocus={(event) => event.target.select()} />
          <button type="button" className="ct-hero-button is-quiet" onClick={() => void navigator.clipboard.writeText(link.url).then(() => toast.success(t("Link kopiert.", "Link copied.")), () => toast.error(t("Markiere den Link und kopiere ihn selbst.", "Select the link and copy it yourself.")))}><CopyIcon size={18} aria-hidden="true" />{t("Kopieren", "Copy")}</button></div>
        <p>{t(`Gilt einmal und bis ${moment(link.expires_at)}. Ein neuer Link ersetzt diesen.`, `Works once and until ${moment(link.expires_at)}. A new link replaces this one.`)}</p></div>}
      <div className="ct-vanity-actions">
        <button type="submit" className="ct-hero-button" disabled={busy || !channel || !platform.login && name.trim().length < 2}>{busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}{platform.login ? link ? t("Neuen Link erstellen", "Create a new link") : t("Link erstellen", "Create link") : t("Hinzufügen", "Add")}</button>
        {onCancel && <button type="button" className="ct-hero-button is-quiet" onClick={onCancel} disabled={busy}>{link ? t("Fertig", "Done") : t("Abbrechen", "Cancel")}</button>}
      </div>
    </div>}
    {!platform.ready && <p className="ct-vanity-note" role="status">{t("Gerade ist keine Plattform verfügbar.", "No platform is available right now.")}</p>}
  </form>;
}

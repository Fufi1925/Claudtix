"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { Globe, Server } from "lucide-react";
import type { Copy } from "@/lib/community-events";
import { BRAND_LOGO } from "@/lib/brand";
import { namePreview, type NameStyle } from "@/lib/guild-design";

export type Look = Readonly<{ name: string; style: NameStyle | null; avatar: string | null; banner: string | null; bio: string }>;
type View = "profile" | "message" | "members";

export function StyledName({ name, style }: { name: string; style: NameStyle | null }) {
  const drawn = namePreview(style);
  // Colours and filters belong to Discord, so the light dashboard theme leaves them alone.
  return <span className="ct-look-name theme-filter-reset" data-effect={drawn.effect} style={drawn.style} translate="no">{name}</span>;
}

/** The bot as Discord shows it, in three places. It reacts while somebody types. */
export function DesignStage({ look, guildName, globalName, globalAvatar, t }: { look: Look; guildName: string; globalName: string; globalAvatar: string | null; t: Copy }) {
  const [view, setView] = useState<View>("profile");
  const avatar = look.avatar ?? BRAND_LOGO;
  const views: [View, string][] = [["profile", t("Profil", "Profile")], ["message", t("Chat", "Chat")], ["members", t("Mitglieder", "Members")]];
  return <div className="ct-look-stage">
    <div className="ct-vanity-segments" role="group" aria-label={t("Ansicht", "View")}>{views.map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>)}</div>
    <figure className="ct-look-discord" data-view={view} key={view} data-discord-preview data-theme-fixed="dark" aria-label={t("Vorschau in Discord", "Preview in Discord")}>
      {view === "profile" ? <>
        <div className="ct-look-banner" data-empty={!look.banner || undefined}>{look.banner && <img key={look.banner} src={look.banner} alt="" />}</div>
        <span className="ct-look-avatar"><img key={avatar} src={avatar} alt="" /><i aria-hidden="true" /></span>
        <div className="ct-look-body"><h3><StyledName name={look.name} style={look.style} /><em>APP</em></h3><small translate="no">{globalName}</small>
          {look.bio && <p className="ct-look-bio" translate="no">{look.bio}</p>}</div>
      </> : view === "message" ? <div className="ct-look-chat">
        <img src={avatar} alt="" /><div><h3><StyledName name={look.name} style={look.style} /><em>APP</em><time>12:04</time></h3>
          <div className="ct-prefs-card" style={{ borderColor: "#C7C7CC" }}><div><b>{t("Willkommen, Lena!", "Welcome, Lena!")}</b><p>{t("Schön, dass du da bist. Lies kurz die Regeln.", "Good to have you here. Have a quick look at the rules.")}</p></div></div></div></div>
        : <div className="ct-look-members"><small>{t("Bot, 1", "Bot, 1")}</small><p data-self><img src={avatar} alt="" /><StyledName name={look.name} style={look.style} /><em>APP</em></p>
          <small>{t("Online, 2", "Online, 2")}</small><p><b style={{ background: "#8a5a9e" }}>L</b>Lena</p><p><b style={{ background: "#3e6cb0" }}>M</b>Mika</p></div>}
    </figure>
    <ul className="ct-look-scope">
      <li><Server size={18} aria-hidden="true" /><span><b>{guildName || t("Dieser Server", "This server")}</b>{t("Hier gilt dein Design.", "Your design applies here.")}</span></li>
      <li><Globe size={18} aria-hidden="true" /><span><b>{t("Alle anderen Server", "All other servers")}</b>{t(`Dort bleibt es bei ${globalName}.`, `${globalName} stays as it is there.`)}</span>{globalAvatar && <img src={globalAvatar} alt="" />}</li>
    </ul>
  </div>;
}

"use client";

import { useState } from "react";
import Image from "next/image";
import { guildIconUrl } from "@/lib/guild-icon";

export type GuildIdentity = {
  id: string;
  name: string;
  icon: string | null;
  banner?: string | null;
};

export function GuildArt({ guild, cover = "sh-cover", glow = "sh-glow", avatar = "ct-server-avatar" }: {
  guild: GuildIdentity;
  cover?: string;
  glow?: string;
  avatar?: string;
}) {
  const [brokenIcon, setBrokenIcon] = useState("");
  const [brokenBanner, setBrokenBanner] = useState("");
  const banner = guild.banner && /^(?:a_)?[a-f0-9]{32}$/i.test(guild.banner)
    ? `https://cdn.discordapp.com/banners/${guild.id}/${guild.banner}.webp?size=1024`
    : "";
  const src = guildIconUrl(guild);
  return (
    <>
      {banner && banner !== brokenBanner && (
        <Image className={cover} src={banner} alt="" width={1024} height={576}
          unoptimized onError={() => setBrokenBanner(banner)} />
      )}
      {/* Without a banner the icon lends the card its colours. */}
      {!(banner && banner !== brokenBanner) && src && src !== brokenIcon && (
        <Image className={glow} src={src} alt="" width={64} height={64} unoptimized />
      )}
      <span className={avatar} aria-hidden="true">
        {src && src !== brokenIcon ? (
          <Image src={src} alt="" width={64} height={64} unoptimized onError={() => setBrokenIcon(src)} />
        ) : (
          <b aria-hidden="true">{Array.from(guild.name.trim())[0]?.toUpperCase() || "#"}</b>
        )}
      </span>
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Star, Ticket } from "lucide-react";
import { api } from "@/lib/api";
import { guildIconUrl } from "@/lib/guild-icon";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { websiteLocale } from "@/lib/i18n/locale";
import type { GuildEntry } from "./guild-grid";

const DAYS = 14, WIDTH = 300, HEIGHT = 72;

/** Days without a measurement stay gaps instead of dropping to zero. */
export function memberCurve(members: Array<number | null>) {
  const measured = members.flatMap((value, index) => typeof value === "number" ? [{ index, value }] : []);
  if (measured.length < 2) return null;
  const values = measured.map((item) => item.value);
  const low = Math.min(...values), span = Math.max(...values) - low;
  const at = ({ index, value }: { index: number; value: number }) => ({
    x: Math.round((index / (members.length - 1)) * WIDTH * 10) / 10,
    y: Math.round((span ? HEIGHT - ((value - low) / span) * HEIGHT : HEIGHT / 2) * 10) / 10,
  });
  const path = measured.map((item, i) => {
    const point = at(item);
    return `${i && measured[i - 1].index === item.index - 1 ? "L" : "M"}${point.x} ${point.y}`;
  }).join("");
  const last = measured[measured.length - 1];
  return { path, end: at(last), change: last.value - measured[0].value, days: last.index - measured[0].index };
}

export function FavoriteServer({ guild, chosen, onToggle }: {
  guild: GuildEntry;
  chosen: boolean;
  onToggle: () => void;
}) {
  const de = useLanguage().language === "de";
  const [members, setMembers] = useState<Array<number | null>>([]);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    let active = true;
    // The curve is an extra. Without it the card stays complete.
    api.getGuildHistory(guild.id, DAYS)
      .then((data) => { if (active && Array.isArray(data?.members)) setMembers(data.members); })
      .catch(() => {});
    return () => { active = false; };
  }, [guild.id]);
  const curve = memberCurve(members);
  const icon = broken ? null : guildIconUrl(guild);
  const root = `/dashboard/guild/${guild.id}`;
  const change = curve && `${curve.change > 0 ? "+" : ""}${curve.change.toLocaleString(websiteLocale())} ${
    de ? `in ${curve.days} ${curve.days === 1 ? "Tag" : "Tagen"}` : `in ${curve.days} ${curve.days === 1 ? "day" : "days"}`}`;
  return (
    <section className="sh-favorite" data-theme-fixed aria-labelledby="sh-favorite-name">
      {icon && <Image className="sh-glow" src={icon} alt="" width={64} height={64} unoptimized />}
      <button type="button" className="sh-badge" aria-pressed={chosen} onClick={onToggle}
        title={chosen ? (de ? "Auswahl aufheben" : "Clear selection") : (de ? "Als Lieblingsserver festlegen" : "Set as favourite server")}>
        <Star size={15} aria-hidden="true" />
        {chosen ? (de ? "Lieblingsserver" : "Favourite server") : (de ? "Größter Server" : "Largest server")}
      </button>
      {curve && (
        <svg className="sh-curve" viewBox={`-4 -6 ${WIDTH + 12} ${HEIGHT + 12}`} role="img"
          aria-label={de ? `Mitgliederverlauf: ${change}` : `Member history: ${change}`}>
          <path d={curve.path} pathLength={1} />
          <circle cx={curve.end.x} cy={curve.end.y} r="4.5" />
        </svg>
      )}
      {!curve && <span className="sh-curve" />}
      <div className="sh-favorite-main">
        {icon
          ? <Image src={icon} alt="" width={76} height={76} unoptimized onError={() => setBroken(true)} />
          : <b aria-hidden="true">{Array.from(guild.name)[0]?.toUpperCase()}</b>}
        <div>
          <h2 id="sh-favorite-name" dir="auto">{guild.name}</h2>
          <p>
            {guild.memberCount !== null && `${guild.memberCount.toLocaleString(websiteLocale())} ${de ? "Mitglieder" : "members"}`}
            {guild.memberCount !== null && change && " · "}{change}
          </p>
        </div>
      </div>
      <div className="sh-links">
        <Link href={root} prefetch={false}>{de ? "Öffnen" : "Open"}<ArrowRight size={18} aria-hidden="true" /></Link>
        {/* Granted access may be limited to single modules. */}
        {!guild.delegated && <>
          <Link href={`${root}/tickets`} prefetch={false}><Ticket size={18} aria-hidden="true" />Tickets</Link>
          <Link href={`${root}/automod`} prefetch={false}><ShieldCheck size={18} aria-hidden="true" />AutoMod</Link>
        </>}
      </div>
    </section>
  );
}

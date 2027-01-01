"use client";
/* eslint-disable @next/next/no-img-element -- Discord serves the avatar in the requested size */

import { Suspense, use, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Globe } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { localizedPublicPath } from "@/lib/public-seo";
import { publicTeamCopy } from "@/lib/public-team-copy";
import type { TeamMember, TeamProfiles } from "@/lib/public-team";
import base from "./base.module.css";
import styles from "./team.module.css";

/** Discord offers fixed sizes; the bot hands out the small one. */
export function avatarAt(url: string, size: 128 | 256 | 512): string {
  try {
    const address = new URL(url);
    address.searchParams.set("size", String(size));
    return address.href;
  } catch {
    return url;
  }
}
function initials(name: string) {
  return name.split(/[\s_-]+/).filter(Boolean).slice(0, 2).map((part) => [...part][0]?.toUpperCase()).join("");
}

type Live = { member: TeamMember; profiles: Promise<TeamProfiles> };

function LiveName({ member, profiles }: Live) {
  return use(profiles)[member.id]?.name || member.name;
}
/** The configured name stands in until Discord's current one arrives. */
export function PersonName(props: Live) {
  return <Suspense fallback={props.member.name}><LiveName {...props} /></Suspense>;
}

function LivePortrait({ member, profiles }: Live) {
  const profile = use(profiles)[member.id];
  const [broken, setBroken] = useState(false);
  const name = profile?.name || member.name;
  return profile?.avatar && !broken
    ? <img className={styles.portrait} src={avatarAt(profile.avatar, 256)}
        srcSet={`${avatarAt(profile.avatar, 256)} 256w, ${avatarAt(profile.avatar, 512)} 512w`}
        sizes="(min-width: 900px) 208px, 88px" alt="" width={256} height={256} onError={() => setBroken(true)} />
    : <span className={styles.portrait} data-initials aria-hidden="true">{initials(name)}</span>;
}
export function Portrait(props: Live) {
  return (
    <Suspense fallback={<span className={`${styles.portrait} ${base.skeleton}`} aria-hidden="true" />}>
      <LivePortrait {...props} />
    </Suspense>
  );
}

function LiveActivity({ id, activity }: { id: string; activity: Promise<Record<string, number>> }) {
  const actions = use(activity)[id];
  const de = useLanguage().language === "de";
  const locale = useWebsiteLocale();
  if (typeof actions !== "number") return null;
  return (
    <>
      <strong>{actions.toLocaleString(locale)}</strong>{" "}
      {de
        ? actions === 1 ? "Dashboard-Aktion in 30 Tagen" : "Dashboard-Aktionen in 30 Tagen"
        : actions === 1 ? "dashboard action in 30 days" : "dashboard actions in 30 days"}
    </>
  );
}
/** Recorded by the bot. Without an answer the line stays empty. */
export function Activity(props: { id: string; activity: Promise<Record<string, number>> }) {
  return <p className={styles.activity}><Suspense fallback={null}><LiveActivity {...props} /></Suspense></p>;
}

export function PersonText({ member }: { member: TeamMember }) {
  const { language } = useLanguage();
  return member.description ? <p className={styles.about}>{publicTeamCopy(member.description, language)}</p> : null;
}
export function PersonRole({ member }: { member: TeamMember }) {
  return <>{publicTeamCopy(member.role, useLanguage().language)}</>;
}

export function PersonLinks({ member, profile = false }: { member: TeamMember; profile?: boolean }) {
  const { language } = useLanguage();
  const de = language === "de";
  return (
    <div className={styles.links}>
      <a className={base.button} href={`https://discord.com/users/${member.id}`} target="_blank" rel="noopener noreferrer"
        title={de ? `Discord-ID ${member.id}` : `Discord ID ${member.id}`}>
        {de ? "Discord-Profil" : "Discord profile"}<ArrowUpRight size={18} data-move="up" aria-hidden="true" />
        <span className={base.visuallyHidden}>{de ? ` von ${member.name}` : ` of ${member.name}`}</span>
      </a>
      {member.website && (
        <a className={base.button} href={member.website} target="_blank" rel="noopener noreferrer">
          <Globe size={18} aria-hidden="true" />Website
          <span className={base.visuallyHidden}>{de ? ` von ${member.name}` : ` of ${member.name}`}</span>
        </a>
      )}
      {profile && (
        <Link className={`${base.button} ${base.plain}`} href={localizedPublicPath(`/team/${member.id}`, language)}>
          {de ? "Zur Profilseite" : "Profile page"}
          <span className={base.visuallyHidden}>{de ? ` von ${member.name}` : ` of ${member.name}`}</span>
        </Link>
      )}
    </div>
  );
}

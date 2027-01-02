"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { DiscordEmoji } from "@/components/dashboard/discord-emoji";
import { Text, mention } from "@/components/dashboard/event-message";
import type { GuildRole } from "@/components/dashboard/setup-steps";
import { BRAND } from "@/lib/brand";
import { fillTokens, type Copy } from "@/lib/community-events";
import { cssColor } from "@/lib/message-color";
import type { PanelDraft, PanelRole, PanelState } from "@/lib/role-panels";

const SAMPLE = "Mika";
/** Discord's four button colours. */
export const STYLES = ["#5865f2", "#4e5058", "#248046", "#da373c"] as const;

/** The message as Discord draws it. It can be tried: a pick changes the sample member below. */
export function PanelPreview({ draft, state, roles, t }: { draft: PanelDraft; state: PanelState; roles: ReadonlyMap<string, GuildRole>; t: Copy }) {
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [open, setOpen] = useState(false);
  const { card, kind } = draft, standard = state.defaults[kind];
  const name = (role: PanelRole) => role.label || roles.get(role.role_id)?.name || t("Rolle", "Role");
  const held = draft.roles.filter((role) => picked.includes(role.role_id));
  const full = draft.mode === "multi" && draft.max_roles > 0 && held.length >= draft.max_roles;
  const pick = (id: string) => setPicked((old) => old.includes(id) ? draft.removable ? old.filter((item) => item !== id) : old : draft.mode === "single" ? [id] : full ? old : [...old, id]);
  const listing = draft.roles.map((role) => `${role.emoji} ${mention(roles.get(role.role_id)?.name ?? t("Rolle", "Role"))}${role.description ? ` · ${role.description}` : ""}`.trim()).join("\n");
  const values = { "{panel.roles}": listing || t("Deine Rollen erscheinen hier.", "Your roles appear here."), "{server.name}": state.server, "{server.member_count}": "428" };
  const body = fillTokens(card.message ?? standard.message, values), title = fillTokens(card.title ?? standard.title, values), footer = fillTokens(card.footer, values);
  const picture = (source: string) => source === "{server.icon}" ? "/icon-192.png" : /^https?:\/\/\S+\.\S+/.test(source) ? source : "";

  const controls = draft.roles.length > 0 && (kind === "button"
    ? <div className="ct-rp-buttons">{draft.roles.map((role) => <button key={role.role_id} type="button" aria-pressed={picked.includes(role.role_id)} style={{ background: STYLES[role.style - 1] }} onClick={() => pick(role.role_id)}>
      {role.emoji && <DiscordEmoji value={role.emoji} className="h-5 w-5" />}{name(role)}</button>)}</div>
    : kind === "menu" ? <div className="ct-rp-menu"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{t("Rolle auswählen", "Choose a role")}<ChevronDown size={18} aria-hidden="true" /></button>
      {open && <ul>{draft.roles.map((role) => <li key={role.role_id}><button type="button" aria-pressed={picked.includes(role.role_id)} onClick={() => pick(role.role_id)}>{role.emoji && <DiscordEmoji value={role.emoji} className="h-5 w-5" />}
        <span>{name(role)}{role.description && <small>{role.description}</small>}</span>{picked.includes(role.role_id) && <Check size={17} aria-hidden="true" />}</button></li>)}</ul>}</div>
      : <div className="ct-rp-reactions">{draft.roles.map((role) => role.emoji && <button key={role.role_id} type="button" aria-pressed={picked.includes(role.role_id)} aria-label={`${name(role)}: ${picked.includes(role.role_id) ? 2 : 1}`} onClick={() => pick(role.role_id)}><DiscordEmoji value={role.emoji} className="h-5 w-5" /><b>{picked.includes(role.role_id) ? 2 : 1}</b></button>)}</div>);

  return <section className="ct-event-preview ct-rp-preview" aria-label={t("Vorschau der Discord-Nachricht", "Preview of the Discord message")} data-no-translate>
    <header><h2>{t("Vorschau", "Preview")}</h2><p>{draft.roles.length ? t("Probier es aus: Klick auf eine Rolle.", "Try it: click a role.") : t("So sieht deine Nachricht in Discord aus.", "This is how your message looks in Discord.")}</p></header>
    <div className="ct-event-discord" data-discord-preview data-theme-fixed="dark">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="ct-event-avatar" src="/icon-192.png" alt="" />
      <div>
        <div className="ct-event-author"><b>{draft.own ? BRAND : t("Dein Team", "Your team")}</b>{draft.own && <span>APP</span>}<small>{t("heute", "today")}</small></div>
        {!draft.own ? <p className="ct-rp-foreign">{t("Deine vorhandene Nachricht bleibt, wie sie ist.", "Your existing message stays as it is.")}</p>
          : card.embed ? <div className="ct-event-card" style={{ borderLeftColor: card.color === "none" ? "transparent" : cssColor(card.color || "#C7C7CC") }}>
            <div className="ct-event-main"><div>{title && <h3><Text value={title} /></h3>}<Text value={body} /></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {picture(card.thumbnail) && <img src={picture(card.thumbnail)} alt="" className="ct-event-thumbnail" />}</div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {picture(card.image) && <img src={picture(card.image)} alt="" className="ct-event-picture" />}
            {footer && <small><Text value={footer} /></small>}{kind !== "reaction" && controls}
          </div> : <><Text value={body} />{kind !== "reaction" && controls}</>}
        {kind === "reaction" && controls}
      </div>
    </div>
    {draft.roles.length > 0 && <p className="ct-rp-member" role="status"><b>{SAMPLE}</b>{held.length ? held.map((role) => <span key={role.role_id} className="ct-vanity-pill"><i style={{ background: roles.get(role.role_id)?.colour || "#99aab5" }} aria-hidden="true" />{roles.get(role.role_id)?.name ?? name(role)}</span>)
      : <em>{t("hat noch keine Rolle", "has no role yet")}</em>}</p>}
  </section>;
}

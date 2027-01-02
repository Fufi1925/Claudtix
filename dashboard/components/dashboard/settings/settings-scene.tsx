"use client";

import { useEffect, useState } from "react";
import { Hash, Mail, ScrollText } from "lucide-react";
import { CloudShape } from "@/components/dashboard/event-message";
import type { Copy } from "@/lib/community-events";
import type { Behaviour, SettingsStep } from "@/lib/guild-behaviour";

const GREY = "#C7C7CC";

function Bot() { return <span className="ct-prefs-face" data-bot aria-hidden="true"><CloudShape /></span>; }
function Person({ name, tone }: { name: string; tone: string }) { return <span className="ct-prefs-face" style={{ background: tone }} aria-hidden="true">{name[0]}</span>; }

/**
 * What the settings do, as a short talk in Discord. Every line uses the values
 * from the page, so a change shows its effect before it is saved.
 */
export function SettingsScene({ value, topic, t }: { value: Behaviour; topic: SettingsStep; t: Copy }) {
  const accent = value.embed_color ? `#${value.embed_color}` : GREY, prefix = value.prefix || ">";
  // The command message disappears a moment later, as in Discord.
  const [gone, setGone] = useState(false);
  useEffect(() => {
    setGone(false);
    if (!value.delete_command_messages) return;
    const timer = setTimeout(() => setGone(true), 900);
    return () => clearTimeout(timer);
  }, [value.delete_command_messages, topic]);
  const foot = (name: string) => value.show_command_footer && !value.compact_embeds && <small key="foot">{t(`Angefragt von ${name}`, `Requested by ${name}`)}</small>;
  const card = (title: string, text: string, name: string) => <div className="ct-prefs-card" style={{ borderColor: accent }}>
    <div><b>{title}</b><p>{text}</p></div>{!value.compact_embeds && <i aria-hidden="true"><CloudShape /></i>}{foot(name)}</div>;

  return <figure className="ct-prefs-scene" data-discord-preview data-theme-fixed="dark" aria-label={t("Vorschau in Discord", "Preview in Discord")}>
    <figcaption><Hash size={18} aria-hidden="true" />{topic === "moderation" ? t("team", "staff") : t("allgemein", "general")}</figcaption>
    <ol key={topic}>
      {topic === "moderation" ? <>
        <li><Person name="Mika" tone="#3e6cb0" /><div><b>Mika</b><p>{prefix}ban @Lena{value.require_reason_moderation ? t(" Werbung", " advertising") : ""}</p></div></li>
        <li><Bot /><div><b>CloudTIX <em>APP</em></b>{card(t("Lena wurde gebannt", "Lena was banned"), t(`Grund: ${value.require_reason_moderation ? "Werbung" : "Keiner angegeben"}`, `Reason: ${value.require_reason_moderation ? "advertising" : "none given"}`), "Mika")}</div></li>
        {value.dm_mod_actions && <li className="ct-prefs-note"><Mail size={17} aria-hidden="true" /><p>{t("Lena bekommt eine Direktnachricht mit dem Grund.", "Lena receives a direct message with the reason.")}</p></li>}
        {value.mod_log_channel && <li className="ct-prefs-note"><ScrollText size={17} aria-hidden="true" /><p>{t("Der Vorgang steht im Protokollkanal.", "The action is in the log channel.")}</p></li>}
        {value.protect_admin_roles && <li><Person name="Mika" tone="#3e6cb0" /><div><b>Mika</b><p>{prefix}ban @Admin{value.require_reason_moderation ? " Test" : ""}</p><p className="ct-prefs-quiet">{t("CloudTIX: Administratoren sind auf diesem Server geschützt.", "CloudTIX: Administrators are protected on this server.")}</p></div></li>}
      </> : <>
        {value.mention_prefix_response && topic === "commands" && <>
          <li><Person name="Lena" tone="#8a5a9e" /><div><b>Lena</b><p><mark>@CloudTIX</mark></p></div></li>
          <li><Bot /><div><b>CloudTIX <em>APP</em></b><div className="ct-prefs-card" style={{ borderColor: accent }}><p>{t("Mein Präfix hier ist ", "My prefix here is ")}<code key={prefix}>{prefix}</code></p></div></div></li>
        </>}
        <li data-gone={gone || undefined}><Person name="Lena" tone="#8a5a9e" /><div><b>Lena</b><p><code key={prefix} className="is-plain">{prefix}</code>serverinfo</p></div></li>
        <li><Bot /><div><b>CloudTIX <em>APP</em></b>{card(t("Über diesen Server", "About this server"), t("128 Mitglieder, 24 davon online", "128 members, 24 of them online"), "Lena")}</div></li>
      </>}
    </ol>
  </figure>;
}

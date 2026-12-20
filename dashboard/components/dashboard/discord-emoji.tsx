"use client";

import React from "react";
import { emojiArtwork } from "@/lib/bot-emoji-catalog";
import { cn } from "@/lib/utils";

/** Discord's normal custom-emoji form plus the short legacy form some saved
 * dashboard values used. Both render as the real CDN image in previews. */
const CUSTOM_EMOJI = /<(a?):([A-Za-z0-9_]+):(\d{5,22})>|<emoji:(\d{5,22})>/g;

/** Older saved values sometimes lost the animated flag; exact bundled names
 * still identify the same artwork, including its animation. */
export async function upgradeEmojiArtwork(img: HTMLImageElement) {
  const entries = await emojiArtwork().catch(() => []);
  const local = entries.find((entry) => entry.name === img.dataset.emojiName);
  if (img.isConnected && local?.animated && !img.src.endsWith(local.url)) {
    img.dataset.emojiLocal = "true";
    img.src = local.url;
  }
}

/** A missing CDN asset must never expand its name/code into the message. */
export async function recoverEmojiImage(img: HTMLImageElement) {
  if (img.dataset.recovering || img.dataset.emojiFailed) return;
  img.alt = "";
  img.dataset.recovering = "true";
  const entries = await emojiArtwork().catch(() => []);
  const local = entries.find((entry) => entry.name === img.dataset.emojiName);
  delete img.dataset.recovering;
  if (!img.isConnected) return;
  if (local && !img.dataset.emojiLocal) {
    img.dataset.emojiLocal = "true";
    img.src = local.url;
    return;
  }
  if (/\.gif(?:\?|$)/.test(img.src) && !img.dataset.emojiStatic) {
    img.dataset.emojiStatic = "true";
    img.src = img.src.replace(/\.gif(?=\?|$)/, ".png");
    return;
  }
  img.dataset.emojiFailed = "true";
  img.src =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><text x="2" y="26" font-size="26">❔</text></svg>',
    );
}

function EmojiImage({
  id,
  name,
  animated,
  className,
}: {
  id: string;
  name: string;
  animated: boolean;
  className?: string;
}) {
  const ref = React.useRef<HTMLImageElement>(null);
  React.useEffect(() => {
    const image = ref.current;
    if (!image) return;
    if (image.closest('[data-user-dashboard="true"]')) {
      // Only announce a successfully loaded image in dashboard previews.
      image.removeAttribute("aria-label");
      if (image.complete && image.naturalWidth) image.alt = name ? ":" + name + ":" : "Emoji";
    }
    void upgradeEmojiArtwork(image);
  }, [id, name]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={`https://cdn.discordapp.com/emojis/${id}.${animated ? "gif" : "png"}?size=48&quality=lossless`}
      alt=""
      aria-label="Emoji"
      onLoad={event => {
        const image = event.currentTarget;
        if (image.closest('[data-user-dashboard="true"]')) image.alt = name ? ":" + name + ":" : "Emoji";
      }}
      data-emoji-name={name}
      onError={(event) => {
        void recoverEmojiImage(event.currentTarget);
      }}
      draggable={false}
      className={cn(
        "inline-block h-[1.35em] w-[1.35em] object-contain align-[-0.22em]",
        className,
      )}
    />
  );
}

/** Render one emoji value. Unicode stays Unicode; custom syntax becomes art. */
export function DiscordEmoji({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const raw = String(value || "").trim();
  const match =
    /^(?:<(a?):([A-Za-z0-9_]+):(\d{5,22})>|<emoji:(\d{5,22})>)$/.exec(raw);
  if (!match) return <span className={className}>{raw}</span>;
  return (
    <EmojiImage
      id={match[3] || match[4]}
      name={match[2] || "emoji"}
      animated={match[1] === "a" || Boolean(match[4])}
      className={className}
    />
  );
}

/** Render custom emojis inside arbitrary preview text without changing the
 * stored Discord text. This is presentation-only: the API still receives the
 * original `<:name:id>` value Discord expects. */
export function DiscordEmojiText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const value = String(text || "");
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  CUSTOM_EMOJI.lastIndex = 0;
  while ((match = CUSTOM_EMOJI.exec(value)) !== null) {
    if (match.index > cursor) parts.push(value.slice(cursor, match.index));
    parts.push(
      <EmojiImage
        key={`${match.index}-${match[3] || match[4]}`}
        id={match[3] || match[4]}
        name={match[2] || "emoji"}
        animated={match[1] === "a" || Boolean(match[4])}
      />,
    );
    cursor = match.index + match[0].length;
  }
  if (cursor < value.length) parts.push(value.slice(cursor));
  return <span className={className}>{parts.length ? parts : value}</span>;
}

/** HTML replacement for previews that already use a sanitized innerHTML
 * renderer (the Components V2 composer). Call only after HTML escaping. */
export function customEmojiHtml(escaped: string): string {
  return escaped.replace(
    /&lt;(a?):([A-Za-z0-9_]+):(\d{5,22})&gt;|&lt;emoji:(\d{5,22})&gt;/g,
    (_all, animated, name, normalId, legacyId) => {
      const id = normalId || legacyId;
      const ext = animated === "a" || legacyId ? "gif" : "png";
      const safeName = name || "emoji";
      return `<img src="https://cdn.discordapp.com/emojis/${id}.${ext}?size=48&amp;quality=lossless" alt="" data-emoji-name="${safeName}" class="inline-block h-[1.35em] w-[1.35em] object-contain align-[-0.22em]" draggable="false" />`;
    },
  );
}

"use client";

export type CloudyEmojiName =
  | "cloudy_on_duty"
  | "cloudy_break"
  | "cloudy_swap"
  | "cloudy_handover"
  | "cloudy_goal"
  | "cloudy_review"
  | "cloudy_booking";

const animatedEmojis = new Set<CloudyEmojiName>(["cloudy_break", "cloudy_swap", "cloudy_goal"]);

/** Local artwork matches the application emojis uploaded to Discord. The
 * static source is also the fallback when reduced motion is requested. */
export function CloudyEmoji({ name, size = 22, animate = true, label }: {
  name: CloudyEmojiName;
  size?: number;
  animate?: boolean;
  label?: string;
}) {
  const source = `/emojis/cloudtix/cloudy/${name}`;
  return <picture className="inline-flex shrink-0 align-middle" style={{ width: size, height: size }}>
    {animate && animatedEmojis.has(name) && <source media="(prefers-reduced-motion: no-preference)" srcSet={`${source}.gif`} />}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={`${source}.png`} alt={label || ""} width={size} height={size} draggable={false} style={{ width: size, height: size, objectFit: "contain" }} />
  </picture>;
}

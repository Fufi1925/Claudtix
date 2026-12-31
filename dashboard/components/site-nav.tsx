"use client";
import { SUPPORT_INVITE } from "@/lib/legal";

const CLIENT_ID = process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID || "";
export const INVITE_URL = CLIENT_ID
  ? `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`
  : SUPPORT_INVITE;

// The glass preview uses the same bot invitation fallback as the server picker.
export const GLASS_INVITE_URL = process.env.NEXT_PUBLIC_BOT_INVITE_URL ||
  (CLIENT_ID ? INVITE_URL : "https://discord.com/oauth2/authorize?client_id=1530349205372145715&permissions=8&scope=bot%20applications.commands");

/** Navigation is rendered once by RootLayout on every page. */
export function SiteNav() { return null; }

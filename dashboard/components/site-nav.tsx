"use client";
import { SUPPORT_INVITE } from "@/lib/legal";

const CLIENT_ID = process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID || "";
export const INVITE_URL = CLIENT_ID
  ? `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`
  : SUPPORT_INVITE;

/** Navigation is rendered once by RootLayout on every page. */
export function SiteNav() { return null; }

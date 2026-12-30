import { Youtube } from "@/components/ui/youtube-icon";
import {
  Activity, Clock, MessageSquare, Badge, BarChart4, Bell, Bot, Calculator, ClipboardList, Command, Crown,
  Database, FileText, Gauge, Gem, Headphones, KeyRound, LayoutDashboard,
  LifeBuoy, Lock, LogOut, Menu, Moon, Music, Palette, PenLine, Pin, ScrollText,
  Search, Settings, Shield, ShieldAlert, ShieldCheck, Sparkles, Star, Ticket,
  Upload, User, UserCheck, UserCog, Users, ArrowRightLeft,
} from "lucide-react";
import type { WorkspaceNavigationItem } from "@/components/dashboard/workspace-navigation";
/** Keep each group short enough to scan on a phone. */
export function guildWorkspaceNavigation(guildId: string, access: {
  ownerOperations: boolean;
  supportAi?: boolean;
  ai: boolean;
  supportRequests: number;
  customBot?: boolean;
  ownerTransfer?: boolean;
}): WorkspaceNavigationItem[] {
  const root = `/dashboard/guild/${guildId}`;
  return [
    ...(access.ownerTransfer ? [{ name: "Übertragung", href: `${root}/transfer`, icon: ArrowRightLeft, keywords: "inhaber owner zuständigkeit übertragen" }] : []),
    { name: "Übersicht", href: root, icon: LayoutDashboard },
    { name: "Hilfe", href: `${root}/help`, icon: LifeBuoy, notification: access.supportRequests },
    { name: "Server", icon: Settings, items: [
      { name: "Setup", href: `${root}/setup`, icon: Settings, keywords: "language sprache prefix präfix einrichtung" },
      { name: "Einstellungen", href: `${root}/settings`, icon: Settings },
      { name: "Dashboard-Zugriff", href: `${root}/dashboard-access`, icon: KeyRound, keywords: "access rechte berechtigungen" },
      ...(access.customBot ? [{ name: "Custom Bot", href: `${root}/custom-bot`, icon: Bot, keywords: "eigener bot token hosting" }] : []),
      { name: "Bot-Design", href: `${root}/design`, icon: Palette, highlight: true, keywords: "logo banner bio schrift branding" },
      { name: "Premium", href: `${root}/premium`, icon: Crown, highlight: true },
    ] },
    { name: "Statistik & Logs", icon: BarChart4, items: [
      { name: "Server-Statistiken", href: `${root}/server-stats`, icon: BarChart4, keywords: "stats zahlen" },
      { name: "Logs", href: `${root}/logging`, icon: ScrollText, keywords: "protokolle ereignisse" },
      { name: "Bot-Logs", href: `${root}/botlogs`, icon: Bot },
      { name: "Einladungen", href: `${root}/invites`, icon: Search, keywords: "invite links" },
      { name: "Einladungs-Log", href: `${root}/tracking`, icon: BarChart4 },
    ] },
    { name: "Werkzeuge", icon: Gauge, items: [
      { name: "Prüfen & Freigeben", href: `${root}/review`, icon: ShieldCheck, keywords: "berechtigungssimulator auswirkungen änderungspaket freigabe" },
      { name: "Backup", href: `${root}/backup`, icon: Database, highlight: true, keywords: "sichern wiederherstellen" },
      { name: "Speedrun", href: `${root}/speedrun`, icon: Gauge, highlight: true },
      { name: "Server-Werkzeuge", href: `${root}/admin-dashboard`, icon: Settings },
      ...(access.ownerOperations ? [{ name: "Owner-Konsole", href: `${root}/owner-operations`, icon: ShieldCheck }] : []),
    ] },
    { name: "Vorlagen", icon: Upload, items: [
      { name: "Community-Vorlagen", href: `${root}/templates`, icon: Sparkles, keywords: "templates experimentell" },
      { name: "Vorlage hochladen", href: `${root}/template-upload`, icon: Upload, keywords: "template experimentell" },
    ] },
    { name: "Sicherheit", icon: Shield, items: [
      { name: "Verifizierung", href: `${root}/verification`, icon: ShieldCheck, keywords: "verify verifizieren zugang captcha blacklist" },
      { name: "User Pull", href: `${root}/verification/pull`, icon: Users, highlight: true, keywords: "verifizierung verification mitglieder wiederherstellen" },
      { name: "AutoMod", href: `${root}/automod`, icon: ShieldCheck, keywords: "spam filter moderation links" },
      { name: "Anti-Nuke", href: `${root}/antinuke`, icon: Shield, keywords: "schutz raid angriff" },
      { name: "Honeypot", href: `${root}/honeypot`, icon: ShieldAlert, keywords: "falle bots" },
    ] },
    { name: "Moderation", icon: ShieldAlert, items: [
      { name: "Notfall", href: `${root}/emergency`, icon: ShieldAlert, keywords: "lockdown sperren" },
      { name: "Einsprüche", href: `${root}/appeals`, icon: FileText, keywords: "appeal beschwerde moderation" },
      { name: "Jail", href: `${root}/jail`, icon: Lock, keywords: "gefangnis strafe" },
      { name: "Nachtmodus", href: `${root}/nightmode`, icon: Moon, keywords: "nacht zeitplan" },
    ] },
    { name: "Mitglieder", icon: Users, items: [
      { name: "Begrüßung", href: `${root}/welcome`, icon: Bell, keywords: "welcome willkommen beitritt" },
      { name: "Beitritts-DM", href: `${root}/joindm`, icon: User, keywords: "join direktnachricht privat" },
      { name: "Abschied", href: `${root}/leave`, icon: LogOut, keywords: "leave verlassen" },
      { name: "Discord-Nickname", href: `${root}/nickname`, icon: Badge, keywords: "anzeigename spitzname" },
    ] },
    { name: "Rollen", icon: UserCheck, items: [
      { name: "Auto-Rolle", href: `${root}/autorole`, icon: UserCheck, keywords: "automatisch autorole" },
      { name: "Reaktions-Rollen", href: `${root}/reactionroles`, icon: Users, keywords: "reaction roles emoji knopf" },
      { name: "Eigene Rollen", href: `${root}/customroles`, icon: ShieldCheck },
      { name: "Vanity-Rollen", href: `${root}/vanityroles`, icon: Star },
    ] },
    { name: "Community", icon: Star, items: [
      { name: "Level-System", href: `${root}/leveling`, icon: BarChart4, keywords: "xp rangliste leaderboard" },
      { name: "Giveaways", href: `${root}/giveaways`, icon: Star, keywords: "gewinnspiel verlosung" },
      { name: "Counting", href: `${root}/counting`, icon: Calculator, keywords: "zahlen zahlspiel" },
      { name: "Booster", href: `${root}/booster`, icon: Gem },
      { name: "Anonymer Chat", href: `${root}/anonchat`, icon: Lock, keywords: "beta anonym" },
      { name: "Partnerschaften", href: `${root}/partnerships`, icon: Users, keywords: "partnerschaft partner partnership anfragen community" },
    ] },
    { name: "Nachrichten", icon: MessageSquare, items: [
      { name: "Eigene Nachricht", href: `${root}/compose`, icon: PenLine, keywords: "embed senden erstellen" },
      { name: "Sticky-Nachricht", href: `${root}/sticky`, icon: Pin, keywords: "anheften pin" },
      { name: "Auto-Reaktion", href: `${root}/autoreact`, icon: Sparkles },
      { name: "Autoresponder", href: `${root}/autoresponder`, icon: Bot, keywords: "automatisch antworten" },
      { name: "Benachrichtigungen", href: `${root}/notify`, icon: Youtube, keywords: "youtube twitch streams" },
    ] },
    { name: "Befehle & KI", icon: Command, items: [
      { name: "Eigene Befehle", href: `${root}/custom-commands`, icon: Command, keywords: "custom commands benutzerdefiniert" },
      { name: "No Prefix", href: `${root}/noprefix`, icon: UserCheck, keywords: "prefix prafix" },
      { name: "KI-Chat", href: `${root}/ai-chat`, icon: MessageSquare, keywords: "ai chatbot künstliche intelligenz unterhaltung" },
      ...(access.ai ? [{ name: "KI-Assistent", href: `${root}/ai`, icon: Bot, keywords: "ai kunstliche intelligenz" }] : []),
    ] },
    { name: "Team", icon: UserCog, items: [
      { name: "Schichtsystem", href: `${root}/shifts`, icon: Clock, keywords: "shift on off dienst arbeitszeit" },
      { name: "Abmeldung", href: `${root}/absences`, icon: Clock, keywords: "abmeldung abwesenheit absence away urlaub rückkehr" },
      { name: "Aktivitäts-Check", href: `${root}/activity-check`, icon: Activity, keywords: "activity aktiv reagiert team bestätigung" },
      { name: "Teamliste", href: `${root}/teamlist`, icon: Users },
      { name: "To-do", href: `${root}/todo`, icon: ClipboardList, keywords: "aufgaben todo" },
      { name: "Team-Update", href: `${root}/teamupdate`, icon: UserCog, keywords: "beta" },
    ] },
    { name: "Roblox & RP", icon: Badge, items: [
      { name: "RP-Assistent", href: `${root}/rp-assistant`, icon: Clock, keywords: "roblox notruf hamburg rp assistant ki team" },
      { name: "Discord Kontrolle", href: `${root}/discord-control`, icon: Badge, keywords: "discord check roblox prüfung" },
      { name: "Roblox-Nicknames", href: `${root}/nicknames`, icon: Badge, keywords: "roblox name profil zuordnung kostenlos" },
      { name: "Case-Menü · Beta", href: `${root}/case-menu`, icon: FileText, keywords: "case beta kick ban notruf hamburg eh" },
    ] },
    { name: "Support", icon: LifeBuoy, items: [
      { name: "Tickets", href: `${root}/tickets`, icon: Ticket, keywords: "support ticket panel" },
      ...(access.supportAi ? [{ name: "Beta Ticket-KI", href: `${root}/beta-ticket-ki`, icon: Bot, keywords: "ki ai assistent wissen support eskalation" }] : []),
      { name: "Bewerbungen", href: `${root}/applications`, icon: FileText, keywords: "application formular" },
      { name: "Support-Warteraum", href: `${root}/supportqueue`, icon: Headphones, keywords: "support warteraum warteschlange öffnungszeiten wartemusik audio hilfe" },
    ] },
    { name: "Voice & Musik", icon: Headphones, description: "Sprachkanäle & Wiedergabe", items: [
      { name: "Voice Stats", href: `${root}/voice-stats`, icon: BarChart4, keywords: "sprachstatistik sprachzeit vc peak auswertung" },
      { name: "Musik", href: `${root}/music`, icon: Music, keywords: "music songs playlist" },
      { name: "Join to Create", href: `${root}/j2c`, icon: Menu, keywords: "temp voice sprachkanal erstellen" },
      { name: "Sprach-Rolle", href: `${root}/invcrole`, icon: Users, keywords: "voice sprache" },
    ] },
  ];
}

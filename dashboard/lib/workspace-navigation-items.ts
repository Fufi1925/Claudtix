import { Youtube } from "@/components/ui/youtube-icon";
import {
  Activity, Clock, MessageSquare, Badge, BarChart4, Bell, Bot, Calculator, ClipboardList, Command, Crown,
  Database, FileText, Gauge, Gem, Headphones, KeyRound, LayoutDashboard,
  LifeBuoy, Lock, LogOut, Menu, Moon, Music, Palette, PenLine, Pin, ScrollText,
  Search, Settings, Shield, ShieldAlert, ShieldCheck, Sparkles, Star, Ticket,
  Upload, User, UserCheck, UserCog, Users, ArrowRightLeft,
} from "lucide-react";
import type { WorkspaceNavigationItem } from "@/components/dashboard/workspace-navigation";
/** Seven stable areas; subheadings organize long lists without extra accordions. */
export function guildWorkspaceNavigation(guildId: string, access: {
  ownerOperations: boolean;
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
    { name: "Server", icon: Settings, description: "Einrichtung, Design & Auswertung", items: [
      { section: "Einrichtung", name: "Setup", href: `${root}/setup`, icon: Settings, keywords: "language sprache prefix präfix einrichtung" },
      { section: "Einrichtung", name: "Einstellungen", href: `${root}/settings`, icon: Settings },
      { section: "Einrichtung", name: "Dashboard-Zugriff", href: `${root}/dashboard-access`, icon: KeyRound, keywords: "access rechte berechtigungen" },
      ...(access.customBot ? [{ section: "Einrichtung", name: "Custom Bot", href: `${root}/custom-bot`, icon: Bot, keywords: "eigener bot token hosting" }] : []),
      { section: "Design & Premium", name: "Bot-Design", href: `${root}/design`, icon: Palette, highlight: true, keywords: "logo banner bio schrift branding" },
      { section: "Design & Premium", name: "Premium", href: `${root}/premium`, icon: Crown, highlight: true },
      { section: "Auswertung", name: "Server-Statistiken", href: `${root}/server-stats`, icon: BarChart4, keywords: "stats zahlen" },
      { section: "Auswertung", name: "Logs", href: `${root}/logging`, icon: ScrollText, keywords: "protokolle ereignisse" },
      { section: "Auswertung", name: "Bot-Logs", href: `${root}/botlogs`, icon: Bot },
      { section: "Werkzeuge", name: "Prüfen & Freigeben", href: `${root}/review`, icon: ShieldCheck, keywords: "berechtigungssimulator auswirkungen änderungspaket freigabe" },
      { section: "Werkzeuge", name: "Backup", href: `${root}/backup`, icon: Database, highlight: true, keywords: "sichern wiederherstellen" },
      { section: "Werkzeuge", name: "Speedrun", href: `${root}/speedrun`, icon: Gauge, highlight: true },
      { section: "Werkzeuge", name: "Vorlage hochladen", href: `${root}/template-upload`, icon: Upload, keywords: "template experimentell" },
      { section: "Werkzeuge", name: "Community-Vorlagen", href: `${root}/templates`, icon: Sparkles, keywords: "templates experimentell" },
      { section: "Werkzeuge", name: "Server-Werkzeuge", href: `${root}/admin-dashboard`, icon: Settings },
      ...(access.ownerOperations ? [{ section: "Werkzeuge", name: "Owner-Konsole", href: `${root}/owner-operations`, icon: ShieldCheck }] : []),
    ] },
    { name: "Sicherheit", icon: Shield, description: "Schutz & Moderation", items: [
      { section: "Schutz", name: "Verifizierung", href: `${root}/verification`, icon: ShieldCheck, keywords: "verify verifizieren zugang captcha blacklist", children: [
            { name: "Einstellungen", href: `${root}/verification`, icon: ShieldCheck },
            { name: "User Pull", href: `${root}/verification/pull`, icon: Users, highlight: true, keywords: "mitglieder wiederherstellen" },
          ] },
      { section: "Schutz", name: "AutoMod", href: `${root}/automod`, icon: ShieldCheck, keywords: "spam filter moderation links" },
      { section: "Schutz", name: "Anti-Nuke", href: `${root}/antinuke`, icon: Shield, keywords: "schutz raid angriff" },
      { section: "Schutz", name: "Honeypot", href: `${root}/honeypot`, icon: ShieldAlert, keywords: "falle bots" },
      { section: "Moderation", name: "Notfall", href: `${root}/emergency`, icon: ShieldAlert, keywords: "lockdown sperren" },
      { section: "Moderation", name: "Einsprüche", href: `${root}/appeals`, icon: FileText, keywords: "appeal beschwerde moderation" },
      { section: "Moderation", name: "Jail", href: `${root}/jail`, icon: Lock, keywords: "gefangnis strafe" },
      { section: "Moderation", name: "Nachtmodus", href: `${root}/nightmode`, icon: Moon, keywords: "nacht zeitplan" },
    ] },
    { name: "Mitglieder", icon: Users, description: "Rollen, Begrüßung & Community", items: [
      { section: "Ankommen & Abschied", name: "Begrüßung", href: `${root}/welcome`, icon: Bell, keywords: "welcome willkommen beitritt" },
      { section: "Ankommen & Abschied", name: "Beitritts-DM", href: `${root}/joindm`, icon: User, keywords: "join direktnachricht privat" },
      { section: "Ankommen & Abschied", name: "Abschied", href: `${root}/leave`, icon: LogOut, keywords: "leave verlassen" },
      { section: "Rollen & Namen", name: "Auto-Rolle", href: `${root}/autorole`, icon: UserCheck, keywords: "automatisch autorole" },
      { section: "Rollen & Namen", name: "Reaktions-Rollen", href: `${root}/reactionroles`, icon: Users, keywords: "reaction roles emoji knopf" },
      { section: "Rollen & Namen", name: "Eigene Rollen", href: `${root}/customroles`, icon: ShieldCheck },
      { section: "Rollen & Namen", name: "Vanity-Rollen", href: `${root}/vanityroles`, icon: Star },
      { section: "Rollen & Namen", name: "Discord-Nickname", href: `${root}/nickname`, icon: Badge, keywords: "anzeigename spitzname" },
      { section: "Community", name: "Level-System", href: `${root}/leveling`, icon: BarChart4, keywords: "xp rangliste leaderboard" },
      { section: "Community", name: "Giveaways", href: `${root}/giveaways`, icon: Star, keywords: "gewinnspiel verlosung" },
      { section: "Community", name: "Counting", href: `${root}/counting`, icon: Calculator, keywords: "zahlen zahlspiel" },
      { section: "Community", name: "Booster", href: `${root}/booster`, icon: Gem },
      { section: "Community", name: "Anonymer Chat", href: `${root}/anonchat`, icon: Lock, keywords: "beta anonym" },
      { section: "Community", name: "Partnerschaften", href: `${root}/partnerships`, icon: Users, keywords: "partnerschaft partner partnership anfragen community" },
      { section: "Einladungen", name: "Einladungen", href: `${root}/invites`, icon: Search, keywords: "invite links" },
      { section: "Einladungen", name: "Einladungs-Log", href: `${root}/tracking`, icon: BarChart4 },
    ] },
    { name: "Nachrichten", icon: MessageSquare, description: "Automatik, Befehle & KI", items: [
      { section: "Nachrichten", name: "Eigene Nachricht", href: `${root}/compose`, icon: PenLine, keywords: "embed senden erstellen" },
      { section: "Nachrichten", name: "Sticky-Nachricht", href: `${root}/sticky`, icon: Pin, keywords: "anheften pin" },
      { section: "Nachrichten", name: "Auto-Reaktion", href: `${root}/autoreact`, icon: Sparkles },
      { section: "Nachrichten", name: "Autoresponder", href: `${root}/autoresponder`, icon: Bot, keywords: "automatisch antworten" },
      { section: "Nachrichten", name: "Benachrichtigungen", href: `${root}/notify`, icon: Youtube, keywords: "youtube twitch streams" },
      { section: "Befehle", name: "Eigene Befehle", href: `${root}/custom-commands`, icon: Command, keywords: "custom commands benutzerdefiniert" },
      { section: "Befehle", name: "No Prefix", href: `${root}/noprefix`, icon: UserCheck, keywords: "prefix prafix" },
      { section: "Künstliche Intelligenz", name: "KI-Chat", href: `${root}/ai-chat`, icon: MessageSquare, keywords: "ai chatbot künstliche intelligenz unterhaltung" },
      ...(access.ai ? [{ section: "Künstliche Intelligenz", name: "KI-Assistent", href: `${root}/ai`, icon: Bot, keywords: "ai kunstliche intelligenz" }] : []),
    ] },
    { name: "Team", icon: UserCog, description: "Schichten, Abwesenheit & RP", items: [
      { section: "Schichten & Abwesenheit", name: "Schichtsystem", href: `${root}/shifts`, icon: Clock, keywords: "shift on off dienst arbeitszeit" },
      { section: "Schichten & Abwesenheit", name: "Abmeldung", href: `${root}/absences`, icon: Clock, keywords: "abmeldung abwesenheit absence away urlaub rückkehr" },
      { section: "Schichten & Abwesenheit", name: "Aktivitäts-Check", href: `${root}/activity-check`, icon: Activity, keywords: "activity aktiv reagiert team bestätigung" },
      { section: "Organisation", name: "Teamliste", href: `${root}/teamlist`, icon: Users },
      { section: "Organisation", name: "To-do", href: `${root}/todo`, icon: ClipboardList, keywords: "aufgaben todo" },
      { section: "Organisation", name: "Team-Update", href: `${root}/teamupdate`, icon: UserCog, keywords: "beta" },
      { section: "Roblox & RP", name: "RP-Assistent", href: `${root}/rp-assistant`, icon: Clock, keywords: "roblox notruf hamburg rp assistant ki team" },
      { section: "Roblox & RP", name: "Discord Kontrolle", href: `${root}/discord-control`, icon: Badge, keywords: "discord check roblox prüfung" },
      { section: "Roblox & RP", name: "Roblox-Nicknames", href: `${root}/nicknames`, icon: Badge, keywords: "roblox name profil zuordnung kostenlos" },
      { section: "Roblox & RP", name: "Case-Menü · Beta", href: `${root}/case-menu`, icon: FileText, keywords: "case beta kick ban notruf hamburg eh" },
    ] },
    { name: "Support", icon: LifeBuoy, description: "Tickets, Bewerbungen & Warteraum", items: [
      { name: "Tickets", href: `${root}/tickets`, icon: Ticket, keywords: "support ticket panel" },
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

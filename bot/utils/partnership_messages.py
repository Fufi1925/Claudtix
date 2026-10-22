"""Two deliberately posted CloudTIX partner cards, never automatic promotions."""

from __future__ import annotations

import os
from pathlib import Path

import discord
from discord.ui import (
    ActionRow,
    Container,
    LayoutView,
    MediaGallery,
    Separator,
    TextDisplay,
)

from utils.application_emojis import load_collection
from utils.links import (
    PUBLIC_WEBSITE_URL,
    dashboard_url,
    normalize_public_url,
    support_url,
)

USER_IDS = frozenset({1303627964734246944, 1033826242270609449})
BOT_ID = 1530349205372145715
ASSETS = Path(__file__).resolve().parents[1] / "assets/partnership"


def links():
    website = dashboard_url() or PUBLIC_WEBSITE_URL
    support = normalize_public_url(support_url()) or "https://discord.gg/F3TedBAVZT"
    apply = normalize_public_url(os.getenv("PARTNERSHIP_APPLY_URL")) or support
    return {
        "website": website,
        "dashboard": website + "/dashboard",
        "support": support,
        "apply": apply,
        "review": f"https://top.gg/bot/{BOT_ID}#reviews",
        "invite": f"https://discord.com/oauth2/authorize?client_id={BOT_ID}&permissions=8&scope=bot%20applications.commands",
    }


def build_card(kind="introduction", language="en"):
    if kind not in ("benefits", "introduction"):
        raise ValueError("Unknown partnership card")
    language = "de" if language == "de" else "en"
    de = language == "de"
    t = lambda german, english: german if de else english
    icons = load_collection()

    def icon(key):
        return icons["partner_" + key]

    def quoted(rows):
        return "\n".join("> " + icon(key) + " " + copy for key, copy in rows)

    def button(key, german, english, url):
        return discord.ui.Button(
            style=discord.ButtonStyle.link,
            label=t(german, english),
            emoji=icon(key),
            url=url,
        )

    urls = links()
    filename = (
        f"cloudtix-partner-{kind}{'-'+language if kind == 'benefits' else ''}.gif"
    )
    path = ASSETS / (
        f"benefits-{language}.gif" if kind == "benefits" else "introduction.gif"
    )
    box = Container(accent_colour=None)
    box.add_item(
        MediaGallery(
            discord.MediaGalleryItem(
                f"attachment://{filename}",
                description=t(
                    "CloudTIX Partnerschaft – animiertes Wolkenbanner",
                    "CloudTIX partnership — animated cloud banner",
                ),
            )
        )
    )
    box.add_item(Separator())
    if kind == "benefits":
        box.add_item(
            TextDisplay(
                icon("pink")
                + " **"
                + t("Partnerschafts-Vorteile", "Promotion benefits")
                + "**\n"
                + t(
                    "Mit einer **CloudTIX-Partnerschaft** erhaltet ihr exklusive Vorteile und direkte Unterstützung.",
                    "A **CloudTIX partnership** gives you exclusive benefits and direct support.",
                )
            )
        )
        box.add_item(
            TextDisplay(
                icon("yellow")
                + " __"
                + t("Highlights", "Highlights")
                + "__\n"
                + quoted(
                    [
                        (
                            "trophy",
                            t(
                                "**Premium-Zugang** als Gegenleistung für eure Promotion",
                                "**Premium access** in return for your promotion",
                            ),
                        ),
                        (
                            "globe",
                            t(
                                "Sichtbarkeit in unserem Partnerbereich",
                                "Visibility in our partner area",
                            ),
                        ),
                        (
                            "arrow",
                            t(
                                "Gemeinsame Promotions & Veranstaltungen",
                                "Joint promotions & events",
                            ),
                        ),
                        (
                            "sitemap",
                            t(
                                "Präsentation mit eurem Namen und Einladungslink auf unserer Website",
                                "Feature your name and invite on our website",
                            ),
                        ),
                    ]
                )
            )
        )
        box.add_item(
            TextDisplay(
                icon("green")
                + " __"
                + t("Voraussetzungen", "Requirements")
                + "__\n"
                + quoted(
                    [
                        (
                            "link",
                            t("CloudTIX auf eurem Server", "CloudTIX on your server"),
                        ),
                        (
                            "user",
                            t(
                                "Eigener Textkanal für die Promotion (kein Forum)",
                                "A dedicated promotion text channel (not a forum)",
                            ),
                        ),
                        (
                            "announcement",
                            t(
                                "Euer Werbetext und Logo",
                                "Your promotional copy and logo",
                            ),
                        ),
                        (
                            "up",
                            t(
                                "Eine ehrliche Bewertung für CloudTIX auf Top.gg",
                                "An honest CloudTIX review on Top.gg",
                            ),
                        ),
                        (
                            "user",
                            t(
                                "Mindestens **100 Mitglieder** auf eurem Server",
                                "At least **100 members** on your server",
                            ),
                        ),
                        (
                            "calendar",
                            t(
                                "CloudTIX seit mindestens **14 Tagen** auf dem Server",
                                "CloudTIX on your server for at least **14 days**",
                            ),
                        ),
                    ]
                )
            )
        )
        box.add_item(
            ActionRow(
                button(
                    "ticket",
                    "Stelle dich jetzt vor",
                    "Introduce your server",
                    urls["apply"],
                ),
                button(
                    "up",
                    "Jetzt auf Top.gg bewerten",
                    "Review us on Top.gg",
                    urls["review"],
                ),
            )
        )
        box.add_item(Separator())
        box.add_item(
            TextDisplay(
                t(
                    "*Danke für dein Interesse an einer Partnerschaft mit CloudTIX!*",
                    "*Thank you for your interest in partnering with CloudTIX!*",
                )
            )
        )
    else:
        box.add_item(
            TextDisplay(
                icon("announcement")
                + " __**"
                + t("Willkommen bei CloudTIX", "Welcome to CloudTIX")
                + "**__\n"
                + t(
                    "> Wir sind **CloudTIX**, euer __vielseitiger Discord-Management-Bot!__\n> Wir helfen Communities dabei, ihren Server zu organisieren und ihr volles Potenzial zu entfalten.\n> Mit einem engagierten Entwicklerteam arbeiten wir kontinuierlich daran, unsere Funktionen zu verbessern und zu erweitern.",
                    "> We are **CloudTIX**, your __versatile Discord management bot!__\n> We help communities organize their servers and reach their full potential.\n> Our dedicated development team continually improves and expands our features.",
                )
            )
        )
        features = t(
            [
                "Discord-Serververwaltung und Moderation",
                "Anpassbare Willkommens- & Abschiedsnachrichten",
                "Teamorganisation und Schichtsystem",
                "Support-Warteraum und Ticket-System",
                "Eigene Nachrichten, Einbettungen & Vorschläge",
                "Detaillierte Serverstatistiken",
                "Engagiertes Support-Team",
            ],
            [
                "Discord server management and moderation",
                "Customizable welcome & goodbye messages",
                "Team organization and shift management",
                "Support waiting room and ticket system",
                "Custom messages, embeds & suggestions",
                "Detailed server statistics",
                "Dedicated support team",
            ],
        )
        box.add_item(
            TextDisplay(
                icon("code")
                + " **"
                + t("Was ist CloudTIX?", "What is CloudTIX?")
                + "**\n"
                + "\n".join("• " + icon("check") + " " + line for line in features)
            )
        )
        box.add_item(
            TextDisplay(
                icon("trophy")
                + " __**"
                + t("Besondere Funktionen:", "Special features:")
                + "**__\n"
                + quoted(
                    [
                        ("arrow", line)
                        for line in t(
                            [
                                "Echtzeit-Nummerierung im Support-Warteraum",
                                "Prioritätssystem für euren Support",
                                "Automatisierte Teamlisten und Team-Updates",
                                "Eigene Willkommens- und Abschiedsnachrichten",
                                "Server-Aktivitätsstatistiken",
                            ],
                            [
                                "Real-time support queue numbering",
                                "Priority management for your support",
                                "Automated team lists and team updates",
                                "Custom welcome and goodbye messages",
                                "Server activity statistics",
                            ],
                        )
                    ]
                )
            )
        )
        box.add_item(
            TextDisplay(
                icon("important")
                + " __**"
                + t("Warum wir CloudTIX nutzen:", "Why we use CloudTIX:")
                + "**__\n"
                + quoted(
                    [
                        ("trophy", line)
                        for line in t(
                            [
                                "Bessere Nutzererfahrung für alle Mitglieder",
                                "Zeitersparnis für das Moderationsteam",
                                "Professionelles Serverbild",
                                "Automatisierte Willkommens- & Abschiedsnachrichten",
                                "Übersichtliche Support-Abläufe",
                            ],
                            [
                                "A better experience for every member",
                                "Save your moderation team time",
                                "A professional server appearance",
                                "Automated welcome & goodbye messages",
                                "Organized support workflows",
                            ],
                        )
                    ]
                )
            )
        )
        box.add_item(
            TextDisplay(
                icon("info")
                + " __**"
                + t("So könnt ihr CloudTIX ausprobieren:", "How to try CloudTIX:")
                + "**__\n"
                + t(
                    "• Du bist Server-Admin und möchtest CloudTIX auf deinem Server nutzen?\n• Besuche unseren offiziellen Discord-Server, um mehr zu erfahren und den Bot auf deinem Server einzurichten.",
                    "• Are you a server admin looking to use CloudTIX on your server?\n• Visit our official Discord server to learn more and set up the bot for your community.",
                )
            )
        )
        box.add_item(
            ActionRow(
                button("enter", "Bot einladen", "Invite bot", urls["invite"]),
                button("cloud", "Discord beitreten", "Join Discord", urls["support"]),
            )
        )
        box.add_item(
            ActionRow(
                button("link", "Website besuchen", "Visit website", urls["website"]),
                button(
                    "settings", "Zum Dashboard", "Open dashboard", urls["dashboard"]
                ),
            )
        )
        box.add_item(Separator())
    view = LayoutView(timeout=None)
    view.add_item(box)
    # Both copies are deliberately authored, not machine-translated at send time.
    view._university_dm_custom_copy = True
    return view, path, filename

# ╔══════════════════════════════════════════════════════════════════╗
# ║   Verification: settings, texts and the rules                    ║
# ╚══════════════════════════════════════════════════════════════════╝

"""
Everything the verification tab can configure.

The old version stored five columns and hard-coded the rest, so a server
could pick a channel and a role and nothing else. Every word the bot
said during verification was baked into the cog in English, there was no
way to turn the direct messages off, and the dashboard could not see any
of it.

Real bugs this module exists around:

  * **``on_message`` had no DM guard.** It read ``message.guild.id``
    straight away, so every direct message the bot received raised
    AttributeError before the handler could return -- the same shape of
    bug already found in counting and customrole.

  * **The API wrote ``0`` for "not set".** ``verification_channel_id or 0``
    turns an unset channel into the id 0, which is not null and not a
    channel; the read side then handed ``"0"`` back to the dashboard as
    if it were a real snowflake.

  * **A partial save wiped the panel.** The PATCH used COALESCE on every
    column, which is right, but the INSERT branch defaulted the others
    to 0 -- so the first save from the dashboard dropped whatever the
    chat command had set up.

Placeholders are resolved in one place so the preview in the dashboard
and the message in Discord cannot drift apart.
"""

from __future__ import annotations

import json
import re

from typing import Any

from utils import emoji as bot_emoji
from utils.config import normalise_bot_text

import aiosqlite

DB_PATH = "db/verification.db"

# Discord's own limits, checked before we send something it will refuse.
MAX_BUTTON_LABEL = 80
MAX_TEXT = 3800          # a V2 container tops out around 4000
MAX_TITLE = 200

# Verification is deliberately one-click OAuth only. The old CAPTCHA modes
# remain readable during migration but are normalized to OAuth before use.
METHODS = ("oauth",)


def panel_button_emojis() -> dict[str, str]:
    """Current application artwork, with Discord-compatible Unicode fallbacks.

    The retired MENTION icon falls back to '@', which is ordinary text and
    makes Discord reject the whole panel when used as a button emoji.
    """
    return {"verify": bot_emoji.TICK, "members": bot_emoji.ZPEOPLE}


LEGACY_PANEL_TEXT = (
    "Welcome to **{server}**! Verify your Discord account to receive {role} and access the server.\n\n"
    f"### {bot_emoji.INFO} How to verify\n"
    "Select **Verify with Discord**, sign in to Discord and approve the requested OAuth2 access. "
    "Return here once verification is complete.\n\n"
    f"### {bot_emoji.LOCK} Your privacy\n"
    "CloudTIX Bot checks your identity and server memberships against this server's rules. "
    "If this server uses a membership blacklist, your authorized server list is checked again regularly. "
    "Joining a restricted server removes your verification roles; leave it and verify again. "
    "We never ask for your Discord password or access to your messages."
)


def panel_banner_url(guild_id=None) -> str:
    from utils.links import verification_base_url, PUBLIC_WEBSITE_URL
    from utils import guild_locale
    filename = "verify-cloudtix-de-v2.gif" if guild_locale.language(guild_id) == "de" else "verify-cloudtix-v2.gif"
    return f"{verification_base_url() or PUBLIC_WEBSITE_URL}/{filename}"


def blacklist_notice(guild_id=None) -> str:
    from utils.links import verification_base_url, PUBLIC_WEBSITE_URL
    from utils import guild_locale
    if guild_locale.language(guild_id) == "de":
        return (
            f"{bot_emoji.LOCK} **Prüfung der Servermitgliedschaften**\n"
            "Servermitgliedschaften werden regelmäßig geprüft. Wenn du einem gesperrten Server beitrittst, "
            "werden deine Verifizierungsrollen entfernt. Verlasse ihn und verifiziere dich erneut. "
            "Deine widerrufbare Autorisierung wird verschlüsselt gespeichert. "
            f"[Datenschutz]({verification_base_url() or PUBLIC_WEBSITE_URL}/privacy)"
        )
    return (
        f"{bot_emoji.LOCK} **Server membership checks**\n"
        "Server memberships are rechecked. Joining a restricted server removes your roles; "
        "leave it and verify again. Your revocable refresh grant is encrypted. "
        f"[Privacy]({verification_base_url() or PUBLIC_WEBSITE_URL}/privacy)"
    )


DEFAULTS: dict[str, Any] = {
    "enabled": True,
    "verification_channel_id": None,
    "verified_role_id": None,
    "verified_role_ids": [],
    "log_channel_id": None,
    "unverified_role_id": None,
    "verification_method": "oauth",
    "panel_image_url": "",
    "panel_message_id": None,
    "panel_channel_id": None,

    # ── the texts ────────────────────────────────────────────────
    # The defaults are what most servers will never change, so they say
    # what happens rather than just "verify yourself".
    "panel_title": f"{bot_emoji.TICK} Server verification",
    "panel_text": (
        "Please use the button below to verify and access the server."
    ),
    "panel_footer": "Powered by CloudTIX Bot",
    "button_label": "Verify",
    "captcha_label": "Use CAPTCHA instead",
    "success_text": (
        f"{bot_emoji.TADAA} You're verified, {{user}}!\n"
        "You received {role} on **{server}**. You can now access the channels available to your roles."
    ),

    # ── direct messages ──────────────────────────────────────────
    # The CAPTCHA image has to go somewhere private, so that one is not
    # optional -- but whether the bot congratulates people afterwards is.
    "dm_on_success": False,
    "dm_success_text": (
        f"{bot_emoji.TICK} Welcome to **{{server}}**, {{user.name}}!\n\n"
        "Your verification is complete and you received {role}. "
        "Please read the server rules before getting started."
    ),
    # The nag when somebody writes in the verification channel.
    "dm_on_delete": True,

    # ── extra rules, off unless asked for ────────────────────────
    # How many answers the CAPTCHA dropdown offers. Typing a code out is
    # the part people get wrong on a phone; picking from a short list is
    # not, and a wrong guess still costs them an attempt.
    "captcha_choices": 5,
    "security_math": False,
    "security_captcha": False,
    "security_browser": False,
    "security_anti_vpn": False,
    "min_account_age_days": 0,
    "verify_timeout_minutes": 0,
    # Remove the unverified role once they pass, if one is set.
    "remove_unverified_role": True,
    "delete_messages": True,

    # Per-server OAuth membership blacklist. Only guild ids selected by this
    # server's administrators are checked; Discord passwords, email addresses,
    # messages, and unrelated profile data are never requested.
    "server_blacklist_enabled": False,
    "blacklisted_guild_ids": [],
    "blacklist_log_channel_id": None,
    "blacklist_custom_message": False,
    "blacklist_title": "Verification declined",
    "blacklist_text": (
        "You are a member of a server restricted by the team of **{server}**. "
        "Restricted server: **{blocked_server}**. Leave it, then verify again. Contact the server staff if you need help."
    ),

    # Optional manual guild join for future OAuth verifications. Access tokens
    # are never persisted; refresh grants are stored separately and encrypted.
    "user_pull_enabled": False,
    "user_pull_target_guild_id": None,
    "user_pull_role_id": None,
}

# Which keys hold a snowflake. JSON numbers lose the last digits of an
# id, so these travel as strings and are converted here.
ID_KEYS = (
    "verification_channel_id", "verified_role_id", "log_channel_id",
    "unverified_role_id", "panel_message_id", "panel_channel_id",
    "blacklist_log_channel_id", "user_pull_target_guild_id", "user_pull_role_id",
)

TEXT_KEYS = (
    "panel_title", "panel_text", "panel_footer", "button_label",
    "captcha_label", "success_text", "dm_success_text",
    "blacklist_title", "blacklist_text",
)

def defaults(guild_id=None):
    from utils import guild_i18n, guild_locale
    language = guild_locale.language(guild_id)
    return {**DEFAULTS, **{key: guild_i18n.translate(DEFAULTS[key], language) for key in TEXT_KEYS}}


BOOL_KEYS = (
    "enabled", "dm_on_success", "dm_on_delete", "remove_unverified_role",
    "delete_messages", "server_blacklist_enabled", "blacklist_custom_message",
    "user_pull_enabled",
    "security_math", "security_captcha", "security_browser", "security_anti_vpn",
)

INT_KEYS = ("min_account_age_days", "verify_timeout_minutes", "captcha_choices")

PLACEHOLDERS = {
    "{server}": "Name des Servers",
    "{user}": "Erwähnt die Person",
    "{user.name}": "Name ohne Erwähnung",
    "{role}": "Die Rolle, die vergeben wird",
    "{member_count}": "Wie viele Mitglieder der Server hat",
    "{blocked_server}": "Server, der auf der Blacklist gefunden wurde",
}


async def ensure_schema(db: aiosqlite.Connection) -> None:
    """
    Create the table and add whatever columns are missing.

    Written as ALTER-if-absent rather than one CREATE, because the table
    already exists on every running server and CREATE TABLE IF NOT
    EXISTS would silently leave the old five-column shape in place --
    exactly how the custom_roles mismatch happened.
    """
    await db.execute(
        """
        CREATE TABLE IF NOT EXISTS verification_config (
            guild_id INTEGER PRIMARY KEY,
            verification_channel_id INTEGER,
            verified_role_id INTEGER,
            log_channel_id INTEGER,
            verification_method TEXT DEFAULT 'both',
            enabled BOOLEAN DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    await db.execute(
        """
        CREATE TABLE IF NOT EXISTS verification_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            guild_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            verification_method TEXT NOT NULL,
            verified_at TEXT NOT NULL
        )
        """
    )

    await db.execute("CREATE INDEX IF NOT EXISTS verification_logs_user ON verification_logs(user_id,id DESC)")
    async with db.execute("PRAGMA table_info(verification_config)") as cursor:
        info = await cursor.fetchall()
    existing = {row[1] for row in info}

    # An older table declared the channel and role NOT NULL, so saving
    # any other setting before picking them failed with an IntegrityError.
    # SQLite cannot drop a constraint, so the table is rebuilt once.
    required = {
        row[1] for row in info
        if row[1] in ("verification_channel_id", "verified_role_id") and row[3]
    }
    if required:
        columns = ", ".join(existing)
        await db.execute("ALTER TABLE verification_config RENAME TO _vc_old")
        await db.execute(
            """
            CREATE TABLE verification_config (
                guild_id INTEGER PRIMARY KEY,
                verification_channel_id INTEGER,
                verified_role_id INTEGER,
                log_channel_id INTEGER,
                verification_method TEXT DEFAULT 'both',
                enabled BOOLEAN DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        shared = [c for c in existing if c in {
            "guild_id", "verification_channel_id", "verified_role_id",
            "log_channel_id", "verification_method", "enabled", "created_at",
        }]
        await db.execute(
            f"INSERT INTO verification_config ({', '.join(shared)})"
            f" SELECT {', '.join(shared)} FROM _vc_old"
        )
        await db.execute("DROP TABLE _vc_old")
        await db.commit()
        print(
            "[verify_store] verification_config had NOT NULL on its channel "
            f"and role ({columns}); rebuilt so partial saves work."
        )

        async with db.execute("PRAGMA table_info(verification_config)") as cursor:
            existing = {row[1] for row in await cursor.fetchall()}

    wanted = {
        "verified_role_ids": "TEXT DEFAULT '[]'",
        "unverified_role_id": "INTEGER",
        "panel_image_url": "TEXT",
        "panel_message_id": "INTEGER",
        "panel_channel_id": "INTEGER",
        "panel_title": "TEXT",
        "panel_text": "TEXT",
        "panel_footer": "TEXT",
        "button_label": "TEXT",
        "captcha_label": "TEXT",
        "success_text": "TEXT",
        "dm_on_success": "INTEGER DEFAULT 0",
        "dm_success_text": "TEXT",
        "dm_on_delete": "INTEGER DEFAULT 1",
        "captcha_choices": "INTEGER DEFAULT 5",
        "security_math": "INTEGER DEFAULT 0",
        "security_captcha": "INTEGER DEFAULT 0",
        "security_browser": "INTEGER DEFAULT 0",
        "security_anti_vpn": "INTEGER DEFAULT 0",
        "min_account_age_days": "INTEGER DEFAULT 0",
        "verify_timeout_minutes": "INTEGER DEFAULT 0",
        "remove_unverified_role": "INTEGER DEFAULT 1",
        "delete_messages": "INTEGER DEFAULT 1",
        "server_blacklist_enabled": "INTEGER DEFAULT 0",
        "blacklisted_guild_ids": "TEXT DEFAULT '[]'",
        "blacklist_log_channel_id": "INTEGER",
        "blacklist_custom_message": "INTEGER DEFAULT 0",
        "blacklist_title": "TEXT",
        "blacklist_text": "TEXT",
        "user_pull_enabled": "INTEGER DEFAULT 0",
        "user_pull_target_guild_id": "INTEGER",
        "user_pull_role_id": "INTEGER",
    }
    for column, ddl in wanted.items():
        if column in existing:
            continue
        try:
            await db.execute(
                f"ALTER TABLE verification_config ADD COLUMN {column} {ddl}"
            )
        except Exception:
            # Another worker got there first; harmless.
            pass

    await db.commit()


async def get_settings(db: aiosqlite.Connection, guild_id: int) -> dict:
    await ensure_schema(db)
    db.row_factory = aiosqlite.Row
    async with db.execute(
        "SELECT * FROM verification_config WHERE guild_id = ?", (guild_id,)
    ) as cursor:
        row = await cursor.fetchone()

    settings = defaults(guild_id)
    if row is None:
        return settings

    keys = row.keys()
    for key in DEFAULTS:
        if key not in keys:
            continue
        value = row[key]
        if value is None:
            continue
        # 0 means "not set" for an id: the old API wrote it for an unset
        # channel, and reading it back as a real id gave the dashboard a
        # channel that never existed.
        if key in ID_KEYS and not value:
            continue
        if key in TEXT_KEYS and not str(value).strip():
            continue
        settings[key] = value

    return normalise(settings, guild_id)


def normalise(settings: dict, guild_id=None) -> dict:
    """Force every field into the type the rest of the code expects."""
    stock = defaults(guild_id)
    out = {**stock, **(settings or {})}
    # Stored panels outlive source defaults. Normalize before migration and
    # rendering, including older text with a different set of custom emoji IDs.
    for key in TEXT_KEYS:
        if isinstance(out.get(key), str):
            from utils.links import migrate_public_links
            out[key] = migrate_public_links(normalise_bot_text(out[key]))

    for key in ID_KEYS:
        value = out.get(key)
        out[key] = int(value) if str(value or "").isdigit() and int(value) else None

    for key in BOOL_KEYS:
        out[key] = bool(out.get(key))

    raw_roles = out.get("verified_role_ids", [])
    if isinstance(raw_roles, str):
        try:
            raw_roles = json.loads(raw_roles)
        except (TypeError, ValueError):
            raw_roles = []
    role_ids = list(dict.fromkeys(
        str(item) for item in (raw_roles if isinstance(raw_roles, list) else [])
        if str(item).isdigit() and int(str(item))
    ))[:3]
    primary = out.get("verified_role_id")
    if not role_ids and primary:
        role_ids = [str(primary)]
    out["verified_role_ids"] = role_ids
    out["verified_role_id"] = int(role_ids[0]) if role_ids else None

    raw_blocked = out.get("blacklisted_guild_ids", [])
    if isinstance(raw_blocked, str):
        try:
            raw_blocked = json.loads(raw_blocked)
        except (TypeError, ValueError):
            raw_blocked = []
    out["blacklisted_guild_ids"] = list(dict.fromkeys(
        str(item) for item in (raw_blocked if isinstance(raw_blocked, list) else [])
        if str(item).isdigit()
    ))[:250]

    for key in INT_KEYS:
        try:
            out[key] = max(0, int(out.get(key) or 0))
        except (TypeError, ValueError):
            out[key] = 0
    # A week is plenty; beyond that people just think it is broken.
    out["min_account_age_days"] = min(365, out["min_account_age_days"])
    out["verify_timeout_minutes"] = min(10080, out["verify_timeout_minutes"])
    # Two is the fewest that is still a choice; Discord allows 25 options
    # in a select, and beyond about eight it stops being readable.
    out["captcha_choices"] = min(8, max(2, out["captcha_choices"] or 5))

    # Servers that never customised the old stock panel receive the new,
    # cleaner OAuth2 card automatically. Custom-written panels stay untouched.
    if str(out.get("panel_title") or "").strip() in {
        "❗ Server-Verifizierung",
        "Kurz bestätigen, dann bist du drin",
        "Verifizierung erforderlich",
        "Verification Required", f"{bot_emoji.WARNING} Server-Verifizierung",
        f"{bot_emoji.WARNING} Verify your account",
        f"{bot_emoji.TICK} Server verification", f"{bot_emoji.TICK} Server-Verifizierung",
    }:
        out["panel_title"] = stock["panel_title"]

    if str(out.get("panel_text") or "").strip() in {
        LEGACY_PANEL_TEXT,
        LEGACY_PANEL_TEXT.replace("CloudTIX Bot checks", "CloudTIX checks"),
        "Please use the button below to verify and access the server.",
        "Verifiziere dich über den Button unten, um Zugang zum Server zu erhalten.",
        "Welcome to **{server}**! Click **Verify with Discord** to unlock your server roles.\n"
        "Sign in on Discord and approve the verification request.",
    }:
        out["panel_text"] = stock["panel_text"]
    if str(out.get("button_label") or "").strip() in {"Verify with Discord", "Verify"}:
        out["button_label"] = stock["button_label"]
    if str(out.get("panel_footer") or "").strip() in {"Powered by CloudTIX", "Powered by CloudTIX Bot", "Bereitgestellt von CloudTIX", "Bereitgestellt von CloudTIX Bot"}:
        out["panel_footer"] = stock["panel_footer"]

    if str(out.get("blacklist_text") or "").strip() == (
        "You are a member of a server restricted by the team of **{server}**. "
        "Restricted server: **{blocked_server}**. Please contact this server's staff for help."
    ):
        out["blacklist_text"] = stock["blacklist_text"]

    legacy_texts = {
        "panel_text": ("Klicke auf den Button unten, um dich zu verifizieren und Zugang zum Server zu erhalten.\n\n"
            f"### {bot_emoji.INFO} Anleitung\nKlicke auf **Verifizieren**, melde dich bei Discord an und bestätige OAuth2.\n\n"
            f"### {bot_emoji.LOCK} Server-Sicherheit\nDiese Verifizierung hilft dabei, den Server vor Bots und gesperrten Servermitgliedschaften zu schützen."),
        "panel_footer": "Bereitgestellt von CloudTIX",
        "button_label": "Verifizieren",
        "captcha_label": "Stattdessen CAPTCHA",
        "success_text": (f"Alles klar, {{user}} — du bist dabei! {bot_emoji.TADAA}\n"
                         "Alle Kanäle von **{server}** sind jetzt für dich offen."),
        "dm_success_text": "Willkommen auf **{server}**, {user.name}!\n\nDu bist verifiziert und kannst loslegen. Schau am besten zuerst in die Regeln und stell dich kurz vor.",
        "blacklist_title": "Verifizierung abgelehnt",
        "blacklist_text": "Du bist Mitglied eines Servers, den das Team von **{server}** gesperrt hat. Betroffener Server: **{blocked_server}**.",
    }
    for key, old in legacy_texts.items():
        if str(out.get(key) or "").strip() == old:
            out[key] = stock[key]

    # Recognise a saved stock field in either language when the server changes
    # language; do not treat a previously localised default as custom copy.
    from utils.guild_i18n import translate
    for key in TEXT_KEYS:
        presets = {DEFAULTS[key], translate(DEFAULTS[key], "en"), translate(DEFAULTS[key], "de")}
        if out.get(key) in presets:
            out[key] = stock[key]

    # All legacy button/CAPTCHA settings migrate to the single OAuth flow.
    out["verification_method"] = "oauth"

    for key in TEXT_KEYS:
        text = str(out.get(key) or "").strip()
        if not text:
            text = stock[key]
        limit = MAX_BUTTON_LABEL if key.endswith("_label") else (
            MAX_TITLE if key == "panel_title" else MAX_TEXT
        )
        out[key] = text[:limit]

    return out


async def save_settings(
    db: aiosqlite.Connection, guild_id: int, updates: dict
) -> dict:
    """
    Partial update: only the keys that were sent are written.

    The old handler inserted zeros for everything it was not given, so
    the first save from the dashboard erased a setup made over chat.
    """
    current = await get_settings(db, guild_id)
    merged = normalise({
        **current,
        **{k: v for k, v in (updates or {}).items() if k in DEFAULTS},
    }, guild_id)

    columns = list(DEFAULTS)
    placeholders = ", ".join("?" * (len(columns) + 1))
    values = [guild_id]
    for name in columns:
        value = merged[name]
        if name in ("verified_role_ids", "blacklisted_guild_ids"):
            value = json.dumps(value, separators=(",", ":"))
        values.append(int(value) if isinstance(value, bool) else value)

    await db.execute(
        f"INSERT OR REPLACE INTO verification_config "
        f"(guild_id, {', '.join(columns)}) VALUES ({placeholders})",
        values,
    )
    await db.commit()
    return merged


async def clear_panel(db: aiosqlite.Connection, guild_id: int) -> None:
    await save_settings(db, guild_id, {
        "panel_message_id": None, "panel_channel_id": None,
    })


# ══════════════════════════════════════════════════════════════════════
#  Text rendering
# ══════════════════════════════════════════════════════════════════════


def render(text: str, *, server: str = "", user_mention: str = "",
           user_name: str = "", role: str = "", member_count: int = 0,
           blocked_server: str = "") -> str:
    """
    Fill in the placeholders.

    One implementation so the dashboard preview and what Discord shows
    cannot disagree -- two copies of this is how a preview ends up
    lying.
    """
    out = str(text or "")
    for token, value in (
        ("{server}", server),
        ("{user.name}", user_name),
        ("{user}", user_mention or user_name),
        ("{role}", role),
        ("{member_count}", str(member_count)),
        ("{blocked_server}", blocked_server),
    ):
        out = out.replace(token, str(value))
    return out


UNKNOWN_PLACEHOLDER = re.compile(r"\{[a-z_.]+\}")


def unknown_placeholders(text: str) -> list[str]:
    """
    Placeholders that will not be replaced, so the dashboard can warn.

    Typing {username} instead of {user.name} otherwise ships the literal
    braces to Discord, and nobody notices until a member reads it.
    """
    found = UNKNOWN_PLACEHOLDER.findall(str(text or ""))
    return sorted({f for f in found if f not in PLACEHOLDERS})


# ══════════════════════════════════════════════════════════════════════
#  The rules
# ══════════════════════════════════════════════════════════════════════


def captcha_options(code: str, count: int = 5, *, rng=None) -> list[str]:
    """
    The real code plus lookalike decoys, shuffled.

    Typing a six-character code is the part people fail on a phone, so
    the modal is replaced by a short list. The decoys are built by
    swapping characters in the real code rather than drawing fresh
    random strings: a decoy that shares no shape with the answer makes
    the right one obvious at a glance.

    Kept pure and injectable so the tests can pin the shuffle instead of
    hoping.
    """
    import random as _random
    import string as _string

    rng = rng or _random
    code = str(code or "")
    count = max(2, min(8, int(count or 5)))

    if not code:
        return []

    alphabet = _string.ascii_letters + _string.digits
    options = {code}
    # Bounded: with a short code there may not be `count` distinct
    # variations, and an unbounded loop would hang rather than give up.
    for _ in range(count * 40):
        if len(options) >= count:
            break
        candidate = list(code)
        for index in rng.sample(range(len(code)), min(2, len(code))):
            choices = [c for c in alphabet if c != candidate[index]]
            candidate[index] = rng.choice(choices)
        options.add("".join(candidate))

    out = list(options)
    rng.shuffle(out)
    return out


def account_too_young(settings: dict, account_age_days: float) -> bool:
    """Whether this account is below the configured minimum age."""
    minimum = int(settings.get("min_account_age_days") or 0)
    if minimum <= 0:
        return False
    return account_age_days < minimum


def methods_for(settings: dict) -> list[str]:
    """The sole supported verification method."""
    return ["oauth"]


def is_configured(settings: dict) -> bool:
    """Both a channel and a role are needed; one alone does nothing."""
    return bool(
        settings.get("verification_channel_id")
        and settings.get("verified_role_id")
    )


def readiness(settings: dict) -> list[str]:
    """Plain-German reasons the feature will not work as set up."""
    problems: list[str] = []

    if settings.get("enabled") and not settings.get("verification_channel_id"):
        problems.append("Verifizierung ist an, aber es ist kein Kanal gesetzt.")
    if settings.get("enabled") and not settings.get("verified_role_id"):
        problems.append("Verifizierung ist an, aber es ist keine Rolle gesetzt.")

    if settings.get("dm_on_success") and not str(
        settings.get("dm_success_text") or ""
    ).strip():
        problems.append("Die Erfolgs-DM ist an, aber der Text ist leer.")

    if settings.get("server_blacklist_enabled"):
        if not settings.get("blacklisted_guild_ids"):
            problems.append("Server-Blacklist ist an, enthält aber noch keinen Server.")
        if not settings.get("blacklist_log_channel_id") \
                and not settings.get("log_channel_id"):
            problems.append("Server-Blacklist ist an, aber es ist kein Log-Kanal gesetzt.")

    if settings.get("remove_unverified_role") \
            and not settings.get("unverified_role_id"):
        # Not an error, just pointless -- say so rather than silently
        # doing nothing.
        problems.append(
            "„Unverifiziert-Rolle entfernen“ ist an, aber es ist keine gesetzt."
        )

    for key, label in (
        ("panel_title", "Panel-Überschrift"),
        ("panel_text", "Panel-Text"),
        ("button_label", "Knopf-Beschriftung"),
        ("success_text", "Erfolgsmeldung"),
        ("dm_success_text", "Erfolgs-DM"),
    ):
        for bad in unknown_placeholders(settings.get(key, "")):
            problems.append(f"{label}: {bad} gibt es nicht — bleibt so stehen.")

    return problems


async def log_verification(
    db: aiosqlite.Connection, guild_id: int, user_id: int, method: str,
    when: str,
) -> None:
    await ensure_schema(db)
    await db.execute(
        "INSERT INTO verification_logs"
        " (guild_id, user_id, verification_method, verified_at)"
        " VALUES (?, ?, ?, ?)",
        (guild_id, user_id, method, when),
    )
    await db.commit()


async def recent_logs(
    db: aiosqlite.Connection, guild_id: int, limit: int = 25
) -> list[dict]:
    await ensure_schema(db)
    db.row_factory = aiosqlite.Row
    async with db.execute(
        "SELECT user_id, verification_method, verified_at"
        " FROM verification_logs WHERE guild_id = ?"
        " ORDER BY id DESC LIMIT ?",
        (guild_id, max(1, min(limit, 100))),
    ) as cursor:
        return [
            {
                "user_id": str(row["user_id"]),
                "method": row["verification_method"],
                "at": row["verified_at"],
            }
            for row in await cursor.fetchall()
        ]


async def count_verified(db: aiosqlite.Connection, guild_id: int) -> int:
    await ensure_schema(db)
    async with db.execute(
        "SELECT COUNT(*) FROM verification_logs WHERE guild_id = ?", (guild_id,)
    ) as cursor:
        row = await cursor.fetchone()
    return int(row[0]) if row else 0

def panel_art(settings, guild_id):
    import hashlib
    value=settings.get("panel_image_url") or ""
    if value.startswith("data:image/"):
        ext=value.split(";",1)[0].split("/")[1]
        return "attachment://verify-"+hashlib.sha256(value.encode()).hexdigest()[:16]+"."+ext
    return value or panel_banner_url(guild_id)


def panel_files(settings, edit=False):
    import base64, io, discord
    value=settings.get("panel_image_url") or ""
    if not value.startswith("data:image/"):
        return {"attachments":[]} if edit else {}
    name=panel_art(settings,None).split("//")[1]
    image=discord.File(io.BytesIO(base64.b64decode(value.split(",",1)[1])),filename=name)
    return {"attachments":[image]} if edit else {"file":image}

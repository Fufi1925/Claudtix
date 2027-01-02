"""Discord's own display name styles for the bot's profile on one server.

Fonts and effects are the twelve fonts and seven effects from Discord's help
page "Display Name Styles". A bot sets them on its own member of a server,
with the same request that sets the nickname. The three fields are not part of
the public API reference yet, so nothing is taken for granted: a style only
counts as applied when Discord returns it, and a font or effect that Discord
refuses is offered again after a day.
"""
from __future__ import annotations

import re
import time

import discord
from discord.http import Route

# key: (Discord's number, name in the Discord app)
FONTS = {
    "ggsans": (11, "gg sans"), "tempo": (12, "Tempo"), "sakura": (3, "Sakura"), "jellybean": (4, "Jellybean"),
    "modern": (6, "Modern"), "medieval": (7, "Medieval"), "8bit": (8, "8Bit"), "vampyre": (10, "Vampyre"),
    "monkeybars": (13, "Monkey Bars"), "mainframe": (14, "Mainframe"), "headbang": (15, "Headbang"), "journal": (16, "Journal"),
}
# key: (Discord's number, name, number of colours)
EFFECTS = {
    "solid": (1, "Solid", 1), "gradient": (2, "Gradient", 2), "neon": (3, "Neon", 1), "toon": (4, "Toon", 1),
    "pop": (5, "Pop", 1), "gummy": (8, "Gummy", 1), "prism": (7, "Prism", 5),
}
REFUSED_FOR = 86400
_refused: dict[tuple[str, str], float] = {}

# The former choices only existed as a preview in the dashboard. They become a
# suggestion, never a silent change in Discord.
_OLD_FONTS = {"cherrybombone": "sakura", "chicle": "jellybean", "museomoderno": "modern", "pixelifysans": "8bit", "zillaslab": "tempo"}


class StyleError(ValueError):
    def __init__(self, de: str, en: str):
        super().__init__(en)
        self.de, self.en = de, en


def clean(raw) -> dict | None:
    """A complete style, or None for Discord's normal look."""
    if raw is None:
        return None
    if not isinstance(raw, dict) or raw.keys() - {"font", "effect", "colors"}:
        raise StyleError("Dieser Schriftstil ist ungültig.", "This name style is invalid.")
    font, effect, colors = raw.get("font", "ggsans"), raw.get("effect", "solid"), raw.get("colors")
    if not isinstance(font, str) or font not in FONTS or not isinstance(effect, str) or effect not in EFFECTS:
        raise StyleError("Diese Schrift oder dieser Effekt ist nicht verfügbar.", "This font or effect is not available.")
    needed = EFFECTS[effect][2]
    if not isinstance(colors, list) or len(colors) != needed or not all(isinstance(c, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", c) for c in colors):
        raise StyleError(f"Dieser Effekt braucht genau {needed} " + ("Farbe." if needed == 1 else "Farben."),
                         f"This effect needs exactly {needed} " + ("colour." if needed == 1 else "colours."))
    return {"font": font, "effect": effect, "colors": [color.upper() for color in colors]}


def suggestion(old: dict) -> dict | None:
    """The closest real style for a former preview, or None when nothing was chosen."""
    font = _OLD_FONTS.get(old.get("preview_font"), "ggsans")
    effect = {"glow": "gradient"}.get(old.get("effect"), old.get("effect") or "solid")
    first, second = old.get("color"), old.get("secondary_color") or "#FFFFFF"
    if font == "ggsans" and effect == "solid" and not first:
        return None
    return clean({"font": font, "effect": effect, "colors": [first or "#FFFFFF", second][:EFFECTS[effect][2]]})


def payload(style: dict | None) -> dict:
    if style is None:
        return {"display_name_font_id": None, "display_name_effect_id": None, "display_name_colors": None}
    return {"display_name_font_id": FONTS[style["font"]][0], "display_name_effect_id": EFFECTS[style["effect"]][0],
            "display_name_colors": [int(color[1:], 16) for color in style["colors"]]}


def matches(style: dict | None, live) -> bool:
    """Whether Discord shows exactly this style."""
    live = live or {}
    if style is None:
        return live.get("font_id") in (None, 0, 11) and live.get("effect_id") in (None, 0, 1) and not live.get("colors")
    wanted = payload(style)
    return (live.get("font_id"), live.get("effect_id"), list(live.get("colors") or [])) == (
        wanted["display_name_font_id"], wanted["display_name_effect_id"], wanted["display_name_colors"])


async def live(bot, guild_id: int):
    """What Discord has stored for the bot on this server."""
    member = await bot.http.get_member(guild_id, bot.user.id)
    return member.get("display_name_styles")


def available(kind: str, key: str) -> bool:
    return _refused.get((kind, key), 0) < time.monotonic()


def options() -> dict:
    return {"fonts": [{"key": key, "name": name, "available": available("font", key)} for key, (_, name) in FONTS.items()],
            "effects": [{"key": key, "name": name, "colors": colors, "available": available("effect", key)} for key, (_, name, colors) in EFFECTS.items()]}


async def apply(bot, guild_id: int, style: dict | None, reason: str) -> None:
    """Set the style and make sure that Discord really kept it."""
    try:
        member = await bot.http.request(Route("PATCH", "/guilds/{guild_id}/members/@me", guild_id=guild_id), json=payload(style), reason=reason)
    except discord.Forbidden as error:
        raise StyleError("Discord erlaubt CloudTIX den Schriftstil hier nicht. Meist fehlt das Recht „Nickname ändern“.",
                         "Discord does not allow CloudTIX to set a name style here. Usually the “Change Nickname” permission is missing.") from error
    except discord.HTTPException as error:
        if error.status == 400 and style is not None:
            text = str(error.text or error)
            kinds = [kind for kind, field in (("font", "display_name_font_id"), ("effect", "display_name_effect_id")) if field in text]
            if "display_name_colors" in text and style["effect"] in ("prism", "gummy"):
                kinds.append("effect")
            for kind in kinds:
                if style[kind] not in ("ggsans", "solid"):
                    _refused[kind, style[kind]] = time.monotonic() + REFUSED_FOR
        if error.status == 429 or error.status >= 500:
            raise StyleError("Discord ist gerade überlastet. Versuche es in ein paar Minuten noch einmal.",
                             "Discord is overloaded right now. Try again in a few minutes.") from error
        raise StyleError("Discord hat diesen Schriftstil abgelehnt. Wähle eine andere Schrift oder einen anderen Effekt.",
                         "Discord refused this name style. Choose another font or effect.") from error
    shown = member.get("display_name_styles") if isinstance(member, dict) else None
    if not matches(style, shown):
        # The answer to a change may leave the field out. Ask once more before doubting it.
        try:
            shown = await live(bot, guild_id)
        except discord.HTTPException:
            shown = None
    if not matches(style, shown):
        raise StyleError("Discord hat die Anfrage angenommen, den Schriftstil aber nicht übernommen.",
                         "Discord accepted the request but did not apply the name style.")

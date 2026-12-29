"""Explicit no-accent markers; black (0) remains a real colour.

Text columns keep ``none``, legacy INTEGER columns keep -1. Missing/empty
legacy values still use their previous defaults. Only the Discord boundary
turns the marker into None; no invalid colour is sent to Discord.
"""
NONE = 'none'
NONE_NUMBER = -1


def is_none(value):
    return value == NONE_NUMBER or isinstance(value, str) and value.strip().lower() == NONE


def parse_colour(value, fallback=0x5865F2):
    if is_none(value):
        return None
    if value is None or value == '':
        return fallback
    try:
        number = value if isinstance(value, int) else int(str(value).strip().lstrip('#'), 16)
        return max(0, min(int(number), 0xFFFFFF))
    except (ValueError, TypeError):
        return fallback


def stored_number(value, fallback=0x5865F2):
    colour = parse_colour(value, fallback)
    return NONE_NUMBER if colour is None else colour


def hex_value(value, fallback=0x5865F2):
    colour = parse_colour(value, fallback)
    return NONE if colour is None else f'#{colour:06x}'


def discord_colour(value):
    """discord.py drops integer zero in Container serialization; keep black."""
    import discord
    if value is None or is_none(value):
        return None
    return value if isinstance(value, discord.Colour) else discord.Colour(value)


def chosen(value, fallback=None):
    """A colour a server owner picked stays, even if the bot once used it too.

    The former blurple default is stored on many servers without anybody having
    chosen it, so it follows the bot's current grey like every other default.
    """
    from utils.message_style import HOUSE
    if value is None:
        return fallback
    number = getattr(value, "value", value)
    if isinstance(number, int) and number in HOUSE and number != 0x5865F2:
        return number ^ 1  # one step of blue: invisible, but not a house colour
    return number

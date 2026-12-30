"""Der offizielle CloudTIX Support-Server, zentral an einer Stelle.

Die Beta Ticket-KI und die erweiterten Support-Informationen gibt es nur dort.
Jede Route und jeder Discord-Einstieg prueft diese Kennung selbst.
"""
OFFICIAL_SUPPORT_GUILD_ID = 1530378233579704370


def is_official(guild_id) -> bool:
    return str(guild_id or "").strip() == str(OFFICIAL_SUPPORT_GUILD_ID)

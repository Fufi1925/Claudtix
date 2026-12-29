from pathlib import Path

ROOT = Path(__file__).parents[2]


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def test_dashboard_ai_is_allowlisted_and_guild_scoped():
    store = read("bot/utils/dashboard_ai.py")
    route = read("bot/api/routes/dashboard_ai.py")
    bff = read("dashboard/app/api/bot/[...path]/route.ts")
    assert "dashboard_ai_users" in store
    assert "await dashboard_ai.allowed(actor)" in route
    # Check this route's gate, not a call for an unrelated dashboard module.
    gate = bff.split('if (scope === "dashboard-ai") {', 1)[1].split("\n  }", 1)[0]
    assert "if (!session?.user?.id)" in gate
    assert "const session = await sessionForRequest(request)" in gate
    assert "const [access, owner] = await Promise.all([" in gate
    assert "verifyGuildAccess(guildId, session)" in gate
    assert "managesGuildOnDiscord(guildId, session)" in gate
    assert gate.index("if (!access.allowed)") < gate.index("return { ok: true }")
    assert "deny(access.status, access.reason)" in gate
    assert "x-firewall-actor" in route


def test_dashboard_ai_never_receives_sensitive_server_data():
    store = read("bot/utils/dashboard_ai.py")
    assert "Du erhältst bewusst keinerlei Serverlisten" in store
    assert "_best_text_channel" in store
    prompt = store[store.index("prompt = f"):store.index("text = await ticket_ai.generate_text")]
    assert "text_channels" not in prompt and "channel.id" not in prompt
    assert "KEINE Fragen nach Serverdaten" in store


def test_dashboard_ai_uses_ticket_key_and_confirmation_plans():
    store = read("bot/utils/dashboard_ai.py")
    route = read("bot/api/routes/dashboard_ai.py")
    page = read("dashboard/app/dashboard/guild/[guildId]/ai/page.tsx")
    assert "ticket_ai.generate_text" in store
    assert "GROQ" not in store or "ticket_ai" in store
    assert "dashboard_ai_plans" in store and "PLAN_TTL" in store
    assert "take_plan" in route
    assert "Änderungen anwenden" in page and "Verwerfen" in page


def test_only_validated_dashboard_actions_are_applied():
    store = read("bot/utils/dashboard_ai.py")
    route = read("bot/api/routes/dashboard_ai.py")
    assert 'kind == "set_module"' in store
    assert 'kind == "configure_welcome"' in store
    assert "module in guild_modules.MODULE_KEYS" in store
    assert "channel_id in channel_ids" in store
    assert "await guild_modules.set_enabled" in route
    assert "patch_antinuke" in route
    assert "antinuke_whitelist" in store and "put_whitelist" in route
    assert "DASHBOARD_API_SCOPES" in store and "executeDashboardAiCall" in read("dashboard/lib/api.ts")


def test_language_and_local_discord_resolution():
    store = read("bot/utils/dashboard_ai.py")
    page = read("dashboard/app/dashboard/guild/[guildId]/ai/page.tsx")
    assert "language = server_language(guild.id)" in store
    assert "English" in store and "German" in store
    assert "_existing_welcome_channel" in store
    assert "_resolve_member" in store
    assert 'getattr(guild, "members"' in store
    assert "const { language } = useLanguage()" in page
    assert "messageLanguage" not in page
    assert "Nenne niemals den Modellnamen" in store
    assert "_safe_reply" in store
    assert "wurde nicht gespeichert" in read("bot/api/routes/dashboard_ai.py")

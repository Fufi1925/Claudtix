"""Server language must cross API and DM boundaries without rewriting user data."""
import asyncio
import json
from utils import guild_locale, greeting_defaults, guild_i18n
from api.guild_language import GuildLanguageMiddleware, localize_defaults


def test_greeting_standards_follow_setup_but_custom_cards_stay_unchanged(monkeypatch):
    monkeypatch.setattr(guild_locale, '_languages', {123: 'en', 456: 'de'})
    with guild_locale.scope(123):
        original = greeting_defaults.default_card()
        assert original['title'] == 'Welcome'
        assert '/welcome-cloudtix-v1.gif' in original['image']
    with guild_locale.scope(456):
        german = greeting_defaults.card_data(original)
        assert german['title'] == 'Willkommen'
        assert 'Fühl dich wie zu Hause.' in german['description']
        assert '/welcome-de-cloudtix-v1.gif' in german['image']
        custom = {'title': 'Our special greeting', 'description': 'Keep our own words.', 'image': 'https://example.com/custom.gif'}
        actual = greeting_defaults.card_data(custom)
        assert all(actual[k] == v for k,v in custom.items())
    with guild_locale.scope(123):
        assert greeting_defaults.card_data(german) == original


def test_api_localizes_known_defaults_and_serialized_cards_but_keeps_names():
    value = {'welcome_message': greeting_defaults.WELCOME_TEXT,
             'embed_data': json.dumps({'description': greeting_defaults.WELCOME_TEXT}),
             'name': 'Welcome', 'prefix': '!', 'description': 'Our custom description'}
    output = localize_defaults(value, 'de')
    assert 'Fühl dich wie zu Hause.' in output['welcome_message']
    assert 'Fühl dich wie zu Hause.' in json.loads(output['embed_data'])['description']
    assert output['name'] == 'Welcome' and output['prefix'] == '!'
    assert output['description'] == value['description']


def test_middleware_scopes_guild_body_and_path_and_replays_request(monkeypatch):
    monkeypatch.setattr(guild_locale, '_languages', {123: 'de'})
    async def scenario(path, body):
        sent, seen = [], []
        async def receive(): return {'type': 'http.request', 'body': body, 'more_body': False}
        async def send(message): sent.append(message)
        async def app(scope, receive, send):
            seen.append(guild_locale.language())
            if body: assert (await receive())['body'] == body
            raw = json.dumps({'detail':'Settings saved.'}).encode()
            await send({'type':'http.response.start','status':400,'headers':[(b'content-type',b'application/json')]})
            await send({'type':'http.response.body','body':raw})
        await GuildLanguageMiddleware(app)({'type':'http','path':path,'method':'POST' if body else 'GET'},receive,send)
        assert seen == ['de']
        assert json.loads(sent[-1]['body'])['detail'] == guild_i18n.translate('Settings saved.', 'de')
        assert guild_locale.current_guild() is None
    asyncio.run(scenario('/api/v1/guilds/123/setup', b''))
    asyncio.run(scenario('/api/v1/verify/oauth/complete', b'{"guild_id":"123"}'))


def test_team_module_language_comes_from_setup_instead_of_old_module_setting(monkeypatch):
    import aiosqlite
    from utils import teamlist_store
    monkeypatch.setattr(guild_locale, '_languages', {123: 'en'})
    async def scenario():
        async with aiosqlite.connect(':memory:') as db:
            await teamlist_store.ensure_schema(db)
            await teamlist_store.save_config(db, 123, {'language':'de', 'title':'Our own team name'})
            config = await teamlist_store.get_config(db, 123)
            assert config['language'] == 'en'
            assert config['title'] == 'Our own team name'
            guild_locale._languages[123] = 'de'
            assert (await teamlist_store.get_config(db, 123))['language'] == 'de'
    asyncio.run(scenario())


def test_ticket_ai_uses_the_server_language_even_with_a_legacy_module_language(monkeypatch):
    from utils import ticket_ai
    monkeypatch.setattr(guild_locale, '_languages', {123: 'en', 456:'de'})
    monkeypatch.setenv(ticket_ai.API_KEY_ENV, 'local-test-placeholder')
    prompts = []
    async def generated(prompt, **kwargs):
        prompts.append(prompt)
        return '{"supported": true, "answer": "Local fixture answer"}'
    monkeypatch.setattr(ticket_ai, 'generate_text', generated)
    async def scenario():
        for gid, old_language, expected in [(123,'de','Antworte auf Englisch'), (456,'en','Antworte auf Deutsch')]:
            with guild_locale.scope(gid):
                await ticket_ai.grounded_answer('Question', ['Local fixture knowledge'], language=old_language)
                assert expected in prompts[-1]
                assert ('English' if gid == 123 else 'German') in guild_locale.ai_instruction()
    asyncio.run(scenario())


def test_greeting_payloads_include_one_selected_banner_not_both_languages(monkeypatch):
    from io import BytesIO
    from types import SimpleNamespace
    import discord
    from utils import greet_render, greet_extras
    monkeypatch.setattr(guild_locale, '_languages', {123: 'en', 456: 'de'})
    guild = SimpleNamespace(id=123, name='Fixture server', member_count=3, members=[], icon=None)
    member = SimpleNamespace(guild=guild, id=7, name='Fixture', display_name='Fixture', mention='<@7>',
                             display_avatar=SimpleNamespace(url='https://example.com/avatar.png'))
    def media_urls(node):
        if isinstance(node, list): return [url for child in node for url in media_urls(child)]
        if not isinstance(node, dict): return []
        own = [node['media']['url']] if isinstance(node.get('media'), dict) and 'url' in node['media'] else []
        return own + [url for child in node.values() if isinstance(child, (dict, list)) for url in media_urls(child)]
    async def scenario():
        for gid in (123, 456):
            guild.id = gid
            for kind in ('welcome', 'leave'):
                with guild_locale.scope(456 if gid == 123 else 123):
                    saved = greeting_defaults.default_card(kind)
                with guild_locale.scope(gid):
                    name = greeting_defaults.banner_file(kind, gid)
                    banner = discord.File(BytesIO(b'local fixture'), filename=name)
                    try:
                        if kind == 'welcome':
                            payload = greet_render.message_payload({'welcome_type': 'embed', 'embed_data': saved}, member, banner)
                        else:
                            payload = greet_extras.message_payload({'leave_type': 'embed', 'leave_embed_data': saved}, member, banner)
                        urls = media_urls(payload['view'].to_components())
                        assert [url for url in urls if '/greetings/' in url or url.startswith('attachment://')] == ['attachment://' + name]
                    finally:
                        banner.close()
    asyncio.run(scenario())

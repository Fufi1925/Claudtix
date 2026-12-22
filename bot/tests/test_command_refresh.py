"""Public command inventory, current links and bounded information commands."""
import asyncio
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def test_legacy_links_migrate_without_touching_other_hosts(monkeypatch):
    async def scenario():
        from utils import links
        for key in ('DASHBOARD_URL', 'DASHBOARD_PUBLIC_URL', 'NEXTAUTH_URL', 'WEBSITE_URL', 'CORS_ORIGINS', 'RAILWAY_PUBLIC_DOMAIN'):
            monkeypatch.delenv(key, raising=False)
        assert links.dashboard_url() == 'https://cloudtix.vercel.app'
        monkeypatch.setenv('DASHBOARD_URL', 'https://cloudtix.up.railway.app/')
        assert links.dashboard_url() == 'https://cloudtix.vercel.app'
        suffix = '/api/verify/start?guild=123&lang=de'
        for host in ('cloudtix.up.railway.app', 'universtiy-bot.up.railway.app', 'university-bot.up.railway.app'):
            assert links.migrate_public_links('https://' + host + suffix) == links.PUBLIC_WEBSITE_URL + suffix
            assert links.normalize_public_url('https://' + host + suffix) == links.PUBLIC_WEBSITE_URL + suffix
        untouched = 'https://cloudtix.up.railway.app.evil.test/ https://example.com/ https://discord.com/oauth2/authorize'
        assert links.migrate_public_links(untouched) == untouched
        monkeypatch.setenv('DASHBOARD_URL', 'https://custom.example.test')
        assert links.dashboard_url() == 'https://custom.example.test'
    asyncio.run(scenario())


def test_old_panel_and_dm_links_migrate_in_serialized_payloads():
    async def scenario():
        from utils.panel_emojis import normalize
        old = 'https://cloudtix.up.railway.app'
        payload = {'content': f'Verify: {old}/api/verify/start?guild=123&lang=en',
            'components': [{'type': 17, 'components': [{'type': 1, 'components': [
                {'type': 2, 'style': 5, 'url': old + '/api/verify/start?guild=123', 'label': 'Verify'},
                {'type': 2, 'style': 2, 'custom_id': old + '/identifier', 'label': 'Keep ID'}]},
                {'type': 12, 'items': [{'media': {'url': old + '/verify-cloudtix-v2.gif'}}]}]}]}
        migrated = normalize(payload)
        assert migrated['content'].startswith('Verify: https://cloudtix.vercel.app/')
        buttons = migrated['components'][0]['components'][0]['components']
        assert buttons[0]['url'] == 'https://cloudtix.vercel.app/api/verify/start?guild=123'
        assert buttons[1]['custom_id'] == old + '/identifier'
        assert migrated['components'][0]['components'][1]['items'][0]['media']['url'].startswith('https://cloudtix.vercel.app/')
        assert payload['content'].startswith('Verify: ' + old)
    asyncio.run(scenario())


def test_help_uses_real_commands_and_pages_stay_within_discord_limits():
    async def scenario():
        import discord
        from discord.ext import commands
        from utils.help import View
        from utils.cv2 import CV2Embed
        from utils.command_catalog import prefix_commands, command_counts
        bot = commands.Bot(command_prefix='>', intents=discord.Intents.none(), help_command=None)
        async def callback(ctx):
            await ctx.send('real command')
        for i in range(70):
            bot.add_command(commands.Command(callback, name=f'fresh{i:02}', help='Current command description.'))
        bot.add_command(commands.Command(callback, name='disabled', enabled=False))
        bot.add_command(commands.Command(callback, name='private', hidden=True))
        ctx = SimpleNamespace(bot=bot, prefix='>', guild=SimpleNamespace(id=123), author=SimpleNamespace(display_name='Local test'))
        view = View(mapping={}, ctx=ctx, homeembed=CV2Embed(title='Help'), ui=2)
        assert len(prefix_commands(bot)) == 70
        assert command_counts(bot)['prefix'] == 70
        text = json.dumps(view.pages)
        assert 'fresh00' in text and 'fresh69' in text
        assert 'disabled' not in text and 'private' not in text
        for index in range(len(view.pages)):
            view.index = index
            view._rebuild()
            assert len(list(view.walk_children())) <= 40
            assert sum(len(item.content) for item in view.walk_children() if isinstance(item, discord.ui.TextDisplay)) <= 4000
        await bot.close()
    asyncio.run(scenario())


def test_stats_never_scans_the_working_tree(monkeypatch):
    async def scenario():
        from cogs.commands.stats import Stats, create_stats_content
        from discord.ext import commands
        import discord, os
        bot = commands.Bot(command_prefix='>', intents=discord.Intents.none())
        cog = Stats(bot)
        loading = SimpleNamespace(edit=AsyncMock())
        ctx = SimpleNamespace(guild=None, reply=AsyncMock(return_value=loading), author=SimpleNamespace(id=123))
        monkeypatch.setattr(os, 'walk', lambda *a, **kw: (_ for _ in ()).throw(AssertionError('File scan must not run')))
        await Stats.stats.callback(cog, ctx)
        data = ctx.reply.call_args.kwargs['view'].stats_data
        assert data['ram_mib'] > 0 and data['cpu_threads'] >= 1
        assert 'https://cloudtix.vercel.app/team' in create_stats_content(data, 'Team Info')
        assert 'Code Info' not in [option.label for option in ctx.reply.call_args.kwargs['view'].select.options]
        view = ctx.reply.call_args.kwargs['view']
        interaction = SimpleNamespace(user=SimpleNamespace(id=123), data={'values': ['System Info']},
            response=SimpleNamespace(edit_message=AsyncMock()))
        await view.on_select(interaction)
        interaction.data = {'values': ['General Info']}
        await view.on_select(interaction)
        assert interaction.response.edit_message.await_count == 2
        current = interaction.response.edit_message.await_args.kwargs["view"]
        await current.refresh_page(interaction)
        assert interaction.response.edit_message.await_args.kwargs["view"].page == "General Info"
        interaction.user.id = 456
        interaction.response.send_message = AsyncMock()
        await current.refresh_page(interaction)
        assert interaction.response.send_message.await_args.kwargs["ephemeral"]
        loading.edit.assert_not_awaited()
        await bot.close()
    asyncio.run(scenario())


def test_youtube_command_produces_search_link_without_scraping():
    async def scenario():
        import discord
        from cogs.commands.youtube import Youtube
        ctx = SimpleNamespace(send=AsyncMock())
        await Youtube.search_youtube.callback(Youtube(None), ctx, search_query='Firework Katy Perry')
        view = ctx.send.call_args.kwargs['view']
        buttons = [item for item in view.walk_children() if isinstance(item, discord.ui.Button)]
        assert buttons[0].url == 'https://www.youtube.com/results?search_query=Firework+Katy+Perry'
    asyncio.run(scenario())


def test_unconfigured_image_commands_are_absent_from_the_actual_bot(monkeypatch):
    async def scenario():
        import discord
        from discord.ext import commands
        from cogs.commands import image
        monkeypatch.setattr(image, 'PEXELS_API_KEY', '')
        bot = commands.Bot(command_prefix='>', intents=discord.Intents.none())
        await bot.add_cog(image.ImageCommands(bot))
        assert bot.get_command('boy') is None and bot.get_command('couple') is None
        assert bot.get_command('anime') is not None
        await bot.close()
    asyncio.run(scenario())


def test_status_reports_services_without_member_or_disk_assets():
    async def scenario():
        from cogs.commands.status import Status
        bot = SimpleNamespace(latency=float('nan'), is_ready=lambda: True)
        ctx = SimpleNamespace(send=AsyncMock(), prefix='>', guild=SimpleNamespace(id=123))
        await Status.status.callback(Status(bot), ctx)
        body = json.dumps(ctx.send.call_args.kwargs['view'].to_components())
        assert 'Not measured yet' in body and 'https://cloudtix.vercel.app/status' in body
    asyncio.run(scenario())


def test_pure_slash_commands_appear_in_help_without_readding_disabled_commands():
    async def scenario():
        import discord
        from discord import app_commands
        from discord.ext import commands
        from utils.help import View
        from utils.cv2 import CV2Embed
        from utils.command_catalog import public_slash_commands
        bot = commands.Bot(command_prefix='>', intents=discord.Intents.none(), help_command=None)
        async def slash(interaction): pass
        bot.tree.add_command(app_commands.Command(name='fresh-slash', description='An actual slash-only command.', callback=slash))
        async def hybrid(ctx): pass
        disabled = commands.HybridCommand(hybrid, name='disabled', enabled=False)
        bot.add_command(disabled)
        assert set(public_slash_commands(bot)) == {'fresh-slash'}
        ctx = SimpleNamespace(bot=bot, prefix='>', guild=SimpleNamespace(id=123), author=SimpleNamespace(display_name='Local test'))
        view = View(mapping={}, ctx=ctx, homeembed=CV2Embed(title='Help'), ui=2)
        text = json.dumps(view.pages)
        assert '/fresh-slash' in text and '>fresh-slash' not in text and 'disabled' not in text
        await bot.close()
    asyncio.run(scenario())


def test_dashboard_verify_reload_runs_on_the_discord_loop():
    async def scenario():
        import threading
        from api import dependencies
        from api.routes.verify import _reload
        loop = asyncio.new_event_loop()
        worker = threading.Thread(target=loop.run_forever, daemon=True)
        worker.start()
        previous = dependencies.get_bot_loop()
        calls = []
        async def refresh(guild_id):
            assert asyncio.get_running_loop() is loop
            calls.append(guild_id)
        try:
            dependencies.set_bot_loop(loop)
            await _reload(SimpleNamespace(get_cog=lambda name: SimpleNamespace(refresh=refresh)), 123)
            assert calls == [123]
        finally:
            dependencies.set_bot_loop(previous)
            loop.call_soon_threadsafe(loop.stop)
            worker.join(timeout=2)
            loop.close()
    asyncio.run(scenario())


def test_ping_displays_unavailable_and_measured_values(monkeypatch):
    async def scenario():
        from cogs.commands import extra
        from utils import guild_locale
        monkeypatch.setattr(guild_locale, 'language', lambda _: 'de')
        msg = SimpleNamespace(edit=AsyncMock())
        ctx = SimpleNamespace(guild=None, send=AsyncMock(return_value=msg))
        for latency, db, expected in [(float('nan'), 'Not Available', 'Nicht verfügbar'),
                                      (.052, '123ms', '123 ms')]:
            monkeypatch.setattr(extra, 'database_ping', AsyncMock(return_value=db))
            await extra.Extra.ping.callback(SimpleNamespace(bot=SimpleNamespace(latency=latency)), ctx)
            body = str(msg.edit.await_args.kwargs['view'].to_components())
            assert expected in body and 'Discord API' in body and 'Datenbank' in body
            if latency == .052:
                assert '52 ms' in body
            else:
                assert body.count(expected) == 2
    asyncio.run(scenario())

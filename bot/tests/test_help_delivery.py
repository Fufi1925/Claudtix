import json
from types import SimpleNamespace as NS
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch

import discord
from discord.http import Route
from utils import guild_delivery, help
from utils.cv2 import CV2Embed


class MenuDelivery(IsolatedAsyncioTestCase):
    def test_quick_commands_use_active_prefix_and_loaded_names(self):
        sections = list(help.quick_commands("!", {"ping", "ticket create", "ban"}))
        self.assertEqual(len(sections), 1)
        self.assertIn("Main Features", sections[0])
        text = " ".join(sections)
        for command in ("ping", "ticket create", "ban"):
            self.assertIn(f"`!{command}`", text)
        self.assertNotIn("!kick", text)

    def test_distinct_pack_entries_for_every_category(self):
        from utils.command_catalog import KATEGORIEN
        labels = {label for label, _ in KATEGORIEN.values()} | {"Home", "Slash", "Weitere Befehle"}
        self.assertTrue(labels <= help.CATEGORY_ICONS.keys())
        keys = list(help.CATEGORY_ICONS.values())
        self.assertEqual(len(keys), len(set(keys)))
        for key in keys:
            self.assertIn(f"help_{key}", help.icons.EMOJIS)

    async def test_same_category_different_ranks(self):
        commands = [NS(cog_name=cog, name=name, qualified_name=name, signature='',
                       parent=None, help='Example', description='')
                    for cog, name in [('Snipe', 'snipe'), ('Moderation', 'mod')]]
        bot = NS(walk_commands=lambda: commands, tree=NS(get_commands=lambda: []))
        ctx = NS(author=NS(display_name='User'), bot=bot, guild=NS(id=42), prefix='>')
        with patch.object(help, 'PREVIOUS', '«'):
            view = help.View({}, ctx, CV2Embed(title='Commands'), 2)
        self.assertEqual([o.value for o in view.options], ['Home', 'Moderation'])
        self.assertEqual(len(view.pages[view.find_index_from_select('Moderation')]['fields']), 2)
        self.assertNotIn('«', json.dumps(view.to_components(), ensure_ascii=False))

    async def test_command_group_can_send(self):
        from cogs.commands import help as cog
        ctx = NS(send=AsyncMock(), prefix='>', guild=NS(id=1), author=NS(display_name='User'))
        group = NS(qualified_name='automod', commands=[NS(qualified_name='automod set', short_doc='Set')])
        handler = cog.HelpCommand()
        handler.context = ctx
        check = NS(predicate=AsyncMock(return_value=True))
        with patch.object(cog, 'ignore_check', return_value=check), patch.object(cog, 'blacklist_check', return_value=check):
            await handler.send_group_help(group)
        ctx.send.assert_awaited_once()

    async def test_neutral_v2_wire_payload(self):
        route = Route('POST','/channels/{channel_id}/messages',channel_id=42)
        packet = {'flags':32768, 'components':[{'type':17,'accent_color':0xff0000,
                  'components':[{'type':1,'components':[{'type':2,'style':4,'custom_id':'delete'}]}]},
                  {'type':17,'accent_color':None}, {'type':17,'accent_color':0}]}
        rows = guild_delivery.transform(route, {'json':packet})['json']['components']
        self.assertEqual([r['accent_color'] for r in rows], [0xc7c7cc,None,0])
        self.assertEqual(rows[0]['components'][0]['components'][0],{'type':2,'style':2,'custom_id':'delete'})
        self.assertEqual(packet['components'][0]['accent_color'],0xff0000)
        form = [{'name':'payload_json','value':json.dumps({'data':packet})}]
        result = guild_delivery.transform(route, {'multipart':form})
        self.assertEqual(json.loads(result['multipart'][0]['value'])['data']['components'], rows)


class CommandSafety(IsolatedAsyncioTestCase):
    async def test_remote_subcommand_is_preserved(self):
        from utils.command_catalog import guard_sync
        tree = NS(get_commands=lambda **kw: [NS(to_dict=lambda tree: {"name": "ticket"})],
                  fetch_commands=AsyncMock(return_value=[{"name": "ticket", "options": [
                      {"type": 1, "name": "open"}]}]))
        with self.assertRaises(RuntimeError):
            await guard_sync(tree)
        tree.fetch_commands.return_value = [{"name": "ticket"}]
        await guard_sync(tree)

    async def test_role_card_is_private_and_safe(self):
        from utils import command_errors
        from discord.ext.commands import RoleNotFound
        response = NS(is_done=lambda: False, send_message=AsyncMock())
        interaction = NS(guild_id=1, is_expired=lambda: False, response=response)
        with patch.object(command_errors.guild_locale, "language", return_value="de"):
            await command_errors.respond(interaction, RoleNotFound("123456789"))
            self.assertNotIn("sensitive", str(command_errors.card(Exception("sensitive")).to_components()))
        opts = response.send_message.await_args.kwargs
        self.assertTrue(opts["ephemeral"])
        body = str(opts["view"].to_components())
        for part in ("Brauchst du Hilfe", "123456789", "Dokumentation", "Supportserver"):
            self.assertIn(part, body)

"""Native team cards, localization, preserved custom copy and legacy upgrades."""
import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock
import pytest
from utils import guild_locale, team_update_store as store, team_update as service, team_update_copy as copy


def texts(view):
    return [item.content for item in view.walk_children() if hasattr(item, 'content')]


def test_all_event_cards_have_the_right_fields_in_both_languages(monkeypatch):
    from utils.team_update_cards import TeamUpdateCard
    async def scenario():
        for language in ('en','de'):
            for action in store.ACTIONS:
                template = copy.defaults(action, language)
                body = store.render(template['body'], {'user':'<@101>', 'user_username':'alice', 'actor_details':'<@202> (`bob`)', 'alt':'<@&301>', 'neu':'<@&302>', 'grund':'Our {server} stays literal.', 'unterschriften':'<@202>, <@203>', 'datum':'<t:1792410000:F>', 'anzahl':'3'})
                card = TeamUpdateCard(template['title'], body, language=language, accent=0x5865f2)
                payload = card.to_components()
                assert payload[0]['type'] == 17
                assert sum(child['type'] == 14 for child in payload[0]['components']) == 1
                actual = '\n'.join(texts(card))
                assert '<@101>' in actual and 'alice' in actual and '<@202>' in actual and 'bob' in actual
                assert 'Our {server} stays literal.' in actual
                assert '<t:1792410000:F>' in actual
                assert ('Grund:' if language == 'de' else 'Reason:') in actual
                assert ('Bereitgestellt von CloudTIX' if language == 'de' else 'Powered by CloudTIX') in actual
                assert ('<@&301>' in actual) == (action in ('uprank','downrank','kick'))
                assert ('<@&302>' in actual) == (action in ('uprank','downrank','join'))
                assert all(getattr(item,'_university_dm_custom_copy',False) for item in card.walk_children() if hasattr(item,'content'))
    asyncio.run(scenario())


def test_legacy_defaults_upgrade_per_field_without_replacing_custom_copy_or_manual_emojis():
    for action in store.ACTIONS:
        for field in ('title','body','dm_body'):
            assert store.template_copy(action, field, store.LEGACY_DEFAULTS[action][field], 'en') == copy.defaults(action, 'en')[field]
            assert store.template_copy(action, field, copy.defaults(action,'en')[field], 'de') == copy.defaults(action,'de')[field]
            assert store.template_copy(action, field, 'Our original wording stays.', 'de') == 'Our original wording stays.'
    # Use the actual active icon, regardless of application upload IDs.
    from utils import emoji
    custom = copy.defaults('uprank','en')['body'].replace(emoji.PARTNER_BADGE, '<a:cloudy_on_duty:123456789012345678>')
    assert store.template_copy('uprank','body',custom,'de') == custom
    assert store.template_copy('uprank','dm_body','','de') == ''


def test_saved_custom_template_and_disabled_dm_survive_language_changes(tmp_path, monkeypatch):
    monkeypatch.setattr(store,'DB_PATH',str(tmp_path/'team.db'))
    monkeypatch.setattr(guild_locale,'_languages',{123:'en'})
    async def scenario():
        await store.save_template(123,'uprank', {'title':'Our custom title','body':'Our {user} message','dm_body':'','colour':0,'enabled':False})
        guild_locale._languages[123]='de'
        templates = await store.get_templates(123)
        template = templates['uprank']
        assert template['title']=='Our custom title' and template['body']=='Our {user} message'
        assert template['dm_body']=='' and not template['enabled'] and template['colour']==0
        assert templates['join']['title']=='Beitritt zum Team'
    asyncio.run(scenario())


def test_delivery_keeps_ping_permissions_and_separate_dm_copy(monkeypatch):
    from utils import team_update_media
    monkeypatch.setattr(guild_locale,'_languages',{123:'de'})
    monkeypatch.setattr(team_update_media,'discord_media',AsyncMock(return_value=({},[])))
    channel = SimpleNamespace(send=AsyncMock())
    actor = SimpleNamespace(name='jordan')
    guild = SimpleNamespace(id=123,name='Our server',me=None,get_channel=lambda _:channel,get_member=lambda _:actor)
    member = SimpleNamespace(id=101,name='alex',display_name='Alex',mention='<@101>',send=AsyncMock())
    templates = {a:{**copy.defaults(a,'de'),'enabled':True,'colour':store.DEFAULT_COLOURS[a]} for a in store.ACTIONS}
    values=service.build_values(guild,member,actor_id=202,reason='Do not translate Settings saved.',signers=[202])
    async def scenario():
        assert (await service.announce(None,guild,'uprank',{'channel_id':'456'},templates,values,ping_ids=[101]))[0]
        kwargs=channel.send.call_args.kwargs
        assert 'content' not in kwargs
        assert kwargs['allowed_mentions'].roles is False and kwargs['allowed_mentions'].everyone is False
        assert [u.id for u in kwargs['allowed_mentions'].users]==[101]
        assert await service.send_dm(None,guild,member,'uprank',templates,values)
        public='\n'.join(texts(kwargs['view'])); private='\n'.join(texts(member.send.call_args.kwargs['view']))
        assert 'Du wurdest auf **Our server** befördert.' in private
        assert 'Du wurdest auf **Our server** befördert.' not in public
        assert 'Do not translate Settings saved.' in public and 'Do not translate Settings saved.' in private
    asyncio.run(scenario())


def test_old_saved_stock_is_upgraded_in_both_languages(tmp_path, monkeypatch):
    monkeypatch.setattr(store,'DB_PATH',str(tmp_path/'team.db'))
    monkeypatch.setattr(guild_locale,'_languages',{123:'en'})
    async def scenario():
        await store.save_template(123,'downrank',store.LEGACY_DEFAULTS['downrank'])
        for language in ('en','de'):
            guild_locale._languages[123]=language
            template=(await store.get_templates(123))['downrank']
            assert template['title']==copy.defaults('downrank',language)['title']
            assert template['body']==copy.defaults('downrank',language)['body']
    asyncio.run(scenario())


def test_team_removal_card_lists_the_roles_that_were_removed(tmp_path, monkeypatch):
    from test_team_update import welt, FakeMember, GUILD, ACTOR
    monkeypatch.setattr(store,'DB_PATH',str(tmp_path/'team.db'))
    monkeypatch.setattr(guild_locale,'_languages',{GUILD:'en'})
    async def scenario():
        world=welt()
        await store.save_settings(GUILD,{'channel_id':world['kanal'].id,'team_roles':[world['supporter'].id,world['moderator'].id]})
        member=FakeMember(777,[world['supporter'],world['moderator']],'Alex')
        result=await service.run_action(world['bot'],world['guild'],member,store.ACTION_KICK,actor_id=ACTOR,reason='Staff decision')
        assert result.removed
        actual='\n'.join(texts(world['kanal'].sent[-1]['view']))
        assert world['supporter'].mention in actual and world['moderator'].mention in actual
    asyncio.run(scenario())

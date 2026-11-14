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
                assert '\n\n' not in template['body']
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
                assert 'Powered by' not in actual and 'Bereitgestellt von' not in actual
                assert payload[0]['components'][-1]['items'][0]['media']['url'] == 'attachment://support-footer.gif'
                assert ('<@&301>' in actual) == (action in ('uprank','downrank','kick'))
                assert ('<@&302>' in actual) == (action in ('uprank','downrank','join'))
                assert all(getattr(item,'_university_dm_custom_copy',False) for item in card.walk_children() if hasattr(item,'content'))
    asyncio.run(scenario())


def test_premium_can_hide_banner_without_dm_branding_being_added_again():
    from utils.team_update_cards import TeamUpdateCard
    from utils import dm_delivery
    async def scenario():
        view = TeamUpdateCard('Our title', 'Our text without emojis.', language='de', accent=0, show_banner=False)
        view = dm_delivery.localize(view, 'en')
        serialized = str(view.to_components())
        assert 'support-footer.gif' not in serialized and 'CloudTIX' not in serialized
        assert not any(child['type'] in (12, 14) for child in view.to_components()[0]['components'])
    asyncio.run(scenario())


def test_banner_setting_requires_server_premium_and_expires_safely(tmp_path, monkeypatch):
    from utils import feature_gates
    monkeypatch.setattr(store, 'DB_PATH', str(tmp_path/'team.db'))
    active = False
    monkeypatch.setattr(feature_gates, 'can_configure_premium_guild', lambda gid: active and gid == 123)
    async def scenario():
        nonlocal active
        assert (await store.get_settings(123))['show_banner'] is True
        with pytest.raises(PermissionError):
            await store.save_settings(123, {'show_banner':False, 'dm_user':False})
        assert (await store.get_settings(123))['dm_user'] is True
        assert await store.banner_enabled(123, {'show_banner':False}) is True
        active = True
        settings = await store.save_settings(123, {'show_banner':False})
        assert not settings['show_banner'] and not await store.banner_enabled(123, settings)
        assert await store.banner_options(123, settings) == {'banner_customizable':True, 'banner_effective':False}
        active = False
        assert await store.banner_options(123, settings) == {'banner_customizable':False, 'banner_effective':True}
        assert (await store.save_settings(123, {'show_banner':True}))['show_banner']
    asyncio.run(scenario())


def test_api_rejects_banner_bypass_and_returns_effective_entitlement(tmp_path, monkeypatch):
    from api.routes import teamupdate as api
    from fastapi import HTTPException
    monkeypatch.setattr(store, 'DB_PATH', str(tmp_path/'team.db'))
    monkeypatch.setattr(store, 'banner_customizable', AsyncMock(return_value=False))
    monkeypatch.setattr(api.feature_audit, 'log_action', AsyncMock())
    bot = SimpleNamespace(get_guild=lambda _:SimpleNamespace(id=123))
    async def scenario():
        with pytest.raises(HTTPException) as error:
            await api.patch_settings(123, {'show_banner':False}, bot)
        assert error.value.status_code == 403
        api.feature_audit.log_action.assert_not_awaited()
        answer = await api.patch_settings(123, {'show_banner':True}, bot)
        assert answer['banner_effective'] and not answer['banner_customizable']
    asyncio.run(scenario())


def test_delivery_banner_uploads_follow_effective_premium_for_channel_and_dm(monkeypatch):
    from utils import team_update_media
    from utils.team_update_cards import FOOTER
    from utils.support_case_views import FOOTER as SUPPORT_FOOTER
    assert FOOTER == SUPPORT_FOOTER
    channel = SimpleNamespace(send=AsyncMock())
    guild = SimpleNamespace(id=123, me=None, get_channel=lambda _:channel)
    member = SimpleNamespace(send=AsyncMock())
    templates = {'uprank':{**copy.defaults('uprank','en'),'enabled':True,'colour':0}}
    monkeypatch.setattr(team_update_media, 'discord_media', AsyncMock(side_effect=lambda *args: ({},[])))
    active = False
    async def customizable(_): return active
    monkeypatch.setattr(store, 'banner_customizable', customizable)
    async def scenario():
        nonlocal active
        for active, preference, expected in [(False,True,True),(True,False,False),(True,True,True),(False,False,True)]:
            settings = {'channel_id':'456','show_banner':preference}
            assert (await service.announce(None,guild,'uprank',settings,templates,{}))[0]
            assert await service.send_dm(None,guild,member,'uprank',templates,{},settings=settings)
            for sender in (channel.send, member.send):
                sent = sender.call_args.kwargs
                assert ('support-footer.gif' in str(sent['view'].to_components())) == expected
                assert [f.filename for f in sent['files']] == (['support-footer.gif'] if expected else [])
                assert all(f.fp.closed for f in sent['files'])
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


def test_spacious_stock_templates_become_compact_but_custom_spacing_stays():
    for action in store.ACTIONS:
        for language in ('en','de'):
            current=copy.defaults(action,language)
            old_body=current['body'].replace('\n','\n\n')
            old_dm=current['dm_body'].split('\n\n',1)[0]+'\n\n'+old_body
            assert store.template_copy(action,'body',old_body,language)==current['body']
            assert store.template_copy(action,'dm_body',old_dm,language)==current['dm_body']
    custom='Our message\n\nThis spacing was chosen by the server.'
    assert store.template_copy('uprank','body',custom,'de')==custom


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
    monkeypatch.setattr(team_update_media,'discord_media',AsyncMock(side_effect=lambda *args: ({},[])))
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

"""No accent survives editing, persistence and both Discord message formats."""
import asyncio
from types import SimpleNamespace
import aiosqlite
import discord
import pytest
from utils import message_colors as colors, message_builder, panels


@pytest.mark.parametrize('value',[colors.NONE, colors.NONE_NUMBER])
def test_none_is_distinct_from_black_and_default(value):
    assert colors.parse_colour(value) is None
    assert colors.stored_number(value) == -1
    assert colors.hex_value(value) == 'none'
    assert colors.parse_colour(0) == colors.parse_colour('#000000') == 0
    assert colors.parse_colour(None,0x123456) == 0x123456
    assert colors.parse_colour('bad colour',0x123456) == 0x123456


def test_composed_embed_v2_and_dm_conversion_omit_accent_but_keep_black():
    async def scenario():
        for value,expected in [('none',None),('#000000',0),('#BE1FB6',0xbe1fb6)]:
            embed=message_builder.build_embed({'title':'Our title','description':'Our text','color':value})
            assert embed.to_dict().get('color') == expected
            converted=panels.from_embed(embed)
            assert converted.to_components()[0]['accent_color'] == expected
            combined=panels.from_embeds([embed])
            assert combined.to_components()[0]['accent_color'] == expected
            view=message_builder.build_v2({'color':value,'blocks':[{'type':'text','text':'Our text'}]})
            assert view.to_components()[0]['accent_color'] == expected
            marker=-1 if value=='none' else expected
            assert panels.Panel('Title','Body',accent=marker).to_components()[0]['accent_color']==expected
    asyncio.run(scenario())


def test_sticky_welcome_and_teamlist_render_no_accent():
    from utils import sticky_messages, greeting_defaults, greet_render, teamlist_render
    async def scenario():
        for kind in ('embed','v2'):
            payload={'kind':kind,'color':'none','blocks':[{'type':'text','text':'Text'}], 'embed':{'title':'Title','description':'Text','color':'none'}}
            normalized=sticky_messages.normalize_payload(payload)
            assert normalized.get('color')=='none' if kind=='v2' else normalized['embed']['color']=='none'
            packet=message_builder.build(normalized)
            if kind=='embed': assert 'color' not in packet['embed'].to_dict()
            else: assert packet['view'].to_components()[0]['accent_color'] is None
        assert greeting_defaults.card_data({'title':'Our title','description':'Our text','color':'none'})['color']=='none'
        assert greet_render.parse_colour('none') is None
        view=teamlist_render.make_view({'blocks':['Our staff']},{'colour':'none'})
        assert view.to_components()[0]['accent_color'] is None
    asyncio.run(scenario())


def test_none_survives_all_legacy_integer_and_text_settings(tmp_path,monkeypatch):
    from utils import leveling_store,joindm_store,team_update_store,teamlist_store
    monkeypatch.setattr(team_update_store,'DB_PATH',str(tmp_path/'team.db'))
    async def scenario():
        async with aiosqlite.connect(str(tmp_path/'settings.db')) as db:
            await leveling_store.ensure_schema(db)
            await joindm_store.ensure_schema(db)
            await teamlist_store.ensure_schema(db)
            for value in (-1,0,0xbe1fb6):
                await leveling_store.save_settings(db,123,{'embed_color':value})
                await joindm_store.save(db,123,{'colour':value})
                await team_update_store.save_template(123,'uprank',{'colour':value})
                assert (await leveling_store.get_settings(db,123))['embed_color']==value
                assert (await joindm_store.get(db,123))['colour']==value
                assert (await team_update_store.get_templates(123))['uprank']['colour']==value
            for value in ('none','#000000','#BE1FB6'):
                await teamlist_store.save_config(db,123,{'colour':value})
                assert (await teamlist_store.get_config(db,123))['colour']==value
    asyncio.run(scenario())


def test_no_accent_for_open_and_completed_task_cards():
    from utils import todo_cards
    async def scenario():
        for kind in ('embed','v2'):
            card={'kind':kind,'embed':{'description':'{task}'},'blocks':[{'type':'text','text':'{task}'}]}
            for done in (False,True):
                packet=todo_cards.render({'color':'none','custom_embed':True,'card':card},todo_cards.SAMPLE,lambda _:discord.ui.Button(label='Done'),done)
                if kind=='embed': assert 'color' not in packet['embed'].to_dict()
                else: assert packet['view'].to_components()[0]['accent_color'] is None
    asyncio.run(scenario())

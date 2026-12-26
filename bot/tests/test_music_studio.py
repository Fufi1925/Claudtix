import unittest
from types import SimpleNamespace as NS
from unittest.mock import patch, AsyncMock
import aiosqlite
import discord
from utils import music_store as store, music_studio as studio
from cogs.commands.music import MusicControlView


class Studio(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.db = await aiosqlite.connect(':memory:')
        self.addAsyncCleanup(self.db.close)
        await store.ensure_schema(self.db)

    async def test_layout(self):
        for value in ([],["pause","pause"],["invalid"],studio.EXTRA+studio.STANDARD,None,[{}]):
            with self.assertRaises(ValueError):
                studio.validate(value)
        panel = studio.validate(studio.EXTRA+studio.STANDARD[:5])
        await store.save_settings(self.db,1,dict(panel=panel,progress=True,ai_music=True))
        await store.save_settings(self.db,1,dict(volume=35))
        config = await store.get_settings(self.db,1)
        self.assertEqual(config["panel"],panel)
        self.assertTrue(config["progress"] and config["ai_music"])
        self.assertIsNone((await store.get_settings(self.db,2))["panel"])
        view = MusicControlView(NS(position=21000,paused=False,_studio_settings=config),
            NS(guild=NS(id=1),author=NS(display_name='User')),
            NS(length=120000,title='Track',uri='https://example.org/t',author='Artist'))
        self.addCleanup(view.stop)
        self.assertEqual(len([b for b in view.walk_children() if isinstance(b,discord.ui.Button)]),25)
        self.assertIn('0:21',str(view.to_components()))

    async def test_profile(self):
        for action in ['like','save','dislike']:
            await studio.remember(self.db,1,2,action,'Song')
        data = await studio.profile(self.db,1,2)
        self.assertEqual(data['dislike'],['Song'])
        self.assertFalse(data['like'])
        self.assertFalse((await studio.profile(self.db,1,3))['save'])
        self.assertFalse((await studio.profile(self.db,2,2))['save'])
        self.assertEqual(await studio.recommend(data),('',[]))
        for i in range(25):
            await studio.remember(self.db,1,2,'listen',str(i))
        self.assertEqual(len((await studio.profile(self.db,1,2))['listen']),20)
        await studio.erase(self.db,1,2)
        self.assertFalse(any((await studio.profile(self.db,1,2)).values()))

    async def test_radio(self):
        user=NS(id=2)
        p=NS(_studio_radio=2,channel=NS(members=[user]),guild=NS(id=1),node=None)
        old=NS(title="Old",author="Artist",length=120000,is_stream=False)
        new=NS(title="New",author="Artist",length=120000,is_stream=False)
        await studio.remember(self.db,1,2,'enabled','yes')
        with patch.object(studio,'database',AsyncMock(return_value=self.db)), patch('utils.ticket_ai.generate_text',AsyncMock(return_value='{"profile":"Pop","songs":["https://invalid","Artist - New"]}')),patch('utils.music_search.search',AsyncMock(return_value=[old,new])) as search:
            await studio.listen(p,old)
            self.assertIs(await studio.radio_track(p,old),new)
            search.assert_awaited_once_with('Artist - New',source='ytsearch',node=None)
            p.channel.members=[]
            self.assertIsNone(await studio.radio_track(p,old))

    async def test_saved_video_links(self):
        for kind in ('save','like'):
            await studio.remember(self.db,1,2,kind,'Song',video='abcdefghijk')
        await studio.forget(self.db,1,2,'like','Song')
        self.assertEqual((await studio.profile(self.db,1,2))['videos'],{'Song':'abcdefghijk'})
        self.assertFalse((await studio.profile(self.db,1,3))['videos'])
        await studio.forget(self.db,1,2,'save','Song')
        self.assertFalse((await studio.profile(self.db,1,2))['videos'])

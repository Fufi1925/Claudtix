import unittest
from types import SimpleNamespace as NS
from unittest.mock import patch, AsyncMock
import discord
from utils import music_cards as cards, music_studio, application_emojis
from cogs.commands.music import MusicControlView


class MusicCards(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        names = {key for key,_,_ in cards.ACTIONS.values()}
        catalog = {e['key']:f"<:{e['name']}:{100000000000000000+i}>"
                   for i,e in enumerate(application_emojis.MANIFEST["emojis"])
                   if e['key'] in names and not application_emojis._retired(e)}
        self.assertEqual(names,set(catalog))
        self.enterContext(patch.dict(cards.emoji.EMOJIS,catalog))
        self.enterContext(patch.object(cards.guild_locale,'language',return_value='de'))
        self.track=NS(title="Test",author="Band",length=90000,source="spotify",
            artwork="https://example.org/cover.jpg",uri="https://open.spotify.com/track/test",
            artist=NS(url="https://open.spotify.com/artist/id",artwork="https://example.org/picture.jpg"),
            album=NS(name="Album"))

    async def test_each_control(self):
        for action in music_studio.STANDARD + music_studio.EXTRA:
            view=cards.card(action,1,track=self.track)
            self.addCleanup(view.stop)
            self.assertIsInstance(view,discord.ui.LayoutView)
            body=str(view.to_components())
            self.assertIn(cards.icon(action),body)
            self.assertIn(self.track.uri,body)
            self.assertIn(self.track.artwork,body)
            self.assertIn("1:30",body)

    async def test_click(self):
        view=object.__new__(MusicControlView)
        view.player=NS(current=self.track)
        for action in ('artist','title'):
            interaction=NS(response=NS(defer=AsyncMock()),followup=NS(send=AsyncMock()),user=NS(id=1),guild_id=2)
            await view._studio(action,interaction)
            call=interaction.followup.send.await_args
            self.assertFalse(call.args)
            self.assertTrue(call.kwargs['ephemeral'])
            body=str(call.kwargs['view'].to_components())
            for value in (self.track.artist.url,self.track.artwork,self.track.uri,'Album',cards.icon(action)):
                self.assertIn(value,body)
            self.assertIn("'type': 12",body)

    async def test_missing_metadata(self):
        body=str(cards.card('artist',1,track=NS(author='Name',title='Test',uri='https://invalid.example/private')).to_components())
        self.assertNotIn('invalid.example',body)
        self.assertNotIn("'type': 12",body)
        self.assertIn("Künstler suchen",body)
        self.assertIn("Song suchen",body)

    async def test_linked_history_and_suggestions(self):
        track=NS(title="Song",author="Artist",uri="https://youtu.be/abcdefghijk")
        self.assertIn("[Artist – Song](https://music.youtube.com/watch?v=abcdefghijk)",cards.song_list([track]))
        self.assertIn("search?q=A+%26+B",cards.song_list(["A & B"]))
        self.assertNotIn("](https://bad",cards.song_link("fake](https://bad)"))
        self.assertIn("watch?v=abcdefghijk",cards.song_list(["Saved"],{"Saved":"abcdefghijk"}))
        self.assertNotIn("watch?v=",cards.song_link(self.track))

    async def test_music_palette(self):
        from PIL import Image
        from hashlib import sha256
        assets=[e for e in application_emojis.MANIFEST["emojis"] if e["key"].startswith("sound_")]
        self.assertEqual(len(assets),len(cards.ACTIONS))
        for entry in assets:
            path=application_emojis.ASSETS/entry["file"]
            self.assertEqual(sha256(path.read_bytes()).hexdigest(),entry["sha256"])
            with Image.open(path) as image:
                rgba=image.convert("RGBA")
                self.assertEqual(rgba.getpixel((0,0))[3],0)
                self.assertEqual(rgba.getpixel((5,32))[3],255)
                shades={rgb[:3] for _,rgb in rgba.getcolors() if rgb[3]}
                self.assertIn((51,51,51),shades)
                if entry["key"]=="sound_like":
                    self.assertTrue(any(r>210 and g<90 for r,g,b in shades))
                else:
                    self.assertTrue(all(r==g==b for r,g,b in shades))
                    self.assertGreater(max(r for r,g,b in shades),190)

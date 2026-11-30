"""Lavalink metadata recovery with fixture tracks, no remote credentials or audio."""
import asyncio
import os
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

import wavelink

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import music_search

VIDEO = 'QGJuMBdaqIw'
URL = 'https://www.youtube.com/watch?v=' + VIDEO


def track(identifier=VIDEO, source='youtube'):
    return wavelink.Playable({'encoded': 'synthetic-' + identifier, 'info': {
        'identifier': identifier, 'isSeekable': True, 'author': 'Synthetic Artist',
        'length': 234000, 'isStream': False, 'position': 0, 'title': 'Synthetic Song',
        'sourceName': source, 'uri': URL}, 'pluginInfo': {}})


def load_error():
    return wavelink.LavalinkLoadException(data={'message': 'Synthetic lookup failed',
        'severity': 'fault', 'cause': 'Synthetic source rejected metadata'})


class VideoLinks(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch.dict(os.environ, {}, clear=True))
        self.node = NS(identifier='fixture-node')

    def test_recognises_supported_video_url_variants(self):
        for value in (URL, URL + '&t=10', 'https://youtu.be/' + VIDEO + '?si=fixture',
                      'https://music.youtube.com/watch?v=' + VIDEO,
                      'https://m.youtube.com/watch?v=' + VIDEO,
                      'https://www.youtube.com/shorts/' + VIDEO,
                      'https://youtube.com/live/' + VIDEO,
                      'https://www.youtube.com/embed/' + VIDEO):
            with self.subTest(url=value):
                self.assertEqual(music_search.youtube_video_id(value), VIDEO)

    def test_rejects_foreign_hosts_credentials_ambiguous_ids_and_playlist_requests(self):
        for value in ('https://youtube.com.evil.test/watch?v=' + VIDEO,
                      'https://user:password@youtube.com/watch?v=' + VIDEO,
                      URL + '&v=abcdefghijk', URL + '&list=PLfixture',
                      'https://youtube.com/playlist?list=PLfixture',
                      'https://youtube.com:99999/watch?v=' + VIDEO,
                      'https://youtube.com:1234/watch?v=' + VIDEO,
                      'spotify:track:' + 'A' * 22, 'Firework'):
            with self.subTest(url=value):
                self.assertIsNone(music_search.youtube_video_id(value))

    async def test_successful_native_load_remains_a_single_request(self):
        item = track()
        with patch.object(wavelink.Playable, 'search', AsyncMock(return_value=[item])) as lookup:
            result = await music_search.search(URL, node=self.node)
        self.assertIs(result[0], item)
        lookup.assert_awaited_once_with(URL, node=self.node)

    async def test_failed_native_load_recovers_only_the_exact_video_on_the_same_node(self):
        item = track()
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=[load_error(), [track('abcdefghijk'), item]])) as lookup:
            result = await music_search.search(URL, node=self.node)
        self.assertEqual(result, [item])
        self.assertEqual(lookup.await_count, 2)
        self.assertEqual(lookup.await_args.args, ('ytsearch:' + VIDEO,))
        self.assertEqual(lookup.await_args.kwargs, {'source': None, 'node': self.node})

    async def test_empty_native_load_can_recover_the_exact_video(self):
        item = track()
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=[[], [item]])):
            self.assertEqual(await music_search.search(URL, node=self.node), [item])

    async def test_different_video_is_never_substituted(self):
        error = load_error()
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=[error, [track('abcdefghijk')]])) as lookup:
            with self.assertRaises(wavelink.LavalinkLoadException) as caught:
                await music_search.search(URL, node=self.node)
        self.assertIs(caught.exception, error)
        self.assertEqual(lookup.await_count, 2)

    async def test_matching_identifier_on_another_provider_is_rejected(self):
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=[[], [track(source='soundcloud')]])):
            self.assertEqual(await music_search.search(URL, node=self.node), [])

    async def test_multiple_matching_results_produce_one_queue_item(self):
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=[[], [track(), track()]])):
            self.assertEqual(len(await music_search.search(URL, node=self.node)), 1)

    async def test_playlist_is_not_reduced_to_its_first_video_after_a_load_error(self):
        error = load_error()
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=error)) as lookup:
            with self.assertRaises(wavelink.LavalinkLoadException):
                await music_search.search(URL + '&list=PLfixture', node=self.node)
        lookup.assert_awaited_once()

    async def test_non_youtube_error_does_not_trigger_a_youtube_query(self):
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=load_error())) as lookup:
            with self.assertRaises(wavelink.LavalinkLoadException):
                await music_search.search('https://soundcloud.com/example/fixture', node=self.node)
        lookup.assert_awaited_once()

    async def test_authentication_or_http_rate_limit_is_not_retried_as_metadata(self):
        for status in (401, 403, 429):
            error = wavelink.LavalinkException(data={'timestamp': 0, 'status': status,
                'error': 'Synthetic HTTP error', 'path': '/v4/loadtracks'})
            with self.subTest(status=status), patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=error)) as lookup:
                with self.assertRaises(wavelink.LavalinkException):
                    await music_search.search(URL, node=self.node)
                lookup.assert_awaited_once()

    async def test_fallback_uses_the_existing_timeout_and_releases_its_slot(self):
        cancelled = asyncio.Event()
        async def lookup(query, **kwargs):
            if query == URL:
                raise load_error()
            try:
                await asyncio.Event().wait()
            finally:
                cancelled.set()
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=lookup)) as request, patch.object(music_search, 'SEARCH_TIMEOUT', .02):
            with self.assertRaises(TimeoutError):
                await music_search.search(URL, node=self.node)
        self.assertTrue(cancelled.is_set())
        self.assertEqual(request.await_count, 2)
        semaphore, _cache = music_search._states[asyncio.get_running_loop()]
        self.assertEqual(semaphore._value, 2)

    async def test_fallback_result_is_cached_as_independent_track_objects(self):
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=[load_error(), [track()]])) as lookup:
            first = await music_search.search(URL, node=self.node)
            first[0].extras = {'synthetic_play_attempt': 'first guild'}
            second = await music_search.search(URL, node=self.node)
        self.assertNotIn('synthetic_play_attempt', dict(second[0].extras))
        self.assertIsNot(first[0], second[0])
        self.assertEqual(lookup.await_count, 2)


class SoundCloudSearch(unittest.IsolatedAsyncioTestCase):
    @staticmethod
    def unsupported_format():
        return wavelink.LavalinkLoadException(data={'message': 'Something went wrong',
            'severity': 'fault', 'cause': 'RuntimeException: Did not detect any supported formats'})

    async def test_mixed_results_survive_an_unsupported_track(self):
        node = NS(identifier='soundcloud-node')
        item = track('supported', source='soundcloud')
        invalid = self.unsupported_format
        with patch.object(wavelink.Playable, 'search', AsyncMock(
                side_effect=[invalid(), invalid(), [item], [], invalid(), []])) as lookup:
            first = await music_search.search('fixture', source='scsearch', node=node)
            cached = await music_search.search('fixture', source='scsearch', node=node)
        self.assertEqual(first, [item])
        self.assertEqual(cached, [item])
        self.assertEqual([call.kwargs['source'] for call in lookup.await_args_list],
                         ['scsearch', 'scsearch[0,1]', 'scsearch[1,1]', 'scsearch[2,1]', 'scsearch[3,1]', 'scsearch[4,1]'])
        self.assertTrue(all(call.kwargs['node'] is node for call in lookup.await_args_list))

    async def test_direct_soundcloud_links_do_not_retry_another_title(self):
        url = 'https://soundcloud.com/example/title'
        with patch.object(wavelink.Playable, 'search', AsyncMock(side_effect=self.unsupported_format())) as lookup:
            with self.assertRaises(wavelink.LavalinkLoadException):
                await music_search.search(url, node=NS(identifier='soundcloud-direct'))
        lookup.assert_awaited_once()


if __name__ == '__main__':
    unittest.main()

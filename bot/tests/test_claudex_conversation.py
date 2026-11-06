"""Real bounded SQLite context and request/delivery flow; synthetic provider only."""
import asyncio
import importlib
import json
import os
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import AsyncMock, patch

os.environ['PYTHON_DOTENV_DISABLED']='1'
BOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BOT))
for name,directory in [('utils','utils'),('api','api'),('api.routes','api/routes')]:
    if name not in sys.modules:
        package=types.ModuleType(name);package.__path__=[str(BOT/directory)];sys.modules[name]=package

import test_claudex as fixtures
from utils import claudex_conversation as conversation


class Conversations(unittest.IsolatedAsyncioTestCase):
    asyncSetUp=fixtures.Claudex.asyncSetUp
    asyncTearDown=fixtures.Claudex.asyncTearDown
    config=fixtures.Claudex.config
    worker_fixtures=fixtures.Claudex.worker_fixtures

    def test_current_message_language_beats_server_and_previous_turns(self):
        history=[{'role':'user','content':'Ich war heute beim Fußballtraining.'}]
        for text,expected in [('How are you today?','en'),('What did I do today?','en'),
                ('Was habe ich heute gemacht?','de'),('Bonjour, comment peux-tu m’aider ?','fr'),
                ('¿Qué hice hoy?','es'),('Who are you?','en'),('Hello there','en')]:
            with self.subTest(text=text):self.assertEqual(conversation.reply_language(text,history,'de'),expected)

    def test_ambiguous_followup_uses_only_own_history_then_fallback(self):
        history=[{'role':'user','content':'I went to the cinema today.'},
            {'role':'assistant','content':'Das ist eine deutsche Antwort.'}]
        self.assertEqual(conversation.reply_language('👍',history,'de'),'en')
        self.assertEqual(conversation.reply_language('123',[],'de'),'de')
        self.assertEqual(conversation.reply_language('Alexanderson',history,'de'),'en')

    async def test_short_default_migrates_once_and_explicit_choice_survives(self):
        old={**self.store.DEFAULTS,'response_length':'normal'};old.pop('conversation_version')
        await self.store.save_settings(1,old)
        config=await self.store.settings(1)
        self.assertEqual(config['response_length'],'short')
        config['response_length']='normal';await self.store.save_settings(1,config)
        self.assertEqual((await self.store.settings(1))['response_length'],'normal')
        self.assertEqual((await self.store.settings(2))['response_length'],'short')

    def test_presets_are_validated_and_cannot_change_identity_or_language(self):
        for style in conversation.PERSONALITIES:
            config={**self.store.DEFAULTS,'personality_mode':style,'personality':'Warm and calm.'}
            validated=self.service.validate_config(config,self.store.DEFAULTS)
            prompt=self.policy.system_prompt(validated,'en')
            self.assertIn('CURRENT user message',prompt)
            self.assertIn('never force German',prompt)
            self.assertIn('I am Claudex KI.',prompt)
        with self.assertRaises(self.service.ChatError):
            self.service.validate_config({'personality_mode':'arbitrary-system-prompt'},self.store.DEFAULTS)

    async def test_bavarian_preset_uses_real_prompt_and_matches_english_question(self):
        config=await self.config();config['personality_mode']='bavarian'
        with patch.object(self.service,'_provider',AsyncMock(return_value='Sounds good.')) as provider:
            result=await self.service.generate(1,2,10,'How was your day today?',config)
        prompt=provider.await_args.args[0][0]['content']
        self.assertIn('Bavarian dialect',prompt);self.assertIn('fallback is English',prompt)
        self.assertEqual(result,('Sounds good.',True))

    async def test_older_user_fact_reaches_provider_even_outside_recent_pairs(self):
        config=await self.config();config['history_pairs']=1
        await self.store.record_turn(1,2,10,'Ich war heute in Augsburg beim Fußball.','Viel Spaß!',1)
        for n in range(8):await self.store.record_turn(1,2,10,f'Andere Frage Nummer {n}.','Eine Antwort.',1)
        with patch.object(self.service,'_provider',AsyncMock(return_value='Du warst in Augsburg beim Fußball.')) as provider:
            result=await self.service.generate(1,2,10,'Was habe ich heute gemacht?',config)
        messages=provider.await_args.args[0]
        self.assertTrue(any('Augsburg' in item['content'] for item in messages[:-1]))
        self.assertEqual(messages[-1]['content'],'Was habe ich heute gemacht?')
        self.assertIn('Augsburg',result[0])

    async def test_context_never_contains_other_user_channel_or_guild(self):
        await self.config()
        for gid,uid,cid,marker in [(1,2,10,'own marker'),(1,3,10,'other user'),(2,2,10,'other guild'),(1,2,11,'other channel')]:
            await self.store.record_turn(gid,uid,cid,marker,'Answer',6)
        history=await self.store.history(1,2,10,6,query='marker')
        self.assertEqual([m['content'] for m in history],['own marker','Answer'])

    async def test_each_message_expires_at_24_hours_even_with_new_activity(self):
        await self.config()
        with patch.object(self.store.time,'time',return_value=100000):
            await self.store.record_turn(1,2,10,'Old fact','Old answer',6)
        with patch.object(self.store.time,'time',return_value=186399):
            await self.store.record_turn(1,2,10,'New fact','New answer',6)
            self.assertEqual(len(await self.store.history(1,2,10,6)),4)
        with patch.object(self.store.time,'time',return_value=186400):
            self.assertEqual([m['content'] for m in await self.store.history(1,2,10,6)],['New fact','New answer'])
            async with self.store.connection() as db:
                self.assertEqual((await (await db.execute("SELECT COUNT(*) FROM chat_turns WHERE content='Old fact'")).fetchone())[0],0)

    async def test_maintenance_deletes_without_new_messages_on_disabled_servers(self):
        await self.config();config=await self.store.settings(1);config['enabled']=False;await self.store.save_settings(1,config)
        with patch.object(self.store.time,'time',return_value=100000):
            await self.store.record_turn(1,2,10,'Old','Answer',6)
            await self.store.record_turn(99,2,10,'Legacy','Answer',6)
        with patch.object(self.store.time,'time',return_value=186401):await self.store.purge_history()
        async with self.store.connection() as db:
            rows=await (await db.execute('SELECT guild_id FROM chat_turns')).fetchall()
        self.assertEqual([row[0] for row in rows],[99,99])

    async def test_storage_bounded_to_40_pairs_and_context_to_12000_chars(self):
        for n in range(45):await self.store.record_turn(1,2,10,f'Fact {n} '+('x'*1800),'Answer '+('y'*1000),6)
        async with self.store.connection() as db:
            self.assertEqual((await (await db.execute('SELECT COUNT(*) FROM chat_turns')).fetchone())[0],80)
        history=await self.store.history(1,2,10,10)
        self.assertLessEqual(sum(len(m['content']) for m in history),12000)

    async def test_relevance_prefers_matching_old_fact_over_irrelevant_long_answers(self):
        await self.store.record_turn(1,2,10,'I visited Augsburg for a football match.','x'*1800,1)
        for n in range(15):await self.store.record_turn(1,2,10,f'Unrelated conversation {n}. '+('y'*800),'z'*1000,1)
        history=await self.store.history(1,2,10,1,query='Tell me about Augsburg again.')
        self.assertTrue(any('Augsburg' in m['content'] for m in history))

    async def test_zero_context_disables_read_and_recording(self):
        await self.store.record_turn(1,2,10,'Old fact','Answer',6)
        self.assertEqual(await self.store.history(1,2,10,0),[])
        await self.store.record_turn(1,2,10,'Do not save','Answer',0)
        self.assertEqual(await self.store.history(1,2,10,6),[])

    async def test_channel_move_and_disabling_context_delete_saved_turns(self):
        config=await self.config()
        await self.store.record_turn(1,2,10,'Old channel fact','Answer',6)
        config['channel_id']='11';await self.store.save_settings(1,config)
        self.assertEqual(await self.store.history(1,2,10,6),[])
        await self.store.record_turn(1,2,11,'New channel fact','Answer',6)
        config['history_pairs']=0;await self.store.save_settings(1,config)
        self.assertEqual(await self.store.history(1,2,11,6),[])

    async def test_restart_rereads_context_from_disk(self):
        await self.config();await self.store.record_turn(1,2,10,'I visited a museum today.','Nice!',6)
        self.store._ready.clear();self.service._claudex_cache.clear()
        history=await self.store.history(1,2,10,6)
        self.assertEqual(history[0]['content'],'I visited a museum today.')

    async def test_reset_prevents_inflight_reply_and_refunds_credit(self):
        config=await self.config();cog,guild,channel=self.worker_fixtures()
        async def generate(*args):await self.store.clear(1,2);return 'Old context answer',True
        sender=AsyncMock();job=self.cogmodule.Job(guild,channel,2,'Hello','reset',sender,asyncio.get_running_loop().create_future())
        with patch.object(self.service,'require_premium',AsyncMock()),patch.object(self.service,'generate',generate),patch.object(self.cogmodule.guild_modules,'is_enabled',return_value=True):
            with self.assertRaisesRegex(self.service.ChatError,'context_reset'):await cog.process(job)
        sender.assert_not_awaited()
        self.assertEqual((await self.store.usage(1))['monthly']['used'],0)

    async def test_reset_between_delivery_and_record_cannot_restore_old_memory(self):
        version=await self.store.memory_version(1,2)
        await self.store.clear(1,2)
        await self.store.record_turn(1,2,10,'Old','Answer',6,expected_version=version)
        self.assertEqual(await self.store.history(1,2,10,6),[])
        await self.store.record_turn(1,2,10,'New','Answer',6,expected_version=await self.store.memory_version(1,2))
        self.assertEqual(len(await self.store.history(1,2,10,6)),2)

    def test_verbose_response_is_bounded_at_a_readable_boundary(self):
        response='Eine kurze Antwort. '+('Weitere hilfreiche Worte folgen hier. '*100)
        short,ok=self.service.finalize_response(response,'de','short')
        normal,_=self.service.finalize_response(response,'de','normal')
        self.assertTrue(ok);self.assertLessEqual(len(short.split()),60)
        self.assertLessEqual(len(short),600);self.assertLess(len(short),len(normal))
        self.assertTrue(short.endswith('.'))

    def test_clipping_does_not_bypass_full_output_safety_scan(self):
        response=('Ordinary answer. '*100)+' api_key=abcdefghijklmnopqrstuv'
        _,ok=self.service.finalize_response(response,'en')
        self.assertFalse(ok)

    async def test_failed_discord_delivery_never_becomes_memory(self):
        await self.config();cog,guild,channel=self.worker_fixtures()
        job=self.cogmodule.Job(guild,channel,2,'Do not remember this','delivery',AsyncMock(side_effect=RuntimeError()),asyncio.get_running_loop().create_future())
        with patch.object(self.service,'require_premium',AsyncMock()),patch.object(self.service,'generate',AsyncMock(return_value=('Safe text',True))),patch.object(self.cogmodule.guild_modules,'is_enabled',return_value=True):
            with self.assertRaises(RuntimeError):await cog.process(job)
        self.assertEqual(await self.store.history(1,2,10,6),[])

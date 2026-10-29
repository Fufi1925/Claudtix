"""Complete component-only waiting notification and recovery without duplicate pings."""
import asyncio
import json
from pathlib import Path
import sys
import tempfile
import time
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import discord
from utils import support_cases as db, support_case_service as service

class Channel:
    def __init__(self):
        self.messages=[]; self.calls=[]; self.failure=None; self.edits=[]
    async def send(self, **kwargs):
        self.calls.append(kwargs)
        if isinstance(self.failure, discord.HTTPException):
            failure,self.failure=self.failure,None
            raise failure
        # Model the actual Discord enforce_nonce contract, verified below.
        found=next((message for message in self.messages if message.nonce==kwargs['nonce']),None)
        if not found:
            components=[NS(to_dict=lambda part=part:part) for part in kwargs['view'].to_components()]
            found=NS(id=700+len(self.messages),nonce=kwargs['nonce'],author=NS(id=900),components=components)
            self.messages.append(found)
        if self.failure:
            failure,self.failure=self.failure,None
            raise failure
        return found
    def get_partial_message(self, message_id):
        async def edit(**kwargs): self.edits.append((message_id, kwargs))
        return NS(edit=edit)
    async def history(self, **kwargs):
        for message in self.messages[:kwargs['limit']]: yield message

class DeliveryTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        temporary=tempfile.TemporaryDirectory();self.addCleanup(temporary.cleanup)
        self.enterContext(patch.object(db,'DB_PATH',str(Path(temporary.name)/'support.db')))
        self.enterContext(patch.object(service.discord,'TextChannel',Channel))
        self.enterContext(patch('utils.support_specialties.selected',AsyncMock(return_value=None)))
        self.enterContext(patch('utils.guild_locale.language',return_value='en'))
        self.channel=Channel();self.guild=NS(id=100,get_channel=lambda _:self.channel,get_role=lambda role:NS(id=role) if role else None)
        self.settings={'room_name':'Support','notify_channel_id':300,'ping_role_id':400,'language':'en','duty_only':False,'notes_enabled':False,'show_banner':True}
        self.service=service.SupportCases(NS(client=NS(user=NS(id=900)),settings=AsyncMock(return_value=self.settings)))
        await db.setup()
        self.addCleanup(self.close_files)
    def close_files(self):
        for call in self.channel.calls:
            if call.get('file'):call['file'].close()
        for _,call in self.channel.edits:
            for attachment in call.get('attachments',[]):attachment.close()
    async def row(self):return await db.create(100,200,300,'en')

    async def test_voice_join_sends_full_original_card_and_role_ping_once(self):
        await self.service.reconcile(self.guild,self.settings,{200},True,True)
        self.assertEqual(len(self.channel.messages),1)
        call=self.channel.calls[0]
        self.assertNotIn('content',call,'no extra plaintext message')
        payload=json.dumps(call['view'].to_components())
        self.assertIn('<@&400>',payload)
        self.assertIn('cloudtix:sc:',payload);self.assertIn(':claim',payload)
        self.assertEqual(call['allowed_mentions'].to_dict()['roles'],[400])
        self.assertIn('file',call)
        await self.service.reconcile(self.guild,self.settings,{200},True,True)
        self.assertEqual(len(self.channel.calls),1)
        import discord.http
        with discord.http.handle_message_parameters(nonce=call['nonce']) as params:
            self.assertTrue(params.payload['enforce_nonce'])

    async def test_lost_success_response_recovers_with_same_nonce_not_another_ping(self):
        row=await self.row();self.channel.failure=OSError('synthetic interrupted response')
        await self.service.publish(self.guild,row,self.settings)
        first=await db.get(row['id']);self.assertTrue(first['send_attempted']);self.assertIsNone(first['message_id'])
        await self.service.publish(self.guild,first,self.settings)
        recovered=await db.get(row['id'])
        self.assertEqual(len(self.channel.messages),1)
        self.assertEqual(recovered['message_id'],self.channel.messages[0].id)
        self.assertEqual(recovered['delivery_started_at'],first['delivery_started_at'])

    async def test_definitively_rejected_post_can_retry_and_is_not_marked_delivered(self):
        row=await self.row()
        self.channel.failure=discord.HTTPException(NS(status=400,reason='Bad Request'),{'code':50035,'message':'synthetic bad payload'})
        await self.service.publish(self.guild,row,self.settings)
        row=await db.get(row['id']);self.assertFalse(row['send_attempted']);self.assertIsNone(row['message_id'])
        await db.rendered(row)  # Recover legacy rows incorrectly marked rendered.
        self.service.retry.clear()
        await self.service.reconcile(self.guild,self.settings,{200},True,True)
        self.assertEqual(len(self.channel.messages),1)

    async def test_legacy_unconfirmed_message_is_found_and_edited_without_resending(self):
        row=await self.row();await self.service.publish(self.guild,row,self.settings)
        row=await db.update(row['id'],message_id=None,delivery_nonce='',delivery_started_at=0)
        await self.service.publish(self.guild,row,self.settings)
        self.assertEqual(len(self.channel.calls),1)
        self.assertEqual(len(self.channel.edits),1)
        self.assertEqual(self.channel.edits[0][1]['allowed_mentions'].to_dict()['parse'],[])

    async def test_missing_cached_channel_is_fetched_and_missing_channel_stays_pending(self):
        row=await self.row();self.guild.get_channel=lambda _:None
        self.guild.fetch_channel=AsyncMock(return_value=None)
        await self.service.publish(self.guild,row,self.settings)
        self.assertIsNone((await db.get(row['id']))['message_id'])
        self.guild.fetch_channel=AsyncMock(return_value=self.channel)
        await self.service.publish(self.guild,await db.get(row['id']),self.settings)
        self.assertEqual(len(self.channel.messages),1)

    async def test_complete_empty_history_recovers_a_legacy_failed_attempt(self):
        row=await self.row();row=await db.update(row['id'],send_attempted=1)
        await self.service.publish(self.guild,row,self.settings)
        self.assertEqual(len(self.channel.messages),1)

if __name__ == '__main__':unittest.main()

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
        self.id=300;self.messages=[]; self.calls=[]; self.failure=None; self.edits=[]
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

    async def test_gateway_voice_join_reaches_notification_delivery_with_administrator(self):
        from cogs.commands.supportqueue import SupportQueue
        class Voice:
            @property
            def __class__(self):return discord.VoiceChannel
        voice=Voice();voice.id=500;voice.voice_states={200:object()};voice.guild=self.guild
        self.guild.me=NS(id=900,guild_permissions=discord.Permissions(administrator=True))
        self.guild.get_member=lambda _:NS(bot=False)
        self.guild.get_channel=lambda ident:voice if ident==500 else self.channel
        self.settings.update(enabled=True,channel_id=500,schedule_enabled=False)
        bot=NS(user=NS(id=900))
        cog=SupportQueue(bot);cog.settings=AsyncMock(return_value=self.settings)
        cog._play=AsyncMock();cog._retire_panel=AsyncMock()
        with patch('utils.guild_modules.is_enabled',return_value=True):
            await cog.on_voice_state_update(NS(guild=self.guild),NS(channel=None),NS(channel=voice))
            await asyncio.sleep(0)
            await cog.on_voice_state_update(NS(guild=self.guild),NS(channel=None),NS(channel=voice))
        self.assertEqual(len(self.channel.messages),1)
        self.assertIn(':claim',json.dumps(self.channel.calls[0]['view'].to_components()))
        self.assertEqual(self.channel.calls[0]['allowed_mentions'].to_dict()['roles'],[400])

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

    async def test_saved_settings_retry_a_definitively_failed_pending_card_immediately(self):
        await self.service.reconcile(self.guild,self.settings,{200},True,True)
        # A second, still waiting case gets a definitive rejection before delivery.
        self.channel.failure=discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':50013,'message':'synthetic rejection'})
        await self.service.reconcile(self.guild,self.settings,{200,201},True,True)
        pending=next(row for row in await db.active(100) if row['user_id']==201)
        self.assertFalse(pending['send_attempted']);self.assertIn(pending['id'],self.service.retry)
        await self.service.reconcile(self.guild,{**self.settings,'updated_at':123.0},{200,201},True,True)
        self.assertIsNotNone((await db.get(pending['id']))['message_id'])
        self.assertEqual(len(self.channel.messages),2)
        self.assertEqual(len(self.channel.edits),0,'already delivered case must not be sent again')

    async def test_new_waiting_card_is_sent_before_old_dirty_message_edits(self):
        row=await self.row();await self.service.publish(self.guild,row,self.settings)
        await db.update(row['id'],room_name='Changed')
        events=[]
        original_send=self.channel.send;original_partial=self.channel.get_partial_message
        async def send(**kwargs):events.append('send');return await original_send(**kwargs)
        def partial(ident):
            original=original_partial(ident)
            async def edit(**kwargs):events.append('edit');return await original.edit(**kwargs)
            return NS(edit=edit)
        self.channel.send=send;self.channel.get_partial_message=partial
        await self.service.reconcile(self.guild,self.settings,{200,201},True,True)
        self.assertEqual(events[0],'send')

    async def test_a_saved_unconfirmed_delivery_keeps_its_nonce_and_recovery(self):
        self.channel.failure=OSError('synthetic interrupted response')
        await self.service.reconcile(self.guild,self.settings,{200},True,True)
        pending=(await db.active(100))[0]
        self.assertTrue(pending['send_attempted']);self.assertEqual(len(self.channel.messages),1)
        retry_at=self.service.retry[pending['id']]
        await self.service.reconcile(self.guild,{**self.settings,'updated_at':123.0},{200},True,True)
        self.assertEqual(self.service.retry[pending['id']],retry_at)
        self.assertEqual(len(self.channel.calls),1,'a settings save must not bypass uncertain-delivery recovery')

    async def test_administrator_rejection_does_not_claim_individual_permissions_are_missing(self):
        self.guild.me=NS(guild_permissions=discord.Permissions(administrator=True))
        self.channel.failure=discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':50013,'message':'synthetic rejection'})
        await self.service.publish(self.guild,await self.row(),self.settings)
        self.assertIn('50013',self.service.errors[100]);self.assertIn('Administrator',self.service.errors[100])
        self.assertNotIn('Check View Channel',self.service.errors[100])

    async def test_saving_a_new_channel_delivers_a_rejected_pending_case_there_once(self):
        self.channel.failure=discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':50013,'message':'synthetic rejection'})
        await self.service.reconcile(self.guild,self.settings,{200},True,True)
        replacement=Channel();replacement.id=301
        self.guild.get_channel=lambda ident:self.channel if ident==300 else replacement
        await self.service.reconcile(self.guild,{**self.settings,'notify_channel_id':301,'updated_at':123.0},{200},True,True)
        row=(await db.active(100))[0]
        self.assertEqual(row['channel_id'],301);self.assertIsNotNone(row['message_id'])
        self.assertEqual(len(self.channel.messages),0);self.assertEqual(len(replacement.messages),1)
        self.assertIn(':claim',json.dumps(replacement.calls[0]['view'].to_components()))
        self.assertEqual(replacement.calls[0]['allowed_mentions'].to_dict()['roles'],[400])
        for call in replacement.calls:
            if call.get('file'):call['file'].close()

    async def test_old_foreign_card_does_not_prevent_new_full_notification(self):
        self.guild.me=NS(guild_permissions=discord.Permissions(administrator=True))
        row=await self.row();await self.service.publish(self.guild,row,self.settings)
        await db.update(row['id'],room_name='Changed')
        self.channel.get_partial_message=lambda _:NS(edit=AsyncMock(side_effect=discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':50005,'message':'Cannot edit a message authored by another user'})))
        await self.service.reconcile(self.guild,self.settings,{200,201},True,True)
        self.assertEqual(len(self.channel.messages),2)
        pending=next(row for row in await db.active(100) if row['user_id']==201)
        self.assertIsNotNone(pending['message_id'])
        self.assertIn('anderen Bot',self.service.errors[100]);self.assertNotIn('Check View Channel',self.service.errors[100])

if __name__ == '__main__':unittest.main()

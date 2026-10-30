"""Real multipart serialization and Discord's guild upload restriction 400001."""
import json
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import discord
from discord.http import Route, handle_message_parameters
from utils import advertising_banner as banner


class UploadTests(unittest.IsolatedAsyncioTestCase):
    def parameters(self, *, extra=None):
        view=discord.ui.LayoutView(timeout=None)
        view.add_item(discord.ui.Container(discord.ui.TextDisplay('<@&400> A support case'),
            discord.ui.ActionRow(discord.ui.Button(label='Take case',custom_id='cloudtix:sc:S-0123456789:claim')),
            discord.ui.MediaGallery(discord.MediaGalleryItem(banner.ATTACHMENT_URL))))
        self.addCleanup(view.stop)
        files=[discord.File(banner.FOOTER)]
        if extra:files.append(extra)
        params=handle_message_parameters(files=files,view=view,nonce='S-0123456789',allowed_mentions=discord.AllowedMentions(everyone=False,users=False,roles=[discord.Object(id=400)]))
        self.addCleanup(params.__exit__,None,None,None)
        return params

    async def test_first_blocked_upload_retries_as_same_complete_card_and_ping_without_file(self):
        params=self.parameters();calls=[]
        async def send(route,**kwargs):
            calls.append(kwargs)
            if len(calls)==1:raise discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':400001,'message':'Access to file uploads has been limited for this guild'})
            return {'id':'700','channel_id':'300'}
        with patch.object(banner,'_limited',{}):
            result=await banner.request(send,Route('POST','/channels/{channel_id}/messages',channel_id=300),guild_id=100,files=params.files,form=params.multipart)
        self.assertEqual(result['id'],'700');self.assertEqual(len(calls),2)
        retry=calls[1];self.assertNotIn('files',retry);self.assertNotIn('form',retry)
        wire=retry['json'];self.assertEqual(wire['nonce'],'S-0123456789');self.assertTrue(wire['enforce_nonce'])
        self.assertEqual(wire['allowed_mentions']['roles'],[400]);self.assertEqual(wire['attachments'],[])
        self.assertIn(':claim',json.dumps(wire));self.assertIn(banner.PUBLIC_URL,json.dumps(wire))
        self.assertNotIn(banner.ATTACHMENT_URL,json.dumps(wire));self.assertIn('.gif?',banner.PUBLIC_URL)

    async def test_known_restriction_skips_rejected_uploads_for_later_cards(self):
        params=self.parameters();send=AsyncMock(return_value={'id':'700'})
        with patch.object(banner,'_limited',{100:float('inf')}):
            await banner.request(send,Route('POST','/channels/{channel_id}/messages',channel_id=300),guild_id=100,files=params.files,form=params.multipart)
        send.assert_awaited_once();self.assertIn(banner.PUBLIC_URL,json.dumps(send.call_args.kwargs['json']))

    async def test_other_permission_errors_are_never_retried_or_hidden(self):
        for code in (50013,50005,50001):
            params=self.parameters();error=discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':code,'message':'synthetic denial'})
            send=AsyncMock(side_effect=error)
            with patch.object(banner,'_limited',{}),self.assertRaises(discord.Forbidden):
                await banner.request(send,Route('POST','/channels/{channel_id}/messages',channel_id=300),guild_id=100,files=params.files,form=params.multipart)
            send.assert_awaited_once()

    async def test_user_files_are_not_dropped_to_work_around_a_restriction(self):
        import io
        extra=discord.File(io.BytesIO(b'private user attachment'),filename='private.txt')
        params=self.parameters(extra=extra)
        send=AsyncMock(side_effect=discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':400001,'message':'synthetic upload restriction'}))
        with patch.object(banner,'_limited',{}),self.assertRaises(discord.Forbidden):
            await banner.request(send,Route('POST','/channels/{channel_id}/messages',channel_id=300),guild_id=100,files=params.files,form=params.multipart)
        send.assert_awaited_once();self.assertEqual(len(send.call_args.kwargs['files']),2)

    async def test_edits_keep_identity_and_never_ping_when_banner_upload_is_blocked(self):
        params=self.parameters();original=json.loads(next(part['value'] for part in params.multipart if part['name']=='payload_json'))
        original['allowed_mentions']={'parse':[]}
        form=[{**part,'value':json.dumps(original)} if part['name']=='payload_json' else part for part in params.multipart]
        send=AsyncMock(side_effect=[discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':400001,'message':'synthetic restriction'}),{'id':'700'}])
        route=Route('PATCH','/channels/{channel_id}/messages/{message_id}',channel_id=300,message_id=700)
        with patch.object(banner,'_limited',{}):
            await banner.request(send,route,guild_id=100,files=params.files,form=form)
        self.assertIs(send.call_args.args[0],route);self.assertEqual(send.call_args.kwargs['json']['allowed_mentions'],{'parse':[]})

    async def test_interaction_multipart_uses_adapter_payload_not_http_json(self):
        params=self.parameters()
        body=json.loads(next(part['value'] for part in params.multipart if part['name']=='payload_json'))
        multipart=[{**part,'value':json.dumps({'type':4,'data':body})} if part['name']=='payload_json' else part for part in params.multipart]
        send=AsyncMock(side_effect=[discord.Forbidden(NS(status=403,reason='Forbidden'),{'code':400001,'message':'synthetic restriction'}),{'id':'700'}])
        with patch.object(banner,'_limited',{}):
            await banner.request(send,Route('POST','/interactions/{interaction_id}/{interaction_token}/callback',interaction_id=10,interaction_token='synthetic'),
                                 guild_id=100,files=params.files,multipart=multipart,payload=None)
        self.assertNotIn('json',send.call_args.kwargs);self.assertNotIn('multipart',send.call_args.kwargs)
        self.assertIn(banner.PUBLIC_URL,json.dumps(send.call_args.kwargs['payload']))
        self.assertEqual(send.call_args.kwargs['payload']['data']['attachments'],[])
        self.assertNotIn('attachments',send.call_args.kwargs['payload'])


if __name__=='__main__':unittest.main()

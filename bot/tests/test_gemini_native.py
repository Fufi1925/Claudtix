"""Native provider framing and bounded inputs, without contacting Google."""
import asyncio
import base64
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from PIL import Image
from utils import gemini_api as gemini


class Response:
    def __init__(self, status, body):self.status=status;self.body=body;self.content=self
    async def __aenter__(self):return self
    async def __aexit__(self,*args):pass
    async def iter_chunked(self, _):yield self.body


class GeminiTests(unittest.IsolatedAsyncioTestCase):
    async def test_real_request_shape_keeps_credentials_out_of_url_and_skips_thoughts(self):
        calls=[]
        class Session:
            def __init__(self,**kwargs):pass
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            def post(self,url,**kwargs):
                calls.append((url,kwargs))
                return Response(200,json.dumps({'candidates':[{'content':{'parts':[{'thought':True,'text':'internal'},{'text':'Answer'}]}}]}).encode())
        with patch.dict(os.environ,{'GEMINI_MODEL':'gemini-2.5-flash'}),patch.object(gemini.aiohttp,'ClientSession',Session):
            result=await gemini.chat('synthetic-secret','New question',[{'role':'assistant','content':'Previous answer'},{'role':'system','content':'Existing instruction'}],'Speak German')
        self.assertEqual(result,'Answer');self.assertEqual(len(calls),1)
        url,request=calls[0];self.assertNotIn('synthetic-secret',url);self.assertNotIn('?',url)
        self.assertEqual(request['headers']['x-goog-api-key'],'synthetic-secret')
        self.assertFalse(request['allow_redirects'])
        self.assertEqual(request['json']['contents'][0]['role'],'model')
        self.assertEqual(request['json']['contents'][-1]['parts'],[{'text':'New question'}])
        self.assertIn('Existing instruction',request['json']['system_instruction']['parts'][0]['text'])

    async def test_provider_errors_are_safe_and_are_not_retried(self):
        calls=[]
        class Session:
            def __init__(self,**kwargs):pass
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            def post(self,*args,**kwargs):calls.append(1);return Response(429,b'synthetic-secret provider detail')
        with patch.object(gemini.aiohttp,'ClientSession',Session):
            with self.assertRaises(ValueError) as error:await gemini.generate('synthetic-secret',[])
        self.assertNotIn('synthetic-secret',str(error.exception));self.assertEqual(calls,[1])
        with self.assertRaises(ValueError):await gemini._json(Response(200,b'x'*(2*1024*1024+1)))

    async def test_private_image_targets_are_rejected_before_any_download(self):
        from utils.support_audio import AudioError
        with patch.object(gemini.aiohttp,'ClientSession') as client:
            for url in ('https://127.0.0.1/image.png','http://example.com/image.png','https://example.com:444/image.png','https://user:password@example.com/image.png'):
                with self.assertRaises(AudioError):await gemini.analyze_image('synthetic',url,'Describe')
            client.assert_not_called()

    def test_legacy_image_formats_still_produce_valid_vision_input(self):
        for format in ('PNG','GIF','JPEG','WEBP'):
            data=io.BytesIO();Image.new('RGB',(2,2),'white').save(data,format=format)
            part=gemini._image_part(data.getvalue())['inline_data']
            self.assertIn(part['mime_type'],('image/png','image/jpeg','image/webp'))
            self.assertTrue(base64.b64decode(part['data']))

    async def test_legacy_ai_commands_use_native_provider_without_importing_retired_sdk(self):
        from cogs.commands.ai import AI
        self.assertNotIn('google.generativeai',sys.modules)
        cog=object.__new__(AI);cog.gemini_api_key='synthetic-secret'
        with patch.object(gemini,'chat',AsyncMock(return_value='Chat answer')) as chat:
            self.assertEqual(await cog._get_gemini_response('Question',[],guild_id=7),'Chat answer')
            chat.assert_awaited_once()
        with patch.object(gemini,'analyze_image',AsyncMock(return_value='Image answer')) as analyze:
            from types import SimpleNamespace
            view=await cog.analyze_image(SimpleNamespace(author='Synthetic'),'https://example.test/image.png')
            self.assertIn('Image answer',str(view.to_components()))
            analyze.assert_awaited_once()


if __name__=='__main__':unittest.main()

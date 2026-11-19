"""Temporary SQLite, real managed-transfer HTTP routes and simulated AI output."""
import asyncio
import copy
import json
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

sys.path[:0]=[str(Path(__file__).resolve().parent),str(Path(__file__).resolve().parents[1])]
import test_absences
import aiosqlite
import discord
import httpx
from fastapi import FastAPI
from api.dependencies import get_bot
from api.routes import guilds as routes
from utils import config_exports as files

SOURCE=100000000000000001
TARGET=200000000000000001
USER=300000000000000001
SC=100000000000000011
TC=200000000000000011
SR=100000000000000021
TR=200000000000000021

def guild(identifier,channel,role):
    return NS(id=identifier,name='Synthetic guild',channels=[NS(id=channel,name='support',type=NS(value=0),category=NS(name='Help'),topic='Support desk')],roles=[NS(id=identifier,name='@everyone'),NS(id=role,name='Team')])

class ManagedTransfers(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        old=os.getcwd();self.addCleanup(os.chdir,old);os.chdir(self.temp.name);Path('db').mkdir()
        self.enterContext(patch.dict(os.environ,{'BACKUP_SIGNING_KEY':'Test-only_Backup.Signing-Key_6b79d208a5edCFwXzK'}))
        self.enterContext(patch.object(routes.feature_audit if hasattr(routes,'feature_audit') else __import__('utils.feature_audit',fromlist=['log_action']),'log_action',AsyncMock()))
        self.source=guild(SOURCE,SC,SR);self.target=guild(TARGET,TC,TR)
        self.bot=NS(user=NS(name='Synthetic'),get_guild=lambda gid:{SOURCE:self.source,TARGET:self.target}.get(gid),invalidate_no_prefix_cache=lambda:None)
        async with aiosqlite.connect('db/test.db') as db:
            await db.execute('CREATE TABLE settings(guild_id INTEGER PRIMARY KEY,prefix TEXT,channel_id TEXT,role_id TEXT,untouched TEXT,api_key TEXT,options TEXT)')
            await db.execute('INSERT INTO settings VALUES(?,?,?,?,?,?,?)',(SOURCE,'!',str(SC),str(SR),'SOURCE','NEVER_EXPORT',json.dumps({'channel_id':str(SC),'token':'PRIVATE','text':f'Hello <#{SC}>'})))
            await db.execute('INSERT INTO settings VALUES(?,?,?,?,?,?,?)',(TARGET,'?','0','0','KEEP','TARGET_PRIVATE','{}'))
            await db.execute('CREATE TABLE ticket_panels(panel_id INTEGER PRIMARY KEY,guild_id INTEGER,name TEXT NOT NULL,channel_id TEXT,untouched TEXT)')
            await db.execute('CREATE TABLE ticket_categories(category_id INTEGER PRIMARY KEY,guild_id INTEGER,panel_id INTEGER,name TEXT NOT NULL,channel_id TEXT)')
            await db.execute('INSERT INTO ticket_panels VALUES(1,?,?,?,?)',(SOURCE,'Panel',str(SC),'Source panel'))
            await db.execute('INSERT INTO ticket_categories VALUES(1,?,1,?,?)',(SOURCE,'Support',str(SC)))
            await db.commit()
        with files.connection() as db:
            db.execute('CREATE TABLE guild_ownership(guild_id INTEGER PRIMARY KEY,user_id INTEGER)')
            db.execute('INSERT INTO guild_ownership VALUES(?,?)',(SOURCE,USER))
        app=FastAPI();self.authorized=True
        @app.middleware('http')
        async def actor_fixture(request,call_next):
            if self.authorized:request.state.trusted_actor={'service':'bff','actor':str(USER)}
            return await call_next(request)
        app.include_router(routes.router,prefix='/guilds');app.dependency_overrides[get_bot]=lambda:self.bot
        self.client=httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test');self.addAsyncCleanup(self.client.aclose)
        self.base=f'/guilds/{SOURCE}/config/transfer';self.destination=f'/guilds/{TARGET}/config/transfer'
    async def payload(self,selection=None):
        value=await files.collect(self.source)
        return files.select(value,selection or {'test.db/settings':['prefix','channel_id','role_id','options']})
    async def export(self,selection=None,code=True):
        body={'selection':selection or {'test.db/settings':['prefix','channel_id','role_id','options']},'with_code':code,'label':'Synthetic export'}
        response=await self.client.post(self.base+'/create',json=body)
        self.assertEqual(response.status_code,200,response.text)
        return response.json()
    async def test_catalog_and_file_exclude_credentials_authority_and_unselected_channels(self):
        async with aiosqlite.connect('db/test.db') as db:
            await db.execute('UPDATE settings SET options=? WHERE guild_id=?',(json.dumps({'webhook_url':'https://discord.com/api/webhooks/123/SYNTHETIC_SECRET','text':'https://discord.com/api/webhooks/123/SYNTHETIC_SECRET'}),SOURCE));await db.commit()
        self.source.channels.append(NS(id=SC+1,name='Private board',type=NS(value=0),category=None,topic='Never shared'))
        catalog=(await self.client.get(self.base+'/catalog')).json()
        group=next(row for row in catalog['groups'] if row['id']=='test.db/settings')
        self.assertNotIn('api_key',[field['key'] for field in group['fields']])
        self.assertFalse(any('guild_ownership' in row['id'] or 'config_export' in row['id'] for row in catalog['groups']))
        item=await self.export();response=await self.client.get(self.base+'/files/'+item['id']);self.assertEqual(response.status_code,200)
        raw=response.text;self.assertNotIn('NEVER_EXPORT',raw);self.assertNotIn('PRIVATE',raw);self.assertNotIn('Private board',raw);self.assertNotIn('SYNTHETIC_SECRET',raw)
        value=response.json();self.assertEqual(value['format'],files.FORMAT)
        self.assertEqual([row['id'] for row in value['config']['references']['channels']],[str(SC)])
    async def test_catalog_uses_one_bulk_snapshot_and_create_reads_only_chosen_database(self):
        from contextlib import contextmanager
        from database import runtime

        async with aiosqlite.connect('db/other.db') as db:
            await db.execute('CREATE TABLE example (guild_id INTEGER, property BLOB, public_value TEXT)')
            await db.execute('INSERT INTO example VALUES (?, ?, ?)', (SOURCE, b'not transferable', 'text'))
            await db.commit()
        batches = []
        original = runtime.read_snapshots

        @contextmanager
        def observe(paths, **kwargs):
            paths = list(paths)
            batches.append((paths, kwargs))
            with original(paths, **kwargs) as snapshots:
                yield snapshots

        with patch.object(runtime, 'read_snapshots', observe):
            with patch.object(files, 'clean_value', side_effect=AssertionError('catalog read a setting value')):
                response = await self.client.get(self.base+'/catalog')
            self.assertEqual(response.status_code, 200)
            group = next(group for group in response.json()['groups'] if group['id']=='other.db/example')
            self.assertEqual([field['key'] for field in group['fields']], ['public_value'])
            await self.export(selection={'test.db/settings':['prefix']})
        self.assertEqual(batches, [(['db/other.db', 'db/test.db'], {'batch_images': True}),
                                   (['db/test.db'], {'batch_images': True})])

    async def test_managed_snapshot_batches_cold_image_reads(self):
        from contextlib import nullcontext
        import hashlib
        import sqlite3
        from database import runtime, store

        with sqlite3.connect(':memory:') as db:
            db.execute('CREATE TABLE settings (guild_id INTEGER, value TEXT)')
            db.execute('INSERT INTO settings VALUES (?, ?)', (SOURCE, 'export me'))
            data = db.serialize()
        digest = hashlib.sha256(data).hexdigest()
        paths = [f'db/sample{i}.db' for i in range(100)]
        page_queries = []

        class Result:
            def __init__(self, rows): self.rows = rows
            def fetchone(self): return self.rows[0] if self.rows else None
            def fetchall(self): return self.rows

        class Remote:
            def pipeline(self): return nullcontext()
            def execute(self, sql, values=()):
                if sql.startswith('SET TRANSACTION'): return Result([])
                if 'SELECT version' in sql: return Result([(1,)])
                if 'SELECT path,revision' in sql:
                    return Result([(str(path), 1, digest, len(data)) for path in values[1]])
                if 'SELECT path,page,payload' in sql:
                    page_queries.append(len(values[1]))
                    return Result([(path, offset // store.PAGE_BYTES, data[offset:offset + store.PAGE_BYTES])
                                   for path in values[1] for offset in range(0, len(data), store.PAGE_BYTES)])
                raise AssertionError(sql)

        with patch.object(runtime, '_installed', True), \
             patch.object(runtime, 'managed_path', side_effect=lambda path: (path,)), \
             patch.object(runtime, '_cached', return_value=None), \
             patch.object(store, 'read_connection', side_effect=lambda: nullcontext(Remote())):
            with runtime.read_snapshots(paths, batch_images=True) as snapshots:
                self.assertEqual(len(snapshots), 100)
                self.assertTrue(all(db.execute('SELECT value FROM settings').fetchone()[0] == 'export me'
                                    for db in snapshots.values()))
        self.assertEqual(sum(page_queries), 100)
        self.assertEqual(len(page_queries), 7)

    async def test_code_and_file_revocation_survive_prior_preview(self):
        item=await self.export();source={'code':item['code']}
        download=(await self.client.get(self.base+'/files/'+item['id'])).json()
        self.assertEqual((await self.client.post(self.destination+'/resolve',json={'source':source})).status_code,200)
        self.assertEqual((await self.client.delete(self.base+'/files/'+item['id'])).status_code,200)
        for endpoint in ('resolve','plan','apply'):
            response=await self.client.post(self.destination+'/'+endpoint,json={'source':source,'selection':{'test.db/settings':['prefix']}})
            self.assertEqual(response.status_code,410,response.text)
        self.assertEqual((await self.client.post(self.destination+'/resolve',json={'source':{'file':download}})).status_code,410)
        self.assertEqual((await self.client.get(self.base+'/library')).json()['files'],[])
        with files.connection() as db:self.assertIsNone(db.execute('SELECT payload FROM config_export_files').fetchone()[0])
    async def test_scope_signed_actor_and_modified_file_are_rejected(self):
        item=await self.export();download=(await self.client.get(self.base+'/files/'+item['id'])).json()
        self.assertEqual((await self.client.get(self.destination+'/files/'+item['id'])).status_code,404)
        self.assertEqual((await self.client.delete(self.destination+'/files/'+item['id'])).status_code,404)
        download['config']['databases']['test.db']['settings'][0]['prefix']='FORGED'
        self.assertEqual((await self.client.post(self.destination+'/resolve',json={'source':{'file':download}})).status_code,400)
        self.authorized=False
        for action in ('library','catalog'):
            self.assertEqual((await self.client.get(self.base+'/'+action,headers={'x-firewall-actor':str(USER)})).status_code,403)
    async def test_selected_fields_preserve_other_destination_settings(self):
        item=await self.export(selection={'test.db/settings':['prefix']})
        response=await self.client.post(self.destination+'/apply',json={'source':{'code':item['code']},'selection':{'test.db/settings':['prefix']},'mapping':{}})
        self.assertEqual(response.status_code,200,response.text)
        async with aiosqlite.connect('db/test.db') as db:
            async with db.execute('SELECT prefix,untouched,api_key FROM settings WHERE guild_id=?',(TARGET,)) as cursor:row=await cursor.fetchone()
            self.assertEqual(tuple(row),('!','KEEP','TARGET_PRIVATE'))
    async def test_mapping_covers_nested_json_mentions_and_roles(self):
        payload=await self.payload();plan=await files.mapping_plan(payload,self.target)
        mapping={item['id']:item['target_id'] for item in plan['references']}
        self.assertEqual(mapping,{str(SC):str(TC),str(SR):str(TR)})
        changed=files.apply_mapping(payload,self.target,mapping)
        row=changed['databases']['test.db']['settings'][0]
        self.assertEqual(row['channel_id'],str(TC));self.assertEqual(row['role_id'],str(TR))
        self.assertIn(f'<#{TC}>',row['options']);self.assertNotIn('token',row['options'])
        with self.assertRaises(files.TransferError):files.apply_mapping(payload,self.target,{str(SC):str(SR),str(SR):str(TR)})
    async def test_auto_fix_uses_existing_ticket_key_and_model(self):
        from contextlib import asynccontextmanager
        from utils import http_clients, ticket_ai

        payload = await self.payload()
        self.target.channels[0].name = 'Different support desk'
        key = 'gsk_' + 'synthetic-test-key-' * 3
        model = 'synthetic-ticket-model'
        received = []

        def reply(request):
            received.append(request)
            content = json.dumps({'matches': [{'s': '0', 't': '0', 'confidence': 0.95}]})
            return httpx.Response(200, json={'choices': [{'message': {'content': content}}]})

        @asynccontextmanager
        async def provider(name, **_options):
            self.assertEqual(name, 'groq')
            async with httpx.AsyncClient(transport=httpx.MockTransport(reply)) as client:
                yield client

        with patch.object(http_clients, 'provider_client', provider):
            with patch.dict(os.environ, {ticket_ai.API_KEY_ENV: key, ticket_ai.MODEL_ENV: model}):
                plan = await files.mapping_plan(payload, self.target, use_ai=True)
            with patch.dict(os.environ, {ticket_ai.API_KEY_ENV: ''}):
                missing = await files.mapping_plan(payload, self.target, use_ai=True)
        self.assertEqual(len(received), 1)
        self.assertEqual(received[0].headers['Authorization'], f'Bearer {key}')
        self.assertEqual(json.loads(received[0].content)['model'], model)
        self.assertEqual(plan['ai_state'], 'used')
        self.assertTrue(any(ref['target_id'] == str(TC) and ref['method'] == 'ai' for ref in plan['references']))
        self.assertEqual(missing['ai_state'], 'unavailable')
        self.assertIn('Ticket-KI', missing['notice'])
        self.assertNotIn(key, json.dumps(plan))

    async def test_ai_proposals_use_real_provider_interface_but_only_valid_targets(self):
        payload=await self.payload();self.target.channels[0].name='help-centre'
        from utils import ticket_ai
        response=json.dumps({'matches':[{'s':'0','t':'0','confidence':.96}]})
        with patch.object(ticket_ai,'generate_text',AsyncMock(return_value=response)) as provider:
            plan=await files.mapping_plan(payload,self.target,True)
            self.assertEqual(plan['ai_state'],'used');provider.assert_awaited_once()
            self.assertEqual(plan['references'][0]['target_id'],str(TC))
            prompt=provider.call_args.kwargs['chat_messages'];self.assertIn('untrusted',prompt[0]['content'])
            self.assertNotIn('SOURCE',prompt[1]['content']);self.assertNotIn('PRIVATE',prompt[1]['content'])
        self.target.channels[0].type.value=2
        with patch.object(ticket_ai,'generate_text',AsyncMock(return_value=response)):
            plan=await files.mapping_plan(payload,self.target,True)
            self.assertIsNone(plan['references'][0]['target_id'])
        self.target.channels[0].type.value=0
        with patch.object(ticket_ai,'generate_text',AsyncMock(side_effect=TimeoutError)):
            plan=await files.mapping_plan(payload,self.target,True)
            self.assertEqual(plan['ai_state'],'unavailable');self.assertTrue(plan['notice'])
    async def test_ai_matches_large_channel_list_without_sending_every_channel(self):
        from utils import ticket_ai

        payload = await self.payload()
        self.target.channels[0].name = 'Support Hilfe'
        for i in range(400):
            self.target.channels.append(NS(id=TC + i + 1, name=f'Unrelated {i}', type=NS(value=0),
                                           category=NS(name='Archive'), topic='x' * 160))
        response = '```json\n' + json.dumps({'matches': [
            {'s': 0, 't': 1, 'confidence': .99}, {'s': 0, 't': 0, 'confidence': .97},
        ]}) + '\n```'
        with patch.object(ticket_ai, 'generate_text', AsyncMock(return_value=response)) as provider:
            plan = await files.mapping_plan(payload, self.target, True)
        self.assertEqual(plan['references'][0]['target_id'], str(TC))
        prompt = json.loads(provider.call_args.kwargs['chat_messages'][1]['content'])
        self.assertEqual(set(prompt['targets']), {'0'})
        self.assertLess(provider.call_args.kwargs['max_tokens'], 1000)
        with patch.object(ticket_ai, 'generate_text', AsyncMock(side_effect=ticket_ai.ProviderError('raw', 'rate_limited'))):
            plan = await files.mapping_plan(payload, self.target, True)
        self.assertIn('Anfragelimit', plan['notice'])
        self.assertNotIn('raw', plan['notice'])

    async def test_record_ids_are_rekeyed_and_retries_do_not_duplicate(self):
        selection={'test.db/ticket_panels':['name','channel_id'],'test.db/ticket_categories':['name','panel_id','channel_id']}
        item=await self.export(selection=selection)
        request={'source':{'code':item['code']},'selection':selection,'mapping':{str(SC):str(TC)}}
        for _ in range(2):
            response=await self.client.post(self.destination+'/apply',json=request)
            self.assertEqual(response.status_code,200,response.text);self.assertGreater(response.json()['rows_written'],0)
        async with aiosqlite.connect('db/test.db') as db:
            async with db.execute('SELECT panel_id FROM ticket_panels WHERE guild_id=?',(TARGET,)) as cursor:panels=await cursor.fetchall()
            async with db.execute('SELECT panel_id FROM ticket_categories WHERE guild_id=?',(TARGET,)) as cursor:categories=await cursor.fetchall()
            self.assertEqual(len(panels),1);self.assertEqual(len(categories),1);self.assertEqual(panels[0][0],categories[0][0]);self.assertNotEqual(panels[0][0],1)
    async def test_snowflakes_preserve_all_digits_in_json_numbers_and_encoded_columns(self):
        async with aiosqlite.connect('db/test.db') as db:
            await db.execute('UPDATE settings SET options=? WHERE guild_id=?',(json.dumps({'channel_id':SC}),SOURCE));await db.commit()
        item=await self.export();download=(await self.client.get(self.base+'/files/'+item['id'])).json()
        row=download['config']['databases']['test.db']['settings'][0]
        self.assertIsInstance(row['guild_id'],str);self.assertEqual(json.loads(row['options'])['channel_id'],str(SC))
        raw=await files.transfer.export_guild(SOURCE)
        response=await self.client.post(self.destination+'/plan',json={'source':{'file_text':json.dumps(raw)},'selection':{'test.db/settings':['options']}})
        self.assertEqual(response.status_code,200,response.text);self.assertEqual(response.json()['references'][0]['id'],str(SC))
        response=await self.client.post(self.destination+'/resolve',json={'source':{'file_text':json.dumps(download)}})
        self.assertEqual(response.status_code,200,response.text)

    async def test_legacy_file_is_filtered_and_imports_selected_settings(self):
        raw=await files.transfer.export_guild(SOURCE)
        raw['databases']['test.db']['settings'][0]['api_key']='FORGED_PRIVATE'
        raw['databases']['test.db']['open_tickets']=[{'guild_id':SOURCE,'channel_id':str(SC)}]
        response=await self.client.post(self.destination+'/resolve',json={'source':{'file':raw}})
        self.assertEqual(response.status_code,200,response.text);self.assertTrue(response.json()['legacy'])
        groups=response.json()['groups'];self.assertFalse(any(group['id'].endswith('/open_tickets') for group in groups))
        response=await self.client.post(self.destination+'/apply',json={'source':{'file':raw},'selection':{'test.db/settings':['prefix']}})
        self.assertEqual(response.status_code,200,response.text);self.assertEqual(response.json()['rows_written'],1)
        async with aiosqlite.connect('db/test.db') as db:
            async with db.execute('SELECT prefix,api_key FROM settings WHERE guild_id=?',(TARGET,)) as cursor:self.assertEqual(tuple(await cursor.fetchone()),('!','TARGET_PRIVATE'))
        raw['databases']['../secret.db']={}
        self.assertEqual((await self.client.post(self.destination+'/resolve',json={'source':{'file':raw}})).status_code,400)

    async def test_new_export_matches_existing_named_panel_and_preserves_unselected_values(self):
        selection={'test.db/ticket_panels':['name','channel_id'],'test.db/ticket_categories':['name','panel_id','channel_id']}
        for _ in range(2):
            item=await self.export(selection=selection)
            response=await self.client.post(self.destination+'/apply',json={'source':{'code':item['code']},'selection':selection,'mapping':{str(SC):str(TC)}})
            self.assertEqual(response.json()['errors'],[])
        async with aiosqlite.connect('db/test.db') as db:
            async with db.execute('SELECT COUNT(*) FROM ticket_panels WHERE guild_id=?',(TARGET,)) as cursor:self.assertEqual((await cursor.fetchone())[0],1)
            async with db.execute('SELECT COUNT(*) FROM ticket_categories WHERE guild_id=?',(TARGET,)) as cursor:self.assertEqual((await cursor.fetchone())[0],1)

    async def test_failed_database_rolls_back_and_source_corruption_is_rejected(self):
        payload=await self.payload()
        payload['databases']['test.db']['ticket_panels']=[{'guild_id':SOURCE,'panel_id':1,'channel_id':str(SC)}]
        changed=files.apply_mapping(payload,self.target,{str(SC):str(TC),str(SR):str(TR)})
        report=await files.import_selected(TARGET,'rollback-test',changed)
        self.assertEqual(report['rows_written'],0);self.assertTrue(report['errors'])
        async with aiosqlite.connect('db/test.db') as db:
            async with db.execute('SELECT prefix FROM settings WHERE guild_id=?',(TARGET,)) as cursor:self.assertEqual((await cursor.fetchone())[0],'?')
        item=await self.export()
        with files.connection() as db:db.execute('UPDATE config_export_files SET payload=? WHERE id=?',('{}',item['id']))
        self.assertEqual((await self.client.post(self.destination+'/resolve',json={'source':{'code':item['code']}})).status_code,400)

    async def test_idempotent_export_and_selection_validation(self):
        body={'selection':{'test.db/settings':['prefix']},'request_id':'request-test-123456','with_code':False}
        one=await self.client.post(self.base+'/create',json=body);two=await self.client.post(self.base+'/create',json=body)
        self.assertEqual(one.status_code,200);self.assertEqual(one.json()['id'],two.json()['id']);self.assertIsNone(one.json()['code'])
        for selection in ({},{'test.db/settings':['api_key']},{'../secret.db/settings':['prefix']},{'test.db/settings':['invented']}):
            response=await self.client.post(self.base+'/create',json={'selection':selection})
            self.assertEqual(response.status_code,400,response.text)

if __name__=='__main__':unittest.main()

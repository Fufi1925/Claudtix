"""Exercise auth reads against the real image/locking adapter and a fake PG pool."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext, contextmanager
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import time
import types
import unittest
from unittest.mock import patch,Mock

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED']='1'
for name,relative in (('utils','utils'),('api','api')):
    if name not in sys.modules:
        module=types.ModuleType(name);module.__path__=[str(Path(__file__).resolve().parents[1]/relative)];sys.modules[name]=module
from database import runtime,store
from utils import account_security as security,dashboard_settings as settings,user_lookup,account_preferences as preferences
from api import storage_errors


class Result:
    def __init__(self,row):self.row=row
    def fetchone(self):return self.row


class FakePG:
    def __init__(self,pool):self.pool=pool;self.path=None;self.staged={}
    def pipeline(self):return nullcontext()
    def __enter__(self):return self
    def __exit__(self,kind,value,trace):
        self.rollback() if kind else self.commit()
    def execute(self,sql,args=()):
        if sql.startswith('SET TRANSACTION'):return Result(None)
        if 'SELECT version' in sql:return Result((1,))
        if 'SELECT revision,sha256,size' in sql:
            time.sleep(.002)
            with self.pool.guard:
                self.pool.reads+=1;entry=self.pool.images.get(args[1])
            return Result((entry[0],hashlib.sha256(entry[1]).hexdigest(),len(entry[1])) if entry else None)
        if 'SELECT 1' in sql:return Result((1,) if args[1] in self.pool.images else None)
        raise AssertionError(sql)
    def commit(self):
        with self.pool.guard:self.pool.images.update(self.staged)
        self.staged={}
    def rollback(self):self.staged={}


class FakePool:
    def __init__(self):
        self.guard=threading.Lock();self.slots=threading.BoundedSemaphore(4)
        self.images={};self.reads=0;self.writes=0;self.active=0
    def getconn(self,timeout=20):
        if not self.slots.acquire(timeout=timeout):raise TimeoutError('Pool exhausted')
        with self.guard:self.active+=1
        return FakePG(self)
    def putconn(self,db):
        with self.guard:self.active-=1
        self.slots.release()
    def write(self,db,path,payload,previous=None):
        with self.guard:
            old=db.staged.get(path) or self.images.get(path)
            revision=old[0]+1 if old else 1
            self.writes+=1
        db.staged[path]=(revision,payload)
        return revision
    def read(self,db,path,expected=None):return (db.staged.get(path) or self.images[path])[1]


class ImageAdapterTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        root=Path(self.temp.name);self.pool=FakePool()
        runtime.release_image_cache()
        self.enterContext(patch.dict(os.environ,{'DATA_DIR':str(root)}))
        self.enterContext(patch.object(store,'scope',return_value='a'*64))
        self.enterContext(patch.object(store,'pool',return_value=self.pool))
        @contextmanager
        def read_connection():
            db=self.pool.getconn()
            try:
                with db:yield db
            finally:self.pool.putconn(db)
        self.enterContext(patch.object(store,'read_connection',read_connection))
        self.enterContext(patch.object(store,'live_access_gate'))
        self.enterContext(patch.object(store,'database_lock',side_effect=lambda db,path:setattr(db,'path',path)))
        self.enterContext(patch.object(store,'write_image',side_effect=self.pool.write))
        self.enterContext(patch.object(store,'read_image',side_effect=self.pool.read))
        self.enterContext(patch.object(runtime,'materialize_database'))
        self.enterContext(patch.object(sqlite3,'connect',runtime.connect))
        for module,field,filename in ((security,'DB_PATH','security.db'),(settings,'DB_PATH','settings.db'),(preferences,'DB_PATH','preferences.db'),(user_lookup,'LOOKUP_DB','lookup.db'),(user_lookup,'BLOCK_DB','block.db')):
            self.enterContext(patch.object(module,field,str(root/filename)))
            if hasattr(module,'_schema_key'):self.enterContext(patch.object(module,'_schema_key',None))

    async def test_parallel_authentication_reads_do_not_migrate_write_or_exhaust_leases(self):
        security.ensure();settings.ensure()
        before_reads,before_writes=self.pool.reads,self.pool.writes
        def check(_):return security.revoked_before('123'),settings.revoked_before()
        with ThreadPoolExecutor(max_workers=20) as executor:
            values=await asyncio.to_thread(lambda:list(executor.map(check,range(80))))
        self.assertEqual(values,[(0,0)]*80)
        self.assertEqual(self.pool.writes,before_writes)
        self.assertEqual(self.pool.reads-before_reads,160)
        self.assertEqual(self.pool.active,0)

    async def test_cold_concurrent_schema_initializes_once_and_failed_migration_can_retry(self):
        for module in (security,settings,preferences):
            with patch.object(module,'_initialize',wraps=module._initialize) as initialize:
                with ThreadPoolExecutor(max_workers=8) as executor:
                    await asyncio.to_thread(lambda:list(executor.map(lambda _:module.ensure(),range(24))))
                self.assertEqual(initialize.call_count,1)
        with patch.object(security,'_schema_key',None),patch.object(security,'_initialize',side_effect=sqlite3.OperationalError('simulated unavailable')):
            with self.assertRaises(sqlite3.OperationalError):security.ensure()
            self.assertIsNone(security._schema_key)
        self.assertEqual(self.pool.active,0)

    async def test_personal_and_global_revocations_are_fresh_across_connections(self):
        self.assertEqual(security.revoked_before('123'),0)
        personal=security.revoke_all('123')
        self.assertEqual(security.revoked_before('123'),personal)
        self.assertEqual(security.revoked_before('456'),0)
        global_cutoff=settings.revoke_everyone('owner')
        self.assertEqual(settings.revoked_before(),global_cutoff)
        settings.save(['identify','guilds'],'owner')
        self.assertEqual(settings.revoked_before(),global_cutoff)
        self.assertEqual(settings.read()['scopes'],['identify','guilds'])
        self.assertEqual(self.pool.active,0)

    async def test_security_retention_is_explicit_and_does_not_remove_revocations(self):
        with patch.object(security.time,'time',return_value=1000):security.record_session('123','Windows Chrome/100')
        cutoff=security.revoke_all('123')
        writes=self.pool.writes
        self.assertEqual(security.sessions_for('123'),[])
        self.assertEqual(security.revoked_before('123'),cutoff)
        self.assertEqual(self.pool.writes,writes)
        with security._connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM account_sessions').fetchone()[0],1)
        self.assertEqual(security.purge_expired(),1)
        self.assertEqual(security.revoked_before('123'),cutoff)
        self.assertEqual(self.pool.active,0)

    async def test_lookup_checks_initialize_once_and_new_bans_are_not_cached(self):
        with patch.object(user_lookup,'_initialize_schema',wraps=user_lookup._initialize_schema) as initialize:
            results=await asyncio.gather(*(user_lookup.get_ban(str(i)) for i in range(24)))
            self.assertEqual(results,[None]*24);self.assertEqual(initialize.await_count,1)
        writes=self.pool.writes
        await asyncio.gather(*(user_lookup.get_ban('123') for _ in range(24)))
        self.assertEqual(self.pool.writes,writes)
        await user_lookup.ban_from_bot('123',reason='Test',actor='owner')
        self.assertEqual((await user_lookup.get_ban('123'))['reason'],'Test')
        await user_lookup.unban_from_bot('123')
        self.assertIsNone(await user_lookup.get_ban('123'))
        self.assertEqual(self.pool.active,0)

    async def test_companion_and_preferences_reads_do_not_repeat_schema_work(self):
        preferences.ensure();before=self.pool.writes
        def read(_):return preferences.get_companion('123'),preferences.get('123')
        with ThreadPoolExecutor(max_workers=12) as executor:
            rows=await asyncio.to_thread(lambda:list(executor.map(read,range(32))))
        self.assertTrue(all(row[0]['enabled'] for row in rows));self.assertEqual(self.pool.writes,before)
        preferences.save_companion('123',{'enabled':False})
        self.assertFalse(preferences.get_companion('123')['enabled'])
        self.assertEqual(self.pool.active,0)

    async def test_failed_initialization_rolls_back_and_releases_image_guard(self):
        with patch.object(security,'_initialize',wraps=security._initialize):
            with patch.object(runtime.store,'write_image',side_effect=RuntimeError('simulated remote commit failure')):
                with self.assertRaises(RuntimeError):security.ensure()
        self.assertIsNone(security._schema_key)
        self.assertEqual(self.pool.active,0)
        security.ensure();self.assertEqual(security.revoked_before('123'),0)
        self.assertEqual(self.pool.active,0)


class BusyResponseTests(unittest.IsolatedAsyncioTestCase):
    async def test_failed_ban_load_is_not_cached_as_an_empty_verified_list(self):
        from utils import dashboard_access
        from psycopg_pool import PoolTimeout
        with patch.object(dashboard_access,'_ban_cache_loaded',False), patch.object(dashboard_access,'_ban_cache',{'123':{'reason':'retained'}}), patch.object(dashboard_access.db_paths,'connect',side_effect=PoolTimeout('synthetic pool unavailable')):
            with self.assertRaises(PoolTimeout):await dashboard_access.load()
            self.assertFalse(dashboard_access._ban_cache_loaded)
            self.assertIn('123',dashboard_access._ban_cache)

    async def test_pool_timeout_is_a_bounded_unavailable_response_without_secret_details(self):
        from fastapi import FastAPI
        from psycopg_pool import PoolTimeout
        import httpx
        app=FastAPI()
        async def handler(request,error):return storage_errors.busy_response()
        app.add_exception_handler(PoolTimeout,handler)
        @app.get('/check')
        async def unavailable():raise PoolTimeout('PRIVATE connection detail')
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://fixture') as client:
            response=await client.get('/check')
        self.assertTrue(storage_errors.is_busy(PoolTimeout()))
        self.assertEqual(response.status_code,503)
        self.assertEqual(response.headers['retry-after'],'2')
        self.assertNotIn('PRIVATE',response.text)

    async def test_busy_requests_remain_unavailable_and_logs_are_bounded(self):
        from fastapi import FastAPI
        import httpx
        app=FastAPI()
        async def handler(request,error):return storage_errors.busy_response()
        app.add_exception_handler(sqlite3.OperationalError,handler)
        @app.get('/session-valid')
        def unavailable():raise sqlite3.OperationalError('database is locked')
        with patch.object(storage_errors,'_next_warning',0),patch.object(storage_errors,'_suppressed',0),patch.object(storage_errors.LOG,'warning') as warning:
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
                replies=await asyncio.gather(*(client.get('/session-valid') for _ in range(30)))
            self.assertEqual(warning.call_count,1)
            self.assertEqual(storage_errors._suppressed,29)
        for reply in replies:
            self.assertEqual(reply.status_code,503)
            self.assertEqual(reply.json()['code'],'storage_busy')
            self.assertNotIn('valid',reply.json())
            self.assertEqual(reply.headers['retry-after'],'2')
            self.assertEqual(reply.headers['cache-control'],'no-store')

    def test_other_operational_errors_are_not_reported_as_busy(self):
        self.assertTrue(storage_errors.is_busy(sqlite3.OperationalError('database table is locked')))
        self.assertFalse(storage_errors.is_busy(sqlite3.OperationalError('no such table: sessions')))
        self.assertFalse(storage_errors.is_busy(ValueError('database is locked')))


if __name__=='__main__':unittest.main()

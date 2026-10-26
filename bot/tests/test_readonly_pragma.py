"""Read-only metadata must not serialize images or bypass real data guards."""
import asyncio
from pathlib import Path
import sqlite3
import unittest
from unittest.mock import AsyncMock, patch

from test_dashboard_storage_contention import ImageAdapterTests, runtime, store


class PragmaTests(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = ImageAdapterTests.asyncSetUp

    def database(self):
        return sqlite3.connect(Path(self.temp.name)/'metadata.db')

    async def test_metadata_reads_keep_values_without_writer_locks_or_serialization(self):
        with self.database() as db:
            db.execute('CREATE TABLE people(id INTEGER PRIMARY KEY,name TEXT)')
            db.execute("INSERT INTO people VALUES(1,'retained')")
        writes=self.pool.writes
        with patch.object(store,'database_lock',wraps=store.database_lock) as lock:
            with self.database() as db:
                self.assertGreater(db.execute('PRAGMA schema_version').fetchone()[0],0)
                self.assertEqual(db.execute('PRAGMA main.table_info("people")').fetchall()[1][1],'name')
                self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],0)
                self.assertEqual(db.execute('SELECT name FROM people').fetchone()[0],'retained')
            self.assertEqual(lock.call_count,0)
        self.assertEqual(self.pool.writes,writes)
        self.assertEqual(self.pool.active,0)

    async def test_metadata_setters_still_commit_and_are_fresh_on_other_connections(self):
        with self.database() as db: db.execute('CREATE TABLE retained(value TEXT)')
        writes=self.pool.writes
        with self.database() as db: db.execute('PRAGMA user_version=91')
        self.assertGreater(self.pool.writes,writes)
        with self.database() as db: self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],91)
        self.assertEqual(self.pool.active,0)

    async def test_foreign_keys_are_connection_state_and_still_enforce_constraints(self):
        with self.database() as db:
            reads,writes=self.pool.reads,self.pool.writes
            db.execute('PRAGMA foreign_keys=ON')
            self.assertEqual(db.execute('PRAGMA foreign_keys').fetchone()[0],1)
            self.assertEqual((self.pool.reads,self.pool.writes),(reads,writes))
            db.execute('CREATE TABLE parent(id INTEGER PRIMARY KEY)')
            db.execute('CREATE TABLE child(id INTEGER PRIMARY KEY,parent_id INTEGER REFERENCES parent(id))')
            with self.assertRaises(sqlite3.IntegrityError): db.execute('INSERT INTO child VALUES(1,999)')
            db.execute('INSERT INTO parent VALUES(1)');db.execute('INSERT INTO child VALUES(1,1)')
        with self.database() as db:
            self.assertEqual(db.execute('SELECT * FROM child').fetchall(),[(1,1)])
            self.assertEqual(db.execute('PRAGMA foreign_keys').fetchone()[0],0)
        self.assertEqual(self.pool.active,0)

    async def test_bad_authoritative_image_is_not_accepted_as_schema_metadata(self):
        with self.database() as db:db.execute('CREATE TABLE people(id INTEGER)')
        runtime.release_image_cache()
        with patch.object(store,'read_image',return_value=b'corrupt'):
            with self.database() as db:
                with self.assertRaises(sqlite3.DatabaseError):db.execute('PRAGMA table_info(people)')
        self.assertEqual(self.pool.active,0)

    def test_conservative_classifier_does_not_turn_setters_or_unknown_commands_into_reads(self):
        for sql in ['PRAGMA user_version=1','PRAGMA user_version(1)','PRAGMA schema_version=2',
                    'PRAGMA optimize','PRAGMA wal_checkpoint','PRAGMA table_info(people); DELETE FROM people',
                    "PRAGMA table_info('people'); PRAGMA user_version=2"]:
            self.assertFalse(runtime.read_only_statement(sql),sql)
        for sql in ['PRAGMA schema_version','pragma main.table_info("people");',"PRAGMA index_list('people')",'PRAGMA foreign_key_list([child])']:
            self.assertTrue(runtime.read_only_statement(sql),sql)

    async def test_repeated_timer_and_todo_polling_never_remigrates_or_writes_images(self):
        from utils import timer_store,todo_store
        from utils.schema_once import SchemaOnce
        for module,field,read in [(timer_store,'TIMER_DB',timer_store.due),(todo_store,'DB_PATH',todo_store.due)]:
            with patch.object(module,field,str(Path(self.temp.name)/(module.__name__.split('.')[-1]+'.db'))),patch.object(module,'_schema',SchemaOnce()),patch.object(module,'_initialize_schema',wraps=module._initialize_schema) as initialize:
                self.assertEqual(await read(),[])
                writes=self.pool.writes
                for _ in range(8):self.assertEqual(await read(),[])
                self.assertEqual(initialize.await_count,1)
                self.assertEqual(self.pool.writes,writes)
        self.assertEqual(self.pool.active,0)

    async def test_schema_change_is_observed_and_failed_initialization_retries(self):
        from utils import timer_store
        from utils.schema_once import SchemaOnce
        path=str(Path(self.temp.name)/'timer-change.db')
        with patch.object(timer_store,'TIMER_DB',path),patch.object(timer_store,'_schema',SchemaOnce()):
            with patch.object(timer_store,'_initialize_schema',side_effect=RuntimeError('fixture unavailable')):
                with self.assertRaises(RuntimeError):await timer_store.due()
                self.assertIsNone(timer_store._schema._key)
            self.assertEqual(await timer_store.due(),[])
            with sqlite3.connect(path) as db:db.execute('CREATE TABLE unrelated(value INTEGER)')
            with patch.object(timer_store,'_initialize_schema',wraps=timer_store._initialize_schema) as initialize:
                self.assertEqual(await timer_store.due(),[])
                self.assertEqual(initialize.await_count,1)
        self.assertEqual(self.pool.active,0)


if __name__=='__main__':unittest.main()

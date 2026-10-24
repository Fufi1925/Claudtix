"""Real PostgreSQL regressions. ONLY a disposable Unix-socket server is allowed."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import time
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
os.environ['PYTHON_DOTENV_DISABLED']='1'
from database import store,runtime
from psycopg_pool import ConnectionPool


def main():
    p=argparse.ArgumentParser();p.add_argument('--socket',type=Path,required=True);p.add_argument('--output',type=Path,default=ROOT/'analysis/railway_optimization/postgres.json');args=p.parse_args()
    socket=args.socket.resolve()
    if not str(socket).startswith('/tmp/cloudtix-cost-postgres'):p.error('Only this task\'s disposable /tmp socket is permitted')
    started=time.perf_counter();results={}
    pool=ConnectionPool(f'host={socket} user=postgres dbname=postgres',min_size=0,max_size=4,timeout=10)
    with tempfile.TemporaryDirectory(prefix='cloudtix-pg-fixture-') as directory,patch.object(store,'scope',return_value='f'*64),patch.object(store,'pool',return_value=pool),patch.object(store,'routing_pool',return_value=pool),patch.dict(os.environ,{'DATA_DIR':directory}):
        try:
            with pool.connection() as db:
                # Refuse an already-populated/non-fixture database. Never DROP.
                if db.execute("SELECT to_regclass('public.cloudtix_storage_migrations')").fetchone()[0]:
                    raise RuntimeError('Use a fresh disposable PostgreSQL container; existing schema refused')
                store.ensure_schema(db)
                db.execute("INSERT INTO public.cloudtix_storage_migrations(scope,version,manifest) VALUES (%s,1,'{}')",(store.scope(),))
                db.execute('CREATE TABLE fixture_uploads(count INTEGER NOT NULL)')
                db.execute('INSERT INTO fixture_uploads VALUES(0)')
                db.execute('''CREATE FUNCTION fixture_count_upload() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN UPDATE fixture_uploads SET count=count+1;RETURN NEW; END $$''')
                db.execute('CREATE TRIGGER fixture_upload AFTER INSERT OR UPDATE ON public.cloudtix_state_files FOR EACH ROW EXECUTE FUNCTION fixture_count_upload()')
            with ThreadPoolExecutor(max_workers=12) as workers:
                list(workers.map(lambda _:store.save_file('fixture.json',b'{"fixture":true}'),range(100)))
            with pool.connection() as db:
                count=db.execute('SELECT count FROM fixture_uploads').fetchone()[0]
                assert count==1,count
                db.execute("UPDATE public.cloudtix_state_files SET payload='damaged'::bytea WHERE path='fixture.json'")
            store.save_file('fixture.json',b'{"fixture":true}')
            with pool.connection() as db:
                value=db.execute("SELECT payload,sha256 FROM public.cloudtix_state_files WHERE path='fixture.json'").fetchone()
                assert bytes(value[0])==b'{"fixture":true}' and value[1]==hashlib.sha256(bytes(value[0])).hexdigest()
            results['identical_files_100_parallel_saves_uploads']=count;results['same_hash_damaged_payload_repaired']=True

            source=sqlite3.connect(':memory:');source.execute('CREATE TABLE counter(value INTEGER)');source.execute('INSERT INTO counter VALUES(0)');source.commit();image=source.serialize();source.close()
            with store.transaction() as db:
                store.live_access_gate(db);store.database_lock(db,'fixture.db');store.write_image(db,'fixture.db',image)
            store.clear_routing_cache()
            assert store.routing_image('fixture.db')==image
            assert store.routing_image('fixture.db')==image
            results['verified_routing_warm_and_cold']=True
            runtime.release_image_cache()
            def increment(_):
                connection=runtime.Connection('fixture.db',Path(directory)/'fixture.db',timeout=10)
                try:
                    for _ in range(10):
                        connection.execute('BEGIN IMMEDIATE')
                        connection.execute('UPDATE counter SET value=value+1');connection.commit()
                finally:connection.close()
            with ThreadPoolExecutor(max_workers=8) as workers:list(workers.map(increment,range(8)))
            connection=runtime.Connection('fixture.db',Path(directory)/'fixture.db')
            try:
                assert connection.execute('SELECT value FROM counter').fetchone()[0]==80
                connection.execute('BEGIN IMMEDIATE');connection.execute('UPDATE counter SET value=9999');connection.rollback()
                assert connection.execute('SELECT value FROM counter').fetchone()[0]==80
            finally:connection.close()
            results['parallel_committed_increments_without_lost_updates']=80;results['rollback_preserves_committed_state']=True
            # A newly committed routing image must beat every previous cache.
            current=store.routing_image('fixture.db');probe=sqlite3.connect(':memory:');probe.deserialize(current)
            assert probe.execute('SELECT value FROM counter').fetchone()[0]==80;probe.close()
            results['routing_sees_new_commit']=True
            # Same-scope but bad remote pages must fail after cache eviction.
            with pool.connection() as db:db.execute("UPDATE public.cloudtix_sqlite_pages SET payload='corrupt'::bytea WHERE path='fixture.db' AND page=0")
            store.clear_routing_cache();runtime.release_image_cache()
            try:store.routing_image('fixture.db')
            except RuntimeError:results['corruption_rejected']=True
            else:raise AssertionError('Corrupt image accepted')
            with pool.connection() as db:
                results['postgres_version']=db.execute('SHOW server_version').fetchone()[0]
        finally:
            runtime.release_image_cache();store.clear_routing_cache();pool.close()
    results.update(wall_seconds=time.perf_counter()-started,boundary='real PostgreSQL in disposable --network none container; synthetic data; Unix socket only')
    args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(results,indent=2)+'\n');print(json.dumps(results))

if __name__=='__main__':main()

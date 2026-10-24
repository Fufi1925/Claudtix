"""Calibrate BEFORE/AFTER source with the identical synthetic local workload."""
import argparse
import asyncio
from contextlib import asynccontextmanager
import importlib.util
import gzip
import json
import os
from pathlib import Path
import sys
import tempfile
import time
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]


def main():
    p=argparse.ArgumentParser();p.add_argument('--source',type=Path,default=ROOT);p.add_argument('--output',type=Path,required=True);args=p.parse_args()
    source=args.source.resolve();output=args.output.resolve()
    allowed={'PATH':os.environ.get('PATH',os.defpath),'LANG':'C.UTF-8','PYTHON_DOTENV_DISABLED':'1'}
    os.environ.clear();os.environ.update(allowed)
    spec=importlib.util.spec_from_file_location('cost_lab',ROOT/'tools/cost_analysis/lab.py');lab=importlib.util.module_from_spec(spec);spec.loader.exec_module(lab);lab.ROOT=source
    result={};started=time.perf_counter()
    with tempfile.TemporaryDirectory(prefix='cloudtix-measure-') as directory:
        os.chdir(directory);os.environ['DATA_DIR']=directory;os.environ['PYTHON_DOTENV_DISABLED']='1'
        data=lab.fixtures();result['sqlite']=[lab.sqlite_benchmark(n,b) for n in (10,100,1000) for b in (1,10)]
        result['routing']=lab.routing_calibration();result['routing_warm']=lab.routing_calibration()
        result['storage_read']=lab.runtime_read_calibration();result['http']=lab.http_benchmark(data)
        # Match nginx's implemented compression level, not gzip's default 9.
        for name,payload in data.items():
            result['http']['units'][name]['gzip_body_bytes']=len(gzip.compress(payload,compresslevel=3,mtime=0))
        result['websocket']=[lab.websocket_benchmark(n) for n in (10,100,1000)];result['audio']=lab.audio_benchmark()
        async def storage_hot_paths():
            import aiosqlite
            from utils import team_operations as shifts,support_queue as support
            shifts.DB_PATH=str(Path(directory)/'shifts.db')
            original=aiosqlite.connect;trace=[]
            @asynccontextmanager
            async def traced(*args,**kwargs):
                async with original(*args,**kwargs) as db:
                    await db.set_trace_callback(trace.append);yield db
            async with shifts.connection() as db:await db.execute('SELECT count(*) FROM shift_sessions')
            metrics={}
            with patch.object(aiosqlite,'connect',traced),lab.measured(metrics):
                for _ in range(50):
                    async with shifts.connection() as db:await (await db.execute('SELECT count(*) FROM shift_sessions')).fetchone()
            metrics.update(connections=50,sqlite_statements=len(trace),ddl_statements=sum(sql.lstrip().upper().startswith(('CREATE ','ALTER ')) for sql in trace));result['schema_hot_path']=metrics
            async with original(str(Path(directory)/'support.db')) as db:
                await support.ensure_schema(db);await support.save(db,7,enabled=True,volume=51)
                trace=[];await db.set_trace_callback(trace.append);metrics={}
                with lab.measured(metrics):
                    for _ in range(20):
                        if hasattr(support,'get_many'):values=await support.get_many(db,range(1,131))
                        else:values={gid:await support.get(db,gid) for gid in range(1,131)}
                        assert len(values)==130 and values[7]['volume']==51
                metrics.update(cycles=20,guilds=130,sqlite_selects=sum(sql.startswith('SELECT * FROM support_queue') for sql in trace));result['support_settings_hot_path']=metrics
        asyncio.run(storage_hot_paths())
    result.update(source_root=str(source),wall_seconds=time.perf_counter()-started,boundary='identical offline microbenchmarks; source imports in temporary DATA_DIR; external socket/DNS guard; SQL bytes are recording-mock application payload, not PostgreSQL wire bytes')
    output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'output':str(output),'schema':result['schema_hot_path'],'support':result['support_settings_hot_path'],'routing_cold':result['routing']['request_sql_and_parameter_bytes'],'routing_warm':result['routing_warm']['request_sql_and_parameter_bytes']}))

if __name__=='__main__':main()

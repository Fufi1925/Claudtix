"""Compare actual logging listeners with a prior Git revision, without Discord IO.

Run with a sanitized environment; no bot/login or production store is used.
"""
import argparse,asyncio,importlib.util,json,os,subprocess,sys,tempfile,time,types
from pathlib import Path
from unittest.mock import AsyncMock,Mock,patch
root=Path(__file__).resolve().parents[2]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--baseline-ref',default='f31285862134d4d7b1da4bb96be119fe430852ec')
args=parser.parse_args()
revision=subprocess.check_output(['git','rev-parse','--verify','--end-of-options',args.baseline_ref+'^{commit}'],cwd=root,text=True).strip()
baseline_source=subprocess.check_output(['git','show',revision+':bot/cogs/commands/logging.py'],cwd=root,text=True)
sys.path.insert(0,str(root/'bot'))
for name in ('utils','cogs','cogs.commands'):
 package=types.ModuleType(name);package.__path__=[str(root/'bot'/name.replace('.','/'))];sys.modules[name]=package

def load(path,name):
 spec=importlib.util.spec_from_file_location(name,path);module=importlib.util.module_from_spec(spec);sys.modules[name]=module;spec.loader.exec_module(module);return module

async def measure(path,name):
 module=load(path,name)
 with tempfile.TemporaryDirectory() as folder:
  module.CONFIG_FILE=folder+'/config.json';module.LOGS_DIR=folder
  with patch.object(module.logger,'warning') as warnings,patch.object(module.logger,'error') as errors:
   cog=module.Logging(types.SimpleNamespace())
   await cog._config_task
   cog.config_cache[10]={'log_enabled':{'role_events':True},'log_channels':{'role_events':20}}
   cog._get_audit_log=AsyncMock(return_value=None)
   guild=types.SimpleNamespace(id=10,get_channel=lambda _:None,get_member=lambda _:None)
   role=types.SimpleNamespace(guild=guild,id=50,mention='<@&50>',color='default',mentionable=False)
   start=time.thread_time()
   for _ in range(1000):await cog.on_guild_role_create(role)
   cpu=time.thread_time()-start
   result={'events':1000,'main_thread_cpu_seconds':cpu,'audit_requests_mocked':cog._get_audit_log.await_count,'warning_messages':warnings.call_count,'errors':errors.call_count}
   await cog.cog_unload()
   return result

async def main():
 result={'boundary':'1000 identical role-create events with a deleted log destination; actual listeners/rendering, mocked audit network and warning sink, no Discord/production data; not whole-bot CPU or provider accounting'}
 baseline_path=Path('baseline_logging.py');baseline_path.write_text(baseline_source)
 result['baseline_commit']=revision
 result['before']=await measure(baseline_path,'cloudtix_logging_before')
 result['after']=await measure(root/'bot/cogs/commands/logging.py','cloudtix_logging_after')
 assert result['before']['audit_requests_mocked']==1000 and result['before']['warning_messages']==1000
 assert result['after']['audit_requests_mocked']==0 and result['after']['warning_messages']==1
 assert result['before']['errors']==result['after']['errors']==0
 print(json.dumps(result))

with tempfile.TemporaryDirectory() as directory:
 os.chdir(directory)
 asyncio.run(main())

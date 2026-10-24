"""Reproduce offline inventory, loopback calibration and accelerated scenarios."""
import argparse
import csv
import json
import os
from pathlib import Path
import resource
import subprocess
import sys
import time

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE))
from model import Config,suite


def limits():
 resource.setrlimit(resource.RLIMIT_CPU,(60,60))
 resource.setrlimit(resource.RLIMIT_FSIZE,(25*1024*1024,25*1024*1024))
 resource.setrlimit(resource.RLIMIT_NOFILE,(128,128))


def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--output',type=Path,default=ROOT/'analysis/railway_cost')
 p.add_argument('--billing-days',type=float,default=34,help='Observation interval supplied by the user; override for sensitivity runs')
 p.add_argument('--guilds',type=int,default=130);p.add_argument('--users',type=int,default=40)
 p.add_argument('--session-hours',type=float,default=2,help='ASSUMED active hours per dashboard user/day; concurrency duty cycle is unknown')
 p.add_argument('--voice-hours',type=float,default=8);p.add_argument('--voice-channels',type=int,default=1)
 p.add_argument('--volume-gb',type=float,default=0)
 args=p.parse_args()
 if args.billing_days<=0 or not 0<=args.guilds<=10000 or not 0<=args.users<=10000 or not 0<=args.session_hours<=24 or not 0<=args.voice_hours<=24 or not 0<=args.voice_channels<=100 or args.volume_gb<0:p.error('Arguments outside safe model ranges')
 output=args.output.resolve();output.mkdir(parents=True,exist_ok=True)
 # Do not inherit bot tokens, database credentials, provider/proxy variables or
 # production paths. Nothing in the application is started by this runner.
 environment={'PATH':os.defpath,'LANG':'C.UTF-8','PYTHON_DOTENV_DISABLED':'1','OPENBLAS_NUM_THREADS':'1'}
 for script,name in [('inventory.py','inventory.json'),('lab.py','calibration.json')]:
  subprocess.run([sys.executable,str(HERE/script),'--output',str(output/name)],cwd=ROOT,env=environment,check=True,timeout=90,preexec_fn=limits)
 calibration=json.loads((output/'calibration.json').read_text())
 config=Config(guilds=args.guilds,users=args.users,session_hours=args.session_hours,voice_hours=args.voice_hours,voice_channels=args.voice_channels,volume_gb=args.volume_gb,observed_billing_days=args.billing_days)
 started=time.perf_counter();result=suite(calibration,config)
 result['model_wall_seconds']=time.perf_counter()-started
 result['observation']={'provided_egress_gb':73.35,'provided_ram_gb_minutes':6629,'provided_cpu_vcpu_minutes':2031.9,'reported_cloudtix_usd':6.15,'reported_total_usd':6.26,'reported_status_service_usd':.11,'billing_days':args.billing_days,'billing_days_confirmed':args.billing_days==34,'user_supplied_guilds':130,'user_supplied_dashboard_users':40,'dashboard_session_duration_confirmed':False,'volume_gb':args.volume_gb,'volume_size_confirmed':False}
 result['prices']={'ram_usd_gb_month':10,'cpu_usd_vcpu_month':20,'egress_usd_gb':.05,'volume_usd_gb_month':.15,'month_minutes':43200,'gb_definition':'decimal 1e9 bytes'}
 critical=['bot/database/store.py','bot/database/runtime.py','bot/utils/custom_bots.py','bot/cogs/commands/supportqueue.py','bot/cogs/commands/team_operations.py','bot/cogs/commands/rp_assistant.py','dashboard/components/dashboard/rp-assistant-panel.tsx','tools/frontend.nginx.conf']
 import hashlib
 result['source_fingerprints']={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in critical}
 (output/'simulation.json').write_text(json.dumps(result,indent=2)+'\n')
 with (output/'scenarios.csv').open('w',newline='') as file:
  writer=csv.DictWriter(file,fieldnames=['events','users','mode','daily_egress_gb','monthly_egress_gb','http_requests','db_statements','network_30d_usd'],lineterminator='\n');writer.writeheader()
  for scenario in result['matrix']:
   for mode in ('before','after'):
    value=scenario[mode];projected=value['projected']
    writer.writerow({'events':scenario['events'],'users':scenario['users'],'mode':mode,'daily_egress_gb':projected['egress_first_24h_bytes']/1e9,'monthly_egress_gb':projected['egress_30d_bytes']/1e9,'http_requests':projected['http_requests'],'db_statements':projected['db_statements'],'network_30d_usd':value['cost_estimate']['network_30d_usd']})
 print(json.dumps({'output':str(output),'virtual_days_modeled':len(result['matrix'])*2+len(result['individual'])+len(result['sensitivity'])+3,'model_wall_seconds':result['model_wall_seconds'],'reference_daily_egress_gb':result['reference']['current_model']['projected']['egress_first_24h_bytes']/1e9,'no_deployments':True}))


if __name__=='__main__':main()

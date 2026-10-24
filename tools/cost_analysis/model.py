"""24-hour discrete-event workload model calibrated by lab.py, not a live bot."""
from collections import defaultdict
from dataclasses import asdict,dataclass,replace
import heapq
import json
import math
from pathlib import Path
import resource
import time

DAY=86400
GB=1_000_000_000

@dataclass
class Config:
 guilds:int=130
 users:int=40
 events:int=100
 session_hours:float=2
 hidden_fraction:float=.25
 shift_guilds:int=10
 rp_guilds:int=5
 voice_channels:int=1
 voice_hours:float=8
 custom_workers:int=0
 routing_latency_seconds:float=.05
 pg_request_byte_factor:float=1.0
 additional_writes_per_minute:float=0
 restarts_per_day:int=0
 backup_bytes:int=8*1024*1024
 volume_gb:float=0
 observed_billing_days:float=34
 outage_seconds:float=60

class Clock:
 """Bulk identical periodic ticks between fixed virtual-time boundaries."""
 def __init__(self):self.now=0;self.ticks=0
 def every(self,period,end,callback,*,start=0):
  count=max(0,math.floor((end-start)/period))
  if count:callback(count);self.ticks+=count
  self.now=max(self.now,end)

def retry_times(backoff,seconds=60):
 result=[];now=0.;attempt=0
 while now<seconds:
  result.append(now);now+=min(30,2**attempt) if backoff else .25;attempt+=1
 return result


def simulate(calibration,config,flags=frozenset()):
 start=time.perf_counter();cpu=time.process_time();clock=Clock();groups=defaultdict(lambda:defaultdict(float))
 units=calibration['http']['units'];read=calibration['storage_read']['warm'];routing=calibration['routing']
 db_unit=next(x for x in calibration['sqlite'] if x['events']==1000 and x['batch']==(10 if 'db_batch' in flags else 1))
 write_bytes=db_unit['sql_and_parameter_bytes']/1000;write_queries=db_unit['sql_statements']/1000
 def add(name,out=0,inc=0,n=1,http=0,queries=0,internal=False,oneoff=False,redundant=0,connections=0):
  row=groups[name];row['operations']+=n;row['http_requests']+=n*http;row['db_statements']+=n*queries;row['redundant_requests']+=redundant
  row['connections']+=connections
  prefix='internal_' if internal else 'oneoff_' if oneoff else ''
  row[prefix+'out_bytes']+=out*n;row[prefix+'in_bytes']+=inc*n
 def db_reads(name,n):
  add(name,out=read['request_sql_and_parameter_bytes']*config.pg_request_byte_factor,inc=100,n=n,queries=read['pg_statements'])
 def response(name,kind,n,internal=False):
  sample=units[kind];out=sample['response_bytes'];incoming=sample['request_bytes']
  if 'gzip' in flags or ('edge_gzip' in flags and sample['body_bytes']>=1024):out=sample['response_bytes']-sample['body_bytes']+sample['gzip_body_bytes']+24
  add(name,out=out,inc=incoming,n=n,http=1,internal=internal)
 def external_request(name,kind,n,body=0,upload=0):
  sample=units[kind];out=sample['request_bytes']+body+upload
  add(name,out=out,inc=sample['response_bytes'],n=n,http=1)

 # Main and each custom worker have a separate routing reader. Poll delay
 # follows query completion; +latency makes the nominal upper bound explicit.
 # Ownership guards reject snapshots older than 1s. A proposed 0.5s delay
 # leaves headroom at the modeled 50ms DB latency; 1s+latency would be unsafe.
 routing_period=(.5 if flags & {'background','routing_pacing'} else .2)+config.routing_latency_seconds
 route_unit=calibration.get('routing_warm',routing) if 'routing_cache' in flags else routing
 clock.every(routing_period,DAY,lambda n:add('routing_sql',out=(route_unit['request_sql_and_parameter_bytes']+6)*config.pg_request_byte_factor,inc=100 if 'routing_cache' in flags else routing['decoded_response_payload_bytes'],n=max(0,n-math.floor(config.outage_seconds/routing_period))*(1+config.custom_workers),queries=route_unit['sql_statements']+1))
 if 'routing_cache' in flags:
  # Initial miss, then each lease renewal can invalidate the digest cache.
  misses=(1+math.floor(DAY/5)*config.custom_workers)*(1+config.custom_workers)
  add('routing_changed_image',out=(routing['request_sql_and_parameter_bytes']-route_unit['request_sql_and_parameter_bytes'])*config.pg_request_byte_factor,inc=max(0,routing['decoded_response_payload_bytes']-100),n=misses,queries=routing['sql_statements']-route_unit['sql_statements'])
 # Read-only support settings are fetched for every guild, including idle ones.
 # Proposed cache retains settings refresh, at a 60s bound; saves invalidate it.
 clock.every(60 if 'api_cache' in flags else 10,DAY,lambda n:db_reads('support_settings_sql',n*(math.ceil(config.guilds/500) if 'bulk_support' in flags else config.guilds)))
 # Existing per-second checks while local voice plays: one SELECT per channel.
 clock.every(1,config.voice_hours*3600,lambda n:db_reads('voice_settings_sql',n*config.voice_channels*(1/5 if 'api_cache' in flags else 1)))
 # Actual shift maintain loop: GET message then edit, each 15s. Stable fixture
 # changes every 5 minutes under the proposal, not a disabled feature.
 shift_ticks=math.floor(DAY/15)*config.shift_guilds
 change_ticks=math.floor(DAY/300)*config.shift_guilds
 edits=change_ticks if 'request_dedupe' in flags else shift_ticks
 external_request('discord_panel_get','discord_get',config.shift_guilds if 'verified_partial' in flags else 0 if 'discord_efficiency' in flags else shift_ticks)
 external_request('discord_panel_edit','small',edits,body=units['discord_edit']['body_bytes'])
 db_reads('shift_panel_sql',shift_ticks*3)
 groups['discord_panel_edit']['redundant_requests']=max(0,edits-change_ticks)
 # RP cursor checks visit configured guilds each maintain tick; this model
 # assumes one cursor read each, not every possible module/function call.
 clock.every(15 if 'background' in flags else 3,DAY,lambda n:db_reads('rp_scan_sql',n*config.rp_guilds))
 lease_writes=math.floor(DAY/5)*config.custom_workers
 periodic_writes=config.additional_writes_per_minute*1440
 # Only modeled events are persisted; the benchmark separately tests all
 # 10/100/1000 logged events. Real handler write fraction is unknown.
 event_writes=config.events*.5*2
 add('sqlite_page_writes',out=write_bytes*config.pg_request_byte_factor,inc=100,n=event_writes,queries=write_queries)
 # Never batch ownership heartbeats or unknown correctness-critical writes.
 raw_write=next(x for x in calibration['sqlite'] if x['events']==1000 and x['batch']==1)
 add('sqlite_lease_and_other_writes',out=raw_write['sql_and_parameter_bytes']/1000*config.pg_request_byte_factor,inc=100,n=lease_writes+periodic_writes,queries=raw_write['sql_statements']/1000)
 # Current runtime already pools PG (4 normal + 1 routing). Do not invent
 # another pooling saving in a steady-state baseline that already has it.
 add('pg_pool_connections',connections=5)

 # Active session, one visible module + shell/header/auth/public-footer reads.
 duration=config.session_hours*3600
 panel_requests=math.floor(duration/(30 if 'polling' in flags else 15))*config.users
 shell_requests=math.floor(duration/30)*2*config.users
 if 'polling' in flags:
  panel_requests*=1-config.hidden_fraction;shell_requests*=1-config.hidden_fraction
 response('dashboard_module','overview',panel_requests)
 response('dashboard_shell','small',shell_requests+duration/60*4*config.users)
 # Separate public status service polls the MAIN service every 30s.
 # Small synthetic responses with the actual overview schema; not 8KiB rosters.
 response('status_service_responses','status_report',DAY/30)
 response('status_service_health','small',DAY/30)
 db_reads('status_service_sql',3*DAY/30)
 http_requests=panel_requests+shell_requests+duration/60*4*config.users
 # BFF and Bot API share the container: count loopback separately, once per
 # call, never as another external billable response.
 response('loopback_proxy','overview',http_requests,internal=True)
 db_reads('dashboard_sql',http_requests*(2 if flags & {'api_cache','session_once'} else 3))
 # Two cold page loads per active user are an explicit assumption. A browser
 # playing an animated GIF does NOT fetch every animation frame again.
 asset_bytes=3_030_097+591_793+250*1024
 if 'hashed_assets' in flags:
  # Credit one avoided full GIF load per day only; JS was already hashed by
  # Next and is NOT credited as a newly implemented saving. Actual immutable
  # URLs can last across days; the reference cold-load assumption is uncertain.
  add('web_assets',out=3_030_097+591_793+2*250*1024,inc=300,n=config.users,http=1)
 else:add('web_assets',out=asset_bytes,inc=300,n=config.users*(1 if 'avoid_transfers' in flags else 2),http=1)
 # Representative public exports: rare downloads, not constant polling.
 response('large_json_export','large_roster',math.floor(config.users/10))
 add('file_downloads',out=4*1024*1024,inc=300,n=math.floor(config.users/10),http=1)

 # Replies are distinct from inbound Discord gateway events.
 external_request('discord_event_reply','small',config.events*.3,body=units['discord_edit']['body_bytes'])
 external_request('discord_attachment_upload','small',config.events*.05,upload=43_300)
 # Prompt contents are synthetic. Current ticket AI already bounds retries.
 external_request('llm_prompts','ai',config.events*.02)
 add('roblox_lookup',out=350,inc=650,n=config.events*.15,http=1)
 ws=calibration['websocket'][-1]
 add('gateway_events',inc=ws['event_frame_in_bytes'],n=config.events)
 clock.every(45,DAY,lambda n:add('gateway_heartbeat',out=ws['heartbeat_out_bytes'],inc=11,n=n))
 clock.every(30,DAY,lambda n:add('gateway_presence',out=ws['presence_frame_out_bytes'],inc=0,n=n))
 add('gateway_initial',out=1800,inc=3000,oneoff=True)

 # Voice is genuine service-originated egress. One ongoing voice connection
 # carries a stream; it is not multiplied by listener count.
 voice=calibration['audio']['variants']['64' if 'voice_64' in flags else '128']
 add('support_voice',out=voice['projected_ip_bytes_per_second'],n=config.voice_channels*config.voice_hours*3600)
 # Cold-start backup is one-off. Daily/monthly totals must not multiply this
 # one-off 30 times. Known extra recovery restarts are a separate parameter.
 add('startup_backup',out=config.backup_bytes,inc=config.backup_bytes,oneoff=True)
 add('restart_backups',out=config.backup_bytes,inc=config.backup_bytes,n=config.restarts_per_day)
 # Local network microbenchmark cannot measure real external TLS. This
 # separate overhead estimate is explicitly labeled, with a 0..4KiB range.
 # Discord.py and the current PG adapter already retain their connections.
 # Only per-question httpx clients and Roblox clients are candidates here.
 attempts=sum(groups[name]['http_requests'] for name in ('llm_prompts','roblox_lookup'))
 tls_connects=max(2,attempts*.05) if 'http_reuse' in flags else attempts
 add('assumed_tls_setup',out=1536,n=tls_connects,connections=tls_connects)
 # Failure episode: 60 virtual seconds. Current routing poll has no exponential
 # failure wait. These query attempts are modeled, not another historical fact.
 retries=retry_times('backoff' in flags,config.outage_seconds)
 if 'routing_backoff' in flags:
  retries=[];now=0;failures=0
  while now<config.outage_seconds:
   retries.append(now);failures=min(4,failures+1);now+=min(5,.5*2**failures)
 add('routing_error_retry',out=routing['request_sql_and_parameter_bytes']*config.pg_request_byte_factor,inc=100,n=len(retries)*(1+config.custom_workers),queries=routing['sql_statements'],redundant=max(0,len(retries)-1))

 recurring=sum(r.get('out_bytes',0) for r in groups.values());once=sum(r.get('oneoff_out_bytes',0) for r in groups.values())
 ingress=sum(r.get('in_bytes',0)+r.get('oneoff_in_bytes',0) for r in groups.values())
 internal=sum(r.get('internal_out_bytes',0)+r.get('internal_in_bytes',0) for r in groups.values())
 # Hold observed memory/CPU usage rate fixed. Accelerated harness CPU/RSS
 # cannot establish the steady-state production resource savings.
 d=config.observed_billing_days
 fixed_daily=(6629/43200*10+2031.9/43200*20)/d
 net_day=(recurring+once)/GB*.05;net_month=(recurring*30+once)/GB*.05
 total_http=sum(row['http_requests'] for row in groups.values())
 internal_http=groups['loopback_proxy']['http_requests']
 return {'config':asdict(config),'flags':sorted(flags),'virtual_seconds':DAY,'virtual_periodic_ticks':clock.ticks,'category':dict(groups),
  'projected':{'recurring_egress_per_hour_bytes':recurring/24,'recurring_egress_24h_bytes':recurring,'oneoff_egress_bytes':once,'egress_first_24h_bytes':recurring+once,'egress_30d_bytes':recurring*30+once,'ingress_first_24h_bytes':ingress,'internal_loopback_bytes':internal,'http_requests':total_http,'http_requests_per_virtual_minute':total_http/1440,'external_http_requests':total_http-internal_http,'external_http_requests_per_virtual_minute':(total_http-internal_http)/1440,'internal_http_requests':internal_http,'db_statements':sum(row['db_statements'] for row in groups.values()),'redundant_requests':sum(row['redundant_requests'] for row in groups.values()),'external_http_response_average_bytes':sum(r.get('out_bytes',0) for k,r in groups.items() if k in ('dashboard_module','dashboard_shell','large_json_export'))/max(1,panel_requests+shell_requests+duration/60*4*config.users+math.floor(config.users/10))},
  'cost_estimate':{'network_first_24h_usd':net_day,'network_30d_usd':net_month,'ram_cpu_daily_usd_assuming_observation_days':fixed_daily,'first_24h_usd_excluding_volume':net_day+fixed_daily,'thirty_days_usd_excluding_volume':net_month+30*fixed_daily,'volume_30d_usd':config.volume_gb*.15,'warning':'scenario, NOT attribution of historical 73.35GB; RAM/CPU rate held fixed over the supplied observation interval; active users/time and workload frequencies remain assumptions'},
  'harness_measurement':{'wall_seconds':time.perf_counter()-start,'cpu_seconds':time.process_time()-cpu,'process_peak_rss_bytes':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss*1024,'meaning':'model computation only; never extrapolate this RSS/CPU to full bot uptime'}}

FLAGS={'api_cache','request_dedupe','polling','discord_efficiency','db_batch','db_pool','http_reuse','gzip','avoid_transfers','backoff','background'}

def suite(calibration,config):
 result={'measurement_boundary':'ALL 24h/30d traffic here is model projection from local calibration and explicit frequencies; not measured Railway traffic','reference':{},'matrix':[],'sensitivity':[]}
 result['reference']['current_model']=simulate(calibration,config)
 result['reference']['optimized_model']=simulate(calibration,config,FLAGS)
 result['individual']={flag:simulate(calibration,config,{flag}) for flag in sorted(FLAGS)}
 result['voice_quality_candidate']=simulate(calibration,config,FLAGS|{'voice_64'})
 for events in (10,100,1000):
  for users in (1,5,20,40):
   cfg=replace(config,events=events,users=users)
   result['matrix'].append({'events':events,'users':users,'before':simulate(calibration,cfg),'after':simulate(calibration,cfg,FLAGS)})
 for name,field,values in [('voice_24h','voice_channels',(0,1,5)),('custom_workers','custom_workers',(0,1,5)),('write_pressure','additional_writes_per_minute',(0,12,120)),('guild_count','guilds',(10,130,1000)),('dashboard_hours','session_hours',(2,8,24)),('pg_byte_proxy','pg_request_byte_factor',(.5,1,2))]:
  for value in values:
   cfg=replace(config,**{field:value})
   if name=='voice_24h':cfg=replace(cfg,voice_hours=24)
   result['sensitivity'].append({'dimension':name,'value':value,'result':simulate(calibration,cfg)})
 return result

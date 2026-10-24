"""Project only the changes implemented on perf/railway-optimization."""
import csv
from dataclasses import replace
import hashlib
import json
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools/cost_analysis'))
from model import Config,simulate

IMPLEMENTED={'bulk_support','routing_cache','routing_pacing','request_dedupe','verified_partial',
             'polling','session_once','edge_gzip','hashed_assets','http_reuse','routing_backoff'}


def main():
    output=ROOT/'analysis/railway_optimization'
    before=json.loads((output/'before.json').read_text());after=json.loads((output/'after.json').read_text())
    old=json.loads((ROOT/'analysis/railway_cost/simulation.json').read_text())
    config=Config(**old['reference']['current_model']['config'])
    # Same 8174-byte fixture through the actual nginx level-3 filter. Other
    # untested large bodies retain a level-3 estimate, explicitly not wire data.
    edge=json.loads((output/'nginx.json').read_text())
    assert edge['uncompressed_body_bytes']==after['http']['units']['overview']['body_bytes']
    after['http']['units']['overview']['gzip_body_bytes']=edge['gzip']['body_bytes']/edge['gzip']['requests']
    a=simulate(before,config);b=simulate(after,config,IMPLEMENTED)
    assert abs(a['projected']['egress_30d_bytes']-old['reference']['current_model']['projected']['egress_30d_bytes'])<1
    # Critical heartbeats/write timing never receives a hypothetical batch gain.
    for workers in (0,1,5):
        x=simulate(before,replace(config,custom_workers=workers));y=simulate(after,replace(config,custom_workers=workers),IMPLEMENTED)
        assert x['category']['sqlite_lease_and_other_writes']==y['category']['sqlite_lease_and_other_writes']
    result={'baseline_commit':old['source_fingerprints'] and '03af2b1792e65ba0fe1d6d22e86c1be6822d70c0',
            'branch':'perf/railway-optimization','meaning':'24h/30d MODEL; calibrated against actual source/microbenchmarks; not production attribution or an end-to-end bot benchmark',
            'implemented_flags':sorted(IMPLEMENTED),'before':a,'after':b,'matrix':[],'individual':{}}
    for flag in sorted(IMPLEMENTED):result['individual'][flag]=simulate(after,config,{flag})
    for events in (10,100,1000):
        for users in (1,5,20,40):
            cfg=replace(config,events=events,users=users)
            result['matrix'].append({'events':events,'users':users,'before':simulate(before,cfg),'after':simulate(after,cfg,IMPLEMENTED)})
    result['sensitivity']=[]
    for dimension,field,values in [('dashboard_hours','session_hours',(2,8,24)),('pg_byte_proxy','pg_request_byte_factor',(.5,1,2)),('voice_24h','voice_channels',(0,1,5))]:
        for value in values:
            cfg=replace(config,**{field:value})
            if dimension=='voice_24h':cfg=replace(cfg,voice_hours=24)
            result['sensitivity'].append({'dimension':dimension,'value':value,'before':simulate(before,cfg),'after':simulate(after,cfg,IMPLEMENTED)})
    paths=subprocess.check_output(['git','diff','--name-only','-z'],cwd=ROOT).decode().split('\0')
    paths += ['bot/utils/http_clients.py','bot/utils/voice_traffic.py','dashboard/lib/visible-polling.ts','dashboard/lib/private-json-validator.ts','dashboard/lib/brand-asset-manifest.json']
    # Stable after committing too: git diff alone no longer lists these then.
    paths += ['bot/database/store.py','bot/database/runtime.py','bot/utils/custom_bots.py','bot/utils/support_queue.py','bot/cogs/commands/supportqueue.py','bot/utils/team_operations.py','bot/cogs/commands/team_operations.py','bot/utils/ticket_ai.py','bot/utils/rp_assistant.py','bot/core/universitybot.py','bot/api/server.py','dashboard/app/api/bot/[...path]/route.ts','dashboard/app/dashboard/layout.tsx','dashboard/components/dashboard/rp-assistant-panel.tsx','dashboard/components/home/cloudtix-homepage.tsx','dashboard/lib/brand.ts','dashboard/next.config.js','tools/frontend.nginx.conf']
    result['modified_source_sha256']={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in paths if name and (ROOT/name).is_file()}
    result['conservative_exclusions']=['No savings credited to private ETags: hit ratio unknown','No savings credited to state-file dedupe: frequency/size unknown','No savings credited to removed schema work: absent from original model','No reduction in audio bitrate or active audio','No log batching, no delayed leases','RAM/CPU costs held fixed at historical 34-day rate','Asset benefit depends on originally assumed two cold GIF loads; one remaining full load per user/day, not an assumed permanent cache hit','RP-style module modeled; results vary with the actual module mix','SQL byte proxy is not PostgreSQL/TLS wire data']
    (output/'comparison.json').write_text(json.dumps(result,indent=2)+'\n')
    with (output/'comparison.csv').open('w',newline='') as file:
        writer=csv.writer(file,lineterminator='\n');writer.writerow(['events','users','mode','egress_first_24h_gb','egress_30d_gb','external_http_requests','pg_statements','total_30d_usd_excluding_volume_status'])
        for row in result['matrix']:
            for mode in ('before','after'):
                value=row[mode];p=value['projected'];writer.writerow([row['events'],row['users'],mode,p['egress_first_24h_bytes']/1e9,p['egress_30d_bytes']/1e9,p['external_http_requests'],p['db_statements'],value['cost_estimate']['thirty_days_usd_excluding_volume']])
    print(json.dumps({'before_gb_30d':a['projected']['egress_30d_bytes']/1e9,'after_gb_30d':b['projected']['egress_30d_bytes']/1e9,'reduction_percent':100*(1-b['projected']['egress_30d_bytes']/a['projected']['egress_30d_bytes']),'before_http':a['projected']['external_http_requests'],'after_http':b['projected']['external_http_requests']}))

if __name__=='__main__':main()

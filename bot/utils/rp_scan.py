"""Durable scan controls and truthful source/message progress; no history counting pass."""
import time
import uuid
from datetime import datetime,timezone,timedelta
import discord
from utils import rp_store as store,rp_parser as parser,rp_assistant as service


def boundary():
    # Finish a fixed historical window. Later live messages cannot extend it.
    return str(discord.utils.time_snowflake(datetime.now(timezone.utc)-timedelta(milliseconds=1),high=True))


async def prepare(gid,config,action):
    cursors=[await store.cursor(gid,s['channel_id'],version=parser.source_version(s)) for s in config['sources']]
    new_run=action=='restart' or (action=='start' and all(c['finished_at'] for c in cursors))
    run_id=uuid.uuid4().hex[:10];now=time.time();target=boundary()
    for source,old in zip(config['sources'],cursors):
        cid=source['channel_id']
        if action=='pause':
            await store.checkpoint(gid,cid,state='paused',retry_at=0)
            continue
        if action=='restart':old=await store.cursor(gid,cid,reset=True,version=parser.source_version(source))
        if new_run or not old['target_id']:
            await store.checkpoint(gid,cid,state='queued',scan_id=run_id,target_id=target,started_at=now,finished_at=0,error='',retry_at=0,failures=0)
        else:
            await store.checkpoint(gid,cid,state='synced' if old['finished_at'] else 'queued',error='',retry_at=0,failures=0)


def snapshot(guild,config,cursors,*,available=True,automatic=None):
    existing={row['channel_id']:row for row in cursors}
    readable={s['channel_id'] for s in service.readable_sources(guild,config)}
    rows=[]
    for source in config['sources']:
        cid=source['channel_id'];channel=guild.get_channel(int(cid))
        row=dict(existing.get(cid) or dict(channel_id=cid,state='not_started',count=0,error='',updated_at=0))
        row.update(kind=source['kind'],name=channel.name if channel else cid,readable=cid in readable)
        row['completed']=bool(row.get('finished_at'))
        rows.append(row)
    blocked=''
    if not service.premium(guild.id):blocked=service.text(guild.id,'premium')
    elif not config['enabled']:blocked=service.text(guild.id,'disabled')
    elif not service.guild_modules.is_enabled(guild.id,'rp-assistant'):blocked=service.text(guild.id,'disabled')
    elif not rows and automatic is None:blocked=service.text(guild.id,'scan_sources')
    elif any(not r['readable'] for r in rows):blocked=service.problem_text(guild.id,('source_access',', '.join(r['name'] for r in rows if not r['readable'])))
    elif not available:blocked=service.text(guild.id,'busy')
    states={row['state'] for row in rows}
    completed=sum(row['completed'] for row in rows)
    state='blocked' if blocked else 'running' if 'running' in states else 'retry' if 'retry' in states else 'paused' if 'paused' in states else 'complete' if rows and completed==len(rows) else 'queued' if states.intersection({'queued','running'}) else 'ready'
    if not blocked and state=='running' and completed==len(rows):state='live'
    integrated=int(automatic is not None)
    integrated_complete=int(bool(automatic and automatic['state']=='synced'))
    if not blocked and not rows and integrated:state='live' if integrated_complete else 'queued'
    elif not blocked and state=='complete' and integrated and not integrated_complete:state='queued'
    return rows,dict(state=state,total_sources=len(rows)+integrated,completed_sources=completed+integrated_complete,
        processed_messages=sum(row['count'] for row in rows),processed_batches=sum(row.get('pages',0) for row in rows),
        active_sources=sum(row['state']=='running' for row in rows),paused_sources=sum(row['state']=='paused' for row in rows),
        failed_sources=sum(row['state']=='retry' for row in rows),
        started_at=min((row.get('started_at',0) for row in rows if row.get('started_at')),default=0),
        finished_at=max((row.get('finished_at',0) for row in rows),default=0) if rows and completed==len(rows) else 0,
        updated_at=max((row.get('updated_at',0) for row in rows),default=0),
        can_start=not bool(blocked),blocked_reason=blocked,live_enabled=bool(service.premium(guild.id) and config['enabled'] and service.guild_modules.is_enabled(guild.id,'rp-assistant') and available))

"""Real restore logic against synthetic Discord objects and temporary databases."""
import asyncio
import copy
import json
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import patch, AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import discord
# Unit scope: load the real utility modules without starting unrelated bot cogs.
import types
pkg = types.ModuleType("utils")
pkg.__path__ = [str(Path(__file__).resolve().parents[1] / "utils")]
sys.modules.setdefault("utils", pkg)
from utils import backup_fill as fill, backup_runner as runner

GID = 100000000000000001

class Role:
    def __init__(self, guild, id, name, position=1, permissions=0, managed=False):
        self.guild, self.id, self.name, self.position = guild, id, name, position
        self.permissions = discord.Permissions(permissions)
        self.managed, self.colour, self.hoist, self.mentionable = managed, discord.Colour.default(), False, False
        self.edits = []
    def is_default(self): return self.id == GID
    def __hash__(self): return hash(self.id)
    def __eq__(self, other): return self.id == getattr(other, 'id', None)
    async def edit(self, **kwargs):
        self.edits.append(kwargs)
        for key, value in kwargs.items():
            if key != 'reason': setattr(self, key, value)
        return self
    async def delete(self, **kwargs): raise AssertionError('Fill must never delete roles')

class Channel:
    def __init__(self, id, name, kind=0, category=None, overwrites=None, position=0):
        self.id, self.name, self.type = id, name, NS(value=kind)
        self.category, self.category_id = category, getattr(category,'id',None)
        self.overwrites, self.position, self.edits = overwrites or {}, position, []
    async def edit(self, **kwargs):
        self.edits.append(kwargs)
        for key,value in kwargs.items():
            if key != 'reason': setattr(self,key,value)
        return self
    async def delete(self, **kwargs): raise AssertionError('Fill must never delete channels')

class Guild:
    def __init__(self):
        self.id=GID
        self.default_role = Role(self,GID,'@everyone',0)
        self.botrole=Role(self,900000000000000009,'Bot',50,managed=True)
        self.roles=[self.default_role,self.botrole]
        self.channels=[]
        self.me=NS(roles=[self.default_role,self.botrole],top_role=self.botrole)
        self.counter=800000000000000000
        self.reads=[]
        self.created=[]
    async def fetch_roles(self): self.reads.append('roles'); return self.roles[:]
    async def fetch_channels(self): self.reads.append('channels'); return self.channels[:]
    def get_member(self, id): return None
    async def fetch_member(self,id): return NS(id=id)
    async def create_role(self, **kw):
        self.counter+=1
        r=Role(self,self.counter,kw['name'],permissions=kw['permissions'].value)
        for k in ['colour','hoist','mentionable']:setattr(r,k,kw[k])
        self.roles.append(r);self.created.append(r);return r
    async def create_category(self, **kw):return await self._channel(4,kw)
    async def create_text_channel(self, **kw):return await self._channel(5 if kw.get('news') else 0,kw)
    async def create_voice_channel(self, **kw):return await self._channel(2,kw)
    async def create_stage_channel(self, **kw):return await self._channel(13,kw)
    async def create_forum(self, **kw):return await self._channel(16 if kw.get('media') else 15,kw)
    async def _channel(self,kind,kw):
        self.counter+=1
        c=Channel(self.counter,kw['name'],kind,kw.get('category'),kw.get('overwrites'),kw.get('position',0))
        c.kw=kw;self.channels.append(c);self.created.append(c);return c

ROLE=110000000000000001
CAT=120000000000000001
CHAT=130000000000000001

def payload():
    return {'_backup_identity':{'guild_id':str(GID),'default_role_permissions':'0','roles':[]},
      'roles':[{'id':str(ROLE),'name':'Team','permissions':['send_messages'],'position':5}],
      'categories':[{'id':str(CAT),'name':'Team','position':1,'overwrites':[]}],
      'channels':[{'id':str(CHAT),'name':'staff','kind':'text','category_id':str(CAT),'category':'Team','position':2,
        'overwrites':[{'target_id':str(ROLE),'target_type':'role','allow_value':str(discord.Permissions(view_channel=True).value),'deny_value':'0'}]}]}

class Tests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.pause=patch.object(runner,'PAUSE',0);self.pause.start()
    async def asyncTearDown(self): self.pause.stop()
    async def test_fill_keeps_extras_and_is_repeatable(self):
        g=Guild();extra=Role(g,200000000000000001,'Extra',3);g.roles.append(extra)
        othercat=Channel(200000000000000002,'Other',4);unrelated=Channel(200000000000000003,'staff',0,othercat)
        g.channels += [othercat,unrelated]
        report=await runner.stelle_wieder_her(None,g,payload(),modus='auffuellen',mit_einstellungen=False)
        self.assertEqual(report['erstellt'],{'rollen':1,'kategorien':1,'kanaele':1})
        self.assertIn(extra,g.roles);self.assertIn(unrelated,g.channels)
        new=[x for x in g.created if isinstance(x,Channel) and x.type.value==0][0]
        role=[r for r in g.roles if r.name=='Team'][0]
        self.assertTrue(new.overwrites[role].view_channel)
        self.assertEqual(new.category.name,'Team');self.assertEqual(role.position,5)
        again=await runner.stelle_wieder_her(None,g,payload(),modus='auffuellen',mit_einstellungen=False)
        self.assertEqual(sum(again['erstellt'].values()),0)
        self.assertIn('roles',g.reads);self.assertIn('channels',g.reads)
    async def test_refresh_keeps_names_positions_and_extra_overwrites(self):
        g=Guild();p=payload();r=Role(g,ROLE,'Renamed',7);extra=Role(g,ROLE+1,'Extra',2)
        g.roles += [r,extra]
        c=Channel(CAT,'Renamed category',4)
        chat=Channel(CHAT,'new-name',0,c,{extra:discord.PermissionOverwrite(view_channel=False),r:discord.PermissionOverwrite(send_messages=False)})
        g.channels += [c,chat]
        result=await fill.fill(None,g,p,refresh_permissions=True)
        self.assertEqual(r.name,'Renamed');self.assertEqual(r.position,7)
        self.assertTrue(r.permissions.send_messages)
        self.assertEqual(chat.name,'new-name');self.assertFalse(chat.overwrites[extra].view_channel)
        self.assertTrue(chat.overwrites[r].view_channel);self.assertIsNone(chat.overwrites[r].send_messages)
        self.assertEqual(result['aufgefrischt']['rollen'],1)
    async def test_refresh_off_does_not_edit_existing(self):
        g=Guild();r=Role(g,ROLE,'Team',3);g.roles.append(r)
        c=Channel(CAT,'Team',4);chat=Channel(CHAT,'staff',0,c);g.channels += [c,chat]
        await fill.fill(None,g,payload())
        self.assertFalse(r.edits);self.assertFalse(chat.edits);self.assertFalse(c.edits)
    async def test_protected_role_does_not_block_other_items(self):
        g=Guild();r=Role(g,ROLE,'Team',100);g.roles.append(r)
        result=await fill.fill(None,g,payload(),refresh_permissions=True)
        self.assertFalse(r.edits)
        self.assertEqual(result['erstellt']['kanaele'],1)
        self.assertIn('höchsten Bot-Rolle',' '.join(result['fehler']))
    async def test_duplicate_role_names_keep_id_references(self):
        g=Guild();p=payload();r=Role(g,ROLE,'Team',3);g.roles.append(r)
        p['roles'].append({**p['roles'][0],'id':str(ROLE+1),'position':6})
        p['channels'][0]['overwrites'][0]['target_id']=str(ROLE+1)
        result=await fill.fill(None,g,p)
        self.assertEqual(result['erstellt']['rollen'],1)
        newrole=[r for r in g.created if isinstance(r,Role)][0]
        chat=[c for c in g.created if isinstance(c,Channel) and c.type.value==0][0]
        self.assertIn(newrole,chat.overwrites);self.assertNotIn(r,chat.overwrites)
    async def test_missing_permission_target_never_creates_public_channel(self):
        g=Guild();p=payload();p['channels'][0]['overwrites'][0]['target_id']='999999999999999999'
        result=await fill.fill(None,g,p)
        self.assertEqual(result['erstellt']['kanaele'],0)
        self.assertGreater(result['fehler_gesamt'],0)
    async def test_settings_fill_preserves_rows_and_remaps_nested_ids(self):
        import aiosqlite
        from utils import template_scan
        g=Guild();p=payload()
        with tempfile.TemporaryDirectory() as temp:
            dbpath=str(Path(temp)/'test.db')
            async with aiosqlite.connect(dbpath) as db:
                await db.execute('CREATE TABLE config (guild_id INTEGER, name TEXT, role_id TEXT, data TEXT, PRIMARY KEY(guild_id,name))')
                await db.execute('INSERT INTO config VALUES (?,?,?,?)',(GID,'existing','keep','keep'))
                await db.commit()
            p['features']={'filltest':{'tables':{'config':[{'guild_id':GID,'name':'existing','role_id':str(ROLE),'data':'overwrite'}, {'guild_id':GID,'name':'new','role_id':str(ROLE),'data':json.dumps({'channels':[str(CHAT)]})}]}}}
            with patch.dict(template_scan.FEATURE_TABLES,{'filltest':('Test',dbpath,('config',))}):
                result=await fill.fill(None,g,p,settings=True)
            async with aiosqlite.connect(dbpath) as db:
                rows=await (await db.execute('SELECT name,role_id,data FROM config ORDER BY name')).fetchall()
            self.assertEqual(rows[0],('existing','keep','keep'))
            self.assertNotEqual(rows[1][1],str(ROLE));self.assertNotEqual(json.loads(rows[1][2])['channels'][0],str(CHAT))
            self.assertTrue(result['einstellungen'])
    async def test_legacy_ambiguous_names_are_reported(self):
        g=Guild();g.roles += [Role(g,ROLE,'Team'),Role(g,ROLE+1,'Team')]
        p=payload();p['roles'][0].pop('id');p['channels'][0]['overwrites']=[{'role':'Team','allow':['view_channel'],'deny':[]}]
        result=await fill.fill(None,g,p)
        self.assertEqual(result['erstellt']['rollen'],0);self.assertEqual(result['erstellt']['kanaele'],0)
        self.assertIn('mehrfach',' '.join(result['fehler']))
    async def test_uncached_member_overwrites_survive_refresh(self):
        g=Guild();r=Role(g,ROLE,'Team');g.roles.append(r)
        cat=Channel(CAT,'Team',4);chat=Channel(CHAT,'staff',0,cat)
        member_id=999000000000000001
        chat._overwrites=[NS(id=member_id,type=1,allow=0,deny=discord.Permissions(view_channel=True).value)]
        g.channels += [cat,chat]
        await fill.fill(None,g,payload(),refresh_permissions=True)
        member=next(t for t in chat.overwrites if t.id==member_id)
        self.assertFalse(chat.overwrites[member].view_channel)
    async def test_private_identity_preserves_permission_masks(self):
        g=Guild();r=Role(g,ROLE,'Team',permissions=discord.Permissions(send_messages=True).value);g.roles.append(r)
        cat=Channel(CAT,'Team',4);chat=Channel(CHAT,'staff',0,cat)
        chat._overwrites=[NS(id=999000000000000001,type=1,allow=0,deny=discord.Permissions(view_channel=True).value)]
        g.channels += [cat,chat];g.categories=[cat]
        p=payload()
        with patch.object(discord,'Role',Role):
            fill.capture_identity(g,p)
        self.assertEqual(p['roles'][0]['id'],str(ROLE))
        self.assertEqual(p['roles'][0]['permissions_value'],str(r.permissions.value))
        self.assertEqual(p['channels'][0]['overwrites'][0]['target_type'],'member')
        self.assertEqual(p['channels'][0]['overwrites'][0]['target_id'],'999000000000000001')
    async def test_failed_category_never_creates_child_at_root(self):
        g=Guild()
        async def refuse(**kwargs):
            raise discord.Forbidden(NS(status=403,reason='Forbidden'), 'Missing permissions')
        g.create_category=refuse
        result=await fill.fill(None,g,payload())
        self.assertEqual(result['erstellt']['kanaele'],0)
        self.assertIn('Kategorie',' '.join(result['fehler']))

    async def test_public_scanner_keeps_private_identities_out(self):
        from utils import template_scan
        g=Guild();g.name='Synthetic';g.categories=[]
        g.roles.append(Role(g,ROLE,'Team'))
        public=await template_scan.build_payload(g,include_features=False)
        private=await template_scan.build_payload(g,include_features=False,private_backup=True)
        self.assertNotIn('_backup_identity',public)
        self.assertNotIn('id',public['roles'][0])
        self.assertEqual(private['roles'][0]['id'],str(ROLE))

    async def test_synced_child_gets_refreshed_category_rights(self):
        g=Guild();p=payload();cat=Channel(CAT,'Team',4);g.channels.append(cat)
        p['categories'][0]['overwrites']=copy.deepcopy(p['channels'][0]['overwrites'])
        p['channels'][0]['permissions_synced']=True
        p['channels'][0]['overwrites']=[]
        await fill.fill(None,g,p,refresh_permissions=True)
        chat=next(c for c in g.created if isinstance(c,Channel) and c.type.value==0)
        role=next(r for r in g.roles if r.name=='Team')
        self.assertTrue(chat.overwrites[role].view_channel)

    async def test_same_named_categories_keep_children_separate(self):
        g=Guild();p=payload()
        p['categories'].append({**p['categories'][0],'id':str(CAT+1)})
        p['channels'].append({**p['channels'][0],'id':str(CHAT+1),'category_id':str(CAT+1)})
        await fill.fill(None,g,p)
        chats=[c for c in g.created if isinstance(c,Channel) and c.type.value==0]
        self.assertEqual(len(chats),2)
        self.assertNotEqual(chats[0].category_id,chats[1].category_id)
        self.assertEqual(sum((await fill.fill(None,g,p))['erstellt'].values()),0)

    async def test_refresh_repeat_does_not_write_again(self):
        g=Guild();p=payload()
        await fill.fill(None,g,p,refresh_permissions=True)
        before=sum(len(item.edits) for item in g.roles+g.channels)
        result=await fill.fill(None,g,p,refresh_permissions=True)
        self.assertEqual(sum(result['aufgefrischt'].values()),0)
        self.assertEqual(sum(len(item.edits) for item in g.roles+g.channels),before)

    async def test_created_high_role_stays_below_bot(self):
        g=Guild();p=payload();p['roles'][0]['position']=100
        result=await fill.fill(None,g,p)
        role=next(r for r in g.created if isinstance(r,Role))
        self.assertLess(role.position,g.botrole.position)
        self.assertIn('Position nicht erreichbar',' '.join(result['fehler']))

    async def test_legacy_dead_references_are_rejected(self):
        with self.assertRaises(ValueError):
            fill._validate_references({'log_channels':{'messages':str(CHAT)}},'',set(),set())
        fill._validate_references({'role_limit':5},'',set(),set())

    async def test_logging_fill_preserves_existing_keys_and_remaps(self):
        g=Guild();p=payload()
        config={'log_channels':{'messages':'keep'},'log_enabled':{'messages':False}}
        cog=NS(config_cache={GID:config},_get_log_config=AsyncMock(return_value=config),_save_config=AsyncMock())
        bot=NS(get_cog=lambda name:cog)
        p['features']={'logging':{'config':{'log_channels':{'messages':str(CHAT),'roles':str(CHAT)},'log_enabled':{'messages':True,'roles':True}}}}
        result=await fill.fill(bot,g,p,settings=True)
        saved=cog.config_cache[GID]
        self.assertEqual(saved['log_channels']['messages'],'keep')
        self.assertFalse(saved['log_enabled']['messages'])
        self.assertNotEqual(saved['log_channels']['roles'],str(CHAT))
        self.assertTrue(result['einstellungen'])
        cog._save_config.assert_awaited_once()

    async def test_restore_mapping_survives_reload_without_changing_snapshot(self):
        from utils import guild_backup as store
        g=Guild();p=payload()
        p['categories'].append({**p['categories'][0],'id':str(CAT+1)})
        p['channels'].append({**p['channels'][0],'id':str(CHAT+1),'category_id':str(CAT+1)})
        with tempfile.TemporaryDirectory() as temp, patch.object(store,'DB_PATH',str(Path(temp)/'backup.db')):
            backup=store.speichere(GID,p)
            key=backup['kennung']
            async def remember(source,target):
                store.merke_restore_id(GID,key,source,target)
            first=store.hole(GID,key,mit_daten=True)['daten']
            await fill.fill(None,g,first,save_identity=remember)
            second=store.hole(GID,key,mit_daten=True)['daten']
            self.assertEqual(second,p)
            second['_restore_ids']=store.restore_ids(GID,key)
            result=await fill.fill(None,g,second,save_identity=remember)
            self.assertEqual(sum(result['erstellt'].values()),0)
            self.assertEqual(result['fehler_gesamt'],0)
            self.assertEqual(store.restore_ids(GID+1,key),{})
            with self.assertRaises(ValueError):
                store.merke_restore_id(GID+1,key,str(CHAT),123)

    async def test_actual_feature_scanner_format_is_restored(self):
        import aiosqlite
        from utils import template_scan
        g=Guild();p=payload()
        with tempfile.TemporaryDirectory() as temp:
            path=str(Path(temp)/'config.db')
            async with aiosqlite.connect(path) as db:
                await db.execute('CREATE TABLE config (guild_id INTEGER PRIMARY KEY, channel_id TEXT)')
                await db.execute('INSERT INTO config VALUES (?,?)',(GID,str(CHAT)))
                await db.commit()
            with patch.dict(template_scan.FEATURE_TABLES,{'filltest':('Test',path,('config',))}):
                p['features']=await template_scan.scan_features(GID,feature_keys={'filltest'})
                async with aiosqlite.connect(path) as db:
                    await db.execute('DELETE FROM config');await db.commit()
                await fill.fill(None,g,p,settings=True)
            async with aiosqlite.connect(path) as db:
                row=await (await db.execute('SELECT channel_id FROM config WHERE guild_id=?',(GID,))).fetchone()
            chat=next(c for c in g.created if isinstance(c,Channel) and c.type.value==0)
            self.assertEqual(row[0],str(chat.id))

    async def test_private_media_channel_keeps_topic_and_type(self):
        from utils import template_scan
        g=Guild();g.name='Synthetic';g.categories=[]
        media=Channel(CHAT,'media',16);media.topic='x'*2000
        g.channels=[media]
        p=await template_scan.build_payload(g,include_features=False,private_backup=True)
        self.assertEqual(p['channels'][0]['topic'],media.topic)
        g.channels=[]
        result=await fill.fill(None,g,p)
        self.assertEqual(result['erstellt']['kanaele'],1)
        self.assertEqual(g.created[0].type.value,16)

    async def test_settings_without_unique_constraint_do_not_duplicate(self):
        import aiosqlite
        from utils import template_scan
        g=Guild();p=payload()
        with tempfile.TemporaryDirectory() as temp:
            path=str(Path(temp)/'config.db')
            async with aiosqlite.connect(path) as db:
                await db.execute('CREATE TABLE config (guild_id INTEGER, channel_id TEXT)')
                await db.commit()
            p['features']={'filltest':{'tables':{'config':[{'guild_id':GID,'channel_id':str(CHAT)}]}}}
            with patch.dict(template_scan.FEATURE_TABLES,{'filltest':('Test',path,('config',))}):
                await fill.fill(None,g,p,settings=True)
                await fill.fill(None,g,p,settings=True)
            async with aiosqlite.connect(path) as db:
                count=await (await db.execute('SELECT COUNT(*) FROM config')).fetchone()
            self.assertEqual(count[0],1)
    async def test_fill_rejects_delete_flag(self):
        with self.assertRaises(ValueError):
            await runner.stelle_wieder_her(None,Guild(),payload(),modus='auffuellen',alles_loeschen=True)
    async def test_message_replay_only_targets_created_channels(self):
        g=Guild();p=payload();p['messages']={str(CHAT):[{'inhalt':'saved'}]}
        with patch.object(runner,'_schreibe_nachrichten',new_callable=AsyncMock,return_value=1) as send:
            await fill.fill(None,g,p,messages=True)
            self.assertEqual(send.await_count,1)
            await fill.fill(None,g,p,messages=True)
            self.assertEqual(send.await_count,1)

if __name__=='__main__': unittest.main()

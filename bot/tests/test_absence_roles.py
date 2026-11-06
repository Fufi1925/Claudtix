"""Durable role ownership with real SQLite; Discord actions are fixtures."""
import asyncio
from pathlib import Path
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock,patch
import test_absences as fixture
import discord
from utils import absence_store as store,absence_roles as roles


class Role:
    def __init__(self,id,position=1,*,permissions=None,managed=False,default=False):
        self.id=id;self.position=position;self.permissions=permissions or discord.Permissions.none()
        self.managed=managed;self.default=default;self.name=f'Role {id}'
    def is_default(self):return self.default
    def __ge__(self,other):return self.position>=other.position


class AbsenceRoles(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.enterContext(patch.object(store,'DB_PATH',self.tmp.name+'/absences.db'))
        self.clock=self.enterContext(patch.object(store.time,'time',return_value=100000.))
        self.role=Role(900000000000000004);self.other=Role(900000000000000005)
        self.member=NS(id=2,roles=[])
        async def add(role,**kwargs):self.member.roles.append(role)
        async def remove(role,**kwargs):self.member.roles[:]=[r for r in self.member.roles if r.id!=role.id]
        self.member.add_roles=AsyncMock(side_effect=add);self.member.remove_roles=AsyncMock(side_effect=remove)
        self.guild=NS(id=1,roles=[self.role,self.other],me=NS(top_role=Role(99,10),guild_permissions=discord.Permissions(manage_roles=True)),
            fetch_member=AsyncMock(return_value=self.member),get_role=lambda rid:next((r for r in self.guild.roles if r.id==rid),None))
        self.bot=NS(get_guild=lambda gid:self.guild if gid==1 else None,get_cog=lambda _:None)
        self.config=store.DEFAULTS|{'enabled':True,'absent_role_id':str(self.role.id)}
        await store.save_settings(1,self.config,3)

    async def leave(self):return await store.start(1,2,'Fixture','Away','1h')
    async def sync(self):return await roles.sync(self.bot,1,user_id=2)
    async def back(self):await store.end(1,2,user_id=2);await self.sync()

    async def test_add_and_remove_only_our_role_on_return(self):
        await self.leave();await self.sync()
        self.assertIn(self.role,self.member.roles)
        await self.back();self.assertNotIn(self.role,self.member.roles)
        self.member.add_roles.assert_awaited_once();self.member.remove_roles.assert_awaited_once()

    async def test_preexisting_role_is_neither_added_nor_removed(self):
        self.member.roles=[self.role]
        await self.leave();await self.sync();await self.back()
        self.assertIn(self.role,self.member.roles)
        self.member.add_roles.assert_not_awaited();self.member.remove_roles.assert_not_awaited()

    async def test_expiry_removes_role_even_without_return_click(self):
        await self.leave();await self.sync();self.clock.return_value+=3601
        self.assertEqual(await store.expire(1),1);await self.sync()
        self.assertNotIn(self.role,self.member.roles)

    async def test_role_change_moves_active_assignment_and_disable_removes_it(self):
        await self.leave();await self.sync()
        await store.save_settings(1,self.config|{'absent_role_id':str(self.other.id)},3);await self.sync()
        self.assertEqual(self.member.roles,[self.other])
        await store.save_settings(1,self.config|{'absent_role_id':None},3);await self.sync()
        self.assertEqual(self.member.roles,[])

    async def test_enable_role_for_already_absent_members(self):
        await store.save_settings(1,self.config|{'absent_role_id':None},3)
        await self.leave();await self.sync();self.member.add_roles.assert_not_awaited()
        await store.save_settings(1,self.config,3);await self.sync()
        self.assertIn(self.role,self.member.roles)

    async def test_no_role_setting_means_no_discord_role_work(self):
        await store.save_settings(1,self.config|{'absent_role_id':None},3)
        await self.leave();await self.sync();await self.back()
        self.guild.fetch_member.assert_not_awaited()

    async def test_retry_after_unconfirmed_success_preserves_ownership(self):
        await self.leave()
        async def uncertain(role,**kwargs):self.member.roles.append(role);raise TimeoutError()
        self.member.add_roles.side_effect=uncertain
        self.assertEqual((await self.sync())['2'],'role_unconfirmed')
        self.assertEqual((await roles.status(1))['pending'],1)
        await self.back()
        self.assertEqual(self.member.roles,[])
        self.assertEqual((await roles.status(1))['pending'],0)

    async def test_restarted_worker_retries_without_duplicate_assignment(self):
        await self.leave()
        store._initialized.discard(store.DB_PATH);roles._locks.clear()
        await self.sync();await self.sync()
        self.member.add_roles.assert_awaited_once()
        await self.back()

    async def test_return_before_role_worker_does_not_assign_stale_role(self):
        await self.leave();await store.end(1,2,user_id=2);await self.sync()
        self.member.add_roles.assert_not_awaited()

    async def test_new_absence_after_expired_one_keeps_one_active_role(self):
        await self.leave();await self.sync();self.clock.return_value+=3601
        await self.leave();await self.sync()
        self.member.remove_roles.assert_not_awaited();self.member.add_roles.assert_awaited_once()
        await self.back();self.assertEqual(self.member.roles,[])

    async def test_bot_hierarchy_loss_leaves_retryable_removal(self):
        await self.leave();await self.sync();self.role.position=20
        await self.back()
        self.member.remove_roles.assert_not_awaited()
        self.assertEqual((await roles.status(1))['errors'],['role_hierarchy'])
        self.role.position=1;self.clock.return_value+=31;await self.sync()
        self.assertEqual(self.member.roles,[])

    async def test_role_becoming_privileged_is_not_assigned(self):
        await self.leave();self.role.permissions.administrator=True
        self.assertEqual((await self.sync())['2'],'role_elevated')
        self.member.add_roles.assert_not_awaited()

    async def test_missing_role_is_visible_as_pending_error(self):
        await self.leave();self.guild.roles=[]
        self.assertEqual((await self.sync())['2'],'role_missing')
        self.assertEqual((await roles.status(1))['errors'],['role_missing'])

    async def test_member_left_cleans_up_without_mutation(self):
        await self.leave()
        self.guild.fetch_member.side_effect=discord.NotFound(NS(status=404,reason='Not found'),'Unknown member')
        await self.sync();self.assertEqual((await roles.status(1))['pending'],0)
        self.member.add_roles.assert_not_awaited()

    async def test_configuration_change_during_add_is_not_lost(self):
        await self.leave()
        async def add(role,**kwargs):
            self.member.roles.append(role)
            await store.save_settings(1,self.config|{'absent_role_id':None},3)
        self.member.add_roles.side_effect=add
        await self.sync();self.assertEqual((await roles.status(1))['pending'],1)
        await self.sync();self.assertEqual(self.member.roles,[])

    async def test_tenant_isolation_and_concurrent_workers(self):
        await self.leave()
        self.assertEqual(await roles.sync(self.bot,99),{})
        await asyncio.gather(self.sync(),self.sync(),asyncio.to_thread(asyncio.run,roles.sync(self.bot,1,user_id=2)))
        self.member.add_roles.assert_awaited_once()

    async def test_api_allows_free_role_preserves_old_client_and_rejects_admin_role(self):
        from api.routes import absences as routes
        options={'banner_customizable':False,'chat_log_customizable':False}
        with patch.object(routes,'authorize',AsyncMock(return_value=(self.guild,3))),patch.object(routes,'banner_options',AsyncMock(return_value=options)),patch.object(routes,'channels',return_value=[]):
            result=await routes.save(1,routes.Settings(absent_role_id=str(self.role.id)),NS(),self.bot)
            self.assertEqual(result['settings']['absent_role_id'],str(self.role.id))
            result=await routes.save(1,routes.Settings(),NS(),self.bot)
            self.assertEqual(result['settings']['absent_role_id'],str(self.role.id))
            self.role.permissions.administrator=True
            from fastapi import HTTPException
            with self.assertRaises(HTTPException):await routes.save(1,routes.Settings(absent_role_id=str(self.role.id)),NS(),self.bot)

    def test_choices_exclude_everyone_managed_elevated_and_high_roles(self):
        self.guild.roles.extend([Role(1,default=True),Role(4,managed=True),Role(5,20),Role(6,permissions=discord.Permissions(manage_roles=True))])
        self.assertEqual({r['id'] for r in roles.choices(self.guild)},{str(self.role.id),str(self.other.id)})

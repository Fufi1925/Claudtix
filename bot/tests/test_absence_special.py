"""Real approval transactions and V2 delivery/edit flow; no live Discord actions."""
import asyncio
import itertools
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock,patch
import test_absences as fixtures
from test_absence_roles import Role
import discord
from utils import absence_store as base,absence_special_store as special,absence_special_delivery as delivery

GID,UID,ADMIN,CHANNEL,MESSAGE=fixtures.GID,fixtures.UID,fixtures.ADMIN,fixtures.CHANNEL,fixtures.MESSAGE
REVIEW=900000000000000004;ROLE=900000000000000005;APPROVAL=900000000000000006


class Channel:
    counter=itertools.count(900000000000001000)
    def __init__(self,id):
        self.id=id;self.name='synthetic-channel';self.messages={}
        self.send=AsyncMock(side_effect=self.create)
    async def create(self,*args,**kwargs):
        message=self.get_partial_message(next(self.counter));message.view=kwargs.get('view');return message
    def get_partial_message(self,id):
        if id not in self.messages:
            message=NS(id=id,view=None,author=NS(id=999))
            async def edit(**kwargs):message.view=kwargs.get('view');return message
            message.edit=AsyncMock(side_effect=edit);message.delete=AsyncMock()
            self.messages[id]=message
        return self.messages[id]
    def permissions_for(self,member):
        return NS(view_channel=True,send_messages=True,attach_files=True,embed_links=True)


class SpecialAbsences(unittest.IsolatedAsyncioTestCase):
    interaction=fixtures.AbsenceTests.interaction

    async def asyncSetUp(self):
        await fixtures.AbsenceTests.asyncSetUp(self)
        self.clock=self.enterContext(patch.object(base.time,'time',return_value=100000.))
        self.approval=Channel(APPROVAL);self.public=Channel(CHANNEL);self.dm=Channel(900000000000000007)
        self.channels={APPROVAL:self.approval,CHANNEL:self.public}
        self.guild.get_channel=lambda id:self.channels.get(id)
        self.guild.text_channels=list(self.channels.values())
        self.review_role=Role(REVIEW);self.away_role=Role(ROLE)
        self.guild.roles=[self.review_role,self.away_role]
        self.guild.get_role=lambda rid:next((r for r in self.guild.roles if r.id==rid),None)
        self.guild.me=NS(top_role=Role(99,10),guild_permissions=discord.Permissions(manage_roles=True))
        self.user.roles=[];self.user.guild=self.guild;self.user.dm_channel=self.dm
        self.user.create_dm=AsyncMock(return_value=self.dm)
        self.user.add_roles=AsyncMock(side_effect=lambda role,**kw:self.user.roles.append(role))
        self.user.remove_roles=AsyncMock(side_effect=lambda role,**kw:self.user.roles.remove(role))
        self.reviewer=NS(id=ADMIN,roles=[self.review_role],guild=self.guild)
        self.guild.fetch_member=AsyncMock(side_effect=lambda uid:self.user if uid==UID else self.reviewer)
        self.bot.get_user=lambda uid:self.user
        self.policy={**special.DEFAULTS,'enabled':True,'channel_id':str(APPROVAL),'reviewer_role_ids':[str(REVIEW)]}
        await special.save_settings(GID,self.policy,ADMIN);await self.cog.load(GID)

    async def start(self,duration='5d'):
        return await base.start(GID,UID,'Synthetic member','Private fixture reason',duration,panel_message=MESSAGE,panel_channel=CHANNEL)
    async def approve(self,row,**kwargs):
        return await special.decide(GID,row['id'],kwargs.pop('actor',ADMIN),kwargs.pop('roles',[REVIEW]),True,**kwargs)
    async def reject(self,row,note=''):
        return await special.decide(GID,row['id'],ADMIN,[REVIEW],False,note)
    async def sync(self,row):return await delivery.sync(self.bot,GID,request_id=row['id'])
    async def count(self,table):
        async with base.connection() as db:return (await (await db.execute(f'SELECT count(*) FROM {table}')).fetchone())[0]
    def review_interaction(self,row):
        inter=self.interaction();inter.user=self.reviewer;inter.channel_id=APPROVAL
        inter.message=self.approval.get_partial_message(int(row['channel_message_id']))
        return inter

    async def test_shorter_absence_remains_ordinary(self):
        row=await self.start('2d 23h 59min')
        self.assertEqual(row['state'],'active');self.assertEqual(await self.count('absence_special_requests'),0)

    async def test_threshold_inclusive_creates_pending_not_active(self):
        row=await self.start('3d')
        self.assertEqual(row['state'],'pending')
        for table in ['absence_entries','absence_notifications','absence_role_jobs','absence_shift_jobs','absence_chat_logs']:
            self.assertEqual(await self.count(table),0,table)
        request=await special.get(GID,row['id'])
        self.assertEqual(request['seconds'],3*86400);self.assertIsNone(request['entry_id'])

    async def test_pending_blocks_duplicate_long_and_short_requests(self):
        await self.start()
        for duration in ['5d','1d']:
            with self.assertRaisesRegex(base.Conflict,'special_pending'):await self.start(duration)

    async def test_active_absence_blocks_special_request(self):
        await self.start('1d')
        with self.assertRaisesRegex(base.Conflict,'already_absent'):await self.start()

    async def test_approval_starts_duration_at_decision_and_queues_role_shift_and_post(self):
        await base.save_settings(GID,self.config|{'sync_shifts':True,'absent_role_id':str(ROLE)},ADMIN)
        row=await self.start();self.clock.return_value+=1800
        request=await self.approve(row)
        self.assertEqual(request['entry_started_at'],101800)
        self.assertEqual(request['entry_ends_at'],101800+5*86400)
        for table in ['absence_entries','absence_role_jobs','absence_shift_jobs','absence_chat_logs']:
            self.assertEqual(await self.count(table),1,table)
        self.assertEqual(await self.count('absence_notifications'),0)

    async def test_rejection_never_creates_active_absence_and_allows_new_request(self):
        row=await self.start();request=await self.reject(row,'Staffing unavailable')
        self.assertEqual(request['status'],'rejected');self.assertEqual(request['decision_note'],'Staffing unavailable')
        self.assertEqual(await self.count('absence_entries'),0)
        new=await self.start();self.assertNotEqual(row['id'],new['id'])

    async def test_no_role_owner_id_and_own_request_cannot_bypass_review(self):
        row=await self.start()
        for actor,roles,code in [(ADMIN,[],'special_permission'),(ADMIN,[ROLE],'special_permission'),(UID,[REVIEW],'special_self')]:
            with self.subTest(actor=actor),self.assertRaisesRegex(base.Conflict,code):await self.approve(row,actor=actor,roles=roles)
        self.assertEqual((await special.get(GID,row['id']))['status'],'pending')

    async def test_configured_self_approval_still_requires_reviewer_role(self):
        row=await self.start();await special.save_settings(GID,self.policy|{'allow_self_approval':True},ADMIN)
        with self.assertRaisesRegex(base.Conflict,'special_permission'):await self.approve(row,actor=UID,roles=[])
        self.assertEqual((await self.approve(row,actor=UID,roles=[REVIEW]))['status'],'approved')

    async def test_required_rejection_reason_is_enforced_transactionally(self):
        row=await self.start();await special.save_settings(GID,self.policy|{'require_rejection_reason':True},ADMIN)
        with self.assertRaisesRegex(base.Conflict,'special_reason_required'):await self.reject(row,'  ')
        self.assertEqual((await special.get(GID,row['id']))['status'],'pending')
        self.assertEqual((await self.reject(row,'Coverage needed'))['status'],'rejected')

    async def test_request_is_tenant_scoped(self):
        row=await self.start()
        self.assertIsNone(await special.get(fixtures.OTHER,row['id']))
        with self.assertRaisesRegex(base.Conflict,'special_missing'):await special.decide(fixtures.OTHER,row['id'],ADMIN,[REVIEW],True)

    async def test_parallel_approval_and_rejection_have_one_winner(self):
        row=await self.start()
        results=await asyncio.gather(self.approve(row),self.reject(row),return_exceptions=True)
        self.assertEqual(sum(isinstance(r,dict) for r in results),1)
        state=(await special.get(GID,row['id']))['status']
        self.assertEqual(await self.count('absence_entries'),int(state=='approved'))

    async def test_changed_reviewer_roles_apply_to_already_pending_request(self):
        row=await self.start();await special.save_settings(GID,self.policy|{'reviewer_role_ids':[str(ROLE)]},ADMIN)
        with self.assertRaisesRegex(base.Conflict,'special_permission'):await self.approve(row)
        await self.approve(row,roles=[ROLE])

    async def test_pending_keeps_original_channel_and_cannot_lose_all_reviewers(self):
        row=await self.start()
        with self.assertRaisesRegex(base.Conflict,'special_reviewers_required'):await special.save_settings(GID,self.policy|{'enabled':False,'reviewer_role_ids':[]},ADMIN)
        await special.save_settings(GID,self.policy|{'enabled':False,'channel_id':str(CHANNEL)},ADMIN)
        self.assertEqual((await special.get(GID,row['id']))['channel_id'],str(APPROVAL))
        await self.approve(row)

    async def test_initial_cards_are_pending_and_do_not_send_successful_absence_dm(self):
        row=await self.start();await self.sync(row)
        request=await special.get(GID,row['id'])
        self.assertEqual(self.dm.send.await_count,1);self.assertEqual(self.approval.send.await_count,1)
        payload=str(self.dm.messages[int(request['dm_message_id'])].view.to_components())
        self.assertIn('Ausstehend',payload);self.assertIn('Sonderabmeldung',payload)
        self.assertNotIn('Du bist abgemeldet',payload)
        self.assertEqual(await self.count('absence_entries'),0)

    async def test_approval_edits_same_dm_and_team_card_and_replies_with_one_user_ping(self):
        row=await self.start();await self.sync(row);before=await special.get(GID,row['id'])
        await self.approve(row);await self.sync(row);await self.sync(row)
        after=await special.get(GID,row['id'])
        self.assertEqual(before['dm_message_id'],after['dm_message_id']);self.assertEqual(before['channel_message_id'],after['channel_message_id'])
        self.assertEqual(self.dm.send.await_count,2);self.assertEqual(self.approval.send.await_count,1)
        self.assertEqual(self.dm.send.call_args.kwargs['reference'].message_id,int(before['dm_message_id']))
        self.assertEqual([u.id for u in self.dm.send.call_args.kwargs['allowed_mentions'].users],[UID])
        self.assertIn('Genehmigt',str(self.dm.messages[int(after['dm_message_id'])].view.to_components()))
        team=self.approval.messages[int(after['channel_message_id'])].view
        self.assertTrue(all(i.disabled for i in team.walk_children() if isinstance(i,discord.ui.Button)))
        self.assertEqual(team._cloudtix_guild_id,GID)

    async def test_rejection_edits_same_dm_with_note_and_never_marks_absent(self):
        row=await self.start();await self.sync(row);request=await special.get(GID,row['id'])
        await self.reject(row,'Not enough staff');await self.sync(row)
        self.assertIn('Abgelehnt',str(self.dm.messages[int(request['dm_message_id'])].view.to_components()))
        self.assertIn('Not enough staff',str(self.dm.messages[int(request['dm_message_id'])].view.to_components()))
        self.assertEqual(await self.count('absence_entries'),0);self.assertEqual(self.dm.send.await_count,2)

    async def test_decision_racing_initial_dm_send_is_eventually_edited_without_duplicate(self):
        row=await self.start()
        async def raced(*args,**kwargs):
            if 'view' in kwargs:await self.approve(row)
            return await self.dm.create(*args,**kwargs)
        self.dm.send.side_effect=raced
        await self.sync(row);self.dm.send.side_effect=self.dm.create
        await self.sync(row)
        request=await special.get(GID,row['id'])
        self.assertIn('Genehmigt',str(self.dm.messages[int(request['dm_message_id'])].view.to_components()))
        self.assertEqual(sum('view' in call.kwargs for call in self.dm.send.call_args_list),1)
        self.assertEqual(request['ping_state'],'sent')

    async def test_uncertain_initial_dm_is_not_automatically_sent_twice(self):
        row=await self.start();self.dm.send.side_effect=TimeoutError()
        await self.sync(row);await self.approve(row);await self.sync(row)
        self.assertEqual(self.dm.send.await_count,1)
        self.assertEqual((await special.get(GID,row['id']))['dm_state'],'unknown')

    async def test_known_dm_edit_retries_safely_without_new_status_message(self):
        row=await self.start();await self.sync(row);request=await special.get(GID,row['id'])
        message=self.dm.messages[int(request['dm_message_id'])];real=message.edit.side_effect
        await self.approve(row);message.edit.side_effect=TimeoutError()
        await self.sync(row);self.assertEqual((await special.get(GID,row['id']))['dm_state'],'pending')
        message.edit.side_effect=real;await self.sync(row)
        self.assertEqual(sum('view' in c.kwargs for c in self.dm.send.call_args_list),1)
        self.assertEqual((await special.get(GID,row['id']))['dm_state'],'sent')

    async def test_uncertain_ping_is_never_automatically_repeated(self):
        row=await self.start();await self.sync(row);await self.approve(row)
        self.dm.send.side_effect=TimeoutError();await self.sync(row);await self.sync(row)
        self.assertEqual((await special.get(GID,row['id']))['ping_state'],'unknown')
        self.assertEqual(self.dm.send.await_count,2)

    async def test_return_updates_same_special_dm_without_second_decision_ping(self):
        row=await self.start();await self.sync(row);await self.approve(row);await self.sync(row)
        request=await special.get(GID,row['id']);await base.end(GID,UID,user_id=UID);await self.sync(row)
        self.assertIn('wieder da',str(self.dm.messages[int(request['dm_message_id'])].view.to_components()))
        self.assertEqual(self.dm.send.await_count,2)
        self.assertEqual(await self.count('absence_notifications'),0)

    async def test_special_announcement_is_free_and_omits_private_reason_without_public_log(self):
        row=await self.start();await self.approve(row)
        await self.cog.deliver_chat(GID,entry_id=row['id'])
        self.assertEqual(self.public.send.await_count,2)
        first=self.public.send.call_args_list[0].kwargs['view']
        self.assertIn('Sonderabmeldung genehmigt',str(first.to_components()))
        self.assertNotIn('Private fixture reason',str(first.to_components()))
        self.public.messages[MESSAGE].delete.assert_awaited_once()

    async def test_pending_cog_path_never_runs_role_or_shift_activation(self):
        inter=self.interaction()
        with patch.object(self.cog,'sync_roles',AsyncMock()) as roles,patch.object(self.cog,'sync_shifts',AsyncMock()) as shifts:
            await self.cog.start(inter,'Fixture','5d',MESSAGE,CHANNEL)
        roles.assert_not_awaited();shifts.assert_not_awaited()
        self.assertIn('Sonderabmeldung',str(inter.followup.send.call_args.kwargs['view'].to_components()))

    async def test_fresh_role_lookup_prevents_revoked_reviewer_from_deciding(self):
        row=await self.start();await self.sync(row);request=await special.get(GID,row['id']);inter=self.review_interaction(request)
        self.guild.fetch_member.return_value=NS(id=ADMIN,roles=[])
        self.guild.fetch_member.side_effect=None
        await self.cog.review_special(inter,row['id'],True)
        self.assertEqual((await special.get(GID,row['id']))['status'],'pending')

    async def test_review_survives_restart_and_rejects_forged_message(self):
        row=await self.start();await self.sync(row);request=await special.get(GID,row['id']);inter=self.review_interaction(request)
        base._initialized.discard(base.DB_PATH)
        inter.message=NS(id=900000000000099999,author=NS(id=999))
        await self.cog.review_special(inter,row['id'],True)
        self.assertEqual((await special.get(GID,row['id']))['status'],'pending')
        inter=self.review_interaction(await special.get(GID,row['id']))
        from cogs.commands.absences import Absences
        restarted=Absences(self.bot);restarted.owns=self.cog.owns;self.addCleanup(restarted.persistent.stop)
        await restarted.review_special(inter,row['id'],True)
        self.assertEqual((await special.get(GID,row['id']))['status'],'approved')

    async def test_enabling_special_forces_duration_and_old_client_cannot_disable_it(self):
        self.assertTrue((await base.settings(GID))['ask_duration'])
        answer=await self.client.put(f'/absences/{GID}',headers={'x-firewall-actor':str(ADMIN)},json={**self.config,'ask_duration':False})
        self.assertEqual(answer.status_code,400)

    async def test_special_dashboard_validates_five_role_limit_and_tenant_access(self):
        path=f'/absences/{GID}/special';headers={'x-firewall-actor':str(ADMIN)}
        self.assertEqual((await self.client.get(path,headers=headers)).status_code,200)
        response=await self.client.put(path,headers=headers,json={**self.policy,'reviewer_role_ids':[str(REVIEW)]*6})
        self.assertEqual(response.status_code,422)
        response=await self.client.put(path,headers=headers,json={**self.policy,'reviewer_role_ids':['999999999999999999']})
        self.assertEqual(response.status_code,400)
        self.assertEqual((await self.client.get(path)).status_code,401)

    async def test_real_role_and_shift_activate_only_after_approval_and_resume_on_return(self):
        from utils import team_operations as shifts
        self.enterContext(patch.object(shifts,'DB_PATH',self.temp.name+'/shifts.db'))
        self.enterContext(patch.object(shifts,'eligible',AsyncMock(return_value=True)))
        await base.save_settings(GID,self.config|{'sync_shifts':True,'absent_role_id':str(ROLE)},ADMIN)
        await shifts.set_shift(self.user,True)
        row=await self.start();await self.sync(row)
        self.assertIsNone((await shifts.active_shifts(GID))[0]['paused_at'])
        self.user.add_roles.assert_not_awaited()
        request=await special.get(GID,row['id'])
        await self.cog.review_special(self.review_interaction(request),row['id'],True)
        self.assertIsNotNone((await shifts.active_shifts(GID))[0]['paused_at'])
        self.assertIn(self.away_role,self.user.roles)
        await base.end(GID,UID,user_id=UID)
        await self.cog.sync_shifts(GID,entry_id=row['id']);await self.cog.sync_roles(GID,user_id=UID)
        self.assertIsNone((await shifts.active_shifts(GID))[0]['paused_at'])
        self.assertNotIn(self.away_role,self.user.roles)

    async def test_even_legacy_indefinite_absences_cannot_bypass_threshold(self):
        await base.save_settings(GID,self.config|{'ask_duration':False},ADMIN)
        row=await self.start('ignored')
        self.assertEqual(row['state'],'pending');self.assertIsNone(row['seconds'])

    async def test_blocked_initial_dm_can_deliver_one_status_card_when_opened_at_decision(self):
        row=await self.start()
        self.dm.send.side_effect=discord.Forbidden(NS(status=403,reason='Forbidden'),'DM closed')
        await self.sync(row);self.assertEqual((await special.get(GID,row['id']))['dm_state'],'failed')
        self.dm.send.side_effect=self.dm.create;await self.approve(row);await self.sync(row)
        request=await special.get(GID,row['id'])
        self.assertEqual(request['dm_state'],'sent');self.assertEqual(request['ping_state'],'sent')
        self.assertIn('Genehmigt',str(self.dm.messages[int(request['dm_message_id'])].view.to_components()))

    async def test_abandoned_send_with_no_id_becomes_unknown_after_restart_not_duplicate(self):
        row=await self.start();self.assertTrue(await special.claim(GID,row['id'],'dm'))
        self.clock.return_value+=121
        await self.sync(row)
        self.dm.send.assert_not_awaited()
        self.assertEqual((await special.get(GID,row['id']))['dm_state'],'unknown')

    async def test_approved_special_absence_is_sorted_before_newer_ordinary_absences(self):
        row=await self.start();await self.approve(row)
        self.clock.return_value+=20
        await base.start(GID,123,'Another member','Reason','1d')
        result=await base.overview(GID)
        self.assertEqual(result['entries'][0]['id'],row['id'])
        self.assertTrue(result['entries'][0]['is_special'])
        self.assertEqual(result['stats']['active'],2)

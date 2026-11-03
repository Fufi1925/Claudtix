"""Real game controllers and Discord V2 serialization; no Discord traffic."""
import asyncio
import contextlib
import io
import json
import os
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import AsyncMock,patch

os.environ['PYTHON_DOTENV_DISABLED']='1'
BOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(BOT))
if 'utils' not in sys.modules:
 package=types.ModuleType('utils');package.__path__=[str(BOT/'utils')];sys.modules['utils']=package
import discord
from discord.ext import commands
from discord.http import handle_message_parameters
from games import button_games as games
from games.utils import BaseView,GameModal,double_wait
from utils import guild_locale
from utils.panels import from_embed,from_embeds
core=types.ModuleType('core');core.Cog=commands.Cog;core.Context=commands.Context;core.universitybot=commands.Bot
for name,directory in [('cogs','cogs'),('cogs.commands','cogs/commands')]:
 if name not in sys.modules:
  package=types.ModuleType(name);package.__path__=[str(BOT/directory)];sys.modules[name]=package
with patch.dict(sys.modules,{'core':core}):
 from cogs.commands.Games import Games

NS=types.SimpleNamespace


def wire(content=None,**kwargs):
 view=kwargs.get('view')
 if isinstance(view,discord.ui.LayoutView):
  assert content is None,'Native V2 game message still uses forbidden top-level content'
  assert len(tuple(view.walk_children()))<=40
 with handle_message_parameters(content=content,view=view,
   file=kwargs.get('file',discord.utils.MISSING),files=kwargs.get('files',discord.utils.MISSING),
   attachments=kwargs.get('attachments',discord.utils.MISSING),allowed_mentions=discord.AllowedMentions.none()) as params:
  result=params.payload if params.payload is not None else json.loads(params.multipart[0]['value'])
 return result


class Message:
 next_id=1000
 def __init__(self,content=None,**kwargs):
  Message.next_id+=1;self.id=Message.next_id;self.view=kwargs.get('view');self.payload=wire(content,**kwargs)
  self.edits=[];self.replies=[];self.deleted=False
 async def edit(self,content=None,**kwargs):
  self.payload=wire(content,**kwargs);self.view=kwargs.get('view');self.edits.append(self.payload);return self
 async def reply(self,content=None,**kwargs):
  self.replies.append(content);return Message(content,**kwargs)
 async def add_reaction(self,*args):pass
 async def delete(self):self.deleted=True


class User:
 def __init__(self,uid,bot=False):self.id=uid;self.bot=bot;self.name=f'Player{uid}';self.mention=f'<@{uid}>';self.messages=[]
 def __str__(self):return self.name
 async def send(self,content=None,**kwargs):
  message=Message(content,**kwargs);self.messages.append(message);return message


class Response:
 def __init__(self,interaction):self.interaction=interaction;self.done=False;self.events=[];self.modal=None;self.messages=[]
 def is_done(self):return self.done
 def ack(self,kind):
  assert not self.done,'Interaction acknowledged twice';self.done=True;self.events.append(kind)
 async def defer(self,**kwargs):self.ack('defer')
 async def send_modal(self,modal):self.ack('modal');self.modal=modal
 async def send_message(self,content=None,**kwargs):
  self.ack('send');self.messages.append((content,kwargs));return None
 async def edit_message(self,**kwargs):
  self.ack('edit');return await self.interaction.message.edit(**kwargs)


class Interaction:
 def __init__(self,user,message=None):
  self.user=user;self.message=message;self.guild_id=100;self.response=Response(self);self.followup=NS(send=AsyncMock())
 async def edit_original_response(self,**kwargs):
  assert self.response.is_done(),'Edit before acknowledging modal';self.response.events.append('original_edit')
  return await self.message.edit(**kwargs)


class Context:
 def __init__(self,user):
  self.author=user;self.guild=NS(id=100);self.messages=[];self.wait_cancelled=0;self.me=User(99,bot=True);self.permissions=NS(view_channel=True,send_messages=True,attach_files=True);self.channel=NS(permissions_for=lambda _:self.permissions)
  self.bot=NS(is_closed=lambda:False,wait_for=self.wait_for,loop=asyncio.get_running_loop())
  self.interaction=Interaction(user);self.command=NS(name='minigame');self.send_event=asyncio.Event()
 async def wait_for(self,*args,**kwargs):
  try:await asyncio.Future()
  finally:self.wait_cancelled+=1
 async def send(self,content=None,**kwargs):
  message=Message(content,**kwargs);self.messages.append(message);self.send_event.set();return message
 reply=send
 async def defer(self):await self.interaction.response.defer()


class MiniGames(unittest.IsolatedAsyncioTestCase):
 async def asyncSetUp(self):
  self.first=User(11);self.second=User(22);self.other=User(33);self.ctx=Context(self.first);self.tasks=[];self.views=[]
  self.enterContext(patch.object(guild_locale,'language',return_value='de'))
 async def asyncTearDown(self):
  for view in self.views:view.stop()
  for task in self.tasks:
   if not task.done():task.cancel()
  await asyncio.gather(*self.tasks,return_exceptions=True)
 async def start(self,game,**kwargs):
  task=asyncio.create_task(game.start(self.ctx,timeout=60,**kwargs));self.tasks.append(task)
  await asyncio.wait_for(self.ctx.send_event.wait(),3)
  await asyncio.sleep(0)
  if task.done() and task.exception():raise task.exception()
  self.views.append(game.view)
  return task,self.ctx.messages[-1]
 async def click(self,button,user,message):
  interaction=Interaction(user,message);await button.callback(interaction)
  self.assertTrue(interaction.response.is_done(),'Button did not acknowledge Discord')
  return interaction

 async def test_single_native_controller_preserves_state_ids_and_component_count(self):
  game=games.BetaRockPaperScissors();game.player1=self.first
  view=games.rps_buttons.RPSView(game,button_style=discord.ButtonStyle.primary,timeout=60);self.views.append(view)
  embed=discord.Embed(title='RPS',description='Choose');self.assertIs(from_embed(embed,view),view)
  ids=[button.custom_id for button in view.controls]
  for turn in range(30):
   embed.description=str(turn);from_embed(embed,view);payload=wire(view=view)
   self.assertEqual(len(view.controls),3);self.assertTrue(all(b.view is view for b in view.controls))
   self.assertEqual(ids,[b.custom_id for b in view.controls]);self.assertEqual(view._total_children,len(tuple(view.walk_children())))
   self.assertIn(str(turn),json.dumps(payload))
  embeds=[discord.Embed(title='Board A'),discord.Embed(title='Board B')]
  self.assertIs(from_embeds(embeds,view),view);self.assertIn('Board B',json.dumps(wire(view=view)))

 async def test_rps_single_player_button_finishes_the_waiting_game(self):
  game=games.BetaRockPaperScissors();task,message=await self.start(game)
  button=game.view.controls[0];button.emoji='<:display_only:123456789012345678>'
  with patch('games.button_games.rps_buttons.random.choice',return_value=button.choice):await self.click(button,self.first,message)
  await asyncio.wait_for(task,1)
  self.assertTrue(game.view.is_finished());self.assertTrue(all(b.disabled for b in game.view.controls));self.assertIn('Tie',json.dumps(message.payload))

 async def test_rps_two_players_and_outsiders_and_duplicate_choices(self):
  game=games.BetaRockPaperScissors(self.second);task,message=await self.start(game)
  button=game.view.controls[0]
  wrong=await self.click(button,self.other,message);self.assertTrue(wrong.response.messages[0][1]['ephemeral']);self.assertIsNone(game.player1_choice)
  await self.click(button,self.first,message);self.assertFalse(task.done())
  duplicate=await self.click(button,self.first,message);self.assertIn('already',duplicate.response.messages[0][0])
  await self.click(button,self.second,message);await asyncio.wait_for(task,1)

 async def test_tictactoe_turns_winning_line_and_cleanup(self):
  game=games.BetaTictactoe(cross=self.first,circle=self.second);task,message=await self.start(game)
  bad=await self.click(game.view.controls[0],self.second,message);self.assertIn('turn',bad.response.messages[0][0]);self.assertFalse(game.view.controls[0].disabled)
  for index,user in [(0,self.first),(3,self.second),(1,self.first),(4,self.second),(2,self.first)]:await self.click(game.view.controls[index],user,message)
  await asyncio.wait_for(task,1);self.assertTrue(all(b.disabled for b in game.view.controls));self.assertEqual(len(game.winning_indexes),3)
  self.assertGreaterEqual(self.ctx.wait_cancelled,1)

 async def test_memory_matching_and_nonmatching_pairs_keep_all_25_controls(self):
  game=games.MemoryGame();task,message=await self.start(game,pause_time=0)
  self.assertEqual(len(game.view.controls),25)
  buttons=[b for b in game.view.controls if b.value is not None];first=buttons[0];second=next(b for b in buttons if b.value!=first.value)
  await self.click(first,self.first,message);await self.click(second,self.first,message)
  self.assertFalse(first.disabled);self.assertFalse(second.disabled);self.assertEqual(len(game.view.controls),25)
  while any(not b.disabled for b in buttons):
   first=next(b for b in buttons if not b.disabled);second=next(b for b in buttons if b is not first and b.value==first.value)
   await self.click(first,self.first,message);await self.click(second,self.first,message)
  await asyncio.wait_for(task,1);self.assertTrue(game.view.is_finished());self.assertIn('Game Over',json.dumps(message.payload))

 async def test_connect_four_seven_moves_render_board_inside_v2_and_end(self):
  game=games.BetaConnectFour(red=self.first,blue=self.second);task,message=await self.start(game)
  self.assertIsNone(message.payload.get('content'))
  for column,user in [(0,self.first),(1,self.second),(0,self.first),(1,self.second),(0,self.first),(1,self.second),(0,self.first)]:await self.click(game.view.controls[column],user,message)
  await asyncio.wait_for(task,1);self.assertTrue(all(b.disabled for b in game.view.controls));self.assertIsNone(message.payload.get('content'))

 async def test_chess_modal_valid_invalid_stale_turn_and_ownership(self):
  from games.button_games.chess_buttons import ChessInput
  game=games.BetaChess(white=self.first,black=self.second);task,message=await self.start(game)
  click=await self.click(game.view.controls[0],self.first,message);self.assertIsInstance(click.response.modal,ChessInput)
  modal=click.response.modal;modal.move_from._value='e2';modal.move_to._value='e4'
  interaction=Interaction(self.first,message);await modal.on_submit(interaction);self.assertTrue(interaction.response.is_done());self.assertEqual(game.board.peek().uci(),'e2e4')
  stale=Interaction(self.first,message);await modal.on_submit(stale);self.assertIn('turn',stale.response.messages[0][0])
  invalid=ChessInput(game.view);invalid.move_from._value='z9';invalid.move_to._value='a1'
  response=Interaction(self.second,message);await invalid.on_submit(response);self.assertTrue(response.response.messages[0][1]['ephemeral'])
  wrong=await self.click(game.view.controls[0],self.other,message);self.assertTrue(wrong.response.messages[0][1]['ephemeral'])
  game.view.stop();await asyncio.wait_for(task,1)

 async def test_wordle_modal_acknowledges_before_image_render_and_finishes(self):
  from games.button_games.wordle_buttons import WordInput
  game=games.BetaWordle(word='apple');task,message=await self.start(game)
  click=await self.click(game.view.controls[0],self.first,message);modal=click.response.modal;self.assertIsInstance(modal,WordInput)
  modal.word._value='apple';interaction=Interaction(self.first,message);render=game.render_image
  async def checked_render():self.assertTrue(interaction.response.is_done());return await render()
  with patch.object(game,'render_image',checked_render):await modal.on_submit(interaction)
  self.assertEqual(interaction.response.events,['defer','original_edit']);await asyncio.wait_for(task,1)
  self.assertTrue(all(b.disabled for b in game.view.controls))

 async def test_wordle_invalid_guess_does_not_consume_turn(self):
  from games.button_games.wordle_buttons import WordInput
  game=games.BetaWordle(word='apple');task,message=await self.start(game)
  modal=WordInput(game.view);modal.word._value='zzzzz';interaction=Interaction(self.first,message)
  await modal.on_submit(interaction);self.assertEqual(game.guesses,[]);self.assertTrue(interaction.response.messages[0][1]['ephemeral'])
  game.view.stop();await asyncio.wait_for(task,1)

 async def test_slider_and_lights_out_controls_survive_rebuilding_rows(self):
  for game in [games.NumberSlider(count=3),games.LightsOut(count=3)]:
   self.ctx=Context(self.first);task,message=await self.start(game)
   if isinstance(game,games.LightsOut):button=game.view.controls[0]
   else:button=next(b for b in game.view.controls if b.label.isdigit() and int(b.label) in game.beside_blank())
   await self.click(button,self.first,message)
   self.assertIs(message.view,game.view);self.assertEqual(len(game.view.controls),9);self.assertTrue(all(b.view is game.view for b in game.view.controls))
   game.view.stop();await asyncio.wait_for(task,1)

 async def test_battleship_both_dm_boards_row_selection_and_first_move(self):
  game=games.BetaBattleShip(self.first,self.second);task=asyncio.create_task(game.start(self.ctx,timeout=60));self.tasks.append(task)
  async with asyncio.timeout(5):
   while not self.first.messages or not self.second.messages:await asyncio.sleep(.01)
  self.views.extend([game.view1,game.view2]);self.assertTrue(all(b.view is game.view1 for b in game.view1.controls));self.assertIsNone(self.first.messages[-1].payload.get('content'))
  owner=game.turn.player;view=game.view1 if owner==self.first else game.view2;message=game.message1 if owner==self.first else game.message2
  letter=view.controls[0];await self.click(letter,owner,message);self.assertIs(message.view,view)
  number=view.controls[0];await self.click(number,owner,message);self.assertEqual(len(game.get_board(game.player1 if owner==self.first else game.player2).moves),1)
  game.view1.stop();game.view2.stop();await asyncio.wait_for(task,1)

 async def test_timeout_disables_controls_on_original_message(self):
  game=games.BetaRockPaperScissors();task,message=await self.start(game)
  await game.view.on_timeout();await asyncio.wait_for(task,1)
  self.assertTrue(all(b.disabled for b in game.view.controls));self.assertTrue(message.edits)

 async def test_decorated_game_controls_are_retained(self):
  from games.button_games.country_guess_buttons import CountryView
  game=NS(embed=discord.Embed(title='Country'),hints=2)
  view=CountryView(game,user=self.first,timeout=60);self.views.append(view)
  self.assertEqual(len(view.controls),3);from_embed(game.embed,view);self.assertTrue(all(b.view is view for b in view.controls))
  interaction=Interaction(self.other,Message(view=view));self.assertFalse(await view.interaction_check(interaction));self.assertTrue(interaction.response.is_done())

 async def test_errors_reply_privately_and_do_not_leak_exception_details(self):
  view=BaseView(timeout=60);self.views.append(view)
  interaction=Interaction(self.first)
  await view.on_error(interaction,ValueError('synthetic private provider detail'),None)
  text=interaction.response.messages[0][0];self.assertNotIn('private provider',text);self.assertTrue(interaction.response.messages[0][1]['ephemeral'])
  modal=GameModal(title='Game');await modal.on_error(Interaction(self.first),RuntimeError('secret'));modal.stop()

 async def test_games_cog_defers_slash_once_and_prefix_is_unchanged(self):
  cog=Games(None);self.assertTrue(await cog.cog_check(self.ctx));await cog.cog_before_invoke(self.ctx)
  self.assertEqual(self.ctx.interaction.response.events,['defer'])
  prefix=Context(self.first);prefix.interaction=None;await cog.cog_check(prefix);self.assertEqual(prefix.messages,[])
  error=commands.CommandInvokeError(RuntimeError('private internal detail'));await cog.cog_command_error(self.ctx,error)
  self.ctx.interaction.followup.send.assert_awaited_once();self.assertNotIn('private internal',self.ctx.interaction.followup.send.call_args.args[0])

 async def test_all_seven_slash_games_keep_their_registration(self):
  cog=Games(None)
  actual={command.name for command in cog.get_commands() if isinstance(command,commands.HybridCommand)}
  self.assertEqual(actual,{'chess','rps','tic-tac-toe','wordle','memory-game','battleship','connectfour'})

 async def test_battleship_setup_modal_is_owned_acknowledges_render_and_waits(self):
  from games.button_games.battleship_buttons import SetupInput
  game=games.BetaBattleShip(self.first,self.second,random=False);game.timeout=60;game.embed_color=discord.Colour.dark_grey()
  task=asyncio.create_task(game.get_ship_inputs(game.player1));self.tasks.append(task)
  async with asyncio.timeout(5):
   while not self.first.messages:await asyncio.sleep(.01)
  message=self.first.messages[-1];view=message.view;self.views.append(view)
  self.assertFalse(task.done(),'Ship setup did not wait for the player')
  for index,button in enumerate(view.controls):
   modal=SetupInput(button);modal.start_coord._value='a'+str(1+index*2);modal.is_vertical._value='n'
   interaction=Interaction(self.first,message);await modal.on_submit(interaction)
   self.assertEqual(interaction.response.events,['defer','original_edit'])
  await asyncio.wait_for(task,1)
  self.assertEqual(len(game.get_board(self.first).ships),5)

 async def test_expired_game_modal_replies_instead_of_mutating_old_state(self):
  from games.button_games.wordle_buttons import WordInput
  game=games.BetaWordle(word='apple');task,message=await self.start(game)
  modal=WordInput(game.view);game.view.stop();await asyncio.wait_for(task,1)
  interaction=Interaction(self.first,message)
  self.assertFalse(await modal.interaction_check(interaction));self.assertTrue(interaction.response.is_done());self.assertEqual(game.guesses,[])

 async def test_missing_channel_permission_replies_instead_of_waiting_for_an_unsent_game(self):
  cog=Games(None);self.ctx.permissions.send_messages=False
  with self.assertRaises(commands.BotMissingPermissions) as result:await cog.cog_check(self.ctx)
  await cog.cog_command_error(self.ctx,result.exception)
  self.assertTrue(self.ctx.interaction.response.is_done());self.assertTrue(self.ctx.interaction.response.messages[0][1]['ephemeral']);self.assertEqual(self.ctx.messages,[])

 async def test_game_dm_views_remember_only_their_originating_guild(self):
  with guild_locale.scope(100):first=BaseView(timeout=60)
  with guild_locale.scope(200):second=BaseView(timeout=60)
  self.views.extend([first,second]);self.assertEqual(first._cloudtix_guild_id,100);self.assertEqual(second._cloudtix_guild_id,200)

if __name__=='__main__':unittest.main()

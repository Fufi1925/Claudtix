# ╔══════════════════════════════════════════════════════════════════╗
# ║                                                                  ║
# ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
# ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
# ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
# ║                                                                  ║
# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║
# ║                                                                  ║
# ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
# ║   youtube  ──  https://youtube.com/@UniversityBotDevs                   ║
# ║   github   ──  https://github.com/UniversityBot                        ║
# ║                                                                  ║
# ╚══════════════════════════════════════════════════════════════════╝

from __future__ import annotations

from typing import (
    Optional,
    Coroutine,
    Callable,
    Final,
    Union,
    TypeVar,
    TYPE_CHECKING,
    Any,
)

import functools
import asyncio
import logging

import discord
from discord.ui.select import BaseSelect
from discord.ext import commands
from utils.emoji import STOP_BUTTON

if TYPE_CHECKING:
    from typing_extensions import ParamSpec, TypeAlias

    P = ParamSpec("P")
    T = TypeVar("T")

    A = TypeVar("A", bool)
    B = TypeVar("B", bool)

__all__: tuple[str, ...] = (
    "DiscordColor",
    "DEFAULT_COLOR",
    "executor",
    "chunk",
    "BaseView",
    "GameModal",
    "double_wait",
    "wait_for_delete",
)

DiscordColor: TypeAlias = Union[discord.Color, int]

DEFAULT_COLOR: Final[discord.Color] = discord.Color(0x2F3136)


def chunk(iterable: list[T], *, count: int) -> list[list[T]]:
    return [iterable[i : i + count] for i in range(0, len(iterable), count)]


def executor() -> Callable[[Callable[P, T]], Callable[P, Coroutine[Any, Any, T]]]:
    def decorator(func: Callable[P, T]) -> Callable[P, Coroutine[Any, Any, T]]:
        @functools.wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs):
            partial = functools.partial(func, *args, **kwargs)
            loop = asyncio.get_event_loop()
            return loop.run_in_executor(None, partial)

        return wrapper

    return decorator


async def wait_for_delete(
    ctx: commands.Context[commands.Bot],
    message: discord.Message,
    *,
    emoji: str = STOP_BUTTON,
    bot: Optional[discord.Client] = None,
    user: Optional[Union[discord.User, tuple[discord.User, ...]]] = None,
    timeout: Optional[float] = None,
) -> bool:

    if not user:
        user = ctx.author
    try:
        await message.add_reaction(emoji)
    except discord.DiscordException:
        pass

    def check(reaction: discord.Reaction, _user: discord.User) -> bool:
        if reaction.emoji == emoji and reaction.message == message:
            if isinstance(user, tuple):
                return _user in user
            else:
                return _user == user

    bot: discord.Client = bot or ctx.bot
    try:
        await bot.wait_for("reaction_add", timeout=timeout, check=check)
    except asyncio.TimeoutError:
        return False
    else:
        await message.delete()
        return True


async def double_wait(
    task1: Coroutine[Any, Any, A],
    task2: Coroutine[Any, Any, B],
    *,
    loop: Optional[asyncio.AbstractEventLoop] = None,
) -> tuple[set[asyncio.Task[Union[A, B]]], set[asyncio.Task[Union[A, B]]],]:

    if not loop:
        loop = asyncio.get_event_loop()

    tasks=[loop.create_task(task1),loop.create_task(task2)]
    try:return await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            if not task.done():task.cancel()
        await asyncio.gather(*tasks,return_exceptions=True)


if hasattr(discord, "ui"):

    async def _interaction_error(interaction,error):
        from utils import guild_locale
        logging.getLogger(__name__).warning('Game interaction failed: %s',type(error).__name__)
        text='Dieser Spielzug konnte nicht verarbeitet werden. Bitte versuche es erneut.' if guild_locale.language(interaction.guild_id)=='de' else 'Could not process this move. Please try again.'
        try:
            if interaction.response.is_done():await interaction.followup.send(text,ephemeral=True)
            else:await interaction.response.send_message(text,ephemeral=True)
        except discord.HTTPException:pass

    class GameModal(discord.ui.Modal):
        async def on_error(self,interaction,error):await _interaction_error(interaction,error)

        async def interaction_check(self,interaction):
            view=getattr(self,'view',None) or getattr(getattr(self,'button',None),'view',None)
            if view is not None and view.is_finished():
                await interaction.response.send_message('This game has ended. Please start a new game.',ephemeral=True)
                return False
            return True

    class BaseView(discord.ui.LayoutView):
        """The rendered V2 view IS the game controller, including its lifetime.

        Classic controls used to be moved into an unrelated Panel. Item.view
        then lost game/player state, while wait()/stop() still targeted the
        emptied original. Keep controls and callbacks on this one native view.
        """
        _cloudtix_game_view=True

        def __init_subclass__(cls):
            super().__init_subclass__()
            # Game libraries also use the classic @ui.button decorator.
            # LayoutView normally discovers only decorators inside ActionRows;
            # collect these controls and place them in our own native rows.
            children=dict(cls.__view_children_items__)
            for base in reversed(cls.__mro__):
                for name,item in base.__dict__.items():
                    if hasattr(item,'__discord_ui_model_type__'):children[name]=item
            cls.__view_children_items__=children

        def __init__(self,*,timeout=180):
            super().__init__(timeout=timeout)
            from utils import guild_locale
            self._cloudtix_guild_id=guild_locale.current_guild()
            self.controls=[];self._game_embeds=[];self._game_content='';self.message=None
            declared=[item for item in self.children if isinstance(item,(discord.ui.Button,BaseSelect))]
            for item in declared:super().remove_item(item)
            self._frame=discord.ui.Container()
            super().add_item(self._frame)
            for item in declared:self.add_item(item)

        def add_item(self,item):
            if isinstance(item,(discord.ui.Button,BaseSelect)):
                if len(self.controls)>=25:raise ValueError('A game supports at most 25 controls')
                self.controls.append(item)
                # Ownership must already exist before a modal/timeout uses it.
                item._update_view(self)
                return self
            return super().add_item(item)

        def clear_items(self):
            for item in self.controls:
                if item.parent is not None:item.parent.remove_item(item)
                item._update_view(None)
            self.controls.clear()
            return self

        def remove_item(self,item):
            if item in self.controls:
                self.controls.remove(item)
                if item.parent is not None:item.parent.remove_item(item)
                item._update_view(None)
                return self
            return super().remove_item(item)

        def render_embed(self,embed):return self.render_embeds([embed])

        def render_embeds(self,embeds):
            self._game_embeds=list(embeds)
            self._refresh_frame()
            return self

        def set_content(self,content):
            self._game_content=str(content or '')
            return self

        def bind_message(self,message):
            self.message=message
            return self

        def _refresh_frame(self):
            from utils.panels import embed_sections
            for item in self.controls:
                if item.parent is not None:item.parent.remove_item(item)
            self._frame.clear_items()
            colour=next((embed.colour for embed in self._game_embeds if embed.colour is not None),None)
            self._frame.accent_colour=colour
            if self._game_content:self._frame.add_item(discord.ui.TextDisplay(self._game_content))
            for embed in self._game_embeds:
                title,sections,image,thumbnail=embed_sections(embed)
                text='\n\n'.join(([f'## {title}'] if title else [])+sections)
                if text:self._frame.add_item(discord.ui.TextDisplay(text))
                urls=list(dict.fromkeys(url for url in (image,thumbnail) if url))
                if urls:self._frame.add_item(discord.ui.MediaGallery(*(discord.MediaGalleryItem(url) for url in urls)))
            if not self._frame.children:self._frame.add_item(discord.ui.TextDisplay('Game'))
            rows={};auto=0
            for item in self.controls:
                row=item.row
                if row is None:
                    while auto<5 and sum(control.width for control in rows.get(auto,[]))+item.width>5:auto+=1
                    row=auto
                if row>=5 or sum(control.width for control in rows.get(row,[]))+item.width>5:raise ValueError('Invalid game control row')
                rows.setdefault(row,[]).append(item)
            if rows:self._frame.add_item(discord.ui.Separator())
            for row in sorted(rows):self._frame.add_item(discord.ui.ActionRow(*rows[row]))

        def to_components(self):
            self._refresh_frame()
            return super().to_components()

        def disable_all(self) -> None:
            for button in self.controls:
                if isinstance(button, discord.ui.Button):
                    button.disabled = True

        async def on_timeout(self) -> None:
            self.disable_all()
            message=self.message or getattr(getattr(self,'game',None),'message',None)
            if message is not None:
                try:await message.edit(view=self)
                except discord.HTTPException:pass
            self.stop()

        async def on_error(self,interaction,error,item):
            await _interaction_error(interaction,error)

"""Official Discord boost observation and durable Premium notification delivery."""

from __future__ import annotations

import asyncio
import io
import json
import logging
import time

import discord
from discord.ext import commands, tasks

from core import Cog
from utils import premium_boosts as rewards

logger = logging.getLogger(__name__)


class PremiumBoosts(Cog):
    def __init__(self, client):
        self.client = client
        self._delivery_lock = asyncio.Lock()
        self._observations = {}
        self._last_checked = {}
        self._live = False
        self._role_task = None
        from utils.custom_bots import WORKER
        if not WORKER:  # Accounts and their private receipts belong to the main bot.
            self.reconcile.start()
            self.deliver.start()

    def cog_unload(self):
        self.reconcile.cancel()
        self.deliver.cancel()
        if getattr(self, "_receipt_task", None):
            self._receipt_task.cancel()
        if getattr(self, "_role_task", None):
            self._role_task.cancel()

    @staticmethod
    def since(member):
        value = getattr(member, "premium_since", None)
        return int(value.timestamp()) if value else None

    async def changed(self):
        from utils import feature_gates

        await feature_gates.refresh_premium_guilds()
        premium = self.client.get_cog("Premium")
        pending = getattr(self, "_role_task", None)
        if (
            premium is not None
            and hasattr(premium, "_sync_once")
            and (pending is None or pending.done())
        ):

            async def sync_role():
                try:
                    await asyncio.wait_for(premium._sync_once(), timeout=20)
                except Exception:
                    logger.warning("Premium role refresh deferred to periodic retry")

            self._role_task = asyncio.create_task(sync_role())

    async def after_withdrawal(self):
        """Acknowledge without delay; the 30-second loop retries if this send fails."""
        self._receipt_task = asyncio.create_task(self.send_pending())
        await self.changed()

    async def check_user(self, user_id, *, force=False):
        guild = self.client.get_guild(rewards.HOME_GUILD_ID)
        if guild is None or not self.client.is_ready():
            return False
        async with self._observations.setdefault(str(user_id), asyncio.Lock()):
            if (
                not force
                and time.monotonic() - self._last_checked.get(str(user_id), 0) < 10
            ):
                return False
            self._last_checked[str(user_id)] = time.monotonic()
            try:
                member = await asyncio.wait_for(
                    guild.fetch_member(int(user_id)), timeout=12
                )
                since = self.since(member)
            except discord.NotFound:
                since = None
            except (discord.HTTPException, asyncio.TimeoutError):
                return False
            changed = await asyncio.to_thread(rewards.observe, user_id, since)
            if changed:
                await self.changed()
            return changed

    @commands.Cog.listener()
    async def on_member_update(self, before, after):
        if (
            after.guild.id != rewards.HOME_GUILD_ID
            or before.premium_since == after.premium_since
        ):
            return
        async with self._observations.setdefault(str(after.id), asyncio.Lock()):
            changed = await asyncio.to_thread(
                rewards.observe,
                after.id,
                self.since(after),
                definitive_loss=bool(before.premium_since)
                and getattr(self, "_live", True),
            )
            if changed:
                await self.changed()
        await self.send_pending()

    @commands.Cog.listener()
    async def on_member_remove(self, member):
        if member.guild.id != rewards.HOME_GUILD_ID:
            return
        async with self._observations.setdefault(str(member.id), asyncio.Lock()):
            changed = await asyncio.to_thread(
                rewards.observe,
                member.id,
                None,
                definitive_loss=bool(member.premium_since)
                and getattr(self, "_live", True),
            )
            if changed:
                await self.changed()
        await self.send_pending()

    @commands.Cog.listener()
    async def on_disconnect(self):
        self._live = False

    @commands.Cog.listener()
    async def on_resumed(self):
        from utils.custom_bots import WORKER
        self._live = False
        if not WORKER:
            await self.reconcile()

    @tasks.loop(minutes=5)
    async def reconcile(self):
        try:
            if await asyncio.to_thread(rewards.expire_due):
                await self.changed()
            users = await asyncio.to_thread(rewards.monitored_users)
            for user_id in users:
                await self.check_user(user_id)
                await asyncio.sleep(0)
            self._live = True
        except Exception:
            logger.exception("Premium boost reconciliation failed")

    @reconcile.before_loop
    async def before_reconcile(self):
        await self.client.wait_until_ready()

    @tasks.loop(seconds=30)
    async def deliver(self):
        try:
            await self.send_pending()
        except Exception:
            logger.exception("Premium boost notification queue temporarily unavailable")

    @deliver.before_loop
    async def before_deliver(self):
        await self.client.wait_until_ready()

    async def send_pending(self):
        if self._delivery_lock.locked():
            return
        async with self._delivery_lock:
            rows = await asyncio.to_thread(rewards.pending_notices)
            for row in rows:
                try:
                    from utils.panels import Panel
                    from utils.links import dashboard_url

                    user = self.client.get_user(int(row["user_id"]))
                    if user is None:
                        user = await asyncio.wait_for(
                            self.client.fetch_user(int(row["user_id"])), 12
                        )
                    order = await asyncio.to_thread(
                        rewards.confirmation, row["user_id"], row["order_id"]
                    )
                    kind = row["kind"]
                    receipt = order["withdrawal_receipt"] if kind == "withdrawn" else None
                    de = (order["withdrawal"]["language"] if receipt else order["language"]) == "de"
                    titles = {
                        "registered": (
                            "Boost-Einlösung registriert",
                            "Boost redemption registered",
                        ),
                        "manual_review": (
                            "Abschlussprüfung ausstehend",
                            "Final verification pending",
                        ),
                        "activated": (
                            "Boost-Premium aktiviert",
                            "Boost Premium activated",
                        ),
                        "qualified": (
                            "Mindesthaltezeit bestätigt",
                            "Minimum holding period verified",
                        ),
                        "revoked": ("Boost-Premium beendet", "Boost Premium ended"),
                        "verification_gap": (
                            "Boost-Prüfung erforderlich",
                            "Boost verification required",
                        ),
                        "withdrawn": ("Dein Widerruf ist eingegangen", "We received your withdrawal"),
                        "expired": (
                            "Boost-Premium abgelaufen",
                            "Boost Premium expired",
                        ),
                        "cancelled": (
                            "Boost-Einlösung beendet",
                            "Boost redemption ended",
                        ),
                    }
                    title = titles.get(kind, titles["registered"])[0 if de else 1]
                    details = [order["terms"]["summary"]]
                    if kind in ("revoked", "verification_gap"):
                        details.append(
                            "Die Boost-Prämie wurde beendet. Unabhängige Premiumrechte bleiben erhalten. Details findest du in deiner Bestätigung und im Dashboard. Kontaktiere den Support bei einem Fehler."
                            if de
                            else "The boost reward has ended. Independent Premium access is retained. See your confirmation and dashboard for details. Contact support if this is incorrect."
                        )
                    elif kind == "manual_review":
                        details.append(
                            "Die Zwei-Boost-Prämie pausiert bis zur Abschlussprüfung durch das Team. Deine Einstellungen bleiben erhalten. Kontaktiere den Support."
                            if de
                            else "The two-boost reward is paused until staff complete the final verification. Your settings are retained. Contact support."
                        )
                    elif kind == "registered":
                        details.append(order["terms"]["costs"])
                    elif kind == "activated":
                        details.append(
                            ("Gültig bis" if de else "Valid until")
                            + f" <t:{order['premium_expires_at']}:F>\n"
                            + order["terms"]["holding"]
                        )
                    elif kind == "withdrawn":
                        details.append(
                            "Die angehängte Datei enthält deine Erklärung mit Datum und Uhrzeit. Bewahre sie auf. Dein Boost und ein Nitro-Abonnement laufen bei Discord weiter, bis du sie dort beendest."
                            if de
                            else "The attached file contains your declaration with date and time. Keep it. Your boost and any Nitro subscription continue at Discord until you end them there."
                        )
                    buttons = []
                    base = dashboard_url()
                    if base:
                        buttons.append(
                            discord.ui.Button(
                                label="Premium verwalten" if de else "Manage Premium",
                                url=base + "/dashboard/premium",
                            )
                        )
                    if receipt:
                        name = f"{'widerruf' if de else 'withdrawal'}-{order['id']}.txt"
                        raw = receipt.encode("utf-8-sig")
                    else:
                        name = f"premium-boost-{order['id']}.json"
                        raw = json.dumps(order, ensure_ascii=False, indent=2).encode()
                    await asyncio.wait_for(
                        user.send(
                            view=Panel(
                                title,
                                *details,
                                tone=(
                                    "warning"
                                    if kind in ("revoked", "verification_gap")
                                    else "success"
                                ),
                                buttons=buttons,
                            ),
                            file=discord.File(
                                io.BytesIO(raw),
                                filename=name,
                            ),
                            nonce=f"pb:{row['id']}",
                            allowed_mentions=discord.AllowedMentions.none(),
                        ),
                        timeout=20,
                    )
                    await asyncio.to_thread(rewards.mark_notice, row["id"], "")
                except Exception as exc:
                    await asyncio.to_thread(
                        rewards.mark_notice, row["id"], type(exc).__name__
                    )

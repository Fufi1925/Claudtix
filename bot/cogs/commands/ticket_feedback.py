"""Score-first ticket feedback that updates the original direct message."""
import asyncio
import json
import logging
import re
import time
from datetime import datetime, timezone
from types import SimpleNamespace

import discord

from utils import dm_preferences, guild_modules
from utils.application_emojis import load_collection
from utils.dm_i18n import translate
from utils.emoji import CROSS
from utils.ticket_cards import Panel, container

log = logging.getLogger(__name__)


def feedback_settings(cog, ticket):
    return ticket.get('_settings') or cog.preferences(ticket['guild_id'], ticket['category_db_id'])


def feedback_icon(key, fallback):
    value = load_collection().get(key, '')
    return value if re.fullmatch(r'<a?:\w+:\d+>', value) else fallback


def rating_icon(score):
    return feedback_icon(f'neutral_rating_{score}', '⭐' * score)


def feedback_view(user_id, *, ticket=None, score=None):
    language = dm_preferences.language(user_id)
    def copy(text):
        return translate(text, language)
    icon = feedback_icon('neutral_statistics', '📊')
    if score is None:
        title = copy('How did you like the ticket support?')
        body = f"{feedback_icon('neutral_check','✓')} "+('Dein Ticket ist geschlossen. Wähle 1 bis 5 Sterne für den Support.' if language=='de' else 'Your ticket is closed. Choose 1 to 5 stars for support.')
    else:
        title = copy('Thank you for your rating!')
        body = f"{feedback_icon('neutral_check','✓')} "+('Dein Feedback wurde gespeichert.' if language=='de' else 'Your feedback has been saved.')
    box = container(
        discord.ui.TextDisplay(f'## {icon} {title}'),
        discord.ui.TextDisplay(body),
    )
    if score is None:
        star = feedback_icon('neutral_star', '⭐')
        buttons = [discord.ui.Button(
            label=str(value), emoji=star, style=discord.ButtonStyle.secondary,
            custom_id=f"ticket_rating_{ticket['channel_id']}_{value}",
        ) for value in range(1, 6)]
        box.add_item(discord.ui.ActionRow(*buttons[:4]))
        box.add_item(discord.ui.ActionRow(buttons[4]))
    else:
        heart = feedback_icon('neutral_like', '❤️')
        box.add_item(discord.ui.TextDisplay(f"• {heart} **{copy('Rating')}:** {rating_icon(score)} **{score} / 5**"))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.TextDisplay('-# CloudTIX'))
    view = discord.ui.LayoutView(timeout=None)
    view.add_item(box)
    # Copy is already localized; configured form labels/answers stay verbatim.
    view._university_dm_custom_copy = True
    view._university_dm_branded = True
    if ticket and ticket.get('guild_id'):view._cloudtix_guild_id=int(ticket['guild_id'])
    return view


def save_snapshot(cog, ticket, **updates):
    row = cog.db.fetchone('SELECT snapshot FROM ticket_feedback_requests WHERE channel_id=?', (ticket['channel_id'],))
    snapshot = json.loads(row['snapshot']) if row else dict(ticket)
    snapshot.update(updates)
    cog.db.execute('INSERT OR REPLACE INTO ticket_feedback_requests VALUES(?,?,?,?)', (
        ticket['channel_id'], ticket['guild_id'], ticket['creator_id'], json.dumps(snapshot),
    ))
    return snapshot


async def send_feedback_request(cog, recipient, ticket):
    message = await recipient.send(
        view=feedback_view(ticket['creator_id'], ticket=ticket),
        allowed_mentions=discord.AllowedMentions.none(),
    )
    save_snapshot(cog, ticket, _feedback_message_id=message.id, _feedback_channel_id=message.channel.id)


def attachment_record(attachment):
    record = {'url': attachment.url, 'filename': attachment.filename,
              'content_type': attachment.content_type}
    if isinstance(attachment, discord.Attachment):
        record.update(id=str(attachment.id), size=attachment.size, proxy_url=attachment.proxy_url)
    return record


def stored_answers(answers):
    result = []
    for answer in answers:
        record = {key: value for key, value in answer.items() if key != 'attachments'}
        if 'attachments' in answer:
            record['attachments'] = [attachment_record(attachment) for attachment in answer['attachments']]
        result.append(record)
    return result


def restored_answers(cog, ticket, rating):
    def attachment(value):
        if 'id' in value:
            return discord.Attachment(data=value, state=cog.bot._connection)
        return SimpleNamespace(**value)
    if '_rating_answers' in ticket:
        result = []
        for saved in ticket['_rating_answers']:
            answer = dict(saved)
            if 'attachments' in answer:
                answer['attachments'] = [attachment(value) for value in answer['attachments']]
            result.append(answer)
        return result
    # Ratings from the old system only persisted their combined comment.
    return [{'label': 'Review', 'value': rating['comment'], 'type': 'paragraph', 'public': False}] if rating['comment'] else []


async def rating_error(interaction, title, body):
    sender = interaction.followup.send if interaction.response.is_done() else interaction.response.send_message
    await sender(view=Panel(f'{CROSS} {title}', body), ephemeral=True, allowed_mentions=discord.AllowedMentions.none())


async def rating_allowed(interaction, ticket, settings):
    if interaction.user.id != ticket['creator_id'] or not ticket['closed_at']:
        await rating_error(interaction, 'Rating unavailable', 'Only the original ticket creator can rate a closed ticket.')
    elif not guild_modules.is_enabled(ticket['guild_id'], 'tickets'):
        await rating_error(interaction, 'Ticket system disabled', 'Please contact the server administrators.')
    elif not settings['rating_enabled']:
        await rating_error(interaction, 'Ratings disabled', 'Please contact the support team directly.')
    else:
        return True
    return False


async def origin_message(cog, interaction, ticket, message=None):
    message = message or getattr(interaction, 'message', None)
    expected = ticket.get('_feedback_message_id')
    if message is not None and (not expected or message.id == expected):
        return message
    if not expected:
        raise ValueError('The original feedback message is unavailable.')
    channel_id = ticket.get('_feedback_channel_id')
    channel = cog.bot.get_channel(channel_id) if channel_id else interaction.channel
    if channel is None:
        channel = await cog.bot.fetch_channel(channel_id)
    return await channel.fetch_message(expected)


async def edit_feedback(cog, interaction, ticket, score, answers, message):
    from cogs.commands.ticket_workflow import build_answers
    view = feedback_view(interaction.user.id, score=score)
    files = []
    try:
        if answers:
            language = dm_preferences.language(interaction.user.id)
            title = f"## {feedback_icon('neutral_audit', '📝')} {translate('Feedback form', language)}"
            form, files = await build_answers(
                title, answers, compact=True, language=language,
                content_budget=4000 - view.content_length(),
            )
            box = form.children[0]
            form.remove_item(box)
            view.add_item(box)
        original = await origin_message(cog, interaction, ticket, message)
        updated = await original.edit(view=view, attachments=files, allowed_mentions=discord.AllowedMentions.none())
        # Persist the uploaded files alongside the confirmed rating snapshot.
        uploaded = {attachment.filename: attachment for attachment in updated.attachments}
        durable = stored_answers(answers)
        for index, answer in enumerate(durable):
            for number, attachment in enumerate(answer.get('attachments', [])):
                replacement = uploaded.get(f"question-{index+1}-{number+1}-{attachment['filename']}")
                if replacement:
                    attachment.update(attachment_record(replacement))
        save_snapshot(cog, ticket, _rating_answers=durable, _rating_confirmed=True)
    finally:
        for file in files:
            file.close()


async def log_rating(cog, ticket, settings, score, answers):
    from cogs.commands.ticket_workflow import send_answers
    from utils import banner_policy
    from utils.advertising_banner import FOOTER
    from utils.ticket_cards import rating_card
    guild = cog.bot.get_guild(ticket['guild_id'])
    cat = cog.db.fetchone('SELECT name,panel_id FROM ticket_categories WHERE category_id=?', (ticket['category_db_id'],))
    created = datetime.fromisoformat(ticket['created_at'])
    closed = datetime.fromisoformat(ticket['closed_at'])
    created = created.replace(tzinfo=timezone.utc) if created.tzinfo is None else created
    closed = closed.replace(tzinfo=timezone.utc) if closed.tzinfo is None else closed
    seconds = max(0, int((closed - created).total_seconds()))
    duration = []
    for unit, size in [('d', 86400), ('h', 3600), ('m', 60), ('s', 1)]:
        value, seconds = divmod(seconds, size)
        if value:
            duration.append(f'{value}{unit}')
        if len(duration) == 2:
            break
    fields = {
        'creator': f"<@{ticket['creator_id']}>", 'supporter': f"<@{ticket['closed_by_id']}>" if ticket.get('closed_by_id') else '—',
        'case': f"T-{ticket['guild_id']}-{ticket['ticket_number']:04d}",
        'category': cat['name'] if cat else ticket.get('_category_name', 'Unknown'),
        'panel': str(cat['panel_id']) if cat else 'Unknown', 'duration': ' '.join(duration) or '0s',
    }
    show_banner = await banner_policy.visible(ticket['guild_id'])
    rated_at = int(time.time())
    for key, public in [('rating_channel_id', False), ('rating_public_channel_id', True)]:
        channel = guild.get_channel(int(settings[key])) if guild and settings[key] else None
        if not channel:
            continue
        visible = settings['rating_values'] if public else list(fields)
        files = [discord.File(FOOTER)] if show_banner else []
        try:
            await channel.send(view=rating_card(ticket['guild_id'], score, fields, visible, rated_at,
                rating_emoji=rating_icon(score), show_banner=show_banner), files=files, allowed_mentions=discord.AllowedMentions.none())
            await send_answers(channel, 'Feedback form', [answer for answer in answers if not public or answer.get('public')], quoted=True)
        except discord.HTTPException:
            log.warning('Could not deliver ticket feedback to channel %s', channel.id)
        finally:
            for file in files:
                file.close()


async def submit_rating(cog, interaction, ticket, settings, score, answers, message=None):
    if not await rating_allowed(interaction, ticket, settings):
        return
    # A component/modal update defer acknowledges without creating a new DM.
    await interaction.response.defer()
    locks = getattr(cog, '_feedback_locks', None)
    if locks is None:
        locks = cog._feedback_locks = {}
    lock = locks.setdefault(ticket['channel_id'], asyncio.Lock())
    async with lock:
        cursor = cog.db.execute('INSERT OR IGNORE INTO ticket_ratings VALUES(?,?,?,?,?,?)', (
            ticket['channel_id'], ticket['guild_id'], interaction.user.id, score,
            '\n'.join(f"{answer['label']}: {answer.get('value', '')}" for answer in answers), time.time(),
        ))
        fresh = bool(cursor.rowcount)
        if fresh:
            ticket = save_snapshot(cog, ticket, _rating_answers=stored_answers(answers))
        else:
            rating = cog.db.fetchone('SELECT * FROM ticket_ratings WHERE channel_id=?', (ticket['channel_id'],))
            row = cog.db.fetchone('SELECT snapshot FROM ticket_feedback_requests WHERE channel_id=?', (ticket['channel_id'],))
            if row:
                ticket = json.loads(row['snapshot'])
            if ticket.get('_rating_confirmed'):
                return
            score, answers = rating['score'], restored_answers(cog, ticket, rating)
        try:
            await edit_feedback(cog, interaction, ticket, score, answers, message)
        except (discord.HTTPException, ValueError):
            log.warning('Could not update feedback DM for ticket %s', ticket['channel_id'], exc_info=True)
            await rating_error(interaction, 'Could not update feedback', 'Your rating has been saved. Please click a star again to update the original message.')
        if fresh:
            await log_rating(cog, ticket, settings, score, answers)


class RatingModal(discord.ui.Modal):
    def __init__(self, cog, ticket, score=None, message=None):
        from cogs.commands.ticket_workflow import add_fields
        super().__init__(title=f'Feedback form · {score} / 5' if score is not None else 'Feedback form', timeout=900)
        self.cog, self.ticket, self.selected_score, self.message = cog, dict(ticket), score, message
        self.settings = feedback_settings(cog, self.ticket)
        # Retain support for the old single-button DMs already in inboxes.
        if score is None:
            self.score = discord.ui.Select(options=[
                discord.SelectOption(label=f'{value} / 5', value=str(value), emoji=feedback_icon('neutral_star', '⭐'))
                for value in range(1, 6)
            ])
            self.add_item(discord.ui.Label(text='Your rating', component=self.score))
        self.inputs = add_fields(self, self.settings['rating_questions'][:4])

    async def on_submit(self, interaction):
        from cogs.commands.ticket_workflow import form_answers
        try:
            answers = form_answers(self.inputs)
        except ValueError as error:
            return await rating_error(interaction, 'Check your answers', str(error))
        score = self.selected_score if self.selected_score is not None else int(self.score.values[0])
        await submit_rating(self.cog, interaction, self.ticket, self.settings, score, answers, self.message)

    async def on_error(self, interaction, error):
        log.error('Ticket feedback failed', exc_info=(type(error), error, error.__traceback__))
        await rating_error(interaction, 'Could not submit', 'Please try again or contact the support team.')


async def handle_rating_interaction(cog, interaction, custom_id):
    match = re.fullmatch(r'ticket_rating_([0-9]+)(?:_([1-5]))?', custom_id)
    ticket = None
    if match:
        channel_id = int(match[1])
        row = cog.db.fetchone('SELECT snapshot FROM ticket_feedback_requests WHERE channel_id=?', (channel_id,))
        if row:
            ticket = json.loads(row['snapshot'])
        else:
            row = cog.db.fetchone('SELECT * FROM open_tickets WHERE channel_id=?', (channel_id,))
            ticket = dict(row) if row else None
    if not ticket:
        return await rating_error(interaction, 'Rating unavailable', 'Only the original ticket creator can rate a closed ticket.')
    settings = feedback_settings(cog, ticket)
    if not await rating_allowed(interaction, ticket, settings):
        return
    score = int(match[2]) if match[2] else None
    rating = cog.db.fetchone('SELECT * FROM ticket_ratings WHERE channel_id=?', (ticket['channel_id'],))
    if rating:
        return await submit_rating(cog, interaction, ticket, settings, rating['score'], [], interaction.message)
    if score is None or settings['rating_questions']:
        return await interaction.response.send_modal(RatingModal(cog, ticket, score, interaction.message))
    await submit_rating(cog, interaction, ticket, settings, score, [], interaction.message)

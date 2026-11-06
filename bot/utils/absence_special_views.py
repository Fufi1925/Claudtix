"""Short neutral Components v2 cards for one special-absence request."""
import discord
from utils import absence_views as common
from utils.advertising_banner import PUBLIC_URL


def duration(seconds,language):
    if seconds is None:return common.tr(language,'Bis zur Rückmeldung','Until marked back')
    days,left=divmod(seconds,86400);hours,left=divmod(left,3600);minutes=left//60
    return ' '.join(f'{value}{unit}' for value,unit in [(days,'d'),(hours,'h'),(minutes,'min')] if value)


def status(row,language):
    state=row['status']
    if state=='approved' and row.get('entry_state') in {'returned','expired'}:state=row['entry_state']
    return common.tr(language,*{
        'pending':('Ausstehend','Pending'),'approved':('Genehmigt · abgemeldet','Approved · absent'),
        'rejected':('Abgelehnt','Rejected'),'returned':('Beendet · wieder da','Ended · returned'),
        'expired':('Abgelaufen','Ended'),
    }[state])


def card(row,config,language,*,team=False,banner=True,guild_name=''):
    t=lambda de,en:common.tr(language,de,en);icon=common.symbols()
    view=discord.ui.LayoutView(timeout=None)
    view._university_dm_custom_copy=True;view._university_dm_branded=True
    view._cloudtix_guild_id=int(row['guild_id'])
    box=discord.ui.Container(accent_colour=discord.Colour(0x737373))
    title=config.get('request_title') if team else ''
    title=title or t('Sonderabmeldung','Special absence')
    box.add_item(discord.ui.TextDisplay(f"## {icon['calendar']} {discord.utils.escape_mentions(title)}\n{icon['clock']} **{status(row,language)}**"))
    if row['status']=='pending':
        intro=config.get('request_text') if team else ''
        intro=intro or (t('Diese Dauer benötigt eine Freigabe. Bitte prüfe die Anfrage.','This duration requires approval. Please review the request.') if team else t('Deine Anfrage wurde als Sonderabmeldung eingereicht. Du bist erst nach der Freigabe abgemeldet.','Your special-absence request was submitted. You are marked absent only after approval.'))
        box.add_item(discord.ui.TextDisplay(discord.utils.escape_mentions(intro)))
    box.add_item(discord.ui.Separator())
    details=[f"{icon['person']} **{t('Mitglied','Member')}:** <@{row['user_id']}>",
        f"{icon['calendar']} **{t('Dauer','Duration')}:** {duration(row['seconds'],language)}",
        f"{icon['clock']} **{t('Angefragt','Requested')}:** <t:{int(row['created_at'])}:f>"]
    if guild_name:details.insert(0,f"{icon['dashboard']} **Server:** {discord.utils.escape_mentions(discord.utils.escape_markdown(guild_name))}")
    if row.get('entry_started_at'):
        details.append(f"{icon['clock']} **{t('Beginn','Started')}:** <t:{int(row['entry_started_at'])}:f>")
    if row.get('entry_ends_at'):
        details.append(f"{icon['back']} **{t('Rückkehr','Return')}:** <t:{int(row['entry_ends_at'])}:f>")
    if row.get('decided_by'):details.append(f"{icon['person']} **{t('Entscheidung','Decision')}:** <@{row['decided_by']}>")
    box.add_item(discord.ui.TextDisplay('\n'.join(details)))
    if row.get('reason'):box.add_item(discord.ui.TextDisplay(common.reason_text(row,language)))
    if row.get('decision_note'):
        note=discord.utils.escape_mentions(discord.utils.escape_markdown(row['decision_note']))
        box.add_item(discord.ui.TextDisplay(f"{icon['info']} **{t('Begründung','Decision note')}:** {note}"))
    if team:
        role_text=' · '.join(f'<@&{rid}>' for rid in config['reviewer_role_ids'])
        box.add_item(discord.ui.TextDisplay(f"{icon['person']} **{t('Freigabe durch','Reviewers')}:** {role_text}"))
        pending=row['status']=='pending'
        box.add_item(discord.ui.ActionRow(
            discord.ui.Button(label=t('Genehmigen','Approve'),emoji=icon['back'],custom_id=f"cloudtix:absence-special:approve:{row['id']}",disabled=not pending),
            discord.ui.Button(label=t('Ablehnen','Reject'),emoji=icon['info'],custom_id=f"cloudtix:absence-special:reject:{row['id']}",disabled=not pending)))
    if row['status']=='pending':box.add_item(discord.ui.TextDisplay(t('-# Die beantragte Dauer beginnt mit der Genehmigung.','-# The requested duration starts when approved.')))
    if banner:
        box.add_item(discord.ui.Separator())
        box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(PUBLIC_URL)))
    view.add_item(box)
    return view


def submitted(row,language,*,sent=True,dm_failed=False):
    text=common.tr(language,'Deine Abmeldung wurde als Sonderabmeldung gewertet. Die Anfrage wurde an das Team gesendet. Bis zur Freigabe bist du noch nicht abgemeldet.','Your absence requires special approval. The request was sent to the team. You are not marked absent until it is approved.')
    if not sent:text=common.tr(language,'Deine Sonderabmeldung ist gespeichert. Die Zustellung an das Team ist noch nicht bestätigt; der Status steht im Dashboard.','Your special-absence request is saved. Team delivery is not yet confirmed; check its status in the dashboard.')
    if dm_failed:text+=' '+common.tr(language,'Die Status-DM konnte nicht bestätigt werden.','The status DM could not be confirmed.')
    return common.notice(text)

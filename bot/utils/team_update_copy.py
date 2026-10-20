"""Reviewed channel and DM copy. Server language comes only from Setup."""
from utils import emoji

TITLES = {
    'en': {'uprank':'Team promotion', 'downrank':'Team demotion', 'kick':'Team removal', 'warn':'Team warning', 'join':'Welcome to the team'},
    'de': {'uprank':'Uprank im Team', 'downrank':'Downrank im Team', 'kick':'Team-Ausschluss', 'warn':'Team-Verwarnung', 'join':'Beitritt zum Team'},
}
LABELS = {
    'en': {'user':'Member', 'actor':'Updated by', 'old':'Previous role', 'new':'New role', 'reason':'Reason', 'date':'Date', 'signers':'Approved by', 'warns':'Active warnings'},
    'de': {'user':'Mitglied', 'actor':'Von', 'old':'Bisherige Rolle', 'new':'Neue Rolle', 'reason':'Grund', 'date':'Datum', 'signers':'Unterschriften', 'warns':'Aktive Verwarnungen'},
}
INTRO = {
    'en': {'uprank':'You have been promoted on **{server}**.', 'downrank':'You have been demoted on **{server}**.', 'kick':'You have been removed from the team on **{server}**.', 'warn':'You have received a team warning on **{server}**.', 'join':'Welcome to the team on **{server}**!'},
    'de': {'uprank':'Du wurdest auf **{server}** befördert.', 'downrank':'Du wurdest auf **{server}** zurückgestuft.', 'kick':'Du wurdest auf **{server}** aus dem Team entfernt.', 'warn':'Du hast auf **{server}** eine Team-Verwarnung erhalten.', 'join':'Willkommen im Team von **{server}**!'},
}


def footer(language):
    return 'Bereitgestellt von CloudTIX' if language == 'de' else 'Powered by CloudTIX'


def defaults(action, language='en'):
    language = 'de' if language == 'de' else 'en'
    labels = LABELS[language]
    rows = [('user', emoji.PARTNER_BADGE, '{user} (`{user_username}`)'),
            ('actor', emoji.FORWARD, '{actor_details}')]
    if action in ('uprank','downrank','kick'): rows.append(('old', emoji.CROSS_ALT, '{alt}'))
    if action in ('uprank','downrank','join'): rows.append(('new', emoji.TICK, '{neu}'))
    if action == 'warn': rows.append(('warns', emoji.WARNING, '{anzahl}'))
    rows += [('reason', emoji.INFO, '{grund}'), ('signers', emoji.STAFF, '{unterschriften}'), ('date', emoji.TIME, '{datum}')]
    body = '\n\n'.join(f'{icon} **{labels[key]}:** {value}' for key,icon,value in rows)
    # DMs address the recipient and are maintained separately from public copy.
    dm = INTRO[language][action] + '\n\n' + body
    return {'title': TITLES[language][action], 'body': body, 'dm_body': dm}

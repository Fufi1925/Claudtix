"""Explicit EN/DE Components-v2 facts, with bounded evidence links."""
import re
import time
import discord
from utils import guild_locale, application_emojis, rp_assistant as service, rp_parser as parser


def answer_copy(value):
    # The card owns the timestamp and provenance layout. Keep factual answers,
    # including an explicit lack of evidence for a requested fact.
    lines=[]
    for line in value.splitlines():
        label=re.sub(r'^[\s#> -]+','',line).replace('**','').replace('__','').replace('`','').strip()
        if re.match(r'(?:Stand|Datenstand|As of|Last updated|Wissensquellen?|Knowledge sources?)\s*[:：]',label,re.I):continue
        if re.match(r'(?:Einige (?:Quellen|Angaben|Felder)|Some (?:sources|fields|member data)).*(?:unvollständig|incomplete)',label,re.I):continue
        lines.append(line)
    return '\n'.join(lines).strip()

def card(gid,data=None,explanation='',degraded=False,error=None):
    t=lambda de,en: de if guild_locale.language(gid)=='de' else en
    icons=application_emojis.load_collection()
    icon=lambda name,fallback:icons.get('neutral_'+name,fallback)
    box=discord.ui.Container(accent_colour=discord.Colour(0x808080))
    box.add_item(discord.ui.TextDisplay(f"## {icon('info','ℹ️')} {t('RP-Assistent','RP assistant')}"))
    lines=[]
    if error:lines.append(service.text(gid,str(error)))
    else:
        data=data or {};p=data.get('profile')
        if explanation:lines.append(answer_copy(explanation))
        if not explanation and data.get('kind')=='help':
            lines.append(t('Ich verknüpfe bestätigte Nicknames mit Discord, lese freigegebene Logs und Serverwissen und ergänze Schichten, Abwesenheitsstatus und Teamdaten. Frage zum Beispiel: „Welche Kicks hat @RobloxName ausgeführt?“','I connect confirmed Nicknames to Discord, read authorized logs and server knowledge, and add shifts, absence status and team data. For example: “Which kicks did @RobloxName perform?”'))
        if not explanation and data.get('kind')=='knowledge':
            if data.get('knowledge_match')=='fallback_only' or not data.get('knowledge'):
                lines.append(t('Keine passende belegte Information in den freigegebenen Wissensquellen gefunden.','No matching evidence found in the authorized knowledge sources.'))
            else:
                for entry in data['knowledge'][:2]:
                    snippet=discord.utils.escape_mentions(discord.utils.escape_markdown(entry['content'][:450]))
                    link=f"https://discord.com/channels/{gid}/{entry['channel_id']}/{entry['message_id']}"
                    lines.append(f"{snippet} [↗]({link})")
        if not explanation and data.get('kind')=='events' and not data.get('events'):
            lines.append(t('Keine passenden Aktionen im angefragten Zeitraum beobachtet.','No matching actions observed in the requested period.'))
        if data.get('lookup',{}).get('approximate'):
            lines.append(t('Ähnlicher Name gefunden. Bitte prüfe, ob dieses Profil gemeint ist.','A similar name was found. Please check that this is the intended profile.'))
        if data.get('lookup',{}).get('via')=='roblox':
            lines.append(t('**Gespeicherte Discord-Zuordnung zum Roblox-Konto:**','**Stored Discord association for the Roblox account:**'))
        if p:
            uid=p['user_id'];lines.extend([f"**{t('Mitglied','Member')}:** <@{uid}>",f"**Team:** {t('Ja','Yes') if p['team'] else t('Nein','No')}"])
            lines.append(f"**Discord ID:** `{uid}`")
            if p.get('username'):lines.append(f"**Discord:** {discord.utils.escape_markdown(p['username'])}")
            roblox=p.get('roblox')
            if roblox and roblox['status']!='conflict':
                rid=roblox['roblox_id']
                status=t('Manuell zugeordnet · Besitz nicht bestätigt','Manually linked · ownership unverified') if roblox['status']=='manual' else t('Eigenangabe · Besitz nicht bestätigt','Self-reported · ownership unverified')
                if roblox.get('source_type')=='nicknames':status=t('Bestätigte Nickname-Eigenangabe · automatisch übernommen · Besitz nicht bestätigt','Confirmed Nicknames self-report · linked automatically · ownership unverified')
                lines.extend([f"**Roblox:** [{discord.utils.escape_markdown(roblox['name'])}](https://www.roblox.com/users/{rid}/profile)",f"**Roblox ID:** `{rid}`",f"-# {status}"])
                if roblox.get('display_name'):
                    lines.append(f"**{t('Roblox-Anzeigename','Roblox display name')}:** {discord.utils.escape_mentions(discord.utils.escape_markdown(roblox['display_name']))}")
                if roblox.get('submitted_display_name') and roblox['submitted_display_name']!=roblox.get('display_name'):
                    lines.append(f"**{t('Angegebener Anzeigename','Submitted display name')}:** {discord.utils.escape_mentions(discord.utils.escape_markdown(roblox['submitted_display_name']))}")
                if roblox.get('nickname_conflict'):lines.append(t('-# Abweichende Nickname-Zuordnung: Die manuelle Korrektur hat Vorrang.','-# Different Nicknames association: the manual correction takes precedence.'))
            elif roblox:lines.append(t('Roblox: Zuordnung widersprüchlich – im Dashboard prüfen.','Roblox: conflicting claims — review in the dashboard.'))
            if data.get('shifts') is not None:
                shifts=data['shifts'];own=next((s for s in shifts or [] if s['user_id']==uid),None)
                status=t('Unbekannt','Unknown') if shifts is None else t('Pause','On break') if own and own['paused'] else t('Im Dienst','On shift') if own and own['on_shift'] else t('Nicht im Dienst','Off shift')
                lines.append(f"**{t('Schicht','Shift')}:** {status}")
                if own:lines.append(f"**{t('Aktive Zeit','Active time')} ({data['days']}d):** {own['active_seconds']//3600}h {(own['active_seconds']%3600)//60}m")
            if data.get('external_shift'):
                external=data['external_shift']
                state=t('Pause','Break') if external['paused'] else t('Im Dienst','On shift') if external['on_shift'] is True else t('Dienst beendet','Off shift') if external['on_shift'] is False else t('Unbekannt','Unknown')
                lines.append(f"**{t('Letzter externer Schichtstatus','Last external shift observation')}:** {state} · <t:{int(external['at'])}:R>")
                lines.append(t('-# Log-Beobachtung; kein garantierter aktueller Spielstatus.','-# Log observation; not a guaranteed live game status.'))
            if data.get('absences') is not None:
                away=data['absences'];own=[a for a in away or [] if str(a['user_id'])==uid]
                label=t('Unbekannt','Unknown') if away is None else t('Abgemeldet','Absent') if own else t('Nicht abgemeldet','Not marked absent')
                lines.append(f"**{t('Abmeldung','Absence')}:** {label}")
                for absence in own[:2]:
                    lines.append(f"<t:{int(absence['started_at'])}:f> → "+(f"<t:{int(absence['ends_at'])}:f>" if absence['ends_at'] else t('bis zur Rückmeldung','until return')))
        if not p and data.get('kind') not in {'knowledge','help'}:
            if data.get('kind') in {'team','summary'}:
                lines.append(f"**{t('Erfasste Teammitglieder','Known team members')}:** {len(data.get('team',[]))}")
            for row in (data.get('shifts') or [])[:8]:
                status=t('Pause','Break') if row['paused'] else t('Im Dienst','On shift') if row['on_shift'] else t('Dienst beendet','Off shift')
                lines.append(f"<@{row['user_id']}> · {status} · {row['active_seconds']//60}m")
            for row in (data.get('absences') or [])[:5]:lines.append(f"<@{row['user_id']}> · {t('abgemeldet','absent')}")
        if data.get('events'):
            if p and 'actions_executed' in data:lines.append(f"**{t('Beobachtete Aktionen','Observed actions')}:** {data['actions_executed']} {t('ausgeführt','executed')} · {data['actions_received']} {t('als Ziel','as target')}")
            lines.append('\n**'+t('Letzte beobachtete Spielaktionen','Recent observed game actions')+'**')
            for event in data['events'][:5]:
                link=f"https://discord.com/channels/{gid}/{event['channel_id']}/{event['message_id']}"
                target=f" → {discord.utils.escape_markdown(event['target_name'])}" if event['target_name'] else ''
                lines.append(f"• **{discord.utils.escape_markdown(event['actor_name'])}**{target}: {discord.utils.escape_markdown(parser.action_text(event['action'],guild_locale.language(gid)))} [↗]({link}) · <t:{int(event['at'])}:R>")
        labels={'uprank':t('Beförderung','Promotion'),'downrank':t('Zurückstufung','Demotion'),'join':t('Teambeitritt','Team joined'),'kick':t('Team-Ausschluss','Team removal'),'warn':t('Verwarnung','Warning')}
        for event in (data.get('team_updates') or [])[:5]:
            roles=''
            if event.get('old_role_id'):roles+=f" <@&{event['old_role_id']}> →"
            if event.get('new_role_id'):roles+=f" <@&{event['new_role_id']}>"
            lines.append(f"• <@{event['user_id']}> · {labels.get(event['action'],event['action'])}{roles} · <t:{int(event['created_at'])}:R>")
    # Discord counts UTF-16 units, so astral Unicode must count twice.
    chunk='';units=total=0
    for char in '\n'.join(lines):
        width=2 if ord(char)>0xFFFF else 1
        if total+width>6000:break
        if units+width>3000:
            box.add_item(discord.ui.TextDisplay(chunk));chunk='';units=0
        chunk+=char;units+=width;total+=width
    if chunk:box.add_item(discord.ui.TextDisplay(chunk))
    if not error:
        stamp=int(data.get('as_of') or time.time())
        period=(f"<t:{int(data['period_start'])}:d> → <t:{int(data['period_end'])}:d>"
                if data.get('period_start') and data.get('period_end') else f"{data.get('days',7)}d")
        box.add_item(discord.ui.TextDisplay(f"-# {t('Stand','As of')}: <t:{stamp}:f> · {t('Zeitraum','Period')}: {period}"))
    view=discord.ui.LayoutView(timeout=None)
    view._university_dm_custom_copy=True;view._university_dm_branded=True
    view.add_item(box)
    return view

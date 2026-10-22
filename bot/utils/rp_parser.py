"""Parse untrusted log data without asking an LLM to invent actor identities."""
import re
from urllib.parse import urlparse
from utils.ticket_ai_scan import _redact

PROFILE = re.compile(r'https://(?:www\.)?roblox\.com/users/([1-9][0-9]{0,18})(?=/|[\s)>]|$)(?:/[^\s)>]*)?',re.I)
USERNAME = re.compile(r'^[A-Za-z0-9_]{3,20}$')
MARKDOWN = re.compile(r'\[([^\]\n]{1,100})\]\((https://[^\s)]+)\)')
SECRET = re.compile(r'(?i)(?:password|passwort|token|secret|api[_ -]?key)\s*[:=]\s*\S+')

def clean(text,maximum=1500):
    return SECRET.sub('[REDACTED]',_redact(str(text)))[:maximum].replace('@everyone','@\u200beveryone').replace('@here','@\u200bhere')

def identity(value):
    value=str(value).strip()
    match=PROFILE.search(value)
    if match:
        # Reject suffix host tricks and links with unexpected hosts.
        link=match[0]
        if urlparse(link).hostname not in {'roblox.com','www.roblox.com'}:return None
        label=MARKDOWN.search(value)
        return {'id':match[1],'name':clean(label[1],100) if label else ''}
    if USERNAME.fullmatch(value):return {'id':'','name':value}
    label=MARKDOWN.fullmatch(value)
    if label and USERNAME.fullmatch(label[1]) and urlparse(label[2]).hostname in {'roblox.com','www.roblox.com'}:
        return {'id':'','name':label[1]}
    return None

def control_identity(content):
    value=str(content).strip()
    # A single self-submitted name/link, optionally with an explicit label.
    value=re.sub(r'^(?:roblox(?:[- ]?(?:name|username))?|benutzername|username)\s*[:=]\s*','',value,flags=re.I)
    if len(PROFILE.findall(value))>1:return None
    return identity(value)

def parse_embed(embed,mapping=None):
    data=embed.to_dict() if hasattr(embed,'to_dict') else embed
    mapping=mapping or {}
    fields={str(f.get('name','')).strip().casefold():str(f.get('value','')).strip() for f in data.get('fields',[])}
    def field(key,default):return fields.get(mapping.get(key,default).strip().casefold(),'')
    action=field('action','Action'); author=field('author','Author');target=field('target','Target')
    # Do not infer execution from the Discord webhook's author or embed colour.
    actor=identity(author)
    if not action or not actor:return None
    victim=identity(target) if target else None
    return dict(kind=clean(data.get('title','Other'),80),action=clean(action,500),
                actor=actor,target=victim,external_state=mapping.get('event_map',{}).get(action,'event'))


def action_text(action,language):
    """Translate known provider actions, preserving unknown source wording."""
    if language!='de':return action
    labels={'Spawned admin vehicle':'Admin-Fahrzeug gespawnt','Changed package option':'Paketoption geändert',
            'Banned a player':'Spieler gebannt','Unbanned a player':'Spielerbann aufgehoben',
            'Kicked a player':'Spieler gekickt','Warned a player':'Spieler verwarnt'}
    if action in labels:return labels[action]
    match=re.fullmatch(r'(Set time to|Locked time at) ([0-2]?[0-9]:[0-5][0-9])',action)
    if match:return 'Uhrzeit auf '+match[2]+(' gesetzt' if match[1]=='Set time to' else ' fixiert')
    return action

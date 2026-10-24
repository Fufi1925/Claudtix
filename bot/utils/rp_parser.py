"""Parse untrusted log data without asking an LLM to invent actor identities."""
import re
import unicodedata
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

CONTROL_VERSION = 2
LOG_VERSION = 1

def source_version(source):
    return CONTROL_VERSION if source['kind']=='control' else LOG_VERSION if source['kind']=='logs' else None

def trusted_log_message(message,source):
    if source.get('sender_policy','ids')=='channel_webhooks':return bool(message.webhook_id)
    return bool((message.author.bot or message.webhook_id) and str(message.webhook_id or message.author.id) in source['sender_ids'])

def embed_payload(embed):
    """Preserve every Discord embed field, without credentials or executable URLs."""
    data=embed.to_dict() if hasattr(embed,'to_dict') else embed
    def url(value):
        value=clean(value or '',2048)
        try:parsed=urlparse(value)
        except ValueError:return ''
        return value if parsed.scheme in {'http','https'} and parsed.hostname and not parsed.username and not parsed.password else ''
    result={'title':clean(data.get('title',''),256),'description':clean(data.get('description',''),4096),
        'fields':[{'name':clean(f.get('name',''),256),'value':clean(f.get('value',''),1024),'inline':bool(f.get('inline',False))} for f in data.get('fields',[])[:25]]}
    for key in ('author','footer'):
        value=data.get(key) or {}
        if value:result[key]={k:clean(value[k],2048 if k=='text' else 256) for k in ('name','text') if k in value}
        for k in ('url','icon_url'):
            if value.get(k) and (link:=url(value[k])):result.setdefault(key,{})[k]=link
    for key in ('image','thumbnail'):
        if (link:=url((data.get(key) or {}).get('url'))):result[key]={'url':link}
    if (link:=url(data.get('url'))):result['url']=link
    if data.get('timestamp'):result['timestamp']=clean(data['timestamp'],64)
    if isinstance(data.get('color'),int):result['color']=max(0,min(0xffffff,data['color']))
    return result

def webhook_observation(embed,mapping=None):
    parsed=parse_embed(embed,mapping)
    payload=embed_payload(embed)
    if parsed:return parsed|{'payload':payload}
    if not (payload['title'] or payload['description'] or payload['fields']):return None
    fields={f['name'].strip().casefold():f['value'].strip() for f in payload['fields']}
    mapping=mapping or {}
    action=fields.get(mapping.get('action','Action').strip().casefold(),'')
    author=fields.get(mapping.get('author','Author').strip().casefold(),'')
    target=fields.get(mapping.get('target','Target').strip().casefold(),'')
    return dict(kind=payload['title'] or 'Webhook',action=clean(action or payload['description'] or payload['title'],500),
        actor=identity(author),target=identity(target) if target else None,external_state=mapping.get('event_map',{}).get(action,'event'),payload=payload)
CONTROL_LABEL = re.compile(
    r'(?<![\w@])(?:(?P<display>anzeige[\s_-]*name|display[\s_-]*name|anzeige)|'
    r'(?P<user>@?name|roblox(?:[\s_-]*(?:benutzername|username|name))?|benutzername|username|in[\s_-]*game[\s_-]*name))'
    r'(?=\s|[:=]|$)\s*[:=]?\s*', re.I)


def _control_candidate(value):
    value=value.strip()
    if value.startswith('@') and USERNAME.fullmatch(value[1:]):
        value=value[1:]
    # Require a complete value; free text containing a link is not a claim.
    if USERNAME.fullmatch(value) or PROFILE.fullmatch(value) or MARKDOWN.fullmatch(value):
        return identity(value)
    return None


def control_submission(content):
    """Read one self-reported username plus an optional, distinct display name.

    Channel-specific structured formats only; never choose a display name as
    a fallback username, and never turn a Discord mention into an owner claim.
    """
    value=unicodedata.normalize('NFKC',str(content)).strip()
    if not value or len(value)>4000 or SECRET.search(value):return None
    if re.search(r'<[@#][^>]*>|@(?:everyone|here)\b',value,re.I):return None
    value=re.sub(r'(?m)^\s{0,3}(?:#{1,6}\s+|>\s?)','',value)
    value=value.replace('**','').replace('`','')
    value=re.sub(r'(?<!\w)__([^\n]+?)__(?!\w)',r'\1',value)
    if len(PROFILE.findall(value))>1:return None
    direct=_control_candidate(value)
    if direct:return direct | {'submitted_display_name':''}
    labels=[match for match in CONTROL_LABEL.finditer(value)
            if match.group('display') or ':' in match[0] or '=' in match[0]
            or match.group('user').casefold()=='@name']
    if not labels:return None
    head=value[:labels[0].start()].strip()
    fields={}
    for index,label in enumerate(labels):
        key='display' if label.group('display') else 'user'
        if key in fields:return None
        fields[key]=value[label.end():labels[index+1].start() if index+1<len(labels) else len(value)].strip()
    username=fields.get('user',head)
    if head and 'user' in fields:
        # Common format: "RobloxUser @name\nAnzeigename: Display".
        if fields['user'] or not labels[0].group('user') or labels[0].group('user').casefold()!='@name':return None
        username=head
    if not username:return None
    candidate=_control_candidate(username)
    if not candidate:return None
    display=fields.get('display','')
    if 'display' in fields and (not display or len(display)>100 or '\n' in display or '\r' in display or '://' in display):return None
    return candidate | {'submitted_display_name':clean(display,100)}


def control_identity(content):
    value=control_submission(content)
    return {'id':value['id'],'name':value['name']} if value else None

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

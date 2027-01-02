"""One advertising footer asset for every Discord module."""
from hashlib import sha256
from pathlib import Path
import json
import logging
import threading
import time
import copy
import re
from urllib.parse import urlsplit

FILENAME = "support-footer.gif"
FOOTER = Path(__file__).resolve().parents[1] / "assets" / FILENAME
ATTACHMENT_URL = f"attachment://{FILENAME}"
REVISION = sha256(FOOTER.read_bytes()).hexdigest()[:12]
PUBLIC_URL = f"https://cloudtix.vercel.app/{FILENAME}?v={REVISION}"
_limited = {}
_limit_lock = threading.Lock()
_log = logging.getLogger(__name__)


_BRANDED_FILES = {name: FOOTER.parent / name for name in (FILENAME, "join-welcome.gif", "join-support.gif", "join-contact.gif")}


def _own_file(file):
    try:return file.filename in _BRANDED_FILES and Path(file.fp.name).resolve()==_BRANDED_FILES[file.filename].resolve()
    except (AttributeError,TypeError,ValueError):return False


def _has_banner(kwargs):
    # Defers, modals and ordinary replies must not wait for a Premium DB read.
    if any(_own_file(file) for file in kwargs.get('files') or []):return True
    values=[json.dumps(kwargs[key]) for key in ('json','payload') if isinstance(kwargs.get(key),dict)]
    values.extend(str(part.get('value','')) for key in ('form','multipart') for part in kwargs.get(key) or [] if part.get('name')=='payload_json')
    return any(FILENAME in value or 'banner_cloudtix_nur_wolken_weiss.gif' in value for value in values)


def without_banner(kwargs, own=""):
    """Remove only shipped advertising media, preserving user files/callbacks.
    With ``own`` the shared banner becomes the picture of the server instead.

    Operate on wire copies, never the live View: turning advertising back on
    can reuse the original panel and its callbacks. Mixed uploads retain their
    contents and get the correct Discord multipart/attachment indices.
    """
    files=kwargs.get('files') or []
    # An own picture takes the place of the one shared banner, not of each welcome scene.
    removed={i for i,file in enumerate(files) if _own_file(file) and (not own or file.filename==FILENAME)}
    removed_urls = {"attachment://" + files[i].filename for i in removed}
    def advertisement(url):
        if not isinstance(url,str):return False
        if url in removed_urls:return True
        parsed=urlsplit(url)
        return parsed.scheme=='https' and parsed.hostname in {'cloudtix.vercel.app','cloudtix-kostenlos.vercel.app'} and parsed.path in {'/support-footer.gif','/banner_cloudtix_nur_wolken_weiss.gif'}
    def components(rows):
        result=[]
        for row in rows:
            item=copy.deepcopy(row)
            if item.get('type')==12:
                item['items']=[dict(entry,media={'url':own}) if own and advertisement(entry.get('media',{}).get('url')) else entry for entry in item.get('items',[])
                               if own or not advertisement(entry.get('media',{}).get('url'))]
                if not item['items']:
                    if result and result[-1].get('type')==14:result.pop()
                    continue
            if isinstance(item.get('components'),list):
                item['components']=components(item['components'])
                if not item['components'] and item.get('type') in {1,17}:continue
            result.append(item)
        return result
    mapping={old:new for new,old in enumerate(i for i in range(len(files)) if i not in removed)}
    def payload(value):
        result=copy.deepcopy(value)
        if isinstance(result.get('data'),dict):result['data']=payload(result['data'])
        if isinstance(result.get('components'),list):
            result['components']=components(result['components'])
            if not result['components'] and result.get('flags',0)&32768:
                result['components']=[{'type':10,'content':'-# CloudTIX'}]
        for embed in result.get('embeds',[]):
            if advertisement(embed.get('image',{}).get('url')):
                embed.pop('image',None)
                if own:embed['image']={'url':own}
        if removed and isinstance(result.get('attachments'),list):
            attachments=[]
            for entry in result['attachments']:
                identifier=str(entry.get('id',''))
                if identifier.isdigit() and int(identifier) in removed:continue
                if identifier.isdigit() and int(identifier) in mapping:entry['id']=mapping[int(identifier)]
                attachments.append(entry)
            result['attachments']=attachments
        return result
    result=dict(kwargs)
    for key in ('json','payload'):
        if isinstance(result.get(key),dict):result[key]=payload(result[key])
    for key in ('form','multipart'):
        if not result.get(key):continue
        parts=[];wire=None
        for part in result[key]:
            if part.get('name')=='payload_json':
                wire=payload(json.loads(part['value']));parts.append(dict(part,value=json.dumps(wire)));continue
            match=re.fullmatch(r'files\[(\d+)\]',part.get('name',''))
            if match and int(match[1]) in removed:continue
            if match and int(match[1]) in mapping:part=dict(part,name=f'files[{mapping[int(match[1])]}]')
            parts.append(part)
        if removed and len(removed)==len(files) and wire is not None:
            result.pop(key);result.pop('files',None)
            result['payload' if key=='multipart' else 'json']=wire
        else:result[key]=parts
    if removed and 'files' in result:result['files']=[file for i,file in enumerate(files) if i not in removed]
    return result


def _without_upload(kwargs):
    """Only the shipped public footer may use its existing HTTPS image URL.

    Never drop or publish user attachments. Changing the wire representation
    leaves the original view, callbacks, nonce and allowed mentions intact.
    """
    files = kwargs.get("files")
    if not files or len(files) != 1:
        return None
    file = files[0]
    try:
        own = file.filename == FILENAME and Path(file.fp.name).resolve() == FOOTER.resolve()
    except (AttributeError, TypeError, ValueError):
        return None
    if not own:
        return None
    form = kwargs.get("form") or kwargs.get("multipart")
    if not form:
        return None
    try:
        payload = json.loads(next(part["value"] for part in form if part.get("name") == "payload_json"))
    except (ValueError, KeyError, StopIteration, TypeError):
        return None
    replaced = False
    def rewrite(value):
        nonlocal replaced
        if isinstance(value, str) and value == ATTACHMENT_URL:
            replaced = True
            return PUBLIC_URL
        if isinstance(value, dict):
            result = {}
            for key, item in value.items():
                if key == "attachments" and isinstance(item, list):
                    # Interaction callbacks nest these inside data; ordinary
                    # messages/webhooks carry them at the top level.
                    item = [entry for entry in item if not (isinstance(entry, dict)
                            and str(entry.get("id")) == "0" and entry.get("filename") == FILENAME)]
                result[key] = rewrite(item)
            return result
        if isinstance(value, list):
            return [rewrite(item) for item in value]
        return value
    payload = rewrite(payload)
    if not replaced:
        return None
    result = {key: value for key, value in kwargs.items() if key not in ("files", "form", "multipart")}
    result["payload" if "multipart" in kwargs else "json"] = payload
    return result


async def request(original, route, *, guild_id=None, **kwargs):
    """400001 restricts guild uploads, not channel access or ordinary messages."""
    from discord import HTTPException
    if guild_id and route.method in {'POST','PATCH'} and _has_banner(kwargs) and (any(part in route.path for part in ('/messages','/callback')) or route.path.startswith('/webhooks/')):
        from utils import banner_policy
        own=await banner_policy.replacement(guild_id)
        if own is not None:kwargs=without_banner(kwargs,own)
    alternate = _without_upload(kwargs)
    now = time.monotonic()
    with _limit_lock:
        limited = bool(guild_id and _limited.get(guild_id, 0) > now)
    if alternate is not None and limited:
        return await original(route, **alternate)
    try:
        return await original(route, **kwargs)
    except HTTPException as error:
        if error.status != 403 or error.code != 400001 or alternate is None:
            raise
        if guild_id:
            # A bounded, temporary observation; a later request can try uploads again.
            with _limit_lock:
                if len(_limited) >= 512:
                    _limited.pop(next(iter(_limited)))
                _limited[guild_id] = time.monotonic() + 600
        _log.info("Discord upload restriction 400001: using the existing public animated footer; guild=%s", guild_id)
        return await original(route, **alternate)

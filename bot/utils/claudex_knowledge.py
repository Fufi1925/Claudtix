"""Bounded text extraction; public HTTPS DNS is pinned, never executed."""
from __future__ import annotations
import asyncio
import base64
import hashlib
from html.parser import HTMLParser
import ipaddress
import json
import os
from pathlib import PurePath
import re
import socket
import sys
import aiohttp
from aiohttp.abc import AbstractResolver
from aiohttp.helpers import is_ip_address
from yarl import URL
from utils.claudex_safety import safe_knowledge
from utils import claudex_store as store

MAX_BYTES=256*1024


def public_address(value):
    ip=ipaddress.ip_address(value)
    if not ip.is_global or ip.is_multicast or ip.is_reserved:return False
    if isinstance(ip,ipaddress.IPv6Address) and (ip.ipv4_mapped or ip.sixtofour or ip.teredo or ip in ipaddress.ip_network('64:ff9b::/96') or ip in ipaddress.ip_network('64:ff9b:1::/48')):return False
    return True


def check_url(raw):
    try:
        if not isinstance(raw,str) or len(raw)>2048 or any(ord(c)<32 for c in raw):raise ValueError()
        url=URL(raw)
        if url.scheme!='https' or not url.host or url.port!=443 or url.user is not None or url.password is not None:raise ValueError()
        host=url.host.lower().rstrip('.')
        if '%' in host or host in ('localhost','metadata.google.internal') or host.endswith(('.local','.internal','.localhost','.lan')):raise ValueError()
        try:ipaddress.ip_address(host)
        except ValueError:
            if is_ip_address(host):raise ValueError()
        else:
            if not public_address(host):raise ValueError()
        if any(re.search(r'token|password|secret|api.?key',key,re.I) for key in url.query):raise ValueError()
        return url.with_fragment(None)
    except Exception:raise ValueError('knowledge_url') from None


class PublicResolver(AbstractResolver):
    async def resolve(self,host,port=443,family=socket.AF_INET):
        records=await asyncio.get_running_loop().getaddrinfo(host,port,family=family,type=socket.SOCK_STREAM)
        if not records or any(not public_address(row[4][0]) for row in records):raise ValueError('knowledge_url')
        return [{'hostname':host,'host':row[4][0],'port':port,'family':row[0],'proto':row[2],'flags':socket.AI_NUMERICHOST} for row in records]
    async def close(self):pass


class TextOnly(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.hidden=0;self.parts=[]
    def handle_starttag(self,tag,attrs):
        if tag in {'script','style','code','pre','iframe','object','svg','noscript','template'}:self.hidden+=1
    def handle_endtag(self,tag):
        if tag in {'script','style','code','pre','iframe','object','svg','noscript','template'}:self.hidden=max(0,self.hidden-1)
    def handle_data(self,data):
        if not self.hidden and data.strip():self.parts.append(data.strip())


async def website(raw):
    url=check_url(raw)
    connector=aiohttp.TCPConnector(resolver=PublicResolver(),use_dns_cache=False)
    timeout=aiohttp.ClientTimeout(total=12,connect=4,sock_read=5)
    try:
        async with aiohttp.ClientSession(connector=connector,timeout=timeout,trust_env=False,auto_decompress=False,cookie_jar=aiohttp.DummyCookieJar()) as session:
            for _ in range(4):
                async with session.get(url,allow_redirects=False,headers={'Accept-Encoding':'identity','Accept':'text/html,text/plain'}) as response:
                    if response.status in (301,302,303,307,308):
                        url=check_url(str(url.join(URL(response.headers.get('Location','')))));continue
                    kind=response.headers.get('Content-Type','').split(';')[0].lower()
                    if response.status!=200 or kind not in {'text/html','text/plain'} or response.headers.get('Content-Encoding','identity').lower()!='identity':raise ValueError('knowledge_type')
                    if response.content_length and response.content_length>MAX_BYTES:raise ValueError('knowledge_size')
                    body=bytearray()
                    async for chunk in response.content.iter_chunked(16384):
                        body.extend(chunk)
                        if len(body)>MAX_BYTES:raise ValueError('knowledge_size')
                    text=bytes(body).decode('utf-8-sig',errors='strict')
                    if kind=='text/html':
                        parser=TextOnly();parser.feed(text);text='\n'.join(parser.parts)
                    return str(url),safe_knowledge(text)
    except (aiohttp.ClientError,TimeoutError,UnicodeError):raise ValueError('knowledge_fetch') from None
    raise ValueError('knowledge_url')


PDF_SCRIPT = '''import sys,io,resource
resource.setrlimit(resource.RLIMIT_AS,(268435456,268435456))
resource.setrlimit(resource.RLIMIT_CPU,(3,3))
from pypdf import PdfReader
data=sys.stdin.buffer.read(262145)
if len(data)>262144:raise ValueError()
reader=PdfReader(io.BytesIO(data),strict=True)
if reader.is_encrypted or len(reader.pages)>20:raise ValueError()
parts=[];size=0
for page in reader.pages:
 text=page.extract_text() or ''
 size+=len(text)
 if size>20000:raise ValueError()
 parts.append(text)
sys.stdout.write('\\n'.join(parts))
'''


async def upload(filename,encoded):
    if not isinstance(filename,str) or len(filename)>160 or PurePath(filename).name!=filename or '\\' in filename:raise ValueError('knowledge_type')
    suffix=PurePath(filename).suffix.lower()
    if suffix not in {'.txt','.md','.csv','.pdf'}:raise ValueError('knowledge_type')
    if not isinstance(encoded,str) or len(encoded)>MAX_BYTES*4//3+8:raise ValueError('knowledge_size')
    try:body=base64.b64decode(encoded,validate=True)
    except Exception:raise ValueError('knowledge_type') from None
    if not body or len(body)>MAX_BYTES:raise ValueError('knowledge_size')
    if suffix=='.pdf':
        if not body.startswith(b'%PDF-') or re.search(rb'/(JavaScript|JS|OpenAction|AA|Launch|EmbeddedFile)\b',body):raise ValueError('knowledge_unsafe')
        process=await asyncio.create_subprocess_exec(sys.executable,'-I','-c',PDF_SCRIPT,stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.DEVNULL,
            env={'PATH':os.environ.get('PATH',''),'LANG':'C.UTF-8'},limit=128*1024)
        try:out,_=await asyncio.wait_for(process.communicate(body),timeout=6)
        except asyncio.CancelledError:
            if process.returncode is None:process.kill()
            await process.wait();raise
        except Exception:
            if process.returncode is None:process.kill()
            await process.wait();raise ValueError('knowledge_type') from None
        if process.returncode or len(out)>100000:raise ValueError('knowledge_type')
        text=out.decode('utf8')
    else:
        try:text=body.decode('utf-8-sig',errors='strict')
        except UnicodeError:raise ValueError('knowledge_type') from None
    return safe_knowledge(text)


async def add(guild_id,data):
    if data.get('kind')=='url':title,text=await website(data.get('url'))
    elif data.get('kind')=='file':
        title=data.get('filename');text=await upload(title,data.get('data'))
    else:raise ValueError('knowledge_type')
    await store.add_source(guild_id,data['kind'],title,text,hashlib.sha256(text.encode()).hexdigest())


async def context(guild_id,question):
    words=set(re.findall(r'\w{3,}',question.lower()))
    sources=await store.sources(guild_id,include_content=True)
    sources.sort(key=lambda row:sum(word in row['content'].lower() for word in words),reverse=True)
    chunks=[{'source':row['title'],'facts':row['content'][:2500]} for row in sources[:3]]
    return json.dumps(chunks,ensure_ascii=False)[:9000]

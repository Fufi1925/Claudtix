"""Bounded native Gemini requests; no retired SDK or credential-bearing URLs."""
import asyncio
import base64
import io
import json
import os
import re

import aiohttp
from PIL import Image

_images = asyncio.Semaphore(2)
MAX_IMAGE_BYTES = 8 * 1024 * 1024


async def _json(response):
    body = bytearray()
    async for chunk in response.content.iter_chunked(65536):
        body.extend(chunk)
        if len(body) > 2 * 1024 * 1024:
            raise ValueError('AI response exceeds the size limit.')
    return json.loads(body)


async def generate(api_key, contents, instruction=''):
    if not api_key:
        raise ValueError('Gemini API is not configured.')
    model = os.getenv('GEMINI_MODEL') or os.getenv('AI_CHAT_GEMINI_MODEL') or 'gemini-2.5-flash'
    if not re.fullmatch(r'[A-Za-z0-9._-]{1,100}', model):
        raise ValueError('Invalid Gemini model configuration.')
    body = {'contents': contents, 'generationConfig': {'maxOutputTokens': 2048}}
    if instruction:
        body['system_instruction'] = {'parts': [{'text': instruction}]}
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=35, connect=10)) as session:
        async with session.post(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
                headers={'x-goog-api-key': api_key}, json=body, allow_redirects=False) as response:
            if response.status != 200:
                raise ValueError(f'Gemini is temporarily unavailable (HTTP {response.status}).')
            data = await _json(response)
    parts = [part.get('text', '') for candidate in data.get('candidates', [])
             for part in candidate.get('content', {}).get('parts', []) if not part.get('thought')]
    text = '\n'.join(parts).strip()
    if not text:
        raise ValueError('Gemini returned no text. Please try again.')
    return text


async def chat(api_key, message, history, instruction):
    contents = []
    for entry in history:
        if not isinstance(entry, dict):
            continue
        role = entry.get('role', 'user')
        if role == 'system':
            instruction += '\n' + str(entry.get('content', ''))
            continue
        raw = entry.get('parts') or [entry.get('content', '')]
        if isinstance(raw, str):
            raw = [raw]
        parts = [{'text': part} if isinstance(part, str) else part for part in raw]
        contents.append({'role': 'model' if role in ('model', 'assistant') else 'user', 'parts': parts})
    contents.append({'role': 'user', 'parts': [{'text': message}]})
    return await generate(api_key, contents, instruction)


def _image_part(data):
    with Image.open(io.BytesIO(data)) as image:
        if image.width * image.height > 16 * 1024 * 1024:
            raise ValueError('Image resolution exceeds the limit.')
        mime = {'PNG': 'image/png', 'JPEG': 'image/jpeg', 'WEBP': 'image/webp'}.get(image.format)
        if mime is None:
            # Preserve legacy Pillow-readable formats, including GIFs. The old
            # SDK also sent a still image to the vision model, not a video.
            image.load()
            output = io.BytesIO()
            image.convert('RGB').save(output, format='PNG')
            data = output.getvalue()
            if len(data) > MAX_IMAGE_BYTES:
                raise ValueError('Converted image exceeds 8 MiB.')
            mime = 'image/png'
        else:
            image.verify()
    return {'inline_data': {'mime_type': mime, 'data': base64.b64encode(data).decode('ascii')}}


async def analyze_image(api_key, image_url, instruction):
    from utils.support_audio import check_url, PublicResolver
    target = check_url(image_url)
    async with _images:
        connector = aiohttp.TCPConnector(resolver=PublicResolver())
        async with aiohttp.ClientSession(connector=connector, timeout=aiohttp.ClientTimeout(total=20, connect=5)) as session:
            async with session.get(target, allow_redirects=False) as response:
                if response.status != 200 or int(response.headers.get('Content-Length') or 0) > MAX_IMAGE_BYTES:
                    raise ValueError('Image is unavailable or exceeds 8 MiB.')
                data = bytearray()
                async for chunk in response.content.iter_chunked(65536):
                    data.extend(chunk)
                    if len(data) > MAX_IMAGE_BYTES:
                        raise ValueError('Image exceeds 8 MiB.')
        image = await asyncio.to_thread(_image_part, bytes(data))
        return await generate(api_key, [{'role': 'user', 'parts': [{'text': 'Describe the contents of this image in detail.'}, image]}], instruction)

"""Bounded public enrichment of explicitly visible Discord connections."""
from __future__ import annotations

import asyncio
import re

import httpx


async def github_profiles(snapshot: dict | None) -> list[dict]:
    """No name guessing: verify the GitHub account against Discord's connection ID."""
    if not snapshot or 'connections' not in snapshot.get('scopes', []):
        return []
    accounts = [item for item in snapshot.get('connections', [])
                if item.get('type') == 'github' and item.get('visibility') == 1
                and item.get('verified') is True
                and re.fullmatch(r'[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?', item.get('name', ''))
                and re.fullmatch(r'[0-9]{1,20}', item.get('id', ''))][:4]
    if not accounts:
        return []
    semaphore = asyncio.Semaphore(2)
    async with httpx.AsyncClient(timeout=3, follow_redirects=False,
                                 headers={'Accept': 'application/vnd.github+json',
                                          'User-Agent': 'CloudTIX-Owner-Lookup'}) as client:
        async def collect(account):
            result = {'provider': 'github', 'account_id': account['id'],
                      'name': account['name'], 'url': 'https://github.com/' + account['name'],
                      'status': 'unavailable'}
            async with semaphore:
                try:
                    response = await client.get('https://api.github.com/users/' + account['name'])
                    if response.status_code == 404:
                        result['status'] = 'not_found'
                    elif response.is_success:
                        data = response.json()
                        if not isinstance(data, dict) or str(data.get('id')) != account['id']:
                            result['status'] = 'identity_mismatch'
                        else:
                            result['status'] = 'available'
                            # Never return email, credentials, private repositories or arbitrary payloads.
                            if isinstance(data.get('name'), str): result['public_name'] = data['name'][:500]
                            for key in ('login', 'bio', 'company', 'created_at', 'updated_at'):
                                if isinstance(data.get(key), str): result[key] = data[key][:500]
                            for key in ('public_repos', 'public_gists', 'followers', 'following'):
                                if type(data.get(key)) is int: result[key] = data[key]
                    elif response.status_code in (403, 429):
                        result['status'] = 'rate_limited'
                except (httpx.HTTPError, ValueError, TypeError):
                    pass
            return result
        return await asyncio.gather(*(collect(account) for account in accounts))

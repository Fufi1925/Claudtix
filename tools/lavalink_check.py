#!/usr/bin/env python3
"""Read-only v4 probe from the bot host. Never print endpoints or credentials."""
import importlib.util
import json
from pathlib import Path
import ssl
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


def configuration():
    # Standalone probe also works before the Discord dependencies are installed.
    spec = importlib.util.spec_from_file_location('cloudtix_probe_config', ROOT / 'bot/utils/lavalink_config.py')
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module.configurations()


def probe(node, opener=None):
    request = urllib.request.Request(node.uri + '/v4/info', headers={'Authorization': node.password})
    try:
        if opener is None:
            class NoRedirect(urllib.request.HTTPRedirectHandler):
                def redirect_request(self, *args, **kwargs): return None
            opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))
        with opener.open(request, timeout=10) as response:
            raw = response.read(131073)
            if len(raw) > 131072: raise ValueError()
            info = json.loads(raw)
        version = info.get('version') or {}
        major = version.get('major')
        if major != 4: return {'node': node.identifier, 'ok': False, 'error': 'unsupported_protocol'}
        sources = [item for item in info.get('sourceManagers', []) if isinstance(item, str) and item.isidentifier()][:30]
        plugins = [{'name': str(item.get('name', ''))[:80], 'version': str(item.get('version', ''))[:40]}
                   for item in info.get('plugins', [])[:20] if isinstance(item, dict)]
        return {'node': node.identifier, 'ok': True, 'protocol': 4, 'sourceManagers': sources, 'plugins': plugins,
                'audio_tested': False}
    except urllib.error.HTTPError as error:
        code = 'wrong_password' if error.code == 401 else 'v4_api_missing' if error.code == 404 else 'http_' + str(error.code)
    except Exception as error:
        code = type(error).__name__
    return {'node': node.identifier, 'ok': False, 'error': code}


def main():
    try:
        from dotenv import load_dotenv
        load_dotenv(ROOT / '.env', override=False)
    except ImportError: pass
    try:
        nodes = configuration()
    except ValueError as error:
        print(json.dumps({'ok': False, 'error': getattr(error, 'code', 'invalid_configuration')}))
        return 1
    if not nodes:
        print(json.dumps({'ok': False, 'error': 'not_configured'}))
        return 1
    results = [probe(node) for node in nodes]
    print(json.dumps({'nodes': results}, ensure_ascii=False, indent=2))
    return 0 if all(row['ok'] for row in results) else 1


if __name__ == '__main__':
    raise SystemExit(main())

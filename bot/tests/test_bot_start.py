"""Starts the real bot up to the Discord connection. Loading cogs alone misses faults in setup_hook."""
import ast
import os
from pathlib import Path
import subprocess
import sys

BOT = Path(__file__).resolve().parents[1]
START = '''
import asyncio, os, sys
sys.path.insert(0, sys.argv[1])
import introspect
introspect.workspace()

async def start():
    from core.universitybot import universitybot
    bot = universitybot()
    calls = []
    async def request(route, **kwargs):
        calls.append(route.path)
        if route.path.endswith("/applications/@me"):
            return await info()
        if "/users/" in route.path:
            return {"id": "1", "username": "CloudTIX", "discriminator": "0", "avatar": None}
        return []
    async def login(token):
        return {"id": "1", "username": "CloudTIX", "discriminator": "0", "avatar": None, "bot": True}
    async def info():
        return {"id": "1", "name": "CloudTIX", "icon": None, "description": "", "bot_public": True, "bot_require_code_grant": False,
                "verify_key": "", "flags": 0, "team": None, "owner": {"id": "2", "username": "o", "discriminator": "0", "avatar": None}}
    bot.http.request, bot.http.static_login = request, login
    await asyncio.wait_for(bot.login("synthetic"), 75)
    await asyncio.sleep(1)
    assert bot.get_cog("Jail").watch.is_running()
    print("STARTED", len(bot.cogs), flush=True)

try:
    asyncio.get_event_loop_policy().new_event_loop().run_until_complete(start())
except BaseException:
    import traceback
    traceback.print_exc()
    os._exit(1)
os._exit(0)
'''


def test_bot_reaches_the_discord_connection():
    environment = {key: value for key, value in os.environ.items() if key in {"PATH", "HOME", "LANG", "TMPDIR"}}
    environment.update(PYTHON_DOTENV_DISABLED="1", PYTHONDONTWRITEBYTECODE="1", OWNER_IDS="2")
    result = subprocess.run([sys.executable, "-c", START, str(BOT.parent / "tools/knowledge")],
                            env=environment, capture_output=True, text=True, timeout=90)
    assert result.returncode == 0 and "STARTED" in result.stdout, result.stdout[-1500:] + result.stderr[-3000:]


def _names(node):
    return {(item.asname or item.name).split(".")[0] for item in node.names}


def test_late_imports_never_hide_a_module_name():
    """`import os` inside one branch makes `os` unknown in the rest of that function."""
    problems = []
    for path in BOT.rglob("*.py"):
        if "tests" in path.relative_to(BOT).parts:
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"))
        imports = (ast.Import, ast.ImportFrom)
        known = set().union(*(_names(node) for node in tree.body if isinstance(node, imports)))
        for function in ast.walk(tree):
            if not isinstance(function, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            own, waiting = [], [(node, None) for node in function.body]
            while waiting:
                node, branch = waiting.pop()
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
                    continue
                own.append((node, branch))
                inner = node if isinstance(node, (ast.If, ast.For, ast.While, ast.Try, ast.AsyncFor)) else None
                waiting += [(child, branch or inner) for child in ast.iter_child_nodes(node)]
            for node, branch in own:
                if not isinstance(node, imports):
                    continue
                for name in _names(node) & known:
                    others = [use.lineno for use, _ in own if isinstance(use, ast.Name) and use.id == name]
                    if any(line < node.lineno or branch and line > branch.end_lineno for line in others):
                        problems.append(f"{path.relative_to(BOT)}:{node.lineno} {name}")
    assert problems == []


if __name__ == "__main__":  # Runs before every Infynix release, without the bot's packages.
    test_late_imports_never_hide_a_module_name()
    print("Keine verdeckten Importe")

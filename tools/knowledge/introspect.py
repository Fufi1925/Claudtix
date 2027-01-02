#!/usr/bin/env python3
"""Liest Befehle, Einstellungen und Rechte aus dem geladenen Bot, ohne Anmeldung.

    python tools/knowledge/introspect.py knowledge/_data/runtime.json
    python tools/knowledge/introspect.py --check    nur pruefen, ohne Abhaengigkeiten

Die Ausgabe enthaelt nur Metadaten aus dem Quelltext, keine Serverdaten und
keine Werte aus Umgebungsvariablen. Der Bot arbeitet dabei in einem leeren,
temporaeren Verzeichnis, damit keine echten Datenbanken gelesen werden.
"""
import asyncio
import inspect
import json
import os
import re
from pathlib import Path
import sys
import tempfile
import warnings

ROOT = Path(__file__).resolve().parents[2]
BOT = ROOT / "bot"


def fingerprint():
    """Stand der Befehlsdateien; weicht er ab, ist runtime.json veraltet."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import sources
    files = [path.relative_to(ROOT).as_posix() for folder in ("bot/cogs", "bot/core") for path in (ROOT / folder).rglob("*.py")]
    return sources.digest(files + ["bot/utils/command_catalog.py", "bot/utils/command_metadata.py", "bot/utils/ai_dashboard.py", "bot/utils/guild_settings.py", "bot/utils/ticket_settings.py", "bot/utils/dashboard_roles.py"])


def workspace():
    """Eigene Kopie der Verweise: db/ und Zwischendateien landen nie im Projekt."""
    folder = Path(tempfile.mkdtemp(prefix="cloudtix-knowledge-"))
    for entry in BOT.iterdir():
        if entry.name not in {"db", "jsondb", "data", "__pycache__", "tests"}:
            (folder / entry.name).symlink_to(entry, target_is_directory=entry.is_dir())
    for name in ("db", "jsondb", "data"):
        (folder / name).mkdir()
    if (BOT / "jsondb").is_dir():
        for entry in (BOT / "jsondb").glob("*.json"):
            (folder / "jsondb" / entry.name).write_bytes(entry.read_bytes())
    os.chdir(folder)
    sys.path.insert(0, str(folder))


DECORATOR = re.compile(r"@(?:commands|app_commands|discord\.app_commands)(?:\.checks)?\.(bot_has|has)_(?:guild_)?permissions\(([^)]*)\)")


def decorator_permissions(callback):
    """Rechte stehen im Quelltext; zur Laufzeit ersetzt der Bot diese Pruefungen."""
    rights = {"user": [], "bot": []}
    try:
        source = inspect.getsource(inspect.unwrap(callback))
    except (OSError, TypeError):
        return rights
    source = source.split("async def", 1)[0]
    # Anti-Nuke und AutoMod: gemeinsame Pruefung aus bot/utils/protection_commands.py.
    if "@setup_command(" in source and "administrator=False" not in source:
        rights["user"].append("administrator")
    for kind, arguments in DECORATOR.findall(source):
        rights["bot" if kind == "bot_has" else "user"] += re.findall(r"(\w+)\s*=\s*True", arguments)
    return rights


def parameters(command):
    rows = []
    for name, value in getattr(command, "clean_params", {}).items():
        annotation = value.annotation
        typ = getattr(annotation, "__name__", None) or str(annotation).replace("typing.", "")
        default = None if value.default in (inspect.Parameter.empty, None) else value.default
        rows.append({"name": name, "type": typ.replace("discord.", ""), "required": value.required,
                     "default": str(default)[:80] if default is not None else ""})
    return rows


def project_file(callback):
    """Pfad im Projekt; Bibliotheksbefehle haben keinen."""
    try:
        return Path(inspect.getsourcefile(inspect.unwrap(callback)) or "").resolve().relative_to(ROOT).as_posix()
    except (ValueError, TypeError):
        return ""


def cooldown(command):
    bucket = getattr(command, "_buckets", None)
    limit = getattr(bucket, "_cooldown", None)
    return [int(limit.rate), int(limit.per)] if limit else None


async def main(target):
    from core.universitybot import extensions, universitybot
    from utils import (ai_dashboard, command_catalog, command_metadata, dashboard_roles,
                       guild_modules, guild_settings, ticket_settings)
    bot = universitybot()
    failed = []
    for extension in extensions:
        try:
            await bot.load_extension(extension)
        except Exception as error:  # noqa: BLE001 - Bericht statt Abbruch
            failed.append(f"{extension}: {type(error).__name__}")
    if failed:
        print("Nicht geladen: " + "; ".join(failed), file=sys.stderr, flush=True)
        os._exit(1)
    command_metadata.refresh_command_metadata(bot)
    slash = command_catalog.public_slash_commands(bot)
    prefix = {command.qualified_name: command for command in command_catalog.prefix_commands(bot)}
    commands = {}
    for name, command in prefix.items():
        checks, node, rights = [], command, {"user": [], "bot": []}
        while node is not None:
            checks += node.checks
            for kind, permissions in decorator_permissions(node.callback).items():
                rights[kind] += [item for item in permissions if item not in rights[kind]]
            node = node.parent
        flags = set()
        for check in checks:
            label = getattr(check, "__qualname__", "")
            if "guild_only" in label:
                flags.add("guild_only")
            if "premium" in label.lower():
                flags.add("premium")
            if "is_owner" in label:
                flags.add("owner")
        commands[name] = {
            "description": command_metadata.command_description(command),
            "signature": command.signature, "aliases": sorted(command.aliases),
            "cog": command.cog_name or "", "category": command_catalog.KATEGORIEN.get(command.cog_name or "", ("Allgemein", 6))[0],
            "source": project_file(command.callback),
            "user_permissions": rights["user"], "bot_permissions": rights["bot"], "flags": sorted(flags),
            "cooldown": cooldown(command), "parameters": parameters(command),
            "subcommands": sorted(child.name for child in getattr(command, "commands", ()) if command_catalog.public_command(child)),
            "prefix": True, "slash": name in slash,
        }
    for name, command in slash.items():
        entry = commands.setdefault(name, {
            "description": command.description, "signature": "", "aliases": [],
            "cog": getattr(getattr(command, "binding", None), "qualified_name", ""), "category": "Allgemein",
            "source": "", "user_permissions": [], "bot_permissions": [], "flags": [], "cooldown": None,
            "parameters": [], "subcommands": [], "prefix": False, "slash": True})
        callback = getattr(command, "callback", None)
        if callback and not entry["source"]:
            entry["source"] = project_file(callback)
            rights = decorator_permissions(callback)
            entry["user_permissions"], entry["bot_permissions"] = rights["user"], rights["bot"]
        if not entry["prefix"]:
            entry["category"] = command_catalog.KATEGORIEN.get(entry["cog"], ("Allgemein", 6))[0]
        node = command
        while node is not None:
            defaults = getattr(node, "default_permissions", None)
            if defaults:
                entry["user_permissions"] = [key for key, on in defaults if on]
                entry["flags"] = sorted(set(entry["flags"]) | {"slash_default"})
                break
            node = getattr(node, "parent", None)
        entry["slash_parameters"] = [{"name": p.display_name, "description": str(p.description), "required": p.required,
                                      "choices": [str(choice.name) for choice in p.choices][:25]}
                                     for p in getattr(command, "parameters", ())]
    data = {
        "fingerprint": fingerprint(),
        "commands": dict(sorted(commands.items())),
        "module_fields": ai_dashboard.catalog()["fields"],
        "ticket_fields": {key: value for key, value in ticket_settings.DEFAULTS.items()},
        "guild_settings": [{key: getattr(item, key, None) for key in
                            ("key", "label", "group", "description", "effect", "kind", "default", "choices", "minimum", "maximum")}
                           for item in guild_settings.SETTINGS],
        "module_keys": sorted(guild_modules.MODULE_KEYS), "default_off": sorted(guild_modules.DEFAULT_OFF),
        "permissions": [{"key": p.key, "label": p.label, "group": p.group, "description": p.description}
                        for p in (dashboard_roles.PERMISSIONS.values() if isinstance(dashboard_roles.PERMISSIONS, dict) else dashboard_roles.PERMISSIONS)],
    }
    Path(target).parent.mkdir(parents=True, exist_ok=True)
    Path(target).write_text(json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True, default=str) + "\n", encoding="utf-8")
    print(f"{len(commands)} Befehle, {len(data['module_fields'])} Module mit Feldern", file=sys.__stdout__, flush=True)
    os._exit(0)


if __name__ == "__main__":
    warnings.filterwarnings("ignore")
    if sys.argv[1:] == ["--check"]:
        saved = json.loads((ROOT / "knowledge/_data/runtime.json").read_text(encoding="utf-8")).get("fingerprint")
        print("Befehlsdaten aktuell" if saved == fingerprint() else "Befehlsdaten veraltet")
        raise SystemExit(0 if saved == fingerprint() else 1)
    output = Path(sys.argv[1]).resolve()
    os.environ["TOKEN"] = "x"
    for key in list(os.environ):
        if any(word in key.upper() for word in ("API_KEY", "SECRET", "AIVEN", "DATABASE_URL", "OWNER_IDS")):
            os.environ.pop(key)
    workspace()
    try:
        asyncio.run(main(output))
    except BaseException:  # noqa: BLE001 - Hintergrundthreads halten den Prozess sonst offen
        import traceback
        traceback.print_exc()
        os._exit(1)

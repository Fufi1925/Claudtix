"""Hosted entry point: report safe error codes even if imports/login fail."""
from __future__ import annotations

import os
from pathlib import Path
import runpy
import sqlite3
import time
import traceback


def failure_code(error):
    seen = set()
    while error is not None and id(error) not in seen:
        seen.add(id(error))
        name = type(error).__name__
        if name == "PrivilegedIntentsRequired":
            return "intents_missing"
        if name == "LoginFailure":
            return "invalid_token"
        if getattr(error, "status", None) == 429 or isinstance(error, SystemExit) and error.code == 75:
            return "rate_limited"
        if name in ("ExtensionFailed", "ExtensionNotFound"):
            return "features_unavailable"
        error = getattr(error, "original", None) or error.__cause__ or error.__context__
    return "startup_failed"


def retry_delay(error):
    """Honor Discord's retry header without persisting the response itself."""
    if getattr(error, "status", None) == 429:
        try:
            return max(300, min(float(error.response.headers.get("Retry-After", 300)), 86400))
        except (AttributeError, TypeError, ValueError):
            pass
    return 300


def safe_origin(error):
    """Only exception class and source file/line; no text, locals or source."""
    cause = getattr(error, "original", None) or error
    frames = traceback.extract_tb(cause.__traceback__)
    locations = []
    base = Path(__file__).resolve().parent
    for frame in frames:
        try:
            name = Path(frame.filename).resolve().relative_to(base)
        except ValueError:
            continue
        locations.append(f"{name}:{frame.lineno}")
    return type(cause).__name__[:80] + " at " + ", ".join(locations[-3:])


def report_failure(code, delay=300, origin=""):
    try:
        from database import store
        from database.runtime import enabled
        if store.configured() and not enabled():
            return  # Failed remote initialization must not write a local fallback.
        # No utils import here: this also works when the bot's import graph
        # fails. Match both revision and runtime to exclude obsolete workers.
        with sqlite3.connect(os.environ["CUSTOM_BOT_DB_PATH"], timeout=5) as db:
            db.execute("UPDATE custom_bots SET status='error',error_code=?,error_origin=?,retry_at=?,updated_at=? WHERE guild_id=? AND revision=? AND runtime_id=? AND token_encrypted IS NOT NULL",
                       (code, origin, time.time() + delay, time.time(), os.environ["CUSTOM_BOT_GUILD_ID"],
                        int(os.environ["CUSTOM_BOT_REVISION"]), os.environ["CUSTOM_BOT_RUNTIME_ID"]))
    except Exception:
        pass  # The supervisor still observes the process exit.


if __name__ == "__main__":
    try:
        from database.runtime import install_if_enabled
        install_if_enabled()
        runpy.run_path(str(Path(__file__).with_name("university_bot.py")), run_name="__main__")
    except SystemExit as error:
        if error.code:
            report_failure(failure_code(error), origin=safe_origin(error))
        raise
    except Exception as error:
        report_failure(failure_code(error), retry_delay(error), safe_origin(error))
        raise SystemExit(1) from None

"""Contract between the Discord picker and the MCP JSON-RPC endpoint."""
import asyncio
import json
import subprocess
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from api.routes import compose
from utils import application_emojis


def test_mcp_emoji_parity():
    # Verified IDs from the public CloudTIX application catalog. Never uploaded.
    verified = {
        "neutral_ticket": "1560218951475007528",
        "mono_bot": "1586921625700540438",
        "mono_link": "1586921229674090638",
        "cloudy_break": "1561127888219021313",
    }
    cache = {
        e["key"]: dict(id=verified[e["key"]], name=e["name"], sha256=e["sha256"],
                       animated=e["animated"])
        for e in application_emojis.MANIFEST["emojis"] if e["key"] in verified
    }
    with patch.object(application_emojis, "_cache", return_value=cache):
        picker = asyncio.run(compose.emojis(SimpleNamespace(application_id=123)))
    assert picker["cloudtix_ready"] == len(verified)
    subprocess.run(["node", "scripts/test-mcp-emojis.cjs"], check=True,
                   cwd=Path(__file__).resolve().parents[2] / "dashboard",
                   input=json.dumps(picker), text=True, timeout=30)

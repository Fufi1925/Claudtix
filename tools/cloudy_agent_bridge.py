"""JSON lines between the browser check and Cloudy's real planner. Test use only."""
import asyncio
import json
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "bot"))
from utils import account_preferences, cloudy_chat  # noqa: E402


async def handle(call):
    user = call["user"]
    if call["method"] == "GET":
        return cloudy_chat.history(user)
    if call["method"] == "DELETE":
        cloudy_chat.clear(user)
        return {"cleared": True}
    cloudy_chat.ensure()
    with account_preferences._connect() as db:
        db.execute("UPDATE cloudy_conversations SET last_request=0 WHERE user_id=?", (user,))
    return await cloudy_chat.answer(user, call["data"])


def main():
    with tempfile.TemporaryDirectory() as folder, \
            patch.object(account_preferences, "DB_PATH", str(Path(folder) / "account.db")), \
            patch.object(cloudy_chat.ticket_ai, "api_key_configured", return_value=False):
        for line in sys.stdin:
            call = json.loads(line)
            try:
                answer = {"id": call["id"], "status": 200, "body": asyncio.run(handle(call))}
            except cloudy_chat.ChatBusy:
                answer = {"id": call["id"], "status": 429, "body": {}}
            except Exception as error:  # The check prints it and fails.
                answer = {"id": call["id"], "status": 500, "body": {"detail": repr(error)}}
            print(json.dumps(answer, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()

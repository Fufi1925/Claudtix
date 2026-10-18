#!/bin/bash
set -u

# Save the existing live volume before bootstrap, default files or any writer.
# Neither the uploaded user ZIP nor repository databases are recovery sources.
if ! python "$(dirname "$0")/tools/aiven_deploy_backup.py" --before-start; then
  echo "❌ Existing live data could not be secured in Aiven; this start is stopped."
  exit 1
fi

export PORT=${PORT:-8080}
export DASHBOARD_PORT=${DASHBOARD_PORT:-3000}

# Set NEXTAUTH_URL automatically if not set
if [ -z "${NEXTAUTH_URL:-}" ]; then
  if [ -n "${RAILWAY_PUBLIC_DOMAIN:-}" ]; then
    export NEXTAUTH_URL="https://$RAILWAY_PUBLIC_DOMAIN"
  elif [ -n "${RAILWAY_ENVIRONMENT_ID:-${RAILWAY_PROJECT_ID:-}}" ]; then
    export NEXTAUTH_URL="https://cloudtix.up.railway.app"
  else
    export NEXTAUTH_URL="http://localhost:$PORT"
  fi
  echo "🌐 NEXTAUTH_URL set to: $NEXTAUTH_URL"
fi

# OAuth is extremely strict about redirect_uri. A trailing callback path,
# whitespace, localhost on Railway or a trailing slash can make Discord accept
# the consent and then reject the token exchange. Normalize to one public
# origin before Next.js starts, while keeping intentional custom domains.
NORMALIZED_NEXTAUTH_URL="$(python - "$NEXTAUTH_URL" "${RAILWAY_PUBLIC_DOMAIN:-}" "$(dirname "$0")/bot" <<'PY'
import sys
import runpy
from pathlib import Path
from urllib.parse import urlsplit
# Importing utils.links also executes utils/__init__.py -> Tools, which opens
# prefix.db. With PostgreSQL enabled that path is deliberately a reference,
# not a SQLite database. URL normalization must never bootstrap bot storage.
links = runpy.run_path(str(Path(sys.argv[3]) / "utils" / "links.py"))
PUBLIC_WEBSITE_URL = links["PUBLIC_WEBSITE_URL"]
normalize_public_url = links["normalize_public_url"]
raw = (sys.argv[1] or "").strip().strip('"').strip("'")
railway = (sys.argv[2] or "").strip()
if raw and "://" not in raw:
    raw = "https://" + raw
normalized = normalize_public_url(raw, origin_only=True)
host = (urlsplit(normalized).hostname or "").lower()
railway_origin = normalize_public_url("https://" + railway, origin_only=True) if railway else ""
if not normalized or (railway_origin and host in {"localhost", "127.0.0.1", "0.0.0.0"}):
    normalized = railway_origin or PUBLIC_WEBSITE_URL
print(normalized)
PY
)"
if [ -n "$NORMALIZED_NEXTAUTH_URL" ]; then
  if [ "$NORMALIZED_NEXTAUTH_URL" != "$NEXTAUTH_URL" ]; then
    echo "🛠️ NEXTAUTH_URL normalized: $NEXTAUTH_URL -> $NORMALIZED_NEXTAUTH_URL"
  fi
  export NEXTAUTH_URL="$NORMALIZED_NEXTAUTH_URL"
else
  echo "❌ Failed to resolve a public website origin; stopping before starting services"
  exit 1
fi
export NEXTAUTH_URL_INTERNAL="${NEXTAUTH_URL_INTERNAL:-http://127.0.0.1:$DASHBOARD_PORT}"
echo "🔁 CloudTIX OAuth callback: $NEXTAUTH_URL/api/auth/callback/discord"

# Migrate explicitly configured public links, including isolated OAuth areas.
# Each export is a quoted name=value string; environment contents are not code.
while IFS= read -r public_setting; do
  export "$public_setting"
done < <(python - "$(dirname "$0")/bot" <<'PY'
import os
import sys
import runpy
from pathlib import Path
links = runpy.run_path(str(Path(sys.argv[1]) / "utils" / "links.py"))
normalize_public_url = links["normalize_public_url"]

base = os.environ["NEXTAUTH_URL"]
defaults = {
    "DASHBOARD_URL": base, "DASHBOARD_PUBLIC_URL": base,
    "WEBSITE_URL": base, "PUBLIC_BASE_URL": base,
    "LOUCKUP_BASE_URL": base + "/louckup",
}
for name, fallback in defaults.items():
    raw = os.getenv(name)
    if not raw:
        continue
    value = normalize_public_url(raw, origin_only=name in {
        "DASHBOARD_URL", "DASHBOARD_PUBLIC_URL", "WEBSITE_URL",
    })
    if not value:
        value = fallback
        print(f"[urls] {name} is invalid; using {value}", file=sys.stderr)
    print(f"{name}={value}")
if os.getenv("CORS_ORIGINS"):
    origins = [normalize_public_url(value, origin_only=True) or value.strip()
               for value in os.environ["CORS_ORIGINS"].split(",")]
    print("CORS_ORIGINS=" + ",".join(origins))
PY
)

# ── Louckup (isolated under /louckup, same domain) ────────────────
# Eigener Bereich mit eigener Discord-Application und eigener Sitzung.
if [ -z "${LOUCKUP_BASE_URL:-}" ]; then
  export LOUCKUP_BASE_URL="$NEXTAUTH_URL/louckup"
  echo "🔒 LOUCKUP_BASE_URL set to: $LOUCKUP_BASE_URL"
fi
export LOUCKUP_COOKIE_PATH="${LOUCKUP_COOKIE_PATH:-/louckup}"
if [ -n "${DATA_DIR:-}" ]; then
  mkdir -p "$DATA_DIR/louckup"
  export LOUCKUP_DB_PATH="${LOUCKUP_DB_PATH:-$DATA_DIR/louckup/louckup.db}"
fi
# Wer hier rein darf: LOUCKUP_OWNER_IDS hat Vorrang, sonst gilt die
# Owner-Liste des Bots. Beides leer heisst: niemand kommt auf
# /louckup/dashboard — die Loginseite weist darauf hin.
if [ -z "${LOUCKUP_OWNER_IDS:-}" ] && [ -n "${OWNER_IDS:-}" ]; then
  export LOUCKUP_OWNER_IDS="$OWNER_IDS"
fi
# Wie NEXTAUTH_SECRET: ohne festen Wert sind nach jedem Neustart alle
# Louckup-Sessions ungueltig.
if [ -z "${LOUCKUP_SECRET_KEY:-}" ] && [ -n "${DASHBOARD_API_KEY:-}" ]; then
  export LOUCKUP_SECRET_KEY="$DASHBOARD_API_KEY"
fi

# The main dashboard may use new dedicated names or the legacy variables.
# Dedicated values also repair every older main-dashboard OAuth route that
# still reads DISCORD_CLIENT_*.
if [ -n "${UNIVERSITY_DISCORD_CLIENT_ID:-}" ]; then
  export DISCORD_CLIENT_ID="$UNIVERSITY_DISCORD_CLIENT_ID"
elif [ -n "${MAIN_BOT_CLIENT_ID:-}" ]; then
  export DISCORD_CLIENT_ID="$MAIN_BOT_CLIENT_ID"
fi
if [ -n "${UNIVERSITY_DISCORD_CLIENT_SECRET:-}" ]; then
  export DISCORD_CLIENT_SECRET="$UNIVERSITY_DISCORD_CLIENT_SECRET"
elif [ -n "${MAIN_BOT_CLIENT_SECRET:-}" ]; then
  export DISCORD_CLIENT_SECRET="$MAIN_BOT_CLIENT_SECRET"
fi
if [ -z "${UNIVERSITY_DISCORD_CLIENT_ID:-${MAIN_BOT_CLIENT_ID:-${DISCORD_CLIENT_ID:-}}}" ]; then
  echo "❌ CloudTIX Discord OAuth client ID is missing"
fi
if [ -z "${UNIVERSITY_DISCORD_CLIENT_SECRET:-${MAIN_BOT_CLIENT_SECRET:-${DISCORD_CLIENT_SECRET:-}}}" ]; then
  echo "❌ CloudTIX Discord OAuth client secret is missing"
fi
# IMPORTANT: NEXTAUTH_SECRET must be stable across restarts, otherwise every
# restart invalidates all login cookies and users must authorize Discord again.
if [ -z "${NEXTAUTH_SECRET:-}" ]; then
  if [ -n "${DASHBOARD_API_KEY:-}" ]; then
    export NEXTAUTH_SECRET="$DASHBOARD_API_KEY"
    echo "🔑 NEXTAUTH_SECRET set from DASHBOARD_API_KEY for stable sessions"
  else
    export NEXTAUTH_SECRET=$(head -c 32 /dev/urandom | base64)
    echo "⚠️ NEXTAUTH_SECRET generated automatically. Set it in Railway to keep sessions after restarts."
  fi
fi

# Runtime API environment for the Dashboard server must be exported BEFORE
# starting Next.js. The Dashboard itself runs on port 3000, but its server-side
# API calls must go to the FastAPI/Bot proxy on port 8080.
export API_BASE_URL="http://127.0.0.1:$PORT/api/v1"

# SECURITY: the API key must never be exposed to the browser. Anything named
# NEXT_PUBLIC_* is inlined into the client bundle by Next.js, so the key is
# deliberately NOT mirrored there. Browser requests go through the authorizing
# proxy at /api/bot instead, which attaches the key server-side.
if [ -n "${NEXT_PUBLIC_DASHBOARD_API_KEY:-}" ]; then
  unset NEXT_PUBLIC_DASHBOARD_API_KEY
  echo "🛡️ NEXT_PUBLIC_DASHBOARD_API_KEY was set and has been removed (it would leak the key to browsers)"
fi

# Admin IDs are needed server-side for authorization checks.
#
# The bot reads OWNER_IDS *and* ADMIN_IDS (utils/dashboard_roles.py), the
# dashboard proxy only ever read ADMIN_IDS. On a deployment that sets just
# OWNER_IDS — which is what the Railway setup does — the two disagreed:
# the bot considered the deployer an owner, the proxy did not, and every
# admin request was rejected before it ever reached the bot. Filling the
# gap here keeps both halves on the same list.
if [ -z "${ADMIN_IDS:-}" ] && [ -n "${NEXT_PUBLIC_ADMIN_IDS:-}" ]; then
  export ADMIN_IDS="$NEXT_PUBLIC_ADMIN_IDS"
fi
if [ -z "${ADMIN_IDS:-}" ] && [ -n "${OWNER_IDS:-}" ]; then
  export ADMIN_IDS="$OWNER_IDS"
  echo "🔑 ADMIN_IDS taken from OWNER_IDS so the dashboard agrees with the bot"
fi

echo "=========================================="
echo "🤖 Starting CloudTIX..."
echo "=========================================="
echo "📡 Bot + API: port $PORT"
echo "🖥️ Dashboard: port $DASHBOARD_PORT"
echo "=========================================="

DASHBOARD_PID=""
cleanup() {
  if [ -n "$DASHBOARD_PID" ] && kill -0 "$DASHBOARD_PID" 2>/dev/null; then
    echo "🧹 Stopping Dashboard (PID: $DASHBOARD_PID)"
    kill "$DASHBOARD_PID" 2>/dev/null || true
    wait "$DASHBOARD_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# Start Dashboard standalone server
cd /app/dashboard/standalone
ls -la server.js 2>/dev/null || echo "⚠️ server.js not found!"
# Keep the real Node PID for cleanup, mirror errors into Railway logs, and
# retain the local log used by the readiness checks below.
HOSTNAME=0.0.0.0 PORT=$DASHBOARD_PORT node server.js > >(tee /tmp/dashboard.log) 2>&1 &
DASHBOARD_PID=$!
echo "✅ Dashboard started on port $DASHBOARD_PORT (PID: $DASHBOARD_PID)"

# Wait for dashboard to be ready
echo "⏳ Waiting for Dashboard to be ready..."
for i in $(seq 1 30); do
  if curl --fail --silent --max-time 2 "http://127.0.0.1:$DASHBOARD_PORT" > /dev/null 2>&1; then
    echo "✅ Dashboard is ready!"
    break
  fi
  if ! kill -0 "$DASHBOARD_PID" 2>/dev/null; then
    echo "❌ Dashboard process exited early. Logs:"
    cat /tmp/dashboard.log 2>/dev/null | tail -30
    exit 1
  fi
  if [ "$i" = "30" ]; then
    echo "❌ Dashboard failed to start. Logs:"
    cat /tmp/dashboard.log 2>/dev/null | tail -30
    exit 1
  fi
  sleep 1
done

# Start Bot (logs go to stdout for visibility)
echo ""
echo "🚀 Starting Bot + API server on port $PORT..."
echo "=========================================="
cd /app/bot
python university_bot.py 2>&1
BOT_EXIT=$?

echo ""
echo "❌ Bot exited with code $BOT_EXIT"
cleanup
trap - EXIT INT TERM

# Exit code 75 means Discord is rate limiting our login attempts. Restarting
# quickly makes that worse — every attempt extends the block — so back off
# for a long time instead. Anything else is likely a crash worth retrying.
if [ "$BOT_EXIT" = "75" ]; then
  RATE_LIMIT_BACKOFF=${RATE_LIMIT_BACKOFF:-900}
  echo "🛑 Discord login rate limit hit."
  echo "   Waiting ${RATE_LIMIT_BACKOFF}s before trying again so the block can expire."
  echo "   Restarting the service now would only extend it."
  sleep "$RATE_LIMIT_BACKOFF"
else
  echo "Restarting in 15 seconds..."
  sleep 15
fi

exec "$0"

/**
 * CloudTIX status monitor for Cloudflare Workers (free plan).
 * Runs every minute, independent of Vercel and Infynix, and serves the same
 * JSON as statusbot/status_bot.py. Missing time is never counted as uptime.
 */
const IDS = ["server", "website", "api", "bot"];
const STATES = ["operational", "degraded", "down", "maintenance"];
const DAY = 86400;
const KEEP_DAYS = 90;
/** One check vouches for at most this long. Longer gaps stay unmeasured. */
const MAX_GAP = 150;
const RETRY_AFTER_MS = 10_000;

/** Ask the website once. It reports the bot server, API and bot separately. */
export async function probe(origin, fetcher = fetch, clock = Date.now) {
  const started = clock();
  const at = () => Math.floor(clock() / 1000);
  const missing = (state) => ({
    website: { state, checked_at: at() },
    ...Object.fromEntries(["server", "api", "bot"].map((id) => [id, { state: "unknown", checked_at: at() }])),
  });
  let response;
  try {
    response = await fetcher(`${origin}/api/health?backend=1`, {
      headers: { accept: "application/json", "user-agent": "CloudTIX-Status" },
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return missing("down");
  }
  const total = clock() - started;
  let value;
  try {
    value = await response.json();
  } catch {
    // A refused monitor (403, 429, redirect) says nothing about visitors.
    return missing(response.status >= 500 ? "down" : "unknown");
  }
  const flags = ["backend_reachable", "backend_ready", "backend_authenticated"];
  if (!value || !flags.every((key) => typeof value[key] === "boolean"))
    return missing(response.status >= 500 ? "down" : "unknown");
  const { backend_reachable: reachable, backend_ready: ready, backend_authenticated: accepted } = value;
  const trip = Number.isFinite(value.backend_roundtrip_ms) && value.backend_roundtrip_ms >= 0 ? value.backend_roundtrip_ms : null;
  return {
    website: { state: "operational", checked_at: at(), latency_ms: total },
    server: { state: reachable ? "operational" : "down", checked_at: at(), latency_ms: reachable ? trip : null },
    api: { state: accepted ? "operational" : reachable ? "degraded" : "down", checked_at: at(), latency_ms: accepted ? trip : null },
    bot: { state: ready ? "operational" : reachable ? "degraded" : "unknown", checked_at: at() },
  };
}

const failed = (components) => IDS.some((id) => ["down", "degraded"].includes(components[id].state));

/** A single failed request is confirmed once before it counts as a disruption. */
export async function check(origin, fetcher = fetch, clock = Date.now, wait = (ms) => new Promise((done) => setTimeout(done, ms))) {
  const first = await probe(origin, fetcher, clock);
  if (!failed(first)) return first;
  await wait(RETRY_AFTER_MS);
  return probe(origin, fetcher, clock);
}

export function overall(components) {
  if (components.server.state === "unknown") return "unknown";
  if (components.server.state === "down") return "down";
  return components.bot.state === "operational" ? "online" : "starting";
}

/** Split [from, to] at UTC midnight, so every second lands in its own day. */
export function segments(from, to) {
  const parts = [];
  for (let left = from; left < to; ) {
    const start = Math.floor(left / DAY) * DAY;
    const right = Math.min(to, start + DAY);
    parts.push([start, right - left]);
    left = right;
  }
  return parts;
}

const readState = async (db) => {
  const row = await db.prepare("SELECT value FROM state WHERE id = 1").first();
  return row ? JSON.parse(row.value) : null;
};

/** Credit the time since the last check to the state seen back then. */
export async function record(db, components, now) {
  const previous = await readState(db);
  if (previous && now - previous.checked_at < 20) return previous;
  const statements = [];
  if (previous) {
    const until = Math.min(now, previous.checked_at + MAX_GAP);
    for (const id of IDS) {
      const { state, latency_ms: latency } = previous.components[id] ?? {};
      if (!STATES.includes(state)) continue;
      for (const [start, seconds] of segments(previous.checked_at, until)) {
        const timed = Number.isFinite(latency);
        // The column name comes from the fixed STATES list above.
        statements.push(
          db.prepare(
            `INSERT INTO days (component, start, ${state}, latency_sum, latency_seconds) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT (component, start) DO UPDATE SET ${state} = ${state} + ?3,
             latency_sum = latency_sum + ?4, latency_seconds = latency_seconds + ?5`,
          ).bind(id, start, seconds, timed ? latency * seconds : 0, timed ? seconds : 0),
        );
      }
    }
  }
  const state = overall(components);
  const next = { checked_at: now, state, since: previous?.state === state ? previous.since : now, components };
  statements.push(
    db.prepare("INSERT INTO state (id, value) VALUES (1, ?1) ON CONFLICT (id) DO UPDATE SET value = ?1").bind(JSON.stringify(next)),
  );
  // Old days are removed once a day, not on every check.
  if (!previous || Math.floor(previous.checked_at / DAY) !== Math.floor(now / DAY))
    statements.push(db.prepare("DELETE FROM days WHERE start < ?1").bind((Math.floor(now / DAY) - KEEP_DAYS) * DAY));
  await db.batch(statements);
  if (previous && previous.state !== state) console.log(JSON.stringify({ event: "state", from: previous.state, to: state }));
  return next;
}

export async function status(db) {
  const value = await readState(db);
  if (!value) return null;
  const { components } = value;
  return {
    state: value.state,
    since: value.since,
    maintenance: false,
    maintenance_note: "",
    brand: "CloudTIX",
    components,
    main: {
      reachable: components.server.state === "operational",
      bot_ready: components.bot.state === "operational",
      dashboard: components.website.state === "operational" ? "online" : "unknown",
      latency_ms: components.server.latency_ms ?? null,
      checked_at: value.checked_at,
    },
    uptime: { known: false },
    history_persistent: true,
  };
}

export async function history(db, hours, now) {
  const count = Math.max(1, Math.min(KEEP_DAYS, Math.ceil(hours / 24)));
  const first = (Math.floor(now / DAY) - count + 1) * DAY;
  const { results } = await db.prepare("SELECT * FROM days WHERE start >= ?1 ORDER BY start").bind(first).all();
  const components = Object.fromEntries(IDS.map((id) => [id, []]));
  for (const row of results)
    components[row.component]?.push({
      start: row.start,
      end: Math.min(row.start + DAY, now),
      known_seconds: row.operational + row.degraded + row.down + row.maintenance,
      operational_seconds: row.operational,
      degraded_seconds: row.degraded,
      down_seconds: row.down,
      maintenance_seconds: row.maintenance,
      latency_ms: row.latency_seconds > 0 ? Math.round(row.latency_sum / row.latency_seconds) : null,
    });
  return { hours: count * 24, components, slots: [], uptime: { known: false }, errors: { known: false }, persistent: true, keep_days: KEEP_DAYS };
}

const NAMES = { server: "Bot server", website: "Website", api: "API", bot: "Discord bot" };
const LABELS = {
  operational: ["🟢", "Operational"],
  degraded: ["🟡", "Degraded"],
  down: ["🔴", "Down"],
  maintenance: ["🔵", "Maintenance"],
  unknown: ["⚪", "Unconfirmed"],
};
const IMPACT = {
  server: "The bot and dashboard data cannot be reached.",
  website: "The homepage, sign-in and dashboard may not load.",
  api: "The dashboard may not load or save settings.",
  bot: "Commands, tickets and moderation may not respond.",
};
const COLOURS = { good: 0x3ba55d, warn: 0xfaa61a, bad: 0xed4245, none: 0x4f545c };
/** Restarts are usually over by then and would only train people to look away. */
const ALERT_AFTER = 110;
const PANEL_EVERY = 290;

const isBad = (component) => ["down", "degraded"].includes(component?.state);
const names = (ids) => new Intl.ListFormat("en", { type: "conjunction" }).format(ids.map((id) => NAMES[id]));
const line = (content) => ({ type: 10, content });
const rule = { type: 14, divider: true, spacing: 1 };

export function length(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} hr${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

/** Only links that Discord issues for webhooks are ever called. */
export function webhook(value) {
  const match = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d{17,20})\/([\w-]{40,120})\/?$/.exec((value ?? "").trim());
  return match ? { id: match[1], base: `https://discord.com/api/v10/webhooks/${match[1]}/${match[2]}` } : null;
}

export function panelMessage(components, past, now, website) {
  const affected = IDS.filter((id) => isBad(components[id]));
  const unknown = IDS.some((id) => components[id].state === "unknown");
  const title = affected.length
    ? `${names(affected)} ${affected.length > 1 ? "are" : "is"} disrupted`
    : unknown ? "Not every service is confirmed" : "All services are running";
  const colour = affected.some((id) => components[id].state === "down") ? "bad" : affected.length ? "warn" : unknown ? "none" : "good";
  const first = Math.min(...IDS.flatMap((id) => past[id].map((day) => day.start)));
  const rows = IDS.map((id) => {
    const [mark, label] = LABELS[components[id].state] ?? LABELS.unknown;
    const known = past[id].reduce((sum, day) => sum + day.known_seconds, 0);
    const good = past[id].reduce((sum, day) => sum + day.operational_seconds, 0);
    const facts = [];
    // Cut, never rounded up: 99.996 % must not read as 100 %.
    if (known) facts.push(`${Math.floor((good / known) * 10000 + 1e-7) / 100}% available`);
    if (Number.isFinite(components[id].latency_ms)) facts.push(`responds in ${Math.round(components[id].latency_ms)} ms`);
    return `${mark} **${NAMES[id]}** · ${label}${facts.length ? `\n-# ${facts.join(" · ")}` : ""}`;
  });
  const span = Number.isFinite(first) ? ` Availability covers measured time since <t:${first + DAY / 2}:D>.` : "";
  return {
    flags: 32768,
    allowed_mentions: { parse: [] },
    components: [{
      type: 17,
      accent_color: COLOURS[colour],
      components: [
        line(`## ${title}`), rule, line(rows.join("\n")), rule,
        line(`-# Checked <t:${now}:R>, refreshed every 5 minutes.${span}\n[Open the status page](${website}/status)`),
      ],
    }],
  };
}

export function incidentMessage(incident, components, resolved, role, website) {
  const { affected, since, good } = incident;
  const body = resolved
    ? [line(`## ${names(affected)} ${affected.length > 1 ? "are" : "is"} running again`), line(`Disrupted for **${length(good - since)}**, from <t:${since}:t> to <t:${good}:t>.`)]
    : [
        line(`## ${names(affected)} ${affected.length > 1 ? "are" : "is"} disrupted`),
        line(affected.map((id) => `**${NAMES[id]}** · ${(LABELS[components[id].state] ?? LABELS.unknown)[1]}\n${IMPACT[id]}`).join("\n")),
        line(`Started <t:${since}:t>. The cause is not confirmed yet. We post here once it is over.`),
      ];
  return {
    flags: 32768,
    allowed_mentions: { parse: [], roles: role && !resolved ? [role] : [] },
    components: [
      ...(role && !resolved ? [line(`<@&${role}>`)] : []),
      {
        type: 17,
        accent_color: resolved ? COLOURS.good : affected.some((id) => components[id].state === "down") ? COLOURS.bad : COLOURS.warn,
        components: [...body, rule, line(`[Open the status page](${website}/status)`)],
      },
    ],
  };
}

async function deliver(hook, message, website, id, fetcher) {
  const response = await fetcher(id ? `${hook.base}/messages/${id}?with_components=true` : `${hook.base}?wait=true&with_components=true`, {
    method: id ? "PATCH" : "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(id ? message : { ...message, username: "CloudTIX Status", avatar_url: `${website}/icon-192.png` }),
    signal: AbortSignal.timeout(10_000),
  });
  const value = await response.json().catch(() => ({}));
  // The address contains the key, so only status and Discord's code are logged.
  if (!response.ok) console.error(JSON.stringify({ event: "discord_failed", status: response.status, code: value.code ?? null }));
  return { ok: response.ok, id: value.id ?? id, gone: value.code === 10008 };
}

/** Keep one live panel and announce disruptions that last. Failures retry next minute. */
export async function notify(env, components, now, fetcher = fetch) {
  const hook = webhook(env.DISCORD_WEBHOOK_URL);
  if (!hook) {
    if (env.DISCORD_WEBHOOK_URL) console.error(JSON.stringify({ event: "discord_webhook_invalid" }));
    return null;
  }
  const row = await env.DB.prepare("SELECT value FROM discord WHERE id = 1").first();
  let saved = row ? JSON.parse(row.value) : {};
  if (saved.hook !== hook.id) saved = { hook: hook.id };
  const role = /^\d{17,20}$/.test(env.DISCORD_ALERT_ROLE_ID ?? "") ? env.DISCORD_ALERT_ROLE_ID : null;
  const website = env.WEBSITE_URL;
  try {
    const bad = IDS.filter((id) => isBad(components[id]));
    if (bad.length) {
      const incident = (saved.incident ??= { since: now, affected: [], alerted: false });
      incident.affected = IDS.filter((id) => bad.includes(id) || incident.affected.includes(id));
      delete incident.good;
      if (!incident.alerted && now - incident.since >= ALERT_AFTER) {
        const current = { ...incident, affected: bad };
        incident.alerted = (await deliver(hook, incidentMessage(current, components, false, role, website), website, null, fetcher)).ok;
      }
    } else if (saved.incident && saved.incident.affected.every((id) => components[id].state === "operational")) {
      // Two good checks in a row end a disruption.
      const { incident } = saved;
      if (!incident.good) incident.good = now;
      else if (!incident.alerted || (await deliver(hook, incidentMessage(incident, components, true, role, website), website, null, fetcher)).ok)
        delete saved.incident;
    }
    const look = IDS.map((id) => components[id].state).join();
    const panel = saved.panel;
    if (!panel || panel.look !== look || now - panel.at >= PANEL_EVERY) {
      const message = panelMessage(components, (await history(env.DB, 720, now)).components, now, website);
      let sent = await deliver(hook, message, website, panel?.id, fetcher);
      if (sent.gone) sent = await deliver(hook, message, website, null, fetcher);
      if (sent.ok) saved.panel = { id: sent.id, look, at: now };
    }
  } finally {
    await env.DB.prepare("INSERT INTO discord (id, value) VALUES (1, ?1) ON CONFLICT (id) DO UPDATE SET value = ?1").bind(JSON.stringify(saved)).run();
  }
  return saved;
}

const json = (value, code = 200, age = 0) =>
  Response.json(value, {
    status: code,
    headers: {
      "access-control-allow-origin": "*",
      "cache-control": age ? `public, max-age=${age}` : "no-store",
      "x-content-type-options": "nosniff",
    },
  });

/** Public figures only, identical for every visitor. Saves database reads. */
const cache = new Map();
async function remember(key, seconds, load) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await load();
  if (value) cache.set(key, { value, until: Date.now() + seconds * 1000 });
  return value;
}

export default {
  async scheduled(_event, env) {
    const components = await check(env.WEBSITE_URL);
    const now = Math.floor(Date.now() / 1000);
    await record(env.DB, components, now);
    try {
      await notify(env, components, now);
    } catch (error) {
      // Discord being away must never stop the measurements.
      console.error(JSON.stringify({ event: "discord_error", error: error?.name }));
    }
  },
  async fetch(request, env) {
    if (!["GET", "HEAD"].includes(request.method)) return json({ error: "Method not allowed" }, 405);
    const url = new URL(request.url);
    try {
      if (url.pathname === "/status.json") {
        const value = await remember("status", 10, () => status(env.DB));
        return value ? json(value, 200, 10) : json({ error: "No measurement yet" }, 503);
      }
      if (url.pathname === "/history.json") {
        const wanted = Number(url.searchParams.get("hours"));
        const hours = [24, 168, 720, 2160].includes(wanted) ? wanted : 2160;
        return json(await remember(`history-${hours}`, 60, () => history(env.DB, hours, Math.floor(Date.now() / 1000))), 200, 60);
      }
      if (url.pathname === "/health") return json({ status: "ok" });
      return json({ error: "Not found" }, 404);
    } catch (error) {
      console.error(JSON.stringify({ event: "request_failed", path: url.pathname, error: error?.name }));
      return json({ error: "Temporarily unavailable" }, 503);
    }
  },
};

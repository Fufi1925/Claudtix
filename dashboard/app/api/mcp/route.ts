import { randomBytes } from "node:crypto";
import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { bodyDigest, signedActorHeader } from "@/lib/internal-claims";

const tools = [
  {
    name: "status",
    description:
      "Get your one-time pairing code or check the connection, supported modules and latest proposal status.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "propose",
    description:
      "Apply a plan immediately if all keys are in automatic, otherwise submit for review. Only applied means saved. Use status for valid keys. Welcome replaces the existing greeting with plain text and enables it.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        modules: { type: "object", additionalProperties: { type: "boolean" } },
        welcome: {
          type: "object",
          additionalProperties: false,
          required: ["channel_id", "message"],
          properties: {
            channel_id: { type: "string", pattern: "^[0-9]{17,20}$" },
            message: { type: "string", maxLength: 2000 },
          },
        },
      },
    },
  },
];
const instructions =
  "Call status first. Show only the pairing code and account link. Never disclose session headers. Only propose requested changes. Wait for dashboard approval if pending. See https://cloudtix.vercel.app/cloudtix-ai.json";
const headers = { "Cache-Control": "no-store" };
function validOrigin(req: Request) {
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(req.url).origin;
}

async function device(session: string, action: string, args: unknown = {}) {
  const url = new URL(backendApiBaseUrl() + "/dashboard-ai/device");
  const body = JSON.stringify({
    digest: await bodyDigest(session),
    action,
    args,
  });
  const auth = {
    "Content-Type": "application/json",
    Authorization: "Bearer " + process.env.DASHBOARD_API_KEY,
  };
  const proof = await signedActorHeader(
    url,
    "POST",
    "public",
    false,
    auth,
    body,
    "public",
  );
  return backendFetch(url, {
    method: "POST",
    headers: { ...auth, "X-Cloudtix-Actor": proof },
    body,
  });
}

export async function POST(req: Request) {
  if (!validOrigin(req)) return new Response(null, { status: 403 });
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const raw = await req.text();
  if (raw.length > 16000) return new Response(null, { status: 413 });
  const rpc = await Promise.resolve()
    .then(() => JSON.parse(raw))
    .catch(() => null);
  if (rpc?.jsonrpc !== "2.0" || typeof rpc.method !== "string")
    return new Response(null, { status: 400 });
  const { id, method, params } = rpc;
  const reply = (result: unknown, extra = {}) =>
    Response.json(
      { jsonrpc: "2.0", id, result },
      { headers: { ...headers, ...extra } },
    );
  const error = (code: number, message: string) =>
    Response.json(
      { jsonrpc: "2.0", id: id ?? null, error: { code, message } },
      { headers },
    );
  const session = req.headers.get("mcp-session-id") || "";
  try {
    if (method === "initialize") {
      const sid = randomBytes(32).toString("hex");
      const res = await device(sid, "initialize");
      if (!res.ok) return error(-32000, "Pairing unavailable. Retry later.");
      const version = params?.protocolVersion;
      return reply(
        {
          protocolVersion: ["2025-03-26", "2025-06-18", "2025-11-25"].includes(
            version,
          )
            ? version
            : "2025-11-25",
          capabilities: { tools: {} },
          serverInfo: { name: "CloudTIX", version: "1.0.0" },
          instructions,
        },
        { "Mcp-Session-Id": sid },
      );
    }
    if (!/^[a-f0-9]{64}$/.test(session))
      return new Response(null, { status: 400 });
    if (id === undefined) return new Response(null, { status: 202 });
    if (method === "ping") return reply({});
    if (method === "tools/list") return reply({ tools });
    if (method !== "tools/call") return error(-32601, "Unknown method");
    if (!tools.some((t) => t.name === params?.name))
      return error(-32602, "Unknown tool");
    const res = await device(session, params.name, params.arguments);
    if (res.status === 404) return new Response(null, { status: 404 });
    const result = res.ok
      ? await res.json()
      : {
          error:
            res.status === 409
              ? "Pending proposal. Wait for approval."
              : res.status === 400
                ? "Check module names, welcome text and channel ID."
                : "Service unavailable.",
        };
    return reply({
      content: [{ type: "text", text: JSON.stringify(result) }],
      isError: !res.ok,
    });
  } catch {
    return error(-32603, "CloudTIX unavailable");
  }
}

export async function DELETE(req: Request) {
  const session = req.headers.get("mcp-session-id") || "";
  if (!validOrigin(req) || !/^[a-f0-9]{64}$/.test(session))
    return new Response(null, { status: 403 });
  const res = await device(session, "close");
  return new Response(null, { status: res.ok ? 204 : res.status });
}

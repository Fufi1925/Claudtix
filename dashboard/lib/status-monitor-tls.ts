import "server-only";
import { X509Certificate } from "node:crypto";
import { rootCertificates } from "node:tls";
import { Agent, fetch as trustedFetch } from "undici";

let connection: { origin: string; pem: string; agent: Agent } | undefined;

/** Only the configured monitor origin may use its local CA. No redirects. */
export async function statusMonitorFetch(input: string, signal: AbortSignal, method: "GET" | "POST" = "GET") {
  const target = new URL(input);
  const configured = new URL(process.env.STATUS_BOT_URL || "");
  if (
    target.origin !== configured.origin ||
    target.protocol !== "https:" ||
    target.username ||
    target.password
  )
    throw new Error("Invalid status monitor origin");
  const pem = (process.env.STATUS_BOT_TLS_CA_CERT || "")
    .replace(/\\n/g, "\n")
    .trim();
  const certificate = new X509Certificate(pem);
  if (!certificate.ca || Date.parse(certificate.validTo) <= Date.now())
    throw new Error("Status monitor CA is invalid");
  if (
    !connection ||
    connection.origin !== configured.origin ||
    connection.pem !== pem
  ) {
    const previous = connection;
    connection = {
      origin: configured.origin,
      pem,
      agent: new Agent({
        connect: { ca: [...rootCertificates, pem], rejectUnauthorized: true },
      }),
    };
    if (previous) void previous.agent.close();
  }
  return trustedFetch(target, {
    method,
    dispatcher: connection.agent,
    signal,
    redirect: "error",
    headers: { "cache-control": "no-cache" },
  });
}

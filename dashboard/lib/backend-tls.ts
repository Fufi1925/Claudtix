import { X509Certificate } from "node:crypto";
import { Agent, buildConnector, setGlobalDispatcher } from "undici";

/** Private CA is trusted only for the explicitly configured bot origin. */
export function configureBackendTls() {
  const pem = process.env.BACKEND_TLS_CA_CERT?.replace(/\\n/g, "\n");
  if (!pem) return;
  const origin = new URL(process.env.API_BASE_URL || "");
  if (origin.protocol !== "https:" || origin.username || origin.password) throw new Error("Backend TLS requires an HTTPS origin");
  const certificate = new X509Certificate(pem);
  const now = Date.now();
  if (!certificate.checkHost(origin.hostname) || Date.parse(certificate.validFrom) > now || Date.parse(certificate.validTo) < now) {
    throw new Error("Backend certificate hostname or validity does not match");
  }
  const pinned = buildConnector({ ca: pem, rejectUnauthorized: true });
  const standard = buildConnector({ rejectUnauthorized: true });
  const expectedPort = origin.port || "443";
  setGlobalDispatcher(new Agent({
    connect(options, callback) {
      const connector = options.hostname === origin.hostname && String(options.port || "443") === expectedPort ? pinned : standard;
      connector(options, callback);
    },
  }));
}

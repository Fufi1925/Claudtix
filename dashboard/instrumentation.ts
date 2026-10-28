export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.BACKEND_TLS_CA_CERT) {
    const { configureBackendTls } = await import("./lib/backend-tls");
    configureBackendTls();
  }
}

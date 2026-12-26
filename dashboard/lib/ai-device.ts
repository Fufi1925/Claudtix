import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { bodyDigest, signedActorHeader } from "@/lib/internal-claims";
export async function device(
  session: string,
  action: string,
  args: unknown = {},
) {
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

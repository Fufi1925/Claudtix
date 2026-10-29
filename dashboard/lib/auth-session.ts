import { requireSecurityKey } from "./security-keys";
/** Shared by NextAuth and its Edge verifier; never reuse the API key. */
export function getAuthSecret(): string {
  return requireSecurityKey("NEXTAUTH_SECRET");
}

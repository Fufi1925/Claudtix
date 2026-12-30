import { HOME_2027_PATH } from "./home-2027";
import { HOME_SKY_PATH } from "./home-sky";

/** Public route identity only; dashboard and API routes never receive a design. */
export function publicPageDesign(path: string): string | null {
  if (/^\/(dashboard|api)(\/|$)/.test(path)) return null;
  if (path === "/" || path === "/new-homepage" || path === HOME_2027_PATH || path === HOME_SKY_PATH) return "home";
  if (path === "/team/apply") return "application";
  if (path.startsWith("/team/")) return "profile";
  if (path.startsWith("/ideas/")) return path === "/ideas/new" ? "idea-editor" : path === "/ideas/me" ? "my-ideas" : "idea-detail";
  if (path.startsWith("/auth/")) return "auth";
  if (path.startsWith("/verify/")) return "verification";
  const routes: Record<string, string> = { "/docs": "docs", "/commands": "commands", "/status": "status", "/team": "team", "/premium": "premium", "/growth": "growth", "/wachstum": "growth", "/ideas": "ideas", "/privacy": "privacy", "/terms": "terms", "/imprint": "imprint", "/cookies": "cookies", "/legal": "legal", "/honeypot/stats": "honeypot", "/konto": "account", "/account": "account", "/wartung": "maintenance", "/firewall-blocked": "security" };
  return routes[path] || "utility";
}

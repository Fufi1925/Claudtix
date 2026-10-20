import { useSyncExternalStore } from "react";
const subscribers = new Set<() => void>();
function navigate(path: string) { window.history.replaceState({}, "", path + window.location.search); for (const subscriber of subscribers) subscriber(); }
const router = { replace: navigate, push: navigate, refresh: () => {} };
export const useRouter = () => router;
export const usePathname = () => useSyncExternalStore(callback => { subscribers.add(callback); return () => subscribers.delete(callback); }, () => window.location.pathname);
export function currentSetup() {
  const gid = window.location.pathname.match(/guild\/(\d+)/)?.[1] || "123";
  const user = new URLSearchParams(window.location.search).get("user") || "10";
  const data = JSON.parse(localStorage.getItem("fixture.server." + gid) || '{"language":"en","prefix":">"}');
  return { guild_id: gid, ...data, seen: localStorage.getItem(`fixture.visit.${user}.${gid}`) === "true" };
}
export const api = {
  markGuildSetupSeen: async () => {
    const data = currentSetup(); const user = new URLSearchParams(window.location.search).get("user") || "10";
    localStorage.setItem(`fixture.visit.${user}.${data.guild_id}`, "true");
  },
  updateGuildSetup: async (gid: string, data: { language: "en" | "de"; prefix: string }) => {
    if ((window as any).failSetupSave) throw new Error("Save unavailable");
    localStorage.setItem("fixture.server." + gid, JSON.stringify(data));
    await api.markGuildSetupSeen();
    return { guild_id: gid, ...data, seen: true };
  },
};

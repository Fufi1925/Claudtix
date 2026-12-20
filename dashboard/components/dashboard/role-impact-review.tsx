"use client";
import { useEffect, useRef, useState } from "react";
import { DashboardOverlay } from "./dashboard-modal";
import { createPortal } from "react-dom";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";

import { registerRoleReviewer } from "@/lib/role-impact";
export { changedRoleIds } from "@/lib/role-impact";

export function useRoleImpactReview(guildId: string) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const [review, setReview] = useState<{ roles: any[]; error?: string } | null>(null);
  const resolve = useRef<((value: boolean) => void) | null>(null);
  const box = useRef<HTMLDivElement>(null);
  function finish(value: boolean) { resolve.current?.(value); resolve.current = null; setReview(null); }
  useEffect(() => () => { resolve.current?.(false); }, [guildId]);
  useEffect(() => {
    if (!review) return;
    const focused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.querySelector<HTMLButtonElement>("button")?.focus();
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); finish(false); }
      if (event.key === "Tab") {
        const nodes = box.current?.querySelectorAll<HTMLButtonElement>("button");
        if (!nodes?.length) return;
        if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes[nodes.length-1].focus(); }
        else if (!event.shiftKey && document.activeElement === nodes[nodes.length-1]) { event.preventDefault(); nodes[0].focus(); }
      }
    }
    document.addEventListener("keydown",key);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown",key); focused?.focus(); };
  }, [review]);
  async function confirm(ids: string[], targetGuild = guildId) {
    if (!ids.length) return true;
    let value: { roles: any[]; error?: string };
    try { value = await api.operationsAction(targetGuild,"impact",{role_ids:ids}); }
    catch (e: any) { value = { roles:[],error:e.message }; }
    return new Promise<boolean>(done => { resolve.current = done; setReview(value); });
  }
  const dialog = review && typeof document !== "undefined" ? createPortal(<DashboardOverlay className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-4" data-no-translate><div ref={box} role="dialog" aria-modal="true" aria-labelledby="role-impact-title" className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-6 shadow-xl"><h2 id="role-impact-title" className="text-xl font-semibold">{t("Auswirkungen der Rollenwahl", "Role selection dependencies")}</h2><p className="my-3 text-sm">{t("Diese Rollen werden in folgenden Einstellungen verwendet. Das Speichern verändert nur den geöffneten Bereich; andere Verwendungen bleiben bestehen.", "These roles are referenced by the following settings. Saving changes only the current area; other references remain in place.")}</p>{review.error && <p role="alert" className="mb-3 text-sm">{t("Die Verwendungen konnten nicht vollständig geprüft werden:", "References could not be fully checked:")} {review.error}</p>}{review.roles.map(r => <div key={r.role_id} className="border-t border-[var(--card-border)] py-3"><strong>{r.role_name}</strong><p className="text-sm">{r.references.map((v: any) => v.name).join(", ") || t("Keine gespeicherten Verwendungen gefunden.", "No saved references found.")}</p></div>)}<div className="mt-5 flex flex-wrap gap-3"><button className="rounded-lg border px-4 py-2" onClick={() => finish(false)}>{t("Zurück", "Back")}</button><button className="rounded-lg border px-4 py-2" onClick={() => finish(true)}>{t("Geprüft · fortfahren", "Reviewed · continue")}</button></div></div></DashboardOverlay>,document.body) : null;
  return { confirm, dialog };
}

/** One custom confirmation dialog for role changes across dashboard editors. */
export function RoleImpactReviewHost() {
  const gate = useRoleImpactReview("");
  const confirm = useRef(gate.confirm);
  confirm.current = gate.confirm;
  useEffect(() => {
    let queue = Promise.resolve(true);
    let mounted = true;
    const remove = registerRoleReviewer((guild,ids) => {
      const next = queue.then(() => mounted ? confirm.current(ids,guild) : false);
      queue = next.catch(() => false);
      return next;
    });
    return () => { mounted = false; remove(); };
  }, []);
  return gate.dialog;
}

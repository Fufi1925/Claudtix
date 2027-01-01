"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { ApplyLimits, ApplyRole, TeamApplication } from "@/lib/team-application";

const CHECK_AGAIN_MS = 30_000;

/** Open roles and, once signed in, the visitor's own application. */
export function useApplication(userId: string) {
  const [roles, setRoles] = useState<ApplyRole[] | null>(null);
  const [limits, setLimits] = useState<ApplyLimits>({ min: 10, max: 2000 });
  const [rolesFailed, setRolesFailed] = useState(false);
  const [own, setOwn] = useState<{ userId: string; application: TeamApplication | null } | null>(null);
  const [ownFailed, setOwnFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    api.getApplyRoles().then((data) => {
      if (!active) return;
      if (!Array.isArray(data?.roles)) throw new Error("No roles in the answer.");
      setRolesFailed(false);
      setRoles(data.roles.filter((role: ApplyRole) => role?.key && Array.isArray(role.question_list) && role.question_list.length));
      setLimits({ min: data.min_answer ?? 10, max: data.max_answer ?? 2000 });
    }).catch(() => { if (active) setRolesFailed(true); });
    return () => { active = false; };
  }, [revision]);

  /** Returns the stored application, or null when there is none. */
  const refreshOwn = useCallback(async (): Promise<TeamApplication | null> => {
    const data = await api.getMyApplication(userId);
    if (!data || !("application" in data)) throw new Error("No application in the answer.");
    setOwn({ userId, application: data.application });
    return data.application;
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    refreshOwn().catch(() => { if (active) setOwnFailed(true); });
    return () => { active = false; };
  }, [userId, revision, refreshOwn]);

  // A decision may arrive while the page waits in another tab.
  const application = own?.userId === userId ? own.application : null;
  const waiting = application?.status === "open";
  useEffect(() => {
    if (!waiting) return;
    let last = Date.now();
    const check = () => {
      if (document.hidden || Date.now() - last < CHECK_AGAIN_MS) return;
      last = Date.now();
      refreshOwn().catch(() => { /* the shown state stays valid */ });
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [waiting, refreshOwn]);

  return {
    roles,
    limits,
    rolesFailed,
    application,
    ownLoaded: !userId || own?.userId === userId,
    ownFailed: ownFailed && own?.userId !== userId,
    retry: useCallback(() => { setRolesFailed(false); setOwnFailed(false); setRevision((value) => value + 1); }, []),
    refreshOwn,
    setApplication: useCallback((value: TeamApplication) => setOwn({ userId, application: value }), [userId]),
  };
}

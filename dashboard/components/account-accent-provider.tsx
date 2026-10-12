"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { api } from "@/lib/api";

export type AdminAccent = "white" | "orange";
export const normalizeAdminAccent = (value: unknown): AdminAccent =>
  value === "orange" ? "orange" : "white";

type Value = {
  accent: AdminAccent;
  previewAccent: (value: unknown) => void;
  commitAccent: (value: unknown) => void;
};
const Context = createContext<Value | null>(null);
const cacheKey = (userId: string) => `cloudtix.admin.accent.${userId}`;

function cacheAccent(userId: string, accent: AdminAccent) {
  try {
    localStorage.setItem(cacheKey(userId), accent);
  } catch {
    // Account persistence still works when browser storage is unavailable.
  }
}

export function AccountAccentProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, status } = useSession();
  const userId =
    status === "authenticated" && !session?.revoked
      ? session?.user?.id || null
      : null;
  const [record, setRecord] = useState<{
    owner: string;
    accent: AdminAccent;
  } | null>(null);
  const owner = useRef(userId);
  owner.current = userId;
  const revision = useRef(0);
  const accent = record?.owner === userId ? record.accent : "white";

  useEffect(() => {
    let active = true;
    const requestRevision = ++revision.current;
    if (!userId) {
      setRecord(null);
      return;
    }
    let cached: AdminAccent = "white";
    try {
      cached = normalizeAdminAccent(localStorage.getItem(cacheKey(userId)));
    } catch {
      // White remains the default without a saved account cache.
    }
    setRecord({ owner: userId, accent: cached });
    api
      .getAccountPreferences(userId)
      .then((preferences) => {
        if (
          !active ||
          owner.current !== userId ||
          revision.current !== requestRevision
        )
          return;
        const next = normalizeAdminAccent(preferences.admin_accent);
        setRecord({ owner: userId, accent: next });
        cacheAccent(userId, next);
      })
      .catch(() => {
        // Retain this account's cached selection when the API is unavailable.
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    document.documentElement.dataset.adminAccent = accent;
  }, [accent]);

  const previewAccent = useCallback(
    (value: unknown) => {
      if (!userId || owner.current !== userId) return;
      ++revision.current;
      setRecord({ owner: userId, accent: normalizeAdminAccent(value) });
    },
    [userId],
  );

  const commitAccent = useCallback(
    (value: unknown) => {
      if (!userId || owner.current !== userId) return;
      previewAccent(value);
      cacheAccent(userId, normalizeAdminAccent(value));
    },
    [userId, previewAccent],
  );

  const value = useMemo(
    () => ({ accent, previewAccent, commitAccent }),
    [accent, previewAccent, commitAccent],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccountAccent() {
  const value = useContext(Context);
  if (!value) throw new Error("AccountAccentProvider is missing.");
  return value;
}

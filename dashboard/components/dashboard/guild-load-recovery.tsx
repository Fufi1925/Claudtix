"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { loginUrl } from "@/lib/auth-navigation";

export function GuildRecoveryReset({ userId }: { userId: string }) {
  useEffect(() => {
    try { sessionStorage.removeItem(`cloudtix:guild-recovery:${userId}`); } catch {}
  }, [userId]);
  return null;
}

/** Retry the current authenticated server render; no token or guild permissions
 * are stored in the browser and no previous account's cards are reused. */
export function GuildLoadRecovery({
  userId,
  message,
}: {
  userId: string;
  message: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const pendingRef = useRef(false);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  const [exhausted, setExhausted] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const key = `cloudtix:guild-recovery:${userId}`;
    let start = Date.now();
    try {
      const previous = Number(sessionStorage.getItem(key));
      if (previous && Date.now() - previous < 120000) start = previous;
      else sessionStorage.setItem(key, String(start));
    } catch {
      /* The mounted component still bounds this recovery window. */
    }
    let cancelled = false;
    const recover = () => {
      if (cancelled) return;
      if (Date.now() - start >= 45000) {
        setExhausted(true);
        clearInterval(timer);
        return;
      }
      if (!pendingRef.current) startTransition(() => router.refresh());
    };
    const timer = window.setInterval(recover, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [router, userId, revision]);
  return (
    <section
      className="ct-overview-card text-center py-12"
      role="status"
      aria-live="polite"
    >
      {!exhausted || pending ? (
        <>
          <Loader2 className="mx-auto animate-spin" />
          <h2 className="mt-4">Deine Server werden geladen</h2>
          <p className="ct-muted">
            Die Serverdaten werden noch bereitgestellt. Wir versuchen es automatisch
            erneut.
          </p>
        </>
      ) : (
        <>
          <h2>Deine Server konnten noch nicht geladen werden</h2>
          <p className="ct-muted">{message}</p>
          <div className="flex flex-wrap justify-center gap-3 mt-5">
            <button
              type="button"
              className="cloudtix-workspace-action"
              disabled={pending}
              onClick={() => {
                try {
                  sessionStorage.removeItem(
                    `cloudtix:guild-recovery:${userId}`,
                  );
                } catch {}
                setExhausted(false);
                setRevision((value) => value + 1);
                startTransition(() => router.refresh());
              }}
            >
              <RefreshCw size={15} />
              Erneut versuchen
            </button>
            <a
              href={loginUrl("/dashboard/guilds")}
              className="cloudtix-workspace-action is-secondary"
            >
              Discord neu verbinden
            </a>
          </div>
        </>
      )}
    </section>
  );
}

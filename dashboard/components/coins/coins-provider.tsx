"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { CoinError, coinRequest, type CoinWallet } from "@/lib/login-coins";

type Value = {
  wallet: CoinWallet | null;
  visible: boolean;
  busy: boolean;
  error: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  claim: () => Promise<void>;
  setPublic: (value: boolean) => Promise<void>;
  redeem: (offer: string, guild: string) => Promise<number>;
};
const Context = createContext<Value | null>(null);
export function useCoins() {
  const value = useContext(Context);
  if (!value) throw new Error("CoinsProvider is missing");
  return value;
}

export function CoinsProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const userId = session?.user?.id || null;
  const visible =
    status === "authenticated" &&
    !!session?.accessToken &&
    !session.revoked &&
    (pathname === "/dashboard" || pathname.startsWith("/dashboard/"));
  const owner = useRef(userId);
  owner.current = userId;
  const [record, setRecord] = useState<{
    owner: string;
    wallet: CoinWallet;
  } | null>(null);
  const wallet = record?.owner === userId ? record.wallet : null;
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const lastLoad = useRef(0);
  const newestClaim = useRef<() => Promise<void>>(async () => {});
  const request = useRef<{ key: string; id: string } | null>(null);
  const claim = useCallback(async () => {
    if (!userId || !visible || lock.current) return;
    const current = userId;
    lock.current = true;
    setBusy(true);
    setError("");
    lastLoad.current = Date.now();
    try {
      const data = await coinRequest<CoinWallet>("claim", "POST", {});
      if (owner.current === current)
        setRecord({ owner: current, wallet: data });
    } catch (reason) {
      if (owner.current === current)
        setError(
          reason instanceof Error
            ? reason.message
            : "Coins sind gerade nicht verfügbar.",
        );
    } finally {
      lock.current = false;
      setBusy(false);
      if (owner.current && owner.current !== current)
        void newestClaim.current();
    }
  }, [userId, visible]);
  newestClaim.current = claim;
  useEffect(() => {
    request.current = null;
    lastLoad.current = 0;
    setOpen(false);
    setError("");
  }, [userId]);
  useEffect(() => {
    if (visible) void claim();
    else setOpen(false);
  }, [visible, claim]);
  useEffect(() => {
    if (!visible) return;
    const refresh = () => {
      if (!document.hidden && Date.now() - lastLoad.current > 15000)
        void claim();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    const delay = wallet
      ? Math.max(1000, wallet.next_claim_at * 1000 - Date.now() + 100)
      : 86400000;
    const timer = window.setTimeout(
      () => {
        if (!document.hidden) void claim();
      },
      Math.min(delay, 86400100),
    );
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.clearTimeout(timer);
    };
  }, [visible, claim, wallet]);
  const setPublic = async (publicValue: boolean) => {
    if (!userId || lock.current) return;
    const current = userId;
    lock.current = true;
    setBusy(true);
    try {
      const data = await coinRequest<CoinWallet>("visibility", "PUT", {
        public: publicValue,
      });
      if (owner.current === current)
        setRecord({ owner: current, wallet: data });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const redeem = async (offer: string, guild: string) => {
    if (!userId || lock.current)
      throw new Error("Warte bitte auf die laufende Anfrage.");
    const current = userId,
      key = `${current}:${offer}:${guild}`;
    if (request.current?.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    lock.current = true;
    setBusy(true);
    try {
      const data = await coinRequest<{
        wallet: CoinWallet;
        expires_at: number;
      }>("redeem", "POST", {
        offer_key: offer,
        guild_id: guild,
        request_id: request.current.id,
      });
      if (owner.current === current)
        setRecord({ owner: current, wallet: data.wallet });
      request.current = null;
      return data.expires_at;
    } catch (reason) {
      if (
        reason instanceof CoinError &&
        [400, 401, 403, 404, 422].includes(reason.status)
      )
        request.current = null;
      throw reason;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <Context.Provider
      value={{
        wallet,
        visible,
        busy,
        error,
        open,
        setOpen,
        claim,
        setPublic,
        redeem,
      }}
    >
      {children}
    </Context.Provider>
  );
}

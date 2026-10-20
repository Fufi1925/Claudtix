"use client";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Check, Copy, Hash, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type Guild = {
  id: string;
  name: string;
  icon: string | null;
  member_count: number;
  channel_count: number;
  role_count: number;
};
export function MonochromeGuildHeader({
  guild,
  isOwner,
}: {
  guild: Guild;
  isOwner: boolean;
}) {
  const { language } = useLanguage(),
    router = useRouter();
  const s = (de: string, en: string) => (language === "de" ? de : en);
  const [latency, setLatency] = useState<number | null>(null),
    [failed, setFailed] = useState(false),
    [busy, setBusy] = useState(false),
    [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    const load = () =>
      api
        .getBotStatus()
        .then((status) => {
          if (active) {
            setLatency(
              typeof status?.latency === "number" ? status.latency : null,
            );
            setFailed(false);
          }
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    void load();
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [guild.id]);
  const online = !failed && latency !== null && latency > 0 && latency <= 5000;
  const status = failed
    ? s("Status unbekannt", "Status unknown")
    : latency !== null && !online
      ? "Offline"
      : online
        ? latency! > 500
          ? s("Verzögert", "Delayed")
          : "Online"
        : s("Status wird geprüft", "Checking status");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(guild.id);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <section
      className="mono-guild-identity"
      data-no-translate
      aria-label={s("Ausgewählter Server", "Selected server")}
    >
      <div className="mono-guild-avatar">
        {guild.icon ? (
          <Image src={guild.icon} alt="" width={41} height={41} unoptimized />
        ) : (
          <ShieldCheck size={26} />
        )}
      </div>
      <div className="mono-guild-name">
        <p>
          {s(
            isOwner ? "DEIN SERVER" : "SERVERVERWALTUNG",
            isOwner ? "YOUR SERVER" : "SERVER MANAGEMENT",
          )}
        </p>
        <h2 data-no-translate>{guild.name}</h2>
        <button
          onClick={copy}
          className="mono-copy-id"
          aria-label={s("Server-ID kopieren", "Copy server ID")}
          data-no-translate
        >
          {copied ? <Check size={10} /> : <Copy size={10} />} {guild.id}
        </button>
      </div>
      <div className="mono-guild-details">
        <span
          className="mono-status-pill"
          data-state={
            online
              ? "online"
              : !failed && latency !== null
                ? "offline"
                : "unknown"
          }
          title={online ? `${Math.round(latency!)} ms` : undefined}
        >
          <i />
          {status}
        </span>
        <span>
          <Users size={13} />
          {guild.member_count.toLocaleString(
            language === "de" ? "de-DE" : "en-GB",
          )}
        </span>
        <span>
          <Hash size={13} />
          {guild.channel_count}
        </span>
        <button
          className="mono-refresh"
          aria-label={s("Serverdaten aktualisieren", "Refresh server data")}
          disabled={busy}
          onClick={() => {
            setBusy(true);
            router.refresh();
            window.setTimeout(() => setBusy(false), 600);
          }}
        >
          <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
        </button>
      </div>
    </section>
  );
}

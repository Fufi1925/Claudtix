"use client";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { MonochromeOverview } from "@/components/dashboard/monochrome-overview";
import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";

/** Compact server overview and configuration transfer. */

import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";
import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Activity,
  Bot,
  FileJson,
  Hash,
  Loader2,
  Shield,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ConfigTransferPanel } from "@/components/dashboard/config-transfer-panel";
import { ServerActivity } from "@/components/dashboard/server-activity";
import { CloudySetupCurtain } from "@/components/cloudy/cloudy-dashboard-motion";

const CARD =
  "rounded-2xl border border-slate-800 cloudtix-workspace-card bg-[#151515]";

interface ModuleState {
  key: string;
  label: string;
  configured: boolean;
  enabled: boolean;
  entries: number;
  path: string;
}

interface StatusPayload {
  prefix: string;
  modules: ModuleState[];
  active_count: number;
  total_count: number;
  completion: number;
  guild: {
    name: string;
    category_count: number;
    bot_joined_at: number | null;
    member_count: number;
    channel_count: number;
    role_count: number;
    bot_count: number;
    boost_level: number;
    boost_count: number;
    verification_level: string;
    created_at: number;
    owner_id: string | null;
  };
}

export default function GuildOverviewPage(
  props: {
    params: Promise<{ guildId: string }>;
  }
) {
  const params = use(props.params);
  useWebsiteLocale();
  const { data: session } = useSession();
  const [data, setData] = useState<StatusPayload | null>(null);
  const [premium, setPremium] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview" | "backup">("overview");

  useEffect(() => {
    Promise.all([
      api.getModuleStatus(params.guildId).then(setData),
      api.getServerPremium(params.guildId).then(setPremium),
    ])
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [params.guildId]);

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400 opacity-50" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className={cn(CARD, "p-8 text-center")}>
        <p className="text-[15px] text-slate-300">
          Der Status dieses Servers ließ sich nicht laden.
        </p>
        <p className="mt-2 text-[13px] text-slate-500">
          Der Bot antwortet gerade nicht. Die Einstellungen sind trotzdem
          gespeichert — versuch es in einem Moment erneut.
        </p>
      </div>
    );
  }

  const kennzahlen = [
    {
      label: "Mitglieder",
      wert: data.guild.member_count.toLocaleString(websiteLocale()),
      icon: Users,
    },
    { label: "Kanäle", wert: data.guild.channel_count, icon: Hash },
    { label: "Rollen", wert: data.guild.role_count, icon: Shield },
    {
      label: "Bot beigetreten",
      wert: data.guild.bot_joined_at
        ? new Date(data.guild.bot_joined_at * 1000).toLocaleDateString(
            websiteLocale(),
          )
        : "Unbekannt",
      icon: Bot,
    },
  ];

  const completion = Math.max(0, Math.min(100, data.completion));
  const openModules = () => {
    if (isMonochromeGuild(params.guildId)) { window.dispatchEvent(new Event("cloudtix-mono-open-search")); return; }
    const panel = document.getElementById("cloudtix-workspace-navigation");
    if (!panel) return;
    if (window.matchMedia("(min-width: 1024px)").matches) {
      if (panel.classList.contains("is-collapsed")) {
        panel
          .querySelector<HTMLButtonElement>("[data-cloudy-nav-expand]")
          ?.click();
      }
    } else if (!panel.classList.contains("is-open")) {
      document
        .querySelector<HTMLButtonElement>(
          'button[aria-controls="cloudtix-workspace-navigation"][data-cloudy-nav-toggle]',
        )
        ?.click();
    }
    requestAnimationFrame(() => {
      panel
        .querySelector<HTMLInputElement>(".cloudtix-workspace-nav-search input")
        ?.focus();
    });
  };

  if (isMonochromeGuild(params.guildId)) return <MonochromeOverview guildId={params.guildId} data={data} premium={premium} userName={session?.user?.name} userId={(session?.user as any)?.id} onOpenModules={openModules} />;

  return (
    <div className="cloudtix-workspace-server-overview">
      <CloudySetupCurtain guildId={params.guildId} onStart={openModules} />
      <header className="cloudtix-workspace-page-heading">
        <DashboardHeadingContent><div>
          <p className="cloudtix-workspace-eyebrow">DEINE SERVERZENTRALE</p>
          <h1>
            Willkommen zurück
            {session?.user?.name ? (
              <>
                , <span data-no-translate>{session.user.name}</span>
              </>
            ) : (
              "."
            )}
          </h1>
          <p>Verwalte deine Community und behalte ihre Aktivität im Blick.</p>
        </div></DashboardHeadingContent>
        <div className="cloudtix-workspace-segmented">
          {(
            [
              ["overview", "Übersicht", Activity],
              ["backup", "Konfiguration", FileJson],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </header>
      {tab === "backup" ? (
        <ConfigTransferPanel guildId={params.guildId} />
      ) : (
        <>
          <section
            className="cloudtix-workspace-stat-grid"
            aria-label="Deine Serverzahlen"
          >
            {kennzahlen.map((metric) => (
              <div key={metric.label} className="cloudtix-workspace-stat">
                <metric.icon size={18} />
                <span>{metric.label}</span>
                <strong>{metric.wert}</strong>
                <small>
                  {metric.label === "Kanäle"
                    ? `${data.guild.category_count} Kategorien`
                    : metric.label === "Bot beigetreten"
                      ? "CloudTIX ist für dich da"
                      : "Aktueller Serverstand"}
                </small>
              </div>
            ))}
          </section>
          <ServerActivity guildId={params.guildId}>
            <section className="ct-overview-card">
              <div className="ct-card-heading">
                <div>
                  <h2>Modulstatus</h2>
                  <p>
                    {data.active_count} von {data.total_count} Modulen
                    eingerichtet und aktiviert
                  </p>
                </div>
                <button
                  type="button"
                  className="cloudtix-workspace-action"
                  onClick={openModules}
                  aria-controls="cloudtix-workspace-navigation"
                >
                  Module verwalten
                </button>
              </div>
              <div
                className="cloudtix-workspace-progress-track"
                role="progressbar"
                aria-label="Aktive Module"
                aria-valuenow={completion}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div style={{ width: `${completion}%` }} />
              </div>
              <div className="ct-module-groups">
                {[
                  {
                    name: "Schutz",
                    keys: [
                      "antinuke",
                      "automod",
                      "honeypot",
                      "verification",
                      "userpull",
                      "emergency",
                      "jail",
                      "nightmode",
                    ],
                  },
                  {
                    name: "Community",
                    keys: [
                      "welcome",
                      "leave",
                      "joindm",
                      "autorole",
                      "reactionroles",
                      "customroles",
                      "vanityroles",
                      "nickname",
                      "leveling",
                      "giveaways",
                      "booster",
                      "notify",
                      "autoreact",
                      "autoresponder",
                      "customcommands",
                      "anonchat",
                      "counting",
                    ],
                  },
                  {
                    name: "Support",
                    keys: ["tickets", "applications", "supportqueue"],
                  },
                  { name: "Team", keys: ["teamlist", "teamupdate", "todo"] },
                  {
                    name: "Werkzeuge",
                    keys: [
                      "music",
                      "j2c",
                      "invcrole",
                      "sticky",
                      "tracking",
                      "noprefix",
                      "logging",
                      "design",
                      "serverstats",
                    ],
                  },
                ].map((group) => {
                  const items = data.modules.filter((item) =>
                    group.keys.includes(item.key),
                  );
                  const active = items.filter((item) => item.configured).length;
                  return (
                    <div key={group.name}>
                      <strong>{group.name}</strong>
                      <span>
                        {active}/{items.length}
                      </span>
                      <progress
                        max={Math.max(items.length, 1)}
                        value={active}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          </ServerActivity>
          <div className="cloudtix-workspace-note flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href={`/dashboard/guild/${params.guildId}/premium`}>
              {premium?.tester_access
                ? "Tester-Premium"
                : premium?.frozen
                  ? "Premium pausiert"
                  : premium?.active
                    ? "Premium aktiv"
                    : "CloudTIX Free"}{" "}
              · Tarif verwalten
            </Link>
            <span>
              Präfix <code className="ml-2 text-slate-200">{data.prefix}</code>
            </span>
            <span>
              Sicherheitsstufe{" "}
              <strong className="ml-2 font-medium capitalize text-slate-300">
                {data.guild.verification_level}
              </strong>
            </span>
            {data.guild.boost_level > 0 && (
              <span>
                Boost-Stufe{" "}
                <strong className="ml-2 font-medium text-slate-300">
                  {data.guild.boost_level} · {data.guild.boost_count} Boosts
                </strong>
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";

import {
  DashboardHeadingContent,
  DashboardPrimaryAction,
} from "@/components/dashboard/dashboard-page-header";

import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  Check,
  Crown,
  Database,
  Loader2,
  Lock,
  Megaphone,
  Power,
  RefreshCw,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";

const date = (value?: number | null) =>
  value
    ? new Date(value * 1000).toLocaleString(websiteLocale(), {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "–";
const daysLeft = (value?: number | null) =>
  value ? Math.max(0, Math.ceil((value * 1000 - Date.now()) / 86_400_000)) : 0;

export function ServerPremiumPanel({ guildId }: { guildId: string }) {
  useWebsiteLocale();
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "de" ? de : en);
  const FEATURES = [
    [
      Bot,
      t("Server-Design", "Server design"),
      t(
        "Ein eigenes Profil mit Namen, Avatar und Banner.",
        "Customize the name, avatar and banner.",
      ),
      "design",
    ],
    [
      Database,
      "Backups",
      t(
        "Automatisch sichern und weitere Stände aufbewahren.",
        "Schedule backups and keep more versions.",
      ),
      "backup",
    ],
    [
      Users,
      t("Server-Statistiken", "Server statistics"),
      t(
        "Deine Community in aktuellen Statistikkanälen.",
        "Show live counts in channels.",
      ),
      "server-stats",
    ],
    [
      RefreshCw,
      "User Pull",
      t(
        "Mitglieder mit ausdrücklicher Autorisierung verwalten.",
        "Manage members who gave permission.",
      ),
      "verification/pull",
    ],
    [
      Sparkles,
      t("Ticket-KI", "Ticket AI"),
      t(
        "Unterstützung für deine Support-Anfragen.",
        "Get help with support requests.",
      ),
      "tickets",
    ],
    [
      ShieldCheck,
      t("Weitere Möglichkeiten", "More features"),
      t(
        "Vorlagen und zusätzliche Premium-Funktionen.",
        "Templates and other Premium tools.",
      ),
      "templates",
    ],
  ] as const;
  const [state, setState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setState(await api.getServerPremium(guildId));
      setError("");
    } catch (cause: any) {
      setError(cause?.message || "Premiumstatus konnte nicht geladen werden.");
    }
  }, [guildId]);
  useEffect(() => {
    void load();
  }, [load]);
  const choose = async (action: "keep" | "disable") => {
    setBusy(true);
    try {
      await api.setServerPremiumExpiryAction(guildId, action);
      await load();
      toast.success(
        t("Ablaufverhalten gespeichert.", "Expiry preferences saved."),
      );
    } catch (cause: any) {
      toast.error(
        cause?.message || t("Speichern fehlgeschlagen.", "Could not save."),
      );
    } finally {
      setBusy(false);
    }
  };
  const setBanner = async (show: boolean) => {
    setBusy(true);
    try {
      const branding = await api.setServerBranding(guildId, show);
      setState((previous: any) =>
        previous ? { ...previous, branding } : previous,
      );
      toast.success(
        t("Banner-Einstellung gespeichert.", "Banner preference saved."),
      );
    } catch (cause: unknown) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : t("Speichern fehlgeschlagen.", "Could not save."),
      );
    } finally {
      setBusy(false);
    }
  };
  if (!state && !error)
    return (
      <div className="grid min-h-64 place-items-center">
        <Loader2
          aria-label="Premium wird geladen"
          className="h-6 w-6 animate-spin text-neutral-400"
        />
      </div>
    );
  if (!state)
    return (
      <section className="cloudtix-settings-card text-center">
        <Crown className="mx-auto h-8 w-8 text-slate-500" />
        <h2 className="mt-4 text-xl">Premium nicht erreichbar</h2>
        <p className="mt-2 text-sm text-slate-400">{error}</p>
        <button
          onClick={() => void load()}
          className="cloudtix-workspace-action mt-5"
        >
          Erneut laden
        </button>
      </section>
    );
  const remaining = daysLeft(state.expires_at);

  const featuresAvailable = state.runtime || state.tester_access;
  const label = state.tester_access
    ? "Tester-Premium & Early Access"
    : state.active
      ? t("Premium aktiv", "Premium active")
      : state.frozen
        ? t("Einstellungen gesperrt", "Settings locked")
        : t("Premium inaktiv", "Premium inactive");
  const progress = Math.max(
    0,
    Math.min(100, (remaining / Math.max(1, state.duration_days || 1)) * 100),
  );

  return (
    <div className="px-premium" aria-busy={busy}>
      <DashboardHeadingContent>
        <h1>Server-Premium</h1>
      </DashboardHeadingContent>
      <DashboardPrimaryAction>
        <button
          type="button"
          disabled={busy}
          onClick={() => void load()}
          className="px-button"
        >
          <RefreshCw size={17} />
          {t("Aktualisieren", "Refresh")}
        </button>
      </DashboardPrimaryAction>
      {error && <p role="status">{error}</p>}
      <section className="px-pass">
        <div className="px-line">
          <Crown size={38} />
          <div>
            <p>{label}</p>
            <h2 data-no-translate>
              {state.guild_name || t("Dein Server", "Your server")}
            </h2>
          </div>
          <Link className="px-button" href="/dashboard/premium">
            {state.active
              ? t("Premium verwalten", "Manage Premium")
              : state.frozen
                ? t("Premium verlängern", "Renew Premium")
                : t("Premiumplatz zuweisen", "Assign a slot")}
            <ArrowRight size={16} />
          </Link>
        </div>
        <dl>
          <div>
            <dt>{t("Serverplatz", "Server slot")}</dt>
            <dd>
              {state.direct_admin_grant
                ? t("Admin-Freigabe", "Admin grant")
                : state.assigned
                  ? `${state.slot_no} / 3`
                  : t("Nicht zugewiesen", "Not assigned")}
            </dd>
          </div>
          <div>
            <dt>{t("Laufzeit", "Duration")}</dt>
            <dd>
              {state.via_tester
                ? t("Mit Tester-Rolle", "While a tester")
                : state.lifetime
                  ? t("Lebenslang", "Lifetime")
                  : state.active
                    ? remaining + t(" Tage", " days")
                    : "—"}
            </dd>
          </div>
          <div>
            <dt>{t("Gültig bis", "Expires")}</dt>
            <dd>
              {state.via_tester || state.lifetime
                ? t("Ohne Ablaufdatum", "No expiry date")
                : date(state.expires_at)}
            </dd>
          </div>
        </dl>
        {state.active && !state.lifetime && !state.via_tester && (
          <progress
            aria-label={t("Verbleibende Laufzeit", "Time left")}
            value={progress}
            max={100}
          />
        )}
      </section>
      <section className="px-sheet">
        <div className="px-line">
          {state.account_user_avatar ? (
            <img
              className="rounded-full h-11 w-11"
              src={state.account_user_avatar}
              alt=""
            />
          ) : (
            <BadgeCheck size={26} />
          )}
          <div>
            <h2>{t("Premium-Konto", "Premium account")}</h2>
            <p data-no-translate>
              {state.account_user_name || t("Nicht zugeordnet", "Unassigned")}{" "}
              {state.assigned_at && " · " + date(state.assigned_at)}
            </p>
          </div>
          <strong>
            {state.runtime
              ? t("Im Bot aktiv", "Active in bot")
              : t("Im Bot inaktiv", "Inactive in bot")}
          </strong>
        </div>
        {state.tester_access && !state.runtime && (
          <p>
            {t(
              "Du kannst Einstellungen testen. Damit der Bot sie verwendet, weise diesem Server einen Platz zu.",
              "You can test settings. Assign a slot for the bot to use them.",
            )}
          </p>
        )}
        <p>
          {t(
            "Ein Konto hat drei Plätze. Nach dem Entfernen bleibt nur der betroffene Platz 30 Tage gesperrt. Deine Einstellungen und Berechtigungen bleiben erhalten.",
            "Each account has three slots. Removing a server locks only that slot for 30 days. Settings and permissions are preserved.",
          )}
        </p>
      </section>
      <section className="px-sheet" data-server-branding="">
        <div className="cloudtix-settings-card-title">
          <span>
            <Megaphone size={18} />
          </span>
          <div>
            <h2>{t("CloudTIX-Werbebanner", "CloudTIX advertising banners")}</h2>
            <p>
              {t(
                "Ein Schalter für alle Module auf diesem Server.",
                "One setting for every module on this server.",
              )}
            </p>
          </div>
        </div>
        <label className="flex items-center justify-between gap-6 py-3">
          <span>
            <strong className="text-sm">
              {t("Werbebanner anzeigen", "Show advertising banners")}
            </strong>
            <span className="mt-1 block text-sm text-neutral-400">
              {t(
                "Ausschalten blendet die CloudTIX-Werbebilder in neuen und aktualisierten Modulnachrichten aus.",
                "Turn off CloudTIX advertising images in new and updated module messages.",
              )}
            </span>
          </span>
          <DashboardToggle
            role="switch"
            aria-label={t(
              "CloudTIX-Werbebanner anzeigen",
              "Show CloudTIX advertising banners",
            )}
            checked={state.branding?.effective ?? true}
            disabled={busy || !state.branding?.customizable}
            onChange={(event) => void setBanner(event.target.checked)}
            className="h-5 w-5 shrink-0 accent-white"
          />
        </label>
        <p className="text-sm text-neutral-400">
          {state.branding?.customizable
            ? t(
                "Deine einzelnen Moduleinstellungen bleiben erhalten. Bereits versendete, unveränderte Nachrichten behalten ihren bisherigen Inhalt.",
                "Individual module preferences are preserved. Existing messages keep their content until updated.",
              )
            : t(
                "Zum Ändern ist aktives Server-Premium erforderlich.",
                "Active server Premium is required to change this setting.",
              )}
        </p>
      </section>
      <section className="px-sheet">
        <div className="cloudtix-settings-list-heading">
          <div>
            <h2>{t("Premium-Funktionen", "Premium features")}</h2>
            <p>
              {featuresAvailable
                ? t(
                    "Öffne einen Bereich und passe ihn an deinen Server an.",
                    "Choose a feature to configure it.",
                  )
                : t(
                    "Diese Bereiche stehen mit Server-Premium zur Verfügung.",
                    "These features require server Premium.",
                  )}
            </p>
          </div>
          <span className="cloudtix-settings-badge">
            {featuresAvailable
              ? t("Verfügbar", "Available")
              : t("Premium erforderlich", "Premium required")}
          </span>
        </div>
        <div className="px-options">
          {FEATURES.map(([Icon, title, description, route]) => (
            <Link
              key={title}
              href={`/dashboard/guild/${guildId}/${route}`}
              className="px-feature"
            >
              <span>
                <Icon size={20} />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
              {featuresAvailable ? (
                <ArrowRight size={15} />
              ) : (
                <Lock size={14} />
              )}
            </Link>
          ))}
        </div>
      </section>
      {state.assigned && (
        <section className="px-sheet">
          <div className="cloudtix-settings-card-title">
            <span>
              <Power size={18} />
            </span>
            <div>
              <h2>{t("Nach Ablauf", "When Premium expires")}</h2>
              <p>
                {t(
                  "Deine Auswahl wird sofort gespeichert.",
                  "Your choice is saved immediately.",
                )}
              </p>
            </div>
          </div>
          <div className="px-options">
            <Choice
              active={state.expiry_action === "keep"}
              busy={busy}
              onClick={() => void choose("keep")}
              icon={Snowflake}
              title={t("Weiterlaufen lassen", "Keep running")}
              badge={t("Empfohlen", "Recommended")}
              text={t(
                "Eingerichtete Funktionen bleiben aktiv. Einstellungen können bis zur Verlängerung nicht bearbeitet werden.",
                "Features stay active. Renew Premium to edit their settings.",
              )}
            />
            <Choice
              active={state.expiry_action === "disable"}
              busy={busy}
              onClick={() => void choose("disable")}
              icon={Power}
              title={t("Funktionen pausieren", "Pause features")}
              text={t(
                "Premium-Funktionen stoppen nach dem Ablauf. Deine Einrichtung bleibt für eine spätere Verlängerung gespeichert.",
                "Premium features stop when access expires. Your settings are saved.",
              )}
            />
          </div>
          {state.frozen && !state.tester_access && (
            <div className="cloudtix-settings-running mt-5">
              <Lock size={16} />
              <p>
                {t(
                  "Deine Funktionen laufen weiter. Zum Bearbeiten brauchst du aktives Premium.",
                  "Your features keep running. Renew Premium to edit them.",
                )}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Choice({
  active,
  busy,
  onClick,
  icon: Icon,
  title,
  text,
  badge,
}: {
  active: boolean;
  busy: boolean;
  onClick: () => void;
  icon: typeof Power;
  title: string;
  text: string;
  badge?: string;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={active}
      onClick={onClick}
      className="px-choice"
    >
      <div>
        <Icon size={20} />
        {active ? (
          <Check size={18} />
        ) : badge ? (
          <span className="cloudtix-settings-badge">{badge}</span>
        ) : null}
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
    </button>
  );
}

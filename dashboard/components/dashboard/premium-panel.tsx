"use client";
import { PremiumBoosts } from "./premium-boosts";
import { DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Crown,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

type Guild = { id: string; name: string; icon?: string | null };
type Slot = {
  slot_no: number;
  guild_id: string | number;
  guild_name?: string;
  guild_icon?: string | null;
  bot_present?: boolean;
  premium_active?: boolean;
  assigned_at: number;
};
type Premium = {
  via_tester?: boolean;
  premium: boolean;
  lifetime: boolean;
  expires_at?: number;
  slots: Slot[];
  slot_cooldowns: { slot_no: number; available_at: number }[];
  server_time: number;
};
const action =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40";
const card =
  "rounded-3xl border border-slate-800 cloudtix-workspace-card bg-[#151515] p-5 sm:p-6";

function Avatar({
  src,
  name,
  large = false,
}: {
  src?: string | null;
  name: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const size = large ? "h-16 w-16 rounded-2xl" : "h-11 w-11 rounded-xl";
  return src && !failed ? (
    <img
      src={src}
      alt=""
      onError={() => setFailed(true)}
      className={cn("shrink-0 object-cover", size)}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center bg-white/5 font-black text-neutral-200",
        size,
      )}
    >
      {name.slice(0, 2).toUpperCase() || <Server className="h-5 w-5" />}
    </span>
  );
}

function Modal({
  title,
  closeLabel,
  busy,
  close,
  children,
  danger = false,
}: {
  title: string;
  closeLabel: string;
  busy: boolean;
  close: () => void;
  children: React.ReactNode;
  danger?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      data-no-translate
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        if (
          !busy &&
          event.target === event.currentTarget &&
          (event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom)
        )
          close();
      }}
      className={cn(
        "px-dialog w-[calc(100%_-_2rem)] max-w-lg rounded-3xl border cloudtix-workspace-card bg-[#151515] p-6 text-white shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-sm",
        danger ? "border-red-400/30" : "border-white/20",
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h3 id={titleId} className="text-xl font-black">
          {title}
        </h3>
        <button
          disabled={busy}
          aria-label={closeLabel}
          onClick={close}
          className="rounded-lg p-2 text-slate-400 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function PremiumPanel() {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const [status, setStatus] = useState<Premium | null>(null);
  const [servers, setServers] = useState<Guild[]>([]);
  const [failure, setFailure] = useState("");
  const [confirmed, setConfirmed] = useState<Guild | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [assignOpen, setAssignOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [release, setRelease] = useState<Slot | null>(null);
  const [clock, setClock] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  const date = (value?: number) =>
    value
      ? new Date(value * 1000).toLocaleString(locale, {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "–";
  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const [mine, choices] = await Promise.all([
        api.getMyPremium(userId),
        api.premiumCodeServers().catch(() => null),
      ]);
      setStatus(mine.premium);
      setServers(choices?.servers || []);
      setClock(Date.now());
      setOffset(mine.premium.server_time * 1000 - Date.now());
      if (!choices)
        toast.warning(
          locale === "en-GB"
            ? "Could not load the server list. You can still remove assigned servers. Refresh to try again."
            : "Die Serverliste konnte nicht geladen werden. Zugewiesene Server kannst du weiterhin entfernen. Versuche es mit Aktualisieren erneut.",
        );
    } catch (error: any) {
      toast.error(
        error?.message ||
          (locale === "en-GB"
            ? "Could not load Premium."
            : "Premium konnte nicht geladen werden."),
      );
    } finally {
      setLoading(false);
    }
  }, [userId, locale]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const now = (clock + offset) / 1000;
  const used = status?.slots || [];
  const cooldowns = (status?.slot_cooldowns || []).filter(
    (item) => item.available_at > now,
  );
  const availableSlots = 3 - used.length - cooldowns.length;
  const availableServers = servers.filter(
    (server) => !used.some((slot) => String(slot.guild_id) === server.id),
  );
  const shownServers = availableServers.filter(
    (server) =>
      server.name
        .toLocaleLowerCase(locale)
        .includes(search.trim().toLocaleLowerCase(locale)) ||
      server.id.includes(search.trim()),
  );
  const slotName = (slot: Slot) =>
    slot.guild_name ||
    servers.find((server) => server.id === String(slot.guild_id))?.name ||
    t("Server nicht mehr verfügbar", "Server no longer available");
  const perform = async (operation?: () => Promise<void>) => {
    if (busy) return;
    setFailure("");
    setBusy(true);
    try {
      await operation?.();
      await load();
    } catch (error: any) {
      setFailure(
        error?.message ||
          t("Die Aktion ist fehlgeschlagen.", "The action failed."),
      );
    } finally {
      setBusy(false);
    }
  };
  const target = shownServers.find((server) => server.id === selected);
  const assign = () =>
    perform(async () => {
      if (!target || !status?.premium || availableSlots < 1) return;
      const saved = await api.assignPremiumSlot(target.id);
      setAssignOpen(false);
      setSelected("");
      setSearch("");
      setConfirmed({ ...target, name: saved.guild_name || target.name });
    });
  const releaseSlot = () =>
    perform(async () => {
      if (!release) return;
      await api.releasePremiumSlot(release.slot_no);
      setRelease(null);
      setConfirmed(null);
      toast.success(
        t(
          "Server entfernt. Der Platz ist in 30 Tagen wieder frei.",
          "Server removed. The slot becomes available in 30 days.",
        ),
      );
    });

  if (loading)
    return (
      <div className="grid min-h-60 place-items-center">
        <Loader2
          aria-label={t("Laden", "Loading")}
          className="h-7 w-7 animate-spin text-neutral-300"
        />
      </div>
    );
  if (!status)
    return (
      <div data-no-translate className={cn(card, "text-center")}>
        <p className="text-slate-400">
          {t("Premium konnte nicht geladen werden.", "Could not load Premium.")}
        </p>
        <button
          onClick={() => void load()}
          className={cn(action, "mt-4 bg-white text-black")}
        >
          {t("Erneut versuchen", "Try again")}
        </button>
      </div>
    );
  return (
    <div data-no-translate className="px-premium">
      <DashboardPrimaryAction>
        <button
          className="px-button"
          disabled={busy}
          onClick={() => void perform()}
        >
          <RefreshCw size={17} />
          {t("Aktualisieren", "Refresh")}
        </button>
      </DashboardPrimaryAction>
      <section className="px-pass">
        <div className="px-line">
          <Avatar
            src={session?.user?.image}
            name={session?.user?.name || "Discord"}
            large
          />
          <div>
            <p>{t("Premium-Konto", "Premium account")}</p>
            <h2>{session?.user?.name || "Discord"}</h2>
          </div>
          <Crown size={38} aria-hidden="true" />
        </div>
        <dl>
          <div>
            <dt>{t("Mitgliedschaft", "Membership")}</dt>
            <dd>
              {status.via_tester
                ? t("Tester-Premium", "Tester Premium")
                : status.premium
                  ? t("Aktiv", "Active")
                  : t("Inaktiv", "Inactive")}
            </dd>
          </div>
          <div>
            <dt>{t("Laufzeit", "Access period")}</dt>
            <dd>
              {status.via_tester
                ? t("Während der Testphase", "While you are a tester")
                : status.lifetime
                  ? t("Lebenslang", "Lifetime")
                  : date(status.expires_at)}
            </dd>
          </div>
          <div>
            <dt>{t("Serverplätze", "Server slots")}</dt>
            <dd>
              {used.length} / 3 {t("belegt", "assigned")}
            </dd>
          </div>
        </dl>
      </section>
      <section className="px-sheet">
        <div className="px-line">
          <div>
            <h2>{t("Deine Premium-Server", "Your Premium servers")}</h2>
            <p>
              {availableSlots} {t("frei", "available")} · {cooldowns.length}{" "}
              {t("gesperrt", "on cooldown")}
            </p>
          </div>
          <button
            className="px-button px-primary"
            disabled={busy || !status.premium || availableSlots < 1}
            onClick={() => {
              setSelected("");
              setSearch("");
              setFailure("");
              setConfirmed(null);
              setAssignOpen(true);
            }}
          >
            <Plus size={18} />
            {t("Server hinzufügen", "Add server")}
          </button>
        </div>
        <div role="status" aria-atomic="true">
          {confirmed && (
            <div className="px-confirm" key={confirmed.id}>
              <CheckCircle2 size={26} aria-hidden="true" />
              <strong>
                {t("Premium zugewiesen", "Premium assigned")} · {confirmed.name}
              </strong>
              <button
                type="button"
                aria-label={t("Schließen", "Close")}
                onClick={() => setConfirmed(null)}
              >
                <X size={18} />
              </button>
            </div>
          )}
        </div>
        <ol className="px-slots">
          {[1, 2, 3].map((number) => {
            const slot = used.find((item) => item.slot_no === number);
            const cooldown = cooldowns.find((item) => item.slot_no === number);
            const recent = slot && confirmed?.id === String(slot.guild_id);
            return (
              <li key={number} data-recent={!!recent} className="px-line">
                <span className="px-number">
                  <span className="sr-only">{t("Platz", "Slot")} </span>
                  {number}
                </span>
                {slot ? (
                  <>
                    <Avatar src={slot.guild_icon} name={slotName(slot)} />
                    <div>
                      <h3>{slotName(slot)}</h3>
                      <p>
                        {slot.bot_present === false
                          ? t(
                              "Bot nicht mehr auf dem Server",
                              "Bot no longer on server",
                            )
                          : slot.premium_active
                            ? t("Premium aktiv", "Premium active")
                            : t("Zuweisung gespeichert", "Assignment saved")}
                      </p>
                      <p>
                        {t("Zugewiesen am", "Assigned on")}{" "}
                        {date(slot.assigned_at)}
                      </p>
                    </div>
                    <button
                      disabled={busy}
                      className="px-button"
                      onClick={() => {
                        setFailure("");
                        setRelease(slot);
                      }}
                      aria-label={
                        t("Server entfernen", "Remove server") +
                        " · " +
                        slotName(slot)
                      }
                    >
                      <Trash2 size={16} />
                      {t("Entfernen", "Remove")}
                    </button>
                  </>
                ) : cooldown ? (
                  <>
                    <Clock3 size={24} />
                    <div>
                      <h3>{t("Vorübergehend gesperrt", "On cooldown")}</h3>
                      <p>
                        {t("Wieder frei ab", "Available from")}{" "}
                        {date(cooldown.available_at)} ·{" "}
                        {Math.ceil((cooldown.available_at - now) / 86400)}{" "}
                        {t("Tage", "days")}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="px-vacant">
                      <Server size={20} />
                    </span>
                    <div>
                      <h3>
                        {t("Freier Serverplatz", "Available server slot")}
                      </h3>
                      {!status.premium && (
                        <p>
                          {t(
                            "Aktives Premium erforderlich",
                            "Active Premium required",
                          )}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <p>
          {t(
            "Wenn du einen Server entfernst, endet diese Zuweisung sofort. Nur dieser Platz bleibt 30 Tage gesperrt. Deine Einstellungen bleiben gespeichert.",
            "Removing a server ends its assignment immediately. Only that slot is locked for 30 days. Your settings are saved.",
          )}
        </p>
      </section>
      <PremiumBoosts
        hasPremium={status.premium}
        onChanged={() => void load()}
      />
      {assignOpen && (
        <Modal
          title={t("Premium-Server hinzufügen", "Add a Premium server")}
          closeLabel={t("Schließen", "Close")}
          busy={busy}
          close={() => setAssignOpen(false)}
        >
          <p className="text-sm text-slate-400">
            {t(
              "Wähle einen Server, den du verwaltest und auf dem der Bot installiert ist.",
              "Choose a server you manage with the bot installed.",
            )}
          </p>
          <label className="relative mt-4 block">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
            <input
              aria-label={t("Server suchen", "Search servers")}
              placeholder={t("Server suchen …", "Search servers…")}
              value={search}
              disabled={busy}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelected("");
              }}
              className="w-full rounded-xl border border-slate-700 bg-black/20 py-2.5 pl-10 pr-3 text-sm"
            />
          </label>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {shownServers.map((server) => (
              <button
                key={server.id}
                disabled={busy}
                onClick={() => setSelected(server.id)}
                aria-pressed={selected === server.id}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border p-3 text-left",
                  selected === server.id
                    ? "border-white/40 bg-white/5"
                    : "border-slate-800",
                )}
              >
                <Avatar src={server.icon} name={server.name} />
                <span className="min-w-0 flex-1 break-words font-bold">
                  {server.name}
                </span>
                {selected === server.id && (
                  <CheckCircle2 className="h-5 w-5 text-neutral-300" />
                )}
              </button>
            ))}
            {!shownServers.length && (
              <p className="py-5 text-center text-sm text-slate-500">
                {t(
                  "Keine passenden Server verfügbar.",
                  "No matching servers available.",
                )}
              </p>
            )}
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            {t(
              "Du kannst die Zuweisung später entfernen. Danach ist dieser Platz 30 Tage gesperrt.",
              "You can remove the assignment later. That slot will then be on cooldown for 30 days.",
            )}
          </p>
          {failure && <p role="alert">{failure}</p>}
          <button
            disabled={busy || !target || !status.premium || availableSlots < 1}
            onClick={() => void assign()}
            className={cn(action, "mt-4 w-full bg-white text-black")}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("Premium zuweisen", "Assign Premium")}
            {target && " · " + target.name}
          </button>
        </Modal>
      )}
      {release && (
        <Modal
          title={t("Premium-Server entfernen?", "Remove Premium server?")}
          closeLabel={t("Schließen", "Close")}
          danger
          busy={busy}
          close={() => setRelease(null)}
        >
          {failure && <p role="alert">{failure}</p>}
          <AlertTriangle className="h-8 w-8 text-red-300" />
          <p className="mt-3 font-bold text-white">{slotName(release)}</p>
          <p className="mt-3 text-sm leading-6 text-slate-300">
            {t(
              "Diese Premium-Zuweisung endet sofort. Auch nicht mehr verfügbare Server lassen sich entfernen. Deine Einstellungen bleiben gespeichert.",
              "This Premium assignment ends immediately. You can also remove unavailable servers. Your settings remain saved.",
            )}
          </p>
          <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm font-bold text-red-200">
            {t(
              "Dieser Platz ist danach 30 Tage gesperrt. Die Sperre kann nicht rückgängig gemacht werden.",
              "This slot will be on cooldown for 30 days. The cooldown cannot be undone.",
            )}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              disabled={busy}
              onClick={() => setRelease(null)}
              className={cn(action, "border border-slate-700 text-slate-300")}
            >
              {t("Abbrechen", "Cancel")}
            </button>
            <button
              disabled={busy}
              onClick={() => void releaseSlot()}
              className={cn(action, "bg-red-500 text-white")}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Entfernen", "Remove")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

"use client";
import { useSaveFeedback } from "@/components/ui/use-save-feedback";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { ServerStatsCustom, roleStatsFrom, roleStatName, type RoleStatDraft } from "./server-stats-custom";
import { ServerStatsStyle, counterStyleChanges, counterName, type CounterStyles, type CounterStyle } from "./server-stats-style";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { DashboardHeadingContent, DashboardSaveAction } from "@/components/dashboard/dashboard-page-header";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  Bot,
  Crown,
  FolderOpen,
  Globe2,
  Hash,
  Layers3,
  Loader2,
  Lock,
  Server,
  Terminal,
  Users,
  UserRound,
  Volume2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import {
  SecurityCard,
  SecurityMetrics,
  SecurityWarnings,
} from "@/components/dashboard/security-workspace";
import {
  Loading,
  StickySaveBar,
  useSaveGuard,
} from "@/components/dashboard/save-bar";

type Kind =
  | "humans"
  | "bots"
  | "boosts"
  | "online"
  | "roles"
  | "channels"
  | "global_servers"
  | "global_users"
  | "global_commands";
type Form = Record<`${Kind}_enabled`, boolean>;

const ITEMS: Array<{
  kind: Kind;
  title: string;
  description: string;
  preview: (count: number) => string;
  icon: typeof Users;
  color: string;
  premium?: boolean;
  global?: boolean;
}> = [
  {
    kind: "humans",
    title: "Nutzer ohne Bots",
    description: "Zählt ausschließlich echte Mitglieder.",
    preview: (count) => `👤 Nutzer: ${count}`,
    icon: UserRound,
    color: "text-sky-400",
  },
  {
    kind: "bots",
    title: "Nur Bots",
    description: "Zeigt, wie viele Bot-Konten auf dem Server sind.",
    preview: (count) => `🤖 Bots: ${count}`,
    icon: Bot,
    color: "text-violet-400",
  },
  {
    kind: "boosts",
    title: "Server-Boosts",
    description: "Zeigt die aktuelle Anzahl der Server-Boosts.",
    preview: (count) => `🚀 Boosts: ${count}`,
    icon: Crown,
    color: "text-pink-400",
  },
  {
    kind: "online",
    title: "Online-Nutzer",
    description: "Zählt alle Menschen, die gerade nicht offline sind.",
    preview: (count) => `🟢 Online: ${count}`,
    icon: Users,
    color: "text-emerald-400",
    premium: true,
  },
  {
    kind: "roles",
    title: "Rollen",
    description: "Zählt alle Serverrollen außer @everyone.",
    preview: (count) => `🎭 Rollen: ${count}`,
    icon: Layers3,
    color: "text-amber-400",
    premium: true,
  },
  {
    kind: "channels",
    title: "Kanäle",
    description: "Zählt alle Text-, Sprach-, Forum- und Kategoriekanäle.",
    preview: (count) => `📚 Kanäle: ${count}`,
    icon: Hash,
    color: "text-cyan-400",
    premium: true,
  },
  {
    kind: "global_servers",
    title: "Alle Server",
    description: "Zeigt live, auf wie vielen Servern der Bot aktiv ist.",
    preview: (count) => `🌐 Alle Server: ${count}`,
    icon: Server,
    color: "text-blue-400",
    global: true,
  },
  {
    kind: "global_users",
    title: "Alle Nutzer",
    description:
      "Eindeutige Mitglieder aller verbundenen Server. Gemeinsame Mitglieder zählen einmal; fremde DM-Nutzer zählen nicht mit.",
    preview: (count) => `👥 Alle Nutzer: ${count}`,
    icon: Globe2,
    color: "text-indigo-400",
    global: true,
  },
  {
    kind: "global_commands",
    title: "Ausgeführte Befehle",
    description: "Zeigt alle seit Beginn erfassten Prefix- und Slash-Befehle.",
    preview: (count) => `⌨️ Befehle: ${count}`,
    icon: Terminal,
    color: "text-violet-400",
    global: true,
  },
];

const EMPTY_FORM: Form = {
  humans_enabled: false,
  bots_enabled: false,
  boosts_enabled: false,
  online_enabled: false,
  roles_enabled: false,
  channels_enabled: false,
  global_servers_enabled: false,
  global_users_enabled: false,
  global_commands_enabled: false,
};

function formFrom(answer: any): Form {
  return {
    humans_enabled: Boolean(answer.humans_enabled),
    bots_enabled: Boolean(answer.bots_enabled),
    boosts_enabled: Boolean(answer.boosts_enabled),
    online_enabled: Boolean(answer.online_enabled),
    roles_enabled: Boolean(answer.roles_enabled),
    channels_enabled: Boolean(answer.channels_enabled),
    global_servers_enabled: Boolean(answer.global_servers_enabled),
    global_users_enabled: Boolean(answer.global_users_enabled),
    global_commands_enabled: Boolean(answer.global_commands_enabled),
  };
}

export function ServerStatsPanel({ guildId }: { guildId: string }) {
  const locale = useWebsiteLocale();
  const t = useWebsiteText();
  const de = locale.startsWith("de");
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [custom, setCustom] = useState<RoleStatDraft[]>([]);
  const [styles, setStyles] = useState<CounterStyles>({});
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const premium = Boolean(data?.premium);
  const availableItems = ITEMS.filter(
    (item) =>
      (!item.premium || premium) &&
      (!item.global || data?.global_stats_available),
  );
  const changedItems = data
    ? availableItems.filter(
        ({ kind }) =>
          Boolean(data[`${kind}_enabled`]) !== form[`${kind}_enabled`],
      )
    : [];
  const previousCustom = roleStatsFrom(data);
  const customChanges = data ? new Set([...custom, ...previousCustom].map(entry => entry.id)) : new Set<string>();
  const customDirtyCount = Array.from(customChanges).filter(id =>
    JSON.stringify(custom.find(entry => entry.id === id)) !== JSON.stringify(previousCustom.find(entry => entry.id === id))).length;
  const categoryChanged = !!data && category !== (data.category_id || "");
  const styleChanges = counterStyleChanges(styles, data?.counter_styles || {});
  const dirtyCount = changedItems.length + customDirtyCount + Object.keys(styleChanges).length + Number(categoryChanged);
  const styleError = Object.values(styleChanges).some(entry => entry &&
    (!entry.name.trim() || Array.from(entry.name.trim()).length > 60 || /[<>\p{Cc}\p{Cf}]/u.test(entry.name) ||
      Array.from(entry.emoji.trim()).length > 16 || /[<>\p{L}]/u.test(entry.emoji)))
    ? (locale.startsWith("de") ? "Bitte einen gültigen Text und ein normales Emoji verwenden." : "Please enter valid text and a regular emoji.") : null;
  const customError = customDirtyCount && custom.some(entry => !entry.name.trim() || !entry.role_id ||
    (entry.enabled && !data?.role_options?.some((role: any) => role.id === entry.role_id)))
    ? t("Bitte für jeden eigenen Zähler einen Namen und eine vorhandene Rolle auswählen.")
    : customDirtyCount && custom.some(entry => /[<>\p{L}]/u.test(entry.emoji))
      ? t("Bitte ein normales Emoji statt eines Custom-Emoji-Codes verwenden.") : null;
  const guard = useSaveGuard(dirtyCount, "server-stats-save-bar");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setData(null);
    setForm(EMPTY_FORM);
    setCustom([]);
    setStyles({});
    setCategory("");
    api
      .getServerStats(guildId)
      .then((answer) => {
        if (cancelled) return;
        setData(answer);
        setForm(formFrom(answer));
        setCustom(roleStatsFrom(answer));
        setStyles(answer.counter_styles || {});
        setCategory(answer.category_id || "");
      })
      .catch((error) => {
        if (!cancelled)
          toast.error(
            error?.message || "Server-Stats konnten nicht geladen werden.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [guildId, revision]);

  const save = async () => {
    if (!data?.can_manage_channels || !dirtyCount || saving) return;
    if (customError || styleError) { toast.error(customError || styleError); return; }
    setSaving(true);
    try {
      // Only send switches available to this guild. The API also enforces permissions.
      const payload: Record<string, unknown> = {};
      for (const { kind } of availableItems)
        payload[`${kind}_enabled`] = form[`${kind}_enabled`];
      if (customDirtyCount) payload.custom_counters = custom;
      if (Object.keys(styleChanges).length) payload.counter_styles = styleChanges;
      if (categoryChanged) payload.category_id = category || null;
      const answer = await api.updateServerStats(guildId, payload);
      setData(answer);
      setForm(formFrom(answer));
      setCustom(roleStatsFrom(answer));
      setStyles(answer.counter_styles || {});
      setCategory(answer.category_id || "");
      toast.success("Server-Stats wurden aktualisiert.");
    } catch (error: any) {
      toast.error(
        t(error?.message || "Server-Stats konnten nicht gespeichert werden."),
      );
    } finally {
      setSaving(false);
    }
  };

  const saveFeedback = useSaveFeedback(dirtyCount, saving, save);
  if (loading) return <Loading />;
  if (!data)
    return (
      <SecurityCard
        icon={BarChart3}
        title="Server-Stats konnten nicht geladen werden"
      >
        <button
          type="button"
          className="cloudtix-workspace-action is-secondary"
          onClick={() => setRevision((r) => r + 1)}
        >
          <RefreshCw size={15} />
          Erneut versuchen
        </button>
      </SecurityCard>
    );

  const channelFor = (kind: Kind) =>
    data.channels?.[kind]?.name && !data.channels[kind].missing
      ? data.channels[kind]
      : null;
  const selected = availableItems.filter(({ kind }) => form[`${kind}_enabled`]);
  const managed = availableItems.filter(({ kind }) => !!channelFor(kind));
  const created = changedItems.filter(
    ({ kind }) => form[`${kind}_enabled`] && !channelFor(kind),
  );
  const removed = changedItems.filter(
    ({ kind }) => !form[`${kind}_enabled`] && channelFor(kind),
  );
  const customSelected = custom.filter(entry => entry.enabled && premium);
  const customManaged = (data.custom_counters || []).filter((entry: any) => entry.channel_name);
  const customCreated = customSelected.filter(entry => !data.custom_counters?.some((old: any) => old.id === entry.id && old.channel_name));
  const customRemoved = customManaged.filter((entry: any) => !custom.some(draft => draft.id === entry.id && draft.enabled));
  const defaultStyle = (kind: Kind): CounterStyle => data.default_styles?.[kind] || (() => {
    const name = ITEMS.find(item => item.kind === kind)!.preview(0).replace(/: 0$/, "");
    const space = name.indexOf(" ");
    return { emoji: name.slice(0, space), name: t(name.slice(space + 1)) };
  })();
  const renderItem = ({
    kind,
    title,
    description,
    icon: Icon,
    premium: required,
  }: (typeof ITEMS)[number]) => {
    const key = `${kind}_enabled` as keyof Form;
    const channel = channelFor(kind);
    const locked = !!required && !premium;
    const enabled = !locked && form[key];
    return (
      <article
        key={kind}
        className={`cloudtix-stats-item ${enabled ? "is-selected" : ""}`}
      >
        <header>
          <span className="cloudtix-security-rule-icon">
            <Icon size={18} />
          </span>
          <div>
            <h3 id={"counter-title-" + kind}>{title}</h3>
            <p>{description}</p>
          </div>
          {locked ? (
            <Lock size={16} className="text-neutral-500 mt-1" />
          ) : (
            <Switch
              aria-labelledby={"counter-title-" + kind}
              checked={enabled}
              disabled={!data.can_manage_channels || saving}
              onCheckedChange={(checked) =>
                setForm((old) => ({ ...old, [key]: checked }))
              }
            />
          )}
        </header>
        <footer>
          <span>
            {locked
              ? "Mit Premium verfügbar"
              : channel
                ? enabled
                  ? `Aktiv: ${channel.name}`
                  : "Wird beim Speichern entfernt"
                : enabled
                  ? "Wird beim Speichern erstellt"
                  : "Kein Kanal aktiviert"}
          </span>
          <strong>
            {Number(data.counts?.[kind] || 0).toLocaleString(locale)}
          </strong>
        </footer>
        <ServerStatsStyle kind={kind} value={styles[kind]} fallback={defaultStyle(kind)}
          count={Number(data.counts?.[kind] || 0)} premium={premium}
          blocked={saving || !data.can_manage_channels} onChange={value => setStyles(previous => {
            const next = { ...previous };
            if (value) next[kind] = value; else delete next[kind];
            return next;
          })} />
      </article>
    );
  };

  return (
    <section className="cloudtix-settings-page cloudtix-security-page">
      <header className="cloudtix-settings-heading">
        <DashboardHeadingContent><div>
          <p className="cloudtix-workspace-eyebrow">SERVER / STATISTIKEN</p>
          <h1>Server Stats</h1>
          <p>
            Zeige aktuelle Serverzahlen als Sprachkanäle an. CloudTIX hält sie
            automatisch auf dem neuesten Stand.
          </p>
        </div></DashboardHeadingContent>
        <DashboardSaveAction count={dirtyCount} onSave={save} busy={saving} blocked={!data.can_manage_channels ? "CloudTIX benötigt das Recht Kanäle verwalten." : customError || styleError} fallbackOnly={false} className={"cloudtix-workspace-action"} feedback={saveFeedback} />
      </header>
      <SecurityMetrics
        items={[
          {
            label: "Mitglieder ohne Bots",
            value: Number(data.counts?.humans || 0).toLocaleString(locale),
            icon: Users,
            note: "Menschen auf diesem Server",
          },
          {
            label: "Verwaltete Statistikkanäle",
            value: managed.length + customManaged.length,
            icon: Volume2,
            note: "Bereits vom Bot angelegte Kanäle",
          },
          {
            label: "Ausgewählte Zähler",
            value: selected.length + customSelected.length,
            icon: BarChart3,
            note: dirtyCount
              ? `${dirtyCount} Änderungen im Entwurf`
              : "Gespeicherte Auswahl",
          },
        ]}
      />
      <SecurityWarnings
        items={[data.warning || (!data.can_manage_channels ? "CloudTIX benötigt „Kanäle verwalten“, um Statistikkanäle anzulegen, umzubenennen oder zu entfernen." : ""), data.custom_warning].filter(Boolean).map(t)}
      />
      <div className="cloudtix-stats-layout">
        <div className="cloudtix-stats-groups">
          <SecurityCard icon={FolderOpen} title={de ? "Kategorie" : "Category"}
            subtitle={de ? "Wähle eine vorhandene Discord-Kategorie für deine Statistikkanäle." : "Choose an existing Discord category for your counter channels."}>
            <div data-no-translate className="[&_button]:min-h-11">
              <ChannelPicker guildId={guildId} value={category} onChange={id => setCategory(id || "")}
                placeholder={de ? "Ohne Kategorie" : "No category"} channelTypes={["4"]} searchable
                disabled={saving || !data.can_manage_channels} />
              <p className="cloudtix-security-note mt-3">{de
                ? "Beim Speichern ziehen vorhandene Statistikkanäle mit um. Du kannst sie danach in Discord frei verschieben."
                : "Existing counter channels move there when you save. You can still move them freely in Discord."}</p>
            </div>
          </SecurityCard>
          <section>
            <div className="cloudtix-security-subheading">
              <div>
                <h2>Die Grundlagen</h2>
                <p>Mitglieder, Bots und Boosts · für jeden Server verfügbar.</p>
              </div>
              <span className="cloudtix-settings-badge">Standard</span>
            </div>
            <div className="cloudtix-stats-items">
              {ITEMS.filter((item) => !item.premium && !item.global).map(
                renderItem,
              )}
            </div>
          </section>
          <section>
            <div className="cloudtix-security-subheading">
              <div>
                <h2>Noch mehr Einblicke</h2>
                <p>Online-Mitglieder, Rollen und Kanäle im Blick behalten.</p>
              </div>
              <span className="cloudtix-settings-badge">
                <Crown size={11} />
                Premium
              </span>
            </div>
            <div className="cloudtix-stats-items">
              {ITEMS.filter((item) => item.premium).map(renderItem)}
            </div>
            {!premium && (
              <div className="cloudtix-settings-premium-notice mt-4">
                <Crown size={23} />
                <div>
                  <h2>Zusätzliche Zähler freischalten</h2>
                  <p>
                    Aktiviere Premium für diesen Server, um diese Statistiken zu
                    verwenden.
                  </p>
                </div>
                <Link
                  href={`/dashboard/guild/${guildId}/premium`}
                  className="cloudtix-workspace-action is-secondary"
                >
                  Premium ansehen
                </Link>
              </div>
            )}
          </section>
          <ServerStatsCustom guildId={guildId} entries={custom} onChange={setCustom} data={data} saving={saving} />
          {customError && <p className="text-sm text-amber-300" role="alert">{customError}</p>}
          {data.global_stats_available && (
            <section>
              <div className="cloudtix-security-subheading">
                <div>
                  <h2>Das CloudTIX-Netzwerk</h2>
                  <p>Globale Zahlen · exklusiv für den Main-Support-Server.</p>
                </div>
                <Globe2 size={19} className="text-neutral-400" />
              </div>
              <div className="cloudtix-stats-items">
                {ITEMS.filter((item) => item.global).map(renderItem)}
              </div>
            </section>
          )}
        </div>
        <aside data-discord-preview className="cloudtix-stats-preview space-y-5">
          <SecurityCard
            icon={Volume2}
            title="So sieht es auf Discord aus"
            subtitle="Vorschau deiner Auswahl. Änderungen erscheinen nach dem Speichern."
          >
            <div className="cloudtix-stats-channel-list">
              <p data-no-translate={!categoryChanged && !!data.category_name || undefined}>{categoryChanged
                ? category ? (de ? "NEUE KATEGORIE" : "NEW CATEGORY") : (de ? "OHNE KATEGORIE" : "NO CATEGORY")
                : data.category_name || (de ? "OHNE KATEGORIE" : "NO CATEGORY")}</p>
              {selected.length || customSelected.length ? (
                <>
                {selected.map((item) => (
                  <div
                    key={item.kind}
                    className={`cloudtix-stats-channel ${!channelFor(item.kind) ? "is-pending" : ""}`}
                  >
                    <Volume2 size={16} />
                    <span data-no-translate>
                      {counterName((premium && styles[item.kind]) || defaultStyle(item.kind), Number(data.counts?.[item.kind] || 0))}
                    </span>
                    <Lock size={11} />
                  </div>
                ))}
                {customSelected.map(entry => <div key={entry.id} className={`cloudtix-stats-channel ${data.custom_counters?.some((old: any) => old.id === entry.id && old.channel_name) ? "" : "is-pending"}`}>
                  <Volume2 size={16} /><span data-no-translate>{roleStatName(entry, data.role_options?.find((role: any) => role.id === entry.role_id)?.count ?? null)}</span><Lock size={11} />
                </div>)}
                </>
              ) : (
                <p className="cloudtix-security-note py-4">
                  Wähle einen Zähler, um die Kanalvorschau zu sehen.
                </p>
              )}
            </div>
            {dirtyCount > 0 && (
              <div className="cloudtix-settings-details">
                <div>
                  <dt>Neue Kanäle</dt>
                  <dd>{created.length + customCreated.length}</dd>
                </div>
                <div>
                  <dt>Kanäle entfernen</dt>
                  <dd>{removed.length + customRemoved.length}</dd>
                </div>
              </div>
            )}
            <p className="cloudtix-security-note">
              Gestrichelte Kanäle werden neu angelegt. Bestehende Kanäle
              erhalten beim Speichern den gewählten Text und das Emoji.
            </p>
          </SecurityCard>
          <SecurityCard icon={Activity} title="Automatisch aktuell">
            <div className="cloudtix-security-system-list">
              <div>
                <section>
                  <strong>Zahlen ohne Handarbeit</strong>
                  <p>
                    CloudTIX aktualisiert die Kanalnamen automatisch mit den
                    aktuellen Werten.
                  </p>
                </section>
              </div>
              <div>
                <section>
                  <strong>Nur zum Anzeigen</strong>
                  <p>
                    Die Sprachkanäle sind gesperrt, damit niemand ihnen
                    beitritt.
                  </p>
                </section>
              </div>
              <div>
                <section>
                  <strong>Kontrolliert entfernen</strong>
                  <p>
                    Beim Ausschalten wird ausschließlich der vom Bot verwaltete
                    Statistikkanal entfernt.
                  </p>
                </section>
              </div>
            </div>
          </SecurityCard>
        </aside>
      </div>
      <StickySaveBar
        feedback={saveFeedback}
        id="server-stats-save-bar"
        count={dirtyCount}
        busy={saving}
        shake={guard.shake}
        blocked={
          !data.can_manage_channels
            ? "CloudTIX benötigt das Recht „Kanäle verwalten“."
            : customError || styleError
        }
        onDiscard={() => { setForm(formFrom(data)); setCustom(roleStatsFrom(data)); setStyles(data.counter_styles || {}); setCategory(data.category_id || ""); }}
        onSave={save}
      />
    </section>
  );
}

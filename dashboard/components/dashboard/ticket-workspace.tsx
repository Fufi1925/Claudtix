"use client";

import { MessageDesignNotice } from "./message-design-notice";
import { DashboardModal } from "./dashboard-modal";

import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { DateTimePicker } from "./date-time-picker";
import { MessageColorPicker } from "./design-color-picker";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";

import { DashboardPrimaryAction, DashboardSaveAction } from "@/components/dashboard/dashboard-page-header";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Clock,
  Loader2,
  Plus,
  Send,
  Settings2,
  Ticket,
  Trash2,
  UserRoundSearch,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { WebsiteSelect } from "@/components/ui/website-select";
import { api } from "@/lib/api";
import { ChannelPicker, MultiRolePicker } from "@/components/dashboard/pickers";
import { InlineToggle } from "@/components/dashboard/form-elements";
import { DiscordEmojiText } from "./discord-emoji";
import { EmojiText } from "@/components/dashboard/emoji-field";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { useSaveFeedback } from "@/components/ui/use-save-feedback";
import { TicketNotifyPanel } from "@/components/dashboard/ticket-notify-panel";
import { TicketSectionContext, TicketSettingsGroup, TicketWorkspaceNavigation } from "./ticket-workspace-layout";
import styles from "./ticket-workspace.module.css";

const BusyContext = React.createContext(false);
const BOX = "rounded-2xl border border-white/[.07] cloudtix-workspace-card bg-[#202124] p-4 sm:p-6";
const INPUT =
  "w-full min-w-0 rounded-xl border border-white/[.08] cloudtix-workspace-field bg-[#1a1a1a] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-[var(--user-focus)]";
const BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-3 py-2 text-sm text-slate-200 hover:bg-white/[.08] disabled:opacity-40";
const defaults: Record<string, any> = {
  active: true,
  prefix: "ticket",
  description: "",
  capacity: 50,
  priority: "normal",
  ping_team: true,
  ticket_limit: 3,
  staff_only_close: true,
  allow_participants: false,
  restrict_claimed: false,
  allow_on_behalf: false,
  request_reported_user: false,
  on_leave: "none",
  name_format: "{prefix}-{ticket_number}-{username}",
  show_capacity: true,
  timezone: "Europe/Berlin",
  opening_hours: [],
  claim_category_id: "",
  rating_enabled: false,
  rating_channel_id: "",
  rating_public_channel_id: "",
  rating_values: ["creator", "category", "duration"],
  snippets: [],
  auto_close: false,
  auto_close_seconds: 86400,
  auto_alert: false,
  auto_alert_seconds: 86400,
  auto_team_alert: false,
  auto_team_alert_seconds: 86400,
  high_priority_seconds: 0,
  auto_unclaim: false,
  auto_unclaim_seconds: 86400,
  close_after_alert: false,
  auto_claim: false,
  close_after_request: false,
  no_auto_close_priority: "off",
  welcome_image_url: "",
  welcome_thumbnail_url: "",
  opening_questions: null,
  closing_questions: [],
  rating_questions: [],
};
const tabs = [
  ["general", "Basis und Rechte"],
  ["categories", "Kategorien"],
  ["reported-user", "Nutzerauswahl"],
  ["messages", "Nachrichten"],
  ["hours", "Öffnungszeiten"],
  ["snippets", "Textbausteine"],
  ["rating", "Bewertungen"],
  ["automation", "Automationen"],
  ["logs", "Protokolle"],
  ["notifications", "Benachrichtigungen"],
  ["claim", "Übernahme"],
];
const categoryTabs = [
  ["general", "Basis und Rechte"],
  ["reported-user", "Nutzerauswahl"],
  ["messages", "Eröffnungsnachricht"],
  ["opening", "Eröffnungsformular"],
  ["closing", "Schließformular"],
  ["rating", "Bewertungsformular"],
  ["automation", "Automationen"],
];
const priorities = [
  { value: "low", label: "Niedrig" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "Hoch" },
  { value: "urgent", label: "Dringend" },
];
const weekdays = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
];
function TicketSelect({ options, value, onValueChange, ...props }: {
  options: { value: string; label: string; literal?: boolean }[];
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}) {
  return <WebsiteSelect {...props} value={value} onChange={event => onValueChange(event.target.value)}>
    {options.map(option => <option key={option.value} value={option.value} translate={option.literal ? "no" : undefined}>
      {option.label}
    </option>)}
  </WebsiteSelect>;
}
function Field({ label, hint, children }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode }) {
  const id = React.useId();
  const control = React.isValidElement<{ id?: string; "aria-describedby"?: string }>(children) &&
    (children.type === "input" || children.type === "textarea" || children.type === WebsiteSelect || children.type === TicketSelect) ? children : null;
  const controlId = control?.props.id || id;
  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={control ? controlId : undefined} className="block text-sm font-medium text-slate-300">{label}</label>
      {control ? React.cloneElement(control, {
        id: controlId, "aria-describedby": control.props["aria-describedby"] || (hint ? id + "-hint" : undefined),
      }) : children}
      {hint && <p id={id + "-hint"} className="text-sm leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
}
function Section({ title, hint, children, columns = false }: any) {
  return (
    <section className={`${styles.section} cloudtix-workspace-card bg-[#202124]`}>
      <h4>{title}</h4>
      {hint && <p className={styles.sectionHint}>{hint}</p>}
      <div className={columns ? `${styles.sectionFields} ${styles.fieldsGrid}` : styles.sectionFields}>{children}</div>
    </section>
  );
}
function Navigation({ items, onChange }: any) {
  return (
    <nav
      aria-label="Ticket-Einstellungen"
      className={styles.sectionNav}
    >
      {items.map(([id, label]: string[]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
function Text({ value, onChange, limit = 4000, placeholder = "" }: any) {
  return (
    <EmojiText
      disabled={React.useContext(BusyContext)}
      value={value || ""}
      onChange={onChange}
      limit={limit}
      rows={4}
      placeholder={placeholder}
    />
  );
}
function FormEditor({
  value,
  onChange,
  maxFields = 5,
  showPublic = false,
}: any) {
  const fields = value || [];
  return (
    <Section
      title="Formularfelder"
      hint={
        maxFields === 4
          ? "Vier zusätzliche Felder neben der Sternebewertung."
          : "Bis zu fünf Felder. Die Antworten werden direkt im Ticket angezeigt."
      }
    >
      {fields.map((field: any, i: number) => (
        <div
          key={i}
          className="space-y-4 rounded-xl border border-white/[.07] cloudtix-workspace-field bg-[#1a1a1a] p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-300">
              {field.label || "Neues Feld"}
            </span>
            <button
              aria-label="Feld löschen"
              className={BUTTON}
              onClick={() =>
                onChange(fields.filter((_: any, n: number) => n !== i))
              }
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <Field label="Anzeigename">
            <input
              className={INPUT}
              maxLength={45}
              value={field.label}
              onChange={(e) =>
                onChange(
                  fields.map((x: any, n: number) =>
                    n === i ? { ...x, label: e.target.value } : x,
                  ),
                )
              }
            />
          </Field>
          <Field label="Feldtyp">
            <TicketSelect
              value={field.type || "short"}
              onValueChange={(type) =>
                onChange(
                  fields.map((x: any, n: number) =>
                    n === i
                      ? {
                        ...x,
                        type,
                        max_length: type === "paragraph" ? 4000 : 200,
                        ...(type === "checkbox" ? {
                          options: (x.options || []).some((option: string) => option.trim())
                            ? x.options.filter((option: string) => option.trim()).slice(0, 10)
                            : ["Option 1"],
                        } : {}),
                      }
                      : x,
                  ),
                )
              }
              options={[
                { value: "short", label: "Einzeiliger Text" },
                { value: "paragraph", label: "Mehrzeiliger Text" },
                { value: "select", label: "Optionsauswahl" },
                { value: "checkbox", label: "Checkbox" },
                { value: "radio", label: "Einzelauswahl" },
                { value: "file", label: "Datei" },
                { value: "image", label: "Bild" },
              ]}
            />
          </Field>
          <Field label="Beschreibung">
            <input
              className={INPUT}
              maxLength={100}
              value={field.description || ""}
              onChange={(e) =>
                onChange(
                  fields.map((x: any, n: number) =>
                    n === i ? { ...x, description: e.target.value } : x,
                  ),
                )
              }
            />
          </Field>
          {field.type !== "checkbox" && <Field label="Platzhalter">
            <input
              className={INPUT}
              maxLength={100}
              value={field.placeholder || ""}
              onChange={(e) =>
                onChange(
                  fields.map((x: any, n: number) =>
                    n === i ? { ...x, placeholder: e.target.value } : x,
                  ),
                )
              }
            />
          </Field>}
          {["select", "radio", "checkbox"].includes(field.type) && (
            <Field label="Optionen" hint={field.type === "checkbox" ? "Eine Checkbox pro Zeile, maximal 10. Die Überschrift bleibt der Anzeigename; Nutzer können mehrere Optionen auswählen." : "Eine Option pro Zeile."}>
              <textarea
                className={INPUT}
                aria-label="Optionen"
                value={(field.options || []).join("\n")}
                onChange={(e) =>
                  onChange(
                    fields.map((x: any, n: number) =>
                      n === i
                        ? { ...x, options: e.target.value.split("\n") }
                        : x,
                    ),
                  )
                }
              />
            </Field>
          )}
          {["short", "paragraph"].includes(field.type) && (
            <Field label="Zeichenlimit">
              <input
                type="number"
                min={1}
                max={4000}
                className={INPUT}
                value={field.max_length || 200}
                onChange={(e) =>
                  onChange(
                    fields.map((x: any, n: number) =>
                      n === i
                        ? { ...x, max_length: Number(e.target.value) }
                        : x,
                    ),
                  )
                }
              />
            </Field>
          )}
          <InlineToggle
            label="Erforderlich"
            checked={!!field.required}
            onCheckedChange={(required) =>
              onChange(
                fields.map((x: any, n: number) =>
                  n === i ? { ...x, required } : x,
                ),
              )
            }
          />
          {showPublic && (
            <InlineToggle
              label="In öffentlicher Bewertung anzeigen"
              checked={!!field.public}
              onCheckedChange={(pub) =>
                onChange(
                  fields.map((x: any, n: number) =>
                    n === i ? { ...x, public: pub } : x,
                  ),
                )
              }
            />
          )}
        </div>
      ))}
      <button
        disabled={fields.length >= maxFields}
        className={BUTTON}
        onClick={() =>
          onChange([
            ...fields,
            {
              label: "",
              type: "short",
              required: true,
              placeholder: "",
              description: "",
              max_length: 200,
              options: [],
            },
          ])
        }
      >
        <Plus className="h-4 w-4" />
        Feld hinzufügen
      </button>
    </Section>
  );
}
function Automations({ settings, set, category = false, overrides = {} }: any) {
  return (
    <Section
      title="Automationen"
      hint={
        category
          ? "Übernimm die Panel-Einstellungen oder lege eigene Regeln für diese Kategorie fest."
          : "Automatische Abläufe richten sich nach der letzten Aktivität im Ticket."
      }
    >
      {[
        ["auto_close", "Inaktive Tickets schließen"],
        ["auto_alert", "Ersteller erinnern"],
        ["auto_team_alert", "Team erinnern"],
        ["auto_unclaim", "Übernahme freigeben"],
        ["close_after_alert", "Nach unbeantworteter Erinnerung schließen"],
        ["auto_claim", "Beim Antworten automatisch übernehmen"],
        ["close_after_request", "Nach bestätigter Schließanfrage schließen"],
      ].map(([key, label]) => (
        <div
          key={key}
          className="space-y-3 border-b border-white/[.06] pb-4 last:border-0"
        >
          {category ? (
            <Field label={label}>
              <TicketSelect
                value={key in overrides ? String(overrides[key]) : "inherit"}
                onValueChange={(v) => {
                  set(key, v === "inherit" ? undefined : v === "true");
                  if (v === "inherit" && key + "_seconds" in defaults)
                    set(key + "_seconds", undefined);
                }}
                options={[
                  { value: "inherit", label: "Vom Panel übernehmen" },
                  { value: "true", label: "Aktiviert" },
                  { value: "false", label: "Deaktiviert" },
                ]}
              />
            </Field>
          ) : (
            <InlineToggle
              label={label}
              checked={!!settings[key]}
              onCheckedChange={(v) => set(key, v)}
            />
          )}
          <>
            {key + "_seconds" in defaults && settings[key] && (
              <Field
                label="Zeit bis zur Aktion"
                hint="In Stunden. Mindestens eine Minute."
              >
                <input
                  className={INPUT}
                  type="number"
                  min={1 / 60}
                  step="any"
                  value={settings[key + "_seconds"] / 3600}
                  onChange={(e) =>
                    set(
                      key + "_seconds",
                      Math.round(Number(e.target.value) * 3600),
                    )
                  }
                />
              </Field>
            )}
          </>
        </div>
      ))}
      <Field label="Ab dieser Priorität nicht automatisch schließen">
        <TicketSelect
          value={settings.no_auto_close_priority}
          onValueChange={(v) => set("no_auto_close_priority", v)}
          options={[{ value: "off", label: "Aus" }, ...priorities]}
        />
      </Field>
      <Field
        label="Team-Erinnerung bei hoher Priorität"
        hint="Stunden; 0 übernimmt die normale Wartezeit."
      >
        <input
          className={INPUT}
          type="number"
          min={0}
          step="any"
          value={settings.high_priority_seconds / 3600}
          onChange={(e) =>
            set(
              "high_priority_seconds",
              Math.round(Number(e.target.value) * 3600),
            )
          }
        />
      </Field>
    </Section>
  );
}

export function TicketPanels({ guildId }: { guildId: string }) {
  const ask = useDashboardConfirmation();
  const tr = useWebsiteText();
  const en = useWebsiteLocale() === "en-GB";
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [draft, setDraft] = useState<any>(null),
    [base, setBase] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [category, setCategory] = useState<any>(null),
    [categoryBase, setCategoryBase] = useState<any>(null),
    [dialog, setDialog] = useState<"panel" | "category" | null>(null),
    [newName, setNewName] = useState(""),
    [newChannel, setNewChannel] = useState(""),
    [copyFrom, setCopyFrom] = useState(""),
    [serverDraft, setServerDraft] = useState<any>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ general: true });
  const actionPending = useRef(false);
  const [requestedSection, setRequestedSection] = useState<string | null>(null);
  const selectedPanelId = draft?.panel_id;
  const selectedCategoryId = category?.category_id;
  const jump = (id: string) => { setExpanded(current => ({ ...current, [id]: true })); setRequestedSection(id); };
  useEffect(() => {
    if (!requestedSection || !selectedPanelId) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(`ticket-settings-${requestedSection}`)?.scrollIntoView({
        block: "start", behavior: window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches ? "auto" : "smooth",
      });
      setRequestedSection(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [requestedSection, selectedPanelId, selectedCategoryId]);
  const load = useCallback(async () => {
    try {
      const result = await api.getTicketPanels(guildId);
      setData(result);
      setServerDraft(result.server);
      setError("");
      return result;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  }, [guildId]);
  useEffect(() => {
    let alive = true;
    setData(null); setError("");
    setDraft(null); setBase(null); setCategory(null); setCategoryBase(null);
    load().then(result => {
      if (alive && result.panels.length) {
        setDraft(structuredClone(result.panels[0]));
        setBase(structuredClone(result.panels[0]));
      }
    }).catch(() => { });
    return () => { alive = false; };
  }, [load]);
  const [preview, setPreview] = useState<any>(null);
  const previewDraft = JSON.stringify(
    draft
      ? {
        ticket_welcome_title:
          category?.ticket_welcome_title || draft.ticket_welcome_title,
        ticket_welcome_message:
          category?.ticket_welcome_message || draft.ticket_welcome_message,
        ticket_created_message: draft.ticket_created_message,
        ticket_questions: draft.ticket_questions,
        category_id: category?.category_id,
      }
      : {},
  );
  useEffect(() => {
    if (!selectedPanelId) return;
    setPreview(null);
    let alive = true;
    const timer = setTimeout(() => {
      api
        .ticketPanelVorschau(guildId, selectedPanelId, JSON.parse(previewDraft))
        .then((v) => {
          if (alive) setPreview(v);
        })
        .catch(() => {
          if (alive) setPreview(null);
        });
    }, 500);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [guildId, selectedPanelId, previewDraft]);
  const dirty =
    !!draft &&
    (JSON.stringify(draft) !== JSON.stringify(base) ||
      JSON.stringify(category) !== JSON.stringify(categoryBase) ||
      JSON.stringify(serverDraft) !== JSON.stringify(data?.server));
  const guard = useSaveGuard(dirty ? 1 : 0, "ticket-workspace-save");
  const previewTitle = preview?.titel || category?.ticket_welcome_title || draft?.ticket_welcome_title;
  const preferences = {
    ...defaults,
    ...draft?.settings,
    ...category?.settings,
  };
  const set = (key: string, value: any) => {
    if (busy) return;
    const update = (target: any) => {
      const settings = { ...target.settings };
      if (value === undefined) delete settings[key];
      else settings[key] = value;
      return { ...target, settings };
    };
    category ? setCategory(update) : setDraft(update);
  };
  const patch = (key: string, value: any) => {
    if (busy) return;
    return category
      ? setCategory({ ...category, [key]: value })
      : setDraft({ ...draft, [key]: value });
  };
  const safeNavigate = async (action: () => void) => {
    if (actionPending.current) return false;
    if (
      dirty &&
      !await ask({ message: { de: "Ungespeicherte Ticket-Änderungen verwerfen?", en: "Discard unsaved ticket changes?" }, confirmLabel: { de: "Verwerfen", en: "Discard" }, destructive: true })
    )
      return false;
    if (dirty) {
      setDraft(structuredClone(base));
      setCategory(structuredClone(categoryBase));
      setServerDraft(data.server);
    }
    action();
    return true;
  };
  const openPanel = (panel: any, section?: string, selectedCategory: any = null) =>
    safeNavigate(() => {
      setDraft(structuredClone(panel));
      setBase(structuredClone(panel));
      setCategory(structuredClone(selectedCategory));
      setCategoryBase(structuredClone(selectedCategory));
      if (section) jump(section);
      else setExpanded(current => ({ ...current, general: true }));
      setServerDraft(data.server);
    });
  const openCategory = (selected: any, section?: string) =>
    safeNavigate(() => {
      setCategory(structuredClone(selected));
      setCategoryBase(structuredClone(selected));
      if (section) jump(section);
      else setExpanded(current => ({ ...current, general: true }));
    });
  const run = async (action: () => Promise<any>) => {
    if (actionPending.current) return null;
    actionPending.current = true;
    setBusy(true);
    try {
      return await action();
    } catch (e: any) {
      toast.error(e.message || "Speichern fehlgeschlagen.");
      return null;
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      if (category) {
        await api.saveTicketCategory(guildId, draft.panel_id, category);
        setCategoryBase(structuredClone(category));
      } else {
        const { categories, posted, message_id, ...payload } = draft;
        if (!data.premium_configurable) {
          for (const key of [
            "select_placeholder",
            "ticket_welcome_title",
            "ticket_welcome_message",
            "ticket_created_message",
            "ticket_questions",
          ])
            delete payload[key];
        }
        await api.updateTicketPanel(guildId, draft.panel_id, payload);
        setBase(structuredClone(draft));
      }
      if (JSON.stringify(serverDraft) !== JSON.stringify(data.server))
        await api.updateTicketServer(guildId, serverDraft);
      const next = await load();
      const fresh = next.panels.find((x: any) => x.panel_id === draft.panel_id);
      if (fresh) {
        setDraft(structuredClone(fresh));
        setBase(structuredClone(fresh));
        if (category) {
          const c = fresh.categories.find(
            (x: any) => x.category_id === category.category_id,
          );
          setCategory(c);
          setCategoryBase(structuredClone(c));
        }
      }
      toast.success("Ticket-Einstellungen gespeichert.");
      return true;
    });
  const saveFeedback = useSaveFeedback(Number(dirty), busy, save);
  const create = () =>
    run(async () => {
      if (!newName.trim()) throw new Error("Bitte gib einen Namen ein.");
      if (dialog === "panel") {
        if (!newChannel) throw new Error("Bitte wähle einen Kanal.");
        const result = await api.createTicketPanel(
          guildId,
          newName.trim(),
          newChannel,
        );
        const next = await load();
        const panel = next.panels.find(
          (x: any) => x.panel_id === result.panel_id,
        );
        setDraft(panel);
        setBase(structuredClone(panel));
        setCategory(null);
        setCategoryBase(null);
      } else {
        const original = draft.categories.find(
          (x: any) => String(x.category_id) === copyFrom,
        );
        const payload = original
          ? {
            ...structuredClone(original),
            category_id: undefined,
            name: newName.trim(),
          }
          : {
            name: newName.trim(),
            emoji: "",
            staff_roles: [],
            button_style: 2,
            discord_category_id: null,
            settings: {},
          };
        const result = await api.saveTicketCategory(
          guildId,
          draft.panel_id,
          payload,
        );
        const next = await load();
        const panel = next.panels.find(
          (x: any) => x.panel_id === draft.panel_id,
        );
        setDraft(panel);
        setBase(structuredClone(panel));
        const c = panel.categories.find(
          (x: any) => x.category_id === result.category_id,
        );
        setCategory(c);
        setCategoryBase(structuredClone(c));
        setExpanded(current => ({ ...current, general: true }));
      }
      setDialog(null);
      setNewName("");
      setNewChannel("");
      setCopyFrom("");
    });
  if (!data)
    return (
      <section className={BOX}>
        {error ? (
          <>
            <p className="text-rose-300">{error}</p>
            <button className={BUTTON} onClick={() => load().catch(() => { })}>
              Erneut laden
            </button>
          </>
        ) : (
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        )}
      </section>
    );
  return (
    <BusyContext.Provider value={busy}>
      <fieldset disabled={busy} className={`${styles.workspace} min-w-0 space-y-5`}>
        {dialog && (
          <DashboardModal label={dialog === "panel" ? "Ticket-Panel erstellen" : "Ticket-Kategorie erstellen"}
            onClose={() => setDialog(null)} busy={busy}>
            <section className={`${BOX} w-full max-w-lg space-y-5 shadow-2xl`}>
              <div className="flex justify-between">
                <h2 className="font-semibold text-white">
                  {dialog === "panel"
                    ? "Ticket-Panel erstellen"
                    : "Ticket-Kategorie erstellen"}
                </h2>
                <button
                  disabled={busy}
                  aria-label="Schließen"
                  onClick={() => setDialog(null)}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <fieldset disabled={busy} className="space-y-5">
                <Field label="Name">
                  <input
                    data-initial-focus
                    className={INPUT}
                    maxLength={80}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </Field>
                {dialog === "panel" ? (
                  <Field label="Panel-Kanal">
                    <ChannelPicker
                      guildId={guildId}
                      value={newChannel}
                      onChange={(v) => setNewChannel(v || "")}
                    />
                  </Field>
                ) : (
                  <Field
                    label="Einstellungen kopieren"
                    hint="Optional: Kopiert Einstellungen und Formulare einer vorhandenen Kategorie."
                  >
                    <TicketSelect
                      value={copyFrom}
                      onValueChange={setCopyFrom}
                      options={[
                        { value: "", label: "Neue Kategorie ohne Vorlage" },
                        ...draft.categories.map((c: any) => ({
                          value: String(c.category_id),
                          label: c.name,
                          literal: true,
                        })),
                      ]}
                    />
                  </Field>
                )}
                <button
                  disabled={
                    busy ||
                    !newName.trim() ||
                    (dialog === "panel" && !newChannel)
                  }
                  onClick={create}
                  className={`${BUTTON} ct-user-action`}
                >
                  <Plus className="h-4 w-4" />
                  Hinzufügen
                </button>
              </fieldset>
            </section>
          </DashboardModal>
        )}
        {error && <p role="alert" className="rounded-xl border border-rose-400/20 p-3 text-sm text-rose-300">{error}</p>}
        <div className={styles.overview}>
          <div className={styles.stats}>
            <span><strong>{data.panels.length}</strong> · <span>Ticket-Panels</span></span>
            <span><strong>{data.panels.reduce((total: number, panel: any) => total + panel.categories.length, 0)}</strong> · <span>Kategorien</span></span>
            <span><strong>{data.open_tickets}</strong> · <span>Offene Tickets</span></span>
          </div>
          <button className={BUTTON} onClick={() => safeNavigate(() => setDialog("panel"))}><Plus size={16} />Neues Panel</button>
        </div>
        <div className={styles.layout}>
          <TicketWorkspaceNavigation panels={data.panels} selectedPanel={draft?.panel_id} selectedCategory={category?.category_id}
            disabled={busy} onSelect={(panel, selected) => openPanel(panel, undefined, selected)}
            onCreate={() => safeNavigate(() => setDialog("panel"))} />
          <div className={styles.editor}>
            {!draft ? (
              <section className={styles.empty}>
                <Ticket size={34} className="text-[color:var(--user-text)]" />
                <h2 className="text-xl font-semibold">{data.panels.length ? "Wähle ein Panel zum Bearbeiten" : "Dein Ticketsystem beginnt hier"}</h2>
                <p className="max-w-md text-sm text-slate-400">{data.panels.length ? "Alle Panels und Kategorien findest du in der Auswahl." : "Erstelle ein Panel, wähle den Discord-Kanal und füge Kategorien für Support, Bewerbungen oder Beschwerden hinzu."}</p>
                {!data.panels.length && <DashboardPrimaryAction><button className={BUTTON} onClick={() => setDialog("panel")}><Plus size={16} />Erstes Panel erstellen</button></DashboardPrimaryAction>}
              </section>
            ) : (
              <>
                <section className={BOX}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {category && <button
                      className={BUTTON}
                      onClick={() =>
                        safeNavigate(() => {
                          if (category) {
                            setCategory(null);
                            setCategoryBase(null);
                            setDraft(structuredClone(base));
                            setServerDraft(data.server);
                          }
                        })
                      }
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Zurück zum Panel
                    </button>}
                    <div className="min-w-0 flex-1 basis-44">
                      <p className="mb-1 text-xs text-slate-400">{category ? "Kategorie bearbeiten" : "Panel bearbeiten"}</p>
                      <h2 data-no-translate className="break-words text-lg font-semibold text-white">{category?.name || draft.name}</h2>
                    </div>
                    <DashboardSaveAction count={Number(dirty)} onSave={save} busy={busy} feedback={saveFeedback} keepInline fallbackOnly={false} className={`${BUTTON} ct-user-action`} />
                    <button
                      disabled={busy}
                      className={`${BUTTON} text-rose-300`}
                      onClick={() =>
                        run(async () => {
                          if (
                            !await ask({
                              message: category
                                ? { de: "Ticket-Kategorie löschen?", en: "Delete the ticket category?" }
                                : { de: "Ticket-Panel löschen?", en: "Delete the ticket panel?" },
                              confirmLabel: { de: "Löschen", en: "Delete" },
                              destructive: true,
                            })
                          )
                            return;
                          if (category)
                            await api.deleteTicketCategory(
                              guildId,
                              category.category_id,
                            );
                          else await api.deleteTicketPanel(guildId, draft.panel_id);
                          const next = await load();
                          if (category) {
                            const p = next.panels.find(
                              (x: any) => x.panel_id === draft.panel_id,
                            );
                            setDraft(p);
                            setBase(structuredClone(p));
                            setCategory(null);
                            setCategoryBase(null);
                          } else {
                            setDraft(next.panels[0] ? structuredClone(next.panels[0]) : null);
                            setBase(next.panels[0] ? structuredClone(next.panels[0]) : null);
                          }
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                      Löschen
                    </button>
                  </div>
                  {!category && (
                    <div className="mt-5 grid gap-5 sm:grid-cols-2">
                      <Field label="Panel-Name">
                        <input
                          className={INPUT}
                          maxLength={100}
                          value={draft.name}
                          onChange={(e) => patch("name", e.target.value)}
                        />
                      </Field>
                      <Field label="Panel-Kanal">
                        <ChannelPicker
                          guildId={guildId}
                          value={draft.channel_id || ""}
                          onChange={(v) => patch("channel_id", v)}
                        />
                      </Field>
                      <button
                        disabled={busy || dirty || !draft.channel_id || !draft.categories.length}
                        className={BUTTON}
                        onClick={() =>
                          run(async () => {
                            await api.postTicketPanel(guildId, draft.panel_id);
                            const next = await load();
                            const posted = next.panels.find((panel: any) => panel.panel_id === draft.panel_id);
                            if (posted) { setDraft(structuredClone(posted)); setBase(structuredClone(posted)); }
                            toast.success("Ticket-Panel gesendet.");
                          })
                        }
                      >
                        <Send className="h-4 w-4" />
                        Panel senden
                      </button>
                      <button className={BUTTON} onClick={() => safeNavigate(() => setDialog("category"))}><Plus size={16} />Kategorie erstellen</button>
                      {dirty && (
                        <p className="self-center text-xs text-amber-300">
                          Speichere deine Änderungen vor dem Senden.
                        </p>
                      )}
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className={styles.badge}>{category ? "Eigene Kategorie-Einstellungen" : "Vorgaben für dieses Panel"}</span>
                    <span className={styles.badge}>{dirty ? "Ungespeicherte Änderungen" : "Änderungen gespeichert"}</span>
                    {!category && <span className={styles.badge}>{draft.posted ? "Panel veröffentlicht" : "Panel noch nicht veröffentlicht"}</span>}
                    {category && <span className={styles.badge}>{preferences.active ? "Kategorie aktiv" : "Kategorie deaktiviert"}</span>}
                    {draft.posted && draft.channel_id && draft.message_id && <a className="text-xs text-[color:var(--user-text)] underline self-center" target="_blank" rel="noopener noreferrer"
                      href={`https://discord.com/channels/${guildId}/${draft.channel_id}/${draft.message_id}`}>In Discord öffnen</a>}
                  </div>
                  {!category && !draft.categories.length && <p className="mt-3 text-xs text-amber-300">Erstelle mindestens eine Kategorie, bevor du das Panel sendest.</p>}
                </section>
                <div className={styles.toolbar}>
                  <p>Alle Einstellungen an einem Ort. Öffne die Bereiche, die du brauchst.</p>
                  <button type="button" onClick={() => setExpanded(Object.fromEntries((category ? categoryTabs : tabs).map(([id]) => [id, true])))}>Alle öffnen</button>
                  <button type="button" onClick={() => setExpanded({})}>Alle schließen</button>
                </div>
                <Navigation items={category ? categoryTabs : tabs} onChange={jump} />
                <TicketSectionContext.Provider value={{ expanded, toggle: id => setExpanded(current => ({ ...current, [id]: !current[id] })) }}>
                  <fieldset disabled={busy} className={styles.groups}>
                    <TicketSettingsGroup id="general" title="Basis und Rechte" summary={category ? "Kategorie, Teamrollen und Berechtigungen" : "Zugriff, Ticketlimits und Teamrollen"}>
                      <Section columns
                        title={
                          category
                            ? "Kategorie-Einstellungen"
                            : "Allgemeine Ticket-Einstellungen"
                        }
                      >
                        {category && (
                          <>
                            <InlineToggle
                              label="Kategorie aktiv"
                              checked={preferences.active}
                              onCheckedChange={(v) => set("active", v)}
                            />
                            <Field label="Kategorie-Name">
                              <input
                                className={INPUT}
                                maxLength={80}
                                value={category.name}
                                onChange={(e) => patch("name", e.target.value)}
                              />
                            </Field>
                            <Field label="Symbol">
                              <Text
                                value={category.emoji}
                                onChange={(v: string) => patch("emoji", v)}
                                limit={128}
                              />
                            </Field>
                            <Field label="Discord-Kategorie">
                              <ChannelPicker
                                guildId={guildId}
                                value={category.discord_category_id || ""}
                                channelTypes={["category", "4"]}
                                onChange={(v) => patch("discord_category_id", v)}
                              />
                            </Field>
                            <Field label="Team-Rollen">
                              <MultiRolePicker
                                guildId={guildId}
                                value={category.staff_roles || []}
                                onChange={(v) => patch("staff_roles", v)}
                              />
                            </Field>
                            <Field label="Button-Farbe">
                              <TicketSelect
                                value={String(category.button_style || 2)}
                                onValueChange={(v) =>
                                  patch("button_style", Number(v))
                                }
                                options={[
                                  { value: "1", label: "Blau" },
                                  { value: "2", label: "Grau" },
                                  { value: "3", label: "Grün" },
                                  { value: "4", label: "Rot" },
                                ]}
                              />
                            </Field>
                            <Field label="Präfix">
                              <input
                                className={INPUT}
                                maxLength={20}
                                value={preferences.prefix}
                                onChange={(e) => set("prefix", e.target.value)}
                              />
                            </Field>
                            <Field label="Beschreibung">
                              <input
                                className={INPUT}
                                maxLength={100}
                                value={preferences.description}
                                onChange={(e) => set("description", e.target.value)}
                              />
                            </Field>
                            <Field
                              label="Auslastungsgrenze"
                              hint="0 deaktiviert die Auslastungsanzeige für diese Kategorie."
                            >
                              <input
                                type="number"
                                min={0}
                                max={1000}
                                className={INPUT}
                                value={preferences.capacity}
                                onChange={(e) =>
                                  set("capacity", Number(e.target.value))
                                }
                              />
                            </Field>
                            <Field label="Standard-Priorität">
                              <TicketSelect
                                value={preferences.priority}
                                onValueChange={(v) => set("priority", v)}
                                options={priorities}
                              />
                            </Field>
                            <InlineToggle
                              label="Tickets im Auftrag öffnen erlauben"
                              hint="Teammitglieder können mit /ticket create ein Ticket für andere Mitglieder eröffnen."
                              checked={preferences.allow_on_behalf}
                              onCheckedChange={(v) => set("allow_on_behalf", v)}
                            />
                            <InlineToggle
                              label="Chat nach Übernahme einschränken"
                              checked={preferences.restrict_claimed}
                              onCheckedChange={(v) => set("restrict_claimed", v)}
                            />
                          </>
                        )}
                        {!category && (
                          <>
                            <InlineToggle
                              label="Team beim Öffnen markieren"
                              checked={preferences.ping_team}
                              onCheckedChange={(v) => set("ping_team", v)}
                            />
                            <Field
                              label="Gleichzeitige Tickets pro Nutzer"
                              hint="0 bedeutet unbegrenzt."
                            >
                              <input
                                type="number"
                                min={0}
                                max={1000}
                                className={INPUT}
                                value={preferences.ticket_limit}
                                onChange={(e) =>
                                  set("ticket_limit", Number(e.target.value))
                                }
                              />
                            </Field>
                            <InlineToggle
                              label="Nur das Team darf Tickets schließen"
                              checked={preferences.staff_only_close}
                              onCheckedChange={(v) => set("staff_only_close", v)}
                            />
                            <InlineToggle
                              label="Weitere Personen hinzufügen erlauben"
                              checked={preferences.allow_participants}
                              onCheckedChange={(v) => set("allow_participants", v)}
                            />
                            <Field label="Aktion beim Verlassen des Servers">
                              <TicketSelect
                                value={preferences.on_leave}
                                onValueChange={(v) => set("on_leave", v)}
                                options={[
                                  { value: "none", label: "Nichts machen" },
                                  { value: "delete", label: "Ticket löschen" },
                                  {
                                    value: "notify",
                                    label: "Info-Nachricht senden",
                                  },
                                ]}
                              />
                            </Field>
                            <Field
                              label="Kanalname"
                              hint="{prefix}, {ticket_number}, {username}, {user_id}, {display_name}, {case_id}"
                            >
                              <input
                                className={INPUT}
                                maxLength={100}
                                value={preferences.name_format}
                                onChange={(e) => set("name_format", e.target.value)}
                              />
                            </Field>
                            <InlineToggle
                              label="Ticket-Auslastung im Panel anzeigen"
                              checked={preferences.show_capacity}
                              onCheckedChange={(v) => set("show_capacity", v)}
                            />
                            <Field label="Auswahl der Kategorien">
                              <TicketSelect
                                value={draft.panel_type || "button"}
                                onValueChange={(v) => patch("panel_type", v)}
                                options={[
                                  { value: "button", label: "Buttons" },
                                  { value: "dropdown", label: "Dropdown-Menü" },
                                ]}
                              />
                            </Field>
                            <Field label="Team-Rollen des Panels">
                              <MultiRolePicker
                                guildId={guildId}
                                value={draft.staff_roles || []}
                                onChange={(v) => patch("staff_roles", v)}
                              />
                            </Field>
                          </>
                        )}
                      </Section>
                    </TicketSettingsGroup>
                    {!category && (
                      <TicketSettingsGroup id="categories" title="Kategorien" summary={<><span>{draft.categories.length}</span><span>Kategorien mit eigenem Anliegen und Team</span></>}>
                        <Section
                          title="Ticket-Kategorien"
                          hint="Jede Kategorie kann eigene Rollen, Formulare und Automationen verwenden."
                        >
                          <div className={styles.categoryCards}>
                            {draft.categories.map((c: any) => <article key={c.category_id} className={styles.categoryCard}>
                              <header><button className="min-w-0 text-left font-semibold underline-offset-4 hover:underline" onClick={() => openCategory(c)}><span data-no-translate className="break-words">{c.name}</span></button>
                                <span className={styles.badge}>{(c.settings?.active ?? draft.settings?.active ?? true) ? "Aktiv" : "Deaktiviert"}</span></header>
                              <p><span>Offene Tickets</span>: {c.open_tickets || 0}</p>
                              <div className="flex flex-wrap gap-2">
                                <span className={styles.badge}>{c.discord_category_id ? "Discord-Kategorie gewählt" : "Discord-Kategorie fehlt"}</span>
                                <span className={styles.badge}>{(c.settings?.request_reported_user ?? preferences.request_reported_user) ? "Nutzerauswahl aktiv" : "Nutzerauswahl aus"}</span>
                                <span className={styles.badge}>{(c.staff_roles?.length || draft.staff_roles?.length || serverDraft.staff_roles?.length) ? "Team-Rollen gewählt" : "Team-Rollen prüfen"}</span>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button className={BUTTON} onClick={() => openCategory(c, "general")}><Settings2 size={14} />Bearbeiten</button>
                                <button className={BUTTON} onClick={() => openCategory(c, "reported-user")}><UserRoundSearch size={14} />Nutzerauswahl</button>
                              </div>
                            </article>)}
                          </div>
                          {!draft.categories.length && <p className="text-sm text-slate-400">Noch keine Kategorie. Erstelle zum Beispiel Support, Bewerbung oder Teambeschwerde.</p>}
                          <button
                            className={BUTTON}
                            onClick={() => safeNavigate(() => setDialog("category"))}
                          >
                            <Plus className="h-4 w-4" />
                            Kategorie erstellen
                          </button>
                        </Section>
                      </TicketSettingsGroup>
                    )}
                    <TicketSettingsGroup id="reported-user" title="Nutzerauswahl" summary={preferences.request_reported_user ? "Aktiv: Mitglied vor dem Öffnen auswählen" : "Aus: keine Personenauswahl vor dem Öffnen"}>
                      <Section
                        title="Nutzerauswahl für Beschwerden"
                        hint={category
                          ? "Lege fest, ob beim Öffnen dieser Kategorie zuerst die gemeldete Person ausgewählt werden muss."
                          : "Die Vorgabe gilt für alle Kategorien dieses Panels, die keine eigene Einstellung haben. Einzelne Beschwerde-Kategorien kannst du unten gezielt einstellen."}
                      >
                        {category ? (
                          <Field label="Nutzerauswahl vor dem Öffnen">
                            <TicketSelect
                              disabled={busy}
                              value={typeof category.settings?.request_reported_user === "boolean"
                                ? category.settings.request_reported_user ? "enabled" : "disabled"
                                : "inherit"}
                              onValueChange={(value) => set("request_reported_user", value === "inherit" ? undefined : value === "enabled")}
                              options={[
                                { value: "inherit", label: "Vom Panel übernehmen" },
                                { value: "enabled", label: "Für diese Kategorie einschalten" },
                                { value: "disabled", label: "Für diese Kategorie ausschalten" },
                              ]}
                            />
                          </Field>
                        ) : (
                          <InlineToggle
                            label="Gemeldeten Nutzer vor dem Öffnen auswählen"
                            hint="Für alle Kategorien ohne eigene Einstellung aktivieren."
                            checked={preferences.request_reported_user}
                            onCheckedChange={(value) => set("request_reported_user", value)}
                          />
                        )}
                        <p role="status" className="text-sm text-slate-200">
                          {preferences.request_reported_user
                            ? "Aktiv: Beim Öffnen muss zuerst ein Servermitglied ausgewählt werden."
                            : "Aus: Tickets werden ohne Auswahl einer gemeldeten Person geöffnet."}
                        </p>
                        <p className="text-sm leading-relaxed text-slate-400">
                          Vor dem Öffnen wird ein Servermitglied ausgewählt. Die Auswahl vergibt keinen zusätzlichen Zugriff und pingt die Person nicht an. Das Team sieht sie im Ticket. Discord-Administratoren behalten trotzdem Zugriff.
                        </p>
                        <details className="rounded-xl border border-white/[.07] cloudtix-workspace-field bg-[#1a1a1a] p-4">
                          <summary className="cursor-pointer text-sm font-medium text-slate-200">So läuft ein Beschwerde-Ticket ab</summary>
                          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-400">
                            <li>Die Person öffnet die Ticket-Kategorie in Discord.</li>
                            <li>Sie wählt das Mitglied aus, das sie melden möchte.</li>
                            <li>Danach folgt das Eröffnungsformular, sofern Fragen eingerichtet sind.</li>
                            <li>Das Team sieht die gemeldete Person in der Eröffnungsnachricht.</li>
                          </ol>
                        </details>
                        <p className="text-xs text-slate-400">Änderungen speichern. Die Nutzerauswahl funktioniert auch ohne Premium und wirkt auf neu geöffnete Tickets.</p>
                      </Section>
                    </TicketSettingsGroup>
                    <TicketSettingsGroup id="messages" title="Nachrichten und Bilder" summary={"Panel, Eröffnungsnachricht und direkte Vorschau"}>
                      {!category && (
                        <Section title="Panel-Nachricht">
                          {draft.settings?.layout && <MessageDesignNotice blocks={draft.settings.layout.blocks?.length || 0} disabled={busy} onRemove={() => set("layout", undefined)} />}
                          <Field label="Titel">
                            <Text
                              value={draft.embed_title}
                              onChange={(v: string) => patch("embed_title", v)}
                              limit={256}
                            />
                          </Field>
                          <Field label="Beschreibung">
                            <Text
                              value={draft.embed_description}
                              onChange={(v: string) =>
                                patch("embed_description", v)
                              }
                              limit={3000}
                            />
                          </Field>
                          <Field label="Farbe"><MessageColorPicker label="Farbe" format="number" value={draft.embed_color ?? 0x5865f2} onChange={color => patch("embed_color", color)} /></Field>
                          {[
                            ["embed_image_url", "Großes Bild"],
                            ["embed_thumbnail_url", "Kleines Bild"],
                          ].map(([key, label]) => (
                            <Field key={key} label={label}>
                              <input
                                className={INPUT}
                                placeholder="https://…"
                                value={draft[key] || ""}
                                onChange={(e) => patch(key, e.target.value)}
                              />
                            </Field>
                          ))}
                        </Section>
                      )}
                      <Section
                        title="Eröffnungsnachricht"
                        hint={
                          category
                            ? "Leere Texte übernehmen die Eröffnungsnachricht des Panels."
                            : "Mit {user}, {category}, {ticket_number}, {server} und {channel}."
                        }
                      >
                        <fieldset
                          disabled={!data.premium_configurable}
                          className="space-y-5"
                        >
                          <BusyContext.Provider
                            value={busy || !data.premium_configurable}
                          >
                            <Field label="Titel">
                              <Text
                                value={(category || draft).ticket_welcome_title}
                                onChange={(v: string) =>
                                  patch("ticket_welcome_title", v)
                                }
                                limit={256}
                              />
                            </Field>
                            <Field label="Nachricht">
                              <Text
                                value={(category || draft).ticket_welcome_message}
                                onChange={(v: string) =>
                                  patch("ticket_welcome_message", v)
                                }
                                limit={3000}
                              />
                            </Field>
                            {!category && (
                              <>
                                <Field label="Bestätigung nach Erstellung">
                                  <Text
                                    value={draft.ticket_created_message}
                                    onChange={(v: string) =>
                                      patch("ticket_created_message", v)
                                    }
                                    limit={1900}
                                  />
                                </Field>
                                <Field label="Platzhalter im Dropdown">
                                  <input
                                    className={INPUT}
                                    maxLength={150}
                                    value={draft.select_placeholder || ""}
                                    onChange={(e) =>
                                      patch("select_placeholder", e.target.value)
                                    }
                                  />
                                </Field>
                              </>
                            )}
                          </BusyContext.Provider>
                        </fieldset>
                        {!data.premium_configurable && (
                          <p className="text-xs text-amber-300">
                            Eigene Eröffnungstexte erfordern Premium.
                          </p>
                        )}
                        {[
                          ["welcome_image_url", "Bild der Eröffnungsnachricht"],
                          [
                            "welcome_thumbnail_url",
                            "Kleines Bild der Eröffnungsnachricht",
                          ],
                        ].map(([key, label]) => (
                          <Field key={key} label={label}>
                            <input
                              className={INPUT}
                              value={preferences[key]}
                              placeholder="https://…"
                              onChange={(e) => set(key, e.target.value)}
                            />
                          </Field>
                        ))}
                      </Section>
                      {!category && (
                        <Section
                          title="Eröffnungsformular"
                          hint="Diese Fragen gelten für alle Kategorien ohne eigenes Formular."
                        >
                          <fieldset disabled={!data.premium_configurable}>
                            <FormEditor
                              value={draft.ticket_questions || []}
                              onChange={(v: any) => patch("ticket_questions", v)}
                            />
                          </fieldset>
                        </Section>
                      )}
                      <Section title="Vorschau">
                        <div
                          data-no-translate
                          className="space-y-3 rounded-xl border-l-4 border-[var(--user-control-line)] cloudtix-workspace-field bg-[#1a1a1a] p-4"
                        >
                          {previewTitle?.trim() && (
                            <h4 className="font-semibold text-white"><DiscordEmojiText text={previewTitle} /></h4>
                          )}
                          <p className="whitespace-pre-wrap break-words text-sm text-slate-300">
                            <DiscordEmojiText text={preview?.nachricht ||
                              (category || draft).ticket_welcome_message ||
                              draft.ticket_welcome_message} />
                          </p>
                          {preferences.welcome_image_url && (
                            <img
                              alt="Vorschau"
                              src={preferences.welcome_image_url}
                              className="max-h-44 rounded-lg object-contain"
                            />
                          )}
                        </div>
                      </Section>
                    </TicketSettingsGroup>
                    {!category && (
                      <TicketSettingsGroup id="hours" title="Öffnungszeiten" summary={preferences.opening_hours.length ? "Feste Supportzeiten eingerichtet" : "Keine festen Supportzeiten"}>
                        <Section
                          title="Öffnungszeiten"
                          hint="Tickets bleiben jederzeit verfügbar. Außerhalb dieser Zeiten erscheint ein Hinweis und Team-Erinnerungen pausieren."
                        >
                          <Field label="Zeitzone">
                            <TicketSelect
                              value={preferences.timezone}
                              onValueChange={(v) => set("timezone", v)}
                              options={[
                                "Europe/Berlin",
                                "Europe/London",
                                "America/New_York",
                                "UTC",
                              ].map((v) => ({ value: v, label: v }))}
                            />
                          </Field>
                          {preferences.opening_hours.map((h: any, i: number) => (
                            <div
                              key={i}
                              className="grid grid-cols-[1fr_auto] gap-3"
                            >
                              <div className="grid gap-3 sm:grid-cols-3">
                                <TicketSelect
                                  aria-label={tr("Wochentag")}
                                  value={String(h.day)}
                                  onValueChange={(v) =>
                                    set(
                                      "opening_hours",
                                      preferences.opening_hours.map(
                                        (x: any, n: number) =>
                                          n === i ? { ...x, day: Number(v) } : x,
                                      ),
                                    )
                                  }
                                  options={weekdays.map((label, value) => ({
                                    value: String(value),
                                    label,
                                  }))}
                                />
                                <DateTimePicker
                                  kind="time"
                                  label={tr("Beginn")}
                                  className={INPUT}
                                  value={h.start}
                                  onChange={time => set("opening_hours", preferences.opening_hours.map(
                                    (slot: any, index: number) => index === i ? { ...slot, start: time } : slot,
                                  ))}
                                />
                                <DateTimePicker
                                  kind="time"
                                  label={tr("Ende")}
                                  className={INPUT}
                                  value={h.end}
                                  onChange={time => set("opening_hours", preferences.opening_hours.map(
                                    (slot: any, index: number) => index === i ? { ...slot, end: time } : slot,
                                  ))}
                                />
                              </div>
                              <button
                                aria-label="Öffnungszeit löschen"
                                className={BUTTON}
                                onClick={() =>
                                  set(
                                    "opening_hours",
                                    preferences.opening_hours.filter(
                                      (_: any, n: number) => n !== i,
                                    ),
                                  )
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                          <button
                            className={BUTTON}
                            onClick={() =>
                              set("opening_hours", [
                                ...preferences.opening_hours,
                                { day: 0, start: "09:00", end: "17:00" },
                              ])
                            }
                          >
                            <Clock className="h-4 w-4" />
                            Zeit hinzufügen
                          </button>
                        </Section>
                      </TicketSettingsGroup>
                    )}
                    {category && (["opening", "closing", "rating"] as const).map(formKind => (
                      <TicketSettingsGroup key={formKind} id={formKind}
                        title={formKind === "opening" ? "Eröffnungsformular" : formKind === "closing" ? "Schließformular" : "Bewertungsformular"}
                        summary={formKind === "opening" && category.settings?.opening_questions == null ? "Vom Panel übernehmen" : <><span>{(preferences[formKind + "_questions"] || []).length}</span><span>Fragen eingerichtet</span></>}>
                        <Section title="Formular bearbeiten">
                          {formKind === "opening" && <InlineToggle disabled={!data.premium_configurable}
                            label="Eigenes Eröffnungsformular verwenden" checked={category.settings?.opening_questions != null}
                            onCheckedChange={value => set("opening_questions", value ? [] : undefined)} />}
                          {formKind === "opening" && !data.premium_configurable && <p className="text-xs text-amber-300">Eigene Eröffnungsformulare erfordern Premium.</p>}
                          {(formKind !== "opening" || category.settings?.opening_questions != null) && <fieldset disabled={formKind === "opening" && !data.premium_configurable}>
                            <BusyContext.Provider value={busy || (formKind === "opening" && !data.premium_configurable)}>
                              <FormEditor showPublic={formKind === "rating"} maxFields={formKind === "rating" ? 4 : 5}
                                value={preferences[formKind + "_questions"]} onChange={(value: any) => set(formKind + "_questions", value)} />
                            </BusyContext.Provider>
                          </fieldset>}
                        </Section>
                      </TicketSettingsGroup>
                    ))}
                    {!category && (
                      <TicketSettingsGroup id="snippets" title="Textbausteine" summary={<><span>{preferences.snippets.length}</span><span>gespeicherte Antworten</span></>}>
                        <Section
                          title="Textbausteine"
                          hint="Das Team kann diese Antworten direkt über das Ticket-Menü senden."
                        >
                          {preferences.snippets.map((s: any, i: number) => (
                            <div
                              key={i}
                              className="space-y-3 rounded-xl border border-white/10 p-4"
                            >
                              <Field label="Name">
                                <input
                                  className={INPUT}
                                  maxLength={80}
                                  value={s.name}
                                  onChange={(e) =>
                                    set(
                                      "snippets",
                                      preferences.snippets.map((x: any, n: number) =>
                                        n === i ? { ...x, name: e.target.value } : x,
                                      ),
                                    )
                                  }
                                />
                              </Field>
                              <Text
                                value={s.text}
                                limit={2000}
                                onChange={(text: string) =>
                                  set(
                                    "snippets",
                                    preferences.snippets.map((x: any, n: number) =>
                                      n === i ? { ...x, text } : x,
                                    ),
                                  )
                                }
                              />
                              <button
                                className={BUTTON}
                                onClick={() =>
                                  set(
                                    "snippets",
                                    preferences.snippets.filter(
                                      (_: any, n: number) => n !== i,
                                    ),
                                  )
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                                Entfernen
                              </button>
                            </div>
                          ))}
                          <button
                            disabled={preferences.snippets.length >= 25}
                            className={BUTTON}
                            onClick={() =>
                              set("snippets", [
                                ...preferences.snippets,
                                { name: "", text: "" },
                              ])
                            }
                          >
                            <Plus className="h-4 w-4" />
                            Textbaustein hinzufügen
                          </button>
                        </Section>
                      </TicketSettingsGroup>
                    )}
                    {!category && (
                      <TicketSettingsGroup id="rating" title="Bewertungen" summary={preferences.rating_enabled ? "Bewertungen nach dem Schließen aktiv" : "Bewertungen ausgeschaltet"}>
                        <Section
                          title="Ticket-Bewertungen"
                          hint="Nach dem Schließen erhält der Ersteller eine DM mit 1–5 Sternen. Eingestellte Bewertungsfragen erscheinen nach der Sterneauswahl; anschließend zeigt dieselbe DM die Bewertung und Antworten."
                        >
                          <InlineToggle
                            label="Bewertungen aktivieren"
                            checked={preferences.rating_enabled}
                            onCheckedChange={(v) => set("rating_enabled", v)}
                          />
                          {preferences.rating_enabled && (
                            <>
                              <Field label="Bewertungskanal">
                                <ChannelPicker
                                  guildId={guildId}
                                  value={preferences.rating_channel_id}
                                  onChange={(v) => set("rating_channel_id", v || "")}
                                />
                              </Field>
                              <Field label="Öffentlicher Bewertungskanal">
                                <ChannelPicker
                                  guildId={guildId}
                                  value={preferences.rating_public_channel_id}
                                  onChange={(v) =>
                                    set("rating_public_channel_id", v || "")
                                  }
                                />
                              </Field>
                              <div className="space-y-3">
                                <p className="text-sm text-slate-300">
                                  Öffentlich angezeigte Werte
                                </p>
                                {[
                                  ["supporter", "Supporter"],
                                  ["creator", "Ersteller"],
                                  ["case", "Case-ID"],
                                  ["category", "Kategorie"],
                                  ["panel", "Panel"],
                                  ["duration", "Bearbeitungszeit"],
                                ].map(([key, label]) => (
                                  <InlineToggle
                                    key={key}
                                    label={label}
                                    checked={preferences.rating_values.includes(key)}
                                    onCheckedChange={(v) =>
                                      set(
                                        "rating_values",
                                        v
                                          ? [...preferences.rating_values, key]
                                          : preferences.rating_values.filter(
                                            (x: string) => x !== key,
                                          ),
                                      )
                                    }
                                  />
                                ))}
                              </div>
                            </>
                          )}
                        </Section>
                      </TicketSettingsGroup>
                    )}
                    <TicketSettingsGroup id="automation" title="Automationen" summary={"Erinnerungen, automatische Übernahme und Schließung"}>
                      <Automations
                        settings={preferences}
                        set={set}
                        category={!!category}
                        overrides={category?.settings || {}}
                      />
                    </TicketSettingsGroup>
                    {!category && (
                      <TicketSettingsGroup id="claim" title="Übernahme" summary={preferences.restrict_claimed ? "Chat auf das zuständige Team beschränkt" : "Zuständigkeit und Zielkategorie einstellen"}>
                        <Section
                          title="Ticket-Übernahme"
                          hint="Übernommene Tickets können in eine eigene Discord-Kategorie verschoben werden."
                        >
                          <Field label="Kategorie für übernommene Tickets">
                            <ChannelPicker
                              guildId={guildId}
                              value={preferences.claim_category_id}
                              channelTypes={["category", "4"]}
                              onChange={(v) => set("claim_category_id", v || "")}
                            />
                          </Field>
                          <InlineToggle
                            label="Chat nach Übernahme einschränken"
                            checked={preferences.restrict_claimed}
                            onCheckedChange={(v) => set("restrict_claimed", v)}
                          />
                        </Section>
                      </TicketSettingsGroup>
                    )}
                    {!category && (
                      <TicketSettingsGroup id="logs" title="Protokolle und Archiv" summary={serverDraft.always_transcript ? "Transkripte werden immer erstellt" : "Protokollkanal, Archiv und serverweite Teamrollen"}>
                        <Section title="Protokolle und Archiv">
                          <Field label="Protokollkanal">
                            <ChannelPicker
                              guildId={guildId}
                              value={serverDraft.logging_channel || ""}
                              onChange={(v) =>
                                setServerDraft({ ...serverDraft, logging_channel: v })
                              }
                            />
                          </Field>
                          <Field label="Archiv-Kategorie">
                            <ChannelPicker
                              guildId={guildId}
                              value={serverDraft.closed_category || ""}
                              channelTypes={["category", "4"]}
                              onChange={(v) =>
                                setServerDraft({ ...serverDraft, closed_category: v })
                              }
                            />
                          </Field>
                          <Field label="Serverweite Team-Rollen">
                            <MultiRolePicker
                              guildId={guildId}
                              value={serverDraft.staff_roles || []}
                              onChange={(v) =>
                                setServerDraft({ ...serverDraft, staff_roles: v })
                              }
                            />
                          </Field>
                          <InlineToggle
                            label="Transkript immer erstellen"
                            checked={!!serverDraft.always_transcript}
                            onCheckedChange={(v) =>
                              setServerDraft({ ...serverDraft, always_transcript: v })
                            }
                          />
                        </Section>

                      </TicketSettingsGroup>
                    )}
                    {!category && (
                      <TicketSettingsGroup id="notifications" title="Benachrichtigungen" summary={en ? "Send reminders to members and staff. Changes save automatically." : "Direktnachrichten an Nutzer und Team. Änderungen werden sofort gespeichert."}>
                        <TicketNotifyPanel key={guildId} guildId={guildId} />
                      </TicketSettingsGroup>
                    )}
                  </fieldset>
                </TicketSectionContext.Provider>
                <StickySaveBar
                  feedback={saveFeedback}
                  id="ticket-workspace-save"
                  count={dirty ? 1 : 0}
                  busy={busy}
                  shake={guard.shake}
                  onSave={save}
                  onDiscard={() => {
                    setDraft(structuredClone(base));
                    setCategory(structuredClone(categoryBase));
                    setServerDraft(data.server);
                  }}
                />
              </>
            )}
          </div>
        </div>
      </fieldset>
    </BusyContext.Provider>
  );
}

"use client";

import { MessageColorPicker } from "./design-color-picker";
import { DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { WebsiteSelect } from "@/components/ui/website-select";

import React, { useEffect, useMemo, useState } from "react";
import { Brush, Check, Command, Loader2, Lock, Music, RotateCcw, Save, Search, Shield, Terminal } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Switch } from "@/components/ui/switch";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";

interface SettingEntry {
  key: string;
  label: string;
  group: string;
  description: string;
  effect: string;
  kind: "bool" | "number" | "text" | "choice";
  default: any;
  value: any;
  choices: string[];
  min: number;
  max: number;
}

const GROUP_ICONS: Record<string, any> = {
  Commands: Terminal,
  Moderation: Shield,
  Appearance: Brush,
  Music: Music,
  "Privacy & Safety": Lock,
};

// Settings that hold a Discord snowflake get a channel or role picker.
const CHANNEL_FIELDS = new Set(["mod_log_channel"]);
const ROLE_FIELDS = new Set(["dj_role"]);

export function GuildSettingsForm({
  guildId,
  prefix: initialPrefix,
  channels,
  roles,
}: {
  guildId: string;
  prefix: string;
  channels: Array<{ id: string; name: string }>;
  roles: Array<{ id: string; name: string }>;
}) {
  const [settings, setSettings] = useState<SettingEntry[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [prefix, setPrefix] = useState(initialPrefix);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [activeGroup, setActiveGroup] = useState("all");

  const load = async () => {
    try {
      const data = await api.getGuildBehaviour(guildId);
      setSettings(data.settings || []);
      setGroups(data.groups || []);
      setDraft(
        Object.fromEntries((data.settings || []).map((s: SettingEntry) => [s.key, s.value]))
      );
    } catch (err: any) {
      toast.error(err?.message || "Could not load the settings.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  const dirty = useMemo(
    () =>
      prefix !== initialPrefix ||
      settings.some((s) => String(draft[s.key] ?? "") !== String(s.value ?? "")),
    [draft, settings, prefix, initialPrefix]
  );

  const save = async () => {
    setSaving(true);
    try {
      const jobs: Promise<any>[] = [api.updateGuildBehaviour(guildId, draft)];
      if (prefix !== initialPrefix) {
        if (!prefix.trim() || prefix.length > 10) {
          toast.error("The prefix must be 1-10 characters.");
          setSaving(false);
          return;
        }
        jobs.push(api.updatePrefix(guildId, prefix.trim()));
      }
      await Promise.all(jobs);
      toast.success("Settings saved.");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const resetGroup = (group: string) => {
    const next = { ...draft };
    settings.filter((s) => s.group === group).forEach((s) => (next[s.key] = s.default));
    setDraft(next);
    toast.info(`${group} reset to defaults — remember to save.`);
  };

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return settings.filter((s) => {
      if (activeGroup !== "all" && s.group !== activeGroup) return false;
      if (!needle) return true;
      return (
        s.label.toLowerCase().includes(needle) ||
        s.description.toLowerCase().includes(needle) ||
        s.key.includes(needle)
      );
    });
  }, [settings, query, activeGroup]);

  // Counts what is not saved yet, which is what the save bar has to report.
  const unsavedCount =
    settings.filter((s) => String(draft[s.key] ?? "") !== String(s.value ?? ""))
      .length + (prefix !== initialPrefix ? 1 : 0);

  // Refuses to leave the tab while something is unsaved. Must sit above
  // the loading early-return -- a hook cannot be conditional.
  const guard = useSaveGuard(unsavedCount, "settings-save-bar");

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="h-8 w-8 text-primary animate-spin opacity-40" />
      </div>
    );
  }

  const renderField = (setting: SettingEntry) => {
    const value = draft[setting.key];
    const update = (v: any) => setDraft({ ...draft, [setting.key]: v });

    if (setting.kind === "bool") {
      return <Switch aria-label={setting.label} checked={Boolean(value)} onCheckedChange={update} />;
    }

    if (setting.kind === "choice") {
      return (
        <WebsiteSelect
          aria-label={setting.label}
          value={String(value ?? setting.default)}
          onChange={(e) => update(e.target.value)}
          className="ct-settings-select"
        >
          {setting.choices.map((choice) => (
            <option key={choice} value={choice}>
              {choice === "none" ? "Nothing" : choice}
            </option>
          ))}
        </WebsiteSelect>
      );
    }

    if (setting.kind === "number") {
      return (
        <input
          type="number"
          min={setting.min}
          max={setting.max || undefined}
          value={String(value ?? setting.default)}
          onChange={(e) => update(Number(e.target.value))}
          aria-label={setting.label}
          className="ct-settings-short"
        />
      );
    }

    if (CHANNEL_FIELDS.has(setting.key)) {
      return (
        <WebsiteSelect
          aria-label={setting.label}
          value={String(value ?? "")}
          onChange={(e) => update(e.target.value)}
          className="ct-settings-select"
        >
          <option value="">Disabled</option>
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              #{c.name}
            </option>
          ))}
        </WebsiteSelect>
      );
    }

    if (ROLE_FIELDS.has(setting.key)) {
      return (
        <WebsiteSelect
          aria-label={setting.label}
          value={String(value ?? "")}
          onChange={(e) => update(e.target.value)}
          className="ct-settings-select"
        >
          <option value="">Everyone</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </WebsiteSelect>
      );
    }

    if (setting.key === "embed_color") {
      return <MessageColorPicker label="Embed-Farbe" value={value} format="bare" onChange={update} />;
    }

    return (
      <input
        value={String(value ?? "")}
        onChange={(e) => update(e.target.value)}
        placeholder={setting.key === "disabled_commands" ? "ban, kick, play" : "Empty"}
        aria-label={setting.label}
        className="ct-settings-text"
      />
    );
  };

  const needle = query.trim().toLowerCase();
  const prefixGroup = groups.includes("Commands") ? "Commands" : groups[0];
  const showPrefix = (activeGroup === "all" || activeGroup === prefixGroup) &&
    (!needle || ["prefix", "präfix", "command"].some((word) => word.includes(needle)));
  const sections = (activeGroup === "all" ? groups : [activeGroup])
    .map((group) => ({ group, items: visible.filter((s) => s.group === group), prefix: group === prefixGroup && showPrefix }))
    .filter((section) => section.items.length || section.prefix);
  // Die Karten füllen zwei Spalten, jeweils die kürzere zuerst.
  const columns: (typeof sections)[] = [[], []];
  const heights = [0, 0];
  sections.forEach((section) => {
    const column = heights[1] < heights[0] ? 1 : 0;
    columns[column].push(section);
    heights[column] += section.items.length + Number(section.prefix) + 1;
  });

  return (
    <div className="ct-settings">
      <DashboardPrimaryAction><button onClick={save} disabled={saving || !dirty}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : dirty ? <Save className="h-4 w-4" /> : <Check className="h-4 w-4" />}
        {saving ? "Saving..." : dirty ? "Save changes" : "Saved"}
      </button></DashboardPrimaryAction>

      <div className="ct-settings-bar">
        <nav className="cloudtix-settings-tabs" aria-label="Settings">
          {["all", ...groups].map((group) => (
            <button key={group} type="button" aria-pressed={activeGroup === group} onClick={() => setActiveGroup(group)}>
              {group === "all" ? "All" : group}
            </button>
          ))}
        </nav>
        <label className="ct-settings-search">
          <Search size={17} aria-hidden="true" />
          <input aria-label="Search settings..." value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search settings..." />
        </label>
      </div>

      <div className="ct-settings-columns" data-single={sections.length === 1 || undefined}>
        {columns.map((column, index) => column.length > 0 && <div key={index}>
          {column.map(({ group, items, prefix: withPrefix }) => {
            const Icon = GROUP_ICONS[group] || Command;
            return (
              <section key={group} className="ct-settings-card" data-group={group}>
                <header>
                  <Icon size={19} aria-hidden="true" />
                  <h2>{group}</h2>
                  <button type="button" onClick={() => resetGroup(group)}><RotateCcw size={14} aria-hidden="true" />Defaults</button>
                </header>
                {withPrefix && <div className="ct-settings-row">
                  <div><b>Command prefix</b><p>e.g. <code>{prefix || ">"}help</code></p></div>
                  <input aria-label="Präfix" value={prefix} onChange={(e) => setPrefix(e.target.value)} maxLength={10} className="ct-settings-short" />
                </div>}
                {items.map((setting) => (
                  <div key={setting.key} className="ct-settings-row" title={setting.kind === "bool" ? setting.effect : undefined}>
                    <div>
                      <b>{setting.label}</b>
                      <p>{setting.description}</p>
                      {setting.kind !== "bool" && !CHANNEL_FIELDS.has(setting.key) && !ROLE_FIELDS.has(setting.key) && setting.effect && <p>{setting.effect}</p>}
                    </div>
                    <div className="ct-settings-control" data-kind={setting.kind}>{renderField(setting)}</div>
                  </div>
                ))}
              </section>
            );
          })}
        </div>)}
      </div>

      {sections.length === 0 && (
        <p className="ct-settings-empty">No settings match your search.</p>
      )}

      {/* The header save button scrolls out of sight on a long list, so an
          unsaved change would be easy to lose. This bar follows along and
          only appears when there is actually something to save. */}
      <StickySaveBar
        id="settings-save-bar"
        count={unsavedCount}
        busy={saving}
        shake={guard.shake}
        onDiscard={() => {
          setDraft(Object.fromEntries(settings.map((s) => [s.key, s.value])));
          setPrefix(initialPrefix);
        }}
        onSave={save}
      />
    </div>
  );
}

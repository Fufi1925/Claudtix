"use client";

/** Funktionen: Kategorien links, Schalter rechts. Jede Änderung gilt sofort. */

import React, { useCallback, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Empty, Loaded, Notice, Row, Rows, SearchField, Section, Split, Stack, Status, Toggle, Toolbar, useAction, useResource } from "./admin-ui";

export interface FeatureFlagDetail {
  key: string;
  label: string;
  category: string;
  description: string;
  effect: string;
  requires: string[];
  default: boolean;
  enabled: boolean;
  /** false when a dependency is switched off */
  active: boolean;
  rollout_percent: number;
}

export function FeatureFlagsPanel({ canEdit = false }: { canEdit?: boolean }) {
  const load = useCallback(() => api.getAdminFeaturesDetail() as Promise<{ features: FeatureFlagDetail[]; categories: string[] }>, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  // Wert des Reglers, solange die Antwort des Bots aussteht.
  const [rolloutDraft, setRolloutDraft] = useState<Record<string, number>>({});
  const features = useMemo(() => resource.data?.features || [], [resource.data]);
  const labels = useMemo(() => new Map(features.map((flag) => [flag.key, flag.label])), [features]);
  const needle = query.trim().toLowerCase();
  const visible = features.filter((flag) => (needle || !category || flag.category === category)
    && (!needle || `${flag.label} ${flag.key} ${flag.description} ${flag.effect}`.toLowerCase().includes(needle)));
  const rollouts = features.find((flag) => flag.key === "feature_flag_rollouts")?.active ?? false;

  const toggle = async (flag: FeatureFlagDetail, value: boolean) => {
    await run(flag.key, () => api.updateAdminFeatures({ [flag.key]: value }), `${flag.label}: ${value ? "eingeschaltet" : "ausgeschaltet"}`);
    await resource.reload();
  };
  const setRollout = async (flag: FeatureFlagDetail, percent: number) => {
    if (percent !== flag.rollout_percent) {
      await run(flag.key, () => api.updateFeatureRollout(flag.key, percent), `${flag.label}: für ${percent} % der Server`);
      await resource.reload();
    }
    setRolloutDraft((old) => { const next = { ...old }; delete next[flag.key]; return next; });
  };

  return <>
    <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
    <Loaded resource={resource} rows={8}>{(data) => <Split ratio="aside">
      <nav className="adm-index adm-sticky" aria-label="Kategorien">
        {["", ...(data.categories || [])].map((name) => {
          const list = features.filter((flag) => !name || flag.category === name);
          return <button key={name || "all"} type="button" aria-current={!needle && category === name || undefined} onClick={() => { setCategory(name); setQuery(""); }}>
            <span>{name || "Alle Funktionen"}</span><small>{list.filter((flag) => flag.active).length}/{list.length}</small>
          </button>;
        })}
      </nav>
      <Stack>
        <Toolbar><SearchField value={query} onChange={setQuery} placeholder="Funktion suchen" /></Toolbar>
        {!canEdit && <Notice title="Nur ansehen">Zum Ändern fehlt deiner Rolle die Berechtigung.</Notice>}
        <Section flush>
          {!visible.length ? <Empty title="Keine Funktion gefunden" /> : <Rows label="Funktionen">{visible.map((flag) => {
            const blocked = flag.enabled && !flag.active;
            return (
              <Row key={flag.key} title={flag.label} meta={flag.description} trailing={<>
                {blocked ? <Status tone="warn">Blockiert</Status> : flag.default !== flag.enabled ? <Status tone="info">Geändert</Status> : null}
                <Toggle label={flag.label} checked={flag.enabled} busy={busy === flag.key} disabled={!canEdit || Boolean(busy)} onChange={(value) => void toggle(flag, value)} />
              </>}>
                {blocked && <Notice tone="warn">Wirkt erst, wenn auch {flag.requires.map((key) => `„${labels.get(key) || key}“`).join(" und ")} eingeschaltet ist.</Notice>}
                {rollouts && flag.active && <div className="adm-range">
                  <span className="adm-small adm-muted" id={`${flag.key}-rollout`}>Anteil der Server</span>
                  <input type="range" min={0} max={100} step={10} aria-labelledby={`${flag.key}-rollout`}
                    value={rolloutDraft[flag.key] ?? flag.rollout_percent} disabled={!canEdit || Boolean(busy)}
                    onChange={(event) => { const value = Number(event.target.value); setRolloutDraft((old) => ({ ...old, [flag.key]: value })); }}
                    onPointerUp={(event) => void setRollout(flag, Number(event.currentTarget.value))}
                    onKeyUp={(event) => void setRollout(flag, Number(event.currentTarget.value))} />
                  <output>{rolloutDraft[flag.key] ?? flag.rollout_percent} %</output>
                </div>}
                <details><summary>Wirkung und Schlüssel</summary>
                  <p>{flag.effect}</p>
                  {flag.requires.length > 0 && <p className="adm-small adm-muted">Benötigt: {flag.requires.map((key) => labels.get(key) || key).join(", ")}</p>}
                  <p className="adm-code adm-muted" data-no-translate>{flag.key}</p>
                </details>
              </Row>
            );
          })}</Rows>}
        </Section>
      </Stack>
    </Split>}</Loaded>
  </>;
}

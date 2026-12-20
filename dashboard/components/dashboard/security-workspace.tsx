"use client";

import React from "react";
import { AlertTriangle, RefreshCw, type LucideIcon } from "lucide-react";

export function SecurityCard({
  icon: Icon,
  title,
  subtitle,
  children,
  onReload,
  reloadDisabled,
  tone,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onReload?: () => void;
  reloadDisabled?: boolean;
  tone?: string;
}) {
  const titleId = React.useId();
  const refreshId = React.useId();
  return (
    <section
      className={`cloudtix-settings-card cloudtix-security-card ${tone === "danger" ? "is-danger" : ""}`}
    >
      <div className="cloudtix-security-card-heading">
        <div className="cloudtix-settings-card-title">
          <span>
            <Icon size={19} />
          </span>
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </div>
        {onReload && (
          <button
            type="button"
            onClick={onReload}
            disabled={reloadDisabled}
            title="Aktualisieren"
            id={refreshId}
            aria-label="Aktualisieren"
            aria-labelledby={refreshId + " " + titleId}
            className="cloudtix-settings-icon-button"
          >
            <RefreshCw size={16} />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

export { DashboardSectionTabs as SecurityTabs } from "./dashboard-section-tabs";

export function SecurityMetrics({
  items,
}: {
  items: {
    label: string;
    value: React.ReactNode;
    icon: LucideIcon;
    note: string;
  }[];
}) {
  return (
    <div className="cloudtix-settings-metrics cloudtix-security-metrics">
      {items.map(({ label, value, icon: Icon, note }) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
          <small>{note}</small>
          <Icon size={20} />
        </div>
      ))}
    </div>
  );
}

export function SecurityWarnings({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="cloudtix-settings-warning">
      <AlertTriangle size={18} />
      <div>
        <strong>Konfiguration prüfen</strong>
        {items.map((item, i) => (
          <p key={i}>{item}</p>
        ))}
      </div>
    </div>
  );
}

export function SecurityField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="cloudtix-security-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

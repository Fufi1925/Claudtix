"use client";

/**
 * Boost-Prämien von Hand prüfen. Discord meldet dem Bot nur, ob jemand
 * boostet, nicht wie oft. Zwei Boosts lassen sich deshalb nur in der
 * Boost-Liste des Servers bestätigen.
 */

import React, { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { boostMessage } from "@/lib/premium-boost-copy";
import { dateTime } from "@/lib/admin-format";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Button, CopyId, Empty, Field, Input, Loaded, Section, Split, Status, TextArea, useAction, useResource } from "./admin-ui";

export type BoostOrder = { id: string; user_id: string; boosts: number; months: number; status: string; hold_until?: number };
type Draft = { since?: string; verified?: boolean; note?: string };

/** Wartet auf eine Entscheidung des Teams, nicht nur auf das Ende der Frist. */
export const boostNeedsReview = (row: BoostOrder) => ["awaiting_manual", "manual_review", "verification_gap"].includes(row.status);

export function PremiumBoostsAdmin() {
  const de = useWebsiteLocale().startsWith("de");
  const t = (a: string, b: string) => de ? a : b;
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => {
    try { return await api.adminBoostPremium() as { orders: BoostOrder[]; launch: { enabled: boolean }; can_activate: boolean }; }
    catch (error: any) { throw new Error(boostMessage(error?.message || "", de)); }
  }, [de]);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [release, setRelease] = useState({ monetization: false, terms_reviewed: false });
  const translated = async (task: Promise<unknown>) => { try { return await task; } catch (error: any) { throw new Error(boostMessage(error?.message || "", de)); } };

  return (
    <div data-no-translate data-premium-boosts-admin className="adm-stack">
      <Loaded resource={resource} rows={4}>{({ orders, launch, can_activate }) => {
        const review = orders.filter((row) => boostNeedsReview(row) || (row.boosts === 2 && row.status === "active"));
        return <Split ratio="main">
          <div className="adm-stack">
            {!review.length && <Section title={t("Offene Prüfungen", "Open reviews")}><Empty title={t("Keine offene Boost-Prüfung", "No open boost review")} /></Section>}
            {review.map((row) => <BoostReview key={row.id} row={row} onDone={() => void resource.reload()} />)}
          </div>
          <Section title={t("Einlösung", "Redemption")} actions={<Status tone={launch.enabled ? "ok" : "idle"}>{launch.enabled ? t("Offen", "Open") : t("Gesperrt", "Closed")}</Status>}>
            <div className="adm-form">
              <p>{t("Zwei Boosts ordnet das Team anhand der Discord-Boostliste zu und kontrolliert sie bis Tag 28. Discord meldet dem Bot nur, ob jemand boostet.", "The team matches two boosts using the Discord boost list and checks them until day 28. Discord only tells the bot whether someone is boosting.")}</p>
              {can_activate && !launch.enabled && ([["monetization", t("Discord-Monetarisierung ist eingerichtet und das Boost-Modell geklärt.", "Discord monetization is set up and the boost model is cleared.")], ["terms_reviewed", t("Angebot, Betreiberangaben und Bedingungen sind geprüft.", "Offer, operator details and terms are reviewed.")]] as const).map(([key, label]) => (
                <label key={key} className="adm-check"><input type="checkbox" checked={release[key]} onChange={(event) => setRelease((old) => ({ ...old, [key]: event.target.checked }))} /><span>{label}</span></label>))}
              {can_activate && <div className="adm-form-end"><Button tone={launch.enabled ? "default" : "primary"} busy={busy === "settings"} disabled={Boolean(busy) || (!launch.enabled && (!release.monetization || !release.terms_reviewed))}
                onClick={async () => { if (await run("settings", () => translated(api.configureBoostPremium({ enabled: !launch.enabled, ...release })))) await resource.reload(); }}>{launch.enabled ? t("Neue Einlösungen sperren", "Close redemption") : t("Boost-Einlösung freigeben", "Enable boost redemption")}</Button></div>}
            </div>
          </Section>
        </Split>;
      }}</Loaded>
    </div>
  );
}

/** Eine Boost-Prüfung samt Entscheidung. Auch „Zu erledigen“ zeigt sie. */
export function BoostReview({ row, plain = false, onDone }: { row: BoostOrder; plain?: boolean; onDone: () => void }) {
  const de = useWebsiteLocale().startsWith("de");
  const t = (a: string, b: string) => de ? a : b;
  const confirm = useDashboardConfirmation();
  const { busy, run } = useAction();
  const [form, setForm] = useState<Draft>({});
  const translated = async (task: Promise<unknown>) => { try { return await task; } catch (error: any) { throw new Error(boostMessage(error?.message || "", de)); } };
  const save = async (row: BoostOrder, action: "approve" | "qualify" | "reject") => {
    if (action === "reject" && !await confirm({ title: { de: "Prämie entziehen?", en: "Revoke reward?" }, confirmLabel: { de: "Entziehen", en: "Revoke" }, destructive: true,
      message: { de: `Das Konto ${row.user_id} verliert diese Boost-Prämie. Anderes Premium bleibt bestehen.`, en: `Account ${row.user_id} loses this boost reward. Other Premium stays in place.` } })) return;
    if (await run(row.id, () => translated(api.decideBoostPremium(row.id, { action, verified: !!form.verified, note: form.note || "", both_since: form.since ? Math.floor(new Date(form.since).getTime() / 1000) : null })),
      t("Boost-Prüfung gespeichert.", "Boost verification saved."))) { setForm({}); onDone(); }
  };
  const status = (row: BoostOrder) => row.status === "awaiting_manual" ? t("Erste Bestätigung fehlt", "Initial confirmation missing")
    : row.status === "active" ? t("Haltefrist läuft", "Holding period running")
      : row.status === "manual_review" ? t("Abschlussprüfung nach 28 Tagen fällig", "28-day final check due") : t("Überwachung hatte eine Lücke", "Monitoring had a gap");

  const first = row.status === "awaiting_manual";
  const update = (patch: Draft) => setForm((old) => ({ ...old, ...patch }));
  const waiting = row.status === "active" && Boolean(row.hold_until) && Date.now() / 1000 < row.hold_until!;
  return <article data-no-translate><Section surface={!plain} title={`Discord ${row.user_id}`} actions={<Status tone="warn">{status(row)}</Status>}
    hint={`${row.boosts} ${row.boosts === 1 ? "Boost" : "Boosts"} · ${row.months} ${t("Monate", "months")}${row.hold_until ? ` · ${t("Frist", "Deadline")} ${dateTime(row.hold_until)}` : ""}`}>
    <div className="adm-form">
      {first && <Field label={t("Beide Boosts bestehen seit", "Both boosts active since")}><Input type="datetime-local" value={form.since || ""} onChange={(event) => update({ since: event.target.value })} /></Field>}
      <Field label={t("Notiz oder Grund für den Entzug", "Note or reason for revoking")}><TextArea rows={2} maxLength={500} value={form.note || ""} onChange={(event) => update({ note: event.target.value })} /></Field>
      <label className="adm-check"><input type="checkbox" checked={!!form.verified} onChange={(event) => update({ verified: event.target.checked })} /><span>{t("Ich habe in der Boost-Liste geprüft, wem die Boosts gehören und wie lange sie bestehen.", "I checked in the boost list who owns the boosts and how long they have been active.")}</span></label>
      <div className="adm-actions">
        <Button tone="primary" busy={busy === row.id} disabled={Boolean(busy) || !form.verified || (first && !form.since) || waiting} onClick={() => void save(row, first ? "approve" : "qualify")}>{first ? t("Fünf Monate freischalten", "Activate five months") : t("28 Tage bestätigen", "Confirm 28 days")}</Button>
        <Button tone="danger" disabled={Boolean(busy) || !form.verified} onClick={() => void save(row, "reject")}>{t("Prämie entziehen", "Revoke reward")}</Button>
      </div>
      <CopyId value={row.id} label={t("Vorgangs-ID kopieren", "Copy case ID")} />
    </div>
  </Section></article>;
}

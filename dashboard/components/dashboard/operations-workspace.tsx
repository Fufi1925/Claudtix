"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { WebsiteSelect } from "@/components/ui/website-select";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { changedRoleIds, useRoleImpactReview } from "./role-impact-review";
import { api } from "@/lib/api";
import { CloudyEmoji, type CloudyEmojiName } from "./cloudy-emoji";
import styles from "./operations-workspace.module.css";

type Item = { id: string; owner_id: string; status: string; data: Record<string, any>; created_at: number; version: number; metrics?: Record<string, number> };
type Area = "team" | "support" | "appeals" | "review";
const actionEmojis: Record<string, CloudyEmojiName> = {
  book: "cloudy_booking", booking_cancel: "cloudy_booking", swap_offer: "cloudy_swap",
  swap_accept: "cloudy_swap", swap_decide: "cloudy_review", swap_withdraw: "cloudy_swap",
  handover_ack: "cloudy_handover", handover_create: "cloudy_handover", end_handover: "cloudy_handover",
  appeal_create: "cloudy_review", appeal_assign: "cloudy_review", appeal_decide: "cloudy_review",
  permissions: "cloudy_review", impact: "cloudy_review", probation_review: "cloudy_review",
  package_apply: "cloudy_review", package_submit: "cloudy_review", package_recover: "cloudy_review", package_reject: "cloudy_review",
};
type State = Record<string, any> & { actor_id: string; can_manage: boolean; roles: { id: string; name: string }[]; bookings?: any[] };
const post = (guild: string, action: string, data: any) => api.operationsAction(guild, action, data);

export function OperationsWorkspace({ guildId, area = "team" }: { guildId: string; area?: Area }) {
  const { language } = useLanguage();
  const roleImpact = useRoleImpactReview(guildId);
  const t = (de: string, en: string) => language === "de" ? de : en;
  const [data, setData] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState("calendar");
  const [weekOffset, setWeekOffset] = useState(0);
  const [inspection, setInspection] = useState<any>(null);
  const active = useRef("");
  const pending = useRef(false);
  const key = `${guildId}:${area}`;
  const load = useCallback(async () => {
    const value = await api.operationsState(guildId, area);
    if (active.current === key) setData(value);
  }, [guildId, area, key]);
  useEffect(() => {
    active.current = key; setData(null); setError(""); setNotice(""); setInspection(null);
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try { await load(); } catch (e: any) { if (!stopped) setError(e.message); }
      if (!stopped) timer = setTimeout(poll, 30000);
    }
    void poll();
    return () => { stopped = true; active.current = ""; clearTimeout(timer); };
  }, [load, key]);
  async function run(action: string, payload: any, inspect = false) {
    if (pending.current) return false;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try {
      if (action === "package_apply") {
        const pkg = data?.packages?.find((p: Item) => p.id === payload.id);
        const ids = [...new Set<string>((pkg?.data.items || []).flatMap((item: any) => changedRoleIds(item.before,item.after)))].slice(0,25);
        if (!await roleImpact.confirm(ids)) return false;
      }
      const answer = await post(guildId, action, payload);
      if (active.current !== key) return false;
      if (inspect) setInspection(answer);
      else { setNotice(t("Gespeichert.", "Saved.")); await load(); }
      return true;
    } catch (e: any) { if (active.current === key) setError(e.message); return false; }
    finally { pending.current = false; if (active.current === key) setBusy(false); }
  }
  const stamp = (value: number) => new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(value * 1000));
  const duration = (value: number) => `${Math.floor(value / 3600)} ${t("Std.", "hr")} ${Math.floor(value % 3600 / 60)} ${t("Min.", "min")}`;
  const status = (value: string) => ({ open: t("Offen", "Open"), pending: t("Freigabe ausstehend", "Pending approval"), accepted: t("Angenommen", "Accepted"), approved: t("Genehmigt", "Approved"), rejected: t("Abgelehnt", "Rejected"), cancelled: t("Abgesagt", "Cancelled"), acknowledged: t("Übernommen", "Acknowledged"), passed: t("Bestanden", "Passed"), failed: t("Fehlgeschlagen", "Failed"), draft: t("Entwurf", "Draft"), partial: t("Teilweise übernommen", "Partially applied"), applying: t("Wird übernommen", "Applying"), applied: t("Übernommen", "Applied") }[value] || value);
  const Person = ({ id }: { id: string }) => <span>{data?.names?.[id] || id}</span>;
  const Action = ({ action, id, children, extra = {}, disabled = false }: { action: string; id: string; children: React.ReactNode; extra?: any; disabled?: boolean }) => <button type="button" disabled={busy || disabled} onClick={() => void run(action, { id, ...extra })}>{actionEmojis[action] && <CloudyEmoji name={actionEmojis[action]} size={20} />}{children}</button>;
  const Note = ({ name = "note", label = t("Notiz", "Note"), limit = 1800 }: { name?: string; label?: string; limit?: number }) => <label>{label}<textarea name={name} maxLength={limit} required rows={3} /></label>;
  const Diff = ({ rows }: { rows: any[] }) => <div className={styles.diff}>{rows?.map((r, i) => <div key={i}><code>{r.path}</code><span>{t("Bisher", "Before")}: {JSON.stringify(r.before) ?? "—"}</span><strong>{t("Geplant", "Proposed")}: {JSON.stringify(r.after) ?? "—"}</strong></div>)}</div>;
  if (!data) return <section className={styles.root}><p role={error ? "alert" : "status"}>{error || t("Bereich wird geladen …", "Loading workspace…")}</p><button onClick={() => void load().catch(e => setError(e.message))}>{t("Erneut laden", "Reload")}</button></section>;
  const manager = data.can_manage;
  const slots: Item[] = data[area === "team" ? "shift_slot" : "appointment"] || [];
  const bookings = data.bookings || [];
  const own = (id: string) => bookings.find((b: any) => b.slot_id === id && b.user_id === data.actor_id && b.status === "booked");
  const occupancy = (id: string) => data.occupancy?.[id] ?? bookings.filter((b: any) => b.slot_id === id && b.status === "booked").length;
  const title = { team: t("Planung & Team", "Planning & team"), support: t("Fachgebiete & Termine", "Specialties & appointments"), appeals: t("Moderationsfälle & Einsprüche", "Moderation cases & appeals"), review: t("Prüfen & Freigeben", "Inspect & approve") }[area];
  const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (name: string) => todayParts.find(p => p.type === name)!.value;
  const monday = new Date(`${part("year")}-${part("month")}-${part("day")}T12:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7 + weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => { const day = new Date(monday); day.setUTCDate(day.getUTCDate() + i); return day.toISOString().slice(0, 10); });
  const dateKey = (value: number) => { const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value * 1000)); return ["year", "month", "day"].map(k => p.find(v => v.type === k)!.value).join("-"); };
  return <section className={styles.root} data-no-translate>
    {roleImpact.dialog}
    <header><h2 className="flex items-center gap-2"><CloudyEmoji name={area === "team" ? "cloudy_on_duty" : area === "support" ? "cloudy_booking" : "cloudy_review"} size={30} />{title}</h2><p>{t("Zeiten gelten in Europe/Berlin einschließlich Sommerzeit. Buchungen starten keine Dienstzeit automatisch.", "Times use Europe/Berlin including daylight saving. Bookings do not automatically start duty time.")}</p></header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status">{notice}</p>}
    {area === "team" && <nav className={styles.actions}>{([
      ["calendar", t("Wochenplan", "Weekly plan"), "cloudy_booking"],
      ["swap", t("Schichttausch", "Exchanges"), "cloudy_swap"],
      ["handover", t("Übergaben", "Handovers"), "cloudy_handover"],
      ["goals", t("Ziele & Abwesenheit", "Goals & absence"), "cloudy_goal"],
      ["probation", t("Probezeiten", "Probations"), "cloudy_review"],
    ] as [string, string, CloudyEmojiName][]).map(([id, label, emoji]) => <button key={id} aria-pressed={section === id} onClick={() => setSection(id)}><CloudyEmoji name={emoji} size={20} animate={false} />{label}</button>)}</nav>}
    {(area === "team" && section === "calendar" || area === "support") && <>
      {area === "support" && <div className={styles.grid}>
        <article><h3 className="flex items-center gap-2"><CloudyEmoji name="cloudy_on_duty" />{t("Dein Fachgebiet", "Your specialty")}</h3><p>{t("Vor dem Betreten des Warteraums auswählen. Neue Fälle werden an passende Supporter gemeldet.", "Choose before joining the waiting room. New cases notify matching supporters.")}</p>{data.topic?.filter((r: Item) => r.data.active).map((r: Item) => <div className={styles.row} key={r.id}><strong>{r.data.name}</strong><Action action="topic_select" id={r.id} disabled={data.topic_choice?.[0]?.data.topic_id === r.id}>{data.topic_choice?.[0]?.data.topic_id === r.id ? t("Ausgewählt", "Selected") : t("Auswählen", "Select")}</Action></div>)}</article>
        {manager && <OpsForm run={run} busy={busy} action="topic_save" title={t("Fachgebiet hinzufügen", "Add specialty")}><OperationInput name="name" label={t("Bezeichnung", "Name")} maxLength={80} /><RolePicker roles={data.roles || []} /></OpsForm>}
        {manager && data.topic?.map((r: Item) => <article key={r.id}><strong>{r.data.name}</strong><p>{status(r.data.active ? "open" : "cancelled")}</p><Action action="topic_save" id={r.id} extra={{ ...r.data, active: !r.data.active }}>{r.data.active ? t("Deaktivieren", "Disable") : t("Aktivieren", "Enable")}</Action></article>)}
      </div>}
      <div className={styles.actions}><button onClick={() => setWeekOffset(v => v - 1)}>{t("Vorige Woche", "Previous week")}</button><strong>{days[0]} – {days[6]}</strong><button onClick={() => setWeekOffset(0)}>{t("Heute", "Today")}</button><button onClick={() => setWeekOffset(v => v + 1)}>{t("Nächste Woche", "Next week")}</button></div>
      <div className={styles.calendar}>{days.map(day => <article key={day}><h3>{new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" }).format(new Date(`${day}T12:00:00Z`))}</h3>{slots.filter(r => dateKey(r.data.start) === day).sort((a,b) => a.data.start - b.data.start).map(r => <div key={r.id} className={styles.slot}><strong>{r.data.title}</strong><p>{stamp(r.data.start)} – {stamp(r.data.end)}</p><p>{status(r.status)} · {occupancy(r.id)}/{r.data.capacity} {t("belegt", "booked")}</p>{r.data.staff_id && <p>{t("Supporter", "Supporter")}: <Person id={r.data.staff_id} /></p>}{r.status === "open" && r.data.start > Date.now() / 1000 && <div className={styles.actions}>{own(r.id) ? <><Action action="booking_cancel" id={own(r.id).id}>{t("Buchung absagen", "Cancel booking")}</Action>{area === "team" && <Action action="swap_offer" id={own(r.id).id}>{t("Zum Tausch anbieten", "Offer exchange")}</Action>}</> : <Action action="book" id={r.id} disabled={occupancy(r.id) >= r.data.capacity || !data.module_enabled}>{t("Anmelden", "Book")}</Action>}{manager && <Action action="slot_cancel" id={r.id}>{t("Zeitfenster absagen", "Cancel time slot")}</Action>}</div>}</div>)}</article>)}</div>
      {manager && <OpsForm run={run} busy={busy} action="slot_create" title={area === "team" ? t("Schicht anbieten", "Offer shift") : t("Supporttermin anbieten", "Offer appointment")} extra={{ kind: area === "team" ? "shift_slot" : "appointment" }}>
        <OperationInput name="title" label={t("Titel", "Title")} maxLength={120} /><OperationInput name="start" label={t("Beginn · Berlin", "Start · Berlin")} type="datetime-local" /><OperationInput name="end" label={t("Ende · Berlin", "End · Berlin")} type="datetime-local" /><label>{t("Plätze", "Capacity")}<input type="number" name="capacity" defaultValue={1} min={1} max={100} required /></label>
        {area === "team" ? <><RolePicker roles={data.roles || []} optional /><label>{t("Tauschfreigabe", "Exchange approval")}<WebsiteSelect name="approval_required" defaultValue="true"><option value="true">{t("Leitung muss bestätigen", "Manager must approve")}</option><option value="false">{t("Direkt übernehmen", "Accept directly")}</option></WebsiteSelect></label></> : <><OperationInput name="staff_id" label={t("Supporter · Discord-ID", "Supporter · Discord ID")} maxLength={20} /><label>{t("Fachgebiet", "Specialty")}<WebsiteSelect name="topic_id" required><option value="">{t("Auswählen", "Select")}</option>{data.topic?.filter((r: Item) => r.data.active).map((r: Item) => <option key={r.id} value={r.id}>{r.data.name}</option>)}</WebsiteSelect></label></>}
      </OpsForm>}
      <article><h3 className="flex items-center gap-2"><CloudyEmoji name="cloudy_booking" />{manager ? t("Buchungen", "Bookings") : t("Meine Buchungen", "My bookings")}</h3>{bookings.filter((b: any) => b.status === "booked").map((b: any) => <p key={b.id}><Person id={b.user_id} /> · {slots.find(s => s.id === b.slot_id)?.data.title} · <code>{b.id}</code>{b.reminder === "failed" && ` · ${t("DM nicht zustellbar", "DM could not be delivered")}`}</p>)}</article>
    </>}
    {area === "team" && section === "swap" && <div className={styles.grid}>{data.swap?.map((r: Item) => <article key={r.id}><h3 className="flex items-center gap-2"><CloudyEmoji name="cloudy_swap" />{slots.find(s => s.id === r.data.slot_id)?.data.title || r.id}</h3><p>{status(r.status)} · <Person id={r.owner_id} /></p>{r.data.candidate_id && <p>{t("Übernahme durch", "Accepted by")}: <Person id={r.data.candidate_id} /></p>}<div className={styles.actions}>{["open","pending"].includes(r.status) && r.owner_id === data.actor_id && <Action action="swap_withdraw" id={r.id}>{t("Angebot zurückziehen", "Withdraw offer")}</Action>}{r.status === "open" && r.owner_id !== data.actor_id && <Action action="swap_accept" id={r.id}>{t("Übernehmen", "Accept")}</Action>}{manager && r.status === "pending" && <><Action action="swap_decide" id={r.id} extra={{ approve: true }}>{t("Genehmigen", "Approve")}</Action><Action action="swap_decide" id={r.id} extra={{ approve: false }}>{t("Ablehnen", "Reject")}</Action></>}</div></article>)}{!data.swap?.length && <p>{t("Noch keine Tauschangebote.", "No exchanges yet.")}</p>}</div>}
    {area === "team" && section === "handover" && <>
      <OpsForm run={run} busy={busy} action="end_handover" title={t("Schicht beenden & Übergabe hinterlassen", "End shift & leave a handover")}><OperationNote /><OperationInput name="cases" label={t("Offene Fallnummern oder Links", "Open case IDs or links")} required={false} maxLength={800} /></OpsForm>
      <OpsForm run={run} busy={busy} action="handover_create" title={t("Übergabe für beendete Schicht ergänzen", "Add handover for an ended shift")}><label>{t("Schicht", "Shift")}<WebsiteSelect name="session_id" required><option value="">{t("Schicht auswählen", "Select shift")}</option>{data.ended_sessions?.map((s: any) => <option key={s.id} value={s.id}>#{s.id} · {stamp(s.ended_at)}</option>)}</WebsiteSelect></label><OperationNote /><OperationInput name="cases" label={t("Offene Fallnummern oder Links", "Open case IDs or links")} required={false} maxLength={800} /></OpsForm>
      <div className={styles.grid}>{data.handover?.map((r: Item) => <article key={r.id}><h3 className="flex items-center gap-2"><CloudyEmoji name="cloudy_handover" /><span><Person id={r.owner_id} /> · #{r.data.session_id}</span></h3><p>{r.data.note}</p><p>{r.data.cases}</p><p>{status(r.status)}</p>{r.data.acknowledged_by && <p>{t("Übernommen von", "Acknowledged by")}: <Person id={r.data.acknowledged_by} /></p>}{r.status === "open" && r.owner_id !== data.actor_id && <Action action="handover_ack" id={r.id}>{t("Mit meiner aktiven Schicht übernehmen", "Accept during my active shift")}</Action>}</article>)}</div>
    </>}
    {area === "team" && section === "goals" && <>
      <article><h3 className="flex items-center gap-2"><CloudyEmoji name="cloudy_goal" size={28} animate={data.progress.percent >= 100} />{t("Mein Wochenziel", "My weekly goal")}</h3>{data.progress.percent >= 100 && <p className="font-medium">{t("Wochenziel erreicht!", "Weekly goal reached!")}</p>}<p>{duration(data.progress.active_seconds)} / {duration(data.progress.target_seconds)} · {data.progress.percent == null ? t("Kein Ziel festgelegt", "No target set") : `${Math.round(data.progress.percent)} %`}</p><progress max={100} value={data.progress.percent || 0} /><p>{t("Das Ziel der höchsten passenden Rolle gilt. Genehmigte Abwesenheiten reduzieren das Ziel anteilig; Überschneidungen werden einmal gerechnet.", "The highest matching role determines the target. Approved absences reduce it proportionally; overlaps count once.")}</p></article>
      {manager && <OpsForm run={run} busy={busy} action="goal_save" title={t("Wochenziel pro Rolle", "Weekly target by role")}><RolePicker roles={data.roles || []} /><OperationInput name="minutes" label={t("Sollzeit in Minuten · 0 deaktiviert", "Target minutes · 0 disables")} type="number" /></OpsForm>}
      {manager && <article>{data.goals?.map((g: any) => <p key={g.role_id}>{data.roles.find(r => r.id === g.role_id)?.name || g.role_id}: {duration(g.minutes * 60)}</p>)}</article>}
      <OpsForm run={run} busy={busy} action="absence_create" title={t("Abwesenheit beantragen", "Request absence")}><OperationInput name="start" label={t("Beginn", "Start")} type="datetime-local" /><OperationInput name="end" label={t("Ende", "End")} type="datetime-local" /><OperationNote name="reason" label={t("Grund", "Reason")} limit={500} /></OpsForm>
      {data.absence?.map((r: Item) => <article key={r.id}><strong><Person id={r.owner_id} /></strong><p>{stamp(r.data.start)} – {stamp(r.data.end)} · {status(r.status)}</p><p>{r.data.reason}</p>{manager && r.status === "pending" && <div className={styles.actions}><Action action="absence_decide" id={r.id} extra={{ approve: true }}>{t("Genehmigen", "Approve")}</Action><Action action="absence_decide" id={r.id} extra={{ approve: false }}>{t("Ablehnen", "Reject")}</Action></div>}</article>)}
    </>}
    {area === "team" && section === "probation" && <>
      {manager && <OpsForm run={run} busy={busy} action="probation_create" title={t("Probezeit anlegen", "Create probation")}><OperationInput name="user_id" label={t("Mitglied · Discord-ID", "Member · Discord ID")} maxLength={20} /><OperationInput name="mentor_id" label={t("Betreuer · Discord-ID", "Mentor · Discord ID")} maxLength={20} /><OperationInput name="end" label={t("Enddatum", "End date")} type="datetime-local" /><OperationInput name="note" label={t("Hinweis", "Note")} required={false} /></OpsForm>}
      {data.probation?.map((r: Item) => <article key={r.id}><h3><Person id={r.data.user_id} /> · {status(r.status)}</h3><p>{t("Betreuung", "Mentor")}: <Person id={r.data.mentor_id} /> · {t("Ende", "End")}: {stamp(r.data.end)}</p><p>{r.data.note}</p><p>{duration(r.metrics?.active_seconds || 0)} · {r.metrics?.shifts || 0} {t("Schichten", "shifts")} · {r.metrics?.responded || 0}/{r.metrics?.checks || 0} {t("Checks bestätigt", "checks confirmed")}</p>{r.data.review && <p>{r.data.review}</p>}{manager && r.status === "open" && <OpsForm run={run} busy={busy} action="probation_review" title={t("Bewerten", "Review")} extra={{ id: r.id }}><label>{t("Entscheidung", "Decision")}<WebsiteSelect name="decision"><option value="passed">{t("Bestanden", "Passed")}</option><option value="failed">{t("Nicht bestanden", "Failed")}</option><option value="extended">{t("Verlängern", "Extend")}</option></WebsiteSelect></label><OperationNote name="review" label={t("Bewertung", "Review")} /><OperationInput name="end" label={t("Neues Ende · nur bei Verlängerung", "New end · only when extending")} type="datetime-local" required={false} /></OpsForm>}</article>)}
    </>}
    {area === "appeals" && <>
      <p>{t("Angenommene Einsprüche dokumentieren die Entscheidung. Eine Entbannung oder Aufhebung der Maßnahme erfolgt bewusst über die vorhandenen Moderationsaktionen.", "Accepted appeals record the decision. Unbanning or reversing a measure is deliberately performed through the existing moderation actions.")}</p>
      {!data.moderation_case?.length && <p>{t("Noch keine gespeicherten Moderationsfälle vorhanden. Neue bestätigte Maßnahmen erscheinen hier automatisch.", "No stored moderation cases yet. New confirmed actions appear here automatically.")}</p>}
      {data.moderation_case?.map((r: Item) => <article key={r.id}><h3>{r.data.action} · <Person id={r.data.user_id} /></h3><p>{r.data.reason || "—"}</p><p>{stamp(r.data.occurred_at)} · <code>{r.id}</code></p>{r.data.user_id === data.actor_id && !data.appeal?.some((a: Item) => a.data.case_id === r.id) && <OpsForm run={run} busy={busy} action="appeal_create" title={t("Einspruch einreichen", "Submit appeal")} extra={{ id: r.id }}><OperationNote name="reason" label={t("Begründung", "Reason")} /></OpsForm>}</article>)}
      {data.appeal?.map((r: Item) => <article key={r.id}><h3 className="flex items-center gap-2"><CloudyEmoji name="cloudy_review" />{t("Einspruch", "Appeal")} · {status(r.status)}</h3><p><Person id={r.owner_id} /> · {t("Fall", "Case")}: <code>{r.data.case_id}</code></p><p>{r.data.reason}</p>{r.data.reviewer_id && <p>{t("Bearbeitung", "Reviewer")}: <Person id={r.data.reviewer_id} /></p>}{r.data.resolution && <p>{r.data.resolution}</p>}{manager && r.status === "open" && <OpsForm run={run} busy={busy} action="appeal_assign" title={t("Unabhängigen Bearbeiter zuweisen", "Assign independent reviewer")} extra={{ id: r.id }}><OperationInput name="reviewer_id" label={t("Bearbeiter · Discord-ID", "Reviewer · Discord ID")} maxLength={20} /></OpsForm>}{manager && r.status === "open" && r.data.reviewer_id === data.actor_id && <OpsForm run={run} busy={busy} action="appeal_decide" title={t("Entscheidung dokumentieren", "Record decision")} extra={{ id: r.id }}><label>{t("Entscheidung", "Decision")}<WebsiteSelect name="approve"><option value="true">{t("Stattgeben", "Accept")}</option><option value="false">{t("Ablehnen", "Reject")}</option></WebsiteSelect></label><OperationNote name="resolution" label={t("Begründung der Entscheidung", "Decision reason")} /></OpsForm>}</article>)}
    </>}
    {area === "review" && <>
      <div className={styles.grid}><OpsForm run={run} busy={busy} action="permissions" title={t("Berechtigungssimulator", "Permission simulator")} inspect><OperationInput name="user_id" label={t("Mitglied · Discord-ID", "Member · Discord ID")} maxLength={20} /><label>{t("Kanal", "Channel")}<WebsiteSelect name="channel_id" required><option value="">{t("Kanal wählen", "Choose channel")}</option>{data.channels?.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</WebsiteSelect></label></OpsForm><form className={styles.form} onSubmit={event => { event.preventDefault(); const role = new FormData(event.currentTarget).get("role_id"); void run("impact", { role_ids: [role] }, true); }}><h3 className="flex items-center gap-2"><CloudyEmoji name={actionEmojis.impact} />{t("Rollen-Auswirkungen prüfen", "Inspect role dependencies")}</h3><RolePicker roles={data.roles || []} /><button disabled={busy}>{t("Verwendungen anzeigen", "Show references")}</button></form></div>
      {inspection?.permissions && <article><h3>{inspection.member_name} · #{inspection.channel_name}</h3><p>{t("Diese Prüfung verändert keine Rechte. Discord-Abhängigkeiten und Timeouts sind berücksichtigt.", "This inspection changes no permissions. Discord dependencies and timeouts are included.")}</p>{inspection.thread_notice && <p>{t("Thread-Beitritt, Archivierung und Sperrstatus können die Bedienung zusätzlich einschränken.", "Thread membership, archive and lock state may further restrict actions.")}</p>}<details open><summary>{t("Berechnungsweg", "Calculation steps")}</summary>{inspection.trace.map((step: any, i: number) => <div className={styles.row} key={i}><strong>{step.source}</strong><span>+ {step.allow.join(", ") || "—"}</span><span>− {step.deny.join(", ") || "—"}</span>{step.roles?.map((r: any) => <p key={r.role_id}>{r.name}: +{r.allow.join(", ")} / −{r.deny.join(", ")}</p>)}</div>)}</details><div className={styles.permissions}>{inspection.permissions.map((p: any) => <span key={p.name}>{p.allowed ? "✓" : "—"} {p.name}</span>)}</div></article>}
      {inspection?.roles && <article>{inspection.roles.map((r: any) => <div key={r.role_id}><h3>{r.role_name}</h3><p>{r.references.map((v: any) => v.name).join(", ") || t("Keine gespeicherten Verwendungen gefunden.", "No saved references found.")}</p></div>)}</article>}
      <OpsForm run={run} busy={busy} action="package_create" title={t("Änderungspaket anlegen", "Create change package")}><OperationInput name="title" label={t("Titel", "Title")} maxLength={120} /></OpsForm>
      <p>{t("In Schichtsystem, Aktivitäts-Check und Support-Warteraum lassen sich ungespeicherte Einstellungen einem eigenen Entwurf hinzufügen. Eine andere Leitungsperson prüft und übernimmt die Änderungen hier.", "In Shift System, Activity Check and Support Waiting Room, add unsaved settings to your draft. Another manager reviews and applies the changes here.")}</p>
      {data.packages?.map((r: Item) => <article key={r.id}><h3>{r.data.title} · {status(r.status)}</h3><p><Person id={r.owner_id} /> · <code>{r.id}</code></p>{r.data.items.map((item: any) => <div key={item.module} className={styles.row}><strong>{item.module} · {status(item.state)}</strong><Diff rows={item.diff} />{item.error && <p className={styles.error}>{item.error}</p>}{r.status === "draft" && r.owner_id === data.actor_id && <Action action="package_remove" id={r.id} extra={{ module: item.module }}>{t("Entfernen", "Remove")}</Action>}</div>)}{r.status === "draft" && r.owner_id === data.actor_id && <div className={styles.actions}><Action action="package_submit" id={r.id}>{t("Zur Freigabe einreichen", "Submit for approval")}</Action><Action action="package_cancel" id={r.id}>{t("Verwerfen", "Discard")}</Action></div>}{["pending", "partial"].includes(r.status) && r.owner_id !== data.actor_id && <><Action action="package_apply" id={r.id}>{t("Prüfen & Änderungen übernehmen", "Approve & apply changes")}</Action>{r.status === "pending" && <OpsForm run={run} busy={busy} action="package_reject" title={t("Paket ablehnen", "Reject package")} extra={{ id: r.id }}><OperationNote name="review" limit={1000} /></OpsForm>}</>}{["applying", "partial"].includes(r.status) && <><p>{t("Bei unterbrochener Übernahme kann nach fünf Minuten der gespeicherte Stand abgeglichen werden.", "After an interrupted application, reconcile the saved state after five minutes.")}</p><Action action="package_recover" id={r.id}>{t("Stand abgleichen", "Reconcile state")}</Action></>}{r.data.review && <p>{r.data.review}</p>}</article>)}
    </>}
  </section>;
}

export function StageConfiguration({ guildId, module, config }: { guildId: string; module: string; config: any }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const [drafts, setDrafts] = useState<Item[]>([]);
  const [selected, setSelected] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function load() {
    setOpen(true); setBusy(true); setMessage("");
    try { const value = await api.operationsState(guildId,"review"); setDrafts(value.packages.filter((r: Item) => r.status === "draft" && r.owner_id === value.actor_id)); }
    catch (e: any) { setMessage(e.message); } finally { setBusy(false); }
  }
  return <div className={styles.stage} data-no-translate><button type="button" disabled={busy} onClick={() => void load()}>{t("In Änderungspaket übernehmen", "Add to change package")}</button>{open && <div><p>{t("Einstellungen werden als Entwurf gespeichert und noch nicht angewendet.", "Settings are saved as a draft and are not applied yet.")}</p><WebsiteSelect value={selected} onChange={e => setSelected(e.target.value)}><option value="">{t("Eigenen Entwurf wählen", "Choose your draft")}</option>{drafts.map(r => <option key={r.id} value={r.id}>{r.data.title}</option>)}</WebsiteSelect><button disabled={busy || !selected} onClick={async () => { setBusy(true); try { await post(guildId,"package_add",{ id:selected,module,config }); setMessage(t("Dem Entwurf hinzugefügt. Änderungen sind noch nicht live.","Added to draft. Changes are not live yet.")); } catch (e: any) { setMessage(e.message); } finally { setBusy(false); } }}>{t("Hinzufügen", "Add")}</button><a href={`/dashboard/guild/${guildId}/review`}>{t("Entwürfe & Freigaben öffnen", "Open drafts & approvals")}</a><button onClick={() => setOpen(false)}>{t("Schließen", "Close")}</button></div>}{message && <p role="status">{message}</p>}</div>;
}

function OpsForm({ action, title, children, extra = {}, inspect = false, run, busy }: { action: string; title: string; children: React.ReactNode; extra?: Record<string, any>; inspect?: boolean; busy: boolean; run: (action: string, data: any, inspect?: boolean) => Promise<boolean> }) {
  const { language } = useLanguage();
  return <form className={styles.form} onSubmit={async event => {
    event.preventDefault(); const form = event.currentTarget;
    const body: Record<string, any> = { ...extra };
    new FormData(form).forEach((value, key) => { body[key] = value; });
    for (const name of ["start", "end"]) { if (body[`${name}_offset`]) body[name] = body[`${name}_offset`]; delete body[`${name}_offset`]; }
    for (const name of ["capacity", "minutes", "session_id"]) if (body[name] !== undefined) body[name] = Number(body[name]);
    for (const name of ["approval_required", "approve"]) if (body[name] !== undefined) body[name] = body[name] === true || body[name] === "true";
    if (await run(action, body, inspect)) form.reset();
  }}><h3 className="flex items-center gap-2">{actionEmojis[action] && <CloudyEmoji name={actionEmojis[action]} />}{title}</h3><fieldset disabled={busy}>{children}<button type="submit">{inspect ? (language === "de" ? "Prüfen" : "Inspect") : (language === "de" ? "Speichern" : "Save")}</button></fieldset></form>;
}
function OperationInput({ name, label, type = "text", required = true, maxLength = 1000 }: { name: string; label: string; type?: string; required?: boolean; maxLength?: number }) {
  const { language } = useLanguage();
  return <div><label>{label}<input name={name} type={type} required={required} maxLength={maxLength} min={type === "number" ? 0 : undefined} /></label>{type === "datetime-local" && <details className="mt-2 text-xs"><summary>{language === "de" ? "Zeitumstellung: UTC-Offset angeben" : "Daylight saving: specify UTC offset"}</summary><label>{language === "de" ? "Optionaler ISO-Zeitpunkt ersetzt die Auswahl oben" : "Optional ISO timestamp overrides the selection above"}<input name={`${name}_offset`} placeholder="2026-10-25T02:30:00+01:00" maxLength={60} /></label></details>}</div>;
}
function RolePicker({ roles, name = "role_id", optional = false }: { roles: { id: string; name: string }[]; name?: string; optional?: boolean }) {
  const { language } = useLanguage();
  return <label>{language === "de" ? "Rolle" : "Role"}<WebsiteSelect name={name} defaultValue="" required={!optional}><option value="">{optional ? (language === "de" ? "Alle Teamrollen" : "All team roles") : (language === "de" ? "Rolle wählen" : "Choose role")}</option>{roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</WebsiteSelect></label>;
}
function OperationNote({ name = "note", label, limit = 1800 }: { name?: string; label?: string; limit?: number }) {
  const { language } = useLanguage();
  return <label>{label || (language === "de" ? "Notiz" : "Note")}<textarea name={name} maxLength={limit} required rows={3} /></label>;
}

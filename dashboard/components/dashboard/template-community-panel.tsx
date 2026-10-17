"use client";

import { WebsiteSelect } from "@/components/ui/website-select";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Download, FolderOpen, Globe2, Loader2, Lock, Play, RefreshCw, Search, Settings2, ShieldCheck, Square, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { DEFAULT_OPTIONS, FeaturePicker, Option, Stats, Steps, Structure, useTemplateLocale, type Feature, type Options, type TemplateEntry } from "./template-workspace";
import styles from "./template-workspace.module.css";

export function TemplateCommunityPanel({ guildId }: { guildId: string }) {
  const { t, message, label, language } = useTemplateLocale();
  const [entries, setEntries] = useState<TemplateEntry[]>([]);
  const [own, setOwn] = useState<TemplateEntry[]>([]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("beliebt");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [canVote, setCanVote] = useState(false);
  const [chosen, setChosen] = useState<TemplateEntry | null>(null);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [keyInput, setKeyInput] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [options, setOptions] = useState<Options>(DEFAULT_OPTIONS);
  const [featureKeys, setFeatureKeys] = useState<Record<string, boolean>>({});
  const [step, setStep] = useState(1);
  const [reached, setReached] = useState(1);
  const [preview, setPreview] = useState<any>(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [acknowledged, setAcknowledged] = useState(false);
  const [job, setJob] = useState<any>(null);
  const [viewJob, setViewJob] = useState(false);
  const [jobError, setJobError] = useState("");
  const [stopRequested, setStopRequested] = useState(false);
  const activeGuild = useRef(guildId);
  const listSequence = useRef(0);
  const lock = useRef(false);
  const cursor = useRef(0);
  const latestJob = useRef<any>(null);
  activeGuild.current = guildId;

  const load = useCallback(async () => {
    const sequence = ++listSequence.current;
    setLoading(true);
    try {
      const answer = await api.templateList(guildId, search.trim(), sort);
      if (activeGuild.current !== guildId || sequence !== listSequence.current) return;
      const mine: TemplateEntry[] = answer.own || [];
      const ids = new Set(mine.map(e => e.id));
      setEntries((answer.templates || []).map((e: TemplateEntry) => ({ ...e, mine: ids.has(e.id) })));
      setOwn(mine.map(e => ({ ...e, mine: true }))); setCanVote(!!answer.can_vote); setListError("");
    } catch (e: any) { if (activeGuild.current === guildId && sequence === listSequence.current) setListError(e.message); }
    finally { if (activeGuild.current === guildId && sequence === listSequence.current) setLoading(false); }
  }, [guildId, search, sort]);
  useEffect(() => { const timer = setTimeout(() => void load(), 250); return () => clearTimeout(timer); }, [load]);

  const pullJob = useCallback(async (restore = false) => {
    try {
      const answer = await api.templateJob(guildId, cursor.current);
      if (activeGuild.current !== guildId) return;
      const fresh = answer.job;
      if (!fresh) return;
      const previous = latestJob.current;
      if (previous && fresh.started < previous.started) return;
      const same = previous?.id === fresh.id;
      cursor.current = fresh.line_count || 0;
      const next = { ...fresh, lines: [...(same ? previous.lines || [] : []), ...(fresh.lines || [])].slice(-800) };
      latestJob.current = next; setJob(next); setJobError("");
      if (restore && fresh.state === "running") {
        setViewJob(true);
        setChosen({ id: fresh.template_id, name: fresh.template_name, description: "", visibility: "private", locked: false, uses: 0, created_at: fresh.started, summary: {} });
        setStep(4); setReached(4);
      }
    } catch (e: any) { if (activeGuild.current === guildId) setJobError(e.message); }
  }, [guildId]);
  useEffect(() => {
    activeGuild.current = guildId; lock.current = false; cursor.current = 0; latestJob.current = null;
    setEntries([]); setOwn([]); setLoading(true); setCanVote(false); setListError("");
    setChosen(null); setJob(null); setViewJob(false); setPreview(null); setError(""); setJobError(""); setKeyInput(""); setStep(1); setReached(1); setBusy(""); setStopRequested(false);
    void pullJob(true);
    return () => { activeGuild.current = ""; };
  }, [guildId, pullJob]);
  useEffect(() => {
    if (job?.state !== "running") return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => { await pullJob(); if (!disposed && latestJob.current?.state === "running") timer = setTimeout(poll, 1800); };
    timer = setTimeout(poll, 1200);
    return () => { disposed = true; clearTimeout(timer); };
  }, [job?.state, pullJob]);
  useEffect(() => { if (!preview) return; setClock(Date.now()); const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, [preview]);

  async function run(action: string, task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(action); setError("");
    try { await task(); } catch (e: any) { if (activeGuild.current === guildId) setError(e.message); }
    finally { if (activeGuild.current === guildId) { lock.current = false; setBusy(""); } }
  }
  function go(next: number) { setStep(next); setReached(old => Math.max(old, next)); setError(""); }
  function patch(values: Partial<Options>) {
    setOptions(old => { const next = { ...old, ...values }; if (!next.roles || !next.channels) next.wipe = false; return next; });
    setPreview(null); setReached(2); setAcknowledged(false);
  }
  function open(entry: TemplateEntry, key = "") { void run(`open-${entry.id}`, async () => {
    const result = await api.templateDetail(guildId, entry.id, key);
    if (activeGuild.current !== guildId) return;
    setChosen({ ...result.template, mine: entry.mine }); setViewJob(false); setFeatures(result.features || []); setKeyInput(key);
    setFeatureKeys(Object.fromEntries((result.features || []).map((f: Feature) => [f.key, true])));
    setOptions({ ...DEFAULT_OPTIONS, features: !!result.features?.length }); setPreview(null); setAcknowledged(false); go(1); setReached(1);
  }); }
  function review() { if (!chosen) return; void run("review", async () => {
    const result = await api.templatePreview(guildId, { template_id: chosen.id, key: keyInput || undefined, ...options, feature_keys: featureKeys });
    if (activeGuild.current !== guildId) return;
    setPreview(result); setCheckedAt(Date.now()); setClock(Date.now()); setAcknowledged(false); go(3);
  }); }
  function apply() { if (job?.state === "running" || !chosen || !preview || expired || remaining || preview.problems?.length || chosen.blocked || options.wipe && !acknowledged) return; void run("apply", async () => {
    const result = await api.templateApply(guildId, { template_id: chosen.id, key: keyInput || undefined, ...options, feature_keys: featureKeys, preview_token: preview.preview_token, armed_at: preview.armed_at });
    if (activeGuild.current !== guildId) return;
    cursor.current = 0; latestJob.current = { ...result.job, lines: [] }; setJob(latestJob.current); setViewJob(true); setStopRequested(false); go(4); await pullJob();
  }); }
  function vote(entry: TemplateEntry, value: number) { if (!canVote || entry.mine) return; void run(`vote-${entry.id}`, async () => {
    const result = await api.templateVote(guildId, entry.id, value);
    if (activeGuild.current !== guildId) return;
    setEntries(old => old.map(e => e.id === entry.id ? { ...e, votes: result.votes } : e));
    setChosen(old => old?.id === entry.id ? { ...old, votes: result.votes } : old);
  }); }
  function cancel() { void run("cancel", async () => { await api.templateJobCancel(guildId); if (activeGuild.current === guildId) setStopRequested(true); await pullJob(); }); }
  function showJob() { if (!job) return; setViewJob(true); setChosen({ id: job.template_id, name: job.template_name, description: "", locked: false, visibility: "private", summary: {}, uses: 0, created_at: job.started }); go(4); }
  function downloadReport() { const file = new Blob([JSON.stringify(job, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(file); const link = document.createElement("a"); link.href = url; link.download = `template-report-${guildId}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }

  const selectedCount = options.features ? features.filter(f => featureKeys[f.key]).length : 0;
  const hasSelection = !!(options.roles && chosen?.payload?.roles?.length || options.channels && (chosen?.payload?.channels?.length || chosen?.payload?.categories?.length) || selectedCount);
  const elapsed = checkedAt ? Math.max(0, (clock - checkedAt) / 1000) : 0;
  const expired = !!preview && elapsed > (preview.wipe_window || 900);
  const remaining = options.wipe && preview ? Math.max(0, Math.ceil((preview.wipe_delay || 10) - elapsed)) : 0;
  const thisJob = viewJob && chosen && job?.template_id === chosen.id && step === 4 ? job : null;
  const running = thisJob?.state === "running";
  const visible = filter === "mine" ? own.filter(e => `${e.name} ${e.description}`.toLowerCase().includes(search.toLowerCase().trim())) : entries.filter(e => filter === "open" ? !e.locked : filter === "key" ? e.visibility === "key" : true);
  const counts = { channels: options.channels ? chosen?.summary?.channels || 0 : 0, categories: options.channels ? chosen?.summary?.categories || 0 : 0, roles: options.roles ? chosen?.summary?.roles || 0 : 0, features: selectedCount };
  const votes = (entry: TemplateEntry) => <div className={styles.votes} aria-label={t("Bewertungen", "Ratings")}>{[1, -1].map(value => <button type="button" key={value} disabled={!!busy || !canVote || entry.mine} aria-pressed={entry.votes?.own === value} aria-label={value === 1 ? t("Gefällt mir", "Like") : t("Gefällt mir nicht", "Dislike")} title={entry.mine ? t("Eigene Vorlagen können nicht bewertet werden.", "You cannot rate your own templates.") : undefined} onClick={() => vote(entry, value)}>{value === 1 ? <ThumbsUp size={13} /> : <ThumbsDown size={13} />}{value === 1 ? entry.votes?.up || 0 : entry.votes?.down || 0}</button>)}</div>;

  if (chosen) return <div className={styles.page}>
    <button type="button" className={styles.button} style={{ justifySelf: "start" }} disabled={!!busy} onClick={() => { setChosen(null); setError(""); }}><ArrowLeft size={14} />{running ? t("Im Hintergrund fortsetzen", "Continue in background") : t("Zurück zum Katalog", "Back to catalog")}</button>
    <section className={`${styles.card} ${styles.hero}`}><div><p className={styles.eyebrow}>{t("Vorlage übernehmen", "Apply template")}</p><h3>{chosen.name}</h3><p className={styles.hint}>{chosen.description}</p></div>{!thisJob && votes(chosen)}</section>
    <Steps current={step} reached={reached} onGo={go} running={!!thisJob || !!busy} />
    {job?.state === "running" && !thisJob && <div className={`${styles.notice} ${styles.hero}`}><span>{t("Auf diesem Server läuft bereits eine Übernahme. Warte auf den Abschluss, bevor du eine weitere startest.", "A template is already being applied to this server. Wait for it to finish before starting another.")}</span><button type="button" className={styles.button} onClick={showJob}>{t("Fortschritt ansehen", "View progress")}<ArrowRight size={14} /></button></div>}
    {error && <div className={`${styles.notice} ${styles.alert}`} role="alert">{message(error)}</div>}
    {chosen.blocked && <div className={`${styles.notice} ${styles.alert}`} role="alert">{t("Diese Vorlage wurde gesperrt.", "This template has been blocked.")} {chosen.blocked_reason}</div>}
    {chosen.locked ? <section className={styles.card}><div className={styles.heading}><span className={styles.icon}><Lock size={17} /></span><div><h3>{t("Mit Zugangscode öffnen", "Open with an access code")}</h3><p className={styles.hint}>{t("Den Code erhältst du von der Person, die die Vorlage geteilt hat.", "Ask the person who shared this template for its code.")}</p></div></div><form className={styles.toolbar} onSubmit={e => { e.preventDefault(); open(chosen, keyInput.trim()); }}><label className={styles.field} style={{ flex: 1 }}>{t("Zugangscode", "Access code")}<input className={styles.input} value={keyInput} maxLength={64} autoComplete="off" onChange={e => setKeyInput(e.target.value)} /></label><button type="submit" className={`${styles.button} ${styles.primary}`} disabled={!!busy || !keyInput.trim()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Lock size={15} />}{t("Öffnen", "Open")}</button></form>{keyInput && !busy && <p className={styles.hint}>{t("Öffnen gibt den Inhalt nach erfolgreicher Codeprüfung frei.", "The contents are revealed after a successful code check.")}</p>}</section> : <>
      {step === 1 && <><Stats counts={chosen.summary || {}} /><div className={styles.layout}><section className={styles.card}><div className={styles.heading}><span className={styles.icon}><FolderOpen size={17} /></span><div><h3>{t("Das bringt die Vorlage mit", "What is included")}</h3><p className={styles.hint}>{t("Sieh dir den Aufbau an. Im nächsten Schritt wählst du aus, was dein Server übernimmt.", "Explore the structure. Choose what to apply in the next step.")}</p></div></div><Structure payload={chosen.payload} /></section><aside className={styles.stack}><section className={styles.card}><h3>{t("Enthaltene Funktionen", "Included modules")}</h3><div className={styles.tags} style={{ marginTop: 16 }}>{features.map(f => <span key={f.key} className={styles.badge}>{label(f)}</span>)}</div>{!features.length && <p className={styles.hint}>{t("Diese Vorlage enthält nur eine Serverstruktur.", "This template only contains a server structure.")}</p>}</section><p className={styles.notice}>{t("Mitglieder, Nachrichtenverläufe, Schichten und Zugangsdaten werden nicht übernommen. Eigene Bilder werden nur übertragen, wenn sie zur veröffentlichten Vorlage gehören.", "Members, message history, shifts and credentials are not copied. Uploaded images are copied only when included in the published template.")}</p>{chosen.payload?.roles?.some((r: any) => r.permissions?.includes("administrator")) && <p className={`${styles.notice} ${styles.alert}`}><AlertTriangle size={15} /> {t("Die Vorlage enthält Rollen mit Administratorrechten. Prüfe vor der Übernahme, ob du diese Berechtigungen übernehmen möchtest.", "This template includes administrator roles. Review whether you want to copy these permissions before applying.")}</p>}</aside></div><div className={styles.footer}><p className={styles.hint}>{t("Dein Server wird erst im letzten Schritt verändert.", "Your server is changed only in the last step.")}</p><button type="button" className={`${styles.button} ${styles.primary}`} disabled={!!busy || !!chosen.blocked} onClick={() => go(2)}>{t("Inhalte auswählen", "Select content")}<ArrowRight size={15} /></button></div></>}
      {step === 2 && <div className={styles.layout}><div className={styles.stack}><section className={styles.card}><div className={styles.heading}><span className={styles.icon}><Settings2 size={17} /></span><div><h3>{t("Deine Auswahl", "Your selection")}</h3><p className={styles.hint}>{t("Übernimm die ganze Einrichtung oder nur die Teile, die dir fehlen.", "Apply the whole setup or only the parts you need.")}</p></div></div><fieldset className={styles.fieldset} disabled={!!busy}><Option checked={options.channels} onChange={channels => patch({ channels })} title={t("Kategorien & Kanäle", "Categories & channels")} hint={t("Gleichnamige Kanäle in derselben Kategorie werden wiederverwendet.", "Channels with the same name in the same category are reused.")} /><Option checked={options.roles} onChange={roles => patch({ roles })} title={t("Rollen", "Roles")} hint={t("Gleichnamige Rollen werden wiederverwendet. Vorhandene Mitglieder erhalten keine neuen Rollen.", "Roles with the same name are reused. Existing members are not assigned new roles.")} /><Option checked={options.permissions} onChange={permissions => patch({ permissions })} disabled={!options.roles && !options.channels} title={t("Berechtigungen übernehmen", "Copy permissions")} hint={t("Rollenrechte und Kanal-Berechtigungen aus der Vorlage verwenden.", "Use role permissions and channel overrides from the template.")} /><Option checked={options.features} onChange={features => patch({ features })} disabled={!features.length} title={t("Modul-Einstellungen", "Module settings")} hint={t("Nachrichten, Vorlagen und Einstellungen der unten ausgewählten Funktionen.", "Messages, templates and settings from the modules selected below.")} />{options.features && <FeaturePicker features={features} chosen={featureKeys} onChange={keys => { setFeatureKeys(keys); setPreview(null); setReached(2); }} disabled={!!busy} />}</fieldset></section>
        <section className={styles.card}><h3>{t("Mit bestehender Einrichtung umgehen", "Handle the existing setup")}</h3><div className={styles.options} style={{ marginTop: 18 }}><Option checked={!options.wipe} onChange={() => patch({ wipe: false })} disabled={!!busy} title={t("Zusammenführen · empfohlen", "Merge · recommended")} hint={t("Vorhandene Kanäle und Rollen behalten. Fehlende Struktur ergänzen und die gewählten Einstellungen übernehmen.", "Keep existing channels and roles. Add missing structure and apply the selected settings.")} /><Option checked={options.wipe} onChange={wipe => patch({ wipe })} disabled={!!busy || !options.roles || !options.channels} title={t("Vollständig neu aufbauen", "Rebuild from scratch")} hint={t("Entfernt löschbare Kanäle samt Nachrichten und löschbare Rollen. Unwiderruflich. Benötigt die Auswahl von Rollen und Kanälen.", "Deletes removable channels with their messages and removable roles. Irreversible. Requires roles and channels to be selected.")} /></div></section></div><aside className={styles.aside}><section className={styles.card}><h3>{t("Ausgewählt", "Selected")}</h3><div className={styles.summary}><div><span>{t("Kanäle", "Channels")}</span><strong>{counts.channels}</strong></div><div><span>{t("Rollen", "Roles")}</span><strong>{counts.roles}</strong></div><div><span>{t("Funktionen", "Modules")}</span><strong>{selectedCount}</strong></div><div><span>{t("Modus", "Mode")}</span><strong>{options.wipe ? t("Neuaufbau", "Rebuild") : t("Zusammenführen", "Merge")}</strong></div></div><button type="button" className={`${styles.button} ${styles.primary}`} disabled={!!busy || !hasSelection} onClick={review}>{busy === "review" ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}{t("Auswahl prüfen", "Review selection")}</button></section><p className={styles.notice}>{t("Die Prüfung berücksichtigt deine Auswahl, die Bot-Rechte und die Discord-Grenzen. Premium-Funktionen benötigen Premium auf diesem Server.", "Review checks your selection, bot permissions and Discord limits. Premium modules require Premium on this server.")}</p></aside></div>}
      {step === 3 && <><section className={styles.card}><div className={styles.heading}><span className={styles.icon}>{preview?.problems?.length || expired ? <AlertTriangle size={17} /> : <ShieldCheck size={17} />}</span><div><h3>{preview?.problems?.length ? t("Bitte zuerst diese Punkte beheben", "Resolve these items first") : t("Deine Auswahl wurde geprüft", "Your selection has been reviewed")}</h3><p className={styles.hint}>{t("Prüfe den Umfang. Änderungen an der Auswahl erfordern eine neue Prüfung.", "Check the scope. Changing the selection requires another review.")}</p></div><button type="button" className={styles.button} disabled={!!busy} onClick={review}><RefreshCw size={14} />{t("Erneut prüfen", "Review again")}</button></div>
        {!!preview?.problems?.length && <div className={`${styles.notice} ${styles.alert}`} role="alert"><ul className={styles.list}>{preview.problems.map((problem: string, i: number) => <li key={i}><AlertTriangle size={14} /><span>{message(problem)}</span></li>)}</ul></div>}
        <Stats counts={counts} />
        <div className={styles.summary}><div><span>{t("Zielserver", "Destination")}</span><strong>{preview?.guild_name}</strong></div><div><span>{t("Übernahme", "Apply mode")}</span><strong>{options.wipe ? t("Neuaufbau", "Rebuild") : t("Zusammenführen", "Merge")}</strong></div><div><span>{t("Zu löschende Kanäle & Rollen", "Channels & roles to delete")}</span><strong>{preview?.will_delete?.length || 0}</strong></div></div>
        {!!preview?.comparison?.length && <details className={styles.group} open><summary>{t("Vergleich mit deinem Server", "Compare with your server")}</summary><div className="grid gap-3 mt-4">{preview.comparison.map((row: any, index: number) => <div key={index} className="rounded-lg border border-[var(--card-border)] p-3 text-sm"><strong>{({ add: t("Ergänzt", "Added"), replace: t("Überschrieben / ergänzt", "Overwritten / added"), keep: t("Beibehalten", "Kept"), remove: t("Entfernt", "Removed") } as Record<string, string>)[row.action]} · {row.name}</strong><p>{row.kind} · {row.module || ""}</p>{row.diff?.length > 0 && <details><summary>{t("Einstellungsunterschiede", "Setting differences")}</summary>{row.diff.map((d: any, i: number) => <div key={i} className="mt-2 break-all"><code>{d.path}</code><p>{t("Bisher", "Before")}: {JSON.stringify(d.before) ?? "—"}</p><p>{t("Vorlage", "Template")}: {JSON.stringify(d.after) ?? "—"}</p></div>)}</details>}</div>)}</div></details>}
        {!!preview?.will_delete?.length && <details className={styles.group}><summary>{t("Löschliste ansehen", "View deletion list")}<AlertTriangle size={14} /></summary><ul className={styles.list} style={{ marginTop: 13 }}>{preview.will_delete.map((item: string, i: number) => <li key={i}>{item}</li>)}</ul></details>}
        {expired && <p className={`${styles.notice} ${styles.alert}`}>{t("Die Prüfung ist abgelaufen. Bitte erneut prüfen.", "This review has expired. Please review again.")}</p>}
        {!!remaining && <p className={styles.notice} role="status">{t("Bitte die Löschliste in Ruhe prüfen. Weiter in", "Please review the deletion list. Continue in")} {remaining} s.</p>}
        <div className={styles.footer}><button type="button" className={styles.button} onClick={() => go(2)}><ArrowLeft size={14} />{t("Auswahl ändern", "Change selection")}</button><button type="button" className={`${styles.button} ${styles.primary}`} disabled={!!busy || !preview || !!preview.problems?.length || expired || !!remaining || !!preview.blocked} onClick={() => go(4)}>{t("Weiter zur Übernahme", "Continue to apply")}<ArrowRight size={14} /></button></div>
      </section>{preview?.warnings?.map((warning: string, i: number) => <p key={i} className={styles.notice}>{message(warning)}</p>)}</>}
      {step === 4 && !thisJob && <section className={styles.card}><div className={styles.heading}><span className={styles.icon}><Play size={17} /></span><div><h3>{t("Bereit für deinen Server", "Ready for your server")}</h3><p className={styles.hint}>{t("Starte jetzt die geprüfte Übernahme. Du siehst den Fortschritt direkt hier.", "Start applying the reviewed selection. Follow progress right here.")}</p></div></div><Stats counts={counts} /><div className={styles.summary}><div><span>{t("Zielserver", "Destination")}</span><strong>{preview?.guild_name}</strong></div><div><span>{t("Modus", "Mode")}</span><strong>{options.wipe ? t("Neuaufbau", "Rebuild") : t("Zusammenführen", "Merge")}</strong></div></div>{options.wipe && <Option checked={acknowledged} onChange={setAcknowledged} title={t("Ich möchte die aufgeführten Kanäle und Rollen endgültig löschen.", "I want to permanently delete the listed channels and roles.")} hint={t("Nachrichten in gelöschten Kanälen können nicht wiederhergestellt werden.", "Messages in deleted channels cannot be restored.")} disabled={!!busy} />}{expired && <p className={`${styles.notice} ${styles.alert}`}>{t("Bitte die Auswahl vor dem Start erneut prüfen.", "Review the selection again before starting.")}</p>}<div className={styles.footer}><button type="button" className={styles.button} disabled={!!busy} onClick={() => go(3)}><ArrowLeft size={14} />{t("Zur Prüfung", "Back to review")}</button><button type="button" className={`${styles.button} ${options.wipe ? styles.danger : styles.primary}`} disabled={job?.state === "running" || !!busy || !preview || expired || !!remaining || !!preview.problems?.length || options.wipe && !acknowledged} onClick={apply}>{busy === "apply" ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}{t("Jetzt übernehmen", "Apply now")}</button></div></section>}
      {step === 4 && thisJob && <section className={styles.card}><div className={styles.heading}><span className={styles.icon}>{running ? <Loader2 size={18} className="animate-spin" /> : thisJob.state === "done" ? <Check size={18} /> : <AlertTriangle size={18} />}</span><div><h3>{running ? t("Dein Server wird eingerichtet", "Setting up your server") : thisJob.state === "done" ? t("Übernahme abgeschlossen", "Template applied") : thisJob.state === "cancelled" ? t("Übernahme angehalten", "Apply stopped") : t("Übernahme mit Hinweisen", "Apply finished with issues")}</h3><p className={styles.hint}>{running ? t("Du kannst die Seite verlassen und später zum Fortschritt zurückkehren.", "You can leave this page and return to progress later.") : t("Prüfe den Bericht und veröffentliche Bedienpanels im jeweiligen Modul-Tab.", "Review the report and publish panels in their module tabs.")}</p></div></div>
        <div className={styles.progress} role="progressbar" aria-label={t("Übernahme-Fortschritt", "Apply progress")} aria-valuemin={0} aria-valuemax={thisJob.total || 1} aria-valuenow={Math.min(thisJob.done || 0, thisJob.total || 1)}><span style={{ width: `${thisJob.total ? Math.min(100, thisJob.done / thisJob.total * 100) : thisJob.state === "done" ? 100 : 0}%` }} /></div><p className={styles.hint} style={{ marginTop: 10 }}>{thisJob.done || 0}/{thisJob.total || "…"} {t("Schritte", "steps")}</p>
        {jobError && <p className={styles.notice} role="status">{t("Verbindung unterbrochen. Der Fortschritt wird erneut abgefragt.", "Connection interrupted. Retrying progress updates.")}</p>}
        <div className={styles.activity} aria-live="polite">{(thisJob.lines || []).slice(-8).map((line: any, i: number) => <div key={i}>{line.level === "error" || line.level === "warn" ? <AlertTriangle size={14} /> : <Check size={14} />}<span>{message(line.text)}</span></div>)}</div>
        {thisJob.report && <><div className={styles.summary}><div><span>{t("Angelegt / übernommen", "Created / applied")}</span><strong>{thisJob.report.created?.length || 0}</strong></div><div><span>{t("Gelöscht", "Deleted")}</span><strong>{thisJob.report.deleted?.length || 0}</strong></div><div><span>{t("Übersprungen", "Skipped")}</span><strong>{thisJob.report.skipped?.length || 0}</strong></div><div><span>{t("Fehler", "Errors")}</span><strong>{thisJob.report.errors?.length || 0}</strong></div></div>{[...(thisJob.report.errors || []), ...(thisJob.report.skipped || [])].length > 0 && <details className={styles.group} open><summary>{t("Hinweise & Fehler", "Notes & errors")}</summary><ul className={styles.list} style={{ marginTop: 12 }}>{[...(thisJob.report.errors || []), ...(thisJob.report.skipped || [])].map((item: string, i: number) => <li key={i}><AlertTriangle size={13} /><span>{message(item)}</span></li>)}</ul></details>}</>}
        <div className={styles.footer}>{running ? <button type="button" className={styles.button} disabled={!!busy || stopRequested} onClick={cancel}><Square size={13} />{stopRequested ? t("Abbruch angefordert …", "Stop requested …") : t("Übernahme stoppen", "Stop applying")}</button> : <button type="button" className={styles.button} onClick={downloadReport}><Download size={14} />{t("Bericht herunterladen", "Download report")}</button>}<button type="button" className={styles.button} onClick={() => { setChosen(null); void load(); }}>{t("Zum Katalog", "Back to catalog")}</button></div>
      </section>}
    </>}
  </div>;

  return <div className={styles.page}>
    <section className={`${styles.card} ${styles.hero}`}><div><p className={styles.eyebrow}>{t("Von der Community für deinen Server", "From the community to your server")}</p><h3>{t("Finde deinen nächsten Server-Aufbau", "Find your next server setup")}</h3><p className={styles.hint}>{t("Struktur und aktuelle Funktionen ansehen, passend auswählen und in vier Schritten übernehmen.", "Explore structure and current modules, choose what fits and apply in four steps.")}</p></div><span className={styles.badge}>{entries.length} {t("Vorlagen", "templates")}</span></section>
    {job && <div className={`${styles.notice} ${styles.hero}`}><span>{job.state === "running" ? t("Eine Übernahme läuft im Hintergrund.", "A template is being applied in the background.") : t("Der Bericht der letzten Übernahme ist verfügbar.", "The report from your last apply is available.")} <strong>{job.template_name}</strong></span><button type="button" className={styles.button} onClick={showJob}>{t("Fortschritt & Bericht", "Progress & report")}<ArrowRight size={14} /></button></div>}
    <div className={styles.toolbar}><label className={styles.search}><Search size={16} /><input className={styles.input} value={search} onChange={e => setSearch(e.target.value)} aria-label={t("Vorlagen suchen", "Search templates")} placeholder={t("Name oder Beschreibung suchen …", "Search name or description …")} /></label><WebsiteSelect className={styles.input} aria-label={t("Sortierung", "Sort order")} value={sort} onChange={e => setSort(e.target.value)}><option value="beliebt">{t("Beste Bewertung", "Top rated")}</option><option value="neu">{t("Neueste zuerst", "Newest first")}</option><option value="genutzt">{t("Meist übernommen", "Most used")}</option><option value="name">{t("Name A–Z", "Name A–Z")}</option></WebsiteSelect><WebsiteSelect className={styles.input} aria-label={t("Vorlagen filtern", "Filter templates")} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">{t("Alle Vorlagen", "All templates")}</option><option value="open">{t("Ohne Zugangscode", "No access code")}</option><option value="key">{t("Mit Zugangscode", "With access code")}</option><option value="mine">{t("Meine Vorlagen", "My templates")}</option></WebsiteSelect><button type="button" className={styles.button} disabled={loading} onClick={() => void load()} aria-label={t("Aktualisieren", "Refresh")}>{loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}</button></div>
    {error && <div className={`${styles.notice} ${styles.alert}`} role="alert">{message(error)}</div>}{listError && <div className={`${styles.notice} ${styles.alert}`} role="alert">{message(listError)}</div>}
    {!visible.length ? <section className={`${styles.card} ${styles.empty}`}>{loading ? <Loader2 size={26} className="animate-spin" /> : <FolderOpen size={26} />}<h3>{loading ? t("Vorlagen werden geladen …", "Loading templates …") : t("Keine passende Vorlage gefunden", "No matching templates")}</h3><p className={styles.hint}>{t("Passe Suche oder Filter an. Eigene Vorlagen teilst du im Tab Hochladen.", "Change your search or filters. Share your own setup in the Upload tab.")}</p></section> : <div className={styles.catalog}>{visible.map(entry => <article key={entry.id} className={`${styles.card} ${styles.template}`}><div className={styles.templateTop}><span className={styles.icon}>{entry.locked ? <Lock size={17} /> : <Globe2 size={17} />}</span><div><h3>{entry.name}</h3><small>{entry.author_name || t("Community-Vorlage", "Community template")} · {new Date(entry.created_at * 1000).toLocaleDateString(language === "en" ? "en-GB" : "de-DE")}</small></div>{entry.mine && <span className={styles.badge}>{t("Deine Vorlage", "Your template")}</span>}</div><p className={styles.description}>{entry.description || t("Keine Beschreibung vorhanden.", "No description provided.")}</p><div className={styles.tags}><span className={styles.badge}>{entry.summary?.channels || 0} {t("Kanäle", "channels")}</span><span className={styles.badge}>{entry.summary?.roles || 0} {t("Rollen", "roles")}</span><span className={styles.badge}>{entry.summary?.features || 0} {t("Funktionen", "modules")}</span><span className={styles.badge}>{entry.uses} {t("Übernahmen", "uses")}</span>{entry.visibility === "key" && <span className={styles.badge}><Lock size={10} />{t("Mit Code", "With code")}</span>}</div>{entry.blocked && <p className={styles.hint}>{t("Gesperrt", "Blocked")}: {entry.blocked_reason}</p>}<div className={styles.templateActions}>{votes(entry)}<button type="button" className={`${styles.button} ${styles.primary}`} disabled={!!busy} onClick={() => open(entry)}>{busy === `open-${entry.id}` ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}{entry.locked ? t("Mit Code öffnen", "Open with code") : t("Vorlage ansehen", "View template")}</button></div></article>)}</div>}
  </div>;
}

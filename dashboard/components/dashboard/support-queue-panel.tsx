"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, AudioLines, Bell, Check, Clock3, Headphones, Loader2, LockKeyhole, Plus, Radio, RefreshCw, Save, Settings2, Trash2, Upload, Users, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { useWebsiteLocale } from "@/lib/i18n/locale";

type Slot = { start: string; end: string };
type Draft = { enabled: boolean; channel_id: string; notify_channel_id: string; staff_role_id: string; schedule_enabled: boolean; timezone: string; opening_hours: Record<string, Slot[]>; volume: number };
type Kind = "open" | "closed";
const days = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const tabs = [{ id: "setup", label: "Einrichtung", icon: Settings2 }, { id: "hours", label: "Öffnungszeiten", icon: Clock3 }, { id: "audio", label: "Audio", icon: AudioLines }, { id: "live", label: "Live-Status", icon: Radio }];
const card = "rounded-3xl border border-border bg-card p-5 sm:p-7";
const field = "w-full min-w-0 rounded-xl border border-border bg-background px-3 py-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/40";
const button = "inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-medium transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40";
function draftOf(data: any): Draft {
  return { enabled: !!data.enabled, channel_id: data.channel_id || "", notify_channel_id: data.notify_channel_id || "", staff_role_id: data.staff_role_id || "", schedule_enabled: !!data.schedule_enabled, timezone: data.timezone || "Europe/Berlin", opening_hours: Object.fromEntries(days.map((_, i) => [String(i), data.opening_hours?.[i] || []])), volume: data.volume ?? 35 };
}
function since(stamp: number, locale: string) {
  const minutes = Math.max(0, Math.floor((Date.now() / 1000 - stamp) / 60));
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-minutes, "minute");
}
function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string }) {
  return <label className="flex cursor-pointer items-center justify-between gap-5"><span><span className="block font-semibold">{label}</span><span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{description}</span></span><span className="relative shrink-0"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="peer sr-only" /><span className={cn("block h-7 w-12 rounded-full border transition peer-focus-visible:ring-2 peer-focus-visible:ring-ring", checked ? "border-foreground bg-foreground" : "border-border bg-muted")} /><span className={cn("absolute left-1 top-1 h-5 w-5 rounded-full transition-transform", checked ? "translate-x-5 bg-background" : "bg-muted-foreground")} /></span></label>;
}

function AudioCard({ guildId, kind, data, refresh }: { guildId: string; kind: Kind; data: any; refresh: () => Promise<void> }) {
  const tr = useWebsiteText();
  const [mode, setMode] = useState<"file" | "url">("file");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [job, setJob] = useState("");
  const [jobLabel, setJobLabel] = useState("");
  const mounted = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!job) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await api.supportQueueAudioJob(guildId, job);
        if (disposed) return;
        if (result.status === "done") {
          setJob(""); setBusy(false); setFile(null); setUrl("");
          if (input.current) input.current.value = "";
          await refresh(); toast.success(tr("Audiospur gespeichert. Sie wird automatisch übernommen."));
        } else if (result.status === "error") {
          setError(result.error || tr("Import fehlgeschlagen.")); setJob(""); setBusy(false);
        } else {
          setJobLabel(result.status === "queued" ? tr("Wartet auf Verarbeitung …") : tr("Datei wird geprüft und umgewandelt …"));
          timer = setTimeout(poll, 2000);
        }
      } catch (err: any) {
        if (!disposed) { setError(err.message || tr("Importstatus nicht erreichbar.")); setJob(""); setBusy(false); }
      }
    }
    poll();
    return () => { disposed = true; clearTimeout(timer); };
  }, [job, guildId, refresh, tr]);
  const track = data.audio?.[kind];
  const premium = !!data.premium;
  const standard = kind === "open" ? "/warteraum.mp3" : "/support-closed.mp3";
  async function upload() {
    setError(""); setBusy(true); setJobLabel(tr("Upload wird vorbereitet …"));
    try {
      let payload: { url?: string; base64?: string; name: string };
      if (mode === "url") {
        if (!url.trim().startsWith("https://")) throw new Error(tr("Bitte einen direkten HTTPS-Audiolink eingeben."));
        payload = { url: url.trim(), name: tr("Audio aus Link") };
      } else {
        if (!file) throw new Error(tr("Wähle zuerst eine Audiodatei aus."));
        if (file.size > 8 * 1024 * 1024) throw new Error(tr("Die Datei darf höchstens 8 MiB groß sein."));
        const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.onerror = () => reject(new Error(tr("Datei konnte nicht gelesen werden."))); reader.readAsDataURL(file); });
        payload = { base64, name: file.name };
      }
      const result = await api.supportQueueAudioImport(guildId, kind, payload);
      if (mounted.current) setJob(result.id);
    } catch (err: any) { if (mounted.current) { setError(err.message || tr("Import fehlgeschlagen.")); setBusy(false); } }
  }
  async function reset() {
    setBusy(true); setError("");
    try { await api.supportQueueAudioReset(guildId, kind); await refresh(); toast.success(tr("Standard-Audio wiederhergestellt.")); }
    catch (err: any) { setError(err.message); }
    finally { if (mounted.current) setBusy(false); }
  }
  return <section className={cn(card, "flex min-w-0 flex-col")}>
    <div className="mb-5 flex items-start justify-between gap-3"><div><div className="mb-2 text-[11px] uppercase tracking-[.18em] text-muted-foreground">{kind === "open" ? tr("01 / Während der Öffnungszeiten") : tr("02 / Außerhalb der Öffnungszeiten")}</div><h3 className="text-xl font-bold">{kind === "open" ? tr("Deine Wartemusik") : tr("Die Schließungsansage")}</h3></div><AudioLines className="mt-1 h-6 w-6 shrink-0 text-muted-foreground" /></div>
    <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{kind === "open" ? tr("Die bisherige CloudTIX-Wartemusik läuft vollständig und wiederholt sich, solange jemand wartet.") : tr("Eine kurze englische Ansage erklärt, dass der Support geschlossen ist. Das Team wird in dieser Zeit nicht gepingt.")}</p>
    <div className="rounded-2xl border border-border bg-background p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="break-all text-sm font-medium">{track?.custom ? track.name : tr("CloudTIX Standard")}</span><span className="text-xs text-muted-foreground">{track?.active ? tr("Eigene Spur aktiv") : tr("Standard aktiv")}</span></div>
      <audio key={`${track?.preview}-${track?.updated_at}-${premium}`} controls preload="none" src={track?.custom && premium ? `${track.preview}?v=${track.updated_at || 0}` : standard} className="h-10 w-full min-w-0" aria-label={kind === "open" ? tr("Wartemusik anhören") : tr("Schließungsansage anhören")} />
      {track?.custom && !track.active && <p className="mt-3 text-xs text-muted-foreground">{tr("Die eigene Datei bleibt gespeichert. Ohne aktives Premium spielt der Bot die Standardspur.")}</p>}
    </div>
    <div className="mt-5 flex-1 rounded-2xl border border-dashed border-border p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">{premium ? <Upload className="h-4 w-4" /> : <LockKeyhole className="h-4 w-4" />} {tr(" Eigenes Audio ")}<span className="ml-auto rounded-full bg-muted px-2 py-1 text-[10px] uppercase tracking-wider">Premium</span></div>
      {premium ? <><div className="mb-3 flex gap-2">{(["file", "url"] as const).map(v => <button key={v} onClick={() => setMode(v)} disabled={busy} className={cn(button, "flex-1 px-2 py-2", mode === v && "bg-muted")}>{v === "file" ? tr("Datei hochladen") : tr("HTTPS-Link")}</button>)}</div>
        {mode === "file" ? <input ref={input} type="file" accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.webm" disabled={busy} onChange={e => setFile(e.target.files?.[0] || null)} className="w-full min-w-0 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-foreground" aria-label={tr("Eigene Audiodatei auswählen")} /> : <input className={field} type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…/musik.mp3" disabled={busy} aria-label={tr("Direkter HTTPS-Audiolink")} />}
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{tr("Bis 8 MiB und 10 Minuten · MP3, WAV, OGG, FLAC, M4A, AAC oder WebM. Direkte Datei, kein Streaming- oder Playlist-Link.")}</p>
        <button className={cn(button, "mt-4 w-full")} onClick={upload} disabled={busy || (mode === "file" ? !file : !url.trim())}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{busy ? tr(jobLabel) || tr("Bitte warten …") : tr("Prüfen & als Audiospur nutzen")}</button>
      </> : <p className="text-sm leading-relaxed text-muted-foreground">{tr("Mit Premium kannst du jede Spur durch eine eigene Datei oder einen direkten Audiolink ersetzen. Beide Standardspuren und Öffnungszeiten sind für alle verfügbar.")}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-400">{tr(error)}</p>}
    </div>
    {track?.custom && <button disabled={busy} className={cn(button, "mt-4")} onClick={reset}><RefreshCw className="h-4 w-4" /> {tr(" Standard wiederherstellen")}</button>}
  </section>;
}

export function SupportQueuePanel({ guildId }: { guildId: string }) {
  const tr = useWebsiteText();
  const locale = useWebsiteLocale();
  const [data, setData] = useState<any>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState("");
  const [tab, setTab] = useState("setup");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const editing = useRef(false);
  const refresh = useCallback(async () => {
    const result = await api.supportQueue(guildId);
    setData(result);
    // External module switches should update a pristine form, never an edited draft.
    if (!editing.current) {
      const next = draftOf(result);
      setDraft(next);
      setSaved(JSON.stringify(next));
    }
  }, [guildId]);
  useEffect(() => {
    let disposed = false;
    setLoading(true); setError("");
    api.supportQueue(guildId).then(result => { if (!disposed) { setData(result); const d = draftOf(result); setDraft(d); setSaved(JSON.stringify(d)); } }).catch(err => { if (!disposed) setError(err.message || "Warteraum konnte nicht geladen werden."); }).finally(() => { if (!disposed) setLoading(false); });
    const timer = setInterval(() => { if (!document.hidden) refresh().catch(() => {}); }, 15000);
    return () => { disposed = true; clearInterval(timer); };
  }, [guildId, refresh]);
  const dirty = !!draft && JSON.stringify(draft) !== saved;
  editing.current = dirty;
  useEffect(() => { if (!dirty) return; const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; }; window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn); }, [dirty]);
  function patch(values: Partial<Draft>) { setDraft(prev => prev ? { ...prev, ...values } : prev); }
  async function save() {
    if (!draft) return;
    setSaving(true); setError("");
    try { const result = await api.supportQueueSave(guildId, draft); setData(result); const d = draftOf(result); setDraft(d); setSaved(JSON.stringify(d)); toast.success(tr("Warteraum gespeichert. Die Einstellungen sind jetzt aktiv.")); }
    catch (err: any) { setError(err.message || tr("Speichern fehlgeschlagen.")); }
    finally { setSaving(false); }
  }
  async function reconnect() {
    setReconnecting(true);
    try { await api.supportQueueReconnect(guildId); await refresh(); toast.success(data?.waiting?.length ? tr("Voice-Verbindung wird neu aufgebaut.") : tr("Bereit. Der Bot verbindet sich, sobald jemand wartet.")); }
    catch (err: any) { toast.error(tr(err.message)); }
    finally { setReconnecting(false); }
  }
  if (loading) return <div className={cn(card, "flex items-center gap-3 text-muted-foreground")}><Loader2 className="h-5 w-5 animate-spin" /> {tr(" Warteraum wird geladen …")}</div>;
  if (!draft || !data) return <div className={card}><p role="alert">{tr(error)}</p><button className={cn(button, "mt-4")} onClick={() => window.location.reload()}>{tr("Erneut laden")}</button></div>;
  const voice = data.voice_channels?.find((v: any) => v.id === draft.channel_id);
  const notify = data.text_channels?.find((v: any) => v.id === draft.notify_channel_id);
  const live = data.runtime || {};
  const isOpen = !!data.opening?.is_open;
  const updateSlots = (day: number, slots: Slot[]) => patch({ opening_hours: { ...draft.opening_hours, [day]: slots } });
  return <div data-no-translate className="space-y-6">
    <DashboardPrimaryAction><button onClick={save} disabled={saving || !dirty} className={cn(button, "border-foreground bg-foreground text-background hover:bg-foreground/90")}><Save className="h-4 w-4" />{saving ? tr("Wird gespeichert …") : tr("Änderungen speichern")}</button></DashboardPrimaryAction>
    {error && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-400"><AlertTriangle className="h-5 w-5 shrink-0" />{tr(error)}</div>}
    <section className={cn(card, "relative overflow-hidden")}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between"><div><p className="mb-2 text-[10px] uppercase tracking-[.22em] text-muted-foreground">{tr("Dein Empfang für die Community")}</p><h3 className="text-2xl font-bold tracking-tight sm:text-3xl">{tr("Ankommen. Warten. Hilfe bekommen.")}</h3><p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">{tr("CloudTIX empfängt deine Mitglieder im Sprachkanal, spielt die passende Audiospur und informiert dein Team während der Öffnungszeiten.")}</p></div><Headphones className="hidden h-12 w-12 shrink-0 text-muted-foreground/40 sm:block" /></div>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[
        { label: "Support", value: !data.enabled || !data.module_enabled ? tr("Ausgeschaltet") : isOpen ? tr("Geöffnet") : tr("Geschlossen"), icon: Clock3 },
        { label: tr("Warteschlange"), value: `${data.waiting?.length || 0} ${tr(data.waiting?.length === 1 ? "Person" : "Personen")}`, icon: Users },
        { label: tr("Voice-Verbindung"), value: live.connected ? tr("Verbunden") : live.state === "error" ? tr("Prüfung nötig") : live.state === "connecting" ? tr("Verbindet …") : tr("Bereit"), icon: Radio },
        { label: tr("Nächster Wechsel"), value: data.opening?.next_change ? new Date(data.opening.next_change * 1000).toLocaleString(locale, { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: data.timezone }) : data.schedule_enabled ? tr("Kein Wechsel") : tr("Immer geöffnet"), icon: Bell },
      ].map(item => <div key={item.label} className="min-w-0 rounded-2xl border border-border bg-background/70 p-3 sm:p-4"><item.icon className="mb-3 h-4 w-4 text-muted-foreground" /><div className="text-[11px] text-muted-foreground">{item.label}</div><div className="mt-1 break-words text-sm font-semibold sm:text-base">{item.value}</div></div>)}</div>
    </section>
    <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-2 sm:grid-cols-4" role="tablist" aria-label={tr("Warteraum-Bereiche")}>{tabs.map(t => <button key={t.id} id={`support-tab-${t.id}`} aria-controls={`support-panel-${t.id}`} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn("flex min-w-0 items-center justify-center gap-2 rounded-xl px-2 py-3 text-xs font-medium transition sm:text-sm", tab === t.id ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground")}><t.icon className="h-4 w-4 shrink-0" />{tr(t.label)}</button>)}</div>
    <div role="tabpanel" id={`support-panel-${tab}`} aria-labelledby={`support-tab-${tab}`}>
      <fieldset disabled={saving} className="min-w-0 space-y-0">
      {tab === "setup" && <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <section className={cn(card, "space-y-6")}><Switch checked={draft.enabled} onChange={v => patch({ enabled: v })} label={tr("Support-Warteraum aktivieren")} description={tr("Der Bot kommt dazu, sobald ein Mitglied den gewählten Sprachkanal betritt.")} />
          <div className="border-t border-border pt-6"><label htmlFor="support-voice" className="mb-2 block text-sm font-semibold">{tr("Warteraum-Sprachkanal")}</label><select id="support-voice" className={field} value={draft.channel_id} onChange={e => patch({ channel_id: e.target.value })}><option value="">{tr("Sprachkanal auswählen")}</option>{data.voice_channels?.map((c: any) => <option key={c.id} value={c.id}>{c.category ? `${c.category} / ` : ""}{c.name}{!c.can_join || !c.can_speak ? tr(" · Rechte fehlen") : ""}</option>)}</select>{voice && (!voice.can_join || !voice.can_speak) && <p className="mt-2 text-sm text-amber-500">{tr("Der Bot benötigt Kanal ansehen, Verbinden und Sprechen.")}</p>}
          {!voice && draft.channel_id && <p className="mt-2 text-sm text-amber-500">{tr("Der gespeicherte Kanal existiert nicht mehr. Bitte neu auswählen.")}</p>}</div>
          <div><label htmlFor="support-notify" className="mb-2 block text-sm font-semibold">{tr("Team- und Überblickskanal ")}<span className="font-normal text-muted-foreground">(optional)</span></label><select id="support-notify" className={field} value={draft.notify_channel_id} onChange={e => patch({ notify_channel_id: e.target.value })}><option value="">{tr("Keine Team-Meldungen")}</option>{data.text_channels?.map((c: any) => <option key={c.id} value={c.id}># {c.name}{!c.can_send ? tr(" · Schreibrecht fehlt") : ""}</option>)}</select><p className="mt-2 text-xs leading-relaxed text-muted-foreground">{tr("Hier erscheinen der automatische Support-Überblick und Meldungen über Wartende. Wähle am besten einen privaten Teamkanal.")}</p>{notify && !notify.can_send && <p className="mt-2 text-sm text-amber-500">{tr("Dem Bot fehlt das Schreibrecht in diesem Kanal.")}</p>}</div>
          <div><label htmlFor="support-role" className="mb-2 block text-sm font-semibold">{tr("Support-Team-Rolle ")}<span className="font-normal text-muted-foreground">(optional)</span></label><select id="support-role" className={field} value={draft.staff_role_id} onChange={e => patch({ staff_role_id: e.target.value })}><option value="">{tr("Keine Rolle erwähnen")}</option>{data.roles?.map((r: any) => <option key={r.id} value={r.id}>@ {r.name}</option>)}</select></div>
        </section>
        <aside className={cn(card, "self-start")}><h3 className="text-lg font-bold">{tr("So läuft dein Support")}</h3><ol className="mt-6 space-y-6">{[tr("Ein Mitglied betritt den Warteraum. CloudTIX verbindet sich automatisch."), tr("Der Zeitplan entscheidet: Wartemusik bei geöffnetem Support, Schließungsansage außerhalb der Zeiten."), tr("Das Team wird bei geöffnetem Support benachrichtigt. Mit „Support übernehmen“ holt es die nächste Person in seinen eigenen Sprachkanal.")].map((text, i) => <li key={i} className="flex gap-3 text-sm leading-relaxed"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border text-xs text-muted-foreground">0{i + 1}</span>{text}</li>)}</ol><div className="mt-6 rounded-2xl bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">{tr("Nach fünf Minuten erinnert CloudTIX dein Team, höchstens dreimal. Rollen-Erwähnungen haben eine zweiminütige Pause. Ist das Team schon im Warteraum, bleibt es ruhig.")}</div></aside>
      </div>}
      {tab === "hours" && <section className={card}><Switch checked={draft.schedule_enabled} onChange={v => patch({ schedule_enabled: v })} label={tr("Öffnungszeiten verwenden")} description={tr("Für alle Server verfügbar. Ohne Zeitplan ist der Support durchgehend geöffnet.")} />
        <div className="mt-6 border-t border-border pt-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div className="w-full sm:max-w-xs"><label htmlFor="support-zone" className="mb-2 block text-sm font-semibold">{tr("Zeitzone")}</label><input id="support-zone" list="support-timezones" value={draft.timezone} onChange={e => patch({ timezone: e.target.value })} className={field} placeholder="Europe/Berlin" /><datalist id="support-timezones">{["Europe/Berlin", "Europe/Vienna", "Europe/Zurich", "Europe/London", "UTC", "America/New_York"].map(z => <option key={z} value={z} />)}</datalist></div><button className={button} onClick={() => patch({ opening_hours: Object.fromEntries(days.map((_, i) => [i, i < 5 ? [{ start: "09:00", end: "18:00" }] : []])) })}>{tr("Mo–Fr 09–18 Uhr übernehmen")}</button></div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{tr("Bis zu vier Zeitfenster je Tag. Ein Ende vor dem Beginn bedeutet: bis zum nächsten Morgen. 00:00–24:00 öffnet den ganzen Tag. Tage ohne Zeitfenster bleiben geschlossen. Sommer- und Winterzeit richten sich nach der Zeitzone.")}</p>
          <div className={cn("mt-6 divide-y divide-border", !draft.schedule_enabled && "opacity-60")}>{days.map((day, index) => <div key={day} className="grid gap-3 py-5 sm:grid-cols-[110px_1fr_auto] sm:items-start"><div className="pt-2 text-sm font-semibold">{tr(day)}</div><div className="min-w-0 space-y-2">{!(draft.opening_hours[index]?.length) && <p className="py-2 text-sm text-muted-foreground">{tr("Geschlossen")}</p>}{draft.opening_hours[index]?.map((slot, n) => <div key={n} className="flex min-w-0 items-center gap-2"><input aria-label={`${tr(day)} ${tr("Beginn")} ${n + 1}`} className={cn(field, "flex-1 px-2")} type="time" value={slot.start} onChange={e => updateSlots(index, draft.opening_hours[index].map((s, k) => k === n ? { ...s, start: e.target.value } : s))} /><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" /><input aria-label={`${tr(day)} ${tr("Ende")} ${n + 1}`} className={cn(field, "flex-1 px-2")} type="text" inputMode="numeric" placeholder="18:00" maxLength={5} value={slot.end} onChange={e => updateSlots(index, draft.opening_hours[index].map((s, k) => k === n ? { ...s, end: e.target.value } : s))} /><button className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-muted" aria-label={`${tr(day)}: ${tr("Zeitfenster entfernen")}`} onClick={() => updateSlots(index, draft.opening_hours[index].filter((_, k) => k !== n))}><Trash2 className="h-4 w-4" /></button></div>)}</div><button className={cn(button, "justify-self-start px-3")} disabled={(draft.opening_hours[index]?.length || 0) >= 4} onClick={() => updateSlots(index, [...(draft.opening_hours[index] || []), { start: "09:00", end: "18:00" }])}><Plus className="h-4 w-4" /><span className="sm:sr-only">{tr("Zeitfenster")}</span></button></div>)}</div>
        </div></section>}
      {tab === "audio" && <div className="space-y-5"><section className={card}><label htmlFor="support-volume" className="flex items-center justify-between gap-3 text-sm font-semibold"><span className="flex items-center gap-2"><Volume2 className="h-4 w-4" /> {tr(" Lautstärke im Sprachkanal")}</span><span>{draft.volume}%</span></label><input id="support-volume" className="mt-4 w-full accent-current" type="range" min={0} max={100} value={draft.volume} onChange={e => patch({ volume: Number(e.target.value) })} /><p className="mt-2 text-xs text-muted-foreground">{tr("Gilt für beide Spuren. Audioimporte werden direkt gespeichert; Lautstärke und Zeitplan über „Änderungen speichern“.")}</p></section><div className="grid gap-5 xl:grid-cols-2"><AudioCard guildId={guildId} kind="open" data={data} refresh={refresh} /><AudioCard guildId={guildId} kind="closed" data={data} refresh={refresh} /></div></div>}
      {tab === "live" && <div className="grid gap-5 lg:grid-cols-2"><section className={card}><div className="flex items-center justify-between gap-3"><h3 className="text-lg font-bold">{tr("Wer gerade wartet")}</h3><span className="rounded-full bg-muted px-3 py-1 text-xs">{data.waiting?.length || 0}</span></div><p className="mt-2 text-xs text-muted-foreground">{tr("Aktualisiert sich alle 15 Sekunden. Nach einem Neustart beginnt die angezeigte Wartezeit neu.")}</p><div className="mt-5 divide-y divide-border">{data.waiting?.length ? data.waiting.map((person: any) => <div key={person.user_id} className="flex items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="truncate text-sm font-semibold">{person.name}</p><p className="mt-1 text-[11px] text-muted-foreground">{person.user_id}</p></div><span className="shrink-0 text-xs text-muted-foreground">{since(person.since, locale)}</span></div>) : <div className="py-8 text-center"><Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground/50" /><p className="text-sm text-muted-foreground">{tr("Gerade wartet niemand.")}</p></div>}</div></section><section className={card}><h3 className="text-lg font-bold">{tr("Verbindung & Diagnose")}</h3><div className="mt-5 space-y-4">{[{ label: tr("Voice-Pakete & FFmpeg"), ok: live.dependencies_ready }, { label: tr("Warteraum ansehen & betreten"), ok: !!voice?.can_join }, { label: tr("Im Warteraum sprechen"), ok: !!voice?.can_speak }, { label: tr("Discord-Verbindung"), ok: live.connected }].map(item => <div key={item.label} className="flex items-center gap-3 text-sm">{item.ok ? <Check className="h-4 w-4 shrink-0 text-emerald-500" /> : <span className="h-4 w-4 shrink-0 rounded-full border border-border" />}{item.label}</div>)}</div><p className={cn("mt-5 rounded-2xl border p-4 text-sm leading-relaxed", live.state === "error" ? "border-amber-500/30 text-amber-500" : "border-border text-muted-foreground")}>{tr(live.detail || "")}</p><p className="mt-4 text-xs leading-relaxed text-muted-foreground">{tr("Der Bot verbindet sich, wenn jemand wartet, und verlässt einen leeren Warteraum. Discord erlaubt pro Bot und Server eine Voice-Verbindung. Eine laufende Musiksitzung in einem anderen Kanal hat Vorrang.")}</p><button className={cn(button, "mt-5 w-full")} disabled={reconnecting || dirty || !data.enabled || !data.module_enabled} onClick={reconnect}><RefreshCw className={cn("h-4 w-4", reconnecting && "animate-spin")} />{tr("Verbindung neu aufbauen")}</button>{dirty && <p className="mt-2 text-xs text-muted-foreground">{tr("Speichere zuerst deine Änderungen.")}</p>}</section></div>}
      </fieldset>
    </div>
    {dirty && <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur sm:px-5"><span className="text-sm text-muted-foreground">{tr("Ungespeicherte Änderungen")}</span><div className="flex gap-2"><button className={button} disabled={saving} onClick={() => { setDraft(JSON.parse(saved)); setError(""); }}>{tr("Verwerfen")}</button><button className={cn(button, "bg-foreground text-background hover:bg-foreground/90")} disabled={saving} onClick={save}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{tr("Speichern")}</button></div></div>}
  </div>;
}
